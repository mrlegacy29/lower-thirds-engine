// ONE APP: Shows is the page everything is run from, and Builder is the editor that opens from it (1.86.0).
//
// Checked here:
//   - the app opens on Shows, a browser page where it was left; the header has one button there and one back; "A tab beside it" (Settings) is how it was;
//   - back from Builder with something that isn't on air: it is said, with the way to send it;
//   - the Looks tab: every layer on air has a switch. It changes that layer on air at once, and nothing that is half made in Builder goes with it;
//   - F2 and F1 as they were; a frame that F1 took comes back with a click;
//   - a slide, a macro: a look, or one layer shown or hidden, as it goes up; found by name in another look; a step of this kind survives being saved.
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
setTimeout(() => { ok('in time', false); process.exit(1); }, 110000).unref();

const VID = '/bin/' + 'a'.repeat(64) + '.webm', SLIDES = ['One', 'Two', 'Three'].map((t, i) => ({ id: 's' + i, text: t }));
const DOC = { v: 1, folders: [], themes: [], props: [], msgs: [], timers: [], macros: [{ id: 'mc', name: 'Snow off', steps: [{ do: 'lay', id: 'snow', name: 'Snow', on: false }] }], playlists: [], pres: [{ id: 'p1', name: 'Eve', groups: [{ id: 'g1', name: 'Slides', slides: SLIDES }] }] };

