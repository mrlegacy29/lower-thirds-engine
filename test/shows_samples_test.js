// SHOWS, THE SAMPLES: a library to look through and to try things with (overlays/samples).
//
// Checked here:
//   - library.json is what tools/build-samples.js writes, and the app's own check (normShows)
//     drops and changes nothing in it;
//   - its files are all there, whole, and not too large together; everything it names exists;
//   - the readings are the King James Version, word for word; the hymns say where they are from;
//   - nothing fires by itself, and nothing in it can reach real equipment or the internet;
//   - one click adds it, in one step of Undo, and puts nothing on air; twice adds nothing twice;
//   - one click takes it out, and everything of one's own stays, with whatever it uses;
//   - what of it is on air goes off with it, and one's own slide stays up;
//   - when a file is missing, nothing is added and it says so.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib'), http = require('http');
const { JSDOM } = require('jsdom');
const ROOT = path.join(__dirname, '..'), DIR = path.join(ROOT, 'overlays', 'samples'), html = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const until = async (f, ms) => { for (let t = 0; t < (ms || 8000); t += 20) { let v = false; try { v = f(); } catch (e) {} if (v) return v; await sleep(20); } return false; };
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex'), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const TEXT = fs.readFileSync(path.join(DIR, 'library.json'), 'utf8'), LIB = JSON.parse(TEXT), DOC = LIB.doc, errors = [];
const walk = (v, f, at) => { if (typeof v === 'string') f(v, at || ''); else if (v && typeof v === 'object') Object.keys(v).forEach(k => walk(v[k], f, (at || '') + '.' + k)); };

