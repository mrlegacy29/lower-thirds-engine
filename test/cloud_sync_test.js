// Cloud sync: the preset library follows a SETUP CODE, so the home Mac and the church stream
// PC have the same saved looks (lt.html "Cloud sync", functions in supabase/lt-sync.sql).
//
// Two consoles in jsdom - "Mac" and "Church" - share a fake Supabase that behaves like the
// lt_ functions: every call is POST /rest/v1/rpc/lt_..., the sync code picks the library (an
// unknown one is refused), and lt_sync_put is a compare-and-set on rev. Pinned here:
//   - the pure pieces: hashing, canonical JSON, image packing, the three-way merge (every
//     edit/delete/move combination), first-sync adoption, cleaning a hostile cloud document,
//     the setup code (as the app makes it and as the database makes it);
//   - connecting (not a setup code, a replaced code, a wrong key, a strange address, no
//     internet) and what is stored (the code only in the sync settings, no login token sent);
//   - the first upload: images stored once by hash, the doc holds references, per-PC things
//     (the ProPresenter connection, Preview) never travel;
//   - a second PC joining with the code copied from the first: one "My Presets", a pack added
//     on both not doubled, duplicate ids made unique, images back inline;
//   - a look saved on one PC reaching the other's presets panel and operator grid, without
//     stealing focus from the field being typed in;
//   - concurrent edits on both PCs, delete-vs-edit, same-look-on-both, a save made while a
//     download is in flight, a naming dialog holding the apply back;
//   - offline, a replaced sync code (stopped, looks kept, the new code resumes), a database
//     without the functions, a tampered image, a garbage cloud row, Stop syncing, another
//     library's code;
//   - a SHORT sync code typed instead of the long one: unlocked on the PC from the entries the
//     app carries (tools/cloud-code.js makes them), any capitals or spacing, a wrong one refused
//     before anything is sent, Copy hands over the short code; lt.html holds no database
//     address or key in clear;
//   - the OBS output page never talks to the cloud.
const fs = require('fs'), path = require('path');
const { settings } = require('./_settings');
const cloudCode = require('../tools/cloud-code.js');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');

let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + extra)); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const errors = [];
async function waitFor(fn, ms) { const t0 = Date.now(); while (Date.now() - t0 < (ms || 5000)) { try { if (fn()) return true; } catch (e) {} await sleep(15); } return false; }

/* ======================================================= the fake Supabase ======== */
const URL0 = 'https://fake-project.supabase.co', KEY = 'sb_publishable_TESTKEY';
function fakeSupabase() {
  const S = {
    codes: new Map(), lib: new Map(), media: new Map(), hist: [],
    down: false, noSetup: false, tamper: null, onRowRead: null, sawAuth: false, log: [], n: 0
  };
  const newCode = () => 'lt_' + Array.from({ length: 64 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
  // lt_library_key: a new library, or a new code for an existing one (the old code stops working)
  S.makeLibrary = (name) => { const id = 'lib-' + (++S.n), c = newCode(); S.lib.set(id, { id, name, data: null, rev: 0, by: '' }); S.codes.set(c, id); return { id, code: c }; };
  S.rotate = (id) => { S.codes.forEach((v, k) => { if (v === id) S.codes.delete(k); }); const c = newCode(); S.codes.set(c, id); return c; };
  const res = (status, body) => Promise.resolve({ ok: status >= 200 && status < 300, status,
    text: () => Promise.resolve(body == null ? '' : (typeof body === 'string' ? body : JSON.stringify(body))),
    json: () => Promise.resolve(typeof body === 'string' ? JSON.parse(body) : body) });
  const copy = (o) => JSON.parse(JSON.stringify(o));
  const FNS = ['lt_sync_head', 'lt_sync_get', 'lt_sync_put', 'lt_media_have', 'lt_media_get', 'lt_media_put', 'lt_people_list'];
  S.fetch = async (u, opt) => {
    opt = opt || {}; const h = opt.headers || {}, m = opt.method || 'GET';
    const p = new URL(u).pathname, fn = p.replace('/rest/v1/rpc/', '');
    S.log.push(m + ' ' + p);
    await sleep(1);
    if (S.down || (S.failFns && S.failFns.has(fn))) throw new TypeError('Failed to fetch');
    if (h.Authorization || h.authorization) S.sawAuth = true;
    if (h.apikey !== KEY) return res(401, { message: 'Invalid API key' });
    if (m !== 'POST' || p.indexOf('/rest/v1/rpc/') !== 0 || S.noSetup || FNS.indexOf(fn) < 0)
      return res(404, { code: 'PGRST202', message: 'Could not find the function public.' + fn + '(p_code) in the schema cache' });
    const b = JSON.parse(opt.body || '{}');
    const id = S.codes.get(b.p_code), row = id && S.lib.get(id);
    if (!row) return res(403, { code: '28000', message: 'lt_sync: unknown sync code' });
    if (fn === 'lt_sync_head') return res(200, { id: row.id, name: row.name, rev: row.rev, by: row.by, owner: true, person: null });
    if (fn === 'lt_people_list') return res(200, []);   // an owner's Cloud sync card lists its People (people_test covers them)
    if (fn === 'lt_sync_get') {
      if (S.onRowRead) { const f = S.onRowRead; S.onRowRead = null; await f(); }
      return res(200, { rev: row.rev, by: row.by, data: row.data == null ? null : copy(row.data) });
    }
    if (fn === 'lt_sync_put') {
      const d = b.p_data;
      if (!d || typeof d !== 'object' || Array.isArray(d) || !Array.isArray(d.folders)) return res(400, { code: '22023', message: 'lt_sync: that is not a preset library' });
      if (row.rev !== b.p_rev) return res(200, { ok: false, rev: row.rev });
      if (row.data != null) S.hist.push(copy(row));
      Object.assign(row, { data: copy(d), rev: row.rev + 1, by: String(b.p_by || '').slice(0, 80) });
      return res(200, { ok: true, rev: row.rev });
    }
    const hs = Array.isArray(b.p_hashes) ? b.p_hashes : [];
    if (fn === 'lt_media_have') return res(200, hs.slice(0, 200).filter(x => S.media.has(id + ':' + x)));
    if (fn === 'lt_media_get') return res(200, hs.slice(0, 12).filter(x => S.media.has(id + ':' + x)).map(x => {
      let data = S.media.get(id + ':' + x); if (S.tamper === x) data = data.slice(0, -4) + 'AAAA';
      return { hash: x, data }; }));
    if (fn === 'lt_media_put') {
      if (!/^[0-9a-f]{16,64}$/.test(b.p_hash) || String(b.p_data).slice(0, 5) !== 'data:') return res(400, { code: '22023', message: 'lt_sync: that is not an image' });
      if (!S.media.has(id + ':' + b.p_hash)) S.media.set(id + ':' + b.p_hash, b.p_data);
      return res(200, { ok: true });
    }
  };
  return S;
}
const setupOf = (url, key, code) => 'lt-sync:' + Buffer.from(JSON.stringify({ u: url, k: key, c: code })).toString('base64');
let TEST_CODES = [];   // the short-code entries the test consoles carry (in place of the church's)

/* ======================================================= the consoles ============== */
function memStorage(seed) {
  const mem = {};
  for (const k in (seed || {})) mem[k] = String(seed[k]);
  return { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; },
           clear: () => { for (const k in mem) delete mem[k]; }, key: i => Object.keys(mem)[i] || null, get length() { return Object.keys(mem).length; }, _mem: mem };
}
function boot(S, name, seed, url, page) {
  const st = memStorage(seed);
  const log = { other: [] };
  const dom = new JSDOM(page || html, {
    url: url || 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      Object.defineProperty(w, 'localStorage', { configurable: true, get: () => st });
      Object.defineProperty(w, 'crypto', { configurable: true, value: require('crypto').webcrypto });
      w.LT_CLOUD_CODES = TEST_CODES;
      w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0);
      w.confirm = () => true; w.alert = () => {}; w.open = () => null;
      w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      Object.defineProperty(w.navigator, 'clipboard', { configurable: true, value: { writeText: (t) => { log.copied = String(t); return Promise.resolve(); } } });
      w.fetch = (u, o) => {
        const s = String(u);
        if (s.indexOf(URL0) === 0) return S.fetch(s, o);
        log.other.push(s);
        if (/supabase/i.test(s)) log.strayCloud = s;
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}), text: () => Promise.resolve('{}') });
      };
      w.console.error = (...a) => errors.push(name + ': ' + a.join(' ')); w.onerror = (m) => errors.push(name + ': ' + String(m));
    }
  });
  return { name, dom, W: dom.window, D: dom.window.document, st, log };
}
// the Cloud sync page of Settings, opened by the gear when it isn't on show (nobody gets there past the sign-in screen)
const cloudSec = (pc) => { const at = () => pc.D.querySelector('#pfPage .sec[data-sec="cloud"]'); if (!at() && !pc.D.querySelector('.lt-gate')) settings(pc.W, 'cloud'); return at(); };
const field = (pc, k) => cloudSec(pc) && cloudSec(pc).querySelector('[data-cloud="' + k + '"]');
function type(pc, k, v) { const i = field(pc, k); i.value = v; i.dispatchEvent(new pc.W.Event('input')); }
const status = (pc) => pc.W.ltCloud.status();
const lsJSON = (pc, k) => { try { return JSON.parse(pc.st.getItem(k)); } catch (e) { return null; } };
const lib = (pc) => lsJSON(pc, 'pplt.presets.v2');
const looks = (pc) => { const out = {}; ((lib(pc) || {}).folders || []).forEach(f => f.items.forEach(p => { out[p.id] = { name: p.name, folder: f.name, config: p.config }; })); return out; };
const lookNames = (pc) => Object.values(looks(pc)).map(l => l.folder + '/' + l.name).sort();
async function connect(pc, setup, dev) {
  type(pc, 'code', setup);
  if (dev) type(pc, 'device', dev);
  field(pc, 'signin').click();
  await waitFor(() => status(pc).signedIn && status(pc).state === 'ok' || (cloudSec(pc).querySelector('#cloudMsg') || {}).textContent);
  await sleep(20);
}
async function sync(pc) { await pc.W.ltCloud.syncNow(); await sleep(5); return status(pc); }
let LIB = '';
const serverDoc = (S, id) => S.lib.get(id || LIB);

