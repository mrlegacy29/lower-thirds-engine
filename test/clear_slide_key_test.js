// F2 owned by the app, like F1: the lower third comes down, the scripture list stays.
//
// WHY THIS SUITE EXISTS. Christmas week, after 1.35.1, Brandon: "F1 is working, but F2 is
// not. F2 needs to clear the slide. The reason why I don't use F1 is because it clears the
// scripture reference list as well." His header read "ProPresenter: no response".
// F1 is a key the APP owns system-wide (main.js setClearAllKey): wherever it is pressed,
// the console takes the screen down at once and tells ProPresenter to clear. F2 was not:
// pressed in ProPresenter it reached the graphics only through the poll, and a ProPresenter
// that isn't answering never reports the clear, so the verse stayed up in OBS.
// Now F2 is owned the same way (main.js setClearSlideKey -> preload clearSlideKey ->
// lt.html keyClearSlide -> doClearSlide): down here and in OBS at once, the list kept,
// ProPresenter asked once to clear its slide (never retried). And ProPresenter's own
// report of that clear afterwards is read as the Clear Slide it is (slideClearEcho), so a
// rule that takes "every layer off" for Clear All can't empty the list behind F2's back.
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8');
const { onAirText, painted } = require('./_onair');

let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || !extra ? '' : '  [' + extra + ']')); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const errors = [];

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
      // ProPresenter really clears; as measured on PP 21.2, the presentation goes too (see isListClear)
      if (/\/v1\/clear\/layer\/slide/.test(t)) { s.text = ''; s.slide = false; s.pres = false; }
      if (/\/v1\/clear\/layer\//.test(t)) return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
      if (/\/v1\/status\/layers/.test(t)) return Promise.resolve({ ok: true, json: () => Promise.resolve({ slide: s.slide, media: false, props: false, messages: false, announcements: false, audio: false, video_input: false }) });
      if (/\/v1\/status\/slide/.test(t)) return Promise.resolve({ ok: true, json: () => Promise.resolve({ current: { text: s.text } }) });
      if (/\/v1\/presentation\/active/.test(t)) return Promise.resolve({ ok: true, json: () => Promise.resolve({ presentation: s.pres ? { id: { uuid: 'deck', name: 'Sermon', index: 0 }, groups: [] } : null }) });
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    }
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
  };
  // a slide up has its presentation; a clear in ProPresenter (F1 or F2 alike) drops it
  s.show = (text) => { s.text = text; s.slide = !!text; s.pres = !!text; };
  return s;
}
// The desktop shell as lt.html sees it (preload's window.ltDesktop), with keys that register.
function fakeDesktop(opts) {
  const d = { sets: {}, fire: {} };
  const key = (name, taken) => ({
    set: (accel) => { (d.sets[name] = d.sets[name] || []).push(accel); return Promise.resolve({ ok: !taken, key: accel, registered: !!accel && !taken }); },
    get: () => Promise.resolve({}),
    onFire: (cb) => { d.fire[name] = cb; },
  });
  d.api = { isDesktop: true, appInfo: () => Promise.resolve({}), onUpdate() {}, checkForUpdates() {}, installUpdate() {},
    clearKey: key('clearKey'), clearAllKey: key('clearAllKey') };
  if (!(opts && opts.oldShell)) d.api.clearSlideKey = key('clearSlideKey', opts && opts.taken);
  return d;
}
const stub = (w, pp, sse, desk) => {
  w.ResizeObserver = class { observe() {} };
  w.EventSource = class { constructor(u) { this.url = u; if (sse) sse.inst = this; setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
  w.requestAnimationFrame = (c) => setTimeout(c, 0);
  w.confirm = () => true; w.prompt = () => 'P'; w.alert = () => {};
  w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
  w.fetch = pp.fetch;
  if (desk) w.ltDesktop = desk.api;
  w.console.error = (...a) => errors.push(a.join(' ')); w.onerror = (m) => errors.push(String(m));
};

const JOHN = 'John 3:16\nFor God so loved the world.';
const PSALM = 'Psalm 23:1\nThe Lord is my shepherd.';
const ROMANS = 'Romans 8:28\nAnd we know that all things work together.';

(async () => {
  /* ============================================ 1) main.js: the key, system-wide */
  {
    const src = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
    const a = src.indexOf('let clearSlideKey = null;'), b = src.indexOf('ipcMain.handle("clearslidekey:get"');
    ok('main.js has the Clear Slide key', a > 0 && b > a);
    const code = src.slice(a, src.indexOf('\n', b));
    const reg = new Map(), sent = [], handles = {};
    const globalShortcut = { register(k, fn) { if (k === 'F9' || reg.has(k)) return false; reg.set(k, fn); return true; }, unregister(k) { reg.delete(k); } };
    new Function('globalShortcut', 'ipcMain', 'win', code)(globalShortcut, { handle: (ch, fn) => { handles[ch] = fn; } },
      { isDestroyed: () => false, webContents: { send: (ch) => sent.push(ch) } });
    const set = (k) => handles['clearslidekey:set'](null, k);
    let r = set('F2');
    ok('main: F2 is taken system-wide', r.registered === true && r.key === 'F2' && reg.has('F2'));
    reg.get('F2')();
    ok('main: pressing it tells the console (lt:clear-slide), not Clear All', sent.join() === 'lt:clear-slide');
    ok('main: get says which key', JSON.stringify(handles['clearslidekey:get']()) === '{"key":"F2","registered":true}');
    r = set('F8');
    ok('main: another key moves it (F2 given back)', r.registered && reg.has('F8') && !reg.has('F2'));
    r = set('F9');
    ok('main: a key another app holds is reported, not faked', r.registered === false && r.ok === false && !reg.has('F8'));
    r = set(null);
    ok('main: off gives the key back', r.registered === false && reg.size === 0);
    ok('main: F1 and F2 send different messages', /send\("lt:clear-all"\)/.test(src) && /send\("lt:clear-slide"\)/.test(src));
    ok('main: every system-wide key is released at quit', /will-quit[\s\S]{0,80}globalShortcut\.unregisterAll/.test(src));
  }

  /* ============================================ 2) preload.js: the bridge */
  {
    const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: 'http://localhost:7777/', runScripts: 'outside-only' });
    let api = null; const handlers = {}, invoked = [];
    dom.window.require = (m) => m === 'electron' ? { contextBridge: { exposeInMainWorld: (n, x) => { if (n === 'ltDesktop') api = x; } },
      ipcRenderer: { on: (ch, cb) => { handlers[ch] = cb; }, send() {}, invoke: async (ch, a) => { invoked.push(ch + ':' + a); return {}; } } } : null;
    dom.window.eval(fs.readFileSync(path.join(ROOT, 'preload.js'), 'utf8'));
    ok('preload: window.ltDesktop.clearSlideKey', !!(api && api.clearSlideKey && api.clearSlideKey.set && api.clearSlideKey.onFire));
    await api.clearSlideKey.set('F2');
    ok('preload: set goes to clearslidekey:set', invoked.includes('clearslidekey:set:F2'));
    let fired = 0; api.clearSlideKey.onFire(() => fired++);
    handlers['lt:clear-slide'] && handlers['lt:clear-slide']();
    ok('preload: lt:clear-slide reaches the console', fired === 1);
    dom.window.close();
  }

  /* ============================================ 3) the console */
  {
    const pp = fakePP(), desk = fakeDesktop();
    const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
      beforeParse(w) { w.LT_PP_HOME = null; stub(w, pp, null, desk); } });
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
    await sleep(400);

    ok('boot: the app takes F2 (Clear Slide)', (desk.sets.clearSlideKey || []).slice(-1)[0] === 'F2');
    ok('boot: and F1 (Clear All), as before', (desk.sets.clearAllKey || []).slice(-1)[0] === 'F1');
    ok('boot: the console listens for the F2 key', typeof desk.fire.clearSlideKey === 'function');
    const st = D.getElementById('clearSlideKeyStat');
    ok('Setup: Clear Slide (F2) row says it is armed', !!st && /F2 armed/.test(st.textContent), st && st.textContent);
    ok('Setup: Clear Slide (F2) has a heading of its own', [...D.querySelectorAll('.gh.gsub')].some(h => h.textContent === 'Clear Slide (F2)'));

    const ip = D.querySelector('input[placeholder="192.168.1.100"]'); ip.value = '127.0.0.1'; ip.dispatchEvent(new W.Event('input', { bubbles: true }));
    click([...D.querySelectorAll('.secbody button')].find(b => /Connect/.test(b.textContent)));
    pp.show(PSALM); await sleep(500);
    pp.show(JOHN); await sleep(500);
    ok('setup: the verse is on Program, the earlier one in the list', /For God so loved/.test(pg()) && pgList().some(t => /Psalm 23:1/.test(t)));

    // ---- ProPresenter stops answering, the verse up (Brandon's screenshot)
    pp.down = true; await sleep(3800);
    ok('ProPresenter silent: the alert is up', barOn() && /ProPresenter isn't answering/.test(bar().textContent));
    ok('...and says F2 and F1 still work from anywhere (the app owns them)', /F2 and F1 still/.test(bar().textContent) && /from anywhere/.test(bar().textContent), bar().textContent);
    ok('...and that ProPresenter\'s own screen waits on it answering', /own screen won't clear until it answers/.test(bar().textContent));

    // ---- F2 pressed in ProPresenter: the app's key fires
    const nPosts = pp.posts.length, nClears = pp.clears.length;
    desk.fire.clearSlideKey(); await sleep(250);
    ok('F2 (app key): the verse comes off Program at once', !/For God so loved/.test(pg()));
    ok('F2: OBS is told in one message, a Clear Slide', pp.posts.length === nPosts + 1 && lastPost()._clearLive && lastPost()._clearLive.kind === 'slide');
    ok('F2: the scripture list is NOT emptied', !lastPost()._clearHist && pgList().some(t => /Psalm 23:1/.test(t)));
    ok('F2: ProPresenter is asked to clear its slide (only its slide)', pp.clears.slice(nClears).every(x => x === 'slide') && pp.clears.length > nClears);
    await sleep(2200);
    ok('F2: ProPresenter silent, asked once and never again (a late retry could clear the next verse)', pp.clears.slice(nClears).length === 1, pp.clears.slice(nClears).join());
    ok('F2: the caption says ProPresenter did not answer, and the slide came down on air anyway', /taken down on air .*ProPresenter did not answer/.test(D.querySelector('.tb-cap').textContent), D.querySelector('.tb-cap').textContent);

    // one press, one clear: the key system-wide and this page's own F2 together
    const p2 = pp.posts.length;
    desk.fire.clearSlideKey(); key('F2'); await sleep(250);
    ok('one press heard twice (system-wide + page) clears once', pp.posts.length === p2 + 1);
    await sleep(150);
    const p3 = pp.posts.length;
    desk.fire.clearSlideKey(); await sleep(150);
    ok('two presses of the key itself are two clears', pp.posts.length === p3 + 1);

    // ---- ProPresenter answers again, still on the same verse: stays down
    pp.down = false; await sleep(700);
    ok('ProPresenter back: the verse stays down, the list stays', !/For God so loved/.test(pg()) && pgList().some(t => /Psalm 23:1/.test(t)));
    ok('ProPresenter back: the alert goes', !barOn());

    // ---- a rule that reads "every layer off" as Clear All must not empty the list after F2
    pp.show(ROMANS); await sleep(600);
    ok('next verse up; the list holds John and Psalm', /And we know/.test(pg()) && pgList().some(t => /John 3:16/.test(t)) && pgList().some(t => /Psalm 23:1/.test(t)));
    const seg = [...D.querySelectorAll('button')].find(b => /Clear All — empty the list/.test(b.textContent));
    ok('Setup: "When F1 and F2 look identical" can be set to Clear All', !!seg);
    click(seg); await sleep(150);
    click(D.getElementById('btnTrans')); await sleep(400);
    const nc = pp.clears.length;
    desk.fire.clearSlideKey(); await sleep(1200);     // ProPresenter clears for real; the poll reports every layer off
    ok('F2 with ProPresenter answering: down, and ProPresenter cleared once', !/And we know/.test(pg()) && pp.clears.slice(nc).join() === 'slide' && pp.text === '');
    ok('...ProPresenter\'s report of that clear keeps the list (still a Clear Slide)', pgList().some(t => /John 3:16/.test(t)), pgList().join('|'));
    // control: the same reading with no F2 before it IS a Clear All under that rule
    pp.show(JOHN); await sleep(700);
    ok('control: a verse up again', /For God so loved/.test(pg()));
    pp.show(''); await sleep(700);
    ok('control: a clear made in ProPresenter alone, read as Clear All, empties the list', pgList().length === 0, pgList().join('|'));

    // ---- F1 stays what it was: everything, list included
    pp.show(PSALM); await sleep(600); pp.show(ROMANS); await sleep(600);
    ok('setup: a verse and a list again', /And we know/.test(pg()) && pgList().length > 0);
    desk.fire.clearAllKey(); await sleep(400);
    ok('F1 (app key): verse and list both off', !/And we know/.test(pg()) && pgList().length === 0);
    W.close();
  }

  /* ============================================ 4) switched off, taken, older shell */
  {
    const pp = fakePP(), desk = fakeDesktop();
    const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
      beforeParse(w) { w.LT_PP_HOME = null; w.localStorage.setItem('pplt.clearslidekey.v1', JSON.stringify({ key: 'F2', on: false })); stub(w, pp, null, desk); } });
    await sleep(400);
    const D = dom.window.document, st = D.getElementById('clearSlideKeyStat');
    ok('off: F2 is given back to ProPresenter', (desk.sets.clearSlideKey || []).slice(-1)[0] === null);
    ok('off: Setup says so', !!st && /ProPresenter keeps F2/.test(st.textContent));
    dom.window.close();
  }
  {
    const pp = fakePP(), desk = fakeDesktop({ taken: true });
    const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
      beforeParse(w) { w.LT_PP_HOME = null; stub(w, pp, null, desk); } });
    await sleep(400);
    const st = dom.window.document.getElementById('clearSlideKeyStat');
    ok('taken by another app: Setup says so in red', !!st && /F2 is taken by another app/.test(st.textContent));
    dom.window.close();
  }
  {
    const pp = fakePP(), desk = fakeDesktop({ oldShell: true });
    const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
      beforeParse(w) { w.LT_PP_HOME = null; stub(w, pp, null, desk); } });
    await sleep(400);
    const D = dom.window.document;
    ok('an older app (no clearSlideKey): Setup asks for the update, nothing breaks',
      !D.getElementById('clearSlideKeyStat') && /install the update/.test(D.body.textContent));
    dom.window.close();
  }

  /* ============================================ 5) the OBS output page */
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
    // the rule that takes "every layer off" for Clear All
    cfg.conn = Object.assign({}, cfg.conn, { host: '127.0.0.1', port: 1025, pollMs: 100, ambigList: 'all' });
    const push = (extra) => sse.inst.onmessage({ data: JSON.stringify({ type: 'program', cfg: Object.assign(JSON.parse(JSON.stringify(cfg)), extra || {}) }) });
    push();
    pp.show(PSALM); await sleep(400);
    pp.show(JOHN); await sleep(400);
    ok('output: the verse on air, the earlier one listed', /For God so loved/.test(air()) && chips().some(t => /Psalm 23:1/.test(t)));
    push({ _clearLive: { n: Date.now(), kind: 'slide' } }); await sleep(200);
    ok('output: F2 from the console takes it down at once', !/For God so loved/.test(air()));
    pp.show(''); await sleep(400);          // ProPresenter's own report: every layer off
    ok('output: ProPresenter\'s report of the F2 keeps the list', chips().some(t => /Psalm 23:1/.test(t)), chips().join('|'));
    pp.show(ROMANS); await sleep(400);
    ok('output: the next verse goes up', /And we know/.test(air()));
    pp.show(''); await sleep(400);          // a clear made in ProPresenter alone, no F2 before it
    ok('output: control: a clear with no F2 before it follows the rule (list emptied)', chips().length === 0, chips().join('|'));
    W.close();
  }

  ok('no page errors', errors.length === 0, errors.slice(0, 3).join(' / '));
  console.log('\nRESULT: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL** threw: ' + (e && e.stack || e)); process.exit(1); });
