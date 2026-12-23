// Text size (1.31): how each line's size may change, the list's Bible version, and OBS updates.
//
// Brandon: "the scripture verse and the reference keep going up and down in OBS. Add options
// where we set the reference and the verse: text up or down, up, down, or no scaling, so if I
// put it at a size it doesn't keep changing unless I chose that. And the list still shows only
// the verse, not the version." The OBS page was still the one from before 1.29 (it waits for a
// quiet moment to reload, and the verse list kept it busy), so neither 1.29 fix had reached OBS.
//
//   1. the model: fitModeOf / setFitMode / fitAny, the old on/off switch kept in step;
//   2. the renderer, on Brandon's plate (jsdom with a simple text layout, as in steady_fit_test):
//      No scaling, Down only, Up only, Up or down, each line on its own, the largest size;
//   3. the inspector: a Text size group (Reference size, Verse size, Same size for every verse,
//      Smallest, Largest) and a Size changes row in each line's own style group, kept in step;
//   4. the list: a line saved without its version (an older OBS page) gets it, not a duplicate;
//   5. OBS on an older page: the relay counts it (/status), POST /reload-outputs reloads it,
//      the output page names its build and reloads when told, the console says so.
const http = require('http');
const path = require('path');
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const { settings } = require('./_settings');
const relay = require('../relay');
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (n, c) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n); c ? pass++ : fail++; };
const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await sleep(25); } return !!f(); };
const errors = [];

/* ---- a simple text layout for jsdom (steady_fit_test's): a line holds innerWidth / (size x 0.5)
   letters, a node is lines x size x line height tall, stacked from the top, middle or bottom */
function layoutModel(w) {
  const P = w.HTMLElement.prototype;
  const box = (c) => { const e = c.closest('.lt-el'); return { W: parseFloat(e && e.style.width) || 0, H: parseFloat(e && e.style.height) || 0 }; };
  const pad = (c) => ({ t: parseFloat(c.style.paddingTop) || 0, b: parseFloat(c.style.paddingBottom) || 0, l: parseFloat(c.style.paddingLeft) || 0, r: parseFloat(c.style.paddingRight) || 0 });
  const shown = (n) => n.style.display !== 'none' && (n.textContent || '').length > 0;
  const textNodes = (c) => [...c.children].filter(n => /px$/.test(n.style.fontSize || '') && shown(n));
  function stack(c) {
    const { W, H } = box(c), p = pad(c), inner = Math.max(1, W - p.l - p.r);
    const parts = textNodes(c).map(n => { const fs = parseFloat(n.style.fontSize), lh = parseFloat(n.style.lineHeight) || 1.2;
      const per = Math.max(1, Math.floor(inner / (fs * 0.5))); const lines = Math.max(1, Math.ceil(n.textContent.length / per));
      return { n, h: lines * fs * lh }; });
    const T = parts.reduce((a, x) => a + x.h, 0);
    const va = c.classList.contains('va-bottom') ? 'bottom' : c.classList.contains('va-top') ? 'top' : 'center';
    let y = va === 'top' ? p.t : va === 'bottom' ? H - p.b - T : p.t + (H - p.t - p.b - T) / 2;
    const at = new Map(); parts.forEach(x => { at.set(x.n, { top: y, h: x.h }); y += x.h; });
    return { W, H, p, T, va, at };
  }
  const def = (k, fn) => { const d = Object.getOwnPropertyDescriptor(P, k) || Object.getOwnPropertyDescriptor(w.Element.prototype, k); Object.defineProperty(P, k, { configurable: true, get() { return this.classList && this.classList.contains('lt-content') && this.closest('#pv-scaler') ? fn(this) : (d && d.get ? d.get.call(this) : 0); } }); };
  def('clientWidth', (c) => box(c).W);
  def('clientHeight', (c) => box(c).H);
  def('offsetHeight', (c) => box(c).H);
  def('scrollWidth', (c) => box(c).W);
  def('scrollHeight', (c) => { const s = stack(c); return s.va === 'top' ? Math.max(s.H, s.p.t + s.T + s.p.b) : s.va === 'center' ? Math.max(s.H, s.H / 2 + s.T / 2 + s.p.b / 2) : s.H; });
  const gbr = w.Element.prototype.getBoundingClientRect;
  w.Element.prototype.getBoundingClientRect = function () {
    if (this.classList && this.classList.contains('lt-content') && this.closest('#pv-scaler')) { const { W, H } = box(this); return { top: 0, left: 0, bottom: H, right: W, width: W, height: H }; }
    const c = this.parentElement; if (c && c.classList.contains('lt-content') && c.closest('#pv-scaler')) { const s = stack(c), a = s.at.get(this);
      if (a) return { top: a.top, bottom: a.top + a.h, height: a.h, left: s.p.l, right: s.W - s.p.r, width: s.W - s.p.l - s.p.r }; return { top: 0, bottom: 0, height: 0, left: 0, right: 0, width: 0 }; }
    return gbr.call(this);
  };
}
function prep(w) {
  w.LT_PP_HOME = null; w.LT_SIGNIN = false;
  w.ResizeObserver = class { observe() {} };
  w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
  w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = () => {};
  w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
  w.Element.prototype.scrollIntoView = function () {};
  w.fetch = () => Promise.resolve({ ok: false, status: 404, headers: { get: () => null }, json: () => Promise.resolve({}) });
  w.console.error = (...a) => errors.push(a.join(' ')); w.onerror = (m) => errors.push(String(m));
}

