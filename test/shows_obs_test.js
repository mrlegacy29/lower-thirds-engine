// SHOWS, the link to OBS: against a stand-in for OBS's remote control (fake_obs.js).
//
// Checked here:
//   - linking: without a password, with the right one, a wrong one, OBS not open, OBS closing and
//     coming back; the address typed in several ways; unlinking; it links by itself next time;
//   - what the tab and the header show follows OBS, whoever changed it: scenes, sources, the
//     stream, a recording, a stream that is having trouble;
//   - what it asks OBS to do, and that starting or ending the stream always asks first;
//   - this app's graphics: found in OBS, put in a scene, reloaded;
//   - macros: an OBS step, and a scene that runs a macro, without the two going round in circles;
//   - the password stays on this computer: not in Shows' own data, nor in what Cloud sync takes.
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom'), { FakeOBS } = require('./fake_obs.js'), { webcrypto } = require('crypto');
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
let pass = 0, fail = 0; const errors = [];
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
// waits until it is so (3 s at most), then a moment more: how long OBS's answer takes depends on the machine
const until = async (f) => { for (const t = Date.now(); Date.now() - t < 3000;) { let x = false; try { x = f(); } catch (e) {} if (x) break; await sleep(10); } await sleep(20); };
const shut = async (w) => { w.ltShows.obs().use(null); await sleep(120); w.close(); };      // a page here goes on running after it is closed: unlink it first
function boot(obs, seed) {
  const posts = [];
  const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
    w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} }; w.WebSocket = obs.socketClass(); Object.defineProperty(w, 'crypto', { value: { subtle: { digest: (a, b) => webcrypto.subtle.digest(a, Buffer.from(b)) }, getRandomValues: (a) => webcrypto.getRandomValues(a) } });
    w.TextEncoder = TextEncoder; w.Uint8Array = Uint8Array;
    w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
    w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = (m) => errors.push('alert: ' + m);
    w.fetch = (u, q) => { u = String(u); let j = {}; if (/\/bin$/.test(u)) j = { files: [], dir: '/x' }; if (/\/show$/.test(u) && q && q.method === 'POST') posts.push(JSON.parse(q.body)); return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(j), text: () => Promise.resolve(JSON.stringify(j)) }); };
    w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; }; w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
    w.console.error = (...a) => errors.push(a.join(' ').slice(0, 300)); w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message));
    Object.keys(seed).forEach(k => w.localStorage.setItem(k, JSON.stringify(seed[k])));
  } });
  return { W: dom.window, D: dom.window.document, posts };
}
const DOC = (more) => Object.assign({ v: 1, folders: [], playlists: [], themes: [], props: [{ id: 'o1', name: 'Logo bug', text: 'Logo', pos: 'tr' }], msgs: [], audio: [], timers: [], pres: [{ id: 'pa', name: 'Song', kind: 'song', groups: [{ id: 'g', name: 'Verse 1', slides: [{ id: 'a1', text: 'one' }, { id: 'a2', text: 'two' }] }] }],
  macros: [{ id: 'm1', name: 'Worship', steps: [{ do: 'prop', id: 'o1', on: true }] }, { id: 'm2', name: 'Loop', steps: [{ do: 'obs', act: 'scene', name: 'Welcome' }] }], screens: [{ id: 'main' }] }, more || {});
const LINK = { on: true, host: '127.0.0.1', port: 4455, pass: 'right one', rules: {} };
const page = (obs, o, doc) => boot(obs, Object.assign({ 'pplt.shows.v1': doc || DOC(), 'pplt.view.v1': 'shows', 'pplt.showsui.v1': { insp: 'obs' } }, o === null ? {} : { 'pplt.obs.v1': Object.assign({}, LINK, o) }));

