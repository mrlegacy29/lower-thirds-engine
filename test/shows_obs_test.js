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
//   - what the real OBS does and a simple stand-in wouldn't: a click back while it is still going to
//     another scene, Studio Mode's copy on air, linking while it is still opening, a stream that
//     doesn't start, stops by itself or hangs; two pages of the app; OBS on another computer;
//   - the password stays on this computer: not in Shows' own data, nor in what Cloud sync takes.
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom'), { FakeOBS } = require('./fake_obs.js'), { webcrypto } = require('crypto');
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
let pass = 0, fail = 0, kinds = {}; const errors = [];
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
    w.fetch = (u, q) => { u = String(u); let j = /\/status/.test(u) ? kinds : {}; if (/\/bin$/.test(u)) j = { files: [], dir: '/x' }; if (/\/show$/.test(u) && q && q.method === 'POST') posts.push(JSON.parse(q.body)); return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(j), text: () => Promise.resolve(JSON.stringify(j)) }); };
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
  await until(() => /stopped recording/.test(said())); T.macro('m4'); await until(() => /no scene with that name/.test(said())); ok('A scene that is gone is named, and the rest is done', /no scene with that name/.test(said()), said());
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
  /* ---- the real OBS's ways (each was found by a review, against a closer model of it) ---- */
  const look = (c) => { const D = c.D, one = (id) => D.getElementById(id), every = (s) => [...D.querySelectorAll(s)]; return Object.assign(c, { T: c.W.ltShows, one, every, st: () => c.W.ltShows.obs().S, said: () => (one('shToast') || {}).textContent || '', tap: async (f) => { await until(f); c.click(f()); }, click: (n) => n.dispatchEvent(new c.W.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })), sc: (n) => every('.sh-obsc').find(b => b.dataset.scene === n), up: () => ((c.posts[c.posts.length - 1] || {}).props || []).length, linked: () => until(() => c.W.ltShows.obs().S.st === 'ok' && every('.sh-obsc').length > 2 && c.W.ltShows.obs().S.got), set: () => JSON.parse(c.W.localStorage.getItem('pplt.obs.v1')) }); };
  const openPage = (o, set, doc) => look(page(o, Object.assign({ pass: '' }, set), doc));
  const steps = (id, name, ...l) => ({ id, name, steps: l.map(x => Object.assign({ do: 'obs' }, x)) });
  const press2 = (c, re) => c.click([...c.every('.lt-ask').pop().querySelectorAll('button')].find(b => re.test(b.textContent)));

  { const o = new FakeOBS({ trans: 500 }), c = openPage(o, { rules: { Welcome: 'm1' } }); await c.linked();
    await c.tap(() => c.sc('Welcome')); await until(() => c.st().cur === 'Welcome'); ok('A slow transition: the page is at the new scene when it starts, not when it ends', o.cur === 'Camera' && c.st().cur === 'Welcome', [o.cur, c.st().cur]);
    await c.tap(() => c.sc('Camera')); await until(() => o.cur === 'Camera' && !o.tr && c.st().cur === 'Camera'); ok('A click back while OBS is still going there is heard', o.cur === 'Camera' && c.st().cur === 'Camera' && !c.st().to, [o.cur, c.st().cur, c.st().to]);
    o.rGetCurrentProgramScene = () => ({ currentProgramSceneName: o.cur }); await c.tap(() => c.sc('Welcome')); await sleep(40); ok('An OBS that names the old scene until the end: the new one is marked as coming', c.sc('Welcome').classList.contains('going') && c.sc('Camera').classList.contains('live'), c.sc('Welcome').className); await c.tap(() => c.sc('Camera')); await until(() => !o.tr && !c.st().to); ok('...and a click back is heard there too', o.cur === 'Camera' && !c.st().to && !c.up(), [o.cur, c.st().to]);
    o.slide('Welcome'); await until(() => c.up() === 1); ok('Somebody goes there in OBS itself: the macro runs', c.up() === 1); await shut(c.W); }

  { const o = new FakeOBS({ trans: 30, studio: true }), d = DOC(); d.macros.push(steps('s1', 'Hide it', { act: 'hide', name: 'Logo', scene: 'Welcome' }, { act: 'scene', name: 'Welcome' }), steps('s2', 'Hide here', { act: 'hide', name: 'Pulpit' })); const c = openPage(o, {}, d); await c.linked();
    c.T.macro('s1'); await until(() => o.cur === 'Welcome'); ok('A macro\'s OBS steps are done in order: hidden, then on air', o.cur === 'Welcome' && o.onAir('Logo') === false, o.air); await until(() => c.st().cur === 'Welcome' && c.st().got);
    await c.tap(() => c.every('.sh-obsr')[0]); await until(() => c.one('shObsStale')); ok('Studio Mode: showing a source isn\'t said to be on air, and sending the scene again is offered', o.items.Welcome[0].on && !o.onAir('Logo') && !!c.one('shObsAgain'), o.air);
    await c.tap(() => c.one('shObsAgain')); await until(() => o.onAir('Logo') && !c.one('shObsStale')); ok('...which puts it on air', o.onAir('Logo') && !c.one('shObsStale'));
    await c.tap(() => c.one('shObsAdd')); await until(() => /Studio Mode/.test(c.said())); ok('...the graphics too: added, not yet on air', /Studio Mode/.test(c.said()) && !o.onAir('Lower Thirds'), c.said());
    await c.tap(() => c.sc('Camera')); await until(() => o.cur === 'Camera' && c.st().cur === 'Camera' && c.st().got); c.T.macro('s2'); await until(() => /Pulpit.*sent again/.test(c.said())); ok('...and a macro that changes the scene on air says so', /Pulpit.*sent again/.test(c.said()), c.said());
    o.trans = 500; await c.tap(() => c.sc('Welcome')); await sleep(30); await c.tap(() => c.sc('Slides full')); await until(() => o.cur === 'Slides full' && c.st().cur === 'Slides full'); ok('A scene asked for while OBS is busy (it forgets it then) is asked for again', o.cur === 'Slides full' && c.st().cur === 'Slides full', o.cur); await shut(c.W); }

  { const o = new FakeOBS({ ready: false }), c = openPage(o, { rules: { Camera: 'm1' } }); await until(() => /still opening/.test(c.one('shObsSay').textContent)); ok('Linked while OBS is opening: it waits, and says why', c.st().st === 'trying' && /still opening/.test(c.one('shObsSay').textContent), [c.st().st, c.one('shObsSay').textContent]);
    o.ready = true; o.go('Camera'); await sleep(900); await c.linked(); ok('...then it is linked, scenes and all', c.st().st === 'ok' && c.every('.sh-obsc').length === 3, c.st().st); ok('...and the scene it opens with runs nothing', !c.up()); await shut(c.W); }

  { const o = new FakeOBS({ startMs: 60 }), c = openPage(o); await c.linked(); await c.tap(() => c.one('shObsRec')); await sleep(30); await c.tap(() => c.one('shObsRec')); await until(() => o.rec && c.st().rec); await sleep(60); ok('A double click on Record records', !!o.rec && !o.log.some(x => x[0] === 'StopRecord'));
    o.held = true; c.T.set(Object.assign(c.T.doc(), { macros: [steps('r1', 'Rec', { act: 'rec' })] })); o.say('RecordStateChanged', { outputActive: false, outputState: 'OBS_WEBSOCKET_OUTPUT_PAUSED' }); await until(() => c.st().rec && c.st().rec.paused); c.T.macro('r1'); await until(() => !o.held); ok('A macro that records goes on with a paused recording', !o.held && !!o.rec);
    await c.tap(() => c.one('shObsLive')); await sleep(20); await c.tap(() => c.one('shObsLive')); ok('Go live asks once, however often it is pressed', c.every('.lt-ask').length === 1 && c.every('.lt-ask')[0].contains(c.D.activeElement), c.every('.lt-ask').length); press2(c, /^Start streaming/); await until(() => /Starting/.test(c.one('shObsLive').textContent)); ok('While OBS tries, it says so', /Starting/.test(c.one('shObsLive').textContent), c.one('shObsLive').textContent);
    await until(() => c.st().stream && !c.st().busy.stream); o.rStopStream(); await until(() => /stream has stopped/.test(c.said())); ok('A stream that stops by itself is said', /stream has stopped/.test(c.said()), c.said());
    o.startFails = true; await c.tap(() => c.one('shObsLive')); await sleep(20); press2(c, /^Start streaming/); await until(() => /couldn't start the stream/.test(c.said())); ok('...and one that doesn\'t start', /couldn't start the stream/.test(c.said()) && !c.st().busy.stream, c.said());
    o.startFails = false; c.T.obs().run('stream', true); await until(() => c.st().stream); await c.tap(() => c.one('shObsLive')); await sleep(20); press2(c, /^End the stream/); await until(() => !c.st().stream); await sleep(60); ok('Ended from here: nothing to say', !o.stream && !/stream has stopped/.test(c.said()), c.said());
    c.T.obs().run('stream', true); await until(() => c.st().stream); o.quit(); await until(() => /LINK LOST/.test(c.one('obsLiveTxt').textContent)); ok('The link is lost while live: the light says that, it doesn\'t just go out', c.one('obsLive').style.display !== 'none' && /LINK LOST/.test(c.one('obsLiveTxt').textContent), c.one('obsLiveTxt').textContent);
    await until(() => c.one('shObsPass')); ok('(something is typed)', (() => { const p = c.one('shObsPass'); p.value = 'half'; c.one('shObsGo').focus(); return true; })()); o.up = true; await until(() => c.st().st === 'trying' || c.st().st === 'ok'); await sleep(60); ok('...what is being typed is left alone while it tries', c.st().st === 'ok' || c.one('shObsPass').value === 'half', (c.one('shObsPass') || {}).value); await sleep(900); await c.linked(); ok('...and it goes out of that when OBS is back', !/LINK LOST/.test(c.one('obsLiveTxt').textContent), c.one('obsLiveTxt').textContent); await shut(c.W); }

  { const o = new FakeOBS({ inputs: { Gfx: { kind: 'browser_source', set: { url: 'http://localhost:7777/output' } } }, groups: { Extras: [{ id: 21, name: 'Clock', on: true }, { id: 22, name: 'Gfx', on: true }] }, items: { Camera: [{ id: 1, name: 'Extras', on: true }, { id: 2, name: 'Pulpit', on: true }], 'Slides full': [{ id: 3, name: 'Camera', on: true }], Welcome: [{ id: 4, name: 'Gfx', on: false }] } });
    const d = DOC(); d.macros.push(steps('g1', 'No clock', { act: 'hide', name: 'Clock' }), steps('g2', 'Uses it', { act: 'scene', name: 'Welcome' }, { act: 'show', name: 'Clock', scene: 'Welcome' })); const c = openPage(o, { rules: { Old: 'm1' } }, d); await c.linked(); await until(() => c.st().page);
    ok('What is in a group is listed, under it', c.every('.sh-obsr').map(b => b.textContent + (b.classList.contains('in') ? '<' : '')).join() === 'Extras,Clock<,Gfx<,Pulpit', c.every('.sh-obsr').map(b => b.textContent)); ok('...and the graphics in one are found', !c.one('shObsAdd') && !c.one('shObsUnhide'));
    c.T.macro('g1'); await until(() => !o.groups.Extras[0].on); ok('...and a macro can hide one there', !o.groups.Extras[0].on);
    await c.tap(() => c.sc('Welcome')); await until(() => c.one('shObsUnhide')); ok('Graphics that are there but hidden: it offers to show them', !!c.one('shObsUnhide') && !c.one('shObsAdd')); await c.tap(() => c.one('shObsUnhide')); await until(() => o.items.Welcome[0].on && !c.one('shObsUnhide')); ok('...and does', o.items.Welcome[0].on && !c.one('shObsUnhide'));
    await c.tap(() => c.sc('Slides full')); await until(() => c.st().cur === 'Slides full' && c.st().got); ok('A scene inside this one may hold them: nothing is offered until that is known', !c.one('shObsAdd') && !c.one('shObsUnhide'));
    kinds = { clients: 1, kinds: { obs: 1, obsOff: 1 } }; await until(() => c.one('shObsAdd')); await until(() => c.one('shObsAdd')); ok('...the page itself says it isn\'t on air: it is offered', !!c.one('shObsAdd')); kinds = { clients: 1, kinds: { obs: 1, obsLive: 1 } }; await until(() => !c.one('shObsAdd')); ok('...it says it is: it isn\'t', !c.one('shObsAdd')); kinds = {};
    ok('A macro for a scene that isn\'t there is shown', !!c.D.querySelector('[data-lost="Old"]')); o.scenes[2] = 'Hello'; o.items.Hello = o.items.Welcome; o.say('SceneNameChanged', { oldSceneName: 'Welcome', sceneName: 'Hello' }); await until(() => c.T.doc().macros.find(m => m.id === 'g2').steps[0].name === 'Hello'); { const g = c.T.doc().macros.find(m => m.id === 'g2').steps; ok('A scene renamed in OBS: the macros that name it follow', g[0].name === 'Hello' && g[1].scene === 'Hello' && g[1].name === 'Clock' && /macro/.test(c.said()), g); } await shut(c.W); }

  { const o = new FakeOBS(), c = openPage(o, { host: '192.168.1.50' }); await c.linked(); ok('OBS on another computer: this one\'s address isn\'t put into it, and it says what to do', !c.one('shObsAdd') && !!c.one('shObsAway') && c.T.obsFix() === null); await shut(c.W); }

  { const o = new FakeOBS(), c = openPage(o, { rules: { Camera: 'm1' } }); await c.linked(); c.W.localStorage.setItem('pplt.obs.v1', JSON.stringify(Object.assign(c.set(), { rules: { Camera: 'm1', Welcome: 'm2' } }))); await c.tap(() => c.every('.sh-obsw .ed')[1]); await sleep(20); await c.tap(() => c.every('.ctx-it').find(b => /Worship/.test(b.textContent)).querySelector('.ctx-l') || c.every('.ctx-it').find(b => /Worship/.test(b.textContent))); await sleep(40);
    { o.trans = 600; o.slide('Slides full'); o.say = ((f) => function (t, d) { if (t !== 'SceneTransitionStarted') f.call(this, t, d); })(o.say); o.slide('Slides full'); o.say('SceneListChanged', {}); await until(() => c.up() === 1); ok('The scene list is the first to name the new scene: its macro still runs', c.up() === 1 && !!o.tr, c.up()); o.go('Camera'); await until(() => c.st().cur === 'Camera'); c.T.clear('props'); await until(() => !c.up()); o.trans = 5; }
    ok('Two pages: what the other one saved isn\'t written over', JSON.stringify(c.set().rules) === '{"Camera":"m1","Welcome":"m2","Slides full":"m1"}', c.set().rules);
    c.T.obs().mark('Slides full'); o.go('Slides full'); await until(() => c.st().cur === 'Slides full'); await sleep(40); ok('...and a scene the other page asked for runs nothing here', !c.up());
    for (let i = 0; i < 6; i++) { o.go('Camera'); await until(() => c.st().cur === 'Camera'); o.go('Slides full'); await until(() => c.st().cur === 'Slides full'); } ok('Scenes going back and forth without end: it stops running macros, and says so', /back and forth/.test(c.said()), c.said()); await shut(c.W); }

  { const o = new FakeOBS(), d = DOC(); d.pres[0].groups[0].slides.forEach(x => { x.mac = 'm2'; }); const c = look(page(o, null, d)); await sleep(300); c.T.go('pa', 0); await sleep(40); const a = c.said(); if (c.one('shToast')) c.one('shToast').remove(); c.T.go('pa', 1); await sleep(40); ok('A computer without OBS says so once, not at every slide', /isn't linked/.test(a) && !/isn't linked/.test(c.said()), [a, c.said()]); await shut(c.W); }

  ok('no errors', !errors.length, errors.slice(0, 4).join(' | '));
  console.log('\nSHOWS-OBS RESULT  pass=' + pass + '  fail=' + fail + '  ERRORS=' + (errors.length ? errors.length : 'NONE'));
  process.exit(fail || errors.length ? 1 : 0);
})().catch(e => { console.log('**FAIL**  crashed: ' + (e && e.stack || e)); console.log('\nSHOWS-OBS RESULT  pass=' + pass + '  fail=' + (fail + 1)); process.exit(1); });