(async () => {
  const S = fakeSupabase();
  const made = S.makeLibrary('Lower thirds');     // select public.lt_library_key('Lower thirds', ...)
  LIB = made.id;
  const CODE = made.code, SETUP = (c) => P.W.cloudSetupCode(URL0, KEY, c || CODE);
  // a second library reached by a short code; a decoy entry first (the first that opens wins)
  const desk = S.makeLibrary('Front desk');
  const WORD = 'Front Desk';
  TEST_CODES = [await cloudCode.seal('youth room', setupOf(URL0, KEY, 'lt_' + 'cd'.repeat(32)), { rounds: 100000 }),
                await cloudCode.seal(WORD, setupOf(URL0, KEY, desk.code), { rounds: 100000 })];
  // a throwaway console for the pure functions
  const P = boot(fakeSupabase(), 'pure', {});
  const W = P.W;
  await sleep(50);

  /* ======================================================= pure pieces ============ */
  {
    const h1 = W.cloudHash('hello'), h2 = W.cloudHash('hello'), h3 = W.cloudHash('hellp');
    ok('cloudHash: 28 hex chars, stable, different for different input', /^[0-9a-f]{28}$/.test(h1) && h1 === h2 && h1 !== h3);
    ok('cloudHash: the same text at a different length differs', W.cloudHash('a') !== W.cloudHash('aa') && W.cloudHash('') .length === 28);
    ok('cloudCanon: key order never matters (the server hands jsonb keys back in its own order)',
       W.cloudCanon({ b: 1, a: { d: [2, { y: 1, x: 2 }], c: 3 } }) === W.cloudCanon({ a: { c: 3, d: [2, { x: 2, y: 1 }] }, b: 1 }));
    ok('cloudCanon: undefined keys dropped like JSON', W.cloudCanon({ a: 1, b: undefined }) === W.cloudCanon({ a: 1 }));
    const big = 'data:image/png;base64,' + 'iVBORw0KGgo'.repeat(400), small = 'data:image/png;base64,AAAA';
    const media = {};
    const packed = W.cloudPackMedia({ a: big, b: [small, { c: big }], d: 'text', e: 5 }, media);
    const ref = 'ltmedia:v1:' + W.cloudHash(big);
    ok('images over 2 KB become references; small ones and other values stay', packed.a === ref && packed.b[1].c === ref && packed.b[0] === small && packed.d === 'text' && packed.e === 5);
    ok('an image used twice is one media entry', Object.keys(media).length === 1 && media[W.cloudHash(big)] === big);
    ok('cloudRefs finds every reference', [...W.cloudRefs(packed)].join() === W.cloudHash(big));
    ok('unpacking restores the exact original', JSON.stringify(W.cloudUnpackMedia(packed, media)) === JSON.stringify({ a: big, b: [small, { c: big }], d: 'text', e: 5 }));
    let threw = false; try { W.cloudUnpackMedia({ a: ref }, {}); } catch (e) { threw = true; }
    ok('unpacking with an image missing throws (never puts a reference into a look)', threw);
    ok('a text that merely starts with "ltmedia:" is not a reference', W.cloudUnpackMedia({ a: 'ltmedia:hello' }, {}).a === 'ltmedia:hello');
  }
  {
    // merge fixtures: doc form. B = index of base.
    const look = (id, name, v) => ({ id, name, config: { v: v || 0, elements: [] } });
    const doc = (folders, pp) => ({ v: 1, folders, pplib: pp || { labels: [], groups: [] } });
    const base = doc([{ id: 'F1', name: 'Sunday', items: [look('a', 'A'), look('b', 'B'), look('c', 'C'), look('d', 'D')] },
                      { id: 'F2', name: 'Christmas', items: [look('x', 'X')] }]);
    const B = W.cloudIndex(base);
    const clone = (o) => JSON.parse(JSON.stringify(o));
    const find = (d, id) => { for (const f of d.folders) for (const p of f.items) if (p.id === id) return Object.assign({ folder: f.id }, p); return null; };
    // L: edit a, delete b, add n1 after a, rename folder F2.  R: edit c, delete d, add r1 at end
    const L = clone(base); L.folders[0].items[0].config.v = 1; L.folders[0].items.splice(1, 1);
    L.folders[0].items.splice(1, 0, look('n1', 'New here')); L.folders[1].name = 'Christmas 2026';
    const R = clone(base); R.folders[0].items[2].config.v = 2; R.folders[0].items.splice(3, 1); R.folders[0].items.push(look('r1', 'New there'));
    const M = W.cloudMerge(B, L, R);
    ok('merge: an edit here and an edit there both survive', find(M, 'a').config.v === 1 && find(M, 'c').config.v === 2);
    ok('merge: deleted here (untouched there) stays deleted; deleted there stays deleted', !find(M, 'b') && !find(M, 'd'));
    ok('merge: new looks from both sides are kept', !!find(M, 'n1') && !!find(M, 'r1'));
    ok('merge: order is the cloud\'s, with the new local look after its neighbour',
       M.folders[0].items.map(p => p.id).join() === 'a,n1,c,r1', M.folders[0].items.map(p => p.id).join());
    ok('merge: a folder renamed here keeps the new name', M.folders[1].name === 'Christmas 2026');
    // delete vs edit
    const L2 = clone(base); L2.folders[0].items.splice(0, 1);              // a deleted here
    const R2 = clone(base); R2.folders[0].items[0].name = 'A (edited there)';
    ok('merge: deleted here but edited there -> kept, with the edit', find(W.cloudMerge(B, L2, R2), 'a').name === 'A (edited there)');
    const L3 = clone(base); L3.folders[0].items[0].name = 'A (edited here)';
    const R3 = clone(base); R3.folders[0].items.splice(0, 1);
    ok('merge: edited here but deleted there -> kept, with the edit', find(W.cloudMerge(B, L3, R3), 'a').name === 'A (edited here)');
    const L4 = clone(base); L4.folders[0].items[0].name = 'A here';
    const R4 = clone(base); R4.folders[0].items[0].name = 'A there';
    ok('merge: the same look edited on both sides -> this PC\'s edit wins', find(W.cloudMerge(B, L4, R4), 'a').name === 'A here');
    // move vs edit
    const L5 = clone(base); const mv = L5.folders[0].items.splice(1, 1)[0]; L5.folders[1].items.push(mv);   // b moved to F2
    const R5 = clone(base); R5.folders[0].items[1].config.v = 9;
    const M5 = W.cloudMerge(B, L5, R5);
    ok('merge: moved here + edited there -> in the new folder, with the edit', find(M5, 'b').folder === 'F2' && find(M5, 'b').config.v === 9);
    // folder deleted there, look added to it here
    const L6 = clone(base); L6.folders[1].items.push(look('y', 'Y'));
    const R6 = clone(base); R6.folders.splice(1, 1);
    const M6 = W.cloudMerge(B, L6, R6);
    ok('merge: folder deleted there but a look added to it here -> folder kept with only the new look',
       M6.folders.length === 2 && M6.folders[1].id === 'F2' && M6.folders[1].items.map(p => p.id).join() === 'y');
    const L7 = clone(base); L7.folders.splice(1, 1);
    const M7 = W.cloudMerge(B, L7, clone(base));
    ok('merge: a folder (and its looks) deleted here, untouched there -> gone', M7.folders.length === 1 && !find(M7, 'x'));
    const M8 = W.cloudMerge(B, clone(base), clone(base));
    ok('merge: nothing changed -> identical to the base', W.cloudSameIndex(W.cloudIndex(M8), B));
    // labels
    const M9 = W.cloudMerge(B, doc(clone(base.folders), { labels: ['Scripture', 'Lyrics'], groups: ['Verse'] }),
                              doc(clone(base.folders), { labels: ['scripture', 'Sermon'], groups: [] }));
    ok('merge: ProPresenter labels are a union, case-insensitively, this PC first', M9.pplib.labels.join() === 'Scripture,Lyrics,Sermon' && M9.pplib.groups.join() === 'Verse');
    const many = Array.from({ length: 150 }, (_, i) => 'L' + i);
    ok('merge: the label union is capped at 120 like the local list', W.cloudMerge(B, doc([], { labels: many, groups: [] }), doc([], { labels: ['zz'], groups: [] })).pplib.labels.length === 120);
    // adoption (first sync)
    const Ra = doc([{ id: 'R-my', name: 'My Presets', items: [look('p1', 'Sermon', 1)] }, { id: 'R-x', name: 'Christmas', items: [look('x1', 'Snow', 7)] }]);
    const La = doc([{ id: 'L-my', name: 'my presets', items: [look('p9', 'Worship', 3), look('p8', 'Sermon', 2)] }, { id: 'L-x', name: 'Christmas', items: [look('x2', 'Snow', 7)] }]);
    const A = W.cloudAdopt(La, Ra, 'Church PC');
    const Ma = W.cloudMerge(W.cloudEmptyIndex(), A, Ra);
    ok('first sync: same-named folders become one', Ma.folders.length === 2 && Ma.folders.map(f => f.id).join() === 'R-my,R-x');
    ok('first sync: an identical look in both (a pack added on both PCs) is not doubled', Ma.folders[1].items.length === 1 && Ma.folders[1].items[0].id === 'x1');
    ok('first sync: same name, different content -> both kept, this PC\'s copy named after it',
       Ma.folders[0].items.map(p => p.name).sort().join() === 'Sermon,Sermon (Church PC),Worship');
    // cleaning
    const junk = [null, 5, 'x', [], { folders: 'oops' }, { folders: [null, 5, { id: 3 }, { id: 'ok', items: 'x' }, { id: 'ok' }, { id: 'f2', items: [{ id: 'p' }, { id: 'p2', config: [] }, { id: 'p3', config: {} }, { id: 'p3', config: {} }] }], pplib: { labels: [1, 'a'], groups: 'g' } }];
    let fine = true;
    junk.forEach(j => { try { const c = W.cloudCleanDoc(j); if (!Array.isArray(c.folders)) fine = false; } catch (e) { fine = false; } });
    const cj = W.cloudCleanDoc(junk[5]);
    ok('a hostile cloud document is rebuilt from known-good pieces, never throws', fine && cj.folders.map(f => f.id).join() === 'ok,f2' &&
       cj.folders[1].items.map(p => p.id).join() === 'p3' && cj.pplib.labels.join() === 'a' && cj.pplib.groups.length === 0);
    const C0 = 'lt_' + 'ab'.repeat(32);
    const code = W.cloudSetupCode(URL0, KEY, C0);
    ok('setup code round-trips the address, the key and the sync code', /^lt-sync:/.test(code) &&
       JSON.stringify(W.cloudParseSetup(code)) === JSON.stringify({ url: URL0, key: KEY, code: C0 }) && Object.keys(JSON.parse(W.atob(code.slice(8)))).join() === 'u,k,c');
    ok('a setup code pasted with line breaks or spaces in it still reads',
       JSON.stringify(W.cloudParseSetup(' ' + code.slice(0, 30) + '\n  ' + code.slice(30) + ' ')) === JSON.stringify(W.cloudParseSetup(code)));
    // what lt_library_key() hands back: jsonb text (its own key order and spacing), base64
    const fromDb = 'lt-sync:' + Buffer.from('{"c": "' + C0 + '", "k": "' + KEY + '", "u": "' + URL0 + '"}').toString('base64');
    ok('the setup code the database makes reads the same', JSON.stringify(W.cloudParseSetup(fromDb)) === JSON.stringify({ url: URL0, key: KEY, code: C0 }));
    ok('a garbled setup code, or one without a proper sync code, is ignored', W.cloudParseSetup('lt-sync:!!!') === null && W.cloudParseSetup('https://x') === null &&
       W.cloudParseSetup(W.cloudSetupCode(URL0, KEY, 'lt_short')) === null && W.cloudParseSetup(W.cloudSetupCode(URL0, KEY, '')) === null);
    // short sync codes
    ok('a short code ignores capitals and extra spaces', W.cloudWord('  Front   DESK ') === 'front desk' && W.cloudWord('') === '');
    const un = async (w) => JSON.stringify(await W.cloudUnlock(w, TEST_CODES));
    const want = JSON.stringify({ url: URL0, key: KEY, code: desk.code });
    ok('the right short code unlocks its setup code (the entry tools/cloud-code.js made)', await un('front desk') === want && await un(' FRONT  Desk ') === want, await un('front desk'));
    ok('a wrong or empty short code unlocks nothing', await un('front') === 'null' && await un('front desk2') === 'null' && await un('') === 'null' &&
       JSON.stringify(await W.cloudUnlock('front desk', [{ n: 100000, s: 'AAAA', i: 'AAAA', d: 'AAAA' }])) === 'null');
    ok('tools/cloud-code.js opens what it seals, and only with the right word', await cloudCode.open('FRONT DESK', TEST_CODES[1]) === setupOf(URL0, KEY, desk.code) &&
       await cloudCode.open('front', TEST_CODES[1]) === null);
    const shipped = W.eval('CLOUD_CODES');
    const b = (x) => Buffer.from(String(x || ''), 'base64').length;
    ok('the shipped short-code entries are well formed (600,000 rounds, 16-byte salt, 12-byte nonce)', Array.isArray(shipped) && shipped.length >= 1 &&
       shipped.every(e => e.n >= 600000 && b(e.s) === 16 && b(e.i) === 12 && b(e.d) > 100), JSON.stringify(shipped).slice(0, 200));
    ok('lt.html holds no database address, key or setup code in clear (the repo is public)', !/supabase\.co|sb_publishable_|sb_secret_|lt-sync:eyJ|"lt_[0-9a-f]{64}"/.test(html));
  }

  /* ======================================================= two PCs ================ */
  const IMG = 'data:image/png;base64,' + 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB'.repeat(200);
  const IMG2 = 'data:image/jpeg;base64,' + '/9j/4AAQSkZJRgABAQ'.repeat(300);
  const cfg = (W, tag, img) => { const c = W.defaultConfig(); c.elements = (c.elements || []).slice(0, 1); c.tag = tag; if (img) c.bgImage = img; delete c.conn; return c; };
  // a pack look is the same JSON on every PC (it comes with the app), element ids and all
  const XMAS = cfg(W, 'X', IMG2);
  const macSeed = (W) => ({
    'pplt.presets.v2': JSON.stringify({ folders: [
      { id: 'fMac', name: 'My Presets', items: [{ id: 'pA', name: 'Sermon', config: cfg(W, 'A', IMG) }, { id: 'pB', name: 'Announcements', config: cfg(W, 'B', IMG) }] },
      { id: 'fXm1', name: 'Christmas', items: [{ id: 'x1', name: 'Snow', config: XMAS }] }] }),
    'pplt.preview.v2': JSON.stringify(Object.assign(W.defaultConfig(), { conn: { host: '10.0.0.99', port: 1025 } })),
    'pplt.pplib.v1': JSON.stringify({ labels: ['Scripture'], groups: ['Verse'] })
  });
  const churchSeed = (W) => ({
    'pplt.presets.v2': JSON.stringify({ folders: [
      { id: 'fCh', name: 'My Presets', items: [{ id: 'pC', name: 'Worship', config: cfg(W, 'C') }] },
      { id: 'fXm2', name: 'Christmas', items: [{ id: 'x2', name: 'Snow', config: XMAS }] },
      { id: 'fImp', name: 'Imported', items: [{ id: 'dup', name: 'Copy one', config: cfg(W, 'D1') }, { id: 'dup', name: 'Copy two', config: cfg(W, 'D2') }] }] }),
    'pplt.pplib.v1': JSON.stringify({ labels: ['Lyrics', 'scripture'], groups: [] })
  });

  const mac = boot(S, 'Mac', macSeed(W));
  const church = boot(S, 'Church', churchSeed(W));
  await sleep(80);

  // ---------- not connected ----------
  ok('not connected: the Cloud sync section asks for the setup code (masked, like a password)', !!field(mac, 'code') && field(mac, 'code').type === 'password' && !!field(mac, 'signin'));
  ok('not connected: the pill says off, the operator cell is hidden', mac.D.getElementById('cloudTxt').textContent === 'Cloud sync: off' && mac.D.getElementById('opCloud').style.display === 'none');
  ok('not connected: booting makes no cloud request', S.log.length === 0);
  ok('the device name defaults to a guess for this PC', field(mac, 'device').value.length > 0);

  // ---------- connecting: errors ----------
  const msgOf = (pc) => pc.D.getElementById('cloudMsg').textContent;
  const tryCode = async (pc, setup, re) => { type(pc, 'code', setup); field(pc, 'signin').click(); await waitFor(() => re.test(msgOf(pc))); };
  await tryCode(mac, 'hello there', /didn't work/);
  ok('a short code that unlocks nothing is refused before anything is sent', /sync code didn't work/.test(msgOf(mac)) && S.log.length === 0);
  await tryCode(mac, SETUP().slice(0, 40), /cut short/);
  ok('a long code cut short is refused before anything is sent', /cut short/.test(msgOf(mac)) && S.log.length === 0);
  await tryCode(mac, '   ', /first/);
  ok('an empty field asks for the code', /Type the sync code first/.test(msgOf(mac)) && S.log.length === 0);
  await tryCode(mac, W.cloudSetupCode('ftp://nope', KEY, CODE), /address/);
  ok('a setup code with a strange address is refused before anything is sent', /strange address/.test(msgOf(mac)) && S.log.length === 0);
  await tryCode(mac, SETUP('lt_' + '0'.repeat(64)), /valid/);
  ok('a code the server doesn\'t know (replaced) says so, and stays off', /isn't valid any more/.test(msgOf(mac)) && !status(mac).signedIn);
  await tryCode(mac, W.cloudSetupCode(URL0, 'sb_publishable_WRONG', CODE), /key/);
  ok('a wrong public key says so', /key in that setup code isn't accepted/.test(msgOf(mac)));
  S.down = true; await tryCode(mac, SETUP(), /reach/); S.down = false;
  ok('no internet says so', /Couldn't reach/.test(msgOf(mac)) && !status(mac).signedIn);
  ok('a failed paste leaves nothing behind on this PC', !(lsJSON(mac, 'pplt.cloud.v1') || {}).code && serverDoc(S).rev === 0);

  // ---------- Mac connects: the first upload ----------
  const before = JSON.stringify(lib(mac));
  S.log.length = 0;
  await connect(mac, SETUP(), 'Mac');
  let row = serverDoc(S);
  ok('Mac connects and syncs', status(mac).signedIn && status(mac).state === 'ok' && !!row && row.rev > 0, JSON.stringify(status(mac)));
  ok('the library went up as revision 1, labelled with the PC', row && row.rev === 1 && row.by === 'Mac');
  ok('every request is a POST to an lt_ function, with the public key and no login token', S.log.length > 0 &&
     S.log.every(l => /^POST \/rest\/v1\/rpc\/lt_(sync|media|people)_[a-z]+$/.test(l)) && !S.sawAuth, S.log.join(' '));
  const docTxt = JSON.stringify(row && row.data);
  ok('the cloud doc holds image REFERENCES, not the images', docTxt.indexOf('iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB') < 0 && /ltmedia:v1:[0-9a-f]{28}/.test(docTxt));
  ok('each image is stored once, though two looks share it', [...S.media.keys()].filter(k => k.indexOf(LIB + ':') === 0).length === 2);
  ok('per-PC things never travel: no ProPresenter connection, no Preview, no folder open/closed state',
     docTxt.indexOf('10.0.0.99') < 0 && !/"conn"/.test(docTxt) && !/"_open"/.test(docTxt) && !('preview' in row.data));
  ok('Mac\'s own presets are untouched by the upload', JSON.stringify(lib(mac)) === before);
  ok('the labels went up too', JSON.stringify(row.data.pplib) === JSON.stringify({ labels: ['Scripture'], groups: ['Verse'] }));
  ok('the sync code is kept only in the sync settings', Object.keys(mac.st._mem).filter(k => mac.st._mem[k].indexOf(CODE) >= 0).join() === 'pplt.cloud.v1');
  ok('connected: the section names the library, the pill says synced', /Syncing with the \u201cLower thirds\u201d library/.test(cloudSec(mac).textContent) &&
     /^Cloud: synced just now/.test(mac.D.getElementById('cloudTxt').textContent) && mac.D.getElementById('cloudPill').className === 'relaypill on');
  ok('connected: the code field is gone', !field(mac, 'code') && !!field(mac, 'sync') && cloudSec(mac).textContent.indexOf(CODE) < 0);
  ok('Copy setup code copies the whole setup code, and warns it\'s private', (field(mac, 'copy').click(), await sleep(10), (W.cloudParseSetup(mac.log.copied || '') || {}).code === CODE) &&
     /private/.test(field(mac, 'copy').title));

  // ---------- Church joins, with the code copied on the Mac ----------
  await connect(church, mac.log.copied, 'Church PC');
  ok('Church connects and syncs', status(church).state === 'ok', JSON.stringify(status(church)));
  const cl = lib(church);
  ok('Church now has Mac\'s looks AND its own', JSON.stringify(lookNames(church)) === JSON.stringify(
     ['Christmas/Snow', 'Imported/Copy one', 'Imported/Copy two', 'My Presets/Announcements', 'My Presets/Sermon', 'My Presets/Worship']), JSON.stringify(lookNames(church)));
  ok('one "My Presets" (not two), and the Christmas pack added on both PCs isn\'t doubled', cl.folders.filter(f => f.name === 'My Presets').length === 1 && cl.folders.find(f => f.name === 'Christmas').items.length === 1);
  const ids = []; cl.folders.forEach(f => f.items.forEach(p => ids.push(p.id)));
  ok('the two looks that shared an id now have their own', new Set(ids).size === ids.length);
  ok('images came back inline, byte for byte', looks(church).pA.config.bgImage === IMG && looks(church).x1.config.bgImage === IMG2);
  ok('the merge went back up as revision 2', serverDoc(S).rev === 2 && serverDoc(S).by === 'Church PC');
  ok('the label lists merged', JSON.stringify(lsJSON(church, 'pplt.pplib.v1').labels) === JSON.stringify(['Lyrics', 'scripture']) || lsJSON(church, 'pplt.pplib.v1').labels.length === 2);
  ok('the Church presets panel shows the new looks', /Announcements/.test(church.D.querySelector('details.sec[data-sec="presets"]').textContent));
  const xmasFolder = (pc) => [...pc.D.querySelectorAll('details.sec[data-sec="presets"] .folder')].find(f => /Christmas/.test(f.querySelector('.fn').textContent));
  xmasFolder(mac).querySelector('.fn').click(); await sleep(5);       // the operator collapses a folder on the Mac
  await sync(mac);
  ok('Mac picks up Church\'s looks on its next sync', JSON.stringify(lookNames(mac)) === JSON.stringify(lookNames(church)));
  ok('Mac\'s collapsed folder stays collapsed through the sync (open/closed is per PC)', !!xmasFolder(mac) && xmasFolder(mac).querySelectorAll('.preset').length === 0 &&
     xmasFolder(church).querySelectorAll('.preset').length === 1);
  ok('Mac learned the Church label list', lsJSON(mac, 'pplt.pplib.v1').labels.some(l => l === 'Lyrics'));
  ok('Mac\'s status names the other PC as the last change', /last change from Church PC/.test(mac.D.getElementById('cloudStat').textContent));

  // ---------- a look saved on the Mac reaches the church ----------
  {
    const btn = [...mac.D.querySelectorAll('details.sec[data-sec="presets"] button')].find(b => /Save Preview as a look/.test(b.textContent));
    btn.click(); await sleep(10);
    const dlg = mac.D.querySelector('.lt-ask:not(.lt-set)');
    dlg.querySelector('input').value = 'Baptism Sunday';
    dlg.querySelector('[data-ask="ok"]').click();
    await sleep(10);
    await sync(mac);
    ok('Mac: a newly saved look goes up', JSON.stringify(serverDoc(S).data).indexOf('Baptism Sunday') > 0);
    // church: someone is typing in another field when it arrives, and the look tiles are showing
    const other = [...church.D.querySelectorAll('#panels input[type="text"]')].find(i => !i.closest('details.sec[data-sec="presets"]') && !i.closest('details.sec[data-sec="cloud"]'));
    other.focus();
    await sync(church);
    ok('Church: the new look arrives in its presets', lookNames(church).indexOf('My Presets/Baptism Sunday') >= 0);
    ok('Church: the presets panel repaints with it', /Baptism Sunday/.test(church.D.querySelector('details.sec[data-sec="presets"]').textContent));
    ok('Church: the field being typed in keeps focus (only the presets panel was repainted)', church.D.activeElement === other && other.isConnected);
    church.D.querySelector('#viewSwitch button[data-view="shows"]').click(); await sleep(20);
    church.D.getElementById('shLooksBtn').click(); await sleep(20);
    ok('Shows: a healthy sync is just the green dot (no words), and says so on hover', church.D.getElementById('opCloud').style.display === '' && church.D.getElementById('opCloudDot').className === 'ops-dot ok' && church.D.getElementById('opCloudTxt').textContent === '' && /Looks synced/.test(church.D.getElementById('opCloud').title));
    const grid = () => church.D.getElementById('shLooks') ? church.D.getElementById('shLooks').textContent : '';
    ok('Shows: the look is a tile', /Baptism Sunday/.test(grid()));
    // and a rename from the Mac re-tiles the grid while it's showing
    const ml = lib(mac); ml.folders.forEach(f => f.items.forEach(p => { if (p.name === 'Baptism Sunday') p.name = 'Baptism Sunday (2)'; }));
    mac.st.setItem('pplt.presets.v2', JSON.stringify(ml));
  }
  // (Mac's presets above were edited behind its back for the grid test; reload Mac to use them)
  const mac2 = boot(S, 'Mac', Object.assign({}, mac.st._mem));
  mac.W.close();
  await sleep(80);
  ok('a reloaded console stays connected', status(mac2).signedIn);
  await sync(mac2); await sync(church);
  ok('Shows: a rename from the other PC re-tiles the looks', /Baptism Sunday \(2\)/.test(church.D.getElementById('shLooks').textContent));

  // ---------- concurrent edits ----------
  {
    // Mac renames Sermon; Church deletes Announcements; neither has seen the other's change
    const ml = lib(mac2); ml.folders.forEach(f => f.items.forEach(p => { if (p.id === 'pA') p.name = 'Sermon (Mac)'; }));
    mac2.st.setItem('pplt.presets.v2', JSON.stringify(ml));
    const m3 = boot(S, 'Mac', Object.assign({}, mac2.st._mem)); mac2.W.close(); await sleep(60);
    await sync(m3);
    const trash = [...church.D.querySelectorAll('details.sec[data-sec="presets"] .preset')].find(n => /Announcements/.test(n.textContent)).querySelector('button.danger');
    trash.click(); await sleep(10);
    await sync(church);
    ok('concurrent: Church kept its delete AND got Mac\'s rename', !looks(church).pB && looks(church).pA.name === 'Sermon (Mac)');
    await sync(m3);
    ok('concurrent: Mac got the delete and kept its rename', !looks(m3).pB && looks(m3).pA.name === 'Sermon (Mac)');
    ok('concurrent: both PCs end up identical', JSON.stringify(lookNames(m3)) === JSON.stringify(lookNames(church)));

    // delete on Mac, edit on Church before it heard -> the edited look survives everywhere
    const mlib = lib(m3); mlib.folders.forEach(f => { f.items = f.items.filter(p => p.id !== 'pC'); });
    m3.st.setItem('pplt.presets.v2', JSON.stringify(mlib));
    // Church's edit is made, and its console closed, before Mac's delete is sent: left running, it
    // could pick the delete up on its own timer first (a slow PC did), and there'd be no edit to keep
    const cl2 = lib(church); cl2.folders.forEach(f => f.items.forEach(p => { if (p.id === 'pC') p.name = 'Worship (new key)'; }));
    church.st.setItem('pplt.presets.v2', JSON.stringify(cl2));
    const chMem = Object.assign({}, church.st._mem); church.W.close();
    const m4 = boot(S, 'Mac', Object.assign({}, m3.st._mem)); m3.W.close(); await sleep(60);
    await sync(m4);
    const ch2 = boot(S, 'Church', chMem); await sleep(60);
    await sync(ch2); await sync(m4);
    ok('delete on one PC vs edit on the other: the edited look is kept on both', looks(ch2).pC && looks(ch2).pC.name === 'Worship (new key)' && looks(m4).pC && looks(m4).pC.name === 'Worship (new key)');

    // the same look changed on both: the one that syncs second wins, on both
    const a = lib(m4); a.folders.forEach(f => f.items.forEach(p => { if (p.id === 'x1') p.name = 'Snow (Mac)'; })); m4.st.setItem('pplt.presets.v2', JSON.stringify(a));
    const b = lib(ch2); b.folders.forEach(f => f.items.forEach(p => { if (p.id === 'x1') p.name = 'Snow (Church)'; })); ch2.st.setItem('pplt.presets.v2', JSON.stringify(b));
    const m5 = boot(S, 'Mac', Object.assign({}, m4.st._mem)); m4.W.close();
    const ch3 = boot(S, 'Church', Object.assign({}, ch2.st._mem)); ch2.W.close(); await sleep(60);
    await sync(m5); await sync(ch3); await sync(m5);
    ok('the same look edited on both: the later sync wins, and both agree', looks(ch3).x1.name === 'Snow (Church)' && looks(m5).x1.name === 'Snow (Church)');

    // ---------- a save made while the download is in flight is not painted over ----------
    const z = lib(m5); z.folders[0].items.push({ id: 'pZ', name: 'From Mac', config: cfg(W, 'Z') }); m5.st.setItem('pplt.presets.v2', JSON.stringify(z));
    const m6 = boot(S, 'Mac', Object.assign({}, m5.st._mem)); m5.W.close(); await sleep(60);
    await sync(m6);
    S.onRowRead = async () => {   // the operator at church saves a look just as the download starts
      const btn = [...ch3.D.querySelectorAll('details.sec[data-sec="presets"] button')].find(x => /Save Preview as a look/.test(x.textContent));
      btn.click(); await sleep(5);
      const dlg = ch3.D.querySelector('.lt-ask:not(.lt-set)'); dlg.querySelector('input').value = 'Saved mid-sync'; dlg.querySelector('[data-ask="ok"]').click();
    };
    await sync(ch3); await sleep(30); await sync(ch3);
    ok('a look saved while a download was in flight survives, next to the downloaded one', lookNames(ch3).indexOf('My Presets/Saved mid-sync') >= 0 && lookNames(ch3).indexOf('My Presets/From Mac') >= 0);
    await sync(m6);
    ok('...and reaches the other PC', lookNames(m6).indexOf('My Presets/Saved mid-sync') >= 0);

    // ---------- a naming dialog holds the apply back ----------
    const y = lib(m6); y.folders[0].items.push({ id: 'pY', name: 'While naming', config: cfg(W, 'Y') }); m6.st.setItem('pplt.presets.v2', JSON.stringify(y));
    const m7 = boot(S, 'Mac', Object.assign({}, m6.st._mem)); m6.W.close(); await sleep(60);
    [...ch3.D.querySelectorAll('details.sec[data-sec="presets"] button')].find(x => /New folder/.test(x.textContent)).click(); await sleep(5);      // open before the other PC sends it: on a slow machine this one may look by itself in between
    await sync(m7);
    await sync(ch3);
    ok('while a naming dialog is open, an incoming change waits', lookNames(ch3).indexOf('My Presets/While naming') < 0 && !!ch3.D.querySelector('.lt-ask:not(.lt-set)'));
    const dlg = ch3.D.querySelector('.lt-ask:not(.lt-set)'); dlg.querySelector('input').value = 'Easter'; dlg.querySelector('[data-ask="ok"]').click();
    await sleep(10); await sync(ch3);
    ok('...and lands once it closes, next to the new folder', lookNames(ch3).indexOf('My Presets/While naming') >= 0 && lib(ch3).folders.some(f => f.name === 'Easter'));
    await sync(m7);
    ok('...and the new folder reaches the other PC', lib(m7).folders.some(f => f.name === 'Easter'));

    // ---------- offline ----------
    S.down = true;
    const o1 = lib(m7); o1.folders[0].items.push({ id: 'pO', name: 'Made offline', config: cfg(W, 'O') }); m7.st.setItem('pplt.presets.v2', JSON.stringify(o1));
    const m8 = boot(S, 'Mac', Object.assign({}, m7.st._mem)); m7.W.close(); await sleep(60);
    await sync(m8);
    ok('offline: says so, the look is safe on this PC', status(m8).state === 'offline' && lookNames(m8).indexOf('My Presets/Made offline') >= 0 &&
       /offline/.test(m8.D.getElementById('cloudTxt').textContent) && m8.D.getElementById('cloudPill').className === 'relaypill warn');
    ok('offline: the operator bar spells it out (words, amber dot)', m8.D.getElementById('opCloudTxt').textContent === 'Sync offline' && m8.D.getElementById('opCloudDot').className === 'ops-dot warn');
    S.down = false;
    await sync(m8); await sync(ch3);
    ok('back online: what was made offline goes up and reaches the other PC', status(m8).state === 'ok' && lookNames(ch3).indexOf('My Presets/Made offline') >= 0);

    // ---------- the connection drops in the middle of a round ----------
    // The head check answers, then the write fails. The edit that started the round has not
    // reached the cloud, so the next round must still send it; it used to read "nothing to
    // do" and leave it on this PC until the operator happened to change something else.
    S.failFns = new Set(['lt_sync_put']);
    [...m8.D.querySelectorAll('details.sec[data-sec="presets"] button')].find(x => /New folder/.test(x.textContent)).click(); await sleep(5);
    { const dlg = m8.D.querySelector('.lt-ask:not(.lt-set)'); dlg.querySelector('input').value = 'Mid-round'; dlg.querySelector('[data-ask="ok"]').click(); }
    await sleep(10);
    await sync(m8);
    ok('a write that fails mid-round reads offline', status(m8).state === 'offline' && !(serverDoc(S).data.folders || []).some(f => f.name === 'Mid-round'));
    S.failFns = null;
    await sync(m8);
    ok('...and the next round still sends that edit', status(m8).state === 'ok' && (serverDoc(S).data.folders || []).some(f => f.name === 'Mid-round'));
    await sync(ch3);
    ok('...which reaches the other PC', lib(ch3).folders.some(f => f.name === 'Mid-round'));

    // ---------- the sync code is replaced (lt_library_key run again) ----------
    await sync(m8);   // the other PC may have had something of its own to send: with that fetched, both have the same
    const NEW = S.rotate(LIB);
    const keep = JSON.stringify(lib(m8));
    await sync(m8);
    ok('a replaced sync code stops this PC and says so', !status(m8).signedIn && /sync code was replaced/i.test(status(m8).msg) &&
       m8.D.getElementById('cloudTxt').textContent === 'Cloud sync: stopped' && !!field(m8, 'code'));
    ok('...and the looks stay exactly as they were', JSON.stringify(lib(m8)) === keep);
    ok('...and the old code is forgotten here', !(lsJSON(m8, 'pplt.cloud.v1') || {}).code && Object.values(m8.st._mem).every(v => v.indexOf(CODE) < 0));
    const n0 = S.log.length; await m8.W.ltCloud.syncNow();
    ok('...and stopped, it sends nothing', S.log.length === n0);
    const n1 = S.log.length;
    await connect(m8, SETUP(NEW));
    ok('pasting the new setup code picks up where it left off (same library: nothing downloaded again)', status(m8).state === 'ok' && JSON.stringify(lib(m8)) === keep &&
       S.log.slice(n1).every(l => !/lt_sync_get|lt_media_get/.test(l)), S.log.slice(n1).join(' '));
    await sync(ch3);   // church had the old code too
    ok('the other PC stops as well until it gets the new code', !status(ch3).signedIn);
    await connect(ch3, SETUP(NEW));

    // ---------- tampered image, garbage row, missing tables ----------
    const t1 = lib(m8); t1.folders[0].items.push({ id: 'pT', name: 'New image', config: cfg(W, 'T', IMG.replace('AAAB', 'AAAC')) }); m8.st.setItem('pplt.presets.v2', JSON.stringify(t1));
    const m9 = boot(S, 'Mac', Object.assign({}, m8.st._mem)); m8.W.close(); await sleep(60);
    await sync(m9);
    S.tamper = W.cloudHash(IMG.replace('AAAB', 'AAAC'));
    const chBefore = JSON.stringify(lib(ch3));
    await sync(ch3);
    ok('an image whose content doesn\'t match its hash is refused, and nothing is applied', status(ch3).state === 'error' && /image/.test(status(ch3).msg) && JSON.stringify(lib(ch3)) === chBefore);
    ok('the problem shows on the pill', ch3.D.getElementById('cloudPill').className === 'relaypill err');
    S.tamper = null;
    await sync(ch3);
    ok('...and it applies once the image is good', status(ch3).state === 'ok' && looks(ch3).pT && looks(ch3).pT.config.bgImage === IMG.replace('AAAB', 'AAAC'));

    serverDoc(S).data = { folders: 'oops' }; serverDoc(S).rev += 1;
    const chLib = JSON.stringify(lookNames(ch3));
    await sync(ch3);
    ok('a garbage cloud row never empties this PC\'s presets...', JSON.stringify(lookNames(ch3)) === chLib, JSON.stringify(lookNames(ch3)));
    ok('...and is repaired from this PC', Array.isArray(serverDoc(S).data.folders) && serverDoc(S).data.folders.length === lib(ch3).folders.length);

    S.noSetup = true;
    await sync(ch3);
    ok('a database without the lt_ functions says what to run', status(ch3).state === 'error' && /supabase\/lt-sync\.sql/.test(status(ch3).msg) && status(ch3).signedIn);
    S.noSetup = false;

    // ---------- Stop syncing ----------
    const cKeep = JSON.stringify(lib(ch3)), revKeep = serverDoc(S).rev;
    field(ch3, 'signout').click(); await sleep(20);
    ok('Stop syncing: back to the code field, the looks untouched', !status(ch3).signedIn && !!field(ch3, 'code') && JSON.stringify(lib(ch3)) === cKeep &&
       !(lsJSON(ch3, 'pplt.cloud.v1') || {}).code && ch3.D.getElementById('opCloud').style.display === 'none');
    ok('...and nothing changed on the server', serverDoc(S).rev === revKeep);

    // ---------- another library's code sees none of it ----------
    const youth = S.makeLibrary('Youth');
    const other = boot(S, 'Other', {});
    await sleep(60);
    await connect(other, SETUP(youth.code));
    ok('another library\'s code starts from that (empty) library', status(other).state === 'ok' && lookNames(other).indexOf('My Presets/Sermon (Mac)') < 0 &&
       serverDoc(S, youth.id).rev === 1 && /Youth/.test(cloudSec(other).textContent));
    ok('...and the first library is untouched', serverDoc(S).rev === revKeep);
    other.W.close(); m9.W.close(); ch3.W.close();
  }

  // ---------- a short sync code: typed, not pasted ----------
  {
    const lap = boot(S, 'Laptop', {});
    await sleep(60);
    ok('the field asks for the sync code', field(lap, 'code').placeholder === 'Sync code' && /Sync code/.test(cloudSec(lap).textContent));
    const n0 = S.log.length;
    await tryCode(lap, 'front des', /didn't work/);
    ok('a mistyped short code is refused on this PC, before anything is sent', S.log.length === n0 && !status(lap).signedIn);
    await connect(lap, '  Front   DESK ', 'Laptop');
    ok('a short code (any capitals, extra spaces) connects to its library', status(lap).state === 'ok' &&
       /Syncing with the \u201cFront desk\u201d library/.test(cloudSec(lap).textContent), JSON.stringify(status(lap)) + ' ' + (cloudSec(lap).querySelector('#cloudMsg') || {}).textContent);
    const saved = lsJSON(lap, 'pplt.cloud.v1') || {};
    ok('...it keeps the unlocked sync code, as a pasted code would', saved.code === desk.code && saved.url === URL0 && saved.key === KEY);
    ok('...the other library is untouched', serverDoc(S, desk.id).rev === 1 && serverDoc(S).rev > 0 && lookNames(lap).indexOf('My Presets/Sermon (Mac)') < 0);
    field(lap, 'copy').click(); await sleep(10);
    ok('Copy sync code hands over the short code, not the long one', lap.log.copied === 'Front DESK' && field(lap, 'copy').textContent === 'Copied');
    lap.W.ltCloud && lap.W.close();
  }

  // ---------- the Shows library couldn't be saved here (storage full), then the app restarted ----------
  {
    const lib2 = S.makeLibrary('Studio'), one = (name) => JSON.stringify({ v: 1, folders: [], pres: [{ id: 'p1', name, kind: 'song', folder: '', groups: [{ id: 'g', name: '', slides: [{ id: 's', text: 'x' }] }] }], playlists: [], themes: [] });
    const a = boot(S, 'Studio Mac', { 'pplt.shows.v1': one('Before') });
    await sleep(60);
    await connect(a, SETUP(lib2.code), 'Studio Mac');
    const onServer = () => (((serverDoc(S, lib2.id).data || {}).shows || {}).pres || []).map(p => p.name).join();
    ok('the Shows library goes up with the rest', onServer() === 'Before', onServer());
    const d = a.W.ltShows.doc(); d.pres[0].name = 'After'; a.W.ltShows.set(d); await sync(a);
    ok('...and so does an edit to it', onServer() === 'After', onServer());
    const mem = Object.assign({}, a.st._mem, { 'pplt.shows.v1': one('Before') });          // what this PC could still save
    a.W.close();
    const b = boot(S, 'Studio Mac again', Object.assign({}, mem, { 'pplt.shows.unsaved': '1' }));
    await sleep(60); await sync(b); await sync(b);
    ok('restarted with an older copy than it had sent: the cloud\'s newer one comes down, not the old one up', onServer() === 'After' && b.W.ltShows.doc().pres[0].name === 'After', onServer() + ' / ' + b.W.ltShows.doc().pres[0].name);
    b.W.close();
  }

  // ---------- one computer still on an older version: nothing it doesn't know is lost ----------
  {
    /* 1.40, as far as this goes: it saves only the parts it knows, a slide without its macro and
       a message without its time, and says nothing about what was deleted. */
    const swap = (s, a, b) => { if (s.split(a).length !== 2) throw new Error('older version: ' + a.slice(0, 50) + ' x' + (s.split(a).length - 1)); return s.replace(a, () => b); };
    let OLD = html;
    [['const SHOWS_SYNCED=["folders","pres","playlists","themes","props","msgs","timers","macros","audio","clears","tpls","med","fxs","mls","webs","auls","txts","stgs","cols","cals","gear","opts","uses"]', 'const SHOWS_SYNCED=["folders","pres","playlists","themes","props","msgs"]'],
      ['const SHOWS_LATER=["props","msgs","timers","macros","audio","clears","tpls","med","fxs","mls","webs","auls","txts","stgs","cols","cals","gear","opts","uses"]', 'const SHOWS_LATER=["props","msgs"]'],
      ['...(typeof s.mac==="string"?{mac:shStr(s.mac,40)}:{}),', ''],
      ['...tcOf(p),', ''], ['...(typeof s.tv==="string"?{tv:', '...(false?{tv:'], ['...(Array.isArray(t.slides)?{slides:', '...(false?{slides:'],
      ['ink:shHex(m.ink,"#FFFFFF"),...topMore(m),', 'ink:shHex(m.ink,"#FFFFFF"),'], [',...topMore(p)}; }', '}; }'], ['...("th" in m?{th:', '...(false?{th:'],
      ['.slice(0,60),...("col" in m?{col:', '.slice(0,60),...(false?{col:'], ['...(Array.isArray(t.low)?{low:', '...(false?{low:'],
      ['const o=Object.assign({},s,{gone:gone||{}}); SHOWS_LATER.forEach(k=>{ if(!(o[k]||[]).length&&(has||[]).indexOf(k)<0) delete o[k]; }); return o; }', 'return s; }'],
      ['if(d.shows.gone&&typeof d.shows.gone==="object") out.shows.gone=showsGone(d.shows.gone);', ''],
      ['const showsNews=(a,b)=>', 'const showsNews=()=>false, showsNews0=(a,b)=>']].forEach(([a, b]) => { OLD = swap(OLD, a, b); });
    const aud = 'a'.repeat(64) + '.mp3', DAY = (back) => { const x = new Date(Date.now() - back * 864e5); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
    const full = JSON.stringify({ v: 1, folders: [], pres: [{ id: 'p1', name: 'Song', kind: 'song', tc: { at: 3600.5, f: 25, on: true }, groups: [{ id: 'g', name: '', slides: [{ id: 's1', text: 'One', mac: 'm1', tv: 'Title' }, { id: 's2', text: 'Two' }] }] }], playlists: [], themes: [{ id: 'th1', name: 'Blue', slides: [{ id: 'ts1', label: 'Words' }, { id: 'ts2', label: 'Title', layers: [{ id: 'l1', type: 'text', source: { kind: 'live' } }] }] }],
      props: [{ id: 'o1', name: 'Logo', text: 'LOGO', secs: 20, col: 'co1' }], msgs: [{ id: 'g1', text: 'Hello', secs: 30, th: 'th1' }], timers: [{ id: 't1', name: 'Service', secs: 300, low: [{ s: 60, c: '#F5B301' }] }], cols: [{ id: 'co1', k: 'props', name: 'Corners', one: true }], gear: [{ id: 'ge1', kind: 'ptz', name: 'Camera', cmds: [{ id: 'c1', name: 'Pulpit', n: 3 }] }], cals: [{ id: 'ca1', name: 'Doors', t: '09:30', w: [0], steps: [{ do: 'mac', id: 'm1' }] }], macros: [{ id: 'm1', name: 'Start', col: 'co2', steps: [{ do: 'clear', what: 'props' }] }], audio: [{ id: 'a1', name: 'Pad', file: aud }],
      clears: [{ id: 'k1', name: 'Words', what: ['slide'] }], tpls: [{ id: 'q1', name: 'Usual', items: [{ id: 'i1', kind: 'header', name: 'Worship' }] }],
      mls: [{ id: 'v1', name: 'Loops', items: [{ id: 'x1', src: '/bin/' + 'b'.repeat(64) + '.png', type: 'image', name: 'One' }] }], auls: [{ id: 'u1', name: 'Walk in', items: ['a1'] }], webs: [{ id: 'cam1', name: 'Campus', url: 'https://church.example/cam.m3u8' }],
      opts: [{ id: 'cr', when: 'last', lic: '777' }, { id: 'groups', list: [{ n: 'Refrain', c: '#00AA00', k: 'R' }] }], uses: [{ d: DAY(0), p: 'p1', n: 'Song', c: '6016351' }] });
    const say = (s) => { const sl = s && s.pres && s.pres[0] && s.pres[0].groups[0].slides[0]; return !s ? 'none' : [(s.pres || []).map(p => p.name), sl && sl.mac, (s.msgs || []).map(m => m.secs), ...['timers', 'macros', 'audio', 'props'].map(k => (s[k] || []).map(x => x.name))].map(x => x == null ? '' : String(x)).join(' / '); };
    const own = (s) => ['clears', 'tpls', 'mls', 'auls', 'webs'].map(k => ((s || {})[k] || []).map(x => x.name)).join('/');      // the parts that came with 1.54 and 1.56
    const more = (s) => [s.props[0], s.msgs[0], (s.timers || []).find(t => t.id === 't1') || {}, (s.macros || [])[0] || {}].map(x => [x.secs, x.col, x.th, (x.low || []).length].map(v => v == null ? '' : v).join(' ').trim()).concat((s.cols || []).map(c => c.name), (s.cals || []).map(c => c.name + c.t), (s.gear || []).map(g => g.name + g.cmds[0].name)).join('|');      // 1.64
    const look = (s) => { const t = ((s || {}).themes || [])[0] || {}, sl = s.pres[0].groups[0].slides[0]; return [t.name, (t.slides || []).map(x => x.label + (x.layers || []).length).join(), sl.tv || ''].join('/'); };      // a theme's own slides, 1.60
    const here = (pc) => say(pc.W.ltShows.doc()), there = (id) => say((serverDoc(S, id).data || {}).shows);
    const edit = (pc, fn) => { const d = pc.W.ltShows.doc(); fn(d); pc.W.ltShows.set(d); return sync(pc); };
    const ALL = (name) => name + ' / m1 / 30 / Service / Start / Pad / Logo';

    const lib3 = S.makeLibrary('Two versions'), code3 = setupOf(URL0, KEY, lib3.code);
    const booth = boot(S, 'Booth', { 'pplt.shows.v1': full }); await sleep(60); await connect(booth, code3, 'Booth');
    ok('two versions: the newer computer\'s library is in the cloud whole', there(lib3.id) === ALL('Song'), there(lib3.id));
    let office = boot(S, 'Office', {}, null, OLD); await sleep(60); await connect(office, code3, 'Office'); await sync(office);
    ok('the older one joins, without what it doesn\'t know', here(office) === 'Song /  /  /  /  /  / Logo', here(office));
    await edit(office, d => { d.pres[0].name = 'Renamed'; });
    ok('...and its edit goes up without it', there(lib3.id) === 'Renamed /  /  /  /  /  / Logo', there(lib3.id));
    await sync(booth);
    ok('the newer one, with nothing unsaved, takes the edit and keeps the rest', here(booth) === ALL('Renamed'), here(booth));
    ok('...and puts it back in the cloud', there(lib3.id) === ALL('Renamed'), there(lib3.id));
    ok('...the clear buttons, playlist templates, media and music playlists and web videos too', own(booth.W.ltShows.doc()) === 'Words/Usual/Loops/Walk in/Campus' && own(serverDoc(S, lib3.id).data.shows) === 'Words/Usual/Loops/Walk in/Campus' && own(office.W.ltShows.doc()) === '////', own(booth.W.ltShows.doc()) + ' ' + own(office.W.ltShows.doc()));
    const MORE = '20 co1  0|30  th1 0|300   1|co2  0|Corners|Doors09:30|CameraPulpit'; ok('...and the calendar, folders, and what props, messages and timers got with them', more(booth.W.ltShows.doc()) === MORE && more(serverDoc(S, lib3.id).data.shows) === MORE && !/Doors|co1|th1/.test(more(office.W.ltShows.doc())), more(booth.W.ltShows.doc()) + ' ' + more(office.W.ltShows.doc()));
    ok('...and the theme\'s own slides, with which of them a slide is drawn as', look(booth.W.ltShows.doc()) === 'Blue/Words0,Title1/Title' && look(serverDoc(S, lib3.id).data.shows) === 'Blue/Words0,Title1/Title' && look(office.W.ltShows.doc()) === 'Blue//', look(booth.W.ltShows.doc()) + ' ' + look(office.W.ltShows.doc()));
    const TC = (s) => JSON.stringify(s.pres[0].tc || 0), WAS = JSON.stringify({ at: 3600.5, f: 25, on: true }); ok('...and the timecode a song begins at', TC(booth.W.ltShows.doc()) === WAS && TC(serverDoc(S, lib3.id).data.shows) === WAS && TC(office.W.ltShows.doc()) === '0', TC(booth.W.ltShows.doc()) + ' ' + TC(office.W.ltShows.doc()));
    const SET = (s) => ((s || {}).opts || []).map(o => o.id + (o.when || '') + (o.lic || '') + ((o.list || [])[0] || { n: '' }).n).sort().join() + '|' + ((s || {}).uses || []).map(u => u.p + u.c).sort().join(), SETS = 'crlast777,groupsRefrain|p16016351'; ok('...and the library\'s settings, with the songs used', SET(booth.W.ltShows.doc()) === SETS && SET(serverDoc(S, lib3.id).data.shows) === SETS && SET(office.W.ltShows.doc()) === '|', SET(booth.W.ltShows.doc()) + ' ' + SET(serverDoc(S, lib3.id).data.shows) + ' ' + SET(office.W.ltShows.doc()));
    { const r = serverDoc(S, lib3.id).rev; await sync(office); await sync(booth); await sync(office); ok('...once: the two don\'t go on answering each other', serverDoc(S, lib3.id).rev === r, serverDoc(S, lib3.id).rev + ' / ' + r); }

    // the newer one is off; the older one edits, is updated, and goes on with a library that has none of it
    await edit(office, d => { d.pres[0].name = 'Again'; d.themes[0].name = 'Navy'; }); const mem = Object.assign({}, office.st._mem); office.W.close();
    office = boot(S, 'Office', mem); await sleep(60); await sync(office);
    await edit(office, d => { d.timers.push({ id: 't9', name: 'Doors', secs: 60 }); d.pres[0].name = 'Updated'; });
    ok('updated since, with a timer of its own', there(lib3.id) === 'Updated /  /  / Doors /  /  / Logo', there(lib3.id));
    await sync(booth);
    ok('back on, the newer one still loses nothing, and gets the new timer', here(booth) === 'Updated / m1 / 30 / Doors,Service / Start / Pad / Logo', here(booth));
    await sync(office); ok('...and the updated one gets all of it', here(office) === here(booth) && own(office.W.ltShows.doc()) === 'Words/Usual/Loops/Walk in/Campus' && more(office.W.ltShows.doc()) === MORE, more(office.W.ltShows.doc()) + ' ' + here(office) + ' ' + own(office.W.ltShows.doc()));

    ok('...a theme renamed on the older one keeps its slides', look(booth.W.ltShows.doc()) === 'Navy/Words0,Title1/Title' && look(office.W.ltShows.doc()) === look(booth.W.ltShows.doc()), look(booth.W.ltShows.doc()) + ' ' + look(office.W.ltShows.doc()));
    await edit(booth, d => { d.themes[0].slides = []; d.pres[0].groups[0].slides[0].tv = ''; }); await sync(office); await sync(booth); await sync(office);
    ok('...and taken away, they stay away on both', look(office.W.ltShows.doc()) === 'Navy//' && look(booth.W.ltShows.doc()) === 'Navy//', look(booth.W.ltShows.doc()) + ' ' + look(office.W.ltShows.doc()));

    // both count songs, and one setting each is changed at the same time: nothing of either is lost
    { const a = booth.W.ltShows.doc(), b = office.W.ltShows.doc(); a.uses.push({ d: DAY(1), p: 'px', n: 'Booth\'s', c: '1' }); a.opts.find(o => o.id === 'cr').lic = '888'; b.uses.push({ d: DAY(1), p: 'py', n: 'Office\'s', c: '2' }); b.opts.push({ id: 'imp', per: 2 }); booth.W.ltShows.set(a); office.W.ltShows.set(b); await sync(booth); await sync(office); await sync(booth); await sync(office);
      const BOTH = 'crlast888,groupsRefrain,imp|p16016351,px1,py2'; ok('...the songs used and settings changed on both at once come together', SET(booth.W.ltShows.doc()) === BOTH && SET(office.W.ltShows.doc()) === BOTH, SET(booth.W.ltShows.doc()) + ' ' + SET(office.W.ltShows.doc())); }

    // what really is deleted, or taken away, stays so, on both and in the cloud
    await edit(booth, d => { d.timers = d.timers.filter(t => t.id !== 't1'); d.audio = []; d.props = []; d.pres[0].groups[0].slides[0].mac = ''; d.msgs[0].secs = 0; }); await sync(office); await sync(booth); await sync(office);
    const less = 'Updated /  / 0 / Doors / Start /  / ';
    ok('a deletion travels: a timer, the last sound, the last prop, a slide\'s macro, a message\'s time', here(office) === less && here(booth) === less && there(lib3.id) === less, [here(office), here(booth), there(lib3.id)].join('  |  '));
    await edit(office, d => { d.timers = []; }); await sync(booth); ok('...from the other one too, the last of them', here(booth) === 'Updated /  / 0 /  / Start /  / ' && there(lib3.id) === here(booth), here(booth) + '  |  ' + there(lib3.id));
    await edit(office, d => { d.timers = [{ id: 't9', name: 'Doors', secs: 60 }]; }); await sync(booth); await sync(office);
    ok('one brought back with Undo is back on both', here(booth) === less && here(office) === less, here(booth) + '  |  ' + here(office));
    booth.W.close(); office.W.close();

    // a prop deleted by a version that knew props but couldn't say what it deleted (1.39, 1.40),
    // with a third computer that only hears of it from the first
    const lib4 = S.makeLibrary('Props'), code4 = setupOf(URL0, KEY, lib4.code), local = (pc, fn) => { const d = pc.W.ltShows.doc(); fn(d); pc.W.ltShows.set(d); };
    const two = JSON.parse(full); two.props.push({ id: 'o2', name: 'Bug', text: 'BUG' });
    const x = boot(S, 'New', { 'pplt.shows.v1': JSON.stringify(two) }); await sleep(60); await connect(x, code4, 'New');
    let y = boot(S, 'Old', {}, null, OLD); await sleep(60); await connect(y, code4, 'Old');
    const z = boot(S, 'Third', {}); await sleep(60); await connect(z, code4, 'Third'); await sync(x); await sync(z);
    ok('three computers, one of them older', here(z) === 'Song / m1 / 30 / Service / Start / Pad / Logo,Bug', here(z));
    await edit(y, d => { d.props = d.props.filter(o => o.id !== 'o1'); }); await sync(x);
    ok('a prop deleted on the older one is deleted here, and only that', here(x) === 'Song / m1 / 30 / Service / Start / Pad / Bug', here(x));
    await sync(z); await sync(x); ok('...and it stays deleted when the third computer comes on', here(z) === here(x) && here(x).endsWith(' / Bug') && there(lib4.id) === here(x), here(z) + '  |  ' + here(x));

    // deleted on a new one, then the older one saves before the third has heard: it is still deleted
    await edit(x, d => { d.timers = []; }); await sync(y); await edit(y, d => { d.pres[0].name = 'By the old one'; }); await sync(x); await sync(z); await sync(x);
    ok('a deletion isn\'t forgotten when an older one saves in between', here(z) === 'By the old one / m1 / 30 /  / Start / Pad / Bug' && here(x) === here(z) && there(lib4.id) === here(z), here(z) + '  |  ' + here(x) + '  |  ' + there(lib4.id));
    await edit(x, d => { d.audio = []; }); await edit(y, d => { d.pres[0].name = 'Old again'; }); await sync(z); await sync(x); await sync(z);
    ok('...not even when the third hears from the older one first', here(z) === 'Old again / m1 / 30 /  / Start /  / Bug' && here(x) === here(z), here(z) + '  |  ' + here(x));
    // a send that failed, then a deletion
    await edit(y, d => { d.pres[0].name = 'Old 3'; }); S.failFns = new Set(['lt_sync_put']); await sync(x); local(x, d => { d.macros = []; }); S.failFns = null; await sync(x); await sync(z); await sync(x);
    ok('...or when this one\'s last send had failed', here(z) === 'Old 3 / m1 / 30 /  /  /  / Bug' && here(x) === here(z), here(z) + '  |  ' + here(x));

    // Undo, after it has travelled: back everywhere; deleted here and changed there: the change wins
    await edit(z, d => { d.macros = [{ id: 'm1', name: 'Start', steps: [{ do: 'clear', what: 'props' }] }]; }); await sync(x); await sync(z);
    ok('deleted on one, brought back on another: back on both', here(x) === 'Old 3 / m1 / 30 /  / Start /  / Bug' && here(z) === here(x), here(x) + '  |  ' + here(z));
    local(x, d => { d.macros = []; }); local(z, d => { d.macros[0].name = 'Begin'; }); await sync(x); await sync(z); await sync(x); await sync(z);
    ok('deleted on one while another changes it: the change is kept, on both', / Begin /.test(here(x)) && here(z) === here(x), here(x) + '  |  ' + here(z));
    { const r = serverDoc(S, lib4.id).rev; for (let i = 0; i < 3; i++) { await sync(x); await sync(y); await sync(z); } ok('...and the three settle', serverDoc(S, lib4.id).rev === r, serverDoc(S, lib4.id).rev + ' / ' + r); }

    // an empty list from a version that can't say it deleted anything is what it sends just after an update
    await edit(y, d => { d.props = []; d.msgs = []; }); await sync(x);
    ok('an older one\'s empty lists take nothing away', here(x) === 'Old 3 / m1 / 30 /  / Begin /  / Bug', here(x));

    // this computer went back to an older version for a while, away from the internet, and was updated again
    const back = Object.assign({}, x.st._mem), was = JSON.parse(back['pplt.shows.v1']); ['timers', 'macros', 'audio'].forEach(k => delete was[k]); x.W.close(); back['pplt.shows.v1'] = JSON.stringify(was);
    const x2 = boot(S, 'New', back); await sleep(60); await sync(x2); await sync(z); await sync(x2);
    ok('saved by an older version and updated again: what that left out isn\'t deleted', / Begin /.test(here(x2)) && / Begin /.test(here(z)), here(x2) + '  |  ' + here(z));
    x2.W.close(); y.W.close(); z.W.close();
  }

  // ---------- Undo of a slide's first macro, and of a message's first time ----------
  {
    const lib5 = S.makeLibrary('Undo'), code5 = setupOf(URL0, KEY, lib5.code);
    const doc = { v: 1, folders: [], playlists: [], themes: [], props: [], timers: [], audio: [], macros: [{ id: 'm1', name: 'Start', steps: [] }], msgs: [{ id: 'g1', text: 'Hello' }], pres: [{ id: 'p1', name: 'Song', kind: 'song', groups: [{ id: 'g', name: '', slides: [{ id: 's1', text: 'One' }] }] }] };
    const a = boot(S, 'A', { 'pplt.shows.v1': JSON.stringify(doc), 'pplt.view.v1': '"shows"', 'pplt.showsui.v1': JSON.stringify({ tab: 'library', pres: 'p1', sel: 's1', insp: 'slide' }) }); await sleep(300); await connect(a, code5, 'A');
    const b = boot(S, 'B', {}); await sleep(60); await connect(b, code5, 'B'); await sync(a);
    const $a = (q) => a.D.querySelector(q), tab = async (k) => { $a('#shInsp [data-tab="' + k + '"]').click(); await sleep(20); }, pick = (n, v) => { n.value = v; n.dispatchEvent(new a.W.Event('change', { bubbles: true })); };
    const mac = (p) => p.W.ltShows.doc().pres[0].groups[0].slides[0].mac || '', secs = (p) => p.W.ltShows.doc().msgs[0].secs || 0, all = async () => { for (const p of [a, b, a, b]) await sync(p); };
    await tab('slide'); pick($a('#shMacSel'), 'm1'); await all(); ok('a macro picked for a slide travels', mac(a) === 'm1' && mac(b) === 'm1');
    a.W.ltShows.undo(); await all(); ok('...and Undo takes it away on both, for good', mac(a) === '' && mac(b) === '', mac(a) + '/' + mac(b));
    a.W.ltShows.redo(); await all(); ok('...and Redo puts it back', mac(a) === 'm1' && mac(b) === 'm1', mac(a) + '/' + mac(b));
    await tab('msgs'); $a('#shMsgsList [data-top="g1"]').click(); await sleep(20); pick($a('#shMsgOff'), '10'); await all(); ok('a message\'s time travels', secs(a) === 10 && secs(b) === 10, secs(a) + '/' + secs(b));
    a.W.ltShows.undo(); await all(); ok('...and Undo takes it away on both', secs(a) === 0 && secs(b) === 0, secs(a) + '/' + secs(b));
    a.W.close(); b.W.close();
  }

  // ---------- the OBS output page never talks to the cloud ----------
  {
    const seeded = Object.assign({}, macSeed(W), { 'pplt.cloud.v1': JSON.stringify({ url: URL0, key: KEY, code: CODE, lib: LIB, rev: 1 }) });
    const n0 = S.log.length;
    const out = boot(S, 'Output', seeded, 'http://localhost:7777/output');
    await sleep(400);
    ok('the output page makes no cloud request, even with a setup code stored', S.log.length === n0 && !out.log.strayCloud);
    ok('the output page has no cloud sync object', out.W.ltCloud === undefined);
    out.W.close();
  }

  P.W.close();
  const real = errors.filter(e => !/Not implemented|ResizeObserver|getContext/.test(e));
  ok('no page errors', real.length === 0, real.slice(0, 3).join(' | '));
  console.log('\nRESULT: ' + pass + ' passed, ' + fail + ' failed');
  console.log('TOTAL ERRORS: ' + (fail ? fail : 'NONE'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  threw: ' + (e && e.stack || e)); console.log('TOTAL ERRORS: THREW'); process.exit(1); });
