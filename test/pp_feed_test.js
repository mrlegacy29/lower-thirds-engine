// ProPresenter tells, instead of being asked (createPPFeed in relay.js, "TOLD, NOT ASKED" in lt.html).
// A real relay, a stand-in ProPresenter that sends its changes as the real one does (GET ...?chunked=true),
// and pages: plain listeners on /events, and lt.html itself. Pinned here:
//   A. a change reaches every page at once, as one whole slide: never the words of one with the number, the
//      group or the presentation of another, in whatever order and however far apart ProPresenter sent them;
//   B. ProPresenter is listened to once, however many pages there are;
//   C. a clear comes with its presentation, so F1 and F2 can be told apart as before;
//   D. an answer cut up anywhere, or with anything between two, is read;
//   E. a ProPresenter that sends no changes, that goes silent, or that is closed and opened again;
//   F. lt.html: asks nothing itself while it is told, asks again when the line is cut, and stops;
//   H. with nothing up, the real one answers 204 and says nothing on the slide's line: that is "no slide", not
//      "ProPresenter has gone", and the first slide after it is told like any other;
//   G. only this computer's own pages can ask for it, only for an http address, only by reading.
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { JSDOM } = require('jsdom');
const relay = require('../relay.js');
const LT = path.join(__dirname, '..', 'lt.html');
let pass = 0, fail = 0; const ok = (n, c, x) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || x === undefined ? '' : '   -> ' + JSON.stringify(x).slice(0, 400))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const until = async (f, ms) => { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > (ms || 3000)) return null; await sleep(5); } };

