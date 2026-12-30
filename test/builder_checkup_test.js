// BUILDER, SETTINGS AND THE WINDOWS, faults found when all of 1.83.1 was gone through by hand on 23 December 2026.
//
// Checked here:
//   - a window opened over another one is over it, and Esc closes the one on top (the transition picker and the Media bin came up behind Settings);
//   - "Put it on the calendar" asks first; a new presentation that is not named after all leaves nothing behind;
//   - Builder: a pressed grip takes the arrow keys, credits keep their lines, the looks have a place of their own under what is on air;
//   - the search in Settings finds what people call it; keys are named as they are on the keyboard;
//   - on the page for OBS a Take after F1 or F2 is on air again, as it is in the app.
const fs = require('fs'), path = require('path'), { JSDOM } = require('jsdom'), ROOT = path.join(__dirname, '..');
// a line of the page's own, so what is inside can be asked here: only in this test's copy
const src = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8'), MARK = '  let presets=loadPresets();', html = src.replace(MARK, () => '  window.__ev=(c)=>eval(c);\n' + MARK);
let pass = 0, fail = 0; const errors = [], J = JSON.stringify, ok = (n, c, x) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || x === undefined ? '' : '   -> ' + (typeof x === 'string' ? x : J(x)).slice(0, 600))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < (ms || 5000);) { let x = false; try { x = await f(); } catch (e) {} if (x) return x; await sleep(20); } return false; };
const posts = [], progs = [];
const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
  w.LT_PP_HOME = null; w.LT_SIGNIN = false; w.ResizeObserver = class { observe() {} disconnect() {} }; w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} }; w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = (m) => errors.push('alert: ' + m);
  w.fetch = async (u, q) => { u = String(u); let j = {}; if (/\/bin$/.test(u)) j = { files: [], dir: '/x' }; if (/\/show$/.test(u) && q && q.method === 'POST') posts.push(JSON.parse(q.body)); if (/\/publish/.test(u) && q && q.body) { try { progs.push(JSON.parse(q.body)); } catch (e) {} } return { ok: true, status: 200, headers: { get: () => null }, json: async () => j, text: async () => J(j) }; };
  w.Element.prototype.animate = () => ({ cancel() {}, finished: Promise.resolve() }); w.Element.prototype.scrollIntoView = () => {}; w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
  w.console.error = (...a) => { const m = a.join(' ').slice(0, 300); if (!/getContext/.test(m)) errors.push(m); }; w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message)); } });
const W = dom.window, D = W.document, ev = (c) => W.__ev(c), at = (s) => D.querySelector(s), all = (s) => [...D.querySelectorAll(s)], click = (n) => { if (!n) throw new Error('nothing to click'); n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true })); }, btn = (t, r) => [...(r || D).querySelectorAll('button')].filter(b => b.textContent.trim() === t).pop(), last = () => posts[posts.length - 1];
const key = (k, o) => { const n = D.activeElement && D.activeElement !== D.body ? D.activeElement : D.body; n.dispatchEvent(new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o))); };
const part = async (n, f) => { try { await f(); } catch (e) { ok(n + ' ran', false, String(e && e.stack || e).slice(0, 500)); } };
const song = (id, name, ...t) => 'normPres({id:"' + id + '",name:' + J(name) + ',kind:"song",groups:[{id:"' + id + 'g",name:"Verse 1",color:"#3478F6",slides:' + J(t.map((x, i) => ({ id: id + 's' + (i + 1), text: x }))) + '}]})';
setTimeout(() => { ok('in time', false); process.exit(1); }, 90000).unref();

