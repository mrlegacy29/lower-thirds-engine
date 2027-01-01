// WHICH LAYER IS WHICH, AND WHICH ONE IS BEING EDITED (1.137.0).
//
// Checked here:
//   - in the Layers list every layer has a block of its own, and what is linked stands inside its frame's block, joined to it;
//   - the one being edited is said in one way everywhere: the word "Editing" on its block (one in the whole list), the heading of its
//     settings, which stays in sight, its name on its box on Preview, and a ring on its tile under "On air now";
//   - a linked one that is picked marks its frame's block quietly, and the heading says which frame it belongs to;
//   - the name on Preview stays on the canvas and off the handle that turns the layer, for a turned one too;
//   - pointing at a block shows that layer on Preview, and leaves nothing behind;
//   - a block that is out of sight is brought into the list, and somebody down in the settings stays there;
//   - none of it is saved, and none of it is on Program or in OBS.
const fs = require('fs'), path = require('path'), { JSDOM } = require('jsdom'), ROOT = path.join(__dirname, '..');
// a line of the page's own, so what is inside can be asked here: only in this test's copy
const src = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8'), MARK = '  let presets=loadPresets();', html = src.replace(MARK, () => '  window.__ev=(c)=>eval(c);\n' + MARK);
let pass = 0, fail = 0; const errors = [], J = JSON.stringify, ok = (n, c, x) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || x === undefined ? '' : '   -> ' + (typeof x === 'string' ? x : J(x)).slice(0, 600))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < (ms || 5000);) { let x = false; try { x = await f(); } catch (e) {} if (x) return x; await sleep(20); } return false; };
const rects = new Map();      // what a test says about where something stands on the screen
const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
  w.LT_PP_HOME = null; w.LT_SIGNIN = false; w.ResizeObserver = class { observe() {} disconnect() {} }; w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} }; w.requestAnimationFrame = (c) => setTimeout(c, 0);
  w.fetch = async (u) => { const j = /\/bin$/.test(String(u)) ? { files: [], dir: '/x' } : {}; return { ok: true, status: 200, json: async () => j, text: async () => J(j), headers: { get: () => null } }; };
  const mon = (n) => n.id === 'pvMon' || n.id === 'pgMon', side = (k, v) => Object.defineProperty(w.HTMLElement.prototype, k, { configurable: true, get() { return mon(this) ? v : 0; } }); side('clientWidth', 960); side('clientHeight', 540);
  const base = w.Element.prototype.getBoundingClientRect; w.Element.prototype.getBoundingClientRect = function () { for (const [sel, r] of rects) if (this.matches(sel)) { const [t, h] = r(); return { top: t, bottom: t + h, height: h, left: 0, right: 320, width: 320, x: 0, y: t }; } return base.call(this); };
  w.Element.prototype.animate = () => ({ cancel() {}, finished: Promise.resolve() }); w.Element.prototype.scrollIntoView = () => {}; w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {}; w.confirm = () => true; w.alert = () => {};
  w.console.error = (...a) => { const m = a.join(' ').slice(0, 300); if (!/getContext/.test(m)) errors.push(m); }; w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message)); } });
const W = dom.window, D = W.document, ev = (c) => W.__ev(c), at = (s) => D.querySelector(s), all = (s) => [...D.querySelectorAll(s)], fire = (n, t, o) => { if (!n) throw new Error('nothing there for ' + t); n.dispatchEvent(new W.MouseEvent(t, Object.assign({ bubbles: true, cancelable: true, view: W }, o))); };
const part = async (n, f) => { try { await f(); } catch (e) { ok(n + ' ran', false, String(e && e.stack || e).slice(0, 500)); } };
setTimeout(() => { ok('in time', false); process.exit(1); }, 90000).unref();

