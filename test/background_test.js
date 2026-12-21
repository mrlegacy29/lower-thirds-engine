// Background controls that show (1.32).
//
//  - THE LISTS' LINES: the scripture reference list and the event list draw each line on its
//    own background. "Background of each line" (Style tab) sets its colour, opacity, corners,
//    blur, shadow and bar; the Content group no longer hides the colour away from Style.
//  - A HIDDEN PANEL TURNS ON: the lists ship with Style None and Opacity 0, so Fill, Gradient,
//    Opacity and Blur used to do nothing you could see. Changing one now turns the panel on
//    (Style Solid / Glass, Opacity 1), the Style and Opacity controls show it, and the Take
//    bar says so. A hovered Style choice shows it on Preview and changes nothing else.
//  - THE PANEL'S DROP SHADOW: softness, distance, darkness and colour, each turning the
//    shadow on; on a cut shape (chevron...) it follows the shape.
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
      w.LT_PP_HOME = null;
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
  const { W, D } = boot(port);
  await until(() => D.querySelector('.elrow'), 4000);
  await sleep(600);
  const ev = (n, t) => n.dispatchEvent(new W.Event(t, { bubbles: true }));
  const hs = pv(W).elements.find(e => e.type === 'history');
  const model = () => pv(W).elements.find(e => e.id === hs.id);
  const idx = () => pv(W).elements.findIndex(e => e.id === hs.id);
  const root = () => [...D.querySelectorAll('#pv-scaler .lt-el')][idx()];
  const box = () => root().querySelector('.lt-box');
  const row = () => [...D.querySelectorAll('.elrow')].find(r => r.querySelector('.ty') && r.querySelector('.ty').textContent === 'history');
  const grp = (t) => [...D.querySelectorAll('#panels .grp')].find(g => g.querySelector('.gh') && g.querySelector('.gh').textContent.trim().indexOf(t) === 0);
  const field = (g, label) => { const l = [...g.querySelectorAll('label.fld')].find(x => x.textContent === label); return l && l.parentNode; };
  const range = (g, label, v) => { const r = field(g, label).querySelector('input[type=range]'); r.value = v; ev(r, 'input'); };
  const rangeVal = (g, label) => field(g, label).querySelector('input[type=range]').value;
  const sw = (g, label) => [...g.querySelectorAll('label.sw')].find(x => x.textContent.trim() === label).querySelector('input');
  const toggle = (g, label, v) => { const i = sw(g, label); i.checked = v; ev(i, 'change'); };
  const colorText = (g, label, v) => { const t = field(g, label).querySelector('input[type=text]'); t.value = v; ev(t, 'input'); };
  const picker = (g, label, v) => { const c = field(g, label).querySelector('input[type=color]'); c.value = v; ev(c, 'input'); };
  const cap = () => (D.querySelector('.tb-cap') || {}).textContent || '';

  click(W, row().querySelector('.nm')); await sleep(80);
  const LB = grp('Background of each line'), BS = grp('Background shape');
  ok('the reference list has a "Background of each line" group', !!LB);
  ok('...on the Style tab', !!LB && /style/.test(LB.getAttribute('data-cat') || ''), LB && LB.getAttribute('data-cat'));
  ok('...and the Content group no longer holds the line colour', ![...D.querySelectorAll('#panels label.fld')].some(l => l.textContent === 'Chip background'));
  const addBtn = [...D.querySelectorAll('#panels button')].find(b => b.textContent === 'Add test verse');
  click(W, addBtn); click(W, addBtn); await sleep(120);
  const chips = () => [...root().querySelectorAll('.h-chip')];
  ok('(set-up) the list shows test lines on Preview', chips().length >= 1, chips().length);

  // ---- each line's background
  ok('Line opacity starts at the colour\'s own (0.8 for #0b1220cc)', rangeVal(LB, 'Line opacity') === '0.8', rangeVal(LB, 'Line opacity'));
  range(LB, 'Line opacity', 1); await sleep(60);
  ok('Line opacity 1 makes each line solid', model().chipBg === '#0b1220' && /rgb\(11, 18, 32\)/.test(chips()[0].style.background), model().chipBg + ' ' + chips()[0].style.background);
  ok('...and the colour row shows it', field(LB, 'Line color').querySelector('input[type=text]').value === '#0b1220');
  range(LB, 'Line opacity', 0.5); await sleep(40);
  ok('Line opacity 0.5 sets the colour\'s alpha', model().chipBg === '#0b122080', model().chipBg);
  picker(LB, 'Line color', '#ff0000'); await sleep(40);
  ok('...and a new colour from the picker keeps that opacity', model().chipBg === '#ff000080', model().chipBg);
  range(LB, 'Line opacity', 1); await sleep(40);
  ok('...back to solid, in the new colour', model().chipBg === '#ff0000' && /rgb\(255, 0, 0\)/.test(chips()[0].style.background), chips()[0].style.background);
  range(LB, 'Line corners', 0); await sleep(40);
  ok('Line corners 0 squares each line', chips().every(c => c.style.borderRadius === '0px'), chips()[0].style.borderRadius);
  range(LB, 'Line blur', 6); await sleep(40);
  ok('Line blur blurs what is behind each line', chips().every(c => c.style.backdropFilter === 'blur(6px)'), chips()[0].style.backdropFilter);
  toggle(LB, 'Line shadow', true); await sleep(40);
  ok('Line shadow puts a shadow under each line', chips().every(c => !!c.style.boxShadow), chips()[0].style.boxShadow);
  toggle(LB, 'Bar on each line', false); await sleep(40);
  ok('Bar on each line off hides the bars', chips().every(c => c.querySelector('.bar').style.display === 'none'));
  toggle(LB, 'Bar on each line', true); colorText(LB, 'Bar color', '#00ff00'); await sleep(40);
  ok('...on again, in the Bar color', /rgb\(0, 255, 0\)/.test(chips()[0].querySelector('.bar').style.background), chips()[0].querySelector('.bar').style.background);
  const m1 = model();
  ok('all of it is saved on the layer', m1.chipRadius === 0 && m1.chipBlur === 6 && m1.chipShadow === true && m1.chipBar === true && m1.accentColor === '#00ff00');

  // ---- the panel behind the list: off, as the lists ship
  const styleSel = () => field(BS, 'Style').querySelector('select');
  const noneHint = () => [...BS.querySelectorAll('p.hint')].find(p => /^None: no panel/.test(p.textContent));
  ok('the list\'s panel starts off (Style None, Opacity 0)', model().box.style === 'minimal' && +model().box.opacity === 0);
  ok('...and says so under Style', !!noneHint() && noneHint().style.display !== 'none');
  ok('...the group says which panel it is', [...BS.querySelectorAll('p.hint')].some(p => /behind the whole list/.test(p.textContent)));
  // a hovered Style shows on Preview and changes nothing else
  const bgOf = () => box().style.backgroundColor;
  const saved0 = lsRaw(W, 'pplt.preview.v2'), cap0 = cap();
  mouse(W, styleSel(), 'mousedown');
  const it = [...D.querySelectorAll('.hp-menu .hp-it')].find(b => b._v === 'solid');
  mouse(W, it, 'mouseenter'); await sleep(150);
  ok('hovering Solid shows a panel you can see on Preview', bgOf() && bgOf() !== 'transparent', bgOf());
  ok('...without changing the layer, the controls or the Take bar', lsRaw(W, 'pplt.preview.v2') === saved0 && rangeVal(BS, 'Opacity') === '0' && cap() === cap0, rangeVal(BS, 'Opacity') + ' / ' + cap());
  key(W, D.body, 'Escape'); await sleep(40);
  ok('...and it goes back', bgOf() === 'transparent', bgOf());

  colorText(BS, 'Fill', '#223344'); await sleep(60);
  ok('changing the Fill turns the panel on (Solid, Opacity 1)', model().box.style === 'solid' && +model().box.opacity === 1, model().box.style + ' ' + model().box.opacity);
  ok('...the panel shows in that colour', /rgba?\(34, 51, 68/.test(bgOf()), bgOf());
  ok('...Style and Opacity show it, the None note goes', styleSel().value === 'solid' && rangeVal(BS, 'Opacity') === '1' && noneHint().style.display === 'none');
  ok('...and the Take bar says what turned on', /turned it on/.test(cap()), cap());
  range(BS, 'Opacity', 0.5); await sleep(40);
  ok('Opacity 0.5 makes the panel see-through', /rgba\(34, 51, 68, 0\.5\)/.test(bgOf()), bgOf());
  range(BS, 'Glass blur', 10); await sleep(40);
  ok('Glass blur on a Solid panel makes it Glass, and blurs', model().box.style === 'glass' && box().style.backdropFilter === 'blur(10px)' && styleSel().value === 'glass', model().box.style + ' ' + box().style.backdropFilter);
  // Style None then Opacity: back on
  styleSel().value = 'minimal'; ev(styleSel(), 'change'); await sleep(40);
  ok('Style None hides the panel again, with its note', bgOf() === 'transparent' && noneHint().style.display !== 'none');
  range(BS, 'Opacity', 0.7); await sleep(40);
  ok('moving Opacity while it is None turns it on as Solid at that opacity', model().box.style === 'solid' && +model().box.opacity === 0.7 && styleSel().value === 'solid', model().box.style + ' ' + model().box.opacity);
  range(BS, 'Opacity', 0); await sleep(40);
  styleSel().value = 'bar'; ev(styleSel(), 'change'); await sleep(40);
  ok('picking a Style while Opacity is 0 brings the opacity up', model().box.style === 'bar' && +model().box.opacity === 1 && rangeVal(BS, 'Opacity') === '1', model().box.opacity);
  range(BS, 'Corner radius', 20); await sleep(40);
  ok('Corner radius on a Flat bar (always square) makes it Solid, and the corners round', model().box.style === 'solid' && styleSel().value === 'solid' && box().style.borderRadius === '20px', model().box.style + ' ' + box().style.borderRadius);
  ok('...and the Take bar says why', /Flat bar has square corners/.test(cap()), cap());
  ok('(set-up) no gradient yet', !model().box.useGrad && !sw(BS, 'Gradient fill').checked);
  colorText(BS, 'Fill 2', '#445566'); await sleep(60);
  ok('Fill 2 turns the gradient on, and the panel shows both colours', model().box.useGrad === true && sw(BS, 'Gradient fill').checked && /linear-gradient/.test(box().style.backgroundImage + box().getAttribute('style')), box().getAttribute('style'));
  ok('...and the Take bar says so', /Gradient fill is now on/.test(cap()), cap());
  toggle(BS, 'Gradient fill', false); await sleep(40);
  range(BS, 'Gradient angle', 90); await sleep(40);
  ok('the gradient angle turns it back on, at that angle', model().box.useGrad === true && /90deg/.test(box().style.backgroundImage + box().getAttribute('style')), box().getAttribute('style'));
  toggle(BS, 'Gradient fill', false); await sleep(40);
  styleSel().value = 'solid'; ev(styleSel(), 'change'); await sleep(40);

  // ---- the drop shadow
  ok('(set-up) no shadow yet', !model().box.shadow && box().style.boxShadow === 'none', box().style.boxShadow);
  range(BS, 'Shadow softness', 60); await sleep(40);
  ok('Shadow softness turns the shadow on and softens it', model().box.shadow === true && sw(BS, 'Drop shadow').checked && /60px/.test(box().style.boxShadow), box().style.boxShadow);
  range(BS, 'Shadow distance', 30); range(BS, 'Shadow darkness', 1); colorText(BS, 'Panel shadow color', '#ff0000'); await sleep(40);
  ok('...distance, darkness and colour reach it', /30px/.test(box().style.boxShadow) && /255, ?0, ?0/.test(box().style.boxShadow), box().style.boxShadow);
  const shapeSel = field(BS, 'Shape').querySelector('select');
  shapeSel.value = 'chevron'; ev(shapeSel, 'change'); await sleep(60);
  ok('on a cut shape the shadow follows the shape (a drop-shadow on the layer)', /drop-shadow\(0 30px 30px/.test(root().style.filter) && !/30px/.test(box().style.boxShadow || ''), root().style.filter + ' | ' + box().style.boxShadow);
  toggle(BS, 'Drop shadow', false); await sleep(40);
  ok('Drop shadow off takes it away', !/drop-shadow/.test(root().style.filter) && box().style.boxShadow === 'none', root().style.filter);

  // ---- a layer whose panel is already on is left as it is
  const scRow = [...D.querySelectorAll('.elrow')].find(r => r.querySelector('.ty') && r.querySelector('.ty').textContent === 'scripture');
  click(W, scRow.querySelector('.nm')); await sleep(80);
  const sc = pv(W).elements.find(e => e.type === 'scripture');
  const cap1 = cap();
  colorText(grp('Background shape'), 'Fill', '#334455'); await sleep(40);
  const sc2 = pv(W).elements.find(e => e.id === sc.id);
  ok('the scripture\'s visible Glass panel just takes the new fill', sc2.box.style === sc.box.style && sc2.box.opacity === sc.box.opacity && sc2.box.fill1 === '#334455' && !/turned it on/.test(cap().replace(cap1, '')));
  ok('the scripture has no "each line" group', !grp('Background of each line'));
  ok('Program never changed', JSON.stringify(JSON.parse(lsRaw(W, 'pplt.program.v2') || '{}').elements || []).indexOf('#223344') < 0);

  ok('no errors', errors.length === 0, errors.join(' | '));
  W.close(); srv.close();
  console.log(`\npass=${pass} fail=${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
