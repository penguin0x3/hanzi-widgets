// Tests for Hourly Words, Add Word and Install with fake Scriptable APIs.
// Run from the repo root: node tests/test-scripts.mjs
// "GitHub" is this repo folder, "iCloud Drive > Scriptable" is a temp folder.
import fs from "fs";
import os from "os";
import path from "path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const REPO = "https://raw.githubusercontent.com/penguin0x3/hanzi-widgets/main/";
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
let fails = 0;
const check = (name, ok) => { console.log((ok ? "PASS " : "FAIL ") + name); if (!ok) fails++; };

function newDir() { return fs.mkdtempSync(path.join(os.tmpdir(), "scriptable-")); }

// opts: { dir, family, widget, param, query, shared, alerts: [answers], web: [actions], offline }
async function run(file, opts) {
  const src = fs.readFileSync(path.join(ROOT, "scriptable", file), "utf8");
  const out = { texts: [], alerts: [], speak: [], html: [], allowed: [], requests: 0, opened: [], js: [] };
  const answers = [...(opts.alerts || [])];
  const webActions = [...(opts.web || [])];
  const mkStack = () => ({
    addText(t) { out.texts.push(t); return { centerAlignText() {} }; },
    addStack() { return mkStack(); }, addSpacer() {}, centerAlignContent() {}, layoutVertically() {}, setPadding() {},
  });
  class ListWidget { constructor() { Object.assign(this, mkStack()); } }
  class Alert {
    constructor() { this.actions = []; this.fields = []; }
    addAction(a) { this.actions.push(a); } addCancelAction(a) { this.cancel = a; }
    addTextField(p, v) { this.fields.push(v || ""); }
    textFieldValue(i) { return this.fields[i]; }
    async present() { return this._answer(); } async presentSheet() { return this._answer(); }
    _answer() {
      out.alerts.push({ title: this.title, message: this.message, actions: this.actions, fields: [...this.fields] });
      let a = answers.length ? answers.shift() : -1;
      if (typeof a === "function") a = a(this);
      if (typeof a === "string") a = this.actions.findIndex(x => x.includes(a));
      return a;
    }
  }
  class Request {
    constructor(url) { this.url = url; }
    async loadString() {
      out.requests++;
      (out.urls = out.urls || []).push(this.url);
      if (this.url.startsWith("https://api.github.com/") && !opts.noSha) { this.response = { statusCode: 200 }; return "0123456789abcdef0123456789abcdef01234567"; }
      this.url = this.url.replace(/\/hanzi-widgets\/[0-9a-f]{40}\//, "/hanzi-widgets/main/"); // a link with a commit id reads the same files
      if (opts.offline) throw new Error("offline");
      if (this.url.startsWith("https://cdn.jsdelivr.net/")) { // fake Hanzi Writer library and stroke data
        this.response = { statusCode: 200 };
        if (this.url.includes("hanzi-writer.min.js")) return "window.HanziWriter = {}; // HanziWriter";
        return JSON.stringify({ strokes: ["M 0 0 L 9 9"], medians: [[[0, 0], [9, 9]]], src: decodeURIComponent(this.url.split("/").pop()) });
      }
      const rel = decodeURIComponent(this.url.replace(REPO, "").replace(/\?t=\d+$/, "")); // Install adds ?t= for a fresh copy
      const p = path.join(ROOT, rel);
      if (!this.url.startsWith(REPO) || !fs.existsSync(p)) { this.response = { statusCode: 404 }; return "404: Not Found"; }
      this.response = { statusCode: 200 };
      return fs.readFileSync(p, "utf8");
    }
  }
  class WebView {
    async loadHTML(h) { out.html.push(h); }
    async evaluateJavaScript(js) { out.js.push(js); }
    async present() { // the user taps the page buttons, then Close
      for (const a of webActions) {
        const allowed = this.shouldAllowRequest({ url: "hanzi://" + encodeURIComponent(a) });
        out.allowed.push(allowed);
        await new Promise(r => setTimeout(r, 5));
      }
    }
  }
  const env = {
    FileManager: { iCloud: () => ({
      documentsDirectory: () => opts.dir, joinPath: (a, b) => path.join(a, b),
      fileExists: p => fs.existsSync(p), downloadFileFromiCloud: async () => {},
      readString: p => fs.readFileSync(p, "utf8"), writeString: (p, s) => fs.writeFileSync(p, s),
      modificationDate: p => fs.statSync(p).mtime, createDirectory: p => fs.mkdirSync(p, { recursive: true }),
    }) },
    Font: { systemFont: s => s, boldSystemFont: s => s, semiboldSystemFont: s => s, mediumSystemFont: s => s },
    Color: class {}, Size: class {}, ListWidget, Alert, Request, WebView,
    Speech: { speak: t => out.speak.push(t) },
    Safari: { open: u => out.opened.push(u) },
    config: { runsInWidget: !!opts.widget, runsInAccessoryWidget: false, widgetFamily: opts.family || null },
    args: { widgetParameter: opts.param || null, queryParameters: opts.query || {}, plainTexts: opts.shared ? [opts.shared] : [] },
    Script: { name: () => file.replace(/\.js$/, ""), setWidget: w => { out.widget = w; }, complete() {} },
    console: { log() {} },
  };
  const names = Object.keys(env);
  await new AsyncFunction(...names, src)(...names.map(n => env[n]));
  return out;
}
const read = (dir, f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));

// ---------- data ----------
for (const lv of ["hsk1-2", "hsk3", "hsk4", "hsk5"]) {
  const d = JSON.parse(fs.readFileSync(path.join(ROOT, "data", lv + ".json"), "utf8"));
  check(`${lv}: every word has hanzi, pinyin, short and senses`,
    d.words.length > 100 && d.words.every(w => w.hanzi && w.pinyin && w.short && w.senses.length));
  check(`${lv}: every short meaning fits the Lock Screen (30 chars, no "...")`,
    d.words.every(w => w.short.length <= 30 && (!w.short.endsWith("...") || w.hanzi.includes("…"))));
  check(`${lv}: no duplicate words`, new Set(d.words.map(w => w.hanzi)).size === d.words.length);
  // 80%, not 85%: words from tools/extra-words.txt often have no Tatoeba example yet (HSK 5 is at 82%).
  check(`${lv}: most words have an example`, d.words.filter(w => w.example).length / d.words.length > 0.8);
}

// ---------- Install ----------
let dir = newDir();
let o = await run("Install.js", { dir, alerts: [0, 0] });
check("Install asks for the newest commit and downloads by its id", o.urls.some(u => u.includes("api.github.com")) && o.urls.some(u => u.includes("/hanzi-widgets/0123456789abcdef0123456789abcdef01234567/scriptable/")));
check("Install downloads the scripts and the HSK1-2 list",
  ["Hourly Words.js", "Radicals.js", "Add Word.js", "Write.js", "Write 2.js", "Write Saved.js", "Write Colours.js", "radicals.txt", "hsk1-2.json"].every(f => fs.existsSync(path.join(dir, f))));