(async () => {
  if (src.split(MARK).length !== 2) throw new Error('the place for the test’s own line moved');
  if (!await until(() => W.ltShows && W.__ev, 20000)) throw new Error('the page didn’t start: ' + errors.join(' / ')); await sleep(300);
  // snow behind, a frame with two lower thirds linked to it, and two layers of their own
  const PIC = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  ev(`(()=>{ setView("builder"); const mk=(t,id,name,o)=>{ const e=createElement(t); e.id=id; e.name=name; Object.assign(e,o||{}); return e; }, full={x:0,y:0,w:1920,h:1080}, pic=(e)=>{ e.box=Object.assign({},e.box,{mediaSrc:${J(PIC)},mediaType:"image"}); return e; };
    preview.elements=[pic(mk("media","snow","Star dust",{layout:full})),pic(mk("media","fr","Gold frame",{layout:Object.assign({},full),attach:[{to:"scr",name:"Plate",from:"bg:a.png",src:"/bin/a.png",type:"image"},{to:"nm",name:"Name plate",from:"bg:b.png",src:"/bin/b.png",type:"image"}]})),mk("scripture","scr","Scripture",{layout:{x:200,y:760,w:1500,h:240}}),mk("name","nm","Speaker",{layout:{x:200,y:700,w:700,h:160}}),mk("text","own","Side note",{layout:{x:1500,y:400,w:300,h:160}}),mk("history","list","Scripture reference list",{layout:{x:100,y:100,w:620,h:300}})];
    selectedId="own"; applyPreview(); renderPanels(); })()`); await sleep(120);
  const tags = () => all('.ellist .edtag'), block = (id) => at('.ellist>.elrow[data-el="' + id + '"]'), linked = (id) => at('.attrow.lnk[data-link-el="' + id + '"]'), root = (id) => ev('pvStage.getRenderer(' + J(id) + ').root'), head = () => at('.insnm>.inw').textContent, nameIn = () => at('.insnm>input').value;
  const pick = async (id) => { ev('pickLayer(' + J(id) + ')'); await sleep(40); }, tiles = () => all('#logoBtns .ltile').filter(b => b.classList.contains('pk')).map(b => b.querySelector('.tn').textContent), num = (id, v) => parseFloat(root(id).style.getPropertyValue(v));
  const lay = async (id, l, rot) => { ev('(()=>{ const d=preview.elements.find(e=>e.id===' + J(id) + '); d.layout=' + J(l) + '; ' + (rot ? 'd.rot=' + rot : 'delete d.rot') + '; applyPreview(); pickLayer(d.id); pvStage.edDraw(); })()'); await sleep(40); const d = ev('preview.elements.find(e=>e.id===' + J(id) + ')').layout; return { x: d.x + num(id, '--pkx'), y: d.y + num(id, '--pky') }; };

  await part('The list', async () => {
    ok('The layers that aren’t linked have a block each, back to front', J(all('.ellist>.elrow').map(r => r.dataset.el)) === J(['snow', 'fr', 'own', 'list']), all('.ellist>.elrow').map(r => r.dataset.el));
    ok('The linked ones stand inside their frame’s block, and nowhere else', J([...block('fr').querySelectorAll('.attrow.lnk')].map(r => r.dataset.linkEl)) === J(['scr', 'nm']) && all('.attrow.lnk').length === 2);
    const gap = +(/\.ellist\{display:flex;flex-direction:column;gap:(\d+)px/.exec(src) || [])[1]; ok('There is room between the blocks', gap >= 8, gap);
    ok('...and every block has an edge and a ground of its own', /\.elrow\{position:relative;[^}]*border:1px solid var\(--line2\);[^}]*background:var\(--panel2\)/.test(src.replace(/\r?\n\s*/g, '')));
    ok('A line joins the linked ones to their frame', /\.latt>\.attrow\.lnk::before\{[^}]*var\(--rail\)/.test(src)); });

  await part('The one being edited', async () => {
    ok('“Editing” stands on its block, once in the whole list', tags().length === 1 && tags()[0].closest('.elrow') === block('own') && block('own').classList.contains('sel') && tags()[0].textContent === 'Editing', tags().length);
    ok('...said for a screen reader too', J(all('.ellist [aria-current]').map(n => n.dataset.el || n.dataset.linkEl)) === J(['own']));
    ok('The heading of the settings says so, over its name', head() === 'Editing' && nameIn() === 'Side note', [head(), nameIn()]);
    ok('...and stays in sight while they are scrolled, with the tabs under it', /data-sec="element"\]>\.secbody>\.insnm\{position:sticky;top:0/.test(src) && /data-sec="element"\]>\.secbody>\.itabs\{top:\d+px/.test(src));
    ok('On Preview its name is on its box', root('own').classList.contains('selected') && root('own').getAttribute('data-pick') === 'Side note' && /\.lt-el\.selected\[data-pick\]::after\{content:attr\(data-pick\)/.test(src));
    await pick('list'); ok('Another one picked: the word goes with it', tags().length === 1 && tags()[0].closest('.elrow') === block('list') && !block('own').classList.contains('sel') && nameIn() === 'Scripture reference list');
    ok('...and only that one is marked on Preview', all('#pv-scaler .lt-el.selected').length === 1 && root('list').classList.contains('selected'));
    fire(linked('scr').querySelector('.lchip'), 'click'); await sleep(40); ok('A linked one picked: the word is on it, inside the frame’s block', tags().length === 1 && tags()[0].closest('.attrow.lnk') === linked('scr') && linked('scr').classList.contains('sel'));
    ok('...its frame is marked as the one it is in, not as picked', block('fr').classList.contains('insel') && !block('fr').classList.contains('sel') && !all('.elrow.sel').length);
    ok('...and the heading says which frame', head() === 'Editing, linked to “Gold frame”' && nameIn() === 'Scripture', head());
    ev('(()=>{ const d=preview.elements.find(e=>e.id==="scr"); d.visible=false; applyPreview(); renderPanels(); })()'); ok('Hidden: the heading says that first, as nothing of it is on Preview', head() === 'Editing, hidden in Preview, linked to “Gold frame”', head()); ev('(()=>{ const d=preview.elements.find(e=>e.id==="scr"); d.visible=true; applyPreview(); renderPanels(); })()');
    await pick('fr'); ok('The frame itself: the word is on its block, not on what is in it', tags().length === 1 && tags()[0].parentNode === block('fr').querySelector('.lhead') && !block('fr').classList.contains('insel') && head() === 'Editing');
    ev('foldAll("shut")'); ok('With everything folded it still says which one', tags().length === 1 && block('fr').classList.contains('shut') && block('fr').classList.contains('sel')); ev('_foldMode=""; _fold.clear(); foldPaint()'); });

  await part('Under “On air now”', async () => {
    await pick('own'); ok('Its tile has the ring, and no other', J(tiles()) === J(['Side note']), tiles()); await pick('nm'); ok('...and it moves with what is picked', J(tiles()) === J(['Speaker']), tiles());
    ok('...in the same blue as the block', /\.ltile\.pk\{[^}]*var\(--pick\)/.test(src) && /\.elrow\.sel,\.attrow\.lnk\.sel\{border-color:var\(--pick\)/.test(src) && /\.lt-el\.selected\{outline:[^}]*var\(--pick\)/.test(src)); });

  await part('Its name on Preview', async () => {
    // Preview is 960 px wide here, half the size of the canvas: 19 px of the label are 38 on the canvas
    let p = await lay('own', { x: 600, y: 500, w: 900, h: 200 }); ok('Over its box', p.x === 600 && p.y < 500 && p.y > 400, p);
    p = await lay('own', { x: 600, y: 4, w: 900, h: 200 }); ok('At the top of the canvas: under it', p.y > 204 && p.y < 300, p);
    p = await lay('own', { x: 1780, y: 500, w: 130, h: 200 }); ok('At the right edge: none of it is cut off', p.x < 1780 && p.x > 1500, p);
    p = await lay('own', { x: -200, y: 500, w: 600, h: 200 }); ok('Hanging over the left edge: on the part that is seen', p.x === 0, p);
    const near = (q, h) => q.x < h.x + 20 && q.x + 150 > h.x - 20 && q.y < h.y + 18 && q.y + 38 > h.y - 18; p = await lay('own', { x: 800, y: 500, w: 140, h: 200 }); ok('A narrow one: off the handle that turns it', !near(p, { x: 870, y: 448 }), p);
    p = await lay('own', { x: 800, y: 940, w: 140, h: 120 }); ok('...at the bottom as well, farther out', p.y > 0 && p.y + 38 < 888 - 9, p);
    p = await lay('own', { x: 600, y: 500, w: 800, h: 200 }, 30); ok('A turned one: clear of the corners, not across them', p.y + 38 <= 600 - (200 * Math.cos(Math.PI / 6) + 800 * Math.sin(Math.PI / 6)) / 2, p);
    await pick('fr'); ok('One that fills the canvas: in its corner', root('fr').classList.contains('full') && num('fr', '--pky') > 0 && num('fr', '--pky') < 40 && num('fr', '--pkx') > 0, [num('fr', '--pkx'), num('fr', '--pky')]);
    await pick('own'); const i = at('.insnm>input'); i.value = 'Welcome'; fire(i, 'x'); i.dispatchEvent(new W.Event('input', { bubbles: true })); i.dispatchEvent(new W.Event('change', { bubbles: true })); await sleep(60); ok('Renamed: on its box and in the list at once', root('own').getAttribute('data-pick') === 'Welcome' && block('own').querySelector('.nmt').textContent === 'Welcome' && tags().length === 1, root('own').getAttribute('data-pick'));
    ok('Example words say what they are, beside the name', /lt-ex\[data-pick\]::after\{content:attr\(data-pick\) ": example words, not on air"/.test(src) && /lt-exp\[data-pick\]::after\{content:attr\(data-pick\) ": example picture, not on air"/.test(src)); });

  await part('Pointing at a block', async () => {
    const saved = () => ev('JSON.stringify(preview)'), was = saved(), pts = () => all('#pv-scaler .lt-el.pt').length; fire(block('list').querySelector('.nmt'), 'mouseover'); ok('The layer is shown on Preview', root('list').classList.contains('pt') && pts() === 1);
    fire(linked('scr').querySelector('.lchip'), 'mouseover'); ok('...a linked one too, and not its frame', root('scr').classList.contains('pt') && pts() === 1); fire(block('own').querySelector('.nmt'), 'mouseover'); ok('...the one being edited has its own mark already', pts() === 0);
    fire(block('list').querySelector('.nmt'), 'mouseover'); at('.ellist').dispatchEvent(new W.MouseEvent('mouseleave')); ok('Away from the list: gone', pts() === 0); fire(block('list').querySelector('.nmt'), 'mouseover'); await pick('list'); ok('Picked: only the mark of the picked one is left', pts() === 0 && root('list').classList.contains('selected'));
    ok('None of it is in the design', saved() === was); ok('...and nothing of it is on Program', !all('#pg-scaler .pt,#pg-scaler .selected,#pg-scaler [data-pick]').length); });

  await part('In a long list', async () => {
    const P = at('#panels'); let top = 0, listTop = 0; Object.defineProperty(P, 'scrollTop', { configurable: true, get: () => top, set: (v) => { top = v; } });
    const ids = ['snow', 'fr', 'own', 'list'], y = (id) => listTop + ids.indexOf(id) * 400 - top; rects.set('#panels', () => [100, 600]); rects.set('.ellist', () => [listTop - top, 1600]); ids.forEach(id => { rects.set('.elrow[data-el="' + id + '"]', () => [y(id), 300]); rects.set('.elrow[data-el="' + id + '"]>.lhead', () => [y(id) + 6, 30]); });
    listTop = 110; await pick('own'); ok('One further down, picked on Preview: its block is brought into sight', y('own') >= 100 && y('own') + 36 <= 700, [top, y('own')]); top = 400; let t = top; await pick('fr'); ok('One that can be seen: nothing moves', top === t, [t, top]);
    await pick('snow'); ok('One further up: back to it', y('snow') >= 100 && y('snow') < 200, [top, y('snow')]); top = 2600; await pick('list'); ok('Somebody down in the settings stays there', top === 2600, top); t = top; ev('renderPanels()'); ok('...and drawing the list again moves nothing', top === t); rects.clear(); delete P.scrollTop; });

  await part('On a slide in Shows', async () => {
    ev('shEdit(()=>{ shDoc.pres.push(normPres({id:"p1",name:"Trial",groups:[{id:"g1",name:"A",slides:[{id:"s1",text:"One"}]}]})); }); setView("shows"); shOpen("p1"); shEdOpen("s1")'); await sleep(300);
    ev('(()=>{ const a=createElement("text"), b=createElement("text"); a.id="ta"; a.name="Left"; b.id="tb"; b.name="Right"; a.layout={x:100,y:400,w:400,h:200}; b.layout={x:900,y:400,w:400,h:200}; preview.elements.push(a,b); applyPreview(); pickLayer("ta"); })()'); await sleep(60);
    ok('The same there: one block, one word', tags().length === 1 && tags()[0].closest('.elrow') === block('ta') && head() === 'Editing'); ev('pvStage.pickMany(["ta","tb"],"ta")'); await sleep(60); ok('Two picked at once: the heading counts them', head() === 'Editing 2 layers together' && block('tb').classList.contains('sel2'), head());
    ev('pvStage.pickMany(["ta"],"ta")'); await sleep(60); ok('...and goes back to one', head() === 'Editing', head()); });

  ok('No errors on the way', !errors.length, errors.slice(0, 3)); console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  ' + (e && e.stack || e)); process.exit(1); });
