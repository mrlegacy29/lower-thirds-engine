/* ============================================================================
   Lower Thirds Engine: the app's screens as NDI, for OBS, vMix, a switcher or any other NDI program on the network
   ----------------------------------------------------------------------------
     a hidden window draws a screen (capture.js, in the app itself)
        |  the newest picture, BGRA, in memory both sides can see
     a worker (work() in cast.js) hands them to NDI at an even pace, with the sound the console sends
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
const LIBS = { win32: /^Processing\.NDI\.Lib\.x64\.dll$/i, darwin: /^libndi(\.\d+)*\.dylib$/, linux: /^libndi\.so(\.\d+)*$/ };
const GET = { win32: "http://ndi.link/NDIRedistV6", darwin: "http://ndi.link/NDIRedistV6Apple", linux: "https://ndi.video" };
const str = (v, n) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, n) : "");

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
  let S = { v: 1, outs: {} }; try { const j = JSON.parse(fs.readFileSync(o.file, "utf8")); if (j && j.outs && typeof j.outs === "object") for (const k of Object.keys(j.outs).slice(0, 40)) if (okId(k)) S.outs[k] = clean(j.outs[k]); } catch (e) {}
  function okId(k) { return typeof k === "string" && /^[\w-]{1,60}$/.test(k) && k !== "__proto__" && k !== "constructor"; }
  function clean(s) { s = s && typeof s === "object" ? s : {}; return { on: s.on === true, name: str(s.name, 80), size: SIZES[s.size] ? String(s.size) : "1080", fps: FPS.includes(+s.fps) ? +s.fps : 30, clear: s.clear === true, sound: s.sound === true, gone: s.gone === true }; }
  function save() { try { fs.mkdirSync(path.dirname(o.file), { recursive: true }); const t = o.file + ".tmp"; fs.writeFileSync(t, JSON.stringify(S)); fs.renameSync(t, o.file); } catch (e) {} }
  const can = () => !!(o.view && o.view.frames && o.node && fs.existsSync(o.node));

  // NDI's own software: looked for until it is there, so it can be installed while the app is open
  function look() { if (ver || !can()) return !!ver; try { part = part || require(o.node); } catch (e) { return false; } for (const f of find()) { let v = ""; try { v = part.load(f); } catch (e) {} if (v) { ver = v; lib = f; break; } } return !!ver; }

  function info() { const outs = {}; for (const k of Object.keys(S.outs)) { const s = S.outs[k], r = run.get(k); outs[k] = Object.assign({}, s, { st: !s.on || s.gone ? "off" : r && r.up ? "on" : r && r.err ? "err" : "try", err: r ? r.err : "", as: r ? r.name : "", seen: r && r.up ? r.seen : 0, air: !!(r && r.up && r.air) }); }
    return { ok: true, can: can(), there: !!ver, ver, get: GET[process.platform] || GET.linux, host: os.hostname().replace(/\.local$/i, "").toUpperCase(), sound: [...run.values()].some((r) => r.up && r.s.sound && r.seen > 0), outs }; }
  const tell = (always) => { if (closing) return; const i = info(), t = JSON.stringify(i); if (!always && t === shown) return; shown = t; say(i); };

  const nameOf = (k) => { const base = "LTE " + (S.outs[k].name.replace(/[()]/g, "").replace(/\s+/g, " ").trim() || "Screen"), used = new Set([...run.entries()].filter(([x]) => x !== k).map(([, r]) => r.name)); let n = base; for (let i = 2; used.has(n); i++) n = base + " " + i; return n; };
  async function start(k, tries) {
    const s = S.outs[k]; stop(k); if (closing || !s || !s.on || s.gone) return; const me = { s: Object.assign({}, s), name: "", up: false, err: "", seen: 0, air: 0, over: false, quiet: 0 }; me.name = nameOf(k); run.set(k, me);
    // it stopped or didn't start: said, and tried again by itself, later each time
    const fell = (why) => { if (me.over) return; end(me); me.over = true; me.up = false; me.err = why; tell(); const n = me.lasted ? 0 : tries || 0; me.t = setTimeout(() => { if (run.get(k) === me) start(k, n + 1); }, again[Math.min(n, again.length - 1)] * 1000); if (me.t.unref) me.t.unref(); };
    if (!can()) return fell("This works in the app itself, not in a browser."); if (!look()) return fell("NDI\u2019s own software isn\u2019t on this computer yet.");
    const [w, h] = SIZES[s.size], size = w * h * 4, buf = new SharedArrayBuffer(size * 3), meta = new SharedArrayBuffer(8), m = new Int32Array(meta), all = new Uint8Array(buf); m[0] = -1; let i = 0; const { Worker } = require("worker_threads");
    try {
      me.worker = new Worker("(" + work.toString() + ")()", { eval: true, workerData: { buf, meta, w, h, fps: s.fps, rate: RATE, lag: LAG, delay: 0, ndi: { node: o.node, lib, name: me.name, clear: s.clear, sound: s.sound } } });
      await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("It didn\u2019t start.")), o.upWait || 8000), no = (why) => { clearTimeout(t); rej(new Error(why)); fell(why); };
        me.worker.on("message", (x) => { if (x.ready) { clearTimeout(t); res(); } else if (x.st) { me.quiet = 0; if (x.st.sent > 60) me.lasted = true; const was = me.seen + "/" + me.air; me.seen = x.st.seen; me.air = x.st.air; if (was !== me.seen + "/" + me.air) tell(); } });
        me.worker.on("error", (e) => no(/name used/i.test(String(e && e.message)) ? "NDI didn\u2019t take it. Does another program use this name?" : "NDI stopped.")); me.worker.on("exit", () => no("NDI stopped.")); });
      if (me.over) return; me.view = await o.view.frames({ url: "http://127.0.0.1:" + o.port() + "/output?screen=" + encodeURIComponent(k) + "&via=cast", w, h, fps: s.fps }, (b) => { if (b.length !== size) return; i = (i + 1) % 3; all.set(b, i * size); Atomics.store(m, 0, i); }, (why) => fell(why));
      if (me.over) { try { me.view.close(); } catch (e) {} return; } me.up = true;
      me.beat = setInterval(() => { if (++me.quiet > 8) fell("NDI stopped answering."); }, o.every || 1000); if (me.beat.unref) me.beat.unref(); tell();
    } catch (e) { fell(String(e && e.message || e)); }
  }
  function end(me) { clearTimeout(me.t); clearInterval(me.beat); try { if (me.view) me.view.close(); } catch (e) {} const w = me.worker; if (w) { me.worker = null; w.removeAllListeners("exit"); w.removeAllListeners("error"); w.on("error", () => {}); try { w.postMessage({ quit: 1 }); } catch (e) {} const t = setTimeout(() => w.terminate(), 1500); w.once("exit", () => clearTimeout(t)); } }
  function stop(k) { const me = run.get(k); if (!me) return; run.delete(k); if (!me.over) { me.over = true; end(me); } else clearTimeout(me.t); }

  async function control(q) {
    q = q || {};
    if (q.do === "look") look();
    else if (q.do === "set") { if (!okId(q.screen)) return { ok: false, error: "no such screen" }; const was = S.outs[q.screen], s = clean(Object.assign({}, was, q.set && typeof q.set === "object" ? q.set : {}, { gone: false })); if (!was && Object.keys(S.outs).length >= 40) return { ok: false, error: "Too many screens." };
      if (s.on && !(was && was.on)) { if (!can()) return Object.assign(info(), { ok: false, error: "This works in the app itself, not in a browser." }); if (!look()) return Object.assign(info(), { ok: false, error: "NDI\u2019s own software isn\u2019t on this computer yet." }); }
      S.outs[q.screen] = s; save(); const r = run.get(q.screen); if (!s.on) stop(q.screen); else if (!r || r.err || JSON.stringify(r.s) !== JSON.stringify(s)) await start(q.screen); }
    // the screens there are, and their names: one that was removed isn't sent any more, one that is back goes on
    else if (q.do === "names") { const n = q.names && typeof q.names === "object" ? q.names : null; if (!n || !Object.keys(n).length) return info(); let dirty = false; for (const k of Object.keys(S.outs)) { const s = S.outs[k], gone = !Object.prototype.hasOwnProperty.call(n, k), name = gone ? s.name : str(n[k], 80); if (gone === s.gone && name === s.name) continue; s.gone = gone; s.name = name; dirty = true; if (gone) stop(k); else if (s.on) await start(k); } if (dirty) save(); }
    else return { ok: false, error: "?" };
    tell(true); return info();
  }
  function begin() { if (begun) return; begun = true; const l = Object.keys(S.outs).filter((k) => S.outs[k].on && !S.outs[k].gone); if (l.length && can()) l.reduce((p, k) => p.then(() => start(k)), Promise.resolve()); }
  // sound from the console: a copy for each that sends it
  function pcm(b) { if (!b || !b.byteLength || b.byteLength % 4 || b.byteLength > 768000) return; for (const r of run.values()) if (r.up && r.s.sound && r.worker) { const c = b.buffer ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : b.slice(0); r.worker.postMessage({ pcm: c }, [c]); } }
  function close() { if (closing) return; closing = true; for (const k of [...run.keys()]) stop(k); }
  return { control, info, begin, pcm, close };
}
module.exports = { createNdi, findNdi, places };
