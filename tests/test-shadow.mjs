// Tests for Chinese Shadowing.js with fake Scriptable APIs.
// Run from the repo root: node tests/test-shadow.mjs
// The fake YouTube page answers the caption script with a json3 caption file made here.
import fs from "fs";
import os from "os";
import path from "path";
import { execFileSync } from "child_process";
import { createRequire } from "module";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const require = createRequire(import.meta.url);
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
let fails = 0;
const check = (name, ok) => { console.log((ok ? "PASS " : "FAIL ") + name); if (!ok) fails++; };
const newDir = () => fs.mkdtempSync(path.join(os.tmpdir(), "shadow-"));
const DICT = fs.readFileSync(path.join(ROOT, "data", "dict.txt"), "utf8");

const ID = "abcDEF12345";
const JSON3 = JSON.stringify({ events: [
  { tStartMs: 1000, dDurationMs: 3000, segs: [{ utf8: "我们一起去银行。" }] },
  { tStartMs: 3500, dDurationMs: 2000, segs: [{ utf8: "我吃了饭，" }, { utf8: "\n你呢？" }] },
  { tStartMs: 6000, dDurationMs: 2500, segs: [{ utf8: "这是</script><b>标题" }] },
] });
const SRT = "﻿1\r\n00:00:01,000 --> 00:00:03,000\r\n<i>你好</i>\r\n\r\n2\r\n00:00:03,000 --> 00:00:05,500\r\n我很好\r\n";

const lessonJS0 = require(path.join(ROOT, "shadow", "lesson.js"));
// opts: { dir, shared, fileURLs, alerts: [answers], web: [page actions], capture: [results], picked, paste,
//         offline (no dict download), failRead (file names whose iCloud download fails) }
async function run(opts) {
  const src = fs.readFileSync(path.join(ROOT, "scriptable", "Chinese Shadowing.js"), "utf8");
  const out = { alerts: [], html: [], bases: [], js: [], urls: [], presented: 0, requests: [] };
  const answers = [...(opts.alerts || [])];
  const captures = [...(opts.capture || [])];
  class Alert {
    constructor() { this.actions = []; this.fields = []; }
    addAction(a) { this.actions.push(a); } addDestructiveAction(a) { this.actions.push(a); } addCancelAction(a) { this.cancel = a; }
    addTextField(p, v) { this.fields.push(v || ""); }
    textFieldValue(i) { return this.fields[i]; }
    async present() { return this._answer(); } async presentSheet() { return this._answer(); }
    _answer() {
      out.alerts.push({ title: this.title, message: this.message, actions: [...this.actions] });
      let a = answers.length ? answers.shift() : -1;
      if (typeof a === "function") a = a(this);
      if (typeof a === "string") { const t = a; a = this.actions.findIndex(x => x.includes(t)); }
      if (Array.isArray(a)) { this.fields[0] = a[1]; a = a[0]; }
      return a;
    }
  }
  class Request {
    constructor(url) { this.url = url; }
    async loadString() { out.requests.push(this.url); if (this.url.endsWith("/data/dict.txt") && !opts.offline) return DICT; throw new Error("offline"); }
  }
  class WebView {
    async loadURL(u) { out.urls.push(u); }
    async loadHTML(h, base) { out.html.push(h); out.bases.push(base); }
    async loadFile(p) { out.files = (out.files || []).concat(p); out.html.push(fs.readFileSync(p, "utf8")); out.bases.push("file"); }
    async evaluateJavaScript(js, cb) {
      out.js.push(js);
      if (cb) { // the caption script
        const r = captures.length ? captures.shift() : { ok: false, player: true, tracks: 0 };
        return JSON.stringify(r);
      }
    }
    async present() {
      out.presented++;
      for (const a of opts.web || []) {
        if (!this.shouldAllowRequest) break;
        const allowed = this.shouldAllowRequest({ url: "shadow://" + encodeURIComponent(a) });
        out.allowed = (out.allowed || []).concat(allowed);
        await new Promise(r => setTimeout(r, 20));
      }
      opts.web = [];
    }
  }
  // Like Scriptable, paths must be strings: an array (a picker result) throws.
  const str = p => { if (typeof p !== "string") throw new Error("path must be a string"); return p; };
  const icloud = {
    documentsDirectory: () => opts.dir, joinPath: (a, b) => path.join(a, b),
    fileExists: p => fs.existsSync(str(p)), fileSize: p => fs.statSync(str(p)).size / 1024,
    downloadFileFromiCloud: async p => { if ((opts.failRead || []).includes(path.basename(p))) throw new Error("download failed"); },
    readString: p => fs.readFileSync(str(p), "utf8"), writeString: (p, s) => fs.writeFileSync(p, s),
    modificationDate: p => fs.statSync(p).mtime, createDirectory: p => fs.mkdirSync(p, { recursive: true }),
    listContents: p => fs.readdirSync(p), remove: p => fs.rmSync(p),
    copy: (a, b) => fs.copyFileSync(str(a), str(b)),
    bookmarkExists: n => !!opts.bookmark && n === "Chinese Shadowing", bookmarkedPath: () => opts.bookmark,
  };
  // A UITable is recorded like an Alert: its head row is the title and message, each row is an
  // action "title  (small line)", and the next answer picks a row.
  class UITableRow { addText(t, sub) { this.title = t; this.subtitle = sub; return {}; } }
  class UITable {
    constructor() { this.rows = []; }
    addRow(r) { this.rows.push(r); }
    async present() {
      const head = this.rows.find(r => r.isHeader), rows = this.rows.filter(r => !r.isHeader);
      const fake = new Alert();
      fake.title = head ? head.title : ""; fake.message = head ? head.subtitle : "";
      rows.forEach(r => fake.addAction(r.subtitle ? r.title + "  (" + r.subtitle + ")" : r.title));
      const k = fake._answer();
      if (k >= 0 && rows[k] && rows[k].onSelect) rows[k].onSelect(k);
    }
  }
  const Font = { boldSystemFont: () => ({}), systemFont: () => ({}) };
  const Color = { gray: () => ({}), red: () => ({}) };
  const env = {
    FileManager: { iCloud: () => icloud, local: () => icloud },
    Alert, Request, WebView, UITable, UITableRow, Font, Color,
    Pasteboard: { paste: () => opts.paste || "", copy() {} },
    DocumentPicker: { openFile: async () => { if (opts.picks) { const p = opts.picks.shift(); if (!p) throw new Error("cancelled"); return p; } if (!opts.picked) throw new Error("cancelled"); return opts.picked; } },
    Timer: { schedule: (ms, rep, f) => setTimeout(f, 1) },
    args: { urls: opts.shared ? [opts.shared] : [], plainTexts: [], fileURLs: opts.fileURLs || [], queryParameters: {} },
    Script: { name: () => "Chinese Shadowing", complete() {} },
    console: { log() {} },
  };
  const names = Object.keys(env);
  await new AsyncFunction(...names, src)(...names.map(n => env[n]));
  return out;
}
const lessonFile = (dir, id) => path.join(dir, "shadow", id + ".json");
const readLesson = (dir, id) => JSON.parse(fs.readFileSync(lessonFile(dir, id), "utf8"));
const okCapture = { ok: true, text: JSON3, title: "测试视频", ad: false, tracks: 3, track: "zh-CN", player: true };