(async () => {
  if (src.split(MARK).length !== 2) throw new Error('the place for the test’s own line moved');

  await part('Where it opens', async () => {
    let B = await open({ app: true, st: { 'pplt.view.v1': '"builder"' } }); ok('The app opens on Shows', B.ev('viewMode') === 'shows' && B.at('#console-root').classList.contains('one'), B.ev('viewMode'));
    B.click(B.at('#viewSwitch [data-view="builder"]')); ok('...Builder opens from it', B.ev('viewMode') === 'builder'); B.click(B.at('#viewSwitch [data-view="shows"]')); ok('...and goes back', B.ev('viewMode') === 'shows'); await sleep(40); ok('...with nothing to say when nothing was changed', !B.at('#shToast'), B.at('#shToast') && B.at('#shToast').textContent); B.W.close();
    B = await open({ app: true, st: { 'pplt.view.v1': '"builder"', 'pplt.one.v1': '"two"' } }); ok('Two tabs, for who wants them: where it was left', B.ev('viewMode') === 'builder' && !B.at('#console-root').classList.contains('one'));
    B.ev('pfOpen("general")'); await sleep(60); const row = () => B.at('[data-set="one"]'); ok('...in Settings', !!row() && /tab of its own/.test(row().textContent), row() && row().textContent); B.click(B.btn('Inside Shows', row())); await sleep(40);
    ok('...one click makes it one again', B.at('#console-root').classList.contains('one') && B.ev('viewOne()') && /opens from Shows/.test(row().textContent)); B.W.close();
    B = await open({ app: true, st: { 'pplt.start.v1': '"builder"' } }); ok('Who chose to open in Builder still does', B.ev('viewMode') === 'builder'); B.W.close();
    B = await open({ st: { 'pplt.view.v1': '"builder"' } }); ok('A page in a browser opens where it was left', B.ev('viewMode') === 'builder'); B.W.close();
  });

  const B = await open({ app: true, st: { 'pplt.shows.v1': DOC, 'pplt.showsui.v1': { tab: 'library', pres: 'p1', sel: 's0', insp: 'looks' } } }), { ev, at, click, btn } = B, row = (id) => at('#shLay [data-lay="' + id + '"]'), sw = (id) => row(id).querySelector('.lb'), word = (id) => row(id).querySelector('.st').textContent;
  const vis = (c) => ev(c + '.elements.map(e=>e.name+":"+(e.visible!==false)).join()');
  ev('(()=>{ const m=(id,name)=>{ const d=createElement("media"); d.id=id; d.name=name; d.layout={x:0,y:0,w:1920,h:1080}; d.box.mediaSrc="' + VID + '"; d.box.mediaType="video"; return d; }, s=createElement("scripture"); s.id="scr"; s.name="Scripture"; preview.elements=[s,m("snow","Snow"),m("frame","Frame")]; applyPreview(); renderPanels(); doTake(); })()'); await sleep(200);

  await part('The layers on air', async () => {
    ok('Each has a row', B.all('#shLay .lr').length === 3 && /Snow/.test(row('snow').textContent), at('#shLay').textContent); ok('...with what it is and how long it stays', /Video\. Stays up until F1/.test(row('frame').textContent) && /live scripture/.test(row('scr').textContent), row('frame').textContent);
    ok('...on air, or ready', word('snow') === 'On air' && word('scr') === 'Ready', [word('snow'), word('scr')]);
    ev('preview.elements.find(e=>e.id==="frame").box.opacity=.3; applyPreview()'); click(sw('snow')); await sleep(120); ok('A click takes that one off air', vis('program') === 'Scripture:true,Snow:false,Frame:true' && word('snow') === 'Off', vis('program'));
    ok('...what is half made in Builder stays there', ev('program.elements.find(e=>e.id==="frame").box.opacity') !== .3 && ev('preview.elements.find(e=>e.id==="frame").box.opacity') === .3); ok('...where that layer is off too, so a Take doesn’t bring it back', vis('preview') === 'Scripture:true,Snow:false,Frame:true', vis('preview'));
    click(at('#viewSwitch [data-view="builder"]')); click(at('#viewSwitch [data-view="shows"]')); await sleep(40); ok('Back from Builder: that it isn’t on air is said', /isn.t on air yet/.test((at('#shToast') || {}).textContent || ''), (at('#shToast') || {}).textContent);
    click(btn('Put it on air', at('#shToast'))); await sleep(120); ok('...with the way to send it', ev('program.elements.find(e=>e.id==="frame").box.opacity') === .3 && vis('program') === 'Scripture:true,Snow:false,Frame:true', vis('program'));
    click(sw('snow')); await sleep(120); ok('Another click puts it back', vis('program') === 'Scripture:true,Snow:true,Frame:true' && word('snow') === 'On air'); ok('...and nothing waits for a Take', ev('cfgSansMeta(preview)===cfgSansMeta(program)'));
  });

  await part('The look it is part of', async () => {
    ev('presets.folders=[{id:"f",name:"Christmas",items:[{id:"lk",name:"Eve",config:snapshotForPreset()}]}]; savePresets(presets); shUseLook(shLookFind("lk"))'); await sleep(200); const tile = () => at('#shLooks [data-look="lk"] .st').textContent; ok('A look, on air', tile() === 'On air', tile());
    click(sw('snow')); await sleep(200); ok('...a layer of it off: it says so', tile() === 'On air, changed', tile()); click(sw('frame')); await sleep(200); click(sw('frame')); await sleep(200); click(sw('snow')); await sleep(200); ok('...all as it was: the look itself again', tile() === 'On air' && ev('shLookAir()') === 'lk', [tile(), ev('shLookAir()')]);
    click(sw('snow')); await sleep(200); ev('shMacRun({id:"z",name:"z",steps:[{do:"look",id:"lk"}]})'); await sleep(200); ok('A step that calls for the look brings all of it back', vis('program') === 'Scripture:true,Snow:true,Frame:true', vis('program'));
    ev('shMacRun({id:"y",name:"y",steps:[{do:"look",id:"lk"},{do:"lay",id:"snow",name:"Snow",on:false}]})'); await sleep(250); ok('The look and one of its layers together: the look, changed', vis('program') === 'Scripture:true,Snow:false,Frame:true' && tile() === 'On air, changed', [vis('program'), tile()]); click(sw('snow')); await sleep(250); ok('...and the layer back: the look itself', tile() === 'On air' && ev('shLookAir()') === 'lk', [tile(), ev('shLookAir()')]);
  });

  await part('Clears', async () => {
    ev('ltShows; shGo("p1",0,{now:true})'); await sleep(150); ev('doClearSlide(true)'); await sleep(150); ok('F2: the frame and the snow stay', word('snow') === 'On air' && word('frame') === 'On air', [word('snow'), word('frame')]);
    { const b = sw('scr'), goes = () => ev('airGoes(airL().find(e=>e.id==="scr"))'), was = goes(); ok('A cleared scripture: the tip says what the click does', (/put it on air/.test(b.title)) === was && ev('layMenu(airL().find(e=>e.id==="scr"))[0].label') === (was ? 'Put it on air' : 'Take it off air'), b.title); click(b); await sleep(150); ok('...and it does it', vis('program').startsWith('Scripture:' + was), vis('program')); click(sw('scr')); await sleep(150); }
    ev('doClearAll()'); await sleep(200); ok('F1: down, and said', word('snow') === 'Down since F1' && word('frame') === 'Down since F1', [word('snow'), word('frame')]); click(sw('frame')); await sleep(200); ok('...a click brings them back', word('snow') === 'On air' && word('frame') === 'On air' && vis('program') === 'Scripture:true,Snow:true,Frame:true', [word('snow'), word('frame')]);
    ev('layMenu(airL().find(e=>e.id==="snow")).find(x=>x.label==="When cleared").sub.find(x=>/F1 or F2/.test(x.label)).run()'); await sleep(150); ok('When cleared, changed right there: on air too', ev('clearWay(program.elements.find(e=>e.id==="snow"))') === 'both' && !/until F1/.test(row('snow').textContent), row('snow').textContent);
    ev('layMenu(airL().find(e=>e.id==="snow")).find(x=>x.label==="When cleared").sub.find(x=>/until F1/.test(x.label)).run()'); await sleep(100);
  });

  await part('With a slide', async () => {
    const m = (i, l) => 'shDesMenu(shPres("p1"),[shPres("p1").groups[0].slides[' + i + ']]).find(x=>x.label===' + J(l) + ').sub', acts = (i) => ev('JSON.stringify(shPres("p1").groups[0].slides[' + i + '].acts||[])');
    ok('Nothing is chosen at first', ev(m(0, 'Snow') + '.find(x=>x.check).label') === 'As it is' && ev(m(0, 'Look') + '.find(x=>x.check).label') === 'As it is'); ev(m(0, 'Snow') + '.find(x=>x.label==="Hide it").run()'); ev(m(1, 'Snow') + '.find(x=>x.label==="Show it").run()');
    ok('Hidden with one slide, shown with the next', acts(0) === J([{ do: 'lay', id: 'snow', name: 'Snow', on: false }]) && /"on":true/.test(acts(1)), [acts(0), acts(1)]); ok('...the menu says so', ev(m(0, 'Snow') + '.find(x=>x.check).label') === 'Hide it'); ok('...and the slide has the sign for it', !!at('[data-slide="s0"] .mks, #shGrid .mks'));
    ev('shGo("p1",0,{now:true})'); await sleep(200); ok('That slide goes up: no snow', vis('program') === 'Scripture:true,Snow:false,Frame:true', vis('program')); ev('shGo("p1",1,{now:true})'); await sleep(200); ok('...the next: snow', vis('program') === 'Scripture:true,Snow:true,Frame:true', vis('program')); ok('...the slide is still the one on air', ev('shLive.slide&&shLive.slide.idx') === 1 || ev('showsOwnsAir()') === true);
    ev(m(0, 'Snow') + '.find(x=>x.label==="Show it").run()'); ok('One thing for each layer', acts(0) === J([{ do: 'lay', id: 'snow', name: 'Snow', on: true }]), acts(0)); ev(m(0, 'Look') + '.find(x=>x.label==="Christmas").sub[0].run()'); ok('A look, before its layers', /^\[\{"do":"look"/.test(acts(0)) && /"lay"/.test(acts(0)), acts(0));
    ev(m(0, 'Snow') + '[0].run()'); ev(m(0, 'Look') + '[0].run()'); ok('As it is: nothing left', acts(0) === '[]', acts(0));
  });

  await part('A macro, another look', async () => {
    ev('shMacRun(shMacById("mc"))'); await sleep(150); ok('A macro does it', vis('program') === 'Scripture:true,Snow:false,Frame:true', vis('program')); ok('...in words', ev('shStepText({do:"lay",id:"snow",name:"Snow",on:false})') === 'Hide the layer “Snow”');
    ev('program.elements.concat(preview.elements).forEach(e=>{ if(e.id==="snow") e.id="other"; }); applyPreview()'); ev('shStepDo({do:"lay",id:"snow",name:"snow ",on:true},{})'); await sleep(120); ok('Another look has its own layer of that name', vis('program') === 'Scripture:true,Snow:true,Frame:true', vis('program'));
    ok('None of that name: said when it should be shown', /no layer with that name/.test(ev('shStepDo({do:"lay",id:"x",name:"Rain",on:true},{})')) && ev('shStepDo({do:"lay",id:"x",name:"Rain",on:false},{})') === ''); ok('...and it isn’t called deleted', ev('shStepText({do:"lay",id:"x",name:"Rain",on:true})') === 'Show the layer “Rain”');
    ok('Kept as it was written', ev('JSON.stringify(normStep({do:"lay",id:"snow",name:"Snow",on:false,x:1}))') === J({ do: 'lay', id: 'snow', name: 'Snow', on: false }) && ev('normStep({do:"lay"})') === null); ok('Under Actions, to drag onto a slide', ev('shActGroups().find(g=>g.name==="Layers").items.length') === 6);
  });

  ok('No errors on the page', !errors.length, errors.slice(0, 4)); console.log('ONE APP RESULT  pass=' + pass + '  fail=' + fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  ' + (e && e.stack || e)); process.exit(1); });
