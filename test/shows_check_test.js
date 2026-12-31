// CHECK BEFORE THE SERVICE, and what else came with 1.84.0.
//
// Checked here:
//   - the window opens from the toolbar, the File menu and Builder; it names a line that leads nowhere, a placeholder, a file
//     that isn't here (by its own name), a macro that is gone and a black screen, and its buttons see to them;
//   - "Not today" leaves a connection out until tomorrow; Esc closes it and nothing goes on looking;
//   - Builder with nothing in it: "Nothing showing", TAKEN, and other words before an empty Preview overwrites a look;
//   - Builder's videos rest while Shows is open, go on where they would have been, and one that starts meanwhile rests too;
//   - they rest too while somebody works in another program that shows our scrolling lyrics;
//   - a transition in pieces takes each piece's own part of a video, on whole pixels;
//   - what pulses does so in steps; the number at Screens; names of clear buttons; the verse box.
const fs = require('fs'), path = require('path'), { JSDOM } = require('jsdom'), ROOT = path.join(__dirname, '..');
// a line of the page's own, so what is inside can be asked here: only in this test's copy
const src = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8'), MARK = '  let presets=loadPresets();', html = src.replace(MARK, () => '  window.__ev=(c)=>eval(c);\n' + MARK);
let pass = 0, fail = 0; const errors = [], J = JSON.stringify, ok = (n, c, x) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || x === undefined ? '' : '   -> ' + (typeof x === 'string' ? x : J(x)).slice(0, 600))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < (ms || 5000);) { let x = false; try { x = await f(); } catch (e) {} if (x) return x; await sleep(20); } return false; };
const posts = [], progs = [];
const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
  w.LT_PP_HOME = null; w.LT_SIGNIN = false; w.ResizeObserver = class { observe() {} disconnect() {} }; w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} }; w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = (m) => errors.push('alert: ' + m);
  w.fetch = async (u, q) => { u = String(u); let j = {}; if (/\/bin$/.test(u)) j = { files: [], dir: '/x' }; if (/\/show$/.test(u) && q && q.method === 'POST') posts.push(JSON.parse(q.body)); if (/\/publish/.test(u) && q && q.body) { try { progs.push(JSON.parse(q.body)); } catch (e) {} } return { ok: true, status: 200, headers: { get: () => null }, json: async () => j, text: async () => J(j) }; };
  w.Element.prototype.animate = () => ({ cancel() {}, finished: Promise.resolve() }); w.Element.prototype.scrollIntoView = () => {}; Object.defineProperty(w.HTMLMediaElement.prototype, 'paused', { get() { return !this._on; } }); w.HTMLMediaElement.prototype.play = function () { this._on = true; this.dispatchEvent(new w.Event('play')); return Promise.resolve(); }; w.HTMLMediaElement.prototype.pause = function () { this._on = false; }; w.HTMLMediaElement.prototype.load = () => {};
  w.console.error = (...a) => { const m = a.join(' ').slice(0, 300); if (!/getContext/.test(m)) errors.push(m); }; w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message)); } });
const W = dom.window, D = W.document, ev = (c) => W.__ev(c), at = (s) => D.querySelector(s), all = (s) => [...D.querySelectorAll(s)], click = (n) => { if (!n) throw new Error('nothing to click'); n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true })); }, btn = (t, r) => [...(r || D).querySelectorAll('button')].filter(b => b.textContent.trim() === t).pop(), last = () => posts[posts.length - 1];
const key = (k, o) => { const n = D.activeElement && D.activeElement !== D.body ? D.activeElement : D.body; n.dispatchEvent(new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o))); };
const part = async (n, f) => { try { await f(); } catch (e) { ok(n + ' ran', false, String(e && e.stack || e).slice(0, 500)); } };
const song = (id, name, ...t) => 'normPres({id:"' + id + '",name:' + J(name) + ',kind:"song",groups:[{id:"' + id + 'g",name:"Verse 1",color:"#3478F6",slides:' + J(t.map((x, i) => ({ id: id + 's' + (i + 1), text: x }))) + '}]})';
setTimeout(() => { ok('in time', false); process.exit(1); }, 90000).unref();

