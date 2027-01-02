// When each picture goes out as NDI (work() in cast.js), on a clock of our own: the same answer on a busy computer. No NDI, no window, no network.
// A film has fewer pictures a second than go out. Each new one has to go on time, and the repeats in between may not hold it up.
const path = require('path'), file = process.env.LT_CAST || path.join(__dirname, '..', 'cast.js'), { work } = require(file);
let pass = 0, fail = 0; const ok = (n, c, x) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || x === undefined ? '' : '   -> ' + JSON.stringify(x))); c ? pass++ : fail++; };

// fps: what goes out. film: how many new ones a second come (0: it stands still). shake: how many ms early or late they come
function run(fps, film, shake, secs) {
  const W = 4, H = 4, buf = new SharedArrayBuffer(W * H * 4 * 3), meta = new SharedArrayBuffer(8), m = new Int32Array(meta); m[0] = -1; let now = 1000, timers = [], hear = null, no = -1; const out = [], came = [];
  const N = { load: () => true, open: () => 1, state: () => [1, 0], video: () => out.push([now, no]), audio() {}, close() {} }, port = { postMessage() {}, on(_k, f) { hear = f; } };
  const req = (n) => n === 'worker_threads' ? { workerData: { w: W, h: H, buf, meta, fps, rate: 48000, lag: .08, delay: 0, ndi: { node: 'N', lib: 'L', name: 'T', clear: false, sound: false } }, parentPort: port } : n === 'N' ? N : require(n);
  new Function('require', 'process', 'setInterval', 'clearInterval', '(' + work.toString() + ')()')(req, { hrtime: { bigint: () => BigInt(Math.round(now * 1e6)) } }, (f, ms) => { const t = { f, ms, at: now + ms }; timers.push(t); return t; }, (t) => { timers = timers.filter(x => x !== t); });
  const put = () => { no++; m[0] = no % 3; came.push(now); hear({ pic: 1 }); }; let k = 0, r = 7; const next = () => { r = (r * 16807) % 2147483647; return 1003 + k++ * 1000 / film + (r / 2147483647 * 2 - 1) * shake; }; let at = film ? next() : 1003;
  for (const end = now + (secs || 4) * 1000; now < end; now += .5) { if (now >= at) { put(); at = film ? next() : 1e9; } for (const t of timers.slice()) if (now >= t.at) { t.at = now + t.ms; t.f(); } }
  const o = out.filter(x => x[0] > 1500), gaps = o.slice(1).map((x, i) => x[0] - o[i][0]), first = new Map(); out.forEach(x => { if (!first.has(x[1])) first.set(x[1], x[0]); }); const late = came.map((t, i) => first.has(i) ? first.get(i) - t : 999).slice(20, -3);
  return { rate: Math.round(gaps.length / (o[o.length - 1][0] - o[0][0]) * 10000) / 10, gap: Math.max(...gaps), late: Math.max(0, ...late), often: late.filter(x => x > 3).length / Math.max(1, late.length), lost: late.filter(x => x > 900).length };
}

{ const r = run(60, 30, 0); ok('A film of 30 a second, out at 60: an even 60, each one twice', r.rate > 58 && r.rate < 62 && r.gap <= 20, r); ok('...no new one waits', r.late <= 1 && !r.lost, r); }
{ const r = run(60, 30, 4); ok('...as they really come, up to 4 ms early or late: the same', r.rate > 57 && r.rate < 63 && r.gap <= 34 && r.often < .05 && !r.lost, r); }
for (const f of [24, 25]) { const r = run(60, f, 3); ok('A film of ' + f + ': none waits, and there is never long between two', r.often < .05 && r.gap <= 30 && !r.lost && r.rate > 40, r); }
{ const r = run(60, 60, 3); ok('60 a second: each goes once, as it comes', r.rate > 57 && r.rate < 62 && !r.lost && r.often < .05, r); }
{ const r = run(60, 50, 3); ok('50 a second, out at 60: none waits, none is lost', r.often < .05 && !r.lost && r.gap <= 30, r); }
{ const r = run(30, 30, 3); ok('30 out, 30 a second: each once', r.rate > 28 && r.rate < 32 && !r.lost && r.often < .05, r); }
{ const r = run(50, 25, 3); ok('25 a second, out at 50: an even 50', r.rate > 47 && r.rate < 53 && r.often < .05 && !r.lost, r); }
{ const r = run(60, 0, 0); ok('What stands still goes on, 60 a second', r.rate > 57 && r.rate < 62, r); }
console.log('NDI PACE RESULT  pass=' + pass + '  fail=' + fail); process.exit(fail ? 1 : 0);
