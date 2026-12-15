#!/bin/bash
# Makes the .srt for every video in the Chinese Shadowing folder that has none yet.
# It reads the subtitles burned into the picture (Red Note videos have them) with Apple Vision,
# which is built into macOS: nothing to download, nothing sent online. Needs ffmpeg (brew).
# Then it copies each video and its .srt once to iCloud Drive > Scriptable > Chinese Shadowing,
# where the iPhone app lists them (My videos). The names it has sent are kept in ".sent-to-iphone",
# so a video you delete on the iPhone is not sent again. To send one again, remove its line there.
# Usage: tools/make_srt.sh ["folder"]   (default: OneDrive > Personal > projects > shadow > videos)
set -euo pipefail
DIR="${1:-$HOME/Library/CloudStorage/OneDrive-Personal/Personal/projects/shadow/videos}"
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
  # A video still being written (or broken) is skipped, so the other videos still go to the iPhone.
  if ! ffmpeg -v error -y -i "$v" -vf "fps=4,crop=iw:ih*0.4:0:ih*0.6,scale=960:-1" -q:v 3 "$WORK/frames/%06d.jpg" < /dev/null; then
    echo "   cannot read this video now: skipped"; continue
  fi
  "$WORK/ocr" "$WORK/frames" > "$WORK/ocr.jsonl"
  python3 "$HERE/subs/cues.py" "$WORK/ocr.jsonl" "$base.srt" 4
done
rm -rf "$WORK/frames"

# Vietnamese meaning of each line, and a short English title, from an AI model: one call a video.
# It writes "<video>.vi.srt" (same times, Vietnamese text); the app shows it under each line.
# Models are tried in order until one answers (SHADOW_AI, "|" between them; each is the
# arguments of ask-agent). No ask-agent on this Mac: no Vietnamese, and the app shows the file name.
AI="${SHADOW_AI:-opencode -m opencode-go/kimi-k3.1-pro|codex}"
SOURCES="$DIR/.vi-source"   # file name, md5 of the .srt its Vietnamese was made from (last row wins)
touch "$SOURCES"
for v in "$DIR"/*.mp4 "$DIR"/*.mov "$DIR"/*.m4v; do
  name="$(basename "$v")"; base="${v%.*}"
  [ -f "$base.srt" ] || continue
  # Vietnamese is there. If the Chinese subtitles were changed after it was made, say so once:
  # the Vietnamese is not made again by itself (that would throw away fixes made by hand).
  if [ -f "$base.vi.srt" ]; then
    sum="$(md5 -q "$base.srt")"
    was="$(awk -F'\t' -v n="$name" '$1 == n { v = $2 } END { print v }' "$SOURCES")"
    if [ "$was" != "$sum" ]; then
      [ -n "$was" ] && echo "note: $name: the subtitles changed after the Vietnamese was made. Check $(basename "$base").vi.srt, or delete it to translate again."
      printf '%s\t%s\n' "$name" "$sum" >> "$SOURCES"
    fi
    continue
  fi
  # Parts of a long video (tools/long_video.sh) are listed in ".vi-skip": no AI call for them.
  if [ -f "$DIR/.vi-skip" ] && grep -qxF "$name" "$DIR/.vi-skip"; then continue; fi
  command -v ask-agent >/dev/null 2>&1 || { echo "no ask-agent: no Vietnamese for $name"; continue; }
  ask="$(python3 "$HERE/subs/translate.py" prompt "$base.srt")"
  IFS='|' read -ra routes <<< "$AI"
  for route in "${routes[@]}"; do
    echo "== Vietnamese for $name ($route)"
    # shellcheck disable=SC2086
    run="$(ask-agent $route --no-context --timeout 600 --label "translate video" "$ask" 2>&1 | sed -n 's/^ask-agent: .* folder \(.*\)$/\1/p' | tail -1)" || true
    if [ -n "$run" ] && [ -s "$run/answer.md" ] && python3 "$HERE/subs/translate.py" apply "$base.srt" "$run/answer.md" "$base.vi.srt" > "$WORK/title.txt"; then
      cp "$WORK/title.txt" "$base.title.tmp"
      printf '%s\t%s\n' "$name" "$(md5 -q "$base.srt")" >> "$SOURCES"
      break
    fi
    echo "   no answer from $route"
  done
done

# The name of each video in the app: "day/month · length · short English title".
# Kept in videos.tsv (file name, day/month, seconds, title; tabs between). You can edit the titles.
# The day is in the file name when it starts with yyyymmdd (a phone upload), else the file's date.
INDEX="$DIR/videos.tsv"
touch "$INDEX"
for v in "$DIR"/*.mp4 "$DIR"/*.mov "$DIR"/*.m4v; do
  name="$(basename "$v")"; base="${v%.*}"
  [ -f "$base.srt" ] || continue
  title=""; if [ -f "$base.title.tmp" ]; then title="$(head -1 "$base.title.tmp")"; rm -f "$base.title.tmp"; fi
  if cut -f1 "$INDEX" | grep -qxF "$name"; then
    # Already named. A title that came only now (the AI call failed last time) fills an empty one.
    if [ -n "$title" ]; then
      awk -F'\t' -v OFS='\t' -v n="$name" -v t="$title" '$1 == n && $4 == "" { $4 = t } { print $1, $2, $3, $4 }' "$INDEX" > "$INDEX.new" && mv "$INDEX.new" "$INDEX"
    fi
    continue
  fi
  if [[ "$name" =~ ^(20[0-9]{2})([0-9]{2})([0-9]{2})[_-] ]]; then day="$((10#${BASH_REMATCH[3]}))/$((10#${BASH_REMATCH[2]}))"
  else day="$(date -r "$v" +%-d/%-m)"; fi
  secs="$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$v" | cut -d. -f1)"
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
    [ -f "$base.vi.srt" ] && cp "$base.vi.srt" "$SCRIPTABLE/Chinese Shadowing/"
    echo "$name" >> "$SENT"
    echo "sent to iPhone: $name"
  done
  # Files made or changed after the video was sent (subtitles fixed, Vietnamese, pinyin fixes):
  # send them too, if the video is still in iCloud.
  for x in "$SCRIPTABLE/Chinese Shadowing"/*.[mM]*; do
    tb="$(basename "${x%.*}")"
    for t in "$DIR/$tb.srt" "$DIR/$tb.vi.srt" "$DIR/$tb.pinyin.tsv"; do
      [ -f "$t" ] || continue
      cmp -s "$t" "$SCRIPTABLE/Chinese Shadowing/$(basename "$t")" || { cp "$t" "$SCRIPTABLE/Chinese Shadowing/"; echo "sent: $(basename "$t")"; }
    done
  done
else
  echo "iCloud Drive > Scriptable is not on this Mac: videos not sent to the iPhone"
fi
echo "done"
