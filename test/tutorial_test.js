// HELP, TUTORIAL: lessons on a practice copy of the app, in a window over the app (lt.html, tutOpen; tools/tutorial; overlays/tutorial).
//
// Checked here:
//   - the page in overlays/ is what tools/build-tutorial.js makes, asks nothing of the internet and is served shut off;
//   - every lesson can be finished with "Show me", and every question has a right answer;
//   - F1, F2, F5: the practice copy's on the Practice page with this window in front, and the real ones everywhere else;
//   - what was ticked and where one was is kept, and nothing else gets through from the page.
const fs = require('fs'), path = require('path'), http = require('http'), { JSDOM } = require('jsdom'), B = require('../tools/build-tutorial');
const ROOT = path.join(__dirname, '..'), html = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8'), page = fs.readFileSync(B.OUT, 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0; const errors = [], J = JSON.stringify, ok = (n, c, x) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || x === undefined ? '' : '   -> ' + J(x))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < (ms || 5000);) { let x = false; try { x = await f(); } catch (e) {} if (x) return true; await sleep(10); } return false; };

// the tutorial on its own: in the app (app: what the frame's name brings) or in a browser
function tutorial(app, o) {
  const T = { said: [] }; o = o || {};
  T.dom = new JSDOM(page, { url: 'http://localhost:7777/overlays/tutorial/index.html', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
    T.parent = { postMessage: (m) => T.said.push(JSON.parse(J(m))) }; if (app) { w.name = 'lte:' + J(app); Object.defineProperty(w, 'parent', { value: T.parent, configurable: true }); }
    if (o.shut) Object.defineProperty(w, 'localStorage', { get() { throw new Error('shut off'); }, configurable: true });
    w.matchMedia = () => ({ matches: true, addEventListener() {} }); w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = () => {}; w.Element.prototype.animate = () => ({ cancel() {}, finished: Promise.resolve() });
    const st = w.setTimeout.bind(w); w.setTimeout = (f, ms, ...a) => st(f, (ms || 0) / 12, ...a);      // nobody watches
    w.addEventListener('error', (e) => errors.push('tutorial: ' + e.message)); w.console.error = (...a) => { const m = a.join(' '); if (!/Not implemented|parse CSS/.test(m)) errors.push(m.slice(0, 200)); };
  } });
  T.W = T.dom.window; T.D = T.W.document; T.$ = (s) => T.D.querySelector(s); T.all = (s) => [...T.D.querySelectorAll(s)];
  T.press = (k) => { const e = new T.W.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }); T.D.body.dispatchEvent(e); return e.defaultPrevented; };
  T.hear = (m, from) => { const e = new T.W.MessageEvent('message', { data: m }); Object.defineProperty(e, 'source', { value: from || T.parent }); T.W.dispatchEvent(e); };
  T.go = async (p) => { T.W.location.hash = '#' + p; await until(() => !T.$('#v-' + p).hidden); }; T.onAir = () => T.$('#oStream').textContent.replace(/\s+/g, ' '); T.last = (k) => T.said.filter(m => k in m).pop();
  return T;
}

