// HOVER TIPS (v1.33.0): every control in the console says what it does before it is clicked.
//
// The words live in one dictionary (TIP_RAW in lt.html), keyed by each control's own label;
// tipSweep gives every control that has no title of its own the matching words, on the
// control and on its row, so its label shows them too. A right-click menu item is matched by
// its id, an inspector tab or a view by its key, one button of a segmented control by its row
// ("Source = Manual text"), and a label that means different things in different groups by
// its group ("Brand theme > Text"). Nothing may fall back to the plain words a control gets
// when the dictionary has none (window.__tipMiss stays empty), and a title written next to
// its control is never replaced. The bubble shows the same words sooner: the title is parked
// while it is up, so the browser draws no second one, and put back when the pointer leaves.
// The OBS output page loads none of it.
//
// This walks every kind of layer through the inspector's All tab, the strip under Preview with
// every section open, every page of Settings, the Add a layer menu, the right-click menu and each of
// its submenus, and the operator views.
const { JSDOM } = require('jsdom');
const path = require('path');
const { settings, done: setDone } = require('./_settings');
const html = require('fs').readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');

let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || !extra ? '' : '   -> ' + extra)); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// a configuration with one layer of every kind, made by the engine itself
const mk = new JSDOM(html, { url: 'http://localhost:7777/output', runScripts: 'dangerously', beforeParse(w) {
  w.ResizeObserver = class { observe() {} }; w.EventSource = class { close() {} }; w.fetch = () => new Promise(() => {}); } });
const MW = mk.window;
const TYPES = Object.keys(MW.eval('TYPE_LABELS'));
const cfg = MW.defaultConfig();
cfg.elements = TYPES.map((t, i) => Object.assign(MW.createElement(t), { id: 'e' + i, name: MW.eval('TYPE_LABELS')[t],
  layout: { x: 100 + (i % 4) * 420, y: 80 + Math.floor(i / 4) * 300, w: 400, h: 200 }, visible: true }));
const seed = JSON.stringify(cfg);
const outTips = { tips: MW.ltTips, bubble: !!MW.document.getElementById('ltTip') };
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
    w.confirm = () => true; w.alert = () => {}; w.prompt = () => null;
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
const ev = (n, type, o) => n.dispatchEvent(new W.MouseEvent(type, Object.assign({ bubbles: true, cancelable: true, button: 0 }, o || {})));
const SEL = 'button,select,input:not([type=hidden]),textarea,summary,[role=tab],.ctx-it';
const tipOf = (n) => {
  const own = (n.getAttribute('title') || n.getAttribute('data-tipx') || '').trim(); if (own) return own;
  // its row (a builder's label + control) or the label round a switch
  for (let p = n.parentElement, i = 0; p && i < 3; p = p.parentElement, i++) {
    const t = (p.getAttribute('title') || '').trim(); if (t) return t; }
  return '';
};
const nameOf = (n) => (n.querySelector && n.querySelector('.ctx-l') || n).textContent.replace(/\s+/g, ' ').trim().slice(0, 50)
  || n.getAttribute('aria-label') || n.getAttribute('placeholder') || n.tagName;
const untipped = (root) => [...(root || D).querySelectorAll(SEL)]
  .filter(n => !n.closest('#pv-scaler,#pg-scaler,.lt-gate') && !n.closest('[hidden]') && !tipOf(n)
    && !(n.type === 'file' && n.style.display === 'none'));          // a file picker opened by its button
const settle = () => sleep(140);
const openAll = () => D.querySelectorAll('details').forEach(d => { if (!d.closest('#pv-scaler,#pg-scaler')) d.open = true; });
const clickText = (sel, re) => { const b = [...D.querySelectorAll(sel)].find(x => re.test(x.textContent.trim())); if (b) b.click(); return !!b; };

