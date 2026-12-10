#!/usr/bin/env python3
"""Vietnamese meaning for each subtitle line, through an AI model (called by make_srt.sh).

  translate.py prompt video.srt                    prints the request for the model
  translate.py apply video.srt answer.md out.srt   writes out.srt (same times, Vietnamese text)
                                                   and prints the short English title

The model gets every line at once, so it knows the context. It answers one line per number:
"12<tab>nghĩa tiếng Việt", and a first line "TITLE: Short English Title".
apply fails (exit 1, nothing written) when fewer than 8 in 10 lines came back.
"""
import re
import sys
import unicodedata


def cues(path):
    text = open(path, encoding="utf-8-sig").read().replace("\r", "")
    out = []
    for block in re.split(r"\n\s*\n", text):
        rows = [r for r in block.split("\n") if r.strip()]
        t = next((i for i, r in enumerate(rows) if "-->" in r), None)
        if t is None:
            continue
        words = " ".join(rows[t + 1:]).strip()
        if words:
            out.append((rows[t].strip(), words))
    return out


def prompt(path):
    rows = cues(path)
    print(
        "These are the subtitle lines of one Chinese video, in order, one per row: number, tab, text.\n"
        "The text was read from the picture by a machine, so a character can be wrong: use the context.\n"
        "Translate every line into natural spoken Vietnamese, for a learner of Chinese. Keep each line's\n"
        "meaning in its own row (do not merge or move lines), even when a sentence runs over many rows.\n"
        "Keep names of people as they are usually written in Vietnamese (鲁迅 = Lỗ Tấn).\n\n"
        "Answer with only this, no other text, no code block:\n"
        "TITLE: a short English title for the video (2 to 4 words, Title Case, no punctuation)\n"
        "then one row per line: the same number, a tab, the Vietnamese.\n"
        "Do not run commands, do not read or write files.\n"
    )
    for i, (_, words) in enumerate(rows, 1):
        print(f"{i}\t{words}")


def apply(src, answer, dst):
    rows = cues(src)
    title, vi = "", {}
    # One form for Vietnamese letters with marks, so every font draws them right.
    for line in unicodedata.normalize("NFC", open(answer, encoding="utf-8").read()).replace("\r", "").split("\n"):
        line = line.strip().strip("`")
        m = re.match(r"^TITLE\s*[:：]\s*(.+)$", line, re.I)
        if m:
            title = re.sub(r'[\t"*]', "", m.group(1)).strip()[:40]
            continue
        m = re.match(r"^(\d+)\s*[\t|.:：)]\s*(.+)$", line) or re.match(r"^(\d+)\s+(.+)$", line)
        if m and 1 <= int(m.group(1)) <= len(rows):
            vi[int(m.group(1))] = m.group(2).strip()
    if not rows or len(vi) < 0.8 * len(rows):
        sys.stderr.write(f"translate: only {len(vi)} of {len(rows)} lines came back\n")
        return 1
    with open(dst, "w", encoding="utf-8") as f:
        n = 0
        for i, (time, _) in enumerate(rows, 1):
            if i in vi:
                n += 1
                f.write(f"{n}\n{time}\n{vi[i]}\n\n")
    print(title)
    return 0


if __name__ == "__main__":
    a = sys.argv[1:]
    if len(a) == 2 and a[0] == "prompt":
        prompt(a[1])
    elif len(a) == 4 and a[0] == "apply":
        sys.exit(apply(a[1], a[2], a[3]))
    else:
        sys.stderr.write(__doc__)
        sys.exit(2)
