// A Take re-plays only the layers it changes. Before 1.23.2 every Take re-played the entrance
// of every layer on air, so switching the logo on from its tile (or fixing a typo in a name)
// sent the verse already on screen through its entrance again. Now the console's Program
// monitor and the OBS output page both ask takeChanged(before, after) which layers the Take
// changed, and only those re-play.
//
//   A. takeChanged itself: what counts as a change and what doesn't.
//   B. the OBS output page: two layers on air, a Take that changes one re-plays only that one.
//   C. the console: a tile switched on, then Take, leaves the other layer on Program alone;
//      an edit to a layer, then Take, re-plays that layer only.
//
// How a re-play is seen: replay() (and a fresh entrance) write the layer's root transition.
// A layer the Take leaves alone keeps whatever the test wrote there before the Take.
const { JSDOM } = require('jsdom');
const path = require('path');
const html = require('fs').readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');

let pass = 0, fail = 0;
const ok = (n, c) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const MARK = 'opacity 1ms linear 0ms';   // what the test writes on a root; a re-play overwrites it

function boot(url, before) {
  const errors = [];
  let sse = null;
  const dom = new JSDOM(html, {
    url, runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { sse = this; setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = () => {};
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.fetch = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}), text: () => Promise.resolve('{}') });
      w.LT_PP_HOME = null;   // no ProPresenter: nothing is cleared, manual layers simply show
      if (before) before(w);
      w.console.error = (...a) => errors.push(a.join(' '));
      w.onerror = (m) => errors.push(String(m));
    }
  });
  return { W: dom.window, D: dom.window.document, errors, sse: () => sse };
}

// Two sermon-title layers (manual words, shown with nothing live)
function twoLayers(W) {
  const cfg = W.defaultConfig();
  const a = W.createElement('sermonTitle'), b = W.createElement('sermonTitle');
  Object.assign(a, { id: 'la', name: 'Alpha' }); a.content = { title: 'Alpha words', sub: '' };
  Object.assign(b, { id: 'lb', name: 'Bravo', layout: { x: 120, y: 600, w: 1000, h: 140 } }); b.content = { title: 'Bravo words', sub: '' };
  cfg.elements = [a, b];
  cfg.conn = Object.assign({}, cfg.conn, { host: '' });
  return cfg;
}