// ---------- build ----------
const before = fs.readFileSync(path.join(ROOT, "scriptable", "Chinese Shadowing.js"), "utf8");
execFileSync("node", [path.join(ROOT, "tools", "build_shadow.mjs")]);
check("Chinese Shadowing.js is the build of shadow/*.js (run tools/build_shadow.mjs)", fs.readFileSync(path.join(ROOT, "scriptable", "Chinese Shadowing.js"), "utf8") === before);
check("Chinese Shadowing.js has the Scriptable header", before.startsWith("// Variables used by Scriptable."));
check("Install downloads Chinese Shadowing.js", fs.readFileSync(path.join(ROOT, "scriptable", "files.txt"), "utf8").split("\n").includes("Chinese Shadowing.js"));

// ---------- share a video with Chinese captions ----------
let dir = newDir();
fs.writeFileSync(path.join(dir, "dict.txt"), DICT);
let o = await run({ dir, shared: "https://youtu.be/" + ID + "?si=xyz", capture: [okCapture] });
check("opens the mobile YouTube page of the shared video", o.urls[0] === "https://m.youtube.com/watch?v=" + ID);
check("the caption script picks a Chinese track", o.js[0].includes("function pickTrack") && o.js[0].includes("function preferredTrack") && o.js[0].includes("25000"));
let L = fs.existsSync(lessonFile(dir, ID)) ? readLesson(dir, ID) : null;
check("a lesson is saved in shadow/<id>.json", !!L && L.id === ID && L.title === "测试视频" && L.source === "youtube" && L.track === "zh-CN");
check("the lesson has 3 lines with times", L && L.lines.length === 3 && L.lines[0].s === 1 && L.lines[0].e === 3.5);
const words = i => L.lines[i].w.map(w => w[0]);
const py = (i, word) => (L.lines[i].w.find(w => w[0] === word) || [])[1];
check("银行 is one word with pinyin yínháng", L && words(0).includes("银行") && py(0, "银行") === "yínháng");
check("我们 and 一起 are words", L && words(0).includes("我们") && words(0).includes("一起"));
check("了 after a verb reads le", L && py(1, "了") === "le");
check("punctuation has no pinyin", L && py(0, "。") === "");
check("two caption parts are joined (no space left between Chinese)", L && L.lines[1].w.map(w => w[0]).join("") === "我吃了饭，你呢？");
check("the practice page opens with the localhost base URL", o.html.length === 1 && o.bases[0] === "https://localhost" && o.presented === 1);
check("the page has the video id and the YouTube player API", o.html[0].includes(ID) && o.html[0].includes("youtube.com/iframe_api"));
check("caption text with </script> cannot break the page", !/<\/script><b>标题/.test(o.html[0]));
check("the default colours are Green", o.html[0].includes("#108652"));

// ---------- the same video again uses the saved lesson ----------
o = await run({ dir, shared: "https://www.youtube.com/watch?v=" + ID });
check("a saved lesson opens without loading YouTube again", o.urls.length === 0 && o.html.length === 1);

