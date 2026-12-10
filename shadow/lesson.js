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

if (typeof module !== "undefined") module.exports = { parseJson3, parseSrt, parseVtt, parseCaptions, parseXmlTimedText, attributeValue, parseCueText, parseTimingLine, parseTimestamp, cleanCaptionText, cleanChineseLine, decodeEntities, decodeEntity, pickTrack, preferredTrack, buildDict, codePointLength, segment, matchForward, matchBackward, countSingleCharacters, isCJK, isCJKString, isLatinLetterOrDigit, readingOf, particleReading, normalizeLines, compareLines, makeLesson, isoDate, roundTime, videoId };
