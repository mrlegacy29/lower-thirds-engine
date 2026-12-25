// SHOWS, settings of a picture or a video (its place, its look, start and end, sound, markers).
//
// Checked here:
//   - what is kept of them, and nothing else; the clock: in, out, speed, a number of times, for a
//     time, and a loop that melts into itself; where a cropped, turned or zoomed picture sits;
//   - a file's settings hold wherever it is used, a slide's own stand in for them there;
//   - what is on air follows at once, and the play bar counts the part that plays;
//   - markers: their actions run once each time round, never the ones that were jumped over;
//   - after it: take it down, go on to the next slide, start the presentation again;
//   - the sound of a video: heard in front, silent behind, its volume and fades, stopped with it;
//   - the window: every page of it, one undo for one drag, "only this slide", put back;
//   - looks of your own: kept, used, deleted; older versions lose nothing.
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), near = (a, b, by) => Math.abs(a - b) <= (by || 0.6);
const errors = [];
function boot(seed, url, now) {
  const posts = [], es = [];
  const dom = new JSDOM(html, { url: url || 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { es.push(this); setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = (m) => errors.push('alert: ' + m);
      w.fetch = (u, q) => { u = String(u); if (/\/show$/.test(u) && q && q.method === 'POST') posts.push(JSON.parse(q.body));
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(/\/bin$/.test(u) ? { files: [], dir: '/x' } : {}), text: () => Promise.resolve('{}') }); };
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.Element.prototype.scrollIntoView = function () {};
      w.HTMLCanvasElement.prototype.getContext = () => null;
      w.HTMLMediaElement.prototype.play = function () { this._p = true; return Promise.resolve(); }; w.HTMLMediaElement.prototype.pause = function () { this._p = false; }; w.HTMLMediaElement.prototype.load = () => {};
      Object.defineProperty(w.HTMLMediaElement.prototype, 'paused', { configurable: true, get() { return !this._p; } });
      w.console.error = (...a) => errors.push(a.join(' ').slice(0, 300));
      w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message));
      if (now) { const D0 = w.Date.now; w.Date.now = () => D0.call(w.Date) + now; }
      Object.keys(seed).forEach(k => w.localStorage.setItem(k, JSON.stringify(seed[k])));
    } });
  return { W: dom.window, D: dom.window.document, posts, es };
}
const V = '/bin/' + 'a'.repeat(64) + '.mp4', KV = 'a'.repeat(64) + '.mp4', V2 = '/bin/' + 'b'.repeat(64) + '.mp4', PIC = '/bin/' + 'c'.repeat(64) + '.png', KP = 'c'.repeat(64) + '.png', vid = (src, o) => Object.assign({ src, type: 'video', name: 'Clouds' }, o || {});
const DOC = (more) => Object.assign({ v: 1, folders: [],
  pres: [{ id: 'pa', name: 'Grace', kind: 'song', groups: [{ id: 'g1', name: 'Verse 1', slides: [{ id: 'a1', text: 'One', bg: vid(V) }, { id: 'a2', text: 'Two', bg: vid(V2) }, { id: 'a3', text: 'Three', bg: { src: PIC, type: 'image', name: 'Still' } }] }] }],
  playlists: [{ id: 'l1', name: 'Sunday', folder: '', items: [{ id: 'i2', kind: 'pres', ref: 'pa' }, { id: 'i4', kind: 'media', name: 'Welcome', media: vid(V, { fg: true, loop: false }) }] }],
  themes: [], props: [{ id: 'o1', name: 'Logo', text: 'LOGO' }], msgs: [], timers: [], audio: [], macros: [], clears: [],
  screens: [{ id: 'main', show: { lower: true, slides: 'theme', media: true } }] }, more || {});

