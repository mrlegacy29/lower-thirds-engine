// SHOWS, a screen's own display: several joined into one wide picture, corners, color, masks, test patterns,
// and every screen in a window of its own.
//
// Checked here:
//   - what is kept of a screen: only what isn't usual, nothing of it on the stream, nonsense left out;
//   - the sums: a rectangle to four corners, a mask as a picture, two faded edges that give the light of one;
//   - opening and closing every display of a screen, one that drops out, one taken off;
//   - the windows: corners with the arrow keys and the mouse, color, masks (made, moved, undone by a screen look);
//   - test patterns: only while the window is open, only on the screens chosen;
//   - an output page: its part of the wide picture, backgrounds to the edges with the words whole.
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8').replace('  let presets=loadPresets();', (m) => '  window.__ev=(c)=>eval(c);\r\n' + m);
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), errors = [], near = (a, b, d) => Math.abs(a - b) <= (d || .01);
const until = async (f, ms) => { const t = Date.now(); while (!f() && Date.now() - t < (ms || 3000)) await sleep(20); return !!f(); };
function boot(seed, url, before) {
  const posts = [], es = [], dom = new JSDOM(html, { url: url || 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} disconnect() {} };
      w.EventSource = class { constructor(u) { this.url = u; es.push(this); setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => { errors.push('it asked'); return true; }; w.alert = (m) => errors.push('alert: ' + m);
      w.fetch = (u, q) => { u = String(u); let j = {}; if (/\/bin$/.test(u)) j = { files: [], dir: '/x' }; if (/\/show$/.test(u) && q && q.method === 'POST') posts.push(JSON.parse(q.body));
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(j), text: () => Promise.resolve(JSON.stringify(j)) }); };
      if (url) { w.innerWidth = 1000; w.innerHeight = 800; const px = (n, k, d) => { const v = parseFloat(n.id === 'output-root' ? n.style[k] : ''); return isFinite(v) ? v : d; };
        Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { get() { return px(this, 'width', w.innerWidth); } }); Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', { get() { return px(this, 'height', w.innerHeight); } }); }
      w.HTMLCanvasElement.prototype.getContext = function () { const c = this; return c._x || (c._x = new Proxy({ texts: [], fillText(t) { this.texts.push(t); }, measureText: () => ({ width: 100 }), createLinearGradient: () => ({ addColorStop() {} }) }, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } })); };
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
      w.console.error = (...a) => { const m = a.join(' ').slice(0, 300); if (!/getContext/.test(m)) errors.push(m); }; w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message));
      Object.keys(seed || {}).forEach(k => w.localStorage.setItem(k, typeof seed[k] === 'string' ? seed[k] : JSON.stringify(seed[k]))); if (before) before(w);
    } });
  return { W: dom.window, D: dom.window.document, posts, es };
}
const MON = [{ id: 1, label: 'Mac', width: 1512, height: 982, primary: true }, { id: 2, label: 'Left', width: 1920, height: 1080 }, { id: 3, label: 'Right', width: 1920, height: 1080 }, { id: 4, label: 'Lobby', width: 1280, height: 800 }];
const WALL = (o) => Object.assign({ id: 'wall', name: 'Wall', kind: 'display', dest: { display: '2' }, show: { slides: 'theme', media: true } }, o);
const DOC = (screens) => ({ v: 1, folders: [], themes: [{ id: 't1', name: 'Blue', size: 80 }], props: [], msgs: [], timers: [], macros: [], playlists: [],
  pres: [{ id: 'pa', name: 'Song', kind: 'song', theme: 't1', groups: [{ id: 'g1', name: 'Verse 1', slides: [{ id: 'a1', text: 'first words', bg: { src: '/bin/hills.jpg', type: 'image', name: 'hills' } }, { id: 'a2', text: 'second words' }] }] }], screens });

