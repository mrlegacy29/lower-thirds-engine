// Folders everywhere a long list of pictures or looks is shown.
//
//  - THE LISTS: a layer's Graphic list, a text layer's Look list and a linked layer's look list
//    show their groups as folders that open in place (sub-lists), one open at a time on each
//    level, with a Find box: the Media bin's own folders (a folder inside a folder too), each
//    pack, and each set inside a pack (Christmas Eve, apart from the first Christmas set), by
//    group. Hover still previews, a click still picks, the keyboard walks it (→ opens, ← goes
//    back up). A short list stays flat, as before.
//  - THE MEDIA BIN: folders inside folders (New folder inside, Rename, Move to, Delete keeps the
//    media and the folders inside by moving them up), a folder tree in the sidebar, the path
//    above the grid, the folders inside as buttons, "Sort into folders by kind" for pack items,
//    and "Add all to my bin" making a folder per collection with a folder per group inside.
//  - THE ENGINE: a folder's parent survives cleaning and syncing; a parent that is gone or a
//    loop is undone; a top-level folder fingerprints as before (older libraries read unchanged).
const http = require('http');
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const relay = require('../relay');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8');
const MEDIA = JSON.parse(fs.readFileSync(path.join(ROOT, 'overlays', 'christmas', 'media.json'), 'utf8')).items;

let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + extra)); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const errors = [];

function get(port, p) {
  return new Promise((res, rej) => {
    const r = http.request({ host: '127.0.0.1', port, path: p, method: 'GET' }, (x) => {
      const bufs = []; x.on('data', d => bufs.push(d));
      x.on('end', () => res({ status: x.statusCode, body: Buffer.concat(bufs).toString('utf8') }));
    });
    r.on('error', rej); r.end();
  });
}

// A console on the real relay's packs. The bin's files are all "on this PC" (GET /bin lists
// every pack file), so adding pack media to the bin needs no download.
function boot(port, seed, log) {
  const dom = new JSDOM(html, {
    url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      for (const k in (seed || {})) w.localStorage.setItem(k, seed[k]);
      w.LT_PP_HOME = null; w.ltToday = '12-20';      // (a pack for Christmas goes to the bottom in summer)
      w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0);
      w.confirm = () => true; w.alert = (m) => errors.push('alert: ' + m); w.open = () => null;
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.Element.prototype.scrollIntoView = function () {};
      const mon = (el) => el.id === 'pvMon' || el.id === 'pgMon';
      Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return mon(this) ? 960 : 0; } });
      Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', { configurable: true, get() { return mon(this) ? 540 : 0; } });
      const J = (o, st) => Promise.resolve({ ok: (st || 200) < 300, status: st || 200, headers: { get: () => null },
        json: () => Promise.resolve(o), text: () => Promise.resolve(JSON.stringify(o)), blob: () => Promise.resolve(new w.Blob(['x'])) });
      w.fetch = (u, o) => {
        const s = String(u);
        if (/\/pp\?target=/.test(s)) return Promise.reject(new Error('offline'));
        if (/^http:\/\/localhost:7777\/bin(\?.*)?$/.test(s)) return J({ files: MEDIA.map(m => ({ name: m.sha256 + '.' + m.ext, bytes: m.bytes })).concat(['1', '2', '6'].map(c => ({ name: c.repeat(64) + '.png', bytes: 1000 }))), dir: '/bin', part: 33554432 });
        if (/^http:\/\/localhost:7777\/bin\/zip$/.test(s)) { if (log) log.zips.push(JSON.parse(o.body)); return J({ url: '/bin/zip/x.zip' }); }
        if (/^http:\/\/localhost:7777\/bin\/upload/.test(s)) return J({ name: '' });
        const m = /^http:\/\/localhost:7777(\/(?:packs|looks\/|overlays\/).*)$/.exec(s);
        if (!m || !port) return J({});
        return get(port, m[1]).then(r => ({ ok: r.status >= 200 && r.status < 300, status: r.status,
          json: () => Promise.resolve(JSON.parse(r.body)), text: () => Promise.resolve(r.body), blob: () => Promise.resolve(new w.Blob([r.body])) }));
      };
      w.console.error = (...a) => errors.push(a.join(' ')); w.onerror = (m) => errors.push(String(m));
    }
  });
  return { W: dom.window, D: dom.window.document };
}
const click = (W, n) => n && n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true }));
const mouse = (W, n, type, o) => n && n.dispatchEvent(new W.MouseEvent(type, Object.assign({ bubbles: true, cancelable: true, button: 0 }, o || {})));
const key = (W, n, k, o) => n.dispatchEvent(new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o || {})));
const pv = (W) => JSON.parse(W.localStorage.getItem('pplt.preview.v2'));
const bin = (W) => JSON.parse(W.localStorage.getItem('pplt.bin.v1'));
async function until(fn, ms) { const t = Date.now(); while (Date.now() - t < (ms || 3000)) { try { if (fn()) return true; } catch (e) {} await sleep(20); } return false; }
// answer the next naming dialog
async function answer(D, text) { await until(() => D.querySelector('.lt-ask'), 2000); const a = D.querySelector('.lt-ask'); a.querySelector('input').value = text; a.querySelector('[data-ask="ok"]').click(); await sleep(30); }

const H = (c) => c.repeat(64);
const pm = (id) => MEDIA.find(m => m.id === id);
const fileOf = (m) => m.sha256 + '.' + m.ext;

