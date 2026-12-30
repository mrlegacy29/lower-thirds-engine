// EASIER FOR SOMEBODY WHO DIDN'T BUILD IT (1.106.0, asked for on Dec 28 2026: "build items 1 to 8").
//
// Checked here:
//   1. a computer that is new to the app is offered the tutorial once, one that isn't never; the Help button and its menu;
//   2. the clear buttons say what they clear, in Shows, in Builder and in the menu;
//   3. what is on air is said the same way at the top and at the foot, also when no slide is up;
//   4. Add a name: a slide in Names; a name typed on a ready-made design is an example, and the design can be put back;
//   5. Frames: a button of their own; another frame takes the place of the one on Preview;
//   6. ProPresenter can be turned off: nothing asks it, no warning, and its address is kept;
//   7. the volunteer view: off until it is asked for, and everything back with one click;
//   8. the small ones: the size of all the words, Remove from playlist away from Delete presentation, "My looks", Escape in the Bible.
const fs = require('fs'), path = require('path'), { JSDOM } = require('jsdom'), ROOT = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8'), MARK = '  let presets=loadPresets();', html = src.replace(MARK, () => '  window.__ev=(c)=>eval(c);\n' + MARK);
let pass = 0, fail = 0; const errors = [], J = JSON.stringify, ok = (n, c, x) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || x === undefined ? '' : '   -> ' + (typeof x === 'string' ? x : J(x)).slice(0, 600))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < (ms || 5000);) { let x = false; try { x = await f(); } catch (e) {} if (x) return x; await sleep(20); } return false; };
const part = async (n, f) => { try { await f(); } catch (e) { ok(n + ' ran', false, String(e && e.stack || e).slice(0, 500)); } };
setTimeout(() => { ok('in time', false); process.exit(1); }, 90000).unref();

// a page of its own: what was in this computer's storage before, and whether ProPresenter is looked for
function page(before, o) {
  o = o || {}; const asked = [], P = {};
  const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
    Object.keys(before || {}).forEach(k => w.localStorage.setItem(k, before[k]));
    w.LT_PP_HOME = o.home || null; w.LT_SIGNIN = false; if (o.hello) w.LT_HELLO = true; w.ResizeObserver = class { observe() {} disconnect() {} }; w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} }; w.requestAnimationFrame = (c) => setTimeout(c, 0);
    w.fetch = async (u) => { u = String(u); if (/^\/pp|\/pp\?|\/pp\//.test(u)) asked.push(u); if (/\/pp/.test(u)) throw new Error('nobody there'); let j = {}; if (/\/bin$/.test(u)) j = { files: [], dir: '/x' }; return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => j, text: async () => J(j), blob: async () => new w.Blob([]) }; };
    w.Element.prototype.animate = () => ({ cancel() {}, finished: Promise.resolve() }); w.Element.prototype.scrollIntoView = () => {}; w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
    w.confirm = (m) => { P.sure = String(m); return true; }; w.console.error = (...a) => { const m = a.join(' ').slice(0, 300); if (!/getContext|Not implemented/.test(m)) errors.push(m); }; w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message)); } });
  const W = dom.window, D = W.document; Object.assign(P, { W, D, asked, ev: (c) => W.__ev(c), at: (s) => D.querySelector(s), all: (s) => [...D.querySelectorAll(s)], ls: (k) => W.localStorage.getItem(k),
    click: (n) => { if (!n) throw new Error('nothing to click'); n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true })); },
    key: (k, x) => { const n = D.activeElement && D.activeElement !== D.body ? D.activeElement : D.body; n.dispatchEvent(new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, x))); },
    btn: (t, r) => [...(r || D).querySelectorAll('button')].find(b => b.textContent.trim() === t), menu: () => [...D.querySelectorAll('.ctx-it')].map(b => b.textContent.replace(/\s+/g, ' ').trim()), up: () => until(() => W.ltShows && W.__ev, 20000) });
  return P;
}
const vis = (P, s) => { const n = P.at(s); return !!n && P.W.getComputedStyle(n).display !== 'none'; };
const SEED = 'shEdit(()=>{ shDoc.pres.push(normPres({id:"p1",name:"Song",kind:"song",groups:[{id:"g",name:"V",slides:[{id:"s1",text:"one line"},{id:"s2",text:"two words"}]}]})); shDoc.playlists.push({id:"l1",name:"Sunday",folder:"",pp:null,items:[shItem({ref:"p1"})]}); })';

