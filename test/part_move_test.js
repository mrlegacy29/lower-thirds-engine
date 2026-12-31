// One line on its own (v1.28.0): the scripture's reference and its verse (a name and its
// title, a title and its subtitle) each have a place of their own, set apart from the other.
//
// The model is three optional keys on the line's own text style: dx / dy (stage pixels from
// where the graphic puts the line) and align ("" follows the graphic's Align). The renderer
// moves the line with a translate and lines it up with align-self / text-align; Shrink to fit
// measures with the moves taken off. In the console: the inspector's Position rows (Line up,
// Move left/right, Move up/down, Pick on Preview, Put back), double-click a line on Preview
// to pick it, a drag moves just that line, the arrow keys nudge it, Esc lets go, a press
// elsewhere goes back to the whole layer; the right-click menu has each line; it is one Undo
// step; it stays in Preview until Take; a linked lower third wearing a frame's look moves the
// line of the look it wears.
const { JSDOM } = require('jsdom');
const path = require('path');
const html = require('fs').readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');

let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || !extra ? '' : '   -> ' + extra)); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const errors = [];

function boot(preview) {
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
      // Preview at half size: 1 screen pixel = 2 stage pixels
      const mon = (el) => el.id === 'pvMon' || el.id === 'pgMon';
      Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return mon(this) ? 960 : 0; } });
      Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', { configurable: true, get() { return mon(this) ? 540 : 0; } });
      if (preview) w.localStorage.setItem('pplt.preview.v2', JSON.stringify(preview));
      w.console.error = (...a) => errors.push(a.join(' '));
      w.onerror = (m) => errors.push(String(m));
    }
  });
  return { W: dom.window, D: dom.window.document };
}

