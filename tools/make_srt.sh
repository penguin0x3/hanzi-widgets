#!/bin/bash
# Makes the .srt for every video in the Chinese Shadowing folder that has none yet.
# It reads the subtitles burned into the picture (Red Note videos have them) with Apple Vision,
# which is built into macOS: nothing to download, nothing sent online. Needs ffmpeg (brew).
# Then it copies each video and its .srt once to iCloud Drive > Scriptable > Chinese Shadowing,
# where the iPhone app lists them (My videos). The names it has sent are kept in ".sent-to-iphone",
# so a video you delete on the iPhone is not sent again. To send one again, remove its line there.
# Usage: tools/make_srt.sh ["folder"]   (default: OneDrive > Chinese Shadowing)
set -euo pipefail
DIR="${1:-$HOME/Library/CloudStorage/OneDrive-Personal/Chinese Shadowing}"
HERE="$(cd "$(dirname "$0")" && pwd)"
WORK="${TMPDIR:-/tmp}/chinese-shadowing-ocr"
mkdir -p "$WORK"
if [ ! -x "$WORK/ocr" ] || [ "$HERE/subs/ocr.swift" -nt "$WORK/ocr" ]; then
  swiftc -O "$HERE/subs/ocr.swift" -o "$WORK/ocr"
fi
shopt -s nullglob nocaseglob
for v in "$DIR"/*.mp4 "$DIR"/*.mov "$DIR"/*.m4v; do
  base="${v%.*}"
  if [ -f "$base.srt" ] || [ -f "$base.SRT" ]; then continue; fi
  echo "== $(basename "$v")"
  rm -rf "$WORK/frames"; mkdir -p "$WORK/frames"
  # 4 frames a second, only the lower 40% of the picture (where subtitles are).
  ffmpeg -v error -y -i "$v" -vf "fps=4,crop=iw:ih*0.4:0:ih*0.6,scale=960:-1" -q:v 3 "$WORK/frames/%06d.jpg"
  "$WORK/ocr" "$WORK/frames" > "$WORK/ocr.jsonl"
  python3 "$HERE/subs/cues.py" "$WORK/ocr.jsonl" "$base.srt" 4
done
rm -rf "$WORK/frames"

# The name of each video in the app: "day/month · length · short English title".
# Kept in videos.tsv (file name, day/month, seconds, title; tabs between). You can edit the titles.
# The day is in the file name when it starts with yyyymmdd (a phone upload), else the file's date.
# The title comes from another AI model through ask-agent when that is on this Mac; if not, it
# stays empty and the app shows the file name.
INDEX="$DIR/videos.tsv"
touch "$INDEX"
for v in "$DIR"/*.mp4 "$DIR"/*.mov "$DIR"/*.m4v; do
  name="$(basename "$v")"; base="${v%.*}"
  [ -f "$base.srt" ] || continue
  if cut -f1 "$INDEX" | grep -qxF "$name"; then continue; fi
  if [[ "$name" =~ ^(20[0-9]{2})([0-9]{2})([0-9]{2})[_-] ]]; then day="$((10#${BASH_REMATCH[3]}))/$((10#${BASH_REMATCH[2]}))"
  else day="$(date -r "$v" +%-d/%-m)"; fi
  secs="$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$v" | cut -d. -f1)"
  title=""
  if command -v ask-agent >/dev/null 2>&1; then
    lines="$(grep -v -e '^[0-9]*$' -e '-->' "$base.srt" | grep . | head -20 | tr '\n' ' ')"
    run="$(ask-agent codex --no-context --timeout 120 --label "video title" "Give a short English title (2 to 4 words, Title Case, no quotes, no punctuation) for a Chinese video that starts with these subtitle lines. Print only the title on one line, nothing else. Do not run commands or write files.

$lines" 2>&1 | sed -n 's/^ask-agent: .* folder \(.*\)$/\1/p' | tail -1)" || true
    if [ -n "$run" ] && [ -f "$run/answer.md" ]; then title="$(grep . "$run/answer.md" | tail -1 | tr -d '\t"' | cut -c1-40 || true)"; fi
  fi
  printf '%s\t%s\t%s\t%s\n' "$name" "$day" "${secs:-0}" "$title" >> "$INDEX"
  echo "named: $name = $day, ${secs:-0} s, ${title:-(no title)}"
done

# Send new videos to the iPhone through Scriptable's iCloud folder.
SCRIPTABLE="${SHADOW_ICLOUD:-$HOME/Library/Mobile Documents/iCloud~dk~simonbs~Scriptable/Documents}"
SENT="$DIR/.sent-to-iphone"
if [ -d "$SCRIPTABLE" ]; then
  mkdir -p "$SCRIPTABLE/Chinese Shadowing"
  cp "$INDEX" "$SCRIPTABLE/Chinese Shadowing/videos.tsv"
  touch "$SENT"
  for v in "$DIR"/*.mp4 "$DIR"/*.mov "$DIR"/*.m4v; do
    name="$(basename "$v")"; base="${v%.*}"
    [ -f "$base.srt" ] || continue
    if grep -qxF "$name" "$SENT"; then continue; fi
    cp "$v" "$base.srt" "$SCRIPTABLE/Chinese Shadowing/"
    echo "$name" >> "$SENT"
    echo "sent to iPhone: $name"
  done
else
  echo "iCloud Drive > Scriptable is not on this Mac: videos not sent to the iPhone"
fi
echo "done"
