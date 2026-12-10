// ---------- Chinese Shadowing: the script (input, captions, lessons, library, page actions) ----------
// Lessons live in iCloud Drive > Scriptable > shadow/<video id>.json, settings in shadow/settings.json.
const fm = FileManager.iCloud();
const DOCS = fm.documentsDirectory();
const DIR = fm.joinPath(DOCS, "shadow");
const SETTINGS_FILE = fm.joinPath(DIR, "settings.json");
const MYWORDS = fm.joinPath(DOCS, "mywords.txt");
const THEME_FILE = fm.joinPath(fm.joinPath(DOCS, "hanzi-write"), "theme.txt");
const THEMES = {
  green: { bg: "#EEF7E8", fg: "#1E2A22", accent: "#108652", accent2: "#97DF67", muted: "#6B7F72" },
  coral: { bg: "#DED9D3", fg: "#1F2633", accent: "#3E5889", accent2: "#EF6A45", muted: "#6E6A66" },
};
const SHADOW_DEFAULTS = { showPinyin: true, showHanzi: true, showVi: true, speed: 1, shadow: false, gap: 1 };
// The page is loaded with this base URL, so the YouTube player sees a normal web origin.
const PAGE_BASE = "https://localhost";
// Shown in the library, so you can see which version the phone runs.
const VERSION = "2026-12-10 z3";

if (!fm.fileExists(DIR)) fm.createDirectory(DIR, true);

// null: the file is not there (or could not be read, when strict is false).
// With strict, a file that is there but cannot be read throws, so it is never overwritten by mistake.
async function readText(p, strict) {
  if (!fm.fileExists(p)) return null;
  try { await fm.downloadFileFromiCloud(p); return fm.readString(p); } catch (e) { if (strict) throw e; return null; }
}
async function readJSON(p, fallback) {
  const t = await readText(p);
  if (!t) return fallback;
  try { return JSON.parse(t); } catch (e) { return fallback; }
}
const lessonPath = id => fm.joinPath(DIR, id + ".json");
// Keep only lines that can be played and shown; null when nothing is left.
function cleanLesson(l, id) {
  if (!l || !Array.isArray(l.lines)) return null;
  const lines = l.lines.filter(x => x && isFinite(x.s) && isFinite(x.e) && Array.isArray(x.w) &&
    x.w.every(w => Array.isArray(w) && typeof w[0] === "string"));
  if (!lines.length) return null;
  const last = Number(l.last);
  return Object.assign({}, l, { id: id || l.id, title: String(l.title || id || ""), lines, last: last >= 0 && last < lines.length ? Math.floor(last) : 0 });
}
async function loadLesson(id) {
  return cleanLesson(await readJSON(lessonPath(id), null), id);
}
const saveLesson = l => fm.writeString(lessonPath(l.id), JSON.stringify(l));
const saveSettings = s => fm.writeString(SETTINGS_FILE, JSON.stringify(s));

// A list to pick from, as a table: every row has the same font, a title and a small grey line
// under it. (An Alert makes long button names smaller, so a list of videos looked uneven.)
// rows: [{ title, subtitle, red }]. Returns the row number, or -1 when the list is closed.
async function pickRow(title, message, rows) {
  const table = new UITable();
  table.showSeparators = true;
  const head = new UITableRow();
  head.isHeader = true;
  head.height = message ? 70 : 50;
  const hc = head.addText(title, message || "");
  hc.titleFont = Font.boldSystemFont(20);
  hc.subtitleFont = Font.systemFont(13);
  hc.subtitleColor = Color.gray();
  table.addRow(head);
  let picked = -1;
  rows.forEach((r, n) => {
    const row = new UITableRow();
    row.height = r.subtitle ? 58 : 48;
    const c = row.addText(r.title, r.subtitle || "");
    c.titleFont = Font.systemFont(17);
    c.subtitleFont = Font.systemFont(13);
    c.subtitleColor = Color.gray();
    if (r.red) c.titleColor = Color.red();
    row.dismissOnSelect = true;
    row.onSelect = () => { picked = n; };
    table.addRow(row);
  });
  await table.present(false);
  return picked;
}

