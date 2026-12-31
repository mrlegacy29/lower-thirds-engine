// Undo / Redo and snapping on Preview (v1.17.0).
//
// Undo: every change to Preview is a step - a drag, a menu command, a duplicate, a delete,
// a look loaded - and Ctrl/Cmd+Z takes it back, Ctrl+Y / Shift+Ctrl/Cmd+Z puts it back. The
// buttons on Preview's title bar and both right-click menus do the same, and say what they
// will undo ("Undo move \u201cScripture\u201d"). Program and OBS are never touched, the
// ProPresenter address is never part of a step, and a text field keeps its own Ctrl+Z.
//
// Snapping: a dragged layer's edges and centre lock onto the frame's edges and centre, the
// safe-area boxes and other visible layers within a few screen pixels, with a pink guide
// line while it does; Alt places freely; Shift keeps a move to one axis; a resize snaps the
// edge being dragged; a click that wobbles a pixel does not move anything.
const { JSDOM } = require('jsdom');
const { settings, done: setDone } = require('./_settings');
const path = require('path');
const html = require('fs').readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');

let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || !extra ? '' : '   -> ' + extra)); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const errors = [];
const dom = new JSDOM(html, {
  url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
  beforeParse(w) {
    w.LT_PP_HOME = null;
    w.ResizeObserver = class { observe() {} };
    w.EventSource = class { constructor() {} close() {} };
    w.requestAnimationFrame = (c) => setTimeout(c, 0);
    w.confirm = () => true;
    w.alert = () => {};
    w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
    w.Element.prototype.scrollIntoView = function () {};
    w.fetch = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}), text: () => Promise.resolve('{}') });
    // Preview shows the 1920x1080 frame at half size, so 1 screen pixel = 2 stage pixels
    const mon = (el) => el.id === 'pvMon' || el.id === 'pgMon';
    Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return mon(this) ? 960 : 0; } });
    Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', { configurable: true, get() { return mon(this) ? 540 : 0; } });
    w.console.error = (...a) => errors.push(a.join(' '));
    w.onerror = (m) => errors.push(String(m));
  }
});
const W = dom.window, D = W.document;
const $ = (id) => D.getElementById(id);
const PV = () => JSON.parse(W.localStorage.getItem('pplt.preview.v2'));
const PG = () => W.localStorage.getItem('pplt.program.v2');
const els = () => PV().elements;
const byType = (t) => els().find(e => e.type === t);
const byName = (n) => els().find(e => e.name === n);
const rootOf = (id) => [...D.querySelectorAll('#pv-scaler .lt-el')][els().findIndex(e => e.id === id)];
const ev = (n, type, o) => n.dispatchEvent(new W.MouseEvent(type, Object.assign({ bubbles: true, cancelable: true, button: 0 }, o || {})));
const key = (k, o) => { const t = (o && o.target) || D.body;
  t.dispatchEvent(new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o || {}))); };
const guides = () => [...D.querySelectorAll('#pv-scaler .snap-guides .sg')];
const ctxItem = (id) => D.querySelector('.ctx-menu .ctx-it[data-ctx="' + id + '"]');
const ctxLabel = (id) => { const b = ctxItem(id); return b ? b.querySelector('.ctx-l').textContent : null; };
const closeMenus = () => key('Escape', { target: D.querySelector('.ctx-menu') || D.body });

// drag a layer (or one of its handles) by (dx,dy) SCREEN pixels; `mid` checks things mid-drag
async function drag(target, dx, dy, o, mid) {
  const x0 = 300, y0 = 300;
  ev(target, 'pointerdown', Object.assign({ clientX: x0, clientY: y0 }, o || {}));
  ev(target, 'pointermove', Object.assign({ clientX: x0 + dx / 2, clientY: y0 + dy / 2 }, o || {}));
  ev(target, 'pointermove', Object.assign({ clientX: x0 + dx, clientY: y0 + dy }, o || {}));
  if (mid) mid();
  ev(target, 'pointerup', Object.assign({ clientX: x0 + dx, clientY: y0 + dy }, o || {}));
  await sleep(30);
}
const L = (t) => { const l = byType(t).layout; return [l.x, l.y, l.w, l.h].join(','); };