(async () => {
  const srv = relay.createServer(path.join(ROOT, 'lt.html'));
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;

  /* =============================== the engine =============================== */
  {
    const { W } = boot(0);
    await sleep(100);
    const c = W.binClean({ folders: [{ id: 'a', name: 'Christmas' }, { id: 'b', name: 'Edge frames', parent: 'a' }, { id: 'c', name: 'Gone parent', parent: 'zz' },
      { id: 'd', name: 'Self', parent: 'd' }, { id: 'e', name: 'Loop 1', parent: 'f' }, { id: 'f', name: 'Loop 2', parent: 'e' }], items: [] });
    const P = (id) => (c.folders.find(f => f.id === id) || {}).parent;
    ok('clean: a folder inside another keeps its parent', P('b') === 'a' && P('a') === undefined);
    ok('clean: a parent that is gone, or the folder itself, puts it at the top level', P('c') === undefined && P('d') === undefined);
    ok('clean: a loop of folders is undone (one of them goes to the top level)', [P('e'), P('f')].filter(x => x === undefined).length >= 1 && !(P('e') === 'f' && P('f') === 'e'));
    const idx = W.binIndex({ folders: [{ id: 'a', name: 'Christmas' }, { id: 'b', name: 'Edge frames', parent: 'a' }], items: [] });
    ok('index: a top-level folder fingerprints as it did before folders could nest', idx.f.a === W.cloudHash(W.cloudCanon('Christmas')));
    ok('index: a folder inside another fingerprints its place too', idx.f.b !== W.cloudHash(W.cloudCanon('Edge frames')));
    // moved into another folder on one PC: the other PC takes the move
    const base = { folders: [{ id: 'a', name: 'Christmas' }, { id: 'b', name: 'Edge frames' }], items: [] };
    const B = W.binIndex(base), L = JSON.parse(JSON.stringify(base)), R = JSON.parse(JSON.stringify(base));
    R.folders[1].parent = 'a';
    ok('merge: a folder moved inside another on one PC is moved on the other', (W.binMerge(B, L, R).folders.find(f => f.id === 'b') || {}).parent === 'a');
    // the first sync of two PCs: same-named folders are one folder only at the same place
    const mine = { v: 1, folders: [], bin: { folders: [{ id: 'm1', name: 'Christmas' }, { id: 'm2', name: 'Frames', parent: 'm1' }, { id: 'm3', name: 'Frames' }],
      items: [{ id: 'i1', file: H('1') + '.png', name: 'x', folder: 'm2' }] } };
    const theirs = { v: 1, folders: [], bin: { folders: [{ id: 'r1', name: 'Christmas' }, { id: 'r2', name: 'Frames', parent: 'r1' }], items: [] } };
    const ad = W.cloudAdopt(mine, theirs, 'Mac');
    const af = ad.bin.folders;
    ok('first sync: "Christmas / Frames" is taken as the other PC\'s "Christmas / Frames"', af.some(f => f.id === 'r2' && f.parent === 'r1') && ad.bin.items[0].folder === 'r2');
    ok('first sync: ...and a top-level "Frames" stays a folder of its own', af.some(f => f.id === 'm3' && !f.parent));
    W.close();
  }

  // the bin as the operator has it: a Christmas folder of pack media with a folder inside, a
  // Logos folder, something loose; and a scripture plus a frame layer in Preview
  const frame = pm('frame-santa'), plate = pm('plate-santa'), cd5 = pm('countdown5-evergreen-video');
  const seedBin = { folders: [{ id: 'fx', name: 'Christmas' }, { id: 'fe', name: 'Edge frames', parent: 'fx' }, { id: 'fl', name: 'Logos' }],
    items: [
      { id: 'i1', file: H('1') + '.png', name: 'Church logo', folder: 'fl', kind: 'image', w: 400, h: 400 },
      { id: 'i2', file: H('2') + '.png', name: 'Lobby still', folder: '', kind: 'image', w: 1920, h: 1080 },
      { id: 'i3', file: fileOf(frame), name: 'Santa frame', folder: 'fx', kind: 'image', w: 1920, h: 1080 },
      { id: 'i4', file: fileOf(plate), name: 'Santa plate', folder: 'fx', kind: 'image', w: 1920, h: 1080 },
      { id: 'i5', file: fileOf(cd5), name: 'Countdown 5', folder: 'fx', kind: 'video', w: 1920, h: 1080 },
      { id: 'i6', file: H('6') + '.png', name: 'Gold frame', folder: 'fe', kind: 'image', w: 1920, h: 1080 }] };
  const mk = boot(0); await sleep(150);
  const cfg = JSON.parse(JSON.stringify(mk.W.defaultConfig()));
  const media = JSON.parse(JSON.stringify(mk.W.createElement('media'))); media.name = 'Frame';
  const sc = JSON.parse(JSON.stringify(mk.W.createElement('scripture')));
  cfg.elements = [media, sc];
  const presets = { folders: [{ id: 'p1', name: 'Sunday', items: [{ id: 'pa', name: 'Sunday verse', config: { elements: [sc] } }] },
    { id: 'p2', name: 'Easter', items: [{ id: 'pb', name: 'Easter verse', config: { elements: [sc] } }] }] };
  mk.W.close();
  const seed = { 'pplt.preview.v2': JSON.stringify(cfg), 'pplt.bin.v1': JSON.stringify(seedBin), 'pplt.presets.v2': JSON.stringify(presets) };

  /* ========================= the Graphic list: folders ========================= */
  {
    const { W, D } = boot(port, seed);
    await until(() => D.querySelectorAll('.elrow').length >= 2, 4000);
    await sleep(700);
    const row = () => [...D.querySelectorAll('.elrow')].find(r => r.querySelector('.ty') && r.querySelector('.ty').textContent === 'media');
    const gsel = () => row().querySelector('select.lsel');
    ok('The list is short until it is opened: it is on every picture layer', gsel().querySelectorAll('option').length < 10, gsel().querySelectorAll('option').length);
    await until(() => { const s = gsel(); if (!s) return false; s._fill(); return s.querySelectorAll('option').length > 100 && s.querySelector('option[value^="pk:christmas:"]') && s.querySelector('option[value^="pk:victory:"]'); }, 20000);
    ok('the Graphic list holds the bin and every pack\'s pictures', gsel().querySelectorAll('option').length > 100, gsel() && gsel().querySelectorAll('option').length);
    mouse(W, gsel(), 'mousedown');
    const menu = () => D.querySelector('.hp-menu');
    const folders = () => [...menu().querySelectorAll('.hp-fold')];
    const top = () => [...menu().children].filter(n => n.classList.contains('hp-fold'));
    const fold = (name, within) => [...(within || menu()).querySelectorAll('.hp-fold')].find(f => f.querySelector('.hp-fn').textContent === name);
    const count = (f) => +f.querySelector('.hp-n').textContent;
    ok('opening it shows folders, not one long list', !!menu() && top().length >= 3, menu() && top().map(f => f.textContent).join(' | '));
    ok('...your media and each pack',
       ['Your media', 'Christmas'].every(n => top().some(f => f.querySelector('.hp-fn').textContent === n)), top().map(f => f.querySelector('.hp-fn').textContent).join(' | '));
    const eve = MEDIA.filter(m => m.set === 'Christmas Eve'), first = MEDIA.filter(m => !m.set);
    const tab = (re) => [...menu().querySelectorAll('.hp-tab')].find(b => re.test(b.textContent)), nOf = (n) => count(top().find(f => f.querySelector('.hp-fn').textContent === n)), of = (l, k) => l.filter(m => m.kind === k).length;
    ok('...with a tab for motion graphics and one for stills, each saying how many', [...menu().querySelectorAll('.hp-tab')].map(b => b.textContent.replace(/\d+$/, '')).join() === 'Motion graphics,Stills', [...menu().querySelectorAll('.hp-tab')].map(b => b.textContent).join());
    const xf = () => top().find(f => f.querySelector('.hp-fn').textContent === 'Christmas'), ef0 = () => [...xf().nextElementSibling.children].find(n => n.classList.contains('hp-fold') && n.querySelector('.hp-fn').textContent === 'Christmas Eve');
    const idsIn = (f) => { const s = f.nextElementSibling, k = menu().querySelector('.hp-tab.on')._k, l = new Set(); [...s.querySelectorAll('.hp-it')].filter(b => b._tab === k).forEach(b => { l.add(b._v); b.querySelectorAll('.hp-dot').forEach(d => l.add(d._o.value)); }); return [...l].filter(v => /^pk:christmas:/.test(v)).map(v => v.slice(13)); }, idsOf = (l, k) => l.filter(m => m.kind === k).map(m => m.id), same = (a, b) => a.slice().sort().join() === b.slice().sort().join();
    click(W, tab(/^Motion/)); await sleep(20);
    ok('...on Motion graphics, every video of the pack, each design on one line with its colors', same(idsIn(xf()), idsOf(MEDIA, 'video')) && same(idsIn(ef0()), idsOf(eve, 'video')) && nOf('Christmas') < of(MEDIA, 'video') && nOf('Your media') === 1, [idsIn(xf()).length, of(MEDIA, 'video'), nOf('Christmas')].join());
    click(W, tab(/^Stills/)); await sleep(20);
    ok('...and on Stills, every picture', same(idsIn(xf()), idsOf(MEDIA, 'image')) && same(idsIn(ef0()), idsOf(eve, 'image')) && nOf('Christmas') < of(MEDIA, 'image') && nOf('Your media') === 4,      // (the copy of a pack's frame is not listed twice)
      [idsIn(xf()).length, of(MEDIA, 'image'), nOf('Christmas')].join());
    ok('...all closed: nothing inside them shows', folders().every(f => f.getAttribute('aria-expanded') === 'false' && f.nextElementSibling.hidden));
    ok('...with a Find box, and the plain choices still there (Browse the Media bin…)', !!menu().querySelector('.hp-find') &&
       [...menu().querySelectorAll('.hp-it')].some(b => b._v === ' browse' && !b.closest('.hp-sub')));
    // the bin's own folders, a folder inside a folder
    click(W, fold('Your media'));
    const mb = fold('Your media'), mbSub = mb.nextElementSibling;
    ok('clicking a folder opens it in place', mb.getAttribute('aria-expanded') === 'true' && !mbSub.hidden);
    const xmas = fold('Christmas', mbSub);
    ok('...the bin\'s folders are inside it, folders first, then its loose pictures', !!xmas && !!fold('Logos', mbSub) &&
       [...mbSub.children].findIndex(n => n.classList.contains('hp-it')) > [...mbSub.children].findIndex(n => n === fold('Logos', mbSub)) &&
       [...mbSub.children].some(n => n.classList.contains('hp-it') && /Lobby still/.test(n.textContent)));
    click(W, xmas);
    const ef = fold('Edge frames', xmas.nextElementSibling);
    ok('...and a folder inside a folder is a folder inside it here too', !!ef && /Gold frame/.test(ef.nextElementSibling.textContent) &&
       !/Santa frame/.test(menu().querySelector('.hp-sub').textContent) && !!xf().nextElementSibling.querySelector('.hp-it') && !/Gold frame/.test([...xmas.nextElementSibling.children].filter(n => n.classList.contains('hp-it')).map(n => n.textContent).join()));
    // one open at a time on each level
    const packX = top().find(f => f.querySelector('.hp-fn').textContent === 'Christmas');
    click(W, packX);
    ok('opening another folder at the same level closes the one that was open', packX.getAttribute('aria-expanded') === 'true' && fold('Your media').getAttribute('aria-expanded') === 'false');
    const groups = [...packX.nextElementSibling.children].filter(n => n.classList.contains('hp-fold')).map(f => f.querySelector('.hp-fn').textContent);
    ok('a pack is in folders by what it holds: Frames first, then Plates, Motion overlays, Countdowns, Slates… and its set last', groups.join() === 'Frames,Plates,Motion overlays,Countdowns,Slates,Medallion,Christmas Eve' &&
       groups.indexOf('Pre-service') < 0, groups.join(' | '));
    const subs = (f) => [...f.nextElementSibling.children].filter(n => n.classList.contains('hp-fold')), named = (l, n) => l.find(f => f.querySelector('.hp-fn').textContent === n);
    ok('...without a folder that has nothing in it but one more folder', !subs(named(subs(packX), 'Plates')).length && folders().every(f => subs(f).length !== 1 || [...f.nextElementSibling.children].some(n => n.classList.contains('hp-it')) || f.nextElementSibling.children.length > 2), folders().filter(f => subs(f).length === 1).map(f => f.textContent.slice(0, 30)));
    const eveF = ef0();
    const eveGroups = [...eveF.nextElementSibling.children].filter(n => n.classList.contains('hp-fold')).map(f => f.querySelector('.hp-fn').textContent);
    const eveS = subs(named(subs(eveF), 'Slates')).map(f => f.querySelector('.hp-fn').textContent); ok('Christmas Eve has its own: Countdowns, and its Slates by when they are for', eveGroups.join() === 'Countdowns,Slates' && eveS.slice().sort().join() === 'Candle lighting,Post-service,Pre-service', [eveGroups, eveS].join(' | '));
    // hover previews from inside a folder; nothing is saved
    const saved0 = W.localStorage.getItem('pplt.preview.v2');
    const santa = [...packX.nextElementSibling.querySelectorAll('.hp-it')].find(b => b._v === 'pk:christmas:frame-santa');
    click(W, fold('Frames', packX.nextElementSibling));
    mouse(W, santa, 'mouseenter');
    await until(() => D.getElementById('pvMon').classList.contains('pvtrying'), 3000);
    ok('hovering a picture inside a folder shows it on Preview', D.getElementById('pvMon').classList.contains('pvtrying'));
    ok('...and nothing is saved', W.localStorage.getItem('pplt.preview.v2') === saved0);
    // Find: the choices that match, in their folders, opened
    const find = menu().querySelector('.hp-find');
    ok('the Find box has the keyboard', D.activeElement === find);
    find.value = 'candle lighting see'; find.dispatchEvent(new W.Event('input', { bubbles: true })); await sleep(20);
    const vis = () => [...menu().querySelectorAll('.hp-it')].filter(b => !b.hidden && !b.closest('.hp-sub[hidden]'));
    ok('typing finds the choices with those words, wherever they are', vis().length >= 2 && vis().every(b => /see-through/i.test(b.textContent)), vis().map(b => b.textContent).join(' | '));
    ok('...their folders open, the others hidden', !eveF.hidden && eveF.getAttribute('aria-expanded') === 'true' && !eveF.nextElementSibling.hidden && !packX.hidden && packX.getAttribute('aria-expanded') === 'true' && fold('Your media').hidden);
    ok('...and the first one is ready for Enter', vis()[0].classList.contains('hot'));
    key(W, find, 'Escape'); await sleep(20);
    ok('Escape empties the Find box first, and the list comes back as it was', !!menu() && find.value === '' && !packX.hidden && packX.getAttribute('aria-expanded') === 'true' && !fold('Your media').hidden);
    // the keyboard: down to a folder, → opens, → again goes in, ← back up, ← closes
    key(W, D.body, 'Home'); await sleep(10);
    const hot = () => menu().querySelector('.hot');
    let guard = 0; while (hot() && hot() !== fold('Your media') && guard++ < 20) { key(W, D.body, 'ArrowDown'); await sleep(5); }
    ok('the arrow keys reach a folder', hot() === fold('Your media'));
    key(W, D.body, 'ArrowRight'); await sleep(10);
    ok('→ opens it', fold('Your media').getAttribute('aria-expanded') === 'true');
    key(W, D.body, 'ArrowRight'); await sleep(10);
    ok('→ again moves into it', fold('Your media').nextElementSibling.contains(hot()));
    // the first thing inside is the bin's Christmas folder, still open from before
    const inner = hot();
    ok('...onto the first thing in it (the bin\'s Christmas folder, left open earlier)', inner === fold('Christmas', fold('Your media').nextElementSibling) && inner.getAttribute('aria-expanded') === 'true');
    key(W, D.body, 'ArrowLeft'); await sleep(10);
    ok('← on an open folder closes it', inner.getAttribute('aria-expanded') === 'false' && hot() === inner);
    key(W, D.body, 'ArrowLeft'); await sleep(10);
    ok('← on a closed one goes back up to its folder', hot() === fold('Your media'));
    key(W, D.body, 'ArrowLeft'); await sleep(10);
    ok('← again closes that', fold('Your media').getAttribute('aria-expanded') === 'false');
    key(W, D.body, 'Enter'); await sleep(10);
    ok('Enter on a folder opens it (and does not pick anything)', !!menu() && fold('Your media').getAttribute('aria-expanded') === 'true');
    // a click inside a folder picks, as the plain list did
    const gold = [...menu().querySelectorAll('.hp-it')].find(b => /Gold frame/.test(b.textContent));
    click(W, gold);
    await until(() => (pv(W).elements.find(e => e.id === media.id).box || {}).mediaSrc === '/bin/' + H('6') + '.png', 3000);
    ok('clicking a picture inside a folder inside a folder uses it', !menu() && pv(W).elements.find(e => e.id === media.id).box.mediaSrc === '/bin/' + H('6') + '.png');
    mouse(W, gsel(), 'mousedown');
    const ticked = [...menu().querySelectorAll('.hp-it')].find(b => b.getAttribute('aria-selected') === 'true');
    ok('opened again, the list shows the current graphic ticked at the top', !!ticked && !ticked.closest('.hp-sub') && /Gold frame/.test(ticked.textContent));
    key(W, D.body, 'Escape'); await sleep(20);
    ok('Escape closes it', !menu());

    /* ---- the Look list: pack looks by tone, presets by folder; a short list stays flat ---- */
    const srow = () => [...D.querySelectorAll('.elrow')].find(r => r.querySelector('.ty') && r.querySelector('.ty').textContent === 'scripture');
    mouse(W, srow().querySelector('select.lsel'), 'mousedown');
    const lf = () => [...menu().querySelectorAll('.hp-fold')].map(f => f.querySelector('.hp-fn').textContent);
    ok('a Look list: the pack\'s looks in a folder, Classic and Refined inside', ['Christmas looks', 'Classic', 'Refined'].every(n => lf().indexOf(n) >= 0), lf().join(' | '));
    ok('...your presets in a folder, by their own folders (Sunday, Easter)', ['Your looks', 'Sunday', 'Easter'].every(n => lf().indexOf(n) >= 0) &&
       [...menu().querySelectorAll('.hp-it')].some(b => b.textContent === 'Sunday verse'));
    ok('...and the bin\'s pictures as backgrounds, in its folders', ['Your media', 'Christmas', 'Logos'].every(n => lf().indexOf(n) >= 0));
    key(W, D.body, 'Escape'); await sleep(20);
    click(W, srow().querySelector('.nm')); await sleep(60);
    const styleSel = [...D.querySelectorAll('#panels select')].find(s => s.previousSibling && s.previousSibling.textContent === 'Style');
    mouse(W, styleSel, 'mousedown');
    ok('a short list (the box Style) stays flat: no folders, no Find box', !!menu() && !menu().querySelector('.hp-fold,.hp-find') && menu().querySelectorAll('.hp-it').length >= 3);
    key(W, D.body, 'Escape'); await sleep(20);

    /* ---- the strip under Preview: a pack's many looks in two parts, Classic and Refined ---- */
    const st = require('./_strip')(D); await until(() => st.sets('christmas').length, 4000);
    ok('Frames: the Christmas looks in two parts, Classic and Refined', st.sets('christmas').join() === 'christmas|Classic,christmas|Refined', st.rows().map(o => o.value));
    const part = (v) => { st.pack(v); return { n: st.count(), names: st.tiles().map(st.name).sort() }; }, cl = part('christmas|Classic'), rf = part('christmas|Refined');
    ok('...18 looks in each (a design once, its colors as dots)', cl.n === 18 && rf.n === 18 && cl.names.length < 18, [cl.n, rf.n, cl.names.length]);
    ok('...the same names in both, the finish only in the list', cl.names.join() === rf.names.join() && !/Refined/.test(rf.names.join()), rf.names);
    W.close();
  }

  /* ============================ the Media bin window ============================ */
  {
    const log = { zips: [] };
    const { W, D } = boot(port, seed, log);
    await until(() => D.querySelectorAll('.elrow').length >= 2, 4000);
    await sleep(500);
    W.ltBin.open({ view: 'all' });
    await until(() => D.querySelector('.mb-side'), 2000);
    const nav = (name) => [...D.querySelectorAll('.mb-side .mb-nav')].find(b => b.querySelector('.t') && b.querySelector('.t').textContent === name);
    const F = (name, parent) => bin(W).folders.find(f => f.name === name && (parent === undefined || (f.parent || '') === parent));
    ok('sidebar: a folder with folders inside has an arrow; what\'s inside is hidden until it\'s opened', !!nav('Christmas') && nav('Christmas').querySelector('.mb-tw').textContent === '▸' && !nav('Edge frames'));
    const nX = () => nav('Christmas').querySelector('.n').textContent; await until(() => nX() === '3', 15000); ok('...and counts everything in it, folders inside included (the copy of a pack\'s frame is put away, once the packs are in)', nX() === '3', nX());
    click(W, nav('Christmas').querySelector('.mb-tw')); await sleep(20);
    ok('the arrow shows the folders inside, set in', !!nav('Edge frames') && nav('Edge frames').style.getPropertyValue('--d') === '1');
    ok('...and the open state is remembered', JSON.parse(W.localStorage.getItem('pplt.binui.v1')).open.fx === 1);
    click(W, nav('Edge frames')); await sleep(30);
    ok('a folder inside a folder: the path above the grid, its folder a click away', /Christmas\s*\/\s*Edge frames/.test(D.querySelector('.mb-path').textContent) &&
       [...D.querySelectorAll('.mb-path .mb-crumb')].some(b => b.textContent === 'Christmas'));
    click(W, [...D.querySelectorAll('.mb-path .mb-crumb')].find(b => b.textContent === 'Christmas')); await sleep(30);
    ok('...which opens it, with the folders inside as buttons', /Christmas$/.test(D.querySelector('.mb-path').textContent.trim()) &&
       [...D.querySelectorAll('.mb-subs .mb-subf')].some(b => /Edge frames/.test(b.textContent)));
    // a folder holding only folders says where its things are, and Download all takes them
    click(W, nav('Edge frames')); await sleep(20);
    click(W, [...D.querySelectorAll('.mb-bar button')].find(b => b.textContent === 'New folder inside…'));
    await answer(D, 'Silver');
    const silver = F('Silver', 'fe');
    // move Gold frame into Silver with its card's Move to…, so Edge frames holds only a folder
    const moveCard = async (name, to) => {
      const cd = [...D.querySelectorAll('.mb-card')].find(c => new RegExp(name).test(c.textContent));
      cd.dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 60, clientY: 60 })); await sleep(10);
      const m = [...D.querySelectorAll('.mb-menu button')].find(x => /^Move to/.test(x.textContent)); if (m) { click(W, m); await sleep(10); }
      click(W, [...D.querySelectorAll('.mb-menu button')].find(x => x.textContent === to)); await sleep(30);
    };
    click(W, nav('Edge frames')); await sleep(30);
    await moveCard('Gold frame', 'Christmas / Edge frames / Silver');
    ok('(Gold frame moved into Christmas / Edge frames / Silver)', bin(W).items.find(i => i.id === 'i6').folder === silver.id);
    click(W, nav('Edge frames')); await sleep(30);
    ok('a folder that holds only folders says its things are in the folders above, not "Nothing here yet"',
       /in the folders above/.test(D.querySelector('.mb-grid').textContent) && !/Nothing here yet/.test(D.querySelector('.mb-grid').textContent), D.querySelector('.mb-grid').textContent);
    // a folder with stills only, while only motion graphics are being shown: it doesn't call itself empty
    { const grid = () => D.querySelector('.mb-grid'), kind = (t) => click(W, [...D.querySelectorAll('.mb-top .seg button, .mb-win .seg button, .seg button')].find(b => b.textContent === t && b.closest('.mb, .mb-win, .mb-top, [role=dialog]')));
      click(W, nav('Silver')); await sleep(30); const n = D.querySelectorAll('.mb-card').length; kind('Motion graphics'); await sleep(30);
      ok('A folder whose stills the choice of Motion graphics hides: it says how many, not that nothing is here', n > 0 && !D.querySelectorAll('.mb-card').length && /still(s are| is) here, and only motion graphics are being shown/.test(grid().textContent) && !/Nothing here yet/.test(grid().textContent), [n, grid().textContent]);
      click(W, D.querySelector('#mbAllKinds')); await sleep(30); ok('...and Show all brings them back', D.querySelectorAll('.mb-card').length === n && !D.querySelector('#mbAllKinds'), D.querySelectorAll('.mb-card').length); click(W, nav('Edge frames')); await sleep(30); }
    const zn = log.zips.length;
    click(W, [...D.querySelectorAll('.mb-bar button')].find(b => b.textContent === 'Download all (.zip)')); await sleep(60);
    const z0 = log.zips[zn];
    ok('...and its Download all takes the folders inside, by their path', !!z0 && z0.entries.length === 1 && /^Silver\//.test(z0.entries[0].name), z0 && JSON.stringify(z0.entries));
    // put it back: Silver's own Delete moves Gold frame up into Edge frames
    click(W, [...D.querySelectorAll('.mb-subs .mb-subf')].find(x => /Silver/.test(x.textContent))); await sleep(30);
    { const fb = [...D.querySelectorAll('.mb-bar button')].find(x => x.textContent === 'Folder…'); click(W, fb); await sleep(20);
      click(W, [...D.querySelectorAll('.mb-menu button')].find(x => /^Delete folder/.test(x.textContent))); await sleep(30); }
    ok('(Silver deleted, Gold frame back in Edge frames)', !F('Silver') && bin(W).items.find(i => i.id === 'i6').folder === 'fe');
    click(W, nav('Christmas')); await sleep(30);
    // New folder inside
    click(W, [...D.querySelectorAll('.mb-bar button')].find(b => b.textContent === 'New folder inside…'));
    await answer(D, 'Lyrics');
    ok('New folder inside… makes a folder inside this one, and opens it', !!F('Lyrics', 'fx') && /Christmas\s*\/\s*Lyrics/.test(D.querySelector('.mb-path').textContent));
    // the folder menu: rename, move, delete
    const menuOf = (name) => { const b = nav(name); b.dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 50, clientY: 50 })); return [...D.querySelectorAll('.mb-menu button')]; };
    let items = menuOf('Lyrics');
    ok('a folder\'s menu: New folder inside, Rename, Move to, Download, Delete', ['New folder inside…', 'Rename folder…', 'Move folder to…', 'Download folder (.zip)', 'Delete folder (keeps its media)'].every(t => items.some(b => b.textContent === t)),
       items.map(b => b.textContent).join(' | '));
    click(W, items.find(b => b.textContent === 'Rename folder…'));
    await answer(D, 'Song lyrics');
    ok('Rename folder… renames it', !!F('Song lyrics', 'fx') && !F('Lyrics'));
    items = menuOf('Song lyrics');
    click(W, items.find(b => b.textContent === 'Move folder to…')); await sleep(20);
    const moveTo = [...D.querySelectorAll('.mb-menu button')];
    ok('Move folder to… lists the top level and every folder by its path, never itself or its own folders', moveTo.some(b => b.textContent === 'Top level') &&
       moveTo.some(b => b.textContent === 'Christmas / Edge frames') && !moveTo.some(b => b.textContent === 'Christmas / Song lyrics'), moveTo.map(b => b.textContent).join(' | '));
    click(W, moveTo.find(b => b.textContent === 'Logos')); await sleep(20);
    ok('...and moves it there', F('Song lyrics').parent === 'fl');
    items = menuOf('Christmas');
    click(W, items.find(b => b.textContent === 'Move folder to…')); await sleep(20);
    ok('a folder can\'t go inside a folder of its own', ![...D.querySelectorAll('.mb-menu button')].some(b => /^Christmas \/ Edge frames$/.test(b.textContent)));
    D.body.dispatchEvent(new W.MouseEvent('mousedown', { bubbles: true })); await sleep(10);
    // dragging a folder onto another puts it inside; onto All your media, back to the top level
    const dt = () => { const d = {}; return { types: [], setData(k, v) { d[k] = v; this.types.push(k); }, getData(k) { return d[k] || ''; }, effectAllowed: '' }; };
    const drag = (from, to) => { const t = dt(); const ev = (n, type) => { const e = new W.Event(type, { bubbles: true, cancelable: true }); e.dataTransfer = t; n.dispatchEvent(e); };
      ev(from, 'dragstart'); ev(to, 'dragover'); ev(to, 'drop'); };
    click(W, nav('Logos')); await sleep(20);
    drag(nav('Logos'), nav('Christmas')); await sleep(30);
    ok('drag a folder onto another: it goes inside', F('Logos').parent === 'fx');
    drag(nav('Logos'), nav('All your media')); await sleep(30);
    ok('...onto All your media: back to the top level', !F('Logos').parent);
    // delete keeps the media and the folders inside, one level up
    click(W, nav('Christmas')); await sleep(20);
    items = menuOf('Edge frames');
    click(W, items.find(b => b.textContent === 'New folder inside…'));
    await answer(D, 'Gold');
    const gold = F('Gold');
    items = menuOf('Edge frames');
    click(W, items.find(b => b.textContent === 'Delete folder (keeps its media)')); await sleep(30);
    ok('Delete folder keeps its pictures, moved up into the folder it was in', !F('Edge frames') && bin(W).items.find(i => i.id === 'i6').folder === 'fx');
    ok('...and the folders inside it too', F('Gold').id === gold.id && F('Gold').parent === 'fx');
    // Sort into folders by kind: the pack items in a folder go into folders by their group
    items = menuOf('Christmas');
    const sortBtn = items.find(b => b.textContent === 'Sort into folders by kind');
    ok('a folder holding pack pictures offers Sort into folders by kind', !!sortBtn);
    click(W, sortBtn); await sleep(40);
    const at = (id) => { const it = bin(W).items.find(i => i.id === id); const f = bin(W).folders.find(x => x.id === it.folder); return f ? f.name + '<' + ((bin(W).folders.find(x => x.id === f.parent) || {}).name || '') : ''; };
    ok('...frames into Edge frames, plates into Scripture plates, inside it', at('i3') === 'Edge frames<Christmas' && at('i4') === 'Scripture plates<Christmas', at('i3') + ' ' + at('i4'));
    ok('...a Christmas Eve countdown into Christmas Eve / Countdowns', at('i5') === 'Countdowns<Christmas Eve' && F('Christmas Eve', 'fx'), at('i5'));
    ok('...what is not from a pack stays where it was', bin(W).items.find(i => i.id === 'i6').folder === 'fx');
    ok('...and the foot says how many moved', /Sorted 3 items/.test(D.querySelector('.mb-foot').textContent));
    // an item's Move to… lists folders by their path
    click(W, nav('Christmas')); await sleep(30);
    const card = [...D.querySelectorAll('.mb-card')].find(c => /Gold frame/.test(c.textContent));
    if (!card) console.log('   cards: ' + [...D.querySelectorAll('.mb-card')].map(c => c.textContent).join(' | ') + '   path: ' + (D.querySelector('.mb-path') || {}).textContent);
    card.dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 60, clientY: 60 })); await sleep(10);
    const mv = [...D.querySelectorAll('.mb-menu button')].find(b => /^Move to/.test(b.textContent));
    if (mv) { click(W, mv); await sleep(10); }
    ok('moving a picture lists the folders by their path', [...D.querySelectorAll('.mb-menu button')].some(b => b.textContent === 'Christmas / Edge frames' || b.textContent === 'Christmas / Christmas Eve / Countdowns'),
       [...D.querySelectorAll('.mb-menu button')].map(b => b.textContent).join(' | '));
    D.body.dispatchEvent(new W.MouseEvent('mousedown', { bubbles: true })); await sleep(10);
    // a folder's zip keeps the folders inside as folders
    items = menuOf('Christmas');
    click(W, items.find(b => b.textContent === 'Download folder (.zip)')); await sleep(60);
    const z = log.zips[log.zips.length - 1];
    ok('Download folder (.zip) has the folders inside it as folders', !!z && z.entries.some(e => /^Edge frames\//.test(e.name)) && z.entries.some(e => /^Christmas Eve\/Countdowns\//.test(e.name)),
       z && z.entries.map(e => e.name).join(' | '));
    // Ready-made packs: Christmas Eve on its own, inside Christmas, and copies of it for one's own, in folders by group
    const evN = () => [...D.querySelectorAll('.mb-side .mb-nav')].filter(b => b.querySelector('.t') && b.querySelector('.t').textContent === 'Christmas Eve').pop(), pkN = () => [...D.querySelectorAll('.mb-side .mb-nav')].filter(b => b.querySelector('.t') && b.querySelector('.t').textContent === 'Christmas').pop(), title = () => D.querySelector('.mb-path').textContent, win = (q) => [...D.querySelectorAll('.mb-win ' + q)];
    click(W, pkN()); await sleep(40); await until(() => evN() && win('.pcat').length, 6000); click(W, evN()); await until(() => title() === 'Christmas Eve' && win('.mb-card').length, 6000);
    const EVE = MEDIA.filter(m => m.set), pics = () => win('.mb-card img').map(i => i.src.split('/').pop());
    ok('Ready-made packs, Christmas Eve: its own pictures and videos only', pics().length > 0 && pics().every(p => EVE.some(m => m.thumb.split('/').pop() === p)), pics());
    // what is on the page, a kind at a time (with a copy of it in the bin there are two places of that name: the pack's is under the pack)
    const goEve = async (k, c, t) => { click(W, pkN()); await until(() => title() === 'Christmas' && win('.pcat').length, 4000); click(W, evN()); await until(() => title() === 'Christmas Eve' && /^pack:/.test(JSON.parse(W.localStorage.getItem('pplt.binui.v1')).view), 4000);
      const kb = win('.mb-seg button').find(b => b.textContent === k); if (kb) click(W, kb); await sleep(10); const n = win('.pcat button').length; if (win('.pcat button')[c]) click(W, win('.pcat button')[c]); await sleep(10); const fin = win('[data-opt^="ft:"]'); if (fin[t]) click(W, fin[t]); await sleep(10); return [Math.max(1, n), Math.max(1, fin.length)]; };
    const keepAll = async () => { for (const k of ['Motion graphics', 'Stills']) for (let c = 0, nc = 1; c < nc; c++) for (let t = 0, nt = 1; t < nt; t++) { [nc, nt] = await goEve(k, c, t); click(W, win('.mb-bar button').find(b => /^Download these/.test(b.textContent))); await sleep(10); const kc = [...D.querySelectorAll('.mb-menu button')].find(b => /^Keep copies in your media/.test(b.textContent)); click(W, kc);
      await until(() => /^folder:/.test(JSON.parse(W.localStorage.getItem('pplt.binui.v1')).view), 8000); await sleep(10); } };
    await keepAll();
    const top = F('Christmas Eve', '');
    const kids = top ? bin(W).folders.filter(f => f.parent === top.id).map(f => f.name).sort() : [];
    ok('Copies in your media: a "Christmas Eve" folder, with Countdowns, Pre-service, Post-service and Candle lighting inside', !!top && kids.join() === 'Candle lighting,Countdowns,Post-service,Pre-service', kids.join());
    const inTop = (id) => { const s = new Set([id]); bin(W).folders.forEach(f => { if (s.has(f.parent)) s.add(f.id); }); bin(W).folders.forEach(f => { if (s.has(f.parent)) s.add(f.id); }); return s; };
    const added = bin(W).items.filter(i => inTop(top.id).has(i.folder));
    ok('...every one of them, once (the countdown already in the bin elsewhere is added here too)', added.length === MEDIA.filter(m => m.set).length, added.length);
    ok('...and the window opens that folder', /Christmas Eve/.test(D.querySelector('.mb-path').textContent) && !/Christmas \//.test(D.querySelector('.mb-path').textContent));
    ok('...and they are there to see: a copy that was asked for is not put away', added.every(i => i.own === true), added.filter(i => i.own !== true).length);
    await keepAll(); await sleep(200);
    ok('Again adds nothing twice', bin(W).items.filter(i => inTop(top.id).has(i.folder)).length === added.length);
    W.close();
  }

  srv.close();
  ok('nothing threw', errors.length === 0 || (console.log('   errors: ' + errors.slice(0, 5).join(' | ')), false));
  console.log('\nFOLDERS RESULT  pass=' + pass + '  fail=' + fail + '  ERRORS=' + (errors.length ? errors.length : 'NONE'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