(async () => {
  /* ---- the page ---- */
  ok('overlays/tutorial/index.html is what tools/build-tutorial.js makes', page === B.make());
  { const out = page.match(/https?:\/\/[^\s"'<)]+/g) || []; ok('Nothing of the internet is asked for', out.every(u => /^http:\/\/localhost:7777\/output/.test(u) || /^http:\/\/www\.w3\.org\//.test(u)) && !/@import/.test(page), out); }
  ok('...and as a page of its own it is the same, but for its letters', B.make({ page: true }).split('<style>\n:root')[1] === page.split('<style>\n:root')[1]);
  { const relay = require('../relay.js'), dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'lt-tut-')), s = relay.createServer(path.join(ROOT, 'lt.html'), { mediaDir: dir }); await new Promise(r => s.listen(0, '127.0.0.1', r));
    const get = (p) => new Promise((r) => http.get({ host: '127.0.0.1', port: s.address().port, path: p }, (q) => { let b = ''; q.on('data', d => { b += d; }); q.on('end', () => r({ code: q.statusCode, h: q.headers, b })); }));
    const a = await get('/overlays/tutorial/index.html'); ok('The app serves it, shut off from everything of the app\'s own', a.code === 200 && a.h['content-security-policy'] === 'sandbox allow-scripts' && a.b.length > 100000, [a.code, a.h]);
    const f = await get('/fonts/lora.400-700.woff2'); ok('...with the letter it uses', f.code === 200 && f.h['access-control-allow-origin'] === '*'); ok('It isn\'t offered as a scene for OBS', !JSON.parse((await get('/packs')).b).packs.some(p => p.id === 'tutorial')); await new Promise(r => s.close(r)); }

  /* ---- the lessons ---- */
  const T = tutorial({ keep: {}, page: 'practice' }); ok('In the app it says that it is up, and which page it shows', T.last('ready') && T.last('page').page === 'practice', T.said);
  { const pick = T.$('#coach select'), n = pick.options.length; let done = 0, stuck = [];
    for (let k = 0; k < n; k++) { const s = T.$('#coach select'); s.value = String(k); s.dispatchEvent(new T.W.Event('change', { bubbles: true })); await sleep(5);
      for (let i = 0; i < 12 && T.$('#showme'); i++) { const was = T.$('#coach .foot').textContent; T.$('#showme').click(); if (!await until(() => !T.$('.ptr') && (!T.$('#showme') || T.$('#coach .foot').textContent !== was), 6000)) { stuck.push([k, was]); break; } }
      if (T.$('#nextl')) done++; }
    ok('Every lesson (' + n + ') can be finished with "Show me"', n >= 10 && done === n && !stuck.length, [done, stuck]); ok('...and is ticked for the next time', T.last('keep').keep.done.length === n, T.last('keep')); }
  { T.all('#coach .seg button')[1].click(); await sleep(5); let q = 0, right = 0; for (; q < 20; q++) { const l = T.all('#coach .quiz button').length; for (let i = 0; i < l; i++) { const b = T.all('#coach .quiz button')[i]; b.click(); await sleep(3); if (T.$('#coach .quiz .r')) { right++; break; } } const next = T.all('#coach .foot button').find(b => /Next question/.test(b.textContent)); if (!next) { q++; break; } next.click(); await sleep(5); }
    ok('Every question (' + q + ') has a right answer', q >= 6 && right === q, [q, right]); }

  /* ---- its keys ---- */
  const at = (t) => T.all('.sl').find(s => s.textContent.includes(t)), air = () => T.all('#c-slide.can,#c-all.can').length;
  { T.all('#coach .seg button')[0].click(); await sleep(5); const s = T.$('#coach select'); s.value = '0'; s.dispatchEvent(new T.W.Event('change', { bubbles: true })); await sleep(20);
    const shot = () => { const b = at('Welcome'); (b.querySelector('.go') || b).click(); }; shot(); await sleep(10); ok('A slide is up in the practice copy', !!T.$('#c-slide.can'), T.onAir()); T.hear({ lte: 1, key: 'F2' }); ok('F2 handed on by the app takes it down', !T.$('#c-slide.can') && !!T.$('#c-all.can'), air());
    T.hear({ lte: 1, key: 'F1' }); ok('...and F1 the frame with it', !T.$('#c-all.can')); await sleep(400); shot(); await sleep(10); const n = T.said.length; ok('Pressed in the page (no app that owns the key): the same, and the app isn\'t told', T.press('F2') && !T.$('#c-slide.can') && !T.said.slice(n).some(m => m.key));
    await sleep(400); shot(); await sleep(10); T.hear({ lte: 1, key: 'F2' }, { other: 1 }); ok('A message from anybody else does nothing', !!T.$('#c-slide.can')); T.hear({ lte: 1, key: 'x' }); T.hear('F2'); T.hear(null); ok('...nor does one that isn\'t a key', !!T.$('#c-slide.can')); }
  { const note = T.$('#note'), calm = note.textContent; ok('The top line says what it is', /practice copy/i.test(calm)); T.hear({ lte: 1, air: true }); ok('Something is on air in the app: it says so, and that nothing here touches it', /real screens are on air/.test(note.textContent) && /Nothing you do here/.test(note.textContent) && note.classList.contains('live'), note.textContent);
    await sleep(400); T.hear({ lte: 1, key: 'F1' }); ok('F1 then: it says where the key went, and how to clear the real ones', /^F1 went to the practice copy/.test(note.textContent) && /close the tutorial/.test(note.textContent), note.textContent);
    await T.go('service'); ok('On another page the keys are the real ones, and the line says so', T.last('page').page === 'service' && /F1 and F2 clear them/.test(note.textContent), note.textContent); await sleep(400); T.press('F1'); ok('...F1 pressed there is told to the app', T.last('key') && T.last('key').key === 'F1');
    T.hear({ lte: 1, air: false }); ok('...with nothing on air the line is empty', note.textContent === ''); await T.go('practice'); ok('...and back on Practice it is as it was', note.textContent === calm); }
  { await T.go('service'); T.all('#chk input')[2].click(); ok('A tick in the list for the day is kept by the app', T.last('keep').keep.ticks.length === 1, T.last('keep')); const n = T.said.length; T.press('Escape'); ok('Escape closes the window', T.said.slice(n).some(m => m.esc)); }
  for (const p of ['how', 'dont', 'features', 'service']) { await T.go(p); ok('Page "' + p + '" has something on it', T.$('#v-' + p).textContent.replace(/\s+/g, ' ').length > 300); } T.dom.window.close();
  { const U = tutorial({ keep: { ticks: ['0-1'], at: { mode: 'learn', n: 3 }, done: [0, 1] }, page: 'service' }); await sleep(30); ok('Opened again: at the page that was asked for, with the ticks', !U.$('#v-service').hidden && U.all('#chk input:checked').length === 1); await U.go('practice'); ok('...and at the lesson one was in', U.$('#coach select').value === '3', U.$('#coach select').value); ok('...without the line about browsers', U.$('#keysay').hidden); U.dom.window.close(); }
  { const V = tutorial(null, { shut: true }); await sleep(30); ok('In a browser: it warns that the app hears F1 and F2 everywhere', !V.$('#keysay').hidden && /clear your real screens/.test(V.$('#keysay').textContent)); ok('...and says so when it can\'t keep the ticks', /gone when this page closes/.test(V.$('#ticksay').textContent) && !V.said.length); V.press('F1'); ok('...F1 still works there', !V.$('#c-all.can')); V.dom.window.close(); }

  /* ---- the app's side ---- */
  const S = { trees: [], posts: 0, on: {}, front: true }, key = (n) => ({ set: () => Promise.resolve({ ok: true, registered: true }), get: () => Promise.resolve({ registered: true }), onFire: (f) => { S.on[n] = f; } });
  const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
    w.LT_PP_HOME = null; w.LT_SIGNIN = false; w.ResizeObserver = class { observe() {} disconnect() {} }; w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
    w.confirm = () => false; w.alert = () => {}; w.requestAnimationFrame = (c) => setTimeout(c, 0); w.ltDesktop = { isDesktop: true, menu: { set: (t) => S.trees.push(t), onRun: (f) => { S.run = f; } }, clearAllKey: key('F1'), clearSlideKey: key('F2'), clearKey: key('F5') };
    w.fetch = async (u, q) => { u = String(u); if (/\/config$/.test(u) && q && q.method === 'POST') S.posts++; let j = {}; if (/\/bin$/.test(u)) j = { files: [], dir: '/x' }; if (/\/status$/.test(u)) j = { screens: {}, outputs: 0 }; return { ok: true, status: 200, json: () => Promise.resolve(j), text: () => Promise.resolve(J(j)) }; };
    w.HTMLCanvasElement.prototype.getContext = function () { return new Proxy({ measureText: () => ({ width: 100 }), createLinearGradient: () => ({ addColorStop() {} }) }, { get: (q, k) => (k in q ? q[k] : () => {}), set: () => true }); };
    w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; }; ['play', 'pause', 'load'].forEach(k => { w.HTMLMediaElement.prototype[k] = () => Promise.resolve(); });
    w.console.error = (...a) => { const m = a.join(' ').slice(0, 300); if (!/getContext/.test(m)) errors.push(m); }; w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message)); w.localStorage.setItem('pplt.view.v1', 'shows');
  } }), W = dom.window, D = W.document; D.hasFocus = () => S.front; await until(() => W.ltShows && W.ltShows.doc() && S.run && S.on.F1); await sleep(450);
  const fresh = async () => { W.dispatchEvent(new W.Event('focus')); await sleep(90); return JSON.parse(S.trees[S.trees.length - 1]); }, help = (t) => t.menus.find(m => m.name === 'help').items, frame = () => D.querySelector('.tut iframe'), said = [];
  const open = async (n) => { S.run(n, false); await sleep(30); const f = frame(); if (f) f.contentWindow.postMessage = (m) => said.push(JSON.parse(J(m))); return f; }, hear = (m, from) => { const e = new W.MessageEvent('message', { data: m }); Object.defineProperty(e, 'source', { value: from === undefined ? frame().contentWindow : from }); W.dispatchEvent(e); };
  // did it clear for real? (what is sent to the screens), and what did the page hear?
  const real = async (go) => { await sleep(560); const n = S.posts, k = said.length; go(); await sleep(60); return [S.posts > n, said.slice(k).map(m => m.key).filter(Boolean).join()]; };
  const REAL = J([true, '']), PRACTICE = (k) => J([false, k]);

  ok('Help has the tutorial, what not to do and the list for the day, first', J(help(await fresh()).slice(0, 4).map(x => x.name || x)) === J(['help.tut', 'help.dont', 'help.day', '-']), help(await fresh()).map(x => x.name || x));
  ok('Before it is open F1 is F1', J(await real(() => S.on.F1({ here: true }))) === REAL);
  { const f = await open('help.tut'); ok('Tutorial opens over the app, in a frame that is shut off', !!f && f.getAttribute('sandbox') === 'allow-scripts' && /\/overlays\/tutorial\/index\.html$/.test(f.src), f && f.outerHTML.slice(0, 200)); ok('...and is told which page', JSON.parse(f.name.slice(4)).page === 'practice', f.name); }
  ok('Until it is up F1 stays the real one', J(await real(() => S.on.F1({ here: true }))) === REAL); hear({ lte: 1, page: 'practice' }); hear({ lte: 1, ready: 1 });
  ok('Up: it hears whether something is on air', said.some(m => 'air' in m), said); { const t = await fresh(); ok('What is behind it cannot be chosen, clearing can', t.menus.find(m => m.name === 'file').items.find(x => x.name === 'file.pres').off === true && !t.menus.find(m => m.name === 'pres').items.find(x => x.name === 'clear').sub[0].off); }
  ok('Practice page, this window in front: F1 is the practice copy\'s, and nothing goes to the screens', J(await real(() => S.on.F1({ here: true }))) === PRACTICE('F1')); ok('...so is F2', J(await real(() => S.on.F2({ here: true }))) === PRACTICE('F2')); ok('...and F5', J(await real(() => S.on.F5())) === PRACTICE('F5'));
  ok('...and F1 heard by the page around it', J(await real(() => D.body.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'F1', bubbles: true, cancelable: true })))) === PRACTICE('F1'));
  ok('Pressed in ProPresenter F1 clears the real screens, tutorial or not', J(await real(() => S.on.F1({ here: false }))) === REAL); ok('...F2 too', J(await real(() => S.on.F2({ here: false }))) === REAL); S.front = false; ok('...and F5, and F1 in another window of the app', J(await real(() => S.on.F5())) === REAL && J(await real(() => S.on.F1({ here: true }))) === REAL); S.front = true;
  ok('A key the page says it got on Practice clears nothing', J(await real(() => hear({ lte: 1, key: 'F1' }))) === J([false, ''])); ok('Clear All in the menu is always the real one', J(await real(() => S.run('clear.all', false))) === REAL);
  hear({ lte: 1, page: 'service' }); ok('On the other pages F1 is the real one', J(await real(() => S.on.F1({ here: true }))) === REAL); ok('...also when the page is the one that heard it', J(await real(() => hear({ lte: 1, key: 'F1' }))) === REAL);
  { const get = () => W.localStorage.getItem('pplt.tutorial.v1'); hear({ lte: 1, keep: { ticks: ['0-0'], at: { mode: 'learn', n: 2 } } }); ok('What it keeps is kept on this computer', JSON.parse(get()).ticks.length === 1, get()); const was = get(); hear({ lte: 1, keep: { ticks: 'x'.repeat(30000) } }); hear({ lte: 1, keep: 'no' }); hear({ keep: { ticks: [] } }); hear({ lte: 1, keep: { ticks: [] } }, W); hear(null); ok('...unless it is far too long, makes no sense or comes from somewhere else', get() === was, get()); }
  hear({ lte: 1, esc: 1 }); await sleep(20); ok('Escape in the page closes it', !D.querySelector('.tut')); ok('...and F1 is F1 again', J(await real(() => S.on.F1({ here: true }))) === REAL);
  { const f = await open('help.day'), n = JSON.parse(f.name.slice(4)); ok('Service Day Checklist: its page, with the ticks', n.page === 'service' && n.keep.ticks.length === 1, n); await open('help.dont'); ok('Another line of Help: one window, not two', D.querySelectorAll('.tut').length === 1 && JSON.parse(frame().name.slice(4)).page === 'dont'); D.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); ok('Escape beside the page closes it too', !D.querySelector('.tut')); await open('help.tut'); D.querySelector('.tut .btn').click(); ok('So does Close', !D.querySelector('.tut')); }
  dom.window.close(); ok('No errors on the pages', !errors.length, errors.slice(0, 5));
  console.log('TUTORIAL RESULT  pass=' + pass + '  fail=' + fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  the suite stopped: ' + (e && e.stack || e)); process.exit(1); });