async function info(title, message) {
  const a = new Alert();
  a.title = title;
  a.message = message || "";
  a.addAction("OK");
  await a.present();
}

// ---------- dictionary (dict.txt, the same file Hourly Words and Write use) ----------
const DICT_URL = "https://raw.githubusercontent.com/penguin0x3/hanzi-widgets/main/data/dict.txt";
let dictText = null, dictMap = null;
async function getDict() {
  if (dictText) return dictText;
  const p = fm.joinPath(DOCS, "dict.txt");
  dictText = await readText(p);
  if (!dictText || dictText.length < 100000) {
    try {
      const r = new Request(DICT_URL);
      r.timeoutInterval = 60;
      const t = await r.loadString();
      if (t && t.length > 100000) { fm.writeString(p, t); dictText = t; }
    } catch (e) {}
  }
  if (!dictText || dictText.length < 100000) dictText = "";
  return dictText;
}
async function getDictMap() {
  if (!dictMap) dictMap = buildDict(await getDict());
  return dictMap;
}
// Every "word<TAB>pinyin<TAB>meanings" line for a word (some words have 2 or 3 readings).
function dictEntries(dict, word) {
  const out = [];
  if (!dict || !word) return out;
  let i = dict.startsWith(word + "\t") ? 0 : dict.indexOf("\n" + word + "\t");
  while (i >= 0 && out.length < 4) {
    const start = dict[i] === "\n" ? i + 1 : i;
    const end = dict.indexOf("\n", start);
    const p = dict.slice(start, end < 0 ? undefined : end).split("\t");
    out.push({ pinyin: p[1] || "", meaning: p[2] || "" });
    i = end < 0 ? -1 : dict.indexOf("\n" + word + "\t", end);
  }
  return out;
}

// dict.txt keeps one reading per word, so common characters with several readings are listed here
// for "fix a reading" (long press a word).
const POLYPHONES = {
  "了": "le liǎo", "的": "de dí dì", "得": "de dé děi", "着": "zhe zháo zhuó zhāo", "地": "de dì", "行": "xíng háng",
  "长": "cháng zhǎng", "还": "hái huán", "重": "zhòng chóng", "好": "hǎo hào", "为": "wèi wéi", "便": "biàn pián",
  "觉": "jué jiào", "都": "dōu dū", "只": "zhǐ zhī", "种": "zhǒng zhòng", "干": "gàn gān", "少": "shǎo shào",
  "数": "shù shǔ", "教": "jiāo jiào", "应": "yīng yìng", "调": "diào tiáo", "发": "fā fà", "和": "hé huò hè hú",
  "差": "chà chā chāi", "当": "dāng dàng", "空": "kōng kòng", "乐": "lè yuè", "难": "nán nàn", "相": "xiāng xiàng",
  "看": "kàn kān", "要": "yào yāo", "给": "gěi jǐ", "背": "bèi bēi", "处": "chù chǔ", "角": "jiǎo jué",
  "量": "liàng liáng", "没": "méi mò", "藏": "cáng zàng", "转": "zhuǎn zhuàn", "假": "jiǎ jià", "降": "jiàng xiáng",
  "一": "yī yí yì", "不": "bù bú", "啊": "a ā á ǎ à", "吗": "ma má mǎ", "么": "me ma", "呢": "ne ní", "吧": "ba bā",
  "大": "dà dài", "中": "zhōng zhòng", "只要": "zhǐyào", "传": "chuán zhuàn", "朝": "cháo zhāo", "参": "cān shēn",
};
function readingOptions(dict, word, now) {
  const out = [];
  const add = (pinyin, meaning) => { if (pinyin && !out.some(o => o.pinyin === pinyin)) out.push({ pinyin, meaning: meaning || "" }); };
  for (const e of dictEntries(dict, word)) add(e.pinyin, e.meaning.split(";")[0]);
  for (const p of (POLYPHONES[word] || "").split(" ")) add(p, "");
  return out.filter(o => o.pinyin !== now).concat(out.filter(o => o.pinyin === now));
}