check("Install reports success", o.alerts[1].title === "Installed");
check("Install updates itself", fs.readFileSync(path.join(dir, "Install.js"), "utf8") === fs.readFileSync(path.join(ROOT, "scriptable", "Install.js"), "utf8"));
check("Install takes the file list from files.txt", fs.readFileSync(path.join(ROOT, "scriptable", "files.txt"), "utf8").split("\n").filter(l => l && !l.startsWith("#")).every(f => fs.existsSync(path.join(dir, f))));
check("Install does not list itself in the first message", !o.alerts[0].message.includes("Install.js"));
o = await run("Install.js", { dir: newDir(), alerts: [0, 0], offline: true });
check("Install offline reports failure", o.alerts[1].title === "Some files failed");

// ---------- Hourly Words widget ----------
dir = newDir();
o = await run("Hourly Words.js", { dir, widget: true, family: "accessoryRectangular" });
check("first widget run downloads HSK1-2 by itself", fs.existsSync(path.join(dir, "hsk1-2.json")));
check("widget shows a word with pinyin and meaning", o.texts.length >= 2 && o.texts.join(" ").includes(" ") && o.texts.every(t => t && t.trim()));
check("widget opens the detail page on tap", /^scriptable:\/\/\/run\/Hourly%20Words\?word=/.test(o.widget.url));
const firstWord = decodeURIComponent(o.widget.url.match(/word=([^&]+)/)[1]);
check("shown word is marked as seen", read(dir, "hanzi-progress.json").seen[firstWord] === 1);

o = await run("Hourly Words.js", { dir, widget: true, family: "accessoryRectangular", param: "hsk4" });
const hsk4 = new Set(read(dir, "hsk4.json").words.map(w => w.hanzi));
check("Parameter hsk4 shows an HSK4 word", hsk4.has(decodeURIComponent(o.widget.url.match(/word=([^&]+)/)[1])));
check("Parameter levels go into the tap link", o.widget.url.includes("levels=hsk4"));

let offlineDir = newDir();
o = await run("Hourly Words.js", { dir: offlineDir, widget: true, family: "small", offline: true });
check("offline with no saved list shows a clear message", o.texts.join(" ").includes("No words yet"));
o = await run("Hourly Words.js", { dir, widget: true, family: "small", offline: true });
check("offline with a saved list still shows a word", !!o.widget.url);

// old copy (8 days) is downloaded again; fresh copy is not
const p12 = path.join(dir, "hsk1-2.json");
fs.utimesSync(p12, new Date(Date.now() - 8 * 86400000), new Date(Date.now() - 8 * 86400000));
o = await run("Hourly Words.js", { dir, widget: true, family: "small" });
check("a list older than 7 days is downloaded again", o.requests === 1 && Date.now() - fs.statSync(p12).mtimeMs < 60000);
o = await run("Hourly Words.js", { dir, widget: true, family: "small" });
check("a fresh list is not downloaded again", o.requests === 0);

for (const f of ["accessoryInline", "accessoryCircular", "accessoryRectangular", "small", "medium", "large"]) {
  o = await run("Hourly Words.js", { dir, widget: true, family: f });
  check("family " + f + " builds with refresh date", o.widget && o.widget.refreshAfterDate instanceof Date && o.texts.length > 0);
}

// every word once before repeats (deck), with no known words
dir = newDir();
fs.copyFileSync(path.join(ROOT, "data", "hsk3.json"), path.join(dir, "hsk3.json"));
const n3 = read(dir, "hsk3.json").words.length;
const shown = new Set();
for (let i = 0; i < n3; i++) {
  const s = fs.existsSync(path.join(dir, "hanzi-widget-state.json")) ? read(dir, "hanzi-widget-state.json") : {};
  if (s.hsk3) { s.hsk3.until = 0; fs.writeFileSync(path.join(dir, "hanzi-widget-state.json"), JSON.stringify(s)); }
  o = await run("Hourly Words.js", { dir, widget: true, family: "small", param: "hsk3" });
  shown.add(decodeURIComponent(o.widget.url.match(/word=([^&]+)/)[1]));
}
check(`every HSK3 word shows once in ${n3} refreshes`, shown.size === n3);

// known words show much less often
const words3 = read(dir, "hsk3.json").words.map(w => w.hanzi);
const known = Object.fromEntries(words3.slice(0, 150).map(h => [h, 1]));
fs.writeFileSync(path.join(dir, "hanzi-progress.json"), JSON.stringify({ known, seen: {} }));
fs.unlinkSync(path.join(dir, "hanzi-widget-state.json"));
let knownShown = 0;
for (let i = 0; i < 150; i++) {
  const s = fs.existsSync(path.join(dir, "hanzi-widget-state.json")) ? read(dir, "hanzi-widget-state.json") : {};
  if (s.hsk3) { s.hsk3.until = 0; fs.writeFileSync(path.join(dir, "hanzi-widget-state.json"), JSON.stringify(s)); }
  o = await run("Hourly Words.js", { dir, widget: true, family: "small", param: "hsk3" });
  if (known[decodeURIComponent(o.widget.url.match(/word=([^&]+)/)[1])]) knownShown++;
}
check(`known words show rarely (${knownShown} of 150 refreshes)`, knownShown < 40);

// my words are included and survive updates
dir = newDir();
fs.writeFileSync(path.join(dir, "mywords.txt"), "# My words\n螺蛳粉 | luósīfěn | river snail rice noodles\n");
fs.writeFileSync(path.join(dir, "hanzi-settings.json"), JSON.stringify({ levels: ["hsk3"] }));
o = await run("Hourly Words.js", { dir, query: { word: "螺蛳粉" }, web: [] });
check("tap link opens a detail page for my own word", o.html.length === 1 && o.html[0].includes("螺蛳粉") && o.html[0].includes("river snail"));
await run("Hourly Words.js", { dir, alerts: ["Update", 0, -1] });
check("updating lists keeps mywords.txt", fs.readFileSync(path.join(dir, "mywords.txt"), "utf8").includes("螺蛳粉"));