(async () => {
  await sleep(500);
  ok('the console starts the tips', !!W.ltTips && typeof W.ltTips.sweep === 'function');

  /* ---- every kind of layer, every setting (the inspector's All tab) */
  const missing = new Map();
  const note = (where, list) => list.forEach(n => { const k = n.tagName.toLowerCase() + ' ' + nameOf(n); if (!missing.has(k)) missing.set(k, where); });
  for (let i = 0; i < TYPES.length; i++) {
    const card = D.querySelector('.elrow[data-el="e' + i + '"]');
    if (card) card.click();
    await settle();
    const all = D.querySelector('[data-itab="all"]'); if (all) all.click();
    openAll(); await settle();
    note(TYPES[i], untipped());
  }
  ok('every kind of layer: each control has a tip (' + TYPES.length + ' kinds)', missing.size === 0,
    [...missing].slice(0, 8).map(([k, w]) => k + ' @' + w).join(' | '));

  /* ---- the strip under Preview, a tab at a time, then every page of Settings */
  const before = missing.size;
  for (const b of ['lkTpl', 'lkLooks', 'lkFr', 'lkMed']) { if (D.getElementById(b)) { D.getElementById(b).click(); await settle(); note('the strip, ' + b, untipped(D.getElementById('lkShelf'))); } } openAll(); await settle(); note('the left panel', untipped());
  settings(W, 'general'); const pages = [...D.querySelectorAll('#pfNav [data-page]')].map(b => b.dataset.page);
  for (const p of pages) { settings(W, p); openAll(); await settle(); note('Settings, ' + p, untipped()); }
  setDone(W);
  ok('The strip and the ' + pages.length + ' pages of Settings: each control has a tip', pages.length > 15 && missing.size === before, [...missing].slice(before, before + 8).map(([k]) => k).join(' | '));

  /* ---- Add a layer */
  const b2 = missing.size;
  clickText('button', /^Add a layer$/); await settle();
  note('add', untipped());
  ok('Add a layer: each kind says what it adds', missing.size === b2 && /scripture layer/.test(tipOf([...D.querySelectorAll('button')].find(b => /^\+ Scripture$/.test(b.textContent.trim())) || D.body)),
    [...missing].slice(b2).map(([k]) => k).join(' | '));
  clickText('button', /^Add a layer$/); await settle();

  /* ---- the right-click menu and each submenu */
  const card0 = D.querySelector('.elrow[data-el="e0"]'); card0.click(); await settle();
  ev(card0, 'contextmenu', { clientX: 300, clientY: 300 }); await settle();
  const menu0 = D.querySelector('.ctx-menu');
  ok('the right-click menu opens', !!menu0);
  const ctxMiss = [];
  const walk = async (menu, depth) => {
    [...menu.querySelectorAll(':scope > .ctx-it')].forEach(n => { if (!(n.getAttribute('title') || n.getAttribute('data-tipx') || '').trim()) ctxMiss.push(nameOf(n)); });
    if (depth > 1) return;
    for (const it of [...menu.querySelectorAll(':scope > .ctx-it.has-sub')]) {
      if (it.disabled) continue;
      it.click(); await settle();
      const subs = [...D.querySelectorAll('.ctx-menu')]; const sub = subs[subs.length - 1];
      if (sub && sub !== menu) await walk(sub, depth + 1);
    }
  };
  if (menu0) await walk(menu0, 0);
  ok('every item of the right-click menu and its submenus has a tip', ctxMiss.length === 0, ctxMiss.slice(0, 8).join(' | '));
  const dup = D.querySelector('.ctx-menu .ctx-it[data-ctx="duplicate"]');
  ok('a menu item is matched by its id', dup && /copy of this layer/.test(dup.getAttribute('title')), dup && dup.getAttribute('title'));
  ev(D, 'keydown'); D.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await settle();

  /* ---- Shows, on each of its tabs */
  const b3 = missing.size;
  { const b = D.querySelector('#viewSwitch button[data-view="shows"]'); if (b) b.click(); await settle();
    const tabs = () => [...D.querySelectorAll('#shInsp > .seg button')]; ok('Shows has its thirteen tabs', tabs().map(x => x.textContent).join() === 'Slide,Presentation,Looks,Stage,Props,Timers,Messages,Macros,Actions,Audio,OBS,ATEM,Plan', tabs().map(x => x.textContent).join());
    for (let i = 0; i < tabs().length; i++) { tabs()[i].click(); await settle(); note('shows ' + i, untipped()); } }
  const vb = D.querySelector('#viewSwitch button[data-view="builder"]');
  ok('Shows: each control has a tip', missing.size === b3, [...missing].slice(b3).map(([k]) => k).join(' | '));
  ok('a view button says what the view is for', /songs/i.test(D.querySelector('#viewSwitch button[data-view="shows"]').getAttribute('title') || ''));
  if (vb) vb.click(); await settle();

  /* ---- nothing fell back to the plain words */
  const miss = [...(W.__tipMiss || [])];
  ok('no control fell back to the plain words (each has its own tip)', miss.length === 0, miss.join(' | '));

  /* ---- matching: a choice by its row, a label by its group, a title of its own kept */
  W.eval('TIPS');
  const T = W.eval('TIPS'), tipFor = W.eval('tipFor');
  ok('one button of a segmented control is matched by its row', T['source = manual text'] && /words you type/.test(T['source = manual text']));
  ok('a label is matched by its group first', /Main text color/.test(T['brand theme > text']) && /words this layer shows/.test(T['text']));
  ok('a count badge, decoration and ON/OFF are not part of a label', W.eval('tipKey')('\u25cb ProPresenter feed: OFF') === 'propresenter feed'
    && W.eval('tipKey')('Layers 14', true) === 'layers' && W.eval('tipKey')('\u2744 Christmas') === 'christmas' && W.eval('tipKey')('Fill 2') === 'fill 2');
  const rev = D.getElementById('btnRevert');
  ok('a title written next to its control is kept', rev && /goes back to what is on air/.test(rev.getAttribute('title')), rev && rev.getAttribute('title'));
  const every = [...D.querySelectorAll('label.aevery')][0];
  ok('"On every frame" says plainly what it does (when a frame has a linked layer)', !every || /every frame layer, not just this one/.test(every.getAttribute('title')));
  ok('"On every frame" has its words in the dictionary too', /every frame layer/.test(T['on every frame']));
  const name = D.querySelector('[data-tipk="layer name"]');
  ok("the layer's own name is not the person's name on a Name layer", name && /Layers list/.test(name.getAttribute('title') || name.querySelector('input').getAttribute('title')) && /person's name/.test(T['name']));

  /* ---- a pack scene's choices */
  { const pk = { id: 'x', name: 'X', scenes: [{ file: 'a.html', name: 'A', params: [{ key: 'tone', label: 'Tone', options: [['a', 'A'], ['b', 'B']] }] }] }; ok("a pack scene's choices have tips of their own", /setAttribute\("data-tipk","pack "\+label\)/.test(html) && Object.keys(T).some(k => /^pack /.test(k)), pk.id); }

  /* ---- a control made later gets its tip without a reload */
  const fresh = W.document.createElement('button'); fresh.textContent = 'Clear scripture list now';
  D.querySelector('#console-root').appendChild(fresh); await settle();
  ok('a control added later gets its tip', /Empties the list of earlier verses/.test(fresh.getAttribute('title') || ''), fresh.getAttribute('title'));

  /* ---- the bubble */
  const target = D.querySelector('#viewSwitch button[data-view="shows"]');
  const words = target.getAttribute('title');
  target.dispatchEvent(new W.Event('pointerover', { bubbles: true }));
  ok('pointing at a control parks its title (no second tooltip from the browser)', !target.hasAttribute('title') && target.getAttribute('data-tipx') === words);
  await sleep(450);
  const tip = D.getElementById('ltTip');
  ok('the bubble shows its words after a moment', tip && tip.classList.contains('on') && tip.textContent === words && tip.getAttribute('role') === 'tooltip');
  target.dispatchEvent(new W.Event('pointerout', { bubbles: true }));
  ok('leaving puts the title back and hides the bubble', target.getAttribute('title') === words && !target.hasAttribute('data-tipx') && !tip.classList.contains('on'));
  target.dispatchEvent(new W.Event('pointerover', { bubbles: true })); await sleep(450);
  D.dispatchEvent(new W.Event('pointerdown', { bubbles: true }));
  ok('a press hides it and gives the title back', !tip.classList.contains('on') && target.getAttribute('title') === words);
  target.dispatchEvent(new W.Event('pointerover', { bubbles: true })); await sleep(450);
  D.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'a', bubbles: true }));
  ok('a key hides it', !tip.classList.contains('on') && target.getAttribute('title') === words);
  const quick = D.querySelector('#viewSwitch button[data-view="builder"]');
  quick.dispatchEvent(new W.Event('pointerover', { bubbles: true })); await sleep(120);
  quick.dispatchEvent(new W.Event('pointerout', { bubbles: true })); await sleep(400);
  ok('passing over a control quickly shows nothing', !tip.classList.contains('on') && !!quick.getAttribute('title'));

  /* ---- the OBS output */
  ok('the OBS output page loads none of it', outTips.tips === undefined && !outTips.bubble);

  /* ---- no errors */
  ok('no errors', errors.length === 0, errors.slice(0, 4).join(' | '));
  console.log('\nTOOLTIP RESULT  pass=' + pass + '  fail=' + fail + '  ERRORS=' + (errors.length ? errors.length : 'NONE'));
  try { W.close(); } catch (e) {}
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
