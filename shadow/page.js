"use strict";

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