// ---------- page actions ----------
o = await run({ dir, shared: "https://youtu.be/" + ID, web: ["look:0:银行", "save:银行", "save:银行", "pos:2", "set:speed:0.75", "set:shadow:true", "set:bad:1", "fix:1:2"], alerts: [0] });
await new Promise(r => setTimeout(r, 100));
const card = o.js.find(j => j.startsWith("showCard("));
check("look sends a dictionary card for the word", !!card && card.includes("yínháng") && card.includes("bank"));
const mine = fs.existsSync(path.join(dir, "mywords.txt")) ? fs.readFileSync(path.join(dir, "mywords.txt"), "utf8") : "";
check("save adds the word to mywords.txt once", mine.split("\n").filter(l => l.startsWith("银行 |")).length === 1 && mine.includes("yínháng"));
L = readLesson(dir, ID);
check("pos saves the last line", L.last === 2);
const st = JSON.parse(fs.readFileSync(path.join(dir, "shadow", "settings.json"), "utf8"));
check("set saves speed and shadow mode", st.speed === 0.75 && st.shadow === true && !("bad" in st));
const fixAlert = o.alerts.find(a => a.title && a.title.startsWith("了"));
check("fix shows the readings of the word, the one in use last", !!fixAlert && fixAlert.actions[0].startsWith("liǎo") && fixAlert.actions.some(a => a.startsWith("le (now)")) && fixAlert.actions.includes("Type it"));
const chosen = fixAlert ? fixAlert.actions[0].split("  ")[0].replace(" (now)", "") : null;
check("fix saves the chosen reading and updates the page", L.lines[1].w[2][1] === chosen && o.js.some(j => j.startsWith("setWord(1,2,")));
check("page actions are not loaded as pages", (o.allowed || []).every(a => a === false));

o = await run({ dir, shared: "https://youtu.be/" + ID, web: ["fix:1:2"], alerts: ["Type it", [0, "liǎo"]] });
await new Promise(r => setTimeout(r, 50));
check("fix can be typed by hand", readLesson(dir, ID).lines[1].w[2][1] === "liǎo");
o = await run({ dir, shared: "https://youtu.be/" + ID });
check("the saved settings are used next time", o.html[0].includes("0.75"));

// ---------- an ad is playing ----------
dir = newDir();
fs.writeFileSync(path.join(dir, "dict.txt"), DICT);
o = await run({ dir, shared: "https://youtu.be/" + ID, capture: [{ ok: false, ad: true, player: true, tracks: 0 }, okCapture], alerts: ["Open"] });
check("an ad: asks to open the page, then reads the captions", o.alerts[0].title === "An ad is playing" && o.presented === 2 && fs.existsSync(lessonFile(dir, ID)));
check("the second try waits 15 s", o.js[1].includes("15000"));
dir = newDir();
fs.writeFileSync(path.join(dir, "dict.txt"), DICT);
o = await run({ dir, shared: "https://youtu.be/" + ID, capture: [{ ok: false, ad: false, player: true, tracks: 5, track: "zh-CN" }, okCapture] });
check("captions not sent on the mobile page: tries the desktop page", o.urls.length === 2 && o.urls[1] === "https://www.youtube.com/watch?app=desktop&v=" + ID && fs.existsSync(lessonFile(dir, ID)));
o = await run({ dir: newDir(), shared: "https://youtu.be/" + ID, capture: [{ ok: false, ad: false, player: true, tracks: 5, track: "zh-CN" }, { ok: false, ad: false, player: true, tracks: 5, track: "zh-CN" }], alerts: [-1] });
check("captions not sent on both pages: says so", o.alerts[0].message.includes("did not send them"));
o = await run({ dir: newDir(), shared: "https://youtu.be/" + ID, capture: [{ ok: false, ad: true, player: true, tracks: 0 }], alerts: [-1] });
check("an ad and Cancel: stops, no second page", o.urls.length === 1 && o.html.length === 0);

// ---------- no Chinese captions: import an .srt file ----------
dir = newDir();
fs.writeFileSync(path.join(dir, "dict.txt"), DICT);
const srt = path.join(dir, "my video.srt");
fs.writeFileSync(srt, SRT);
o = await run({ dir, shared: "https://youtu.be/" + ID, capture: [{ ok: false, ad: false, player: true, tracks: 4 }], alerts: ["Import"], picked: srt });
check("no Chinese captions: says so, without trying the desktop page", o.alerts[0].title === "No Chinese captions" && o.alerts[0].message.includes("none in Chinese") && o.urls.length === 1);
L = fs.existsSync(lessonFile(dir, ID)) ? readLesson(dir, ID) : null;
check("the .srt file becomes the lesson for this video", !!L && L.source === "file" && L.lines.length === 2 && L.lines[0].w.map(w => w[0]).join("") === "你好" && L.title === "my video");
o = await run({ dir, shared: "https://youtu.be/zzzzzzzzzzz", capture: [{ ok: false, ad: false, player: true, tracks: 0 }], alerts: [-1] });
check("no captions at all: says so and opens nothing", o.alerts[0].message.includes("has no captions") && o.html.length === 0);
o = await run({ dir, shared: "https://youtu.be/zzzzzzzzzzz", capture: [{ ok: false, ad: false, player: false, tracks: 0 }, { ok: false, ad: false, player: false, tracks: 0 }], alerts: [-1] });
check("page did not load: says to check the internet", o.alerts[0].message.includes("did not load"));