(async () => {
  /* ---------------- a look to start from: a manual Scripture first, a Name, a Sermon title ---------------- */
  let base, sc0, nm0;
  {
    const { W } = boot();
    await sleep(300);
    base = W.defaultConfig();
    sc0 = W.createElement('scripture'); sc0.name = 'Verse'; sc0.source.kind = 'manual';
    sc0.layout = { x: 120, y: 700, w: 1100, h: 300 };
    nm0 = W.createElement('name'); nm0.name = 'Speaker'; nm0.layout = { x: 120, y: 120, w: 900, h: 180 };
    const st0 = W.createElement('sermonTitle'); st0.name = 'Sermon'; st0.layout = { x: 1000, y: 120, w: 800, h: 180 };
    base.elements = [sc0, nm0, st0];

    /* ---- the model ---- */
    ok('model: every line type is listed with its style key and its node',
      JSON.stringify(W.eval('TEXT_PARTS').scripture) === JSON.stringify([['ref', 'Reference', '.r-ref'], ['body', 'Verse', '.r-body']]) &&
      W.partOf('name', 'title')[1] === 'Title' && W.partOf('sermonTitle', 'sub')[1] === 'Subtitle' && W.partOf('text', 'text') === null);
    ok('model: partMoved reads a move, an alignment, or neither',
      W.partMoved({ dx: 3 }) && W.partMoved({ dy: -1 }) && W.partMoved({ align: 'right' }) && !W.partMoved({}) && !W.partMoved({ dx: 0, dy: 0, align: '' }) && !W.partMoved(null));
    const raw = JSON.parse(JSON.stringify(sc0)); raw.style.ref.dx = 40; raw.style.ref.dy = -20; raw.style.ref.align = 'right'; raw.style.body.dy = 12;
    const san = W.sanitizeElement(raw);
    ok('model: a look passing through sanitizeElement keeps each line\'s place (a preset, a pack look, a worn look)',
      san && san.style.ref.dx === 40 && san.style.ref.dy === -20 && san.style.ref.align === 'right' && san.style.body.dy === 12);
    const cv = W.convertDesign({ layout: sc0.layout, box: sc0.box, style: { text: Object.assign({}, sc0.style.body, { dx: 50, dy: 30, align: 'center' }) } }, 'text', 'name');
    ok('model: a small line made from a moved main line starts where the graphic puts it', cv.style.name.dx === 50 && cv.style.title.dx === 0 && cv.style.title.dy === 0 && cv.style.title.align === '');

    /* ---- the renderer (the same one OBS uses) ---- */
    const host = W.document.createElement('div'); W.document.body.appendChild(host);
    const stg = W.createStage(host, { interactive: false });
    const a = JSON.parse(JSON.stringify(sc0)); a.style.ref.dx = 40; a.style.ref.dy = -20; a.style.ref.align = 'right';
    const n = JSON.parse(JSON.stringify(nm0)); n.style.title.dy = 15; n.style.title.align = 'center';
    const cfg = W.defaultConfig(); cfg.elements = [a, n];
    stg.setConfig(cfg); await sleep(80);
    const ref = host.querySelector('.r-ref'), body = host.querySelector('.r-body'), ct = ref.closest('.lt-content');
    ok('render: the reference moves on its own (a translate)', ref.style.transform === 'translate(40px, -20px)' || ref.style.transform === 'translate(40px,-20px)', ref.style.transform);
    ok('render: ...and lines up on its own (right)', ref.style.alignSelf === 'flex-end' && ref.style.textAlign === 'right');
    ok('render: the verse stays where the graphic puts it', body.style.transform === '' && body.style.alignSelf === '' && body.style.textAlign === '');
    ok('render: a moved line may go into the padding (the graphic still clips)', ct.classList.contains('pmoved') && ref.hasAttribute('data-pmove') && !body.hasAttribute('data-pmove'));
    const ti = host.querySelector('.n-title'), nn = host.querySelector('.n-name');
    ok('render: a name\'s title moves and centres on its own; the name stays', /translate\(0px, ?15px\)/.test(ti.style.transform) && ti.style.alignSelf === 'center' && nn.style.transform === '');
    a.style.ref.dx = 0; a.style.ref.dy = 0; a.style.ref.align = '';
    stg.setConfig(cfg); await sleep(60);
    ok('render: put back, it is exactly as before (no transform, no alignment, no class)',
      ref.style.transform === '' && ref.style.alignSelf === '' && ref.style.textAlign === '' && !ct.classList.contains('pmoved') && !ref.hasAttribute('data-pmove'));
    a.style.ref.dx = 30; a.loop = { type: 'ticker', speed: 60 };
    stg.setConfig(cfg); await sleep(60);
    const scRoot = host.querySelectorAll('.lt-el')[0];
    ok('render: a ticker scrolls its own track and moves no line', !scRoot.querySelector('[data-pmove]') && !scRoot.querySelector('.lt-content.pmoved'));
    W.close();
  }

  /* ============================== the console ============================== */
  const { W, D } = boot(base);
  await sleep(700);
  const $ = (id) => D.getElementById(id);
  const PV = () => JSON.parse(W.localStorage.getItem('pplt.preview.v2'));
  const PG = () => W.localStorage.getItem('pplt.program.v2');
  const els = () => PV().elements;
  const byName = (nme) => els().find(e => e.name === nme);
  const SC = () => byName('Verse');
  const roots = () => [...D.querySelectorAll('#pv-scaler > .lt-el')];
  const rootOf = (id) => roots()[els().findIndex(e => e.id === id)];
  const ev = (nd, type, o) => nd.dispatchEvent(new W.MouseEvent(type, Object.assign({ bubbles: true, cancelable: true, button: 0 }, o || {})));
  const key = (k, o) => { const t = (o && o.target) || D.body;
    t.dispatchEvent(new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o || {}))); };
  const grp = (title) => [...D.querySelectorAll('.tgrp')].find(g => g.querySelector('.gh') && g.querySelector('.gh').textContent === title);
  const slider = (k) => D.querySelector('input[data-lay="' + k + '"]');
  const setSlider = (k, v) => { const i = slider(k); i.value = String(v); i.dispatchEvent(new W.Event('input', { bubbles: true })); };
  const seg = (g, label) => [...g.querySelectorAll('.partpos .seg button')].find(b => b.textContent === label);
  const outline = () => D.querySelector('#pv-scaler .part-sel');
  const pvNode = (sel) => rootOf(SC().id).querySelector(sel);
  // jsdom has no layout: give the two lines boxes on screen so a press can find them
  const rectAt = (nd, l, t, w, h) => { nd.getBoundingClientRect = () => ({ left: l, top: t, right: l + w, bottom: t + h, width: w, height: h, x: l, y: t }); };
  const lay = () => { rectAt(pvNode('.r-ref'), 100, 100, 200, 30); rectAt(pvNode('.r-body'), 100, 140, 600, 60); };
  const menus = () => [...D.querySelectorAll('.ctx-menu')];
  const top = () => menus()[menus().length - 1];
  const item = (label, m) => [...(m || top() || D).querySelectorAll('.ctx-it')].find(b => b.querySelector('.ctx-l').textContent === label);
  async function pick(pathArr) {
    let m = menus()[0];
    for (let i = 0; i < pathArr.length; i++) {
      const b = item(pathArr[i], m);
      if (!b) throw new Error('no menu item "' + pathArr[i] + '" in [' + [...m.querySelectorAll('.ctx-l')].map(x => x.textContent).join(' | ') + ']');
      if (i < pathArr.length - 1) { ev(b, 'mouseover'); b.dispatchEvent(new W.MouseEvent('mouseenter')); await sleep(130); m = menus()[i + 1]; }
      else { ev(b, 'click'); await sleep(60); }
    }
  }
  const closeMenus = () => { const m = D.querySelector('.ctx-menu'); if (m) key('Escape', { target: m }); };

  const program0 = PG();
  ok('console: the manual Scripture is selected and drawn on Preview', !!rootOf(SC().id) && !!pvNode('.r-ref') && pvNode('.r-ref').textContent.length > 0);

  /* ---- the inspector's Position rows ---- */
  const gR = grp('Reference style'), gB = grp('Verse body style');
  ok('inspector: Reference style and Verse body style each have Position rows',
    !!gR && !!gB && gR.getAttribute('data-part') === 'ref' && gB.getAttribute('data-part') === 'body' && !!gR.querySelector('.partpos') && !!gB.querySelector('.partpos'));
  ok('inspector: Line up (Auto / Left / Center / Right), Move \u2194 and Move \u2195, Pick on Preview and Put back',
    ['Auto', 'Left', 'Center', 'Right'].every(l => !!seg(gR, l)) && seg(gR, 'Auto').classList.contains('on') &&
    !!slider('p-ref-dx') && !!slider('p-ref-dy') && !!slider('p-body-dx') &&
    gR.querySelector('[data-pick]').textContent === 'Pick on Preview' && gR.querySelector('[data-pback]').disabled);
  { const k = [...gR.children], i = k.findIndex(n => n.classList.contains('partpos')), c = k.findIndex(n => /^Color/.test(n.textContent.trim())); ok('inspector: the Position rows come right after Color', c > 0 && i === c + 1, [c, i].join()); }
  setSlider('p-ref-dx', 120); setSlider('p-ref-dy', -36);
  await sleep(40);
  ok('inspector: Move \u2194 / \u2195 move the reference on Preview', SC().style.ref.dx === 120 && SC().style.ref.dy === -36 &&
    /translate\(120px, ?-36px\)/.test(pvNode('.r-ref').style.transform), pvNode('.r-ref').style.transform);
  ok('inspector: ...the verse and the layer stay put', !SC().style.body.dx && !SC().style.body.dy && pvNode('.r-body').style.transform === '' &&
    JSON.stringify(SC().layout) === JSON.stringify({ x: 120, y: 700, w: 1100, h: 300 }));
  ok('inspector: ...and Put back lights up', !grp('Reference style').querySelector('[data-pback]').disabled);
  ev(seg(grp('Reference style'), 'Center'), 'click'); await sleep(30);
  ok('inspector: Line up Center centres the reference by itself', SC().style.ref.align === 'center' && pvNode('.r-ref').style.alignSelf === 'center' && pvNode('.r-ref').style.textAlign === 'center');
  ok('inspector: Program is untouched until Take', PG() === program0);
  ev(grp('Reference style').querySelector('[data-pback]'), 'click'); await sleep(40);
  ok('inspector: Put back takes the move and the alignment off', !SC().style.ref.dx && !SC().style.ref.dy && !SC().style.ref.align &&
    pvNode('.r-ref').style.transform === '' && grp('Reference style').querySelector('[data-pback]').disabled && slider('p-ref-dx').value === '0');
  setSlider('p-body-dy', 24); await sleep(30);
  ok('inspector: the verse moves on its own too', SC().style.body.dy === 24 && /translate\(0px, ?24px\)/.test(pvNode('.r-body').style.transform) && pvNode('.r-ref').style.transform === '');
  ev(grp('Verse body style').querySelector('[data-pback]'), 'click'); await sleep(30);

  /* ---- picking a line on Preview ---- */
  lay();
  ev(rootOf(SC().id), 'dblclick', { clientX: 150, clientY: 110 }); await sleep(40);
  ok('Preview: double-clicking the reference picks it (an outline with its name)', !!outline() && outline().getAttribute('data-part') === 'ref' && outline().textContent === 'Reference');
  ok('Preview: ...its inspector group is marked and its button says so', grp('Reference style').classList.contains('psel') &&
    grp('Reference style').querySelector('[data-pick]').textContent === 'Picked on Preview' && grp('Reference style').querySelector('[data-pick]').getAttribute('aria-pressed') === 'true' &&
    !grp('Verse body style').classList.contains('psel'));
  ok('Preview: ...and the inspector shows the Style tab, where the group is', /^(style|all)$/.test(grp('Reference style').closest('details.sec').getAttribute('data-itab')));
  key('ArrowRight'); key('ArrowRight'); key('ArrowUp', { shiftKey: true }); await sleep(30);
  ok('keys: the arrow keys move the picked line (Shift: 10)', SC().style.ref.dx === 2 && SC().style.ref.dy === -10 &&
    JSON.stringify(SC().layout) === JSON.stringify({ x: 120, y: 700, w: 1100, h: 300 }), JSON.stringify(SC().style.ref));
  ok('keys: ...the inspector\'s sliders follow', slider('p-ref-dx').value === '2' && slider('p-ref-dy').value === '-10' && D.querySelector('[data-layv="p-ref-dx"]').textContent === '2');

  /* ---- dragging the picked line ---- */
  lay();
  const r0 = rootOf(SC().id);
  ev(r0, 'pointerdown', { clientX: 150, clientY: 110 });
  ev(r0, 'pointermove', { clientX: 175, clientY: 100 });
  ev(r0, 'pointermove', { clientX: 200, clientY: 90 });
  const mid = pvNode('.r-ref').style.transform;
  ev(r0, 'pointerup', { clientX: 200, clientY: 90 }); await sleep(40);
  ok('drag: the reference follows the pointer while it is dragged', /translate\(102px, ?-50px\)/.test(mid), mid);
  ok('drag: ...and keeps its new place (50 screen px = 100 stage px)', SC().style.ref.dx === 102 && SC().style.ref.dy === -50, JSON.stringify(SC().style.ref));
  ok('drag: ...the layer and the verse did not move', JSON.stringify(SC().layout) === JSON.stringify({ x: 120, y: 700, w: 1100, h: 300 }) && !SC().style.body.dy && pvNode('.r-body').style.transform === '');
  ok('drag: ...it is still picked', !!outline() && outline().getAttribute('data-part') === 'ref');
  key('z', { ctrlKey: true }); await sleep(40);
  ok('undo: one Ctrl+Z takes the whole drag back', SC().style.ref.dx === 2 && SC().style.ref.dy === -10, JSON.stringify(SC().style.ref));
  key('y', { ctrlKey: true }); await sleep(40);
  ok('undo: ...and Ctrl+Y puts it back', SC().style.ref.dx === 102 && SC().style.ref.dy === -50);
  lay();
  ev(rootOf(SC().id), 'pointerdown', { clientX: 150, clientY: 110, shiftKey: true });
  ev(rootOf(SC().id), 'pointermove', { clientX: 190, clientY: 118, shiftKey: true });
  ev(rootOf(SC().id), 'pointerup', { clientX: 190, clientY: 118, shiftKey: true }); await sleep(40);
  ok('drag: Shift keeps the move to one direction', SC().style.ref.dx === 182 && SC().style.ref.dy === -50, JSON.stringify(SC().style.ref));

  // a press on the layer's other line picks that one instead, and drags it
  lay();
  ev(rootOf(SC().id), 'pointerdown', { clientX: 400, clientY: 170 });
  ev(rootOf(SC().id), 'pointermove', { clientX: 400, clientY: 180 });
  ev(rootOf(SC().id), 'pointerup', { clientX: 400, clientY: 180 }); await sleep(40);
  ok('drag: a press on the verse while the reference is picked picks the verse and moves it', outline() && outline().getAttribute('data-part') === 'body' &&
    SC().style.body.dy === 20 && SC().style.ref.dy === -50, JSON.stringify(SC().style.body));
  ok('drag: ...the inspector follows', grp('Verse body style').classList.contains('psel') && !grp('Reference style').classList.contains('psel'));

  key('Escape'); await sleep(30);
  ok('Esc: back to the whole layer (no outline, nothing marked)', !outline() && !D.querySelector('.tgrp.psel'));
  key('ArrowRight'); await sleep(30);
  ok('keys: ...the arrow keys move the layer again', SC().layout.x === 121 && SC().style.ref.dx === 182);
  key('ArrowLeft'); await sleep(20);

  // a press elsewhere lets go too, and that drag moves the whole layer
  lay();
  ev(rootOf(SC().id), 'dblclick', { clientX: 150, clientY: 110 }); await sleep(30);
  ok('Preview: picked again by a double-click', outline() && outline().getAttribute('data-part') === 'ref');
  ev(rootOf(SC().id), 'pointerdown', { clientX: 900, clientY: 300 });
  ev(rootOf(SC().id), 'pointermove', { clientX: 920, clientY: 300 });
  ev(rootOf(SC().id), 'pointerup', { clientX: 920, clientY: 300 }); await sleep(40);
  ok('Preview: a press away from the lines lets go and drags the whole layer', !outline() && SC().layout.x === 160 && SC().style.ref.dx === 182, JSON.stringify(SC().layout));
  ev(rootOf(SC().id), 'dblclick', { clientX: 5000, clientY: 5000 }); await sleep(30);
  ok('Preview: a double-click off the lines picks nothing', !outline());

  /* ---- Pick on Preview, and another layer ---- */
  ev(grp('Verse body style').querySelector('[data-pick]'), 'click'); await sleep(30);
  ok('inspector: Pick on Preview picks the verse', outline() && outline().getAttribute('data-part') === 'body' && grp('Verse body style').querySelector('[data-pick]').textContent === 'Picked on Preview');
  ev(grp('Verse body style').querySelector('[data-pick]'), 'click'); await sleep(30);
  ok('inspector: ...and a second click lets go', !outline());
  ev(grp('Verse body style').querySelector('[data-pick]'), 'click'); await sleep(30);
  const card = (nme) => [...D.querySelectorAll('.ellist > .elrow')].find(r => r.querySelector('.nm') && r.querySelector('.nm').firstChild.textContent.trim() === nme);
  const nmRow = card('Speaker');
  if (nmRow) ev(nmRow.querySelector('.nm'), 'click'); await sleep(60);
  ok('another layer: picking the Name layer lets go of the verse', !outline());
  ok('another layer: the Name\'s two lines have Position rows of their own', !!grp('Name style') && grp('Name style').getAttribute('data-part') === 'name' &&
    grp('Title style').getAttribute('data-part') === 'title' && !!slider('p-title-dy'));
  setSlider('p-title-dy', 18); await sleep(30);
  ok('another layer: the Name\'s title moves on its own', byName('Speaker').style.title.dy === 18 && !byName('Speaker').style.name.dy);
  const scRow = card('Verse');
  if (scRow) ev(scRow.querySelector('.nm'), 'click'); await sleep(60);

  /* ---- the right-click menu ---- */
  ev(rootOf(SC().id), 'contextmenu', { button: 2, clientX: 300, clientY: 300 }); await sleep(60);
  ev(item('Text', menus()[0]), 'mouseover'); item('Text', menus()[0]).dispatchEvent(new W.MouseEvent('mouseenter')); await sleep(130); ok('menu: the Scripture\'s menu has Reference and Verse, under Text', !!item('Reference', top()) && !!item('Verse', top()));
  await pick(['Text', 'Reference', 'Line up', 'Right']);
  ok('menu: Reference \u203a Line up \u203a Right lines the reference up on the right', SC().style.ref.align === 'right' && pvNode('.r-ref').style.alignSelf === 'flex-end');
  closeMenus();
  ev(rootOf(SC().id), 'contextmenu', { button: 2, clientX: 300, clientY: 300 }); await sleep(60);
  await pick(['Text', 'Reference', 'Put it back']);
  ok('menu: Reference \u203a Put it back takes its move and alignment off', !SC().style.ref.dx && !SC().style.ref.dy && !SC().style.ref.align && pvNode('.r-ref').style.transform === '');
  closeMenus();
  ev(rootOf(SC().id), 'contextmenu', { button: 2, clientX: 300, clientY: 300 }); await sleep(60);
  for (const k of ['Text', 'Reference']) { const b = item(k, top()); ev(b, 'mouseover'); b.dispatchEvent(new W.MouseEvent('mouseenter')); await sleep(130); }
  ok('menu: Put it back is offered only when the line has moved', !item('Put it back', top()));
  await pick(['Text', 'Verse', 'Move it on its own']);
  ok('menu: Verse \u203a Move it on its own picks the verse', outline() && outline().getAttribute('data-part') === 'body');
  closeMenus(); key('Escape'); await sleep(20);

  /* ---- Take ---- */
  setSlider('p-ref-dx', 60); setSlider('p-ref-dy', -30); await sleep(30);
  ok('Take: Program still has the old place before Take', PG() === program0 || !/"dx":60/.test(PG()));
  key('Enter', { ctrlKey: true }); await sleep(250);
  const pgRef = D.querySelector('#pg-scaler .r-ref');
  ok('Take: Program (what OBS shows) has the reference in its new place', /"dx":60/.test(PG()) && !!pgRef && /translate\(60px, ?-30px\)/.test(pgRef.style.transform), pgRef && pgRef.style.transform);

  /* ---- the shortcuts sheet ---- */
  key('?'); await sleep(40);
  const sheet = D.body.textContent;
  ok('shortcuts: the sheet says how to pick a line and let go', /Pick the reference or the verse on its own/.test(sheet) && /Double-click it on Preview/.test(sheet) && /Back to the whole layer/.test(sheet));
  key('Escape'); await sleep(20);
  W.close();

  /* ============================== a linked lower third wearing a frame's look ============================== */
  {
    const { W: W0 } = boot(); await sleep(300);
    const cfg = W0.defaultConfig();
    const s = W0.createElement('scripture'); s.name = 'Verse'; s.source.kind = 'manual'; s.layout = { x: 120, y: 700, w: 1100, h: 300 };
    const fr = W0.createElement('media'); fr.name = 'Frame'; fr.layout = { x: 0, y: 0, w: 1920, h: 1080 };
    fr.box.mediaSrc = 'data:image/png;base64,iVBORw0KGgo='; fr.box.mediaType = 'image';
    const look = { ttype: 'scripture', layout: { x: 300, y: 760, w: 1320, h: 260 }, box: JSON.parse(JSON.stringify(s.box)), style: JSON.parse(JSON.stringify(s.style)) };
    fr.attach = [{ to: s.id, name: 'Plate', dt: 'scripture', look }];
    cfg.elements = [s, fr];
    W0.close();
    const { W: W2, D: D2 } = boot(cfg);
    await sleep(800);
    const els2 = () => JSON.parse(W2.localStorage.getItem('pplt.preview.v2')).elements;
    const S2 = () => els2().find(e => e.name === 'Verse'), F2 = () => els2().find(e => e.name === 'Frame');
    const sl2 = (k) => D2.querySelector('input[data-lay="' + k + '"]');
    ok('worn: the Scripture wears the frame\'s plate (set up)', !!sl2('p-ref-dx') && !!F2().attach && !!F2().attach[0].look);
    const i2 = sl2('p-ref-dx'); i2.value = '75'; i2.dispatchEvent(new W2.Event('input', { bubbles: true }));
    await sleep(40);
    ok('worn: moving the reference moves it in the look it wears, not its own design',
      F2().attach[0].look.style.ref.dx === 75 && !S2().style.ref.dx, JSON.stringify([F2().attach[0].look.style.ref.dx, S2().style.ref.dx]));
    const wr = [...D2.querySelectorAll('#pv-scaler > .lt-el')][0].querySelector('.r-ref');
    ok('worn: ...and Preview draws the worn look\'s reference moved', /translate\(75px, ?0px\)/.test(wr.style.transform), wr.style.transform);
    W2.close();
  }

  ok('no errors on the page', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log('PART-MOVE RESULT  pass=' + pass + '  fail=' + fail + '  ERRORS=' + (errors.length ? errors.length : 'NONE'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
