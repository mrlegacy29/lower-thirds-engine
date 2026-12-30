// SHOWS, transitions: the 161 of them, their picker, whose is used, and an item’s own way in and out.
//
// Checked here:
//   - each one can be made for what goes and for what comes, in every direction it has, and starts
//     and ends where it should: nothing left see-through, turned or masked when it is over;
//   - an older or a broken one is still read; its length, direction and color stay within limits;
//   - the picker: groups, search, favorites, the ones used lately, length, direction, color;
//   - the slides' and the backgrounds' own, sent with what goes up, and "the same as the slides";
//   - the usual one, a presentation's that takes over from it, a slide's from that, and the way back;
//   - an item's own way in and its own way out: kept, played, and nothing of it left on the screen.
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), near = (a, b, by) => Math.abs(a - b) <= (by || 0.6);
const errors = [];
function boot(seed, url, now) {
  const posts = [], es = [], anims = [];
  const dom = new JSDOM(html, { url: url || 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { es.push(this); setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = (m) => errors.push('alert: ' + m);
      w.fetch = (u, q) => { u = String(u); if (/\/show$/.test(u) && q && q.method === 'POST') posts.push(JSON.parse(q.body));
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(/\/bin$/.test(u) ? { files: [], dir: '/x' } : {}), text: () => Promise.resolve('{}') }); };
      w.Element.prototype.animate = function (kf, o) { const n = this, a = { kf, o, cancel() { anims.forEach(x => { if (x.a === a) x.cancelled = true; }); }, pause() {}, finished: Promise.resolve() }; anims.push({ n, kf, o, a }); return a; };
      w.Element.prototype.scrollIntoView = function () {};
      w.HTMLCanvasElement.prototype.getContext = () => null;
      w.HTMLMediaElement.prototype.play = function () { this._p = true; return Promise.resolve(); }; w.HTMLMediaElement.prototype.pause = function () { this._p = false; }; w.HTMLMediaElement.prototype.load = () => {};
      Object.defineProperty(w.HTMLMediaElement.prototype, 'paused', { configurable: true, get() { return !this._p; } });
      Object.defineProperty(w.HTMLImageElement.prototype, 'complete', { configurable: true, get: () => true }); Object.defineProperty(w.HTMLImageElement.prototype, 'naturalWidth', { configurable: true, get: () => 1920 }); Object.defineProperty(w.HTMLImageElement.prototype, 'naturalHeight', { configurable: true, get: () => 1080 });
      w.console.error = (...a) => errors.push(a.join(' ').slice(0, 300));
      w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message));
      if (now) { const D0 = w.Date.now; w.Date.now = () => D0.call(w.Date) + now; }
      Object.keys(seed).forEach(k => w.localStorage.setItem(k, JSON.stringify(seed[k])));
    } });
  return { W: dom.window, D: dom.window.document, posts, es, anims };
}
const V = '/bin/' + 'a'.repeat(64) + '.mp4', PIC = '/bin/' + 'c'.repeat(64) + '.png';
const DOC = () => ({ v: 1, folders: [], pres: [{ id: 'pa', name: 'Grace', kind: 'song', groups: [{ id: 'g1', name: 'Verse 1', slides: [{ id: 'a1', text: 'One', bg: { src: PIC, type: 'image' } }, { id: 'a2', text: 'Two', tx: { type: 'cube', dur: 900, dir: 'right' } }, { id: 'a3', text: 'Three' }] }] }],
  playlists: [], themes: [], props: [], msgs: [], timers: [], audio: [], macros: [], clears: [], screens: [{ id: 'main', show: { lower: true, slides: 'theme', media: true } }] });