(async () => {
  let obs = new FakeOBS({ pass: 'right one' }), { W, D, posts } = page(obs, null), T = W.ltShows; await sleep(450);
  let $ = (id) => D.getElementById(id), all = (s) => [...D.querySelectorAll(s)], click = (n) => n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })), st = () => T.obs().S, saved = () => JSON.parse(W.localStorage.getItem('pplt.obs.v1') || '{}');
  const type = (n, v) => { n.value = v; n.dispatchEvent(new W.Event('input', { bubbles: true })); }, scenes = () => all('.sh-obsc').map(b => b.querySelector('.nm').textContent + (b.classList.contains('live') ? '*' : b.classList.contains('pv') ? '+' : '')), items = () => all('.sh-obsr').map(b => b.textContent + (b.classList.contains('off') ? '-' : '')), said = () => ($('shToast') || {}).textContent || '', ask = () => all('.lt-ask').pop(), press = (re) => click([...ask().querySelectorAll('button')].find(b => re.test(b.textContent)));

  /* ---- linking ---- */
  ok('Nothing is tried until it is asked for', st().st === 'off' && !obs.asked && !!$('shObsGo'), obs.asked);
  type($('shObsPass'), 'wrong one'); click($('shObsGo')); await until(() => /password/.test($('shObsSay').textContent));
  ok('A wrong password says so, and leaves what was typed', st().st === 'pass' && /password/.test($('shObsSay').textContent) && $('shObsPass').value === 'wrong one', [st().st, ($('shObsSay') || {}).textContent]);
  ok('...and is not tried again and again', obs.conns.size === 0);
  type($('shObsPass'), ' right one '); click($('shObsGo')); await until(() => st().st === 'ok' && items().length === 2);
  ok('The right one links', st().st === 'ok' && !!$('shObsScenes'), st().st); ok('...at the usual address', obs.asked === 'ws://127.0.0.1:4455', obs.asked);
  ok('Its scenes, in OBS\'s own order, the one on air marked', scenes().join() === 'Camera*,Slides full,Welcome', scenes()); ok('...and what is in it, top first', items().join() === 'Logo-,Pulpit', items());
  ok('The password is on this computer only', saved().pass === 'right one' && !JSON.stringify(T.doc()).includes('right one') && !W.localStorage.getItem('pplt.shows.v1').includes('right one') && !W.eval('SHOWS_SYNCED').includes('obs'));

  /* ---- what OBS does shows here ---- */
  obs.go('Welcome'); await until(() => items().join() === 'Logo'); ok('Another scene goes on air in OBS: the page follows', scenes().join() === 'Camera,Slides full,Welcome*' && items().join() === 'Logo', [scenes(), items()]);
  obs.scenes.push('Offering'); obs.items.Offering = []; obs.say('SceneCreated', { sceneName: 'Offering' }); await until(() => scenes().includes('Offering')); ok('A scene made in OBS is here', scenes().includes('Offering'), scenes());
  { const c = page(new FakeOBS({ studio: true }), { pass: '' }); await until(() => c.D.querySelectorAll('.sh-obsc').length); const l = [...c.D.querySelectorAll('.sh-obsc')].map(b => b.className); ok('Without a password it links as well; in studio mode OBS\'s preview is marked', c.W.ltShows.obs().S.st === 'ok' && /live/.test(l[0]) && /pv/.test(l[1]), l); await shut(c.W); }

  /* ---- what is asked of OBS ---- */
  const asked = (t) => obs.log.filter(x => x[0] === t), scene = (n) => all('.sh-obsc').find(b => b.dataset.scene === n);
  click(scene('Camera')); await until(() => scenes()[0] === 'Camera*' && items().length === 2); ok('A click goes to that scene', obs.cur === 'Camera' && scenes()[0] === 'Camera*', scenes());
  click(all('.sh-obsr')[0]); await until(() => items().join() === 'Logo,Pulpit'); ok('A source can be shown', obs.items.Camera[0].on === true && items().join() === 'Logo,Pulpit', items());
  obs.rSetSceneItemEnabled({ sceneName: 'Camera', sceneItemId: 2, sceneItemEnabled: false }); await until(() => items().join() === 'Logo,Pulpit-'); ok('...and one hidden in OBS says so', items().join() === 'Logo,Pulpit-', items());
  ok('No light while OBS isn\'t streaming', $('obsLive').style.display === 'none');
  click($('shObsLive')); await sleep(20); ok('Going live asks first', !!ask() && /Start streaming/.test(ask().textContent) && !asked('StartStream').length); press(/Cancel/); await sleep(20); ok('...and No is no', !asked('StartStream').length && !ask());
  click($('shObsLive')); await sleep(20); press(/^Start streaming/); await until(() => /^LIVE/.test($('obsLiveTxt').textContent)); ok('Yes goes live, and the header says so on every page', !!obs.stream && $('obsLive').style.display !== 'none' && /^LIVE 0:00:/.test($('obsLiveTxt').textContent), $('obsLiveTxt').textContent);
  click($('shObsRec')); await until(() => /REC/.test($('obsLiveTxt').textContent)); ok('Record records at once', !!obs.rec && /LIVE.*REC/.test($('obsLiveTxt').textContent), $('obsLiveTxt').textContent);
  click($('shObsLive')); await sleep(20); ok('Ending the stream asks too', !!ask() && !asked('StopStream').length); press(/^End the stream/); await until(() => /^REC 0/.test($('obsLiveTxt').textContent)); ok('...then ends it', !obs.stream && /^REC 0:00/.test($('obsLiveTxt').textContent), $('obsLiveTxt').textContent);
  obs.rStopRecord(); await until(() => $('obsLive').style.display === 'none'); ok('Stopped in OBS: the light goes out', $('obsLive').style.display === 'none');
  { obs.rStartStream(); await until(() => st().stream && st().stream.f === 0); obs.sent = { f: 100, k: 0 }; obs.say('StreamStateChanged', {}); await until(() => st().stream.f === 100); obs.sent = { f: 200, k: 12 }; obs.say('StreamStateChanged', {}); await until(() => /12%/.test($('shObsBox').textContent)); ok('A stream that is losing frames says how much, and why', $('obsLive').classList.contains('bad') && /12%/.test($('obsLive').title) && /12%/.test($('shObsBox').textContent), $('obsLive').title);
    obs.back = true; obs.say('StreamStateChanged', {}); await until(() => /RECONNECTING/.test($('obsLiveTxt').textContent)); ok('...and one that dropped says it is trying', /RECONNECTING/.test($('obsLiveTxt').textContent)); obs.back = false; obs.rStopStream(); await until(() => !st().stream); }

  /* ---- this app's graphics ---- */
  ok('The graphics aren\'t in OBS: it offers to put them there', !!$('shObsAdd') && !$('shObsFresh')); { const f = T.obsFix(); ok('...and so does the bar at the top', f.label === 'Add them to OBS' && /aren't in it yet/.test(f.why), f); } obs.video = { baseWidth: 2560, baseHeight: 1440 }; click($('shObsAdd')); await until(() => obs.placed && st().page && items().length === 3 && !$('shObsAdd'));
  { const i = obs.inputs['Lower Thirds']; ok('One press adds the Browser source, with the address OBS always had', !!i && i.kind === 'browser_source' && i.set.url === 'http://localhost:7777/output' && i.set.width === 1920 && i.set.shutdown === false, i); ok('...over everything, filling the picture', obs.items.Camera[0].name === 'Lower Thirds' && obs.placed.boundsWidth === 2560 && obs.placed.boundsHeight === 1440, obs.placed); }
  ok('...and it is found from then on', !$('shObsAdd') && !!$('shObsFresh'), st().page); click($('shObsFresh')); await until(() => obs.refreshed); ok('Reload the graphics presses Refresh in OBS', obs.refreshed === 1);
  { const f = T.obsFix(); await f.run(); ok('...and once they are in OBS the bar offers that instead', f.label === 'Reload it in OBS' && obs.refreshed === 2, f); }
  obs.go('Slides full'); await until(() => $('shObsAdd')); ok('A scene without them offers them again', !!$('shObsAdd')); click($('shObsAdd')); await until(() => obs.items['Slides full'].length && items().length === 1); ok('...the same source, not a second one', obs.items['Slides full'].map(x => x.name).join() === 'Lower Thirds' && !obs.inputs['Lower Thirds 2'], Object.keys(obs.inputs));

  /* ---- macros ---- */
  const step = (s) => W.eval('normStep')(s), j = (x) => JSON.stringify(x);
  ok('An OBS step is kept as it is, nonsense isn\'t', j(step({ do: 'obs', act: 'scene', name: 'Camera', x: 1 })) === '{"do":"obs","act":"scene","name":"Camera"}' && step({ do: 'obs', act: 'explode' }) === null && step({ do: 'obs', act: 'show' }) === null && j(step({ do: 'obs', act: 'rec' })) === '{"do":"obs","act":"rec"}');
  T.macro('m2'); await until(() => obs.cur === 'Welcome' && st().items.length); ok('A macro goes to a scene', obs.cur === 'Welcome', obs.cur);
  { const d = T.doc(); d.macros.push({ id: 'm3', name: 'Mixed', steps: [{ do: 'obs', act: 'show', name: 'Pulpit', scene: 'Camera' }, { do: 'obs', act: 'hide', name: 'Logo' }, { do: 'obs', act: 'rec' }] }, { id: 'm4', name: 'Bad', steps: [{ do: 'obs', act: 'scene', name: 'Gone' }, { do: 'prop', id: 'o1', on: false }] }); T.set(d); }
  T.macro('m3'); await until(() => obs.rec && !obs.items.Welcome.find(x => x.name === 'Logo').on); ok('...shows a source in the scene it was made for, hides one in the scene on air, and records', obs.items.Camera.find(x => x.name === 'Pulpit').on && !obs.items.Welcome.find(x => x.name === 'Logo').on && !!obs.rec); obs.rStopRecord();
  T.macro('m4'); await sleep(60); ok('A scene that is gone is named, and the rest is done', /no scene with that name/.test(said()), said());
  // a scene that runs a macro
  click(all('.sh-obsw .ed')[1]); await sleep(20); { const it = all('.ctx-it').find(b => /Worship/.test(b.textContent)); ok('A scene can be given a macro', !!it); click(it.querySelector('.ctx-l') || it); await sleep(40); } ok('...kept on this computer, and shown on the scene', saved().rules['Slides full'] === 'm1' && /Worship/.test(scene('Slides full').textContent), saved().rules);
  const up = () => ((posts[posts.length - 1] || {}).props || []).length; ok('(the prop is down)', up() === 0); obs.go('Slides full'); await until(() => up() === 1); ok('OBS goes to that scene: the macro runs', up() === 1, up());
  { T.macro('m2'); await until(() => st().cur === 'Welcome'); T.clear('props'); await until(() => up() === 0); click(scene('Slides full')); await until(() => st().cur === 'Slides full'); await sleep(150); ok('...but not when it was sent there from here', obs.cur === 'Slides full' && up() === 0, up()); }
  obs.scenes[1] = 'Full'; obs.items.Full = obs.items['Slides full']; obs.cur = 'Full'; obs.say('SceneNameChanged', { oldSceneName: 'Slides full', sceneName: 'Full' }); await until(() => saved().rules.Full); ok('A scene renamed in OBS keeps its macro', saved().rules.Full === 'm1' && !saved().rules['Slides full'], saved().rules);
  { const e2 = T.doc(); obs.go('Camera'); await until(() => st().cur === 'Camera'); e2.macros = e2.macros.filter(m => m.id !== 'm1'); T.set(e2); obs.go('Full'); await until(() => st().cur === 'Full'); ok('...and one whose macro was deleted does nothing', !errors.length, errors[0]); }

  /* ---- OBS closes, and comes back ---- */
  obs.quit(); await until(() => /isn't answering/.test($('shObsSay').textContent)); ok('OBS is closed: the page says so and keeps trying', st().st === 'none' && /isn't answering/.test($('shObsSay').textContent) && !st().scenes.length, st().st); T.macro('m2'); await sleep(30); ok('A macro says why it couldn\'t', /isn't answering/.test(said()), said());
  obs.up = true; await sleep(1500); await until(() => st().st === 'ok' && scenes().length === 4); ok('Opened again: linked by itself', st().st === 'ok' && scenes().length === 4, st().st);
  T.obsTab(); click($('shObsOff')); await until(() => $('shObsGo')); ok('Unlinked, the bar gives its own steps again', T.obsFix() === null); ok('Unlink stops it', st().st === 'off' && saved().on === false && obs.conns.size === 0 && !!$('shObsGo')); ok('...and keeps the password for next time', $('shObsPass').value === 'right one');
  type($('shObsHost'), 'ws://192.168.1.20:4455/'); type($('shObsPort'), '4466'); click($('shObsGo')); await until(() => obs.asked === 'ws://192.168.1.20:4466'); ok('Another computer, typed any way', obs.asked === 'ws://192.168.1.20:4466' && saved().host === '192.168.1.20', obs.asked); await shut(W);

  { obs = new FakeOBS({ pass: 'right one', inputs: { Gfx: { kind: 'browser_source', set: { url: 'http://127.0.0.1:7777/output' } }, Side: { kind: 'browser_source', set: { url: 'http://localhost:7777/output?screen=s2' } } }, items: { Camera: [{ id: 1, name: 'Gfx', on: true }], 'Slides full': [], Welcome: [] } }); const c = page(obs, { rules: { Camera: 'm1', bad: 7 } }); await until(() => c.W.ltShows.obs().S.page); await sleep(150);
    ok('Linked last time: it links by itself', c.W.ltShows.obs().S.st === 'ok'); ok('Graphics put in OBS by hand are recognized, however their address was typed', c.W.ltShows.obs().S.page.name === 'Gfx' && !c.D.getElementById('shObsAdd'), c.W.ltShows.obs().S.page); ok('Being on a scene already isn\'t going to it: nothing runs at the start', !(c.posts[c.posts.length - 1] || { props: [] }).props.length); await shut(c.W); }
  ok('no errors', !errors.length, errors.slice(0, 4).join(' | '));
  console.log('\nSHOWS-OBS RESULT  pass=' + pass + '  fail=' + fail + '  ERRORS=' + (errors.length ? errors.length : 'NONE'));
  process.exit(fail || errors.length ? 1 : 0);
})().catch(e => { console.log('**FAIL**  crashed: ' + (e && e.stack || e)); console.log('\nSHOWS-OBS RESULT  pass=' + pass + '  fail=' + (fail + 1)); process.exit(1); });
