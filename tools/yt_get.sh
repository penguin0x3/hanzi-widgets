#!/bin/bash
# Puts a YouTube video in My videos as files: fast to open, no waiting when you jump to a line,
# works without internet. A long video is cut into parts (12 minutes each by default).
# The subtitles are YouTube's own Chinese captions, so nothing is read from the picture.
# For your own study only: the video belongs to its maker, so keep it in your own folders.
#
# Usage:
#   tools/yt_get.sh "https://www.youtube.com/watch?v=..." [minutes per part]
#   tools/yt_get.sh video.mp4 video.srt "Short title" [minutes per part]   (a file you already have)
#
# YouTube may ask to sign in ("confirm you're not a bot"). Then name the browser profile where
# you are signed in to YouTube, best one kept for this only:
#   YT_BROWSER="chrome:Profile 7" tools/yt_get.sh "https://..."     (or YT_BROWSER=safari)
# Only that profile's cookies are read, on this Mac, and they go to YouTube only. macOS asks for
# the Keychain password: press Allow, not Always Allow.
# Needs yt-dlp and ffmpeg (brew install yt-dlp ffmpeg). Ends by running make_srt.sh, which names
# the parts and sends them to the iPhone. Parts get no translation line by themselves (a long video
# is many AI calls): to translate one, remove its line from ".vi-skip" in the folder and run make_srt.sh.
set -euo pipefail
DIR="${SHADOW_DIR:-$HOME/Library/CloudStorage/OneDrive-Personal/Personal/projects/shadow/videos}"
HERE="$(cd "$(dirname "$0")" && pwd)"
# Its own work folder each run, so two runs never delete each other's download.
WORK="$(mktemp -d "${TMPDIR:-/tmp}/chinese-shadowing-yt.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$DIR"
[ $# -ge 1 ] || { sed -n '2,19p' "$0"; exit 1; }

if [ -f "$1" ]; then
  [ $# -ge 3 ] || { echo "usage: tools/yt_get.sh video.mp4 video.srt \"Short title\" [minutes]"; exit 1; }
  video="$1"; subs="$2"; title="$3"; mins="${4:-12}"
  id="$(basename "${video%.*}" | tr -c 'A-Za-z0-9_\n-' '_')"
else
  url="$1"; mins="${2:-12}"
  cookies=(); [ -n "${YT_BROWSER:-}" ] && cookies=(--cookies-from-browser "$YT_BROWSER")
  # 480p is enough on a phone and keeps a 2-hour video near 500 MB.
  yt-dlp ${cookies[@]+"${cookies[@]}"} --no-playlist \
    -f "bv*[height<=480][ext=mp4]+ba[ext=m4a]/b[height<=480][ext=mp4]/b[height<=480]" --merge-output-format mp4 \
    --write-subs --write-auto-subs --sub-langs "zh-Hans,zh-CN,zh,zh-Hant,zh-TW" --convert-subs srt \
    --print-to-file "%(id)s" "$WORK/id.txt" --print-to-file "%(title)s" "$WORK/title.txt" \
    -o "$WORK/full.%(ext)s" "$url"
  video="$WORK/full.mp4"; id="$(head -1 "$WORK/id.txt")"; title="$(head -1 "$WORK/title.txt" | cut -c1-60)"
  subs=""
  # Captions written by the channel come first (yt-dlp names them the same way, so take the
  # simplified Chinese one when there is a choice).
  for l in zh-Hans zh-CN zh zh-Hant zh-TW; do [ -f "$WORK/full.$l.srt" ] && { subs="$WORK/full.$l.srt"; break; }; done
  [ -n "$subs" ] || { echo "This video has no Chinese captions on YouTube. The video is at $video"; exit 1; }
fi

base="$(date +%Y%m%d)_yt-$id"
python3 "$HERE/subs/split.py" "$subs" "$mins" "$WORK" "$base" > "$WORK/parts.tsv"
total="$(wc -l < "$WORK/parts.tsv" | tr -d ' ')"
touch "$DIR/videos.tsv" "$DIR/.vi-skip"
while IFS=$'\t' read -r n start end; do
  out="$DIR/$base-p$n.mp4"
  # A part made by an earlier run that stopped half way is kept if it plays to its end.
  if [ -s "$out" ] && [ -f "$DIR/$base-p$n.srt" ] && ffprobe -v error -show_entries format=duration -of csv=p=0 "$out" >/dev/null 2>&1; then
    echo "== part $n of $total: already there"; continue
  fi
  echo "== part $n of $total"
  # Encoded again (not copied), so the cut is exact and the lines stay in time.
  ffmpeg -v error -y -ss "$start" -to "$end" -i "$video" -vf "scale=-2:'min(480,ih)'" \
    -c:v h264_videotoolbox -b:v 600k -c:a aac -b:a 64k -ac 1 -movflags +faststart "$WORK/part.mp4" < /dev/null
  # Made on this Mac first, then moved: writing straight into OneDrive can stall ("timed out").
  mv "$WORK/part.mp4" "$out"
  cp "$WORK/$base-p$n.srt" "$DIR/$base-p$n.srt"
  name="$base-p$n.mp4"
  secs="$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$out" | cut -d. -f1)"
  grep -v "^$name	" "$DIR/videos.tsv" > "$DIR/videos.tsv.new" || true
  printf '%s\t%s\t%s\t%s\n' "$name" "$(date +%-d/%-m)" "${secs:-0}" "$title ($((10#$n))/$total)" >> "$DIR/videos.tsv.new"
  mv "$DIR/videos.tsv.new" "$DIR/videos.tsv"
  grep -qxF "$name" "$DIR/.vi-skip" || echo "$name" >> "$DIR/.vi-skip"
done < "$WORK/parts.tsv"
"$HERE/make_srt.sh" "$DIR"
