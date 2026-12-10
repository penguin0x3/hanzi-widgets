// Builds scriptable/Chinese Shadowing.js from the parts in shadow/:
//   lesson.js (captions -> lines -> words with pinyin), page.js (the practice page), main.js (the script).
// Scriptable runs one file, so the parts are joined. Edit the parts, then run:
//   node tools/build_shadow.mjs
import fs from "fs";
import path from "path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const part = f => fs.readFileSync(path.join(ROOT, "shadow", f), "utf8")
  .replace(/^"use strict";\s*/, "")
  .replace(/\n?if \(typeof module !== "undefined"\)[^\n]*\n?$/, "\n").trimEnd() + "\n";

const out = `// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: teal; icon-glyph: microphone;

// Chinese Shadowing: shadow Chinese with your own video files (My videos). Every line gets pinyin
// above each word, and the page plays line by line, with a pause after each line to say it
// yourself. The Mac puts the videos and their subtitles in iCloud Drive > Scriptable > Chinese
// Shadowing (tools/make_srt.sh, tools/long_video.sh, tools/yt_get.sh). Built by tools/build_shadow.mjs from shadow/: do not edit here.

${part("lesson.js")}
${part("page.js")}
${part("main.js")}`;

fs.writeFileSync(path.join(ROOT, "scriptable", "Chinese Shadowing.js"), out);
console.log("wrote scriptable/Chinese Shadowing.js, " + out.split("\n").length + " lines");