// ---------- detail page ----------
dir = newDir();
o = await run("Hourly Words.js", { dir, query: { word: "晚上", levels: "hsk1-2" }, web: ["known", "next", "speak:晚上"] });
const page = o.html[0];
check("detail page has meanings, measure word and example", page.includes("evening") && page.includes("Measure word") && page.includes("晚上好"));
check("detail page has a Play button", page.includes("say("));
check("Play uses the iPhone voice, no recorded audio", !page.includes("data-say") && !page.includes("main/audio/") && page.includes("function voice("));
check("Mark known saves the word", read(dir, "hanzi-progress.json").known["晚上"] === 1);
check("Next word loads another word", o.html.length === 2 && !o.html[1].includes('<div class="hanzi" data-look>晚上</div>'));
check("speech fallback uses Speech.speak", o.speak[0] === "晚上");
o = await run("Hourly Words.js", { dir, query: { word: "晚上", levels: "hsk1-2" }, web: ["known"] });
check("Mark known again undoes it", !read(dir, "hanzi-progress.json").known["晚上"]);
check("page actions are caught and the page stays open", o.allowed.length === 1 && o.allowed[0] === false);
check("detail page does not use the callback loop", !page.includes("__wait") && page.includes('location.href = "hanzi://"'));
check("Mark known button updates on the page", page.includes("toggleKnown()"));
check("detail page escapes HTML", !/<li>[^<]*<script/.test(page));
check("detail page has one Listen, for the word, not the example", (page.match(/>Listen<\/button>/g) || []).length === 1 && !page.includes(">Play</button>"));
check("detail page has one Write button, for the word", (page.match(/>Write<\/button>/g) || []).length === 1);
o = await run("Hourly Words.js", { dir, query: { word: "晚上", levels: "hsk1-2" }, web: ['write:["晚上","wǎnshang","evening"]'] });
check("Write button opens the Write script on that word", o.opened.length === 1 && o.opened[0].startsWith("scriptable:///run/Write?word=" + encodeURIComponent("晚上") + "&pinyin=") && o.allowed[0] === false);
{
  const hd = newDir();
  const wordOf = h => (h.match(/<div class="hanzi" data-look>([^<]+)<\/div>/) || [])[1];
  const h = await run("Hourly Words.js", { dir: hd, query: { word: "晚上", levels: "hsk1-2" }, web: ["next", "next", "prev", "next", "next"] });
  const ws = h.html.map(wordOf);
  check("detail page bar has Back, Mark known and Next word", h.html[0].includes("act('prev')") && h.html[0].includes(">Back</button>") && h.html[0].includes(">Mark known</button>") && h.html[0].includes(">Next word</button>"));
  check("Back is disabled on the first word and enabled after Next", /id="prev"[^>]*disabled/.test(h.html[0]) && !/id="prev"[^>]*disabled/.test(h.html[1]) && !/id="prev"[^>]*disabled/.test(h.html[3]));
  check("Back and Next walk the word history (W0,W1,W2,W1,W2,W3)", ws.length === 6 && ws[0] === "晚上" && ws[3] === ws[1] && ws[4] === ws[2] && ws[1] !== ws[2] && ws[5] !== ws[1] && ws[5] !== ws[2]);
  const hp = read(hd, "hanzi-progress.json");
  check("Back and forward through history do not add extra seen or review entries", Object.keys(hp.seen).length === 3 && Object.keys(hp.review).join(",") === "晚上");
  const hk = await run("Hourly Words.js", { dir: newDir(), query: { word: "晚上", levels: "hsk1-2" }, web: ["known", "next", "prev"] });
  check("Known button shows the right state after Back", wordOf(hk.html[2]) === "晚上" && /id="known" class="on"[^>]*>Known<\/button>/.test(hk.html[2]) && (wordOf(hk.html[1]) === "晚上" || !/id="known" class="on"/.test(hk.html[1])) && /id="prev"[^>]*disabled/.test(hk.html[2]));
  const hp0 = await run("Hourly Words.js", { dir: hd, query: { word: "晚上", levels: "hsk1-2" }, web: ["prev"] });
  check("Back on the first word does nothing", hp0.html.length === 1 && hp0.allowed[0] === false);
  const hx = await run("Hourly Words.js", { dir: hd, query: { word: "晚上", levels: "hsk1-2" }, web: ["next", "explore:晚上", "xback"] });
  check("Explore xback returns to the current word after Next", hx.html.length === 4 && wordOf(hx.html[3]) === wordOf(hx.html[1]) && !/id="prev"[^>]*disabled/.test(hx.html[3]));
}

// ---------- review of tapped words ----------
dir = newDir();
fs.writeFileSync(path.join(dir, "hanzi-settings.json"), JSON.stringify({ levels: ["hsk3"] }));
const DAY = 24 * 60 * 60 * 1000;
const setProgress = f => { const p = read(dir, "hanzi-progress.json"); f(p); fs.writeFileSync(path.join(dir, "hanzi-progress.json"), JSON.stringify(p)); };
const expire = () => { const p = path.join(dir, "hanzi-widget-state.json"); if (fs.existsSync(p)) { const s = read(dir, "hanzi-widget-state.json"); if (s.hsk3) s.hsk3.until = 0; fs.writeFileSync(p, JSON.stringify(s)); } };
const widgetWord = async () => { expire(); const r = await run("Hourly Words.js", { dir, widget: true, family: "accessoryRectangular" }); return decodeURIComponent(r.widget.url.match(/word=([^&]+)/)[1]); };
const rw = (await widgetWord());
await run("Hourly Words.js", { dir, query: { word: rw, levels: "hsk3" }, web: [] });
let rv = read(dir, "hanzi-progress.json").review[rw];
check("tapping the widget word puts it in review for 1 day", rv && rv.step === 0 && Math.abs(rv.due - Date.now() - DAY) < 60000);
let early = 0;
for (let i = 0; i < 20; i++) if ((await widgetWord()) === rw) early++;
check("a review word does not come back before its day", early <= 1);
setProgress(p => { p.review[rw].due = Date.now() - 1000; });
check("a due review word shows at the next refresh", (await widgetWord()) === rw);
check("a shown review word waits for a tap", read(dir, "hanzi-progress.json").review[rw].due === 0);
await run("Hourly Words.js", { dir, query: { word: rw, levels: "hsk3" }, web: [] });
rv = read(dir, "hanzi-progress.json").review[rw];
check("tapping it again waits 3 days", rv.step === 1 && Math.abs(rv.due - Date.now() - 3 * DAY) < 60000);
await run("Hourly Words.js", { dir, query: { word: rw, levels: "hsk3" }, web: [] });
check("a second tap on the same day does not skip a step", read(dir, "hanzi-progress.json").review[rw].step === 1);
setProgress(p => { p.review[rw] = { step: 2, due: 0, shown: Date.now() }; });
await run("Hourly Words.js", { dir, query: { word: rw, levels: "hsk3" }, web: [] });
check("the wait stops growing at 7 days", read(dir, "hanzi-progress.json").review[rw].step === 2);
setProgress(p => { p.review[rw] = { step: 1, due: 0, shown: Date.now() - 2 * DAY }; });
await widgetWord();
check("a review word not tapped leaves the review list", !read(dir, "hanzi-progress.json").review[rw]);
await run("Hourly Words.js", { dir, query: { word: rw, levels: "hsk3" }, web: ["known"] });
setProgress(p => { p.review[rw].due = Date.now() - 1000; });
await widgetWord();
check("a known word leaves the review list", !read(dir, "hanzi-progress.json").review[rw]);
o = await run("Hourly Words.js", { dir, query: { word: rw, levels: "hsk3" }, web: [] });
check("tapping a known word does not add it to review", !read(dir, "hanzi-progress.json").review[rw]);
o = await run("Hourly Words.js", { dir, query: { word: rw, levels: "hsk3" }, web: ["known", "next"] });
const nextW = (o.html[1].match(/<div class="hanzi" data-look>([^<]+)<\/div>/) || [])[1];
check("Next word on the page is not added to review", nextW && !read(dir, "hanzi-progress.json").review[nextW]);

