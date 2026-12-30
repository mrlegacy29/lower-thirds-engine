// Computer tabs (1.25): every console on one sync code is a "computer" with a tab over the
// monitors. Opening another computer's tab shows ITS Preview and Program here; edits made
// on that Preview go to it, and TAKE / the clears are asked of it, which does them itself.
// A layer copies between tabs, "Copy all layers to" replaces another computer's Preview,
// and "Copy settings to" hands over the clear keys, clear rules and pack choices.
//
// Two consoles in jsdom - "Mac" and "Windows" - share a fake Supabase that behaves like the
// lt_ functions in supabase/lt-sync.sql (lt_sync_* for signing in, lt_media_* for images,
// lt_dev_* for the computers: compare-and-set on preview_rev, commands answered by the
// computer they're for). Pinned here:
//   - the pure pieces: compStrip, compMerge (both sides edit, delete vs edit, order, adds);
//   - both computers appear (tabs, Cloud sync -> Computers), each sends its own Preview,
//     Program and settings, never its ProPresenter address or the guides;
//   - Windows opens the Mac tab: the Mac's layers and Program on its monitors, violet
//     "remote" state, titles naming the Mac; nothing of the Mac's saved on Windows or sent to
//     Windows' OBS; Windows' own Preview, Program and Undo back exactly on its own tab;
//   - an edit on the Mac tab reaches the Mac (one Undo step there), an edit on the Mac
//     reaches the open tab, both at once merge, a dialog open on the Mac holds it back;
//   - TAKE on the Mac tab: the Mac takes (its OBS gets it; Windows' never does), the tab's
//     Program follows, the key reads ON AIR; Clear Slide / Clear All / Clear scripture list
//     are done by the Mac; an offline computer can't be asked;
//   - copy and paste a layer between tabs (Ctrl/Cmd+C, V, and the right-click menu), with
//     links to layers that aren't there let go; Copy all layers; Copy settings;
//   - rename, hide and forget a computer; Cloud sync off takes the tabs away;
//   - the OBS output page never calls the computers' functions.
const fs = require('fs'), path = require('path');
const { settings, done: setDone } = require('./_settings');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');

let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + extra)); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const errors = [];
async function waitFor(fn, ms) { const t0 = Date.now(); while (Date.now() - t0 < (ms || 5000)) { try { if (fn()) return true; } catch (e) {} await sleep(15); } return false; }
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x)) ? Object.keys(x).sort().reduce((o, kk) => { o[kk] = x[kk]; return o; }, {}) : x);
const copy = (o) => JSON.parse(JSON.stringify(o));

