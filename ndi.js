/* ============================================================================
   Lower Thirds Engine: the app's screens as NDI, for OBS, vMix, a switcher or any other NDI program on the network,
   and what others send as NDI (a camera, OBS, another computer) as a live input
   ----------------------------------------------------------------------------
     a hidden window draws a screen (capture.js, in the app itself)
        |  the newest picture, BGRA, in memory both sides can see
     a worker (work() in cast.js) hands them to NDI at an even pace, with the sound the console sends
   To a program on this same Mac there is a shorter way (createSyphon, below): nothing is packed up, sent and unpacked.
   and the other way (createNdiIn, below): a worker takes a source in, ffmpeg makes a JPEG of each picture, and the
     pages ask for the one after the one they have, as they do for a window of another program (createWins, relay.js)
   NDI itself is Vizrt's: people install its own free software, and it is looked for here. Nothing of it is in the app;
   what joins the two is a small part of ours (native/ndi.c). Without either, everything else goes on as usual.
   What is on is kept in ndi.json on this computer, and goes on by itself when the app starts.
   NDI(R) is a registered trademark of Vizrt NDI AB.
   ========================================================================== */
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const { work, RATE, SIZES, FPS } = require("./cast");

const LAG = 0.08;                         // sound: as little behind the picture as goes without holes
const AGAIN = [1, 2, 5, 10, 20];          // seconds before the next try
const LONG = 10000, AT_ONCE = 0.1;        // what went well for so long (ms) and then stops is started again at once
/* A program that shows an output holds on to it. If only the hidden window stops, the output itself stays there, with the last picture,
   while another window takes its place: for this many tries. Otherwise the input is empty over there until somebody chooses it again. */
const HOLD = 4;
const REST = 4;                           // pictures a second while no program shows it
const LIBS = { win32: /^Processing\.NDI\.Lib\.x64\.dll$/i, darwin: /^libndi(\.\d+)*\.dylib$/, linux: /^libndi\.so(\.\d+)*$/ };
const GET = { win32: "http://ndi.link/NDIRedistV6", darwin: "http://ndi.link/NDIRedistV6Apple", linux: "https://ndi.video" };
const str = (v, n) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, n) : "");

/* The pace of a hidden window (capture.js), by its address: it is Electron that knows it. -> whether it goes at that pace now.
   A full HD window at 60 a second keeps a good part of a processor core busy, on and on, for nobody. */
/* A hidden window where nothing moves: whether it still draws is asked for with a dot nobody can see. The one in capture.js is gone again after 120 ms;
   a window that rests draws every 250 ms, so now and then it was never drawn, and a healthy window was thrown away and opened again. This one stays
   until it has been drawn, and it comes before that one is ever needed. A page that hangs draws neither, and is still noticed there. */
const ALIVE = "(()=>{const i=document.createElement('i'),f=requestAnimationFrame,off=()=>i.remove();i.style.cssText='position:fixed;right:0;bottom:0;width:1px;height:1px;background:rgba(0,0,0,.005);z-index:2147483647';document.documentElement.append(i);f(()=>f(()=>f(off)));setTimeout(off,4000);return 1})()";
function alive(me) { const now = performance.now(), v = me.view; if (!v || !v.run || now - Math.max(me.pic || 0, me.ask || 0) < 1500) return; me.ask = now; try { Promise.resolve(v.run(ALIVE)).catch(() => {}); } catch (e) {} }
/* Fewer pictures than asked for: is it this computer, or does nothing on the screen change more often (a film of 30 a second)? For a second a dot
   nobody can see changes with every picture the window can draw, and what goes out in that second is counted (shake). */
const SHAKE = "(()=>{const i=document.createElement('i'),f=requestAnimationFrame,t=performance.now();let n=0,over=false;const off=(r)=>{if(!over){over=true;i.remove();r(1)}};i.style.cssText='position:fixed;right:0;bottom:0;width:1px;height:1px;z-index:2147483647;background:rgba(0,0,0,.005)';document.documentElement.append(i);return new Promise(r=>{const go=()=>{if(performance.now()-t>=1200)return off(r);i.style.background=++n%2?'rgba(0,0,0,.01)':'rgba(0,0,0,.005)';f(go)};f(go);setTimeout(()=>off(r),3000)})})()";
function pace(url, fps) {
  try { for (const w of require("electron").webContents.getAllWebContents()) if (!w.isDestroyed() && w.isOffscreen() && w.getURL() === url) { if (w.getFrameRate() !== fps) w.setFrameRate(fps); return w.getFrameRate() === fps; } } catch (e) {}
  return false;
}

// the same but for how many pictures a second: that is changed as it runs, so whoever shows the output doesn't lose it
const sameBut = (a, b) => JSON.stringify(Object.assign({}, a, { fps: 0 })) === JSON.stringify(Object.assign({}, b, { fps: 0 }));
/* What an output is called in the lists of other programs: its own name, or else "LTE" and the screen's. No two alike: a program finds one again
   by its name, so where nothing changes there, nothing is started anew either (calls: only the names changed, and it is still called the same).
   One that got a number behind its name keeps it, also when the other of that name is gone, and at the next start: what each was called last is
   kept beside the settings (as). */
const baseOf = (o, fit) => { const c = (t) => fit(t).replace(/\s+/g, " ").trim(); return c(o.own || "") || "LTE " + (c(o.name) || "Screen"); };
function named(S, run, k, fit) { const outs = S.outs, base = baseOf(outs[k], fit), used = new Set([...run.entries()].filter(([x]) => x !== k).map(([, r]) => r.name)), r = run.get(k) || S.as[k]; if (r && r.name && r.base === base && !used.has(r.name)) return r.name; let n = base; for (let i = 2; used.has(n); i++) n = base + " " + i; return n; }
function calledLast(j, okId) { const l = {}, as = j && j.as; if (as && typeof as === "object") for (const k of Object.keys(as).slice(0, 40)) if (okId(k) && as[k]) l[k] = { name: str(as[k].name, 100), base: str(as[k].base, 100) }; return l; }
function called(S, k, r, save) { const a = S.as[k]; if (a && a.name === r.name && a.base === r.base) return; S.as[k] = { name: r.name, base: r.base }; save(); }
/* A screen gets another name while a program shows its output, and the output has no name of its own: it goes on under the one it has, as its own.
   With another it would go dark over there, and whoever changes a screen's name (maybe on another computer) doesn't think of that. */