(async () => {
  if (src.split(MARK).length !== 2) throw new Error('the place for the test’s own line moved');
  if (!await until(() => W.ltShows && W.__ev, 20000)) throw new Error('the page didn’t start: ' + errors.join(' / ')); await sleep(300); ev('setView("shows")'); await sleep(60);
  ev('shEdit(()=>{ shDoc.pres.push(' + song('p1', 'Trial song', 'A one\nB two', 'Last') + '); shDoc.playlists.push(normShows({playlists:[{id:"l1",name:"Sunday",items:[{id:"i1",ref:"p1"}]}]}).playlists[0]); }); shUI.pres="p1"; shUI.list=""; shUI.mid=""; shRender();'); await sleep(60);
  const z = (s) => ev('overZ(document.querySelector(' + J(s) + '))'), toast = () => (at('#shToast') || {}).textContent || '';

  await part('Windows over windows', async () => {
    ev('pfOpen("general")'); await sleep(60); click(at('[data-set="tx"] button')); await sleep(60); ok('Usual transition, from Settings: its picker is over Settings', !!at('.sh-pop') && z('.sh-pop') > z('.lt-set'), at('.sh-pop') && [z('.sh-pop'), z('.lt-set')]);
    key('Escape'); await sleep(40); ok('...Esc closes the picker and leaves Settings', !at('.sh-pop') && !!at('.lt-set'), [!!at('.sh-pop'), !!at('.lt-set')]);
    ev('openMediaBin()'); await sleep(80); ok('The Media bin opens over Settings', !!at('.mb-back') && z('.mb-back') > z('.lt-set'), at('.mb-back') && [z('.mb-back'), z('.lt-set')]);
    ev('window.__a=askText("Name of it","x","OK"); 1'); await sleep(40); ok('...and a question over the Media bin', ev('overTop([...document.querySelectorAll(".lt-ask")].pop())') === true); key('Escape'); await sleep(40); ok('Esc closes the question first', all('.lt-ask').length === 1 && !!at('.mb-back'), [all('.lt-ask').length, !!at('.mb-back')]);
    key('Escape'); await sleep(40); ok('...then the Media bin', !at('.mb-back') && !!at('.lt-set')); key('Escape'); await sleep(40); ok('...then Settings', !at('.lt-set'));
    ev('shTxOpen(document.body)'); await sleep(60); ok('On its own the picker is where it was', ev('document.querySelector(".sh-pop").style.zIndex') === '' && !!at('.sh-pop')); ev('window.__a=askText("Name of it","x","OK"); 1'); await sleep(40); key('Escape'); await sleep(40); ok('A question over the picker: Esc closes the question only', !at('.lt-ask') && !!at('.sh-pop')); key('Escape'); await sleep(40); ok('...and then the picker', !at('.sh-pop'));
    ev('showShortcuts(); pfOpen("keys")'); await sleep(60); ok('Settings asked for over another window comes on top', ev('overTop(document.querySelector(".lt-set"))') === true); key('Escape'); await sleep(40); ok('...Esc closes it, not the one under it', !at('.lt-set') && all('.lt-ask').length === 1); key('Escape'); await sleep(40); ok('...then that one', !at('.lt-ask')); });

  await part('Calendar', async () => {
    const n = () => ev('shDoc.cals.length'), n0 = n(), open = async () => { ev('shCalItem({do:"list",id:"l1"},"Sunday").run()'); await sleep(60); }; ev('delete shUI.cal');
    await open(); ok('Put it on the calendar: it is asked first, nothing is on it yet', !!at('#shCal') && n() === n0 && ev('shUI.cal') === undefined, [!!at('#shCal'), n() - n0]); key('Escape'); await sleep(40); ok('...Esc: nothing stays, and nothing is switched on', !at('#shCal') && n() === n0 && ev('shUI.cal') === undefined);
    await open(); click(btn('Cancel')); await sleep(40); ok('...Cancel: the same', !at('#shCal') && n() === n0);
    await open(); const day = all('#shCal .dy').filter(b => !/out/.test(b.className)).pop(); click(day); await sleep(40); ok('...a day in the month moves it there', at('#shCalDay').value === day.dataset.d && n() === n0, [at('#shCalDay').value, day.dataset.d]); click(btn('Put it on the calendar')); await sleep(60);
    ok('...pressed: it is on, that day, and this computer goes by the calendar', n() === n0 + 1 && ev('shDoc.cals[shDoc.cals.length-1].d') === day.dataset.d && ev('shUI.cal') === true, [n() - n0, ev('shUI.cal')]); click(all('#shToast button').find(b => b.textContent === 'Undo')); await sleep(40); ok('...and Undo takes it off', n() === n0); });

  await part('A new presentation', async () => {
    const n = () => ev('shDoc.pres.length'), n0 = n(), make = async () => { ev('(()=>{ const p=shAddPres(shNewPres("song")); shRenameAsk(p,true); })()'); await sleep(80); };
    await make(); ok('It asks for a name', !!at('.lt-ask input') && n() === n0 + 1); key('Escape'); await sleep(60); ok('...Esc: no empty song stays behind', n() === n0 && !ev('shHist.fwd.length'), n() - n0);
    await make(); at('.lt-ask input').value = 'Hymn'; click(btn('Create')); await sleep(60); ok('...named: kept', ev('shDoc.pres.some(p=>p.name==="Hymn")')); await make(); click(btn('Create')); await sleep(60); ok('...with the name it has: kept', n() === n0 + 2); });

  // Escape in Settings: the list that is open first, not the search
  await part('Escape with a list open in Settings', async () => { ev('pfOpen("general"); pf.q.value="click"; pf.q.dispatchEvent(new Event("input",{bubbles:true}))'); await sleep(60); ev('_hp={close(){ window.__hpc=1; _hp=null; }}'); key('Escape'); await sleep(30); ok('A list open on the page: Escape leaves what was typed alone', !!at('.lt-set') && ev('pf.q.value') === 'click', ev('pf.q.value')); ev('_hp=null'); key('Escape'); await sleep(30); ok('...the next one empties the search', ev('pf.q.value') === ''); key('Escape'); await sleep(40); });
  // a saved look on Preview, then a slide designed there: the look's name and its Save aren't for the slide
  await part('A slide designed in Builder', async () => {
    ev('setView("builder"); preview.elements=[Object.assign(createElement("text"),{name:"Mine"})]; applyPreview(); presets.folders=[{id:"cf",name:"C",items:[{id:"ck",name:"My look",config:snapshotForPreset()}]}]; savePresets(presets); loadPreset(presets.folders[0].items[0]); preview.elements[0].name="Mine, changed"; applyPreview();'); await sleep(250); ok('A changed look has its name and Save', !!at('#pvLookSave') && /My look/.test(at('#pvLook').textContent), at('#pvLook').textContent);
    ev('(()=>{ const p=shDoc.pres.find(q=>q.groups.some(g=>g.slides.length)); shEditLayers(p,p.groups.find(g=>g.slides.length).slides[0]); })()'); await sleep(250); ok('A slide is designed there: neither of them', !!at('#shEdBar') && at('#pvLook').hidden && !at('#pvLookSave'), at('#pvLook').outerHTML);
    ev('pvLkSave(presets.folders[0].items[0])'); ok('...and nothing saves the slide as the look', ev('presets.folders[0].items[0].config.elements[0].name') === 'Mine', ev('presets.folders[0].items[0].config.elements[0].name')); ev('shLayersDone(false)'); await sleep(250); ok('...Cancel: the look is back, with its name', ev('preview.elements[0].name') === 'Mine, changed' && !at('#pvLook').hidden && /My look/.test(at('#pvLook').textContent), at('#pvLook').outerHTML); });

  await part('Builder', async () => {
    ev('setView("builder"); preview.elements=["One","Two","Three"].map((n,i)=>{ const e=createElement("text"); e.id="t"+i; e.name=n; e.content={text:n}; return e; }); applyPreview(); renderPanels();'); await sleep(80);
    const grip = all('.elrow .lgrip')[0]; grip.dispatchEvent(new W.MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 })); await sleep(20); ok('The grip of a layer, pressed, has the keys (the arrows move the card)', D.activeElement === grip, D.activeElement && D.activeElement.className);
    // the credits roll keeps the lines that were typed
    ev('(()=>{ const e=preview.elements[0]; e.content={text:"Music\\nPiano: Dana\\n\\nSound"}; e.loop=Object.assign({},e.loop,{type:"rollV",speed:9000}); applyPreview(); })()'); await sleep(80); const l = all('#pvMon .mline').map(x => x.textContent); ok('Credits that roll: each typed line is a line, an empty one a gap', l.slice(0, 4).join('|') === 'Music|Piano: Dana|\u00a0|Sound', l.slice(0, 6));
    // the clear keys are named as the keyboard has them
    const keys = ev('(()=>{ pfOpen("keys"); return document.querySelector(".lt-set").textContent; })()'); await sleep(40); ok('No key is called "CommandOrControl"', !/CommandOrControl/.test(keys + all('.lt-set option').map(o => o.textContent).join())); key('Escape'); await sleep(40); });

  await part('Looks strip', async () => {
    ev('(()=>{ const mk=(id,n)=>({id,name:n,els:[]}); const cfg=(t)=>{ const c=JSON.parse(JSON.stringify(preview)); c.elements=[createElement("text")]; c.elements[0].name=t; return c; }; presets.folders.push({id:"tf",name:"Test",items:[{id:"k1",name:"First",config:cfg("First")},{id:"k2",name:"Second",config:cfg("Second")}]}); lkShelf(); })()'); await sleep(60);
    ok('With saved looks, the strip has a place of its own', at('#lkShelf').parentNode === at('#console-root') && !at('#lkShelf').hidden && all('#lkShelf .sh-look').length > 1, [at('#lkShelf').parentNode.id, all('#lkShelf .sh-look').length]); });

  await part('Settings search', async () => {
    ev('pfOpen("general")'); await sleep(40); const say = async (w) => { ev('pf.q.value=' + J(w) + '; pf.q.dispatchEvent(new Event("input",{bubbles:true}))'); await sleep(40); return at('.lt-set').textContent; }; for (const [w, r] of [['green screen', /Output background/], ['king james', /Bibles/], ['delete samples', /Samples/]]) { const t = await say(w); ok('"' + w + '" finds something', r.test(t.slice(0, 200)), t.slice(0, 120)); } key('Escape'); key('Escape'); await sleep(40); });

  // the page for OBS: a Take after F1 or F2 shows, there as in the app. With ProPresenter the hold stays until its next slide.
  await part('Take after a clear, on the page for OBS', async () => {
    let sse = null; const out = new JSDOM(src, { url: 'http://localhost:7777/output', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.ResizeObserver = class { observe() {} disconnect() {} }; w.EventSource = class { constructor() { sse = this; setTimeout(() => this.onopen && this.onopen(), 5); } close() {} }; w.requestAnimationFrame = (c) => setTimeout(c, 0);
      w.Element.prototype.animate = () => ({ cancel() {}, finished: Promise.resolve() }); w.fetch = async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => ({}), text: async () => '{}' }); w.console.error = () => {}; } });
    await until(() => sse && sse.onmessage && out.window.createElement && out.window.document.querySelector('#out-scaler')); const { onAirText } = require('./_onair'), O = out.window, air = () => onAirText(O.document, O, '#out-scaler'), cfg = (take, host) => { const c = O.defaultConfig(), e = O.createElement('text'); e.id = 'x1'; e.source = { kind: 'manual' }; e.anim = Object.assign({}, e.anim, { durIn: 0, durOut: 0 }); e.content = Object.assign({}, e.content, { text: 'TAKEMARK' }); c.elements = [e]; c.conn = Object.assign({}, c.conn, { host, port: 1025 }); c._take = take; return c; };
    const push = (m) => sse.onmessage({ data: J(m) }); push({ type: 'program', cfg: cfg(1, '') }); ok('A Take is on air', !!await until(() => /TAKEMARK/.test(air()), 2000), air()); for (const [k, kind, t] of [['F1', 'all', 5], ['F2', 'slide', 9]]) { await sleep(60); { const c = cfg(t - 4, ''); c._clearLive = { n: Date.now() + t, kind }; push({ type: 'program', cfg: c }); } ok(k + ': it is gone', !!await until(() => !/TAKEMARK/.test(air()), 2000), air()); push({ type: 'program', cfg: cfg(t, '') }); ok('...a Take brings it back', !!await until(() => /TAKEMARK/.test(air()), 2000), air()); }
    O.close(); });

  ok('No errors on the page', !errors.length, errors.slice(0, 6)); console.log('BUILDER CHECKUP RESULT  pass=' + pass + '  fail=' + fail); process.exit(fail ? 1 : 0);
})().catch(e => { ok('ran to its end', false, String(e && e.stack || e)); process.exit(1); });
