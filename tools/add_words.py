"""Add the words in tools/extra-words.txt to the level files.

Usage: python3 tools/add_words.py <data dir>
Run it after build_data.py. Pinyin and meanings come from dict.txt (CC-CEDICT)
unless the line gives them. The example is a Tatoeba sentence already in the
level files where the word stands alone (the sentence is split into words by
longest match in dict.txt from the left and from the right, and both must
agree, so 停 does not match 停止 and 写作 does not match 没写作业), shortest first.
A word already in any level file is skipped, so running it twice is safe.
"""
import json, sys
from pathlib import Path

DATA = Path(sys.argv[1])
HERE = Path(__file__).parent
LEVELS = ["hsk1-2", "hsk3", "hsk4", "hsk5"]

dic = {}
for line in (DATA / "dict.txt").read_text(encoding="utf-8").splitlines():
    p = line.split("\t")
    if len(p) >= 3 and p[0] not in dic:
        dic[p[0]] = p

LONGEST = max(len(k) for k in dic)

def words_of(text):
    out, i = [], 0
    while i < len(text):
        for n in range(min(LONGEST, len(text) - i), 0, -1):
            if n == 1 or text[i:i + n] in dic:
                out.append(text[i:i + n]); i += n; break
    return out

def words_from_right(text):
    out, j = [], len(text)
    while j > 0:
        for n in range(min(LONGEST, j), 0, -1):
            if n == 1 or text[j - n:j] in dic:
                out.append(text[j - n:j]); j -= n; break
    return out

files = {lv: json.loads((DATA / f"{lv}.json").read_text(encoding="utf-8")) for lv in LEVELS}
have = {w["hanzi"] for f in files.values() for w in f["words"]}
examples = sorted({json.dumps(w["example"], ensure_ascii=False) for f in files.values() for w in f["words"] if "example" in w}, key=len)
examples = [json.loads(e) for e in examples]

added, problems = {lv: 0 for lv in LEVELS}, []
for raw in (HERE / "extra-words.txt").read_text(encoding="utf-8").splitlines():
    if not raw.strip() or raw.startswith("#"):
        continue
    parts = [x.strip() for x in raw.split("|")] + ["", "", ""]
    lv, hanzi, py, mean, short = parts[:5]
    if lv not in files:
        problems.append(f"unknown level: {raw}"); continue
    if hanzi in have:
        continue
    d = dic.get(hanzi)
    if not d and not (py and mean):
        problems.append(f"not in dict.txt and no pinyin/meaning: {hanzi}"); continue
    senses = [s.strip() for s in (mean or d[2]).split(";") if s.strip()]
    w = {"hanzi": hanzi, "pinyin": py or d[1], "short": short or "; ".join(senses[:2]), "senses": senses}
    if len(w["short"]) > 30:
        problems.append(f"short meaning over 30 chars, add one in extra-words.txt: {hanzi}")
    if d and len(d) > 3 and d[3]:
        w["measure"] = d[3]
    ex = next((e for e in examples if hanzi in e["zh"] and hanzi in words_of(e["zh"]) and hanzi in words_from_right(e["zh"])), None)
    if ex:
        w["example"] = ex
    files[lv]["words"].append(w)
    have.add(hanzi)
    added[lv] += 1

for lv, f in files.items():
    if added[lv]:
        (DATA / f"{lv}.json").write_text(json.dumps(f, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print("added:", added)
for p in problems:
    print("problem:", p)
