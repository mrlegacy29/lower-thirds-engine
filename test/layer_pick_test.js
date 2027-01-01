// WHICH LAYER IS WHICH, AND WHICH ONE IS BEING EDITED (1.137.0).
//
// Checked here:
//   - in the Layers list every layer has a block of its own, and what is linked stands inside its frame's block, joined to it;
//   - the one being edited is said in one way everywhere: the word "Editing" on its block (one in the whole list), the heading of its
//     settings, which stays in sight, its name on its box on Preview, and a ring on its tile under "On air now";
//   - a linked one that is picked marks its frame's block quietly, and the heading says which frame it belongs to;
//   - the line and the name on Preview are over every layer; the name stays on the canvas and off the handle that turns the layer, for a
//     turned one too, and goes with the box however it is moved (typed, arrow keys, Preview another size);
//   - one that is linked to two frames is marked once, where it was clicked; a folded frame says which one in it is being edited;
//   - the bar at a picture keeps off the name and off the picture;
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
  const base = w.Element.prototype.getBoundingClientRect; w.Element.prototype.getBoundingClientRect = function () { for (const [sel, r] of rects) if (typeof sel === 'string' ? this.matches(sel) : sel === this) { const [t, h] = r(); return Object.assign({ top: t, bottom: t + h, height: h, left: 0, right: 320, width: 320, x: 0, y: t }, r().o); } return base.call(this); };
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
  const pick = async (id) => { ev('pickLayer(' + J(id) + ')'); await sleep(40); }, tiles = () => all('#logoBtns .ltile').filter(b => b.classList.contains('pk')).map(b => b.querySelector('.tn').textContent), mark = () => at('#pv-scaler>.lt-pick:not(.pt)'), name = () => mark() && mark().querySelector('b').textContent, tag = () => { const m = mark(), b = m.querySelector('b'), f = parseFloat; return { x: f(m.style.left) + f(b.style.left), y: f(m.style.top) + f(b.style.top) }; };
  const field = async (k, v) => { const i = at('input[data-lay="' + k + '"]'); i.value = v; i.dispatchEvent(new W.Event('input', { bubbles: true })); i.dispatchEvent(new W.Event('change', { bubbles: true })); await sleep(60); };
  const lay = async (id, l, rot) => { ev('(()=>{ const d=preview.elements.find(e=>e.id===' + J(id) + '); d.layout=' + J(l) + '; ' + (rot ? 'd.rot=' + rot : 'delete d.rot') + '; applyPreview(); pickLayer(d.id); })()'); await sleep(40); return tag(); };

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
    ok('On Preview its name is on its box', root('own').classList.contains('selected') && name() === 'Side note' && mark().style.left === root('own').style.left && mark().style.width === root('own').style.width, name());
    ok('...and with the line round it over every layer, whatever lies in front', mark().parentNode.id === 'pv-scaler' && /\.lt-pick\{position:absolute;pointer-events:none;z-index:99975\}/.test(src) && /\.lt-pick>i\{inset:0;outline:/.test(src));
    await pick('list'); ok('Another one picked: the word goes with it', tags().length === 1 && tags()[0].closest('.elrow') === block('list') && !block('own').classList.contains('sel') && nameIn() === 'Scripture reference list');
    ok('...and only that one is marked on Preview', all('#pv-scaler .lt-el.selected').length === 1 && root('list').classList.contains('selected'));
    fire(linked('scr').querySelector('.lchip'), 'click'); await sleep(40); ok('A linked one picked: the word is on it, inside the frame’s block', tags().length === 1 && tags()[0].closest('.attrow.lnk') === linked('scr') && linked('scr').classList.contains('sel'));
    ok('...its frame is marked as the one it is in, not as picked', block('fr').classList.contains('insel') && !block('fr').classList.contains('sel') && !all('.elrow.sel').length);
    ok('...and the heading says which frame', head() === 'Editing, linked to “Gold frame”' && nameIn() === 'Scripture', head());
    ev('(()=>{ const d=preview.elements.find(e=>e.id==="scr"); d.visible=false; applyPreview(); renderPanels(); })()'); ok('Hidden: the heading says that first, as nothing of it is on Preview', head() === 'Editing, hidden in Preview, linked to “Gold frame”', head()); ok('...and no line stands round nothing', !mark()); ev('(()=>{ const d=preview.elements.find(e=>e.id==="scr"); d.visible=true; applyPreview(); renderPanels(); })()'); ok('...shown again, it is back', name() && name().startsWith('Scripture'), name());
    await pick('fr'); ok('The frame itself: the word is on its block, not on what is in it', tags().length === 1 && tags()[0].parentNode === block('fr').querySelector('.lhead') && !block('fr').classList.contains('insel') && head() === 'Editing');
    ev('foldAll("shut")'); ok('With everything folded it still says which one', tags().length === 1 && block('fr').classList.contains('shut') && block('fr').classList.contains('sel')); ev('_foldMode=""; _fold.clear(); foldPaint()'); });

  await part('Under “On air now”', async () => {
    await pick('own'); ok('Its tile has the ring, and no other', J(tiles()) === J(['Side note']), tiles()); await pick('nm'); ok('...and it moves with what is picked', J(tiles()) === J(['Speaker']), tiles());
    ok('...in the same blue as the block', /\.ltile\.pk\{[^}]*var\(--pick\)/.test(src) && /\.elrow\.sel,\.attrow\.lnk\.sel\{border-color:var\(--pick\)/.test(src) && /\.lt-pick>i\{[^}]*var\(--pick\)/.test(src)); });

  await part('Its name on Preview', async () => {
    // Preview is 960 px wide here, half the size of the canvas: 19 px of the label are 38 on the canvas
    let p = await lay('own', { x: 600, y: 500, w: 900, h: 200 }); ok('Over its box', p.x === 600 && p.y < 500 && p.y > 400, p);
    p = await lay('own', { x: 600, y: 4, w: 900, h: 200 }); ok('At the top of the canvas: under it', p.y > 204 && p.y < 300, p);
    p = await lay('own', { x: 1780, y: 500, w: 130, h: 200 }); ok('At the right edge: none of it is cut off', p.x < 1780 && p.x > 1500, p);
    p = await lay('own', { x: -200, y: 500, w: 600, h: 200 }); ok('Hanging over the left edge: on the part that is seen', p.x === 0, p);
    const near = (q, h) => q.x < h.x + 20 && q.x + 150 > h.x - 20 && q.y < h.y + 18 && q.y + 38 > h.y - 18; p = await lay('own', { x: 800, y: 500, w: 140, h: 200 }); ok('A narrow one: off the handle that turns it', !near(p, { x: 870, y: 448 }), p);
    p = await lay('own', { x: 800, y: 940, w: 140, h: 120 }); ok('...at the bottom as well, farther out', p.y > 0 && p.y + 38 < 888 - 9, p);
    p = await lay('own', { x: 600, y: 500, w: 800, h: 200 }, 30); ok('A turned one: clear of the corners, not across them', p.y + 38 <= 600 - (200 * Math.cos(Math.PI / 6) + 800 * Math.sin(Math.PI / 6)) / 2, p);
    await pick('fr'); ok('One that fills the canvas: in its corner', mark().classList.contains('full') && tag().y > 0 && tag().y < 40 && tag().x > 0, tag());
    await pick('own'); const i = at('.insnm>input'); i.value = 'Welcome'; fire(i, 'x'); i.dispatchEvent(new W.Event('input', { bubbles: true })); i.dispatchEvent(new W.Event('change', { bubbles: true })); await sleep(60); ok('Renamed: on its box and in the list at once', name() === 'Welcome' && block('own').querySelector('.nmt').textContent === 'Welcome' && tags().length === 1, name());
    ev('pvStage.setLive(null); pvStage.setExample(true)'); await pick('scr'); ok('Example words say what they are, beside the name', name() === 'Scripture: example words, not on air' && mark().classList.contains('ex'), name()); ev('pvStage.setExample(false); pvStage.setLive({ref:"John 3:16",body:"For God so loved the world",rawText:"John 3:16\\nFor God so loved the world"})'); await pick('own'); });

  await part('It goes with its box', async () => {
    await lay('own', { x: 600, y: 500, w: 700, h: 200 }); ev('editTab(preview.elements.find(e=>e.id==="own"),"layout")'); await sleep(40); const at0 = tag(); await field('y', '4'); let p = tag(); ok('Y typed: under the box at the top, not off the canvas', at0.y < 500 && p.y > 204, [at0, p]);
    await field('h', '500'); p = tag(); ok('...a taller one: still under it', p.y > 504, p); await lay('own', { x: 600, y: 100, w: 700, h: 200 }); D.activeElement.blur(); for (let i = 0; i < 9; i++) D.body.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'ArrowUp', shiftKey: true, bubbles: true, cancelable: true }));
    await sleep(40); const y = ev('preview.elements.find(e=>e.id==="own").layout.y'); p = tag(); ok('Moved with the arrow keys: on the canvas', y < 60 && p.y >= 0 && p.y > y + 200, [y, p]);
    ev('(()=>{ preview.elements.find(e=>e.id==="own").layout={x:600,y:500,w:700,h:200}; applyPreview(); })()'); p = tag(); ok('Changed from elsewhere: over its new place at once', p.y > 420 && p.y < 500, p);
    ev('pvStage.setScale(.25)'); const q = tag(); ok('Preview smaller: farther from the box, as the name is larger on it', q.y < p.y && q.y + 76 <= 500, [p, q]); ev('pvStage.setScale(.5)'); ok('...and back', tag().y === p.y, [p, tag()]); });

  await part('The bar at a picture', async () => {
    const m = () => [0, 540, 960], put = (n, t, h) => rects.set(n, () => [t, h, 0]); ev('pickLayer("snow")'); ev('(()=>{ const d=preview.elements.find(e=>e.id==="snow"); d.layout={x:200,y:760,w:1500,h:240}; applyPreview(); })()'); await sleep(60); const bar = at('#pvPicBar'), r = root('snow');
    Object.defineProperty(bar, 'offsetHeight', { configurable: true, get: () => 40 }); Object.defineProperty(bar, 'offsetWidth', { configurable: true, get: () => 420 }); rects.set('#pvMon', () => [0, 540]); rects.set(r, () => [380, 120]); rects.set(mark().querySelector('b'), () => [354, 19]); ev('picBar()');
    const top = parseFloat(bar.style.top); ok('A picture low on the screen: over it and its name, not on it', !bar.hidden && top + 40 <= 354 && top > 200, [bar.hidden, top]); rects.clear(); delete bar.offsetHeight; delete bar.offsetWidth; ev('(()=>{ preview.elements.find(e=>e.id==="snow").layout={x:0,y:0,w:1920,h:1080}; applyPreview(); })()'); });

  await part('Pointing at a block', async () => {
    await pick('own'); const saved = () => ev('JSON.stringify(preview)'), was = saved(), pts = () => all('#pv-scaler .lt-pick.pt').length, on = (id) => pts() === 1 && at('.lt-pick.pt').style.left === root(id).style.left && at('.lt-pick.pt').style.height === root(id).style.height; fire(block('list').querySelector('.nmt'), 'mouseover'); ok('The layer is shown on Preview', on('list'));
    fire(linked('scr').querySelector('.lchip'), 'mouseover'); ok('...a linked one too, and not its frame', on('scr')); ev('preview.elements.find(e=>e.id==="scr").rot=30; applyPreview()'); ok('...turned, as it stands', at('.lt-pick.pt>i').style.transform === 'rotate(30deg)'); ev('delete preview.elements.find(e=>e.id==="scr").rot; applyPreview()'); fire(block('own').querySelector('.nmt'), 'mouseover'); ok('...the one being edited has its own mark already', pts() === 0);
    fire(block('list').querySelector('.nmt'), 'mouseover'); at('.ellist').dispatchEvent(new W.MouseEvent('mouseleave')); ok('Away from the list: gone', pts() === 0); fire(block('list').querySelector('.nmt'), 'mouseover'); await pick('list'); ok('Picked: only the mark of the picked one is left', pts() === 0 && root('list').classList.contains('selected'));
    ok('None of it is in the design', saved() === was); ok('...and nothing of it is on Program', !all('#pg-scaler .lt-pick,#pg-scaler .selected').length); });

  await part('Linked to two frames', async () => {
    ev('(()=>{ const a=preview.elements.find(e=>e.id==="fr"), b=clone(a); b.id="fr2"; b.name="Silver frame"; b.attach=[clone(a.attach[0])]; preview.elements.push(b); applyPreview(); renderPanels(); })()'); await pick('scr'); const inFr = (f) => at('.elrow[data-el="' + f + '"] .attrow.lnk[data-link-el="scr"]');
    ok('Marked once in the whole list', tags().length === 1 && all('.attrow.lnk.sel').length === 1 && all('.ellist [aria-current]').length === 1 && head() === 'Editing, linked to 2 frames', [tags().length, head()]);
    fire(inFr('fr2').querySelector('.lchip'), 'click'); await sleep(40); ok('...in the frame it was clicked in', inFr('fr2').classList.contains('sel') && !inFr('fr').classList.contains('sel') && tags().length === 1); ok('...and both frames say that it is in them', block('fr').classList.contains('insel') && block('fr2').classList.contains('insel'));
    fire(inFr('fr'), 'contextmenu'); await sleep(40); ok('...a right-click in the other one moves it there', inFr('fr').classList.contains('sel') && tags().length === 1); ev('closeCtx&&closeCtx()');
    ev('foldAll("shut")'); const say = () => all('.ellist .edin').filter(n => W.getComputedStyle(n).display !== 'none').map(n => n.textContent); ok('Folded: the frame says which one in it is being edited', J(say()) === J(['Editing “Scripture”']), say()); ev('_foldMode=""; _fold.clear(); foldPaint()'); ok('...open again: the block itself does', !say().length, say());
    ev('preview.elements=preview.elements.filter(e=>e.id!=="fr2"); applyPreview(); renderPanels()'); });

  await part('What is gone, hidden or not it', async () => {
    await pick('own'); ev('(()=>{ const d=preview.elements.find(e=>e.id==="own"); d.vis="linked"; d.visWith="fr"; preview.elements.find(e=>e.id==="fr").visible=false; applyPreview(); renderPanels(); })()'); ok('Hidden together with its frame: the heading says so', head() === 'Editing, hidden with “Gold frame”', head());
    ev('(()=>{ const d=preview.elements.find(e=>e.id==="own"); d.vis="auto"; delete d.visWith; preview.elements.find(e=>e.id==="fr").visible=true; applyPreview(); renderPanels(); })()'); ev('selectedId="was here"; renderPanels()'); ok('The picked one is gone: the one the settings are of is marked', tags().length === 1 && tags()[0].closest('.elrow') === block('snow') && nameIn() === 'Star dust', [tags().length, nameIn()]); });


  await part('In a long list', async () => {
    const P = at('#panels'); let top = 0, listTop = 0; Object.defineProperty(P, 'scrollTop', { configurable: true, get: () => top, set: (v) => { top = v; } });
    const ids = ['snow', 'fr', 'own', 'list'], y = (id) => listTop + ids.indexOf(id) * 400 - top; rects.set('#panels', () => [100, 600]); rects.set('.ellist', () => [listTop - top, 1600]); ids.forEach(id => { rects.set('.elrow[data-el="' + id + '"]', () => [y(id), 300]); rects.set('.elrow[data-el="' + id + '"]>.lhead', () => [y(id) + 6, 30]); });
    listTop = 110; await pick('own'); ok('One further down, picked on Preview: its block is brought into sight', y('own') >= 100 && y('own') + 36 <= 700, [top, y('own')]); top = 400; let t = top; await pick('fr'); ok('One that can be seen: nothing moves', top === t, [t, top]);
    await pick('snow'); ok('One further up: back to it', y('snow') >= 100 && y('snow') < 200, [top, y('snow')]); top = 2600; await pick('list'); ok('Somebody down in the settings stays there', top === 2600, top); t = top; ev('renderPanels()'); ok('...and drawing the list again moves nothing', top === t); rects.clear(); delete P.scrollTop; });

  await part('On a slide in Shows', async () => {
    ev('shEdit(()=>{ shDoc.pres.push(normPres({id:"p1",name:"Trial",groups:[{id:"g1",name:"A",slides:[{id:"s1",text:"One"}]}]})); }); setView("shows"); shOpen("p1"); shEdOpen("s1")'); await sleep(300);
    ev('(()=>{ const a=createElement("text"), b=createElement("text"); a.id="ta"; a.name="Left"; b.id="tb"; b.name="Right"; a.layout={x:100,y:400,w:400,h:200}; b.layout={x:900,y:400,w:400,h:200}; preview.elements.push(a,b); applyPreview(); pickLayer("ta"); })()'); await sleep(60);
    ok('The same there: one block, one word', tags().length === 1 && tags()[0].closest('.elrow') === block('ta') && head() === 'Editing'); ev('pvStage.pickMany(["ta","tb"],"ta")'); await sleep(60); ok('Two picked at once: the heading counts them', head() === 'Editing 2 layers together' && block('tb').classList.contains('sel2'), head());
    ev('(()=>{ const f=createElement("media"); f.id="tf"; f.name="Box"; f.box.mediaSrc='+J(PIC)+'; f.box.mediaType="image"; f.layout={x:100,y:100,w:300,h:200}; f.attach=[{to:"tb",from:"bg:a.png",src:"/bin/a.png",type:"image"}]; preview.elements.push(f); applyPreview(); pvStage.pickMany(["ta","tb"],"ta"); renderPanels(); })()'); await sleep(60); ok('...one of them linked to a picture there: both are marked', linked('tb').classList.contains('sel2') && block('ta').classList.contains('sel') && tags().length === 1, linked('tb') && linked('tb').className);
    ev('pvStage.pickMany(["ta"],"ta")'); await sleep(60); ok('...and goes back to one', head() === 'Editing', head()); });

  ok('No errors on the way', !errors.length, errors.slice(0, 3)); console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  ' + (e && e.stack || e)); process.exit(1); });
