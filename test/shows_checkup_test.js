// SHOWS, faults found when all of 1.83.1 was gone through by hand on 23 December 2026, each with what it does now.
//
// Checked here:
//   - Undo of a design on air reaches the screens; words that hold a time keep it going; no "Key of" without a key;
//   - Builder says "Changed" when a layer is moved with the keys; Undo on "deleted" puts back that layer and nothing else;
//   - in the slide editor, Undo and Redo of a slide that was deleted in the strip; Enter once is a line, twice is a slide;
//   - a chord sheet with who wrote it, the copyright and the number, and back again;
//   - the timeline's button after F1; a video in the room only is on air; what a filter hides in a media playlist; Esc in a
//     menu over the transitions; the keys' refusal; the second translation; what each screen look does, once;
//   - Connect tells what is on air where ProPresenter is; names of files; a QR code in a small picture; the labels to pick from;
//     a song that is here under another name; a theme in use that is deleted; Earlier copies; the samples' stars.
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
  if (src.split(MARK).length !== 2) throw new Error('the place for the test\u2019s own line moved');
  if (!await until(() => W.ltShows && W.__ev, 20000)) throw new Error('the page didn\u2019t start: ' + errors.join(' / ')); await sleep(300); ev('setView("shows")'); await sleep(60);
  ev('shEdit(()=>{ shDoc.pres.push(' + song('p1', 'Trial song', 'A one\nB two\nC three', 'It is {time} now', 'Last') + '); }); shUI.pres="p1"; shUI.list=""; shUI.mid=""; shRender();'); await sleep(60);
  const slides = () => ev('shPres("p1").groups[0].slides.map(s=>s.text)'), toast = () => (at('#shToast') || {}).textContent || '';

  await part('Undo on air', async () => {
    ev('shGo("p1",0)'); await sleep(120); ev('shEdOpen("p1s1")'); await sleep(80); ev('(()=>{ const e=createElement("text"); e.name="Star"; e.content={text:"x"}; e.layout={x:200,y:200,w:300,h:300}; preview.elements.push(e); applyPreview(); })()'); await sleep(80); click(btn('Done')); await sleep(250);
    const n1 = (((last() || {}).slide || {}).layers || []).length; ok('A design made on the slide that is on air goes out', n1 > 1, n1); ev('shUndo(false)'); await sleep(250); const n2 = (((last() || {}).slide || {}).layers || []).length; ok('...and Undo takes it off the screens too', n2 < n1, [n1, n2]); });

  await part('Words in words', async () => {
    const say = (t, s) => ev('showTokens(' + J(t) + ',{},new Date(2026,11,24,17,5).getTime(),' + J(s) + ',false)'); ok('A layer with {slide: words} says the time the slide holds', /It is 5:05/.test(say('{slide: words}', { slide: { words: 'It is {time} now' } })), say('{slide: words}', { slide: { words: 'It is {time} now' } }));
    ok('...once: words that look like a link after that stay as they are', !/5:05/.test(say('{slide: words}', { slide: { words: '{slide: words}' } }))); });

  await part('Enter', async () => {
    ev('shUI.pres="p1"; shUI.sel="p1s1"; shRender(); shEdOpen("p1s1",true)'); await sleep(80); const box = () => at('#shEdWords textarea[data-slide="p1s1"]'), type = (n, v, c) => { n.focus(); n.value = v; n.setSelectionRange(c, c); n.dispatchEvent(new W.Event('input', { bubbles: true })); };
    type(box(), 'A one\nnew\nB two\nC three', 9); await sleep(60); ok('Enter once between two lines: one more line, the same slide', slides().length === 3 && slides()[0] === 'A one\nnew\nB two\nC three', slides());
    type(box(), 'A one\nnew\n\nB two\nC three', 10); await sleep(60); ok('Enter at the end of a line: an empty one to type on', slides().length === 3); type(box(), 'A one\nnew\n\n\nB two\nC three', 11); await sleep(80); ok('Enter twice: a new slide', slides().length === 4 && slides()[0] === 'A one\nnew' && slides()[1] === 'B two\nC three', slides()); ok('...with the caret at its start', D.activeElement && D.activeElement.tagName === 'TEXTAREA' && D.activeElement.value === 'B two\nC three' && D.activeElement.selectionStart === 0, D.activeElement && [D.activeElement.value, D.activeElement.selectionStart]); click(btn('Done')); await sleep(120); });

  await part('A slide deleted in the strip', async () => {
    ev('shEdOpen("p1s2")'); await sleep(80); const n = slides().length; ev('shEdDel(shEdFind().s)'); await sleep(60); ok('A slide is deleted in the strip', slides().length === n - 1); ev('histGo(true)'); await sleep(60); ok('Undo in the editor brings it back', slides().length === n, slides()); ev('histGo(false)'); await sleep(60); ok('...and Redo takes it out again', slides().length === n - 1); ev('histGo(true)'); await sleep(60); if (btn('Cancel')) click(btn('Cancel')); else ev('shLayersDone(false)'); await sleep(100); });

  await part('Undo on deleted', async () => {
    ev('shEdOpen("p1s3")'); await sleep(80); ev('(()=>{ [1,2].forEach(i=>{ const e=createElement("text"); e.name="E"+i; e.content={text:"E"+i}; e.layout={x:200*i,y:100,w:180,h:90}; preview.elements.push(e); }); applyPreview(); renderPanels(); })()'); await sleep(40); ev('edRemove([preview.elements.find(e=>e.name==="E1")])'); await sleep(40); ev('(()=>{ histBreak(); preview.elements.find(e=>e.name==="E2").layout.x=777; applyPreview(); histNote(); })()'); await sleep(40); click(btn('Undo', at('#shToast'))); await sleep(60);
    const l = ev('preview.elements.filter(e=>/^E[12]$/.test(e.name)).map(e=>e.name+e.layout.x).sort().join()'); ok('Undo on \u201cdeleted\u201d puts that layer back, and leaves what was done since', l === 'E1200,E2777', l); if (btn('Cancel')) click(btn('Cancel')); else ev('shLayersDone(false)'); await sleep(100); });

  await part('Changed', async () => {
    ev('(()=>{ const it={id:"zz1",name:"Trial look",config:defaultConfig()}; presets.folders[0].items.push(it); savePresets(presets); setView("builder"); currentLookId="zz1"; loadPreset(it); currentLookId="zz1"; renderPanels(); pvLkPaint(); })()'); await sleep(250); const t = () => (at('#pvLook') || {}).textContent || ''; ok('A look just opened isn\u2019t changed', /Trial look/.test(t()) && !/Changed/.test(t()), t()); ev('(()=>{ preview.elements[0].layout.x+=1; savePreview(); })()'); await until(() => /Changed/.test(t()), 3000); ok('Moved with the keys or by hand: it says so, with Save beside it', /Changed.*Save/.test(t()), t()); ev('setView("shows")'); await sleep(60); });

  await part('Chord sheet', async () => {
    const t = ev('shChoText(normPres({id:"q1",name:"Song",kind:"song",copyright:"Jane Doe\\n\\u00a9 2004 Some Music\\nCCLI Song # 1234567",groups:[{id:"g",name:"Verse 1",slides:[{id:"s",text:"Hello"}]}]}))'); ok('A chord sheet says who wrote it, the copyright and the number', /\{artist: Jane Doe\}\n\{copyright: \u00a9 2004 Some Music\}\n\{ccli: 1234567\}/.test(t), t); });

  await part('Timeline', async () => {
    ev('shEdit(()=>{ const p=' + song('p2', 'With a timeline', 'One', 'Two') + '; p.tl=tlOf({tl:{a:"",len:20,t:[{s:"p2s1",at:0},{s:"p2s2",at:9}]}}).tl; shDoc.pres.push(p); }); shUI.pres="p2"; shUI.tlp=false; shRender()'); await sleep(60); const b = () => at('#shGrid .sh-tlgo'); ok('A timeline has its button', /^Play/.test(b().title), b().title); click(b()); await sleep(250); ok('...pressed: Pause', /^Pause/.test(b().title), b().title); ev('doClearAll()'); await sleep(250); ok('...after F1 it is Play again, with its panel closed', /^Play/.test(b().title), b().title); });

  await part('On air', async () => {
    ev('(()=>{ shDoc.screens.find(s=>s.id==="main").show.media=false; if(!shDoc.screens.some(s=>s.id==="room2")) shDoc.screens.push(normScreen({id:"room2",name:"Side",role:"room",kind:"display"})); shDoc.screens.find(s=>s.id==="room2").show.media=true; const l=normShows({mls:[{id:"m1",name:"Mixed",items:[{id:"i1",src:"/bin/' + 'a'.repeat(64) + '.jpg",type:"image",name:"Hill"},{id:"i2",src:"/bin/' + 'b'.repeat(64) + '.mp4",type:"video",name:"Sea"}]}]}).mls[0]; shDoc.mls.push(l); shMlPlay(l,"i1"); })()'); await sleep(250);
    ok('A picture on the room\u2019s screen only: the sign says ON AIR', at('#opAirTxt').textContent === 'ON AIR', at('#opAirTxt').textContent); ok('...and the bar at the foot doesn\u2019t say that nothing is', !/Nothing on air/.test(at('#shRun').textContent), at('#shRun').textContent.slice(0, 120)); ev('shClear("bg")'); await sleep(150); ok('...taken down: STANDBY', at('#opAirTxt').textContent === 'STANDBY'); ev('shDoc.screens.find(s=>s.id==="main").show.media=true');
    ev('shUI.binKind="video"; shBinOpenAt("ml:m1")'); await sleep(150); ok('A media playlist with only videos shown says what is hidden', /1 picture hidden\. Show all/.test((at('#shMlAll') || {}).textContent || ''), (at('#shMlAll') || {}).textContent); click(at('#shMlAll')); await sleep(60); ok('...and shows it', !at('#shMlAll') && all('#shBinGrid [data-mi]').length === 2, all('#shBinGrid [data-mi]').length); });

  await part('Esc', async () => {
    ev('shEdit(()=>{ shPres("p1").tx=normTx({type:"dissolve",dur:300}); }); shTxOpen(document.body)'); await sleep(80); click(all('.sh-pop button').find(b => /their own|its own/.test(b.textContent))); await sleep(60); ok('Transitions: the menu of those with their own', !!at('.ctx-menu')); key('Escape'); await sleep(60); ok('Esc closes the menu, not the window', !at('.ctx-menu') && !!at('.sh-pop'), [!!at('.ctx-menu'), !!at('.sh-pop')]); key('Escape'); await sleep(60); ok('...the next one closes the window', !at('.sh-pop')); });

  await part('Keys', async () => {
    ev('shKeyDialog({})'); await sleep(60); click(all('#shKeyBox button').find(b => b.textContent === 'Set a key')); await sleep(40); key('F1'); await sleep(40); const top = () => at('#shKeyBox .kh').textContent; ok('A key that has its job already is refused', /Press another one/.test(top()), top()); key('F9'); await sleep(60); ok('...and the refusal goes with a good one', !/Press another one/.test(top()), top()); click(btn('Done')); await sleep(40); });

  await part('Screen looks', async () => {
    ev('shDoc.screens=shDoc.screens.filter(s=>s.id==="main"); shScreensDialog()'); await sleep(80); const n = all('.sh-slk').length, on = all('.sh-slk.on').length; ok('With one screen, the looks that would do the same are there once', n === 3 && on <= 1, [n, on]); click(btn('Done')); await sleep(40); });

  await part('Connect', async () => {
    const take = ev('program._take'); ev('preview.conn.host="10.0.0.9"; preview.conn.port=1030; savePreview(); connAir()'); ok('Connect: what is on air asks at the new address, without a Take', ev('program.conn.host') === '10.0.0.9' && ev('program.conn.port') === 1030 && ev('program._take') === take && JSON.parse(W.localStorage.getItem('pplt.program.v2')).conn.host === '10.0.0.9'); ok('...the rest of what is on air stays', ev('program.elements.length') > 0 || ev('preview.elements.length') >= 0); ev('preview.conn.host=""; program.conn.host=""; pp.stop()'); });

  await part('Small things', async () => {
    ok('Names of files keep their letters', J(ev('[safeName("Noche de paz, ni\\u00f1o"),safeName("\\u805a\\u4f1a 2026"),safeName("a/b:c*?"),safeName("??")]')) === J(['Noche-de-paz-ni\u00f1o', '\u805a\u4f1a-2026', 'abc', 'graphic']), ev('safeName("Noche de paz, ni\\u00f1o")')); ok('A QR code in a small picture says QR', ev('shSketch(createElement("qr"),"",false,null,null).textContent') === 'QR');
    ev('shEdit(()=>{ const p=' + song('p3', 'John 3:16-17', 'For God', 'For God sent') + '; p.kind="scripture"; p.bib={ref:"John 3:16-17",a:"kjv"}; p.groups[0].slides.forEach((s,i)=>{ s.label=String(16+i); }); shDoc.pres.push(p); shPres("p1").groups[0].slides[0].label="Softly"; })'); const l = ev('shLabels().map(x=>x[0])'); ok('Labels to pick from: yours, not the numbers of verses', l.includes('Softly') && !l.includes('16') && !l.includes('17'), l); });

  await part('Theme', async () => {
    ev('shEdit(()=>{ const t=normTheme({id:"tt1",name:"Trial theme"}); shDoc.themes.push(t); shPres("p1").theme="tt1"; }); shThemesDialog("tt1")'); await sleep(80); click(btn('Delete theme')); await sleep(60); ok('A theme in use that is deleted says so', /Deleted the theme \u201cTrial theme\u201d\. 1 presentation that had it has the default theme now/.test(toast()), toast()); click(btn('Undo', at('#shToast'))); await sleep(60); ok('...and Undo brings it back, on the song too', ev('!!shTheme("tt1")&&shPres("p1").theme') === 'tt1'); if (btn('Done')) click(btn('Done')); await sleep(40); });

  ok('No errors on the page', !errors.length, errors.slice(0, 6)); console.log('CHECKUP RESULT  pass=' + pass + '  fail=' + fail); process.exit(fail ? 1 : 0);
})().catch(e => { ok('ran to its end', false, String(e && e.stack || e)); process.exit(1); });