// ---------- tap a character: dictionary card (Hourly Words and Radicals) ----------
const card = js => JSON.parse(js.slice("showCard(".length, -1));
let ld = newDir();
o = await run("Hourly Words.js", { dir: ld, query: { word: "晚上" }, web: ["look:1:晚上吃饭", "look:2:吃饭", "look:3:饭", "look:4:x", "look:5:"] });
const scriptsOk = h => [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].every(m => { try { new Function(m[1]); return true; } catch (e) { return false; } });
check("the page scripts have no syntax errors", scriptsOk(o.html[0]));
check("the word and the example sentence can be tapped", o.html[0].includes('class="hanzi" data-look') && o.html[0].includes("function showCard"));
check("a tap finds the longest word that starts there", card(o.js[0]).word === "晚上" && card(o.js[0]).len === 2 && card(o.js[0]).id === 1 && card(o.js[0]).entries[0].pinyin.length > 0);
check("a tap on 吃 finds 吃饭 with pinyin and meaning", card(o.js[1]).word === "吃饭" && /eat/.test(card(o.js[1]).entries[0].meaning));
check("one character works too", card(o.js[2]).word === "饭" && card(o.js[2]).len === 1);
check("the dictionary is saved for next time", fs.statSync(path.join(ld, "dict.txt")).size > 100000);
check("not a Chinese word: a clear note", card(o.js[3]).note === "Not in the dictionary." && o.js.length === 5);
o = await run("Hourly Words.js", { dir: ld, query: { word: "晚上" }, web: ["look:1:饭"], offline: true });
check("the saved dictionary works offline", card(o.js[0]).word === "饭" && card(o.js[0]).entries.length === 1);
const ld2 = newDir();
fs.copyFileSync(path.join(ROOT, "data", "hsk1-2.json"), path.join(ld2, "hsk1-2.json"));
o = await run("Hourly Words.js", { dir: ld2, query: { word: "晚上" }, web: ["look:1:饭"], offline: true });
check("no dictionary and offline: a clear note", /needs the internet/.test(card(o.js[0]).note));
// Explore: the full dictionary page, with Back through the pages
fs.copyFileSync(path.join(ROOT, "scriptable", "radicals.txt"), path.join(ld, "radicals.txt"));
o = await run("Hourly Words.js", { dir: ld, query: { word: "晚上" }, web: ["explore:议", "explore:会议", "xback", "xback", "explore:氵", "speak:议"] });
const xp = o.html[1] || "";
check("the card has Explore and a small close button, no Close button", o.html[0].includes('btn("Explore"') && !o.html[0].includes('btn("Close"') && o.html[0].includes('x.className = "x"'));
check("Explore opens a full page for the word", xp.includes('<div class="big" data-look>议</div>') && xp.includes("<h2>Meaning</h2>") && xp.includes("to discuss"));
check("Explore lists words from your HSK lists with their level", xp.includes("Words with 议 in your lists") && xp.includes('<b data-look>会议</b>') && xp.includes(">HSK 1-2<"));
check("Explore lists more short words from the dictionary, no names", xp.includes("More words with 议") && !xp.includes("上议院") && !xp.includes("中俄边界协议"));
check("Explore shows example sentences and a Back button", xp.includes("<h2>Examples</h2>") && xp.includes("act('xback')"));
check("Explore page scripts work and its characters can be tapped", scriptsOk(xp) && xp.includes("function showCard") && xp.includes('btn("Explore"'));
check("Explore from an Explore page, then Back twice to the word page", o.html[2].includes('<div class="big" data-look>会议</div>') && o.html[3].includes('<div class="big" data-look>议</div>') && o.html[4].includes('class="hanzi" data-look>晚上<'));
check("Explore on a radical shows the radical", o.html[5].includes("<h2>Radical</h2>") && o.html[5].includes("Water"));
check("Listen on the Explore page speaks", o.speak.includes("议"));
check("Explore on a radical lists all its characters by level", o.html[5].includes("This is a radical") && o.html[5].includes("Characters with 氵") && o.html[5].includes('<span class="tile"><b data-look>河</b>') && o.html[5].includes('<div class="lvl">HSK 1-2</div>'));
check("Explore on a character shows its radical and the other characters with it", xp.includes("<h2>Radical</h2>") && xp.includes('<b data-look>讠</b>') && xp.includes("Other characters with 讠") && xp.includes('<b data-look>说</b>') && !xp.includes('<span class="tile"><b data-look>议</b>'));
check("Explore on a word shows the radical of each character", o.html[2].includes("<h2>Radicals</h2>") && o.html[2].includes('<b data-look>会</b> <span class="mn">→</span> <b data-look>人</b>'));
check("radical-chars.json is saved for next time", fs.existsSync(path.join(ld, "radical-chars.json")));
o = await run("Hourly Words.js", { dir: ld, query: { word: "晚上" }, web: ["explore:当"] });
check("a character whose radical is not one of the 50 has no radical section", !o.html[1].includes("<h2>Radical") && o.html[1].includes("<h2>Meaning</h2>"));
check("Hourly Words, Radicals and Write have the same dictionary code", (() => {
  const block = f => { const t = fs.readFileSync(path.join(ROOT, "scriptable", f), "utf8"); return t.slice(t.indexOf("// ---------- tap a character"), t.indexOf("mainPage());\n}") + 13); };
  return block("Hourly Words.js").length > 500 && ["Radicals.js", "Write.js", "Write 2.js"].every(f => block(f) === block("Hourly Words.js"));
})());

// ---------- menu ----------
dir = newDir();
o = await run("Hourly Words.js", { dir, alerts: ["Choose levels", "HSK 4", "HSK 1-2", -1, 0, -1] });
check("Choose levels saves HSK4 only", JSON.stringify(read(dir, "hanzi-settings.json").levels) === '["hsk4"]');
check("Choose levels downloads the new level", fs.existsSync(path.join(dir, "hsk4.json")));
o = await run("Hourly Words.js", { dir, alerts: ["Choose levels", "HSK 4", -1, 0, -1] });
check("the last level cannot be turned off", JSON.stringify(read(dir, "hanzi-settings.json").levels) === '["hsk4"]');
o = await run("Hourly Words.js", { dir, widget: true, family: "small" });
check("widget follows the saved levels", hsk4.has(decodeURIComponent(o.widget.url.match(/word=([^&]+)/)[1])));
o = await run("Hourly Words.js", { dir, alerts: ["Progress", 0, -1] });
check("Progress lists every level", /HSK 4: seen 1 of \d+/.test(o.alerts[1].message) && o.alerts[1].message.includes("HSK 5: not downloaded"));
o = await run("Hourly Words.js", { dir, alerts: ["Show a word", -1] });
check("Show a word opens a detail page", o.html.length === 1);

