// Which layer a press on Preview grabs, and ProPresenter's F1 / F2 with the console in front (v1.23.1).
//
// A full-screen layer on top (a snowfall loop, an edge frame) used to take every press on
// Preview: its box was the topmost, so the lower third picked in the Layers list could not
// be dragged, and the verse and the reference list under the snow could not be clicked.
// Now a press goes to:
//   1. the selected layer, on a corner handle or inside its box (unless it fills the frame),
//   2. else the topmost showing layer under the pointer that does not fill the frame,
//   3. else a full-screen selected layer under the pointer,
//   4. else the topmost box, as before.
// Right-click picks the same way.
//
// F2 / F1: ProPresenter hears its keys only while its own window is in front. F2 pressed with
// the console in front went nowhere, so ProPresenter (and therefore OBS) kept the verse up.
// The console now passes F2 on as ProPresenter's Clear Slide (GET /v1/clear/layer/slide), and
// F1 as the app's Clear All (every layer, and the verse list).
const { JSDOM } = require('jsdom');
const path = require('path');
const html = require('fs').readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');

let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || !extra ? '' : '   -> ' + extra)); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await sleep(20); } return false; }

// the configuration, made by the engine itself: the layers of the operator's screenshot,
// back to front - an edge frame, the reference list, the verse, and a snowfall loop on top
const mk = new JSDOM(html, { url: 'http://localhost:7777/output', runScripts: 'dangerously', beforeParse(w) {
  w.ResizeObserver = class { observe() {} }; w.EventSource = class { close() {} }; w.fetch = () => new Promise(() => {}); } });
const MW = mk.window;
const cfg = MW.defaultConfig();
const media = (id, name) => { const m = MW.createElement('media');
  Object.assign(m, { id, name, layout: { x: 0, y: 0, w: 1920, h: 1080 }, visible: true, clearImmune: true, ppMatch: '' }); return m; };
const frame = media('frame', 'Crimson frame');
const snow = media('snow', 'Snowfall layer');
const list = MW.createElement('name');
Object.assign(list, { id: 'list', name: 'Reference list', layout: { x: 100, y: 100, w: 400, h: 300 }, visible: true });
const sc = cfg.elements.find(e => e.type === 'scripture');
// the verse typed in (manual), so it shows whatever ProPresenter does: this rig is about picking
Object.assign(sc, { id: 'sc', name: 'Scripture', layout: { x: 400, y: 720, w: 1100, h: 280 }, source: { kind: 'manual' },
  content: Object.assign({}, sc.content, { ref: 'John 1:5', body: 'The light shines in the darkness.' }) });
// and a lower third fed by ProPresenter whose slide isn't live: off on Preview, as on Program,
// until it is selected (then it shows its example words, marked so)
const nm = MW.createElement('name');
Object.assign(nm, { id: 'nm', name: 'Pastor', layout: { x: 1400, y: 60, w: 400, h: 140 }, visible: true, source: { kind: 'live' } });
cfg.elements = [frame, list, sc, nm, snow];
cfg.conn = Object.assign({}, cfg.conn, { host: '127.0.0.1', port: 51242 });
const seed = JSON.stringify(cfg);
MW.close();

const errors = [], pp = [];
let clearOk = true;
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
    const J = (o, st) => Promise.resolve({ ok: (st || 200) < 300, status: st || 200, headers: { get: () => null },
      json: () => Promise.resolve(o), text: () => Promise.resolve(JSON.stringify(o)) });
    w.fetch = (u) => {
      const s = decodeURIComponent(String(u));
      const m = /\/v1\/clear\/layer\/([a-z_]+)/.exec(s);
      if (m) { pp.push(m[1]); return clearOk ? J({}) : J({}, 500); }
      if (/\/pp\?/.test(s)) return Promise.reject(new Error('offline'));
      return J({});
    };
    w.console.error = (...a) => errors.push(a.join(' ')); w.onerror = (m) => errors.push(String(m));
  }
});
const W = dom.window, D = W.document;
const $ = (id) => D.getElementById(id);
const PV = () => JSON.parse(W.localStorage.getItem('pplt.preview.v2'));
const lay = (id) => { const l = PV().elements.find(e => e.id === id).layout; return [l.x, l.y, l.w, l.h].join(','); };
const roots = () => [...D.querySelectorAll('#pv-scaler .lt-el')];
const rootOf = (id) => roots()[PV().elements.findIndex(e => e.id === id)];
const selId = () => { const r = D.querySelector('.elrow.sel'); return r && r.getAttribute('data-el'); };
const ev = (n, type, o) => n.dispatchEvent(new W.MouseEvent(type, Object.assign({ bubbles: true, cancelable: true, button: 0 }, o || {})));
const key = (k, o) => { const t = (o && o.target) || D.body;
  t.dispatchEvent(new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o || {}))); };
