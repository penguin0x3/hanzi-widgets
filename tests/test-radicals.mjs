import fs from "fs";
import os from "os";
import path from "path";
const DIR = process.argv[2];
const src = fs.readFileSync(DIR + "/Radicals.js", "utf8");
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
let fails = 0;
const check = (name, ok) => { console.log((ok ? "PASS " : "FAIL ") + name); if (!ok) fails++; };

function makeEnv(family, inWidget, nowMs, opts = {}) {
  const docs = opts.dir || DIR;
  const html = [];
  const texts = [];
  const mkStack = () => ({
    addText(t) { texts.push(t); return { centerAlignText() {} }; },
    addStack() { return mkStack(); }, addSpacer() {}, centerAlignContent() {}, layoutVertically() {}, setPadding() {},
  });
  class ListWidget { constructor() { Object.assign(this, mkStack()); } async presentMedium() {} }
  const env = {
    FileManager: { iCloud: () => ({
      documentsDirectory: () => docs, joinPath: (a, b) => a + "/" + b,
      fileExists: p => fs.existsSync(p), downloadFileFromiCloud: async () => {}, readString: p => (opts.unreadable ? null : fs.readFileSync(p, "utf8")),
      writeString: (p, t) => fs.writeFileSync(p, t),
    }) },
    Color: class { constructor(h) { this.h = h; } static dynamic(a, b) { return a; } },
    Font: { systemFont: s => s, boldSystemFont: s => s, semiboldSystemFont: s => s, mediumSystemFont: s => s },
    Size: class { constructor(w, h) { this.w = w; this.h = h; } },
    ListWidget,
    config: { runsInWidget: inWidget, runsInAccessoryWidget: false, widgetFamily: family },
    Script: { name: () => "Radicals", setWidget: w => { env.widget = w; }, complete() {} },
    args: { queryParameters: opts.query || {} },
    Request: class { constructor(u) { this.url = u; } async loadString() { if (opts.online) return fs.readFileSync(DIR + "/radicals.txt", "utf8"); throw new Error("offline"); } },
    WebView: class {
      async loadHTML(h) { html.push(h); }
      async present() { for (const a of opts.web || []) { env.allowed.push(this.shouldAllowRequest({ url: "hanzi://" + a })); await new Promise(r => setTimeout(r, 5)); } }
    },
    Safari: { open: u => env.opened.push(u) },
    Speech: { speak: t => env.speak.push(t) },
    console: { log() {} },
    Date: class extends Date { constructor(...a) { a.length ? super(...a) : super(nowMs); } },
  };
  env.texts = texts; env.html = html; env.allowed = []; env.opened = []; env.speak = [];
  return env;
}
async function run(family, inWidget, nowMs, opts) {
  const env = makeEnv(family, inWidget, nowMs, opts);
  const names = Object.keys(env).filter(k => !["texts", "widget", "html", "allowed", "opened", "speak"].includes(k));
  await new AsyncFunction(...names, src)(...names.map(n => env[n]));
  return env;
}

const lines = fs.readFileSync(DIR + "/radicals.txt", "utf8").split(/\r?\n/).filter(l => l.trim() && !l.startsWith("#"));
check("radicals.txt has 50 entries", lines.length === 50);
check("every line has 5 fields", lines.every(l => l.split("|").length === 5));
check("every radical has 3 examples with char, pinyin, meaning", lines.every(l => { const ex = l.split("|")[4].split(";"); return ex.length === 3 && ex.every(e => e.trim().split(/\s+/).length >= 3); }));
check("no duplicate radicals", new Set(lines.map(l => l.split("|")[0].trim())).size === 50);

const slot = 10 * 60 * 1000;
const base = Math.floor(Date.now() / slot / 50) * 50 * slot; // start of a cycle
const seen = new Set();
for (let i = 0; i < 50; i++) {
  const e = await run("accessoryCircular", true, base + i * slot + 1000);
  seen.add(e.texts[0]);
}
check("one full cycle shows all 50 radicals", seen.size === 50);

