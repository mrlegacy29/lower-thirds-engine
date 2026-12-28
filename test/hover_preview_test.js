// Preview while choosing, and Preview following ProPresenter.
//
//  - HOVER PREVIEW: pointing at a choice in a list (a layer's Look list, the inspector's box
//    Style, a right-click menu choice) shows it on Preview straight away; moving off it or
//    closing the list puts Preview back. Nothing is saved, no undo step, nothing reaches
//    Program, until the choice is clicked (which works as picking from the plain list did).
//  - PREVIEW FOLLOWS PROPRESENTER: with a ProPresenter address the Preview feed is live from
//    the start; a layer shows the live slide's words when that slide is one it fires on (its
//    group or label, a verse for a scripture), and its own example words otherwise, so the
//    operator never edits a blank.
//  - ACCENT ON BOTH SIDES: a box's accent bar can sit left, right or on both sides.
const http = require('http');
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const relay = require('../relay');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8');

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

function boot(port, opts) {
  opts = opts || {};
  const dom = new JSDOM(html, {
    url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      for (const k in (opts.seed || {})) w.localStorage.setItem(k, opts.seed[k]);
      w.LT_PP_HOME = null; w.ltToday = '12-20';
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
        json: () => Promise.resolve(o), text: () => Promise.resolve(JSON.stringify(o)) });
      w.fetch = (u) => {
        const s = String(u);
        const pp = /\/pp\?target=([^&]+)/.exec(s);
        if (pp) {
          if (!opts.pp) return Promise.reject(new Error('offline'));
          const t = decodeURIComponent(pp[1]), m = /^https?:\/\/[^/]+(\/.*)$/.exec(t);
          const r = opts.pp(m ? m[1] : t);
          return r === undefined ? J({ error: 'not found' }, 404) : J(r);
        }
        const m = /^http:\/\/localhost:7777(\/(?:packs|looks\/|overlays\/).*)$/.exec(s);
        if (!m || !port) return J({});
        return get(port, m[1]).then(r => ({ ok: r.status >= 200 && r.status < 300, status: r.status,
          json: () => Promise.resolve(JSON.parse(r.body)), text: () => Promise.resolve(r.body) }));
      };
      w.console.error = (...a) => errors.push(a.join(' ')); w.onerror = (m) => errors.push(String(m));
    }
  });
  return { W: dom.window, D: dom.window.document };
}
const click = (W, n) => n && n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true }));
const mouse = (W, n, type, o) => n && n.dispatchEvent(new W.MouseEvent(type, Object.assign({ bubbles: true, cancelable: true, button: 0 }, o || {})));
const key = (W, n, k, o) => n.dispatchEvent(new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o || {})));
const lsRaw = (W, k) => W.localStorage.getItem(k);
const pv = (W) => JSON.parse(lsRaw(W, 'pplt.preview.v2'));
async function until(fn, ms) { const t = Date.now(); while (Date.now() - t < (ms || 3000)) { try { if (fn()) return true; } catch (e) {} await sleep(20); } return false; }