// Preview at half size: a screen pixel is two stage pixels
const scr = (x, y) => ({ clientX: x / 2, clientY: y / 2 });
// press where the browser would put it: on the topmost box, the snowfall loop
async function press(x, y, dx, dy, o) {
  const top = rootOf('snow');
  ev(top, 'pointerdown', Object.assign(scr(x, y), o || {}));
  if (dx || dy) {
    // the press's layer has the pointer captured, so the rest of the drag goes to it
    const t = rootOf(selId()) || top;
    ev(t, 'pointermove', Object.assign(scr(x + dx / 2, y + dy / 2), o || {}));
    ev(t, 'pointermove', Object.assign(scr(x + dx, y + dy), o || {}));
    ev(t, 'pointerup', Object.assign(scr(x + dx, y + dy), o || {}));
  } else ev(top, 'pointerup', scr(x, y));
  await sleep(40);
}

(async () => {
  await until(() => D.querySelector('.elrow'), 4000);
  await sleep(400);
  $('pv-scaler').getBoundingClientRect = () => ({ left: 0, top: 0, width: 960, height: 540, right: 960, bottom: 540, x: 0, y: 0 });
  const up = (id) => rootOf(id).style.opacity === '1';
  const vis = PV().elements.map(e => e.id + ':' + (up(e.id) ? 'up' : 'down')).join(' ');
  ok('the test rig: five layers on Preview, four showing, the snowfall loop on top', roots().length === 5 &&
     vis === 'frame:up list:up sc:up nm:down snow:up' && roots()[4] === rootOf('snow'), vis);
  const snowL = lay('snow'), frameL = lay('frame');

  /* ---- clicking what is under the snow ---- */
  await press(900, 850);
  ok('clicking the verse under a full-screen snowfall loop selects the verse', selId() === 'sc', selId());
  await press(300, 250);
  ok('...and clicking the reference list selects the list', selId() === 'list', selId());
  await press(1700, 300);
  ok('clicking where only full-screen layers are selects the topmost of them (the snow)', selId() === 'snow', selId());
  await press(900, 850);
  ok('with the snow selected, a click on the verse still picks the verse', selId() === 'sc', selId());
  ok('nothing moved on a click', lay('sc') === '400,720,1100,280' && lay('snow') === snowL && lay('frame') === frameL);

  /* ---- dragging the selected layer out from under the snow ---- */
  ev(D.querySelector('.elrow[data-el="list"] .nm'), 'click'); await sleep(40);
  ok('the reference list is picked in the Layers list', selId() === 'list', selId());
  await press(300, 250, 200, 100);
  ok('a drag inside its box moves the list, though the snow is on top', lay('list') === '300,200,400,300', lay('list'));
  ok('...the snow and the frame stay where they were', lay('snow') === snowL && lay('frame') === frameL);
  ok('...and the list stays selected', selId() === 'list', selId());

  /* ---- the selected layer wins where layers overlap ---- */
  // put the list over the verse: the list (selected) and the verse both under (700, 800)
  await press(500, 350, 200, 500);
  ok('the list is dragged over the verse', lay('list') === '500,700,400,300', lay('list'));
  await press(700, 800, 0, -100);
  ok('where the selected list overlaps the verse, the drag moves the list', lay('list') === '500,600,400,300' && lay('sc') === '400,720,1100,280',
     lay('list') + ' / ' + lay('sc'));
  await press(1300, 900);
  ok('a press on the verse outside the selected list picks the verse', selId() === 'sc', selId());

  /* ---- a corner handle of the selected layer, under the snow ---- */
  await press(1500, 1000, -100, -60);
  ok('the selected verse\'s corner handle resizes it, though the snow is on top', lay('sc') === '400,720,1000,220', lay('sc'));

  /* ---- right-click picks the same way ---- */
  const rc = rootOf('snow');
  ev(rc, 'pointerdown', Object.assign(scr(700, 700), { button: 2 }));
  ev(rc, 'contextmenu', Object.assign(scr(700, 700), { button: 2 })); await sleep(60);
  const menu = D.querySelector('.ctx-menu');
  ok('right-clicking the list under the snow opens the list\'s menu', !!menu && /Reference list/.test(menu.querySelector('.ctx-h').textContent) && selId() === 'list',
     menu && menu.querySelector('.ctx-h').textContent);
  key('Escape', { target: menu || D.body }); await sleep(30);

  /* ---- a layer that is not showing is never picked through the snow ---- */
  ev(D.querySelector('.elrow[data-el="sc"] .nm'), 'click'); await sleep(40);
  ev([...D.querySelectorAll('.elrow[data-el="list"] .lhead button')].find(b => /click to (hide|show)/.test(b.title)), 'click'); await sleep(80);
  ok('the list is switched off with its eye', PV().elements.find(e => e.id === 'list').visible === false && rootOf('list').style.opacity === '0');
  await press(700, 700);
  ok('...and a press where it is (but not showing) does not pick it through the snow', selId() === 'snow', selId());
  ev([...D.querySelectorAll('.elrow[data-el="list"] .lhead button')].find(b => /click to (hide|show)/.test(b.title)), 'click'); await sleep(80);

  /* ---- a live-fed layer whose slide isn't live ---- */
  await press(1600, 130);
  ok('a lower third whose slide isn\'t live is off on Preview, and a press there picks the snow', !up('nm') && selId() === 'snow', selId());
  ev(D.querySelector('.elrow[data-el="nm"] .nm'), 'click'); await sleep(60);
  ok('picked in the Layers list, it shows its example words, marked as not on air', up('nm') && rootOf('nm').classList.contains('lt-ex'));
  await press(1600, 130);
  ok('...and now a press on it picks it, though the snow is on top', selId() === 'nm', selId());
  await press(1700, 600);
  ok('picking something else puts it off Preview again', selId() === 'snow' && !up('nm'), selId());

  /* ---- F2 / F1 with the console in front ---- */
  pp.length = 0;
  key('F2');
  await until(() => pp.length, 1000); await sleep(40);
  ok('F2 in the console sends ProPresenter its Clear Slide', pp.join(',') === 'slide', pp.join(','));
  ok('...and says so in the Take caption', /Clear Slide \(F2\): taken down on air and sent to ProPresenter/.test(D.querySelector('.tb-cap').textContent), D.querySelector('.tb-cap').textContent);
  pp.length = 0;
  key('F2', { repeat: true }); key('F2', { shiftKey: true }); key('F2', { ctrlKey: true }); await sleep(80);
  ok('a held-down F2 or F2 with a modifier sends nothing', pp.length === 0, pp.join(','));
  pp.length = 0;
  const inp = D.querySelector('input[type="text"], input:not([type])');
  key('F2', { target: inp || D.body }); await until(() => pp.length, 1000);
  ok('F2 works while a field has the keyboard too', pp.join(',') === 'slide', pp.join(','));
  clearOk = false; pp.length = 0;
  key('F2'); await until(() => pp.length, 1000); await sleep(60);
  ok('when ProPresenter does not answer, the caption says so, and that it came down on air anyway', /taken down on air .*ProPresenter did not answer/.test(D.querySelector('.tb-cap').textContent), D.querySelector('.tb-cap').textContent);
  clearOk = true;

  pp.length = 0;
  key('F1'); await until(() => pp.length >= 7, 1000); await sleep(40);
  ok('F1 in the console is the app\'s Clear All: every ProPresenter layer', ['slide', 'media', 'props', 'messages', 'announcements', 'audio', 'video_input'].every(l => pp.includes(l)) && pp.length === 7, pp.join(','));
  pp.length = 0;
  key('F1'); await sleep(80);
  ok('...a second F1 within half a second does nothing more (the global key and the page never both act)', pp.length === 0, pp.join(','));

  key('?'); await sleep(60);
  const sheet = D.querySelector('.kbd-list');
  ok('the shortcuts sheet lists F2 and F1 with this window in front', !!sheet && /Clear slide/.test(sheet.textContent) && /F2/.test(sheet.textContent) && /F1/.test(sheet.textContent));

  ok('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  dom.window.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
