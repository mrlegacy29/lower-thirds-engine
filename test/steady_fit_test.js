// One size for every verse. Brandon's Scripture wears the frame's look: verse 40px, reference
// 45px, in a plate whose padding leaves a short text area. Shrink to fit made every verse as big
// as it would go, so the size jumped on every slide (36px, 25px, 36px, 32px across John 3:1-10).
// Now a scripture is sized once, for a typical verse, and every verse that fits at that size
// gets it; only a verse too long for it goes smaller. Also: a bottom-aligned plate grows UPWARD,
// which scrollHeight never shows, so a long verse there was never shrunk at all.
// jsdom has no layout, so this gives the text box a simple one: a line holds innerWidth /
// (fontSize x 0.5) letters, a node is lines x fontSize x lineHeight tall, and the box stacks its
// nodes from the top, the middle or the bottom, as a browser does (overflow above the top is
// not in scrollHeight).
const { JSDOM } = require('jsdom');
const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'lt.html'), 'utf8');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (n, c) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n); c ? pass++ : fail++; };
const errors = [];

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
  const inContent = (n) => n.classList && (n.classList.contains('lt-content') || (n.parentElement && n.parentElement.classList.contains('lt-content')));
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

const V = {
  short: ['John 3:7', 'Marvel not that I said unto thee, \u2018Ye must be born again.\u2019'],
  medium: ['John 3:10', 'Jesus answered and said unto him, "Art thou a master of Israel, and knowest not these things?"'],
  typical: ['John 3:3', 'Jesus answered and said unto him, "Verily, verily I say unto thee, unless a man be born again, he cannot see the Kingdom of God."'],
  long: ['John 3:2', 'The same came to Jesus by night and said unto Him, "Rabbi, we know that thou art a teacher come from God; for no man can do these miracles that thou doest, unless God be with him."'],
  huge: ['John 3:16-18', 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life. For God sent not his Son into the world to condemn the world; but that the world through him might be saved. He that believeth on him is not condemned: but he that believeth not is condemned already, because he hath not believed in the name of the only begotten Son of God.'],
};
// Brandon's plate: the look the Scripture wears while the frame is up
const WORN = { box: { padX: 94, padY: 80, valign: 'top', align: 'center', style: 'solid' }, ref: { size: 45, word: 5, lh: 1.18 }, body: { size: 40, word: 2, space: 6, lh: 1.2, maxLines: 0 } };
// the pack look's own plate: aligned to the bottom
const BOTTOM = { box: { padX: 120, padY: 48, valign: 'bottom', align: 'center', style: 'solid' }, ref: { size: 22, lh: 1.18 }, body: { size: 32, lh: 1.2, maxLines: 3 } };

async function sizeOf(plate, verse, steady) {
  let seedCfg = null;
  const make = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { prep(w); } });
  await sleep(150);
  const c = JSON.parse(make.window.localStorage.getItem('pplt.preview.v2'));
  make.window.close();
  c.elements.forEach(e => { e.on = false; });
  const s = c.elements.find(e => e.type === 'scripture'); s.on = true;
  s.layout = { x: 216, y: 812, w: 1488, h: 268 };
  Object.assign(s.box, plate.box);
  s.style.ref = Object.assign({}, s.style.ref, plate.ref); s.style.body = Object.assign({}, s.style.body, plate.body);
  s.fit = { on: true, min: 55 }; if (steady === false) s.fit.steady = false;
  s.source = { kind: 'manual' }; s.content = { ref: verse[0], translation: 'KJ21', body: verse[1] };
  seedCfg = JSON.stringify(c);
  const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) { w.localStorage.setItem('pplt.preview.v2', seedCfg); prep(w); layoutModel(w); } });
  await sleep(350);
  const el = [...dom.window.document.querySelectorAll('#pv-scaler .lt-el')].find(e => e.querySelector('.r-body') && /\S/.test(e.querySelector('.r-body').textContent));
  const body = el && el.querySelector('.r-body'), ref = el && el.querySelector('.r-ref'), ct = el && el.querySelector('.lt-content');
  const r = { body: body ? parseFloat(body.style.fontSize) : 0, ref: ref ? parseFloat(ref.style.fontSize) : 0 };
  if (ct) { const top = ct.getBoundingClientRect().top + (parseFloat(ct.style.paddingTop) || 0); r.inside = [body, ref].every(n => n.style.display === 'none' || n.getBoundingClientRect().top >= top - 1) && ct.scrollHeight <= ct.clientHeight + 1; }
  dom.window.close();
  return r;
}
function prep(w) {
  w.LT_PP_HOME = null; w.LT_SIGNIN = false;
  w.ResizeObserver = class { observe() {} };
  w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
  w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = () => {};
  w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
  w.fetch = () => Promise.resolve({ ok: false, status: 404, headers: { get: () => null }, json: () => Promise.resolve({}) });
  w.console.error = (...a) => errors.push(a.join(' ')); w.onerror = (m) => errors.push(String(m));
}

(async () => {
  const on = {}, off = {};
  for (const k in V) { on[k] = await sizeOf(WORN, V[k], true); off[k] = await sizeOf(WORN, V[k], false); }
  console.log('verse px, same size on :', Object.keys(V).map(k => k + ' ' + on[k].body.toFixed(1)).join('  '));
  console.log('verse px, same size off:', Object.keys(V).map(k => k + ' ' + off[k].body.toFixed(1)).join('  '));
  ok('the model works: a long verse comes out smaller than the style\'s 40px', off.long.body < 40 && off.long.body > 0);
  ok('before (off): the size jumps from verse to verse (short bigger than typical)', off.short.body > off.typical.body + 1);
  ok('Same size for every verse: short, medium, typical and long all get ONE size',
    on.short.body === on.medium.body && on.medium.body === on.typical.body && on.typical.body === on.long.body);
  ok('...and the reference keeps one size too', on.short.ref === on.long.ref);
  ok('...that size is a real shrink of the style, not the smallest allowed', on.typical.body < 40 && on.typical.body > 40 * 0.55 + 0.5);
  ok('a verse too long for that size goes smaller', on.huge.body < on.long.body);
  ok('every verse up to a long one stays inside the plate', ['short', 'medium', 'typical', 'long'].every(k => on[k].inside));
  const def = await sizeOf(WORN, V.short, undefined);
  ok('it is on by default for an existing layer (fit has no "steady" yet)', def.body === on.short.body);

  // bottom-aligned plate: overflow goes up, past the padding
  const bLong = await sizeOf(BOTTOM, V.huge, false), bShort = await sizeOf(BOTTOM, V.short, false);
  ok('bottom-aligned plate: a verse that runs up past the padding is now shrunk (it never was)', bLong.body < 32);
  ok('bottom-aligned plate: ...and ends up inside it', bLong.inside);
  ok('bottom-aligned plate: a short verse keeps the full size', bShort.body === 32);

  ok('no script errors', errors.filter(e => !/Not implemented/.test(e)).length === 0);
  if (errors.length) console.log(errors.slice(0, 4).join('\n'));
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
