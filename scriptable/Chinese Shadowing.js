// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: teal; icon-glyph: microphone;

// Chinese Shadowing: shadow Chinese with your own video files (My videos). Every line gets pinyin
// above each word, and the page plays line by line, with a pause after each line to say it
// yourself. The Mac puts the videos and their subtitles in iCloud Drive > Scriptable > Chinese
// Shadowing (tools/make_srt.sh, tools/long_video.sh, tools/yt_get.sh). Built by tools/build_shadow.mjs from shadow/: do not edit here.

function parseJson3(text) {
  var data;
  try {
    data = JSON.parse(String(text).replace(/^\uFEFF/, ""));
  } catch (error) {
    return [];
  }
  if (!data || !Array.isArray(data.events)) return [];
  var lines = [];
  for (var i = 0; i < data.events.length; i++) {
    var event = data.events[i];
    if (!event || !Array.isArray(event.segs) || event.segs.length === 0) continue;
    var value = "";
    for (var j = 0; j < event.segs.length; j++) {
      var seg = event.segs[j];
      if (seg && typeof seg.utf8 === "string") value += seg.utf8;
    }
    value = value.replace(/\r\n|\n|\r/g, " ").trim();
    if (!value) continue;
    // A cue with no start time cannot be played at the right place: skip it.
    if (event.tStartMs == null || !isFinite(Number(event.tStartMs))) continue;
    var start = Number(event.tStartMs) / 1000;
    var duration = Number(event.dDurationMs || 0) / 1000;
    if (!isFinite(duration)) duration = 0;
    lines.push({ s: start, e: start + duration, t: value });
  }
  return lines;
}

function parseSrt(text) {
  return parseCueText(text);
}

function parseVtt(text) {
  return parseCueText(text);
}

function parseCaptions(text) {
  var source = String(text).replace(/^\uFEFF/, "");
  var beginning = source.trim();
  if (beginning.charAt(0) === "{") return parseJson3(source);
  if (/^WEBVTT(?:\s|$)/i.test(beginning)) return parseVtt(source);
  if (/<(?:transcript|timedtext)\b/i.test(source) || /<(?:text|p)\b[^>]*(?:\bstart\b|\bdur\b|\bt\s*=|\bd\s*=)/i.test(source)) {
    return parseXmlTimedText(source);
  }
  if (source.indexOf("-->") !== -1) return parseSrt(source);
  return [];
}

function parseXmlTimedText(text) {
  var source = String(text).replace(/^\uFEFF/, "");
  var lines = [];
  var pattern = /<(text|p)\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi;
  var match;
  while ((match = pattern.exec(source)) !== null) {
    var kind = match[1].toLowerCase();
    var attributes = match[2];
    var startValue = attributeValue(attributes, kind === "p" ? "t" : "start");
    if (startValue === null || startValue === "") continue;
    var start = Number(startValue);
    if (!isFinite(start) || start < 0) continue;
    var durationValue = attributeValue(attributes, kind === "p" ? "d" : "dur");
    var duration = durationValue === null || durationValue === "" ? 0 : Number(durationValue);
    if (!isFinite(duration)) duration = 0;
    if (kind === "p") {
      start /= 1000;
      duration /= 1000;
    }
    var value = cleanCaptionText(match[3]);
    if (!value) continue;
    lines.push({ s: start, e: start + duration, t: value });
  }
  return lines;
}

function attributeValue(attributes, name) {
  var pattern = new RegExp("(?:^|\\s)" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i");
  var match = pattern.exec(attributes);
  if (!match) return null;
  if (match[1] !== undefined) return match[1];
  if (match[2] !== undefined) return match[2];
  return match[3];
}

function parseCueText(text) {
  var rows = String(text).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  var lines = [];
  var i = 0;
  while (i < rows.length) {
    var timing = parseTimingLine(rows[i]);
    if (!timing) {
      i++;
      continue;
    }
    i++;
    var parts = [];
    while (i < rows.length && rows[i].trim() !== "") {
      if (parseTimingLine(rows[i])) break;
      parts.push(rows[i]);
      i++;
    }
    var value = cleanCaptionText(parts.join(" "));
    if (value) lines.push({ s: timing.s, e: timing.e, t: value });
  }
  return lines;
}

function parseTimingLine(text) {
  var source = String(text);
  var arrow = source.indexOf("-->");
  if (arrow === -1) return null;
  var start = parseTimestamp(source.slice(0, arrow).trim());
  if (start === null) return null;
  var rest = source.slice(arrow + 3).trim();
  if (!rest) return null;
  var endToken = rest.split(/[ \t]+/)[0];
  var end = parseTimestamp(endToken);
  if (end === null) return null;
  return { s: start, e: end };
}

function parseTimestamp(text) {
  var match = /^(?:(\d+):)?(\d{1,2}):(\d{2})(?:[,.](\d{1,3}))?$/.exec(String(text).trim());
  if (!match) return null;
  var hours = match[1] ? Number(match[1]) : 0;
  var minutes = Number(match[2]);
  var seconds = Number(match[3]);
  var millis = match[4] ? Number((match[4] + "00").slice(0, 3)) : 0;
  return hours * 3600 + minutes * 60 + seconds + millis / 1000;
}

function cleanCaptionText(text) {
  var value = String(text).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, "$1");
  value = value.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, "");
  value = decodeEntities(value).replace(/\r\n|\n|\r/g, " ").trim();
  return value;
}