function hold(r, was, s) { if (r && r.name && (r.seen || r.air) && was && !was.own && !s.own && was.name !== s.name) s.own = r.name; }
const nameless = (s) => JSON.stringify(Object.assign({}, s, { name: "", own: "" })), calls = (r, s, n) => !!r && r.up && r.name === n && nameless(r.s) === nameless(s);

// Where NDI's own software is: the folder it names itself, then where its installers put it. env, plat and roots: for the tests.
function places(env, plat) {
  const l = []; for (const k of Object.keys(env).filter((k) => /^NDI_RUNTIME_DIR_V\d+$/i.test(k)).sort((a, b) => +b.replace(/\D+/g, "") - +a.replace(/\D+/g, ""))) if (env[k]) l.push([env[k], 0]);
  if (plat === "win32") for (const k of ["ProgramFiles", "ProgramW6432"]) if (env[k]) l.push([path.join(env[k], "NDI"), 3]);
  if (plat === "darwin") l.push(["/usr/local/lib", 0], ["/Library/NDI SDK for Apple/lib/macOS", 0]);
  if (plat === "linux") l.push(["/usr/local/lib", 0], ["/usr/lib", 1]);
  return l;
}
function findNdi(o) {
  o = o || {}; const env = o.env || process.env, plat = o.plat || process.platform, name = LIBS[plat], seen = new Set(), out = []; if (!name) return out;
  const look = (d, deep) => { if (seen.has(d)) return; seen.add(d); let l; try { l = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; } l.filter((x) => name.test(x.name) && !x.isDirectory()).map((x) => x.name).sort((a, b) => a.length - b.length || (a < b ? 1 : -1)).slice(0, 1).forEach((n) => out.push(path.join(d, n)));
    if (deep > 0) l.filter((x) => x.isDirectory()).map((x) => x.name).sort().reverse().forEach((n) => look(path.join(d, n), deep - 1)); };
  for (const [d, deep] of o.places || places(env, plat)) if (path.isAbsolute(d)) look(d, deep); return out;
}