(async () => {
  if (src.split(MARK).length !== 2) throw new Error('the place for the test\u2019s own line moved');
  if (!await until(() => W.ltShows && W.__ev, 20000)) throw new Error('the page didn\u2019t start: ' + errors.join(' / ')); await sleep(300); ev('setView("shows")'); await sleep(60);
  ev('shEdit(()=>{ shDoc.pres.push(' + song('p1', 'Trial song', 'One', 'Two') + ',' + song('p2', 'Second', 'Three') + ',' + song('p3', 'Bare') + '); shDoc.playlists.push({id:"l1",name:"Christmas Eve",items:[{id:"i1",kind:"pres",ref:"p1"},{id:"i2",kind:"pres",ref:"p2"}]}); }); shShowList(shDoc.playlists.find(l=>l.id==="l1"))'); await sleep(80);
  const row = (id) => all('#shCk [data-ck]').find(n => n.dataset.ck === id), like = (re) => all('#shCk [data-ck]').find(n => re.test(n.textContent)), num = () => +((at('#shCkSay i') || {}).textContent || 0), open = async () => { ev('shCheck()'); await until(() => at('#shCkAgain') && !at('#shCkAgain').disabled); }, shut = async () => { click(btn('Done')); await sleep(30); };

  await part('Opening', async () => {
    ok('Check is in the toolbar of Shows', !!at('#shCkBtn')); click(at('#shCkBtn')); await until(() => at('#shCk')); ok('...and opens the window', !!at('#shCk') && /Check before the service/.test(at('.lt-ask').textContent)); await until(() => !at('#shCkAgain').disabled);
    ok('It says when it looked, and that it goes on', /^Looked at .*It keeps looking/.test(at('#shCkAt').textContent), at('#shCkAt').textContent); click(at('#shCkBtn')); await sleep(30); ok('A second press opens no second window', all('#shCk').length === 1);
    key('Escape'); await sleep(40); ok('Esc closes it, and nothing goes on looking', !at('#shCk') && ev('ck') === null); ok('It is a line in the File menu', /file\.check/.test(src) && ev('JSON.stringify(mnTree()).includes("Check Before the Service")')); });

  await part('Another program has our lyrics', async () => {
    ev('(()=>{ setView("builder"); window.__f=true; document.hasFocus=()=>window.__f; [["snow",true],["film",false]].forEach(([id,l])=>{ const v=document.createElement("video"); v.id=id; v.autoplay=true; v.loop=l; Object.defineProperty(v,"duration",{value:30}); let t=5; Object.defineProperty(v,"currentTime",{get:()=>t,set:(x)=>{ t=x; }}); $("pg-scaler").appendChild(v); v.play(); }); shDoc.screens.push(normScreen({id:"lyr",name:"Lyrics",kind:"placeholder",show:{lower:false,slides:"lyrics",media:false,ann:false,props:false,msgs:false}},9)); })()'); await sleep(30); const s = at('#snow'), f = at('#film'), sy = (seen) => ev('shSy.st={ok:true,can:true,there:true,outs:{lyr:{on:true,st:"on",err:"",name:"Lyrics",size:"1080",as:"LTE Lyrics",seen:' + seen + '}}}'), look = (back) => ev('monAt=Date.now()-' + back + '; monLook()');
    W.__f = false; look(60000); ok('In another program, and nobody shows our lyrics: they play on', !s.paused && !D.body.classList.contains('monrest')); sy(true); look(3000); ok('A program shows them, but only a moment away: the same', !s.paused); look(60000); ok('Longer: the snow rests on Builder\u2019s monitors, and that is said there', s.paused && D.body.classList.contains('monrest')); ok('...a film that comes to an end doesn\u2019t: something may wait for it', !f.paused); s.play(); await sleep(10); ok('...one that starts meanwhile rests too', s.paused); s._rest = Date.now() - 28000;
    W.__f = true; ev('monLook()'); await sleep(20); ok('Back in this app: at once they go on, where they would have been', !s.paused && Math.abs(s.currentTime - 3) < 1 && !D.body.classList.contains('monrest'), s.currentTime); s.remove(); f.remove(); ev('shSy.st=null; shDoc.screens=shDoc.screens.filter(x=>x.id!=="lyr"); setView("shows")'); await sleep(60); });

  await part('All is well', async () => {
    await open(); const r = row('list'); ok('A playlist with nothing wrong is complete', !!r && r.classList.contains('ok') && /\u201cChristmas Eve\u201d is complete/.test(r.textContent) && /2 presentations, 3 slides/.test(r.textContent), r && r.textContent); await shut(); });

  await part('What is wrong', async () => {
    ev('binLocal=new Map(); shEdit(()=>{ const l=shDoc.playlists.find(x=>x.id==="l1"); l.items.push({id:"i3",kind:"pres",ref:"nowhere"},{id:"i4",kind:"placeholder",name:"Last song"},{id:"i5",kind:"pres",ref:"p3"}); shPres("p3").groups=[]; const s=shPres("p1").groups[0].slides; s[0].bg={src:"/bin/"+"a".repeat(64)+".mp4",type:"video",name:"A sky"}; s[1].mac="gone"; })');
    ev('shEdit(()=>{ if(!shDoc.screens.some(s=>s.id==="room2")) shDoc.screens.push(normScreen({id:"room2",name:"Side",role:"room",kind:"display"})); shDoc.screens.find(s=>s.id==="room2").dark=true; })'); await open();
    ok('A line that leads nowhere', /One line of the playlist leads nowhere/.test((row('lost') || {}).textContent)); ok('A placeholder, by its name', /Still to be chosen: Last song/.test((row('ph') || {}).textContent)); ok('A presentation without slides', /\u201cBare\u201d has no slides/.test((row('bare-p3') || {}).textContent));
    const f = like(/a file isn/); ok('A file that isn\u2019t here, red, by the name it has on the slide', !!f && f.classList.contains('bad') && /\u201cTrial song\u201d/.test(f.textContent) && /A sky/.test(f.textContent), f && f.textContent); ok('A macro that is gone, and on which slide', !!like(/Slide 2 of \u201cTrial song\u201d.*Its macro has been deleted/));
    ok('The worst comes first, and the number is that of the rows', at('#shCk .ck-l .ck-r').classList.contains('bad') && num() === at('#shCk .ck-l').children.length, [num(), at('#shCk .ck-l').children.length]);
    const s = row('scr-room2'); ok('A black screen', !!s && /\u201cSide\u201d is black/.test(s.textContent)); click(btn('Bring it back', s)); ev('ckPaint()'); ok('...brought back from here', !ev('shDoc.screens.find(s=>s.id==="room2").dark') && !/is black/.test(at('#shCk').textContent));
    click(btn('Show', like(/Slide 2 of/))); await sleep(120); ok('Show goes to that slide, and the window makes way', !at('#shCk') && ev('shUI.pres') === 'p1' && ev('shUI.sel') === 'p1s2', [ev('shUI.pres'), ev('shUI.sel')]); });

  await part('Not today', async () => {
    ev('shShowList(shDoc.playlists.find(l=>l.id==="l1"))'); await open(); const was = num(), n = all('#shCk .ck-l .ck-r').find(x => btn('Not today', x)); ok('What is only a connection can be left out', !!n, all('#shCk .ck-r').map(x => x.dataset.ck)); if (!n) return shut(); const id = n.dataset.ck; click(btn('Not today', n)); await sleep(20);
    ok('...one less, and it stays in sight below', num() === was - 1 && row(id).classList.contains('note') && /Left out for today/.test(row(id).textContent), [was, num()]); await shut(); await open(); ok('...also when it is opened again', num() === was - 1); const k = JSON.parse(W.localStorage.getItem('pplt.check.v1')); W.localStorage.setItem('pplt.check.v1', J({ d: '2020-01-01', off: k.off })); ev('ckPaint()'); ok('...until the next day', num() === was, num());
    W.localStorage.setItem('pplt.check.v1', J(k)); ev('ckPaint()'); click(btn('Count it again', row(id))); await sleep(20); ok('Count it again', num() === was); ok('What is wrong in the playlist can\u2019t be waved away', !btn('Not today', row('lost'))); await shut(); });

  await part('Builder, empty', async () => {
    ev('setView("builder")'); await sleep(40); ev('preview.elements=[]; applyPreview(); renderPanels();'); click(at('#btnTrans')); await sleep(250);
    ok('Program says that nothing is showing', at('#pgMon').classList.contains('nil')); ok('The big button says TAKEN, not ON AIR', /TAKEN/.test(at('#btnTrans').textContent) && !/ON AIR/.test(at('#btnTrans').textContent), at('#btnTrans').textContent); });

  await part('Resting', async () => {
    ev('(()=>{ const v=document.createElement("video"); v.id="rv"; v.autoplay=true; v.loop=true; Object.defineProperty(v,"duration",{value:30}); let t=5; Object.defineProperty(v,"currentTime",{get:()=>t,set:(x)=>{ t=x; }}); $("pv-scaler").appendChild(v); v.play(); })()'); const v = at('#rv'); ok('In Builder a video in Preview plays', !v.paused);
    ev('setView("shows")'); await sleep(60); ok('With Shows open it rests', v.paused); v.play(); await sleep(10); ok('...and one that starts meanwhile rests as well', v.paused); v._rest = Date.now() - 28000; ev('setView("builder")'); await sleep(60);
    ok('Back in Builder it goes on, where it would have been by then', !v.paused && Math.abs(v.currentTime - 3) < .5, v.currentTime); v.remove();
    const o = at('#pgMon'); ok('Program\u2019s own picture is asked for by its place on the screen, not by the view alone', /monOut=\(n\)=>viewMode==="shows"&&!n\.offsetWidth/.test(src) && !!o); });

  await part('What a second look found', async () => {
    // an empty design, but a slide of Shows is up: that is on air
    ev('_slideOnAir=true; paintPgNil(); updateTakeState();'); ok('An empty design with a slide up is ON AIR', /ON AIR/.test(at('#btnTrans').textContent) && !at('#pgMon').classList.contains('nil') && !/empty/.test(at('.tb-cap').textContent), at('#btnTrans').textContent + at('.tb-cap').textContent);
    ev('_slideOnAir=false; paintPgNil();'); ok('...and TAKEN again by itself once it is down', /TAKEN/.test(at('#btnTrans').textContent) && at('#pgMon').classList.contains('nil'));
    { const was = ev('JSON.stringify([preview,program])'); ev('(()=>{ const t=createElement("text"); t.id="tk1"; t.source={kind:"live"}; t.ppMatch="G:Images/Videos"; preview.elements=[t]; program=JSON.parse(JSON.stringify(preview)); pgStage.setConfig(program); updateTakeState(); return 1; })()');
      const b = at('#btnTrans'); ok('A design with layers, none of them up: TAKEN too, with a grey dot, like STANDBY above', b.classList.contains('synced') && /TAKEN/.test(b.textContent) && b.classList.contains('nilup'), b.className + ' ' + b.textContent); ev('_slideOnAir=true; paintPgNil();'); ok('...ON AIR as soon as something shows', /ON AIR/.test(b.textContent) && !b.classList.contains('nilup'), b.textContent);
      ev('_slideOnAir=false; paintPgNil();'); const sign = () => at('#opAirTxt').textContent + (at('#pgTitle').classList.contains('on') ? ' lit' : ''); ok('The sign in the header: STANDBY while nothing shows', sign() === 'STANDBY', sign());
      ev('window.__ul=pgStage.upList; pgStage.upList=()=>program.elements.slice(); paintPgNil();'); ok('...and ON AIR with only a frame up, without a slide', sign() === 'ON AIR lit' && /ON AIR/.test(b.textContent), sign() + ' ' + b.textContent); ev('pgStage.upList=window.__ul; _slideOnAir=true; paintPgNil();');
      ev('preview.elements[0].visible=false; updateTakeState();'); ok('...and TAKE TO AIR when Preview has a change, up or not', /TAKE TO AIR/.test(b.textContent) && !b.classList.contains('nilup')); ev('_slideOnAir=false; paintPgNil();'); ok('...which a clear doesn’t take away', /TAKE TO AIR/.test(b.textContent) && b.classList.contains('pending'), b.textContent);
      ev('(()=>{ const w=' + was + '; preview=w[0]; program=w[1]; pgStage.setConfig(program); updateTakeState(); return 1; })()'); }
    // a film that doesn't go round stays on its last picture
    ev('(()=>{ const v=document.createElement("video"); v.id="rw"; v.autoplay=true; v.loop=false; Object.defineProperty(v,"duration",{value:30}); let t=5; Object.defineProperty(v,"currentTime",{get:()=>t,set:(x)=>{ t=x; }}); $("pv-scaler").appendChild(v); v.play(); })()'); const v = at('#rw'); ev('setView("shows")'); await sleep(60); v._rest = Date.now() - 60000; ev('setView("builder")'); await sleep(60);
    ok('A film that ended meanwhile isn\u2019t started again', v.paused && v.currentTime === 30, v.currentTime); v.remove();
    // the Media bin: Undo by the item, and what was in use when it was deleted keeps its file
    const F = (c) => c.repeat(64) + '.png', gone = [], was = W.fetch; W.fetch = async (u, q) => { if (q && q.method === 'DELETE') gone.push(String(u).split('/').pop()); return was(u, q); };
    try { const it = (id, c) => '{id:"' + id + '",file:"' + F(c) + '",name:"' + id + '",kind:"image",folder:"",thumb:""}';
      ev('binIdx.items=[' + it('one', 'a') + ',' + it('two', 'a') + ',' + it('used', 'b') + ',' + it('idle', 'c') + ']; { const x=binIdx.items.shift(); binDoom([x]); binUndoom(binDoomed[binDoomed.length-1]); }');
      ok('The same picture twice in the bin: Undo brings back the one that was deleted', ev('binIdx.items.map(x=>x.id).sort().join()') === 'idle,one,two,used', ev('binIdx.items.map(x=>x.id).join()'));
      ev('shPres("p1").groups[0].slides[0].bg={src:"/bin/' + F('b') + '",name:"B"}; { const l=binIdx.items.filter(x=>x.id==="used"||x.id==="idle"); binIdx.items=binIdx.items.filter(x=>l.indexOf(x)<0); binDoom(l); } delete shPres("p1").groups[0].slides[0].bg;'); ev('binXfer.cur="Adding 1 of 1"'); await ev('ltBin.tidy()'); await sleep(20);
      ok('While something is being added, nothing goes', !gone.length, gone); ev('binXfer.cur=""'); await ev('ltBin.tidy()'); await sleep(20);
      ok('A picture a slide used when it was deleted keeps its file: Undo can bring that slide back', gone.indexOf(F('b')) < 0, gone); ok('...and one nothing used goes', gone.indexOf(F('c')) >= 0, gone); } finally { W.fetch = was; }
    // Check: a cue of a console that is gone, the sound of a timeline, a full battery without its cable
    W.navigator.getBattery = async () => ({ level: 1, charging: false }); ev('setView("shows"); { const p=shPres("p2"); p.groups[0].slides[0].acts=[{do:"lx",g:"gone",c:"x"}]; p.tl={a:"nosound",t:[]}; }'); await open(); await sleep(30);
    ok('A lighting cue whose console was deleted', !!like(/its console was deleted/)); ok('The sound of a timeline that was deleted', !!like(/The sound for the timeline of \u201cSecond\u201d has been deleted/)); const b = row('power'); ok('A full battery without its cable is a battery', !!b && !b.classList.contains('ok') && /100%/.test(b.textContent), b && b.textContent);
    W.navigator.getBattery = async () => ({ level: 1, charging: true }); ev('ck.n=13'); ok('It goes on looking: the cable is seen by itself', await until(() => row('power') && row('power').classList.contains('ok'), 4000)); await shut(); ev('setView("builder")'); await sleep(40); });

  await part('Pieces', async () => {
    const b = { x: 0, y: 0, w: 1920, h: 1080, ox: 0, oy: 0, sw: 1920, sh: 1080, dx: 0, dy: 0, dw: 1920, dh: 1080 }, cut = (b, ...a) => ev('JSON.stringify(txCutOf(' + J(b) + ',' + a.join() + '))'), c = JSON.parse(cut(b, 100.4, 50.2, 200, 100));
    ok('A piece takes its own part of the picture, on whole pixels', c.sx === 100 && c.sy === 50 && c.w === 201 && c.h === 101 && c.sw === 201 && c.sh === 101 && /left:100px;top:50px;width:201px;height:101px/.test(c.css), c);
    const bd = ev(`(()=>{ const n=document.createElement("div"), o=document.createElement("div"), v=document.createElement("video"), set=(e,x)=>Object.keys(x).forEach(k=>Object.defineProperty(e,k,{value:x[k],configurable:true})); n.append(o); o.append(v); document.body.append(n); v.style.position="absolute";
      set(n,{offsetWidth:1920,offsetHeight:1080,clientLeft:0,clientTop:0}); set(o,{offsetWidth:800,offsetHeight:450,offsetLeft:100,offsetTop:50,clientLeft:12,clientTop:12,offsetParent:n}); set(v,{videoWidth:1920,videoHeight:1080,offsetWidth:776,offsetHeight:426,offsetLeft:0,offsetTop:0,offsetParent:o}); const b=txCutBox(v,n); n.remove(); return b?b.x+","+b.y:"null"; })()`); ok('A film inside a border is looked for inside it', bd === '112,62', bd);
    const e = JSON.parse(cut(b, 1800, 1000, 400, 300)); ok('...never more than there is', e.sx + e.sw === 1920 && e.sy + e.sh === 1080, e); ok('...and nothing where the picture isn\u2019t', JSON.parse(cut(b, 2000, 0, 50, 50)).w === 0);
    const h = JSON.parse(cut(Object.assign({}, b, { sw: 1280, sh: 720 }), 0, 0, 960, 540)); ok('A smaller film: its own pixels, no more', h.w === 640 && h.h === 360 && h.sw === 640 && h.sh === 360, h);
    const n = 9, all9 = Array.from({ length: n }, (_, i) => JSON.parse(cut(b, 0, i * 120, 1920, 120))); ok('Nine shutters together are one picture, not nine', all9.reduce((a, x) => a + x.w * x.h, 0) === 1920 * 1080);
    // a see-through film (the Christmas frame) in 9 and in 70 pieces: whatever is drawn into is see-through itself, and every frame takes the place of the last
    const ink = (type) => JSON.parse(ev(`(()=>{ const made=[], was=HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext=function(k,o){ const x={canvas:this,o:o||null,drawImage(){}}; made.push(x); return x; };
      const host=document.createElement("div"), n=document.createElement("div"), v=document.createElement("video"); n.style.position="absolute"; v.style.position="absolute"; const box={offsetWidth:1920,offsetHeight:1080}, set=(e,o)=>Object.keys(o).forEach(k=>Object.defineProperty(e,k,{value:o[k],configurable:true})); set(n,box); set(v,Object.assign({videoWidth:1920,videoHeight:1080,offsetLeft:0,offsetTop:0,offsetParent:n},box)); n.append(v); host.append(n); document.body.append(host); const an=Element.prototype.animate; Element.prototype.animate=function(){ return {cancel(){}}; };
      try{ const tx={type:"${type}",dur:900,dir:"left"}, g={W:1920,H:1080}, f=txFrames(tx,g), x=txPieces(n,"out",tx,g,false,f,900,"linear",false), pcs=host.querySelectorAll(".lt-pc canvas").length; if(x) x.stop(); return JSON.stringify({pcs,made:made.length,solid:made.filter(x=>x.o&&x.o.alpha===false).length,trail:made.filter(x=>x.globalCompositeOperation!=="copy").length}); }
      finally{ HTMLCanvasElement.prototype.getContext=was; Element.prototype.animate=an; host.remove(); } })()`));
    const few = ink('shutters'), lot = ink('shatter');
    ok('A see-through film stays see-through in every piece', few.pcs > 1 && few.pcs <= 16 && lot.pcs > 16 && lot.made === lot.pcs + 1 && !few.solid && !lot.solid, JSON.stringify([few, lot]));
    ok('...and nothing trails behind what moves in it', !few.trail && !lot.trail, JSON.stringify([few, lot])); });

  await part('Small things', async () => {
    const css = src.slice(0, src.indexOf('</style>')); ok('What pulses does so in steps', !/animation:(airpulse|pulse|takepulse) [\d.]+s(?! steps)/.test(css), (css.match(/animation:(airpulse|pulse|takepulse)[^;}]*/g) || []));
    ev('setView("shows")'); await sleep(60); ok('The verse box says how', /John 3:16/.test(ev('[...document.querySelectorAll("input")].map(x=>x.placeholder).join("|")'))); ok('No number at Screens while nothing goes out', ((at('#shScrBtn .n') || {}).textContent || '') === '' || +at('#shScrBtn .n').textContent > 0); });

  ok('No errors on the page', !errors.length, errors.slice(0, 6)); console.log('CHECK RESULT  pass=' + pass + '  fail=' + fail); process.exit(fail ? 1 : 0);
})().catch(e => { ok('ran to its end', false, String(e && e.stack || e)); process.exit(1); });