// ---------- Write (path: radicals, then simple words) ----------
for (const [f, m] of [["Write 2.js", "random"], ["Write Saved.js", "saved"]]) check("Write and " + f + " differ only in MODE", (() => {
  const a = fs.readFileSync(path.join(ROOT, "scriptable", "Write.js"), "utf8").split("\n");
  const b = fs.readFileSync(path.join(ROOT, "scriptable", f), "utf8").split("\n");
  const diff = a.map((l, i) => l === b[i] ? null : l + " / " + b[i]).filter(Boolean);
  return a.length === b.length && diff.length === 1 && diff[0].includes('MODE = "path"') && diff[0].includes('MODE = "' + m + '"');
})());
const pathItems = fs.readFileSync(path.join(ROOT, "scriptable", "write-path.txt"), "utf8").split("\n").filter(l => l.trim() && !l.startsWith("#")).map(l => l.split("|")[0].trim());
const pathLines = fs.readFileSync(path.join(ROOT, "scriptable", "write-path.txt"), "utf8").split("\n").filter(l => l.trim() && !l.startsWith("#")).map(l => l.split("|").map(x => x.trim()));
const radIdx = pathLines.map((p, i) => p[3] === "radical" ? i : -1).filter(i => i >= 0);
check("write-path.txt starts with 20 radicals, each followed by 3 characters", radIdx.length === 20 && radIdx.every((r, k) => r === k * 4) && pathItems[0] === "人" && pathItems[76] === "艹");
check("the 3 characters after a radical are single characters, not radicals", radIdx.every(r => [1, 2, 3].every(d => Array.from(pathItems[r + d]).length === 1 && pathLines[r + d].length === 3)));
check("write-path.txt has no duplicates", new Set(pathItems).size === pathItems.length);
dir = newDir();
const firstChars = item => "CHARS = " + JSON.stringify(Array.from(item));
const radSet = new Set(radIdx.map(r => pathItems[r]));
const groupOf = {}; radIdx.forEach(r => [1, 2, 3].forEach(d => { groupOf[pathItems[r + d]] = pathItems[r]; }));
// Checks one random order: every radical comes with its 3 characters, then 1 or 2 other words.
function goodOrder(order) {
  if (!order || order.length !== pathItems.length || new Set(order).size !== order.length || !radSet.has(order[0])) return false;
  for (let i = 0; i < order.length; i++) {
    if (!radSet.has(order[i])) continue;
    const r = pathItems.indexOf(order[i]);
    if (order.slice(i + 1, i + 4).join() !== pathItems.slice(r + 1, r + 4).join()) return false;
    let k = 0; while (i + 4 + k < order.length && !radSet.has(order[i + 4 + k])) k++;
    if (i + 4 + k < order.length && (k < 1 || k > 2)) return false;
    if ([...order.slice(i + 4, i + 4 + k)].some(h => groupOf[h])) return false;
  }
  return true;
}
o = await run("Write.js", { dir, web: ["next", "next"] });
let order = read(dir, "hanzi-write-path.json").order;
check("Write starts with a radical and saves a random order", o.html[0].includes(firstChars(order[0])) && radSet.has(order[0]));
check("each radical comes with its 3 characters, then 1 or 2 other words", goodOrder(order));
let orders = new Set();
for (let i = 0; i < 6; i++) { const d2 = newDir(); await run("Write.js", { dir: d2 }); const o2 = read(d2, "hanzi-write-path.json").order; orders.add(o2.join()); if (!goodOrder(o2)) orders.add("bad"); }
check("the order is random each time and always keeps the rule", orders.size > 3 && !orders.has("bad"));
check("a radical has a Radical tag at the top", o.html[0].includes('<span class="lv">Radical</span>') && !o.html[0].includes("| radical"));
check("a character after a radical has no tag", !o.html[1].includes('class="lv"'));
check("Next goes through the order", o.html[1].includes(firstChars(order[1])) && o.html[2].includes(firstChars(order[2])));
check("Write remembers where you stopped", read(dir, "hanzi-write-path.json").pos === 2);
o = await run("Write.js", { dir, web: ["done:" + order[2]] });
check("Write opens where you stopped, same order", o.html[0].includes(firstChars(order[2])) && read(dir, "hanzi-write-path.json").order.join() === order.join());
check("finishing an item moves to the next one", read(dir, "hanzi-write-path.json").pos === 3);
o = await run("Write.js", { dir, web: ["done:" + order[3], "next"] });
check("Next after finishing does not skip an item", o.html[1].includes(firstChars(order[4])) && read(dir, "hanzi-write-path.json").pos === 4);
check("Write path keeps its own progress file", !fs.existsSync(path.join(dir, "hanzi-write.json")) && !fs.existsSync(path.join(dir, "hanzi-progress.json")));
const st0 = read(dir, "hanzi-write-path.json");
fs.writeFileSync(path.join(dir, "hanzi-write-path.json"), JSON.stringify(Object.assign(st0, { pos: order.length - 1 })));
o = await run("Write.js", { dir, web: ["next"] });
const order2 = read(dir, "hanzi-write-path.json").order;
check("after the last item a new random round starts", read(dir, "hanzi-write-path.json").pos === 0 && o.html[1].includes(firstChars(order2[0])) && goodOrder(order2) && order2.join() !== order.join());
fs.writeFileSync(path.join(dir, "hanzi-write-path.json"), JSON.stringify({ done: {}, deck: [], pos: 12, at: "心" }));
o = await run("Write.js", { dir });
check("an old progress file without an order gets a new round", goodOrder(read(dir, "hanzi-write-path.json").order) && read(dir, "hanzi-write-path.json").pos === 0);
order = read(dir, "hanzi-write-path.json").order;
const posBefore = read(dir, "hanzi-write-path.json").pos;
o = await run("Write.js", { dir, query: { word: "螃蟹", pinyin: "pángxiè", meaning: "crab" }, web: ["done:螃蟹", "next"] });
check("Write ?word= shows that word, even if it is not in the list", o.html[0].includes(firstChars("螃蟹")) && o.html[0].includes("crab") && o.html[0].includes("pángxiè"));
check("a single word does not move your place in the list", read(dir, "hanzi-write-path.json").pos === posBefore);
check("Next after a single word goes back to your place", o.html[1].includes(firstChars(order[posBefore])));
check("Write page says Listen", o.html[0].includes(">Listen</button>"));
o = await run("Write.js", { dir, web: ["next", "next", "back", "back", "next", "next", "next"] });
const posB = read(dir, "hanzi-write-path.json").pos;
const pageWord = h => (h.match(/var WORD = (".*?")/) || [])[1];
check("Back is off on the first word and on after Next", /id="back"[^>]*disabled/.test(o.html[0]) && !/id="back"[^>]*disabled/.test(o.html[1]));
check("Back goes to the words before, Next goes forward again", pageWord(o.html[3]) === pageWord(o.html[1]) && pageWord(o.html[4]) === pageWord(o.html[0]) && pageWord(o.html[5]) === pageWord(o.html[1]) && pageWord(o.html[6]) === pageWord(o.html[2]));
check("Back and Next through seen words do not move your place", read(dir, "hanzi-write-path.json").pos === posB && pageWord(o.html[7]) !== pageWord(o.html[2]));
check("colours are Green at first, with no theme button on the page", o.html[0].includes('data-theme="green"') && o.html[0].includes("--accent:#108652") && !o.html[0].includes("nextTheme") && !o.html[0].includes(">Auto</button>"));
check("Write has no dark colours", !o.html[0].includes("prefers-color-scheme") && !o.html[0].includes("#0E1F16"));
check("Save sits next to Listen and Explore, with the same style", />Explore<\/button><button class="play" id="save" onclick="toggleSave\(\)">Save<\/button><\/div>/.test(o.html[0]) && !o.html[0].includes('class="save'));
check("swipe changes the round, but not on the boxes or buttons", o.html[0].includes("function goRound(r)") && o.html[0].includes('closest(".pad, .bar, .sheetbox, button")') && o.html[0].includes("goRound(round + (dx < 0 ? 1 : -1))") && scriptsOk(o.html[0]));
// Write Colours: the colours are chosen in their own script
o = await run("Write Colours.js", { dir, alerts: ["Coral", 0] });
check("Write Colours shows the 2 colour sets with Green ticked", o.alerts[0].actions.join("|") === "[x] Green|Blue & Coral" && o.alerts[1].title === "Saved");
check("Write Colours saves theme.txt", fs.readFileSync(path.join(dir, "hanzi-write", "theme.txt"), "utf8") === "coral");
o = await run("Write.js", { dir, web: ["theme:green", "next", "explore:门"] });
check("Write uses Blue & Coral from Write Colours and ignores the old theme action", o.html[0].includes('data-theme="coral"') && o.html[1].includes("--bg:#DED9D3") && o.html[1].includes("linear-gradient(90deg, #3E5889, #EF6A45)") && fs.readFileSync(path.join(dir, "hanzi-write", "theme.txt"), "utf8") === "coral");
{
  const xh = JSON.parse(o.js.find(j => j.startsWith("openExplore(")).slice(12, -1));
  check("Explore in Write takes the Write colours and stays light", xh.includes(":root { --bg:#DED9D3") && !xh.includes("prefers-color-scheme"));
}
o = await run("Write Colours.js", { dir, alerts: [-1] });
check("Write Colours: Cancel changes nothing", o.alerts[0].actions[1] === "[x] Blue & Coral" && o.alerts.length === 1 && fs.readFileSync(path.join(dir, "hanzi-write", "theme.txt"), "utf8") === "coral");
o = await run("Write Colours.js", { dir: newDir(), alerts: ["Green", 0] });
check("Write Colours works before Write ever ran", o.alerts[1].message.includes("Green"));
for (const old of ["dark", "light", "auto"]) {
  fs.writeFileSync(path.join(dir, "hanzi-write", "theme.txt"), old);
  o = await run("Write.js", { dir });
  check("an old theme.txt (" + old + ") becomes Green", o.html[0].includes('data-theme="green"'));
}
// Radicals: a "Radical" tag and a row with its 3 example characters
const radPos = order.findIndex(h => radSet.has(h));
fs.writeFileSync(path.join(dir, "hanzi-write-path.json"), JSON.stringify(Object.assign(read(dir, "hanzi-write-path.json"), { pos: radPos })));
const grp = order.slice(radPos + 1, radPos + 4);
o = await run("Write.js", { dir, web: ["word:" + grp[1], "back", "word:" + grp[0], "next", "word:不是例子"] });
check("a radical shows its 3 characters from write-path.txt", o.html[0].includes("Examples:") && grp.every(h => o.html[0].includes('&quot;word:' + h + '&quot;')));
check("tapping an example opens it, Back goes to the radical", pageWord(o.html[1]) === JSON.stringify(grp[1]) && pageWord(o.html[2]) === JSON.stringify(order[radPos]) && /id="back"[^>]*disabled/.test(o.html[2]) && !/id="back"[^>]*disabled/.test(o.html[1]));
check("a word that is not a radical has no example row", !o.html[1].includes("Examples:"));
check("Next after an example goes back to your place", pageWord(o.html[4]) === JSON.stringify(order[radPos]) && read(dir, "hanzi-write-path.json").pos === radPos);
check("a character that is not an example is ignored", o.html.length === 5);
o = await run("Write.js", { dir, query: { word: "彳", pinyin: "chì", meaning: "Step" }, web: ["word:往"] });
check("a radical from radicals.txt gets the tag and its 3 examples", o.html[0].includes('<span class="lv">Radical</span>') && ["很", "往", "得"].every(h => o.html[0].includes('&quot;word:' + h + '&quot;')) && o.html[0].includes("wǎng"));
check("an example from radicals.txt opens with its pinyin and meaning", pageWord(o.html[1]) === '"往"' && o.html[1].includes("toward"));
o = await run("Write 2.js", { dir: newDir(), query: { word: "氵" } });
check("Write 2 also tags radicals", o.html[0].includes('<span class="lv">Radical</span>') && o.html[0].includes('&quot;word:河&quot;'));
// The radical of a character: a chip that opens it, or "?" with a short note
const radH = order[radPos];
o = await run("Write.js", { dir, web: ["word:" + grp[1], "rad:" + radH, "back", "rad:不是部首"] });
check("a radical page has no Radical: row", !o.html[0].includes("Radical:</span>"));
const sheetsOf = h => JSON.parse((h.match(/var SHEETS = (.*?), LVN = /) || [])[1] || "[]");
check("an example character shows its radical chip, which opens the info sheet", o.html[1].includes("Radical:</span>") && o.html[1].includes('onclick="openRad(0)"') && sheetsOf(o.html[1])[0].hanzi === radH);
check("the sheet lists the characters with the radical and has a Write button", sheetsOf(o.html[1])[0].chars.some(c => c[0] === grp[1]) && sheetsOf(o.html[1])[0].own === false && o.html[1].includes('"Write " + r.hanzi'));
check("tapping the radical chip opens the radical with its tag and examples", pageWord(o.html[2]) === JSON.stringify(radH) && o.html[2].includes('<span class="lv">Radical</span>') && o.html[2].includes("Examples:"));
check("Back from the radical goes to the character", pageWord(o.html[3]) === JSON.stringify(grp[1]));
check("a radical that is not the word's is ignored", o.html.length === 4);
o = await run("Write.js", { dir, query: { word: "往", pinyin: "wǎng", meaning: "toward" }, web: ["rad:彳"] });
check("a character shows its radical with pinyin and name", sheetsOf(o.html[0])[0].hanzi === "彳" && o.html[0].includes("chì") && o.html[0].includes("Step"));
check("its radical opens with the tag and 3 examples", pageWord(o.html[1]) === '"彳"' && o.html[1].includes('<span class="lv">Radical</span>') && o.html[1].includes('&quot;word:很&quot;'));
o = await run("Write 2.js", { dir: newDir(), query: { word: "当" }, web: ["rad:小"] });
check("a word with no radical data gets a ? chip with a note", o.html[0].includes('class="chip none"') && o.html[0].includes("This word has no radical data yet.") && o.html[0].includes('id="toast"'));
check("the ? chip opens nothing", o.html.length === 1);
// Explore in Write: dictionary pages in frames over the writing page, which is not reloaded
o = await run("Write 2.js", { dir: newDir(), query: { word: "谢谢" }, web: ["explore:谢", "look:1:谢谢", "explore:谢谢", "xback", "xback", 'write:["请","qǐng","please"]', "back", "explore:abc"] });
const xjs = o.js.filter(j => j.startsWith("openExplore(")).map(j => JSON.parse(j.slice(12, -1)));
check("Write has an Explore button next to Listen", /Listen<\/button><button class="play" id="explore" onclick="act\(&quot;explore:谢谢&quot;\)">Explore</.test(o.html[0]) && scriptsOk(o.html[0]));
check("Explore opens the dictionary page over the writing page, not a new page", xjs.length === 2 && xjs[0].includes('<div class="big" data-look>谢</div>') && xjs[0].includes("Other characters with 讠") && xjs[1].includes('<div class="big" data-look>谢谢</div>'));
check("the Explore page sends its actions through Write", xjs[0].includes("window.parent.act(a)") && scriptsOk(xjs[0]));
check("a tapped character's card goes to the Explore page on top", o.js.some(j => j.startsWith("showCard(") && j.includes('"word":"谢谢"')) && o.html[0].includes("f.contentWindow.showCard(d)"));
check("Back closes the Explore pages one by one, the writing page stays", o.js.filter(j => j === "closeExplore()").length === 2 && pageWord(o.html[1]) === '"请"');
check("Write on a card opens that word, Back comes back", pageWord(o.html[2]) === '"谢谢"' && o.html.length === 3);
check("Explore with no Chinese is ignored", xjs.length === 2);
// radical-chars.json: the 50 radicals of radicals.txt and the HSK characters with them
const rcj = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "radical-chars.json"), "utf8")).radicals;
const fifty = fs.readFileSync(path.join(ROOT, "scriptable", "radicals.txt"), "utf8").split("\n").filter(l => l.includes("|") && !l.startsWith("#")).map(l => l.split("|")[0].trim());
check("radical-chars.json has only radicals from radicals.txt", Object.keys(rcj).every(r => fifty.includes(r)) && Object.keys(rcj).length >= 45);
check("radical-chars.json: 问 间 闭 under 门, 谢 under 讠, 朋 under 月", ["问", "间", "闭"].every(c => rcj["门"].chars.some(e => e[0] === c)) && rcj["讠"].chars.some(e => e[0] === "谢") && rcj["月"].chars.some(e => e[0] === "朋"));
o = await run("Write 2.js", { dir: newDir(), query: { word: "谢谢" }, web: ["char:请", "back", "char:不在"] });
check("Write 2: 谢 shows 讠 from radical-chars.json", sheetsOf(o.html[0])[0].hanzi === "讠" && o.html[0].includes("Speech"));
check("a character in the sheet opens to write, Back comes back", pageWord(o.html[1]) === '"请"' && pageWord(o.html[2]) === '"谢谢"');
check("a character that is not in the sheet is ignored", o.html.length === 3);
o = await run("Write 2.js", { dir: newDir(), query: { word: "门" }, web: ["char:问"] });
check("a radical page has an All chip for its full list, without a Write button", o.html[0].includes('onclick="openRad(0)">All ') && sheetsOf(o.html[0])[0].own === true && pageWord(o.html[1]) === '"问"');
o = await run("Write.js", { dir, offline: true });
check("Write path works offline with the saved list", o.html.length === 1 && o.html[0].includes("CHARS = "));
o = await run("Write.js", { dir: newDir(), offline: true });
check("Write path offline the first time: a clear message", o.alerts.length === 1 && o.alerts[0].message.includes("needs the internet"));