const V = {
  short: ['John 3:7', 'Marvel not that I said unto thee, \u2018Ye must be born again.\u2019'],
  typical: ['John 3:3', 'Jesus answered and said unto him, "Verily, verily I say unto thee, unless a man be born again, he cannot see the Kingdom of God."'],
  long: ['John 3:2', 'The same came to Jesus by night and said unto Him, "Rabbi, we know that thou art a teacher come from God; for no man can do these miracles that thou doest, unless God be with him."'],
};
// Brandon's plate (the look the Scripture wears while the frame is up): verse 40px, reference 45px
const WORN = { box: { padX: 94, padY: 80, valign: 'top', align: 'center', style: 'solid' }, ref: { size: 45, word: 5, lh: 1.18 }, body: { size: 40, word: 2, space: 6, lh: 1.2, maxLines: 0 } };

let baseCfg = null;
async function sizeOf(fit, verse) {
  if (!baseCfg) {
    const make = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { prep(w); } });
    await sleep(150);
    baseCfg = JSON.parse(make.window.localStorage.getItem('pplt.preview.v2'));
    make.window.close();
  }
  const c = JSON.parse(JSON.stringify(baseCfg));
  c.elements.forEach(e => { e.on = false; });
  const s = c.elements.find(e => e.type === 'scripture'); s.on = true;
  s.layout = { x: 216, y: 812, w: 1488, h: 268 };
  Object.assign(s.box, WORN.box);
  s.style.ref = Object.assign({}, s.style.ref, WORN.ref); s.style.body = Object.assign({}, s.style.body, WORN.body);
  s.fit = fit;
  s.source = { kind: 'manual' }; s.content = { ref: verse[0], translation: 'KJ21', body: verse[1] };
  const seed = JSON.stringify(c);
  const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) { w.localStorage.setItem('pplt.preview.v2', seed); prep(w); layoutModel(w); } });
  await sleep(350);
  const el = [...dom.window.document.querySelectorAll('#pv-scaler .lt-el')].find(e => e.querySelector('.r-body') && /\S/.test(e.querySelector('.r-body').textContent));
  const body = el && el.querySelector('.r-body'), ref = el && el.querySelector('.r-ref'), ct = el && el.querySelector('.lt-content');
  const r = { body: body ? parseFloat(body.style.fontSize) : 0, ref: ref ? parseFloat(ref.style.fontSize) : 0 };
  if (ct) { const top = ct.getBoundingClientRect().top + (parseFloat(ct.style.paddingTop) || 0); r.inside = [body, ref].every(n => n.style.display === 'none' || n.getBoundingClientRect().top >= top - 1) && ct.scrollHeight <= ct.clientHeight + 1; }
  dom.window.close();
  return r;
}
async function sizes(fit) { const o = {}; for (const k in V) o[k] = await sizeOf(fit, V[k]); return o; }