(async () => {
  const opened = [], closed = []; let cb = null;
  const { W, D, posts } = boot({ 'pplt.shows.v1': DOC([{ id: 'main' }, WALL(), { id: 'lob', name: 'Lobby', kind: 'net', show: { slides: 'theme' } }]), 'pplt.view.v1': '"shows"' }, '', (w) => { w.ltDesktop = { displays: { list: () => Promise.resolve(MON), open: (r) => { opened.push(r.screen + '>' + r.display); return Promise.resolve(MON.some(m => String(m.id) === r.display) ? { ok: true } : { ok: false, msg: 'Choose a display first.' }); }, close: (id) => { closed.push(id); return Promise.resolve({ ok: true }); }, onChange: (f) => { cb = f; } } }; });
  const T = W.ltShows; await sleep(450);
  const E = (s) => W.eval(s), $ = (id) => D.getElementById(id), all = (s, r) => [...(r || D).querySelectorAll(s)], click = (n) => n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, detail: 1 })), json = (x) => JSON.stringify(x);
  const scr = (id) => T.doc().screens.find(s => s.id === (id || 'wall')), last = () => posts[posts.length - 1], sent = (id) => last().screens.find(s => s.id === (id || 'wall')), menu = (re) => click(all('.ctx-it').find(x => re.test(x.textContent)).querySelector('.ctx-l') || all('.ctx-it').find(x => re.test(x.textContent)));
  const slide = (n, v, end) => { n.value = String(v); n.dispatchEvent(new W.Event('input', { bubbles: true })); if (end !== false) n.dispatchEvent(new W.Event('change', { bubbles: true })); };
  const range = (label) => all('.sh-sld').find(l => l.textContent.startsWith(label)).querySelector('input'), key = (n, k, o) => n.dispatchEvent(new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o)));
  const ptr = (n, t, x, y, o) => n.dispatchEvent(Object.assign(new W.MouseEvent(t, Object.assign({ bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 }, o)), {})), top = () => all('.lt-ask').pop(), done = () => click(top().querySelector('.df .primary'));

  /* ---- what is kept ---- */
  const N = E('normScreen'); let s = N(WALL({ wide: { how: 'join', more: ['3'], over: 12, seam: 220 }, fit: 'wide' }), 1);
  ok('A screen keeps its other displays', json(s.wide) === json({ how: 'join', more: ['3'], over: 12, seam: 220 }) && s.fit === 'wide', s);
  ok('...and an ordinary one has nothing of it', !['wide', 'adj', 'masks', 'mask', 'fit'].some(k => k in N(WALL(), 1)));
  ok('The stream never has any', !['wide', 'adj', 'masks', 'mask', 'fit'].some(k => k in N({ id: 'main', wide: { more: ['3'] }, adj: [{ b: 50 }], masks: [{ s: [] }], mask: 'x', fit: 'wide' }, 0)));
  ok('Numbers out of range are brought back, too many displays cut', json(N(WALL({ wide: { more: ['1', '2', '3', '4', '5', '6', '7'], over: 80, seam: 'x' } }), 1).wide) === json({ how: 'join', more: ['1', '2', '3', '4', '5'], over: 45, seam: 220 }));
  ok('The same picture on each has no shared edge', json(N(WALL({ wide: { how: 'same', more: ['3'], over: 9 } }), 1).wide) === json({ how: 'same', more: ['3'] }));
  const A = E('normAdj'); ok('Color: only what isn\'t usual', json(A({ b: 100, c: 130, r: 500, g: 100 })) === json({ c: 130 }), A({ b: 100, c: 130, r: 500, g: 100 }));
  ok('Corners that would turn the picture inside out are not taken', !('pin' in A({ pin: [.6, .6, 0, 0, -.3, -.3, 0, 0] })) && !('pin' in A({ pin: [0, 0, 0, 0, 0, 0, 0, 0] })) && A({ pin: [.1, 0, 0, 0, 0, 0, 0, 0] }).pin[0] === .1);
  ok('A mask: shapes and a picture, never a video', (() => { const m = E('normMask')({ s: [{ k: 'oval', x: 1, y: 2, w: 0, h: 900 }, null], pic: { src: '/bin/a.mp4', type: 'video' } }); return m.s.length === 1 && m.s[0].w === 1 && m.s[0].h === 300 && !m.pic && m.name === 'Mask'; })());
  ok('The parts of a screen are told apart by their number', json([E('scrPart("scr1__3")'), E('scrPart("scr_1")'), E('scrPart("main")')]) === json([['scr1', 2], ['scr_1', -1], ['main', -1]]) && E('scrPartId("a",0)') === 'a' && E('scrPartId("a",1)') === 'a__2');

  /* ---- the sums ---- */
  const map = (m, x, y) => { const v = m.slice(9, -1).split(',').map(Number), w = v[3] * x + v[7] * y + v[15]; return [(v[0] * x + v[4] * y + v[12]) / w, (v[1] * x + v[5] * y + v[13]) / w]; };
  const P = [.1, .05, -.08, .12, .02, -.1, .03, .04], m = E('pinCss')(1920, 1080, P), want = [[192, 54], [1920 * .92, 1080 * .12], [1920 * 1.02, 1080 * .9], [1920 * .03, 1080 * 1.04]];
  ok('Corner pin: each corner lands where it was dragged to', [[0, 0], [1920, 0], [1920, 1080], [0, 1080]].every((c, i) => { const q = map(m, c[0], c[1]); return near(q[0], want[i][0], .5) && near(q[1], want[i][1], .5); }), m);
  ok('...a plain shift stays straight', near(map(E('pinCss')(100, 100, [.1, .1, .1, .1, .1, .1, .1, .1]), 50, 50)[0], 60));
  const seam = (x) => [...E('seamCss')('right', 220).matchAll(/rgba\(0,0,0,([\d.]+)\) ([\d.]+)%/g)].map(q => [+q[1], +q[2]]);
  { const l = seam(); ok('Two faded edges give the light of one, all the way across', l.length === 17 && l.every((q, i) => near(Math.pow(1 - q[0], 2.2) + Math.pow(1 - l[16 - i][0], 2.2), 1, .01)) && l[0][0] === 1 && l[16][0] === 0, l); }
  { const g = E('maskSvg')({ s: [{ k: 'box', x: 10, y: 10, w: 80, h: 80, r: 10, f: 5 }, { k: 'oval', x: 0, y: 0, w: 50, h: 100, r: 0, f: 0 }] }, 1000, 500), i = E('maskSvg')({ s: [{ k: 'box', x: 0, y: 0, w: 50, h: 100, r: 0, f: 0 }], inv: true }, 1000, 500);
    ok('A mask drawn: a soft box with round corners, an oval', /<rect x="100" y="50" width="800" height="400" rx="40" filter="url\(#f0\)"/.test(g) && /feGaussianBlur stdDeviation="13"/.test(g) && /<ellipse cx="250" cy="250" rx="250" ry="250"\/>/.test(g), g); ok('...and turned around, the shapes cover', /<mask id="m">/.test(i) && /fill="#000"/.test(i) && /mask="url\(#m\)"/.test(i)); }

  /* ---- several displays ---- */
  T.go('pa', 0); T.screens(); await sleep(60); click(D.querySelector('[data-scr="wall"]')); await sleep(20);
  click($('shScrWide')); await sleep(10); menu(/side by side/); await sleep(30);
  ok('Another display: one wide picture, words whole in the middle', json(scr().wide) === json({ how: 'join', more: [''], over: 0, seam: 220 }) && scr().fit === 'wide', scr());
  const picks = () => all('.sh-scrn select[aria-label^="Display"]'); ok('...with a list for each display', picks().length === 2 && picks()[1].options.length === 5);
  slide(picks()[1], '3'); await sleep(20); ok('The second one is chosen', scr().wide.more[0] === '3' && !opened.length);
  click(all('.sh-scrn .dest .btn').find(b => b.textContent === 'Open')); await sleep(40); ok('Open: a window on each, the second its own part', opened.join() === 'wall>2,wall__2>3' && scr().on, opened);
  ok('...and it says Open', /Open/.test(D.querySelector('.sh-scrn .dest .st').textContent));
  slide(range('Shared edge'), 15, false); ok('Dragging the shared edge doesn\'t wait', scr().wide.over === 15); await sleep(120); ok('...the screens are told while it is dragged', sent().wide.over === 15); slide(range('Shared edge'), 20); await sleep(20); ok('...and it is kept', scr().wide.over === 20 && sent().wide.over === 20);
  range('Blend').dispatchEvent(new W.MouseEvent('dblclick', { bubbles: true })); ok('A double-click on a slider: as usual', scr().wide.seam === 220);
  click(D.querySelector('.sh-scrn [data-w="true"]')); await sleep(30); ok('One above the other', scr().wide.down === true); click(D.querySelector('.sh-scrn [data-w="false"]')); await sleep(30); ok('...and back', !('down' in scr().wide));
  opened.length = 0; cb(MON.filter(x => x.id !== 3)); await sleep(30); ok('One of its displays drops out: it says so', /Wall lost one of its displays/.test($('shToast').textContent), $('shToast').textContent);
  cb(MON); await until(() => opened.length, 2000); ok('...and when it is back, it opens again', opened.includes('wall__2>3'), opened);
  closed.length = 0; opened.length = 0; click(D.querySelector('.sh-scrn [data-w="same"]')); await sleep(40); ok('The same on each: no shared edge, the usual shape', json(scr().wide) === json({ how: 'same', more: ['3'] }) && !scr().fit && !all('.sh-sld').length);
  click($('shScrMore')); await sleep(30); slide(picks()[2], '4'); await sleep(30); ok('A third one', scr().wide.more.join() === '3,4' && opened.includes('wall__3>4'));
  closed.length = 0; click(all('.sh-scrn .dest .dn')[1].parentNode.querySelector('button')); await sleep(40); ok('One taken off: the last part closes and the others move up', scr().wide.more.join() === '4' && closed.join() === 'wall__3' && opened.slice(-2).join() === 'wall>2,wall__2>4', [closed, opened]);
  closed.length = 0; click(all('.sh-scrn .dest .btn').find(b => b.textContent === 'Close')); await sleep(40); ok('Close: all of them', closed.slice().sort().join() === 'wall,wall__2' && !scr().on, closed);
  click(all('.sh-scrn .dest .dn')[1].parentNode.querySelector('button')); await sleep(30); ok('With one display left it is an ordinary screen again', !scr().wide && !!$('shScrWide'));

  /* ---- a TV that comes back under another number (AirPlay) ---- */
  { const TV = (id, o) => Object.assign({ id, label: 'Hall TV (AirPlay)', width: 1920, height: 1080 }, o), base = MON.slice(), set = async (...l) => { MON.splice(0, MON.length, ...base, ...l); cb(MON.slice()); await sleep(20); }, was = json(scr()), D0 = () => scr().dest, opens = () => until(() => opened.length, 2000);
    await set(TV(9)); W.__ev('shEdit(()=>{ const s=shScrBy("wall"); s.dest.display="9"; s.on=true; shOpenDisplay(s); })'); await sleep(20); ok('Opened on a display: its name is kept with its number', D0().display === '9' && D0().name === 'Hall TV (AirPlay)' && normKeeps(), D0());
    await set(); ok('It is gone: said, and it waits', /Wall lost its display/.test($('shToast').textContent) && D0().display === '9'); opened.length = 0; await set(TV(12)); await opens(); ok('Back under another number: found by its name, and open again', D0().display === '12' && opened.join() === 'wall>12', [D0(), opened]);
    await set(); opened.length = 0; await set(TV(13), TV(14)); await sleep(700); ok('Two with that name: it never guesses', D0().display === '12' && !opened.length, [D0(), opened]);
    await set(TV(15, { pp: true })); await sleep(700); ok('ProPresenter\u2019s picture is on it: left alone', D0().display === '12' && !opened.length, [D0(), opened]); await set(TV(16, { primary: true })); await sleep(700); ok('...and never the computer\u2019s own main display', D0().display === '12' && !opened.length, [D0(), opened]);
    W.__ev('shDoc.screens.push(normScreen({id:"two",name:"Two",kind:"display",dest:{display:"17"}},2))'); await set(TV(17)); await sleep(700); ok('Another screen has it already: left alone', D0().display === '12' && !opened.length, [D0(), opened]); W.__ev('shDoc.screens=shDoc.screens.filter(s=>s.id!=="two")');
    await set(); W.__ev('shScrBy("wall").on=false'); await set(TV(18)); await sleep(700); ok('Closed by hand: its display is known again, and it stays closed', D0().display === '18' && !opened.length, [D0(), opened]);
    await set(); W.__ev('{ const s=shScrBy("wall"), w=' + was + '; s.dest=w.dest; s.on=w.on; }'); ok('A screen from before has no name, and is as it was', !('name' in N({ id: 'q', kind: 'display', dest: { display: '4' } }, 1).dest) && json(scr()) === was, scr());
    function normKeeps() { return N(JSON.parse(json(scr())), 1).dest.name === 'Hall TV (AirPlay)'; } }

  /* ---- corners and color ---- */
  click($('shScrAdj')); await sleep(20); const h = (i) => D.querySelector('.sh-pin .h[data-c="' + i + '"]'); h(1).focus(); key(h(1), 'ArrowLeft'); key(h(1), 'ArrowDown', { shiftKey: true }); await sleep(20);
  ok('The arrow keys move a corner one dot, with Shift ten', near(scr().adj[0].pin[2], -1 / 1920, 1e-4) && near(scr().adj[0].pin[3], 10 / 1080, 1e-4), scr().adj); ok('...it says where it is', /Top right: 1 px left, 10 px down/.test(top().querySelector('.hint').textContent), top().querySelector('.hint').textContent); ok('...and the screen has it', json(sent().adj) === json(scr().adj));
  D.querySelector('.sh-pin').getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 225, right: 400, bottom: 225 }); ptr(h(0), 'pointerdown', 0, 0); ptr(W, 'pointermove', 40, 45); ptr(W, 'pointerup', 40, 45); await sleep(20); ok('Dragged with the mouse', near(scr().adj[0].pin[0], .1) && near(scr().adj[0].pin[1], .2), scr().adj);
  ptr(h(0), 'pointerdown', 0, 0); ptr(W, 'pointermove', 4000, 4000); ptr(W, 'pointerup', 4000, 4000); ok('...never so far that the picture folds over', near(scr().adj[0].pin[0], .1), scr().adj);
  slide(range('Brightness'), 80); slide(range('Red'), 90); ok('Color', scr().adj[0].b === 80 && scr().adj[0].r === 90 && !!scr().adj[0].pin); click($('shAdjFlat')); ok('Corners as they were: the color stays', json(scr().adj) === json([{ b: 80, r: 90 }]), scr().adj);
  const pt = $('shAdjPat'); pt.checked = true; pt.dispatchEvent(new W.Event('change')); await sleep(20); ok('A grid on this screen while the window is open', json(last().pat) === json({ k: 'grid', s: ['wall'] })); click($('shAdjPlain')); ok('Color as usual: nothing is left', !scr().adj);
  done(); await sleep(20); ok('...gone when it closes', !('pat' in last()) && all('.lt-ask').length === 1); ok('The words were up all along', last().slide && last().slide.text === 'first words');

  /* ---- masks ---- */
  click($('shScrMask')); await sleep(20); click($('shMskAdd')); await sleep(10); menu(/^Rounded corners/); await sleep(20);
  ok('A ready-made mask', scr().masks.length === 1 && scr().mask === scr().masks[0].id && scr().masks[0].name === 'Rounded corners' && scr().masks[0].s[0].r === 6); ok('...the screen has it', sent().mask === scr().mask);
  click($('shMskOval')); await sleep(10); const q = () => scr().masks[0].s, node = (i) => all('.sh-msk .mo .q')[i]; ok('An oval more, and it is the one chosen', q().length === 2 && q()[1].k === 'oval' && node(1).classList.contains('on') && !all('.sh-sld').some(l => /Round corners/.test(l.textContent)));
  key(node(1), 'ArrowRight'); key(node(1), 'ArrowUp', { shiftKey: true }); ok('The arrow keys move it', q()[1].x === 30.5 && q()[1].y === 20, q()[1]);
  D.querySelector('.sh-msk .mo').getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 100 }); ptr(node(1), 'pointerdown', 100, 50); ptr(W, 'pointermove', 110, 60); ptr(W, 'pointerup', 110, 60); await sleep(10); ok('...and the mouse; near the middle it goes to the middle', near(q()[1].x, 35.95, 1) && q()[1].y === 30 || q()[1].y === 25, q()[1]);
  ptr(node(1).querySelector('.g'), 'pointerdown', 0, 0); ptr(W, 'pointermove', 20, 10); ptr(W, 'pointerup', 20, 10); await sleep(10); ok('Its corner changes its size', near(q()[1].w, 38.1) && q()[1].h === 60, q()[1]);
  slide(range('Soft edge'), 10); ok('A soft edge', q()[1].f === 10); click(D.querySelector('.sh-msk [data-inv="true"]')); await sleep(10); ok('Seen outside', scr().masks[0].inv === true); key(node(1), 'Delete'); await sleep(10); ok('Delete takes a shape off, not the mask', q().length === 1 && scr().masks.length === 1);
  const id = scr().mask; click(D.querySelector('.sh-msk [data-m="none"]')); await sleep(10); ok('No mask: it is remembered as none', scr().mask === '' && scr().masks.length === 1);
  done(); await sleep(20); click($('shSlkAdd')); await sleep(10); $('shAskT').value = 'Plain'; done(); await sleep(20); const look = T.doc().slooks[0]; ok('A saved look remembers the mask', look.set.wall.mask === '' && !('mask' in look.set.lob), look);
  click($('shScrMask')); await sleep(10); click(D.querySelector('.sh-msk [data-m="' + id + '"]')); done(); await sleep(20); const lk = () => all('.sh-slk').find(b => b.querySelector('b') && b.querySelector('b').textContent === 'Plain'); ok('...with another mask on, that look isn\'t the one', lk().getAttribute('aria-pressed') === 'false' && /Rounded corners/.test($('shScrMask').textContent)); click(lk()); await sleep(20); ok('...and choosing it takes the mask off', scr().mask === '' && lk().getAttribute('aria-pressed') === 'true');

  /* ---- test patterns ---- */
  click($('shScrTools')); menu(/^Test patterns/); await sleep(20); const box = (x) => top().querySelector('input[data-scr="' + x + '"]'); ok('Test patterns: the screen you are at, never the stream by itself', box('wall').checked && !box('main').checked && !box('lob').checked && top().querySelectorAll('[data-p]').length === 11);
  let n = posts.length; ok('...nothing is up before one is chosen', !('pat' in last())); click(top().querySelector('[data-p="bars"]')); await sleep(20); ok('Color bars', json(last().pat) === json({ k: 'bars', s: ['wall'] }) && posts.length > n);
  T.go('pa', 1); await sleep(20); ok('A slide put up meanwhile leaves it', last().slide.text === 'second words' && last().pat.k === 'bars'); box('lob').checked = true; box('lob').dispatchEvent(new W.Event('change')); await sleep(20); ok('Another screen as well', last().pat.s.join() === 'wall,lob');
  key(top(), 'Escape'); D.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(30); ok('Closed with Esc: off everywhere', !('pat' in last()) && last().slide.text === 'second words'); if (!all('.lt-ask').length) { T.screens(); await sleep(40); }

  /* ---- every screen in a window ---- */
  { const pop = new JSDOM('<!DOCTYPE html><html><head></head><body></body></html>', { url: 'http://localhost:7777/' }).window; let shut = false; const urls = []; pop.close = () => { shut = true; Object.defineProperty(pop, 'closed', { value: true, configurable: true }); }; Object.defineProperty(pop, 'closed', { value: false, configurable: true }); W.open = (u, k) => { urls.push(u + ' ' + k); return pop; };
    click($('shScrTools')); menu(/^All screens in a window/); await sleep(20); const b = () => [...pop.document.querySelectorAll('button')], src = b().map(x => x.querySelector('iframe').getAttribute('src'));
    ok('Every screen in a window: each one live', urls.join() === 'about:blank lt-look-all' && b().length === 3 && src.every(x => /^http:\/\/localhost:7777\/output\?/.test(x) && /via=look/.test(x)) && pop.ltLook === W.ltLook, [urls, src]); ok('...with their names', b().map(x => x.textContent).join() === scr('main').name + ',Wall,Lobby', b().map(x => x.textContent));
    b()[1].click(); ok('A click: that one alone', b().map(x => x.hidden).join() === 'true,false,true' && pop.document.getElementById('g').className === 'one'); b()[1].click(); ok('...and all of them again', b().every(x => !x.hidden));
    click(D.querySelector('.sh-pics [data-scr="wall"]')); await sleep(20); click($('shScrDark')); await sleep(30); ok('A screen gone black says so there', b()[1].textContent === 'Wall: black', b()[1].textContent); click($('shScrDark')); await sleep(20);
    W.dispatchEvent(new W.Event('pagehide')); ok('It closes with the console', shut); }
  W.close();

  /* ---- an output page ---- */
  const page = async (q, screen, more) => { const O = boot({}, 'http://localhost:7777/output?screen=' + q); await sleep(60); const X = Object.assign({ v: 1, seq: Date.now(), at: Date.now(), src: 'shows', slide: { id: 'a1', text: 'first words' }, bg: { src: '/bin/hills.jpg', type: 'image' }, themes: [{ id: 't1', name: 'Blue', size: 80 }], screens: [{ id: 'main' }, WALL(screen)] }, more); O.es.forEach(e => e.onmessage && e.onmessage({ data: JSON.stringify({ type: 'show', state: X }) })); await sleep(80); O.root = O.D.getElementById('output-root'); O.fix = O.D.getElementById('out-fix'); O.col = O.D.getElementById('out-col'); O.send = async (y) => { Object.assign(X, { seq: X.seq + 1 }, y); O.es.forEach(e => e.onmessage && e.onmessage({ data: JSON.stringify({ type: 'show', state: X }) })); await sleep(60); }; return O; };
  const JOIN = { wide: { how: 'join', more: ['3'], over: 10, seam: 220 }, fit: 'wide' }; let o = await page('wall', JOIN), seams = () => [...o.fix.querySelectorAll('.seam')];
  ok('The first display: the left of a picture that is wider than it', o.root.style.left === '0px' && o.root.style.width === '1900px' && o.root.style.height === '800px', o.root.getAttribute('style')); ok('...its right edge fades', seams().length === 1 && /right: ?0/.test(seams()[0].getAttribute('style')) && /width: ?100px/.test(seams()[0].getAttribute('style')), seams().map(x => x.getAttribute('style').slice(0, 120)));
  { const bg = [...o.D.querySelectorAll('#out-scaler .lt-el')].map(e => [parseFloat(e.style.left), parseFloat(e.style.width)]), w = bg.map(x => x[1]); ok('The background goes to the edges of the whole wall, the words stay in the middle', w.some(x => x > 2500) && bg.some(x => x[0] < -300) && w.some(x => x <= 1920), bg); }
  ok('The words are whole: fitted, not cut', /scale\(0\.7407/.test(o.D.getElementById('out-scaler').style.transform), o.D.getElementById('out-scaler').style.transform);
  await o.send({ screens: [{ id: 'main' }, WALL()] }); ok('Back to one display: everything as before', !o.root.getAttribute('style').replace(/[\s;]/g, '').match(/width|left/) && !seams().length, o.root.getAttribute('style')); o.W.close();
  o = await page('wall__2', JOIN); ok('The second display: the rest of it', o.root.style.left === '-900px' && o.root.style.width === '1900px' && seams().length === 1 && /left: ?0/.test(seams()[0].getAttribute('style')), o.root.getAttribute('style')); await o.send({ screens: [{ id: 'main' }, WALL({ wide: { how: 'join', more: ['3', '4'], over: 10, down: true } })] }); ok('...one above the other, the middle of three: both edges fade', o.root.style.top === '-720px' && o.root.style.height === '2240px' && o.root.style.width === '1000px' && seams().length === 2, o.root.getAttribute('style'));
  await o.send({ screens: [{ id: 'main' }, WALL({ wide: { how: 'same', more: ['3'] }, adj: [{}, { b: 80, g: 150, pin: [.1, 0, 0, 0, 0, 0, 0, 0] }] })] }); ok('The same on each: the whole picture, with its own corners and color', !o.root.style.width && /^matrix3d\(/.test(o.fix.style.transform) && /brightness\(0\.8\)/.test(o.col.style.filter) && /url\(.*outGainF/.test(o.col.style.filter) && /exponent="0\.667"/.test(o.D.getElementById('outGain').innerHTML), [o.fix.style.transform, o.col.style.filter]);
  await o.send({ screens: [{ id: 'main' }, WALL({ adj: [{ b: 80 }] })] }); ok('...the first one\'s are not the second\'s', !o.fix.style.transform && !o.D.getElementById('outGain') || /brightness/.test(o.col.style.filter)); o.W.close();
  // a video across two displays
  { const at = Date.now() - 5000; o = await page('wall', JOIN, { bg: { src: '/bin/sea.mp4', type: 'video', at } }); const v = o.D.querySelector('#out-scaler video'); let err = -3; const sk = [], real = () => (Date.now() - at) / 1000; Object.defineProperty(v, 'duration', { get: () => 60 }); Object.defineProperty(v, 'currentTime', { get: () => real() + err, set: (x) => { err = x - real(); sk.push(x); } });
    v.dispatchEvent(new o.W.Event('loadedmetadata')); ok('A video on a joined screen is where the clock says, however late the page came', Math.abs(err) < .05 && sk.length === 1, [err, sk]); err = .06; await sleep(450); ok('...a little ahead: it runs slower until it is right, without a jump', v.playbackRate < 1 && v.playbackRate >= .8 && sk.length === 1, [v.playbackRate, err, sk]); err = -.05; await sleep(300); ok('...a little behind: faster', v.playbackRate > 1 && v.playbackRate <= 1.2, v.playbackRate); err = 0; await sleep(300); ok('...right: at its own speed', v.playbackRate === 1, v.playbackRate); err = .06; await sleep(300);
    await o.send({ screens: [{ id: 'main' }, WALL()] }); await sleep(300); ok('...on an ordinary screen a video just plays', v.playbackRate === 1 || !o.D.contains(v), v.playbackRate); o.W.close(); }
  o = await page('wall', { masks: [{ id: 'k1', name: 'Round', s: [{ k: 'oval', x: 20, y: 0, w: 60, h: 100 }] }], mask: 'k1' }); const st = () => o.root.getAttribute('style') || ''; ok('A mask on the page', /mask-image: ?url\("?data:image\/svg\+xml/.test(st()) || /svg/.test(String(o.root.style.maskImage)), st().slice(0, 200));
  await o.send({ pat: { k: 'grid', s: ['wall'] } }); const c = () => o.D.getElementById('outPat'); ok('A test pattern covers it, with its name and size', !!c() && c()._x.texts.includes('Wall') && c()._x.texts.some(t => /1000 . 800/.test(t)), c() && c()._x.texts); await o.send({ pat: { k: 'grid', s: ['lob'] } }); ok('...one for another screen doesn\'t', !c()); await o.send({ pat: { k: 'flash', s: ['wall'] } }); ok('The flash', !!c()); await o.send({ pat: undefined }); ok('...gone', !c()); o.W.close();
  o = await page('main', {}, { pat: { k: 'bars', s: ['wall'] } }); ok('The stream is as it always was', !o.fix.getAttribute('style') && !o.col.getAttribute('style') && !c(), [o.fix.getAttribute('style'), o.col.getAttribute('style')]); o.W.close();
  ok('No errors', !errors.length, errors.slice(0, 5));
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  the test itself: ' + (e && e.stack || e)); process.exit(1); });
