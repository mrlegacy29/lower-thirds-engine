// Pictures, films and looks in everyday use, the way a volunteer does it:
//
//   A. a look that is saved is the look on Preview; with no room left it is taken out again and said;
//   B. a full-screen picture goes behind the rest, a see-through one and one nobody could look at stay in front;
//   C. files and whole folders dropped on Builder, the Media bin, the drawer and the Shows page; a picture that is pasted;
//   D. Import says what to do with a file it can't take, and one file has one card;
//   E. Undo after moving, the Delete key, what a picture is used in, and another file in its place;
//   F. the strip under Preview: one height, short names, finding, trying frames, and the window "Only the frame".
//
// LT_HTML=<file> runs it on another copy of the page.
const fs = require('fs'), os = require('os'), path = require('path'), { JSDOM } = require('jsdom'), relay = require('../relay');
const ROOT = path.join(__dirname, '..'), src = fs.readFileSync(process.env.LT_HTML || path.join(ROOT, 'lt.html'), 'utf8'), MARK = '  let presets=loadPresets();', html = src.replace(MARK, () => '  window.__ev=(c)=>eval(c);\n' + MARK);
let pass = 0, fail = 0; const errors = [], J = JSON.stringify, ok = (n, c, x) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || x === undefined ? '' : '   -> ' + (typeof x === 'string' ? x : J(x) || String(x)).slice(0, 500))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < (ms || 3000);) { let x = false; try { x = await f(); } catch (e) {} if (x) return x; await sleep(20); } return false; };
const part = async (n, f) => { try { await f(); } catch (e) { ok(n + ' ran', false, String(e && e.stack || e).slice(0, 600)); } };
setTimeout(() => { ok('in time', false); process.exit(1); }, 85000).unref();

async function boot(PORT) {
  const says = { alert: [], confirm: [], yes: true }, full = { on: false }, mem = { 'pplt.view.v1': 'builder' };
  const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
    for (const k in mem) w.localStorage.setItem(k, mem[k]); const set = w.Storage.prototype.setItem; w.Storage.prototype.setItem = function (k, v) { if (full.on && /presets/.test(k)) throw new w.DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); };
    w.ltToday = '12-20'; w.LT_PP_HOME = null; w.LT_SIGNIN = false; w.ResizeObserver = class { observe() {} disconnect() {} }; w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} }; w.requestAnimationFrame = (c) => setTimeout(c, 0);
    w.confirm = (t) => { says.confirm.push(String(t)); return says.yes; }; w.alert = (t) => { says.alert.push(String(t)); };
    w.Image = class { set src(v) { this._s = v; setTimeout(() => this.onload && this.onload(), 0); } get src() { return this._s; } decode() { return Promise.resolve(); } };
    const bytes = (b) => new Promise((r, j) => { const f = new w.FileReader(); f.onload = () => r(Buffer.from(new Uint8Array(f.result))); f.onerror = j; f.readAsArrayBuffer(b); });
    w.fetch = async (u, q) => { const x = new URL(String(u), w.location.href), at = x.pathname, say = (o) => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => o, text: async () => J(o), blob: async () => new w.Blob([]) });
      if (/^\/(packs|looks\/|overlays\/|bin)/.test(at) && at !== '/bin/pull') { const o = { method: (q && q.method) || 'GET' }; if (q && q.body != null) o.body = typeof q.body === 'string' ? q.body : await bytes(q.body); const r = await fetch('http://127.0.0.1:' + PORT + at + x.search, o), t = await r.text(); return { ok: r.ok, status: r.status, headers: r.headers, json: async () => JSON.parse(t), text: async () => t }; }
      return say(at === '/bin/pull' ? { ok: true, name: JSON.parse(q.body).name } : { ok: true }); };
    w.Element.prototype.animate = () => ({ cancel() {}, finished: Promise.resolve() }); w.Element.prototype.scrollIntoView = () => {}; w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
    w.console.error = (...a) => { const m = a.join(' ').slice(0, 300); if (!/getContext/.test(m)) errors.push(m); }; w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message)); } });
  const W = dom.window, D = W.document, ev = (c) => W.__ev(c);
  if (!await until(() => W.__ev && ev('packs&&packs.length'), 30000)) throw new Error('the page didn\u2019t start: ' + errors.join(' / '));
  await ev('Promise.all(packs.filter(p=>/^(victory|christmas)$/.test(p.id)).map(p=>binLoadPackMedia(p)))');
  // no canvas here: what a file is comes from its name in these checks ("see-through", "unread")
  W.__facts = {}; ev('binProbe=(f)=>Promise.resolve(Object.assign({w:1920,h:1080,dur:0,alpha:false,blob:new Blob(["t"+f],{type:"image/webp"})},window.__facts[f]||{})); shAuProbe=()=>Promise.resolve(12)');
  return { W, D, ev, says, full };
}

