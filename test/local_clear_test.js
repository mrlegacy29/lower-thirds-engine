// F1 / F2 / Clear slide take the slide down HERE, not only in ProPresenter.
//
// WHY THIS SUITE EXISTS. Christmas week, Brandon: "I hit F2 in ProPresenter, which clears
// it there, but the lower thirds engine does not clear the scripture when I hit F2 or F1."
// The header read "ProPresenter: no response". The poller keeps the last slide when
// ProPresenter stops answering (a silent ProPresenter can't be told from an unchanged one,
// see pp_resilience_test B3), so:
//   - F2 pressed in ProPresenter can't be seen at all until it answers again;
//   - F1 (owned by the app) emptied the list, then waited on the poll to take the plate
//     down, which never came; and F2 with the console in front did the same.
// Now F1, F2 with the console in front, the Layers row's Clear slide and the alert's
// Take verse down all take the slide off the console's Program monitor and OBS at once
// (Program's _clearLive), and hold that slide down until ProPresenter shows anything else,
// so a ProPresenter that comes back still showing it can't put it back up. When
// ProPresenter stops answering, #ppAlert says so under the monitors.
const { JSDOM } = require('jsdom');
const { settings, done: setDone } = require('./_settings');
const path = require('path');
const html = require('fs').readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
const { onAirText, painted } = require('./_onair');

let pass = 0, fail = 0;
const ok = (n, c) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const errors = [];