(async () => {
  let { W, D, posts } = boot({ 'pplt.shows.v1': DOC(), 'pplt.view.v1': 'shows', 'pplt.showsui.v1': { tab: 'library', pres: 'pa', sel: 'a1' } }), T = W.ltShows; await sleep(500);
  const $ = (id) => D.getElementById(id), q = (s) => D.querySelector(s), all = (s) => [...D.querySelectorAll(s)], last = () => posts[posts.length - 1], mt = (k) => T.mt.list().find(x => x.k === k);
  const click = (n) => n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, detail: 1 })), until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < (ms || 4000);) { if (f()) return true; await sleep(10); } return false; };
  const put = (n, v, ev) => { n.value = String(v); n.dispatchEvent(new W.Event(ev || 'change', { bubbles: true })); }, med = (k) => T.doc().med.find(x => x.id === (k || KV)), reset = async (d) => { T.clear('all'); T.set(d || DOC()); await sleep(30); };

  // ---- what is kept
  const N = W.normMx;
  ok('Nothing set, nothing kept', N({}) === null && N({ zoom: 100, bri: 100, rate: 1, x: 50, end: 'hold' }) === null && N(null) === null);
  ok('Only what we know, within its limits', JSON.stringify(N({ zoom: 99999, bri: -5, evil: '<b>', fit: 'nope', rot: 45, rate: 'x' })) === JSON.stringify({ zoom: 800, bri: 0 }), N({ zoom: 99999, bri: -5, evil: '<b>', fit: 'nope', rot: 45, rate: 'x' }));
  ok('An end before its start is left out', !('out' in N({ in: 10, out: 5 })) && N({ in: 5, out: 10 }).out === 10);
  ok('Cutting everything off can\u2019t be', !('r' in N({ l: 60, r: 60 })) && N({ l: 60, r: 20 }).r === 20);
  { const m = N({ marks: [{ t: 9, name: 'B' }, { t: 3, name: 'A', color: 'red', acts: [{ do: 'prop', id: 'o1', on: true }, { nope: 1 }] }] }).marks; ok('Markers in their order, with actions we know', m.length === 2 && m[0].name === 'A' && m[0].color === '#F5B73C' && m[0].acts.length === 1 && m[0].id !== m[1].id, m); }
  ok('A look is its effects only', JSON.stringify(W.normFxs({ id: 'f', name: 'X', fx: { bri: 50, zoom: 200, in: 4 } }).fx) === '{"bri":50}' && W.normFxs({ name: 'X', fx: { zoom: 200 } }) === null);

  // ---- the clock
  const at = (X, c, loop, d) => W.mxAt(N(X), d || 60, c, loop);
  { let a = at({ in: 10, out: 14 }, 1, true); ok('It starts at its start', near(a.t, 11, .01) && a.n === 0, a); a = at({ in: 10, out: 14 }, 5, true); ok('... and comes round at its end', near(a.t, 11, .01) && a.n === 1 && !a.over, a);
    a = at({ in: 10, out: 14 }, 5, false); ok('Once: over at its end', a.over && near(a.t, 14, .05), a); a = at({ lp: 'n', n: 3, in: 10, out: 14 }, 11, true); ok('Three times: the third', !a.over && a.n === 2 && near(a.t, 13, .01), a); a = at({ lp: 'n', n: 3, in: 10, out: 14 }, 12.1, true); ok('... and then over', a.over, a);
    a = at({ lp: 'secs', secs: 6, in: 10, out: 14 }, 5.9, true); ok('For six seconds: still going', !a.over && near(a.t, 11.9, .01), a); ok('... and then over', at({ lp: 'secs', secs: 6, in: 10, out: 14 }, 6.1, true).over);
    a = at({ in: 10, out: 14, soft: 1 }, 3.5, true); ok('Melts into itself: both for a second', a.n === 1 && near(a.t, 10.5, .01) && a.was && near(a.was.t, 13.5, .01) && near(a.was.k, .5, .01), a); ok('... and one of them the rest of the time', !at({ in: 10, out: 14, soft: 1 }, 2, true).was && !at({ in: 10, out: 14, soft: 1 }, 5, true).was);
    ok('An end past the file\u2019s own is the file\u2019s', at({ out: 100 }, 61, false).over && !at({ out: 100 }, 59, false).over); }

  // ---- its place
  const pl = (X, w, h) => { const s = W.mxPlace(Object.assign({ fit: 'cover' }, N(X) || {}), w || 1920, h || 1080, 1920, 1080), n = (v) => parseFloat(v); return { x: n(s.left), y: n(s.top), w: n(s.width), h: n(s.height), s }; };
  { let p = pl({ zoom: 50 }); ok('Half the size sits in the middle', p.w === 960 && p.x === 480 && p.y === 270, p); p = pl({ zoom: 50, x: 0, y: 100 }); ok('... or bottom left', p.x === 0 && p.y === 540, p);
    p = pl({ l: 50 }); ok('The left half cut off: the right half fills the screen', p.w === 3840 && p.x === -1920 && /inset\(0% 0% 0% 50%\)/.test(p.s.clipPath), p); p = pl({ fit: 'contain' }, 1080, 1080); ok('A square fitted inside', p.w === 1080 && p.x === 420, p);
    p = pl({ fit: 'stretch' }, 1080, 1080); ok('Stretched', p.w === 1920 && p.h === 1080, p); p = pl({ fit: 'center' }, 640, 360); ok('Its own size', p.w === 640 && p.x === 640, p); p = pl({ rot: 90, fit: 'contain' }); ok('Turned, it fits by its other side', near(p.h, 607.5, .1) && near(p.w, 1080, .1) && /rotate\(90deg\)/.test(p.s.transform), p); ok('Flipped', /scale\(-1,1\)/.test(pl({ fh: true }).s.transform)); }

  // ---- effects
  ok('No effects, no filter', W.mxFilter(null) === 'none' && W.mxFilter({ zoom: 50 }) === 'none'); ok('Brightness and blur', W.mxFilter({ bri: 50, blur: 8 }) === 'brightness(0.5) blur(8px)', W.mxFilter({ bri: 50, blur: 8 }));
  { const a = W.mxFilter({ two: 100 }), b = W.mxFilter({ two: 100 }), c = W.mxFilter({ two: 50 }); ok('Two-tone draws a filter of ours, one for each setting', /^url\(#ltmx\d+\)$/.test(a) && a === b && a !== c && !!D.getElementById(a.slice(5, -1)), [a, b, c]); }

  // ---- a file's settings, wherever it is
  T.go('pa', 0); T.mt.len(V, 60); await sleep(20); ok('Without settings it is as before', !last().bg.mx && last().bg.loop !== false, last().bg);
  T.medKeep(KV, { in: 10, out: 14, bri: 60 }); await sleep(150); ok('On air at once, still where it was', last().bg.mx && last().bg.mx.in === 10 && last().bg.mx.bri === 60 && last().bg.at > 0, last().bg);
  ok('The play bar counts the part that plays', near(mt('bg').dur, 4, .01) && mt('bg').t < 4, mt('bg'));
  T.mt.seek('bg', 3); ok('Moved within that part', near(mt('bg').t, 3) && near((Date.now() - last().bg.pl.at) / 1000, 3), last().bg.pl); T.mt.hold('bg'); ok('Paused there', last().bg.pl.state === 'pause' && near(last().bg.pl.pos, 3), last().bg.pl); T.mt.hold('bg'); ok('... and on from there', near(mt('bg').t, 3) && mt('bg').on);
  T.go('pa', 2); T.go('pa', 0); ok('Put up again, the same settings', last().bg.mx.in === 10); { const d = JSON.parse(JSON.stringify(T.doc())); d.pres[0].groups[0].slides[0].bg.mx = { bri: 20 }; T.set(d); } T.clear('all'); T.go('pa', 0); ok('A slide\u2019s own stand in for all of them', last().bg.mx.bri === 20 && !last().bg.mx.in, last().bg.mx);
  T.bg(vid(V)); ok('Elsewhere the file\u2019s', last().bg.mx.bri === 60);
  { const t = T.thumb({ text: 'x', bg: vid(V) }, 200); ok('The slide\u2019s picture shows them', !!t.querySelector('.sh-tmx video') && /brightness\(0\.6\)/.test(t.querySelector('.sh-tmx video').style.filter) && /#t=10/.test(t.querySelector('.sh-tmx video').src), t.innerHTML.slice(0, 200)); ok('... and one without is drawn as before', !T.thumb({ text: 'x', bg: { src: PIC, type: 'image' } }, 200).querySelector('.sh-tmx')); }
  await reset(); T.medKeep(KV, { rate: 2 }); T.go('pa', 0); T.mt.len(V, 60); T.mt.seek('bg', 10); await sleep(300); ok('Twice as fast: the clock too', mt('bg').t > 10.4 && mt('bg').t < 12, mt('bg'));

  // ---- markers
  await reset(); T.medKeep(KV, { in: 0, out: 2, marks: [{ t: .5, name: 'Logo', acts: [{ do: 'prop', id: 'o1', on: true }] }, { t: 1.2, acts: [{ do: 'clear', what: 'props' }] }] }); T.mt.len(V, 60); T.go('pa', 0); ok('Not before its time', !T.live().props.length);
  ok('A marker\u2019s action, when the video gets there', await until(() => T.live().props.length === 1) && near(mt('bg').t, .5, .35), mt('bg')); ok('... the next one too', await until(() => !T.live().props.length) && near(mt('bg').t, 1.2, .35), mt('bg')); ok('... and again the next time round', await until(() => T.live().props.length === 1) && near(mt('bg').t, .5, .35), mt('bg'));
  T.clear('props'); T.mt.hold('bg'); await sleep(900); ok('Nothing runs while it is paused', !T.live().props.length); T.mt.seek('bg', 1.6); T.mt.hold('bg'); await sleep(150); ok('Jumped over: not done', !T.live().props.length); T.clear('bg'); await sleep(900); ok('Taken down: nothing more', !T.live().props.length);

  // ---- after it
  await reset(); T.medKeep(KV, { lp: 'once', in: 1, out: 1.6, end: 'clear' }); T.mt.len(V, 60); T.go('pa', 0); ok('Plays once, though it is a background', last().bg.loop === false, last().bg); ok('Then it is taken down, the words stay', await until(() => !T.live().bg) && T.live().slide === 'a1', T.live());
  await reset(); T.medKeep(KV, { lp: 'n', n: 2, in: 1, out: 1.4, end: 'next' }); T.mt.len(V, 60); { const t = Date.now(); T.go('pa', 0); ok('Twice, then on to the next slide', await until(() => T.live().slide === 'a2') && near((Date.now() - t) / 1000, 1.5, .4), Date.now() - t); }      // (it begins .7 s after the click, everywhere at once)
  await reset(); T.medKeep('b'.repeat(64) + '.mp4', { lp: 'once', in: 1, out: 1.5, end: 'first' }); T.mt.len(V2, 60); T.go('pa', 1); ok('Or the presentation from its start', await until(() => T.live().slide === 'a1'), T.live().slide);
  await reset(); T.medKeep(KV, { lp: 'once', in: 1, out: 1.5, end: 'next' }); T.mt.len(V, 60); T.go('pa', 0); T.clear('bg'); await sleep(900); ok('Taken down by hand: it doesn\u2019t go on by itself', T.live().slide === 'a1');
  await reset(); T.medKeep(KV, { lp: 'once', in: 1, out: 1.5 }); T.mt.len(V, 60); T.go('pa', 0); await sleep(1600); ok('Usually it stays, on its last frame', !!T.live().bg && T.live().slide === 'a1' && !mt('bg').on, mt('bg'));

  // ---- its sound
  await reset(); T.mt.len(V, 60); T.go('pa', 0); await sleep(350); ok('A background is silent', !T.medSound().length);
  T.bg(vid(V, { fg: true, loop: false })); ok('A video in front is heard', await until(() => T.medSound().length === 1 && T.medSound()[0].on) && /a{64}\.mp4$/.test(T.medSound()[0].src), T.medSound()); T.mt.hold('bg'); ok('Paused with it', await until(() => !T.medSound()[0].on)); T.mt.hold('bg'); ok('... and on', await until(() => T.medSound()[0].on));
  T.medKeep(KV, { vol: 40 }); ok('Its volume, at once', await until(() => near(T.medSound()[0] && T.medSound()[0].vol, .4 * T.ui().auVol / 100, .01)), T.medSound()); T.medKeep(KV, { snd: 'off' }); ok('Turned off', await until(() => !T.medSound().length)); T.clear('all');
  T.medKeep(KV, { snd: 'on', in: 5, fi: 4 }); T.go('pa', 0); ok('A background that is turned on is heard, from its start', await until(() => T.medSound().length === 1 && T.medSound()[0].t >= 4.9) && T.medSound()[0].vol < .3, T.medSound()); T.clear('bg'); ok('Taken down: silent', await until(() => !T.medSound().length));
  // a film that is the slide itself (Media bin as slides, a ProPresenter import) is a layer of it
  const film = (o) => Object.assign({ id: 'f1', type: 'media', name: 'Video', visible: true, vis: 'always', full: true, layout: { x: 0, y: 0, w: 1920, h: 1080 }, box: { mediaSrc: V, mediaType: 'video', mediaFit: 'contain' }, source: { kind: 'manual' }, playback: { end: 'hold', fade: 800 } }, o || {});
  const FD = (o) => { const d = DOC(); d.pres.push({ id: 'pf', name: 'Films', kind: 'song', groups: [{ id: 'gf', name: 'Slides', slides: [{ id: 'fs', text: '', label: 'Film', layers: [film(o)] }, { id: 'ft', text: 'After' }] }] }); return d; };
  await reset(FD()); T.medKeep(KV, null); T.mt.len(V, 60); T.go('pf', 0); ok('A film that is a slide is heard', await until(() => T.medSound().length === 1 && T.medSound()[0].on) && /a{64}\.mp4$/.test(T.medSound()[0].src), T.medSound());
  T.medKeep(KV, { vol: 30 }); ok('... as loud as the Media bin says', await until(() => near(T.medSound()[0] && T.medSound()[0].vol, .3 * T.ui().auVol / 100, .01)), T.medSound()); T.medKeep(KV, { snd: 'off' }); ok('... and not at all when it is off there', await until(() => !T.medSound().length)); T.medKeep(KV, null); ok('... and back', await until(() => T.medSound().length === 1));
  // every screen and the sound by one clock: it begins a moment after the click, so that each has it loaded
  T.clear('all'); T.go('pf', 0); { const fa = last().fa || {}, at = fa['s:fs:f1'], el = W.showLayersFor(last(), W.normScreen({ id: 'main', show: { lower: true, slides: 'theme', media: true } }), 'shows', { elements: [] }).find(e => e._play);
    ok('A film on a slide has one start for every screen, a moment after the click', at > Date.now() && at < Date.now() + 900 && !!el && el._play.at === at && el._play.tight === true, [fa, el && el._play]); await sleep(40); ok('... not heard before that', Date.now() < at && !T.medSound().some(x => x.on), T.medSound());
    ok('... then it is, from where the pictures are', await until(() => T.medSound()[0] && T.medSound()[0].on) && Date.now() >= at - 60 && T.medSound()[0].t < .5, T.medSound()); await sleep(700); T.go('pf', 0); ok('Clicked again: it goes on', (last().fa || {})['s:fs:f1'] === at, last().fa);
    const pv = [...D.querySelectorAll('#pg-scaler video')].find(v => /a{64}\.mp4$/.test(v.currentSrc || v.src || v.getAttribute('src') || '')); if (pv) pv._rest = Date.now(); await sleep(1900); ok('The small picture rests while nobody sees it: the film is heard on, by the clock', !!pv && T.medSound()[0].on && T.medSound()[0].t > .9 && near(T.medSound()[0].t, (Date.now() - at) / 1000, 1.8), T.medSound());      // (a sound here stands still between two corrections)
    T.clear('all'); ok('F1: nothing of it is left', !last().fa, last().fa); T.go('pf', 0); ok('... and the next time it begins at the top', last().fa['s:fs:f1'] > at + 1000, last().fa); await until(() => T.medSound().length === 1);
    T.bg({ src: V, type: 'video', name: 'Film', fg: true, loop: false }); const b = last().bg, e = W.mediaElement('x', b, 0, null); ok('One in front, from the Media bin, the same', b.at > Date.now() && e._play && e._play.at === b.at && e._play.tight === true, [b, e && e._play]);
    ok('A background that is only a picture runs by itself', !W.mediaElement('x', { src: V, type: 'video', at: Date.now() }, 0, null)._play); T.go('pf', 0); await until(() => T.medSound().length === 1); }
  T.go('pf', 1); ok('... silent with the next slide', await until(() => !T.medSound().length)); T.go('pf', 0); await until(() => T.medSound().length === 1); T.clear('all'); ok('... and with F1', await until(() => !T.medSound().length));
  await reset(FD({ playback: { end: 'loop', fade: 800 } })); T.mt.len(V, 60); T.go('pf', 0); await sleep(600); ok('One that goes round and round is a background: silent', !T.medSound().length, T.medSound()); T.medKeep(KV, { snd: 'on' }); ok('... unless it is turned on', await until(() => T.medSound().length === 1)); T.medKeep(KV, null); T.clear('all');

  // ---- the window
  await reset(); T.open('pa'); T.medKeep(KV, null); T.go('pa', 0); T.mt.len(V, 60); await sleep(20); let dlg = T.med(vid(V)); await sleep(80);
  const tab = (n) => click(all('.sh-med .seg.mt button').find(b => b.textContent === n)), row = (n) => all('.sh-med .rw').find(r => r.querySelector('.k') && r.querySelector('.k').textContent === n), btn = (t, s) => all((s || '.sh-dlg') + ' button').find(b => b.textContent === t);
  ok('A video has seven pages', all('.sh-med .seg.mt button').map(b => b.textContent).join() === 'Place,Crop,Look,Playing,Sound,Markers,Transition', all('.sh-med .seg.mt button').map(b => b.textContent)); ok('... and its picture, moving', !!q('.sh-med .pv video') && !!q('.sh-med .tl'));
  { tab('Place'); const s = row('Zoom').querySelector('input[type=range]'), n0 = T.doc().med.length; [110, 130, 150].forEach(v => put(s, v, 'input')); ok('Dragged: kept, and the number beside it', med().zoom === 150 && row('Zoom').querySelector('input[type=number]').value === '150', med()); T.undo(); ok('One undo for one drag', T.doc().med.length === n0 && !med(), T.doc().med); T.redo(); }
  await sleep(150); ok('What is on air follows', last().bg.mx && last().bg.mx.zoom === 150, last().bg.mx); click(all('.sh-med .nine button')[0]); ok('Top left', med().x === 0 && med().y === 0, med());
  tab('Look'); click(btn('Black and white')); ok('A ready-made look, and it is marked', med().gray === 100 && btn('Black and white').classList.contains('on'), med()); ok('The place is left as it was', med().zoom === 150);
  put(row('Contrast').querySelector('input[type=number]'), 130); tab('Look'); click(btn('Keep this one\u2026')); await sleep(30); { const b = all('.lt-ask').pop(); put(b.querySelector('input'), 'Our look', 'input'); click(b.querySelector('[data-ask="ok"]')); } ok('One of your own is kept', await until(() => T.doc().fxs.length === 1) && T.doc().fxs[0].name === 'Our look' && T.doc().fxs[0].fx.con === 130 && !T.doc().fxs[0].fx.zoom, T.doc().fxs);
  click(btn('None')); ok('None: the effects go, the place stays', !med().gray && med().zoom === 150); click(btn('Our look')); ok('... and yours is one click', med().con === 130);
  tab('Playing'); put(row('Starts at').querySelector('input'), '0:05'); ok('Starts at 5 seconds', med().in === 5, med()); put(row('Ends at').querySelector('input'), '0:02'); ok('An end before that is not taken', !med().out); put(row('Ends at').querySelector('input'), '0:09.5'); ok('Ends at 9.5', med().out === 9.5, med());
  ok('A background goes round: nothing about after it', !row('After it') && !!row('Melts into itself')); put(row('Plays').querySelector('select'), 'n'); ok('A number of times: twice to begin with, and what comes after', med().lp === 'n' && med().n === 2 && !!row('Times') && !!row('After it'), med()); put(row('After it').querySelector('select'), 'black'); ok('Fade to black, and over how long', med().end === 'black' && !!row('Over'));
  tab('Markers'); click(btn('Add a marker here')); ok('A marker where it is now', med().marks.length === 1 && med().marks[0].t >= 5, med().marks); put(q('.mkr .tx'), '0:07'); ok('... moved by typing', med().marks[0].t === 7); put(q('.mkr input[type=text]:not(.tx)'), 'Song starts'); ok('... with a name', med().marks[0].name === 'Song starts' && all('.sh-med .tl .mk b').length === 1); click(all('.mkr .sh-ib').pop()); ok('... and gone again', !med().marks);
  tab('Transition'); ok('It comes in as backgrounds do', !med().tx && !!btn('Choose one\u2026')); click(btn('Choose one\u2026')); await sleep(20); click(q('.sh-pop [data-tx="iris"]')); ok('Or in a way of its own', med().tx && med().tx.type === 'iris', med().tx); T.clear('bg'); T.go('pa', 0); ok('... which its screens are told', last().bg.mx.tx.type === 'iris'); D.body.dispatchEvent(new W.Event('pointerdown', { bubbles: true }));
  click(btn('Put everything back')); ok('Put back: nothing is left', !med(), T.doc().med); T.undo(); ok('Undo brings it all back', med().zoom === 150 && med().in === 5, med()); click(btn('Done')); ok('Closed', !q('.sh-med'));
  { const s = () => T.doc().pres[0].groups[0].slides[0]; T.open('pa'); await sleep(30); click(all('.sh-tile')[0]); await sleep(30); click(all('#shInsp button, .sh-insp button, .seg button').find(b => b.textContent === 'Slide')); await sleep(30); click(q('.sh-media .btn')); await sleep(20); const it = all('.ctx-menu button, .ctx-menu [role=menuitem]').find(x => /^Its settings/.test(x.textContent.trim())); ok('The slide\u2019s background menu has its settings', !!it); click(it); await sleep(40);
    ok('Opened from a slide: for everywhere, or only here', all('.sh-med .fw button').map(b => b.textContent).join() === 'Everywhere it is used,Only this slide' && all('.sh-med .fw button')[0].classList.contains('on')); click(all('.sh-med .fw button')[1]); tab('Place'); put(row('Zoom').querySelector('input[type=number]'), 200); ok('Only here: the file\u2019s are left alone', s().bg.mx && s().bg.mx.zoom === 200 && med().zoom === 150, [s().bg.mx, med()]);
    T.undo(); ok('Undone while it is open: the window says so too', row('Zoom').querySelector('input[type=number]').value === '150', row('Zoom').querySelector('input[type=number]').value); T.redo();
    click(all('.sh-med .fw button')[0]); ok('Back to everywhere: this slide\u2019s own go', !s().bg.mx && med().zoom === 150); click(btn('Done')); }
  T.med({ src: PIC, type: 'image', name: 'Still' }); await sleep(20); ok('A picture has four pages and no strip', all('.sh-med .seg.mt button').length === 4 && !q('.sh-med .tl')); tab('Place'); put(row('Turn').querySelector('select'), '90'); ok('Turned', med(KP).rot === 90); click(btn('Done'));

  // ---- kept, synced, and an older version's copy
  { const d = W.normShows(JSON.parse(JSON.stringify(T.doc()))); ok('Saved and read again: the same', JSON.stringify(d.med) === JSON.stringify(T.doc().med) && d.fxs.length === 1); const old = JSON.parse(JSON.stringify(T.doc())); delete old.med; delete old.fxs; const h = W.showsHeal(old, T.doc(), old, {}, null); ok('An older version\u2019s copy in the cloud loses none of it', (h.med || []).length === T.doc().med.length && (h.fxs || []).length === 1, [h.med, h.fxs]); }
  ok('Every number that is sent is a number', posts.every(p => !/NaN|Infinity/.test(JSON.stringify(p)) && !(p.bg && p.bg.pl && p.bg.pl.at === null)));
  ok('No errors', !errors.length, errors.slice(0, 4).join(' | '));
  console.log('\nSHOWS MEDIA RESULT  pass=' + pass + '  fail=' + fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  crashed: ' + (e && e.stack || e)); process.exit(1); });