// ---------- Save and Write Saved ----------
{
  const sd = newDir();
  const savedOf = () => read(path.join(sd, "hanzi-write"), "saved.json").words.map(x => x.hanzi).join(",");
  let s = await run("Write Saved.js", { dir: sd });
  check("Write Saved with no saved words says how to add one", s.alerts[0].message.includes("No saved words yet") && !s.html.length);
  s = await run("Write 2.js", { dir: sd, query: { word: "谢谢" }, web: ["save:1"] });
  check("Save adds the word with pinyin and meaning", savedOf() === "谢谢" && read(path.join(sd, "hanzi-write"), "saved.json").words[0].pinyin === "xièxie");
  s = await run("Write.js", { dir: sd, query: { word: "学生" }, web: ["save:1", "next", "back"] });
  check("a saved word shows Saved when you come back to it", s.html[2].includes('<button class="play on" id="save" onclick="toggleSave()">Saved</button>') && !s.html[1].includes('class="play on" id="save"'));
  check("saving from Write keeps the words saved in Write 2", savedOf() === "谢谢,学生");
  s = await run("Write Saved.js", { dir: sd, web: ["next", "next"] });
  const sw = s.html.map(pageWord);
  check("Write Saved shows only saved words, marked Saved", sw.length === 3 && sw.every(x => x === '"谢谢"' || x === '"学生"') && s.html.every(h => h.includes('class="play on" id="save"')));
  check("Write Saved shows both words before one comes back", sw[0] !== sw[1]);
  check("Write Saved has no level tag and keeps its own progress", !s.html[0].includes('class="lv"') && fs.existsSync(path.join(sd, "hanzi-write-saved.json")));
  s = await run("Write Saved.js", { dir: sd, query: { word: "学生" }, web: ["save:0", "save:0"] });
  check("Saved again takes the word out", savedOf() === "谢谢");
  s = await run("Write Saved.js", { dir: sd, web: ["save:9"] });
  check("a wrong save action changes nothing", savedOf() === "谢谢" && pageWord(s.html[0]) === '"谢谢"');
}