// ---------- share an .srt file ----------
o = await run({ dir, fileURLs: [srt], alerts: [[0, "https://www.youtube.com/watch?v=QQQQQQQQQQQ&t=5"]] });
check("a shared .srt asks for the video link and opens the lesson", fs.existsSync(lessonFile(dir, "QQQQQQQQQQQ")) && o.html.length === 1);
o = await run({ dir, fileURLs: [srt], alerts: [-1] });
check("cancel the link: no lesson, no page", o.html.length === 0);

// ---------- library ----------
o = await run({ dir, alerts: [-1] });
const lib = o.alerts[0];
check("no link: the first screen has two buttons, YouTube and My videos", lib.title === "Chinese Shadowing" && lib.actions.join("|") === "YouTube|My videos");
o = await run({ dir, alerts: ["YouTube", -1] });
const yt = o.alerts[1];
check("YouTube has two buttons, Video list and Paste link", yt.title === "YouTube" && yt.actions.join("|") === "Video list|Paste YouTube link");
o = await run({ dir, alerts: ["YouTube", "Video list", -1] });
const vl = o.alerts[2];
check("the video list: your lessons, Delete last", vl.title === "Video list" && vl.actions[0].startsWith("my video") && vl.actions[vl.actions.length - 1] === "Delete a lesson");
check("Back goes up one screen at a time", o.alerts.map(x => x.title).join("|") === "Chinese Shadowing|YouTube|Video list|YouTube|Chinese Shadowing");
check("the library shows the version", /Version \d{4}-\d\d-\d\d/.test(lib.message));
o = await run({ dir, alerts: ["YouTube", "Video list", a => a.actions.findIndex(x => x.startsWith("my video"))] });
check("pick a lesson: it opens", o.html.length === 1);
o = await run({ dir, alerts: ["YouTube", "Paste", [0, "https://youtu.be/" + ID]] });
check("paste a link in the library: opens that lesson", o.html.length === 1 && o.html[0].includes(ID));
const n0 = fs.readdirSync(path.join(dir, "shadow")).filter(f => f.endsWith(".json") && f !== "settings.json").length;
o = await run({ dir, alerts: ["YouTube", "Video list", "Delete a lesson", 0] });
const n1 = fs.readdirSync(path.join(dir, "shadow")).filter(f => f.endsWith(".json") && f !== "settings.json").length;
check("delete a lesson removes its file", n1 === n0 - 1);

