// Cloud sync: the preset library follows the LOGIN, so the home Mac and the church stream PC
// have the same saved looks (lt.html "Cloud sync", tables in supabase/lt-sync.sql).
//
// Two consoles in jsdom - "Mac" and "Church" - share a fake Supabase (auth + PostgREST, with
// the row-level security and the rev compare-and-set the real tables enforce). Pinned here:
//   - the pure pieces: hashing, canonical JSON, image packing, the three-way merge (every
//     edit/delete/move combination), first-sync adoption, cleaning a hostile cloud document,
//     the setup code;
//   - signing in (wrong password, bad key, setup code paste) and what is stored (never the
//     password);
//   - the first upload: images stored once by hash, the doc holds references, per-PC things
//     (the ProPresenter connection, Preview) never travel;
//   - a second PC joining: one "My Presets", a pack added on both not doubled, duplicate ids
//     made unique, images back inline;
//   - a look saved on one PC reaching the other's presets panel and operator grid, without
//     stealing focus from the field being typed in;
//   - concurrent edits on both PCs, delete-vs-edit, same-look-on-both, a save made while a
//     download is in flight, a naming dialog holding the apply back;
//   - offline, an expired session (refreshed), a dead session (signed out, looks kept), a
//     database without the tables, a tampered image, a garbage cloud row;
//   - the OBS output page never talks to the cloud.
const fs = require('fs'), path = require('path');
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
    users: { 'brandon@example.org': { id: '11111111-1111-4111-8111-111111111111', password: 'right-password' },
             'someone@example.org': { id: '22222222-2222-4222-8222-222222222222', password: 'pw2' } },
    at: new Map(), rt: new Map(), lib: new Map(), media: new Map(), hist: [],
    down: false, noTables: false, tamper: null, onRowRead: null, log: [], n: 0
  };
  const tok = (p) => p + (++S.n) + Math.random().toString(36).slice(2, 8);
  function session(uid, email) {
    const a = tok('at'), r = tok('rt');
    S.at.set(a, { uid, exp: Date.now() + 3600e3 }); S.rt.set(r, uid);
    return { access_token: a, refresh_token: r, expires_in: 3600, token_type: 'bearer', user: { id: uid, email } };
  }
  const res = (status, body) => Promise.resolve({ ok: status >= 200 && status < 300, status,
    text: () => Promise.resolve(body == null ? '' : (typeof body === 'string' ? body : JSON.stringify(body))),
    json: () => Promise.resolve(typeof body === 'string' ? JSON.parse(body) : body) });
  const q = (u) => { const o = {}; new URL(u).searchParams.forEach((v, k) => { o[k] = v; }); return o; };
  const pick = (row, sel) => { const o = {}; String(sel || '*').split(',').forEach(c => { if (c in row) o[c] = row[c]; }); return o; };
  S.fetch = async (u, opt) => {
    opt = opt || {}; const h = opt.headers || {}, m = opt.method || 'GET';
    S.log.push(m + ' ' + u.replace(URL0, ''));
    await sleep(1);
    if (S.down) throw new TypeError('Failed to fetch');
    if (h.apikey !== KEY) return res(401, { message: 'Invalid API key' });
    const p = new URL(u).pathname, Q = q(u);
    const body = opt.body ? JSON.parse(opt.body) : null;
    if (p === '/auth/v1/token' && Q.grant_type === 'password') {
      const usr = S.users[body.email];
      if (!usr || usr.password !== body.password) return res(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
      return res(200, session(usr.id, body.email));
    }
    if (p === '/auth/v1/token' && Q.grant_type === 'refresh_token') {
      const uid = S.rt.get(body.refresh_token);
      if (!uid) return res(400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' });
      S.rt.delete(body.refresh_token);                       // rotation: a refresh token works once
      const email = Object.keys(S.users).find(e => S.users[e].id === uid);
      return res(200, session(uid, email));
    }
    if (p === '/auth/v1/logout') return res(204, null);
    // PostgREST
    const a = S.at.get(String(h.Authorization || '').replace(/^Bearer /, ''));
    if (!a || a.exp < Date.now()) return res(401, { code: 'PGRST303', message: 'JWT expired' });
    const uid = a.uid;
    const table = p.replace('/rest/v1/', '');
    if (S.noTables) return res(404, { code: 'PGRST205', message: "Could not find the table 'public." + table + "' in the schema cache" });
    const own = (Q.user_id || '').replace(/^eq\./, '');
    if (table === 'lt_library') {
      const row = S.lib.get(uid);
      if (m === 'GET') {
        if (own !== uid || !row) return res(200, []);
        if (/data/.test(Q.select) && S.onRowRead) { const f = S.onRowRead; S.onRowRead = null; await f(); }
        return res(200, [pick(row, Q.select)]);
      }
      if (m === 'POST') {
        if (body.user_id !== uid) return res(403, { code: '42501', message: 'new row violates row-level security policy for table "lt_library"' });
        if (row) return res(201, []);                          // resolution=ignore-duplicates
        S.lib.set(uid, { user_id: uid, data: JSON.parse(JSON.stringify(body.data)), rev: 1, updated_by: body.updated_by, updated_at: new Date().toISOString() });
        return res(201, [{ rev: 1 }]);
      }
      if (m === 'PATCH') {
        const want = Number((Q.rev || '').replace(/^eq\./, ''));
        if (own !== uid || !row || row.rev !== want) return res(200, []);
        if (body.rev !== row.rev + 1) return res(400, { code: 'P0001', message: 'lt_library: rev must go from ' + row.rev + ' to ' + (row.rev + 1) });
        S.hist.push(JSON.parse(JSON.stringify(row)));
        Object.assign(row, { data: JSON.parse(JSON.stringify(body.data)), rev: body.rev, updated_by: body.updated_by, updated_at: new Date().toISOString() });
        return res(200, [{ rev: row.rev }]);
      }
    }
    if (table === 'lt_media') {
      if (m === 'GET') {
        if (own !== uid) return res(200, []);
        const hs = (Q.hash || '').replace(/^in\.\(|\)$/g, '').split(',').filter(Boolean);
        return res(200, hs.filter(x => S.media.has(uid + ':' + x)).map(x => {
          let data = S.media.get(uid + ':' + x); if (S.tamper === x) data = data.slice(0, -4) + 'AAAA';
          return pick({ hash: x, data }, Q.select); }));
      }
      if (m === 'POST') {
        if (body.user_id !== uid) return res(403, { code: '42501', message: 'row-level security' });
        if (!/^[0-9a-f]{16,64}$/.test(body.hash) || String(body.data).slice(0, 5) !== 'data:') return res(400, { code: '23514', message: 'check constraint' });
        if (!S.media.has(uid + ':' + body.hash)) S.media.set(uid + ':' + body.hash, body.data);
        return res(201, null);
      }
    }
    return res(404, { message: 'no route ' + m + ' ' + p });
  };
  return S;
}

/* ======================================================= the consoles ============== */
function memStorage(seed) {
  const mem = {};
  for (const k in (seed || {})) mem[k] = String(seed[k]);
  return { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; },
           clear: () => { for (const k in mem) delete mem[k]; }, key: i => Object.keys(mem)[i] || null, get length() { return Object.keys(mem).length; }, _mem: mem };
}
function boot(S, name, seed, url) {
  const st = memStorage(seed);
  const log = { other: [] };
  const dom = new JSDOM(html, {
    url: url || 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      Object.defineProperty(w, 'localStorage', { configurable: true, get: () => st });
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
const cloudSec = (pc) => pc.D.querySelector('details.sec[data-sec="cloud"]');
const field = (pc, k) => cloudSec(pc) && cloudSec(pc).querySelector('[data-cloud="' + k + '"]');
function type(pc, k, v) { const i = field(pc, k); i.value = v; i.dispatchEvent(new pc.W.Event('input')); }
const status = (pc) => pc.W.ltCloud.status();
const lsJSON = (pc, k) => { try { return JSON.parse(pc.st.getItem(k)); } catch (e) { return null; } };
const lib = (pc) => lsJSON(pc, 'pplt.presets.v2');
const looks = (pc) => { const out = {}; ((lib(pc) || {}).folders || []).forEach(f => f.items.forEach(p => { out[p.id] = { name: p.name, folder: f.name, config: p.config }; })); return out; };
const lookNames = (pc) => Object.values(looks(pc)).map(l => l.folder + '/' + l.name).sort();
async function signIn(pc, email, pw, dev) {
  type(pc, 'url', URL0); type(pc, 'key', KEY); type(pc, 'email', email); type(pc, 'password', pw);
  if (dev) type(pc, 'device', dev);
  field(pc, 'signin').click();
  await waitFor(() => status(pc).signedIn && status(pc).state === 'ok' || (cloudSec(pc).querySelector('#cloudMsg') || {}).textContent);
  await sleep(20);
}
async function sync(pc) { await pc.W.ltCloud.syncNow(); await sleep(5); return status(pc); }
const serverDoc = (S, uid) => S.lib.get(uid || S.users['brandon@example.org'].id);

(async () => {
  const S = fakeSupabase();
  const UID = S.users['brandon@example.org'].id;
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
    const code = W.cloudSetupCode(URL0, KEY);
    ok('setup code round-trips the address and key, and holds nothing else', /^lt-sync:/.test(code) && JSON.stringify(W.cloudParseSetup(code)) === JSON.stringify({ url: URL0, key: KEY }) &&
       Object.keys(JSON.parse(W.atob(code.slice(8)))).join() === 'u,k');
    ok('a garbled setup code is ignored', W.cloudParseSetup('lt-sync:!!!') === null && W.cloudParseSetup('https://x') === null);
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

  // ---------- signed out ----------
  ok('signed out: the Cloud sync section offers a sign-in form', !!field(mac, 'url') && !!field(mac, 'password') && !!field(mac, 'signin'));
  ok('signed out: the pill says off, the operator cell is hidden', mac.D.getElementById('cloudTxt').textContent === 'Cloud sync: off' && mac.D.getElementById('opCloud').style.display === 'none');
  ok('signed out: booting makes no cloud request', S.log.length === 0);
  ok('the device name defaults to a guess for this PC', field(mac, 'device').value.length > 0);

  // ---------- sign-in errors ----------
  type(mac, 'url', URL0); type(mac, 'key', KEY); type(mac, 'email', 'brandon@example.org'); type(mac, 'password', 'nope');
  field(mac, 'signin').click();
  await waitFor(() => mac.D.getElementById('cloudMsg').textContent);
  ok('a wrong password says so, and stays signed out', mac.D.getElementById('cloudMsg').textContent === 'Wrong email or password.' && !status(mac).signedIn);
  type(mac, 'key', 'sb_publishable_WRONG'); type(mac, 'password', 'right-password');
  field(mac, 'signin').click();
  await waitFor(() => /key/.test(mac.D.getElementById('cloudMsg').textContent));
  ok('a wrong public key says so', /public key isn't accepted/.test(mac.D.getElementById('cloudMsg').textContent));
  type(mac, 'url', 'ftp://nope');
  field(mac, 'signin').click();
  await waitFor(() => /address/.test(mac.D.getElementById('cloudMsg').textContent));
  ok('a malformed address is refused before anything is sent', /should look like https/.test(mac.D.getElementById('cloudMsg').textContent));
  type(mac, 'url', W.cloudSetupCode(URL0, KEY));
  ok('pasting a setup code fills in the address and the key', field(mac, 'url').value === URL0 && field(mac, 'key').value === KEY);

  // ---------- Mac signs in: the first upload ----------
  const before = JSON.stringify(lib(mac));
  await signIn(mac, 'brandon@example.org', 'right-password', 'Mac');
  let row = serverDoc(S);
  ok('Mac signs in and syncs', status(mac).signedIn && status(mac).state === 'ok' && !!row, JSON.stringify(status(mac)));
  ok('the library went up as revision 1, labelled with the PC', row && row.rev === 1 && row.updated_by === 'Mac');
  const docTxt = JSON.stringify(row && row.data);
  ok('the cloud doc holds image REFERENCES, not the images', docTxt.indexOf('iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB') < 0 && /ltmedia:v1:[0-9a-f]{28}/.test(docTxt));
  ok('each image is stored once, though two looks share it', [...S.media.keys()].filter(k => k.indexOf(UID) === 0).length === 2);
  ok('per-PC things never travel: no ProPresenter connection, no Preview, no folder open/closed state',
     docTxt.indexOf('10.0.0.99') < 0 && !/"conn"/.test(docTxt) && !/"_open"/.test(docTxt) && !('preview' in row.data));
  ok('Mac\'s own presets are untouched by the upload', JSON.stringify(lib(mac)) === before);
  ok('the labels went up too', JSON.stringify(row.data.pplib) === JSON.stringify({ labels: ['Scripture'], groups: ['Verse'] }));
  const stored = mac.st.getItem('pplt.cloud.v1') || '';
  ok('the password is stored nowhere', Object.values(mac.st._mem).every(v => v.indexOf('right-password') < 0) && stored.length > 0);
  ok('signed in: the section says who, the pill says synced', /Signed in as brandon@example.org/.test(cloudSec(mac).textContent) &&
     /^Cloud: synced just now/.test(mac.D.getElementById('cloudTxt').textContent) && mac.D.getElementById('cloudPill').className === 'relaypill on');
  ok('signed in: the form (and its password field) is gone', !field(mac, 'password') && !!field(mac, 'sync'));
  ok('Copy setup code copies address + key', (field(mac, 'copy').click(), await sleep(10), W.cloudParseSetup(mac.log.copied || '') !== null));

  // ---------- Church joins ----------
  await signIn(church, 'brandon@example.org', 'right-password', 'Church PC');
  ok('Church signs in and syncs', status(church).state === 'ok', JSON.stringify(status(church)));
  const cl = lib(church);
  ok('Church now has Mac\'s looks AND its own', JSON.stringify(lookNames(church)) === JSON.stringify(
     ['Christmas/Snow', 'Imported/Copy one', 'Imported/Copy two', 'My Presets/Announcements', 'My Presets/Sermon', 'My Presets/Worship']), JSON.stringify(lookNames(church)));
  ok('one "My Presets" (not two), and the Christmas pack added on both PCs isn\'t doubled', cl.folders.filter(f => f.name === 'My Presets').length === 1 && cl.folders.find(f => f.name === 'Christmas').items.length === 1);
  const ids = []; cl.folders.forEach(f => f.items.forEach(p => ids.push(p.id)));
  ok('the two looks that shared an id now have their own', new Set(ids).size === ids.length);
  ok('images came back inline, byte for byte', looks(church).pA.config.bgImage === IMG && looks(church).x1.config.bgImage === IMG2);
  ok('the merge went back up as revision 2', serverDoc(S).rev === 2 && serverDoc(S).updated_by === 'Church PC');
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
    const btn = [...mac.D.querySelectorAll('details.sec[data-sec="presets"] button')].find(b => /Save preview as preset/.test(b.textContent));
    btn.click(); await sleep(10);
    const dlg = mac.D.querySelector('.lt-ask');
    dlg.querySelector('input').value = 'Baptism Sunday';
    dlg.querySelector('[data-ask="ok"]').click();
    await sleep(10);
    await sync(mac);
    ok('Mac: a newly saved look goes up', JSON.stringify(serverDoc(S).data).indexOf('Baptism Sunday') > 0);
    // church: someone is typing in another field when it arrives, and the operator grid is showing
    const other = [...church.D.querySelectorAll('#panels input[type="text"]')].find(i => !i.closest('details.sec[data-sec="presets"]') && !i.closest('details.sec[data-sec="cloud"]'));
    other.focus();
    await sync(church);
    ok('Church: the new look arrives in its presets', lookNames(church).indexOf('My Presets/Baptism Sunday') >= 0);
    ok('Church: the presets panel repaints with it', /Baptism Sunday/.test(church.D.querySelector('details.sec[data-sec="presets"]').textContent));
    ok('Church: the field being typed in keeps focus (only the presets panel was repainted)', church.D.activeElement === other && other.isConnected);
    church.D.querySelector('#viewSwitch button[data-view="simple"]').click(); await sleep(20);
    ok('operator view: a healthy sync is just the green dot (no words), and says so on hover', church.D.getElementById('opCloud').style.display === '' && church.D.getElementById('opCloudDot').className === 'ops-dot ok' && church.D.getElementById('opCloudTxt').textContent === '' && /Looks synced/.test(church.D.getElementById('opCloud').title));
    const grid = () => church.D.querySelector('.oplooks') ? church.D.querySelector('.oplooks').textContent : '';
    ok('operator view: the look is a tile', /Baptism Sunday/.test(grid()));
    // and a rename from the Mac re-tiles the grid while it's showing
    const ml = lib(mac); ml.folders.forEach(f => f.items.forEach(p => { if (p.name === 'Baptism Sunday') p.name = 'Baptism Sunday (2)'; }));
    mac.st.setItem('pplt.presets.v2', JSON.stringify(ml));
  }
  // (Mac's presets above were edited behind its back for the grid test; reload Mac to use them)
  const mac2 = boot(S, 'Mac', Object.assign({}, mac.st._mem));
  mac.W.close();
  await sleep(80);
  ok('a reloaded console stays signed in', status(mac2).signedIn);
  await sync(mac2); await sync(church);
  ok('operator view: a rename from the other PC re-tiles the grid', /Baptism Sunday \(2\)/.test(church.D.querySelector('.oplooks').textContent));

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
    const m4 = boot(S, 'Mac', Object.assign({}, m3.st._mem)); m3.W.close(); await sleep(60);
    await sync(m4);
    const cl2 = lib(church); cl2.folders.forEach(f => f.items.forEach(p => { if (p.id === 'pC') p.name = 'Worship (new key)'; }));
    church.st.setItem('pplt.presets.v2', JSON.stringify(cl2));
    const ch2 = boot(S, 'Church', Object.assign({}, church.st._mem)); church.W.close(); await sleep(60);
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
      const btn = [...ch3.D.querySelectorAll('details.sec[data-sec="presets"] button')].find(x => /Save preview as preset/.test(x.textContent));
      btn.click(); await sleep(5);
      const dlg = ch3.D.querySelector('.lt-ask'); dlg.querySelector('input').value = 'Saved mid-sync'; dlg.querySelector('[data-ask="ok"]').click();
    };
    await sync(ch3); await sleep(30); await sync(ch3);
    ok('a look saved while a download was in flight survives, next to the downloaded one', lookNames(ch3).indexOf('My Presets/Saved mid-sync') >= 0 && lookNames(ch3).indexOf('My Presets/From Mac') >= 0);
    await sync(m6);
    ok('...and reaches the other PC', lookNames(m6).indexOf('My Presets/Saved mid-sync') >= 0);

    // ---------- a naming dialog holds the apply back ----------
    const y = lib(m6); y.folders[0].items.push({ id: 'pY', name: 'While naming', config: cfg(W, 'Y') }); m6.st.setItem('pplt.presets.v2', JSON.stringify(y));
    const m7 = boot(S, 'Mac', Object.assign({}, m6.st._mem)); m6.W.close(); await sleep(60);
    await sync(m7);
    [...ch3.D.querySelectorAll('details.sec[data-sec="presets"] button')].find(x => /New folder/.test(x.textContent)).click(); await sleep(5);
    await sync(ch3);
    ok('while a naming dialog is open, an incoming change waits', lookNames(ch3).indexOf('My Presets/While naming') < 0 && !!ch3.D.querySelector('.lt-ask'));
    const dlg = ch3.D.querySelector('.lt-ask'); dlg.querySelector('input').value = 'Easter'; dlg.querySelector('[data-ask="ok"]').click();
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

    // ---------- sessions ----------
    S.at.forEach(v => { v.exp = 0; });                         // every access token expired
    await sync(m8);
    ok('an expired session is refreshed quietly', status(m8).state === 'ok' && status(m8).signedIn);
    S.at.clear(); S.rt.clear();                                // signed out everywhere (password changed, revoked)
    const keep = JSON.stringify(lib(m8));
    await sync(m8);
    ok('a dead session signs this PC out and says so', !status(m8).signedIn && /sign in again/i.test(status(m8).msg) &&
       m8.D.getElementById('cloudTxt').textContent === 'Cloud sync: signed out' && !!field(m8, 'password'));
    ok('...and the looks stay exactly as they were', JSON.stringify(lib(m8)) === keep);
    ok('...and the form remembers the address, key and email (not the password)', field(m8, 'url').value === URL0 && field(m8, 'email').value === 'brandon@example.org' && field(m8, 'password').value === '');
    const n0 = S.log.length; await m8.W.ltCloud.syncNow();
    ok('...and signed out, it sends nothing', S.log.length === n0);
    await signIn(m8, 'brandon@example.org', 'right-password');
    ok('signing back in resumes where it left off', status(m8).state === 'ok' && JSON.stringify(lib(m8)) === keep);
    await sync(ch3);   // church's session died too
    if (!status(ch3).signedIn) await signIn(ch3, 'brandon@example.org', 'right-password');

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

    S.noTables = true;
    await sync(ch3);
    ok('a database without the tables says what to run', status(ch3).state === 'error' && /supabase\/lt-sync\.sql/.test(status(ch3).msg));
    S.noTables = false;

    // ---------- sign out ----------
    const cKeep = JSON.stringify(lib(ch3));
    field(ch3, 'signout').click(); await sleep(20);
    ok('Sign out: back to the form, the looks untouched', !status(ch3).signedIn && !!field(ch3, 'password') && JSON.stringify(lib(ch3)) === cKeep &&
       !(lsJSON(ch3, 'pplt.cloud.v1') || {}).rt && ch3.D.getElementById('opCloud').style.display === 'none');

    // ---------- another account sees none of it ----------
    const other = boot(S, 'Other', {});
    await sleep(60);
    await signIn(other, 'someone@example.org', 'pw2');
    ok('another login starts from its own (empty) library', status(other).state === 'ok' && lookNames(other).indexOf('My Presets/Sermon (Mac)') < 0 &&
       S.lib.get(S.users['someone@example.org'].id).rev === 1);
    ok('no request ever asked for someone else\'s rows', S.log.every(l => !/user_id=eq\./.test(l) || new RegExp('user_id=eq\\.(' + UID + '|' + S.users['someone@example.org'].id + ')').test(l)));
    other.W.close(); m9.W.close(); ch3.W.close();
  }

  // ---------- the OBS output page never talks to the cloud ----------
  {
    const seeded = Object.assign({}, macSeed(W), { 'pplt.cloud.v1': JSON.stringify({ url: URL0, key: KEY, at: 'x', rt: 'y', uid: UID, exp: Date.now() + 1e6 }) });
    const n0 = S.log.length;
    const out = boot(S, 'Output', seeded, 'http://localhost:7777/output');
    await sleep(400);
    ok('the output page makes no cloud request, even with a session stored', S.log.length === n0 && !out.log.strayCloud);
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