(async () => {
  /* ============================================ A. takeChanged */
  {
    const { W } = boot('http://localhost:7777/output');
    await sleep(120);
    const tc = W.takeChanged;
    ok('A: takeChanged is there for both pages', typeof tc === 'function');
    const c0 = twoLayers(W);
    const ids = (s) => [...s].sort().join(',');
    const cp = (o) => JSON.parse(JSON.stringify(o));
    ok('A: the same Program again: nothing re-plays', ids(tc(c0, cp(c0))) === '');
    { const c1 = cp(c0); c1.elements[1].content.title = 'Bravo, fixed';
      ok('A: one layer edited: only that one', ids(tc(c0, c1)) === 'lb'); }
    { const c1 = cp(c0); c1.elements[0].visible = false; const c2 = cp(c1); c2.elements[0].visible = true;
      ok('A: a layer switched off counts (it leaves)', ids(tc(c0, c1)) === 'la');
      ok('A: a layer switched on counts', ids(tc(c1, c2)) === 'la'); }
    { const c1 = cp(c0); c1.elements[0]._play = { state: 'play', at: 123 }; c1.elements[1]._clearOver = true;
      ok('A: the player state and the over-the-clear hint do not count', ids(tc(c0, c1)) === ''); }
    { const c1 = cp(c0); const n = W.createElement('sermonTitle'); n.id = 'lc'; c1.elements.push(n);
      ok('A: a new layer counts', ids(tc(c0, c1)) === 'lc'); }
    { const c1 = cp(c0); const e0 = c1.elements[0]; c1.elements[0] = Object.fromEntries(Object.keys(e0).reverse().map(k => [k, e0[k]]));
      ok('A: the same layer with its keys in another order does not count', ids(tc(c0, c1)) === ''); }
    { const c1 = cp(c0); c1.elements[0].attach = [{ to: 'lb' }]; const c2 = cp(c1); c2.elements[0].attach = [{ to: 'lb', look: { box: {} } }];
      ok('A: the layer a changed layer is attached to re-plays with it', ids(tc(c1, c2)) === 'la,lb');
      const c3 = cp(c1); c3.elements.splice(0, 1);
      ok('A: removing a layer re-plays the ones attached to it', ids(tc(c1, c3)) === 'lb'); }
    { const c1 = cp(c0); c1.theme = Object.assign({}, c1.theme, { accent: '#ff0000' });
      ok('A: a new theme re-plays every layer', ids(tc(c0, c1)) === 'la,lb'); }
    ok('A: no Program before (a first load): every layer counts', ids(tc(null, c0)) === 'la,lb');
  }

  /* ============================================ B. the OBS output page */
  {
    const { W, D, errors, sse } = boot('http://localhost:7777/output');
    await sleep(150);
    let take = 100;
    const push = (cfg) => { const s = sse(); s && s.onmessage && s.onmessage({ data: JSON.stringify({ type: 'program', cfg }) }); };
    const root = (t) => [...D.querySelectorAll('#out-scaler .lt-el')].find(r => r.textContent.includes(t));
    const shown = (t) => !!root(t) && root(t).style.opacity === '1';
    const c0 = twoLayers(W); c0._take = ++take;
    push(c0); await sleep(250);
    ok('B: both layers are on air', shown('Alpha words') && shown('Bravo words'));
    const mark = () => { root('Alpha words').style.transition = MARK; root('Bravo words').style.transition = MARK; };
    const replayed = (t) => root(t).style.transition !== MARK;

    mark();
    const c1 = JSON.parse(JSON.stringify(c0)); c1.elements[1].content.title = 'Bravo words, fixed'; c1._take = ++take;
    push(c1); await sleep(120);
    ok('B: a Take that edits one layer re-plays that layer', replayed('Bravo words, fixed'));
    ok('B: ...and leaves the other alone', !replayed('Alpha words') && shown('Alpha words'));

    mark();
    const c2 = JSON.parse(JSON.stringify(c1)); c2._take = ++take;
    push(c2); await sleep(120);
    ok('B: a Take that changes nothing re-plays nothing', !replayed('Alpha words') && !replayed('Bravo words'));

    mark();
    const c3 = JSON.parse(JSON.stringify(c2)); c3.elements[0]._play = { state: 'play', at: Date.now() }; c3._take = ++take;
    push(c3); await sleep(120);
    ok('B: the player state alone re-plays nothing', !replayed('Alpha words') && !replayed('Bravo words'));

    mark();
    const c4 = JSON.parse(JSON.stringify(c3)); c4.elements[1].anim = Object.assign({}, c4.elements[1].anim, { in: 'fade', durIn: 600 }); c4._take = ++take;
    push(c4); await sleep(120);
    ok('B: a new entrance on one layer shows on that layer only', replayed('Bravo words') && !replayed('Alpha words'));

    // the same over the storage fallback (relay unreachable, same browser)
    mark();
    const c5 = JSON.parse(JSON.stringify(c4)); c5.elements[0].content.title = 'Alpha words, again'; c5._take = ++take;
    W.dispatchEvent(new W.StorageEvent('storage', { key: 'pplt.program.v2', newValue: JSON.stringify(c5) })); await sleep(120);
    ok('B: the storage fallback re-plays only the changed layer too', replayed('Alpha words, again') && !replayed('Bravo words'));
    ok('B: no errors', errors.length === 0);
    if (errors.length) console.log(errors.slice(0, 5));
  }

  /* ============================================ C. the console */
  {
    // the console starts with both layers taken: Preview = Program
    const W0 = boot('http://localhost:7777/output').W; await sleep(60);
    const cfg0 = twoLayers(W0); W0.close();
    const C = boot('http://localhost:7777/', (w) => {
      w.localStorage.setItem('pplt.preview.v2', JSON.stringify(cfg0));
      w.localStorage.setItem('pplt.program.v2', JSON.stringify(cfg0));
    });
    const W2 = C.W, D2 = C.D;
    await sleep(400);
    const click = (n) => { if (!n) throw new Error('control missing'); n.dispatchEvent(new W2.MouseEvent('click', { bubbles: true })); };
    const take = async () => { click(D2.getElementById('btnTrans')); await sleep(200); };
    const root = (t) => [...D2.querySelectorAll('#pg-scaler .lt-el')].find(r => r.textContent.includes(t));
    const shown = (t) => !!root(t) && root(t).style.opacity === '1';
    const tile = (n) => [...D2.querySelectorAll('#logoBtns button')].find(b => b.textContent.includes(n));
    ok('C: both layers are on Program', shown('Alpha words') && shown('Bravo words'));
    const mark = () => [...D2.querySelectorAll('#pg-scaler .lt-el')].forEach(r => { r.style.transition = MARK; });
    const replayed = (t) => root(t).style.transition !== MARK;

    // the reported case: switch a layer off and on again from its tile, Take each time
    click(tile('Alpha')); await sleep(150); mark(); await take();
    ok('C: tile off + Take takes Alpha off air', !shown('Alpha words'));
    ok('C: ...and Bravo, untouched, does not re-play', shown('Bravo words') && !replayed('Bravo words'));
    click(tile('Alpha')); await sleep(150); mark(); await take();
    ok('C: tile on + Take brings Alpha in', shown('Alpha words') && replayed('Alpha words'));
    ok('C: ...and still leaves Bravo alone', shown('Bravo words') && !replayed('Bravo words'));

    // an edit to one layer
    mark();
    click(D2.querySelector('.elrow[data-el="lb"] .nm')); await sleep(120);
    const inp = [...D2.querySelectorAll('#panels input[type=text], #panels textarea')].find(i => i.value === 'Bravo words');
    ok('C: the inspector shows Bravo\'s title', !!inp);
    if (inp) { inp.value = 'Bravo words, edited'; inp.dispatchEvent(new W2.Event('input', { bubbles: true })); inp.dispatchEvent(new W2.Event('change', { bubbles: true })); }
    await sleep(150);
    ok('C: the edit waits for Take', !!root('Bravo words') && !root('Bravo words, edited'));
    await take();
    ok('C: Take re-plays the edited layer', !!root('Bravo words, edited') && replayed('Bravo words, edited'));
    ok('C: ...and not the other one', !replayed('Alpha words'));

    // a Take with nothing changed
    mark(); await take();
    ok('C: a Take with nothing changed re-plays nothing', !replayed('Alpha words') && !replayed('Bravo words, edited'));
    ok('C: no errors', C.errors.length === 0);
    if (C.errors.length) console.log(C.errors.slice(0, 5));
  }

  console.log(`\nTAKE-REPLAY RESULT  pass=${pass}  fail=${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
