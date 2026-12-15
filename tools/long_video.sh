#!/bin/bash
# Puts a long video you saved yourself (for example a YouTube talk) in My videos, cut into parts
# (12 minutes each by default), so it opens fast and a jump to a line does not wait.
# This script downloads nothing: you save the video, it does the rest on this Mac.
#
# How:
#   1. Save the video as .mp4 in OneDrive > Personal > projects > shadow > videos > long  (480p is enough).
#   2. If you can also get its Chinese subtitles as .srt, save them there with the same name
#      ("talk.mp4" and "talk.srt"). Without an .srt the script reads the subtitles printed on the
#      picture, like make_srt.sh does (slow for a long video, and only if the video shows them).
#   3. Run:  tools/long_video.sh [minutes per part]
# The file name becomes the title: "talk.mp4" gives "talk (1/9)", "talk (2/9)" ...
# A finished video moves to long/done, so it is not cut again. Ends by running make_srt.sh, which
# sends the parts to the iPhone. Parts get no translation line by themselves (a long video is many
# AI calls): to translate one, remove its line from ".vi-skip" in the folder and run make_srt.sh.
set -euo pipefail
DIR="${SHADOW_DIR:-$HOME/Library/CloudStorage/OneDrive-Personal/Personal/projects/shadow/videos}"
HERE="$(cd "$(dirname "$0")" && pwd)"
mins="${1:-12}"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/chinese-shadowing-long.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$DIR/long/done"
touch "$DIR/videos.tsv" "$DIR/.vi-skip"
shopt -s nullglob nocaseglob
found=0
for video in "$DIR/long"/*.mp4 "$DIR/long"/*.mov "$DIR/long"/*.m4v; do
  found=1
  stem="$(basename "${video%.*}")"; subs="${video%.*}.srt"
  title="$(printf '%s' "$stem" | cut -c1-60)"
  id="$(printf '%s' "$stem" | tr -c 'A-Za-z0-9_-' '_' | cut -c1-40)"
  echo "== $stem"
  if [ ! -f "$subs" ]; then
    echo "   no .srt next to it: reading the subtitles on the picture (2 frames a second)"
    if [ ! -x "$WORK/ocr" ]; then swiftc -O "$HERE/subs/ocr.swift" -o "$WORK/ocr"; fi
    rm -rf "$WORK/frames"; mkdir -p "$WORK/frames"
    ffmpeg -v error -y -i "$video" -vf "fps=2,crop=iw:ih*0.4:0:ih*0.6,scale=960:-1" -q:v 3 "$WORK/frames/%06d.jpg" < /dev/null
    "$WORK/ocr" "$WORK/frames" > "$WORK/ocr.jsonl"
    subs="$WORK/read.srt"
    python3 "$HERE/subs/cues.py" "$WORK/ocr.jsonl" "$subs" 2
    rm -rf "$WORK/frames"
  fi
  base="$(date +%Y%m%d)_long-$id"
  if ! python3 "$HERE/subs/split.py" "$subs" "$mins" "$WORK" "$base" > "$WORK/parts.tsv"; then
    echo "   no subtitle lines found: left in long/, nothing made"; continue
  fi
  total="$(wc -l < "$WORK/parts.tsv" | tr -d ' ')"
  while IFS=$'\t' read -r n start end; do
    out="$DIR/$base-p$n.mp4"; name="$base-p$n.mp4"
    echo "   part $n of $total"
    # Encoded again (not copied), so the cut is exact and the lines stay in time.
    ffmpeg -v error -y -ss "$start" -to "$end" -i "$video" -vf "scale=-2:'min(480,ih)'" \
      -c:v h264_videotoolbox -b:v 600k -c:a aac -b:a 64k -ac 1 -movflags +faststart "$WORK/part.mp4" < /dev/null
  # Made on this Mac first, then moved: writing straight into OneDrive can stall ("timed out").
  mv "$WORK/part.mp4" "$out"
    cp "$WORK/$base-p$n.srt" "$DIR/$base-p$n.srt"
    secs="$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$out" | cut -d. -f1)"
    grep -v "^$name	" "$DIR/videos.tsv" > "$DIR/videos.tsv.new" || true
    printf '%s\t%s\t%s\t%s\n' "$name" "$(date +%-d/%-m)" "${secs:-0}" "$title ($((10#$n))/$total)" >> "$DIR/videos.tsv.new"
    mv "$DIR/videos.tsv.new" "$DIR/videos.tsv"
    grep -qxF "$name" "$DIR/.vi-skip" || echo "$name" >> "$DIR/.vi-skip"
  done < "$WORK/parts.tsv"
  mv "$video" "$DIR/long/done/"; [ -f "${video%.*}.srt" ] && mv "${video%.*}.srt" "$DIR/long/done/"
done
[ "$found" = 1 ] || { echo "No video in $DIR/long"; exit 0; }
"$HERE/make_srt.sh" "$DIR"
