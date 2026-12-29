/* What every suite runs in (run-all.js starts each with "node -r ./test/_lab.js"). A suite needs to know
   nothing of it, and gives the same answers without it on a computer with nothing else to do.

   1. THE CLOCK. A suite says "wait 600 ms, then look". On a computer that is busy with other things the
   app needs 4 seconds for what fits in 0.6, and the look came too early: nothing was wrong, and the
   suite failed. Here a suite and the app it opens share one clock, and that clock stands still while
   there is work to do. It moves on only when nothing is left to do but wait. A busy computer makes a
   suite slower, never wrong; and since waiting is all that happens then, it goes by faster than real time.
   While another program or a helper thread works for the suite (ffmpeg, Electron, a shell script) it runs
   at real speed, for those know no other. test/lab_test.js holds it to all of this.

   2. THE PAGE. Opening lt.html in jsdom reads its 2.5 MB of script letter by letter and compiles it, each
   time, and a suite opens it up to forty times. Here the script is read and compiled once per suite and
   run anew in every window, which is what a browser's own cache does. The same for its styles.

   LT_LAB=off: neither (a suite as plain Node runs it). LT_CLOCK=off: only the page (run-all.js says so for
   suites that record picture and sound in real time). LT_SPEED=1: waits last as long as they say. */