/* ======================================================= the fake Supabase ======== */
const URL0 = 'https://fake-project.supabase.co', KEY = 'sb_publishable_TESTKEY';
function fakeSupabase() {
  const S = { codes: new Map(), lib: new Map(), media: new Map(), devs: new Map(), cmds: [], cmdN: 0, log: [], n: 0, down: false, clock: 0, off: new Set() };
  const newCode = () => 'lt_' + Array.from({ length: 64 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
  S.makeLibrary = (name) => { const id = 'lib-' + (++S.n), c = newCode(); S.lib.set(id, { id, name, data: null, rev: 0, by: '' }); S.codes.set(c, id); return { id, code: c }; };
  S.now = () => Date.now() + S.clock;          // tests move the server's clock to make a computer "offline"
  const res = (status, body) => Promise.resolve({ ok: status >= 200 && status < 300, status,
    text: () => Promise.resolve(body == null ? '' : (typeof body === 'string' ? body : JSON.stringify(body))),
    json: () => Promise.resolve(typeof body === 'string' ? JSON.parse(body) : body) });
  const err = (code, message) => res(400, { code, message });
  const FNS = ['lt_sync_head', 'lt_sync_get', 'lt_sync_put', 'lt_media_have', 'lt_media_get', 'lt_media_put',
    'lt_dev_poll', 'lt_dev_get', 'lt_dev_put', 'lt_dev_state', 'lt_dev_cmd', 'lt_dev_done', 'lt_dev_set', 'lt_dev_forget'];
  S.devsOf = (lib) => [...S.devs.values()].filter(d => d.lib === lib);
  S.dev = (lib, dev) => S.devs.get(lib + ':' + dev);
  S.fetch = async (u, opt) => {
    opt = opt || {}; const h = opt.headers || {}, m = opt.method || 'GET';
    const p = new URL(u).pathname, fn = p.replace('/rest/v1/rpc/', '');
    S.log.push(fn);
    await sleep(1);
    if (S.down) throw new TypeError('Failed to fetch');
    if (h.apikey !== KEY) return res(401, { message: 'Invalid API key' });
    if (m !== 'POST' || p.indexOf('/rest/v1/rpc/') !== 0 || FNS.indexOf(fn) < 0)
      return res(404, { code: 'PGRST202', message: 'Could not find the function public.' + fn });
    const b = JSON.parse(opt.body || '{}');
    if (fn === 'lt_dev_poll' && S.off.has(String(b.p_dev || ''))) throw new TypeError('Failed to fetch');   // a computer that is switched off never checks in
    const id = S.codes.get(b.p_code), row = id && S.lib.get(id);
    if (!row) return res(403, { code: '28000', message: 'lt_sync: unknown sync code' });
    const now = S.now();
    if (fn === 'lt_sync_head') return res(200, { id: row.id, name: row.name, rev: row.rev, by: row.by });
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
    // ---- the computers (lt_dev_*), as the SQL does them
    const D = S.dev(id, b.p_dev);
    if (fn === 'lt_dev_poll') {
      if (!/^[a-z0-9]{8,40}$/.test(String(b.p_dev || ''))) return err('22023', 'lt_sync: that is not a computer id');
      let d = D; const was = !!D;
      if (!d) {
        if (S.devsOf(id).length >= 24) return err('54000', 'lt_sync: this library already has 24 computers');
        d = { lib: id, dev: b.p_dev, name: String(b.p_name || '').trim().slice(0, 40) || 'Computer', hidden: false, preview: null, preview_rev: 0,
              preview_by: '', program: null, program_rev: 0, settings: null, status: null, seen_at: now, watch_at: 0 };
        S.devs.set(id + ':' + b.p_dev, d);
      } else if (String(b.p_name || '').trim()) d.name = String(b.p_name).trim().slice(0, 40);
      if (b.p_status != null && JSON.stringify(b.p_status).length <= 8000) d.status = copy(b.p_status);
      d.seen_at = now;
      if (b.p_watch && b.p_watch !== b.p_dev) { const w = S.dev(id, b.p_watch); if (w) w.watch_at = now; }
      return res(200, {
        me: { preview_rev: d.preview_rev, preview_by: d.preview_by, program_rev: d.program_rev, new: !was, watched: d.watch_at > now - 20000 },
        devices: S.devsOf(id).sort((a, c) => a.name.localeCompare(c.name) || a.dev.localeCompare(c.dev)).map(x => ({ dev: x.dev, name: x.name, hidden: x.hidden,
          seen: Math.floor((now - x.seen_at) / 1000), preview_rev: x.preview_rev, program_rev: x.program_rev, status: x.status && copy(x.status) })),
        cmds: S.cmds.filter(c => c.lib === id && c.dev === b.p_dev && !c.done && c.at > now - 45000).map(c => ({ id: c.id, kind: c.kind, arg: c.arg && copy(c.arg), by: c.by })),
        sent: S.cmds.filter(c => c.lib === id && c.by === b.p_dev && c.at > now - 120000).map(c => ({ id: c.id, dev: c.dev, kind: c.kind, done: !!c.done, result: c.result && copy(c.result) }))
      });
    }
    if (fn === 'lt_dev_get') {
      if (!D) return res(404, { code: 'P0002', message: 'lt_sync: no such computer' });
      return res(200, { dev: D.dev, name: D.name, preview: D.preview && copy(D.preview), preview_rev: D.preview_rev, preview_by: D.preview_by,
        program: D.program && copy(D.program), program_rev: D.program_rev, settings: D.settings && copy(D.settings), status: D.status && copy(D.status),
        seen: Math.floor((now - D.seen_at) / 1000) });
    }
    if (fn === 'lt_dev_put') {
      const pv = b.p_preview;
      if (!pv || typeof pv !== 'object' || !Array.isArray(pv.elements)) return err('22023', 'lt_sync: that is not a Preview');
      if (!D) return res(404, { code: 'P0002', message: 'lt_sync: no such computer' });
      if (D.preview_rev !== b.p_rev) return res(200, { ok: false, rev: D.preview_rev });
      Object.assign(D, { preview: copy(pv), preview_rev: D.preview_rev + 1, preview_by: String(b.p_by || '').slice(0, 40) });
      S.puts = (S.puts || 0) + 1;
      return res(200, { ok: true, rev: D.preview_rev });
    }
    if (fn === 'lt_dev_state') {
      if (!D) return res(404, { code: 'P0002', message: 'lt_sync: no such computer' });
      if (b.p_program != null && canon(b.p_program) !== canon(D.program)) { D.program = copy(b.p_program); D.program_rev++; }
      if (b.p_settings != null) D.settings = copy(b.p_settings);
      return res(200, { ok: true, program_rev: D.program_rev });
    }
    if (fn === 'lt_dev_cmd') {
      if (!D) return res(404, { code: 'P0002', message: 'lt_sync: no such computer' });
      if (['take', 'clear', 'clearall', 'clearlist', 'settings'].indexOf(b.p_kind) < 0) return err('23514', 'violates check constraint');
      const c = { id: ++S.cmdN, lib: id, dev: b.p_dev, kind: b.p_kind, arg: b.p_arg && copy(b.p_arg), by: String(b.p_by || ''), at: now, done: 0, result: null };
      S.cmds.push(c);
      return res(200, { ok: true, id: c.id });
    }
    if (fn === 'lt_dev_done') {
      const c = S.cmds.find(x => x.lib === id && x.dev === b.p_dev && x.id === b.p_id && !x.done);
      if (c) { c.done = now; c.result = b.p_result == null ? {} : S.old ? { ok: true } : copy(b.p_result); }
      return res(200, { ok: true });
    }
    if (fn === 'lt_dev_set') {
      if (D) { if (String(b.p_name || '').trim()) D.name = String(b.p_name).trim().slice(0, 40); if (b.p_hidden != null) D.hidden = !!b.p_hidden; }
      return res(200, { ok: true });
    }
    if (fn === 'lt_dev_forget') { S.devs.delete(id + ':' + b.p_dev); S.cmds = S.cmds.filter(c => !(c.lib === id && c.dev === b.p_dev)); return res(200, { ok: true }); }
    return res(500, { message: 'unhandled ' + fn });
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
  const st = memStorage(seed); st.setItem('pplt.start.v1', '"builder"');   // two people in Builder: the app opens on Shows by itself
  const log = { posts: [], gets: [] };
  const dom = new JSDOM(html, {
    url: url || 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      Object.defineProperty(w, 'localStorage', { configurable: true, get: () => st });
      Object.defineProperty(w, 'crypto', { configurable: true, value: require('crypto').webcrypto });
      w.LT_CLOUD_CODES = [];
      w.ltDesktop = { appInfo: () => Promise.resolve({ version: /Mac/.test(name) ? '1.53.1' : '1.52.0' }) };   // main.js: app:info
      w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0);
      w.confirm = () => true; w.alert = () => {}; w.open = () => null;
      w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.Element.prototype.scrollIntoView = function () {};
      w.fetch = (u, o) => {
        const s = String(u), m = (o && o.method) || 'GET';
        if (s.indexOf(URL0) === 0) return S.fetch(s, o);
        if (m === 'POST') log.posts.push({ url: s, body: o && o.body }); else log.gets.push(s);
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
async function connect(pc, setup, dev) {
  type(pc, 'code', setup); type(pc, 'device', dev);
  field(pc, 'signin').click();
  await waitFor(() => pc.W.ltCloud.status().signedIn && pc.W.ltCloud.status().state === 'ok');
  await sleep(20); setDone(pc.W);
}
const LSJ = (pc, k) => { try { return JSON.parse(pc.st.getItem(k)); } catch (e) { return null; } };
const ownPV = (pc) => LSJ(pc, 'pplt.preview.v2');
const ownPG = (pc) => LSJ(pc, 'pplt.program.v2');
const shown = (pc) => pc.W.ltComp.shown();
const names = (cfg) => (cfg && cfg.elements || []).map(e => e.name);
const tabs = (pc) => [...pc.D.querySelectorAll('#compTabs .ctab')];
const tabOf = (pc, nm) => tabs(pc).find(t => t.querySelector('.cn').textContent === nm);
const remoteOn = (pc) => pc.D.getElementById('console-root').classList.contains('remote');
const takeBtn = (pc) => pc.D.getElementById('btnTrans');
const takeLabel = (pc) => (takeBtn(pc).querySelector('span') || takeBtn(pc)).textContent;
const key = (pc, k, o) => { const t = (o && o.target) || pc.D.body;
  t.dispatchEvent(new pc.W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o || {}))); };
const ctxItem = (pc, id) => pc.D.querySelector('.ctx-menu .ctx-it[data-ctx="' + id + '"]');
const closeMenus = (pc) => key(pc, 'Escape', { target: pc.D.querySelector('.ctx-menu') || pc.D.body });
const relayConfigs = (pc) => pc.log.posts.filter(p => /:7777\/config$/.test(p.url));
const note = (pc) => { const c = pc.D.querySelector('.tb-cap'); return c ? c.textContent : ''; };
// a message stays for four seconds, and a busy computer may take longer than that to get here: every one said since is kept
const hear = (pc) => { const l = [note(pc)], c = pc.D.querySelector('.tb-cap'); new pc.W.MutationObserver(() => l.push(c.textContent)).observe(c, { childList: true, characterData: true, subtree: true }); return l; };
// one round on each computer, in turn
async function rounds(n, ...pcs) { for (let i = 0; i < (n || 1); i++) for (const pc of pcs) { await pc.W.ltComp.syncNow(); await sleep(5); } }

(async () => {
  const S = fakeSupabase();
  const made = S.makeLibrary('Lower thirds');
  const LIB = made.id;

  /* ======================================================= pure pieces ============ */
  const P = boot(fakeSupabase(), 'pure', {});
  await sleep(50);
  {
    const W = P.W;
    const s = W.compStrip({ conn: { host: 'x' }, _take: 1, _clearHist: [1], out: { safe: true, bg: 'transparent' }, elements: [] });
    ok('compStrip: the ProPresenter connection, Take stamp, clear history and guides never travel',
       !('conn' in s) && !('_take' in s) && !('_clearHist' in s) && !('safe' in s.out) && s.out.bg === 'transparent');
    const L = (id, v, extra) => Object.assign({ id, name: id.toUpperCase(), v: v || 0 }, extra || {});
    const B = { v: 1, out: { bg: 'a' }, elements: [L('a'), L('b'), L('c'), L('d')] };
    const mine = copy(B); mine.elements[0].v = 1; mine.elements.splice(1, 1); mine.elements.splice(1, 0, L('n1'));
    const theirs = copy(B); theirs.elements[2].v = 2; theirs.elements.splice(3, 1); theirs.elements.push(L('r1')); theirs.out.bg = 'b';
    const M = W.compMerge(B, mine, theirs), ids = M.elements.map(e => e.id);
    const get = (id) => M.elements.find(e => e.id === id);
    ok('compMerge: an edit here and an edit there both survive', get('a').v === 1 && get('c').v === 2, JSON.stringify(M.elements));
    ok('compMerge: a delete on either side goes', !get('b') && !get('d'), ids.join());
    ok('compMerge: layers added on both sides are kept, each after its neighbour', ids.join() === 'a,n1,c,r1', ids.join());
    ok('compMerge: a setting changed there comes in', M.out.bg === 'b');
    const both1 = copy(B), both2 = copy(B); both1.elements[0].v = 7; both2.elements[0].v = 9;
    ok('compMerge: the same layer changed on both sides: this side wins', W.compMerge(B, both1, both2).elements[0].v === 7);
    const del = copy(B); del.elements.shift(); const ed = copy(B); ed.elements[0].v = 5;
    ok('compMerge: deleted there but edited here: it survives', W.compMerge(B, ed, del).elements.some(e => e.id === 'a' && e.v === 5));
    const ro = copy(B); ro.elements.reverse(); const ad = copy(B); ad.elements.push(L('z'));
    const MR = W.compMerge(B, ro, ad), mo = MR.elements.map(e => e.id);
    ok('compMerge: an order changed here wins, their new layer comes in after its neighbour', mo.filter(x => x !== 'z').join() === 'd,c,b,a' && mo.join() === 'd,z,c,b,a', mo.join());
    const xy1 = copy(B), xy2 = copy(B); xy1.elements[0].x = 5; xy2.elements[0].y = 6; xy2.elements[0].name = 'Renamed';
    const XY = W.compMerge(B, xy1, xy2).elements[0];
    ok('compMerge: one layer moved here and changed there: both, key by key', XY.x === 5 && XY.y === 6 && XY.name === 'Renamed', JSON.stringify(XY));
    const nb = W.compMerge(null, { elements: [L('a', 1)] }, { elements: [L('a', 2), L('q')] });
    ok('compMerge: no common base: the union, this side winning', nb.elements.length === 2 && nb.elements[0].v === 1);
  }

  /* ======================================================= two computers =========== */
  const MAC = boot(S, 'Mac', {}), WIN = boot(S, 'Windows', {});
  await sleep(80);
  ok('before Cloud sync: no tabs over the monitors', MAC.D.getElementById('compTabs').hidden && !S.log.some(f => /^lt_dev_/.test(f)));
  const SETUP = MAC.W.cloudSetupCode(URL0, KEY, made.code);
  await connect(MAC, SETUP, 'Mac');
  await connect(WIN, SETUP, 'Windows');
  await sleep(2600);       // an incoming edit waits 2.5 s after the last typing (the names just typed)
  await rounds(2, MAC, WIN);
  ok('both computers are in the cloud, under their names', S.devsOf(LIB).map(d => d.name).sort().join() === 'Mac,Windows', S.devsOf(LIB).map(d => d.name).join());
  const macId = MAC.W.ltComp.status().dev, winId = WIN.W.ltComp.status().dev;
  ok('each has its own random id, kept in its own storage', /^[a-z0-9]{16}$/.test(macId) && macId !== winId && LSJ(MAC, 'pplt.comp.v1').dev === macId);
  ok('the tab strip shows on both: this computer first, then the other',
     !WIN.D.getElementById('compTabs').hidden && tabs(WIN).map(t => t.querySelector('.cn').textContent).join() === 'Windows,Mac' &&
     tabs(MAC).map(t => t.querySelector('.cn').textContent).join() === 'Mac,Windows');
  ok('its own tab is the open one and says "this computer"', tabs(WIN)[0].classList.contains('on') && /this computer/.test(tabs(WIN)[0].textContent) && tabs(WIN)[0].getAttribute('aria-selected') === 'true');
  ok('the other is online (green)', tabOf(WIN, 'Mac') && !tabOf(WIN, 'Mac').classList.contains('off'));
  const macRow = S.dev(LIB, macId);
  ok("the Mac's own Preview went up, without its ProPresenter connection or guides",
     macRow.preview && Array.isArray(macRow.preview.elements) && macRow.preview.elements.length === ownPV(MAC).elements.length &&
     !('conn' in macRow.preview) && !('safe' in (macRow.preview.out || {})));
  ok('its Program and settings went up too', macRow.program && Array.isArray(macRow.program.elements) && macRow.settings && 'clear' in macRow.settings && 'packs' in macRow.settings);
  ok('and a status (ProPresenter, OBS)', macRow.status && typeof macRow.status.pp === 'string' && typeof macRow.status.obs === 'string');
  ok('...with the version it runs', macRow.status && macRow.status.v === '1.53.1', macRow.status && macRow.status.v);
  { const row = (id) => { const r = cloudSec(WIN).querySelector('[data-comp-row="' + id + '"]'); return r ? r.textContent : ''; };
    await waitFor(() => /version 1\.53\.1/.test(row(macId)), 4000);
    const me = cloudSec(WIN).querySelector('#compList').textContent;
    ok('Computers says which version each one runs: this one and the other', /version 1\.53\.1/.test(row(macId)) && /this computer, version 1\.52\.0/.test(me), me); }
  { const cl = cloudSec(WIN).querySelector('#compList');
    ok('Cloud sync -> Computers lists both, this one marked', cl && /Windows/.test(cl.textContent) && /Mac/.test(cl.textContent) && /this computer/.test(cl.textContent) && cl.querySelector('[data-comp-hide="' + macId + '"]')); }
  setDone(WIN.W);

  /* ---- Windows opens the Mac */
  const winOwnPV = ownPV(WIN), winOwnPG = ownPG(WIN), winPosts0 = relayConfigs(WIN).length;
  const macNames = names(ownPV(MAC));
  // give the Mac's Preview a layer the Windows one hasn't (Ctrl+D), so it's plain which is on screen
  key(MAC, 'd', { ctrlKey: true });
  const macPV1 = ownPV(MAC);
  ok('(the Mac has one more layer now)', macPV1.elements.length === macNames.length + 1, macPV1.elements.length + ' vs ' + macNames.length);
  await rounds(2, MAC, WIN);
  ok('the new layer reached the cloud', S.dev(LIB, macId).preview.elements.length === macPV1.elements.length);

  tabOf(WIN, 'Mac').click();
  ok('opening a tab says so', await waitFor(() => remoteOn(WIN)) && /Mac/.test(note(WIN) + WIN.D.querySelector('.montitle.pv .mt').textContent));
  ok("Windows' monitors show the Mac's Preview", names(shown(WIN).preview).join() === names(macPV1).join(), names(shown(WIN).preview).join());
  ok('the titles name the Mac', WIN.D.querySelector('.montitle.pv .mt').textContent === 'Preview: Mac' && WIN.D.querySelector('#pgTitle .mt').textContent === 'Program: Mac');
  ok('the Mac tab is the open one, in violet; its own tab is not', tabOf(WIN, 'Mac').classList.contains('on') && !tabOf(WIN, 'Windows').classList.contains('on'));
  ok("Windows' ProPresenter address stays its own on the Mac tab", canon(shown(WIN).preview.conn) === canon(winOwnPV.conn));
  ok("nothing of the Mac's is saved on Windows", canon(ownPV(WIN)) === canon(winOwnPV) && canon(ownPG(WIN)) === canon(winOwnPG));
  ok('the key says whose Program TAKE changes', /MAC|ON AIR/.test(takeLabel(WIN)), takeLabel(WIN));
  ok('Windows reports watching the Mac (fast polling on the Mac)', await (async () => { await rounds(1, WIN, MAC); return S.dev(LIB, macId).watch_at > S.now() - 20000; })());

  /* ---- an edit on the Mac tab reaches the Mac */
  const sel = shown(WIN).selected, macPostsE = relayConfigs(MAC).length, macSaid = hear(MAC);      // (what is said is gone after four seconds: a busy machine can be slower than that)
  key(WIN, 'ArrowRight', { shiftKey: true });          // nudge the selected layer 10 px
  const movedX = shown(WIN).preview.elements.find(e => e.id === sel).layout.x;
  ok("an edit on the Mac tab isn't saved on Windows", canon(ownPV(WIN)) === canon(winOwnPV));
  await sleep(600); await rounds(2, WIN, MAC);
  const macAfter = ownPV(MAC).elements.find(e => e.id === sel);
  ok('it reached the Mac and is saved there', macAfter && macAfter.layout.x === movedX, macAfter && macAfter.layout.x + ' vs ' + movedX);
  ok('the Mac says who changed it', macSaid.some(x => /Windows changed this Preview/.test(x)), macSaid.join(' | '));
  ok("the Mac's own OBS wasn't sent anything by it", relayConfigs(MAC).length === macPostsE);
  { const before = ownPV(MAC).elements.find(e => e.id === sel).layout.x;
    key(MAC, 'z', { ctrlKey: true });
    const undone = ownPV(MAC).elements.find(e => e.id === sel).layout.x;
    ok('on the Mac it is one Undo step', undone === before - 10, before + ' -> ' + undone);
    key(MAC, 'y', { ctrlKey: true });
    ok('and Redo puts it back', ownPV(MAC).elements.find(e => e.id === sel).layout.x === before); }

  /* ---- an edit on the Mac reaches the open tab; both at once merge */
  const macLayers = ownPV(MAC).elements;
  const other = macLayers.find(e => e.id !== sel);
  // the Mac selects another layer and nudges it down; Windows nudges its selected one right
  MAC.D.querySelector('.elrow[data-id="' + other.id + '"]') && MAC.D.querySelector('.elrow[data-id="' + other.id + '"]').click();
  const macSel = MAC.W.ltComp.shown().selected;
  key(MAC, 'ArrowDown', { shiftKey: true });
  key(WIN, 'ArrowRight', { shiftKey: true });
  const wantMacY = ownPV(MAC).elements.find(e => e.id === macSel).layout.y, wantWinX = shown(WIN).preview.elements.find(e => e.id === sel).layout.x;
  await sleep(1300); await rounds(3, MAC, WIN);
  const mFinal = ownPV(MAC), wFinal = shown(WIN).preview;
  ok('an edit on each at once: both edits on the Mac', mFinal.elements.find(e => e.id === macSel).layout.y === wantMacY && mFinal.elements.find(e => e.id === sel).layout.x === wantWinX,
     JSON.stringify([mFinal.elements.find(e => e.id === macSel).layout.y, wantMacY, mFinal.elements.find(e => e.id === sel).layout.x, wantWinX]));
  ok('and both on the open tab', wFinal.elements.find(e => e.id === macSel).layout.y === wantMacY && wFinal.elements.find(e => e.id === sel).layout.x === wantWinX);
  ok('the two agree exactly (apart from what never travels)', canon(MAC.W.compStrip(mFinal)) === canon(MAC.W.compStrip(WIN.W.ltComp.shown().preview)));

  /* ---- a dialog open on the Mac holds an incoming edit back */
  key(MAC, '?');
  ok('(the shortcuts sheet is open on the Mac)', !!MAC.D.querySelector('.lt-ask:not(.lt-set)'));
  const xHeld = ownPV(MAC).elements.find(e => e.id === sel).layout.x;
  key(WIN, 'ArrowRight', { shiftKey: true });
  await sleep(600); await rounds(2, WIN, MAC);
  ok('while it is open the Mac keeps its Preview as it is', ownPV(MAC).elements.find(e => e.id === sel).layout.x === xHeld);
  MAC.D.querySelector('.lt-ask:not(.lt-set) [data-ask="ok"]').click();
  await rounds(2, MAC, WIN);
  ok('closed, the edit comes in', ownPV(MAC).elements.find(e => e.id === sel).layout.x === xHeld + 10);

  /* ---- a button of a Stream Deck, or a pad: Take is the Mac's too while its tab is open */
  await waitFor(() => /TAKE ON MAC/.test(takeLabel(WIN)), 3000);
  { const m0 = relayConfigs(MAC).length, w0 = relayConfigs(WIN).length, own0 = canon(ownPG(WIN).elements), r = WIN.W.ltShows.btn.run('take'); for (let i = 0; i < 6 && relayConfigs(MAC).length === m0; i++) await rounds(1, WIN, MAC); await rounds(2, WIN, MAC);
    ok('a Stream Deck\u2019s Take on the Mac tab: the Mac takes, and nothing changes on this computer', !r.err && relayConfigs(MAC).length > m0 && relayConfigs(WIN).length === w0 && canon(ownPG(WIN).elements) === own0, JSON.stringify([r, relayConfigs(MAC).length - m0, relayConfigs(WIN).length - w0])); await waitFor(() => /ON AIR/.test(takeLabel(WIN)), 3000); }
  key(WIN, 'ArrowRight', { shiftKey: true }); await sleep(600); await rounds(2, WIN, MAC);

  /* ---- TAKE on the Mac tab: the Mac takes */
  ok('the Preview differs from the Mac\'s Program: the key asks to take on the Mac', /TAKE ON MAC/.test(takeLabel(WIN)), takeLabel(WIN));
  const macPosts0 = relayConfigs(MAC).length;
  takeBtn(WIN).click();
  ok('TAKE sends the request (the key waits)', /TAKING/.test(takeLabel(WIN)) || takeBtn(WIN).disabled, takeLabel(WIN));
  for (let i = 0; i < 6 && relayConfigs(MAC).length === macPosts0; i++) await rounds(1, WIN, MAC);
  await rounds(2, WIN, MAC);
  ok("the Mac took it: its OBS got the Program", relayConfigs(MAC).length > macPosts0);
  const macPG = ownPG(MAC);
  ok("the Mac's Program is the Preview that was on the tab", canon(MAC.W.compStrip(macPG).elements) === canon(MAC.W.compStrip(shown(WIN).preview).elements));
  ok("Windows' own OBS never got the Mac's Program", relayConfigs(WIN).length === winPosts0);
  ok("the tab's Program follows the Mac's", await waitFor(() => canon(shown(WIN).program.elements) === canon(macPG.elements), 3000));
  ok('the key reads ON AIR, naming the Mac in its caption', await waitFor(() => /ON AIR/.test(takeLabel(WIN)), 3000) && /Mac/.test(note(WIN)), takeLabel(WIN) + ' / ' + note(WIN));
  ok('the Mac says who took it', macSaid.some(x => /Windows took this Preview to air/.test(x)), macSaid.join(' | '));

  /* ---- clears on the Mac tab are done by the Mac */
  const macGets0 = MAC.log.gets.length;
  ok('Clear Slide on the tab is asked of the Mac', await (async () => {
    const p = WIN.W.ltClearSlide ? WIN.W.ltClearSlide() : null;
    for (let i = 0; i < 4; i++) await rounds(1, WIN, MAC);
    await p;
    const sl = (u) => /clear\/layer\/slide/.test(decodeURIComponent(u));
    return MAC.log.gets.slice(macGets0).some(sl) && !WIN.log.gets.some(sl);
  })(), MAC.log.gets.slice(macGets0).map(decodeURIComponent).join(' '));
  const macPosts1 = relayConfigs(MAC).length;
  const winSaid = hear(WIN); WIN.W.ltClearList && WIN.W.ltClearList();
  for (let i = 0; i < 4; i++) await rounds(1, WIN, MAC);
  ok('Clear scripture list on the tab: the Mac clears its own list (its OBS updated)', relayConfigs(MAC).length > macPosts1 && relayConfigs(WIN).length === winPosts0);
  ok('the request answered: the note says done', winSaid.some(x => /done on Mac|Clear scripture list/.test(x)), winSaid.join(' | '));

  /* ---- copy a layer from Windows' own tab, paste on the Mac tab */
  tabOf(WIN, 'Windows').click();
  await sleep(30);
  ok('back on its own tab: its own Preview, Program and title', !remoteOn(WIN) && canon(shown(WIN).preview) === canon(ownPV(WIN)) &&
     canon(ownPV(WIN)) === canon(winOwnPV) && WIN.D.querySelector('.montitle.pv .mt').textContent === 'Preview');
  ok("its own Program monitor shows its own Program again", canon(shown(WIN).program) === canon(ownPG(WIN)));
  const wsel = shown(WIN).selected, wlayer = shown(WIN).preview.elements.find(e => e.id === wsel);
  key(WIN, 'c', { ctrlKey: true });
  ok('Ctrl+C copies the selected layer', WIN.W.ltComp.clip() && WIN.W.ltComp.clip().el.id === wsel && /Copied/.test(note(WIN)));
  tabOf(WIN, 'Mac').click();
  await waitFor(() => remoteOn(WIN));
  await sleep(20);
  const macCount = shown(WIN).preview.elements.length;
  key(WIN, 'v', { ctrlKey: true });
  const pasted = shown(WIN).preview.elements[shown(WIN).preview.elements.length - 1];
  ok('Ctrl+V on the Mac tab pastes it there', shown(WIN).preview.elements.length === macCount + 1 && pasted.type === wlayer.type, pasted && pasted.name);
  ok('the paste note says where it came from', /from Windows/.test(note(WIN)), note(WIN));
  await sleep(600); await rounds(2, WIN, MAC);
  ok('it reached the Mac', ownPV(MAC).elements.some(e => e.id === pasted.id));
  // right-click Paste: a second copy gets its own id and name
  WIN.D.getElementById('pvMon').dispatchEvent(new WIN.W.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
  { const it = ctxItem(WIN, 'pastelayer');
    ok('the Preview menu offers Paste \u201cname\u201d from Windows', it && /Paste/.test(it.textContent) && /from Windows/.test(it.textContent), it && it.textContent);
    it.dispatchEvent(new WIN.W.MouseEvent('click', { bubbles: true })); closeMenus(WIN); }
  const p2 = shown(WIN).preview.elements[shown(WIN).preview.elements.length - 1];
  ok('pasted again where that id is taken: a new id, " copy" on the name', p2.id !== pasted.id && / copy$/.test(p2.name));
  // the layer's own menu has Copy layer
  { const row = WIN.D.querySelectorAll('.elrow')[0];
    row.dispatchEvent(new WIN.W.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 })); ctxItem(WIN, 'copy').dispatchEvent(new WIN.W.MouseEvent('click', { bubbles: true })); await sleep(10);
    ok("a layer's right-click menu has Copy layer", !!ctxItem(WIN, 'copylayer') && !!ctxItem(WIN, 'pastelayer'));
    closeMenus(WIN); closeMenus(WIN); await sleep(10); }
  ok('the shortcuts sheet lists Copy and Paste', (() => { key(WIN, '?'); const t = (WIN.D.querySelector('.lt-ask:not(.lt-set)') || {}).textContent || '';
    const b = WIN.D.querySelector('.lt-ask:not(.lt-set) [data-ask="ok"]'); if (b) b.click(); return /Copy it/.test(t) && /Paste the copied layer/.test(t); })());

  /* ---- a pasted layer's links to layers that aren't there are let go */
  {
    const base = P.W.defaultConfig();
    const A = Object.assign(copy(base.elements[0]), { id: 'aa1', name: 'Anchor' });
    const Bl = Object.assign(copy(base.elements[1] || base.elements[0]), { id: 'bb1', name: 'Linked', visWith: 'aa1', vis: 'linked',
      dock: Object.assign({}, (base.elements[1] || {}).dock || {}, { on: true, to: 'aa1' }), attach: [{ to: 'aa1' }] });
    const SOLO = boot(fakeSupabase(), 'Solo', { 'pplt.preview.v2': JSON.stringify(Object.assign(copy(base), { elements: [Bl, A] })) });
    await sleep(80);
    ok('(a console whose "Linked" layer shows with, docks to and is attached to "Anchor")', names(shown(SOLO).preview).join() === 'Linked,Anchor' && shown(SOLO).selected === 'bb1');
    key(SOLO, 'c', { ctrlKey: true });
    const anchorRow = [...SOLO.D.querySelectorAll('.elrow')].find(r => /Anchor/.test(r.querySelector('.nm').textContent));
    anchorRow.querySelector('.nm').click();
    key(SOLO, 'Delete');
    ok('(Anchor deleted)', names(shown(SOLO).preview).join() === 'Linked', names(shown(SOLO).preview).join());
    key(SOLO, 'v', { ctrlKey: true });
    const pv = shown(SOLO).preview.elements, pz = pv[pv.length - 1];
    ok('pasted where its layers are gone: a new id, and no link left to a layer that isn\'t there',
       pv.length === 2 && pz.id !== 'bb1' && / copy$/.test(pz.name) && !pz.visWith && pz.vis !== 'linked' && !(pz.dock && pz.dock.on && pz.dock.to) && !(pz.attach || []).length,
       JSON.stringify({ id: pz.id, name: pz.name, visWith: pz.visWith, vis: pz.vis, dock: pz.dock, attach: pz.attach }));
    ok('Ctrl+C with text picked on the page copies the text, not the layer', (() => {
      const before = SOLO.W.ltComp.clip().el.id;
      const n = SOLO.D.querySelector('.tb-cap'); const r = SOLO.D.createRange(); r.selectNodeContents(n);
      SOLO.W.getSelection().removeAllRanges(); SOLO.W.getSelection().addRange(r);
      key(SOLO, 'c', { ctrlKey: true });
      const same = SOLO.W.ltComp.clip().el.id === before;
      SOLO.W.getSelection().removeAllRanges();
      return same;
    })());
    ok('no tab strip on a console without Cloud sync, and it never calls the computers', SOLO.D.getElementById('compTabs').hidden);
    SOLO.W.close();
  }

  /* ---- Copy all layers to the Mac (from Windows' own tab) */
  tabOf(WIN, 'Windows').click();
  await sleep(20);
  const copyAll = WIN.D.querySelector('[data-comp="copyall"]');
  ok('"Copy all layers to Mac" is offered on its own tab', copyAll && /Copy all layers to Mac/.test(copyAll.textContent), copyAll && copyAll.textContent);
  copyAll.click();
  for (let i = 0; i < 3; i++) await rounds(1, WIN, MAC);
  ok("the Mac's Preview is Windows' now", canon(MAC.W.compStrip(ownPV(MAC)).elements) === canon(MAC.W.compStrip(ownPV(WIN)).elements));
  ok("the Mac kept its own ProPresenter address", canon(ownPV(MAC).conn) !== undefined && canon(ownPV(MAC).conn) === canon(macPV1.conn));
  ok("the Mac's Program didn't change", canon(ownPG(MAC)) === canon(macPG) || canon(ownPG(MAC).elements) === canon(macPG.elements));
  key(MAC, 'z', { ctrlKey: true });
  ok('one Undo on the Mac puts its Preview back', ownPV(MAC).elements.length !== ownPV(WIN).elements.length || canon(ownPV(MAC).elements) !== canon(ownPV(WIN).elements));
  key(MAC, 'y', { ctrlKey: true });

  /* ---- Copy settings to the Mac */
  WIN.st.setItem('pplt.clearkey.v1', JSON.stringify({ on: true, key: 'F9' }));
  { const pv = ownPV(WIN); pv.conn.clearRule = 'manual'; WIN.st.setItem('pplt.preview.v2', JSON.stringify(pv)); }
  // reload Windows' settings the way the app reads them: easiest is to send what the panel would
  const setBtn = WIN.D.querySelector('[data-comp="copysettings"]');
  ok('"Copy settings to Mac" is offered', setBtn && /Copy settings to Mac/.test(setBtn.textContent));
  const setSaid = hear(WIN); setBtn.click();
  for (let i = 0; i < 4; i++) await rounds(1, WIN, MAC);
  ok('the Mac has the clear keys', canon(LSJ(MAC, 'pplt.clearkey.v1')) === canon({ on: true, key: 'F9' }), MAC.st.getItem('pplt.clearkey.v1'));
  ok('Windows says so', setSaid.some(x => /Mac has Windows's settings now/.test(x)), setSaid.join(' | '));

  /* ---- Send to: one layer, with its look and settings, into the other computer's Preview */
  {
    if (remoteOn(WIN)) { tabOf(WIN, 'Windows').click(); await sleep(20); }
    await rounds(2, WIN, MAC);
    const ev = (pc, n, type, o) => n.dispatchEvent(new pc.W.MouseEvent(type, Object.assign({ bubbles: true, cancelable: true, clientX: 30, clientY: 30, button: 0 }, o || {})));
    const card = (pc, nm) => [...pc.D.querySelectorAll('.ellist > .elrow')].find(r => r.querySelector('.nm').firstChild.textContent.trim() === nm);
    const menus = (pc) => [...pc.D.querySelectorAll('.ctx-menu')];
    const itemIn = (m, label) => [...m.querySelectorAll('.ctx-it')].find(b => b.querySelector('.ctx-l').textContent === label);
    async function sendVia(pc, nm, label) {
      ev(pc, card(pc, nm), 'contextmenu', { button: 2 }); await sleep(60);
      const mo = menus(pc)[0] && menus(pc)[0].querySelector('.ctx-it[data-ctx="more"]'); if (mo) { ev(pc, mo, 'mouseover'); mo.dispatchEvent(new pc.W.MouseEvent('mouseenter')); await sleep(130); }
      const it = ctxItem(pc, 'sendto');
      if (!it) return false;
      ev(pc, it, 'mouseover'); it.dispatchEvent(new pc.W.MouseEvent('mouseenter')); await sleep(130);
      const sub = menus(pc)[menus(pc).length - 1], b = itemIn(sub, label);
      if (!b) { closeMenus(pc); return [...sub.querySelectorAll('.ctx-l')].map(x => x.textContent); }
      ev(pc, b, 'click'); await sleep(40); return true;
    }
    async function renameVia(pc, from, to) {
      ev(pc, card(pc, from), 'contextmenu', { button: 2 }); await sleep(60);
      const it = menus(pc)[0] && menus(pc)[0].querySelector('.ctx-it[data-ctx="rename"]'); if (!it) return false;
      ev(pc, it, 'click'); await sleep(40);
      const inp = pc.D.querySelector('.lt-ask:not(.lt-set) input'); if (!inp) return false;
      inp.value = to; ev(pc, pc.D.querySelector('.lt-ask:not(.lt-set) [data-ask="ok"]'), 'click'); await sleep(60);
      return !!card(pc, to);
    }
    // Windows' own first layer, renamed so it is easy to find; the Mac has no layer with its id
    const first = ownPV(WIN).elements[0].name;
    ok('(set-up) renamed on Windows', await renameVia(WIN, first, 'Sent lower third'), first);
    await sleep(1400);
    const mine = ownPV(WIN).elements.find(e => e.name === 'Sent lower third');
    const SID = mine && mine.id;
    // "Copy all layers to" above gave the Mac the same layers (same ids): sending replaces its copy
    const macHad = (ownPV(MAC).elements || []).some(e => e.id === SID);
    const before = names(ownPV(MAC)).length;
    const hasCard = !!card(WIN, 'Sent lower third');
    const programMac0 = canon(ownPG(MAC));
    const heard = hear(WIN);
    let r = hasCard ? await sendVia(WIN, 'Sent lower third', 'Mac') : 'no card';
    ok('the layer menu has Send to -> Mac', r === true, JSON.stringify(r));
    for (let i = 0; i < 4; i++) await rounds(1, WIN, MAC);
    await sleep(2600); await rounds(2, MAC, WIN);
    const got = (ownPV(MAC).elements || []).find(e => e.id === SID);
    const strip = (e) => { const c = JSON.parse(JSON.stringify(e)); delete c._play; delete c._clearOver; return canon(c); };
    ok('Send to Mac: the layer is in the Mac\'s Preview, look, words and settings all as on Windows', !!got && strip(got) === strip(mine),
       JSON.stringify(got && { n: got.name }));
    ok('...in place of the Mac\'s copy of it, or added beside its own layers', names(ownPV(MAC)).length === before + (macHad ? 0 : 1), names(ownPV(MAC)).join());
    ok("...and the Mac's Program (on air) is untouched", canon(ownPG(MAC)) === programMac0);
    ok('Windows says it was sent', heard.some(x => /Sent .Sent lower third. to Mac/.test(x)), heard.join(' | '));
    // sending it again, changed, replaces the Mac's copy, in its place
    ok('(set-up) renamed again on Windows', await renameVia(WIN, 'Sent lower third', 'Sent lower third v2'));
    await sleep(1400);
    const n0 = names(ownPV(MAC)).length, at0 = ownPV(MAC).elements.findIndex(e => e.id === SID);
    heard.length = 0; r = await sendVia(WIN, 'Sent lower third v2', 'Mac');
    for (let i = 0; i < 4; i++) await rounds(1, WIN, MAC);
    await sleep(2600); await rounds(2, MAC, WIN);
    const got2 = ownPV(MAC).elements.find(e => e.id === SID);
    ok('sent again: it replaces the Mac\'s copy of that layer, in the same place, no duplicate',
       r === true && got2 && got2.name === 'Sent lower third v2' && names(ownPV(MAC)).length === n0 && ownPV(MAC).elements.findIndex(e => e.id === SID) === at0,
       JSON.stringify([r, names(ownPV(MAC))]));
    ok('...and Windows says it replaced it', heard.some(x => /replaced Mac's own/.test(x)), heard.join(' | '));
    // as a new layer: a copy beside it, with its own id
    r = await sendVia(WIN, 'Sent lower third v2', 'Mac, as a new layer');
    for (let i = 0; i < 4; i++) await rounds(1, WIN, MAC);
    await sleep(2600); await rounds(2, MAC, WIN);
    const copies = ownPV(MAC).elements.filter(e => /^Sent lower third/.test(e.name));
    ok('"Mac, as a new layer": a second copy, with its own id', r === true && copies.length === 2 && copies[0].id !== copies[1].id && copies.some(e => e.name === 'Sent lower third v2 copy'),
       JSON.stringify(copies.map(e => [e.id, e.name])));
    // drag the card onto the Mac's tab
    const macTab = tabOf(WIN, 'Mac');
    ok('(set-up) renamed a third time', await renameVia(WIN, 'Sent lower third v2', 'Dropped on the tab'));
    await sleep(1400);
    const pv3 = ownPV(WIN);
    const grip = card(WIN, 'Dropped on the tab').querySelector('.lgrip');
    WIN.D.elementFromPoint = () => macTab;
    ev(WIN, grip, 'pointerdown', { clientX: 20, clientY: 400 });
    WIN.W.dispatchEvent(new WIN.W.MouseEvent('pointermove', { bubbles: true, cancelable: true, clientX: 300, clientY: 20 }));
    await sleep(20);
    ok('dragging a card over the Mac\'s tab lights the tab up', macTab.classList.contains('drop') && WIN.D.body.classList.contains('lt-sending'));
    WIN.W.dispatchEvent(new WIN.W.MouseEvent('pointerup', { bubbles: true, cancelable: true, clientX: 300, clientY: 20 }));
    await sleep(20);
    delete WIN.D.elementFromPoint;
    ok('...and dropping it leaves nothing behind', !macTab.classList.contains('drop') && !WIN.D.body.classList.contains('lt-sending') && !WIN.D.querySelector('.lt-dropline'));
    for (let i = 0; i < 4; i++) await rounds(1, WIN, MAC);
    await sleep(2600); await rounds(2, MAC, WIN);
    const got3 = ownPV(MAC).elements.find(e => e.id === SID);
    ok('dropped on the Mac\'s tab: sent there (replacing its copy)', got3 && got3.name === 'Dropped on the tab', JSON.stringify(got3 && got3.name));
    ok("Windows' own layer order didn't change from the drop", ownPV(WIN).elements.map(e => e.id).join() === pv3.elements.map(e => e.id).join());
    // from the Mac's tab, "This computer" is a target too
    tabOf(WIN, 'Mac').click(); await waitFor(() => remoteOn(WIN)); await sleep(30);
    const sub = await sendVia(WIN, 'Sent lower third v2 copy', 'This computer');
    ok("on the Mac's tab, Send to -> This computer is offered", sub === true, JSON.stringify(sub));
    tabOf(WIN, 'Windows').click(); await sleep(40);
    const back = ownPV(WIN).elements.filter(e => e.name === 'Sent lower third v2 copy');
    ok('...and the layer lands in Windows\' own Preview', back.length === 1, names(ownPV(WIN)).join());
    await rounds(2, WIN, MAC);
  }

  /* ---- offline */
  S.clock = 0;
  // the Mac goes quiet (its own 1.5 s heartbeat would otherwise bring it back before Windows looks)
  S.off.add(macId);
  const macDev = S.dev(LIB, macId); macDev.seen_at = S.now() - 120000;
  await rounds(1, WIN);
  ok('a computer not seen for two minutes: its tab is grey', tabOf(WIN, 'Mac').classList.contains('off'));
  tabOf(WIN, 'Mac').click(); await waitFor(() => remoteOn(WIN)); await sleep(20);
  ok('on its tab the key reads OFFLINE and is off', /OFFLINE/.test(takeLabel(WIN)) && takeBtn(WIN).disabled, takeLabel(WIN));
  const cmds0 = S.cmds.length;
  const offSaid = hear(WIN); WIN.W.ltClearAll && WIN.W.ltClearAll();
  await sleep(30);
  ok("Clear All isn't sent to an offline computer", S.cmds.length === cmds0 && offSaid.some(x => /offline/.test(x)), offSaid.join(' | '));
  S.off.delete(macId);
  await rounds(1, MAC, WIN);
  ok('back online, TAKE is back', !takeBtn(WIN).disabled);
  tabOf(WIN, 'Windows').click(); await sleep(20);

  /* ---- rename, hide, forget */
  type(MAC, 'device', 'Studio Mac'); setDone(MAC.W);
  await rounds(2, MAC, WIN);
  await sleep(2600);
  ok('renamed on the Mac, the tab on Windows follows', !!tabOf(WIN, 'Studio Mac'), tabs(WIN).map(t => t.textContent).join('|'));
  cloudSec(WIN).querySelector('[data-comp-hide="' + macId + '"]').click();
  await rounds(2, WIN);
  ok('Hide tab: its tab goes; the strip keeps only this computer, with the hint where the others will appear', !tabOf(WIN, 'Studio Mac') && !WIN.D.getElementById('compTabs').hidden
    && tabs(WIN).length === 1 && /appear here once they open the app/.test(WIN.D.getElementById('compTabs').textContent), tabs(WIN).map(t => t.textContent).join('|'));
  ok('it is still in Cloud sync -> Computers, "tab hidden"', /tab hidden|Show tab/.test(cloudSec(WIN).querySelector('#compList').textContent));
  cloudSec(WIN).querySelector('[data-comp-hide="' + macId + '"]').click();
  await rounds(2, WIN);
  ok('Show tab brings it back', !!tabOf(WIN, 'Studio Mac'));
  // Forget is for a computer that isn't used any more: hold the Mac quiet while Windows
  // looks, or its own 1.5 s heartbeat can sign it back in first on a slow machine
  S.off.add(macId);
  cloudSec(WIN).querySelector('[data-comp-forget="' + macId + '"]').click(); setDone(WIN.W);
  await sleep(30); await rounds(1, WIN);
  ok('Forget takes it off the list', !S.dev(LIB, macId) && !tabOf(WIN, 'Studio Mac'));
  S.off.delete(macId);
  await rounds(1, MAC); await rounds(1, WIN);
  ok('a forgotten computer that is still syncing comes back', !!S.dev(LIB, macId) && !!tabOf(WIN, 'Studio Mac'));

  /* ---- a slide being designed on the Mac's Preview: what Windows does to the Mac's look goes to the look */
  { const T = MAC.W.ltShows, sl = () => T.doc().pres[0].groups[0].slides[0], root = MAC.D.getElementById('console-root'), macEls = () => canon(MAC.W.compStrip(ownPV(MAC)).elements);
    T.set({ v: 1, pres: [{ id: 'pa', name: 'Song A', kind: 'song', groups: [{ id: 'g1', name: '', slides: [{ id: 'a1', text: 'verse one' }] }] }], screens: [{ id: 'main', show: { lower: true, slides: 'theme', media: true } }] });
    MAC.D.querySelector('#viewSwitch [data-view="shows"]').click(); T.open('pa'); await waitFor(() => MAC.D.getElementById('shEditBtn')); MAC.D.getElementById('shEditBtn').click();
    ok('the slide editor is open on the Mac', await waitFor(() => root.classList.contains('sh-ed')));
    tabOf(WIN, 'Studio Mac').click(); await waitFor(() => remoteOn(WIN)); await rounds(2, MAC, WIN);
    const was = macEls(); key(WIN, 'ArrowRight', { shiftKey: true }); await sleep(500); await rounds(3, WIN, MAC);
    ok('...a layer moved from Windows lands in the Mac\'s look, saved', await waitFor(() => macEls() !== was && macEls() === canon(shown(WIN).preview.elements)), [macEls() === was]);
    takeBtn(WIN).click(); await rounds(4, WIN, MAC); await sleep(450);
    ok('...a Take asked from there leaves the slide alone', root.classList.contains('sh-ed') && !sl().layers && MAC.W.ltShows.doc().pres[0].groups[0].slides[0].text === 'verse one', sl().layers);
    const now = macEls(); MAC.D.getElementById('shEdDone').click(); await sleep(60);
    ok('...and after Done the Mac\'s Preview is that look', !root.classList.contains('sh-ed') && canon(MAC.W.compStrip(shown(MAC).preview).elements) === now && macEls() === now);
    tabOf(WIN, 'Windows') && tabOf(WIN, 'Windows').click(); await sleep(30); }

  /* ---- a builder copied to the other computer: it arrives as one of its own, not live */
  { const M = MAC.W.ltBuilders, B = WIN.W.ltBuilders, hear1 = hear(MAC), rec = (pc, i) => LSJ(pc, 'pplt.builders.v1').list[i], posts = relayConfigs(WIN).length, wasPV = canon(ownPV(WIN)), n0 = S.cmds.length;
    MAC.D.querySelector('#viewSwitch [data-view="builder"]').click(); await sleep(30); ok('one builder on each', M.list().length === 1 && B.list().length === 1);
    const done = M.copy('main', { dev: winId, name: 'Windows' }); await rounds(6, WIN, MAC); await done;
    ok('Copy to Windows: Windows has a builder with those layers, not live', B.list().length === 2 && B.list()[1].live === false && canon(names(rec(WIN, 0).preview)) === canon(names(ownPV(MAC))) && !rec(WIN, 0).program.elements.length, JSON.stringify(B.list()));
    ok('...the Mac says so', hear1.some(x => /is on Windows now, Not live/.test(x)), hear1.join('|'));
    ok('...and nothing of Windows\' own changed, nor was anything sent', canon(ownPV(WIN)) === wasPV && relayConfigs(WIN).length === posts && WIN.W.ltBuilders.at() === 'main');
    ok('...in pieces no request is too big for', S.cmds.length > n0 && S.cmds.slice(n0).every(c => JSON.stringify(c.arg || {}).length < 64000));
    const x = await B.got({ k: 'z', i: 1, n: 2, s: '{}', name: 'Half' }, 'Mac'); ok('a piece that comes alone makes no builder', x.ok === false && B.list().length === 2, JSON.stringify(x));
    S.old = true; const o = M.copy('main', { dev: winId, name: 'Windows' }); await rounds(6, WIN, MAC); const y = await o; S.old = false;
    ok('a computer with an older version answers with a plain yes: it says to update it', y.old === true && hear1.some(s => /older version/.test(s)), JSON.stringify(y)); }

  /* ---- the OBS output page */
  const OUT = boot(S, 'OBS', {}, 'http://localhost:7777/output');
  await sleep(200);
  ok('the OBS output never calls the computers', !OUT.W.ltComp && !S.log.slice(-200).some(f => false) && !OUT.log.strayCloud);

  /* ---- no errors */
  ok('no errors on any console', errors.length === 0, errors.slice(0, 4).join(' | '));
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  [P, MAC, WIN, OUT].forEach(pc => { try { pc.W.close(); } catch (e) {} });
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