// ---------- Write 2 (random words from your levels) ----------
dir = newDir();
fs.copyFileSync(path.join(ROOT, "data", "hsk1-2.json"), path.join(dir, "hsk1-2.json"));
fs.writeFileSync(path.join(dir, "hanzi-settings.json"), JSON.stringify({ levels: ["hsk1-2"] }));
fs.writeFileSync(path.join(dir, "hanzi-progress.json"), JSON.stringify({ known: { "我": 1 }, seen: {}, review: { "你": { step: 0, due: 1 } } }));
const shared = ["hsk1-2.json", "hanzi-settings.json", "hanzi-progress.json"].map(f => fs.readFileSync(path.join(dir, f), "utf8"));
o = await run("Write 2.js", { dir, query: { word: "谢谢" }, web: ["done:谢谢", "next", "speak:谢谢"] });
let wp = o.html[0];
check("Write opens a page for the word", o.html.length >= 1 && wp.includes("xièxie") && wp.includes("to thank"));
check("Write page has the library and stroke data inside", wp.includes("// HanziWriter") && wp.includes('"src":"谢.json"') && wp.includes('CHARS = ["谢","谢"]'));
check("Write page has the grid, Hint, Show strokes and Play", wp.includes('class="grid"') && wp.includes(">Hint<") && wp.includes(">Show strokes<") && wp.includes("say("));
check("Write page has 3 rounds and the last round has no outline", wp.includes("ROUNDS = 3") && wp.includes("showOutline: round < ROUNDS && !finished"));
check("after round 3 the word can be written again on an empty grid (Round 3 and Round 4 buttons)", wp.includes('onclick="goRound(ROUNDS)">Round 3<') && wp.includes('onclick="goRound(ROUNDS + 1)">Round 4<') && wp.includes("return counted ? ROUNDS + 1 : ROUNDS;") && scriptsOk(wp));
check("writing a word again does not count it twice", wp.includes('if (first) act("done:" + WORD);'));
check("Write page puts every character of the word in one row", wp.includes('id="pads"') && wp.includes("CHARS.map(function (c, i)") && wp.includes("(w - gap * (n - 1)) / n"));
check("Write page asks to turn the phone for words of 3+ characters", wp.includes("CHARS.length >= 3") && wp.includes("Turn your phone sideways"));
check("tapping another box plays its stroke order", wp.includes("function tapPad(i)") && wp.includes('.onclick = function () { tapPad(i); }'));
check("Show strokes plays the whole word", wp.includes("(function play(i)") && wp.includes("play(i + 1)"));
check("Hint in the last round shows the outline for 3 seconds", wp.includes("w.hideOutline(); }, 3000)") && wp.includes("Outline shown for 3 seconds."));
check("Write page grows the boxes when the phone turns", wp.includes('addEventListener("resize"') && wp.includes("@media (orientation: landscape)"));
check("Write saves a written word in hanzi-write.json", read(dir, "hanzi-write.json").done["谢谢"] === 1);
check("Next word loads another word", o.html.length === 2 && !o.html[1].includes("xièxie"));
check("Write Play falls back to Speech.speak", o.speak[0] === "谢谢");
check("page actions are caught and the page stays open", o.allowed.every(a => a === false));
check("Write saves stroke data in the hanzi-write folder", fs.existsSync(path.join(dir, "hanzi-write", "hanzi-writer.min.js")) && fs.existsSync(path.join(dir, "hanzi-write", "c8c22.json")));
check("Write does not change shared files", ["hsk1-2.json", "hanzi-settings.json", "hanzi-progress.json"].every((f, i) => fs.readFileSync(path.join(dir, f), "utf8") === shared[i]));
check("Write does not add files that show up as scripts", fs.readdirSync(dir).filter(f => f.endsWith(".js")).length === 0);
o = await run("Write 2.js", { dir, query: { word: "谢谢" }, offline: true });
check("a word written before works offline", o.html.length === 1 && o.html[0].includes('"src":"谢.json"'));
for (const c of "学生") fs.rmSync(path.join(dir, "hanzi-write", "c" + c.codePointAt(0).toString(16) + ".json"), { force: true }); // "Next word" may have saved them
o = await run("Write 2.js", { dir, query: { word: "学生" }, offline: true });
check("a new word offline says it needs internet", o.html.length === 1 && o.html[0].includes("Check your internet") && o.html[0].includes('id="hint" disabled'));
o = await run("Write 2.js", { dir: (() => { const d = newDir(); fs.copyFileSync(path.join(ROOT, "data", "hsk1-2.json"), path.join(d, "hsk1-2.json")); return d; })(), offline: true });
check("first run offline: a clear message, no error", o.alerts.length === 1 && o.alerts[0].message.includes("needs the internet"));
o = await run("Write 2.js", { dir: newDir(), offline: true });
check("no word lists: a clear message", o.alerts.length === 1 && o.alerts[0].message.includes("run Hourly Words once"));
const allWords = JSON.parse(fs.readFileSync(path.join(dir, "hsk1-2.json"), "utf8")).words.map(w => w.hanzi);
const left = allWords[17];
fs.writeFileSync(path.join(dir, "hanzi-write.json"), JSON.stringify({ done: Object.fromEntries(allWords.filter(h => h !== left).map(h => [h, 1])), deck: [] }));
o = await run("Write 2.js", { dir });
check("words not written yet come first", o.html[0].includes("CHARS = " + JSON.stringify(Array.from(left).filter(c => /\p{Script=Han}/u.test(c)))));
fs.writeFileSync(path.join(dir, "mywords.txt"), "螺蛳粉 | luósīfěn | river snail rice noodles\n");
o = await run("Write 2.js", { dir, query: { word: "螺蛳粉" } });
check("Write also has my own words", o.html[0].includes("luósīfěn") && o.html[0].includes("My words"));