'use strict';
if (process.env.LT_LAB !== 'off' && !globalThis.__ltLab) {
  globalThis.__ltLab = true;
  const Module = require('module'), vm = require('vm'), net = require('net'), run = vm.runInContext;

  /* ------------------------------------------------------------------ the clock */
  if (process.env.LT_CLOCK !== 'off' && require('worker_threads').isMainThread) {   // (a helper thread works in real time)
  const R = { setTimeout, clearTimeout, clearInterval, setImmediate, clearImmediate, Date, now: performance.now.bind(performance) };
  const SPEED = Math.max(1, Number(process.env.LT_SPEED) || 5), STEP = 5, CHILD_STEP = 25, STUCK = 250;
  const EPOCH = R.Date.now(), PERF = R.now(), HR = process.hrtime.bigint();
  let V = 0, last = R.now(), stuck = 0, seq = 0, refs = 0, armed = null, asked = 0, left = 0, kids = 0, inTurn = false, idle0 = 0;
  const SAY = process.env.LT_LAB_SAY === '1' ? { turns: 0, idle: 0, others: 0, wait: 0, by: {} } : null;   // LT_LAB_SAY=1: how the clock went, at the end
  const q = [], ids = new Map();
  // a loop that waits for Date.now() to move on would wait for ever: after a while of asking and nothing else it does
  const at = () => { settle(); if (++asked > 20000) V += .01; return V; };
  const now = () => Math.floor(EPOCH + at());

  // kids: the programs and helper threads at work. All of the time spent waiting for them counts, and none of it is
  // lost when the suite itself has no wait of its own running.
  const node = performance.nodeTiming, mark = (r) => { last = r; if (kids) idle0 = node.idleTime; };
  const credit = (r) => { return Math.min(r - last, node.idleTime - idle0 + CHILD_STEP); };
  function settle() { if (!kids || armed || inTurn) return; const r = R.now(); V += credit(r); mark(r); }
  function kid(k) {
    settle(); if (++kids === 1) mark(R.now()); let on = true; const emit = k.emit;
    k.emit = function (n) { if (on && (n === 'exit' || n === 'error' || n === 'close')) { on = false; settle(); if (armed && !armed.now) { const r = R.now(); left += credit(r); mark(r); arm(); } kids--; } return emit.apply(this, arguments); };
  }
  { const C = require('child_process').ChildProcess.prototype, spawn = C.spawn; C.spawn = function () { const r = spawn.apply(this, arguments); if (this.pid !== undefined) kid(this); return r; };
    const T = require('worker_threads'); T.Worker = class Worker extends T.Worker { constructor(...a) { super(...a); kid(this); } }; }

  class Timer {
    constructor(fn, args, ms, every) { this.fn = fn; this.args = args; this.ms = ms >= 1 && ms <= 2147483647 ? Math.trunc(ms) : 1; this.every = every; this.id = ++seq; this.on = false; this.r = true; add(this); }
    ref() { if (!this.r) { this.r = true; if (this.on) { refs++; hold(); } } return this; }
    unref() { if (this.r) { this.r = false; if (this.on) { refs--; hold(); } } return this; }
    hasRef() { return this.r; }
    refresh() { drop(this); add(this); return this; }
    close() { drop(this); return this; }
    [Symbol.toPrimitive]() { ids.set(this.id, this); return this.id; }
    [Symbol.dispose || Symbol('dispose')]() { drop(this); }
  }
  function add(t) {
    settle(); t.due = V + t.ms; t.n = ++seq; t.on = true; if (t.r) refs++;
    let a = 0, b = q.length; while (a < b) { const m = (a + b) >> 1; if (q[m].due <= t.due) a = m + 1; else b = m; }
    q.splice(a, 0, t); arm(); hold();
  }
  function drop(t) { if (!t.on) return; t.on = false; if (t.r) refs--; const i = q.indexOf(t); if (i >= 0) q.splice(i, 1); hold(); }
  // the one real timer behind them all: it keeps Node alive as long as one of them would
  function hold() { if (armed && !armed.spin) { if (refs > 0) armed.h.ref(); else armed.h.unref(); } }
  // The shortest wait Windows gives is 15 ms, not 1: there the clock would crawl. It goes round the loop
  // instead until a millisecond is over, which also hears at once of a file or a message that has come.
  const SPIN = process.platform === 'win32' || process.env.LT_LAB_SPIN === '1';
  function rest() { armed = { now: false, h: R.setTimeout(turn, 1) }; hold(); }
  function spin() { if (!armed || !armed.spin) return; if (R.now() - last >= 1) return turn(); if (refs <= 0) return rest(); armed.h = R.setImmediate(spin); }
  function arm() {
    const due = q.length && (q[0].due <= V || left > .01);
    if (armed) { if (!due || armed.now) return; if (armed.spin) R.clearImmediate(armed.h); else R.clearTimeout(armed.h); armed = null; } else mark(R.now());
    if (!q.length) return;
    if (due) { armed = { now: true, h: R.setImmediate(turn) }; hold(); }
    else if (SPIN && refs > 0 && !kids) armed = { now: false, spin: true, h: R.setImmediate(spin) };
    else rest();
  }
  const WAITS = /^(FSReq|GetAddrInfo|GetNameInfo|\w*ConnectWrap|\w*WriteWrap|\w*ShutdownWrap|CloseReq|FileHandleClose)/;   // (as Node names them)
  function say(d, wait) { const k = kids ? 'others' : wait ? 'wait' : 'idle'; SAY.turns++; SAY[k] += d; if (k === 'wait') for (const n of new Set(process.getActiveResourcesInfo())) if (WAITS.test(n)) SAY.by[n] = (SAY.by[n] || 0) + d; }
  if (SAY) process.on('exit', () => { console.log('LAB took ' + Math.round(R.now() - PERF) + ' ms, the clock went ' + Math.round(V) + ' ms ' + JSON.stringify(SAY, (k, v) => typeof v === 'number' ? Math.round(v) : v)); });
  function pass(d) {                                   // d ms went by with nothing to do: how far the clock moves
    const wait = !kids && process.getActiveResourcesInfo().some(k => WAITS.test(k)); if (SAY) say(d, wait);
    if (wait) { stuck += d; return stuck < STUCK ? 0 : Math.min(d, STEP); }   // the disk or the network has something for us (one that never answers must not stop the clock)
    stuck = 0; return Math.min(d * SPEED, STEP);
  }
  function turn() {
    armed = null; asked = 0; const r = R.now(), d = r - last; if (kids) { if (SAY) say(d); left += credit(r); stuck = 0; } mark(r);
    const t = q[0]; if (!t) { V += left; left = 0; }
    if (t && t.due > V) {
      if (left > .01) { const go = Math.min(V + left, t.due); left -= go - V; V = go; }   // (at real speed no part of a wait gets lost)
      else if (!kids) V = Math.min(V + pass(d), t.due);
    }
    if (t && t.due <= V) {
      q.shift(); t.on = false; if (t.r) refs--; inTurn = true;
      try { t.fn.apply(t, t.args); } finally { inTurn = false; if (t.every && !t.on && !t.dead) add(t); arm(); }
    } else arm();
  }

  const make = (every) => function (fn, ms, ...args) { if (typeof fn !== 'function') { const e = new TypeError('The "callback" argument must be of type function. Received ' + fn); e.code = 'ERR_INVALID_ARG_TYPE'; throw e; } return new Timer(fn, args, ms, every); };
  const clear = (t) => { if (t instanceof Timer) { t.dead = true; drop(t); } else if (typeof t === 'number' || typeof t === 'string') { const x = ids.get(Number(t)); if (x) { x.dead = true; drop(x); ids.delete(Number(t)); } } else if (t) R.clearTimeout(t); };
  globalThis.setTimeout = make(false); globalThis.setInterval = make(true); globalThis.clearTimeout = clear; globalThis.clearInterval = clear;
  Object.defineProperty(globalThis.setTimeout, require('util').promisify.custom, { value: (ms, v) => new Promise(r => globalThis.setTimeout(() => r(v), ms)) });
  Object.defineProperty(performance, 'now', { configurable: true, writable: true, value: () => PERF + at() });
  const hr = (p) => { const n = HR + BigInt(Math.round(at() * 1e6)), s = [Number(n / 1000000000n), Number(n % 1000000000n)]; if (!p) return s; let a = s[0] - p[0], b = s[1] - p[1]; if (b < 0) { a--; b += 1e9; } return [a, b]; };
  hr.bigint = () => HR + BigInt(Math.round(at() * 1e6)); process.hrtime = hr;
  AbortSignal.timeout = (ms) => { const c = new AbortController(); globalThis.setTimeout(() => c.abort(new DOMException('The operation was aborted due to timeout', 'TimeoutError')), ms).unref(); return c.signal; };
  // the time a connection is given
  { const set = net.Socket.prototype.setTimeout; let K = null;
    net.Socket.prototype.setTimeout = function (ms, cb) {
      const old = K && this[K]; if (old instanceof Timer) { drop(old); this[K] = null; }
      const r = set.call(this, ms, cb); if (!K) K = Object.getOwnPropertySymbols(this).find(s => s.description === 'timeout') || null;
      if (K && ms > 0 && this[K] && !(this[K] instanceof Timer)) { R.clearTimeout(this[K]); this[K] = globalThis.setTimeout(() => { if (!this.destroyed) this._onTimeout(); }, ms).unref(); }
      return r; }; }
  const dated = '(function (now) { const R = Date; function Date_(...a) { if (!new.target) return new R(now()).toString(); return Reflect.construct(R, a.length ? a : [now()], new.target === Date_ ? R : new.target); }' +
    ' Object.defineProperty(Date_, "name", { value: "Date" }); Object.defineProperty(Date_, "length", { value: 7 }); Object.setPrototypeOf(Date_, R); Date_.prototype = R.prototype; Date_.now = now; Object.defineProperty(R.prototype, "constructor", { value: Date_, writable: true, configurable: true }); return Date_; })';
  globalThis.Date = vm.runInThisContext(dated)(now);
  const createContext = vm.createContext;
  vm.createContext = function (...a) { const c = createContext.apply(this, a); try { const D = run.call(vm, dated, c)(now); Object.defineProperty(c, 'Date', { value: D, writable: true, configurable: true, enumerable: false }); } catch (e) { /* a context that has no Date */ } return c; };
  }

  /* ------------------------------------------------------------------ the page */
  const codes = [], known = new Map(), scripts = new Map();
  const short = (html) => typeof html !== 'string' || html.length < 200000 ? html : html.replace(/(<script>)([\s\S]*?)(<\/script>)/g, (all, a, code, z) => {
    if (code.length < 100000) return all;
    let i = known.get(code); if (i === undefined) { i = codes.push(code.replace(/\r\n?/g, '\n')) - 1; known.set(code, i); }
    return a + '/*lt-code:' + i + '*/' + z; });
  vm.runInContext = function (code, ctx, o) {
    const m = typeof code === 'string' && code.length < 40 && /^\/\*lt-code:(\d+)\*\/$/.exec(code); if (!m) return run.apply(this, arguments);
    const k = m[1] + '|' + (o && o.filename) + '|' + (o && o.lineOffset); let s = scripts.get(k);
    if (!s) scripts.set(k, s = new vm.Script(codes[+m[1]], { filename: o && o.filename, lineOffset: o && o.lineOffset }));
    return s.runInContext(ctx, { displayErrors: false }); };
  const load = Module._load; let todo = 2;
  Module._load = function (req, parent) {
    const x = load.apply(this, arguments); if (!todo || !parent) return x;
    if (/browser[\\/]parser$/.test(req) && x && x.parseIntoDocument && !x.__lt) { const p = x.parseIntoDocument; x.__lt = true; x.parseIntoDocument = (html, doc) => p(short(html), doc); todo--; }
    else if (req === 'css-tree' && /css-parser\.js$/.test(parent.filename || '')) { todo--; const trees = new Map();
      return new Proxy(x, { get: (t, k) => k !== 'parse' ? t[k] : (text, o) => { if (typeof text !== 'string' || text.length < 50000) return t.parse(text, o); let a = trees.get(text); if (!a) trees.set(text, a = t.parse(text, o)); return a; } }); }
    return x; };
}