const t = base + 7 * slot + 5000;
const a = await run("small", true, t), b = await run("medium", true, t + 60000);
check("small and medium widgets show the same radical in the same slot", a.texts[0] === b.texts[0]);
for (const f of ["accessoryRectangular", "small", "medium", "large", "accessoryInline", "accessoryCircular"]) {
  const e = await run(f, true, t);
  check("family " + f + " builds and sets refresh", !!e.widget && e.widget.refreshAfterDate instanceof Date && e.texts.length > 0);
  if (f === "medium" || f === "large") check("family " + f + " shows 3 example characters with meanings", e.texts.length >= 3 + 9);
}
const med = await run("medium", true, t);
check("widget opens the detail page of the radical it shows", med.widget.url === "scriptable:///run/Radicals?radical=" + encodeURIComponent(a.texts[0]));

// detail page, with the HSK 1-2 list saved by Hourly Words
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rad-"));
fs.copyFileSync(DIR + "/radicals.txt", tmp + "/radicals.txt");
fs.copyFileSync(DIR + "/../data/hsk1-2.json", tmp + "/hsk1-2.json");
const app = await run(null, false, t, { dir: tmp });
const page = app.html[0] || "";
check("in-app run opens the detail page of the current radical", app.html.length === 1 && page.includes('<div class="rad" data-look>' + a.texts[0] + "</div>"));
const exChars = lines.find(l => l.split("|")[0].trim() === a.texts[0]).split("|")[4].split(";").map(e => e.trim().split(/\s+/)[0]);
check("detail page scripts have no syntax errors and characters can be tapped", page.includes("function showCard") && [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].every(m => { try { new Function(m[1]); return true; } catch (e) { return false; } }));
check("detail page has one block per example character", (page.match(/class="card"/g) || []).length === exChars.length && exChars.every(c => page.includes('<span class="ch" data-look>' + c)));
check("detail page has 4 Listen buttons (radical and 3 characters), no Play", (page.match(/>Listen</g) || []).length === 4 && !page.includes(">Play<"));
check("detail page has 4 Write buttons: the radical and its 3 characters", (page.match(/>Write</g) || []).length === 4);
const wr = await run(null, false, t, { dir: tmp, query: { radical: "氵" }, web: ['write:["河","hé","river"]'] });
check("Write button opens the Write script on that character", wr.opened.length === 1 && wr.opened[0] === "scriptable:///run/Write?word=" + encodeURIComponent("河") + "&pinyin=h%C3%A9&meaning=river" && wr.allowed[0] === false);
const xr = await run(null, false, t, { dir: tmp, query: { radical: "氵" }, web: ["explore:河", "xback", "speak:河"] });
check("Explore opens a full page for a character, Back goes to the radical", (xr.html[1] || "").includes('<div class="big" data-look>河</div>') && (xr.html[2] || "").includes('<div class="rad" data-look>氵</div>'));
check("Listen on the Explore page speaks", (xr.speak || []).includes("河"));
const chePage = (await run(null, false, t, { dir: tmp, query: { radical: "车" } })).html[0];
check("radical itself has a Play button", /class="py">chē <button class="play"[^>]*say\(&quot;车&quot;\)/.test(chePage));
const waterPage = (await run(null, false, t, { dir: tmp, query: { radical: "氵" } })).html[0];
check("radical page has no recorded audio", !chePage.includes("data-say") && !chePage.includes("main/audio/") && chePage.includes("function voice("));
check("Play for 氵 reads 水", waterPage.includes('say(&quot;水&quot;)'));
const bigPage = (await run(null, false, t, { dir: tmp, query: { radical: "大" } })).html[0];
check("meaning that repeats the name is hidden (Big / big)", bigPage.includes('<div class="name">Big</div>') && !bigPage.includes('<div class="mn">big</div>'));
check("meaning that adds something stays (Heart (side) / heart, mind)", (await run(null, false, t, { dir: tmp, query: { radical: "忄" } })).html[0].includes('<div class="mn">heart, mind</div>'));
check("tap on widget opens that radical", chePage.includes('<div class="rad" data-look>车</div>'));
check("车 page shows an example sentence with 辆", /class="zh" data-look>[^<]*辆/.test(chePage));
const nx = await run(null, false, t, { dir: tmp, query: { radical: "车" }, web: ["next", "next"] });
check("Next radical loads other radicals and keeps the page open", nx.html.length === 3 && nx.allowed.every(x => x === false) && !nx.html[1].includes('<div class="rad" data-look>车</div>'));
const radOf = h => (h.match(/<div class="rad" data-look>([^<]+)<\/div>/) || [])[1];
const hist = await run(null, false, t, { dir: tmp, query: { radical: "车" }, web: ["next", "next", "prev", "prev", "next"] });
const rads = hist.html.map(radOf);
check("detail page has Back and Next radical buttons", hist.html[0].includes("act('prev')") && hist.html[0].includes(">Back</button>") && hist.html[0].includes("act('next')") && hist.html[0].includes(">Next radical</button>"));
check("Back is disabled on the first radical and enabled after Next", /id="prev"[^>]*disabled/.test(hist.html[0]) && !/id="prev"[^>]*disabled/.test(hist.html[1]) && /id="prev"[^>]*disabled/.test(hist.html[4]));
check("Back and Next walk the radical history (A,B,C,B,A,B)", rads.length === 6 && new Set(rads.slice(0, 3)).size === 3 && rads[3] === rads[1] && rads[4] === rads[0] && rads[5] === rads[1]);
const prev0 = await run(null, false, t, { dir: tmp, query: { radical: "车" }, web: ["prev"] });
check("Back on the first radical does nothing", prev0.html.length === 1 && prev0.allowed[0] === false);
const xhist = await run(null, false, t, { dir: tmp, query: { radical: "车" }, web: ["next", "next", "prev", "explore:河", "xback"] });
check("Explore xback returns to the current radical after Next/Back", xhist.html.length === 6 && radOf(xhist.html[5]) === radOf(xhist.html[3]) && radOf(xhist.html[3]) === radOf(xhist.html[1]) && !/id="prev"[^>]*disabled/.test(xhist.html[5]));
const empty = fs.mkdtempSync(path.join(os.tmpdir(), "rad-"));
fs.copyFileSync(DIR + "/radicals.txt", empty + "/radicals.txt");
const off = await run(null, false, t, { dir: empty });
check("without HSK lists and offline the page still opens", off.html.length === 1 && off.html[0].includes("Run Hourly Words once"));
// iCloud has the file but reading it gives null (still syncing right after Install)
const sync = await run("medium", true, t, { unreadable: true, online: true, dir: empty });
check("unreadable list: widget gets the list from GitHub and shows a radical", sync.widget && sync.texts.length > 3 && !sync.texts.join(" ").includes("Could not read"));
const syncOff = await run("medium", true, t, { unreadable: true, dir: empty });
check("unreadable list and offline: widget shows a short note, no error", syncOff.widget && syncOff.texts.join(" ").includes("Open Scriptable and run Radicals once"));
const none = fs.mkdtempSync(path.join(os.tmpdir(), "rad-"));
const noneOff = await run("medium", true, t, { dir: none });
check("no list and offline: widget shows a short note, no error", noneOff.widget && noneOff.texts.join(" ").includes("Open Scriptable and run Radicals once"));
let alertMsg = "";
const noneApp = makeEnv(null, false, t, { dir: none });
noneApp.Alert = class { addAction() {} async present() { alertMsg = this.message; } };
{ const names = Object.keys(noneApp).filter(k => !["texts", "widget", "html", "allowed"].includes(k)); await new AsyncFunction(...names, src)(...names.map(n => noneApp[n])); }
check("no list and offline in the app: a short message, no error", alertMsg.includes("run Radicals once"));
process.exit(fails ? 1 : 0);
