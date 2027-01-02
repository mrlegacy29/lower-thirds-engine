// The right-click menu on Preview (v1.16.0).
//
// Right-click a layer on the Preview monitor, or its card in the Layers list, and a menu of
// the edits an operator reaches for most comes up: Transform (center, line up with the safe
// area, move to a corner, full width, fill, reset size), Arrange (front / forward / backward /
// back, the stacking layer), show / hide, Shows on, stay on through clears, Animation,
// Background, Text, Picture, Edit (the inspector's tabs), Layers here, Rename, Copy / Paste
// look, Duplicate, Export and Delete. Right-click empty Preview for Add a layer here, Select a
// layer and the safe-area guides. This suite drives every one of them and checks:
//   - each edits PREVIEW only (Program is untouched until Take) and lands on the stage;
//   - the right button never starts a drag;
//   - the keyboard: arrows, Enter, Escape, Shift+F10, plus Del / Ctrl+D / arrow nudges on the
//     selected layer, and none of those while a field has the keyboard;
//   - a click elsewhere closes it, and the cards open the same menu.
const { JSDOM } = require('jsdom');
const path = require('path');
const html = require('fs').readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');

let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || !extra ? '' : '   -> ' + extra)); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const errors = [];
let confirmAnswer = true;
const confirms = [];
const dom = new JSDOM(html, {
  url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
  beforeParse(w) {
    w.LT_PP_HOME = null;
    w.ResizeObserver = class { observe() {} };
    w.EventSource = class { constructor() {} close() {} };
    w.requestAnimationFrame = (c) => setTimeout(c, 0);
    w.confirm = (m) => { confirms.push(String(m)); return confirmAnswer; };
    w.alert = () => {};
    w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
    w.Element.prototype.scrollIntoView = function () {};
    w.fetch = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}), text: () => Promise.resolve('{}') });
    w.console.error = (...a) => errors.push(a.join(' '));
    w.onerror = (m) => errors.push(String(m));
  }
});
const W = dom.window, D = W.document;
const $ = (id) => D.getElementById(id);
const PV = () => JSON.parse(W.localStorage.getItem('pplt.preview.v2'));
const PG = () => W.localStorage.getItem('pplt.program.v2');
const els = () => PV().elements;
const byName = (n) => els().find(e => e.name === n);
const roots = () => [...D.querySelectorAll('#pv-scaler > .lt-el')];      // (the layers; the line round the picked one is there too)
const rootOf = (id) => roots()[els().findIndex(e => e.id === id)];
const menus = () => [...D.querySelectorAll('.ctx-menu')];
const top = () => menus()[menus().length - 1];
const item = (label, m) => [...(m || top() || D).querySelectorAll('.ctx-it')].find(b => b.querySelector('.ctx-l').textContent === label);
const itemId = (id, m) => (m || menus()[0] || D).querySelector('.ctx-it[data-ctx="' + id + '"]');
const ev = (n, type, o) => n.dispatchEvent(new W.MouseEvent(type, Object.assign({ bubbles: true, cancelable: true, clientX: 200, clientY: 150 }, o || {})));
const rclick = (n, o) => ev(n, 'contextmenu', Object.assign({ button: 2 }, o || {}));
const click = (n) => ev(n, 'click');
const key = (k, o) => { const t = (o && o.target) || D.activeElement || D.body;
  t.dispatchEvent(new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o || {}))); };
// open a submenu by hovering its item, then pick an entry in it
async function pick(path) {
  let m = menus()[0];
  for (let i = 0; i < path.length; i++) {
    const b = typeof path[i] === 'string' && path[i].startsWith('#') ? itemId(path[i].slice(1), m) : item(path[i], m);
    if (!b) throw new Error('no menu item "' + path[i] + '" in [' + [...m.querySelectorAll('.ctx-l')].map(x => x.textContent).join(' | ') + ']');
    if (i < path.length - 1) { ev(b, 'mouseover'); b.dispatchEvent(new W.MouseEvent('mouseenter')); await sleep(130); m = top(); }
    else { click(b); await sleep(60); }
  }
}
const menuFor = async (name) => { const d = byName(name); rclick(rootOf(d.id)); await sleep(60); return d; };