function createNdi(o) {
  // o: node (our part), view (capture.js, or nothing outside the app), port, file (ndi.json), say(state), find (for the tests)
  const say = o.say || (() => {}), again = o.again || AGAIN, find = o.find || findNdi, run = new Map(); let part = null, lib = "", ver = "", closing = false, begun = false, shown = "";
  let S = { v: 1, outs: {}, as: {} }; try { const j = JSON.parse(fs.readFileSync(o.file, "utf8")); S.as = calledLast(j, okId); if (j && j.outs && typeof j.outs === "object") for (const k of Object.keys(j.outs).slice(0, 40)) if (okId(k)) S.outs[k] = clean(j.outs[k]); } catch (e) {}
  function okId(k) { return typeof k === "string" && /^[\w-]{1,60}$/.test(k) && k !== "__proto__" && k !== "constructor"; }
  function clean(s) { s = s && typeof s === "object" ? s : {}; return { on: s.on === true, name: str(s.name, 80), own: str(s.own, 90), size: SIZES[s.size] ? String(s.size) : "1080", fps: FPS.includes(+s.fps) ? +s.fps : 30, clear: s.clear === true, sound: s.sound === true, gone: s.gone === true }; }
  function save() { try { fs.mkdirSync(path.dirname(o.file), { recursive: true }); const t = o.file + ".tmp"; fs.writeFileSync(t, JSON.stringify(S)); fs.renameSync(t, o.file); } catch (e) {} }
  const can = () => !!(o.view && o.view.frames && o.node && fs.existsSync(o.node));

  // NDI's own software: looked for until it is there, so it can be installed while the app is open
  const has = () => !!(o.node && fs.existsSync(o.node));
  function look() { if (ver || !has()) return !!ver; try { part = part || require(o.node); } catch (e) { return false; } for (const f of find()) { let v = ""; try { v = part.load(f); } catch (e) {} if (v) { ver = v; lib = f; break; } } return !!ver; }

  function info() { const outs = {}; for (const k of Object.keys(S.outs)) { const s = S.outs[k], r = run.get(k); outs[k] = Object.assign({}, s, { st: !s.on || s.gone ? "off" : r && r.up ? "on" : r && r.err ? "err" : "try", err: r ? r.err : "", as: r ? r.name : "", seen: r && r.up ? r.seen : 0, air: !!(r && r.up && r.air), rest: !!(r && r.up && r.rest), pace: r && r.up ? r.rate : 0 }); }
    return { ok: true, can: can(), there: !!ver, ver, get: GET[process.platform] || GET.linux, host: os.hostname().replace(/\.local$/i, "").toUpperCase(), sound: [...run.values()].some((r) => r.up && r.s.sound && r.seen > 0), outs }; }
  const tell = (always) => { if (closing) return; const i = info(), t = JSON.stringify(i); if (!always && t === shown) return; shown = t; say(i); };

  const FIT = (t) => t.replace(/[()]/g, ""), nameOf = (k) => named(S, run, k, FIT);      // (NDI puts the computer's name in front, and this one in brackets)
  // nobody has shown it for a while: its window rests. Somebody does: at once as fast as it was set (asked for each time, so it can't stay behind)
  function easy(me) { if (!me.up || me.over) return; const now = performance.now(); if (me.seen) me.none = 0; else if (!me.none) me.none = now; const rest = !me.seen && now - me.none >= (o.rest || 5000); if (!rest && !me.slow) return; me.slow = true; const done = (o.pace || pace)(me.url, rest ? REST : me.s.fps); me.rest = rest && done; if (!rest && done) me.slow = false; }
  // what the worker says: who looks at it
  function heard(me, st) { me.quiet = 0; if (me.over) { me.seen = st.seen; me.air = st.air; return; } const as = () => [me.seen, me.air, me.rest].join(), was = as(); me.seen = st.seen; me.air = st.air; easy(me); if (was !== as()) tell(); }
  async function start(k, tries) {
    const s = S.outs[k], old = run.get(k), go = !closing && !!s && s.on && !s.gone; let wk = null; const nm = s ? nameOf(k) : ""; if (go && old && old.wk && old.wk.good && old.wk.key === JSON.stringify([nm, s])) { wk = old.wk; old.wk = null; }
    stop(k); if (!go) return; const me = { s: Object.assign({}, s), name: "", up: false, at: 0, err: "", seen: wk ? old.seen : 0, air: wk ? old.air : 0, over: false, quiet: 0, none: 0, slow: false, rest: false, pace: pacer(), rate: 0, wk, url: "http://127.0.0.1:" + o.port() + "/output?screen=" + encodeURIComponent(k) + "&via=cast&to=ndi" }; me.name = nm; me.base = baseOf(s, FIT); run.set(k, me); called(S, k, me, save); if (wk) wk.me = me;
    // it stopped or didn't start: said, and tried again by itself, later each time
    const fell = me.fell = (why) => { if (me.over) return; const long = !!me.at && performance.now() - me.at > (o.long || LONG), n = long ? 0 : tries || 0; end(me, n < HOLD); me.over = true; me.up = false; me.err = why; tell(); me.t = setTimeout(() => { if (run.get(k) === me) start(k, long ? 0 : n + 1); }, (long ? AT_ONCE : again[Math.min(n, again.length - 1)]) * 1000); if (me.t.unref) me.t.unref(); };
    if (!can()) return fell("This works in the app itself, not in a browser."); if (!look()) return fell("NDI\u2019s own software isn\u2019t on this computer yet.");
    const [w, h] = SIZES[s.size], size = w * h * 4;
    try {
      if (!wk) { const buf = new SharedArrayBuffer(size * 3), meta = new SharedArrayBuffer(8), { Worker } = require("worker_threads"); wk = me.wk = { me, i: 0, m: new Int32Array(meta), all: new Uint8Array(buf), good: false, key: JSON.stringify([me.name, s]), worker: null }; wk.m[0] = -1;
        wk.worker = new Worker("(" + work.toString() + ")()", { eval: true, workerData: { buf, meta, w, h, fps: s.fps, rate: RATE, lag: LAG, delay: 0, part: o.node, ndi: { node: o.node, lib, name: me.name, clear: s.clear, sound: s.sound } } });
        await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("It didn\u2019t start.")), o.upWait || 8000), no = (why) => { clearTimeout(t); wk.good = false; rej(new Error(why)); wk.me.fell(why); };
          wk.worker.on("message", (x) => { if (x.ready) { clearTimeout(t); res(); } else if (x.st) heard(wk.me, x.st); });
          wk.worker.on("error", (e) => no(/name used/i.test(String(e && e.message)) ? "NDI didn\u2019t take it. Does another program use this name?" : "NDI stopped.")); wk.worker.on("exit", () => no("NDI stopped.")); }); }
      if (me.over) return; me.view = await o.view.frames({ url: me.url, w, h, fps: s.fps, watch: true }, (b) => { if (me.over || b.length !== size) return; me.pic = performance.now(); wk.i = (wk.i + 1) % 3; wk.all.set(b, wk.i * size); Atomics.store(wk.m, 0, wk.i); if (wk.worker) wk.worker.postMessage({ pic: 1 }); me.pace.hit(performance.now()); }, (why) => fell(why));
      if (me.over) { try { me.view.close(); } catch (e) {} return; } me.up = wk.good = true; me.at = performance.now(); me.quiet = 0;
      me.beat = setInterval(() => { if (++me.quiet > 8) { wk.good = false; return fell("NDI stopped answering."); } alive(me); if (paced(me)) tell(); }, o.every || 1000); if (me.beat.unref) me.beat.unref(); tell();
    } catch (e) { fell(String(e && e.message || e)); }
  }
  function end(me, hold) { clearTimeout(me.t); clearInterval(me.beat); try { if (me.view) me.view.close(); } catch (e) {} me.view = null; if (hold && me.wk && me.wk.good) return; const w = me.wk && me.wk.worker; me.wk = null; if (w) { w.removeAllListeners("exit"); w.removeAllListeners("error"); w.on("error", () => {}); try { w.postMessage({ quit: 1 }); } catch (e) {} const t = setTimeout(() => w.terminate(), 1500); w.once("exit", () => clearTimeout(t)); } }
  function stop(k) { const me = run.get(k); if (!me) return; run.delete(k); me.over = true; end(me); }

  function note(k, me) { me.s = Object.assign({}, S.outs[k]); me.base = baseOf(me.s, FIT); called(S, k, me, save); me.wk.key = JSON.stringify([me.name, S.outs[k]]); }      // (called the same as before: only written down)
  // another number of pictures a second, as it runs
  function quick(k, me) { me.s = Object.assign({}, S.outs[k]); me.wk.key = JSON.stringify([me.name, S.outs[k]]); me.wk.worker.postMessage({ fps: me.s.fps }); me.pace = pacer(); me.rate = 0; me.slow = true; easy(me); }
  async function control(q) {
    q = q || {};
    if (q.do === "look") look();
    else if (q.do === "set") { if (!okId(q.screen)) return { ok: false, error: "no such screen" }; const was = S.outs[q.screen], s = clean(Object.assign({}, was, q.set && typeof q.set === "object" ? q.set : {}, { gone: false })); if (!was && Object.keys(S.outs).length >= 40) return { ok: false, error: "Too many screens." };
      if (s.on && !(was && was.on)) { if (!can()) return Object.assign(info(), { ok: false, error: "This works in the app itself, not in a browser." }); if (!look()) return Object.assign(info(), { ok: false, error: "NDI\u2019s own software isn\u2019t on this computer yet." }); }
      const r = run.get(q.screen); if (s.on) hold(r, was, s); S.outs[q.screen] = s; save(); if (!s.on) stop(q.screen); else if (r && r.wk && calls(r, s, nameOf(q.screen))) note(q.screen, r); else if (r && r.up && r.wk && r.s.fps !== s.fps && sameBut(r.s, s)) quick(q.screen, r); else if (!r || r.err || JSON.stringify(r.s) !== JSON.stringify(s)) await start(q.screen); }
    // the screens there are, and their names: one that was removed isn't sent any more, one that is back goes on
    else if (q.do === "names") { const n = q.names && typeof q.names === "object" ? q.names : null; if (!n || !Object.keys(n).length) return info(); let dirty = false; for (const k of Object.keys(S.outs)) { const s = S.outs[k], gone = !Object.prototype.hasOwnProperty.call(n, k), name = gone ? s.name : str(n[k], 80); if (gone === s.gone && name === s.name) continue; const r = run.get(k), was = { name: s.name, own: s.own }; s.gone = gone; s.name = name; dirty = true; if (!gone && s.on) hold(r, was, s); if (gone) stop(k); else if (s.on && r && r.wk && calls(r, s, nameOf(k))) note(k, r); else if (s.on) await start(k); } if (dirty) save(); }
    else return { ok: false, error: "?" };
    tell(true); return info();
  }
  function begin() { if (begun) return; begun = true; const l = Object.keys(S.outs).filter((k) => S.outs[k].on && !S.outs[k].gone); if (l.length && can()) l.reduce((p, k) => p.then(() => start(k)), Promise.resolve()); }
  // sound from the console: a copy for each that sends it
  function pcm(b) { if (!b || !b.byteLength || b.byteLength % 4 || b.byteLength > 768000) return; for (const r of run.values()) if (r.up && r.s.sound && r.wk) { const c = b.buffer ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : b.slice(0); r.wk.worker.postMessage({ pcm: c, at: Number(process.hrtime.bigint()) / 1e9 }, [c]); } }
  function close() { if (closing) return; closing = true; for (const k of [...run.keys()]) stop(k); }
  // for the inputs: NDI's software, once it is there, and what this app sends itself (a screen shown inside itself would be a hall of mirrors)
  const use = () => (look() ? { node: o.node, part, lib } : null), ours = () => { const h = os.hostname().replace(/\.local$/i, "").toUpperCase(); return new Set([...run.values()].map((r) => (h + " (" + r.name + ")").toLowerCase())); };
  return { control, info, begin, pcm, close, use, has, ours };
}

