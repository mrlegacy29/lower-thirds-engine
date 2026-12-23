// Sign-in and person codes (1.27). The console asks for a code once per computer (never the
// OBS output); the owner - signed in with the library's own code - gives each person a code
// of their own in Cloud sync -> People, and can turn it off.
//
// A person code is 16 letters and digits: the person's own 8 (the server keeps only the
// SHA-256 of "lp_" + them) and 8 shared by everyone, which unlock the database's address that
// lt.html carries encrypted (CLOUD_PEOPLE). Both halves are made from the library's code, so
// only the owner's console can show a code again. Pinned here:
//   - the pieces: parsing a typed code (dashes, spaces, I/L/O), the halves agreeing with
//     tools/cloud-code.js, the address entry it makes opening in the console, the shipped
//     entry being encrypted;
//   - the SQL: person codes in lt_who / lt_code_lib, the computer functions scoped, owner-only
//     people functions, nothing new callable that shouldn't be (static checks; the behaviour
//     was run against Postgres);
//   - the sign-in screen: off in jsdom unless asked for, never on the OBS output; up when
//     signed out, the rest inert, Ctrl+Enter and the shortcuts sheet stand down, F1 still
//     clears; a wrong code says so; the owner's word lets it in and it stays in after a
//     restart; Sign out brings it back;
//   - People: add a person (their code shown once, then again from the list), the person
//     signs in with it (typed loosely), sees their own computer only and no codes, the owner
//     sees both computers and when the code was used; turned off, the person's console locks
//     with a message and the code is refused; turned on, it works again; rename reaches the
//     person; remove.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { settings } = require('./_settings');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'lt-sync.sql'), 'utf8');
const tool = require('../tools/cloud-code.js');

let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + extra)); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const errors = [];
async function waitFor(fn, ms) { const t0 = Date.now(); while (Date.now() - t0 < (ms || 5000)) { try { if (fn()) return true; } catch (e) {} await sleep(15); } return false; }
const copy = (o) => JSON.parse(JSON.stringify(o));
const sha = (s) => crypto.createHash('sha256').update(String(s), 'utf8').digest('hex');