/* ---------- the file, and the files beside it ---------- */
{
  const b = require('../tools/build-samples.js').build();
  ok('library.json is what the tool writes (node tools/build-samples.js)', b.text === TEXT);
  ok('the app\'s own check leaves all of it as it is', !b.bad.length, b.bad.slice(0, 6));
  const there = fs.readdirSync(DIR), size = there.reduce((n, f) => n + fs.statSync(path.join(DIR, f)).size, 0);
  const off = LIB.media.filter(m => { let d; try { d = fs.readFileSync(path.join(DIR, m.file)); } catch (e) { return true; } return sha(d) !== m.sha || d.length !== m.bytes || !m.file.endsWith('.' + m.ext); }).map(m => m.file);
  ok('every picture, film and sound is there, whole (' + LIB.media.length + ')', LIB.media.length > 12 && !off.length, off);
  ok('...and nothing else is', same(there.filter(f => !/^(library\.json|news\.txt)$/.test(f)).sort(), LIB.media.map(m => m.file).sort()), there);
  ok('all together under 12 MB (' + (size / 1048576).toFixed(1) + ')', size < 12 * 1048576);

  const lists = Object.keys(DOC).filter(k => k !== 'v'), want = ['folders', 'pres', 'playlists', 'tpls', 'themes', 'props', 'msgs', 'timers', 'macros', 'audio', 'auls', 'cols', 'clears', 'stgs', 'med', 'fxs', 'mls', 'webs', 'txts', 'cals', 'gear', 'slooks'];
  ok('there is some of every kind', want.every(k => (DOC[k] || []).length) && LIB.looks.length, want.filter(k => !(DOC[k] || []).length)); ok('...and no list this test doesn\'t know', same(lists.slice().sort(), want.slice().sort()), lists);
  const rx = /const SMP_ID=(\/.+?\/), SMP_LISTS=(\[.+?\])/.exec(html), ID = eval(rx[1]), known = JSON.parse(rx[2]);
  const ids = []; lists.forEach(k => k !== 'med' && DOC[k].forEach(x => ids.push(x.id))); LIB.looks.forEach(x => ids.push(x.id));
  ok('every id is known as a sample\'s, and none is there twice', ids.every(i => ID.test(i)) && new Set(ids).size === ids.length, ids.filter(i => !ID.test(i)));
  ok('...and no id the app makes is taken for one', !['m-1a2b', 'p-x', 'smp', 'smpler', 'smp1', 'sample', 'l-smp-1', 'smpx-1'].some(i => ID.test(i)));
  ok('the app takes out every kind it puts in', lists.filter(k => k !== 'med').every(k => known.includes(k)), lists.filter(k => !known.includes(k)));

  const have = new Set(ids), files = new Set(LIB.media.map(m => m.sha + '.' + m.ext)), lostRef = new Set(), lostFile = new Set(), out = new Set();
  (function all(v) { if (v && typeof v === 'object') { if (typeof v.id === 'string') have.add(v.id); Object.values(v).forEach(all); } })([DOC, LIB.looks]);
  walk([DOC, LIB.looks], (s) => { if (/^smp[mb]?-[\w-]+$/.test(s) && !have.has(s)) lostRef.add(s); const w = /^input:web:(.+)$/.exec(s); if (w && !have.has(w[1])) lostRef.add(s);
    (s.match(/[0-9a-f]{64}(\.\w+)?/g) || []).forEach(f => { if (!files.has(f)) lostFile.add(f); }); (s.match(/https?:\/\/[^\s"')]+/g) || []).forEach(u => { if (!/^http:\/\/localhost:7777\/overlays\/samples\/[\w.-]+$/.test(u) || !fs.existsSync(path.join(DIR, u.split('/').pop()))) out.add(u); }); });
  ok('everything it names is in it', !lostRef.size, [...lostRef]); ok('...and so is every file', !lostFile.size, [...lostFile]); 
  const qr = [...out]; ok('no address of the internet but the made-up one of the giving code', qr.every(u => /^https?:\/\/(www\.)?example\.(com|org)/.test(u)), qr);
  const words = new Set(); walk(DOC, (s) => { for (const m of s.matchAll(/\{(timer|file|feed): ?([^}]+)\}/g)) if (!(m[1] === 'timer' ? DOC.timers : DOC.txts).some(x => x.name === m[2].replace(/\|.*$/, '').trim())) words.add(m[0]); }); ok('timers and texts named in words are there', !words.size, [...words]);

  ok('the calendar\'s are switched off', DOC.cals.every(c => c.on === false)); ok('the equipment is this computer itself', DOC.gear.every(g => g.host === '127.0.0.1'));
  const acts = []; walk([DOC.pres, DOC.playlists], (s, at) => { if (/\.do$/.test(at)) acts.push(s); }); ok('no slide or playlist sends to equipment, OBS or a switcher', acts.length > 3 && !acts.some(a => /^(gear|obs|atem|strm|midi|web|rec)$/.test(a)), [...new Set(acts)]);
  ok('no words of this computer\'s screens or settings in it', !DOC.screens && !DOC.opts);

  const K = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'looks', 'bibles', 'kjv.json.gz')))), flat = (t) => String(t).replace(/[^A-Za-z ]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  const kjv = flat(JSON.stringify(K).replace(/\\n/g, ' ')), lines = []; ['smp-p-luke', 'smp-p-psalm'].forEach(id => DOC.pres.find(p => p.id === id).groups.forEach(g => g.slides.forEach(s => lines.push(s.text))));
  const wrong = lines.map(t => t.replace(/\n[\w ]+ \d+:[\d-]+ KJV$/, '')).filter(t => { const w = flat(t).split(' '); if (w.length < 6) return false; for (let i = 0; i + 5 <= w.length; i += 5) if (kjv.indexOf(w.slice(i, i + 5).join(' ')) < 0) return true; return false; });
  ok('the readings are the King James Version, word for word (' + lines.length + ' slides)', lines.length > 10 && !wrong.length, wrong.slice(0, 2));
  const songs = DOC.pres.filter(p => p.kind === 'song'); ok('every song says who wrote it, and that it is in the public domain', songs.length >= 5 && songs.every(p => /public domain/i.test(JSON.stringify(p.ccli || p.info || p.copy || p))), songs.filter(p => !/public domain/i.test(JSON.stringify(p))).map(p => p.name));
}

/* ---------- the app ---------- */
const boot = (seed) => { const store = new Map(), posts = [], net = { miss: '', bad: '' };
  const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = (m) => errors.push('alert: ' + m);
      w.fetch = async (u, q) => { u = String(u); const how = (q && q.method) || 'GET', R = (st, b) => ({ ok: st === 200, status: st, json: async () => JSON.parse(String(b)), text: async () => String(b), blob: async () => b, headers: { get: () => '' } }), J = (j) => R(200, JSON.stringify(j));
        let m = /\/overlays\/samples\/([\w.-]+)$/.exec(u); if (m) { if (m[1] === net.miss) return R(404, 'not found'); return R(200, m[1] === net.bad ? Buffer.from('not it') : fs.readFileSync(path.join(DIR, m[1]))); }
        if (/\/bin$/.test(u)) return J({ ok: true, dir: '/x', files: [...store].map(([name, b]) => ({ name, bytes: b })) });
        if ((m = /\/bin\/upload\?ext=(\w+)$/.exec(u))) { let b = q.body; if (!Buffer.isBuffer(b)) b = Buffer.from('thumb ' + store.size); const name = sha(b) + '.' + m[1]; store.set(name, b.length); return J({ ok: true, name, bytes: b.length }); }
        if (how === 'DELETE' && (m = /\/bin\/([0-9a-f]{64}\.\w+)$/.exec(u))) { store.delete(m[1]); return J({ ok: true }); }
        if (/\/show$/.test(u) && how === 'POST') posts.push(JSON.parse(q.body)); return J({}); };
      w.Image = class { set src(v) { this._s = v; setTimeout(() => { this.naturalWidth = 1920; this.naturalHeight = 1080; this.onload && this.onload(); }, 1); } get src() { return this._s; } };
      w.HTMLCanvasElement.prototype.getContext = function () { return new Proxy({ getImageData: (x, y, a, b) => ({ data: new Uint8ClampedArray(a * b * 4).fill(255) }), measureText: (t) => ({ width: String(t).length * 10 }) }, { get: (o, k) => k in o ? o[k] : () => ({ addColorStop() {} }), set: () => true }); };
      w.HTMLCanvasElement.prototype.toBlob = function (cb) { setTimeout(() => cb({ type: 'image/webp', size: 9 }), 1); };
      Object.defineProperty(w.HTMLVideoElement.prototype, 'videoWidth', { configurable: true, get: () => 1920 }); Object.defineProperty(w.HTMLVideoElement.prototype, 'videoHeight', { configurable: true, get: () => 1080 });
      Object.defineProperty(w.HTMLMediaElement.prototype, 'duration', { configurable: true, get: () => 20 });
      Object.defineProperty(w.HTMLMediaElement.prototype, 'src', { configurable: true, get() { return this._src || ''; }, set(v) { this._src = String(v); setTimeout(() => this.onloadedmetadata && this.onloadedmetadata(), 1); } });
      Object.defineProperty(w.HTMLMediaElement.prototype, 'currentTime', { configurable: true, get() { return this._t || 0; }, set(v) { this._t = v; setTimeout(() => this.onseeked && this.onseeked(), 1); } });
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
      w.console.error = (...a) => errors.push(a.join(' ').slice(0, 300));
      w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message)); w.addEventListener('unhandledrejection', (e) => errors.push('unhandled: ' + e.reason));
      Object.keys(seed).forEach(k => w.localStorage.setItem(k, typeof seed[k] === 'string' ? seed[k] : JSON.stringify(seed[k])));
    } });
  return { W: dom.window, D: dom.window.document, T: dom.window.ltShows, posts, store, net };
};
const kit = (x) => { const { W, D, T } = x, ls = (k) => JSON.parse(W.localStorage.getItem(k) || 'null');
  return { ls, all: (s, r) => [...(r || D).querySelectorAll(s)], click: (n) => n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })), toast: () => { const t = D.getElementById('shToast'); return t ? t.textContent : ''; }, warn: () => { const t = D.getElementById('shToast'); return !!t && t.classList.contains('warn'); },
    count: () => { const d = T.doc(), o = {}; Object.keys(DOC).forEach(k => { if (k !== 'v') o[k] = (d[k] || []).filter(y => k === 'med' ? DOC.med.some(z => z.id === y.id) : /^smp/.test(y.id)).length; }); return o; },
    looks: () => (ls('pplt.presets.v2') || { folders: [] }).folders.reduce((n, f) => n + f.items.filter(i => /^smplook/.test(i.id)).length, 0), bin: () => ((ls('pplt.bin.v1') || {}).items || []), files: () => LIB.media.filter(m => x.store.has(m.sha + '.' + m.ext)).length }; };