async function withReadings(lesson) {
  if (!lesson) return lesson;
  // Lessons from before version 2 kept spaces between characters and the video's own pinyin:
  // make them again from their text (the line where you stopped is kept).
  if ((Number(lesson.v) || 1) < 2) {
    const dict = await getDictMap();
    if (dict.size) {
      const text = lesson.lines.map(x => ({ s: x.s, e: x.e, t: x.w.map(w => w[0]).join("") }));
      const fresh = makeLesson({ id: lesson.id, title: lesson.title, source: lesson.source, track: lesson.track, lines: text }, dict, new Date());
      if (fresh.lines.length) {
        fresh.created = lesson.created || fresh.created;
        if (lesson.file) fresh.file = lesson.file;
        fresh.last = Math.min(lesson.last || 0, fresh.lines.length - 1);
        saveLesson(fresh);
        return fresh;
      }
    }
  }
  const cjk = /[\u3400-\u9fff]/;
  const bad = lesson.lines.filter(x => x.w.some(w => cjk.test(w[0]) && !w[1]));
  if (!bad.length) return lesson;
  const dict = await getDictMap();
  if (!dict.size) return lesson;
  for (const line of bad) {
    const tokens = segment(line.w.map(w => w[0]).join(""), dict);
    line.w = tokens.map((t, j) => [t, readingOf(tokens, j, dict)]);
  }
  delete lesson.fixH; delete lesson.fixes; // the words are new: pinyin fixes from the Mac go on again
  saveLesson(lesson);
  return lesson;
}
async function warnNoDict() {
  if ((await getDictMap()).size) return;
  await info("No pinyin yet", "The dictionary could not be downloaded, so this lesson has no pinyin. Open it again when online: the pinyin is added then.");
}

// ---------- my videos (your own video files, for example Red Note videos) ----------
// Videos and their .srt / .vtt sit in iCloud Drive > Scriptable > Chinese Shadowing (the Mac puts
// them there: tools/make_srt.sh). That folder is Scriptable's own, so the script can list it with
// no file picker. A file of another app (OneDrive, Google Drive) can not be read this way on iOS.
// When you open a video the first time, it is copied to Scriptable's folder on the iPhone, so it
// plays offline next time.
const VIDEO_EXT = /\.(mp4|mov|m4v)$/i;
const SUB_EXT = /\.(srt|vtt)$/i;
const local = FileManager.local();
const VIDEO_DIR = local.joinPath(local.documentsDirectory(), "shadow-video");
const INBOX = fm.joinPath(DOCS, "Chinese Shadowing");

