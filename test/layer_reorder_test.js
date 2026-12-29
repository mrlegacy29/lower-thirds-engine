// Reordering the Layers list (v1.20.0).
//
// The list's order is the stacking order: the top card is drawn at the back, the bottom one
// in front. A card moves with:
//  - its up / down arrows (Shift+click: all the way), disabled at the ends;
//  - its grip from the keyboard: Up / Down one place, Home / End to the top / bottom;
//  - over the list it says which end is the back and which is the front (1.106.2), and it names a layer that a stacking
//    number of its own, or its place in another card, puts past that end;
//  - a drag by its grip or its name: a line shows where it will land, Escape cancels, a
//    click that barely moves is still a click.
// Each move is one Undo step, stays in Preview until Take, and shows on Preview (a layer's own
// stacking number is set between its new neighbours' when theirs would hide the move).
const { JSDOM } = require('jsdom');
const path = require('path');
const html = require('fs').readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');

let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + extra)); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const errors = [];

// the cards stand 100px apart, 90px tall, in the order they are in the list
const ROW_H = 90, ROW_GAP = 100;
function prep(w) {
  w.LT_PP_HOME = null;
  w.ResizeObserver = class { observe() {} };
  w.EventSource = class { constructor() {} close() {} };
  w.requestAnimationFrame = (c) => setTimeout(c, 16);
  w.cancelAnimationFrame = (h) => clearTimeout(h);
  w.confirm = () => true; w.alert = () => {};
  w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
  w.Element.prototype.scrollIntoView = function () {};
  w.Element.prototype.setPointerCapture = function () {};
  w.fetch = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}), text: () => Promise.resolve('{}') });
  const mon = (el) => el.id === 'pvMon' || el.id === 'pgMon';
  Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return mon(this) ? 960 : 0; } });
  Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', { configurable: true, get() { return mon(this) ? 540 : 0; } });
  const R = (top, h) => ({ top, bottom: top + h, height: h, left: 0, right: 320, width: 320, x: 0, y: top });
  const base = w.Element.prototype.getBoundingClientRect;
  w.Element.prototype.getBoundingClientRect = function () {
    if (this.classList && this.classList.contains('elrow') && this.parentNode) {
      const rows = [...this.parentNode.children].filter(n => n.classList.contains('elrow'));
      return R(rows.indexOf(this) * ROW_GAP, ROW_H);
    }
    if (this.classList && this.classList.contains('ellist')) return R(0, 1000);
    if (this.id === 'panels') return R(-200, 2000);
    return base.call(this);
  };
  w.console.error = (...a) => errors.push(a.join(' '));
  w.onerror = (m) => errors.push(String(m));
}
function boot(seed) {
  return new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) { for (const k in (seed || {})) w.localStorage.setItem(k, seed[k]); prep(w); } });
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let elementsABCD = null;

(async () => {
  // four layers we can follow, A B C D from the top of the list
  const d0 = boot(); await sleep(500);
  elementsABCD = ['scripture', 'name', 'text', 'reference'].map((t, i) => {
    const e = JSON.parse(JSON.stringify(d0.window.createElement(t))); e.name = 'ABCD'[i]; return e; });
  d0.window.close();
  await run(boot({ 'pplt.preview.v2': JSON.stringify({ elements: elementsABCD }) }));
})().catch(e => { console.log('**FAIL**  threw: ' + (e && e.stack || e)); process.exit(1); });