/* ======================================================= the fake Supabase ======== */
// The lt_ functions as supabase/lt-sync.sql has them, for what this suite calls.
const URL0 = 'https://fake-project.supabase.co', KEY = 'sb_publishable_TESTKEY';
function fakeSupabase() {
  const S = { codes: new Map(), lib: new Map(), media: new Map(), devs: new Map(), people: [], log: [], n: 0 };
  const newCode = () => 'lt_' + crypto.randomBytes(32).toString('hex');
  S.makeLibrary = (name) => { const id = 'lib-' + (++S.n), c = newCode(); S.lib.set(id, { id, name, data: null, rev: 0, by: '' }); S.codes.set(c, id); return { id, code: c }; };
  const res = (status, body) => Promise.resolve({ ok: status >= 200 && status < 300, status,
    text: () => Promise.resolve(body == null ? '' : (typeof body === 'string' ? body : JSON.stringify(body))),
    json: () => Promise.resolve(typeof body === 'string' ? JSON.parse(body) : body) });
  const err = (status, code, message) => res(status, { code, message });
  // lt_who: the library, and the person when it's a person code
  S.who = (code) => {
    if (/^lt_[0-9a-f]{64}$/.test(code || '')) { const id = S.codes.get(code); return id ? { lib: id, person: null } : null; }
    if (/^lp_[0-9A-HJKMNP-TV-Z]{8}$/.test(code || '')) {
      const p = S.people.find(x => x.hash === sha(code));
      if (!p) return null;
      if (p.off) return { off: true };
      return { lib: p.lib, person: p.id, name: p.name };
    }
    return null;
  };
  const mine = (w, dev) => { const d = S.devs.get(w.lib + ':' + dev); return !!d && (w.person == null || d.person === w.person); };
  S.fetch = async (u, opt) => {
    opt = opt || {}; const h = opt.headers || {};
    const fn = new URL(u).pathname.replace('/rest/v1/rpc/', '');
    S.log.push(fn);
    await sleep(1);
    if (h.apikey !== KEY) return res(401, { message: 'Invalid API key' });
    const b = JSON.parse(opt.body || '{}');
    const w = S.who(b.p_code);
    if (w && w.off) return err(403, '28000', 'lt_sync: this code was turned off');
    if (!w) return err(403, '28000', 'lt_sync: unknown sync code');
    const id = w.lib, row = S.lib.get(id);
    if (fn === 'lt_sync_head') return res(200, { id: row.id, name: row.name, rev: row.rev, by: row.by, owner: w.person == null, person: w.person == null ? null : w.name });
    if (fn === 'lt_sync_get') return res(200, { rev: row.rev, by: row.by, data: row.data == null ? null : copy(row.data) });
    if (fn === 'lt_sync_put') {
      if (row.rev !== b.p_rev) return res(200, { ok: false, rev: row.rev });
      Object.assign(row, { data: copy(b.p_data), rev: row.rev + 1, by: String(b.p_by || '') });
      return res(200, { ok: true, rev: row.rev });
    }
    const hs = Array.isArray(b.p_hashes) ? b.p_hashes : [];
    if (fn === 'lt_media_have') return res(200, hs.filter(x => S.media.has(id + ':' + x)));
    if (fn === 'lt_media_get') return res(200, hs.slice(0, 12).filter(x => S.media.has(id + ':' + x)).map(x => ({ hash: x, data: S.media.get(id + ':' + x) })));
    if (fn === 'lt_media_put') { S.media.set(id + ':' + b.p_hash, b.p_data); return res(200, { ok: true }); }
    if (fn === 'lt_dev_poll') {
      let d = S.devs.get(id + ':' + b.p_dev); const was = !!d;
      if (!d) { d = { lib: id, dev: b.p_dev, name: 'Computer', hidden: false, preview: null, preview_rev: 0, preview_by: '', program: null, program_rev: 0, settings: null, status: null }; S.devs.set(id + ':' + b.p_dev, d); }
      if (String(b.p_name || '').trim()) d.name = String(b.p_name).trim().slice(0, 40);
      if (b.p_status != null) d.status = copy(b.p_status);
      d.seen_at = Date.now(); d.person = w.person;
      if (w.person) { const p = S.people.find(x => x.id === w.person); if (p) p.seen = Date.now(); }
      return res(200, { me: { preview_rev: d.preview_rev, preview_by: d.preview_by, program_rev: d.program_rev, new: !was, watched: false },
        devices: [...S.devs.values()].filter(x => x.lib === id && (w.person == null || x.person === w.person))
          .sort((a, c) => a.name.localeCompare(c.name)).map(x => ({ dev: x.dev, name: x.name, hidden: x.hidden, seen: 0,
            preview_rev: x.preview_rev, program_rev: x.program_rev, status: x.status && copy(x.status) })),
        cmds: [], sent: [] });
    }
    if (/^lt_dev_/.test(fn)) {
      if (!mine(w, b.p_dev)) { S.refused = (S.refused || 0) + 1; return err(404, 'P0002', 'lt_sync: no such computer'); }
      const D = S.devs.get(id + ':' + b.p_dev);
      if (fn === 'lt_dev_get') return res(200, { dev: D.dev, name: D.name, preview: D.preview && copy(D.preview), preview_rev: D.preview_rev, preview_by: D.preview_by,
        program: D.program && copy(D.program), program_rev: D.program_rev, settings: D.settings && copy(D.settings), status: D.status && copy(D.status), seen: 0 });
      if (fn === 'lt_dev_put') {
        if (D.preview_rev !== b.p_rev) return res(200, { ok: false, rev: D.preview_rev });
        Object.assign(D, { preview: copy(b.p_preview), preview_rev: D.preview_rev + 1, preview_by: String(b.p_by || '') });
        return res(200, { ok: true, rev: D.preview_rev });
      }
      if (fn === 'lt_dev_state') { if (b.p_program != null) { D.program = copy(b.p_program); D.program_rev++; } if (b.p_settings != null) D.settings = copy(b.p_settings); return res(200, { ok: true, program_rev: D.program_rev }); }
      return res(200, { ok: true });
    }
    if (/^lt_people_/.test(fn)) {
      if (w.person != null) return err(403, '42501', "lt_sync: only the owner's code can do that");
      if (fn === 'lt_people_list') return res(200, S.people.filter(p => p.lib === id).map(p => ({ id: p.id, name: p.name, off: !!p.off, made: 0,
        seen: p.seen == null ? null : Math.floor((Date.now() - p.seen) / 1000),
        computers: [...S.devs.values()].filter(d => d.lib === id && d.person === p.id).map(d => d.name).sort() })));
      if (fn === 'lt_people_add') {
        if (!/^[a-z0-9]{16}$/.test(b.p_id || '') || !/^[0-9a-f]{64}$/.test(b.p_hash || '')) return err(400, '22023', 'lt_sync: that is not a person code');
        if (!String(b.p_name || '').trim()) return err(400, '22023', 'lt_sync: a person code needs a name');
        if (S.people.some(p => p.hash === b.p_hash)) return err(409, '23505', 'duplicate key value violates unique constraint');
        S.people.push({ lib: id, id: b.p_id, name: String(b.p_name).trim().slice(0, 40), hash: b.p_hash, off: false, seen: null });
        return res(200, { ok: true, id: b.p_id });
      }
      const p = S.people.find(x => x.lib === id && x.id === b.p_id);
      if (fn === 'lt_people_set') {
        if (!p) return err(404, 'P0002', 'lt_sync: no such person');
        if (String(b.p_name || '').trim()) p.name = String(b.p_name).trim().slice(0, 40);
        if (b.p_off != null) p.off = !!b.p_off;
        return res(200, { ok: true });
      }
      if (fn === 'lt_people_drop') { S.people = S.people.filter(x => x !== p); [...S.devs.values()].forEach(d => { if (p && d.person === p.id) d.person = null; }); return res(200, { ok: true }); }
    }
    return res(404, { code: 'PGRST202', message: 'Could not find the function public.' + fn });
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
let CODES = [], PEOPLE = [];
function boot(S, name, o) {
  o = o || {};
  const st = o.storage || memStorage();
  const log = { posts: [], gets: [] };
  const dom = new JSDOM(html, {
    url: o.url || 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      Object.defineProperty(w, 'localStorage', { configurable: true, get: () => st });
      Object.defineProperty(w, 'crypto', { configurable: true, value: crypto.webcrypto });
      if (o.signin !== undefined) w.LT_SIGNIN = o.signin;
      w.LT_CLOUD_CODES = CODES; w.LT_CLOUD_PEOPLE = PEOPLE;
      w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0);
      w.confirm = (m) => { log.confirm = String(m); return true; }; w.alert = (m) => { log.alert = String(m); }; w.open = () => null;
      w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.Element.prototype.scrollIntoView = function () {};
      w.fetch = (u, opt) => {
        const s = String(u), m = (opt && opt.method) || 'GET';
        if (s.indexOf(URL0) === 0) return S.fetch(s, opt);
        if (m === 'POST') log.posts.push({ url: s, body: opt && opt.body }); else log.gets.push(s);
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}), text: () => Promise.resolve('{}') });
      };
      w.console.error = (...a) => errors.push(name + ': ' + a.join(' ')); w.onerror = (m) => errors.push(name + ': ' + String(m));
    }
  });
  return { name, dom, W: dom.window, D: dom.window.document, st, log };
}
const gate = (pc) => pc.D.querySelector('.lt-gate');
const gf = (pc, k) => gate(pc) && gate(pc).querySelector('[data-gate="' + k + '"]');
async function gateSignIn(pc, code, dev) {
  gf(pc, 'code').value = code; if (dev) gf(pc, 'device').value = dev;
  gf(pc, 'signin').click();
  await waitFor(() => !gf(pc, 'signin') || !gf(pc, 'signin').disabled, 8000);
  await sleep(30);
}
// the Cloud sync page of Settings, opened by the gear when it isn't on show (nobody gets there past the sign-in screen)
const cloudSec = (pc) => { const at = () => pc.D.querySelector('#pfPage .sec[data-sec="cloud"]'); if (!at() && !pc.D.querySelector('.lt-gate')) settings(pc.W, 'cloud'); return at(); };
const field = (pc, k) => cloudSec(pc) && cloudSec(pc).querySelector('[data-cloud="' + k + '"]');
const status = (pc) => pc.W.ltCloud.status();
const ask = (pc) => pc.D.querySelector('.lt-ask:not(.lt-set)');
async function answer(pc, v) { await waitFor(() => ask(pc)); const a = ask(pc); if (v != null) a.querySelector('input').value = v; a.querySelector('[data-ask="ok"]').click(); await sleep(10); }
const prow = (pc, nm) => { cloudSec(pc); return [...pc.D.querySelectorAll('.people-row')].find(r => r.querySelector('.pn').textContent === nm); };
const tabNames = (pc) => [...pc.D.querySelectorAll('#compTabs .ctab .cn')].map(t => t.textContent);
const key = (pc, k, o) => { const t = (o && o.target) || pc.D.body;
  t.dispatchEvent(new pc.W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o || {}))); };