/* ------------------------------------------------------------------ Syphon: a screen for a program on this same Mac
   ProPresenter and OBS take a picture straight off the graphics chip that way. NDI packs each one up, sends it and unpacks it, though
   both are on one computer: a delay, a picture left out now and then, and in 4K more than a Mac can do. Here the hidden window's
   surface is drawn into Syphon's (native/syphon.m), so 4K costs next to nothing. Syphon's own part isn't in this app: ProPresenter
   and OBS each have it inside them, and theirs is used. What is on is kept in syphon.json. */
/* As many as twice what a screen shows, so 120 for one of 60. Two programs' clocks are never quite alike: at 60 on 60 a picture is shown twice, or one is
   left out, each time they drift past each other, and what scrolls catches there. At twice as many there is always one that is half as old, and the
   catch is half as large; it costs next to nothing, as nothing is copied. Where a computer can't keep that up, it goes at half (see ease). */
const SY_FPS = FPS.concat([100, 120]);
const SY_PART = ["Contents", "Frameworks", "Syphon.framework", "Syphon"], SY_NONE = "Syphon comes with ProPresenter and with OBS, and neither is in this Mac\u2019s Applications folder.", SY_NOT = "Syphon didn\u2019t start on this Mac. Use NDI for this screen instead.";
function findSyphon(dirs) {
  const out = [], rank = (n) => (/^propresenter/i.test(n) ? 0 : /^obs/i.test(n) ? 1 : 2);
  for (const d of dirs || ["/Applications", path.join(os.homedir(), "Applications")]) { let l; try { l = fs.readdirSync(d).filter((n) => /\.app$/i.test(n)); } catch (e) { continue; } for (const n of l) { const f = path.join(d, n, ...SY_PART); if (fs.existsSync(f)) out.push([rank(n), f]); } }
  return out.sort((a, b) => a[0] - b[0]).map((x) => x[1]);
}
/* How many pictures a second went on while something moved. What stands still isn't drawn again, so only pictures that follow each other
   without a break count: the last few stretches of them. 0: nothing has moved long enough yet. */
function pacer() {
  let last = 0, from = 0, n = 0; const runs = [], shut = () => { if (n >= 5 && last - from >= 300) { runs.push([n, last - from]); if (runs.length > 4) runs.shift(); } n = 0; from = last; };
  return { hit(now) { if (now - last > 200) { shut(); from = now; } else n++; last = now; if (now - from >= 2000) shut(); }, rate(now) { if (now - last > 200) shut(); const t = runs.reduce((a, r) => [a[0] + r[0], a[1] + r[1]], [0, 0]); return t[1] ? Math.round(t[0] / t[1] * 1000) : 0; }, long: () => runs.reduce((a, r) => a + r[1], 0) };
}
// a new number is only told when it is really another one
const paced = (me) => { const r = me.pace.rate(performance.now()); if (Math.abs(r - me.rate) < 3) return false; me.rate = r; return true; };