async function run(dom2) {
  const W = dom2.window, D = W.document, $ = (id) => D.getElementById(id);
  const click = (n, o) => n && n.dispatchEvent(new W.MouseEvent('click', Object.assign({ bubbles: true, cancelable: true }, o || {})));
  const key = (n, k, o) => n.dispatchEvent(new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o || {})));
  const ptr = (n, type, y, o) => n.dispatchEvent(new W.PointerEvent(type, Object.assign({ bubbles: true, cancelable: true, pointerId: 7, button: 0, buttons: 1, clientX: 10, clientY: y }, o || {})));
  const PV = () => JSON.parse(W.localStorage.getItem('pplt.preview.v2'));
  const PGraw = () => W.localStorage.getItem('pplt.program.v2');
  const rows = () => [...D.querySelectorAll('.ellist > .elrow')];
  const names = () => rows().map(r => r.querySelector('.nm').firstChild.textContent.trim());
  const stored = () => PV().elements.map(e => e.name);
  const card = (name) => rows().find(r => r.querySelector('.nm').firstChild.textContent.trim() === name);
  await sleep(700);
  const pg0 = PGraw();
  ok('four named layers, A to D', same(names(), ['A', 'B', 'C', 'D']) && same(stored(), ['A', 'B', 'C', 'D']), names().join(','));
  ok('every card has a grip to drag it by', rows().every(r => r.querySelector('.lhead .lgrip')));
  ok('...the grip says what it does', /Drag/.test(card('A').querySelector('.lgrip').title) && /arrow keys/.test(card('A').querySelector('.lgrip').getAttribute('aria-label')));
  ok('the grip says which end is the back and which the front', /drawn at the back/.test(card('A').querySelector('.lgrip').title) &&
     /in front/.test(card('A').querySelector('.lgrip').title));
  ok('the top card\'s up arrow and the bottom card\'s down arrow are off', card('A').querySelector('.ic.mvup').disabled &&
     card('D').querySelector('.ic.mvdn').disabled && !card('A').querySelector('.ic.mvdn').disabled && !card('D').querySelector('.ic.mvup').disabled);
  ok('the arrows say which way is back and front', /further back/.test(card('B').querySelector('.ic.mvup').title) && /further forward/.test(card('B').querySelector('.ic.mvdn').title));

  const say = (id) => { const n = $(id); return n && n.style.display !== 'none' ? n.textContent : ''; };
  ok('over the list it says what the top and the bottom of it are', say('layBack') === 'Top of the list:behind all other layers' && say('layFront') === 'Bottom of the list:in front of all other layers' &&
     $('layBack').nextElementSibling === $('layFront') && $('layFront').nextElementSibling === D.querySelector('.ellist'), say('layBack') + ' / ' + say('layFront'));

  /* ---- the arrows ---- */
  click(card('A').querySelector('.ic.mvdn')); await sleep(20);
  ok('down moves a card one place', same(names(), ['B', 'A', 'C', 'D']) && same(stored(), ['B', 'A', 'C', 'D']), names().join(','));
  ok('...Preview restacks to match (its layers are painted in the new order)', (() => {
    const els = [...$('pv-scaler').children].filter(n => n.classList.contains('lt-el'));
    const first = els[0] && els[0].textContent, second = els[1] && els[1].textContent;
    // B (a Name) is now at the back, A (the scripture) right over it
    return els.length === 4 && /Pastor|Name/.test(first) && /God|Lord|Psalm|John/.test(second);
  })(), [...$('pv-scaler').children].map(n => (n.textContent || '').slice(0, 20)).join(' | '));
  ok('...the moved card flashes where it landed', card('A').classList.contains('justmoved'));
  ok('...and the keyboard stays on its arrow', D.activeElement === card('A').querySelector('.ic.mvdn'));
  ok('...Program is untouched until Take', PGraw() === pg0);
  click(card('D').querySelector('.ic.mvup'), { shiftKey: true }); await sleep(20);
  ok('Shift+click up sends a card to the top', same(names(), ['D', 'B', 'A', 'C']), names().join(','));
  click(card('D').querySelector('.ic.mvdn'), { shiftKey: true }); await sleep(20);
  ok('Shift+click down sends it to the bottom', same(names(), ['B', 'A', 'C', 'D']), names().join(','));

  /* ---- the grip, from the keyboard ---- */
  const where = () => PV().elements.map(e => e.name + ':' + e.layout.x + ',' + e.layout.y).sort().join(' ');
  const sel0 = where();
  card('B').querySelector('.lgrip').focus();
  key(D.activeElement, 'ArrowDown'); await sleep(20);
  ok('the grip: Down moves the card one place', same(names(), ['A', 'B', 'C', 'D']), names().join(','));
  ok('...the keyboard stays on its grip', D.activeElement === card('B').querySelector('.lgrip'));
  ok('...and the arrow key moved no layer on Preview', where() === sel0, where());
  key(D.activeElement, 'End'); await sleep(20);
  ok('...End: to the bottom', same(names(), ['A', 'C', 'D', 'B']), names().join(','));
  key(D.activeElement, 'Home'); await sleep(20);
  ok('...Home: to the top', same(names(), ['B', 'A', 'C', 'D']), names().join(','));
  key(D.activeElement, 'ArrowUp'); await sleep(20);
  ok('...Up at the top does nothing', same(names(), ['B', 'A', 'C', 'D']));
  // put it back to A B C D
  key(D.activeElement, 'ArrowDown'); await sleep(20);
  ok('back to A B C D', same(names(), ['A', 'B', 'C', 'D']), names().join(','));

  /* ---- Undo ---- */
  const undo = $('btnUndo');
  click(undo); await sleep(30);
  ok('Undo takes back the last move', same(names(), ['B', 'A', 'C', 'D']), names().join(','));
  click($('btnRedo')); await sleep(30);
  ok('...Redo puts it back', same(names(), ['A', 'B', 'C', 'D']), names().join(','));

  /* ---- dragging by the grip ---- */
  // A's grip at y=10; drop at y=260: past B (mid 145) and C (mid 245), before D (mid 345)
  const gA = card('A').querySelector('.lgrip');
  ptr(gA, 'pointerdown', 10);
  ptr(W, 'pointermove', 100); await sleep(20);
  ok('a drag lifts the card and shows where it will land', card('A').classList.contains('dragging') && !!D.querySelector('.ellist .lt-dropline') &&
     D.body.classList.contains('lt-dragging'));
  ptr(W, 'pointermove', 260); await sleep(40);
  ok('...the line sits between C and D', D.querySelector('.lt-dropline').style.top === '295px', D.querySelector('.lt-dropline').style.top);
  ok('...nothing has moved yet', same(stored(), ['A', 'B', 'C', 'D']));
  ptr(W, 'pointerup', 260); await sleep(40);
  ok('letting go puts it there', same(names(), ['B', 'C', 'A', 'D']) && same(stored(), ['B', 'C', 'A', 'D']), names().join(','));
  ok('...the drag leaves nothing behind', !D.querySelector('.lt-dropline,.elrow.dragging') && !D.body.classList.contains('lt-dragging'));
  ok('...and the dragged layer is selected', D.querySelector('.elrow.sel') === card('A'));
  click($('btnUndo')); await sleep(30);
  ok('a drag is one Undo step', same(names(), ['A', 'B', 'C', 'D']), names().join(','));

  // to the very end: below the last card
  ptr(card('B').querySelector('.lgrip'), 'pointerdown', 110);
  ptr(W, 'pointermove', 200); ptr(W, 'pointermove', 390); await sleep(40);
  ok('dragged below the last card, the line sits under it', D.querySelector('.lt-dropline').style.top === '394px', D.querySelector('.lt-dropline').style.top);
  ptr(W, 'pointerup', 390); await sleep(40);
  ok('...and it lands at the bottom', same(names(), ['A', 'C', 'D', 'B']), names().join(','));

  // Escape cancels
  ptr(card('D').querySelector('.lgrip'), 'pointerdown', 210);
  ptr(W, 'pointermove', 40); await sleep(20);
  key(D.body, 'Escape'); await sleep(20);
  ptr(W, 'pointerup', 40); await sleep(30);
  ok('Escape cancels a drag: nothing moves, nothing left behind', same(names(), ['A', 'C', 'D', 'B']) && !D.querySelector('.lt-dropline,.elrow.dragging'), names().join(','));

  // by the name: a real drag moves it; a click that barely moves is a click
  ptr(card('B').querySelector('.nm'), 'pointerdown', 310);
  ptr(W, 'pointermove', 312); ptr(W, 'pointerup', 312); await sleep(20);
  click(card('B').querySelector('.nm')); await sleep(20);
  ok('a click on the name (that barely moves) still selects, and moves nothing', D.querySelector('.elrow.sel') === card('B') && same(names(), ['A', 'C', 'D', 'B']));
  ptr(card('B').querySelector('.nm'), 'pointerdown', 310);
  ptr(W, 'pointermove', 200); ptr(W, 'pointermove', 20); await sleep(30);
  ptr(W, 'pointerup', 20); await sleep(30);
  ok('dragging by the name moves it too', same(names(), ['B', 'A', 'C', 'D']), names().join(','));

  /* ---- stacking numbers never hide a move ---- */
  {
    // D is pinned in front with stacking layer 5; moving A below it must put A in front of D
    const cfg = PV(); cfg.elements.find(e => e.name === 'D').layer = 5;
    W.localStorage.setItem('pplt.preview.v2', JSON.stringify(cfg));
  }
  const seed = {}; for (let i = 0; i < W.localStorage.length; i++) { const k = W.localStorage.key(i); seed[k] = W.localStorage.getItem(k); }
  W.close();
  const dom3 = boot(seed);
  const W3 = dom3.window, D3 = W3.document;
  await sleep(700);
  const PV3 = () => JSON.parse(W3.localStorage.getItem('pplt.preview.v2'));
  const card3 = (name) => [...D3.querySelectorAll('.ellist > .elrow')].find(r => r.querySelector('.nm').firstChild.textContent.trim() === name);
  const g = card3('A').querySelector('.lgrip'); g.focus();
  g.dispatchEvent(new W3.KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true })); await sleep(20);
  const A = PV3().elements.find(e => e.name === 'A');
  ok('moved below a layer pinned in front (stacking 5), it takes that stacking too, so it really is in front', A.layer === 5 &&
     PV3().elements.map(e => e.name).join('') === 'BCDA', A.layer + ' ' + PV3().elements.map(e => e.name).join(''));
  const g2 = card3('D').querySelector('.lgrip'); g2.focus();
  g2.dispatchEvent(new W3.KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true })); await sleep(20);
  const Dl = PV3().elements.find(e => e.name === 'D');
  ok('...and a pinned layer moved to the back comes down to its new neighbour\'s', Dl.layer === 0 && PV3().elements.map(e => e.name).join('') === 'DBCA',
     Dl.layer + ' ' + PV3().elements.map(e => e.name).join(''));

  W3.close();

  /* ---- a linked lower third has no card of its own: the arrows and a drag step over it ----
     N, S, F, T from the top of the list, S linked to the frame F: the cards read N, F, T. */
  {
    const d0 = boot(); await sleep(500);
    const mk = (t, n) => { const e = JSON.parse(JSON.stringify(d0.window.createElement(t))); e.name = n; return e; };
    const N = mk('name', 'N'), S = mk('scripture', 'S'), F = mk('media', 'F'), T = mk('text', 'T');
    d0.window.close();
    F.attach = [{ to: S.id, name: 'Plate', from: 'bg:plate.png', src: '/bin/plate.png', type: 'image' }];
    const dom4 = boot({ 'pplt.preview.v2': JSON.stringify({ elements: [N, S, F, T] }) });
    const W4 = dom4.window, D4 = W4.document;
    await sleep(700);
    const PV4 = () => JSON.parse(W4.localStorage.getItem('pplt.preview.v2'));
    const order = () => PV4().elements.map(e => e.name).join('');
    const rows4 = () => [...D4.querySelectorAll('.ellist > .elrow')];
    const cards = () => rows4().map(r => r.querySelector('.nm').firstChild.textContent.trim()).join('');
    const card4 = (n) => rows4().find(r => r.querySelector('.nm').firstChild.textContent.trim() === n);
    const click4 = (n, o) => n && n.dispatchEvent(new W4.MouseEvent('click', Object.assign({ bubbles: true, cancelable: true }, o || {})));
    const key4 = (n, k) => n.dispatchEvent(new W4.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    ok('linked: the scripture has no card of its own; the cards read N F T', cards() === 'NFT' && order() === 'NSFT', cards() + ' / ' + order());
    ok('...it is in the frame\'s card instead', !!card4('F').querySelector('.attrow.lnk[data-link-el="' + S.id + '"]'));
    click4(card4('T').querySelector('.ic.mvup')); await sleep(30);
    ok('T\'s up arrow passes F in one press (stepping over S, which has no card)', cards() === 'NTF' && order() === 'NSTF', cards() + ' / ' + order());
    click4(card4('N').querySelector('.ic.mvdn')); await sleep(30);
    ok('N\'s down arrow lands it below the next card, T', cards() === 'TNF' && order() === 'STNF', cards() + ' / ' + order());
    const gF = card4('F').querySelector('.lgrip'); gF.focus(); key4(gF, 'ArrowUp'); await sleep(30);
    ok('F\'s grip, Arrow up: one card up', cards() === 'TFN' && order() === 'STFN', cards() + ' / ' + order());
    ok('...and the first card\'s up arrow is off even with S above it', card4('T').querySelector('.ic.mvup').disabled);
    ok('...and the line for the top names S, which is behind the first card though it has no card', D4.getElementById('layBack').textContent === 'Top of the list:behind all other layers, except \u201CS\u201D' && D4.getElementById('layFront').textContent === 'Bottom of the list:in front of all other layers', D4.getElementById('layBack').textContent);
    // drag N (third card) to the top: the drop line sits above T
    const ptr4 = (n, type, y) => n.dispatchEvent(new W4.PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 9, button: 0, buttons: 1, clientX: 10, clientY: y }));
    const gN = card4('N').querySelector('.lgrip');
    ptr4(gN, 'pointerdown', 245); ptr4(W4, 'pointermove', 200); ptr4(W4, 'pointermove', 20); await sleep(40);
    ptr4(W4, 'pointerup', 20); await sleep(40);
    ok('a drag to the top of the cards puts it first', cards() === 'NTF' && order().indexOf('N') < order().indexOf('T'), cards() + ' / ' + order());
    W4.close();
  }

  /* ---- what the two ends say when a layer's own stacking overrules the list ---- */
  {
    const see = async (list) => { const x = boot({ 'pplt.preview.v2': JSON.stringify({ elements: list }) }); await sleep(600); const t = (id) => { const n = x.window.document.getElementById(id); return !n ? '?' : n.style.display === 'none' ? '' : n.textContent.replace(/^(Top|Bottom) of the list:/, ''); };
      const o = [t('layBack'), t('layFront')]; o.t = (x.window.document.getElementById('layFront') || {}).title; return { o, x }; };
    const mk = (n, o) => Object.assign(JSON.parse(JSON.stringify(elementsABCD['ABCD'.indexOf(n)])), o || {});
    let r = await see([mk('A'), mk('B', { layer: 10 }), mk('C')]);
    ok('a layer set to stay on top is named at the front', same([...r.o], ['behind all other layers', 'in front of all other layers, except \u201CB\u201D']) && /Stacking layer/.test(r.o.t), JSON.stringify(r.o));
    const D5 = r.x.window.document, cb = [...D5.querySelectorAll('.ellist > .elrow')][2]; cb.querySelector('.ic.mvup').dispatchEvent(new r.x.window.MouseEvent('click', { bubbles: true, cancelable: true })); await sleep(300);
    ok('...and once it is the last card there is nothing to name', D5.getElementById('layFront').textContent === 'Bottom of the list:in front of all other layers', D5.getElementById('layFront').textContent); r.x.window.close();
    r = await see([mk('A'), mk('B', { layer: -5 }), mk('C', { layer: -5 }), mk('D', { layer: -5 })]);
    ok('three that sit behind the first card: a number, not a row of names', r.o[0] === 'behind all other layers, except 3 of them' && r.o[1] === 'in front of all other layers, except \u201CA\u201D', JSON.stringify(r.o)); r.x.window.close();
    r = await see([mk('A'), mk('C', { yieldTo: true })]);
    ok('a layer at the front that yields: it says where it goes under', r.o[1] === 'in front of all other layers, but under a lower third it overlaps', JSON.stringify(r.o)); r.x.window.close();
    r = await see([mk('A')]);
    ok('one layer alone: nothing to say', same([...r.o], ['', '']), JSON.stringify(r.o)); r.x.window.close();
  }

  ok('nothing threw', errors.length === 0, errors.slice(0, 4).join(' | '));
  console.log('\nLAYER-REORDER RESULT  pass=' + pass + '  fail=' + fail + '  ERRORS=' + (errors.length ? errors.slice(0, 3).join(' | ') : 'NONE'));
  process.exit(fail ? 1 : 0);
}