/* ---- the stand-in ---- */
const P = { slide: '/v1/status/slide', layers: '/v1/status/layers', index: '/v1/presentation/slide_index', deck: '/v1/presentation/active', timers: '/v1/timers/current' };
function presenter(o) {
  const said = (d, l) => { let i = 0; l.presentation.groups.forEach(g => g.slides.forEach(s => { s.text = o && o.words ? d + '  ' + (i++) : ''; })); return l; };
  o = Object.assign({ tells: true, light: 1, heavy: 5 }, o);
  const deck = (u, name) => ({ presentation: { id: { uuid: u, name, index: 0 }, groups: [{ name: 'Verse', slides: [0, 1, 2, 3].map(i => ({ label: 'v' + i })) }, { name: 'Points', slides: [4, 5, 6, 7].map(i => ({ label: 'p' + i })) }], presentation_path: '' } });
  const X = { o, asked: {}, other: [], n: 0, subs: [], v: { slide: { current: { text: 'one 0', uuid: 'a0', notes: '' }, next: { text: 'one 1' } }, layers: { slide: true, media: true, audio: false }, index: { presentation_index: { index: 0, presentation_id: { uuid: 'one' } } }, deck: said('one', deck('one', 'One')), timers: [{ id: { uuid: 't' }, time: '00:05:00', state: 'running' }] } };
  const nil = (v) => !!o.real && v === '';       // as the real one: nothing up is no answer at all
  const write = o.write || ((r, s) => r.write(s + '\r\n\r\n'));
  // k: what changed. It is sent on the open connections; a "quiet" one changes without saying so
  X.tell = (k, v) => { X.v[k] = v; if (!X.mute && !nil(v)) X.subs.filter(s => s.k === k).forEach(s => write(s.r, JSON.stringify(v))); };
  X.go = async (i, d, order, gap) => { d = d || 'one'; const V = { slide: { current: { text: d + ' ' + i, uuid: d + i, notes: '' }, next: { text: d + ' ' + (i + 1) } }, index: { presentation_index: { index: i, presentation_id: { uuid: d } } }, deck: said(d, deck(d, d)), layers: { slide: true, media: true, audio: false } }; for (const k of order || ['slide', 'index']) { X.tell(k, V[k]); if (gap) await sleep(gap); } };
  const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), k = Object.keys(P).find(y => P[y] === u.pathname); r.setHeader('Content-Type', 'application/json'); X.n++;
    if (q.method !== 'GET' || !k) { X.other.push(q.method + ' ' + u.pathname); r.writeHead(404); return r.end('{}'); }
    if (u.searchParams.get('chunked') === 'true' && o.tells) { const s = { k, r }; X.subs.push(s); q.on('close', () => { X.subs = X.subs.filter(y => y !== s); }); return nil(X.v[k]) ? r.flushHeaders() : write(r, JSON.stringify(X.v[k])); }
    X.asked[k] = (X.asked[k] || 0) + 1; setTimeout(() => nil(X.v[k]) ? (r.writeHead(204), r.end()) : r.end(X.v[k] === '' ? '' : JSON.stringify(X.v[k])), k === 'deck' ? o.heavy : o.light); });
  X.up = (port) => new Promise(z => srv.listen(port || 0, '127.0.0.1', () => { X.port = srv.address().port; z(X); }));
  X.down = () => new Promise(z => { X.subs.forEach(s => s.r.destroy()); srv.close(z); srv.closeAllConnections && srv.closeAllConnections(); });
  return X;
}
/* ---- a page, as far as the relay knows ---- */
function page(port, sid, role) {
  const G = { l: [], sid, dv: null }; let buf = '';
  G.q = http.get({ host: '127.0.0.1', port, path: '/events?role=' + (role || 'output') + '&via=browser&sid=' + sid }, (r) => { r.setEncoding('utf8'); r.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n\n')) >= 0) { const s = buf.slice(0, i); buf = buf.slice(i + 2); if (!s.startsWith('data: ')) continue; const m = JSON.parse(s.slice(6)); if (m.type === 'hello') G.hello = true; if (m.type !== 'pp') continue; m.t = Date.now(); if (m.deck) G.deck = m.deck[1]; G.l.push(m); } }); }); G.q.on('error', () => {});
  G.slides = () => G.l.filter(m => m.slide); G.last = () => G.slides().pop();
  G.words = (m) => m && m.slide[1] && m.slide[1].current.text; G.now = () => G.words(G.last());
  G.close = () => G.q.destroy(); return G;
}
const get = (port, p, headers) => new Promise(z => http.get({ host: '127.0.0.1', port, path: p, headers: headers || {} }, (r) => { let b = ''; r.on('data', d => b += d); r.on('end', () => { let j = null; try { j = JSON.parse(b); } catch (e) {} z({ status: r.statusCode, j, b }); }); }).on('error', () => z({ status: 0 })));
const watch = (port, sid, pp, more) => get(port, '/pp/watch?sid=' + sid + '&at=' + encodeURIComponent('http://127.0.0.1:' + pp.port) + '&ms=200' + (more || ''));

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-feed-'));
  const srv = relay.createServer(LT, { mediaDir: path.join(dir, 'bin') }); await new Promise(z => srv.listen(0, '127.0.0.1', z)); const R = srv.address().port;
  const join = async (sid, pp, more) => { const g = page(R, sid); await until(() => g.hello); const w = await watch(R, sid, pp, more); g.w = w; await until(() => g.last() || g.l.length); return g; };

  /* ---- A, B ---- */
  let pp = await presenter().up(); const a = await join('pageaaaa1', pp), b = await join('pagebbbb2', pp);
  ok('A: the slide that is up is there at once, with its presentation', a.now() === 'one 0' && a.deck && a.deck.presentation.id.uuid === 'one' && a.last().index[1].presentation_index.index === 0, a.last());
  ok('A: a second page gets it too', b.now() === 'one 0' && !!b.deck);
  await until(() => pp.subs.length === 4); await sleep(60);
  ok('B: ProPresenter is listened to once for both of them', pp.subs.length === 4, pp.subs.map(s => s.k));
  // (the best of three: a busy computer may stand still for a moment on its own)
  const quick = async (g, l, ms) => { const o = []; for (const i of l) { const t = Date.now(); await pp.go(i); await until(() => g.every(x => x.now() === 'one ' + i), ms); o.push(Math.max(...g.map(x => x.last().t - t))); } return Math.min(...o); };
  let t = Date.now(); { const q = await quick([a, b], [1, 4, 1]); ok('A: a click is on both pages at once', q < 100 && a.now() === 'one 1', q); }
  // every message, from here on, has to be one whole slide
  const whole = (m) => { const w = /^(\w+) (\d+)$/.exec((m.slide[1] && m.slide[1].current.text) || ''), x = m.index[1] && m.index[1].presentation_index; return !w || !x || m.sure === false || (x.presentation_id.uuid === w[1] && x.index === +w[2]); };
  a.l.length = 0;
  await pp.go(2, 'one', ['slide', 'index'], 12); await until(() => a.now() === 'one 2');
  await pp.go(5, 'one', ['index', 'slide'], 12); await until(() => a.now() === 'one 5');
  await pp.go(3, 'one', ['slide', 'index'], 45); await until(() => a.now() === 'one 3');
  await pp.go(6, 'one', ['index', 'slide'], 45); await until(() => a.now() === 'one 6'); await sleep(120);
  ok('A: the words never come with the number of another slide, whichever ProPresenter sent first', a.slides().every(whole) && a.now() === 'one 6', a.slides().filter(m => !whole(m)).map(m => [m.slide, m.index]));
  a.l.length = 0; let dk = a.deck; const seen = []; const onDeck = setInterval(() => { const m = a.last(); if (m && a.deck) seen.push([a.now(), a.deck.presentation.id.uuid]); }, 3);
  await pp.go(1, 'two', ['slide', 'index', 'deck'], 30); await until(() => a.now() === 'two 1'); await sleep(120); clearInterval(onDeck);
  ok('A: a slide of another presentation comes with that presentation', a.now() === 'two 1' && a.deck !== dk && seen.every(([w, d]) => w.split(' ')[0] === d), seen.filter(([w, d]) => w.split(' ')[0] !== d)[0]);
  a.l.length = 0; for (let i = 0; i < 8; i++) { pp.go(i, 'two', ['slide', 'index'], 4); await sleep(18); } await until(() => a.now() === 'two 7');
  ok('A: clicking fast ends on the last one, whole', a.now() === 'two 7' && whole(a.last()), [a.now(), a.last().index]);      // (this presentation has no words in it to go by: the ones on the way can't be told apart)
  { const n0 = pp.n; await sleep(1500); const per = (pp.n - n0) / 1.5; ok('B: and it is asked only a few questions a second, whatever number of pages', per < 9, per); }

  { const x = await presenter({ words: true }).up(), y = await join('pageffff7', x); await until(() => x.subs.length === 4); await sleep(60); y.l.length = 0; const l = [];
    for (const i of [3, 4, 2, 7]) { t = Date.now(); x.go(i, 'one', ['slide', 'index'], 60); await until(() => y.now() === 'one ' + i); l.push(y.last().t - t); await sleep(90); }
    ok('A: words that are in the presentation go out without waiting for their number, with the right one', y.slides().every(whole) && l.slice().sort((p, q) => p - q)[1] < 50, [l, y.slides().map(m => [y.words(m), m.index[1].presentation_index.index])]);
    y.l.length = 0; for (let i = 0; i < 8; i++) { x.go(i, 'one', ['slide', 'index'], 30); await sleep(12); } await until(() => y.now() === 'one 7'); await sleep(80); ok('A: also when the numbers lag behind fast clicks', y.now() === 'one 7' && y.slides().every(whole), y.slides().map(m => [y.words(m), m.index[1].presentation_index.index]));
    y.close(); await x.down(); }

  /* ---- C ---- */
  a.l.length = 0; t = Date.now(); pp.tell('layers', { slide: false, media: true, audio: false }); pp.tell('deck', { presentation: null });
  await until(() => a.last() && a.last().layers[1].slide === false);
  ok('C: a clear is there at once, with the empty presentation', a.last() && a.last().t - t < 400 && a.deck.presentation === null, [a.last() && a.last().t - t, a.deck]);
  pp.v.deck = { presentation: { id: { uuid: 'one' }, groups: [] } }; pp.tell('deck', pp.v.deck); pp.go(2, 'one', ['layers', 'slide', 'index'], 6); await until(() => a.now() === 'one 2');
  { const l = a.slides(), i = l.findIndex(m => m.layers[1].slide === true); ok('C: a slide after a clear comes with its own words, not with those from before the clear', i >= 0 && a.words(l[i]) === 'one 2', l.map(m => [m.layers[1].slide, a.words(m)])); }
  a.l.length = 0; pp.v.deck = { presentation: null }; pp.tell('layers', { slide: false, media: false, audio: false }); await until(() => a.last() && a.last().layers[1].slide === false);
  ok('C: a presentation that says nothing about it is asked, before the clear goes out', a.last() && a.deck.presentation === null, a.deck);

  /* ---- timers ---- */
  const c = await join('pagecccc3', pp, '&timers=1'); await until(() => c.l.some(m => m.timers)); a.l.length = 0; c.l.length = 0; pp.tell('timers', [{ id: { uuid: 't' }, time: '00:04:59', state: 'running' }]); await until(() => c.l.some(m => m.timers));
  ok('a ProPresenter timer goes to the page that shows one, and only there', c.l.some(m => m.timers && m.timers[1][0].time === '00:04:59') && !a.l.some(m => m.timers));

  /* ---- E: silent, closed, back ---- */
  await pp.go(0); pp.tell('layers', { slide: true, media: true, audio: false }); await until(() => a.now() === 'one 0'); pp.mute = true; t = Date.now(); await pp.go(4); await until(() => a.now() === 'one 4', 4000);
  ok('E: a change ProPresenter did not send is found by asking', a.now() === 'one 4' && a.last().t - t < 1900, a.last().t - t);
  a.l = a.l.slice(-1); await until(() => a.l.some(m => m.beat && m.push === false), 6000);
  { const q = await quick([a], [5, 6, 5], 4000); ok('E: and from then on it is asked at the rate of the setting', a.now() === 'one 5' && q < 450, q); }
  pp.mute = false; a.l.length = 0; const at = pp.port; await pp.down(); await until(() => a.l.some(m => m.down), 5000);
  ok('E: closed: the pages hear it, with what was tried', a.l.some(m => m.down && m.down.tried.length && m.down.tried[0].code === 'ECONNREFUSED'), a.l.slice(-1));
  pp = await presenter().up(at); a.l.length = 0; await until(() => a.now() === 'one 0', 5000); ok('E: opened again: the slide is back', a.now() === 'one 0' && a.l.every(m => m.down || m.beat || m.slide), a.l.slice(-1));
  await until(() => pp.subs.length >= 4, 4000); await sleep(80); t = Date.now(); await pp.go(3); await until(() => a.now() === 'one 3'); ok('E: and told at once again', a.last().t - t < 120, a.last().t - t);
  a.l.length = 0; pp.v.slide = ''; pp.subs.filter(s => s.k === 'slide').forEach(s => s.r.write('null\r\n\r\n')); await until(() => a.slides().filter(m => m.slide[1] === null).length >= 3, 3000);
  ok('E: "no slide" while the slide layer is on is said more than once (it is believed the third time)', a.slides().filter(m => m.slide[1] === null).length >= 3, a.slides().length);
  [a, b, c].forEach(g => g.close()); await pp.down();

  // no changes sent at all: an older ProPresenter
  pp = await presenter({ tells: false, light: 6, heavy: 30 }).up(); const d = await join('pagedddd4', pp); const ds = [];
  for (let i = 1; i < 7; i++) { t = Date.now(); await pp.go(i, 'one', ['slide', 'index'], 9); await until(() => d.now() === 'one ' + i, 2000); ds.push(d.last().t - t); await sleep(30 + i * 23); }
  ok('E: one that sends no changes is asked: every slide, soon, and whole', d.now() === 'one 6' && Math.max(...ds) < 600 && d.slides().every(whole), ds); ok('E: and says so', d.last().push === false); d.close(); await pp.down();

  /* ---- H: nothing up, as the real one says it ---- */
  { const x = await presenter({ real: true }).up(), off = { slide: false, media: false, audio: false }; x.v.slide = ''; x.v.index = { presentation_index: null }; x.v.deck = { presentation: null }; x.v.layers = off;
    const h = await join('pagehhhh8', x); await until(() => h.l.some(m => m.beat), 4000);
    ok('H: nothing is up yet: ProPresenter is there, with no slide', !h.l.some(m => m.down) && h.last() && h.last().slide[0] === 200 && h.last().slide[1] === null, h.l.slice(0, 3));
    ok('H: and it is known to send its changes', h.l.filter(m => m.beat).pop().push === true, h.l.filter(m => m.beat));
    t = Date.now(); await x.go(1, 'one', ['deck', 'layers', 'index', 'slide'], 3); await until(() => h.now() === 'one 1'); ok('H: the first slide is there at once, whole', h.last().t - t < 150 && whole(h.last()) && h.deck.presentation.id.uuid === 'one', [h.last().t - t, h.last().index]);
    for (const i of [2, 3]) { h.l.length = 0; x.v.slide = ''; x.v.index = { presentation_index: null }; x.v.deck = { presentation: null }; t = Date.now(); x.tell('layers', off); x.tell('index', x.v.index); x.tell('deck', x.v.deck); await until(() => h.last() && h.last().layers[1].slide === false); const took = h.last() ? h.last().t - t : -1;
      await until(() => h.last() && h.last().slide[1] === null, 3000); await sleep(1300); const beats = h.l.filter(m => m.beat);
      ok('H: a clear (' + (i - 1) + '): down at once, and ProPresenter has not gone', took >= 0 && took < 400 && !h.l.some(m => m.down) && h.last().slide[1] === null && h.last().layers[1].slide === false, [took, h.l.filter(m => m.down).length]);
      await until(() => h.l.some(m => m.beat), 2500); ok('H: ...it goes on being told', h.l.filter(m => m.beat).every(m => m.push === true), beats);
      t = Date.now(); await x.go(i, 'one', ['deck', 'layers', 'index', 'slide'], 3); await until(() => h.now() === 'one ' + i); ok('H: ...and the next slide is there at once', h.last().t - t < 150 && whole(h.last()), h.last().t - t); }
    h.close(); await x.down(); }

  /* ---- D: cut up ---- */
  const ways = { 'in pieces of seven bytes': (r, s) => { const x = Buffer.from(s + '\r\n\r\n'); for (let i = 0; i < x.length; i += 7) r.write(x.subarray(i, i + 7)); }, 'with nothing between two': (r, s) => r.write(s), 'spread over lines': (r, s) => r.write(JSON.stringify(JSON.parse(s), null, 2) + '\n\n'), 'as events': (r, s) => r.write('data: ' + s + '\n\n') };
  for (const n in ways) { const x = await presenter({ write: ways[n] }).up(), g = await join('pagee' + Object.keys(ways).indexOf(n) + 'xyz', x); await until(() => x.subs.length === 4); await sleep(60);
    x.v.slide = null; const words = 'one 1', odd = { current: { text: words, uuid: 'q', notes: 'a "quoted" {brace} \\ and \u00e9\u2019\ud83d\ude4f ]' }, next: { text: '' } }; t = Date.now(); x.tell('slide', odd); x.tell('index', { presentation_index: { index: 1, presentation_id: { uuid: 'one' } } }); await until(() => g.now() === words);
    ok('D: read ' + n, g.now() === words && g.last().slide[1].current.notes === odd.current.notes && g.last().t - t < 150, g.last() && [g.last().slide, g.last().t - t]); g.close(); await x.down(); }

  /* ---- G ---- */
  pp = await presenter().up(); const g = await join('pagegggg5', pp);
  ok('G: another site is turned away', (await get(R, '/pp/watch?sid=pagegggg5&at=' + encodeURIComponent('http://127.0.0.1:' + pp.port), { Origin: 'https://evil.example' })).status === 403);
  ok('G: only http, only a page that is listening', (await get(R, '/pp/watch?sid=pagegggg5&at=' + encodeURIComponent('file:///etc/passwd'))).j.ok === false && (await get(R, '/pp/watch?sid=nobody99&at=' + encodeURIComponent('http://127.0.0.1:' + pp.port))).j.later === true);
  ok('G: nothing but reading, nothing but the five', pp.other.length === 0, pp.other);
  // a page that takes another address says "not that one" and "this one" at the same moment, and the first may come in last
  const w1 = (n, at) => get(R, '/pp/watch?sid=pagegggg5&n=' + n + (at ? '&at=' + encodeURIComponent('http://127.0.0.1:' + pp.port) + '&ms=200' : '')); await w1(12, true); await w1(11); await pp.go(2); await until(() => g.now() === 'one 2');
  ok('G: what a page asked last counts, whatever comes in last', g.now() === 'one 2'); await w1(13); await pp.go(3); await sleep(150); ok('G: ...and it can stop', g.now() === 'one 2'); g.close(); await pp.down();

  /* ---- F: the page itself ---- */
  pp = await presenter().up(); let t9 = Date.now(); const asked = []; let cut = null, down = false, slow = false, drop = 0; const errors = [];
  const dom = new JSDOM(fs.readFileSync(LT, 'utf8'), { url: 'http://localhost:' + R + '/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
    w.LT_PP_HOME = null;       // never the ProPresenter that may be running on this computer
    w.ResizeObserver = class { observe() {} disconnect() {} }; w.confirm = () => true; w.alert = () => {}; w.requestAnimationFrame = (f) => setTimeout(f, 0); w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
    w.EventSource = class { constructor(u) { this.readyState = 0; const go = () => { if (this.shut) return; if (down) { this.onerror && this.onerror(); return setTimeout(go, 100); } let buf = ''; const p = new URL(u, 'http://127.0.0.1:' + R); this.q = http.get({ host: '127.0.0.1', port: R, path: p.pathname + p.search }, (r) => { r.setEncoding('utf8'); this.readyState = 1; this.onopen && this.onopen(); r.on('data', (x) => { buf += x; let i; while ((i = buf.indexOf('\n\n')) >= 0) { const s = buf.slice(0, i); buf = buf.slice(i + 2); if (s.startsWith('data: ') && this.onmessage) this.onmessage({ data: s.slice(6) }); } }); }); const over = () => { if (this.q) { this.q = null; this.onerror && this.onerror(); setTimeout(go, 100); } }; this.q.on('error', over); this.q.on('close', over); }; cut = () => this.q && this.q.destroy(); setTimeout(go, 1); } close() { this.shut = true; if (this.q) this.q.destroy(); } };
    w.fetch = (u, o) => { u = String(u); const to = /[?&](?:target|at)=([^&]+)/.exec(u); if (to && new URL(decodeURIComponent(to[1])).host !== '127.0.0.1:' + pp.port) return Promise.reject(new Error('not the stand-in')); if (/\/pp\/watch/.test(u)) { if (to && drop) { drop--; return Promise.reject(new Error('lost')); } if (!to && slow) return sleep(80).then(() => fetch(new URL(u, 'http://127.0.0.1:' + R))); } if (/\/pp\?target=/.test(u)) asked.push([Date.now() - t9, decodeURIComponent(u.split('target=')[1]).replace(/^http:\/\/[^/]+/, '')]); if (!/\/pp[?/]/.test(u)) return Promise.resolve({ ok: true, status: 200, headers: { get: () => null }, json: () => Promise.resolve({}), text: () => Promise.resolve('{}') }); return fetch(new URL(u, 'http://127.0.0.1:' + R).href.replace('localhost', '127.0.0.1'), { cache: 'no-store' }); };
    w.console.error = (...x) => errors.push(x.join(' ')); w.onerror = (m) => errors.push(String(m)); } });
  const W = dom.window; await sleep(700); const got = [], hows = []; let lost = 0; W.got = got;
  const me = W.eval('createPP')({ onUpdate: (text, active, all, s) => got.push({ t: Date.now(), text, active, all, group: s.group, label: s.label, pres: s.presPopulated, sure: s.allOffSure }), onReach: (y) => { if (!y) lost++; }, onFeed: (h) => hows.push(h), onDeck() {}, onNow() {} });
  me.connect('127.0.0.1', pp.port, 200); await until(() => hows.length && hows[hows.length - 1] && got.length, 4000); await until(() => pp.subs.length >= 4); await sleep(150);
  ok('F: the page shows the slide that is up', got.length && got[got.length - 1].text === 'one 0' && got[got.length - 1].group === 'Verse', got.slice(-1));
  asked.length = 0; got.length = 0; t = Date.now(); await pp.go(5); await until(() => got.length); const g1 = got[got.length - 1];
  ok('F: a click is there at once, in its group and under its label', g1 && g1.text === 'one 5' && g1.group === 'Points' && g1.label === 'p5' && g1.t - t < 300 && got.length === 1, got);
  for (const i of [1, 6, 2, 7]) { await pp.go(i, 'one', i % 2 ? ['slide', 'index'] : ['index', 'slide'], 15); await sleep(70); }
  ok('F: never in the group of the slide before', got.every(x => { const n = +x.text.split(' ')[1]; return x.group === (n < 4 ? 'Verse' : 'Points'); }) && got.length === 5, got);
  await sleep(500); const own = asked.filter(x => /status\/|slide_index|presentation\/active/.test(x[1])); ok('F: the page asks nothing about the slide itself', own.length === 0, own.slice(0, 5));
  ok('F: the lists of labels and groups go on being read', asked.some(x => /focused|groups|playlist/.test(x[1])), asked.slice(0, 5));
  got.length = 0; pp.tell('layers', { slide: false, media: false, audio: false }); pp.tell('deck', { presentation: null }); await until(() => got.length);
  ok('F: Clear All in ProPresenter: down at once, and known for what it is', got.length && got[got.length - 1].text === '' && got[got.length - 1].all === true && got[got.length - 1].sure === true, got);
  await pp.go(2, 'one', ['deck', 'layers', 'slide', 'index'], 4); await until(() => got.some(x => x.text === 'one 2')); got.length = 0; asked.length = 0; down = true; cut(); await sleep(60); pp.mute = true; pp.go(3); await until(() => got.length, 2500);
  ok('F: the line is cut: the page asks by itself again', got.length && got[got.length - 1].text === 'one 3' && asked.length > 3, [got, asked.length]);
  pp.mute = false; down = false; await until(() => hows[hows.length - 1], 4000); await sleep(300); asked.length = 0; got.length = 0; t = Date.now(); await pp.go(6); await until(() => got.length); await sleep(300);
  ok('F: the line is back: told again, and it stops asking', got.length === 1 && got[0].text === 'one 6' && !asked.some(x => /status\//.test(x[1])), [got, asked.slice(0, 3)]);
  pp.o.real = true; lost = 0; got.length = 0; pp.v.slide = ''; pp.v.index = { presentation_index: null }; pp.tell('layers', { slide: false, media: false, audio: false }); pp.tell('index', pp.v.index); pp.tell('deck', { presentation: null }); await until(() => got.length); await sleep(1600);
  ok('F: cleared, and nothing left up: empty, and never "no response"', got.length && got[got.length - 1].text === '' && lost === 0, [got, lost]);
  await pp.go(1, 'one', ['deck', 'layers', 'index', 'slide'], 3); await until(() => got.some(x => x.text === 'one 1')); ok('F: the slide after it', got[got.length - 1].text === 'one 1' && got[got.length - 1].group === 'Verse' && lost === 0, [got.slice(-1), lost]); pp.o.real = false;
  slow = true; me.stop(); me.connect('127.0.0.1', pp.port, 200); await until(() => hows[hows.length - 1], 3000); await sleep(250); got.length = 0; asked.length = 0; await pp.go(4); await until(() => got.length); await sleep(300);
  ok('F: another address, or the same again: told at once, also when "stop" comes in after "start"', got.some(x => x.text === 'one 4') && !asked.some(x => /status\//.test(x[1])), [got, asked.slice(0, 3)]); slow = false;
  drop = 1; me.connect('127.0.0.1', pp.port, 200); await until(() => asked.some(x => /status\//.test(x[1])), 2000); const alone = !hows[hows.length - 1]; await until(() => hows[hows.length - 1], 7000); await sleep(250); asked.length = 0; await sleep(500);
  ok('F: a question that got lost is asked again: it asks by itself for a few seconds, then it is told', alone && !!hows[hows.length - 1] && !asked.some(x => /status\//.test(x[1])), [alone, hows.slice(-2), asked.slice(0, 3)]);
  me.stop(); t9 = Date.now(); await sleep(60); got.length = 0; asked.length = 0; await pp.go(1); await sleep(350); ok('F: stopped is stopped', got.length === 0 && asked.length === 0, [got, asked]);
  ok('no errors in the page', errors.length === 0, errors.slice(0, 3));
  W.close(); await pp.down(); srv.close(); srv.closeAllConnections && srv.closeAllConnections(); fs.rmSync(dir, { recursive: true, force: true });
  console.log('PP-FEED RESULT  pass=' + pass + '  fail=' + fail); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('**FAIL**  threw: ' + (e && e.stack)); console.log('PP-FEED RESULT  pass=' + pass + '  fail=' + (fail + 1)); process.exit(1); });