(async () => {
  const { W, D, posts, anims } = boot({ 'pplt.shows.v1': DOC(), 'pplt.view.v1': 'shows', 'pplt.showsui.v1': { tab: 'library', pres: 'pa', sel: 'a1' } }), T = W.ltShows; await sleep(500);
  const $ = (id) => D.getElementById(id), q = (s) => D.querySelector(s), all = (s) => [...D.querySelectorAll(s)], last = () => posts[posts.length - 1], click = (n) => n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, detail: 1 })), put = (n, v, ev) => { n.value = String(v); n.dispatchEvent(new W.Event(ev || 'input', { bubbles: true })); };
  const LIST = W.eval('TX_LIST'), DIRS = W.eval('txOpt');
  const N = 161; ok('A hundred and sixty-one, each with a name and a group of its own', LIST.length === N && new Set(LIST.map(x => x[0])).size === N && new Set(LIST.map(x => x[1])).size === N && LIST.every(x => x[2]), LIST.length);

  // ---- every one of them, both ways, in every direction
  const g = { x: 0, y: 0, W: 1920, H: 1080 }, bad = [], open = []; let n = 0;
  LIST.forEach(([type]) => { if (type === 'cut') return; const dirs = (DIRS(type).dirs || [['left']]).map(x => x[0]); dirs.forEach(dir => { let f = null; try { f = W.txFrames(W.normTx({ type, dur: 500, dir }), g); } catch (e) { bad.push(type + ' ' + dir + ': ' + e.message); return; }
    if (!f || !Array.isArray(f.in) || !Array.isArray(f.out) || f.in.length < 2 || f.out.length < 2) { bad.push(type + ' ' + dir + ': no frames'); return; } n++;
    if (/NaN|undefined|Infinity/.test(JSON.stringify([f.in, f.out]))) bad.push(type + ' ' + dir + ': a number is missing');
    const end = f.in[f.in.length - 1]; if ('opacity' in end && +end.opacity !== 1) open.push(type + ' ends at ' + end.opacity); if (end.transform && !/^none$/.test(end.transform) && /(rotate|skew|scale)[XYZ3d]*\((?!0|1\b|1\)|1,1\))/i.test(end.transform)) open.push(type + ' ends ' + end.transform); if (end.filter && /blur\((?!0)/.test(end.filter)) open.push(type + ' ends ' + end.filter); }); });
  ok('Each can be made, in each direction it has', !bad.length && n > 90, bad.length ? bad : n); ok('What comes ends in its place: whole, straight and sharp', !open.length, open);
  // (in a real browser the two names of a mask are one setting: the words stayed hidden when it was over)
  { const node = D.createElement('div'); D.body.append(node); ['Image', 'Repeat', 'Size', 'Position'].forEach(k => { let v = ''; const one = { configurable: true, get: () => v, set: (x) => { v = String(x); } }; Object.defineProperty(node.style, 'mask' + k, one); Object.defineProperty(node.style, 'webkitMask' + k, one); });
    const real = W.txMask; W.txMask = () => ({ ok: true, in: 'blob:in', out: 'blob:out' });      // (no canvas here to draw one with)
    const left = []; let masked = 0; LIST.forEach(([type]) => { if (type === 'cut') return; const x = W.txNode(node, 'in', W.normTx({ type, dur: 300 }), g); if (node.style.maskImage) masked++; if (x) x.stop(); if (node.style.maskImage || node.style.maskSize || node.style.maskRepeat) { left.push(type + ': ' + node.style.maskImage); node.style.maskImage = node.style.maskSize = node.style.maskRepeat = ''; } }); ok('Over: no mask is left, or the slide would stay hidden', !left.length && masked > 0, left.length ? left.slice(0, 4) : masked + ' with a mask'); W.txMask = real; node.remove(); }
  { const node = D.createElement('div'); D.body.append(node); const before = node.getAttribute('style'), left = []; LIST.forEach(([type]) => { if (type === 'cut') return; const x = W.txNode(node, 'in', W.normTx({ type, dur: 300 }), g); if (x) x.stop(); if ((node.getAttribute('style') || '') !== (before || '')) { left.push(type + ': ' + node.getAttribute('style')); node.removeAttribute('style'); } }); ok('Stopped: the slide has nothing left on it', !left.length, left.slice(0, 4)); node.remove(); }

  // ---- read
  ok('One we don\u2019t know is a dissolve', W.normTx({ type: 'nope', dur: 200 }).type === 'dissolve' && W.normTx(null).type === 'dissolve'); ok('Five seconds at most', W.normTx({ type: 'iris', dur: 99999 }).dur === 5000 && W.normTx({ type: 'iris', dur: -4 }).dur === 0);
  ok('A color only where it has one', W.normTx({ type: 'panel', color: '#112233' }).color === '#112233' && !W.normTx({ type: 'iris', color: '#112233' }).color && !W.normTx({ type: 'panel', color: 'red' }).color); ok('A direction it hasn\u2019t: its first', W.eval('txDir')({ type: 'swap', dir: 'up' }) === 'left' && W.eval('txDir')({ type: 'soft', dir: 'right' }) === 'right');

  // ---- sent with what goes up
  T.go('pa', 0); T.go('pa', 1); ok('A slide\u2019s own goes with it', last().tx.type === 'cube' && last().tx.dir === 'right' && last().tx.dur === 900, last().tx); T.go('pa', 2); ok('The next has the usual', last().tx.type !== 'cube', last().tx);

  // ---- the picker, from the title of the song
  const chip = q('#shGrid .sh-chip.txp'); ok('A button beside the title says which it is', !!chip && /Dissolve/.test(chip.textContent)); click(chip); await sleep(30); click(all('.sh-txp .hd .seg button').find(b => b.textContent === 'Usual')); await sleep(30); const pop = () => q('.sh-pop'), tiles = () => all('.sh-pop [data-tx]').filter(b => b.offsetParent !== undefined && b.style.display !== 'none');
  ok('It opens with all of them', new Set(all('.sh-pop [data-tx]').map(b => b.dataset.tx)).size === N, all('.sh-pop [data-tx]').length);
  click(q('.sh-pop [data-tx="iris"]')); await sleep(20); T.go('pa', 0); ok('Picked: the next slide comes in that way', last().tx.type === 'iris', last().tx); ok('... and it stays open, to try another', !!pop());
  put(q('.sh-pop input[type=range]'), 1500); await sleep(20); T.go('pa', 2); ok('Its length', last().tx.dur === 1500, last().tx);
  { const s = q('.sh-pop input[type=search], .sh-pop input[type=text]'); put(s, 'snow'); await sleep(30); const l = [...new Set(all('.sh-pop [data-tx]').map(b => b.dataset.tx))]; ok('Search', l.includes('snow') && l.includes('drift2') && l.length < 6, l); put(s, 'zzzz'); await sleep(30); ok('Nothing found: it says so', !all('.sh-pop [data-tx]').length && /no|nothing/i.test(pop().textContent), pop().textContent.slice(0, 80)); put(q('.sh-pop input[type=search], .sh-pop input[type=text]'), ''); await sleep(30); }
  { const star = all('.sh-pop button').find(x => /Favorite$/.test(x.textContent)); ok('A star to keep it', !!star); click(star); await sleep(20); ok('... with its length', (T.ui().txFav || []).length === 1 && T.ui().txFav[0].type === 'iris' && T.ui().txFav[0].dur === 1500, T.ui().txFav); }
  // backgrounds
  { const b = all('.sh-pop button').find(x => x.textContent === 'Backgrounds'); ok('Backgrounds have a page of their own', !!b); click(b); await sleep(30); ok('... the same as the slides until you say otherwise', !T.ui().btx && !last().btx); click(q('.sh-pop [data-tx="soft"]')); await sleep(20); T.go('pa', 0); ok('Picked: sent beside the slides\u2019', last().btx && last().btx.type === 'soft' && last().tx.type === 'iris', [last().btx, last().tx]);
    const same = all('.sh-pop button').find(x => /same as/i.test(x.textContent)); ok('Back to the same as the slides', !!same); if (same) { click(same); await sleep(20); T.go('pa', 2); ok('... and nothing of its own is sent', !last().btx, last().btx); } }
  D.body.dispatchEvent(new W.Event('pointerdown', { bubbles: true })); ok('Closed with a click elsewhere', !pop()); ok('... and what was used is remembered', (T.ui().txRec || []).some(x => x.type === 'iris'), T.ui().txRec);

  // ---- whose is used: the usual one, the presentation's, the slide's
  { T.go('pa', 2); const usual = last().tx.type, tabs = () => all('.sh-txp .hd .seg button').map(b => b.textContent), tab = (x) => all('.sh-txp .hd .seg button').find(b => b.textContent === x), btn = (re) => all('.sh-pop button').find(b => re.test(b.textContent)), P = () => T.doc().pres[0];
    click(q('#shGrid .sh-chip.txp')); await sleep(30); ok('A page for the usual one, the presentation, the slide and the backgrounds', tabs().join() === 'Usual,Presentation,Slide,Backgrounds', tabs()); click(tab('Usual')); await sleep(20);
    ok('It says how many have their own', !!btn(/^1 slide has their own/), pop().textContent.slice(0, 200));
    click(tab('Presentation')); await sleep(20); ok('Without one of its own: it says so, and offers no way back', /has the usual one/.test(pop().textContent) && !btn(/^Use the usual one$/)); ok('... and the usual one is the one that is marked', !!q('.sh-pop [data-tx="' + usual + '"].on'));
    click(q('.sh-pop [data-tx="letter"]')); await sleep(20); T.go('pa', 0); ok('A presentation\u2019s own takes over from the usual one', last().tx.type === 'letter' && P().tx.type === 'letter', last().tx); T.go('pa', 1); ok('... but not from a slide\u2019s own', last().tx.type === 'cube', last().tx); ok('... and the usual one stays what it was', T.ui().tx.type === usual, T.ui().tx);
    click(tab('Slide')); await sleep(20); click(q('.sh-pop [data-tx="heart"]')); await sleep(20); T.go('pa', 0); ok('A slide\u2019s own takes over from the presentation\u2019s', last().tx.type === 'heart', last().tx); T.go('pa', 2); ok('... only on that slide', last().tx.type === 'letter', last().tx); ok('It can be seen on the slide', all('.sh-tile .txm').length === 2, all('.sh-tile .txm').length);
    const back = btn(/^Same as the presentation$/); ok('The slide\u2019s way back', !!back); click(back); await sleep(20); T.go('pa', 0); ok('... it has the presentation\u2019s again', last().tx.type === 'letter' && !P().groups[0].slides[0].tx, last().tx);
    click(tab('Presentation')); await sleep(20); const b2 = btn(/^Use the usual one$/); ok('The presentation\u2019s way back', !!b2); click(b2); await sleep(20); T.go('pa', 0); ok('... it has the usual one again', last().tx.type === usual && !P().tx, last().tx);
    // the edge, where it has one
    click(tab('Usual')); await sleep(20); click(q('.sh-pop [data-tx="star"]')); await sleep(20); const soft = btn(/^Soft$/); ok('A shape has a sharp or a soft edge', !!soft && !!btn(/^Sharp$/)); click(soft); await sleep(20); T.go('pa', 2); ok('... and it is sent with it', last().tx.type === 'star' && !!last().tx.soft, last().tx); click(q('.sh-pop [data-tx="cube"]')); await sleep(20); ok('A cube has none', !btn(/^Soft$/)); click(q('.sh-pop [data-tx="' + usual + '"]')); await sleep(20);
    const all1 = btn(/^Play all$/); ok('All the pictures can play', !!all1 && all1.getAttribute('aria-pressed') === 'false'); click(all1); ok('... it is remembered', T.ui().txAll === true && btn(/^Play all$/).getAttribute('aria-pressed') === 'true'); click(btn(/^Play all$/)); ok('A big one shows it with the length and the direction it has', !!q('.sh-txp .rt .lt-el'), (q('.sh-txp .rt') || {}).innerHTML && q('.sh-txp .rt').innerHTML.slice(0, 200));
    click(q('.sh-txp .hd .sh-ib')); ok('Closed', !pop()); }

  // ---- an item of its own
  { const san = W.eval('sanitizeElement'), base = () => ({ id: 'e1', type: 'text', on: true, layout: { x: 100, y: 800, w: 900, h: 160 }, content: { text: 'John 3:16' } }), mk = (an) => san(Object.assign(base(), { anim: an }));
    const kept = mk({ in: 'fade', out: 'fade', tin: { type: 'page', dur: 700, dir: 'right' }, tout: { type: 'burnaway', dur: 900 } }); ok('An item keeps its own way in and its own way out', kept.anim.tin.type === 'page' && kept.anim.tin.dir === 'right' && kept.anim.tin.dur === 700 && kept.anim.tout.type === 'burnaway', kept.anim); const none = mk({ in: 'fade', out: 'fade' }); ok('One without has none', !none.anim.tin && !none.anim.tout, none.anim); { const b = mk({ in: 'fade', tin: { type: 'nope', dur: -3 }, tout: 'page' }).anim; ok('A broken one is left out: the simple way stays', !b.tin && !b.tout && b.in === 'fade', b); }
    const r = W.makeElRenderer(); D.body.append(r.root); const it = mk({ in: 'fade', out: 'fade', tin: { type: 'zoom', dur: 300 }, tout: { type: 'slide', dur: 200, dir: 'up' } }), from = anims.length; r.setLayout(it.layout, false); r.showContent(it, {}); await sleep(60); const inn = anims.slice(from).filter(x => x.o.duration === 300); ok('It comes in its own way, as long as it says', inn.length > 0, anims.slice(from).map(x => x.o.duration)); await sleep(500);
    const mid = anims.length; r.hide(); await sleep(60); ok('It goes out its own way', anims.slice(mid).some(x => x.o.duration === 200), anims.slice(mid).map(x => x.o.duration)); ok('... and the time that takes is known', r.outMs() >= 200 && r.outMs() < 400, r.outMs()); await sleep(500); ok('Then it is off', !r.isVisible() && !r.root.querySelector('.lt-txfx')); r.destroy(); r.root.remove(); }

  // ---- words a piece at a time, in the place of other words: a piece is gone before the one that comes there can be read
  { const by = W.eval('BY_KINDS').find(x => /Word/.test(x[1]))[0], tx = { type: 'dissolve', dur: 1000, by, gap: 50 }, d = DOC(); d.pres[0].groups[0].slides.forEach((s, i) => { s.tx = tx; s.text = 'word' + i + ' and more'; delete s.bg; }); T.clear('all'); T.set(d); await sleep(300); T.go('pa', 0); await sleep(200); const m = anims.length; T.go('pa', 1); await sleep(120);
    const l = anims.slice(m).filter(x => x.o && x.o.fill === 'both' && !x.n.closest('.sh-pop')), out = l.filter(x => +x.kf[0].opacity === 1 && +x.kf[x.kf.length - 1].opacity === 0), inn = l.filter(x => +x.kf[0].opacity === 0); ok('Old words go in half the time', out.length > 0 && out.every(x => x.o.duration === 500), out.map(x => x.o.duration)); ok('... and the new ones wait for that', inn.length > 0 && Math.min(...inn.map(x => x.o.delay)) === 350 && inn.every(x => x.o.duration === 1000), inn.map(x => [x.o.delay, x.o.duration])); }

  // ---- on a screen
  { const r = W.makeElRenderer(), e = (src, tx) => Object.assign(W.eval('mediaElement')('m1', { src, type: 'image' }, 1, tx, { x: 0, y: 0, w: 1920, h: 1080 })); D.body.append(r.root); const a = e(PIC, { type: 'cut' }); a.layout = { x: 0, y: 0, w: 1920, h: 1080 }; r.setLayout(a.layout, false); r.showContent(a, {}); await sleep(20); ok('The first picture is there', r.isVisible()); r.hide(); r.destroy(); r.root.remove(); }
  // ---- called back while it is still on its way out: it comes in again, instead of going on leaving
  { const P2 = '/bin/' + 'd'.repeat(64) + '.png', d = DOC(), tx = { type: 'zoom', dur: 1500, ease: 'smooth', dir: 'left' }; d.pres[0].groups[0].slides.forEach((s, i) => { s.tx = tx; s.bg = { src: i % 2 ? P2 : PIC, type: 'image', name: 'x' }; }); T.clear('all'); T.set(d); await sleep(400);
    const live = (n) => anims.filter(x => x.n === n && !x.cancelled), pic = (src) => all('.lt-el').filter(e => e.querySelector('img') && e.querySelector('img').src.includes(src) && +e.style.zIndex < 0);
    T.go('pa', 0); await sleep(120); T.go('pa', 1); await sleep(120); const one = pic(PIC)[0]; ok('The first background is on its way out', !!one && live(one).some(x => +x.kf[x.kf.length - 1].opacity === 0 || x.o.duration === 1500), one && live(one).length);
    T.go('pa', 0); await sleep(120); const l = live(one); ok('Called back: what took it out is stopped, and it comes in', pic(PIC).includes(one) && l.length === 1 && +l[0].kf[l[0].kf.length - 1].opacity !== 0 && one.style.opacity === '1', l.map(x => x.kf)); }
  // ---- a change in pieces: once it is over, not a piece is left on any stage (each stayed behind, out of sight, and a video in it went on being drawn)
  { const P2 = '/bin/' + 'e'.repeat(64) + '.png', d = DOC(), kinds = ['shutters', 'tiles', 'gatefold', 'slices']; const HP = W.HTMLElement.prototype, was = ['offsetWidth', 'offsetHeight'].map(k => [k, Object.getOwnPropertyDescriptor(HP, k)]); Object.defineProperty(HP, 'offsetWidth', { configurable: true, get() { return 1920; } }); Object.defineProperty(HP, 'offsetHeight', { configurable: true, get() { return 1080; } });
    d.pres[0].groups[0].slides.forEach((s, i) => { s.tx = { type: kinds[i % 4], dur: 150, ease: 'smooth', dir: 'left' }; s.bg = { src: i % 2 ? P2 : PIC, type: 'image', name: 'x' }; }); T.clear('all'); T.set(d); await sleep(300); let most = 0; const P = () => all('.lt-pcs').length;
    for (let i = 0; i < 6; i++) { T.go('pa', i % 2); for (let j = 0; j < 5; j++) { await sleep(25); most = Math.max(most, P()); } await sleep(330); } ok('(it was played in pieces)', most > 0, most); T.clear('all'); await sleep(700); ok('A change in pieces leaves nothing behind', P() === 0, P());
    was.forEach(([k, v]) => { if (v) Object.defineProperty(HP, k, v); else delete HP[k]; }); }
  ok('No errors', !errors.length, errors.slice(0, 4).join(' | '));
  console.log('\nSHOWS TRANSITIONS RESULT  pass=' + pass + '  fail=' + fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  crashed: ' + (e && e.stack || e)); process.exit(1); });
