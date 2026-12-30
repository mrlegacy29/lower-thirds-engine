// THE MAIN PAGES (1.113.0): Shows and Builder have everything in the same places.
//
// Checked here:
//   - one bar at the top for both: Shows and Builder side by side, the same tools after them, on air, OBS, cloud, the time;
//   - the right column is the same on both: what is on air, the clear buttons; the monitors and the clear buttons are one thing that moves, never two;
//   - Builder: the Take key with how much isn't on air, where it all goes, what is on air now with a switch each;
//   - the strip at the bottom: "Import" last, whatever it shows;
//   - a short window: what comes next beside what is on air (the button for it, and by itself).
const fs = require('fs'), path = require('path'), { JSDOM } = require('jsdom'), ROOT = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8'), MARK = '  let presets=loadPresets();', html = src.replace(MARK, () => '  window.__ev=(c)=>eval(c);\n' + MARK);
let pass = 0, fail = 0; const errors = [], J = JSON.stringify, ok = (n, c, x) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || x === undefined ? '' : '   -> ' + (typeof x === 'string' ? x : J(x)).slice(0, 600))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < (ms || 5000);) { let x = false; try { x = await f(); } catch (e) {} if (x) return x; await sleep(20); } return false; };
const open = async (o) => { o = o || {}; const posts = [], dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
  Object.entries(o.st || {}).forEach(([k, v]) => w.localStorage.setItem(k, typeof v === 'string' ? v : J(v))); if (o.app) w.ltDesktop = { platform: 'darwin', onUpdate() {}, checkForUpdates() {} };
  w.LT_PP_HOME = null; w.LT_SIGNIN = false; w.ResizeObserver = class { observe() {} disconnect() {} }; w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} }; w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = () => {};
  w.fetch = async (u, q) => { u = String(u); if (q && q.method === 'POST' && /broadcast|config|publish/.test(u)) posts.push(String(q.body || '')); return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({ ok: true }), text: async () => '', blob: async () => new w.Blob([]) }; };
  w.Element.prototype.animate = () => ({ cancel() {}, finished: Promise.resolve() }); w.Element.prototype.scrollIntoView = () => {}; w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
  w.console.error = (...a) => { const m = a.join(' ').slice(0, 300); if (!/getContext/.test(m)) errors.push(m); }; w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message)); } });
  const W = dom.window, D = W.document, B = { W, D, posts, ev: (c) => W.__ev(c), at: (s) => D.querySelector(s), all: (s) => [...D.querySelectorAll(s)], click: (n) => { if (!n) throw new Error('nothing to click'); n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true })); }, btn: (t, r) => [...(r || D).querySelectorAll('button')].find(b => b.textContent.trim() === t) };
  if (!await until(() => W.ltShows && W.__ev, 20000)) throw new Error('the page didn’t start: ' + errors.join(' / ')); await sleep(250); return B; };
const part = async (n, f) => { try { await f(); } catch (e) { ok(n + ' ran', false, String(e && e.stack || e).slice(0, 500)); } };
setTimeout(() => { ok('in time', false); process.exit(1); }, 80000).unref();


const DOC = { v: 1, folders: [], themes: [], props: [], msgs: [], timers: [], macros: [], playlists: [], clears: [], pres: [{ id: 'p1', name: 'Eve', kind: 'song', groups: [{ id: 'g1', name: 'Verse 1', color: '#2E7CF6', slides: [{ id: 's0', text: 'One' }, { id: 's1', text: 'Two' }] }] }] };

