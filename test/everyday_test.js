// The Everyday pack: ten frames in three colours, each with a scripture, a song and a picture plate,
// and the way its files come: they are not in the app but lie with its releases on GitHub, and each
// is fetched the first time it is used (mediabin.js, "A pack's files").
//
// Checked here:
//   A. the files the app ships: the list (media.json), the little pictures, the looks; each look is
//      what tools/build-everyday.js makes of the list, points only at files that are in it, and its
//      frame brings the plates;
//   B. the fetching, from a stand-in for the release page: through its redirect, with nothing of ours
//      sent along; once for several who ask; kept only when it is what its name says; a name that is
//      not in a list of the app is never asked for; the page down, and up again;
//   C. the console: the looks under Simple, Medium and Advanced; loading one gets its four pictures
//      first, without Cloud sync; a frame lends a picture layer its own picture plate; its plates as
//      templates; Cloud sync leaves these files alone.
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), crypto = require('crypto'), { JSDOM } = require('jsdom');
const relay = require('../relay'), build = require('../tools/build-everyday.js'), { FAMILIES } = require('../tools/everyday-art.js');
const ROOT = path.join(__dirname, '..'), PACK = path.join(ROOT, 'overlays', 'everyday'), LOOKS = path.join(ROOT, 'looks', 'everyday');
const src = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8'), MARK = '  let presets=loadPresets();', html = src.replace(MARK, () => '  window.__ev=(c)=>eval(c);\n' + MARK);
let pass = 0, fail = 0; const errors = [], J = JSON.stringify, ok = (n, c, x) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || x === undefined ? '' : '   -> ' + (typeof x === 'string' ? x : J(x)).slice(0, 600))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < (ms || 15000);) { let x = false; try { x = await f(); } catch (e) {} if (x) return x; await sleep(20); } return false; };
const part = async (n, f) => { try { await f(); } catch (e) { ok(n + ' ran', false, String(e && e.stack || e).slice(0, 500)); } }, listen = (s) => new Promise(r => s.listen(0, '127.0.0.1', () => r(s.address().port)));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex'), json = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), FROM = /^https:\/\/github\.com\/mrlegacy29\/lower-thirds-engine\/releases\/download\/everyday-\d+\/$/;
setTimeout(() => { ok('in time', false); process.exit(1); }, 110000).unref();