// ---------- review fixes ----------
dir = newDir();
fs.writeFileSync(path.join(dir, "dict.txt"), DICT);
fs.writeFileSync(srt.replace(/^.*\//, dir + "/"), SRT);
o = await run({ dir, shared: "https://youtu.be/PPPPPPPPPPP", capture: [{ ok: false, ad: false, player: true, tracks: 4 }], alerts: ["Import"], picked: [path.join(dir, "my video.srt")] });
check("the file picker gives a list: the first file is used", fs.existsSync(lessonFile(dir, "PPPPPPPPPPP")));
o = await run({ dir, shared: "https://youtu.be/QQQQQQQQQQ1", capture: [{ ok: false, ad: false, player: true, tracks: 4 }], alerts: ["Import"] });
check("cancel the file picker: no message, no page", o.alerts.length === 1 && o.html.length === 0);
fs.writeFileSync(path.join(dir, "big.srt"), SRT + "x".repeat(3200 * 1024));
o = await run({ dir, shared: "https://youtu.be/QQQQQQQQQQ2", capture: [{ ok: false, ad: false, player: true, tracks: 4 }], alerts: ["Import", -1], picked: path.join(dir, "big.srt") });
check("a file over 3 MB is refused", o.alerts.some(a => a.title === "File too big") && o.html.length === 0);

fs.writeFileSync(path.join(dir, "mywords.txt"), "朋友 | péngyou | friend\n");
o = await run({ dir, shared: "https://youtu.be/PPPPPPPPPPP", web: ["save:你好"], failRead: ["mywords.txt"], alerts: [-1] });
check("save when iCloud cannot read the words file: the file is kept and a message shows",
  fs.readFileSync(path.join(dir, "mywords.txt"), "utf8") === "朋友 | péngyou | friend\n" && o.alerts.some(a => a.title === "Not saved"));

fs.writeFileSync(lessonFile(dir, "BADBADBAD00"), JSON.stringify({ id: "BADBADBAD00", title: "bad", lines: [null, { s: 1, e: 2, w: [null] }] }));
o = await run({ dir, alerts: [-1] });
check("a damaged lesson is not listed", !o.alerts[0].actions.some(a => a.startsWith("bad")));
o = await run({ dir, shared: "https://youtu.be/BADBADBAD00", capture: [okCapture] });
check("a damaged lesson is made again from the captions", o.urls.length === 1 && readLesson(dir, "BADBADBAD00").lines.length === 3 && o.html.length === 1);
fs.writeFileSync(lessonFile(dir, "HALFBAD0000"), JSON.stringify({ id: "HALFBAD0000", title: "half", last: 9, lines: [null, { s: 1, e: 2, w: [["你好", "nǐhǎo"]] }] }));
o = await run({ dir, shared: "https://youtu.be/HALFBAD0000" });
check("a lesson with one bad line opens with the good lines", o.html.length === 1 && o.urls.length === 0 && o.html[0].includes("nǐhǎo"));

dir = newDir();
o = await run({ dir, shared: "https://youtu.be/" + ID, capture: [okCapture], offline: true, alerts: [-1] });
L = readLesson(dir, ID);
check("no dictionary (offline): says so, the lesson has no pinyin", o.alerts.some(a => a.title === "No pinyin yet") && L.lines[0].w.every(w => !w[1]));
check("no dictionary: Chinese words can still be tapped", o.html[0].includes('data-wi="0"><ruby>'));
o = await run({ dir, shared: "https://youtu.be/" + ID });
L = readLesson(dir, ID);
check("opened again online: the pinyin is added and saved", L.lines[0].w.some(w => w[0] === "银行" && w[1] === "yínháng") && o.html[0].includes("yínháng"));

o = await run({ dir: newDir(), shared: "https://youtu.be/" + ID, capture: [{ ok: false, ad: false, player: true, tracks: 0 }, okCapture] });
check("no track list on the mobile page yet: tries the desktop page", o.urls.length === 2 && o.html.length === 1);

// lesson.js timing rules
const tl = lessonJS0.normalizeLines([{ s: 10, e: 12, t: "一" }, { s: 10, e: 12, t: "二" }, { s: 14, e: 15, t: "三" }]);
check("two cues that start together become one line", tl.length === 2 && tl[0].t === "一 二" && tl[0].e === 12);
check("a json3 cue with no start time is skipped", lessonJS0.parseJson3(JSON.stringify({ events: [{ segs: [{ utf8: "没有时间" }] }, { tStartMs: 500, dDurationMs: 900, segs: [{ utf8: "有" }] }] })).length === 1);

// ---------- colours ----------
fs.mkdirSync(path.join(dir, "hanzi-write"), { recursive: true });
fs.writeFileSync(path.join(dir, "hanzi-write", "theme.txt"), "coral");
o = await run({ dir, alerts: ["YouTube", "Paste", [0, "https://youtu.be/" + ID]] });
check("Write Colours Blue & Coral is used", o.html[0].includes("#3E5889") && o.html[0].includes("#EF6A45"));

// ---------- picked videos (the list is empty until the owner sends one) ----------
dir = newDir();
fs.writeFileSync(path.join(dir, "dict.txt"), DICT);
o = await run({ dir, alerts: ["YouTube", "Video list", -1] });
const starterIds = [...fs.readFileSync(path.join(ROOT, "shadow", "main.js"), "utf8").matchAll(/\{ id: "([^"]*)", level/g)].map(m => m[1]);
check("picked videos: every id is valid and used once", starterIds.every(x => /^[A-Za-z0-9_-]{11}$/.test(x)) && new Set(starterIds).size === starterIds.length);
check("the video list shows the picked videos, or says there are none", o.alerts[2].title === "Video list" && o.alerts[2].actions.length === starterIds.length && (starterIds.length > 0 || o.alerts[2].message.includes("Paste YouTube link")) && o.html.length === 0);

// ---------- spaced characters and the video's own pinyin ----------
dir = newDir();
fs.writeFileSync(path.join(dir, "dict.txt"), DICT);
const SPACED = JSON.stringify({ events: [
  { tStartMs: 1000, dDurationMs: 3000, segs: [{ utf8: "今 天 我 请 蔚 萱 和 我 来 看 一 个 电 影\njīn tiān wǒ qǐng Wèi Xuān hé wǒ lái kàn yí gè diàn yǐng" }] },
  { tStartMs: 4000, dDurationMs: 2000, segs: [{ utf8: "我 选 你 准 备 好 了 吗 wǒ xuǎn nǐ zhǔn bèi hǎo le ma" }] },
] });
o = await run({ dir, shared: "https://youtu.be/SPACEDxx001", capture: [{ ...okCapture, text: SPACED }] });
L = readLesson(dir, "SPACEDxx001");
check("spaced characters are joined into words", L.lines[0].w.some(w => w[0] === "电影") && L.lines[1].w.some(w => /^准备/.test(w[0])));
check("the video's own pinyin is dropped", !L.lines.some(x => x.w.some(w => /[a-z]/.test(w[0]))) && L.v === 2);
const old = { v: 1, id: "OLDLESSON01", title: "old", last: 1, lines: [
  { s: 1, e: 3, w: "今 天 jīn tiān".split("").map(c => [c, ""]) }, { s: 3, e: 5, w: [["我", "wǒ"], ["们", "men"]] } ] };
fs.writeFileSync(lessonFile(dir, "OLDLESSON01"), JSON.stringify(old));
o = await run({ dir, shared: "https://youtu.be/OLDLESSON01" });
L = readLesson(dir, "OLDLESSON01");
check("an old lesson is made again when opened, and keeps its line", L.v === 2 && L.lines[0].w.map(w => w[0]).join("|") === "今天" && L.last === 1 && o.urls.length === 0 && o.html.length === 1);
check("lesson.js: a name before the video's pinyin is kept", lessonJS0.cleanChineseLine("我 是 Luna\nwǒ shì Luna") === "我是 Luna" && lessonJS0.cleanChineseLine("欢 迎 来 到 XiaoguaChinese huān yíng lái dào XiaoguaChinese") === "欢迎来到 XiaoguaChinese");
check("lesson.js: English words in a Chinese line are kept", lessonJS0.cleanChineseLine("我喜欢 Harry Potter。") === "我喜欢 Harry Potter。");

// ---------- my videos (the iCloud folder: one tap opens a video) ----------
dir = newDir();
fs.writeFileSync(path.join(dir, "dict.txt"), DICT);
const vids = path.join(dir, "Chinese Shadowing");
o = await run({ dir, alerts: ["My videos", -1] });
check("my videos when empty: no rows, says where videos go, makes the folder", o.alerts[1].title === "My videos" && o.alerts[1].actions.length === 0 && o.alerts[1].message.includes("iCloud Drive > Scriptable > Chinese Shadowing") && fs.existsSync(vids) && o.html.length === 0);
fs.writeFileSync(path.join(vids, "talk one.MP4"), "fake video 1");
fs.writeFileSync(path.join(vids, "talk one.srt"), SRT);
fs.writeFileSync(path.join(vids, "talk two.mp4"), "fake video 2");
fs.writeFileSync(path.join(vids, ".talk three.mp4.icloud"), "");
fs.writeFileSync(path.join(vids, "talk three.SRT"), SRT);
fs.writeFileSync(path.join(vids, "notes.txt"), "x");
o = await run({ dir, alerts: ["My videos", -1] });
check("my videos lists every video in the folder, also one still in the cloud", o.alerts[1].actions.join("|") === "talk two  (no subtitles yet)|talk three  (new)|talk one  (new)|Delete a video");
o = await run({ dir, alerts: ["My videos", "talk two", -1, -1] });
check("a video with no subtitle file: says so, nothing opens", o.alerts.some(a => a.title === "No subtitles yet") && o.html.length === 0);
o = await run({ dir, alerts: ["My videos", "talk three", -1, -1] });
check("a video that can not come down from iCloud: says so with the reason, nothing opens", o.alerts.some(a => a.title === "Could not copy the video" && a.message.includes("talk three.mp4")) && o.html.length === 0);
o = await run({ dir, alerts: ["My videos", "talk one"] });
const cache = path.join(dir, "shadow-video");
const vlesson = fs.readdirSync(path.join(dir, "shadow")).filter(f => /^v.{10}\.json$/.test(f)).map(f => JSON.parse(fs.readFileSync(path.join(dir, "shadow", f), "utf8")))[0];
check("one tap on a video: a lesson is saved and opens", !!vlesson && vlesson.source === "video" && vlesson.title === "talk one" && vlesson.file === vlesson.id + ".mp4" && vlesson.lines.length === 2 && o.html.length === 1 && o.alerts.length === 2);
check("the video is copied to the iPhone folder, and the page is loaded from a file", fs.readFileSync(path.join(cache, vlesson.file), "utf8") === "fake video 1" && fs.readdirSync(cache).includes("practice.html") && (o.files || []).length === 1 && o.bases[0] === "file");
check("the page plays the video file, not YouTube", o.html[0].includes('"video":"' + vlesson.id + '.mp4"'));
check("a video lesson is not listed under YouTube", !(await run({ dir, alerts: ["YouTube", "Video list", -1, -1, -1] })).alerts[2].actions.some(a => a.startsWith("talk one")));
{ // My videos reopens the saved lesson at the line where you stopped
  const vp = path.join(dir, "shadow", vlesson.id + ".json");
  const saved = JSON.parse(fs.readFileSync(vp, "utf8")); saved.last = 1; fs.writeFileSync(vp, JSON.stringify(saved));
  let r = await run({ dir, alerts: ["My videos", "talk one"] });
  check("My videos shows the line you are on and reopens the video there", r.alerts[1].actions.includes("talk one  (2/2)") && r.html.length === 1 && r.html[0].includes("START_LINE=1") && JSON.parse(fs.readFileSync(vp, "utf8")).last === 1);
  fs.rmSync(path.join(vids, "talk one.MP4")); fs.rmSync(path.join(vids, "talk one.srt")); // gone from iCloud: the iPhone copy is kept
  r = await run({ dir, alerts: ["My videos", "talk one"] });
  check("a video removed from iCloud is still listed and plays from the iPhone copy", r.alerts[1].actions.includes("talk one  (2/2)") && r.html.length === 1 && r.html[0].includes("START_LINE=1"));
}
fs.writeFileSync(path.join(vids, "talk one.MP4"), "fake video 1");
fs.writeFileSync(path.join(vids, "talk one.srt"), SRT);
{ // "<video>.vi.srt" from the Mac: Vietnamese under each line, also when it comes after the lesson was made
  let r = await run({ dir, alerts: ["My videos", "talk one"] });
  check("no Vietnamese file: no Vietnamese rows, no has-vi on the page", r.html.length === 1 && !r.html[0].includes('class="vi"') && !r.html[0].includes('<body class="has-vi"'));
  fs.writeFileSync(path.join(vids, "talk one.vi.srt"), "1\n00:00:01,000 --> 00:00:03,000\nXin chào <b>\n\n2\n00:00:03,000 --> 00:00:05,500\nTôi rất khỏe\n");
  r = await run({ dir, alerts: ["My videos", "talk one"] });
  const lv = readLesson(dir, vlesson.id);
  check("a Vietnamese file added later goes into the lesson, the line you are on is kept", lv.lines[0].vi === "Xin chào <b>" && lv.lines[1].vi === "Tôi rất khỏe" && lv.last === 1 && r.html[0].includes("START_LINE=1"));
  check("the page shows the Vietnamese under each line (escaped) and the Việt button", r.html[0].includes('<body class="has-vi"') && r.html[0].includes('<div class="vi">Xin chào &lt;b&gt;</div>') && r.html[0].includes('id="viBtn"'));
  r = await run({ dir, alerts: ["My videos", "talk one"], web: ["set:showVi:false"] });
  check("the Việt button is remembered", JSON.parse(fs.readFileSync(path.join(dir, "shadow", "settings.json"), "utf8")).showVi === false);
  r = await run({ dir, alerts: ["My videos", "talk one"], web: ["set:showVi:true"] });
}
{ // fixes from the Mac after a check: pinyin fixes, and a changed subtitle file
  fs.writeFileSync(path.join(vids, "talk one.pinyin.tsv"), "2\t很\thén\n9\t好\tx\n");
  let r = await run({ dir, alerts: ["My videos", "talk one"] });
  let lf = readLesson(dir, vlesson.id);
  check("pinyin fixes from the Mac go into the lesson, only on their line", lf.lines[1].w.find(w => w[0] === "很")[1] === "hén" && lf.lines[0].w.map(w => w[1]).join("") === readLesson(dir, vlesson.id).lines[0].w.map(w => w[1]).join("") && r.html[0].includes("hén"));
  fs.writeFileSync(path.join(vids, "talk one.srt"), SRT.replace("我很好", "我很忙"));
  r = await run({ dir, alerts: ["My videos", "talk one"] });
  lf = readLesson(dir, vlesson.id);
  check("a changed subtitle file makes the lines again; the line, the Vietnamese and the fixes stay", lf.lines[1].w.map(w => w[0]).join("") === "我很忙" && lf.last === 1 && lf.lines[1].vi === "Tôi rất khỏe" && lf.lines[1].w.find(w => w[0] === "很")[1] === "hén");
  fs.writeFileSync(path.join(vids, "talk one.srt"), SRT);
  r = await run({ dir, alerts: ["My videos", "talk one"] });
  const before = readLesson(dir, vlesson.id).lines[1].w.find(w => w[0] === "很")[1];
  fs.writeFileSync(path.join(vids, "talk one.pinyin.tsv"), "1\t你好\tníhǎo\n"); // the 很 row is gone, another came
  r = await run({ dir, alerts: ["My videos", "talk one"] });
  lf = readLesson(dir, vlesson.id);
  check("a fix row removed on the Mac is taken out of the lesson; a new row goes in", before === "hén" && lf.lines[1].w.find(w => w[0] === "很")[1] === "hěn" && lf.lines[0].w[0][1] === "níhǎo");
  fs.writeFileSync(path.join(vids, "talk one.pinyin.tsv"), "");
  r = await run({ dir, alerts: ["My videos", "talk one"] });
  check("an empty fix file clears every fix", readLesson(dir, vlesson.id).lines[0].w[0][1] === "nǐhǎo");
  fs.rmSync(path.join(vids, "talk one.pinyin.tsv"));
  fs.writeFileSync(path.join(vids, "talk one.vi.srt"), fs.readFileSync(path.join(vids, "talk one.vi.srt"), "utf8").replace("Tôi rất khỏe", "Tôi rất khoẻ"));
  r = await run({ dir, alerts: ["My videos", "talk one"] });
  check("a Vietnamese line changed to one of the same length still goes in", readLesson(dir, vlesson.id).lines[1].vi === "Tôi rất khoẻ");
  fs.writeFileSync(path.join(vids, "talk one.vi.srt"), fs.readFileSync(path.join(vids, "talk one.vi.srt"), "utf8").replace("Tôi rất khoẻ", "Tôi rất khỏe"));
  r = await run({ dir, alerts: ["My videos", "talk one"] });
  // two videos with one name share the subtitle files: deleting one keeps them for the other
  fs.writeFileSync(path.join(vids, "talk one.mov"), "fake video 1b");
  r = await run({ dir, alerts: ["My videos", "Delete a video", a => a.actions.indexOf("talk one"), -1] });
  check("deleting one of two videos with the same name keeps the shared subtitle files", fs.readdirSync(vids).filter(f => f.startsWith("talk one.")).sort().join("|").toLowerCase() !== "" && fs.existsSync(path.join(vids, "talk one.srt")) && fs.existsSync(path.join(vids, "talk one.vi.srt")) && fs.readdirSync(vids).filter(f => /^talk one\.(mp4|mov)$/i.test(f)).length === 1);
  check("the video that is left still has its lesson and its line", fs.existsSync(path.join(vids, "talk one.MP4")) && readLesson(dir, vlesson.id).last === 1);
}
{ // the parts of one long video are listed in their order, under newer names first
  for (const n of ["20261201_yt-abc-p02.mp4", "20261201_yt-abc-p10.mp4", "20261201_yt-abc-p01.mp4"]) fs.writeFileSync(path.join(vids, n), "v");
  const r = await run({ dir, alerts: ["My videos", -1] });
  const at = n => r.alerts[1].actions.findIndex(x => x.startsWith(n));
  check("parts of a long video are listed in order", at("20261201_yt-abc-p01") >= 0 && at("20261201_yt-abc-p01") < at("20261201_yt-abc-p02") && at("20261201_yt-abc-p02") < at("20261201_yt-abc-p10"));
  for (const n of ["20261201_yt-abc-p02.mp4", "20261201_yt-abc-p10.mp4", "20261201_yt-abc-p01.mp4"]) fs.rmSync(path.join(vids, n));
}
{ // videos.tsv from the Mac names the rows: day/month, length, short title
  fs.writeFileSync(path.join(vids, "videos.tsv"), "talk one.MP4\t10/12\t103\tBroken Hat\ntalk two.mp4\t9/12\t65\t\n");
  let r = await run({ dir, alerts: ["My videos", -1] });
  check("videos.tsv names the rows: day/month, length, title", r.alerts[1].actions.includes("Broken Hat  (10/12 · 1:43 · 2/2)") && r.alerts[1].actions.includes("talk two  (9/12 · 1:05 · no subtitles yet)") && r.alerts[1].actions.includes("talk three  (new)"));
  r = await run({ dir, alerts: ["My videos", "Broken Hat"] });
  check("opening a renamed video keeps its line and shows the new name on the page", r.html.length === 1 && r.html[0].includes("START_LINE=1") && r.html[0].includes("10/12 · 1:43 · Broken Hat") && readLesson(dir, vlesson.id).title === "10/12 · 1:43 · Broken Hat");
  fs.rmSync(path.join(vids, "videos.tsv"));
  const sv = readLesson(dir, vlesson.id); sv.title = "talk one"; fs.writeFileSync(lessonFile(dir, vlesson.id), JSON.stringify(sv));
}
o = await run({ dir, alerts: ["My videos", "Delete a video", a => a.actions.indexOf("talk one"), -1] });
check("delete a video removes its lesson, its iPhone copy and its iCloud files", !fs.existsSync(path.join(dir, "shadow", vlesson.id + ".json")) && !fs.existsSync(path.join(cache, vlesson.file)) && !fs.existsSync(path.join(vids, "talk one.MP4")) && !fs.existsSync(path.join(vids, "talk one.srt")) && !fs.existsSync(path.join(vids, "talk one.vi.srt")) && fs.existsSync(path.join(vids, "talk two.mp4")));
o = await run({ dir, alerts: ["My videos", "Delete a video", a => a.actions.indexOf("talk three"), -1] });
check("delete a video that is still in the cloud removes its placeholder", !fs.existsSync(path.join(vids, ".talk three.mp4.icloud")) && !fs.existsSync(path.join(vids, "talk three.SRT")));
fs.writeFileSync(path.join(dir, "shadow", "vGONE000001.json"), JSON.stringify(Object.assign({}, vlesson, { id: "vGONE000001", title: "gone", file: "vGONE000001.mp4" })));
o = await run({ dir, alerts: ["My videos", "gone"] });
check("a lesson whose iPhone copy is missing: says so, no page", o.alerts.some(a => a.title === "Video not found") && o.html.length === 0);
check("file ids are stable and 11 characters", (() => { const src = fs.readFileSync(path.join(ROOT, "shadow", "main.js"), "utf8"); const f = new Function(src.match(/function fileId\(name\) \{[\s\S]*?\n\}/)[0] + "; return fileId;")(); return f("a.mp4") === f("a.mp4") && f("a.mp4") !== f("b.mp4") && /^[A-Za-z0-9]{11}$/.test(f("talk one.MP4")); })());

// ---------- lesson logic (shadow/lesson.js) ----------
const lessonJS = require(path.join(ROOT, "shadow", "lesson.js"));
const d = lessonJS.buildDict(DICT);
{ const rd = t => { const tk = lessonJS.segment(t, d); return tk.map((x, j) => lessonJS.readingOf(tk, j, d)).join(" "); };
  check("readings: 没 is méi, 只 is zhǐ (zhī after a number), 都会 is dōuhuì, 面的 is miànde", rd("没看见") === "méi kànjiàn" && rd("人只活一次").includes("zhǐ") && rd("一只猫").includes("zhī") && rd("同事都会说").includes("dōuhuì") && rd("外面的你").includes("miànde")); }
check("lesson.js: 研究生命 covers every character", lessonJS.segment("研究生命", d).join("") === "研究生命");
check("lesson.js: 地 after a 2-character word reads de", (() => { const t = lessonJS.segment("认真地学习", d); return lessonJS.readingOf(t, t.indexOf("地"), d) === "de"; })());
check("lesson.js: videoId reads shorts links", lessonJS.videoId("https://www.youtube.com/shorts/" + ID) === ID);

console.log(fails ? `\n${fails} FAILED` : "\nall passed");
process.exit(fails ? 1 : 0);
