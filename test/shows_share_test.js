// SHOWS, a file to share: a presentation, or a playlist, with everything it needs, in one file; and that file taken
// in on another computer.
//
// Checked here, with a store of media for each computer (as relay.js keeps it, by what is in the file):
//   - what goes in: the presentations, their pictures, videos and sounds, themes, and the macros, props, messages and
//     timers they use, and Builder's looks they are drawn with (shows_builder_looks_test), and
//     nothing else: no equipment, screens or Planning Center;
//   - the file is a plain zip that any program can open;
//   - on a computer that has nothing of it: all of it, in one step that Undo takes back;
//   - on one that has it already: nothing twice; one that was changed there is left alone, the other comes beside it;
//   - a theme or a sound of the same name but another look; this church's own macro of that name is the one used;
//   - into a playlist; several at once; a picture that is missing or damaged, a file that was cut off, somebody else's
//     zip, a newer version: said in words, and nothing half done.
const fs = require('fs'), path = require('path'), os = require('os'), cr = require('crypto'), { execFileSync } = require('child_process'), { JSDOM } = require('jsdom');
const ROOT = path.join(__dirname, '..'), html = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8'), File = globalThis.File || require('buffer').File;
let pass = 0, fail = 0; const errors = [], J = JSON.stringify;
const ok = (n, c, x) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || x === undefined ? '' : '   -> ' + J(x))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < (ms || 6000);) { let x = false; try { x = f(); } catch (e) {} if (x) return true; await sleep(10); } return false; };
const sha = (b, ext) => cr.createHash('sha256').update(b).digest('hex') + '.' + ext;

function boot(doc, store, bin) { const saved = []; store = store || new Map();
  const seed = { 'pplt.shows.v1': doc, 'pplt.view.v1': 'shows', 'pplt.showsui.v1': { pres: '', list: '' } }; if (bin) seed['pplt.bin.v1'] = bin;
  const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
    w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} disconnect() {} }; w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
    w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = (m) => errors.push('alert: ' + m); Object.assign(w, { Blob, File, DecompressionStream, Response, TextDecoder, TextEncoder });
    w.fetch = async (u, q) => { u = String(u); let j = {}; const m = /\/bin\/([0-9a-f]{64}\.\w+)$/.exec(u); if (m) { const b = store.get(m[1]); return { ok: !!b, status: b ? 200 : 404, blob: async () => new Blob([b || '']), json: async () => ({}), text: async () => '' }; }
      if (/\/bin$/.test(u)) j = { files: [...store].map(([name, b]) => ({ name, bytes: b.length })), dir: '/x' };
      if (/\/bin\/upload/.test(u)) { const b = Buffer.from(await new Response(q.body).arrayBuffer()), n = sha(b, /ext=(\w+)/.exec(u)[1]); store.set(n, b); j = { name: n, bytes: b.length }; }
      return { ok: true, status: 200, json: () => Promise.resolve(j), text: () => Promise.resolve(J(j)) }; };
    w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; }; ['play', 'pause', 'load'].forEach(k => { w.HTMLMediaElement.prototype[k] = () => Promise.resolve(); });
    w.URL.createObjectURL = (b) => { saved.push({ b }); return 'blob:x' + saved.length; }; w.URL.revokeObjectURL = () => {}; w.HTMLAnchorElement.prototype.click = function () { if (this.download) saved[saved.length - 1].name = this.download; };
    w.console.error = (...a) => errors.push(a.join(' ').slice(0, 300)); w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message)); Object.keys(seed).forEach(k => w.localStorage.setItem(k, J(seed[k]))); } });
  const W = dom.window; W.Audio = class { set src(v) { setTimeout(() => { this.duration = 200; if (this.onloadedmetadata) this.onloadedmetadata(); }, 1); } play() { return Promise.resolve(); } pause() {} load() {} addEventListener() {} removeAttribute() {} }; W.Image = class { set src(v) { setTimeout(() => this.onload && this.onload(), 0); } get naturalWidth() { return 40; } get naturalHeight() { return 40; } }; W.HTMLCanvasElement.prototype.getContext = () => null; W.createImageBitmap = async () => { throw new Error('no pictures here'); };
  const C = { W, D: W.document, store, saved, get T() { return W.ltShows; }, toast: () => [...W.document.querySelectorAll('.sh-toast, #shToast, .toast')].map(n => n.textContent).join(' | '), click: (n) => n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true })),
    // the file as another computer would get it
    share: async (ids, l) => { const n = saved.length; await C.T.share.save(ids, l); if (saved.length === n) return null; const s = saved[saved.length - 1]; return { name: s.name, buf: Buffer.from(await s.b.arrayBuffer()) }; },
    take: (f, l) => C.T.share.take([].concat(f).map(x => new File([x.buf], x.name)), l || '') };
  return C; }

