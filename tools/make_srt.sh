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

# Send new videos to the iPhone through Scriptable's iCloud folder.
SCRIPTABLE="$HOME/Library/Mobile Documents/iCloud~dk~simonbs~Scriptable/Documents"
SENT="$DIR/.sent-to-iphone"
if [ -d "$SCRIPTABLE" ]; then
  mkdir -p "$SCRIPTABLE/Chinese Shadowing"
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