// ---------- Add Word ----------
dir = newDir();
o = await run("Add Word.js", { dir, shared: "我是一个学生。", alerts: [0, 0] });
check("shared text: first Chinese run is used", o.alerts[0].fields[0] === "我是一个学生");
dir = newDir();
o = await run("Add Word.js", { dir, shared: "学生", alerts: [0, 0] });
check("Add Word downloads the dictionary", fs.existsSync(path.join(dir, "dict.txt")));
check("Add Word fills in pinyin and meaning", o.alerts[0].fields[1] === "xuésheng" && o.alerts[0].fields[2].includes("student"));
check("Add Word saves to mywords.txt", /学生 \| xuésheng \| student/.test(fs.readFileSync(path.join(dir, "mywords.txt"), "utf8")));
fs.copyFileSync(path.join(ROOT, "data", "hsk1-2.json"), path.join(dir, "hsk1-2.json"));
o = await run("Add Word.js", { dir, shared: "学生", alerts: [-1] });
check("Add Word warns when the word is already in a list", o.alerts[0].title.includes("already in"));
o = await run("Add Word.js", { dir, alerts: [a => { a.fields[0] = "螺蛳粉"; return 0; }, 0, 0] });
check("Add Word without shared text asks for the word", o.alerts[0].title === "Add a word" && o.alerts[1].title === "螺蛳粉");
o = await run("Add Word.js", { dir: newDir(), shared: "螺蛳粉", offline: true, alerts: [a => { a.fields[1] = "luósīfěn"; a.fields[2] = "snail noodles"; return 0; }, 0] });
check("offline Add Word still lets you type pinyin and meaning", o.alerts[0].message.includes("Not in the dictionary"));

process.exit(fails ? 1 : 0);