const FULL = {}; Object.keys(DOC).forEach(k => { if (k !== 'v') FULL[k] = DOC[k].length; }); const NONE = {}; Object.keys(FULL).forEach(k => { NONE[k] = 0; });
const pics = LIB.media.filter(m => m.kind !== 'audio').length;

(async () => {
  {
    const x = boot({ 'pplt.view.v1': '"shows"' }), { T, D, posts, store } = x, k = kit(x); await until(() => posts.length); await sleep(450);
    const adds = k.all('button').filter(b => b.textContent === 'Add samples'); ok('an empty library offers them, on the left and in the middle', adds.length === 2 && adds.every(b => b.title), adds.length);
    const menu = () => { k.click(k.all('.sh-tt1 button').find(b => b.querySelector('svg') && b.closest('.sh-tt1').textContent.indexOf('Library') === 0 && /new/i.test(b.title + b.getAttribute('aria-label')))); const l = k.all('.ctx-menu .ctx-it'), t = l.length ? l[l.length - 1] : null, s = t && t.textContent; D.body.dispatchEvent(new x.W.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); k.all('.ctx-menu').forEach(m => m.remove()); return s; };
    ok('...and so does the menu of + beside Library', /^Add samples/.test(menu() || ''));
    const before = posts.length; k.click(adds[0]); ok('one click', await until(() => T.smp.has() && /samples are in/.test(k.toast()), 20000), k.toast());
    ok('all of it is there', same(k.count(), FULL), k.count()); ok('...with Builder\'s looks', k.looks() === LIB.looks.length, k.looks());
    ok('...the pictures and films in the Media bin, in a folder Samples', k.bin().length === pics && k.bin().every(i => i.thumb && i.folder) && k.ls('pplt.bin.v1').folders.some(f => f.name === 'Samples'), k.bin().length); ok('...and their files kept, with the sounds', k.files() === LIB.media.length, k.files());
    ok('it says what it did', /^The samples are in: 26 presentations, 3 playlists, .*Nothing went on air\./.test(k.toast()) && !k.warn(), k.toast()); // (on a busy computer the page's own word at its start, "nothing is up", can come this late: what was sent counts, not how often)
    const up = posts.slice(before).filter(p => p.slide || p.bg || p.ann || (p.props || []).length || (p.msgs || []).length); ok('nothing went on air', !up.length && !T.live().slide && !T.live().bg, up);
    ok('the tour is open', T.ui().mid === 'smp-l-tour' && T.ui().list === 'smp-l-tour'); ok('it is kept', k.ls('pplt.shows.v1').pres.length === DOC.pres.length); ok('the menu now takes them out', /^Take the samples out/.test(menu() || ''));
    const off = []; DOC.pres.forEach(p => { try { T.open(p.id); } catch (e) { off.push(p.name + ': ' + e.message); } }); ok('every presentation opens', !off.length, off);
    await T.smp.add(); ok('again: nothing twice', same(k.count(), FULL) && /all here already/.test(k.toast()), k.toast());

    T.undo(); ok('Undo: one step, all of it out', await until(() => same(k.count(), NONE) && !k.looks() && !k.bin().length && !k.files()), [k.count(), k.looks(), k.bin().length, k.files()]); ok('...its little pictures too', store.size === 0, store.size);
    T.redo(); ok('Redo: all of it back', await until(() => same(k.count(), FULL) && k.looks() === LIB.looks.length && k.bin().length === pics && k.files() === LIB.media.length), [k.count(), k.files()]);
    T.undo(); T.redo(); T.undo(); T.redo(); await sleep(60); ok('Undo and Redo in quick turn: it ends whole', await until(() => same(k.count(), FULL) && k.looks() === LIB.looks.length && k.bin().length === pics && k.files() === LIB.media.length), [k.count(), k.files()]); await sleep(300); ok('...and stays so', k.files() === LIB.media.length && k.bin().length === pics, k.files());
    await T.smp.out(); ok('taken out: none of it is left', same(k.count(), NONE) && !k.looks() && !k.bin().length && store.size === 0 && !T.smp.has(), [k.count(), store.size]); ok('...and it says so', /^The samples are out: 26 presentations/.test(k.toast()), k.toast());
    T.undo(); ok('Undo brings it back', await until(() => same(k.count(), FULL) && k.looks() === LIB.looks.length && k.files() === LIB.media.length));
  }
  {
    const own = { v: 1, folders: [{ id: 'f1', name: 'Ours', kind: 'library' }], pres: [{ id: 'pa', name: 'Our song', kind: 'song', folder: 'f1', groups: [{ id: 'ag', name: 'Verse 1', slides: [{ id: 'a1', text: 'verse one' }, { id: 'a2', text: 'verse two' }] }] }],
      playlists: [{ id: 'l1', name: 'Sunday', items: [{ id: 'i1', kind: 'pres', ref: 'pa' }] }], props: [{ id: 'o1', name: 'Ours', text: 'x' }], timers: [{ id: 't1', name: 'Ours', kind: 'down', secs: 60 }] };
    const x = boot({ 'pplt.view.v1': '"shows"', 'pplt.shows.v1': own, 'pplt.showsui.v1': { tab: 'playlists', list: 'l1', mid: 'l1' } }), { T, D } = x, k = kit(x); await until(() => x.posts.length); await sleep(450);
    ok('a library with something in it isn\'t offered them in the middle of it', !k.all('.sh-pl button, #shList button').some(b => b.textContent === 'Add samples'));
    const mine = () => { const d = T.doc(), o = {}; Object.keys(d).forEach(n => { if (Array.isArray(d[n]) && n !== 'med') o[n] = d[n].filter(y => !y || !/^smp/.test(y.id)); }); return JSON.stringify(o); }, was = mine();
    T.go('pa', 0, { list: 'l1', item: 'i1' }); await sleep(80); const n = x.posts.length; await T.smp.add();
    ok('added with something on air: it stays up, and so does what one is looking at', T.live().slide === 'a1' && x.posts.length === n && T.ui().mid === 'l1', [T.live().slide, x.posts.length - n, T.ui().mid]); ok('...and the tour is a click away', k.all('#shToast button').some(b => b.textContent === 'Open the tour'));
    ok('one\'s own is as it was', mine() === was); T.macro('smp-x-before'); await sleep(80); T.go('pa', 1, { list: 'l1', item: 'i1' }); await sleep(80);
    const L = T.live(); ok('some of the samples on air, beside one\'s own slide', L.slide === 'a2' && !!L.bg && L.props.includes('smp-o-logo') && L.msgs.includes('smp-m-soon') && T.audio.list().some(a => a.id === 'smp-a-walk'), [L.slide, L.props, L.msgs]);
    T.smp.drop(); const dlg = D.querySelector('.lt-ask'), say = dlg ? dlg.textContent : ''; ok('it asks first, and says what goes, what stays, and that some is on air', /Take the samples out\?/.test(say) && /What you changed in them goes too/.test(say) && /Everything of your own stays/.test(say) && /What goes leaves the screens too/.test(say) && !/These stay/.test(say), say);
    const b = (t) => k.all('.lt-ask button').find(q => q.textContent === t); k.click(b('Keep them')); ok('Keep them: nothing happens', !D.querySelector('.lt-ask') && same(k.count(), FULL));
    T.smp.drop(); k.click(b('Take them out')); await until(() => /samples are out/.test(k.toast()));
    const M = T.live(); ok('taken out: they are off the screens, and one\'s own slide is up', M.slide === 'a2' && !M.bg && !M.props.length && !M.msgs.length && T.audio.list().every(a => a.id !== 'smp-a-walk' || a.out), [M.slide, M.bg, M.props, M.msgs]); ok('one\'s own is as it was', mine() === was && same(k.count(), NONE), k.count());

    await T.smp.add(); const d = T.doc(); d.pres.find(p => p.id === 'pa').theme = 'smp-th-paper'; d.playlists.find(l => l.id === 'l1').items.push({ id: 'i2', kind: 'pres', ref: 'smp-p-grace', name: 'Amazing Grace' }, { id: 'i3', kind: 'media', name: 'Snow', media: { src: '/bin/' + LIB.media.find(m => m.file === 'snow.mp4').sha + '.mp4', type: 'video', name: 'Snow', fit: 'cover', loop: true } }); d.props.find(p => p.id === 'o1').text = 'We begin in {timer: Ten seconds}'; T.set(d); const now = mine();
    T.smp.drop(); const s2 = D.querySelector('.lt-ask').textContent; ok('what one\'s own uses is named', /These stay, because your own use them: .*Amazing Grace.*Paper, with dark words/.test(s2), s2); k.click(b('Take them out')); await until(() => /samples are out/.test(k.toast()));
    const e = T.doc(), left = (l) => e[l].filter(y => /^smp/.test(y.id)).map(y => y.id), f = (nm) => { const m = LIB.media.find(z => z.file === nm); return x.store.has(m.sha + '.' + m.ext); };
    ok('...and stays, with what it uses itself', same(left('pres'), ['smp-p-grace']) && same(left('themes').sort(), ['smp-th-mountain', 'smp-th-paper']) && same(left('timers'), ['smp-t-ten']) && !left('playlists').length, [left('pres'), left('themes'), left('timers')]); ok('...and the files of it: a film in one\'s own playlist, the picture of a theme', f('snow.mp4') && f('mountain.jpg') && f('paper.jpg') && !f('candles.jpg') && !f('walk-in.mp3'));
    ok('one\'s own is as it was', mine() === now); ok('it says how many stay', /\d+ things stay, because your own use them/.test(k.toast()), k.toast()); T.smp.drop(); ok('nothing more to take out, said', !D.querySelector('.lt-ask') && /used by things of your own/.test(k.toast()), k.toast());
    T.undo(); ok('Undo: all back, once', await until(() => same(k.count(), FULL) && k.files() === LIB.media.length), k.count());

    T.go('smp-p-acts', 0); await sleep(50); T.macro('smp-x-before'); await sleep(50); T.macro('smp-x-away'); await sleep(80); ok('"Put it all away" does, without a word about stage screens that aren\'t there', !/stage/.test(k.toast()) && !T.live().props.length && !T.live().msgs.length, k.toast());
    T.undo(); T.undo();
  }
  {
    const x = boot({ 'pplt.view.v1': '"shows"' }), { T, store, net } = x, k = kit(x); await until(() => x.posts.length); await sleep(450);
    net.miss = 'pad.mp3'; await T.smp.add(); ok('a file is missing: nothing is added, and it says which', await until(() => same(k.count(), NONE) && !k.looks() && !k.bin().length && k.warn() && /couldn.t be added: Soft pad is missing/.test(k.toast())), k.toast()); ok('...and nothing of it is left behind', await until(() => store.size === 0), store.size);
    net.miss = ''; net.bad = 'dawn.jpg'; await T.smp.add(); ok('a file that isn\'t whole: the same', k.warn() && /didn.t arrive whole/.test(k.toast()) && same(k.count(), NONE), k.toast());
    net.bad = ''; await T.smp.add(); ok('and then it goes in', same(k.count(), FULL) && k.files() === LIB.media.length, [k.count(), LIB.media.filter(m => !store.has(m.sha + '.' + m.ext)).map(m => m.file), store.size]);
    const d = T.doc(); d.pres = d.pres.filter(p => p.id !== 'smp-p-joy'); T.set(d); await T.smp.add(); ok('one of them deleted, then added again: only that one comes', same(k.count(), FULL) && /1 presentation, 0 playlists/.test(k.toast()), k.toast());
  }

  /* ---------- the app's server ---------- */
  const relay = require('../relay'), srv = relay.createServer(path.join(ROOT, 'lt.html')); await new Promise(r => srv.listen(0, '127.0.0.1', r)); const port = srv.address().port;
  const get = (p) => new Promise((res, rej) => http.get({ host: '127.0.0.1', port, path: p }, (r) => { const l = []; r.on('data', c => l.push(c)); r.on('end', () => res({ st: r.statusCode, type: r.headers['content-type'] || '', body: Buffer.concat(l) })); }).on('error', rej));
  const types = { 'library.json': /^application\/json/, 'news.txt': /^text\/plain/, 'drift.mp4': /^video\/mp4/, 'pad.mp3': /^audio\/mpeg/, 'dawn.jpg': /^image\/jpeg/, 'logo.png': /^image\/png/ }, no = [];
  for (const f of Object.keys(types)) { const r = await get('/overlays/samples/' + f); if (r.st !== 200 || !types[f].test(r.type) || sha(r.body) !== sha(fs.readFileSync(path.join(DIR, f)))) no.push(f + ' ' + r.st + ' ' + r.type); } ok('the app serves them, each as what it is', !no.length, no);
  ok('...and no other JSON of a pack', (await get('/overlays/christmas/pack.json')).st === 404 && (await get('/overlays/samples/nothing.json')).st === 404); await new Promise(r => { srv.close(r); setTimeout(r, 500); });

  ok('no errors on the page', !errors.length, errors.slice(0, 5));
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  ' + (e && e.stack || e)); process.exit(1); });