const pic = Buffer.from('a picture of snow'), sky = Buffer.from('a picture of the sky'), film = Buffer.from('a video '.repeat(4000)), song = Buffer.from('a sound'), other = Buffer.from('not used at all');
const PIC = sha(pic, 'png'), SKY = sha(sky, 'jpg'), FILM = sha(film, 'mp4'), SONG = sha(song, 'mp3'), OTHER = sha(other, 'png'), item = (file, name, kind) => ({ id: 'b' + file.slice(0, 6), file, name, kind, bytes: 1, folder: '', tags: [] });
const THEME = { id: 'tw', name: 'Warm', color: '#FFEEDD', bg: { src: '/bin/' + SKY, type: 'image', name: 'Sky' } };
const HAS = { v: 1, folders: [{ id: 'f1', name: 'Songs' }], themes: [THEME, { id: 'tx', name: 'Cold' }], props: [{ id: 'o1', name: 'Logo', text: 'L' }, { id: 'o9', name: 'Not used', text: 'N' }], msgs: [], timers: [{ id: 'ti', name: 'Start', kind: 'down', secs: 60 }], gear: [{ id: 'gd', name: 'Lights', kind: 'desk', p: 'eos', l: 1, host: '10.0.0.9', port: 8000, cmds: [] }], cals: [],
  audio: [{ id: 'au', name: 'Track 1', file: SONG, bytes: 7, dur: 200 }, { id: 'av', name: 'Not used', file: SONG.replace(/^.{4}/, 'ffff'), bytes: 7, dur: 200 }], macros: [{ id: 'm1', name: 'Walk in', steps: [{ do: 'prop', id: 'o1', on: true }, { do: 'timer', id: 'ti', act: 'start' }, { do: 'audio', act: 'play', id: 'au' }] }, { id: 'm9', name: 'Not used', steps: [] }],
  pres: [{ id: 'pa', name: 'Silent Night', kind: 'song', theme: 'tw', folder: 'f1', pco: '77', groups: [{ id: 'g1', name: 'Verse 1', slides: [{ id: 'a1', text: 'Silent night', bg: { src: '/bin/' + PIC, type: 'image', name: 'Snow' } }, { id: 'a2', text: 'Holy night', mac: 'm1' }] }] },
    { id: 'pb', name: 'Welcome', kind: 'other', theme: '', groups: [{ id: 'g2', name: 'All', slides: [{ id: 'b1', text: 'Welcome', bg: { src: '/bin/' + FILM, type: 'video', name: 'Candles' } }] }] }, { id: 'pc', name: 'Not in it', kind: 'song', groups: [{ id: 'g3', name: 'V', slides: [{ id: 'c1', text: 'no' }] }] }],
  playlists: [{ id: 'l1', name: 'Christmas Eve', pco: { t: '1', p: '2' }, items: [{ id: 'h1', kind: 'header', name: 'Start' }, { id: 'i1', kind: 'pres', ref: 'pa' }, { id: 'i2', kind: 'media', name: 'Snow', media: { src: '/bin/' + PIC, type: 'image', name: 'Snow' } }, { id: 'i3', kind: 'pres', ref: 'pb' }, { id: 'i4', kind: 'pres', ref: 'pa' }] }] };
