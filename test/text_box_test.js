// The graphic's TEXT BOX (v1.33.0): the words get a box of their own inside the graphic.
//
// Click (no drag) the words of the graphic that is already selected and its text box shows on
// Preview: a blue frame with eight handles ("set by the padding" until it is its own). A drag
// inside it moves the box, an edge or a handle resizes it; it stays inside the graphic, snaps
// to the graphic's centre and edges and to where the padding puts the words (Alt places
// freely), and Text size fits the words to it. The box is kept as parts of the graphic
// (box.tbox: x, y, w, h), so it keeps its place when the graphic is moved or resized. Esc, a
// press outside it, or another layer goes back to the whole graphic; the arrow keys move it,
// Delete removes it (never the layer). The inspector's Text box rows and the right-click
// menu's Text > Text box do the same. All of it stays on Preview until Take, and Undo puts
// each step back.
const { JSDOM } = require('jsdom');
const path = require('path');
const html = require('fs').readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');

let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || !extra ? '' : '   -> ' + extra)); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await sleep(20); } return false; }
const near = (a, b, e) => Math.abs(a - b) <= (e || 0.0006);

// the configuration, made by the engine itself: a verse (typed in), a name, a picture
const mk = new JSDOM(html, { url: 'http://localhost:7777/output', runScripts: 'dangerously', beforeParse(w) {
  w.ResizeObserver = class { observe() {} }; w.EventSource = class { close() {} }; w.fetch = () => new Promise(() => {}); } });
const MW = mk.window;
const cfg = MW.defaultConfig();
const sc = cfg.elements.find(e => e.type === 'scripture');
Object.assign(sc, { id: 'sc', name: 'Scripture', layout: { x: 400, y: 720, w: 1100, h: 280 }, source: { kind: 'manual' },
  content: Object.assign({}, sc.content, { ref: 'John 1:5', body: 'The light shines in the darkness.' }) });
Object.assign(sc.box, { accent: false, padX: 40, padY: 30, textX: 12, textY: -6 });
const nm = MW.createElement('name');
Object.assign(nm, { id: 'nm', name: 'Pastor', layout: { x: 100, y: 100, w: 600, h: 160 }, visible: true, source: { kind: 'manual' },
  content: { name: 'Pastor Mike', title: 'Senior Pastor' } });
Object.assign(nm.box, { accent: false, padX: 30, padY: 20 });
const pic = MW.createElement('media');
Object.assign(pic, { id: 'pic', name: 'Picture', layout: { x: 1300, y: 80, w: 500, h: 300 }, visible: true, source: { kind: 'manual' } });
cfg.elements = [sc, nm, pic];
const seed = JSON.stringify(cfg);
MW.close();

const errors = [];
const dom = new JSDOM(html, {
  url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
  beforeParse(w) {
    w.localStorage.setItem('pplt.preview.v2', seed);
    w.localStorage.setItem('pplt.program.v2', seed);
    w.LT_PP_HOME = null;
    w.ResizeObserver = class { observe() {} };
    w.EventSource = class { constructor() {} close() {} };
    w.requestAnimationFrame = (c) => setTimeout(c, 0);
    w.confirm = () => true; w.alert = () => {};
    w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
    w.Element.prototype.scrollIntoView = function () {};
    const mon = (el) => el.id === 'pvMon' || el.id === 'pgMon';
    Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return mon(this) ? 960 : 0; } });
    Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', { configurable: true, get() { return mon(this) ? 540 : 0; } });
    w.fetch = () => Promise.reject(new Error('offline'));
    w.console.error = (...a) => errors.push(a.join(' ')); w.onerror = (m) => errors.push(String(m));
  }
});
const W = dom.window, D = W.document;
const $ = (id) => D.getElementById(id);
const PV = () => JSON.parse(W.localStorage.getItem('pplt.preview.v2'));
const PG = () => W.localStorage.getItem('pplt.program.v2');
const elOf = (id) => PV().elements.find(e => e.id === id);
const roots = () => [...D.querySelectorAll('#pv-scaler .lt-el')];
const rootOf = (id) => roots()[PV().elements.findIndex(e => e.id === id)];
const selId = () => { const r = D.querySelector('.elrow.sel'); return r && r.getAttribute('data-el'); };
const frame = () => D.querySelector('#pv-scaler .tbox-sel');
const ev = (n, type, o) => n.dispatchEvent(new W.MouseEvent(type, Object.assign({ bubbles: true, cancelable: true, button: 0 }, o || {})));
const key = (k, o) => { const t = (o && o.target) || $('pvMon');
  t.dispatchEvent(new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o || {}))); };
