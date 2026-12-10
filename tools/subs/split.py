#!/usr/bin/env python3
"""Cuts the subtitles of a long video into parts (called by long_video.sh).

  split.py video.srt minutes outdir base

Writes outdir/base-p01.srt, base-p02.srt ... with times that start at 0 in every part, and
prints one row per part: "01<tab>start seconds<tab>end seconds". A part ends at the quiet
moment between two lines that is closest to its length, never in the middle of a line.
Captions made by YouTube itself repeat the line before: such repeats are removed.
"""
import re
import sys


def secs(t):
    h, m, s = t.replace(",", ".").split(":")
    return int(h) * 3600 + int(m) * 60 + float(s)


def stamp(x):
    x = max(0.0, x)
    ms = int(round(x * 1000))
    return "%02d:%02d:%02d,%03d" % (ms // 3600000, ms // 60000 % 60, ms // 1000 % 60, ms % 1000)


def cues(path):
    text = open(path, encoding="utf-8-sig").read().replace("\r", "")
    out = []
    for block in re.split(r"\n\s*\n", text):
        rows = [r for r in block.split("\n") if r.strip()]
        t = next((i for i, r in enumerate(rows) if "-->" in r), None)
        if t is None:
            continue
        m = re.match(r"\s*([\d:,.]+)\s*-->\s*([\d:,.]+)", rows[t])
        if not m:
            continue
        s, e = secs(m.group(1)), secs(m.group(2))
        lines = [re.sub(r"<[^>]+>", "", r).strip() for r in rows[t + 1:]]
        lines = [r for r in lines if r]
        # YouTube's own captions: a cue shows the line before again, then the new one.
        if out and lines and lines[0] == out[-1][2].split("\n")[-1]:
            lines = lines[1:]
        if not lines or e - s < 0.05:
            continue
        out.append([s, e, "\n".join(lines)])
    return out


def main():
    path, minutes, outdir, base = sys.argv[1], float(sys.argv[2]), sys.argv[3], sys.argv[4]
    cs = cues(path)
    if not cs:
        sys.exit("no subtitle lines in " + path)
    size = minutes * 60
    parts, cur = [], [cs[0]]
    for c in cs[1:]:
        # Close the part at the first line that starts after its length is reached.
        if c[0] - cur[0][0] >= size:
            parts.append(cur)
            cur = [c]
        else:
            cur.append(c)
    # A short last part (under a third of the length) joins the one before.
    if parts and cur[-1][1] - cur[0][0] < size / 3:
        parts[-1].extend(cur)
    else:
        parts.append(cur)
    for n, p in enumerate(parts, 1):
        start = 0.0 if n == 1 else max(0.0, p[0][0] - 0.5)
        end = p[-1][1] + 0.5
        with open("%s/%s-p%02d.srt" % (outdir, base, n), "w", encoding="utf-8") as f:
            for i, (s, e, t) in enumerate(p, 1):
                f.write("%d\n%s --> %s\n%s\n\n" % (i, stamp(s - start), stamp(e - start), t))
        print("%02d\t%.3f\t%.3f" % (n, start, end))


main()