// A stable 11-character id from the file name, so adding the same video again finds its lesson.
function fileId(name) {
  let h1 = 0x811c9dc5, h2 = 0x1505;
  for (const ch of name) { const c = ch.codePointAt(0); h1 = Math.imul(h1 ^ c, 16777619) >>> 0; h2 = (Math.imul(h2, 33) + c) >>> 0; }
  return ("v" + h1.toString(36) + h2.toString(36) + "0000000000").slice(0, 11);
}
const baseName = p => String(p).split("/").pop();
const errText = e => String((e && e.message) || e || "unknown error").slice(0, 200);
// A file in iCloud may not be on the iPhone yet: bring it down first.
async function fetchDown(p) {
  try { await fm.downloadFileFromiCloud(p); } catch (e) {}
}
// What the app sees of a file, for the error message: exists, downloaded, size in KB.
function fileState(p) {
  const yn = f => { try { return f() ? "yes" : "no"; } catch (e) { return "?"; } };
  let kb = "?";
  try { kb = String(local.fileSize(p)); } catch (e) {}
  return "exists " + yn(() => local.fileExists(p)) + ", downloaded " + yn(() => local.isFileDownloaded(p)) + ", " + kb + " KB";
}
// Read a text file. Tries 3 ways; an empty answer counts as a fail, so the next way is tried.
// lastError keeps the reason when all fail.
let lastError = "";
async function readAny(p) {
  await fetchDown(p);
  const why = [];
  const ways = [
    ["readString", () => local.readString(p)],
    ["iCloud readString", () => fm.readString(p)],
    ["Data", () => { const d = Data.fromFile(p); return d ? d.toRawString() : null; }],
  ];
  for (const [name, read] of ways) {
    try { const t = read(); if (t) return t; why.push(name + ": empty"); }
    catch (e) { why.push(name + ": " + errText(e)); }
  }
  lastError = fileState(p) + ". " + why.join("; ");
  return null;
}
// Copy the video. If copy() fails, read and write it.
// A copy of 0 KB counts as a fail.
async function copyAny(from, to) {
  await fetchDown(from);
  const ok = () => { try { return local.fileExists(to) && local.fileSize(to) > 0; } catch (e) { return false; } };
  const clear = () => { try { if (local.fileExists(to)) local.remove(to); } catch (e) {} };
  const why = [];
  const ways = [
    ["copy", () => local.copy(from, to)],
    ["read", () => { const d = local.read(from); if (!d) throw new Error("empty"); local.write(to, d); }],
    ["Data", () => { const d = Data.fromFile(from); if (!d) throw new Error("empty"); local.write(to, d); }],
  ];
  for (const [name, run] of ways) {
    clear();
    try { run(); if (ok()) return ""; why.push(name + ": empty copy"); }
    catch (e) { why.push(name + ": " + errText(e)); }
  }
  clear();
  return fileState(from) + ". " + why.join("; ");
}