// Preview is 960 x 540 on screen: half the stage
const scr = (x, y) => ({ clientX: x / 2, clientY: y / 2 });
// a press, a drag and a release on a layer, in stage pixels (the layer has the pointer
// captured, so the move and the release go to it)
async function drag(id, x, y, dx, dy, o) {
  const r = rootOf(id);
  ev(r, 'pointerdown', Object.assign(scr(x, y), o || {}));
  if (dx || dy) {
    ev(r, 'pointermove', Object.assign(scr(x + dx / 2, y + dy / 2), o || {}));
    ev(r, 'pointermove', Object.assign(scr(x + dx, y + dy), o || {}));
  }
  ev(r, 'pointerup', Object.assign(scr(x + dx, y + dy), o || {}));
  await sleep(50);
}
const click = (id, x, y, o) => drag(id, x, y, 0, 0, o);
const tb = (id) => (elOf(id).box || {}).tbox;
const menus = () => [...D.querySelectorAll('.ctx-menu')];
const top = () => menus()[menus().length - 1];
const itemId = (idv, m) => (m || menus()[0] || D).querySelector('.ctx-it[data-ctx="' + idv + '"]');
async function pick(pathv) {
  let m = menus()[0];
  for (let i = 0; i < pathv.length; i++) {
    const b = itemId(pathv[i], m);
    if (!b) throw new Error('no menu item ' + pathv[i] + ' in [' + [...m.querySelectorAll('.ctx-it')].map(x => x.getAttribute('data-ctx')).join(' | ') + ']');
    if (i < pathv.length - 1) { ev(b, 'mouseover'); b.dispatchEvent(new W.MouseEvent('mouseenter')); await sleep(130); m = top(); }
    else { ev(b, 'click'); await sleep(60); }
  }
}