function decodeEntities(text) {
  return String(text).replace(/&(?:#x[0-9a-f]+|#[0-9]+|nbsp|amp|lt|gt|quot|apos);/gi, decodeEntity);
}

function decodeEntity(match) {
  var lower = match.toLowerCase();
  if (lower === "&nbsp;") return " ";
  if (lower === "&amp;") return "&";
  if (lower === "&lt;") return "<";
  if (lower === "&gt;") return ">";
  if (lower === "&quot;") return "\"";
  if (lower === "&apos;") return "'";
  var radix = lower.slice(0, 3) === "&#x" ? 16 : 10;
  var start = radix === 16 ? 3 : 2;
  var codePoint = parseInt(match.slice(start, -1), radix);
  try {
    return String.fromCodePoint(codePoint);
  } catch (error) {
    return match;
  }
}

function pickTrack(tracks) {
  if (!Array.isArray(tracks)) return null;
  var simplified = ["zh-CN", "zh-Hans", "zh", "zh-SG"];
  var traditional = ["zh-TW", "zh-Hant", "zh-HK"];
  var track = preferredTrack(tracks, simplified);
  if (track) return track;
  track = preferredTrack(tracks, traditional);
  if (track) return track;
  for (var i = 0; i < tracks.length; i++) {
    var candidate = tracks[i];
    if (!candidate || typeof candidate.languageCode !== "string") continue;
    var language = candidate.languageCode.toLowerCase();
    var kind = typeof candidate.kind === "string" ? candidate.kind.toLowerCase() : "";
    if (kind === "asr" && (language === "zh" || language.indexOf("zh-") === 0)) return candidate;
  }
  return null;
}

function preferredTrack(tracks, languages) {
  for (var i = 0; i < languages.length; i++) {
    for (var j = 0; j < tracks.length; j++) {
      var track = tracks[j];
      if (!track || typeof track.languageCode !== "string") continue;
      var kind = typeof track.kind === "string" ? track.kind.toLowerCase() : "";
      if (track.languageCode.toLowerCase() === languages[i].toLowerCase() && kind !== "asr") return track;
    }
  }
  return null;
}

function buildDict(dictText) {
  var text = String(dictText);
  var dict = new Map();
  dict.maxLen = 1;
  var lineStart = 0;
  while (lineStart <= text.length) {
    var lineEnd = text.indexOf("\n", lineStart);
    if (lineEnd === -1) lineEnd = text.length;
    var contentEnd = lineEnd;
    if (contentEnd > lineStart && text.charCodeAt(contentEnd - 1) === 13) contentEnd--;
    var firstTab = text.indexOf("\t", lineStart);
    if (firstTab !== -1 && firstTab > lineStart && firstTab < contentEnd) {
      var secondTab = text.indexOf("\t", firstTab + 1);
      var pinyinEnd = secondTab !== -1 && secondTab < contentEnd ? secondTab : contentEnd;
      var word = text.slice(lineStart, firstTab);
      if (!dict.has(word)) {
        dict.set(word, text.slice(firstTab + 1, pinyinEnd));
        if (word.length > dict.maxLen) {
          var length = codePointLength(word);
          if (length > dict.maxLen) dict.maxLen = length;
        }
      }
    }
    if (lineEnd === text.length) break;
    lineStart = lineEnd + 1;
  }
  return dict;
}

function codePointLength(text) {
  var length = 0;
  for (var i = 0; i < text.length; i++) {
    var code = text.charCodeAt(i);
    if (code >= 0xD800 && code <= 0xDBFF && i + 1 < text.length) {
      var next = text.charCodeAt(i + 1);
      if (next >= 0xDC00 && next <= 0xDFFF) i++;
    }
    length++;
  }
  return length;
}

function segment(text, dict) {
  var chars = Array.from(String(text));
  var tokens = [];
  var i = 0;
  while (i < chars.length) {
    if (isCJK(chars[i])) {
      var end = i + 1;
      while (end < chars.length && isCJK(chars[end])) end++;
      var forward = matchForward(chars, i, end, dict);
      var backward = matchBackward(chars, i, end, dict);
      var chosen;
      if (forward.length < backward.length) {
        chosen = forward;
      } else if (backward.length < forward.length) {
        chosen = backward;
      } else {
        var forwardSingles = countSingleCharacters(forward);
        var backwardSingles = countSingleCharacters(backward);
        chosen = forwardSingles < backwardSingles ? forward : backward;
      }
      for (var j = 0; j < chosen.length; j++) tokens.push(chosen[j]);
      i = end;
      continue;
    }
    if (isLatinLetterOrDigit(chars[i])) {
      var runEnd = i + 1;
      while (runEnd < chars.length && isLatinLetterOrDigit(chars[runEnd])) runEnd++;
      tokens.push(chars.slice(i, runEnd).join(""));
      i = runEnd;
      continue;
    }
    tokens.push(chars[i]);
    i++;
  }
  return tokens;
}

function matchForward(chars, start, end, dict) {
  var tokens = [];
  var i = start;
  var maxLength = dict && dict.maxLen ? dict.maxLen : 1;
  while (i < end) {
    var size = 1;
    var limit = Math.min(maxLength, end - i);
    for (var length = limit; length > 1; length--) {
      if (dict && dict.has(chars.slice(i, i + length).join(""))) {
        size = length;
        break;
      }
    }
    tokens.push(chars.slice(i, i + size).join(""));
    i += size;
  }
  return tokens;
}

function matchBackward(chars, start, end, dict) {
  var tokens = [];
  var i = end;
  var maxLength = dict && dict.maxLen ? dict.maxLen : 1;
  while (i > start) {
    var size = 1;
    var limit = Math.min(maxLength, i - start);
    for (var length = limit; length > 1; length--) {
      if (dict && dict.has(chars.slice(i - length, i).join(""))) {
        size = length;
        break;
      }
    }
    tokens.push(chars.slice(i - size, i).join(""));
    i -= size;
  }
  tokens.reverse();
  return tokens;
}

function countSingleCharacters(tokens) {
  var count = 0;
  for (var i = 0; i < tokens.length; i++) {
    if (codePointLength(tokens[i]) === 1) count++;
  }
  return count;
}

function isCJK(character) {
  if (!character) return false;
  var code = character.codePointAt(0);
  return code === 0x3007 ||
    (code >= 0x3400 && code <= 0x4DBF) ||
    (code >= 0x4E00 && code <= 0x9FFF) ||
    (code >= 0xF900 && code <= 0xFAFF) ||
    (code >= 0x20000 && code <= 0x2FA1F) ||
    (code >= 0x30000 && code <= 0x323AF);
}

function isCJKString(text) {
  if (typeof text !== "string" || text === "") return false;
  var chars = Array.from(text);
  for (var i = 0; i < chars.length; i++) {
    if (!isCJK(chars[i])) return false;
  }
  return true;
}

function isLatinLetterOrDigit(character) {
  if (!character || character.length !== 1) return false;
  var code = character.charCodeAt(0);
  return (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function readingOf(tokens, i, dict) {
  var token = tokens[i];
  if (!isCJKString(token)) return "";
  if (codePointLength(token) === 1) {
    var light = particleReading(token);
    if (light !== null) return light;
    if (token === "地") {
      var previous = i > 0 ? tokens[i - 1] : "";
      return isCJKString(previous) && codePointLength(previous) >= 2 ? "de" : "dì";
    }
    // Words alone whose usual reading is not the dictionary's first one (found by an AI check of
    // real videos): 没 "not" is méi (mò only inside words like 淹没); 相 "each other" is xiāng;
    // 只 "only" is zhǐ, but zhī when it counts things (一只, 这只, 几只).
    if (token === "没") return "méi";
    if (token === "相") return "xiāng";
    if (token === "只") {
      var before = i > 0 ? tokens[i - 1] : "";
      return /[一二两三四五六七八九十百千几这那每]$|^\d+$/.test(before) ? "zhī" : "zhǐ";
    }
  }
  // 都会 is nearly always 都 + 会 "all can" (dōu huì), not "metropolis"; 面的 is 面 + 的, not a taxi.
  if (token === "都会") return "dōuhuì";
  if (token === "面的") return "miànde";
  if (token === "中的") return "zhōngde"; // 当中的, 其中的: 中 + 的, not "hit the target"
  if (dict && dict.has(token)) return dict.get(token);
  var chars = Array.from(token);
  var reading = "";
  for (var j = 0; j < chars.length; j++) {
    if (dict && dict.has(chars[j])) reading += dict.get(chars[j]);
  }
  return reading;
}

function particleReading(token) {
  if (token === "了") return "le";
  if (token === "的") return "de";
  if (token === "得") return "de";
  if (token === "着") return "zhe";
  if (token === "么") return "me";
  if (token === "吗") return "ma";
  if (token === "呢") return "ne";
  if (token === "吧") return "ba";
  if (token === "啊") return "a";
  return null;
}

function normalizeLines(lines) {
  var clean = [];
  if (!Array.isArray(lines)) return clean;
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i];
    if (!line || typeof line.t !== "string" || line.t.trim() === "") continue;
    var start = Number(line.s);
    var end = Number(line.e);
    if (!isFinite(start)) continue;
    if (!isFinite(end)) end = start;
    clean.push({ s: start, e: end, t: line.t.trim() });
  }
  clean.sort(compareLines);
  var merged = [];
  for (var j = 0; j < clean.length; j++) {
    var previous = merged.length ? merged[merged.length - 1] : null;
    if (previous && previous.s === clean[j].s) {
      // Two cues that start together become one line (same text once, different text joined).
      if (previous.t !== clean[j].t) previous.t += " " + clean[j].t;
      if (clean[j].e > previous.e) previous.e = clean[j].e;
    } else {
      merged.push(clean[j]);
    }
  }
  for (var k = 0; k < merged.length; k++) {
    var next = k + 1 < merged.length ? merged[k + 1] : null;
    if (next && merged[k].e > next.s) merged[k].e = next.s;
    if (merged[k].e <= merged[k].s) {
      merged[k].e = next && next.s > merged[k].s ? next.s : merged[k].s + 3;
    }
  }
  return merged;
}

function compareLines(a, b) {
  return a.s - b.s;
}

// Some channels put a space between every character ("今 天 我") and add the pinyin
// after the characters ("今天我 jīn tiān wǒ"). Join the characters again and drop that
// pinyin, so words can be found and the page shows its own pinyin once.
var HAN = "\u3400-\u9fff\uf900-\ufaff";
var CJK_PUNCT = "\u3000-\u303f\uff00-\uffef";
var TONE = /[\u0101\u00e1\u01ce\u00e0\u0113\u00e9\u011b\u00e8\u012b\u00ed\u01d0\u00ec\u014d\u00f3\u01d2\u00f2\u016b\u00fa\u01d4\u00f9\u01d6\u01d8\u01da\u01dc]/i;
function cleanChineseLine(text) {
  var t = String(text);
  if (!new RegExp("[" + HAN + "]").test(t)) return t.trim();
  var both = "[" + HAN + CJK_PUNCT + "]";
  t = t.replace(new RegExp("(" + both + ")\\s+(?=" + both + ")", "g"), "$1");
  // A run of 2 or more Latin words with at least one tone mark is pinyin.
  // Words before the first one with a tone mark are kept ("我是 Luna wǒ shì Luna" keeps the first Luna).
  t = t.replace(/[A-Za-z\u00C0-\u024F']+(?:[\s,.;:!?'"\u2019-]+[A-Za-z\u00C0-\u024F']+)+[,.;:!?]*/g, function (run) {
    if (!TONE.test(run)) return run;
    var words = run.split(/\s+/), keep = [];
    for (var i = 0; i < words.length && !TONE.test(words[i]); i++) keep.push(words[i]);
    return " " + keep.join(" ") + " ";
  });
  return t.replace(/\s+/g, " ").replace(new RegExp("\\s+(?=[" + CJK_PUNCT + "])", "g"), "").trim();
}

function makeLesson(input, dict, now) {
  var normalized = normalizeLines(input.lines);
  var lines = [];
  for (var i = 0; i < normalized.length; i++) {
    var text = cleanChineseLine(normalized[i].t);
    if (!text) continue;
    var tokens = segment(text, dict);
    var words = [];
    for (var j = 0; j < tokens.length; j++) {
      words.push([tokens[j], readingOf(tokens, j, dict)]);
    }
    lines.push({ s: roundTime(normalized[i].s), e: roundTime(normalized[i].e), w: words });
  }
  return {
    v: 2,
    id: input.id,
    title: input.title,
    source: input.source,
    track: input.track,
    created: isoDate(now),
    last: 0,
    lines: lines
  };
}

function isoDate(now) {
  var date = now instanceof Date ? now : new Date(now);
  if (!isFinite(date.getTime())) throw new Error("Invalid lesson creation date");
  var value = date.toISOString();
  if (value.slice(-5) === ".000Z") value = value.slice(0, -5) + "Z";
  return value;
}

function roundTime(value) {
  var rounded = Math.round((value + 1e-10) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

function videoId(text) {
  var source = String(text);
  var patterns = [
    /youtu\.be\/([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/i,
    /\bwatch\?[^\s#]*\bv=([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/i,
    /\b(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/i
  ];
  for (var i = 0; i < patterns.length; i++) {
    var match = patterns[i].exec(source);
    if (match) return match[1];
  }
  return null;
}

var DEFAULT_SETTINGS = { showPinyin: true, showHanzi: true, showVi: true, speed: 1, shadow: false, gap: 1 };
var DEFAULT_THEME = { bg: "#EEF7E8", fg: "#1E2A22", accent: "#108652", accent2: "#97DF67", muted: "#6B7F72" };

function escHtml(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function practiceHTML(lesson, settings, theme) {
  var s = {};
  var k;
  for (k in DEFAULT_SETTINGS) s[k] = DEFAULT_SETTINGS[k];
  if (settings) for (k in settings) if (Object.prototype.hasOwnProperty.call(settings, k)) s[k] = settings[k];
  var t = {};
  for (k in DEFAULT_THEME) t[k] = DEFAULT_THEME[k];
  if (theme) for (k in theme) if (Object.prototype.hasOwnProperty.call(theme, k)) t[k] = theme[k];

  lesson = lesson || { id: "", title: "", last: 0, lines: [] };
  var lines = lesson.lines || [];
  var startLine = 0;
  if (typeof lesson.last === "number" && lesson.last >= 0 && lesson.last < lines.length) startLine = Math.floor(lesson.last);

  var wordsHtml = "";
  var linesHtml = "";
  var hasVi = false;
  for (var i = 0; i < lines.length; i++) {
    var ws = lines[i].w || [];
    wordsHtml = "";
    for (var j = 0; j < ws.length; j++) {
      var word = ws[j][0] == null ? "" : String(ws[j][0]);
      var py = ws[j][1] == null ? "" : String(ws[j][1]);
      // A Chinese word with no pinyin yet still gets a ruby, so it can be tapped and fixed.
      if (py || /[㐀-鿿]/.test(word)) {
        wordsHtml += '<span class="w" data-line="' + i + '" data-wi="' + j + '"><ruby><span class="hz">' + escHtml(word) + "</span><rt>" + escHtml(py) + "</rt></ruby></span>";
      } else if (word === " ") {
        wordsHtml += '<span class="wsp"> </span>';
      } else {
        wordsHtml += '<span class="w punct" data-line="' + i + '" data-wi="' + j + '"><span class="hz">' + escHtml(word) + "</span></span>";
      }
    }
    // The Vietnamese meaning of the line (made on the Mac), under the words.
    var vi = lines[i].vi ? String(lines[i].vi) : "";
    if (vi) hasVi = true;
    linesHtml += '<div class="line" data-line="' + i + '"><div class="words">' + wordsHtml + '</div>' + (vi ? '<div class="vi">' + escHtml(vi) + '</div>' : '') + '<div class="sbar"><div class="sfill"></div></div></div>';
  }

  var lessonJson = JSON.stringify(lesson).replace(/</g, "\\u003c");
  var settingsJson = JSON.stringify(s).replace(/</g, "\\u003c");

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${escHtml(lesson.title || "Shadow")}</title>
<style>
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{background:${t.bg};color:${t.fg};font-family:-apple-system,"SF Pro Text","PingFang SC",BlinkMacSystemFont,"Helvetica Neue",Arial,sans-serif;-webkit-text-size-adjust:100%;-webkit-font-smoothing:antialiased}
/* Top: only a thin coloured strip behind the phone's status bar, then the video. iOS keeps room at
   the top (--sat) for the status bar and for Scriptable's close / share buttons (about 54px); the
   video uses the buttons' room, so the two buttons sit over its top corners. No title: the screen
   is for the video, the lines and the bar at the bottom. The video is a quarter of the screen high
   (a third for a tall video), in its own shape, so there are no black bars. */
:root{--sat:env(safe-area-inset-top,0px);--hh:max(0px,calc(var(--sat) - 54px));--ph:24vh;--ar:1.7778}
#top{position:fixed;top:0;left:0;right:0;z-index:30;height:calc(var(--hh) + var(--ph) + 12px);padding:calc(var(--hh) + 6px) 8px 6px;background:${t.bg}}
#head{position:absolute;top:0;left:0;right:0;height:var(--hh);background:${t.accent}}
#playerWrap{height:var(--ph);display:flex;justify-content:center}
#playerWrap .ratio{height:100%;aspect-ratio:var(--ar);max-width:100%;border-radius:12px;overflow:hidden;background:#000}
#playerWrap iframe,#playerWrap video{width:100%;height:100%;display:block;border:0;object-fit:contain;background:#000}
.ratio{position:relative}
#vtime{position:absolute;left:8px;bottom:28px;padding:1px 7px;border-radius:8px;background:rgba(0,0,0,.45);color:#fff;font-size:12px;font-variant-numeric:tabular-nums;pointer-events:none}
#vtime:empty{display:none}
/* The app's own seek bar and 10-second jumps on a video file (the iPhone's own were slow and
   did not redraw the picture). */
#vseek{position:absolute;left:0;right:0;bottom:0;height:22px;touch-action:none;cursor:pointer}
#vseek .track{position:absolute;left:8px;right:8px;bottom:6px;height:4px;border-radius:2px;background:rgba(255,255,255,.35)}
#vseek .fill{position:absolute;left:0;top:0;bottom:0;width:0;border-radius:2px;background:#fff}
#vseek .knob{position:absolute;top:50%;width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%;background:#fff;left:0}
#vtap{position:absolute;left:0;top:0;right:0;bottom:22px;-webkit-tap-highlight-color:transparent}
#vov{position:absolute;left:0;top:0;right:0;bottom:22px;display:flex;align-items:center;justify-content:center;gap:34px;background:rgba(0,0,0,.35);opacity:0;transition:opacity .2s;pointer-events:none}
#vov.show{opacity:1}
#vov.show .vbig{pointer-events:auto}
.vbig{width:52px;height:52px;border:0;border-radius:50%;background:rgba(0,0,0,.35);color:#fff;padding:0;display:flex;align-items:center;justify-content:center;pointer-events:none;background:rgba(0,0,0,.5);-webkit-tap-highlight-color:transparent;position:relative}
.vbig svg{width:30px;height:30px;fill:none;stroke:#fff;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.vbig span{position:absolute;font-size:11px;font-weight:700;top:50%;left:50%;transform:translate(-50%,-38%)}
#vplay{width:62px;height:62px}#vplay svg{fill:#fff;stroke:none;width:34px;height:34px}
.vflash{position:absolute;top:0;bottom:22px;width:38%;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:15px;background:rgba(255,255,255,.18);opacity:0;transition:opacity .35s;pointer-events:none}
.vflash.l{left:0;border-radius:0 50% 50% 0}.vflash.r{right:0;border-radius:50% 0 0 50%}
.vflash.on{opacity:1;transition:none}
#banner{display:none;position:fixed;left:0;right:0;top:calc(var(--hh) + var(--ph) + 12px);z-index:31;background:#B3261E;color:#fff;font-size:14px;line-height:1.35;padding:10px 16px}
#banner.show{display:block}
#lines{padding:calc(var(--hh) + var(--ph) + 24px) 12px 140px}
.line{position:relative;height:124px;overflow:hidden;display:flex;flex-direction:column;justify-content:center;border-radius:14px;padding:10px 14px 12px;margin:0 0 8px;background:rgba(255,255,255,.6);border:2px solid transparent;cursor:pointer;-webkit-tap-highlight-color:transparent;scroll-margin-top:calc(var(--hh) + var(--ph) + 24px)}
.line.active{background:#fff;border-color:${t.accent}}
.words{font-size:22px;line-height:1.5;word-break:break-word}
.w{display:inline-block;margin:0 2px 2px 0;padding:0 1px;border-radius:6px;-webkit-tap-highlight-color:transparent;touch-action:manipulation;vertical-align:bottom}
.w:active{background:rgba(0,0,0,.07)}
ruby{ruby-align:center;ruby-position:over}
.hz{font-family:"PingFang SC","Hiragino Sans GB",sans-serif;font-size:1em;font-weight:500;line-height:1.25}
rt{font-size:.68em;font-weight:500;line-height:1.2;color:${t.accent};padding-bottom:1px}
.line:not(.active) rt{color:${t.muted}}
.punct{margin-right:0}
.punct .hz{font-size:1em}
.wsp{white-space:pre}
body.hide-pinyin rt{display:none}
body.hide-hanzi .hz{visibility:hidden}
/* Vietnamese under the line: at most 2 rows; the card is taller while it shows. */
.vi{margin-top:4px;font-size:14px;line-height:1.3;color:${t.muted};display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.line.active .vi{color:${t.fg}}
body.has-vi:not(.hide-vi) .line{height:156px}
body.hide-vi .vi{display:none}
body:not(.has-vi) #viBtn{display:none}
.sbar{display:none;position:absolute;left:14px;right:14px;bottom:6px;height:4px;border-radius:99px;background:rgba(0,0,0,.08);overflow:hidden}
.sbar.on{display:block}
.sfill{height:100%;width:100%;background:${t.accent2};border-radius:99px}
#card{display:none;position:fixed;left:12px;right:12px;bottom:calc(104px + env(safe-area-inset-bottom));z-index:50;background:#fff;color:${t.fg};border-radius:22px;padding:16px 18px 14px;box-shadow:0 12px 40px rgba(0,0,0,.22)}
#card.show{display:block;animation:up .18s ease-out}
@keyframes up{from{transform:translateY(12px);opacity:0}to{transform:none;opacity:1}}
#cardWord{font-family:"PingFang SC",sans-serif;font-size:32px;font-weight:600;line-height:1.2}
.cardEntry{font-size:15px;line-height:1.45;margin-top:8px}
.cardEntry b{font-weight:600;color:${t.accent};font-size:17px}
#cardNote{font-size:13px;color:${t.muted};margin-top:6px;line-height:1.4}
.cardBtns{display:flex;gap:8px;margin-top:14px}
.cardBtns button{flex:1;height:42px;font-size:15px;border-radius:12px;background:rgba(0,0,0,.05);color:${t.fg}}
.cardBtns #saveBtn{background:${t.accent};color:#fff}
#bar{position:fixed;left:0;right:0;bottom:0;z-index:40;background:rgba(255,255,255,.82);-webkit-backdrop-filter:blur(18px) saturate(1.6);backdrop-filter:blur(18px) saturate(1.6);border-top:.5px solid rgba(0,0,0,.12);padding:6px 12px calc(6px + env(safe-area-inset-bottom))}
.row{display:flex;align-items:center;justify-content:space-between;gap:8px}
.row+.row{margin-top:6px}
button{appearance:none;-webkit-appearance:none;border:0;background:transparent;color:${t.fg};font-family:inherit;font-size:14px;font-weight:600;padding:0;touch-action:manipulation;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none}
button:active{opacity:.6}
.ctl{flex:1;display:flex;flex-direction:column;align-items:center;gap:1px;height:42px;justify-content:center;font-size:10px;font-weight:600;color:${t.fg}}
.ctl svg{width:21px;height:21px;fill:currentColor}
#playBtn{flex:0 0 46px;width:46px;height:46px;border-radius:50%;background:${t.accent};color:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(0,0,0,.16)}
#playBtn svg{width:22px;height:22px;fill:#fff}
#repeatBtn.loopOn{color:${t.accent}}
#repeatBtn.loopOn svg{background:${t.accent};fill:#fff;border-radius:8px;padding:2px}
#shadowBtn.on .slbl{display:none}
#shadowBtn.on svg{width:42px;height:42px;padding:10px;border-radius:50%;background:${t.accent};fill:#fff;box-shadow:0 2px 8px rgba(0,0,0,.16)}
.seg{display:flex;background:rgba(0,0,0,.06);border-radius:10px;padding:2px;flex:0 0 auto}
.seg button{height:28px;min-width:42px;padding:0 6px;border-radius:8px;font-size:12px;color:${t.muted}}
.seg button.on{background:#fff;color:${t.fg};box-shadow:0 1px 4px rgba(0,0,0,.12)}
.chips{display:flex;gap:6px}
.chip{height:32px;padding:0 10px;border-radius:10px;background:rgba(0,0,0,.06);color:${t.muted};font-size:12px}
.chip.on{background:${t.accent};color:#fff}
.chip.hz2{font-family:"PingFang SC",sans-serif;font-size:14px;min-width:36px;padding:0 8px}
</style>
</head>
<body${hasVi ? ' class="has-vi"' : ''}>
<div id="top">
  <div id="head"></div>
  <div id="playerWrap"><div class="ratio" id="ytBox"><div id="player"></div></div></div>
</div>
<div id="banner" role="alert"></div>
<div id="lines">${linesHtml}</div>
<div id="card">
  <div id="cardWord"></div>
  <div id="cardEntries"></div>
  <div id="cardNote"></div>
  <div class="cardBtns"><button id="listenBtn" type="button">Listen</button><button id="saveBtn" type="button">Save</button><button id="closeBtn" type="button">Close</button></div>
</div>
<div id="bar">
  <div class="row">
    <button id="prevBtn" class="ctl" type="button" aria-label="Prev"><svg viewBox="0 0 24 24"><path d="M6 5h2v14H6zM20 5.5v13L9.5 12z"/></svg>Prev</button>
    <button id="repeatBtn" class="ctl" type="button" aria-label="Repeat"><svg viewBox="0 0 24 24"><path d="M7 7h9.2l-2.1-2.1L15.5 3.5 20 8l-4.5 4.5-1.4-1.4L16.2 9H7a2 2 0 0 0-2 2v1H3v-1a4 4 0 0 1 4-4zm10 10H7.8l2.1 2.1-1.4 1.4L4 16l4.5-4.5 1.4 1.4L7.8 15H17a2 2 0 0 0 2-2v-1h2v1a4 4 0 0 1-4 4z"/></svg><span id="repeatLabel">Repeat</span></button>
    <button id="playBtn" type="button" aria-label="Play"></button>
    <button id="shadowBtn" class="ctl" type="button" aria-label="Shadow mode"><svg viewBox="0 0 24 24"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-3.1A7 7 0 0 0 19 11z"/></svg><span class="slbl">Shadow</span></button>
    <button id="nextBtn" class="ctl" type="button" aria-label="Next"><svg viewBox="0 0 24 24"><path d="M16 5h2v14h-2zM4 5.5v13L14.5 12z"/></svg>Next</button>
  </div>
  <div class="row">
    <div class="seg">
      <button class="spd" data-speed="0.5" type="button">0.5×</button>
      <button class="spd" data-speed="0.75" type="button">0.75×</button>
      <button class="spd" data-speed="1" type="button">1×</button>
    </div>
    <div class="chips">
      <button id="pinyinBtn" class="chip" type="button">pīnyīn</button>
      <button id="hanziBtn" class="chip hz2" type="button">汉字</button>
      <button id="viBtn" class="chip" type="button">Việt</button>
    </div>
  </div>
</div>
<script>var LESSON=${lessonJson};var INIT_SETTINGS=${settingsJson};var START_LINE=${startLine};</script>
<script>
window.__actions=[];
var settings={showPinyin:INIT_SETTINGS.showPinyin!==false,showHanzi:INIT_SETTINGS.showHanzi!==false,showVi:INIT_SETTINGS.showVi!==false,speed:Number(INIT_SETTINGS.speed)||1,shadow:!!INIT_SETTINGS.shadow,gap:(typeof INIT_SETTINGS.gap==="number"?INIT_SETTINGS.gap:1)};
var lines=(LESSON&&LESSON.lines)||[];
var cur=(typeof START_LINE==="number"&&START_LINE>=0&&START_LINE<lines.length)?START_LINE:0;
var player=null,playerReady=false,playerState=-1,fileVideo=null;
var mode="free",loopOn=false,endHandled=false,seekTarget=null,seekAt=0;
var isPausing=false,pauseTimer=null,pauseInt=null,pauseAfter=null,pauseEndAt=0,pauseDur=0,pauseLine=-1;
var lastPosAt=0,lastPosLine=-1,posTimer=null;
var manualPauseUntil=0,suppressScrollUntil=0;
var cardWord="";
function $(id){return document.getElementById(id)}
function send(a){window.__actions.push(a);try{location.href="shadow://"+encodeURIComponent(a)}catch(e){}}
function lineEl(i){return document.querySelector('.line[data-line="'+i+'"]')}
function clampLine(i){if(i<0)return 0;if(i>lines.length-1)return lines.length-1;return i}
function sendPos(i){
  if(posTimer){clearTimeout(posTimer);posTimer=null}
  if(i===lastPosLine)return;
  if(fileVideo&&(fileVideo.seeking||fileVideo.__redrawing||(fileVideo.__dragging&&fileVideo.__dragging()))){
    posTimer=setTimeout(function(){posTimer=null;sendPos(i)},350);
    return;
  }
  lastPosLine=i;lastPosAt=Date.now();send("pos:"+i);
}
// The line being spoken goes to the top of the list, right under the video. The place is worked
// out by hand (scrollIntoView with scroll-margin did not always move on the iPhone).
function scrollToLine(i,instant){
  var el=lineEl(i);if(!el)return;
  var top=$("top"),under=top?top.getBoundingClientRect().bottom:0;
  var y=window.pageYOffset+el.getBoundingClientRect().top-under-12;
  if(y<0)y=0;
  // Moved by the page itself, a small step each frame: the browser's own smooth scroll was
  // stopped half way while the video played, so the line stayed low or hidden.
  // Steps by the clock, so a slow frame rate only makes it less smooth, never stops it short.
  if(scrollAnim)clearTimeout(scrollAnim);scrollAnim=0;
  var from=window.pageYOffset,dist=y-from;
  if(instant||Math.abs(dist)<2){window.scrollTo(0,y);return}
  var t0=Date.now(),dur=260;
  (function step(){
    var k=Math.min(1,(Date.now()-t0)/dur);k=1-Math.pow(1-k,3);
    window.scrollTo(0,from+dist*k);
    scrollAnim=k<1?setTimeout(step,16):0;
  })();
}
var scrollAnim=0;
function setCurrent(i,opts){
  opts=opts||{};
  if(!lines.length)return;
  i=clampLine(i);
  var changed=i!==cur;
  cur=i;endHandled=false;
  var all=document.querySelectorAll(".line");
  for(var n=0;n<all.length;n++){if(Number(all[n].getAttribute("data-line"))===i)all[n].classList.add("active");else all[n].classList.remove("active")}
  if(opts.scroll!==false&&Date.now()>manualPauseUntil)scrollToLine(i,!!opts.instant);
  if(changed||opts.forcePos)sendPos(i);
}
function clearPause(runAfter){
  if(pauseTimer){clearTimeout(pauseTimer);pauseTimer=null}
  if(pauseInt){clearInterval(pauseInt);pauseInt=null}
  var bars=document.querySelectorAll(".sbar");
  for(var n=0;n<bars.length;n++)bars[n].classList.remove("on");
  var after=pauseAfter;pauseAfter=null;isPausing=false;pauseLine=-1;
  if(runAfter&&after)after();
}
function startPause(durSec,lineIdx,after){
  clearPause(false);
  if(!(durSec>0))durSec=0.1;
  isPausing=true;pauseAfter=after;pauseLine=lineIdx;pauseDur=durSec;pauseEndAt=Date.now()+durSec*1000;
  var el=lineEl(lineIdx);
  var fill=null;
  if(el){var bar=el.querySelector(".sbar");fill=el.querySelector(".sfill");if(bar)bar.classList.add("on");if(fill)fill.style.width="100%"}
  pauseInt=setInterval(function(){
    var left=(pauseEndAt-Date.now())/1000;if(left<0)left=0;
    if(fill)fill.style.width=(pauseDur?String(left/pauseDur*100):"0")+"%";
  },50);
  pauseTimer=setTimeout(function(){clearPause(true)},durSec*1000);
}
function findLineAt(t){
  if(!lines.length)return 0;
  if(t<lines[0].s)return 0;
  for(var i=0;i<lines.length;i++){
    if(t>=lines[i].s&&t<lines[i].e)return i;
    if(t>=lines[i].s&&(i===lines.length-1||t<lines[i+1].s))return i;
  }
  return lines.length-1;
}
function syncButtons(){
  var pb=$("playBtn");if(pb){var playing=playerState===1&&!isPausing;pb.setAttribute("aria-label",playing?"Pause":"Play");pb.innerHTML=playing?'<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>':'<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>'}
  var rb=$("repeatBtn");if(rb){var rl=$("repeatLabel");if(rl)rl.textContent=loopOn?"Loop on":"Repeat";if(loopOn)rb.classList.add("loopOn");else rb.classList.remove("loopOn")}
  var sb=$("shadowBtn");if(sb){if(settings.shadow)sb.classList.add("on");else sb.classList.remove("on")}
  var py=$("pinyinBtn");if(py){if(settings.showPinyin)py.classList.add("on");else py.classList.remove("on")}
  var hz=$("hanziBtn");if(hz){if(settings.showHanzi)hz.classList.add("on");else hz.classList.remove("on")}
  var vb=$("viBtn");if(vb){if(settings.showVi)vb.classList.add("on");else vb.classList.remove("on")}
  var spds=document.querySelectorAll(".spd");
  for(var n=0;n<spds.length;n++){if(Number(spds[n].getAttribute("data-speed"))===Number(settings.speed))spds[n].classList.add("on");else spds[n].classList.remove("on")}
}
function applyToggles(){
  if(settings.showPinyin)document.body.classList.remove("hide-pinyin");else document.body.classList.add("hide-pinyin");
  if(settings.showHanzi)document.body.classList.remove("hide-hanzi");else document.body.classList.add("hide-hanzi");
  if(settings.showVi)document.body.classList.remove("hide-vi");else document.body.classList.add("hide-vi");
  fitLines();syncButtons();
}
function playLine(i,m){
  if(!lines.length)return;
  clearPause(false);loopOn=(m==="loop");
  i=clampLine(i);mode=m||"one";endHandled=false;
  if(playerReady&&player){
    seekTarget=lines[i].s;seekAt=Date.now();
    try{player.seekTo(lines[i].s,true)}catch(e){}
    try{player.playVideo()}catch(e){}
  }
  setCurrent(i,{forcePos:true});
  syncButtons();
}
// One place that ends Loop: the flag, the mode and its waiting timer.
function stopLoop(){
  if(!loopOn&&mode!=="loop")return;
  loopOn=false;if(mode==="loop")mode="free";
  if(isPausing)clearPause(false);
}
function playFree(){
  clearPause(false);mode="free";endHandled=false;
  if(playerReady&&player){try{player.playVideo()}catch(e){}}
  syncButtons();
}
function handleLineEnd(){
  var ended=cur;
  var line=lines[ended];if(!line)return;
  if(loopOn){
    if(playerReady&&player){try{player.pauseVideo()}catch(e){}}
    syncButtons();
    startPause(0.8,ended,function(){playLine(ended,"loop")});
    return;
  }
  if(settings.shadow){
    if(playerReady&&player){try{player.pauseVideo()}catch(e){}}
    syncButtons();
    var dur=((line.e-line.s)/(Number(settings.speed)||1))+(Number(settings.gap)||0);
    var wasMode=mode;
    startPause(dur,ended,function(){
      var nxt=ended+1;
      if(nxt<lines.length){mode="free";playLine(nxt,"free")}
      else{mode="free";syncButtons()}
    });
    return;
  }
  if(mode==="one"||mode==="loop"){
    if(playerReady&&player){try{player.pauseVideo()}catch(e){}}
    mode="free";syncButtons();return;
  }
}
// Jump a video file to t seconds: the line there is marked and moved under the video. A playing
// video plays on; a stopped one stays stopped (with its picture redrawn).
function fileDur(){
  if(fileVideo&&fileVideo.duration&&isFinite(fileVideo.duration))return fileVideo.duration;
  return lines.length?Math.max(1,(Number(lines[lines.length-1].e)||0)+1):0;
}
function seekFile(t){
  var v=fileVideo;if(!v)return;
  var d=fileDur();t=Math.max(0,Math.min(d?Math.max(0,d-0.2):t,Number(t)||0));
  stopLoop();if(isPausing)clearPause(false);mode="free";endHandled=false;
  seekTarget=null;manualPauseUntil=0;
  if(v.__applySeek)v.__applySeek(t,true);else{try{v.currentTime=t}catch(e){}}
  if(lines.length)setCurrent(findLineAt(t),{forcePos:true});
  drawSeek(t);syncButtons();
}
function drawPlayIcon(){
  var b=$("vplay"),v=fileVideo;if(!b||!v||v.__redrawing)return;
  var paused=v.__wantPaused!==undefined?v.__wantPaused:v.paused;
  var svg=b.querySelector("svg"),want=paused?"p":"s";if(b.__icon===want)return;b.__icon=want;
  svg.innerHTML=paused?'<path d="M8 5v14l11-7z"/>':'<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/>';
  b.setAttribute("aria-label",paused?"Play":"Pause");
}
function drawSeek(t){
  var v=fileVideo,sk=$("vseek"),d=fileDur();if(!v||!sk||!d)return;
  var k=Math.min(1,Math.max(0,t/d))*100;
  sk.querySelector(".fill").style.width=k+"%";sk.querySelector(".knob").style.left=k+"%";
}
function poll(){
  // A video file: its own paused flag is the truth. On the iPhone the events ("playing",
  // "timeupdate") did not always reach the page, so the lines stood still while the video played.
  if(fileVideo){
    if(!playerReady&&fileVideo.readyState>=1)fileVideo.__ready();
    if(!fileVideo.__redrawing){
      var fs=fileVideo.ended?0:(fileVideo.paused?2:1);
      if(fs!==playerState&&!(fs===2&&playerState===3))onPlayerState(fs);
    }
    var dispT=fileVideo.__displayTime?fileVideo.__displayTime():fileVideo.currentTime;
    var d=fileDur(),tl=$("vtime");
    if(tl){var mm=function(x){x=Math.max(0,Math.floor(x||0));return Math.floor(x/60)+":"+String(x%60).padStart(2,"0")};var txt=d?mm(dispT)+" / "+mm(d):"";if(tl.textContent!==txt)tl.textContent=txt}
    if(!(fileVideo.__dragging&&fileVideo.__dragging()))drawSeek(dispT);drawPlayIcon();
  }
  if(!playerReady||!player||!lines.length)return;
  if(isPausing)return;
  var t=0;try{t=player.getCurrentTime()}catch(e){return}
  if(typeof t!=="number")return;
  // Right after a seek the player can still report the old time: wait until it is at the
  // new line and playing (at most 3 s), so a line is not ended before it starts.
  if(seekTarget!==null){
    var there=t>=seekTarget-0.5&&(!lines[cur]||t<lines[cur].e);
    if((there&&playerState===1)||Date.now()-seekAt>3000)seekTarget=null;else return;
  }
  var line=lines[cur];
  var needsEnd=playerState===1&&(loopOn||settings.shadow||mode==="one"||mode==="loop");
  if(line&&needsEnd&&t>=line.e-0.12){
    if(!endHandled){endHandled=true;handleLineEnd()}
    return;
  }
  // Follow the time only while the video plays: after a line stops at its end, the time is
  // already at the next line's start, and Repeat must still mean the line that just played.
  if(playerState!==1)return;
  var idx=findLineAt(t);
  if(idx!==cur)setCurrent(idx);
}
setInterval(poll,100);
// Only your finger (or a mouse wheel) stops the list from following for 4 s. Before, the page's
// own smooth scroll could last longer than the time it was ignored, so it counted as yours and
// the list stopped following: the line being spoken ended up low on the screen or hidden.
function byHand(ev){if(ev&&ev.target&&ev.target.closest&&ev.target.closest("#top"))return;manualPauseUntil=Date.now()+4000;if(scrollAnim){clearTimeout(scrollAnim);scrollAnim=0}}
document.addEventListener("touchmove",byHand,{passive:true});
document.addEventListener("wheel",byHand,{passive:true});
function bindLongPress(el,delay,onLong,onTap){
  var timer=null,fired=false,sx=0,sy=0;
  el.addEventListener("pointerdown",function(ev){fired=false;sx=ev.clientX||0;sy=ev.clientY||0;timer=setTimeout(function(){fired=true;onLong(ev)},delay)});
  el.addEventListener("pointermove",function(ev){if(timer&&(Math.abs((ev.clientX||0)-sx)>12||Math.abs((ev.clientY||0)-sy)>12)){clearTimeout(timer);timer=null}});
  el.addEventListener("pointerup",function(ev){if(timer)clearTimeout(timer);timer=null;if(!fired&&onTap)onTap(ev);if(fired){ev.preventDefault();ev.stopPropagation()}});
  el.addEventListener("pointercancel",function(){if(timer)clearTimeout(timer);timer=null});
  el.addEventListener("click",function(ev){if(fired){ev.preventDefault();ev.stopPropagation();fired=false}});
}
function initControls(){
  $("playBtn").addEventListener("click",function(){
    if(isPausing){clearPause(true);syncButtons();return}
    if(playerState===1){stopLoop();if(playerReady&&player){try{player.pauseVideo()}catch(e){}}mode="free";syncButtons()}
    else{stopLoop();playFree()}
  });
  $("prevBtn").addEventListener("click",function(){if(cur<=0)return;stopLoop();playLine(cur-1,"one")});
  $("nextBtn").addEventListener("click",function(){if(cur>=lines.length-1)return;stopLoop();playLine(cur+1,"one")});
  var rep=$("repeatBtn");
  bindLongPress(rep,500,function(){
    if(loopOn){stopLoop();if(playerReady&&player){try{player.pauseVideo()}catch(e){}}syncButtons()}
    else{playLine(cur,"loop")}
  },function(){
    if(loopOn){stopLoop();if(playerReady&&player){try{player.pauseVideo()}catch(e){}}syncButtons()}
    else playLine(cur,"one");
  });
  var spds=document.querySelectorAll(".spd");
  for(var n=0;n<spds.length;n++)(function(b){
    b.addEventListener("click",function(){
      var v=Number(b.getAttribute("data-speed"));settings.speed=v;
      if(playerReady&&player){try{player.setPlaybackRate(v)}catch(e){}}
      send("set:speed:"+String(v));syncButtons();
      // Some videos do not allow every speed: show and keep the speed the player really uses.
      setTimeout(function(){try{var r=Number(player.getPlaybackRate());if(r&&r!==settings.speed){settings.speed=r;send("set:speed:"+String(r));syncButtons()}}catch(e){}},600);
    });
  })(spds[n]);
  $("shadowBtn").addEventListener("click",function(){
    settings.shadow=!settings.shadow;send("set:shadow:"+String(settings.shadow));
    if(!settings.shadow&&isPausing&&!loopOn)clearPause(false);
    syncButtons();
  });
  $("pinyinBtn").addEventListener("click",function(){
    if(settings.showPinyin&&!settings.showHanzi)return;
    settings.showPinyin=!settings.showPinyin;send("set:showPinyin:"+String(settings.showPinyin));applyToggles();
  });
  $("hanziBtn").addEventListener("click",function(){
    if(settings.showHanzi&&!settings.showPinyin)return;
    settings.showHanzi=!settings.showHanzi;send("set:showHanzi:"+String(settings.showHanzi));applyToggles();
  });
  $("viBtn").addEventListener("click",function(){
    settings.showVi=!settings.showVi;send("set:showVi:"+String(settings.showVi));applyToggles();
    setTimeout(function(){scrollToLine(cur,true)},60);
  });
  $("saveBtn").addEventListener("click",function(ev){ev.stopPropagation();if(cardWord)send("save:"+cardWord)});
  $("closeBtn").addEventListener("click",function(ev){ev.stopPropagation();$("card").classList.remove("show")});
  $("listenBtn").addEventListener("click",function(ev){
    ev.stopPropagation();
    try{
      if(window.speechSynthesis&&cardWord){
        window.speechSynthesis.cancel();
        var u=new SpeechSynthesisUtterance(cardWord);u.lang="zh-CN";u.rate=0.8;
        u.onerror=function(){$("cardNote").textContent="Listen does not work here. Check that the phone is not on silent."};
        window.speechSynthesis.speak(u);
      }else{$("cardNote").textContent="Listen does not work here."}
    }catch(e){$("cardNote").textContent="Listen does not work here."}
  });
  $("card").addEventListener("click",function(ev){ev.stopPropagation()});
  document.addEventListener("click",function(ev){
    var card=$("card");if(!card||!card.classList.contains("show"))return;
    if(ev.target===card||card.contains(ev.target))return;
    var w=ev.target&&ev.target.closest?ev.target.closest(".w"):null;if(w)return;
    card.classList.remove("show");
  });
}
function initLines(){
  var box=$("lines");if(!box)return;
  box.addEventListener("click",function(ev){
    var wEl=ev.target&&ev.target.closest?ev.target.closest(".w"):null;
    var lineNode=ev.target&&ev.target.closest?ev.target.closest(".line"):null;
    // A tap on a word looks it up only in the line being played. In any other line the tap
    // (on a word or not) jumps the video to that line: most of a card is words, so a jump
    // must not need a tap on the empty part.
    if(wEl&&Number(wEl.getAttribute("data-line"))!==cur)wEl=null;
    if(wEl){
      ev.stopPropagation();
      if(wEl.classList.contains("punct"))return;
      var li=Number(wEl.getAttribute("data-line"));
      var pair=(lines[li]&&lines[li].w&&lines[li].w[Number(wEl.getAttribute("data-wi"))])||null;
      if(!pair||!(pair[1]||/[\u3400-\u9fff]/.test(String(pair[0]))))return;
      send("look:"+li+":"+String(pair[0]));
      return;
    }
    // While the video plays, a tap jumps to that line and goes on playing; when it is stopped,
    // a tap plays just that line.
    if(lineNode){var li2=Number(lineNode.getAttribute("data-line"));if(playerState===1&&!loopOn&&!isPausing)playLine(li2,"free");else playLine(li2,"one")}
  });
  var words=box.querySelectorAll(".w");
  for(var n=0;n<words.length;n++)(function(wEl){
    if(wEl.classList.contains("punct"))return;
    var timer=null,fired=false,sx=0,sy=0;
    wEl.addEventListener("pointerdown",function(ev){fired=false;sx=ev.clientX||0;sy=ev.clientY||0;timer=setTimeout(function(){fired=true;var li=Number(wEl.getAttribute("data-line"));var wi=Number(wEl.getAttribute("data-wi"));send("fix:"+li+":"+wi)},500)});
    wEl.addEventListener("pointermove",function(ev){if(timer&&(Math.abs((ev.clientX||0)-sx)>12||Math.abs((ev.clientY||0)-sy)>12)){clearTimeout(timer);timer=null}});
    wEl.addEventListener("pointerup",function(){if(timer)clearTimeout(timer);timer=null});
    wEl.addEventListener("pointercancel",function(){if(timer)clearTimeout(timer);timer=null});
    wEl.addEventListener("click",function(ev){if(fired){ev.preventDefault();ev.stopPropagation();fired=false}});
  })(words[n]);
}
window.showCard=function(data){
  if(!data)return;
  cardWord=data.word?String(data.word):"";
  $("cardWord").textContent=cardWord;
  var box=$("cardEntries");box.innerHTML="";
  var entries=data.entries||[];
  var count=Math.min(entries.length,3);
  for(var i=0;i<count;i++){
    var d=document.createElement("div");d.className="cardEntry";
    var b=document.createElement("b");b.textContent=entries[i].pinyin?String(entries[i].pinyin):"";
    var span=document.createElement("span");span.textContent=(entries[i].pinyin?"  ":"")+(entries[i].meaning?String(entries[i].meaning):"");
    d.appendChild(b);d.appendChild(span);box.appendChild(d);
  }
  // Show every meaning when entries share one pinyin: still capped at 3 rows above.
  $("cardNote").textContent=data.note?String(data.note):"";
  $("card").classList.add("show");
};
window.setWord=function(lineIdx,wordIndex,pinyin){
  var L=Number(lineIdx),W=Number(wordIndex);
  if(lines[L]&&lines[L].w&&lines[L].w[W])lines[L].w[W][1]=String(pinyin);
  var sel='.w[data-line="'+L+'"][data-wi="'+W+'"]';
  var el=document.querySelector(sel);
  if(el){var rt=el.querySelector("rt");if(rt)rt.textContent=String(pinyin)}
};
// YouTube's own captions would repeat the lines below (or show a translation): turn them off.
function ccOff(){if(!player)return;try{player.setOption("captions","track",{})}catch(e){}try{player.unloadModule("captions")}catch(e){}try{player.unloadModule("cc")}catch(e){}}
function onPlayerReady(){
  playerReady=true;hideBanner();
  ccOff();
  try{player.setPlaybackRate(Number(settings.speed)||1)}catch(e){}
  if(fileVideo&&typeof fileVideo.__queuedBeforeReady==="number"){
    var qt=fileVideo.__queuedBeforeReady;fileVideo.__queuedBeforeReady=null;
    seekFile(qt);
    return;
  }
  // Go to the line you stopped at, unless the video already plays (you pressed play on the video
  // itself before it was ready): then the lines follow where it is.
  if(lines.length&&lines[cur]&&!(fileVideo&&!fileVideo.paused&&!fileVideo.__redrawing)){
    try{player.seekTo(lines[cur].s,true)}catch(e){}
    try{player.pauseVideo()}catch(e){}
  }
  setCurrent(cur,{instant:true,forcePos:true});syncButtons();
}
// The red "can't load" note goes away as soon as the player answers: a slow YouTube start is not
// a missing video.
function hideBanner(){var b=$("banner");if(b)b.classList.remove("show")}
function onPlayerState(state){
  playerState=state;if(state===1||state===3)hideBanner();
  if(state===1&&!window.__ccOff){window.__ccOff=true;ccOff();setTimeout(ccOff,1500)}
  syncButtons();
}
// A video file next to the page (from My videos): the HTML5 player, with the same
// small set of calls the page uses on the YouTube player.
function startFilePlayer(src){
  var box=$("player");var v=document.createElement("video");
  v.setAttribute("playsinline","");v.setAttribute("webkit-playsinline","");v.controls=false;v.preload="auto";
  v.src=src.indexOf("#")<0?src+"#t=0.001":src;
  box.parentNode.replaceChild(v,box);v.id="player";fileVideo=v;
  try{v.load()}catch(e){}
  // No video controls of its own: their seek bar and 10-second jumps were slow on the iPhone.
  // Jump with the lines (tap one) or Prev / Next; a tap on the video plays or stops it.
  var tl=document.createElement("div");tl.id="vtime";v.parentNode.appendChild(tl);
  var sk=document.createElement("div");sk.id="vseek";sk.innerHTML='<div class="track"><div class="fill"></div><div class="knob"></div></div>';v.parentNode.appendChild(sk);
  // Like YouTube: one tap shows back 10 / play / forward 10 in the middle (hidden after 3 s);
  // a double tap on the left or right side jumps 10 s, and more taps on that side keep jumping.
  var tap=document.createElement("div");tap.id="vtap";v.parentNode.insertBefore(tap,v.nextSibling);
  var arc='<path d="M12 4a8 8 0 1 1-7.4 5"/>';
  var ov=document.createElement("div");ov.id="vov";ov.innerHTML=
    '<button id="vback" class="vbig" type="button" aria-label="Back 10 seconds"><svg viewBox="0 0 24 24">'+arc+'<path d="M12 1v6l-4-3z" fill="#fff"/></svg><span>10</span></button>'+
    '<button id="vplay" class="vbig" type="button" aria-label="Play"><svg viewBox="0 0 24 24"></svg></button>'+
    '<button id="vfwd" class="vbig" type="button" aria-label="Forward 10 seconds"><svg viewBox="0 0 24 24" style="transform:scaleX(-1)">'+arc+'<path d="M12 1v6l-4-3z" fill="#fff"/></svg><span>10</span></button>';
  v.parentNode.appendChild(ov);
  var fl=document.createElement("div");fl.className="vflash l";v.parentNode.appendChild(fl);
  var fr=document.createElement("div");fr.className="vflash r";v.parentNode.appendChild(fr);
  var hideT=null;
  function showOv(){ov.classList.add("show");drawPlayIcon();if(hideT)clearTimeout(hideT);hideT=setTimeout(hideOv,3000)}
  function hideOv(){ov.classList.remove("show");if(hideT)clearTimeout(hideT);hideT=null}
  var seekPending=null,seekInFlight=null,seekWaitT=null,redrawDebounce=null,redrawTimer=null,redrawRvfc=0,redrawMuted=false;
  v.__redraw=false;v.__redrawing=false;v.__wantPaused=true;v.__queuedBeforeReady=null;
  function cancelRedraw(){
    if(redrawDebounce){clearTimeout(redrawDebounce);redrawDebounce=null}
    if(redrawTimer){clearTimeout(redrawTimer);redrawTimer=null}
    if(redrawRvfc&&v.cancelVideoFrameCallback){try{v.cancelVideoFrameCallback(redrawRvfc)}catch(e){}redrawRvfc=0}
    if(v.__redrawing){
      if(v.__wantPaused&&!v.paused){try{v.pause()}catch(e){}}
      v.muted=redrawMuted;
      v.__redrawing=false;
    }
  }
  function baseTime(){
    if(typeof v.__queuedBeforeReady==="number")return v.__queuedBeforeReady;
    if(seekPending!==null)return seekPending;
    if(seekInFlight!==null&&v.seeking)return seekInFlight;
    return v.currentTime||0;
  }
  v.__displayTime=function(){if(dragging)return dragT;return baseTime()};
  function startSeek(t){
    seekInFlight=t;
    if(seekWaitT)clearTimeout(seekWaitT);
    seekWaitT=setTimeout(function(){seekInFlight=null;seekWaitT=null},1500);
    try{v.currentTime=t}catch(e){seekInFlight=null}
  }
  v.__applySeek=function(t,redrawIfPaused){
    t=Number(t)||0;
    if(redrawIfPaused)v.__redraw=v.__wantPaused;
    cancelRedraw();
    if(v.readyState<1){
      v.__queuedBeforeReady=t;
      try{v.load()}catch(e){}
      return;
    }
    v.__queuedBeforeReady=null;
    if(v.seeking&&seekInFlight!==null){seekPending=t;return}
    seekPending=null;
    if(!v.seeking&&Math.abs((v.currentTime||0)-t)<0.01){
      if(v.__redraw&&v.paused)scheduleRedraw();
      return;
    }
    startSeek(t);
  };
  function scheduleRedraw(){
    if(redrawDebounce)clearTimeout(redrawDebounce);
    redrawDebounce=setTimeout(function(){redrawDebounce=null;redrawPausedFrame()},55);
  }
  function redrawPausedFrame(){
    if(!v.__wantPaused||!v.paused||!v.__redraw)return;
    v.__redraw=false;
    cancelRedraw();
    v.__redrawing=true;
    redrawMuted=v.muted;v.muted=true;
    var done=false;
    var finish=function(){
      if(done)return;done=true;
      if(redrawTimer){clearTimeout(redrawTimer);redrawTimer=null}
      if(redrawRvfc&&v.cancelVideoFrameCallback){try{v.cancelVideoFrameCallback(redrawRvfc)}catch(e){}redrawRvfc=0}
      if(v.__wantPaused&&!v.paused){try{v.pause()}catch(e){}}
      v.muted=redrawMuted;
      v.__redrawing=false;
      if(lines.length&&mode==="free"&&!isPausing&&seekTarget===null){
        var li2=findLineAt(v.currentTime||0);
        if(li2!==cur)setCurrent(li2,{forcePos:true});
      }
      drawPlayIcon();syncButtons();
    };
    redrawTimer=setTimeout(finish,600);
    var arm=function(){
      if(done)return;
      if(typeof v.requestVideoFrameCallback==="function"){
        var waitFrame=function(){
          redrawRvfc=v.requestVideoFrameCallback(function(now,meta){
            redrawRvfc=0;
            if(meta&&typeof meta.mediaTime==="number"&&Math.abs(meta.mediaTime-(v.currentTime||0))>1.5&&!done){waitFrame();return}
            finish();
          });
        };
        waitFrame();
      }else{
        setTimeout(finish,140);
      }
    };
    var p=v.play();
    if(p&&p.then)p.then(arm).catch(finish);else arm();
  }
  function jump(d){seekFile(baseTime()+d);var f=d<0?fl:fr;f.textContent=(d<0?"−":"+")+"10s";f.classList.add("on");setTimeout(function(){f.classList.remove("on")},50)}
  $("vback").addEventListener("click",function(ev){ev.stopPropagation();seekFile(baseTime()-10);showOv()});
  $("vfwd").addEventListener("click",function(ev){ev.stopPropagation();seekFile(baseTime()+10);showOv()});
  $("vplay").addEventListener("click",function(ev){ev.stopPropagation();$("playBtn").click();setTimeout(drawPlayIcon,150);showOv()});
  var lastTap=0,lastSide="",tapT=null,burstUntil=0;
  tap.addEventListener("click",function(ev){
    var r=tap.getBoundingClientRect(),x=((ev.clientX||0)-r.left)/(r.width||1),now=Date.now();
    var side=x<0.4?"l":(x>0.6?"r":"m");
    if(side!=="m"&&side===lastSide&&now<burstUntil){burstUntil=now+700;jump(side==="l"?-10:10);return}
    if(tapT&&now-lastTap<300&&side!=="m"&&side===lastSide){clearTimeout(tapT);tapT=null;hideOv();burstUntil=now+700;jump(side==="l"?-10:10);return}
    lastTap=now;lastSide=side;if(tapT)clearTimeout(tapT);
    tapT=setTimeout(function(){tapT=null;if(ov.classList.contains("show"))hideOv();else showOv()},side==="m"?0:300);
  });
  // Drag or tap the bar. While the finger moves, the bar and active line preview; the video jumps when it lifts.
  var dragging=false,dragT=0;
  function atX(ev){var r=sk.querySelector(".track").getBoundingClientRect();var k=Math.min(1,Math.max(0,((ev.clientX||0)-r.left)/(r.width||1)));return k*fileDur()}
  sk.addEventListener("pointerdown",function(ev){ev.stopPropagation();dragging=true;dragT=atX(ev);drawSeek(dragT);if(lines.length)setCurrent(findLineAt(dragT),{scroll:false});try{sk.setPointerCapture(ev.pointerId)}catch(e){}});
  sk.addEventListener("pointermove",function(ev){if(!dragging)return;dragT=atX(ev);drawSeek(dragT);if(lines.length)setCurrent(findLineAt(dragT),{scroll:false})});
  sk.addEventListener("pointerup",function(ev){if(!dragging)return;dragging=false;seekFile(atX(ev))});
  sk.addEventListener("pointercancel",function(){dragging=false});
  sk.addEventListener("click",function(ev){ev.stopPropagation()});
  v.__dragging=function(){return dragging};
  // Coalesce rapid seeks, redraw paused frames after a real video frame is presented, and nudge
  // iOS AVPlayer if playback stalls right after a seek.
  v.addEventListener("seeked",function(){
    if(seekWaitT){clearTimeout(seekWaitT);seekWaitT=null}
    seekInFlight=null;
    if(seekPending!==null){var next=seekPending;seekPending=null;startSeek(next);return}
    if(lines.length&&mode==="free"&&!isPausing&&seekTarget===null){
      var li=findLineAt(v.currentTime||0);
      if(li!==cur)setCurrent(li,{forcePos:true});
    }
    if(v.__wantPaused&&v.paused&&v.__redraw){scheduleRedraw();return}
    if(!v.__wantPaused&&!v.paused){
      var t0=v.currentTime||0;
      setTimeout(function(){
        if(!v.__wantPaused&&!v.paused&&!v.seeking&&!v.__redrawing&&Math.abs((v.currentTime||0)-t0)<0.05){
          var p=v.play();if(p&&p.catch)p.catch(function(){});
        }
      },250);
    }
  });
  player={
    seekTo:function(t){v.__applySeek(t,true)},
    playVideo:function(){v.__wantPaused=false;v.__redraw=false;cancelRedraw();var p=v.play();if(p&&p.catch)p.catch(function(){})},
    pauseVideo:function(){v.__wantPaused=true;cancelRedraw();v.pause()},
    getCurrentTime:function(){return v.currentTime||0},
    getPlayerState:function(){return playerState},
    setPlaybackRate:function(r){v.playbackRate=Number(r)||1},
    getPlaybackRate:function(){return v.playbackRate},
    setOption:function(){},unloadModule:function(){}
  };
  var ready=false;
  v.addEventListener("loadedmetadata",function(){
    // The box takes the shape of the video; a tall video gets a third of the screen.
    if(v.videoWidth&&v.videoHeight){var ar=v.videoWidth/v.videoHeight,r=document.documentElement.style;r.setProperty("--ar",String(ar));if(ar<1)r.setProperty("--ph","34vh")}
    readyNow();
  });
  // iOS ignores preload, so "loadedmetadata" can come only after the first tap on play. Before
  // this the page was not "ready" and did not follow the video at all.
  function readyNow(){if(!ready){ready=true;onPlayerReady()}}
  v.__ready=readyNow;
  v.addEventListener("canplay",readyNow);
  v.addEventListener("playing",function(){readyNow();if(v.__redrawing)return;v.__wantPaused=false;onPlayerState(1)});
  v.addEventListener("pause",function(){if(v.__redrawing)return;v.__wantPaused=true;onPlayerState(2)});
  v.addEventListener("waiting",function(){if(!v.__redrawing)onPlayerState(3)});
  // iOS does not always send "playing" again after "waiting" (or after a tap on the video's own
  // play button), so the page thought the video stood still and the lines did not follow. The
  // time moving while the video is not paused is the proof that it plays.
  v.addEventListener("timeupdate",function(){if(!v.__redrawing&&!v.paused&&!v.ended&&playerState!==1){v.__wantPaused=false;onPlayerState(1)}});
  v.addEventListener("ended",function(){onPlayerState(0)});
  v.addEventListener("error",function(){var b=$("banner");if(b){b.textContent="The video file can't play here.";b.classList.add("show")}});
}
window.onYouTubeIframeAPIReady=function(){
  try{
    player=new YT.Player("player",{
      videoId:String(LESSON.id||""),
      playerVars:{playsinline:1,controls:1,rel:0,cc_load_policy:0,iv_load_policy:3,modestbranding:1},
      events:{
        onReady:onPlayerReady,
        onError:function(e){
          var b=$("banner");if(b){b.textContent="Video can't play here (error "+(e&&typeof e.data!=="undefined"?e.data:"?")+")";b.classList.add("show")}
        },
        onStateChange:function(e){onPlayerState(e.data)}
      }
    });
  }catch(err){
    var b=$("banner");if(b){b.textContent="Video can't play here (error ?)";b.classList.add("show")}
  }
};
function noVideo(){var b=$("banner");if(b&&!playerReady){b.textContent="The video can't load (no internet?). The lines and the dictionary still work.";b.classList.add("show")}}
if(LESSON.video){startFilePlayer(String(LESSON.video))}
else{
setTimeout(noVideo,25000);
(function loadYT(){
  var tag=document.createElement("script");tag.onerror=noVideo;tag.src="https://www.youtube.com/iframe_api";var first=document.getElementsByTagName("script")[0];if(first&&first.parentNode)first.parentNode.insertBefore(tag,first);else document.head.appendChild(tag);
})();
}
// Every card has the same height. A long line gets smaller text (down to 15 px) so it still fits.
function fitLines(){
  var ws=document.querySelectorAll(".line .words");
  for(var n=0;n<ws.length;n++){
    var w=ws[n],box=w.parentNode,size=22;w.style.fontSize="";
    var room=box.clientHeight-22;
    var vi=box.querySelector(".vi");if(vi&&vi.offsetHeight)room-=vi.offsetHeight+4;
    while(w.scrollHeight>room&&size>15){size-=1;w.style.fontSize=size+"px"}
  }
}
// On the iPhone the top (video and red note) was once drawn narrower than the screen while the
// rest was right: the page was first laid out in a smaller window and the fixed top kept that
// width. So the top gets the window's real width, again after every size change.
function fitTop(){
  var w=window.innerWidth;if(!w)return;
  var a=$("top"),b=$("banner");
  if(a){a.style.right="auto";a.style.width=w+"px"}
  if(b){b.style.right="auto";b.style.width=w+"px"}
}
window.addEventListener("resize",function(){fitTop();fitLines()});
window.addEventListener("orientationchange",fitTop);
if(window.visualViewport)window.visualViewport.addEventListener("resize",fitTop);
fitTop();setTimeout(fitTop,300);setTimeout(fitTop,1500);setTimeout(fitTop,5000);
applyToggles();initControls();initLines();setCurrent(cur,{instant:true});
setTimeout(function(){scrollToLine(cur,true)},60);
syncButtons();
</script>
</body>
</html>`;
}
if (typeof module !== "undefined") module.exports = { practiceHTML };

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
const VERSION = "2026-12-10 z5";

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