// One fake ProPresenter per page, read through the relay's /pp proxy URL.
function fakePP() {
  const s = { text: '', slide: true, pres: true, down: false, clears: [], posts: [] };
  s.fetch = (u, opts) => {
    const url = String(u), t = decodeURIComponent(url);
    if (opts && opts.method === 'POST' && /\/config$/.test(url)) {
      try { s.posts.push(JSON.parse(opts.body)); } catch (e) {}
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
    }
    if (/\/pp\?target=/.test(url)) {
      if (/\/v1\/clear\/layer\//.test(t)) s.clears.push(t.replace(/^.*\/v1\/clear\/layer\//, ''));
      if (s.down) return Promise.reject(new Error('ProPresenter is not answering'));
      if (/\/v1\/clear\/layer\//.test(t)) return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
      if (/\/v1\/status\/layers/.test(t)) return Promise.resolve({ ok: true, json: () => Promise.resolve({ slide: s.slide, media: false, props: false, messages: false, announcements: false, audio: false, video_input: false }) });
      if (/\/v1\/status\/slide/.test(t)) return Promise.resolve({ ok: true, json: () => Promise.resolve({ current: { text: s.text } }) });
      if (/\/v1\/presentation\/active/.test(t)) return Promise.resolve({ ok: true, json: () => Promise.resolve({ presentation: s.pres ? { id: { uuid: 'deck', name: 'Sermon', index: 0 }, groups: [] } : null }) });
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    }
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
  };
  s.show = (text) => { s.text = text; s.slide = !!text; };
  return s;
}
const stub = (w, pp, sse) => {
  w.ResizeObserver = class { observe() {} };
  w.EventSource = class { constructor(u) { this.url = u; if (sse) sse.inst = this; setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
  w.requestAnimationFrame = (c) => setTimeout(c, 0);
  w.confirm = () => true; w.prompt = () => 'P'; w.alert = () => {};
  w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
  w.fetch = pp.fetch;
  w.console.error = (...a) => errors.push(a.join(' ')); w.onerror = (m) => errors.push(String(m));
};

const JOHN = 'John 3:16\nFor God so loved the world.';
const PSALM = 'Psalm 23:1\nThe Lord is my shepherd.';
const ROMANS = 'Romans 8:28\nAnd we know that all things work together.';

(async () => {
  /* ===================================================== THE CONSOLE */
  {
    const pp = fakePP();
    const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
      beforeParse(w) { w.LT_PP_HOME = null; stub(w, pp); } });
    const W = dom.window, D = W.document;
    const click = (n) => { if (!n) throw new Error('not found'); n.dispatchEvent(new W.MouseEvent('click', { bubbles: true })); };
    const key = (k) => D.dispatchEvent(new W.KeyboardEvent('keydown', { key: k, bubbles: true }));
    const pg = () => onAirText(D, W, '#pg-scaler');
    const pgList = () => {
      const e = [...D.querySelectorAll('#pg-scaler .lt-el')].find(x => x.querySelector('.h-items'));
      return e ? [...e.querySelectorAll('.h-items .h-chip .tx')].filter(t => painted(t, W, D)).map(t => t.textContent) : [];
    };
    const bar = () => D.getElementById('ppAlert');
    const barOn = () => !!bar() && bar().style.display !== 'none';
    const lastPost = () => pp.posts[pp.posts.length - 1] || {};
    await sleep(300);

    ok('the ProPresenter alert is in the page, hidden', !!bar() && !barOn());
    settings(W, 'pp'); const ip = D.querySelector('input[placeholder="192.168.1.100"]'); ip.value = '127.0.0.1'; ip.dispatchEvent(new W.Event('input', { bubbles: true }));
    click([...D.querySelectorAll('.secbody button')].find(b => /Connect/.test(b.textContent))); setDone(W);

    pp.show(PSALM); await sleep(500);
    pp.show(JOHN); await sleep(500);
    ok('setup: the verse is on Program', /For God so loved/.test(pg()));
    ok('setup: the earlier verse is in the list', pgList().some(t => /Psalm 23:1/.test(t)));
    ok('setup: no alert while ProPresenter answers', !barOn());

    // ---- ProPresenter goes silent with the verse up
    pp.down = true; await sleep(1200);
    ok('a short silence holds the verse and raises no alert yet', /For God so loved/.test(pg()) && !barOn());
    await sleep(2600);
    ok('ProPresenter silent: the verse is still up (the poller holds it)', /For God so loved/.test(pg()));
    ok('ProPresenter silent: the alert says so', barOn() && /ProPresenter isn't answering/.test(bar().textContent));
    ok('...and says the verse stays on air', /verse on air stays up/.test(bar().textContent));
    const downBtn = () => bar().querySelector('button.pa-down');
    ok('...and offers Take verse down', !!downBtn() && /Take verse down/.test(downBtn().textContent));
    ok('...and a way to the connection settings', [...bar().querySelectorAll('button')].some(b => /Check connection/.test(b.textContent)));

    // ---- F2 with the console in front
    const nPosts = pp.posts.length, nClears = pp.clears.length;
    key('F2'); await sleep(250);
    ok('F2: the verse comes off Program at once', !/For God so loved/.test(pg()));
    ok('F2: OBS is told in one message (_clearLive kind slide)', pp.posts.length === nPosts + 1 && lastPost()._clearLive && lastPost()._clearLive.kind === 'slide');
    ok('F2: the stamp is fresh', Math.abs(Date.now() - lastPost()._clearLive.n) < 5000);
    ok('F2: the scripture list is not emptied (no _clearHist)', !lastPost()._clearHist);
    ok('F2: ProPresenter is still asked to clear its slide', pp.clears.slice(nClears).join(',') === 'slide');
    ok('F2: the list stays on air', pgList().some(t => /Psalm 23:1/.test(t)));
    ok('F2: the alert stays (ProPresenter is still silent) without the take-down button', barOn() && !downBtn() && bar().classList.contains('warn'));

    // ---- ProPresenter answers again, still showing the same verse
    pp.down = false; await sleep(700);
    ok('back, same verse: it stays down', !/For God so loved/.test(pg()));
    ok('back: the alert goes', !barOn());
    pp.pres = false; await sleep(600);     // something else changes, the verse doesn't
    ok('back, same verse, other signals change: still down', !/For God so loved/.test(pg()));
    pp.pres = true;

    // ---- the next slide comes up normally
    pp.show(ROMANS); await sleep(600);
    ok('a different verse goes on air', /And we know that all things/.test(pg()));

    // ---- a real clear in ProPresenter lifts the hold: the same verse can come back
    pp.show(JOHN); await sleep(600);
    key('F2'); await sleep(300);
    ok('F2 with ProPresenter answering: down at once', !/For God so loved/.test(pg()));
    pp.show(''); await sleep(600);
    pp.show(JOHN); await sleep(600);
    ok('after ProPresenter clears, the same verse can go up again', /For God so loved/.test(pg()));

    // ---- Clear slide, the big button at the right
    const cs = D.querySelector('#bSide #shClrSlide');
    ok('Clear slide is at the right, under the pictures', !!cs && /Clear slide/.test(cs.textContent) && !!cs.title);
    const c2 = pp.clears.length;
    click(cs); await sleep(300);
    ok('Clear slide: down on Program at once', !/For God so loved/.test(pg()));
    ok('Clear slide: ProPresenter asked to clear its slide', pp.clears.slice(c2).indexOf('slide') >= 0);
    ok('Clear slide: OBS told', lastPost()._clearLive && lastPost()._clearLive.kind === 'slide');

    // ---- the alert's Take verse down
    pp.show(''); await sleep(500); pp.show(JOHN); await sleep(600);
    ok('setup: verse up again', /For God so loved/.test(pg()));
    pp.down = true; await sleep(4200);
    ok('silent again: Take verse down offered', !!downBtn());
    click(downBtn()); await sleep(300);
    ok('Take verse down: off Program at once', !/For God so loved/.test(pg()));
    ok('Take verse down: OBS told', lastPost()._clearLive && lastPost()._clearLive.kind === 'slide');
    ok('Take verse down: the button goes', !downBtn());

    // ---- F1 while ProPresenter is silent: everything, list included
    pp.down = false; pp.show(''); await sleep(500); pp.show(ROMANS); await sleep(600);
    ok('setup: a verse up and a list on air', /And we know/.test(pg()) && pgList().length > 0);
    pp.down = true; await sleep(4200);
    const p1 = pp.posts.length, c3 = pp.clears.length;
    key('F1'); await sleep(300);
    ok('F1: the verse comes off Program at once', !/And we know/.test(pg()));
    ok('F1: the list comes off too', pgList().length === 0);
    ok('F1: one message to OBS with both stamps', pp.posts.length === p1 + 1 && lastPost()._clearHist && lastPost()._clearLive && lastPost()._clearLive.kind === 'all');
    ok('F1: ProPresenter asked to clear every layer', pp.clears.length - c3 === 7);
    pp.down = false; await sleep(700);
    ok('F1, ProPresenter back still showing it: stays down', !/And we know/.test(pg()));

    // ---- a remembered program never carries the stamp to another computer
    ok('compStrip drops _clearLive', typeof W.compStrip === 'function' && !('_clearLive' in W.compStrip({ _clearLive: { n: 1, kind: 'all' }, elements: [] })));
    ok('isListClear / isFullClear obey a forced clear', W.isListClear('all', 'media', W.localClearSignals('all'), '') === true &&
      W.isListClear('all', 'media', W.localClearSignals('slide'), 'all') === false && W.isFullClear('manual', 'media', W.localClearSignals('all')) === true &&
      W.isListClear('pres', 'media', W.localClearSignals('slide'), '') === false);
    W.close();
  }

  /* ===================================================== THE OBS OUTPUT PAGE */
  {
    const pp = fakePP(), sse = {};
    const dom = new JSDOM(html, { url: 'http://localhost:7777/output', runScripts: 'dangerously', pretendToBeVisual: true,
      beforeParse(w) { stub(w, pp, sse); } });
    const W = dom.window, D = W.document;
    const air = () => onAirText(D, W, '#out-scaler');
    const chips = () => {
      const e = [...D.querySelectorAll('#out-scaler .lt-el')].find(x => x.querySelector('.h-items'));
      return e ? [...e.querySelectorAll('.h-items .h-chip .tx')].filter(t => painted(t, W, D)).map(t => t.textContent) : [];
    };
    await sleep(200);
    const cfg = W.defaultConfig();
    cfg.elements = [
      (() => { const e = W.createElement('scripture'); e.source = { kind: 'live', requireRef: true }; e.anim = Object.assign({}, e.anim, { durIn: 0, durOut: 0 }); return e; })(),
      (() => { const e = W.createElement('history'); e.anim = Object.assign({}, e.anim, { durIn: 0, durOut: 0 }); return e; })(),
    ];
    cfg.conn = Object.assign({}, cfg.conn, { host: '127.0.0.1', port: 1025, pollMs: 100 });
    const push = (extra) => sse.inst.onmessage({ data: JSON.stringify({ type: 'program', cfg: Object.assign(JSON.parse(JSON.stringify(cfg)), extra || {}) }) });
    push();
    pp.show(PSALM); await sleep(400);
    pp.show(JOHN); await sleep(400);
    ok('output setup: the verse is on air', /For God so loved/.test(air()));

    // the core case: ProPresenter silent, the console says take it down
    pp.down = true; await sleep(600);
    ok('output: ProPresenter silent, the verse is held', /For God so loved/.test(air()));
    const n1 = Date.now();
    push({ _clearLive: { n: n1, kind: 'slide' } }); await sleep(200);
    ok('output: _clearLive slide takes it down at once', !/For God so loved/.test(air()));
    ok('output: the list stays on air (slide)', chips().some(t => /Psalm 23:1/.test(t)));
    pp.down = false; await sleep(500);
    ok('output: ProPresenter back with the same verse, still down', !/For God so loved/.test(air()));
    pp.pres = false; await sleep(400); pp.pres = true; await sleep(400);
    ok('output: other signals change, still down', !/For God so loved/.test(air()));
    push({ _clearLive: { n: n1, kind: 'slide' } }); pp.show(ROMANS); await sleep(400);
    ok('output: a different verse goes up', /And we know/.test(air()));
    push({ _clearLive: { n: n1, kind: 'slide' } }); await sleep(200);
    ok('output: the same stamp again (a Take echo) does nothing', /And we know/.test(air()));
    push({ _clearLive: { n: Date.now() - 60000, kind: 'all' } }); await sleep(200);
    ok('output: a stale stamp (replayed on reconnect) does nothing', /And we know/.test(air()) && chips().length > 0);
    push({ _clearLive: { n: Date.now(), kind: 'all' }, _clearHist: Date.now() }); await sleep(250);
    ok('output: _clearLive all takes the verse down', !/And we know/.test(air()));
    ok('output: ...and the list', chips().length === 0);
    pp.show(''); await sleep(300); pp.show(ROMANS); await sleep(400);
    ok('output: after ProPresenter clears, the verse can come back', /And we know/.test(air()));
    W.close();
  }

  ok('no page errors', errors.length === 0);
  if (errors.length) console.log(errors.slice(0, 5).join('\n'));
  console.log('\nRESULT: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL** threw: ' + (e && e.stack || e)); process.exit(1); });
