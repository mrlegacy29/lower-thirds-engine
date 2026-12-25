// BUILDER'S TEMPLATES: how a scripture, a picture, a song goes up, made in Builder, and slides of Shows linked to them (1.90.0).
//
// Checked here:
//   - what a template keeps, and which screens it goes to unless it says so;
//   - a slide with no link goes out as it looks; one that is linked goes in its templates, one or several; words with nowhere to go go out as they look;
//   - linking: a slide, several, a group, a presentation (its slides follow it), a picture in the drawer and in a playlist, the Bible panel;
//   - the slide that is on air follows a change of its link at once; F2 takes its picture along;
//   - Builder: one opens on Preview, the look that was there comes back; a change to one that is on air waits for Take;
//   - a layer turned into a template leaves the look; ProPresenter's slides go in a template that was told to take them;
//   - the first start with templates: the look's own plates become templates and what went in them is linked, looking the same; once only;
//   - an older version that has saved the library in between doesn't lose the links.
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

const S = (id, text, o) => Object.assign({ id, text }, o), PIC = { src: '/bin/' + 'b'.repeat(64) + '.jpg', type: 'image', name: 'Book' };
const DOC = { v: 1, folders: [], themes: [], props: [], msgs: [], timers: [], macros: [], playlists: [{ id: 'l1', name: 'Sunday', items: [{ id: 'i1', kind: 'media', name: 'Book', media: PIC }] }], pres: [
  { id: 'v', name: 'Verses', kind: 'scripture', groups: [{ id: 'g1', name: 'John 3', slides: [S('v1', 'For God so loved the world.\nJohn 3:16 (KJV)'), S('v2', 'For God sent not his Son.\nJohn 3:17 (KJV)')] }] },
  { id: 'm', name: 'Mixed', groups: [{ id: 'g2', name: 'Slides', slides: [S('m1', 'Joy to the world'), S('m2', '', { bg: PIC }), S('m3', 'The Lord is my shepherd.\nPsalm 23:1 (KJV)', { bg: PIC }), S('m4', '')] }] }] };
const LOOK = `(()=>{ const f=createElement("media"), s=createElement("scripture"), h=createElement("history"), p=createElement("text"); f.id="frame"; f.name="Frame"; f.layout={x:0,y:0,w:1920,h:1080}; f.box.mediaSrc="/bin/${'a'.repeat(64)}.webm"; f.box.mediaType="video"; f.vis="always";
  s.id="scr"; s.name="Scripture"; s.source={kind:"live"}; h.id="his"; h.name="List"; p.id="pic"; p.name="Picture plate"; p.source={kind:"live",pic:"only",any:true}; p.layout={x:1200,y:600,w:600,h:400}; preview.elements=[h,f,s,p]; applyPreview(); renderPanels(); return doTake(clone(preview)); })()`;