function createSyphon(o) {
  // o: node (native/syphon.m, or nothing), view (capture.js), port, file (syphon.json), say(state), find (for the tests)
  const say = o.say || (() => {}), again = o.again || AGAIN, find = o.find || findSyphon, run = new Map(); let part = null, there = false, have = false, closing = false, begun = false, shown = "";
  const okId = (k) => typeof k === "string" && /^[\w-]{1,60}$/.test(k) && k !== "__proto__" && k !== "constructor", clean = (s) => { s = s && typeof s === "object" ? s : {}; return { on: s.on === true, name: str(s.name, 80), own: str(s.own, 90), size: SIZES[s.size] ? String(s.size) : "1080", fps: SY_FPS.includes(+s.fps) ? +s.fps : 60, gone: s.gone === true }; };
  let S = { v: 1, outs: {}, as: {} }; try { const j = JSON.parse(fs.readFileSync(o.file, "utf8")); S.as = calledLast(j, okId); if (j && j.outs && typeof j.outs === "object") for (const k of Object.keys(j.outs).slice(0, 40)) if (okId(k)) S.outs[k] = clean(j.outs[k]); } catch (e) {}
  const save = () => { try { fs.mkdirSync(path.dirname(o.file), { recursive: true }); const t = o.file + ".tmp"; fs.writeFileSync(t, JSON.stringify(S)); fs.renameSync(t, o.file); } catch (e) {} };
  const can = () => !!(o.view && o.view.shared && o.node && fs.existsSync(o.node));
  // is it on this Mac? Looked for until it is, so ProPresenter can be installed while the app is open. It is only started once a screen goes out that way
  function seek() { if (!have && can()) try { have = find().length > 0; } catch (e) {} return have; }
  function look() { if (there) return true; if (!seek()) return false; try { part = part || require(o.node); } catch (e) { return false; } for (const f of find()) { try { if (part.load(f) === true) { there = true; break; } } catch (e) {} } return there; }
  const none = () => (have ? SY_NOT : SY_NONE);
  function info() { const outs = {}; for (const k of Object.keys(S.outs)) { const s = S.outs[k], r = run.get(k); outs[k] = Object.assign({}, s, { st: !s.on || s.gone ? "off" : r && r.up ? "on" : r && r.err ? "err" : "try", err: r ? r.err : "", as: r ? r.name : "", seen: !!(r && r.up && r.seen), pace: r && r.up ? r.rate : 0, half: !!(r && r.up && r.half) }); } return { ok: true, can: can(), there: have, outs }; }
  const tell = (always) => { if (closing) return; const i = info(), t = JSON.stringify(i); if (!always && t === shown) return; shown = t; say(i); };
  const FIT = (t) => t, nameOf = (k) => named(S, run, k, FIT), note = (k, r) => { r.s = Object.assign({}, S.outs[k]); r.base = baseOf(r.s, FIT); called(S, k, r, save); };
  async function start(k, tries) {
    // the same name: the output stays there for whoever shows it, also when only its size is another one
    const s = S.outs[k], old = run.get(k), go = !closing && !!s && s.on && !s.gone; let out = null; const nm = s ? nameOf(k) : ""; if (go && old && old.good && old.out && old.name === nm) { out = old.out; old.out = null; }
    stop(k); if (!go) return; const me = { s: Object.assign({}, s), name: "", up: false, at: 0, err: "", seen: !!out && old.seen, over: false, out, good: !!out, slow: false, half: false, try: false, test: null, calm: 0, falls: 0, next: 0, row: 0, mov: 0, pace: pacer(), rate: 0, url: "http://127.0.0.1:" + o.port() + "/output?screen=" + encodeURIComponent(k) + "&via=cast&to=syphon" }; me.name = nm; me.base = baseOf(s, FIT); run.set(k, me); called(S, k, me, save);
    const fell = (why) => { if (me.over) return; const long = !!me.at && performance.now() - me.at > (o.long || LONG), n = long ? 0 : tries || 0; end(me, n < HOLD); me.over = true; me.up = false; me.err = why; tell(); me.t = setTimeout(() => { if (run.get(k) === me) start(k, long ? 0 : n + 1); }, (long ? AT_ONCE : again[Math.min(n, again.length - 1)]) * 1000); if (me.t.unref) me.t.unref(); };
    if (!can()) return fell("This works in the app itself, on a Mac."); if (!look()) return fell(none()); const [w, h] = SIZES[s.size];
    try {
      if (!me.out) me.out = part.open(me.name);
      const v = await o.view.shared({ url: me.url, w, h, fps: s.fps, watch: true }, (surface, done) => { const now = performance.now(), took = !me.over && !!me.out && part.send(me.out, surface, false, done), x = me.test; me.pic = now; if (took !== true) return took; if (x) { if (now - x.at > 200) { if (!x.from) x.from = x.w = now; else { x.n++; if (now - x.w >= 300) { x.low = Math.min(x.low, (x.n - x.c) / (now - x.w) * 1000); x.w = now; x.c = x.n; } } x.last = now; } return took; } me.row = now - me.last < 200 ? me.row + 1 : 0; me.last = now; if (me.row > 5) me.mov = now; me.pace.hit(now); return took; }, (why) => fell(why));
      if (me.over) { try { v.close(); } catch (e) {} return; } me.view = v; me.up = me.good = true; me.at = performance.now(); if (s.fps > 60) quick(me);
      me.beat = setInterval(() => { alive(me); if (me.slow) quick(me); let n = false; try { n = part.seen(me.out) === true; } catch (e) {} const r = paced(me) | ease(me); again60(me); if (n !== me.seen || r) { me.seen = n; tell(); } }, o.every || 500); if (me.beat.unref) me.beat.unref(); tell();
    } catch (e) { fell(String(e && e.message || e)); }
  }
  function end(me, hold) { clearTimeout(me.t); clearInterval(me.beat); try { if (me.view) me.view.close(); } catch (e) {} me.view = null; if (hold && me.good) return; try { if (me.out) part.close(me.out); } catch (e) {} me.out = null; }
  function stop(k) { const me = run.get(k); if (!me) return; run.delete(k); me.over = true; end(me); }
  // another number of pictures a second, as it runs (asked for again until the window has it)
  function quick(me) { if (me.over || !me.up) return; me.slow = !(o.pace || pace)(me.url, me.half && !me.try ? me.s.fps / 2 : me.s.fps); }
  /* More than this computer can draw: half as many come evenly, where all of them would come in fits and starts. But only when it really can't:
     a film of 30 a second on its own is no more than 30 either, so that is looked at first (shake), and not again for a while.
     Only while something moves, and by the slowest third of a second: a dot alone is easy, and a movement may end meanwhile. */
  function shake(me, then) { const x = me.test = { at: performance.now(), from: 0, last: 0, n: 0, w: 0, c: 0, low: 1e9 }, end = (went) => { if (me.test !== x) return; me.test = null; me.pace = pacer(); me.rate = 0; me.calm = performance.now() + 15000; if (!me.over) then(went && x.last - x.from > 300 ? x.n / (x.last - x.from) * 1000 : 0, went, x.low); }; const t = setTimeout(() => end(false), 5000); if (t.unref) t.unref(); let p; try { p = Promise.resolve(me.view.run(SHAKE)); } catch (e) { p = Promise.reject(e); } p.then(() => end(true), () => end(false)).then(() => clearTimeout(t)); }
  function halve(me) { me.half = true; me.falls++; me.next = performance.now() + (o.retry || 60000) * Math.pow(2, me.falls - 1); me.pace = pacer(); me.rate = 0; quick(me); }
  function ease(me) { if (me.s.fps <= 60 || me.half || me.test || !me.rate || me.pace.long() < 2500 || me.rate >= me.s.fps * .6 || performance.now() < me.calm || performance.now() - me.last > 200) return false; if (!me.view || !me.view.run) { halve(me); return true; } shake(me, (n, went, low) => { if (went && Math.min(n, low) < me.s.fps * .6) { halve(me); tell(); } }); return false; }
  /* At half, and nothing has moved for a while: does it go now? It was busy for a moment, maybe, when the app started. Later each time, and three times at most:
     what it can do with a dot it may still not do with a whole song. */
  function again60(me) { const now = performance.now(); if (!me.half || me.test || me.falls > 3 || now < me.next || now - me.mov < 3000 || !me.view || !me.view.run) return; me.try = true; quick(me); shake(me, (n, went) => { me.try = false; if (went && n >= me.s.fps * .8) { me.half = false; quick(me); tell(); } else { halve(me); } }); }
  // set anew: as if nothing had been too much yet
  function fresh(me) { me.half = me.try = false; me.test = null; me.falls = me.calm = me.next = 0; me.pace = pacer(); me.rate = 0; quick(me); }
  async function control(q) {
    q = q || {};
    if (q.do === "look") seek();
    else if (q.do === "set") { if (!okId(q.screen)) return { ok: false, error: "no such screen" }; const was = S.outs[q.screen], s = clean(Object.assign({}, was, q.set && typeof q.set === "object" ? q.set : {}, { gone: false })); if (!was && Object.keys(S.outs).length >= 40) return { ok: false, error: "Too many screens." };
      if (s.on && !(was && was.on)) { if (!can()) return Object.assign(info(), { ok: false, error: "This works in the app itself, on a Mac." }); if (!look()) return Object.assign(info(), { ok: false, error: none() }); }
      const r = run.get(q.screen); if (s.on) hold(r, was, s); S.outs[q.screen] = s; save(); if (!s.on) stop(q.screen); else if (calls(r, s, nameOf(q.screen))) { note(q.screen, r); if (r.half && q.set && q.set.fps) fresh(r); } else if (r && r.up && r.s.fps !== s.fps && sameBut(r.s, s)) { note(q.screen, r); fresh(r); } else if (!r || r.err || JSON.stringify(r.s) !== JSON.stringify(s)) await start(q.screen); }
    else if (q.do === "names") { const n = q.names && typeof q.names === "object" ? q.names : null; if (!n || !Object.keys(n).length) return info(); let dirty = false; for (const k of Object.keys(S.outs)) { const s = S.outs[k], gone = !Object.prototype.hasOwnProperty.call(n, k), name = gone ? s.name : str(n[k], 80); if (gone === s.gone && name === s.name) continue; const r = run.get(k), was = { name: s.name, own: s.own }; s.gone = gone; s.name = name; dirty = true; if (!gone && s.on) hold(r, was, s); if (gone) stop(k); else if (s.on && calls(r, s, nameOf(k))) note(k, r); else if (s.on) await start(k); } if (dirty) save(); }
    else return { ok: false, error: "?" };
    tell(true); return info();
  }
  function begin() { if (begun) return; begun = true; if (!can()) return; seek(); Object.keys(S.outs).filter((k) => S.outs[k].on && !S.outs[k].gone).reduce((p, k) => p.then(() => start(k)), Promise.resolve()); }
  function close() { if (closing) return; closing = true; for (const k of [...run.keys()]) stop(k); }
  return { control, info, begin, close };
}