(async () => {
  await sleep(700);
  const program0 = PG();

  /* ---- opening it on a layer ---- */
  const sc = byName('Scripture');
  ok('the console boots with its two stock layers', !!sc && els().length === 2);
  const L0 = JSON.stringify(sc.layout);
  // the right button selects but never drags
  const r0 = rootOf(sc.id);
  r0.dispatchEvent(new W.MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 2, clientX: 200, clientY: 150 }));
  r0.dispatchEvent(new W.MouseEvent('pointermove', { bubbles: true, cancelable: true, button: 2, clientX: 400, clientY: 350 }));
  r0.dispatchEvent(new W.MouseEvent('pointerup', { bubbles: true, cancelable: true, button: 2, clientX: 400, clientY: 350 }));
  await sleep(40);
  ok('a right-button press on a layer never drags it', JSON.stringify(byName('Scripture').layout) === L0);
  rclick(r0); await sleep(60);
  ok('right-clicking a layer on Preview opens the menu', menus().length === 1);
  ok('...headed with the layer\'s name', menus()[0].querySelector('.ctx-h').textContent === 'Scripture');
  ok('...and it selects that layer', D.querySelector('.elrow.sel') && D.querySelector('.elrow.sel').getAttribute('data-el') === sc.id);
  const labels = [...menus()[0].querySelectorAll(':scope > .ctx-it .ctx-l')].map(x => x.textContent);
  ['Hide this layer', 'When it shows', 'Size and position', 'Rotate and flip', 'In front or behind', 'Text', 'Background', 'Animation', 'Rename\u2026', 'Duplicate', 'Copy and paste', 'More', 'Delete'].forEach(l =>
    ok('it offers "' + l + '"', labels.indexOf(l) >= 0, labels.join(' | ')));
  ok('no Picture entry on a layer without a picture', labels.indexOf('Picture') < 0);
  ok('...in groups: fifteen lines at most', labels.length <= 15, labels.length);
  { const inside = async (id) => { ev(itemId(id), 'mouseover'); itemId(id).dispatchEvent(new W.MouseEvent('mouseenter')); await sleep(130); return [...top().querySelectorAll('.ctx-l')].map(x => x.textContent).join(' | '); };
    let l = await inside('when'); ok('When it shows: which slides, and what the clear keys do', /Shows on/.test(l) && /When cleared/.test(l), l);
    l = await inside('copy'); ok('Copy and paste: the layer, and its look', /Copy layer/.test(l) && /Paste layer/.test(l) && /Copy look/.test(l) && /Paste look/.test(l), l); ok('Paste look waits for a copied look', itemId('pastelook', top()).disabled);
    l = await inside('more'); ok('More: all its settings, Export, Undo', /All its settings/.test(l) && /Export this layer/.test(l) && /Undo/.test(l), l); }
  ok('submenus are marked, and say so to a screen reader', itemId('transform').classList.contains('has-sub') && itemId('transform').getAttribute('aria-haspopup') === 'menu');
  ok('the menu sits inside the console, so its skin applies', !!menus()[0].closest('#console-root'));

  /* ---- closing ---- */
  key('Escape'); await sleep(20);
  ok('Escape closes it', menus().length === 0);
  await menuFor('Scripture');
  ev(D.body, 'mousedown'); await sleep(20);
  ok('a click anywhere else closes it', menus().length === 0);

  /* ---- Transform ---- */
  await menuFor('Scripture');
  await pick(['#transform', 'Center on screen']);
  let L = byName('Scripture').layout;
  ok('Transform > Center on screen centres it', L.x === (1920 - L.w) / 2 && L.y === (1080 - L.h) / 2, JSON.stringify(L));
  ok('...and the menu closes after a pick', menus().length === 0);
  ok('...it is drawn there on Preview', rootOf(byName('Scripture').id).style.left === L.x + 'px' || /translate|left/.test(rootOf(byName('Scripture').id).getAttribute('style')));
  ok('...and Program is untouched (Take sends it)', PG() === program0);
  ok('...so TAKE lights up', /pending/.test($('btnTrans').className));
  await menuFor('Scripture'); await pick(['#transform', '#align', 'Left edge']);
  ok('Line up with the safe area > Left edge: x = 192', byName('Scripture').layout.x === 192);
  await menuFor('Scripture'); await pick(['#transform', '#align', 'Bottom edge']);
  L = byName('Scripture').layout;
  ok('...Bottom edge: the bottom sits on the safe line (972)', L.y + L.h === 972, JSON.stringify(L));
  await menuFor('Scripture'); await pick(['#transform', '#align', 'Right edge']);
  L = byName('Scripture').layout;
  ok('...Right edge: the right side on 1728', L.x + L.w === 1728, JSON.stringify(L));
  await menuFor('Scripture'); await pick(['#transform', '#align', 'Top edge']);
  ok('...Top edge: y = 108', byName('Scripture').layout.y === 108);
  await menuFor('Scripture'); await pick(['#transform', 'Center horizontally']);
  L = byName('Scripture').layout;
  ok('Center horizontally leaves y alone', L.x === (1920 - L.w) / 2 && L.y === 108);
  await menuFor('Scripture'); await pick(['#transform', 'Center vertically']);
  L = byName('Scripture').layout;
  ok('Center vertically', L.y === (1080 - L.h) / 2);
  await menuFor('Scripture'); await pick(['#transform', 'Move to', 'Top right']);
  L = byName('Scripture').layout;
  ok('Move to > Top right', L.x === 1920 - 120 - L.w && L.y === 80, JSON.stringify(L));
  await menuFor('Scripture'); await pick(['#transform', 'Move to', 'Lower third']);
  L = byName('Scripture').layout;
  ok('Move to > Lower third (the inspector\'s own preset)', L.x === 120 && L.y + L.h <= 1000);
  await menuFor('Scripture'); await pick(['#transform', 'Full width']);
  L = byName('Scripture').layout;
  ok('Full width', L.x === 0 && L.w === 1920);
  await menuFor('Scripture'); await pick(['#transform', 'Fill the screen']);
  L = byName('Scripture').layout;
  ok('Fill the screen', L.x === 0 && L.y === 0 && L.w === 1920 && L.h === 1080);
  await menuFor('Scripture'); await pick(['#transform', 'Reset to its first size']);
  L = byName('Scripture').layout;
  ok('Reset to its first size: a new Scripture\'s 1100 x 280, kept centred', L.w === 1100 && L.h === 280 && L.x === 410 && L.y === 400, JSON.stringify(L));
  await menuFor('Scripture'); await pick(['#transform', 'Exact position and size\u2026']);
  const insp = D.querySelector('details.sec[data-sec="element"]');
  ok('Exact position and size opens the inspector on its Layout tab', !!insp && insp.open && insp.getAttribute('data-itab') === 'layout' );

  /* ---- Add a layer here, Select a layer, guides: empty Preview ---- */
  // give Preview a size, so a click maps to stage pixels (jsdom does no layout)
  $('pv-scaler').getBoundingClientRect = () => ({ left: 0, top: 0, width: 960, height: 540, right: 960, bottom: 540, x: 0, y: 0 });
  rclick($('pvMon'), { clientX: 480, clientY: 100 }); await sleep(60);
  ok('right-clicking empty Preview opens the Preview menu', menus().length === 1 && menus()[0].querySelector('.ctx-h').textContent === 'Preview');
  ok('...offering Add a layer here, Select a layer and the guides', !!itemId('add') && item('Add a layer here', menus()[0]) && !!itemId('select') && !!itemId('safe'));
  await pick(['#add', '#add-text', 'Name/title']);
  const nm = els()[els().length - 1];
  ok('Add a layer here > Name/title adds one, selected', els().length === 3 && nm.type === 'name' && D.querySelector('.elrow.sel').getAttribute('data-el') === nm.id);
  ok('...centred on the spot that was clicked (960, 200 in stage pixels)', Math.round(nm.layout.x + nm.layout.w / 2) === 960 && Math.round(nm.layout.y + Math.min(nm.layout.h / 2, 200)) === 200 || (nm.layout.y === 0 && nm.layout.x + nm.layout.w / 2 === 960), JSON.stringify(nm.layout));
  const safe0 = !!PV().out.safe;
  rclick($('pvMon'), { clientX: 10, clientY: 10 }); await sleep(60);
  ok('Safe-area guides shows its state as a tick', item('Safe-area guides', menus()[0]).getAttribute('aria-checked') === String(safe0));
  await pick(['Safe-area guides']);
  ok('...and turns them on and off', !!PV().out.safe === !safe0 && ($('pvSafe').style.display === 'block') === !safe0);
  rclick($('pvMon'), { clientX: 10, clientY: 10 }); await sleep(60);
  await pick(['#select', 'Scripture']);
  ok('Select a layer picks one (even one hidden under another)', D.querySelector('.elrow.sel').getAttribute('data-el') === byName('Scripture').id);

  /* ---- Layers here: two layers under the pointer ---- */
  // Scripture (410,400,1100,280) and the new Name overlap at stage (960, 480)?  Put Name there.
  const nmId = nm.id;
  rclick(rootOf(nmId)); await sleep(60); await pick(['#transform', 'Center on screen']);
  rclick(rootOf(nmId), { clientX: 480, clientY: 270 }); await sleep(60);
  await pick(['#more', '#here', 'Scripture']); ok('two layers under the pointer: "Layers here", under More', true);
  ok('...which switches to the one underneath', D.querySelector('.elrow.sel').getAttribute('data-el') === byName('Scripture').id);

  /* ---- Arrange ---- */
  const order = () => els().map(e => e.name);
  const first = order()[0];
  rclick(rootOf(byName(first).id)); await sleep(60);
  ev(itemId('arrange'), 'mouseenter'); itemId('arrange').dispatchEvent(new W.MouseEvent('mouseenter')); await sleep(130);
  ok('Arrange: Send backward and Send to back are greyed out for the bottom layer', item('Send backward').disabled && item('Send to back').disabled && !item('Bring forward').disabled);
  click(item('Bring to front')); await sleep(60);
  ok('Bring to front moves it to the top of the stack', order()[order().length - 1] === first, order().join(','));
  rclick(rootOf(byName(first).id)); await sleep(60); await pick(['#arrange', 'Send backward']);
  ok('Send backward: one step down', order()[order().length - 2] === first, order().join(','));
  rclick(rootOf(byName(first).id)); await sleep(60); await pick(['#arrange', 'Send to back']);
  ok('Send to back: the bottom', order()[0] === first, order().join(','));
  rclick(rootOf(byName(first).id)); await sleep(60); await pick(['#arrange', 'Bring forward']);
  ok('Bring forward: one step up', order()[1] === first, order().join(','));
  rclick(rootOf(byName(first).id)); await sleep(60); await pick(['#arrange', 'On top of everything']);
  ok('Stacking layer > On top of everything (10)', byName(first).layer === 10);
  rclick(rootOf(byName(first).id)); await sleep(60);
  ev(itemId('arrange'), 'mouseenter'); itemId('arrange').dispatchEvent(new W.MouseEvent('mouseenter')); await sleep(130);
  ok('...shown ticked next time', item('On top of everything').getAttribute('aria-checked') === 'true' && item('Normal').getAttribute('aria-checked') === 'false');
  click(item('Normal')); await sleep(60);
  // a logo is stacked at 10: bringing the Name in front of it lifts the Name's layer too
  rclick($('pvMon'), { clientX: 10, clientY: 10 }); await sleep(60); await pick(['#add', '#add-pics', 'Logo / Slogan']);
  const logo = els()[els().length - 1];
  rclick(rootOf(nmId)); await sleep(60); await pick(['#arrange', 'Bring to front']);
  ok('Bring to front over a layer stacked "on top of everything" lifts it level, so it really is in front', els()[els().length - 1].id === nmId && els().find(e => e.id === nmId).layer === 10);
  rclick(rootOf(nmId)); await sleep(60); await pick(['#arrange', 'Send to back']);
  ok('Send to back: first in the list, stacking layer back to the lowest', els()[0].id === nmId && els().find(e => e.id === nmId).layer === 0);

  /* ---- show / hide, Shows on, clears ---- */
  await menuFor('Scripture'); await pick(['#visible']);
  ok('Hide this layer hides it', byName('Scripture').visible === false);
  await menuFor('Scripture');
  ok('...and the entry then reads Show this layer', itemId('visible').textContent.indexOf('Show this layer') >= 0);
  await pick(['#visible']);
  ok('Show this layer brings it back', byName('Scripture').visible === true);
  await menuFor('Scripture'); await pick(['#when', '#shows', 'Always on air']);
  ok('Shows on > Always on air: on through clears, like the card\'s list', byName('Scripture').clearImmune === true && byName('Scripture').visible === true);
  const card = () => D.querySelector('.elrow[data-el="' + byName('Scripture').id + '"] select.ppbind');
  ok('...and the card\'s Shows on list agrees', /alwaysLive/.test(card().value));
  await menuFor('Scripture'); await pick(['#when', '#shows', 'Never show']);
  ok('Shows on > Never show hides it', byName('Scripture').visible === false);
  await menuFor('Scripture'); await pick(['#when', '#shows', 'Any slide']);
  ok('Shows on > Any slide: shown, no binding, not immune', byName('Scripture').visible === true && !byName('Scripture').ppMatch && byName('Scripture').clearImmune === false);
  await menuFor('Scripture'); await pick(['#when', '#shows', 'Type a label\u2026']);
  await sleep(30);
  const ask = D.querySelector('.lt-ask');
  ok('Shows on > Type a label asks for it', !!ask);
  ask.querySelector('input').value = 'Sermon verse'; click(ask.querySelector('[data-ask="ok"]')); await sleep(80);
  ok('...and binds the layer to it', byName('Scripture').ppMatch === 'L:Sermon verse');
  await menuFor('Scripture'); for (const k of ['when', 'shows']) { ev(itemId(k, top()), 'mouseover'); itemId(k, top()).dispatchEvent(new W.MouseEvent('mouseenter')); await sleep(130); }
  ok('...shown ticked among the slide labels, where a typed label joins the list', (() => { const b = item('Sermon verse'); return !!b && b.getAttribute('aria-checked') === 'true'; })(), top().textContent.slice(0, 300));
  key('Escape'); key('Escape'); key('Escape'); await sleep(20);
  await menuFor('Scripture'); await pick(['#when', '#immune', 'Never comes down']);
  ok('When cleared > Never comes down', byName('Scripture').clearImmune === true && !byName('Scripture').clr, [byName('Scripture').clr, byName('Scripture').clearImmune]);
  await menuFor('Scripture'); await pick(['#when', '#immune', 'Stays up until F1']);
  ok('...Stays up until F1: Clear Slide leaves it', byName('Scripture').clr === 'f1', byName('Scripture').clr);
  await menuFor('Scripture'); await pick(['#when', '#immune', 'F1 or F2 takes it down']);
  ok('...and back to either', byName('Scripture').clearImmune === false && !byName('Scripture').clr, [byName('Scripture').clr, byName('Scripture').clearImmune]);

  /* ---- Animation ---- */
  // several at once: a click adds one, a click on a ticked one takes it out again
  const kinds = (k) => { const a = byName('Scripture').anim; return [a[k], ...(a[k + 'More'] || [])]; }, inWas = kinds('in'), outWas = kinds('out');
  const NAME = { 'slide-up': 'Slide up', 'slide-down': 'Slide down', fade: 'Fade' };
  await menuFor('Scripture'); await pick(['#anim', 'Comes in with', 'Fade']);
  ok('Animation > Comes in with > Fade: together with what it had', inWas.join() === 'slide-up' && kinds('in').slice().sort().join() === 'fade,slide-up', [inWas, kinds('in')]);
  await menuFor('Scripture'); await pick(['#anim', 'Comes in with', NAME[inWas[0]]]);
  ok('...a click on the other one takes that out: Fade alone', kinds('in').join() === 'fade', kinds('in'));
  await menuFor('Scripture'); await pick(['#anim', 'Goes out with', 'Zoom out']);
  ok('Animation > Goes out with > Zoom out: together with what it had', kinds('out').indexOf('zoom-out') >= 0 && kinds('out').length === outWas.length + 1, [outWas, kinds('out')]);
  for (const k of outWas) { await menuFor('Scripture'); await pick(['#anim', 'Goes out with', NAME[k]]); }
  ok('...and alone', kinds('out').join() === 'zoom-out', kinds('out'));
  await menuFor('Scripture'); await pick(['#anim', 'Speed', 'Slow  (900 ms)']);
  ok('Animation > Speed > Slow: 900 ms in, 720 out', byName('Scripture').anim.durIn === 900 && byName('Scripture').anim.durOut === 720);
  await menuFor('Scripture'); ev(itemId('anim'), 'mouseenter'); itemId('anim').dispatchEvent(new W.MouseEvent('mouseenter')); await sleep(130);
  ev(item('Comes in with'), 'mouseenter'); item('Comes in with').dispatchEvent(new W.MouseEvent('mouseenter')); await sleep(130);
  ok('...the current choice carries a tick', item('Fade').getAttribute('aria-checked') === 'true' && item('Slide up').getAttribute('aria-checked') === 'false');
  { const l = [...top().querySelectorAll('.ctx-it')]; ok('...and the list is the inspector\'s own (13 animations), after all the transitions', l.length === 14 && /^Any transition/.test(l[0].textContent.trim()), l.map(x => x.textContent.trim())); }
  key('Escape'); key('Escape'); key('Escape'); await sleep(20);
  await menuFor('Scripture'); await pick(['#anim', 'Goes out with', '#anim-tout']); await sleep(60);
  { const pop = D.querySelector('.sh-txp'); ok('Any transition: the pictures of them all, at going out', !!pop && /Going out/.test((pop.querySelector('.hd .seg .on') || {}).textContent || ''), pop && pop.textContent.slice(0, 80)); const was = byName('Scripture').anim.out; const b = pop && pop.querySelector('[data-tx="page"]'); if (b) b.dispatchEvent(new W.MouseEvent('click', { bubbles: true })); await sleep(20); ok('... a page turn for going out, and coming in stays as it was', byName('Scripture').anim.tout && byName('Scripture').anim.tout.type === 'page' && !byName('Scripture').anim.tin && byName('Scripture').anim.out === was, byName('Scripture').anim); const x = pop && pop.querySelector('.hd .sh-ib'); if (x) x.dispatchEvent(new W.MouseEvent('click', { bubbles: true })); }
  await menuFor('Scripture'); await pick(['#anim', '#anim-out', 'Zoom out']); ok('... a simple one takes its place again', !byName('Scripture').anim.tout && byName('Scripture').anim.out === 'zoom-out', byName('Scripture').anim);
  await menuFor('Scripture'); await pick(['#anim', 'Play it in Preview']);
  ok('Play it in Preview runs without trouble', errors.length === 0, errors.join(' / '));

  /* ---- Background ---- */
  await menuFor('Scripture'); await pick(['#bg', 'Style', 'Solid']);
  ok('Background > Style > Solid', byName('Scripture').box.style === 'solid');
  await menuFor('Scripture'); await pick(['#bg', 'Shape', 'Pill']);
  ok('Background > Shape > Pill', byName('Scripture').box.shape === 'pill');
  await menuFor('Scripture'); await pick(['#bg', 'Opacity', '50%']);
  ok('Background > Opacity > 50%', byName('Scripture').box.opacity === 0.5);
  const sh = byName('Scripture').box.shadow;
  await menuFor('Scripture'); await pick(['#bg', 'Drop shadow']);
  ok('Background > Drop shadow toggles', byName('Scripture').box.shadow === !sh);
  const bd = !!byName('Scripture').box.border;
  await menuFor('Scripture'); await pick(['#bg', 'Border']);
  ok('Background > Border toggles', !!byName('Scripture').box.border === !bd);
  const ac = !!byName('Scripture').box.accent;
  await menuFor('Scripture'); await pick(['#bg', 'Accent bar']);
  ok('Background > Accent bar toggles', !!byName('Scripture').box.accent === !ac);
  await menuFor('Scripture'); await pick(['#bg', 'Bevel (3D edge)']);
  ok('Background > Bevel toggles', byName('Scripture').box.bevel === true);
  await menuFor('Scripture'); await pick(['#bg', 'More style settings\u2026']);
  ok('More style settings opens the Style tab', D.querySelector('details.sec[data-sec="element"]').getAttribute('data-itab') === 'style');

  /* ---- Text ---- */
  const sz = () => { const s = byName('Scripture').style; return [s.body.size, s.ref.size]; };
  const s0 = sz();
  await menuFor('Scripture'); await pick(['#text', 'Bigger']);
  ok('Text > Bigger: every text style 10% larger', sz()[0] === Math.round(s0[0] * 1.1) && sz()[1] === Math.round(s0[1] * 1.1), sz().join(','));
  await menuFor('Scripture'); await pick(['#text', 'Smaller']);
  ok('Text > Smaller takes it back down', Math.abs(sz()[0] - s0[0]) <= 1 && Math.abs(sz()[1] - s0[1]) <= 1, sz().join(','));
  await menuFor('Scripture'); await pick(['#text', 'Align', 'Center']);
  ok('Text > Align > Center', byName('Scripture').box.align === 'center');
  await menuFor('Scripture'); await pick(['#text', 'Vertical', 'Bottom']);
  ok('Text > Vertical > Bottom', byName('Scripture').box.valign === 'bottom');
  await menuFor('Scripture'); await pick(['#text', 'All capitals']);
  ok('Text > All capitals: every style in capitals', byName('Scripture').style.body.upper === true && byName('Scripture').style.ref.upper === true);
  await menuFor('Scripture'); await pick(['#text', 'All capitals']);
  ok('...and off again', byName('Scripture').style.body.upper === false && byName('Scripture').style.ref.upper === false);
  // Text size: each line of a scripture (the reference, the verse) picks how its size may change
  await menuFor('Scripture'); await pick(['#text', 'Fit its size to the graphic', 'Reference', 'No scaling']);
  ok('Text > Text size > Reference > No scaling', byName('Scripture').fit.parts.ref === 'none');
  await menuFor('Scripture'); await pick(['#text', 'Fit its size to the graphic', 'Verse', 'Up or down']);
  ok('Text > Text size > Verse > Up or down (and the old switch reads on)', byName('Scripture').fit.parts.body === 'both' && byName('Scripture').fit.on === true);
  await menuFor('Scripture'); await pick(['#text', 'Fit its size to the graphic', 'Verse', 'No scaling']);
  ok('...both lines at No scaling turn the old switch off', byName('Scripture').fit.parts.body === 'none' && byName('Scripture').fit.on === false);
  await menuFor('Scripture'); await pick(['#text', 'Fit its size to the graphic', 'Verse', 'Down only']);
  ok('...and Down only (the old Shrink to fit) turns it back on', byName('Scripture').fit.parts.body === 'down' && byName('Scripture').fit.on === true);
  await menuFor('Scripture'); await pick(['#text', 'Edit the words\u2026']);
  ok('Edit the words opens the Content tab', D.querySelector('details.sec[data-sec="element"]').getAttribute('data-itab') === 'content');

  /* ---- Picture: only for a layer that has one ---- */
  rclick(rootOf(logo.id)); await sleep(60);
  ok('a Logo without a picture has no Picture entry', !itemId('media'));
  key('Escape'); await sleep(20);

  /* ---- Edit > tabs ---- */
  for (const [lbl, k] of [['Motion', 'motion'], ['All settings', 'all'], ['Content', 'content']]) {
    await menuFor('Scripture'); await pick(['#more', '#edit', lbl]);
    ok('Edit > ' + lbl + ' opens that inspector tab', D.querySelector('details.sec[data-sec="element"]').getAttribute('data-itab') === k);
  }

  /* ---- Rename ---- */
  await menuFor('Scripture'); await pick(['#rename']); await sleep(30);
  const ask2 = D.querySelector('.lt-ask');
  ok('Rename asks for a name, filled in with the current one', !!ask2 && ask2.querySelector('input').value === 'Scripture');
  ask2.querySelector('input').value = 'Sunday verse'; click(ask2.querySelector('[data-ask="ok"]')); await sleep(80);
  ok('...and renames it', !!byName('Sunday verse') && !byName('Scripture'));
  const sv = byName('Sunday verse');

  /* ---- Copy / Paste look ---- */
  await menuFor('Sunday verse'); await pick(['#copy', '#copylook']);
  const copyOf = async () => { ev(itemId('copy'), 'mouseover'); itemId('copy').dispatchEvent(new W.MouseEvent('mouseenter')); await sleep(130); return itemId('pastelook', top()); };
  rclick(rootOf(nmId)); await sleep(60); let pl = await copyOf();
  ok('after Copy look, another layer\'s Paste look names where it is from', !pl.disabled && /Sunday verse/.test(pl.textContent));
  click(pl); await sleep(60);
  const nmNow = els().find(e => e.id === nmId);
  ok('Paste look carries the background over', nmNow.box.style === 'solid' && nmNow.box.shape === 'pill' && nmNow.box.opacity === 0.5);
  ok('...and the animation', nmNow.anim.in === 'fade' && nmNow.anim.out === 'zoom-out');
  await menuFor('Sunday verse'); pl = await copyOf();
  ok('a layer cannot paste its own look onto itself', pl.disabled);
  key('Escape'); key('Escape'); await sleep(20);

  /* ---- Duplicate ---- */
  const n0 = els().length, i0 = els().findIndex(e => e.id === sv.id);
  await menuFor('Sunday verse'); await pick(['#duplicate']);
  const dup = byName('Sunday verse copy');
  ok('Duplicate adds a copy right above it, selected', els().length === n0 + 1 && els()[i0 + 1] === undefined ? false : els()[i0 + 1].name === 'Sunday verse copy' && D.querySelector('.elrow.sel').getAttribute('data-el') === dup.id);
  ok('...with its own id, nudged down and right', dup.id !== sv.id && dup.layout.x === byName('Sunday verse').layout.x + 30 && dup.layout.y === byName('Sunday verse').layout.y + 30);
  ok('...and the same look', dup.box.style === 'solid' && dup.anim.in === 'fade' && dup.ppMatch === 'L:Sermon verse');

  /* ---- Delete ---- */
  confirmAnswer = false;
  rclick(rootOf(dup.id)); await sleep(60); await pick(['#delete']);
  ok('Delete asks first, and Cancel keeps it', /Delete "Sunday verse copy"/.test(confirms[confirms.length - 1]) && !!byName('Sunday verse copy'));
  confirmAnswer = true;
  rclick(rootOf(dup.id)); await sleep(60); await pick(['#delete']);
  ok('Delete removes it', !byName('Sunday verse copy') && els().length === n0);

  /* ---- the cards open the same menu ---- */
  const row = D.querySelector('.elrow[data-el="' + nmId + '"]');
  rclick(row.querySelector('.nm')); await sleep(60);
  ok('right-clicking a layer card opens the same menu', menus().length === 1 && !!itemId('transform'));
  ok('...for that layer', D.querySelector('.elrow.sel').getAttribute('data-el') === nmId);
  key('Escape'); await sleep(20);
  const selOpen = rclick(D.querySelector('.elrow[data-el="' + nmId + '"] select.ppbind'));
  await sleep(40);
  ok('...but a list in the card keeps the system menu', menus().length === 0 && selOpen === true);

  /* ---- the keyboard, inside the menu ---- */
  await menuFor('Sunday verse');
  key('ArrowDown'); await sleep(10);
  ok('ArrowDown lights the first entry', D.activeElement && D.activeElement.getAttribute('data-ctx') === 'visible' && D.activeElement.classList.contains('hot'));
  key('ArrowDown'); key('ArrowDown'); await sleep(10); ok('...and goes down one at a time', D.activeElement.getAttribute('data-ctx') === 'transform');
  key('ArrowRight'); await sleep(20);
  ok('ArrowRight opens its submenu on its first entry', menus().length === 2 && D.activeElement.textContent.indexOf('Center on screen') >= 0);
  key('ArrowLeft'); await sleep(20);
  ok('ArrowLeft goes back', menus().length === 1 && D.activeElement.getAttribute('data-ctx') === 'transform');
  key('ArrowUp'); key('ArrowUp'); key('ArrowUp'); await sleep(10);
  ok('ArrowUp wraps to the last entry (Delete)', D.activeElement.getAttribute('data-ctx') === 'delete');
  key('Home'); key('ArrowDown'); key('ArrowDown'); await sleep(10);
  key('Enter'); await sleep(20);
  key('Enter'); await sleep(60);
  L = byName('Sunday verse').layout;
  ok('Enter opens a submenu, then picks (Transform > Center on screen)', menus().length === 0 && L.x === (1920 - L.w) / 2 && L.y === (1080 - L.h) / 2);
  key('F10', { shiftKey: true, target: D.body }); await sleep(60);
  ok('Shift+F10 opens it on the selected layer, first entry lit', menus().length === 1 && D.activeElement.getAttribute('data-ctx') === 'visible');
  { const q = D.querySelector('.ctx-menu .hp-find'); ok('A letter typed in a menu looks for a line: the box comes up then', !!q && q.parentNode.hidden); key('b'); await sleep(10); ok('...and has the keyboard', !q.parentNode.hidden && D.activeElement === q); q.value = 'never comes'; q.dispatchEvent(new W.Event('input', { bubbles: true })); await sleep(20);
    ok('...a line two menus down is found, with the way to it', [...menus()[0].querySelectorAll('.ctx-it')].some(b => !b.hidden && /Never comes down/.test(b.textContent) && /When cleared/.test(b.textContent)), [...menus()[0].querySelectorAll('.ctx-it')].filter(b => !b.hidden).map(b => b.textContent)); key('Escape'); await sleep(10); ok('Escape puts the menu back as it was', menus().length === 1 && q.parentNode.hidden); }
  key('Tab'); await sleep(10);
  ok('Tab closes it', menus().length === 0);

  /* ---- the keyboard, on the selected layer ---- */
  const x0 = byName('Sunday verse').layout.x, y0 = byName('Sunday verse').layout.y;
  key('ArrowRight', { target: D.body }); key('ArrowDown', { target: D.body, shiftKey: true }); await sleep(20);
  ok('the arrow keys nudge it 1 px, with Shift 10 px', byName('Sunday verse').layout.x === x0 + 1 && byName('Sunday verse').layout.y === y0 + 10);
  const xf = D.querySelector('[data-lay="x"]');
  ok('...and the inspector\'s X follows', !xf || +xf.value === x0 + 1);
  const nameField = [...D.querySelectorAll('#panels input[type=text]')][0];
  key('ArrowRight', { target: nameField }); key('Delete', { target: nameField }); await sleep(20);
  ok('...but not while a field has the keyboard', byName('Sunday verse').layout.x === x0 + 1 && !!byName('Sunday verse'));
  key('d', { target: D.body, ctrlKey: true }); await sleep(40);
  ok('Ctrl+D duplicates the selected layer', !!byName('Sunday verse copy'));
  key('Delete', { target: D.body }); await sleep(40);
  ok('Del deletes the selected layer (after asking)', !byName('Sunday verse copy'));

  /* ---- all of it in Preview only ---- */
  ok('nothing reached Program without a Take', PG() === program0);
  click($('btnTrans')); await sleep(150);
  ok('...and Take sends it', JSON.parse(PG()).elements.some(e => e.name === 'Sunday verse'));

  ok('no console errors', errors.length === 0, errors.slice(0, 3).join(' / '));
  console.log('\nCONTEXT-MENU RESULT  pass=' + pass + '  fail=' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => {
  console.log('**FAIL**  THREW: ' + e.stack);
  console.log('\nCONTEXT-MENU RESULT  pass=' + pass + '  fail=' + (fail + 1));
  process.exit(1);
});