function req(port, method, p, { headers = {}, body } = {}) {
  return new Promise((res, rej) => {
    const h = Object.assign({}, headers); if (body != null) h['Content-Type'] = 'application/json';
    const r = http.request({ host: '127.0.0.1', port, path: p, method, headers: h }, (x) => {
      let b = ''; x.on('data', d => b += d); x.on('end', () => res({ status: x.statusCode, body: b })); });
    r.on('error', rej); r.end(body == null ? undefined : body);
  });
}
// an SSE subscriber that keeps every event it gets
function subscribe(port, q) {
  return new Promise((res, rej) => {
    const got = [];
    const r = http.get({ host: '127.0.0.1', port, path: '/events' + q }, (x) => {
      let buf = '';
      x.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n\n')) >= 0) { const blk = buf.slice(0, i); buf = buf.slice(i + 2);
        const m = /^data: (.*)$/m.exec(blk); if (m) { try { got.push(JSON.parse(m[1])); } catch (e) {} } } });
      res({ got, close: () => r.destroy() });
    });
    r.on('error', rej);
  });
}

(async () => {
  /* ================= 1. the model ================= */
  {
    const d0 = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { prep(w); } });
    const W = d0.window; await sleep(200);
    ok('model: the four ways, in the words asked for', JSON.stringify(W.eval('FIT_MODES').map(m => m[1])) === JSON.stringify(['Up or down', 'Up only', 'Down only', 'No scaling']));
    const sc = W.createElement('scripture');
    ok('model: a new scripture shrinks to fit (both lines Down only), as before', W.fitModeOf(sc, 'ref') === 'down' && W.fitModeOf(sc, 'body') === 'down' && W.fitAny(sc));
    const old = W.createElement('scripture'); delete old.fit;
    ok('model: an older saved layer (no fit) keeps its size: No scaling', W.fitModeOf(old, 'body') === 'none' && !W.fitAny(old));
    W.setFitMode(sc, 'ref', 'none');
    ok('model: the reference alone set to No scaling; the verse still Down only', W.fitModeOf(sc, 'ref') === 'none' && W.fitModeOf(sc, 'body') === 'down' && sc.fit.on === true);
    W.setFitMode(sc, 'body', 'none');
    ok('model: both at No scaling: the old switch reads off (older copies of the app agree)', sc.fit.on === false && !W.fitAny(sc));
    W.setFitMode(sc, 'body', 'up');
    ok('model: Up only turns it back on', sc.fit.on === true && W.fitModeOf(sc, 'body') === 'up');
    W.setFitMode(sc, 'body', 'sideways');
    ok('model: a way it doesn\'t know is ignored', W.fitModeOf(sc, 'body') === 'up');
    const tx = W.createElement('text'); W.setFitMode(tx, null, 'both');
    ok('model: a one-line layer (Text) has one way for the whole layer', W.fitModeOf(tx, null) === 'both' && tx.fit.mode === 'both' && W.fitKeys(tx)[0] === null);
    const nm = W.createElement('name'); W.setFitMode(nm, 'title', 'none');
    ok('model: a name\'s title and name each have their own', W.fitModeOf(nm, 'title') === 'none' && W.fitModeOf(nm, 'name') === 'down');
    const san = W.sanitizeElement(JSON.parse(JSON.stringify(sc)));
    ok('model: the choice survives a look passing through sanitizeElement', san && san.fit && san.fit.parts && san.fit.parts.body === 'up' && san.fit.parts.ref === 'none');
    const junk = W.createElement('scripture');
    junk.fit = { on: true, min: 5, max: 9999, steady: false, mode: 'sideways', parts: { ref: 'none', body: 'wobble', evil: 'up' } };
    const sj = W.sanitizeElement(JSON.parse(JSON.stringify(junk)));
    ok('model: a saved look keeps "Same size for every verse" off', sj.fit.steady === false);
    ok('model: values it doesn\'t know are dropped, sizes kept in range', sj.fit.mode === undefined && sj.fit.parts.ref === 'none' && sj.fit.parts.body === undefined && sj.fit.parts.evil === undefined && sj.fit.max === 300 && sj.fit.min === 30);
    const pre = W.sanitizeElement({ type: 'scripture', fit: { on: true, min: 60 } });
    ok('model: a look from before Text size still shrinks only', W.fitModeOf(pre, 'body') === 'down' && W.fitModeOf(pre, 'ref') === 'down' && pre.fit.min === 60);
    W.close();
  }

  /* ================= 2. the renderer, on Brandon's plate ================= */
  const none = await sizes({ on: false, min: 55, parts: { ref: 'none', body: 'none' } });
  const down = await sizes({ on: true, min: 55, steady: false, parts: { ref: 'down', body: 'down' } });
  const up = await sizes({ on: true, min: 55, steady: false, parts: { ref: 'down', body: 'up' } });
  const both = await sizes({ on: true, min: 55, steady: false, parts: { ref: 'both', body: 'both' } });
  const bothSame = await sizes({ on: true, min: 55, parts: { ref: 'both', body: 'both' } });
  const refFixed = await sizes({ on: true, min: 55, parts: { ref: 'none', body: 'down' } });
  const capped = await sizes({ on: true, min: 55, max: 110, steady: false, parts: { ref: 'none', body: 'up' } });
  const fmt = (o) => Object.keys(V).map(k => k + ' ' + o[k].ref.toFixed(1) + '/' + o[k].body.toFixed(1)).join('  ');
  console.log('ref/verse px  none     :', fmt(none));
  console.log('ref/verse px  down     :', fmt(down));
  console.log('ref/verse px  up       :', fmt(up));
  console.log('ref/verse px  both     :', fmt(both));
  console.log('ref/verse px  both+same:', fmt(bothSame));
  console.log('ref/verse px  ref fixed:', fmt(refFixed));
  console.log('ref/verse px  up, 110% :', fmt(capped));
  ok('No scaling: every verse at exactly the size set (40px), the reference at 45px',
    Object.keys(V).every(k => none[k].body === 40 && none[k].ref === 45));
  ok('Down only: a short verse keeps the size set; a long one gets smaller', down.short.body === 40 && down.long.body < 40);
  ok('Down only: never bigger than the size set', Object.keys(V).every(k => down[k].body <= 40));
  ok('Up only: a short verse grows past the size set', up.short.body > 40);
  ok('Up only: never smaller than the size set, even for a long verse', Object.keys(V).every(k => up[k].body >= 40));
  ok('Up or down: a short verse grows, a long one shrinks', both.short.body > 40 && both.long.body < 40);
  ok('Up or down: each verse fits the plate', Object.keys(V).every(k => both[k].inside));
  ok('Up or down + Same size for every verse: one size for the short and the typical verse', bothSame.short.body === bothSame.typical.body && bothSame.short.ref === bothSame.typical.ref);
  ok('Reference No scaling, verse Down only: the reference never changes', Object.keys(V).every(k => refFixed[k].ref === 45));
  ok('...while the verse still fits the plate', Object.keys(V).every(k => refFixed[k].inside) && refFixed.long.body < 40);
  ok('Largest it may get (110%): a short verse grows no further than 44px', capped.short.body > 40 && capped.short.body <= 44);
  ok('...and a line at No scaling beside it stays put', Object.keys(V).every(k => capped[k].ref === 45));

  /* ================= 3. the inspector ================= */
  {
    const make = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { prep(w); } });
    await sleep(200);
    const base = make.window.defaultConfig();
    const sc = make.window.createElement('scripture'); sc.name = 'Verse'; sc.source.kind = 'manual'; sc.layout = { x: 120, y: 700, w: 1100, h: 300 };
    base.elements = [sc];
    make.window.close();
    const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
      beforeParse(w) { w.localStorage.setItem('pplt.preview.v2', JSON.stringify(base)); prep(w); } });
    const W = dom.window, D = W.document;
    await sleep(700);
    const PV = () => JSON.parse(W.localStorage.getItem('pplt.preview.v2')).elements[0];
    const grps = () => [...D.querySelectorAll('.grp')];
    const grp = (t) => grps().find(g => { const h = g.querySelector(':scope > .gh'); return h && h.textContent === t; });
    const row = (g, label) => { const l = [...g.querySelectorAll('label.fld')].find(x => x.textContent === label); return l && l.parentElement.querySelector('select'); };
    const pickSel = (s, v) => { s.value = v; s.dispatchEvent(new W.Event('change', { bubbles: true })); };
    const ts = grp('Text size');
    ok('inspector: a Text size group in place of Fit long text', !!ts && !grp('Fit long text'));
    ok('inspector: ...in the Content and Style tabs', ts && /content/.test(ts.getAttribute('data-cat')) && /style/.test(ts.getAttribute('data-cat')));
    const rs = ts && row(ts, 'Reference size'), vs = ts && row(ts, 'Verse size');
    ok('inspector: Reference size and Verse size, each with the four ways', !!rs && !!vs && [...rs.options].map(o => o.textContent).join('|') === 'Up or down|Up only|Down only|No scaling');
    ok('inspector: each choice explains itself on hover', !!rs && /never bigger/i.test([...rs.options].find(o => o.value === 'down').title));
    const own = (t) => { const g = [...D.querySelectorAll('.tgrp')].find(x => x.querySelector('.gh') && x.querySelector('.gh').textContent === t); return g && row(g, 'Size changes'); };
    ok('inspector: the Reference style and Verse body style groups each have Size changes, by the Size', !!own('Reference style') && !!own('Verse body style'));
    pickSel(own('Reference style'), 'none'); await sleep(80);
    ok('inspector: No scaling for the reference, from its own style group', PV().fit.parts.ref === 'none');
    ok('...and the Text size group shows it at once', row(grp('Text size'), 'Reference size').value === 'none');
    pickSel(row(grp('Text size'), 'Verse size'), 'up'); await sleep(80);
    ok('inspector: Up only for the verse, from the Text size group', PV().fit.parts.body === 'up' && own('Verse body style').value === 'up');
    const shownRow = (label) => { const g = grp('Text size'); const r = [...g.querySelectorAll('.rng,.row,div')].find(x => x.querySelector && x.querySelector('label.fld') && x.querySelector('label.fld').textContent.indexOf(label) === 0 && x.parentElement === g); return r && r.style.display !== 'none'; };
    ok('inspector: Largest it may get shows for Up only; Smallest hides (nothing can shrink)', shownRow('Largest it may get') && !shownRow('Smallest it may get'));
    pickSel(row(grp('Text size'), 'Verse size'), 'down'); await sleep(80);
    ok('inspector: Down only: Smallest shows, Largest hides', shownRow('Smallest it may get') && !shownRow('Largest it may get'));
    const same = [...grp('Text size').querySelectorAll('label.sw')].find(x => /Same size for every verse/.test(x.textContent));
    ok('inspector: Same size for every verse is there while the verse may change', !!same && same.style.display !== 'none');
    pickSel(row(grp('Text size'), 'Verse size'), 'none'); await sleep(80);
    ok('...and hides at No scaling (nothing to keep the same)', same.style.display === 'none' && PV().fit.on === false);
    ok('inspector: Program untouched by any of it (Preview only, until Take)', !/"parts"/.test(W.localStorage.getItem('pplt.program.v2') || ''));
    W.close();
  }

  /* ================= 4. the list: an old line gets its version ================= */
  {
    const S = { text: '' };
    const deck = { id: { uuid: 'bible' }, groups: [{ name: 'Bible', slides: [{ label: '' }, { label: '' }] }] };
    const pp = (p) => p === '/v1/status/slide' ? { current: { text: S.text }, next: { text: '' } }
      : p === '/v1/status/layers' ? { slide: !!S.text, media: false, video_input: false, announcements: false, props: false, messages: false, audio: false }
      : p === '/v1/presentation/active' ? { presentation: deck } : p === '/v1/presentation/slide_index' ? { presentation_index: { index: 1, presentation_id: { uuid: 'bible' } } } : undefined;
    const mk = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { prep(w); } });
    await sleep(150);
    const C = (t) => JSON.parse(JSON.stringify(mk.window.createElement(t)));
    const sc = C('scripture'); sc.id = 'sc1'; const hist = C('history'); hist.id = 'h1';
    mk.window.close();
    const cfg = { conn: { host: '127.0.0.1', port: 1025, pollMs: 40 }, elements: [hist, sc] };
    // what an OBS page from before 1.29 saved: references only
    const saved = { t: Date.now(), list: ['John 3:6', 'John 3:7'] };
    const out = new JSDOM(html, { url: 'http://localhost:7777/output', runScripts: 'dangerously', pretendToBeVisual: true,
      beforeParse(w) {
        w.localStorage.setItem('pplt.program.v2', JSON.stringify(cfg));
        w.localStorage.setItem('pplt.output.history.v1', JSON.stringify(saved));
        prep(w);
        const J = (o, st) => Promise.resolve({ ok: (st || 200) < 300, status: st || 200, headers: { get: () => null }, json: () => Promise.resolve(o), text: () => Promise.resolve(JSON.stringify(o)) });
        w.fetch = (u) => { const m = /\/pp\?target=([^&]+)/.exec(String(u));
          if (m) { const t = decodeURIComponent(m[1]), q = /^https?:\/\/[^/]+(\/.*)$/.exec(t); const r = pp(q ? q[1] : t); return r === undefined ? J({}, 404) : J(r); }
          return J({}); };
      } });
    const chips = () => [...out.window.document.querySelectorAll('#out-scaler .h-chip .tx')].map(t => t.textContent.replace(/\s+/g, ' ').trim());
    await sleep(400);
    ok('list: the lines an older OBS page saved come back (no version: it never recorded one)', chips().includes('John 3:6') && chips().includes('John 3:7'));
    S.text = 'John 3:7 (KJ21)\r7Marvel not that I said unto thee, Ye must be born again.';
    await until(() => chips().includes('John 3:7 KJ21'), 2000);
    const c1 = chips();
    ok('list: the same verse live again, with its version: the line gets "KJ21"', c1.includes('John 3:7 KJ21'));
    ok('...and the verse is not listed twice', c1.filter(x => /^John 3:7\b/.test(x)).length === 1);
    S.text = 'John 3:8 (KJ21)\r8The wind bloweth where it listeth.'; await until(() => chips().includes('John 3:8 KJ21'), 2000);
    ok('list: the next verse comes in with its version', chips().includes('John 3:8 KJ21'));
    S.text = 'John 3:8 (NIV)\r8The wind blows wherever it pleases.'; await until(() => chips().includes('John 3:8 NIV'), 2000);
    ok('list: the same verse in another version is its own line', chips().includes('John 3:8 NIV') && chips().includes('John 3:8 KJ21'));
    const kept = JSON.parse(out.window.localStorage.getItem('pplt.output.history.v1')).list;
    ok('list: the filled-in version is saved for a reload too', JSON.stringify(kept).includes('{"r":"John 3:7","t":"KJ21"}'));
    out.window.close();
  }

  /* ================= 5. OBS on an older page ================= */
  {
    const PORT = 7931;
    const server = relay.createServer(path.join(__dirname, '..', 'lt.html'), { staleMs: 300 });
    await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
    const st = async () => JSON.parse((await req(PORT, 'GET', '/status')).body);
    const P = (b, headers) => req(PORT, 'POST', '/presence', { body: JSON.stringify(b), headers });
    const cur = (await st()).build;
    ok('relay: /status names the build it serves', /^[0-9a-f]{16}$/.test(cur || ''));
    const fresh = await subscribe(PORT, '?role=output&via=obs&sid=freshObs1');
    const stale = await subscribe(PORT, '?role=output&via=obs&sid=staleObs1');
    const older = await subscribe(PORT, '?role=output&via=obs&sid=olderObs1');   // a page from before 1.31: says nothing
    await sleep(50);
    let r = await P({ sid: 'freshObs1', build: cur });
    ok('relay: an output page can name its build', r.status === 200 && JSON.parse(r.body).found === 1);
    await P({ sid: 'staleObs1', build: 'aaaaaaaaaaaaaaaa' });
    let s = await st();
    ok('relay: a page on another build counts as old at once (obsOld 1)', s.kinds.obsOld === 1 && s.kinds.old === 1);
    ok('relay: one that hasn\'t said yet isn\'t called old straight away', s.kinds.obsUnreported === 0);
    await sleep(400); s = await st();
    ok('relay: ...but after a while with no word it counts as an unreported older page', s.kinds.obsUnreported === 1 && s.kinds.unreported === 1);
    r = await P({ sid: 'freshObs1', build: 'not-hex!' });
    ok('relay: a malformed build is refused', r.status === 400);
    r = await P({ sid: 'staleObs1', build: 'bbbbbbbbbbbbbbbb' }, { 'Sec-Fetch-Site': 'cross-site' });
    ok('relay: a cross-site page cannot report a build', r.status === 403);
    r = await P({ sid: 'freshObs1', live: true, build: cur });
    ok('relay: live and build together still work', r.status === 200 && (await st()).kinds.obsLive === 1);
    r = await req(PORT, 'POST', '/reload-outputs', { body: '{}', headers: { 'Sec-Fetch-Site': 'cross-site' } });
    ok('relay: Update OBS now is same-site only', r.status === 403);
    r = await req(PORT, 'POST', '/reload-outputs', { body: '{}' });
    await sleep(80);
    ok('relay: Update OBS now tells the page on the old build to reload', r.status === 200 && JSON.parse(r.body).sent === 1 && stale.got.some(e => e.type === 'reload' && e.build === cur));
    ok('...and leaves the up-to-date page and the silent older page alone', !fresh.got.some(e => e.type === 'reload') && !older.got.some(e => e.type === 'reload'));
    [fresh, stale, older].forEach(x => x.close());
    server.close();
  }
  {
    // the output page names its build after each hello, and reloads when told to
    const sse = [], posts = [], reloads = [];
    const vc = new VirtualConsole();
    vc.on('jsdomError', (x) => { if (/navigation/i.test(String(x && x.message))) reloads.push(Date.now()); });
    const d = new JSDOM(html, { url: 'http://localhost:7777/output', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
      beforeParse(w) {
        w.ResizeObserver = class { observe() {} };
        w.EventSource = class { constructor(u) { this.url = String(u); sse.push(this); setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
        w.requestAnimationFrame = (c) => setTimeout(c, 0);
        w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
        w.obsstudio = { pluginVersion: '2.24.0' };
        w.fetch = (u, o) => { if (/\/presence/.test(String(u))) posts.push(JSON.parse(o.body)); return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) }); };
      } });
    await until(() => sse.length > 0, 2000); await sleep(30);
    const send = (o) => sse[sse.length - 1].onmessage({ data: JSON.stringify(o) });
    send({ type: 'hello', build: 'aaaaaaaaaaaaaaaa' }); await sleep(30);
    ok('output: names its build to the relay after the hello', posts.some(p => p.build === 'aaaaaaaaaaaaaaaa' && /^[a-z0-9]{10}$/.test(p.sid)));
    send({ type: 'hello', build: 'bbbbbbbbbbbbbbbb' }); await sleep(30);
    ok('output: after an update (a new hello) it still names the build it CAME from', posts.filter(p => p.build).length === 2 && posts.filter(p => p.build).every(p => p.build === 'aaaaaaaaaaaaaaaa'));
    send({ type: 'reload', build: 'aaaaaaaaaaaaaaaa' }); await sleep(50);
    ok('output: a reload for the build it already is does nothing', reloads.length === 0);
    send({ type: 'reload', build: 'bbbbbbbbbbbbbbbb' }); await sleep(50);
    ok('output: Update OBS now reloads it at once', reloads.length === 1);
    d.window.close();
  }
  {
    // the console: what it says, and the button
    let stat = { ok: true, clients: 1, hasProgram: true, kinds: { obs: 1, sdi: 0, browser: 0, other: 0, obsLive: 0, obsOff: 0, obsOld: 0, obsUnreported: 0 } };
    const posted = [];
    const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
      beforeParse(w) { prep(w);
        w.fetch = (u, o) => { const s = String(u);
          if (/\/status/.test(s)) return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(stat) });
          if (/\/reload-outputs/.test(s)) { posted.push(o && o.method); return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ ok: true, sent: 1 }) }); }
          return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) }); }; } });
    const W = dom.window, D = W.document, $ = (id) => D.getElementById(id);
    const pill = () => $('relayTxt').textContent, bar = () => $('obsAlert'), card = () => $('obsStat');
    const shown = (n) => { for (let x = n; x && x !== D.body; x = x.parentElement) if (W.getComputedStyle(x).display === 'none') return false; return !!n; };
    await until(() => pill() === 'OBS: connected', 4000);
    ok('console: OBS up to date: connected, no alert', pill() === 'OBS: connected' && !shown(bar()));
    stat = Object.assign({}, stat, { kinds: Object.assign({}, stat.kinds, { obsUnreported: 1 }) });
    await until(() => pill() === 'OBS: older version', 4000);
    ok('console: OBS on a page from before 1.31: the pill says "OBS: older version"', pill() === 'OBS: older version');
    ok('...the alert bar says to Refresh the Browser source in OBS, once', shown(bar()) && /older version/.test(bar().textContent) && /right-click the Browser source and choose Refresh/.test(bar().textContent) && /only need to do this once/.test(bar().textContent));
    ok('...with no Update OBS now button (that page can\'t be told)', ![...bar().querySelectorAll('button')].some(b => b.textContent === 'Update OBS now'));
    settings(W, 'obs');
    ok('...and the OBS card says it too', /older version/.test(card().textContent) && /Refresh/.test(card().textContent));
    stat = Object.assign({}, stat, { kinds: Object.assign({}, stat.kinds, { obsUnreported: 0, obsOld: 1 }) });
    await until(() => [...bar().querySelectorAll('button')].some(b => b.textContent === 'Update OBS now'), 4000);
    const btn = [...bar().querySelectorAll('button')].find(b => b.textContent === 'Update OBS now');
    ok('console: OBS on the build before an update: the alert offers Update OBS now', !!btn && /updates itself/.test(bar().textContent));
    ok('...and so does the OBS card', !!card().querySelector('.os-update'));
    btn.click(); await sleep(60);
    ok('console: Update OBS now asks the relay to reload it', posted.length === 1 && posted[0] === 'POST' && btn.textContent === 'Sent \u2713');
    stat = Object.assign({}, stat, { kinds: Object.assign({}, stat.kinds, { obsOld: 0 }) });
    await until(() => pill() === 'OBS: connected', 4000);
    ok('console: once OBS has reloaded, it reads connected again and the alert goes', pill() === 'OBS: connected' && !shown(bar()));
    W.close();
  }

  const errs = errors.filter(e => !/Not implemented/.test(e));
  ok('no script errors', errs.length === 0);
  if (errs.length) console.log(errs.slice(0, 5).join('\n'));
  console.log(`\nTEXT-SIZE RESULT  pass=${pass}  fail=${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