const STORE = () => new Map([[PIC, pic], [SKY, sky], [FILM, film], [SONG, song], [OTHER, other]]), BIN = { v: 1, folders: [], items: [item(PIC, 'Snow', 'image'), item(SKY, 'Sky', 'image'), item(FILM, 'Candles', 'video'), item(OTHER, 'Secret', 'image')] };
const NONE = (o) => Object.assign({ v: 1, folders: [], themes: [], props: [], msgs: [], timers: [], macros: [], audio: [], pres: [{ id: 'mine', name: 'Mine', kind: 'song', groups: [{ id: 'gm', name: 'V', slides: [{ id: 'm1', text: 'Mine' }] }] }], playlists: [{ id: 'lm', name: 'Ours', items: [{ id: 'im', kind: 'pres', ref: 'mine' }] }] }, o);

(async () => {
  const A = boot(HAS, STORE(), BIN); await until(() => A.T && A.D.getElementById('shGrid')); await sleep(60);

  /* ---- what goes in ---- */
  let s = A.T.share.of(['pa']); const ids = (k) => (s.doc[k] || []).map(x => x.id).join(); ok('A presentation with its theme, and the macro it runs with all that needs', ids('pres') === 'pa' && ids('themes') === 'tw' && ids('macros') === 'm1' && ids('props') === 'o1' && ids('timers') === 'ti' && ids('audio') === 'au', s.doc);
  ok('...its pictures and sounds, its theme\'s too, and no others', s.files.map(f => f.file).sort().join() === [PIC, SKY, SONG].sort().join() && s.files.find(f => f.file === PIC).name === 'Snow', s.files);
  ok('No equipment, screens, folders or Planning Center', !s.doc.gear && !s.doc.screens && !s.doc.folders && !/10\.0\.0\.9|"pco"/.test(J(s.doc)) && s.doc.pres[0].folder === '', Object.keys(s.doc)); ok('...and what is here isn\'t touched', A.T.doc().pres[0].pco === '77' && A.T.doc().pres[0].folder === 'f1');
  s = A.T.share.of(['pa', 'pb'], 'l1'); ok('A playlist: with each presentation once', ids('pres') === 'pa,pb' && s.doc.playlists[0].items.length === 5 && !s.doc.playlists[0].pco && s.files.length === 4, s);

  // from the menus, by hand
  const menu = async (n) => { n.dispatchEvent(new A.W.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 40 })); await sleep(20); const it = (re) => [...A.D.querySelectorAll('.ctx-menu button.ctx-it')].find(x => re.test(x.textContent)), g = it(/^Save, print or share/); if (g) { A.click(g); await sleep(20); } const b = it(/^Share as a file/); if (b) A.click(b); return !!b; };
  ok('In a presentation\'s menu', await menu([...A.D.querySelectorAll('[data-pres]')].find(n => /Silent Night/.test(n.textContent)) || A.D.body), [...A.D.querySelectorAll('[data-pres],[data-list],.sh-row')].slice(0, 6).map(n => n.outerHTML.slice(0, 160)));
  await until(() => A.saved.length && A.saved[0].name); ok('The file has its name', A.saved[0] && A.saved[0].name === 'Silent Night.ltshow', A.saved.map(x => x.name)); await until(() => /is in a file now/.test(A.toast())); ok('It says what to do with it', /drop it on Shows/.test(A.toast()), A.toast());
  const one = { name: 'Silent Night.ltshow', buf: Buffer.from(await A.saved[0].b.arrayBuffer()) }, all = await A.share(['pa', 'pb'], 'l1'); ok('The playlist\'s too', all && all.name === 'Christmas Eve.ltshow', all && all.name);
  { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ltshare-')), f = path.join(d, 'x.zip'); fs.writeFileSync(f, all.buf); let t = null; try { t = execFileSync('unzip', ['-t', f], { encoding: 'utf8' }); } catch (e) { t = e.code === 'ENOENT' ? 'none' : 'bad: ' + e.stdout; } ok('Any zip program can open it, and finds it whole', t === 'none' || /No errors detected/.test(t), t); fs.rmSync(d, { recursive: true, force: true }); }

  /* ---- on a computer that has nothing of it ---- */
  let B = boot(NONE()); await until(() => B.T && B.D.getElementById('shGrid')); await sleep(40); const was = J(B.T.doc()); await B.take(all); let d = B.T.doc();
  ok('All of it is there', d.pres.map(p => p.name).join() === 'Mine,Silent Night,Welcome' && d.playlists.map(l => l.name).join() === 'Ours,Christmas Eve' && d.themes.some(t => t.id === 'tw') && d.macros.length === 1 && d.props.length === 1 && d.timers.length === 1 && d.audio.length === 1, [d.pres.map(p => p.name), d.playlists.map(l => l.name)]);
  { const l = d.playlists[1], by = new Map(d.pres.map(p => [p.id, p])); ok('...the playlist in its order, pointing at them', l.items.map(i => i.kind === 'pres' ? by.get(i.ref).name : i.name || i.kind).join() === 'Start,Silent Night,Snow,Welcome,Silent Night', l.items); const p = d.pres[1]; ok('...slides, theme and macro still belong together', p.theme === 'tw' && p.groups[0].slides[1].mac === 'm1' && d.macros[0].steps.map(x => x.id).join() === 'o1,ti,au', [p, d.macros]); }
  ok('Every file arrived, byte for byte', [PIC, SKY, FILM, SONG].every(f => B.store.has(f)) && B.store.get(FILM).equals(film) && !B.store.has(OTHER), [...B.store.keys()].map(k => k.slice(0, 6)));
  ok('The playlist is open, and it says so', /Imported the playlist .Christmas Eve.: 5 items/.test(B.toast()) && B.T.ui().mid === d.playlists[1].id, [B.toast(), B.T.ui().mid]); const inBin = () => { const b = JSON.parse(B.W.localStorage.getItem('pplt.bin.v1')); return b.items.map(i => i.name).sort().join() === 'Candles,Sky,Snow' && b.folders.map(f => f.name).join() === 'Shared,Christmas Eve'; }; ok('Its pictures are in the Media bin, in a folder of its own', await until(inBin), Object.keys(B.W.localStorage));
  B.T.undo(); ok('One Undo takes it all back', J(Object.assign(B.T.doc(), { rev: 0 })) === J(Object.assign(JSON.parse(was), { rev: 0 })), B.T.doc()); B.T.redo(); d = B.T.doc();

  /* ---- again, and changed ---- */
  await B.take(all); d = B.T.doc(); ok('The same file again: the presentations aren\'t there twice', d.pres.length === 3 && d.playlists.map(l => l.name).join() === 'Ours,Christmas Eve,Christmas Eve 2' && d.themes.filter(t => t.name === 'Warm').length === 1 && d.macros.length === 1 && /2 of them in the library already/.test(B.toast()), [d.pres.map(p => p.name), d.playlists.map(l => l.name), B.toast()]);
  await B.take(one); ok('Just the one: it opens the one that is there', B.T.doc().pres.length === 3 && /is in the library already/.test(B.toast()) && B.T.ui().pres === 'pa', [B.toast(), B.T.ui().pres]);
  await B.take(one, 'lm'); ok('...into a playlist: it is added there', B.T.doc().playlists[0].items.map(i => i.ref).join() === 'mine,pa', B.T.doc().playlists[0].items);
  { const x = B.T.doc(); x.pres.find(p => p.id === 'pa').groups[0].slides[0].text = 'Changed here'; B.T.set(x); await B.take(one); const y = B.T.doc(), n = y.pres.filter(p => /^Silent Night/.test(p.name)); ok('Changed on this computer since: that one stays, the other comes beside it', n.length === 2 && n[0].groups[0].slides[0].text === 'Changed here' && n[1].name === 'Silent Night 2' && n[1].id !== 'pa' && n[1].groups[0].slides[0].text === 'Silent night', n.map(p => [p.id, p.name, p.groups[0].slides[0].text])); }

  /* ---- a church with things of its own ---- */
  const C = boot(NONE({ themes: [{ id: 'q1', name: 'Warm', color: '#000001' }], macros: [{ id: 'q2', name: 'walk in', steps: [{ do: 'clear', what: 'props' }] }], audio: [{ id: 'q3', name: 'Track 1', file: OTHER.replace('.png', '.mp3'), bytes: 3, dur: 9 }], props: [{ id: 'q4', name: 'Logo', text: 'Theirs' }] })); await until(() => C.T && C.D.getElementById('shGrid')); await sleep(40); await C.take([one, { name: 'words.txt', buf: Buffer.from('Verse 1\nJust words') }], 'lm'); d = C.T.doc(); { const p = d.pres.find(x => x.name === 'Silent Night'), t = d.themes.find(x => x.id === p.theme);
    ok('A theme of the same name that looks different: both are kept', d.themes.map(x => x.name).join() === 'Warm,Warm 2' && t.name === 'Warm 2' && t.color === '#FFEEDD', d.themes.map(x => [x.id, x.name, x.color])); ok('A macro of the same name: this church\'s own is the one it runs', d.macros.length === 1 && p.groups[0].slides[1].mac === 'q2', [d.macros, p.groups[0].slides[1]]); ok('Two different sounds of the same name', d.audio.length === 2, d.audio); ok('With other files beside it, into the playlist', d.playlists[0].items.length === 3 && d.pres.length === 3, d.playlists[0].items); }

  /* ---- what isn't right ---- */
  const D = boot(NONE()); await until(() => D.T && D.D.getElementById('shGrid')); await sleep(40); const bad = async (n, buf, re) => { const w = J(D.T.doc().pres); await D.take({ name: 'X.ltshow', buf }); ok(n, J(D.T.doc().pres) === w && re.test(D.toast()), D.toast()); };
  await bad('Cut off on the way', all.buf.subarray(0, all.buf.length - 500), /didn.t arrive whole/); await bad('Not one of these at all', Buffer.from('hello'), /isn.t a file shared from this app/);
  const mk = async (l) => Buffer.from(await (await D.T.share.zip(l.map(([name, b]) => ({ name, blob: new Blob([b]) })))).arrayBuffer()); await bad('Somebody else\'s zip', await mk([['readme.txt', 'x']]), /isn.t a file shared/); await bad('From a newer version', await mk([['show.json', J({ app: 'lower-thirds-engine', kind: 'show', v: 2, doc: {} })]]), /newer version/);
  { const j = { app: 'lower-thirds-engine', kind: 'show', v: 1, name: 'Hurt', doc: A.T.share.of(['pa']).doc, media: A.T.share.of(['pa']).files }; await D.take({ name: 'Hurt.ltshow', buf: await mk([['show.json', J(j)], ['media/' + PIC, 'something else'], ['media/../../etc/x.png', 'no'], ['media/' + SONG, song]]) }); ok('A picture that is damaged, and one that isn\'t in it: the rest comes, and it says so', D.T.doc().pres.length === 2 && !D.store.has(PIC) && /Some things on the slides didn.t come/.test(D.toast()), [D.toast(), D.T.doc().pres.length]); D.click([...D.D.querySelectorAll('button')].find(b => b.textContent === 'See what')); await sleep(20); const t = D.D.querySelector('.lt-ask').textContent; ok('...which ones', /Snow.*didn.t arrive whole/.test(t) && /Sky.*wasn.t in the file/.test(t), t); }
  { A.store.delete(FILM); const f = await A.share(['pb']); ok('A video that isn\'t on this computer: the file is made, and it says so', f && f.buf.length < 5000 && /aren.t|isn.t on this computer/.test(A.toast()), A.toast()); }
  { const l = await A.T.share.open(new File([all.buf], 'x')); ok('Names of any language', l.has('show.json') && l.has('media/' + PIC)); const z = await A.T.share.zip([{ name: 'Año nuevo – 新年.txt', blob: new Blob(['x']) }]); ok('...in the zip too', (await A.T.share.open(z)).names()[0] === 'Año nuevo – 新年.txt'); }

  ok('No errors', !errors.length, errors.slice(0, 5)); console.log('SHOWS SHARE RESULT  pass=' + pass + '  fail=' + fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  the suite stopped: ' + (e && e.stack || e)); process.exit(1); });