(async () => {
  await until(() => D.querySelector('.elrow'), 4000);
  await sleep(400);
  $('pv-scaler').getBoundingClientRect = () => ({ left: 0, top: 0, width: 960, height: 540, right: 960, bottom: 540, x: 0, y: 0 });
  const program0 = PG();

  /* ---- picking it ---- */
  // the verse's words: the graphic (400, 720, 1100 x 280) inside its padding (40, 30), moved 12 / -6
  // = 452, 744, 1020 x 220
  ev(D.querySelector('.elrow[data-el="nm"] .nm'), 'click'); await sleep(60);
  await click('sc', 900, 850);
  ok('a click on the words of a graphic that is not selected selects the graphic, not its text box', selId() === 'sc' && !frame(), selId());
  await click('sc', 900, 850);
  ok('a second click on its words picks its text box: a frame on Preview', !!frame());
  ok('...labelled as set by the padding, with eight handles', /set by the padding/.test(frame().textContent) && frame().querySelectorAll('i').length === 8 && !frame().classList.contains('own'),
     frame().textContent);
  ok('...where the padding and Move text put the words', frame().style.left === '452px' && frame().style.top === '744px' &&
     frame().style.width === '1020px' && frame().style.height === '220px', [frame().style.left, frame().style.top, frame().style.width, frame().style.height].join(','));
  ok('...nothing is written by picking it', tb('sc') === undefined);
  ok('...and the inspector\'s Text box rows say so', !!D.querySelector('.tboxrow.psel') && /Done/.test(D.querySelector('.tboxrow .tb-edit').textContent));

  /* ---- moving it ---- */
  await drag('sc', 900, 850, -40, 20, { altKey: true });
  let t = tb('sc');
  ok('a drag inside it moves it, and writes the text box', !!t && near(t.x, (452 - 400 - 40) / 1100) && near(t.y, (744 - 720 + 20) / 280) &&
     near(t.w, 1020 / 1100) && near(t.h, 220 / 280), JSON.stringify(t));
  ok('...Move text is folded into it', elOf('sc').box.textX === undefined && elOf('sc').box.textY === undefined);
  ok('...the frame is its own now', frame() && frame().classList.contains('own') && /^Text box$/.test(frame().firstChild.textContent));
  const content = () => rootOf('sc').querySelector('.lt-content');
  ok('...and the words sit in it: no padding, placed as parts of the graphic', content().hasAttribute('data-tbox') && content().style.padding === '0px' &&
     content().style.left === (Math.round(t.x * 100000) / 1000) + '%', content().style.left);
  ok('...the graphic itself did not move', JSON.stringify(elOf('sc').layout) === JSON.stringify({ x: 400, y: 720, w: 1100, h: 280 }));
  ok('...and Program is untouched', PG() === program0);

  // it stays inside the graphic
  await drag('sc', 900, 850, -600, 400, { altKey: true });
  t = tb('sc');
  ok('dragged far, it stays inside the graphic', near(t.x, 0) && near(t.y + t.h, 1), JSON.stringify(t));
  // it snaps: its centre onto the graphic's centre
  // the box is 1020 of the graphic's 1100 wide, at its left edge: 36 more puts its centre 4 short
  await drag('sc', 700, 900, 36, -4);
  t = tb('sc');
  ok('a move near the graphic\'s centre snaps the box\'s centre onto it', near(t.x + t.w / 2, 0.5, 0.0002), JSON.stringify(t));
  await drag('sc', 950, 900, 6, 0, { altKey: true });
  t = tb('sc');
  ok('...Alt places freely', !near(t.x + t.w / 2, 0.5, 0.0002), JSON.stringify(t));

  /* ---- resizing it ---- */
  let before = tb('sc');
  let bx = 400 + (before.x + before.w) * 1100, by = 720 + (before.y + before.h) * 280;
  await drag('sc', bx, by, -200, -60, { altKey: true });
  t = tb('sc');
  ok('the bottom-right handle resizes it from that corner', near(t.x, before.x) && near(t.y, before.y) &&
     near(t.w, before.w - 200 / 1100) && near(t.h, before.h - 60 / 280), JSON.stringify(before) + ' -> ' + JSON.stringify(t));
  before = tb('sc');
  const lx = 400 + before.x * 1100, my = 720 + (before.y + before.h / 2) * 280;
  await drag('sc', lx, my, 50, 0, { altKey: true });
  t = tb('sc');
  ok('its left edge resizes it from the left: the right edge stays', near(t.x, before.x + 50 / 1100) && near(t.x + t.w, before.x + before.w), JSON.stringify(t));
  before = tb('sc');
  await drag('sc', 400 + (before.x + before.w) * 1100, 720 + (before.y + before.h / 2) * 280, -5000, 0, { altKey: true });
  t = tb('sc');
  ok('it never gets smaller than its smallest size', near(t.w, 0.04, 0.0002) && near(t.x, before.x), JSON.stringify(t));
  before = tb('sc');
  // its right edge, dragged to 4 short of where the right padding starts
  const re = 400 + (before.x + before.w) * 1100;
  await drag('sc', re, 720 + (before.y + before.h / 2) * 280, (400 + 1100 - 40 - 4) - re, 0);
  t = tb('sc');
  ok('a dragged edge snaps to where the padding puts the words', near(t.x + t.w, 1 - 40 / 1100, 0.0002) && near(t.x, before.x), JSON.stringify(t));

  /* ---- the keyboard ---- */
  before = tb('sc');
  key('ArrowRight'); await sleep(40);
  ok('→ moves it one stage pixel right', near(tb('sc').x, before.x + 1 / 1100, 0.0002) && near(tb('sc').w, before.w), JSON.stringify(tb('sc')));
  key('ArrowUp', { shiftKey: true }); await sleep(40);
  ok('Shift+↑ moves it ten up', near(tb('sc').y, Math.max(0, before.y - 10 / 280), 0.0002), JSON.stringify(tb('sc')));
  ok('...the graphic stays put', JSON.stringify(elOf('sc').layout) === JSON.stringify({ x: 400, y: 720, w: 1100, h: 280 }));
  const tbKept = JSON.stringify(tb('sc'));
  key('z', { ctrlKey: true }); await sleep(60);
  ok('Undo puts the last move back', JSON.stringify(tb('sc')) !== tbKept);
  key('y', { ctrlKey: true }); await sleep(60);
  ok('...and Redo brings it again', JSON.stringify(tb('sc')) === tbKept, JSON.stringify(tb('sc')));
  key('Escape'); await sleep(40);
  ok('Esc lets go of the text box: the whole graphic is picked again', !frame() && selId() === 'sc');
  key('ArrowRight'); await sleep(40);
  ok('...and the arrows move the graphic again', elOf('sc').layout.x === 401 && JSON.stringify(tb('sc')) === tbKept, elOf('sc').layout.x);
  ok('...its text box keeps its place in it', JSON.stringify(tb('sc')) === tbKept);
  key('ArrowLeft'); await sleep(40);

  // a press outside it, on another layer, goes back to the whole graphic
  const mid = () => { const c = tb('sc'); return [400 + (c.x + c.w / 2) * 1100, 720 + (c.y + c.h / 2) * 280]; };
  await click('sc', ...mid());
  ok('a click on the words of the selected graphic picks the text box again', !!frame());
  await click('nm', 300, 160);
  ok('a press on another layer lets go and picks that layer', !frame() && selId() === 'nm', selId());

  /* ---- the inspector ---- */
  ev(D.querySelector('.elrow[data-el="sc"] .nm'), 'click'); await sleep(80);
  const rowv = () => D.querySelector('.tboxrow');
  ok('the inspector has a Text box row with its four sizes', !!rowv() && ['tboxX', 'tboxY', 'tboxW', 'tboxH'].every(k => rowv().querySelector('[data-lay="' + k + '"]')));
  const w = rowv().querySelector('[data-lay="tboxW"]');
  w.value = '50'; w.dispatchEvent(new W.Event('input', { bubbles: true })); await sleep(60);
  ok('its width slider sets the width, as a part of the graphic', near(tb('sc').w, 0.5), JSON.stringify(tb('sc')));
  ev(rowv().querySelector('.tb-edit'), 'click'); await sleep(60);
  ok('Edit on Preview shows the text box', !!frame() && /Done/.test(rowv().querySelector('.tb-edit').textContent));
  ev(rowv().querySelector('.tb-edit'), 'click'); await sleep(60);
  ok('...Done lets go of it', !frame());
  const back = [...rowv().querySelectorAll('button')].find(b => /Use the padding/.test(b.textContent));
  ev(back, 'click'); await sleep(80);
  ok('Use the padding removes the text box', tb('sc') === undefined && !rowv().querySelector('[data-lay="tboxW"]'));
  key('z', { ctrlKey: true }); await sleep(80);
  ok('...and Undo brings it back', near((tb('sc') || {}).w || 0, 0.5));

  /* ---- Delete removes the box, never the layer ---- */
  ev(rowv().querySelector('.tb-edit'), 'click'); await sleep(60);
  key('Delete'); await sleep(80);
  ok('Delete with the text box picked removes the box, not the layer', tb('sc') === undefined && !!elOf('sc'));
  ok('...it stays picked, showing where the padding puts the words', !!frame() && /set by the padding/.test(frame().textContent));
  key('Escape'); await sleep(40);

  /* ---- the right-click menu ---- */
  ev(rootOf('sc'), 'contextmenu', Object.assign(scr(900, 850), { button: 2 })); await sleep(60);
  await pick(['text', 'text-box', 'text-box-edit']);
  ok('right-click › Text › Text box › Move or resize it on Preview picks it', !!frame());
  await drag('sc', 900, 850, 30, 0, { altKey: true });
  ok('...and a drag writes it', !!tb('sc'));
  ev(rootOf('sc'), 'contextmenu', Object.assign(scr(900, 850), { button: 2 })); await sleep(60);
  await pick(['text', 'text-box', 'text-box-reset']);
  ok('...Remove it (use the padding) takes it away', tb('sc') === undefined);

  key('Escape'); await sleep(40);
  /* ---- a picture has none ---- */
  ev(D.querySelector('.elrow[data-el="pic"] .nm'), 'click'); await sleep(60);
  await click('pic', 1500, 200); await click('pic', 1500, 200);
  ok('a picture layer has no text box to pick', !frame() && !D.querySelector('.tboxrow'));

  /* ---- Take ---- */
  ev(D.querySelector('.elrow[data-el="sc"] .nm'), 'click'); await sleep(60);
  ev(D.querySelector('.tboxrow .tb-edit'), 'click'); await sleep(60);
  await drag('sc', 900, 850, -30, 0, { altKey: true });
  const want = JSON.stringify(tb('sc'));
  ok('Program still has no text box before Take', !/tbox/.test(PG()));
  D.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true })); await sleep(300);
  const pg = JSON.parse(PG()).elements.find(e => e.id === 'sc');
  ok('Take puts the text box on Program', JSON.stringify(pg.box.tbox) === want, JSON.stringify(pg.box.tbox));

  /* ---- the output page draws it ---- */
  const out = new JSDOM(html, { url: 'http://localhost:7777/output', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
    w.localStorage.setItem('pplt.program.v2', PG());
    w.ResizeObserver = class { observe() {} }; w.EventSource = class { close() {} }; w.fetch = () => new Promise(() => {});
    w.requestAnimationFrame = (c) => setTimeout(c, 0);
    w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; }; } });
  await sleep(700);
  const oc = out.window.document.querySelector('.lt-content[data-tbox]');
  const tw = JSON.parse(want);
  ok('the OBS output places the words in the same box', !!oc && oc.style.width === (Math.round(tw.w * 100000) / 1000) + '%' &&
     oc.style.left === (Math.round(tw.x * 100000) / 1000) + '%', oc && [oc.style.left, oc.style.width].join(','));
  out.window.close();

  ok('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(`\nTEXT-BOX RESULT  pass=${pass}  fail=${fail}`);
  dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