(async () => {
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-med-')), server = relay.createServer(path.join(ROOT, 'lt.html'), { mediaDir: T, remoteFile: path.join(T, 'r.json'), packFrom: 'http://127.0.0.1:9/' }), PORT = await new Promise(r => server.listen(0, '127.0.0.1', () => r(server.address().port)));
  const { W, D, ev, says, full } = await boot(PORT), $ = (id) => D.getElementById(id), all = (q, r) => [...(r || D).querySelectorAll(q)], MAC = ev('KEY_MAC');
  const click = (n) => { if (!n) throw new Error('nothing to click'); n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true })); }, key = (k, o, t) => { const e = new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o || {})); (t || D.activeElement || D.body).dispatchEvent(e); return e; }, cmd = () => MAC ? { metaKey: true } : { ctrlKey: true };
  const F = (name, body, type) => new W.File([body || name], name, { type: type || (/\.(png|jpg)$/.test(name) ? 'image/png' : /mp3$/.test(name) ? 'audio/mpeg' : '') });
  // a drop as the browser hands it over: items with their entries, and the plain files
  const entry = (x) => x instanceof W.File ? { isDirectory: false, name: x.name, file: (y) => y(x) } : { isDirectory: true, name: x.name, createReader: () => { const l = x.files.map(entry); return { readEntries: (y) => setTimeout(() => y(l.splice(0, 2)), 0) }; } };
  const drop = (at, list, type) => { const e = new W.Event(type || 'drop', { bubbles: true, cancelable: true }); e.dataTransfer = { types: ['Files'], files: list.map(x => x instanceof W.File ? x : F(x.name, 'dir')), items: list.map(x => ({ kind: 'file', webkitGetAsEntry: () => entry(x), getAsFile: () => x instanceof W.File ? x : F(x.name, 'dir') })), getData: () => '' }; at.dispatchEvent(e); return e; };
  const paste = (files, text, at) => { const e = new W.Event('paste', { bubbles: true, cancelable: true }); e.clipboardData = { files, types: ['Files'], getData: () => text || '' }; (at || D.body).dispatchEvent(e); return e; };
  const items = () => ev('binIdx.items.map(i=>[i.name,binFolderName(i.folder)])'), named = (n) => items().filter(i => i[0] === n), folders = () => ev('binIdx.folders.map(f=>f.name)'), layers = () => ev('preview.elements.map(e=>e.name)'), note = () => (D.querySelector('.tb-cap') || {}).textContent || '', toast = () => ($('shToast') || {}).textContent || '', press = (t) => click(all('#shToast button').find(b => b.textContent === t));
  const fresh = () => ev('(()=>{ setView("builder"); const c=defaultConfig(); replacePreviewWithLook(c); binIdx.items=[]; binIdx.folders=[]; saveBin(); const t=$("shToast"); if(t) t.remove(); })()'), bring = (...l) => { W.__l = l; return ev('binImport(window.__l,"")'); }, want = (f) => { says.alert.length = says.confirm.length = 0; return f; };
  const air = ev('JSON.stringify(program)');

  await part('A', async () => {
    const save = async (n) => { ev('shUI.shelfAt="looks"; lkShelf()'); click($('lkSave')); const i = await until(() => D.querySelector('.lt-ask input')); i.value = n; click(all('.lt-ask button').find(b => !/Cancel/.test(b.textContent))); await until(() => !D.querySelector('.lt-ask')); await sleep(40); }, looks = () => ev('[].concat(...presets.folders.map(f=>f.items.map(i=>i.name)))');
    fresh(); await save('Sunday morning'); ok('A look that was just saved is the one on Preview, by name', ev('(shLookFind(currentLookId)||{}).name') === 'Sunday morning' && /Sunday morning/.test($('pvLook').textContent), $('pvLook').textContent);
    ev('preview.elements[0].layout.x+=40; applyPreview(); pvLkPaint()'); ok('...and a change to it can be saved in it', !!$('pvLookSave')); click($('pvLookSave')); ok('...with one click', !$('pvLookSave') && looks().filter(n => n === 'Sunday morning').length === 1);
    full.on = true; want(); await save('One too many'); ok('With no room left: the look isn\u2019t in the list', !looks().includes('One too many'), looks()); ok('...and it is said, with what makes room', says.alert.length === 1 && /isn\u2019t saved|isn't saved/.test(says.alert[0]) && /no room for more looks/.test(says.alert[0]) && !/embedded/.test(says.alert[0]), says.alert);
    ok('...the one on Preview is still the one that was', ev('(shLookFind(currentLookId)||{}).name') === 'Sunday morning');
    want(); const n = ev('presets.folders.length'); ev('addPackToPresets(packs.find(p=>p.id==="christmas"),null)'); await until(() => says.alert.length, 15000); await sleep(50); ok('Ready-made looks there is no room for don\u2019t come in, and nobody says they did', ev('presets.folders.length') === n && /weren't added/.test(says.alert[0] || '') && !says.alert.some(t => /now has/.test(t)), [ev('presets.folders.map(f=>f.name)'), says.alert]);
    want(); ev('preview.elements[0].layout.x+=10; applyPreview(); pvLkPaint()'); click($('pvLookSave')); ok('Changes that could not be kept can still be saved', says.alert.length === 1 && !!$('pvLookSave'), says.alert);
    full.on = false; click($('pvLookSave')); ok('...once there is room', !$('pvLookSave'));
  });

  await part('B', async () => {
    fresh(); const put = async (n, facts) => { const h = require('crypto').createHash('sha256').update(n).digest('hex') + '.png'; W.__facts[h] = facts || {}; const got = await bring(F(n)); ev('sfMedWas=""; sfMedPut({it:binIdx.items.find(x=>x.id===' + J(got[0].id) + '),name:' + J(got[0].name) + '})'); return got[0].name; }, at = (n) => layers().indexOf(n);
    await put('Mountain.png'); ok('A full-screen picture goes behind the words', at('Mountain') === 0 && layers().length === 3, layers()); ok('...and that is said', /on Preview, behind the rest/.test(note()), note());
    await put('My frame.png', { alpha: true }); ok('A see-through one stays in front', at('My frame') === layers().length - 1 && !/behind/.test(note()), layers()); await put('Who knows.png', { blob: null }); ok('...and so does one that couldn\u2019t be looked at', at('Who knows') === layers().length - 1, layers());
    await put('Logo.png', { w: 800, h: 600 }); ok('...and a small one', at('Logo') === layers().length - 1, layers());
    ev('preview.elements=preview.elements.filter(e=>e.name!=="Mountain"); selectedId=preview.elements[0].id; applyPreview()'); await ev('binRefreshLocal()'); ev('binPackMedia.christmas.forEach(m=>binLocal.set(m.sha256+"."+m.ext,9))'); const pk = 'packs.find(p=>p.id==="christmas")', m = ev('binPackMedia.christmas.find(m=>m.kind==="image"&&m.alpha===false&&m.w>=1280).id'); await ev('binUsePack(' + pk + ',binPackMedia.christmas.find(m=>m.id===' + J(m) + '),null)'); ok('A full picture that came with the app goes behind too', ev('packItemOf(preview.elements[0].box.mediaSrc||"")&&packItemOf(preview.elements[0].box.mediaSrc).m.id') === m, layers());
  });

  const side = () => D.querySelector('#console-root .side'), inS = () => items().filter(i => i[1] === 'Easter sermon').map(i => i[0]), sermon = { name: 'Easter sermon', files: [F('slide 10.png'), F('slide 2.png'), F('.DS_Store'), F('notes.psd'), { name: 'deeper', files: [F('slide 1.png', 'd1')] }] };
  await part('C, in Builder', async () => {
    fresh(); want(); const pv = $('pvMon'), n0 = layers().length; ok('Builder takes what is dragged over it', drop(pv, [F('a.png')], 'dragover').defaultPrevented && /Preview/.test((D.querySelector('.sf-drop') || {}).textContent || ''));
    drop(pv, [F('Guest speaker.png')]); await until(() => layers().length > n0); ok('A picture dropped on Preview is in the bin and on Preview', named('Guest speaker').length === 1 && layers().includes('Guest speaker'), [items(), layers()]);
    const n1 = layers().length; drop(side(), [F('Youth night.png')]); await until(() => named('Youth night').length); await sleep(60); ok('Dropped beside it: only in the bin, and the strip shows it', named('Youth night').length === 1 && layers().length === n1 && ev('sfAt()') === 'media' && all('#lkShelf .lg .pn').some(p => p.textContent === 'Youth night'), [items(), layers()]);
    drop($('lkShelf'), [sermon]); await until(() => named('slide 10').length); await sleep(80); ok('A whole folder comes into a folder of its name, what is deeper in it too', J(inS().sort()) === J(['slide 1', 'slide 10', 'slide 2']) && !says.alert.length, [items(), says.alert]);
    ok('...in the order of the names, nothing of it on Preview', J(all('#lkShelf .lg .pn').map(p => p.textContent)) === J(['slide 1', 'slide 2', 'slide 10']) && layers().length === n1, all('#lkShelf .lg .pn').map(p => p.textContent)); ok('...and it says so, with Undo', /Easter sermon.*3 pictures/.test(toast()), toast());
    press('Undo'); ok('...which takes out the pictures and the folder', !inS().length && !folders().includes('Easter sermon'), items());
  });
  await part('C, in the Media bin and on Shows', async () => {
    fresh(); want(); ev('openMediaBin({view:"all"})'); drop(D.querySelector('.mb-win'), [sermon]); await until(() => inS().length === 3); await sleep(60); ok('The same in the Media bin, which opens that folder', inS().length === 3 && /Easter sermon/.test(D.querySelector('.mb-bar').textContent), items()); ev('binWin.close()');
    ev('setView("shows")'); await sleep(30); drop($('showsRoot'), [{ name: 'Baptism', files: [F('b2.png'), F('b1.png')] }]); const p = await until(() => ev('(p=>p&&[p.name,p.groups[0].slides.map(s=>s.label)])(shDoc.pres.find(p=>p.name==="Baptism"))')); ok('On Shows a folder is a presentation of that name, a slide for each picture', J(p) === J(['Baptism', ['b1', 'b2']]) && items().filter(i => i[1] === 'Baptism').length === 2, [p, items()]); ok('...nothing of it on air', !ev('!!shLive.slide'));
    const big = { name: 'Big', files: Array.from({ length: 101 }, (_, i) => F('x' + i + '.png')) }; says.yes = false; want(); ev('setView("builder")'); drop(side(), [big]); await until(() => says.confirm.length); await sleep(40); ok('More than a hundred files are asked about first', /all 101 files/.test(says.confirm[0] || '') && !folders().includes('Big'), says.confirm); says.yes = true;
  });
  await part('C, pasted', async () => {
    fresh(); want(); const day = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), name = 'Pasted picture, ' + day, n2 = layers().length; paste([F('image.png', 'p1')]); await until(() => named(name).length && layers().length > n2); ok('A picture pasted in Builder is in the bin and on Preview', named(name).length === 1 && layers().includes(name), [items(), layers()]);
    { const n3 = layers().length, was = layers().slice(); paste([F('image.png', 'p1b')]); await until(() => layers().length > n3); ok('A second one is a layer of its own, and the first one stays', layers().length === n3 + 1 && was.every(x => layers().includes(x)), [was, layers()]); }
    // what was copied last: a layer here, or a picture in another program
    { const key3 = () => key('v', { metaKey: true, ctrlKey: true }, D.body), n = () => layers().length, c0 = n(), bin0 = items().length; ev('copyLayer(preview.elements[0])'); const k1 = key3(); ok('A layer copied here and pasted without leaving the window: at once', n() === c0 + 1 && (k1 === undefined || k1.defaultPrevented !== false), [c0, layers()]);
      W.dispatchEvent(new W.Event('blur')); key3(); ok('The window was left since: the clipboard is asked first', n() === c0 + 1, layers()); paste([F('image.png', 'another picture')]); await until(() => items().length > bin0); await sleep(350); ok('...a picture is in it: that one is pasted, not the layer', items().length === bin0 + 1 && !layers().some((x, i) => /copy.*copy/i.test(x)) && n() === c0 + 2, layers());
      const c1 = n(); ev('copyLayer(preview.elements[0])'); W.dispatchEvent(new W.Event('blur')); key3(); await sleep(350); ok('...nothing in it: the layer, a moment later', n() === c1 + 1, [c1, layers()]); const c2 = n(), b2 = items().length; key3(); paste([F('image.png', 'another picture')]); await sleep(350); ok('...only the picture that was pasted before the layer was copied: the layer', n() === c2 + 1 && items().length === b2, [c2, layers(), items().length - b2]); }
    const e = paste([F('image.png', 'p2')], 'words from a page'); ok('Copied words with a picture of them are left alone', !e.defaultPrevented); const ta = D.body.appendChild(D.createElement('textarea')); ok('...and so is a text box', !paste([F('image.png', 'p3')], '', ta).defaultPrevented); ta.remove();
    ev('setView("shows")'); await sleep(20); paste([F('image.png', 'p4')]); await until(() => /Pasted picture/.test(toast())); ok('Pasted in Shows: in the bin, with a name of its own, nothing on air', named(name + ' (2)').length === 1 && /is in the Media bin/.test(toast()) && !ev('!!shLive.slide'), [items(), toast()]);
  });

  await part('D', async () => {
    fresh(); want(); await bring(F('Sermon book.epub'), F('IMG_7001.HEIC'), F('x.zip')); const t = says.alert.join('\n'); ok('An e-book: save it as a PDF first', /Sermon book\.epub.*Save it as a PDF first/.test(t), t); ok('...an iPhone photo: how to make a JPEG of it', /IMG_7001\.HEIC.*JPEG/.test(t), t); ok('...anything else: what the bin keeps', /Not a picture or video[^]*x\.zip/.test(t) && !/keeps[^]*Sermon book/.test(t), t);
    await bring(F('Opening song.mp3')); await until(() => /Opening song/.test(note())); ok('A song: where it went', /Opening song.* is in Audio, in Shows/.test(note()), note());
    await bring(F('Welcome banner.png', 'same')); ev('(()=>{ const f=binFolderIn("Banners",""); binIdx.items[0].folder=f.id; saveBin(); })()'); const got = await bring(F('Welcome again.png', 'same')); ok('The same file again is no second card', items().length === 1 && got.length === 1, items()); ok('...it says where the one is', /Welcome banner.*in the Media bin already, in .*Banners/.test(toast()), toast());
    ev('setView("shows")'); await sleep(20); W.__l = [F('IMG_1.HEIC', 'h', 'image/heic')]; await ev('shImportFiles(window.__l,"")'); ok('Shows says the same of an iPhone photo, and leaves no empty folder', /JPEG/.test(toast()) && !folders().includes('Slides'), [toast(), folders()]);
  });

  await part('E', async () => {
    fresh(); await bring(F('one.png'), F('two.png'), F('three.png')); ev('binIdx.folders.push({id:"xmas",name:"Christmas Eve"}); saveBin(); openMediaBin({view:"all"})'); const foot = () => D.querySelector('.mb-foot').textContent, search = D.querySelector('.mb-search');
    const where = J(items().map(i => i[1])); search.blur(); key('a', cmd()); ok('All chosen', /3 selected/.test(D.querySelector('.mb-selbar').textContent)); click(all('.mb-selbar button').find(b => /Move to/.test(b.textContent))); click(all('.mb-menu button').find(b => b.textContent === 'Christmas Eve'));
    ok('Moved pictures are said', /3 moved to .Christmas Eve/.test(foot()), foot()); key('z', cmd()); ok('...and Undo by the keys puts them back', J(items().map(i => i[1])) === where, items());
    search.blur(); key('a', cmd()); want(); says.yes = false; search.focus(); search.value = ''; key('Backspace', {}, search); ok('Backspace in the search box is about its letters', !says.confirm.length); search.blur(); key('Delete'); ok('The Delete key asks what the button asks', /^Delete 3 items from the Media bin/.test(says.confirm[0] || ''), says.confirm);
    says.yes = true; key('Delete'); await sleep(30); ok('...and deletes', !items().length); search.blur(); key('z', cmd()); ok('...which the keys take back', items().length === 3, items()); ev('binWin.close()');
    // what it is used in
    const src = ev('"/bin/"+binIdx.items.find(x=>x.name==="one").file'); ev('shEdit(()=>{ ["Amazing Grace","Joy to the World","Silent Night"].forEach((n,i)=>shDoc.pres.push(normPres({id:"u"+i,name:n,groups:[{name:"",slides:[{text:"x",bg:{src:' + J(src) + ',type:"image"}}]}]}))); })'); const has = (s) => ev('JSON.stringify(shDoc.pres)').split(s).length - 1; ok('(three presentations have it)', has(src) >= 3);
    ev('openMediaBin({view:"all"})'); want(); says.yes = false; const card = D.querySelector('.mb-card[data-k="' + ev('binIdx.items.find(x=>x.name==="one").id') + '"]'); card.dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true })); click(all('.mb-menu button').find(b => /Delete/.test(b.textContent))); ok('Deleting one says what in Shows has it', /used in Shows, in .Amazing Grace. and 2 more/.test(says.confirm[0] || ''), says.confirm); says.yes = true; ev('binWin.close()');
    // another file in its place
    ev('presets.folders=[{id:"f",name:"Mine",items:[{id:"lk",name:"With it",config:(c=>{ const d=createElement("media"); d.box.mediaSrc=' + J(src) + '; c.elements=[d]; return c; })(snapshotForPreset())}]}]; savePresets(presets); setView("shows")'); const inLook = () => ev('[...binRefs(shLookFind("lk").config)][0]'), card1 = () => ev('binIdx.items.find(x=>x.name==="one").file'), old = card1(), c0 = W.HTMLInputElement.prototype.click; let swapF = F('new one.png');
    W.HTMLInputElement.prototype.click = function () { if (this.type !== 'file') return c0.call(this); Object.defineProperty(this, 'files', { value: [swapF] }); this.onchange(); }; const swap = async () => { const was = card1(); ev('shBinSwap(binIdx.items.find(x=>x.name==="one"))'); await until(() => card1() !== was && /new file/.test(toast())); };
    await swap(); const neu = card1(); ok('Another file in its place: the slides have it, and the look that keeps the old one is named', has('/bin/' + neu) >= 3 && inLook() === old && /1 saved look still uses the old picture/.test(toast()), toast());
    press('Undo'); await sleep(30); ok('Undo puts back the card and the slides together', card1() === old && has('/bin/' + old) >= 3 && !has('/bin/' + neu), [card1(), old]);
    await swap(); press('Change them too'); await sleep(30); ok('"Change them too" does the look, when it is asked', inLook() === neu, toast()); press('Undo'); await sleep(30); ok('...and Undo brings all of it back', inLook() === old && card1() === old && !has('/bin/' + neu)); W.HTMLInputElement.prototype.click = c0;
  });

  await part('F', async () => {
    fresh(); const strip = require('./_strip')(D), h = () => W.getComputedStyle($('console-root')).getPropertyValue('--lkh').trim(); ev('presets.folders=[{id:"v",name:"Victory World Outreach",items:[["Capsule, Charcoal","a"],["Horizon, Navy","b"]].map(([n,i])=>({id:i,name:"Victory World Outreach - "+n,config:snapshotForPreset()}))}]; savePresets(presets)');
    strip.open('looks'); const hl = h(); ok('A look is called by its own name in the strip', J(strip.tiles().map(strip.name)) === J(['Capsule, Charcoal', 'Horizon, Navy']), strip.tiles().map(strip.name)); ok('...the whole name is in its tip', /^Victory World Outreach - Capsule/.test(strip.tiles()[0].title)); click(strip.tiles()[0]); await until(() => /Capsule/.test($('pvLook').textContent)); ok('...and short over Preview too', /^Capsule, Charcoal/.test($('pvLook').textContent), $('pvLook').textContent);
    strip.pack('victory'); await until(() => D.querySelector('#lkShelf .fv-row')); const hf = h(); strip.open('media'); ok('The strip is as high on Frames as on the others, and with nothing in it', !!hl && hl === hf && h() === hf, [hl, hf, h()]);
  });
  await part('F, finding', async () => {
    const strip = require('./_strip')(D); const find = async (t) => { const q = $('lkFind'); q.focus(); q.value = t; q.dispatchEvent(new W.Event('input', { bubbles: true })); await sleep(180); }; strip.open('looks'); ok('No glass while everything fits', $('lkFindAt').hidden === true); Object.defineProperty(D.querySelector('#lkShelf .lg'), 'scrollWidth', { configurable: true, value: 4000 }); ev('sfFits()'); ok('...one when there is more than fits', $('lkFindAt').hidden === false);
    await find('navy HOR'); ok('Words in any order find a look', J(strip.tiles().map(strip.name)) === J(['Horizon, Navy']), strip.tiles().map(strip.name)); ok('...and the letters stay in the box', D.activeElement === $('lkFind') && $('lkFind').value === 'navy HOR'); key('Escape', {}, $('lkFind')); ok('Esc empties it', strip.tiles().length === 2 && !$('lkFind').value);
    strip.pack('victory'); await sleep(40); const n = strip.tiles().length; await find('navy'); const f = strip.tiles(); ok('Frames are found by their color, and stand in it', f.length > 0 && f.length < n && f.every(b => /Navy/.test(b.title)), f.map(b => b.title.split('\n')[0])); strip.open('looks'); strip.open('frames'); ok('Another tab empties it', strip.tiles().length === n && !$('lkFind').value);
  });
  await part('F, trying frames', async () => {
    const strip = require('./_strip')(D); strip.open('frames'); strip.pack('victory'); await until(() => D.querySelector('#lkShelf .fv-row')); await sleep(60); const load = async (i) => { const was = ev('JSON.stringify(preview.elements)'); want(); click(strip.tiles()[i]); await until(() => says.confirm.length || ev('JSON.stringify(preview.elements)') !== was, 8000); await sleep(60); return says.confirm.length; };
    says.yes = false; ev('preview.elements[0].layout.x+=5; applyPreview()'); ok('Work of your own on Preview: a frame asks first', await load(0) === 1); ok('...and names the design, its color and what is in the frame', /^Load ".+, .+, name and medallion" into Preview/.test(says.confirm[0]) && !/Large name/.test(says.confirm[0]), says.confirm[0]); says.yes = true; await load(0);
    ok('The next frame goes on without a question', await load(2) === 0 && /Undo brings the last one back/.test(note()), [says.confirm, note()]); const two = ev('JSON.stringify(preview.elements.map(e=>(e.box||{}).mediaSrc))'); ok('...the one after it too', await load(3) === 0); click($('btnUndo')); await sleep(60); ok('...and Undo does bring it back', ev('JSON.stringify(preview.elements.map(e=>(e.box||{}).mediaSrc))') === two);
    ev('preview.elements[0].layout.x+=5; applyPreview()'); says.yes = false; ok('One that was changed asks again', await load(1) === 1); says.yes = true; ev('preview.elements=[]; applyPreview()'); ok('An empty Preview doesn\u2019t', await load(1) === 0, says.confirm);
  });
  await part('F, the window', async () => {
    const fw = ev('[binUI.fw,binUI.kind]'); click(D.querySelector('#lkShelf .fv-row [data-fv=name]')); await sleep(40); click($('lkFrame')); await until(() => D.querySelector('.mb-win')); await sleep(60); ok('"Only the frame" opens on what the strip shows: name only, still', J(ev('[binUI.fw,binUI.kind]')) === J(['name', 'image']), ev('[binUI.fw,binUI.kind]')); ev('lsSet(LS_BINUI,binUI)'); const kept = JSON.parse(W.localStorage.getItem('pplt.binui.v1') || ev('localStorage.getItem(LS_BINUI)')); ok('...that is only for this window', J([kept.fw, kept.kind]) === J([fw[0], fw[1]]) || kept.fw === fw[0] && kept.kind === fw[1], [kept.fw, kept.kind, fw]); ev('binWin.close()'); ok('...and over when it closes', J(ev('[binUI.fw,binUI.kind]')) === J(fw));
  });

  ok('Nothing of all this went on air', ev('JSON.stringify(program)') === air); ok('No script errors', !errors.length, errors.slice(0, 4));
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); server.close(); try { fs.rmSync(T, { recursive: true, force: true }); } catch (e) {} process.exit(fail ? 1 : 0);
})();