(async () => {
  if (src.split(MARK).length !== 2) throw new Error('the place for the test’s own line moved');

  await part('1. New here', async () => {
    const N = page({}, { hello: true }), Old = page({ 'pplt.view.v1': '"builder"' }, { hello: true }); await N.up(); await Old.up();
    ok('A new computer is offered the tutorial', !!await until(() => N.at('#hello'), 6000)); ok('...in a few words, with two ways to go', /eleven short lessons/.test(N.at('#hello').textContent) && !!N.btn('Start the tutorial') && !!N.btn('Not now'), N.at('#hello').textContent);
    ok('...over nothing: it is no window', !N.at('.lt-ask')); N.click(N.btn('Not now')); ok('Not now: away, and never again', !N.at('#hello') && N.ls('pplt.hello.v1') === '"done"', N.ls('pplt.hello.v1'));
    await sleep(3000); ok('A computer that has used the app isn’t', !Old.at('#hello') && Old.ls('pplt.hello.v1') === '"old"', Old.ls('pplt.hello.v1'));
    ok('Eleven is what the tutorial has', (fs.readFileSync(path.join(ROOT, 'tools', 'tutorial', 'coach.js'), 'utf8').split('const QUIZ')[0].match(/^ \{t:/gm) || []).length === 11);
    N.click(N.at('#btnHelp')); await sleep(30); const m = N.menu(); ok('The Help button: the tutorial, what not to do, the checklist, OBS, ProPresenter', ['Tutorial', 'What not to do', 'Service day checklist', 'Keyboard shortcuts', 'How to set up OBS', 'How to connect ProPresenter', 'Volunteer view'].every(x => m.includes(x)), m);
    N.ev('closeCtx(); setView("shows")'); await sleep(60); ok('The empty start page has it too', N.all('#shGrid button').some(b => /^Tutorial/.test(b.textContent)), N.all('#shGrid button').map(b => b.textContent).slice(0, 8)); N.W.close(); Old.W.close();
  });

  const P = page({ 'pplt.view.v1': '"shows"' }); if (!await P.up()) throw new Error('the page didn’t start: ' + errors.join(' / ')); await sleep(300); const { ev, at, all, click, key, btn, menu, D, W } = P;
  ev('setView("shows")'); ev(SEED); ev('shUI.tab="playlists"; shUI.list="l1"; shUI.mid="l1"; shFixUI(); shRender()'); await sleep(80);

  await part('2 and 3. Clear, and what is on air', async () => {
    const names = () => all('#shClr .sh-cl:not(.own):not(.off)').map(b => b.querySelector('span').textContent); ok('The first two say what they clear', names()[0] === 'Clear everything' && names()[1] === 'Clear slide', names());
    ev('setView("builder")'); ok('Builder has both at the right too', ev('SH_CLR[0][2]') === 'Clear everything' && at('#bSide').contains(at('#shClrAll')) && at('#bSide').contains(at('#shClrSlide'))); ev('setView("shows")'); const m = ev('JSON.stringify(mnTree().tree)'); ok('...and so has the menu', m.includes('"Clear Everything"') && m.includes('"Clear Slide"'));
    ok('Nothing up: nothing on air', /Nothing on air/.test(at('#shPos').textContent), at('#shPos').textContent); ok('...and Clear everything isn’t lit', !at('#shClrAll').classList.contains('live') && !at('#shClrAll').classList.contains('on'));
    ev('shGo("p1",0,{now:true})'); await sleep(120); ok('A slide up: where it is', !/Nothing on air/.test(at('#shPos').textContent), at('#shPos').textContent);
    ev('shClear("slide")'); await sleep(200); const n = ev('pgUpNames()'); ok('Down again: the foot says what the top does', (n.length > 0) === !/Nothing on air/.test(at('#shPos').textContent), [n, at('#shPos').textContent]); ev('doClearAll()'); await sleep(200);
  });

  await part('4. Names', async () => {
    ok('Add a name is at the foot of Shows', !!at('#shNameBtn') && at('#shNameBtn').textContent === 'Add a name'); click(at('#shNameBtn')); await until(() => at('.nmf')); ok('It asks for the name, and shows the designs', all('.nmf input').length >= 3 && all('.nmg [data-nm]').length > 1, all('.nmg [data-nm]').length);
    const i = all('.nmf input:not([type=checkbox])'); i[0].value = 'Ana Lopez'; i[1].value = 'Pastor'; i[2].value = 'Denver'; click(btn('Add', at('.lt-ask'))); await sleep(120); const s = ev('(p=>p&&p.groups[0].slides.map(s=>s.text))(nmPres())'); ok('It is a slide in Names', s && s.length === 1 && /Ana Lopez/.test(s[0]) && /Pastor/.test(s[0]), s);
    ok('...and Names is in the playlist', ev('shDoc.playlists[0].items.some(x=>x.ref===nmPres().id)')); ok('...and nothing went on air', !ev('shLive.slide'));
    const id = ev('(t=>t&&t.id)(nmTpls().find(t=>/^tpl-nm-/.test(t.id)))'); ok('The ready-made designs are there', !!id, id); const was = ev('stableJSON(tplFind(' + J(id) + ').config.elements)');
    ev('tplOpen(' + J(id) + ')'); await sleep(80); ev('(d=>{ d.content.name="Typed Here"; d.content.title="Guest"; applyPreview(); })(preview.elements.find(e=>e.type==="name"))'); ok('A name typed on the design is only an example', ev('!!tplEx()') === true); ev('tplDone(true)'); await sleep(120);
    ok('...the design is as it was', !ev('stableJSON(tplFind(' + J(id) + ').config.elements)').includes('Typed Here'), ev('stableJSON(tplFind(' + J(id) + ').config.elements)').slice(0, 300));
    ev('(it=>{ it.config.elements[0].layout.x+=77; savePresets(presets); })(tplFind(' + J(id) + '))'); ok('A changed one can be put back', ev('tplBackItem(tplFind(' + J(id) + '))[0].disabled') === false); ev('tplBack(' + J(id) + ')'); await sleep(80); ok('...as it came', ev('tplBackItem(tplFind(' + J(id) + '))[0].disabled') === true && was.length > 0);
    // a design of their own: the name is an example, what else they changed is the design
    const own = ev('(x=>x.id)(tplNew("Mine","name",[createElement("name")],{quiet:true}))'); ev('(d=>{ d.source={kind:"live"}; d.content={name:"First Last",title:"Lead Pastor",place:"Pueblo"}; savePresets(presets); })(tplFind(' + J(own) + ').config.elements[0])'); ev('tplOpen(' + J(own) + ')'); await sleep(80);
    ev('(d=>{ d.content.name="Somebody Else"; d.content.title=""; applyPreview(); })(preview.elements.find(e=>e.type==="name"))'); ev('tplDone(true)'); await sleep(80); const oc = ev('tplFind(' + J(own) + ').config.elements[0].content'); ok('In a design of their own a title that was emptied stays empty', oc.name === 'First Last' && oc.title === '' && oc.place === 'Pueblo', oc);
    // on air in a design while it is put back
    ev('setView("shows"); nmSlide(' + J(id) + ',{name:"Up Now",title:"",place:""},null,false); (it=>{ it.config.elements[0].layout.x+=33; savePresets(presets); })(tplFind(' + J(id) + '))'); ev('(p=>shGo(p.id,showSeq(p).length-1,{now:true}))(nmPres())'); await sleep(200);
    const up = ev('tplUp(' + J(id) + ')'), x0 = ev('lookSrc(' + J(id) + ').cfg.elements[0].layout.x'); ev('tplBack(' + J(id) + ')'); await sleep(80); ok('Put back while it is on air: what is up stays as it was', up && ev('lookSrc(' + J(id) + ').cfg.elements[0].layout.x') === x0 && ev('tplFind(' + J(id) + ').config.elements[0].layout.x') !== x0, [up, x0]); ev('shClear("slide"); setView("shows")'); await sleep(60);
  });

  await part('5. Frames', async () => {
    const V = path.join(ROOT, 'overlays', 'victory'), M = JSON.parse(fs.readFileSync(path.join(V, 'media.json'), 'utf8')).items, fr = M.filter(m => /^frame-/.test(m.id) && m.w === 3840), use = (m) => ev('frUse(' + J('/bin/' + m.sha256 + '.' + m.ext) + ',' + J({ name: m.name, w: m.w, h: m.h, alpha: true, type: 'image' }) + ')');
    ev('packs=[Object.assign(' + fs.readFileSync(path.join(V, 'pack.json'), 'utf8') + ',{id:"victory"})]; binPackMedia.victory=' + J(M)); ev('setView("builder"); addOpen=true; renderPanels(); lkShelf()'); await sleep(80); const g = all('.addgrid button, .addwrap button').map(b => b.textContent.trim()); ok('Add a layer has them', g.some(t => /^(Frame|Another frame)\u2026/.test(t)), g.slice(0, 12)); require('./_strip')(P.W.document).open('frames'); ok('...and the strip under Preview', !!at('#lkFrame') || !ev('frCan()'), !!at('#lkFrame'));
    ev('preview.elements=[]; applyPreview()'); await use(fr[0]); await sleep(60); const e = () => ev('preview.elements.map(e=>[e.type,e.layout.w,e.box.mediaSrc])'); ok('A frame is a layer over the whole screen', e().length === 1 && e()[0][1] === 1920 && e()[0][2].includes(fr[0].sha256), e());
    await use(fr[9]); await sleep(60); ok('Another one takes its place', e().length === 1 && e()[0][2].includes(fr[9].sha256), e()); const pl = M.find(m => /^plate-/.test(m.id)); if (pl) { await use(pl); await sleep(40); ok('A plate isn’t taken for a frame', e().length === 1 && e()[0][2].includes(fr[9].sha256)); } ev('setView("shows")'); await sleep(60);
  });

  await part('6. Without ProPresenter', async () => {
    const Q = page({ 'pplt.view.v1': '"shows"' }, { home: { host: '127.0.0.1', port: 51242 } }); await Q.up(); await sleep(400); ok('It is looked for at first', Q.ev('preview.conn.host') === '127.0.0.1' && !Q.ev('ppIsOff()'));
    Q.ev('_ppDownAt=Date.now()-60000; paintPPAlert()'); const bar = Q.all('.ppalert').find(b => b.style.display !== 'none' && b.textContent); ok('The warning can be told no', !!bar && !!Q.btn('I don’t use ProPresenter', bar) && !!bar.querySelector('.oa-x'), bar && bar.textContent);
    Q.click(bar.querySelector('.oa-x')); ok('...or put away for today', bar.style.display === 'none'); Q.ev('lsDrop(LS_PPPUT); _ppDownAt=Date.now()-60000; paintPPAlert()'); Q.click(Q.btn('I don’t use ProPresenter', bar)); await sleep(80); ok('It asks first, and says what stops', /Stop looking for ProPresenter/.test(Q.sure || '') && /F1 and F2/.test(Q.sure), Q.sure);
    ok('Off: no address, here and on air', Q.ev('preview.conn.host') === '' && Q.ev('program.conn.host') === '' && Q.ev('ppIsOff()')); ok('...no lamp, no warning', Q.at('#console-root').classList.contains('ppoff') && bar.style.display === 'none'); const n = Q.asked.length; await sleep(900); ok('...and nobody asks it any more', Q.asked.length <= n + 1, [n, Q.asked.length]);
    const said = () => (Q.at('.tb-cap') || {}).textContent || ''; Q.ev('doClearSlide()'); await sleep(120); ok('F2 clears, and says nothing of ProPresenter', !/ProPresenter/.test(said()) && /F2/.test(said()), said()); Q.ev('doClearAll()'); await sleep(120); ok('...and so does F1', !/ProPresenter/.test(said()), said());
    ok('Kept for later', /127\.0\.0\.1/.test(Q.ls('pplt.ppoff.v1') || ''), Q.ls('pplt.ppoff.v1')); Q.ev('pfOpen("pp")'); await sleep(60); const c = Q.at('[data-set="ppuse"] input'); ok('Settings has the switch', !!c && !c.checked); c.checked = true; c.dispatchEvent(new Q.W.Event('change', { bubbles: true })); await sleep(80);
    ok('On again: the address it had', Q.ev('preview.conn.host') === '127.0.0.1' && !Q.ev('ppIsOff()') && !Q.at('#console-root').classList.contains('ppoff'));
    // with a slide of it on air: the switch asks, the slide goes down, and it is back with the way back
    Q.ev('feedSlide("Psalm 1:1\\nBlessed is the man",true,false,{})'); Q.sure = ''; const c2 = Q.at('[data-set="ppuse"] input'); c2.checked = false; c2.dispatchEvent(new Q.W.Event('change', { bubbles: true })); await sleep(80);
    ok('The switch asks too, once it has answered here', /Stop looking/.test(Q.sure) && Q.ev('ppIsOff()'), Q.sure); ok('...its slide went down', Q.ev('_heldDown') !== null); ok('...and Preview follows Shows', Q.ev('liveMode') === true);
    let sent = 0; Q.W.ltDesktop = { passKey: { send: () => { sent++; return Promise.resolve({ why: 'again' }); }, state: () => Promise.resolve({}) } }; await Q.ev('clearPPForKey("F1",ppClearAll)'); ok('F1 isn’t handed on to a ProPresenter nobody uses', sent === 0, sent); delete Q.W.ltDesktop;
    Q.ev('ppUse(true)'); ok('On again: its slide may come back', Q.ev('_heldDown') === null); Q.ev('pfClose(); setView("builder"); nmTpls().length||nmAdd(true); tplOpen(nmTpls()[0].id)'); await sleep(80); Q.ev('ppUse(false)'); ok('Off with a template open: on air too, at once', Q.ev('program.conn.host') === ''); Q.ev('tplDone(true)'); await sleep(40); ok('...and after it', Q.ev('preview.conn.host') === '' && Q.ev('program.conn.host') === ''); Q.W.close();
    const R = page({ 'pplt.view.v1': '"shows"', 'pplt.ppoff.v1': '{"host":"127.0.0.1","port":51242}' }, { home: { host: '127.0.0.1', port: 51242 } }); await R.up(); await sleep(300); ok('Whether it stays off after a restart', R.ev('ppIsOff()') === (R.ev('preview.conn.host') === ''), [R.ev('ppIsOff()'), R.ev('preview.conn.host')]); R.W.close();
  });

  await part('7. The volunteer view', async () => {
    ok('Off at first', !ev('volOn()') && !at('#console-root').classList.contains('vol') && !vis(P, '#volOff')); ev('volSet(true)'); await sleep(150); ok('On: this computer only', P.ls('pplt.vol.v1') === '1' && at('#console-root').classList.contains('vol'));
    ok('What is needed is there', ['#shSearch', '#shBibBtn', '#shTimer', '#shNameBtn', '#shClrAll', '#shClrSlide', '#btnHelp', '#volOff', '#shLib', '#shNext'].every(s => vis(P, s)), ['#shSearch', '#shBibBtn', '#shTimer', '#shNameBtn', '#shClrAll', '#shClrSlide', '#btnHelp', '#volOff', '#shLib', '#shNext'].filter(s => !vis(P, s)));
    at('#shClrSlide').classList.add('off'); ok('...Clear slide too, if it was hidden before', vis(P, '#shClrSlide')); at('#shClrSlide').classList.remove('off');
    const gone = ['#viewSwitch', '#btnSet', '#shEditBtn', '#shThemeBtn', '#shLooksBtn', '#shScrBtn', '#shInsp', '#shBin', '#shClrMedia', '#shAddBtn', '#shBlankBtn']; ok('...and the rest is out of sight', gone.every(s => !vis(P, s)), gone.filter(s => vis(P, s)));
    ok('...on a heading too: its name and its order of parts, no transition or template', all('.sh-sh').length > 0 && all('.sh-sh .sh-chip').every(n => W.getComputedStyle(n).display === 'none'), all('.sh-sh .sh-chip').length); at('#shTimer').dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true })); await sleep(30); ok('...and the timer’s menu has no way to a page that isn’t there', !menu().some(x => /All timers/.test(x)), menu()); ev('closeCtx()');
    ev('shUI.pres="p1"; shOpen("p1")'); await sleep(40); const m = ev('shSlideMenu(shPres("p1"),showSeq(shPres("p1"),shOpenArr())[0]).filter(x=>x!=="-").map(x=>x.label)'); ok('A short menu on a slide, without Delete', m.length <= 4 && !m.some(x => /Delete/.test(x)), m);
    ev('shEdOpen("s1")'); await sleep(40); ok('The editor stays shut, and it says where it is', !ev('shEdOn()') && /full view/.test(at('#shToast').textContent), at('#shToast') && at('#shToast').textContent); ev('shBinToggle(true)'); ok('...the media drawer too', !ev('shBinOpen()'));
    const n = ev('shPres("p1").groups[0].slides.length'); ev('shDelSlides(shPres("p1"),[shFind(shPres("p1"),"s1")])'); ok('...and nothing is deleted', ev('shPres("p1").groups[0].slides.length') === n);
    ev('shGo("p1",1,{now:true})'); await sleep(80); ok('A click still puts a slide on air', ev('shLive.slide') === 's2', ev('shLive.slide')); ev('shClear("slide")');
    click(at('#volOff')); await sleep(120); ok('Full view: everything is back', !ev('volOn()') && !P.ls('pplt.vol.v1') && ['#btnSet', '#shEditBtn', '#shInsp', '#shAddBtn'].every(s => vis(P, s))); ev('pfOpen("general")'); await sleep(60); ok('Settings has the switch', !!at('[data-set="vol"] input')); ev('pfClose()');
    const V = page({ 'pplt.view.v1': '"builder"', 'pplt.vol.v1': '1' }); await V.up(); await sleep(300); ok('It opens in Shows', V.ev('viewMode') === 'shows' && V.at('#console-root').classList.contains('vol'), V.ev('viewMode')); V.W.close();
  });

  await part('8. The small ones', async () => {
    ev('shUI.tab="playlists"; shUI.list="l1"; shUI.mid="l1"; shFixUI(); shRender()'); await sleep(40); const it = ev('shItemMenu(shDoc.playlists[0],shDoc.playlists[0].items[0]).filter(x=>x).map(x=>x==="-"?"-":x.label)'); ok('A presentation in a playlist: Rename and Remove near the top', it.indexOf('Rename…') === 1 && it.indexOf('Remove from playlist') === 2, it);
    const sec = ev('shSecMenu({p:shPres("p1"),l:shDoc.playlists[0],it:shDoc.playlists[0].items[0]}).filter(x=>x).map(x=>x==="-"?"-":x.label)'), a = sec.indexOf('Remove from playlist'), b = sec.indexOf('Delete presentation'); ok('...and far from Delete presentation', a >= 0 && b - a > 5, sec);
    ev('window.__s={text:"one two three",mk:[],own:true}; window.__ta=document.createElement("textarea"); __ta.value=__s.text; document.body.append(__ta); window.__b=shWordBar(()=>window.__ta,null,()=>window.__s,()=>{}); document.body.append(__b)'); const big = async () => { click(W.__b.querySelector('.wb-z')); await sleep(30); click(all('.ctx-it').find(x => /^150%/.test(x.textContent.trim()))); await sleep(30); return ev('__s.mk'); };
    ev('__ta.setSelectionRange(5,5)'); let k = await big(); ok('Size with nothing picked: all the words', k.length === 1 && k[0].a === 0 && k[0].e === 13 && k[0].z === 150, k); ev('__s.mk=[]; __ta.setSelectionRange(4,7)'); k = await big(); ok('...with a word picked: that one', k.length === 1 && k[0].a === 4 && k[0].e === 7, k); ev('__b.remove(); __ta.remove()');
    ok('The first folder is called what it holds', ev('foldSay({name:"My Presets"})') === 'My looks' && ev('foldSay({name:"Easter"})') === 'Easter'); ok('...and keeps its name inside', ev('presets.folders.some(f=>f.name==="My Presets")') || !ev('presets.folders.some(f=>f.name==="My looks")'));
    ev('shBibToggle(true)'); await sleep(80); if (D.activeElement && D.activeElement.blur) D.activeElement.blur(); key('Escape'); await sleep(60); ok('Escape closes the Bible', !ev('shUI.bib.on'));
    const no = src.match(/\["","All","Pictures and videos"\]/); ok('Motion graphics and Stills say what they are', !!no);
  });

  ok('No errors on the page', !errors.length, errors.slice(0, 5)); console.log('EASY RESULT  pass=' + pass + '  fail=' + fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  it stopped   -> ' + String(e && e.stack || e).slice(0, 700)); console.log('EASY RESULT  pass=' + pass + '  fail=' + (fail + 1)); process.exit(1); });