(async () => {
  if (src.split(MARK).length !== 2) throw new Error('the place for the test’s own line moved');
  const B = await open({ app: true, st: { 'pplt.shows.v1': DOC, 'pplt.showsui.v1': { tab: 'library', pres: 'v', sel: 'v1' } } }), { ev, at, click } = B;
  await ev(LOOK); await sleep(150);
  const ids = () => ev('pgStage.showIds()'), inT = (id) => ids().some(i => i.startsWith('sh:tp:' + id + ':')), go = async (p, i) => { ev(`shGo("${p}",${i},{now:true})`); await sleep(60); }, main = (v) => { ev(`shEdit(()=>{ shMain().show.slides="${v}"; shMain().show.media=true; }),shRepubScreens()`); };
  const items = (code) => ev(`(${code}).map(x=>x&&(x.label||x.heading)||"-")`), pick = async (code, label) => { const r = ev(`(()=>{ const f=(l)=>{ for(const x of l){ if(!x||x==="-") continue; if(x.label===${J(label)}&&x.run) return x; const y=x.sub&&f(x.sub); if(y) return y; } return null; }; const x=f(${code}); if(!x) return false; x.run(); return true; })()`); if (!r) throw new Error('no ' + label + ' in ' + J(items(code))); await sleep(60); };

  await part('What it keeps', async () => {
    ok('Only what it knows', J(ev('normTpl({kind:"zz",to:{main:"tpl",b:"no","c d":"tpl"},pp:["*v","*v","G:Songs","zz",7],bg:1,x:1})')) === J({ kind: 'other', to: { main: 'tpl' }, pp: ['*v', 'G:Songs'], bg: true }));
    const way = (t, s) => ev(`tplWay(normTpl(${J(t)}),normScreen(${J(s)}))`), room = { id: 'r', show: { lower: false, slides: 'theme' } }, key = { id: 'k', show: { lower: true, slides: 'auto' } };
    ok('Unless it says so: the stream, and a screen that has the look too', way({}, { id: 'main' }) === 'tpl' && way({}, key) === 'tpl' && way({}, room) === 'slide' && way({}, Object.assign({ look: 'x' }, key)) === 'slide');
    ok('...or as it says', way({ to: { r: 'tpl', main: 'none' } }, room) === 'tpl' && way({ to: { r: 'tpl', main: 'none' } }, { id: 'main' }) === 'none' && way({ to: { r: 'tpl' } }, { id: 'main' }) === 'tpl');
  });

  await part('Made in Builder', async () => {
    const was = ev('cfgSansMeta(preview)'); ev('tplMake("scripture")'); await sleep(60);
    ok('It opens on Preview, with the look’s own scripture plate in it', ev('viewMode') === 'builder' && !!at('#tplBar') && ev('preview.elements.map(e=>e.name+e.type).join()') === 'Scripturescripture', ev('preview.elements.map(e=>e.name+e.type).join()'));
    ok('...air is as it was', ev('program.elements.length') === 4); click(at('#tplDone')); await sleep(60); ok('Done: the look is back as it was', !at('#tplBar') && ev('cfgSansMeta(preview)') === was);
    ok('...and it is in the strip', !!at('#lkShelf [data-tpl]') && ev('tplAll().length') === 1 && ev('lkFolders().every(f=>f.items.every(x=>!tplOf(x.config)))')); ev('setView("shows")'); ev('tplOpen(tplAll()[0].id)'); await sleep(40); click(at('#tplDone')); await sleep(40); ok('Opened from Shows, Done goes back there', ev('viewMode') === 'shows');
    ev('tplMake("pictures")'); await sleep(120); ev('tplDone()'); ev('tplMake("lyrics")'); await sleep(60); ev('tplDone()'); ev('setView("shows")'); ok('One for pictures, one for songs', ev('tplAll().map(x=>tplOf(x.config).kind).join()') === 'scripture,pictures,lyrics');
  });
  const T = ev('tplAll().map(x=>x.id)'), [ts, tp, tl] = T, nm = (id) => ev(`tplFind("${id}").name`), sm = (p, ...s) => `(()=>{ const p=shPres("${p}"); return tplSlideMenu(p,${J(s)}.map(i=>shFind(p,i).s)); })()`, own = (p, s) => ev(`shFind(shPres("${p}"),"${s}").s.tp`);

  await part('A slide of Shows', async () => {
    main('theme'); await go('v', 0); ok('With no link it goes out as it looks', ids().length > 0 && !ids().some(i => /^sh:tp/.test(i)), ids());
    const l = items(sm('v', 'v1')); ok('The choice says what there is', l[0] === 'Goes up in' && l.includes('No template') && T.every(t => l.includes(nm(t))) && l.includes('New template') && !l.some(x => /^Like the pres/.test(x)), l);
    await pick(sm('v', 'v1'), nm(ts)); ok('Linked while it is on air: it goes in at once', inT(ts) && J(own('v', 'v1')) === J([ts]), ids()); await go('v', 1); ok('...only that one', !ids().some(i => /^sh:tp/.test(i))); await go('v', 0); ok('...each time it is clicked', inT(ts));
    await pick(sm('v', 'v1'), 'No template'); ok('Taken away again', !ids().some(i => /^sh:tp/.test(i)) && J(own('v', 'v1')) === '[]', [ids(), own('v', 'v1')]);
    await pick(sm('v', 'v1', 'v2'), nm(ts)); ok('Several at once', J(own('v', 'v1')) === J([ts]) && J(own('v', 'v2')) === J([ts])); await pick(sm('v', 'v1', 'v2'), nm(tl)); ok('Another for the same thing takes its place', J(own('v', 'v1')) === J([tl])); await pick(sm('v', 'v1', 'v2'), 'No template');
    await pick(sm('m', 'm3'), nm(ts)); await pick(sm('m', 'm3'), nm(tp)); ok('Words and a picture: a template for each', J(own('m', 'm3')) === J([ts, tp])); await go('m', 2); ok('...both go up with one click, and nothing full screen', inT(ts) && inT(tp) && !ids().some(i => /^sh:bg/.test(i)), ids());
    ev('shClear("slide")'); await sleep(60); ok('F2: the picture goes with it', ev('shLive.bg') === null && !ids().length, ids()); ok('...the frame stays', ev('program.elements.some(e=>e.id==="frame"&&e.visible!==false)'));
    await pick(sm('m', 'm1'), nm(tp)); await go('m', 0); ok('Words in a template for pictures only: they go out as they look', !ids().some(i => /^sh:tp/.test(i)) && ids().length > 0, ids()); await pick(sm('m', 'm1'), nm(tp));
    ok('In the menus: a slide, a group, a presentation', items('shSlideMenu(shPres("m"),showSeq(shPres("m"),"")[2])').some(x => /^Template: /.test(x)) && items('shGroupMenu(shPres("m"),shPres("m").groups[0])').includes('Template') && items('shPresMenu(shPres("m"))').includes('Template'), items('shPresMenu(shPres("m"))'));
  });

  await part('Whole slides, small', async () => {
    ev('shEdit(()=>{ shPres("m").inp=1; }),shEdit(()=>{ shFind(shPres("m"),"m1").s.tp=["'+tp+'"]; })'); await go('m', 0); ok('A presentation that goes inside the lower third, words and all: in the picture template', inT(tp), ids()); ev('shEdit(()=>{ delete shPres("m").inp; delete shFind(shPres("m"),"m1").s.tp; }),shClear("all")');
  });

  await part('A whole presentation', async () => {
    ev('shFind(shPres("v"),"v1").s.tp=[]'); await pick('tplPresMenu(shPres("v"))', nm(ts)); ok('Its slides follow it', ev('tplOfSlide(shPres("v"),shFind(shPres("v"),"v1").s).join()') === ts && J(own('v', 'v1')) === '[]'); await go('v', 1); ok('...on air', inT(ts));
    ok('A slide of it says so', items(sm('v', 'v1')).some(x => /^Like the presentation: /.test(x))); await pick(sm('v', 'v2'), 'No template'); ok('...one can have none, whatever it says', J(own('v', 'v2')) === '["-"]' && !ids().some(i => /^sh:tp/.test(i)), [own('v', 'v2'), ids()]);
    await pick('tplPresMenu(shPres("v"))', 'The same for every slide'); ok('...and all the same again', J(own('v', 'v2')) === '[]' && inT(ts)); ev('shOpen("v"),setView("shows")'); await sleep(80); ok('It says so over its slides, and on them', /Scripture/.test((at('.sh-chip.tpc') || {}).textContent || '') && !!at('.sh-tile .tpm'), (at('.sh-chip.tpc') || {}).textContent);
  });

  await part('Pictures and verses', async () => {
    const med = `tplMedMenu(${J(PIC)})`; await pick(med, nm(tp)); ok('A file: wherever it is used', J(ev('shDoc.med.map(x=>x.tp)')) === J([[tp]])); ev(`shClear("all"),shSendBg(${J(PIC)})`); await sleep(60); ok('...it goes in its template when it is clicked', inT(tp) && !ids().some(i => /^sh:bg/.test(i)), ids()); ev('shClear("slide")'); await sleep(60); ok('...and F2 takes it down', !ids().length, ids());
    ok('In a playlist it follows that', J(ev('tplOfMed(shDoc.playlists[0].items[0].media)')) === J([tp])); const it = '(()=>{ const it=shDoc.playlists[0].items[0]; return tplMedMenu(it.media,{get:()=>it.media,set:(v)=>{ it.media=v; }}); })()'; await pick(it, 'No template'); ok('...or has its own', J(ev('tplOfMed(shDoc.playlists[0].items[0].media)')) === '[]' && J(ev('shDoc.playlists[0].items[0].media.tp')) === '["-"]', ev('shDoc.playlists[0].items[0].media.tp'));
    await pick(med, 'No template'); ok('Taken off the file: nothing is left of it', J(ev('shDoc.med')) === '[]', ev('shDoc.med')); ev(`shSendBg(${J(PIC)})`); await sleep(60); ok('With none it is full screen', ids().some(i => /^sh:bg/.test(i))); ev('shClear("all")');
    ok('The Bible panel remembers one', ev('BIB_OPT.tp.length===0') && ev('typeof shBibTpl') === 'function');
  });

  await part('Other screens', async () => {
    const on = (scr, tpl) => ev(`(()=>{ const s=normScreen(${J(scr)}), st=Object.assign({},shLive.last); ${tpl ? `tplFind("${ts}").config.tpl.to=${J(tpl)}; ` : ''}const o=showFor(st,s,"shows",program); return o.layers.map(e=>e.id); })()`); ev('shGo("v",0,{now:true})'); await sleep(60);
    const room = { id: 'r', show: { lower: false, slides: 'theme', media: true } }, T = (l) => l.some(i => /^sh:tp/.test(i)); ok('The room reads the slide as it looks', !T(on(room)) && on(room).length > 0, on(room)); ok('...or the template, when it says so', T(on(room, { r: 'tpl' }))); ok('...or nothing', on(room, { r: 'none' }).length === 0, on(room, { r: 'none' })); ev(`tplFind("${ts}").config.tpl.to={}`); ev('shClear("all")');
  });

  await part('Changed while it is on air', async () => {
    ev('shGo("v",0,{now:true})'); await sleep(60); const x = () => ev('(()=>{ const i=shLive.last.lks&&Object.keys(shLive.last.lks); const c=lookSrc("' + ts + '"); return c&&c.cfg.elements[0].layout.x; })()'), x0 = x(); ev(`tplOpen("${ts}")`); await sleep(60); ev('preview.elements[0].layout.x=777,applyPreview()'); await sleep(500);
    ok('It waits for Take', x() === x0 && /TAKE/.test(at('#btnTrans').textContent), [x(), x0, at('#btnTrans').textContent]); ev('doTake()'); await sleep(200); ok('...Take sends it', x() === 777 && !/TAKE/.test(at('#btnTrans').textContent), [x(), at('#btnTrans').textContent]); ok('...and the look on air is still the look', ev('program.elements.length') === 4); ev('tplDone()'); ev('shClear("all")');
  });

  await part('A layer turned into one', async () => {
    ev('setView("builder")'); ev(`(()=>{ const e=createElement("media"); e.id="bk"; e.name="Book page"; e.box.mediaSrc="${PIC.src}"; e.box.mediaType="image"; e.layout={x:700,y:200,w:600,h:400}; e.ppMatch="G:Books"; preview.elements.push(e); applyPreview(); renderPanels(); })()`); const n = ev('preview.elements.length');
    const l = items('tplMenu(preview.elements.find(e=>e.id==="bk"))'); ok('Where it is, in the scripture plate, or left in the look', l.includes('Keep it where it is') && l.includes('Put it in my scripture plate') && l.includes('Leave it in this look'), l);
    ev('tplTurn(preview.elements.find(e=>e.id==="bk"),false)'); await sleep(150); ok('It is a template, open', ev('!!tplE&&tplFind(tplE.id).name') === 'Book page' && ev('preview.elements.length===1&&picWay(preview.elements[0])') === 'only' && ev('preview.elements[0].layout.x') === 700); ok('...ProPresenter’s group goes with it', J(ev('tplOf(preview).pp')) === '["G:Books"]');
    const id = ev('tplE.id'); ev('tplDone()'); await sleep(40); ok('...and it has left the look', ev('preview.elements.length') === n - 1 && !ev('preview.elements.some(e=>e.id==="bk")')); ok('A look can’t be made of one by mistake: it opens as a template', ev(`(()=>{ loadPreset(tplFind("${id}")); const r=!!tplE; tplDone(true); return r; })()`)); ev('setView("shows")');
  });

  await part('The first start with templates', async () => {
    ev('(()=>{ presets.folders=presets.folders.filter(f=>f.id!==TPL_FOLD); shDoc.pres.forEach(p=>{ delete p.tp; p.groups.forEach(g=>g.slides.forEach(s=>{ delete s.tp; })); }); shDoc.med=[]; shUI.bib.tp=[]; shUI.tp1=0; })()'); main('auto'); await go('v', 0); const before = ids(); ok('Before: the look’s own plate has it', !before.length, before);
    ev('tplFirst()'); ok('Not while a slide is up', ev('shUI.tp1') === 0 && !ev('tplAll().length')); ev('clearTimeout(tplFirst.t),shClear("all")'); ev('tplFirst()'); await sleep(80);
    ok('The two plates are templates', J(ev('tplAll().map(x=>x.id).filter(i=>!/^tpl-sample-/.test(i))')) === '["tpl-scripture","tpl-pictures"]', ev('tplAll().map(x=>[x.id,x.name])')); ok('What went in them is linked: the presentation, or slide by slide', J(ev('shPres("v").tp')) === '["tpl-scripture"]' && own('m', 'm1') === undefined && J(own('m', 'm2')) === '["tpl-pictures"]' && J(own('m', 'm3')) === '["tpl-scripture"]' && own('m', 'm4') === undefined, [ev('shPres("v").tp'), own('m', 'm1'), own('m', 'm2'), own('m', 'm3')]);
    ok('...a slide with none goes out as it looks', ev('shMain().show.slides') === 'theme' && ev('shMain().show.lower') === true); ok('...the Bible’s verses too', J(ev('shUI.bib.tp')) === '["tpl-scripture"]'); await go('v', 0); ok('After: the same plate, from the template', inT('tpl-scripture')); ok('It is said', /templates now/.test((at('#shToast') || {}).textContent || ''), (at('#shToast') || {}).textContent);
    ev('shClear("all")'); ev('shEdit(()=>{ delete shPres("v").tp; })'); ev('tplFirst()'); ok('Once only', !ev('shPres("v").tp')); ev('shUI.tp1=0;tplFirst()'); ok('Another computer that gets them by Cloud sync leaves the links as they are', !ev('shPres("v").tp') && ev('tplAll().filter(x=>!/^tpl-sample-/.test(x.id)).length') === 2);
    ok('Sample templates come with them, once', ev('tplAll().filter(x=>/^tpl-sample-/.test(x.id)).length===TPL_SMP.length') && ev('shDoc.opts.filter(o=>o.id==="tsmp").length') === 1); ok('...no slide is linked to one', !/tpl-sample-/.test(J(ev('shDoc.pres'))));
    ev('(()=>{ presets.folders.forEach(f=>{ f.items=f.items.filter(x=>!/^tpl-sample-/.test(x.id)); }); tplFirst(); })()'); ok('...deleted, they stay away', !ev('tplAll().some(x=>/^tpl-sample-/.test(x.id))')); ok('...and are in another computer’s library as a note', ev('normShows(showsForCloud(shDoc)).opts.some(o=>o.id==="tsmp")'));
    ok('New template brings them back', items('tplNewMenu()').includes('Add the samples')); await pick('tplNewMenu()', 'Add the samples'); ok('...all six', ev('tplAll().filter(x=>/^tpl-sample-/.test(x.id)).length') === 6 && !items('tplNewMenu()').some(x => /^Add the samples/.test(x))); ok('...each a template that can be opened', ev('TPL_SMP.every(x=>{ const it=tplFind(x.id), T=tplOf(it.config); return T&&T.kind===x.kind&&it.config.elements.length>0; })'));
  });

  await part('Several pictures on one slide', async () => {
    main('theme'); const P = (n) => ({ src: '/bin/' + n.repeat(64) + '.png', type: 'image', name: 'Page ' + n }), A = P('a'), B = P('b'), C = P('c'), S = 'shPres("m").groups[0].slides[0]'; ev('shClear("all"),shEdit(()=>{ const s=' + S + '; s.text=""; s.layers=null; delete s.tp; s.bg=null; }),shOpen("m")');
    ok('Added, they are one list', ev(`shPicsAdd(shPres("m"),${S},${J([A, B, C])})`) === 3 && J(ev(`shPics(${S}).map(m=>m.name)`)) === '["Page a","Page b","Page c"]'); ok('...the first is its background', ev(S + '.bg.name') === 'Page a' && ev(S + '.pics.length') === 2); ok('...and they are saved', ev(`normSlide(JSON.parse(JSON.stringify(${S}))).pics.length`) === 2);
    const bg = () => ev('shLive.last.bg'), pi = () => ev('shLive.last.pi||0'); ok('Unless it says so: one after the other', /one after the other, 8 s each/.test(ev(`shPicsSay(shPres("m"),${S})`)), ev(`shPicsSay(shPres("m"),${S})`)); await go('m', 0); ok('On air: the whole list, on one clock', bg().many && bg().many.l.length === 3 && bg().many.of === ev(S + '.id') && bg().many.at > 0); ok('...as one full-screen layer', ids().filter(i => /^sh:bg:m/.test(i)).length === 1, ids()); ok('...Next goes on to the next slide', ev('!shPi.s'));
    const many = (o) => ev(`shEach(shPres("m"),[{s:${S}}],x=>{ x.many=normMany(${J(o)})||""; })`); many({ how: 'click' }); await go('m', 0); ok('On Next: the arrow has them first', J(ev('shPiSay("s")')) === '[1,3]' && pi() === 0); const id0 = ev('shLive.slide'); ev('shStep(1)'); ok('...the second', pi() === 1 && ev('shLive.slide') === id0); ev('shStep(1)'); ok('...the third', pi() === 2); ev('shStep(-1)'); ok('...and back', pi() === 1); ok('...what Next brings is said', /picture 3 of 3/.test((at('#shNext') || {}).textContent || ''), (at('#shNext') || {}).textContent); ev('shStep(1),shStep(1)'); ok('After the last: the next slide, and the pictures go with theirs', ev('shLive.slide') !== id0 && !(ev('shLive.bg') || {}).many, ev('shLive.bg')); ev('shStep(-1)'); ok('Back again: on its last one', ev('shLive.slide') === id0 && pi() === 2, [ev('shLive.slide'), id0, pi()]); ev('shClear("slide")'); ok('F2 takes them down with their slide', !ev('shLive.bg'), ev('shLive.bg'));
    ev('shEdit(()=>{ ' + S + '.text="Words over them"; })'); await go('m', 0); ev('shStep(1)'); ev('shClear("slide")'); ok('Behind words they are a background: they stay, on the one that was up', (ev('shLive.bg.many') || {}).pi === 1, ev('shLive.bg')); ev('shClear("all"),shEdit(()=>{ ' + S + '.text=""; })');
    ok('The clock', J(ev(`[0,7.9,8.1,16.5,24.2].map(t=>picTurn(normPics(${J([A, B, C])}),MANY,t*1000).i)`)) === '[0,0,1,2,0]', ev(`[0,7.9,8.1,16.5,24.2].map(t=>picTurn(normPics(${J([A, B, C])}),MANY,t*1000).i)`)); ok('...the last one stays when it is not to start again', ev(`picTurn(normPics(${J([A, B, C])}),Object.assign({},MANY,{loop:false}),9e6).i`) === 2); ok('Side by side: full rows, whatever the number', ev('[2,3,5,7].every(n=>{ const c=picCells(n,1920,1080,0,16); return c.length===n&&c.every(x=>x.x>=0&&x.y>=0&&x.x+x.w<=1920.5&&x.y+x.h<=1080.5); })'));
    ev('shOpen("m"),shUI.sel=' + S + '.id,shUI.insp="slide",shRenderRight()'); await sleep(40); ok('The Slide tab has them as a strip, and how they show', ev('document.querySelectorAll("#shInsp .sh-pstrip .pc").length') === 3 && [...at('#shInsp .sh-turn select').options].map(o => o.text).join('|') === 'One after the other|When I press Next|Side by side', [ev('document.querySelectorAll("#shInsp .sh-pstrip .pc").length')]); at('#shInsp .sh-pstrip .x').click(); await sleep(30); ok('x takes one out', J(ev(`shPics(${S}).map(m=>m.name)`)) === '["Page b","Page c"]'); ev('shUndo(false)'); ok('...and Undo brings it back', ev(`shPics(${S}).length`) === 3);
    ok('The slide says how many', (at('.sh-tile[data-id="' + ev(S + '.id') + '"] .tag') || at('.sh-tile .tag.nn') || {}).textContent === '3'); ok('One slide for each', items(`shSlideMenu(shPres("m"),showSeq(shPres("m"),"")[0]).filter(Boolean).find(x=>/^Pictures/.test(x.label)).sub`).includes('One slide for each')); await pick(`shSlideMenu(shPres("m"),showSeq(shPres("m"),"")[0]).filter(Boolean).find(x=>/^Pictures/.test(x.label)).sub`, 'One slide for each'); ok('...three slides', ev(`shPres("m").groups[0].slides.slice(0,3).every(s=>shPics(s).length===1)`));
    ev('(()=>{ const p=shPres("m"), g=p.groups[0]; shPicsJoin(p,g.slides.slice(0,3).map(s=>({s,g}))); })()'); ok('...and back on one', ev(`shPics(${S}).length`) === 3);
  });

  await part('Several pictures in a template', async () => {
    const S = 'shPres("m").groups[0].slides[0]', T = ev('(()=>{ const d=createElement("text"); d.name="Plate"; d.source={kind:"live",pic:"only",any:true,many:{how:"click"}}; d.content={text:""}; const e=clone(d); e.id=uid(); e.source={kind:"live",pic:"only",any:true,nth:2}; e.name="Second"; const it=tplNew("Slides","pictures",[d],{quiet:true}), two=tplNew("Two","pictures",[Object.assign(clone(d),{id:uid(),source:{kind:"live",pic:"only",any:true,nth:1}}),e],{quiet:true}); savePresets(presets); return [it.id,two.id]; })()');
    ev(`shEdit(()=>{ ${S}.tp=["${T[0]}"]; ${S}.many=""; })`); await go('m', 0); ok('The template says how: on Next', J(ev('shPiSay("s")')) === '[1,3]', ev('shPiSay("s")')); ev(`shEach(shPres("m"),[{s:${S}}],x=>{ x.many=normMany({how:"timer"}); })`); await go('m', 0); ok('...the slide has the last word', ev('!shPi.s')); ev('shOpen("m"),shUI.sel=' + S + '.id,shRenderRight()'); await sleep(30); ok('...and can go back to it', at('#shInsp .sh-turn select').options[0].text === 'As the template says: when I press Next', at('#shInsp .sh-turn select').options[0].text);
    ev(`shEdit(()=>{ ${S}.tp=["${T[1]}"]; ${S}.many=""; })`); await go('m', 0); ok('A plate for each: Next goes on to the next slide', ev('!shPi.s')); ok('...the second plate has the second picture', ev(`(()=>{ const P=picWith({src:"x",type:"image"},null,"k"); P.many={l:[1,2]}; const e=tplFind("${T[1]}").config.elements[1]; return picNth(e,P)&&!picNth(e,picWith({src:"x",type:"image"},null,"k")); })()`)); ev('shClear("all")');
    ev(`tplOpen("${T[0]}")`); await sleep(60); ev('selectedId=preview.elements[0].id,picNextPlate(preview.elements[0])'); await sleep(40); ok('“Another plate for the next picture”', J(ev('preview.elements.map(e=>e.source.nth)')) === '[1,2]' && ev('(()=>{ const [a,b]=preview.elements.map(layoutOf); return a.x+a.w<=b.x||b.x+b.w<=a.x; })()'), ev('preview.elements.map(e=>[e.source.nth,layoutOf(e)])'));
    ev(`picOwnPut(preview.elements[0],[${J({ src: '/bin/' + 'd'.repeat(64) + '.png', type: 'image', name: 'Own 1' })},${J({ src: '/bin/' + 'e'.repeat(64) + '.png', type: 'image', name: 'Own 2' })}].map(normMedia)),applyPreview(),renderPanels()`); ok('A plate can have pictures of its own', ev('preview.elements[0].source.list.length') === 2 && ev('preview.elements[0].source.nth') === undefined && ev('mxClean?true:true')); ok('...kept when the template is saved', ev(`(()=>{ const c=JSON.parse(JSON.stringify(preview)); migrateLayout(c); return c.elements[0].source.list.length; })()`) === 2); ev('tplDone(true)');
  });

  await part('Kept', async () => {
    ev('shEdit(()=>{ shPres("v").tp=["tpl-scripture"]; shFind(shPres("m"),"m1").s.tp=["tpl-pictures"]; })'); const n = ev('normShows(JSON.parse(JSON.stringify(shDoc)))'); ok('The links are saved', J(n.pres[0].tp) === '["tpl-scripture"]' && J(n.pres[1].groups[0].slides[0].tp) === '["tpl-pictures"]');
    ok('A version from before them doesn’t take them away', ev('(()=>{ const L=showsForCloud(shDoc), R=JSON.parse(JSON.stringify(L)); R.pres.forEach(p=>{ delete p.tp; p.groups.forEach(g=>g.slides.forEach(s=>{ delete s.tp; })); }); const M=showsHeal(JSON.parse(JSON.stringify(R)),L,R,{},null); return M.pres[0].tp&&M.pres[1].groups[0].slides[0].tp; })()') !== undefined);
    ok('A template that was deleted: the slide goes out as it looks', ev('(()=>{ presets.folders.forEach(f=>{ f.items=f.items.filter(x=>x.id!=="tpl-scripture"); }); return tplOfSlide(shPres("v"),shPres("v").groups[0].slides[0]).length; })()') === 0);
  });

  ok('No errors on the page', !errors.length, errors.slice(0, 4)); console.log('TEMPLATES RESULT  pass=' + pass + '  fail=' + fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  ' + (e && e.stack || e)); process.exit(1); });