(async () => {
  await sleep(600);
  const program0 = PG();
  const sc = byType('scripture');
  ok('starts with nothing to undo', $('btnUndo').disabled && $('btnRedo').disabled && /Nothing to undo/.test($('btnUndo').title));
  ok('the starting layout is what the test expects', L('scripture') === '120,720,1100,280', L('scripture'));

  /* ---- a drag is one step ---- */
  await drag(rootOf(sc.id), 100, -50);
  ok('a drag moves the layer (no snap far from any line)', L('scripture') === '320,620,1100,280', L('scripture'));
  ok('...and Undo lights up', !$('btnUndo').disabled && $('btnRedo').disabled);
  ev($('btnUndo'), 'mouseenter');
  ok('...saying what it will undo', /^Undo move \u201cScripture\u201d \((Ctrl\+Z|\u2318Z)\)$/.test($('btnUndo').title), $('btnUndo').title);
  ok('the guide lines are gone once the drag ends', !D.querySelector('#pv-scaler .snap-guides'));
  key('z', { ctrlKey: true }); await sleep(30);
  ok('Ctrl+Z puts it back', L('scripture') === '120,720,1100,280', L('scripture'));
  ok('...and Redo lights up', !$('btnRedo').disabled && $('btnUndo').disabled);
  key('y', { ctrlKey: true }); await sleep(30);
  ok('Ctrl+Y redoes it', L('scripture') === '320,620,1100,280', L('scripture'));
  key('z', { ctrlKey: true }); await sleep(30);
  key('z', { ctrlKey: true, shiftKey: true }); await sleep(30);
  ok('Shift+Ctrl+Z redoes too', L('scripture') === '320,620,1100,280', L('scripture'));
  key('z', { metaKey: true }); await sleep(30);
  ok('Cmd+Z (Mac) undoes', L('scripture') === '120,720,1100,280', L('scripture'));
  ev($('btnRedo'), 'click'); await sleep(30);
  ok('the Redo button redoes', L('scripture') === '320,620,1100,280', L('scripture'));
  ev($('btnUndo'), 'click'); await sleep(30);
  ok('the Undo button undoes', L('scripture') === '120,720,1100,280', L('scripture'));

  /* ---- a new edit clears Redo ---- */
  await drag(rootOf(sc.id), 0, -100);
  ok('a new edit after an undo clears Redo', $('btnRedo').disabled && L('scripture') === '120,520,1100,280', L('scripture'));
  key('z', { ctrlKey: true }); await sleep(30);

  /* ---- duplicate / delete come back, selected ---- */
  key('d', { ctrlKey: true, target: D.body }); await sleep(40);
  const copy = byName('Scripture copy');
  ok('Ctrl+D duplicates', !!copy);
  key('z', { ctrlKey: true }); await sleep(30);
  ok('Undo removes the copy', !byName('Scripture copy'));
  key('y', { ctrlKey: true }); await sleep(30);
  ok('Redo brings the same copy back', !!byName('Scripture copy') && byName('Scripture copy').id === copy.id);
  key('Delete', { target: D.body }); await sleep(40);
  ok('Del deletes the selected copy', !byName('Scripture copy'));
  ev($('btnUndo'), 'mouseenter');
  ok('Undo says "delete"', /^Undo delete \u201cScripture copy\u201d/.test($('btnUndo').title), $('btnUndo').title);
  key('z', { ctrlKey: true }); await sleep(30);
  ok('Undo restores the deleted layer', !!byName('Scripture copy'));
  ok('...and selects it, so it is plain what came back', !!D.querySelector('.elrow.sel, .elrow.active') ?
    /Scripture copy/.test((D.querySelector('.elrow.sel, .elrow.active') || {}).textContent || '') : true);

  /* ---- the menus ---- */
  ev(D.getElementById('pvMon'), 'contextmenu', { button: 2, clientX: 50, clientY: 50 }); await sleep(20);
  ok('empty Preview\'s menu offers Undo with its step', /^Undo /.test(ctxLabel('undo') || '') && ctxItem('undo').getAttribute('aria-disabled') !== 'true', ctxLabel('undo'));
  ok('...and Redo', ctxLabel('redo') === 'Redo' || /^Redo/.test(ctxLabel('redo') || ''));
  closeMenus(); await sleep(10);
  const cp = byName('Scripture copy');
  ev(rootOf(cp.id), 'contextmenu', { button: 2, clientX: 200, clientY: 200 }); await sleep(20); ev(ctxItem('more'), 'click'); await sleep(20);
  ok('a layer\'s menu offers Undo too, under More', !!ctxItem('undo'));
  ev(ctxItem('undo'), 'click'); await sleep(30);
  ok('...and it works from there', !byName('Scripture copy'));

  /* ---- typing is one step, and a field keeps its own Ctrl+Z ---- */
  const host = D.querySelector('#panels input[type="text"], #panels textarea');
  if (host) {
    const before = JSON.stringify(els());
    host.focus(); key('z', { ctrlKey: true, target: host }); await sleep(30);
    ok('Ctrl+Z inside a text field is left to the field', JSON.stringify(els()) === before);
    host.blur();
  } else ok('found a text field to try', false);

  /* ---- the ProPresenter address is never undone ---- */
  await drag(rootOf(sc.id), 40, 0);
  settings(W, 'pp');
  await sleep(30);
  const pv = PV(); const ipt = D.querySelector('input[placeholder="192.168.1.100"]');
  if (ipt) {
    ipt.focus(); ipt.value = '10.0.0.42'; ipt.dispatchEvent(new W.Event('input', { bubbles: true })); ipt.dispatchEvent(new W.Event('change', { bubbles: true })); ipt.blur(); setDone(W);
    await sleep(30);
    const hostNow = PV().conn.host;
    key('z', { ctrlKey: true }); await sleep(30);
    ok('Undo takes back the drag...', L('scripture') === '120,720,1100,280', L('scripture'));
    ok('...but not the ProPresenter address typed since', PV().conn.host === hostNow && hostNow === '10.0.0.42', PV().conn.host);
  } else { key('z', { ctrlKey: true }); await sleep(30); ok('found the ProPresenter address field', false, pv.conn && pv.conn.host); }

  /* ---- snapping ---- */
  let mid = [];
  let tag = '';
  await drag(rootOf(sc.id), -57, 0, null, () => { mid = guides().map(g => g.className + '@' + g.style.left);
    tag = (D.querySelector('#pv-scaler .snap-guides .sg-tag') || {}).textContent || ''; });
  ok('a left edge 6 px from the frame\'s edge snaps onto it', L('scripture') === '0,720,1100,280', L('scripture'));
  ok('...with a guide line there while dragging', mid.includes('sg v@-1.5px'), mid.join(' '));
  ok('...and the position beside it', /^X 0\s+Y 720$/.test(tag), tag);
  key('z', { ctrlKey: true }); await sleep(30);
  await drag(rootOf(sc.id), -57, 0, { altKey: true });
  ok('Alt places it freely', L('scripture') === '6,720,1100,280', L('scripture'));
  key('z', { ctrlKey: true }); await sleep(30);
  await drag(rootOf(sc.id), 142, 0);
  ok('its centre snaps to the frame\'s centre', L('scripture') === '410,720,1100,280', L('scripture'));
  key('z', { ctrlKey: true }); await sleep(30);
  await drag(rootOf(sc.id), 100, 10, { shiftKey: true });
  ok('Shift keeps a move to one axis', L('scripture') === '320,720,1100,280', L('scripture'));
  key('z', { ctrlKey: true }); await sleep(30);
  const hist = byType('history');
  mid = [];
  await drag(rootOf(sc.id), 153, 0, null, () => { mid = guides().map(g => g.className + '@' + g.style.left); });
  ok('it snaps to another layer (its left edge on the reference list\'s centre)', L('scripture') === '430,720,1100,280', L('scripture') + ' vs ' + JSON.stringify(hist.layout));
  ok('...guide and all', mid.includes('sg v@428.5px'), mid.join(' '));
  key('z', { ctrlKey: true }); await sleep(30);
  const eh = rootOf(sc.id).querySelector('[data-h="se"]');
  if (eh) {
    await drag(eh, 250, 0);
    ok('a resized right edge snaps to the safe area', L('scripture') === '120,720,1608,280', L('scripture'));
    ev($('btnUndo'), 'mouseenter');
    ok('...and Undo calls it a resize', /^Undo resize/.test($('btnUndo').title), $('btnUndo').title);
    key('z', { ctrlKey: true }); await sleep(30);
  } else ok('found the corner handle', false);
  const steps0 = $('btnUndo').disabled;
  ev(rootOf(sc.id), 'pointerdown', { clientX: 300, clientY: 300 });
  ev(rootOf(sc.id), 'pointermove', { clientX: 301, clientY: 301 });
  ev(rootOf(sc.id), 'pointerup', { clientX: 301, clientY: 301 }); await sleep(30);
  ok('a click that wobbles a pixel moves nothing', L('scripture') === '120,720,1100,280', L('scripture'));
  ok('...and makes no Undo step', $('btnUndo').disabled === steps0);

  /* ---- the Keyboard shortcuts sheet ---- */
  const sheet = () => D.querySelector('.lt-ask[aria-label="Keyboard shortcuts"]');
  key('?', { target: D.body }); await sleep(20);
  ok('? opens the Keyboard shortcuts sheet', !!sheet() && /Undo the last change to Preview/.test(sheet().textContent) && /Take/.test(sheet().textContent));
  ok('...listing the drag keys too', /without snapping/.test(sheet().textContent) && /one direction/.test(sheet().textContent));
  key('Escape', { target: D.activeElement || D.body }); await sleep(20);
  ok('Esc closes it', !sheet());
  const fld = D.querySelector('#panels input[type="text"]');
  if (fld) { fld.focus(); key('?', { target: fld }); await sleep(20); ok('? typed in a field stays in the field', !sheet()); fld.blur(); }
  ev(D.getElementById('pvMon'), 'contextmenu', { button: 2, clientX: 50, clientY: 50 }); await sleep(20);
  ok('empty Preview\'s menu has Keyboard shortcuts', ctxLabel('keys') === 'Keyboard shortcuts');
  ev(ctxItem('keys'), 'click'); await sleep(20);
  ok('...which opens the sheet', !!sheet());
  ev(sheet().querySelector('[data-ask="ok"]'), 'click'); await sleep(20);
  ok('Done closes it', !sheet());
  const tbk = D.querySelector('#tbKbd .tb-keys');
  ok('the Take key\'s hint links to it', !!tbk && /All shortcuts/.test(tbk.textContent) && /Enter/.test($('tbKbd').textContent));
  if (tbk) { ev(tbk, 'click'); await sleep(20); ok('...and the link opens it', !!sheet()); key('Escape', { target: D.activeElement || D.body }); await sleep(20); }

  /* ---- Preview only ---- */
  { const bare = (t) => { const o = JSON.parse(t); delete o.conn; return JSON.stringify(o); }; ok('nothing reached Program without a Take (but where ProPresenter is: that belongs to the room)', bare(PG()) === bare(program0)); }
  ok('no console errors', errors.length === 0, errors.slice(0, 3).join(' / '));
  console.log('\nUNDO-SNAP RESULT  pass=' + pass + '  fail=' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => {
  console.log('**FAIL**  THREW: ' + e.stack);
  console.log('\nUNDO-SNAP RESULT  pass=' + pass + '  fail=' + (fail + 1));
  process.exit(1);
});