(async () => {
  try {
    const S = fakeSupabase(), L = S.makeLibrary('Lower thirds');
    const setup = 'lt-sync:' + Buffer.from(JSON.stringify({ u: URL0, k: KEY, c: L.code })).toString('base64');
    CODES = [await tool.seal('owner test words', setup, { rounds: 100000 })];
    PEOPLE = [await tool.sealPeople(setup, { rounds: 100000 })];

    /* ---------------- the pieces ---------------- */
    const X = boot(S, 'pieces');
    await sleep(300);
    const XW = X.W;
    ok('pieces: a typed code is read loosely (case, dashes, spaces, dots)', JSON.stringify(XW.cloudPersonParse('7kq2-m9xd 4htr.pw3n')) === JSON.stringify({ own: '7KQ2M9XD', key: '4HTRPW3N' }));
    ok('pieces: I and L read as 1, O as 0', JSON.stringify(XW.cloudPersonParse('IL00-0000-0000-000O')) === JSON.stringify({ own: '11000000', key: '00000000' }));
    ok('pieces: too short, or a U, is not a person code', XW.cloudPersonParse('7KQ2-M9XD-4HTR-PW3') === null && XW.cloudPersonParse('UKQ2-M9XD-4HTR-PW3N') === null && XW.cloudPersonParse('hello there') === null);
    ok('pieces: the shared half matches tools/cloud-code.js', (await XW.cloudPeopleKey(L.code)) === tool.peopleKey(L.code));
    ok('pieces: a person\'s own half matches tools/cloud-code.js', (await XW.cloudPersonOwn(L.code, 'abcdefgh12345678')) === tool.personOwn(L.code, 'abcdefgh12345678'));
    const c1 = await XW.cloudPersonCode(L.code, 'abcdefgh12345678'), c2 = await XW.cloudPersonCode(L.code, 'zzzzzzzz12345678');
    ok('pieces: a code is four groups of four', /^([0-9A-HJKMNP-TV-Z]{4}-){3}[0-9A-HJKMNP-TV-Z]{4}$/.test(c1), c1);
    ok('pieces: two people get different codes with the same last half', c1 !== c2 && c1.slice(10) === c2.slice(10) && c1.slice(0, 9) !== c2.slice(0, 9));
    ok('pieces: the same person always gets the same code', c1 === (await XW.cloudPersonCode(L.code, 'abcdefgh12345678')));
    const addr = await XW.cloudUnlockAddr(tool.peopleKey(L.code), PEOPLE);
    ok('pieces: the entry tools/cloud-code.js --people makes opens the address in the console', addr && addr.url === URL0 && addr.key === KEY && !('code' in addr), JSON.stringify(addr));
    ok('pieces: a wrong shared half opens nothing', (await XW.cloudUnlockAddr('ZZZZZZZZ', PEOPLE)) === null);
    const shipped = XW.eval('CLOUD_PEOPLE');
    ok('pieces: lt.html ships one person-code entry, encrypted (600,000 rounds, no address in it)', Array.isArray(shipped) && shipped.length === 1
      && shipped[0].n >= 600000 && !/supabase|https?:/i.test(JSON.stringify(shipped)) && !/supabase\.co/i.test(Buffer.from(shipped[0].d, 'base64').toString('latin1')));
    ok('pieces: a setup code can carry a person code', XW.cloudParseSetup('lt-sync:' + Buffer.from(JSON.stringify({ u: URL0, k: KEY, c: 'lp_7KQ2M9XD' })).toString('base64')).code === 'lp_7KQ2M9XD');
    ok('pieces: jsdom gets no sign-in screen unless it asks', XW.ltGate.on === false && !gate(X) && !status(X).signedIn);
    X.W.close();

    /* ---------------- the SQL (behaviour was run against Postgres) ---------------- */
    const fnBody = (n) => { const i = sql.indexOf('function public.' + n + '('); return i < 0 ? '' : sql.slice(i, sql.indexOf('\n$$;', i)); };
    ok('sql: six lt_ tables and twenty-six functions, as the header says', /adds six lt_ tables, twenty-six lt_/.test(sql)
      && (sql.match(/create or replace function public\.lt_/g) || []).length === 26 && (sql.match(/create table if not exists public\.lt_/g) || []).length === 6);
    ok('sql: person codes are looked up by SHA-256 only, a turned-off one is refused', /lp_\[0-9A-HJKMNP-TV-Z\]\{8\}/.test(fnBody('lt_who')) && /code was turned off/.test(fnBody('lt_who'))
      && /sha256/.test(fnBody('lt_who')) && /off_at is null/.test(fnBody('lt_code_lib')));
    ok('sql: the Storage check takes a person code that is on', /lt_code_lib\(c\)/.test(fnBody('lt_bin_ok')));
    ok('sql: every computer function but poll checks the computer is the caller\'s', ['lt_dev_get', 'lt_dev_put', 'lt_dev_state', 'lt_dev_cmd', 'lt_dev_done', 'lt_dev_set', 'lt_dev_forget']
      .every(f => /lt_dev_mine\(v, pid, p_dev\)/.test(fnBody(f))));
    ok('sql: a person\'s poll lists only their computers', /pid is null or d\.person = pid/.test(fnBody('lt_dev_poll')) && /person = excluded\.person/.test(fnBody('lt_dev_poll')));
    ok('sql: the people functions take the owner\'s code only', ['lt_people_list', 'lt_people_add', 'lt_people_set', 'lt_people_drop'].every(f => /lt_owner_for\(p_code\)/.test(fnBody(f)))
      && /only the owner/.test(fnBody('lt_owner_for')));
    ok('sql: the internal ones are not callable from the API; the people ones are', ['lt_who(text)', 'lt_code_lib(text)', 'lt_owner_for(text)', 'lt_dev_mine(uuid, text, text)']
      .every(f => new RegExp('revoke all on function public\\.' + f.replace(/[()]/g, '\\$&') + '\\s+from public, anon, authenticated').test(sql))
      && ['lt_people_list(text)', 'lt_people_add(text, text, text, text)', 'lt_people_set(text, text, text, boolean)', 'lt_people_drop(text, text)']
      .every(f => new RegExp('grant execute on function public\\.' + f.replace(/[()]/g, '\\$&') + '\\s+to anon, authenticated').test(sql)));
    ok('sql: lt_person has row-level security and no grants; a new library code removes it', /alter table public\.lt_person enable row level security/.test(sql)
      && /revoke all on public\.lt_person from anon, authenticated/.test(sql) && /delete from public\.lt_person/.test(fnBody('lt_library_key')));

    /* ---------------- the sign-in screen ---------------- */
    const OUT = boot(S, 'output', { signin: true, url: 'http://localhost:7777/output' });
    await sleep(300);
    ok('gate: never on the OBS output', !gate(OUT) && !OUT.D.querySelector('[data-gate]'));
    OUT.W.close();

    const ownerStore = memStorage();
    let O = boot(S, 'owner', { signin: true, storage: ownerStore });
    await waitFor(() => gate(O));
    ok('gate: up on a console that has no code', !!gate(O) && gate(O).getAttribute('role') === 'dialog' && O.W.ltGate.open());
    ok('gate: it says what to do', /Sign in to this computer/.test(gate(O).textContent) && /Ask whoever runs graphics/.test(gate(O).textContent));
    await sleep(20);
    ok('gate: the code field has the keyboard', O.D.activeElement === gf(O, 'code'));
    ok('gate: the code is hidden until Show', gf(O, 'code').type === 'password' && (gf(O, 'show').click(), gf(O, 'code').type === 'text') && gf(O, 'show').getAttribute('aria-pressed') === 'true');
    const root = O.D.getElementById('console-root') || O.D.querySelector('.apphead');
    ok('gate: the console behind it is inert', [...O.D.body.children].filter(n => n !== gate(O) && n.tagName !== 'SCRIPT').every(n => n.inert === true) && root.closest('[inert]') !== null || (root.inert === true));
    // The console re-sends its stored Program 250 ms after it starts (so a fresh OBS page
    // has it); that is not a Take, so count from after it.
    await waitFor(() => O.log.posts.some(p => /\/config$/.test(p.url)), 3000);
    await sleep(30);
    const posts0 = O.log.posts.length;
    key(O, 'Enter', { ctrlKey: true });
    await sleep(60);
    ok('gate: Ctrl+Enter does not Take', O.log.posts.filter(p => /\/config$/.test(p.url)).length === O.log.posts.slice(0, posts0).filter(p => /\/config$/.test(p.url)).length);
    key(O, '?');
    await sleep(20);
    ok('gate: the shortcuts sheet stays shut', !O.D.querySelector('.lt-keys,.kbd-sheet,[data-sheet="keys"]') || !/Shortcuts/i.test((O.D.querySelector('.lt-ask') || {}).textContent || ''));
    const gets0 = O.log.gets.length;
    key(O, 'F1');
    await sleep(80);
    ok('gate: F1 still clears (a graphic on air can always come down)', O.log.gets.slice(gets0).some(u => /clear/i.test(u)), O.log.gets.slice(gets0).join(' '));
    await gateSignIn(O, 'not the code', 'Mac');
    ok('gate: a wrong code says so, plainly, and stays locked', !!gate(O) && gf(O, 'code') && gate(O).querySelector('.gate-msg.err') && /^That code didn't work\. Check it and try again/.test(gate(O).querySelector('.gate-msg').textContent) && !status(O).signedIn, gate(O) && gate(O).querySelector('.gate-msg').textContent);
    await gateSignIn(O, '  Owner TEST words ', 'Mac');
    await waitFor(() => status(O).state === 'ok');
    ok('gate: the owner\'s word lets it in, and the screen goes', status(O).signedIn && !gate(O) && !O.W.ltGate.open(), JSON.stringify(status(O)));
    ok('gate: the console is usable again', [...O.D.body.children].every(n => !n.inert));
    ok('owner: signed in as the owner', status(O).owner === true && status(O).person === '' && status(O).device === 'Mac');
    O.W.close();
    O = boot(S, 'owner2', { signin: true, storage: ownerStore });
    await waitFor(() => status(O).state === 'ok');
    await sleep(100);
    ok('gate: stays signed in after a restart (once per computer)', status(O).signedIn && !gate(O));

    /* ---------------- People ---------------- */
    ok('people: the owner\'s Cloud sync card has People, and Copy sync code', !!field(O, 'people') && !!field(O, 'copy'));
    await waitFor(() => O.D.querySelector('.people-empty'));
    ok('people: none yet says how to start', /No one else yet/.test(O.D.getElementById('peopleList').textContent));
    O.D.querySelector('[data-people="add"]').click();
    await answer(O, 'Maria');
    await waitFor(() => ask(O) && /Maria's code/.test(ask(O).textContent));
    const shown = ask(O).querySelector('input').value;
    ok('people: adding Maria shows her code once, in four groups', /^([0-9A-HJKMNP-TV-Z]{4}-){3}[0-9A-HJKMNP-TV-Z]{4}$/.test(shown) && /Only you can see it/.test(ask(O).textContent), shown);
    ok('people: the code is shown read-only, with Done and nothing to cancel', ask(O).querySelector('input').readOnly && !ask(O).querySelector('[data-ask="cancel"]') && ask(O).querySelector('[data-ask="ok"]').textContent === 'Done');
    await answer(O);
    const maria = S.people.find(p => p.name === 'Maria');
    ok('people: the server got her id and only the SHA-256 of her own half', !!maria && maria.hash === sha('lp_' + shown.replace(/-/g, '').slice(0, 8))
      && !S.log.some(() => false) && !JSON.stringify(S.people).includes(shown.replace(/-/g, '').slice(0, 8)));
    await waitFor(() => prow(O, 'Maria'));
    ok('people: Maria is listed, not used yet, with Copy code and Turn off', /Not used yet/.test(prow(O, 'Maria').textContent)
      && !!prow(O, 'Maria').querySelector('[data-people="copy"]') && !!prow(O, 'Maria').querySelector('[data-people="off"]'));
    prow(O, 'Maria').querySelector('[data-people="copy"]').click();
    await waitFor(() => ask(O));
    ok('people: Copy code shows the same code again (no clipboard here)', ask(O) && ask(O).querySelector('input').value === shown);
    await answer(O);

    // Maria's computer signs in with it, typed loosely
    const P = boot(S, 'maria', { signin: true });
    await waitFor(() => gate(P));
    await gateSignIn(P, shown.toLowerCase().replace(/-/g, ' '), 'Maria PC');
    await waitFor(() => status(P).state === 'ok');
    ok('person: Maria signs in with her code, typed loosely', status(P).signedIn && !gate(P), (gate(P) && gate(P).textContent) || JSON.stringify(status(P)));
    ok('person: she is a person, not the owner', status(P).owner === false && status(P).person === 'Maria');
    ok('person: her card says who she is, with no People and no codes to copy', cloudSec(P) && /Signed in as Maria/.test(cloudSec(P).textContent)
      && !field(P, 'people') && !field(P, 'copy') && !!field(P, 'signout'));
    ok('person: her console keeps no copyable sync code', !Object.values(P.st._mem).some(v => /lt-sync:/.test(v)) && !/lt_[0-9a-f]{64}/.test(JSON.stringify(P.st._mem)));
    for (let i = 0; i < 3; i++) { await P.W.ltComp.syncNow(); await O.W.ltComp.syncNow(); await sleep(10); }
    await waitFor(() => tabNames(O).includes('Maria PC'), 3000);
    ok('person: she sees only her own computer (one tab: hers)', !tabNames(P).includes('Mac') && tabNames(P).length === 1 && tabNames(P)[0] === 'Maria PC', JSON.stringify(tabNames(P)));
    ok('person: her console never got another computer\'s list', (P.W.ltComp.status().list || []).length === 1 && !(P.W.ltComp.status().list || []).some(d => d.name === 'Mac'));
    ok('owner: the owner sees both computers', tabNames(O).includes('Mac') && tabNames(O).includes('Maria PC'), JSON.stringify(tabNames(O)));
    ok('person: the shared library is the same one', status(P).library === status(O).library);

    // Turn off: Maria's console locks at its next sync
    O.W.close();
    O = boot(S, 'owner3', { signin: true, storage: ownerStore });
    await waitFor(() => status(O).state === 'ok' && prow(O, 'Maria'));
    ok('people: the owner sees when and where Maria\'s code was used', /Used (just now|\d+ min ago) on Maria PC/.test(prow(O, 'Maria').textContent), prow(O, 'Maria').textContent);
    prow(O, 'Maria').querySelector('[data-people="off"]').click();
    await waitFor(() => prow(O, 'Maria') && prow(O, 'Maria').classList.contains('off'));
    ok('people: Turn off asks first, then lists her as turned off with Turn on / Remove', /Turn off Maria's code/.test(O.log.confirm) && /Turned off/.test(prow(O, 'Maria').textContent)
      && !!prow(O, 'Maria').querySelector('[data-people="on"]') && !!prow(O, 'Maria').querySelector('[data-people="remove"]'));
    await P.W.ltCloud.syncNow();
    await waitFor(() => gate(P));
    ok('person: her console locks with a message', !!gate(P) && /turned off/i.test(gate(P).querySelector('.gate-msg').textContent) && !status(P).signedIn, gate(P) && gate(P).textContent);
    ok('person: her looks are still on that computer', !!P.st.getItem('pplt.preview.v2'));
    await gateSignIn(P, shown, 'Maria PC');
    ok('person: the turned-off code is refused, saying so', !!gate(P) && /turned off/i.test(gate(P).querySelector('.gate-msg').textContent) && !status(P).signedIn);
    prow(O, 'Maria').querySelector('[data-people="on"]').click();
    await waitFor(() => prow(O, 'Maria') && !prow(O, 'Maria').classList.contains('off'));
    await gateSignIn(P, shown, 'Maria PC');
    await waitFor(() => status(P).state === 'ok');
    ok('people: turned on again, it works again', status(P).signedIn && !gate(P));
    prow(O, 'Maria').querySelector('[data-people="rename"]').click();
    await answer(O, 'Maria G');
    await waitFor(() => prow(O, 'Maria G'));
    await P.W.ltCloud.syncNow(); await sleep(50);
    ok('people: a rename reaches her console', status(P).person === 'Maria G');
    // Sign out on the owner's computer brings the screen back, saying nothing is wrong
    field(O, 'signout').click();
    await waitFor(() => gate(O));
    ok('gate: Sign out locks the console again, explaining first', !!gate(O) && /locks until someone signs in/.test(O.log.confirm)
      && !gate(O).querySelector('.gate-msg.err') && !status(O).signedIn);
    await gateSignIn(O, 'owner test words', 'Mac');
    await waitFor(() => status(O).state === 'ok' && prow(O, 'Maria G'));
    prow(O, 'Maria G').querySelector('[data-people="off"]').click();
    await waitFor(() => prow(O, 'Maria G') && prow(O, 'Maria G').querySelector('[data-people="remove"]'));
    prow(O, 'Maria G').querySelector('[data-people="remove"]').click();
    await waitFor(() => !prow(O, 'Maria G'));
    ok('people: Remove takes her off the list for good', !prow(O, 'Maria G') && !S.people.some(p => p.name === 'Maria G') && /for good/.test(O.log.confirm));
    ok('people: the person computer functions were never refused along the way', !S.refused, S.refused);
    P.W.close(); O.W.close();
  } catch (e) { console.log('THREW', e && e.stack || e); fail++; }
  const errs = errors.filter(e => !/Not implemented|navigation/i.test(e));
  console.log('\nPEOPLE RESULT  pass=' + pass + '  fail=' + fail + '  ERRORS=' + (errs.length ? JSON.stringify(errs.slice(0, 5)) : 'NONE'));
  process.exit(fail || errs.length ? 1 : 0);
})();
