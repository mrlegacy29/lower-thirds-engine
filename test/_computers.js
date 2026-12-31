// Several consoles in jsdom that share a fake Supabase, which behaves like the lt_ functions in supabase/lt-sync.sql.
// For computers_test.js and builder_copy_test.js. S.off: ids of computers that are switched off. S.ver: {id: the version it says it has}.
const fs = require('fs'), path = require('path');
const { settings, done: setDone } = require('./_settings');
const { JSDOM } = require('jsdom');
const MARK = '  let presets=loadPresets();', html = fs.readFileSync(process.env.LT_HTML || path.join(__dirname, '..', 'lt.html'), 'utf8').replace(MARK, () => '  window.__ev=(c)=>eval(c);\n' + MARK);   // pc.W.__ev('...') reads what the page keeps to itself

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
      if (b.p_status != null && JSON.stringify(b.p_status).length <= 8000) { d.status = copy(b.p_status); if (S.ver && S.ver[b.p_dev]) d.status.v = S.ver[b.p_dev]; }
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
function boot(S, name, seed, url, ver) {
  const st = memStorage(seed); st.setItem('pplt.start.v1', '"builder"');   // two people in Builder: the app opens on Shows by itself
  const log = { posts: [], gets: [] };
  const dom = new JSDOM(html, {
    url: url || 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      Object.defineProperty(w, 'localStorage', { configurable: true, get: () => st });
      Object.defineProperty(w, 'crypto', { configurable: true, value: require('crypto').webcrypto });
      w.LT_CLOUD_CODES = [];
      w.ltDesktop = { appInfo: () => Promise.resolve({ version: ver || (/Mac/.test(name) ? '1.53.1' : '1.52.0') }) };   // main.js: app:info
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

module.exports = { setDone, sleep, errors, waitFor, canon, copy, URL0, KEY, fakeSupabase, boot, cloudSec, field, type, connect, LSJ, ownPV, ownPG, shown, names, tabs, tabOf, remoteOn, takeBtn, takeLabel, key, ctxItem, closeMenus, relayConfigs, note, hear, rounds };
