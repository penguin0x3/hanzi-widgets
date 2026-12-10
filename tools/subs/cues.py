"""Turn OCR lines (one JSON line per frame, frames at FPS) into .srt cues.
A cue is a run of frames that show (nearly) the same subtitle text."""
import json, re, sys, difflib
from collections import Counter

FPS = float(sys.argv[3]) if len(sys.argv) > 3 else 4.0
CJK = re.compile(r"[㐀-鿿]")


def frame_text(items, static):
    # Subtitle: Chinese text near the horizontal centre; lower lines last. Drop text that is on screen all the time.
    lines = [i for i in items if CJK.search(i["s"]) and abs(i["x"] - 0.5) < 0.25 and i["s"] not in static]
    lines.sort(key=lambda i: -i["y"])
    return " ".join(i["s"].strip() for i in lines).strip()


def similar(a, b):
    return a == b or difflib.SequenceMatcher(None, a, b).ratio() >= 0.8


def ts(sec):
    ms = int(round(sec * 1000))
    return "%02d:%02d:%02d,%03d" % (ms // 3600000, ms // 60000 % 60, ms // 1000 % 60, ms % 1000)


frames = [json.loads(l) for l in open(sys.argv[1], encoding="utf-8")]
frames.sort(key=lambda f: f["f"])
count = Counter(i["s"] for f in frames for i in f["t"])
static = {s for s, n in count.items() if n > len(frames) * 0.5}

cues = []  # [start_frame, end_frame, [texts]]
for k, f in enumerate(frames):
    t = frame_text(f["t"], static)
    if not t:
        continue
    if cues and k - cues[-1][1] <= 2 and similar(t, cues[-1][2][-1]):
        cues[-1][1] = k
        cues[-1][2].append(t)
    else:
        cues.append([k, k, [t]])

out, n = [], 0
for a, b, texts in cues:
    if b - a + 1 < 2:  # shorter than half a second: a fade or a misread
        continue
    text = Counter(texts).most_common(1)[0][0]
    n += 1
    out.append("%d\n%s --> %s\n%s\n" % (n, ts(a / FPS), ts((b + 1) / FPS), text))
open(sys.argv[2], "w", encoding="utf-8").write("\n".join(out))
print(n, "cues,", len(static), "static texts dropped:", list(static)[:3])