/* ------------------------------------------------------------------ taking one in: the worker
   Started from its own text, as work() in cast.js is. NDI is never waited for: a picture is a few megabytes
   on its way to ffmpeg, and that only moves while nothing holds this thread up. */
function hark() {
  const { workerData: d, parentPort } = require("worker_threads"), { spawn } = require("child_process"), N = require(d.node); if (!N.load(d.lib)) throw new Error("NDI didn\u2019t start");
  const src = N.join(d.name, d.me), END = Buffer.from([0xff, 0xd9]); let kid = null, key = "", size = 16, spare = Buffer.alloc(16), free = [], over = false, fell = 0, held = 0;
  const room = (n) => { size = n; spare = Buffer.alloc(n); free = [Buffer.alloc(n), Buffer.alloc(n), Buffer.alloc(n)]; };
  // one ffmpeg for as long as the picture keeps its size: raw pictures in, JPEGs out, end to end
  function press(w, h) {
    drop(); key = w + "x" + h; const k = kid = spawn(d.ffmpeg, ["-hide_banner", "-nostdin", "-loglevel", "error", "-probesize", "32", "-analyzeduration", "0", "-f", "rawvideo", "-pix_fmt", "yuvj420p", "-video_size", key, "-framerate", "60", "-i", "pipe:0", "-fps_mode", "passthrough", "-c:v", "mjpeg", "-q:v", "3", "-threads", "1", "-f", "mjpeg", "-flush_packets", "1", "pipe:1"], { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
    let l = [], ff = false; const whole = () => { const b = new Uint8Array(Buffer.concat(l)); l = []; if (k === kid && b.length > 100) { fell = 0; parentPort.postMessage({ jpg: b }, [b.buffer]); } };
    k.stdout.on("data", (b) => { let at = 0; if (ff && b[0] === 0xd9) { l.push(b.subarray(0, 1)); whole(); at = 1; } for (;;) { const i = b.indexOf(END, at); if (i < 0) break; l.push(b.subarray(at, i + 2)); whole(); at = i + 2; } if (at < b.length) l.push(b.subarray(at)); ff = b[b.length - 1] === 0xff; });
    k.stdin.on("error", () => {}); const gone = () => { if (k !== kid) return; kid = null; key = ""; held = Date.now() + 500; room(size); if (++fell > 4 && !over) { fell = 0; parentPort.postMessage({ err: "The picture can\u2019t be read." }); } }; k.on("error", gone); k.on("exit", gone);
  }
  function drop() { const k = kid; kid = null; if (k) try { k.kill("SIGKILL"); } catch (e) {} }
  function go() {
    if (over) return;
    for (let i = 0; i < 8; i++) {
      const b = free[0] || spare, f = N.take(src, 0, b); if (!f) break; if (f[0] === 3) { room(f[1]); continue; }
      if (f[0] === 2) { parentPort.postMessage({ pcm: f[1], rate: f[2] }, [f[1].buffer]); continue; }
      if (Date.now() < held) continue; if (key !== f[1] + "x" + f[2]) press(f[1], f[2]); if (b === spare || !kid) continue;      // ffmpeg is behind: this one is left out
      free.shift(); kid.stdin.write(b.subarray(0, f[1] * f[2] * 3 / 2), () => { if (b.length === size && !free.includes(b)) free.push(b); });
    }
    setTimeout(go, 3);
  }
  parentPort.on("message", (m) => { if (m.air != null) N.onair(src, !!m.air); else if (m.quit) { over = true; drop(); N.leave(src); process.exit(0); } }); parentPort.postMessage({ ready: 1 }); go();
}

const IN_ID = /^[A-Za-z0-9_-]{2,400}$/, inId = (name) => Buffer.from(name, "utf8").toString("base64url"), inName = (id) => Buffer.from(id, "base64url").toString("utf8");
function createNdiIn(o) {
  // o: ndi (createNdi), ffmpeg, air(id): is it on a screen, say(state), and the times (for the tests)
  const IDLE = o.idle || 8000, HOLD = o.hold || 8000, DEAD = o.dead || 3000, FIRST = o.first || 5000, run = new Map(), last = new Map(); let tMind = null, tFind = null, shut = false, serial = 0, found = []; const born = Date.now().toString(36);
  const can = () => !!o.ffmpeg && o.ndi.has(), tell = () => { if (!shut) o.say(info()); };
  const info = () => { const u = o.ndi.use(), ok = can() && (!u || !!u.part.join); return { ok: true, can: ok, there: !!u, get: GET[process.platform] || GET.linux, list: [...new Set(found.concat([...run.values()].map((r) => r.name)))].sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1)).map((n) => { const id = inId(n), r = run.get(id); return { id, name: n, here: found.includes(n), st: r ? r.st : "off", still: (last.get(id) || {}).tag || "" }; }) }; };
  // what is on the network is only listened for while somebody looks at the list
  function find() { const u = o.ndi.use(); if (!u || !u.part.sources) return; const own = o.ndi.ours(); found = u.part.sources(true).filter((n) => n && !own.has(n.toLowerCase())); clearTimeout(tFind); tFind = setTimeout(() => { try { u.part.sources(false); } catch (e) {} }, 20000); if (tFind.unref) tFind.unref(); }

  function begin(id) {
    const u = o.ndi.use(); if (!u || !u.part.join || !can()) return null; const r = { id, name: inName(id), st: "look", jpg: null, tag: "", n: 0, no: ++serial, at: 0, t0: Date.now(), seen: Date.now(), waits: new Set(), ears: new Set(), rate: 0, air: null, w: null, t: null }; run.set(id, r); open(r, u); mind(); tell(); return r;
  }
  const on = (r) => !shut && run.get(r.id) === r;
  function open(r, u) {
    const { Worker } = require("worker_threads"), w = r.w = new Worker("(" + hark.toString() + ")()", { eval: true, workerData: { node: u.node, lib: u.lib, ffmpeg: o.ffmpeg, name: r.name, me: "Lower Thirds Engine" } }); r.air = null;
    w.on("message", (m) => { if (!on(r) || r.w !== w) return;
      if (m.jpg) { r.jpg = Buffer.from(m.jpg.buffer, m.jpg.byteOffset, m.jpg.length); r.tag = born + "-" + r.no + "-" + ++r.n; r.at = Date.now(); if (r.st !== "on") { r.st = "on"; last.set(r.id, { jpg: r.jpg, tag: r.tag }); tell(); } flush(r); }
      else if (m.pcm) hear(r, m); else if (m.err) console.error("[ndi] " + r.name + ": " + m.err); });
    const fell = (e) => { if (!on(r) || r.w !== w) return; r.w = null; if (e) console.error("[ndi] " + ((e && e.message) || e)); r.t = setTimeout(() => { const v = o.ndi.use(); if (on(r) && v) open(r, v); }, 2000); }; w.on("error", fell); w.on("exit", () => fell());
  }
  function end(id) { const r = run.get(id); if (!r) return; run.delete(id); clearTimeout(r.t); keep(r); r.jpg = null; flush(r); r.ears.forEach((e) => { try { e.res.end(); } catch (x) {} }); r.ears.clear(); const w = r.w; r.w = null; if (w) { w.removeAllListeners("exit"); w.removeAllListeners("error"); w.on("error", () => {}); try { w.postMessage({ quit: 1 }); } catch (e) {} const t = setTimeout(() => w.terminate(), 1500); w.once("exit", () => clearTimeout(t)); } tell(); }
  const keep = (r) => { if (r.jpg) last.set(r.id, { jpg: r.jpg, tag: r.tag }); };
  function mind() { if (tMind) return; tMind = setInterval(() => { const now = Date.now(); run.forEach((r, id) => {
      if (!r.waits.size && !r.ears.size && now - r.seen > IDLE) return end(id);      // no screen shows it any more
      if (r.st === "on" ? now - r.at > DEAD : r.st === "look" && now - r.t0 > FIRST) { keep(r); r.jpg = null; r.st = "lost"; tell(); flush(r); }      // no old picture is left standing; it is back as soon as one comes
      const a = !!(o.air && o.air(id)); if (a !== r.air && r.w) { r.air = a; r.w.postMessage({ air: a }); } });
    if (!run.size) { clearInterval(tMind); tMind = null; } }, Math.min(500, IDLE / 4)); if (tMind.unref) tMind.unref(); }

  /* ---- a screen asks for the picture after the one it has ---- */
  const H = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Access-Control-Expose-Headers": "X-LT-N, X-LT-Rate" };
  const send = (res, r) => { res.writeHead(200, Object.assign({ "Content-Type": "image/jpeg", "Content-Length": r.jpg.length, "X-LT-N": r.tag }, H)); res.end(r.jpg); }, none = (res, tag) => { res.writeHead(204, Object.assign({ "X-LT-N": tag }, H)); res.end(); };
  function flush(r) { const l = [...r.waits]; if (!l.length) return; r.waits.clear(); r.seen = Date.now(); l.forEach((q) => { clearTimeout(q.t); if (q.res.destroyed) return; if (r.jpg && q.may()) send(q.res, r); else none(q.res, "x"); }); }
  function view(req, res, id, after) {
    const r = run.get(id) || begin(id); if (!r) { res.writeHead(404, H); return res.end(); } r.seen = Date.now(); if (r.jpg && r.tag !== after) return send(res, r); if (!r.jpg && r.st === "lost" && after !== "x") return none(res, "x");
    const q = { res, may: req.ltMay || (() => true), t: setTimeout(() => { r.waits.delete(q); r.seen = Date.now(); none(res, after); }, HOLD) }; r.waits.add(q); res.on("close", () => { clearTimeout(q.t); if (r.waits.delete(q)) r.seen = Date.now(); }); }

  /* ---- and the console its sound: 16 bits, two channels, for as long as it listens ---- */
  function listen(req, res, id) { const r = run.get(id) || begin(id); if (!r) { res.writeHead(404, H); return res.end(); } const e = { res, up: false }; r.ears.add(e); r.seen = Date.now(); res.on("close", () => { if (r.ears.delete(e)) r.seen = Date.now(); }); }
  function hear(r, m) { if (r.rate !== m.rate) { r.rate = m.rate; r.ears.forEach((e) => { if (e.up) e.res.end(); }); } const b = Buffer.from(m.pcm.buffer, m.pcm.byteOffset, m.pcm.byteLength);
    r.ears.forEach((e) => { if (e.res.destroyed || e.res.writableEnded) return; if (!e.up) { e.up = true; e.res.writeHead(200, Object.assign({ "Content-Type": "application/octet-stream", "X-LT-Rate": String(r.rate) }, H)); } if (e.res.writableLength < 400000) e.res.write(b); }); }

  function handle(req, res, p, q, h) {
    if (!/^\/ndi\/in(\/|$)/.test(p)) return false; if (!h.allowed(req)) { req.resume(); h.deny(res, "cross-origin use of the inputs"); return true; } h.cors(res, req); const m = /^\/ndi\/in\/([^/]+)(\/still|\/sound)?$/.exec(p);
    if (req.method === "GET" && p === "/ndi/in") { find(); res.writeHead(200, Object.assign({ "Content-Type": "application/json" }, H)); res.end(JSON.stringify(info())); return true; }
    if (req.method !== "GET" || !m || !IN_ID.test(m[1]) || inId(inName(m[1])) !== m[1]) { req.resume(); res.writeHead(404, H); res.end(); return true; } const id = m[1];
    if (m[2] === "/sound") listen(req, res, id); else if (m[2]) { const r = run.get(id), j = (r && r.jpg) || (last.get(id) || {}).jpg; if (!j) { res.writeHead(404, H); res.end(); } else { res.writeHead(200, Object.assign({ "Content-Type": "image/jpeg" }, H)); res.end(j); } }
    else view(req, res, id, /^[\w-]{1,40}$/.test(q.n) ? String(q.n) : ""); return true;
  }
  return { handle, info, close() { if (shut) return; [...run.keys()].forEach(end); shut = true; clearInterval(tMind); clearTimeout(tFind); try { const u = found.length && o.ndi.use(); if (u) u.part.sources(false); } catch (e) {} } };
}
module.exports = { createNdi, createNdiIn, createSyphon, pacer, findNdi, findSyphon, places, inId, inName };