(async () => {
  const srv = relay.createServer(path.join(ROOT, 'lt.html'));
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;

  /* ============================== hover preview ============================== */
  {
    const { W, D } = boot(port);
    await until(() => D.querySelector('.elrow'), 4000);
    await sleep(600);
    const sc = pv(W).elements.find(e => e.type === 'scripture');
    const idx = () => pv(W).elements.findIndex(e => e.id === sc.id);
    const root = () => [...D.querySelectorAll('#pv-scaler .lt-el')][idx()];
    const scRow = () => [...D.querySelectorAll('.elrow')].find(r => r.querySelector('.ty') && r.querySelector('.ty').textContent === 'scripture');
    const lsel = () => scRow().querySelector('.lopts select.lsel');
    const santa = JSON.parse(fs.readFileSync(path.join(ROOT, 'looks/christmas/frame-santa.json'), 'utf8')).config.elements.find(e => e.type === 'scripture');
    const left0 = root().style.left, saved0 = lsRaw(W, 'pplt.preview.v2'), prog0 = lsRaw(W, 'pplt.program.v2');
    const undo0 = D.getElementById('btnUndo') && D.getElementById('btnUndo').disabled;

    ok('the layer\'s Look list is a hover-preview list', lsel().classList.contains('hpick'));
    mouse(W, lsel(), 'mousedown');
    const menu = () => D.querySelector('.hp-menu');
    ok('pressing it opens the preview list in place of the plain one', !!menu());
    const items = () => [...menu().querySelectorAll('.hp-it')];
    // a long list: every choice is in it, and its folder groups are folders that open in place
    { const has = new Set(items().map(b => b._v).concat([...menu().querySelectorAll('.hp-dot')].map(d => d._o.value))), opts = [...lsel().querySelectorAll('option')].map(o => o.value), lost = opts.filter(v => !has.has(v));
      ok('...with every choice of the list: a design on one line, its colors as dots on it', !lost.length && items().length < opts.length, items().length + ' / ' + opts.length + ' lost: ' + lost.slice(0, 5)); }
    const folders = () => [...menu().querySelectorAll('.hp-fold')];
    ok('...its pack looks in a folder (Classic and Refined inside), closed until opened', folders().some(f => /Christmas looks/.test(f.textContent)) &&
       folders().some(f => /Classic/.test(f.textContent)) && folders().some(f => /Refined/.test(f.textContent)) &&
       folders().every(f => f.getAttribute('aria-expanded') === 'false'), folders().map(f => f.textContent).join(' | '));
    const it = items().find(b => b._v === 'pl:christmas:frame-santa.json');
    ok('...including the pack looks', !!it);
    mouse(W, it, 'mouseenter');
    await until(() => root().style.left === santa.layout.x + 'px', 3000);
    ok('hovering a look shows the layer wearing it on Preview', root().style.left === santa.layout.x + 'px', root().style.left);
    ok('...with a tag on the Preview monitor', D.getElementById('pvMon').classList.contains('pvtrying') && !!D.querySelector('#pvMon .pvtry-tag'));
    ok('...and nothing saved, no undo step, Program untouched', lsRaw(W, 'pplt.preview.v2') === saved0 && lsRaw(W, 'pplt.program.v2') === prog0 &&
       (D.getElementById('btnUndo') ? D.getElementById('btnUndo').disabled === undo0 : true));
    mouse(W, menu(), 'mouseleave');
    await sleep(40);
    ok('moving off the list puts Preview back', root().style.left === left0 && !D.getElementById('pvMon').classList.contains('pvtrying'), root().style.left);
    mouse(W, it, 'mouseenter'); await sleep(150);
    key(W, D.body, 'Escape'); await sleep(40);
    ok('Escape closes the list and puts Preview back', !menu() && root().style.left === left0 && lsRaw(W, 'pplt.preview.v2') === saved0);

    // the arrow keys preview too, Enter picks
    lsel().focus(); key(W, lsel(), 'Enter'); await sleep(20);
    ok('Enter on the list opens it from the keyboard', !!menu());
    key(W, D.body, 'ArrowDown'); await sleep(20);
    ok('...the arrow keys move through it (choices and folders)', !!menu().querySelector('.hp-it.hot,.hp-fold.hot'));
    key(W, D.body, 'Escape'); await sleep(20);

    // a click picks it, as the plain list did
    mouse(W, lsel(), 'mousedown');
    const it2 = items().find(b => b._v === 'pl:christmas:frame-santa.json');
    mouse(W, it2, 'mouseenter'); await sleep(120);
    click(W, it2);
    await until(() => pv(W).elements.find(e => e.id === sc.id).layout.x === santa.layout.x, 3000);
    ok('clicking it uses the look (saved, as picking from the list did)', !menu() && pv(W).elements.find(e => e.id === sc.id).layout.x === santa.layout.x &&
       /Santa/.test(pv(W).elements.find(e => e.id === sc.id).lookFrom || ''));
    ok('...and Preview shows the real thing, no tag', !D.getElementById('pvMon').classList.contains('pvtrying') && root().style.left === santa.layout.x + 'px');

    W.close();
  }

  /* ============== box Style + accent on both sides (a fresh console: no picture plate) ============== */
  {
    const { W, D } = boot(port);
    await until(() => D.querySelector('.elrow'), 4000);
    await sleep(600);
    const sc = pv(W).elements.find(e => e.type === 'scripture');
    const idx = () => pv(W).elements.findIndex(e => e.id === sc.id);
    const root = () => [...D.querySelectorAll('#pv-scaler .lt-el')][idx()];
    const scRow = () => [...D.querySelectorAll('.elrow')].find(r => r.querySelector('.ty') && r.querySelector('.ty').textContent === 'scripture');
    const menu = () => D.querySelector('.hp-menu');
    const items = () => [...menu().querySelectorAll('.hp-it')];
    ok('with no ProPresenter address the feed starts OFF, on the sample verse', /OFF/.test(D.getElementById('simLive').textContent) &&
       /The Lord is my shepherd/.test(root().textContent), root().textContent.slice(0, 60));
    // the inspector's box Style
    click(W, scRow().querySelector('.nm')); await sleep(60);
    const styleSel = [...D.querySelectorAll('#panels select')].find(s => s.previousSibling && s.previousSibling.textContent === 'Style');
    ok('the inspector\'s box Style list previews on hover', !!styleSel && styleSel.classList.contains('hpick'));
    const st0 = pv(W).elements.find(e => e.id === sc.id).box.style, saved1 = lsRaw(W, 'pplt.preview.v2');
    const box = () => root().querySelector('.lt-box');
    const css0 = box().style.cssText, acc0 = root().querySelector('.lt-accent').style.display;
    mouse(W, styleSel, 'mousedown');
    const other = items().find(b => b._v === (st0 === 'solid' ? 'bar' : 'solid'));
    mouse(W, other, 'mouseenter'); await sleep(150);
    ok('...the layer shows that style while it\'s hovered', box().style.cssText !== css0, css0 + ' -> ' + box().style.cssText);
    ok('...without changing the layer', pv(W).elements.find(e => e.id === sc.id).box.style === st0 && lsRaw(W, 'pplt.preview.v2') === saved1);
    const none = items().find(b => b._v === 'minimal');
    mouse(W, none, 'mouseenter'); await sleep(150);
    ok('..."None / text only" hides the accent bar on Preview', root().querySelector('.lt-accent').style.display === 'none');
    key(W, D.body, 'Escape'); await sleep(40);
    ok('...and closing the list puts it all back', box().style.cssText === css0 && root().querySelector('.lt-accent').style.display === acc0 &&
       lsRaw(W, 'pplt.preview.v2') === saved1);

    // the right-click menu: Background > Accent side > Both sides
    root().dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 300 }));
    await sleep(30);
    const ctx = (id) => D.querySelector('.ctx-menu .ctx-it[data-ctx="' + id + '"]');
    const bgItem = [...D.querySelectorAll('.ctx-menu .ctx-it')].find(b => /Background/.test(b.textContent));
    ok('the right-click menu opens', !!bgItem);
    click(W, bgItem); await sleep(30);
    ok('Background has "Accent side"', !!ctx('bg-accent-side'));
    click(W, ctx('bg-accent-side')); await sleep(30);
    const both = [...D.querySelectorAll('.ctx-menu .ctx-it')].find(b => /Both sides/.test(b.textContent));
    ok('...with Left, Right and Both sides', !!both);
    const a2 = () => root().querySelector('.lt-accent2');
    ok('a box has a second accent bar, hidden until "Both sides"', !!a2() && a2().style.display === 'none');
    const saved2 = lsRaw(W, 'pplt.preview.v2');
    mouse(W, both, 'mouseenter'); await sleep(40);
    ok('hovering "Both sides" shows a bar on each side on Preview', a2().style.display === 'block' && root().querySelector('.lt-accent').style.display === 'block');
    ok('...without changing the layer', lsRaw(W, 'pplt.preview.v2') === saved2);
    key(W, D.activeElement || D.body, 'Escape'); key(W, D.activeElement || D.body, 'Escape'); key(W, D.activeElement || D.body, 'Escape'); await sleep(40);
    ok('closing the menu puts Preview back', !D.querySelector('.ctx-menu') && a2().style.display === 'none' && !D.getElementById('pvMon').classList.contains('pvtrying'));
    // and picking it for real
    root().dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 300 }));
    await sleep(30);
    click(W, [...D.querySelectorAll('.ctx-menu .ctx-it')].find(b => /Background/.test(b.textContent))); await sleep(20);
    click(W, ctx('bg-accent-side')); await sleep(20);
    click(W, [...D.querySelectorAll('.ctx-menu .ctx-it')].find(b => /Both sides/.test(b.textContent))); await sleep(40);
    const scb = pv(W).elements.find(e => e.id === sc.id).box;
    ok('picking "Both sides" sets it (and turns the accent on)', scb.accentSide === 'both' && scb.accent === true && a2().style.display === 'block');
    ok('...the bars sit either side of the words', root().querySelector('.lt-accent').style.order === '0' && a2().style.order === '2');
    // the inspector's Accent side has it too
    const seg = [...D.querySelectorAll('#panels .seg')].find(s => s.previousSibling && s.previousSibling.textContent === 'Accent side');
    ok('the inspector\'s "Accent side" offers Both sides, and shows it picked', !!seg && [...seg.children].some(b => b.textContent === 'Both sides' && b.classList.contains('on')));
    W.close();
  }

  /* ======================= Preview follows ProPresenter ======================= */
  {
    // a live deck in the "Scripture" group, then a slide in the "Pastor" group, then a clear
    const S = { text: 'John 1:1\nIn the beginning was the Word.', group: 'Scripture' };
    const pp = (p) => {
      if (p === '/v1/status/slide') return { current: { text: S.text }, next: { text: '' } };
      if (p === '/v1/status/layers') return { slide: !!S.text, media: false, props: false, messages: false, announcements: false, audio: false, video_input: false };
      if (p === '/v1/presentation/active') return S.text ? { presentation: { id: { uuid: 'p-' + S.group }, groups: [{ name: S.group, slides: [{ label: '' }] }] } } : { presentation: null };
      if (p === '/v1/presentation/slide_index') return { presentation_index: { index: 0, presentation_id: { uuid: 'p-' + S.group } } };
      if (p === '/v1/groups') return [];
      return undefined;
    };
    const mk = boot(0); await sleep(200);
    const scE = JSON.parse(JSON.stringify(mk.W.createElement('scripture'))), nmE = JSON.parse(JSON.stringify(mk.W.createElement('name')));
    mk.W.close();
    nmE.source = { kind: 'live' }; nmE.ppMatch = 'G:Pastor'; nmE.layout = { x: 120, y: 120, w: 900, h: 160 };
    scE.ppMatch = 'G:Scripture';
    const seedCfg = { conn: { host: '127.0.0.1', port: 1025, pollMs: 80 }, elements: [scE, nmE] };
    const { W, D } = boot(0, { pp, seed: { 'pplt.preview.v2': JSON.stringify(seedCfg) } });
    const pvText = (cls) => { const n = D.querySelector('#pv-scaler .' + cls); return n ? n.textContent.trim() : ''; };
    await until(() => /In the beginning/.test(pvText('r-body')), 5000);
    ok('with a ProPresenter address, Preview follows it from the start', /LIVE/.test(D.getElementById('simLive').textContent));
    ok('the scripture (on "Scripture") shows the live verse in Preview', /In the beginning was the Word/.test(pvText('r-body')) && /John 1:1/i.test(pvText('r-ref')), pvText('r-body'));
    // what Preview SHOWS of a layer: nothing when it is off (opacity 0)
    const pvEl = (i) => [...D.querySelectorAll('#pv-scaler .lt-el')][i];
    const shownText = (i) => { const n = pvEl(i); return n && n.style.opacity !== '0' ? n.textContent : ''; };
    const nmName = () => shownText(1), scShown = () => shownText(0);
    const row = (ty) => [...D.querySelectorAll('.elrow')].find(r => r.querySelector('.ty') && r.querySelector('.ty').textContent === ty);
    const pick = async (ty) => { click(W, row(ty).querySelector('.nm')); await sleep(80); };
    await pick('scripture');
    ok('the Name (on "Pastor", not live, not selected) is off in Preview, as on Program', nmName() === '', nmName());
    await pick('name');
    ok('selected, the Name shows its own example words, not the verse', /Pastor Mike Reynolds/.test(nmName()) && !/beginning/.test(nmName()), nmName());
    ok('...marked as an example that is not on air', pvEl(1).classList.contains('lt-ex') && !pvEl(0).classList.contains('lt-ex'));
    const pgHas = () => (D.getElementById('pg-scaler') || D.getElementById('pgMon')).textContent;

    S.text = 'Pastor John Smith\nSenior Pastor'; S.group = 'Pastor';
    await until(() => /John Smith/.test(nmName()), 4000);
    ok('a slide in "Pastor" goes live: the Name shows those words in Preview', /Pastor John Smith/.test(nmName()) && /Senior Pastor/.test(nmName()), nmName());
    ok('...not marked as an example', !pvEl(1).classList.contains('lt-ex'));
    ok('...and the scripture, whose slide isn\'t live, is off in Preview', scShown() === '', scShown());
    await pick('scripture');
    ok('selected, the scripture shows its example verse, marked', /For God so loved the world/.test(scShown()) && pvEl(0).classList.contains('lt-ex'), scShown());
    ok('...while the live Name keeps showing', /Pastor John Smith/.test(nmName()), nmName());

    S.text = '';
    await until(() => nmName() === '', 4000);
    ok('cleared (F1 / F2): the Name goes off Preview, as on Program', nmName() === '', nmName());
    ok('...and only the selected layer shows, as its example', /For God so loved/.test(scShown()) && pvEl(0).classList.contains('lt-ex'), scShown());
    ok('...while Program shows nothing (only what is live goes there)', !/Pastor Mike Reynolds|For God so loved/.test(pgHas()));
    click(W, D.getElementById('simLive')); await sleep(80);
    ok('switching the feed off goes back to the sample buttons\' Preview', /OFF/.test(D.getElementById('simLive').textContent));
    W.close();
  }

  srv.close();
  ok('nothing threw', errors.length === 0, errors.slice(0, 4).join(' | '));
  console.log('\nHOVER-PREVIEW RESULT  pass=' + pass + '  fail=' + fail + '  ERRORS=' + (errors.length ? errors.slice(0, 3).join(' | ') : 'NONE'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  threw: ' + (e && e.stack || e)); console.log('\nHOVER-PREVIEW RESULT  pass=' + pass + '  fail=' + (fail + 1) + '  ERRORS=THREW'); process.exit(1); });