const M = json(path.join(PACK, 'media.json')), P = json(path.join(PACK, 'pack.json')), IDS = FAMILIES.flatMap(f => f.colors.map(c => f.id + '-' + c.id)), names = new Set(M.items.map(m => m.sha256 + '.' + m.ext)), files = (o) => [...new Set(J(o).match(/\/bin\/[^"]+/g) || [])].map(x => x.slice(5));

async function A() {
  ok('Ten designs in three colours, on three levels', FAMILIES.length === 10 && IDS.length === 30 && FAMILIES.every(f => ['Simple', 'Medium', 'Advanced'].includes(f.level)) && P.folders.join() === 'Simple,Medium,Advanced' && P.about.length <= 400 && !P.scenes.length);
  ok('The list: which pack, and where its files lie', M.format === 'lt-pack-media' && M.version === 1 && M.pack === 'everyday' && FROM.test(M.from) && M.from === build.FROM, M.from);
  const want = IDS.flatMap(i => ['frame-' + i, 'frame-' + i + '-video', 'plate-' + i, 'song-' + i, 'picture-' + i]);
  ok('...a still and a film of every frame, and its three plates: 150 files', M.items.length === 150 && J(M.items.map(m => m.id).sort()) === J(want.sort()));
  const bad = M.items.filter(m => !(/^[0-9a-f]{64}$/.test(m.sha256) && (m.kind === 'video' ? m.ext === 'webm' && m.mime === 'video/webm' && m.w === 1920 && m.h === 1080 && m.dur === 20 && m.loop : m.ext === 'png' && m.mime === 'image/png') && m.bytes > 2000 && m.bytes < 40e6 && m.alpha && m.name && m.group && m.item === m.id.replace(/-video$/, '')));
  ok('...each well-formed and see-through', !bad.length, bad.map(m => m.id)); ok('...the stills of the frames in 4K', M.items.filter(m => /^frame-/.test(m.id) && m.kind === 'image').every(m => m.w === 3840 && m.h === 2160));
  ok('...no two the same, by file or by name', names.size === 150 && new Set(M.items.map(m => m.name)).size === 150); ok('...none over 10 MB, so that one is here soon on a slow line too', M.items.every(m => m.bytes < 10e6));
  const th = M.items.filter(m => { try { const b = fs.readFileSync(path.join(PACK, m.thumb)); return !(m.thumb === 'thumbs/' + m.id + '.jpg' && b[0] === 0xff && b[1] === 0xd8 && b.length < 60000); } catch (e) { return true; } });
  ok('A small picture of each comes with the app, and no other', !th.length && fs.readdirSync(path.join(PACK, 'thumbs')).length === 150, th.map(m => m.id));
  ok('A look for every frame, and no other', J(fs.readdirSync(LOOKS).sort()) === J(IDS.map(i => i + '.json').sort())); const all = build.all.map(a => ({ a, l: json(path.join(LOOKS, a.id + '.json')) }));
  ok('...as the tool makes it of this list', all.every(({ a, l }) => J(l) === J(build.look(a, M.items))), all.filter(({ a, l }) => J(l) !== J(build.look(a, M.items))).map(x => x.a.id));
  ok('...with its own four files, all in the list', all.every(({ a, l }) => { const f = files(l); return f.length === 4 && f.every(n => names.has(n) && M.items.find(m => m.sha256 === n.slice(0, 64)).item.endsWith('-' + a.id)); }), files(all[0].l).length);
  ok('...on the screen, its plates over the frame, and nothing up but the frame until there is a slide', all.every(({ l }) => { const e = l.config.elements; return e[0].id === 'xFrame' && e[0].box.mediaType === 'video' && e.every(x => x.layout.x >= -60 && x.layout.y >= 0 && x.layout.x + x.layout.w <= 1980 && x.layout.y + x.layout.h <= 1080) && e.filter(x => x.source && x.source.kind === 'manual' && x.type !== 'media').every(x => x.visible === false); }));
  ok('...and the frame brings the plates for whatever comes: a verse, a song, a picture, a name, a title', all.every(({ l }) => J(l.config.elements[0].attach.map(x => x.look.ttype)) === J(['scripture', 'text', 'text', 'name', 'sermonTitle'])));
  // dark letters on a light plate, light ones on a dark plate
  const lum = (h) => { const v = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(h).slice(1).map(x => parseInt(x, 16) / 255).map(x => x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; }, con = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const weak = all.filter(({ l }) => { const s = l.config.elements[1]; return con(s.style.body.color, s.box.fill1) < 7 || con(s.style.ref.color, s.box.fill1) < 3; }).map(x => x.a.id); ok('The words read well on every plate', !weak.length, weak);
}

async function B() {
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-ever-')), file = (t) => { const b = Buffer.concat([Buffer.from(t), crypto.randomBytes(9000)]); return { b, n: sha(b) + '.png' }; }, F = [1, 2, 3, 4, 5].map(i => file('p' + i)), log = []; let down = false, wrong = '', slow = 0;
  // the release page answers with where the file lies: another address
  const store = http.createServer((q, r) => { log.push({ at: 'store', u: q.url, h: q.headers }); const f = F.find(x => q.url.startsWith('/deep/' + x.n)); if (!f) { r.writeHead(404); return r.end('no'); } setTimeout(() => { r.writeHead(200, { 'Content-Type': 'application/octet-stream' }); r.end(f.n === wrong ? Buffer.from('something else') : f.b); }, slow); }), sp = await listen(store);
  const page = http.createServer((q, r) => { log.push({ at: 'page', u: q.url, h: q.headers }); if (down) { r.writeHead(503); return r.end('down'); } r.writeHead(302, { Location: 'http://localhost:' + sp + '/deep' + q.url.replace('/r/', '/') + '?sig=1' }); r.end(); }), pp = await listen(page);
  const list = (l, from) => { fs.mkdirSync(path.join(T, 'overlays', 'everyday'), { recursive: true }); fs.writeFileSync(path.join(T, 'overlays', 'everyday', 'media.json'), J({ format: 'lt-pack-media', version: 1, pack: 'everyday', ...(from === null ? {} : { from: from || build.FROM }), items: l.map(x => ({ sha256: x.n.slice(0, 64), ext: 'png' })) })); };
  fs.writeFileSync(path.join(T, 'lt.html'), '<title>x</title>'); list(F.slice(0, 4));
  const serve = async (o) => { const dir = fs.mkdtempSync(path.join(T, 'bin-')), s = relay.createServer(path.join(T, 'lt.html'), Object.assign({ mediaDir: dir, remoteFile: path.join(dir, 'r.json') }, o)), at = 'http://127.0.0.1:' + await listen(s); return { dir, s, get: async (n, h) => { const r = await fetch(at + '/bin/' + n, { headers: h || {} }), b = Buffer.from(await r.arrayBuffer()); return { s: r.status, b, h: r.headers, j: (() => { try { return JSON.parse(b.toString()); } catch (e) { return null; } })() }; }, pull: async (b) => { const r = await fetch(at + '/bin/pull', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: J(b) }); return { s: r.status, j: await r.json().catch(() => null) }; } }; };
  const X = await serve({ packFrom: 'http://127.0.0.1:' + pp + '/r/' }), [a, b, c, d, e] = F, asked = (f) => log.filter(l => l.at === 'page' && l.u === '/r/' + f.n).length;
  let r = await X.get(a.n); ok('A picture that isn\u2019t here yet is fetched when a screen asks for it', r.s === 200 && r.b.equals(a.b) && /image\/png/.test(r.h.get('content-type')) && fs.existsSync(path.join(X.dir, a.n)), [r.s, r.j]);
  ok('...from where the release page sends it', log.length === 2 && log[1].at === 'store' && log[1].u === '/deep/' + a.n + '?sig=1', log.map(l => l.u)); ok('...and nothing of ours goes along', log.every(l => !l.h.apikey && !l.h.authorization && !l.h.cookie && !l.h['x-lt-code'] && !l.h.referer), log.map(l => Object.keys(l.h)));
  r = await X.get(a.n, { Range: 'bytes=2-5' }); ok('After that it comes from this computer, in parts too', r.s === 206 && r.b.equals(a.b.subarray(2, 6)) && log.length === 2, [r.s, log.length]);
  slow = 250; const three = await Promise.all([X.get(b.n), X.get(b.n), X.pull({ name: b.n })]); slow = 0; ok('Three who ask at once: it is fetched once', three[0].b.equals(b.b) && three[1].b.equals(b.b) && three[2].s === 200 && three[2].j.ok && asked(b) === 1, [three.map(x => x.s), asked(b)]);
  wrong = c.n; r = await X.get(c.n); ok('Something else than what its name says is not kept', r.s === 404 && !fs.existsSync(path.join(X.dir, c.n)) && !fs.readdirSync(X.dir).some(n => /part|tmp/.test(n)), [r.s, fs.readdirSync(X.dir)]); wrong = '';
  down = true; r = await X.pull({ name: d.n }); ok('The page is down: it says so', r.s >= 500 && r.j && r.j.error, r); await X.get(d.n); await X.get(d.n); ok('...and isn\u2019t asked again and again', asked(d) === 1, asked(d));
  down = false; await until(async () => (await X.get(d.n)).s === 200, 12000); ok('...but a few seconds later, by itself', fs.existsSync(path.join(X.dir, d.n)) && asked(d) === 2, asked(d));
  const n0 = log.length; r = await X.get('0'.repeat(64) + '.png'); ok('A name no list of the app has is asked for nowhere', r.s === 404 && log.length === n0); r = await X.get(e.n); ok('...nor a file on that page that isn\u2019t in the list', r.s === 404 && log.length === n0);
  list(F); await sleep(5100); r = await X.get(e.n); ok('An update brought a new list: it is read without a restart', r.s === 200 && r.b.equals(e.b), r.s); X.s.close();
  // only from this app's own releases, whatever a list says
  for (const [t, from] of [['A list without an address', null], ['...with another site\u2019s', 'https://example.com/x/'], ['...with another project\u2019s releases', 'https://github.com/someone/lower-thirds-engine/releases/download/x/'], ['...with a way out of them', build.FROM + '../../x/']]) { list(F, from); const Y = await serve({}), n = log.length; r = await Y.get(a.n); ok(t + ': nothing is fetched', r.s === 404 && log.length === n, r.s); Y.s.close(); }
  [store, page].forEach(s => { s.close(); s.closeAllConnections && s.closeAllConnections(); }); await sleep(30); fs.rmSync(T, { recursive: true, force: true });
}

async function C() {
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-ever-c-')), server = relay.createServer(path.join(ROOT, 'lt.html'), { mediaDir: T, remoteFile: path.join(T, 'r.json'), packFrom: 'http://127.0.0.1:9/' }), PORT = await listen(server), pulls = [], pushes = [], here = new Set(); let refuse = false;
  const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
    w.LT_PP_HOME = null; w.LT_SIGNIN = false; w.ResizeObserver = class { observe() {} disconnect() {} }; w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} }; w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = () => {};
    w.localStorage.setItem('pplt.view.v1', 'builder'); w.Image = class { set src(v) { this._s = v; setTimeout(() => this.onload && this.onload(), 0); } get src() { return this._s; } decode() { return Promise.resolve(); } };
    w.fetch = async (u, q) => { const x = new URL(String(u), w.location.href), at = x.pathname, say = (o, s) => ({ ok: !s, status: s || 200, headers: { get: () => 'application/json' }, json: async () => o, text: async () => J(o), blob: async () => new w.Blob([]) });
      if (at === '/bin/pull') { const b = JSON.parse(q.body); pulls.push(b); if (refuse) return say({ error: 'There is no internet connection.' }, 502); await sleep(20); here.add(b.name); return say({ ok: true, name: b.name }); } if (at === '/bin/push') { pushes.push(JSON.parse(q.body)); return say({ ok: true }); }
      if (at === '/bin') return say({ dir: T, files: [...here].map(name => ({ name, bytes: 9 })) }); if (/^\/(packs|looks\/|overlays\/)/.test(at)) { const r = await fetch('http://127.0.0.1:' + PORT + at + x.search), t = await r.text(); return { ok: r.ok, status: r.status, headers: r.headers, json: async () => JSON.parse(t), text: async () => t }; } return say({ ok: true }); };
    w.Element.prototype.animate = () => ({ cancel() {}, finished: Promise.resolve() }); w.Element.prototype.scrollIntoView = () => {}; w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
    w.console.error = (...a) => { const m = a.join(' ').slice(0, 300); if (!/getContext/.test(m)) errors.push(m); }; w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message)); } }), W = dom.window, D = W.document, ev = (c) => W.__ev(c);
  if (!await until(() => W.__ev && ev('packs&&packs.length'), 30000)) throw new Error('the page didn\u2019t start: ' + errors.join(' / ')); await ev('(async()=>{ await binLoadPackMedia(packs.find(p=>p.id==="everyday")); window.PK=packs.find(p=>p.id==="everyday"); })()'); const PK = 'window.PK';
  ok('The console knows whose files come by themselves', ev(PK + '.own') === true && ev('binPackMedia.everyday.length') === 150 && !ev('packs.filter(p=>p.own).length>1')); const rows = ev(`packLookRows(${PK}).map(r=>[r.path.slice(1).join("/"),r.t,r.v])`);
  ok('Its looks lie under Simple, Medium and Advanced', J([...new Set(rows.map(r => r[0]))]) === J(['Simple', 'Medium', 'Advanced']) && rows.length === 30 && rows.some(r => r[1] === 'Fine Line, Gold') && rows.every(r => !/ - |Everyday/.test(r[1])), rows.slice(0, 3));
  const grp = await until(() => [...D.querySelectorAll('details.sec .grp')].find(g => (g.querySelector('.gh') || {}).textContent === 'Everyday')); ok('...in the panel too, without a level before each name', !!grp && ['Simple', 'Medium', 'Advanced'].every(n => grp.textContent.includes(n)) && [...grp.querySelectorAll('.pn')].some(n => n.textContent === 'Timber & Brass, Oak'), grp && grp.textContent.slice(0, 200));
  // loading one
  const L = json(path.join(LOOKS, 'wood-oak.json')), before = J(ev('preview')); refuse = true; [...grp.querySelectorAll('.pn')].find(n => n.textContent === 'Timber & Brass, Oak').dispatchEvent(new W.MouseEvent('click', { bubbles: true })); await until(() => /internet/.test(D.body.textContent)); ok('With no internet it says so, and Preview stays as it is', /Couldn.t load that look/.test(D.body.textContent) && J(ev('preview')) === before, D.body.textContent.slice(-300));
  await sleep(300); refuse = false; pulls.length = 0; ev(`fetchPackLook(${PK},"wood-oak.json").then(async lk=>{ await packFiles(${PK},lk.config); replacePreviewWithLook(lk.config); })`); await until(() => ev('preview.elements.some(e=>e.id&&e.name==="Timber & Brass frame")'));
  ok('Loading a look gets its four pictures first, and only those', J(pulls.map(p => p.name).sort()) === J(files(L).sort()), pulls); ok('...by name alone: no key, no address, and no Cloud sync needed', pulls.every(p => Object.keys(p).join() === 'name'), pulls[0]); pulls.length = 0; await ev(`packFiles(${PK},${J(L.config)})`); ok('...the second time nothing is fetched', !pulls.length);
  await ev(`Promise.all([1,2,3].map(()=>binEnsurePack(${PK},binPackMedia.everyday[0])))`); ok('One asked for three times at once: one download', pulls.length === 1, pulls);
  // what goes with what
  const it = (id) => `binPackMedia.everyday.find(m=>m.id===${J(id)})`; ok('Each of its pictures knows its look', ['frame-silk-navy', 'frame-silk-navy-video', 'plate-silk-navy', 'song-silk-navy', 'picture-silk-navy'].every(i => ev(`pairedLook(${PK},${it(i)})`) === 'silk-navy.json'));
  const part2 = (type, pic) => ev(`(()=>{ const p=lookPartFor(${J(L.config)},${J(type)},"","",${!!pic}); return p&&(p.box||{}).mediaSrc; })()`), own = (id) => '/bin/' + M.items.find(m => m.id === id).sha256 + '.png';
  ok('A layer for the slide\u2019s picture gets the picture plate, a song the song plate, a verse the scripture plate', part2('text', true) === own('picture-wood-oak') && part2('text') === own('song-wood-oak') && part2('scripture') === own('plate-wood-oak'), [part2('text', true), part2('text'), part2('scripture')]);
  // its plates as templates
  const n0 = ev('tplAll().length'), menu = ev('(()=>{ const m=tplPackMenu()[0]; return [m.label,m.sub.map(g=>g.label),m.sub.map(g=>g.sub.length)]; })()'); ok('New template offers the plates of a ready-made frame, by level', menu[0] === 'The plates of a ready-made frame' && J(menu[1]) === J(['Simple', 'Medium', 'Advanced']) && menu[2].reduce((a, b) => a + b) === 30, menu);
  await ev(`tplPackAdd(${PK},packLookRows(${PK}).find(r=>r.t==="Stained Glass, Dawn"))`); const made = ev('tplAll().filter(t=>/^Stained Glass, Dawn/.test(t.name)).map(t=>[t.name,t.config.elements.length,t.config.elements[0].type,!!t.config.elements[0].wear,t.config.elements[0].box.mediaSrc])').sort();
  ok('...a click makes four: scripture, song, picture and name', J(made.map(m => m[0])) === J(['name', 'picture or video', 'scripture', 'song'].map(x => 'Stained Glass, Dawn: ' + x)) && ev('tplAll().length') === n0 + 4, made); ok('...each with its own plate, one layer, and it stays that whatever frame is up', made.every(m => m[1] === 1 && !m[3]) && made[1][4] === own('picture-glass-dawn') && made[2][4] === own('plate-glass-dawn') && made[0][4] === own('song-glass-dawn'), made);
  await ev(`tplPackAdd(${PK},packLookRows(${PK}).find(r=>r.t==="Stained Glass, Dawn"))`); ok('...a second click makes no second set', ev('tplAll().length') === n0 + 4);
  ok('Nothing of the pack was sent anywhere', !pushes.length, pushes); ok('No errors on the page', !errors.length, errors.slice(0, 3)); W.close(); server.close(); await sleep(30); fs.rmSync(T, { recursive: true, force: true });
}

(async () => { if (src.split(MARK).length !== 2) throw new Error('the place for the test\u2019s own line moved'); await part('A', A); await part('B', B); await part('C', C);
  console.log('\nEVERYDAY RESULT  pass=' + pass + '  fail=' + fail); process.exit(fail ? 1 : 0); })().catch(e => { console.log('**FAIL**  ' + (e && e.stack || e)); process.exit(1); });