(async () => {
  if (src.split(MARK).length !== 2) throw new Error('the place for the test\u2019s own line moved');
  const B = await open({ app: true, st: { 'pplt.shows.v1': DOC, 'pplt.showsui.v1': { tab: 'library', pres: 'p1', sel: 's0', insp: 'pres' } } }), { W, D, ev, at, all, click } = B, seen = (n) => !!n && !n.hidden, inn = (sel, box) => !!at(box) && at(box).contains(at(sel));
  const tools = () => all('#shTop [id]').map(n => n.id).join();

  await part('The bar at the top', async () => {
    ok('Shows, Builder', [...at('#viewSwitch').children].map(b => b.textContent.trim()).join() === 'Shows,Builder', at('#viewSwitch').textContent); const a = tools(); ok('The tools beside them', /shBibBtn/.test(a) && /shScrBtn/.test(a) && /shMediaBtn/.test(a), a);
    click(at('#viewSwitch [data-view="builder"]')); await sleep(60); ok('...the same ones in Builder', tools() === a && at('#viewSwitch [data-view="builder"]').classList.contains('on'), tools()); ok('One bar, not one for each page', all('#viewSwitch').length === 1 && all('.apphead').length === 1 && all('#shTop').length === 1);
    click(at('#shBibBtn')); await sleep(80); ok('A tool that belongs to Shows takes you there', ev('viewMode') === 'shows' && ev('!!shUI.bib.on')); click(at('#viewSwitch [data-view="shows"]')); await sleep(60); ok('...and Shows is the way back from the Bible', ev('viewMode') === 'shows' && !ev('shUI.bib.on'));
  });

  await part('The right column', async () => {
    ok('In Shows: what is on air and the clear buttons', inn('#pgMon', '.sh-right') && inn('#shClrAll', '.sh-right') && all('#pgMon').length === 1 && all('#shClrAll').length === 1); const m = at('#pgMon');
    ev('setView("builder")'); await sleep(60); ok('In Builder: the same two, in its column', inn('#pgMon', '#bSide') && inn('#shClrAll', '#bSide') && at('#pgMon') === m && all('#shClrAll').length === 1); ok('...Preview is in the middle, not there', !!at('#pvMon') && !inn('#pvMon', '#bSide'));
    ev('setView("shows")'); await sleep(60); ok('...and back', inn('#pgMon', '.sh-right') && inn('#shClrAll', '.sh-right')); ev('setView("builder")'); await sleep(60);
  });

  await part('Builder', async () => {
    ev('(()=>{ const a=createElement("customText"); a.id="a"; a.name="Words"; const s=createElement("scripture"); s.id="s"; s.name="Scripture"; preview.elements=[a,s]; applyPreview(); renderPanels(); doTake(); })()'); await sleep(160);
    ok('Nothing waits: it says so', ev('takeCount()') === 0 && !/not on air yet/.test(at('#bSide').textContent), at('#bSide .tb-cap') && at('#bSide .tb-cap').textContent);
    ev('preview.elements[0].box.opacity=.4; applyPreview()'); await sleep(200); ok('One change', ev('takeCount()') === 1 && /1 change is not on air yet/.test(at('#bSide').textContent), [ev('takeCount()'), at('#bSide .tb-cap') && at('#bSide .tb-cap').textContent]);
    ev('preview.elements[1].box.opacity=.4; applyPreview()'); await sleep(200); ok('Two', /2 changes are not on air yet/.test(at('#bSide').textContent), at('#bSide .tb-cap') && at('#bSide .tb-cap').textContent);
    ok('Where it goes: every screen', /Where it goes/.test(at('#bGoes').textContent) && /OBS/.test(at('#bGoes').textContent), at('#bGoes').textContent);
    const t = all('#logoBtns .ltile'); ok('On air now: a switch for each layer', t.length === 2 && t.every(x => x.querySelector('.lsw') || x.hasAttribute('aria-pressed') || x.querySelector('[aria-pressed]')), t.map(x => x.outerHTML.slice(0, 200)));
    ok('The order of the layers is said over the list', /Top of this list\s*is at the back\.\s*Bottom\s*is in front/.test(at('.side').textContent.replace(/\s+/g, ' ')), at('.side').textContent.slice(0, 200));
  });

  await part('The strip at the bottom', async () => {
    for (const k of ['looks', 'media']) { ev('sfGo("' + k + '")'); await sleep(40); const l = all('#lkShelf .la button').filter(b => b.id !== 'lkFold'); ok('"' + k + '": Import is the last button', l.length > 0 && l[l.length - 1].id === 'lkImport' && /Import/.test(l[l.length - 1].textContent), l.map(b => b.textContent)); }
    click(at('#lkFold')); ok('It folds away', at('#lkShelf').classList.contains('shut') && at('#console-root').classList.contains('lkx')); click(at('#lkFold')); ok('...and comes back', !at('#lkShelf').classList.contains('shut'));
  });

  await part('A prop being designed', async () => {
    ev('setView("builder")'); await sleep(40); const cap = () => at('.tb-cap').textContent, key = () => at('#btnTrans'); ev('preview.elements[0].name="Changed"; applyPreview()'); await sleep(40); ok('Something to send: Take is lit', key().classList.contains('pending'), cap()); const said = cap();
    ev('shDoc.props.push(normShows({props:[{id:"pr1",name:"Mark",on:false,el:JSON.parse(JSON.stringify(preview.elements[0]))}]}).props[0]||{id:"pr1",name:"Mark",layers:[]}); shEditProp(shDoc.props[0])'); await until(() => ev('!!shLayerEdit')); await sleep(60);
    ok('Take is not lit: nothing here goes on air', !key().classList.contains('pending') && /TAKE/.test(key().textContent) && /Save it first/.test(cap()), [key().className, cap()]); ok('...and the layers on air do not say they were removed', !/removed in Preview/.test(at('#logoBtns').textContent), at('#logoBtns').textContent);
    click(all('button').find(b => b.textContent === 'Cancel' && b.closest('#bLayerBar,.sh-edbar,.monwrap,main,section'))); await until(() => !ev('!!shLayerEdit')); await sleep(60); ok('Closed again: what waited to be sent is still waiting', key().classList.contains('pending') && cap() === said, cap());
  });

  await part('A short window', async () => {
    ev('setView("shows")'); await sleep(60); const r = at('.sh-right'), size = (h) => { Object.defineProperty(r, 'clientHeight', { configurable: true, get: () => h }); Object.defineProperty(r, 'clientWidth', { configurable: true, get: () => 370 }); ev('delete shUI.pgsm; shPgSm()'); };
    size(720); ok('Room enough: what is on air as wide as the column', !r.classList.contains('sm')); size(620); ok('A short one: what comes next stands beside it', r.classList.contains('sm')); click(at('#shPgSm')); ok('The button on the picture changes it', !r.classList.contains('sm')); size(620); ok('...', r.classList.contains('sm'));
    ok('In both, all the tabs are there', all('#shInsp > .seg button').length >= 13, all('#shInsp > .seg button').length);
  });

  ok('No errors on the page', !errors.length, errors.slice(0, 4)); console.log('MAIN PAGES RESULT  pass=' + pass + '  fail=' + fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  ' + (e && e.stack || e)); process.exit(1); });