// The videos in the iCloud folder, newest name first: { name, id, sub (its subtitle file or null) }.
function inboxVideos() {
  let names = [];
  try { if (!fm.fileExists(INBOX)) fm.createDirectory(INBOX, true); names = fm.listContents(INBOX); } catch (e) {}
  // A file that is still in the cloud can show as ".name.mp4.icloud".
  names = names.map(n => { const m = String(n).match(/^\.(.+)\.icloud$/); return m ? m[1] : String(n); });
  const subs = names.filter(n => SUB_EXT.test(n));
  // Newest name first; the parts of one long video ("...-p01.mp4", "...-p02.mp4") in their order.
  const key = n => { const m = n.match(/^(.*)-p(\d+)\.[^.]+$/); return m ? [m[1], Number(m[2])] : [n, 0]; };
  const order = (a, b) => { const x = key(a), y = key(b); return x[0] === y[0] ? x[1] - y[1] : (x[0] < y[0] ? 1 : -1); };
  return names.filter(n => VIDEO_EXT.test(n)).sort(order).map(name => {
    const base = name.replace(VIDEO_EXT, "").toLowerCase();
    return { name, id: fileId(name), sub: subs.find(x => x.replace(SUB_EXT, "").toLowerCase() === base) || null };
  });
}
// videos.tsv in the iCloud folder (made on the Mac by tools/make_srt.sh): one line per video,
// "file name <tab> day/month <tab> seconds <tab> short title". Gives the row its name:
// title "Balancing Money And Values", small line "10/12 · 4:37 · 10/133". No line for a video: its file name.
async function videoNames() {
  const map = {};
  const p = fm.joinPath(INBOX, "videos.tsv");
  await fetchDown(p);
  let text = "";
  try { if (fm.fileExists(p)) text = fm.readString(p) || ""; } catch (e) {}
  for (const line of text.split(/\r?\n/)) {
    const c = line.split("\t").map(x => x.trim());
    if (c.length < 2 || !c[0]) continue;
    const sec = Math.round(Number(c[2]) || 0);
    const parts = [];
    if (c[1]) parts.push(c[1]);
    if (sec > 0) parts.push(Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0"));
    const name = c[3] || c[0].replace(VIDEO_EXT, "");
    // name: the row's title; meta: day and length for the small line; full: the lesson's title.
    map[c[0].toLowerCase()] = { name, meta: parts.join(" · "), full: parts.concat(name).join(" · ") };
  }
  return map;
}
function removeInbox(name) {
  for (const n of [name, "." + name + ".icloud"]) try { const p = fm.joinPath(INBOX, n); if (fm.fileExists(p)) fm.remove(p); } catch (e) {}
}

// My videos: one row per video, tap to open. null = Back.
// Rows: the videos in the iCloud folder, then videos that are only on the iPhone now.
async function myVideos() {
  for (;;) {
    const lessons = (await listLessons()).filter(l => l.source === "video");
    const inbox = inboxVideos();
    const names = await videoNames();
    const rows = inbox.map(v => {
      const n = names[v.name.toLowerCase()] || { name: v.name.replace(VIDEO_EXT, ""), meta: "", full: v.name.replace(VIDEO_EXT, "") };
      return { v, l: lessons.find(l => l.id === v.id) || null, name: n.name, meta: n.meta, title: n.full };
    });
    for (const l of lessons) if (!rows.some(r => r.l === l)) rows.push({ v: null, l, name: l.title, meta: "", title: l.title });
    const list = rows.map(r => ({ title: r.name, subtitle: (r.meta ? r.meta + " · " : "") + (r.l ? (r.l.last + 1) + "/" + r.l.n : r.v.sub ? "new" : "no subtitles yet") }));
    if (rows.length) list.push({ title: "Delete a video", red: true });
    const i = await pickRow("My videos", rows.length ? "Tap a video.  Version " + VERSION : "No videos yet. On the Mac, run tools/make_srt.sh: it puts your videos and their subtitles in iCloud Drive > Scriptable > Chinese Shadowing.  Version " + VERSION, list);
    if (i < 0) return null;
    if (i < rows.length) {
      const r = rows[i];
      if (r.v && r.v.sub) { const l = await videoLesson(fm.joinPath(INBOX, r.v.name), fm.joinPath(INBOX, r.v.sub), r.title); if (l) return l; continue; }
      if (r.l) return await withReadings(await loadLesson(r.l.id));
      await info("No subtitles yet", "On the Mac, run tools/make_srt.sh. It makes the .srt of \"" + r.name + "\" and puts it next to the video.");
      continue;
    }
    const k = await pickRow("Delete which video?", "It is removed from the iPhone and from iCloud. The one in OneDrive on the Mac stays.", rows.map(r => ({ title: r.name, red: true })));
    if (k >= 0) {
      const r = rows[k];
      if (r.l) {
        const full = await loadLesson(r.l.id);
        try { if (full && full.file && local.fileExists(local.joinPath(VIDEO_DIR, full.file))) local.remove(local.joinPath(VIDEO_DIR, full.file)); } catch (e) {}
        fm.remove(lessonPath(r.l.id));
      }
      if (r.v) {
        removeInbox(r.v.name);
        // Its subtitle, Vietnamese and pinyin files go too, unless another video with the same
        // name (clip.mp4 and clip.mov) still uses them.
        const base = r.v.name.replace(VIDEO_EXT, "");
        const shared = inboxVideos().some(v => v.name.replace(VIDEO_EXT, "").toLowerCase() === base.toLowerCase());
        if (!shared) { if (r.v.sub) removeInbox(r.v.sub); removeInbox(base + ".vi.srt"); removeInbox(base + ".pinyin.tsv"); }
      }
    }
  }
}

// The Vietnamese meaning of each line: "<video name>.vi.srt" next to the video, made on the Mac by
// an AI model (tools/make_srt.sh). Same times as the subtitles, so a line takes the Vietnamese
// rows that start inside it. Returns true when the lesson changed.
function viCues(text) {
  const out = [];
  const sec = t => { const m = String(t).trim().match(/^(?:(\d+):)?(\d+):(\d+)[,.](\d+)/); return m ? (Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number("0." + m[4])) : NaN; };
  for (const block of String(text).replace(/^\uFEFF/, "").replace(/\r/g, "").split(/\n\s*\n/)) {
    const rows = block.split("\n").filter(r => r.trim());
    const t = rows.findIndex(r => r.includes("-->"));
    if (t < 0) continue;
    const s = sec(rows[t].split("-->")[0]), words = rows.slice(t + 1).join(" ").trim();
    if (isFinite(s) && words) out.push({ s, words });
  }
  return out;
}
async function addVietnamese(lesson, viPath) {
  await fetchDown(viPath);
  let text = "";
  try { if (fm.fileExists(viPath)) text = fm.readString(viPath) || ""; } catch (e) {}
  const hash = text ? fileId(text) : "";
  if (!text || lesson.viH === hash) return false; // none, or this file is already in the lesson
  const cues = viCues(text);
  if (!cues.length) return false;
  lesson.lines.forEach((line, i) => {
    const next = lesson.lines[i + 1];
    const end = next ? Math.max(line.s + 0.05, next.s - 0.05) : Infinity;
    const mine = cues.filter(c => (i === 0 || c.s >= line.s - 0.05) && c.s < end);
    if (mine.length) line.vi = mine.map(c => c.words).join(" "); else delete line.vi;
  });
  lesson.viH = hash;
  delete lesson.viN; // the old mark (the length of the file)
  return true;
}
const viFile = video => fm.joinPath(INBOX, baseName(video).replace(VIDEO_EXT, "") + ".vi.srt");

// Pinyin fixes from the Mac: "<video name>.pinyin.tsv" next to the video, one fix a row:
// "line number <tab> word <tab> pinyin". The dictionary gives a word one reading; a check by an AI
// model finds the lines where another reading is right (还 hái / huán). Returns true when the lesson changed.
async function addPinyinFixes(lesson, fixPath) {
  await fetchDown(fixPath);
  let text = null;
  try { if (fm.fileExists(fixPath)) text = fm.readString(fixPath) || ""; } catch (e) {}
  if (text === null) return false; // no file (or it is not here yet): leave the lesson as it is
  const hash = fileId(text);
  if (lesson.fixH === hash) return false; // this file is already in the lesson
  // Take the last file's fixes out first, so a row removed on the Mac is removed here too.
  for (const f of Array.isArray(lesson.fixes) ? lesson.fixes : []) {
    const w = lesson.lines[f[0]] && lesson.lines[f[0]].w[f[1]];
    if (w) w[1] = f[2];
  }
  lesson.fixes = [];
  for (const row of text.replace(/\r/g, "").split("\n")) {
    const c = row.split("\t").map(x => x.trim());
    const i = Number(c[0]) - 1, line = lesson.lines[i];
    if (!line || !c[1] || !c[2]) continue;
    line.w.forEach((w, j) => { if (w[0] === c[1]) { lesson.fixes.push([i, j, w[1]]); w[1] = c[2]; } });
  }
  lesson.fixH = hash;
  return true;
}
const fixFile = video => fm.joinPath(INBOX, baseName(video).replace(VIDEO_EXT, "") + ".pinyin.tsv");
const lineText = l => l.s + " " + l.e + " " + l.w.map(w => w[0]).join("");

// Make the lesson of a video in the iCloud folder (or open the one it has). Returns it, or null.
async function videoLesson(video, sub, title) {
  const name = baseName(video);
  const id = fileId(name);
  const file = id + (name.match(VIDEO_EXT) || [".mp4"])[0].toLowerCase();
  // The same video added again: open its lesson where you stopped.
  let old = await loadLesson(id);
  if (old && old.file && local.fileExists(local.joinPath(VIDEO_DIR, old.file))) {
    // Missing pinyin is filled in first (it makes those lines again), then the fixes go on top.
    old = await withReadings(old);
    let changed = false;
    if (title && old.title !== title) { old.title = title; changed = true; } // the name was changed on the Mac
    // The subtitle file was changed on the Mac (a wrong character fixed): make the lines again.
    // The line where you stopped is kept; pinyin you fixed by hand on changed files is not.
    const now = await readAny(sub);
    if (now && old.subH !== fileId(now)) {
      const dict = await getDictMap();
      const fresh = dict.size ? makeLesson({ id, title: old.title, source: "video", track: null, lines: normalizeLines(parseCaptions(now)).slice(0, 3000) }, dict, new Date()) : null;
      if (fresh && fresh.lines.length && fresh.lines.map(lineText).join("\n") !== old.lines.map(lineText).join("\n")) {
        old.lines = fresh.lines;
        old.last = Math.min(old.last || 0, old.lines.length - 1);
        delete old.viN; delete old.viH; delete old.fixH; delete old.fixes;
      }
      if (fresh) { old.subH = fileId(now); changed = true; }
    }
    if (await addVietnamese(old, viFile(video))) changed = true; // the Vietnamese came later, or was changed
    if (await addPinyinFixes(old, fixFile(video))) changed = true;
    if (changed) saveLesson(old);
    return old;
  }
  const text = await readAny(sub);
  if (!text) { await info("Could not read the subtitles", baseName(sub) + ": " + lastError + "\n\nIt may still be coming down from iCloud. Open the Files app, wait for it, then try again."); return null; }
  const lines = normalizeLines(parseCaptions(text)).slice(0, 3000);
  if (!lines.length) { await info("No lines found", "The subtitle file is empty or not .srt / .vtt."); return null; }
  let why = "";
  try {
    if (!local.fileExists(VIDEO_DIR)) local.createDirectory(VIDEO_DIR, true);
    const copy = local.joinPath(VIDEO_DIR, file);
    if (local.fileExists(copy)) local.remove(copy);
    why = await copyAny(video, copy);
  } catch (e) { why = errText(e); }
  if (why) {
    await info("Could not copy the video", baseName(video) + ": " + why + "\n\nIt may still be coming down from iCloud. Open the Files app, wait for it, then try again.");
    return null;
  }
  await warnNoDict();
  const lesson = makeLesson({ id, title: title || name.replace(VIDEO_EXT, ""), source: "video", track: null, lines }, await getDictMap(), new Date());
  lesson.file = file;
  lesson.subH = fileId(text);
  await addVietnamese(lesson, viFile(video));
  await addPinyinFixes(lesson, fixFile(video));
  saveLesson(lesson);
  return lesson;
}

// The page can only play a file that sits next to it: the page is written into the video folder.
// Returns the page file to load, or null.
async function videoPage(lesson, html) {
  const file = lesson.file || "";
  if (!file || !local.fileExists(local.joinPath(VIDEO_DIR, file))) {
    await info("Video not found", "The video of \"" + lesson.title + "\" is not on this iPhone any more. Delete it in My videos and add it again.");
    return null;
  }
  const page = local.joinPath(VIDEO_DIR, "practice.html");
  local.writeString(page, html);
  return page;
}

// ---------- the practice page ----------
async function practice(lesson, settings, theme) {
  const wv = new WebView();
  let busy = Promise.resolve();
  const js = code => wv.evaluateJavaScript(code, false);
  const json = o => JSON.stringify(o).replace(/</g, "\\u003c");
  async function handle(a) {
    let m;
    if ((m = a.match(/^look:(\d+):(.+)$/))) {
      const dict = await getDict();
      const entries = dictEntries(dict, m[2]);
      const note = !dict ? "The dictionary needs the internet the first time." : entries.length ? "" : "Not in the dictionary.";
      await js("showCard(" + json({ word: m[2], entries, note }) + ")");
    } else if ((m = a.match(/^save:(.+)$/))) {
      const word = m[1];
      let old;
      try { old = (await readText(MYWORDS, true)) || ""; }
      catch (e) { await info("Not saved", "Could not read your words file from iCloud. Try again when online."); return; }
      if (old.split("\n").some(l => l.split("|")[0].trim() === word)) return;
      const e = dictEntries(await getDict(), word)[0] || { pinyin: "", meaning: "" };
      fm.writeString(MYWORDS, old.replace(/\n?$/, old ? "\n" : "") + [word, e.pinyin, e.meaning.split(";")[0].trim()].join(" | ") + "\n");
    } else if ((m = a.match(/^fix:(\d+):(\d+)$/))) {
      const li = Number(m[1]), wi = Number(m[2]);
      const w = lesson.lines[li] && lesson.lines[li].w[wi];
      if (!w) return;
      const options = readingOptions(await getDict(), w[0], w[1]);
      const a2 = new Alert();
      a2.title = w[0] + " " + w[1];
      a2.message = "Choose the reading for this line.";
      options.forEach(o => a2.addAction(o.pinyin + (o.pinyin === w[1] ? " (now)" : "") + (o.meaning ? "  " + o.meaning : "")));
      a2.addAction("Type it");
      a2.addCancelAction("Cancel");
      const i = await a2.presentSheet();
      let py = null;
      if (i >= 0 && i < options.length) py = options[i].pinyin;
      else if (i === options.length) {
        const t = new Alert();
        t.title = w[0];
        t.addTextField("pinyin", w[1]);
        t.addAction("Save");
        t.addCancelAction("Cancel");
        if ((await t.present()) === 0) py = t.textFieldValue(0).trim();
      }
      if (py === null) return;
      w[1] = py;
      saveLesson(lesson);
      await js("setWord(" + li + "," + wi + "," + json(py) + ")");
    } else if ((m = a.match(/^pos:(\d+)$/))) {
      lesson.last = Number(m[1]);
      saveLesson(lesson);
    } else if ((m = a.match(/^set:(\w+):(.*)$/))) {
      const k = m[1], v = m[2];
      if (!(k in SHADOW_DEFAULTS)) return;
      settings[k] = typeof SHADOW_DEFAULTS[k] === "boolean" ? v === "true" : Number(v);
      saveSettings(settings);
    }
  }
  wv.shouldAllowRequest = req => {
    const u = String((req && req.url) || "");
    if (!u.startsWith("shadow://")) return true;
    const a = decodeURIComponent(u.slice(9));
    busy = busy.then(() => handle(a)).catch(e => console.log("action failed: " + e));
    return false;
  };
  if (lesson.source === "video") {
    const ext = ((lesson.file || "").match(VIDEO_EXT) || [".mp4"])[0].toLowerCase();
    const page = await videoPage(lesson, practiceHTML(Object.assign({}, lesson, { video: lesson.id + ext }), settings, theme));
    if (!page) return;
    await wv.loadFile(page);
  } else {
    await wv.loadHTML(practiceHTML(lesson, settings, theme), PAGE_BASE);
  }
  await wv.present(true);
  await busy;
}

// ---------- library ----------
async function listLessons() {
  const out = [];
  let names = [];
  try { names = fm.listContents(DIR); } catch (e) {}
  for (const n of names) {
    if (!/^[A-Za-z0-9_-]{11}\.json$/.test(n)) continue;
    const id = n.slice(0, 11);
    const l = cleanLesson(await readJSON(fm.joinPath(DIR, n), null), id);
    if (l) out.push({ id, title: l.title, source: l.source, n: l.lines.length, last: l.last || 0, mtime: fm.modificationDate(fm.joinPath(DIR, n)) });
  }
  return out.sort((a, b) => b.mtime - a.mtime);
}

// The first screen is My videos. YouTube inside the app was slow to start and waited after every
// jump, so it was removed on 2026-12-10: a YouTube video is saved on the Mac first (GUIDE.md).
async function library() {
  return await myVideos();
}

// ---------- run ----------
const settings = Object.assign({}, SHADOW_DEFAULTS, await readJSON(SETTINGS_FILE, {}));
const themeName = ((await readText(THEME_FILE)) || "green").trim();
const theme = THEMES[themeName] || THEMES.green;
const shared = (args.fileURLs || []).length + (args.urls || []).length + (args.plainTexts || []).length;
if (shared) await info("Use My videos", "The app does not play YouTube links any more: they were slow. Save the video on the Mac and put it in My videos (see the guide: \"A long video as files\"). Your videos are listed next.");
const lesson = await library();
if (lesson) await practice(lesson, settings, theme);
Script.complete();
