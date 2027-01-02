// SHOWS, the screens: rooms, the stage, and what every one of them shows.
//
// Checked here:
//   - the model: a screen from before this keeps every setting; what a new one adds is written
//     only when it is set; the stream can never be turned, mirrored, blacked out or made a stage;
//   - the stage picture: the words now and next, notes, clock, timer, group and the platform's
//     own message, for each layout, and what it is SENT as the show moves on;
//   - an output page for a stage screen, a black one, a turned and a mirrored one; ProPresenter's
//     words reach the stage too; the stream's page never draws any of it;
//   - screen looks: the ready-made ones, saving your own, a macro and the Looks tab using them;
//   - the two switches (Room, Stage), and "Which is which";
//   - the pictures in the Screens window: fed by the console, never a connection of their own;
//   - the relay: who may put /output in a frame, and what <id>.localhost may and may not ask for;
//   - F1 leaves the platform's message alone; screens stay on their own computer.
const fs = require('fs'), path = require('path'), http = require('http');
const { clicks } = require('./_settings');
const { JSDOM } = require('jsdom');
const FILE = path.join(__dirname, '..', 'lt.html'), html = fs.readFileSync(FILE, 'utf8'), relay = require('../relay.js');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), errors = [];
const until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < (ms || 2000);) { if (f()) return; await sleep(10); } };      // as soon as it is so: how long that takes depends on the machine
function boot(seed, url, o) {
  o = o || {}; const posts = [], es = [], disp = [];
  const dom = new JSDOM(html, { url: url || 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor(u) { this.url = u; es.push(this); setTimeout(() => this.onopen && this.onopen(), 5); } close() { this.closed = true; } };
      w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = (m) => errors.push('alert: ' + m);
      w.fetch = (u, q) => { u = String(u); let j = {};
        if (/\/bin$/.test(u)) j = { files: [], dir: '/x' };
        if (/\/show$/.test(u) && q && q.method === 'POST') posts.push(JSON.parse(q.body));
        else if (/\/show$/.test(u) && o.show) j = o.show;
        if (o.pp && /\/pp\?target=/.test(u)) { const a = o.pp(decodeURIComponent(u.split('target=')[1]).replace(/^http:\/\/[^/]+/, '')); return Promise.resolve({ ok: true, status: 200, headers: { get: () => '' }, json: () => Promise.resolve(a), text: () => Promise.resolve(JSON.stringify(a)) }); }
        const res = { ok: true, status: 200, json: () => Promise.resolve(j), text: () => Promise.resolve(JSON.stringify(j)) };
        return o.showDelay && /\/show$/.test(u) && !(q && q.method === 'POST') ? new Promise(r => setTimeout(() => r(res), o.showDelay)) : Promise.resolve(res); };
      if (url) { Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { get() { return 1920; } }); Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', { get() { return 1080; } }); }
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
      if (o.desktop) w.ltDesktop = { displays: { list: () => Promise.resolve([{ id: 1, label: 'Mac', width: 1512, height: 982, primary: true }, { id: 7, label: 'Projector', width: 1920, height: 1080 }, { id: 8, label: 'Lobby TV', width: 1920, height: 1080 }]),
        open: (x) => { disp.push('open ' + x.screen + '@' + x.display); return Promise.resolve(x.display === '9' ? { ok: false, msg: 'That display is not connected' } : { ok: true }); }, close: (id) => { disp.push('close ' + id); return Promise.resolve({ ok: true }); }, onChange() {} } };
      w.console.error = (...a) => errors.push(a.join(' ').slice(0, 300)); w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message));
      Object.keys(seed || {}).forEach(k => w.localStorage.setItem(k, JSON.stringify(seed[k])));
    } });
  return { W: dom.window, D: dom.window.document, posts, es, disp };
}
const STAGE = (x) => Object.assign({ now: true, next: true, notes: true, group: true, clock: true, timer: '*', size: 100 }, x);
const DOC = (more) => Object.assign({ v: 1, folders: [], playlists: [], themes: [{ id: 'th', name: 'White' }], props: [], msgs: [], audio: [],
  pres: [{ id: 'pa', name: 'Amazing Grace', kind: 'song', groups: [{ id: 'g', name: 'Verse 1', slides: [{ id: 'a1', text: 'Amazing grace', notes: 'Watch Sarah' }, { id: 'a2', text: 'I once was lost' }] }, { id: 'g2', name: 'Chorus', slides: [{ id: 'a3', text: 'My chains are gone' }] }] },
    { id: 'pb', name: 'News', kind: 'announcement', dest: 'ann', groups: [{ id: 'h', name: '', slides: [{ id: 'b1', text: 'Picnic' }] }] }],
  timers: [{ id: 't1', name: 'Sermon', kind: 'down', secs: 1500 }, { id: 't2', name: 'Doors', kind: 'to', at: '09:30' }],
  macros: [{ id: 'm1', name: 'Sermon', steps: [{ do: 'scr', id: 'r:stream', name: 'Stream only' }] }, { id: 'm2', name: 'Mine', steps: [{ do: 'scr', id: 'gone', name: 'my look' }] }, { id: 'm3', name: 'Lost', steps: [{ do: 'scr', id: 'gone', name: 'Not here' }] }],
  screens: [{ id: 'main' }, { id: 'proj', name: 'Projector', kind: 'display', dest: { display: '7' } }, { id: 'lob', name: 'Lobby', kind: 'display', dest: { display: '8' } }, { id: 'stg', name: 'Stage', kind: 'display', dest: { display: '1' }, role: 'stage', stage: STAGE() }] }, more || {});
const page = (ui, doc, o) => boot({ 'pplt.shows.v1': doc || DOC(), 'pplt.view.v1': 'shows', 'pplt.showsui.v1': ui || {} }, null, o);

(async () => {
  /* ---- the model ---- */
  let { W, D, posts, disp } = page({ insp: 'stage' }, null, { desktop: true }), T = W.ltShows; await sleep(450);
  let $ = (id) => D.getElementById(id), q = (s) => D.querySelector(s), all = (s) => [...D.querySelectorAll(s)], click = (n) => n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, detail: 1 }));
  let last = () => posts[posts.length - 1], scr = (id) => T.doc().screens.find(s => s.id === id), toast = () => ($('shToast') || {}).textContent || '';
  const norm = W.eval('normScreen'), json = (x) => JSON.stringify(x);
  const old = { id: 's9', name: 'Side', kind: 'display', dest: { display: '3', device: '' }, show: { lower: false, slides: 'theme', media: true, ann: true, props: true, msgs: true }, theme: 'th', on: true };
  ok('A screen from an older version keeps every setting, and gains none', json(norm(old, 1)) === json(old), norm(old, 1));
  const m = norm({ id: 'main', role: 'stage', dark: true, turn: 90, mirror: true, fit: 'fill' });
  ok('The stream can not be a stage screen, black, turned, mirrored or cut', !m.role && !m.dark && !m.turn && !m.mirror && !m.fit, m);
  const n1 = norm({ id: 'x', turn: '270', fit: 'stretch', mirror: 1, dark: 1 }), n2 = norm({ id: 'x', turn: 45, fit: 'zoom' });
  ok('Turned, shape, mirrored and black are kept on any other', n1.turn === 270 && n1.fit === 'stretch' && n1.mirror === true && n1.dark === true); ok('...and nonsense isn\'t', !('turn' in n2) && !('fit' in n2), n2);
  ok('A stage screen has sizes within reason', norm({ id: 'x', role: 'stage', stage: { size: 900 } }).stage.size === 180 && norm({ id: 'x', role: 'stage', stage: { size: 1 } }).stage.size === 50 && norm({ id: 'x', role: 'stage' }).stage.now === true);

  /* ---- what the stage draws ---- */
  const layers = (st, sc, f) => W.eval('stageLayers')(st, norm(Object.assign({ id: 'stg', role: 'stage' }, sc)), f), txt = (l, id) => { const e = l.find(x => x.id === 'sh:s:' + id); return e ? e.content.text : null; };
  const st0 = { timers: [{ id: 't1', name: 'Sermon' }, { id: 't2', name: 'Doors' }], stg: { timer: 't2', msg: '' } }, feed = { now: { text: 'One', group: 'Verse 1', pres: 'Grace' }, next: { text: 'Two' }, notes: 'Slow down' };
  let l = layers(st0, { stage: STAGE() }, feed);
  ok('Now, next, notes, the song and its group', txt(l, 'now') === 'One' && txt(l, 'next') === 'Two' && txt(l, 'notes') === 'Slow down' && /Grace.*Verse 1/.test(txt(l, 'group')), l.map(x => x.id + '=' + x.content.text));
  ok('The clock, and the timer chosen in the toolbar', txt(l, 'clock') === '{time}' && txt(l, 'timer') === '{timer: Doors}', txt(l, 'timer'));
  ok('A timer of its own', txt(layers(st0, { stage: STAGE({ timer: 't1' }) }, feed), 'timer') === '{timer: Sermon}'); ok('...or none', txt(layers(st0, { stage: STAGE({ timer: '' }) }, feed), 'timer') === null);
  ok('...and one that has been deleted leaves no hole', txt(layers(st0, { stage: STAGE({ timer: 'zz' }) }, feed), 'timer') === null);
  const box = (e) => e.layout, inside = (l) => l.every(x => box(x).x >= 0 && box(x).y >= 0 && box(x).x + box(x).w <= 1920 && box(x).y + box(x).h <= 1080);
  const apart = (l, ids) => { const b = ids.map(i => l.find(x => x.id === 'sh:s:' + i)).filter(Boolean).map(box); return b.every((a, i) => b.every((c, j) => i >= j || a.y + a.h <= c.y || c.y + c.h <= a.y || a.x + a.w <= c.x || c.x + c.w <= a.x)); };
  let bad = []; for (const size of [50, 100, 180]) for (const msg of ['', 'Two minutes left']) for (let k = 0; k < 64; k++) { const s = STAGE({ size, now: !!(k & 1), next: !!(k & 2), notes: !!(k & 4), group: !!(k & 8), clock: !!(k & 16), timer: k & 32 ? '*' : '' }), x = layers(Object.assign({}, st0, { stg: { timer: 't1', msg } }), { stage: s }, feed); if (!inside(x) || !apart(x, ['clock', 'timer', 'tname', 'group', 'now', 'next', 'notes', 'msg'])) bad.push(size + ':' + k + (msg ? 'm' : '')); }
  ok('Whatever is switched on, and at any size, everything is on the screen and nothing sits on anything else', !bad.length, bad.slice(0, 8).join());
  l = layers({ timers: [], stg: { msg: 'Wrap up' } }, { stage: STAGE() }, {}); ok('Nothing on air: a black screen with the clock, and the message still there', txt(l, 'now') === null && txt(l, 'clock') === '{time}' && txt(l, 'msg') === 'Wrap up' && l.some(x => x.id === 'sh:s:fill'));

  /* ---- what is sent as the show moves on ---- */
  T.go('pa', 0); await sleep(30);
  ok('A slide goes up: the stage is told what comes next, the notes and the name', (g => g && g.next.text === 'I once was lost' && g.notes === 'Watch Sarah' && g.pres === 'Amazing Grace')(last().stg), last().stg);
  T.step(1); await sleep(30); ok('...the next one along', last().stg.next.text === 'My chains are gone' && last().stg.notes === '', last().stg);
  T.step(1); await sleep(30); ok('...and nothing after the last', last().slide.text === 'My chains are gone' && last().stg.next === null, last().stg);
  T.step(-1); await sleep(30); { const d = T.doc(); let c0 = posts.length; d.pres[0].groups[1].slides[0].text = 'Unending love'; T.set(d); await until(() => posts.length > c0 && last().stg.next.text === 'Unending love'); ok('The next slide\'s words are changed: the stage hears it by itself', posts.length > c0 && last().stg.next.text === 'Unending love', last().stg); }
  $('shStMsg').value = 'Two minutes left'; $('shStMsg').dispatchEvent(new W.Event('input')); await sleep(320); ok('Typing a message to the platform shows nobody anything yet', !last().stg.msg);
  click($('shStGo')); await sleep(30); ok('Show on stage', last().stg.msg === 'Two minutes left' && $('shStGo').textContent === 'Take it down');
  ok('...and only there: no room or stream layer has it', !W.eval('showLayersFor')(last(), norm({ id: 'main' }), 'shows', { elements: [] }).some(x => /Two minutes/.test(json(x))) && !W.eval('showLayersFor')(last(), norm({ id: 'proj' }), 'shows', { elements: [] }).some(x => /Two minutes/.test(json(x))));
  T.clear('all'); await sleep(40); ok('F1 clears the slide from the stage and leaves the platform\'s message', last().slide === null && last().stg.msg === 'Two minutes left', last().stg);
  click($('shStGo')); await sleep(30); ok('It is taken down on its own', last().stg.msg === '');
  { const d = T.doc(); d.screens = d.screens.filter(s => s.id !== 'stg'); T.set(d); T.go('pa', 0); await sleep(30); ok('No stage screen: nothing about it is sent', !('stg' in last())); T.set(DOC()); await sleep(20); T.go('pa', 0); await sleep(30); }

  /* ---- screen looks ---- */
  const looks = () => T.slooks(), on = () => looks().filter(x => x.on).map(x => x.name);
  ok('The usual one is on to begin with', on().join() === 'Full screen in the room, lower third on the stream', on().join());
  T.slook('r:stream'); await sleep(20); ok('Stream only: every room screen goes black, the stage doesn\'t', scr('proj').dark && scr('lob').dark && !scr('stg').dark && !scr('main').dark && last().screens.find(s => s.id === 'proj').dark && on().join() === 'Stream only', on().join());
  T.slook('r:full'); await sleep(20); ok('Full screen everywhere: back, and the stream too', !('dark' in scr('proj')) && scr('main').show.slides === 'theme' && !scr('main').show.lower && scr('main').show.media);
  T.slook('r:ann'); ok('Announcements only in the room', scr('proj').show.slides === 'off' && scr('proj').show.ann && !scr('proj').show.media && scr('main').show.lower);
  T.slook('r:lower'); ok('Lower third everywhere', scr('proj').show.lower && scr('proj').show.media === true && scr('main').show.media === 'pics'); ok('The stage screen is never touched by them', json(scr('stg').stage) === json(STAGE()));
  T.slook('r:usual'); T.screens(); await sleep(60); ok('The Screens window: one picture for each', all('.sh-pic').length === 4 && all('.sh-slk').length === 6);
  { const say = () => $('shSlkSay').textContent, own = () => $('shScrSays').textContent, box = (k) => q('.sh-scrn [data-k="' + k + '"]'); click(q('[data-scr="main"]')); await sleep(20);
    ok('It says in words what the one that is on does', /over cameras/.test(say()) && /^.*The room: every slide full screen\.$/.test(say()), say()); ok('...and what this screen shows', /Songs with no template fill the stream/.test(own()) && /Words come without their background/.test(own()), own());
    ok('Backgrounds behind words have a box of their own', box('pics').checked && !box('back').checked); box('back').checked = true; box('back').onchange(); await sleep(30); ok('...ticked: they are there, over the cameras too, and it says so', scr('main').show.media === true && /over the cameras too/.test(own()) && /mix of your own/.test(say()) && !on().length, own());
    box('pics').checked = false; box('pics').onchange(); await sleep(30); ok('...no pictures at all', scr('main').show.media === false && /No backgrounds/.test(own()) && !box('back').checked, own()); click(all('.sh-slk')[0]); await sleep(60); ok('One click and it is the usual one again', scr('main').show.media === 'pics' && box('pics').checked && on().length === 1); }
  click(q('[data-scr="lob"]')); click($('shScrDark')); await sleep(20); ok('One screen goes black by itself', scr('lob').dark && !scr('proj').dark && $('shScrDark').textContent === 'Bring it back' && !on().length);
  click($('shSlkAdd')); await sleep(20); $('shAskT').value = 'My look'; click([...D.querySelectorAll('button')].filter(b => b.textContent === 'Save').pop()); await sleep(30);
  ok('What they show now is saved under a name', T.doc().slooks.length === 1 && on().join() === 'My look' && T.doc().slooks[0].set.lob.dark === true && !('stg' in T.doc().slooks[0].set), on().join());
  click($('shScrDark')); await sleep(20); ok('...the lobby comes back', !scr('lob').dark); T.macro('m1'); await sleep(20); ok('A macro puts one on every screen', scr('proj').dark && scr('lob').dark);
  T.macro('m2'); await sleep(20); ok('...your own too, found by its name on another computer', !scr('proj').dark && scr('lob').dark && on().join() === 'My look', on().join());
  { let c = posts.length; T.macro('m2'); await sleep(20); ok('...and nothing is sent when they already show it', posts.length === c); } T.macro('m3'); await sleep(20); ok('...one that isn\'t on this computer is named', /Not here/.test(toast()) && /no screen look/.test(toast()), toast());
  ok('The macro says what it does', T.steps('m1')[0] === 'Every screen: \u201cStream only\u201d' && /not on this computer/.test(T.steps('m3')[0]), T.steps('m1').concat(T.steps('m3')).join(' | '));
  ok('The step goes into the menu of a macro', (x => x && x.sub.filter(y => y.run).length === 7)(T.stepMenu('m1').find(x => x.label === 'Every screen')));
  click([...D.querySelectorAll('button')].filter(b => b.textContent === 'Done').pop()); click(q('#shInsp [data-tab="looks"]')); await sleep(30);
  ok('The Looks tab has them as well', $('shLkScr') && $('shLkScr').value === T.doc().slooks[0].id); $('shLkScr').value = 'r:usual'; $('shLkScr').dispatchEvent(new W.Event('change')); await sleep(20); ok('...and changes them', on()[0] === 'Full screen in the room, lower third on the stream' && !scr('lob').dark);

  /* ---- the two switches ---- */
  const room = () => $('shRoomBtn'), stage = () => $('shStageBtn'); disp.length = 0;
  ok('Room and Stage are there, both off', room().style.display !== 'none' && stage().style.display !== 'none' && room().getAttribute('aria-pressed') === 'false' && /0 of 2 room screens/.test(room().title), room().title);
  click(room()); await sleep(40); ok('Room opens every room screen on its display, not the stage', disp.join() === 'open proj@7,open lob@8' && scr('proj').on && scr('lob').on && !scr('stg').on, disp.join()); ok('...the light is on', room().classList.contains('go') && !room().classList.contains('part'));
  click(stage()); await sleep(40); ok('Stage opens the stage', disp[2] === 'open stg@1' && scr('stg').on && /Stage is open/.test(stage().title), stage().title);
  click(room()); await sleep(40); ok('Room again closes them, the stage stays', disp.slice(3).join() === 'close proj,close lob' && !scr('proj').on && scr('stg').on && T.live().slide, disp.join());
  { const d = T.doc(); d.screens.find(s => s.id === 'lob').dest.display = '9'; T.set(d); disp.length = 0; click(room()); await sleep(40); ok('One that won\'t open is named, the others do', scr('proj').on && !scr('lob').on && /Lobby didn't open/.test(toast()) && /not connected/.test(toast()) && room().classList.contains('part'), toast()); }
  { const d = T.doc(); d.screens = [{ id: 'main' }]; T.set(d); T.repubScreens(); await sleep(20); ok('Only the stream: no switches in the way', room().style.display === 'none' && stage().style.display === 'none'); }
  W.close();

  /* ---- the output pages ---- */
  const seen = (D) => [...D.querySelectorAll('#out-scaler .lt-el')].filter(x => x.style.opacity !== '0').map(x => x.textContent.trim()).filter(Boolean).join(' | ');
  const state = (more, x) => Object.assign({ v: 1, seq: 5, at: Date.now(), now: Date.now(), src: 'shows', ppSig: '', ev: 'slide', slide: { id: 'a1', text: 'Amazing grace', group: 'Verse 1', theme: '' }, bg: null, clear: '', tx: { type: 'cut', dur: 0 }, props: [], msgs: [], ann: null, timers: [], themes: {},
    screens: [{ id: 'main' }, Object.assign({ id: 'stg', name: 'Stage', kind: 'display', role: 'stage', stage: STAGE({ timer: '' }) }, x)], stg: { next: { text: 'I once was lost' }, pres: 'Grace', notes: 'Watch Sarah', timer: '', msg: 'Wrap up' } }, more);
  const outPage = async (which, st) => { const p = boot({}, 'http://localhost:7777/output' + which); await sleep(120); p.send = async (s) => { p.es[p.es.length - 1].onmessage({ data: JSON.stringify({ type: 'show', state: s }) }); await sleep(90); }; if (st) await p.send(st); return p; };
  let p = await outPage('?screen=stg', state()); let s = seen(p.D);
  ok('The stage page: now, next, the notes and the message', /Amazing grace/.test(s) && /I once was lost/.test(s) && /Watch Sarah/.test(s) && /Wrap up/.test(s), s);
  await p.send(state({ seq: 6 }, { stage: STAGE({ now: true, next: false, notes: false, timer: '' }) })); s = seen(p.D); ok('...a change to its layout is there at once', /Amazing grace/.test(s) && !/once was lost|Watch Sarah/.test(s), s);
  await p.send(state({ seq: 7, slide: null, ev: 'clear', stg: { next: null, pres: '', notes: '', timer: '', msg: '' } })); s = seen(p.D); ok('...a clear empties it', !/Amazing|lost|Wrap/.test(s), s);
  await p.send(state({ seq: 8 }, { dark: true })); ok('Black: nothing at all', seen(p.D) === '', seen(p.D));
  await p.send(state({ seq: 9 }, { turn: 90 })); const tf = () => p.D.getElementById('out-scaler').style.transform; ok('Turned: the picture is turned', /rotate\(90deg\)/.test(tf()), tf()); await p.send(state({ seq: 10 }, { mirror: true })); ok('Mirrored', /scale\(-/.test(tf()) && !/rotate/.test(tf()), tf()); await p.send(state({ seq: 11 })); ok('...and as it was again', !/rotate|scale\(-/.test(tf()), tf()); p.W.close();
  p = await outPage('', state()); s = seen(p.D); ok('The stream\'s page has no trace of the stage', !/once was lost|Watch Sarah|Wrap up/.test(s), s); ok('...its address and connection are what they were', p.es.length === 1 && /^http:\/\/localhost:7777\/events\?role=output/.test(p.es[0].url), p.es.map(e => e.url).join());
  await p.send(state({ seq: 12, ident: { at: Date.now() }, ev: 'screens' })); ok('"Which is which" never shows on the stream', !p.D.getElementById('outIdent')); p.W.close();
  p = await outPage('?screen=stg&via=display', state({ ident: { at: Date.now() } })); ok('A display window says its name', /Stage/.test((p.D.getElementById('outIdent') || {}).textContent || '')); ok('...and listens on a name of its own, so any number of them can', /^http:\/\/[a-z0-9]{10}\.localhost:7777\/events\?/.test(p.es[0].url), p.es[0].url); p.W.close();
  p = await outPage('?screen=stg&via=display'); { const e = p.es[0]; /* a computer where that name goes nowhere */ const q2 = boot({}, 'http://localhost:7777/output?screen=stg&via=display'); q2.es[0].onopen = null; q2.es[0].onerror && q2.es[0].onerror(); await sleep(30); ok('...or on the usual one where that isn\'t possible', q2.es.length === 2 && /^http:\/\/localhost:7777\//.test(q2.es[1].url), q2.es.map(x => x.url).join()); q2.W.close(); void e; } p.W.close();

  /* ---- the relay ---- */
  const srv = relay.createServer(FILE, {}); await new Promise(r => srv.listen(0, '127.0.0.1', r)); const port = srv.address().port;
  const get = (pth, h, method) => new Promise(r => { const rq = http.request({ host: '127.0.0.1', port, path: pth, method: method || 'GET', headers: h || {} }, (res) => { res.on('data', () => {}); r({ s: res.statusCode, h: res.headers }); if (/event-stream/.test(res.headers['content-type'] || '')) rq.destroy(); else res.resume(); }); rq.on('error', () => {}); if (method === 'POST') rq.write('{}'); rq.end(); });
  const own = 'abc123def4.localhost:' + port, me = 'http://localhost:' + port; let r = await get('/output?screen=stg'); ok('/output may be framed by this app only', /frame-ancestors 'self'/.test(r.h['content-security-policy']) && r.h['x-frame-options'] === 'SAMEORIGIN'); r = await get('/'); ok('...the console by nobody', /frame-ancestors 'none'/.test(r.h['content-security-policy']) && r.h['x-frame-options'] === 'DENY');
  r = await get('/events?role=output&via=display', { host: own, origin: me }); ok('A window\'s own name may listen', r.s === 200 && r.h['access-control-allow-origin'] === me, r); r = await get('/bin/' + 'a'.repeat(64) + '.png', { host: own, origin: me }); ok('...and ask for the Media bin\'s files', r.s === 404, r.s);
  const no = []; for (const [pth, h, mth] of [['/events', { host: own }], ['/events', { host: own, origin: 'http://evil.example' }], ['/', { host: own, origin: me }], ['/output', { host: own, origin: me }], ['/show', { host: own, origin: me }], ['/config', { host: own, origin: me }], ['/bin', { host: own, origin: me }], ['/show', { host: own, origin: me, 'content-type': 'application/json' }, 'POST'], ['/events', { host: 'evil.example', origin: me }], ['/events', { host: 'a.b.localhost:' + port, origin: me }]]) { const x = await get(pth, h, mth); if (x.s !== 403) no.push((mth || 'GET') + ' ' + pth + ' ' + JSON.stringify(h) + ' = ' + x.s); }
  ok('...and nothing else, nor for another site', !no.length, no.join(' ; ')); if (srv.closeAllConnections) srv.closeAllConnections(); srv.close();

  /* ---- the pictures in the Screens window ---- */
  { const c = page({}, null), F = []; await sleep(400); c.W.ltShows.go('pa', 0); await sleep(30); const w = { closed: false }, got = c.W.ltLook(w, { pp: (...a) => F.push('pp'), next: () => F.push('next'), timers: () => F.push('timers') }); ok('A picture is handed what is on air by the page itself', got.show && got.show.slide.text === 'Amazing grace' && !!got.cfg);
    ok('...asking for pictures opens no connection', c.es.length <= 1, c.es.length); c.W.close(); }

  /* ---- a service in progress ---- */
  { // the console is opened again in the middle of a song, and the relay takes a moment to say what is on
    const on = Object.assign({}, state({ src: 'shows', ev: 'slide', seq: 40, slide: { id: 's1', pres: 'pa', slide: 'a2', text: 'I once was lost', group: '', label: '', idx: 1 } }));
    const c = boot({ 'pplt.shows.v1': DOC(), 'pplt.view.v1': 'shows', 'pplt.showsui.v1': {} }, null, { show: on, showDelay: 500 }); await sleep(420);
    ok('Opened again mid-song with a stage screen: nothing is sent before what is on air is known', !c.posts.length, c.posts.map(x => x.ev + '/' + !!x.slide)); await sleep(700);
    ok('...and nothing sent after it takes the song down', c.posts.every(x => x.slide && x.slide.text === 'I once was lost'), c.posts.map(x => x.ev + '/' + !!x.slide)); c.W.close(); }
  { // Preview first: NEXT is what Take puts up; opening another song to look at it changes nothing
    const c = page({}), X = c.W.ltShows, st = () => c.posts[c.posts.length - 1].stg.next || {}; await sleep(450);
    X.go('pa', 0); await sleep(260); X.open('pb'); await sleep(300); ok('Another presentation is opened only to look at: NEXT stays with the song', st().text === 'I once was lost', st());
    X.open('pa'); clicks(c.W, true); await sleep(40); X.step(1); await sleep(300); ok('A slide waits on Preview: that is what comes next', st().text === 'I once was lost' && c.posts[c.posts.length - 1].slide.text === 'Amazing grace', st());
    X.take(); await sleep(300); ok('...and after Take, the one after it', st().text === 'My chains are gone', st()); c.W.close(); }
  { const d = DOC({ timers: [] }), c = page({}, d), X = c.W.ltShows, n = () => c.posts.length, end = () => c.posts[n() - 1].stg; await sleep(450); X.go('pa', 0); await sleep(40);
    X.go('pb', 0); await sleep(260); ok('An announcement over a song: the platform still has the song, and what follows in it', end().next.text === 'I once was lost' && end().pres === 'Amazing Grace', end());
    const from = n(); for (let i = 0; i < 30; i++) { const e = X.doc(); e.pres[0].groups[0].slides[1].text = 'I once was lost' + 'x'.repeat(i + 1); X.set(e); await sleep(40); } const mid = n() - from; await sleep(600);
    ok('The next slide is being typed: told once it pauses, not at every key', mid <= 2 && end().next.text === 'I once was lost' + 'x'.repeat(30), [mid, end().next]); c.W.close(); }
  { // the platform's message doesn't come back when the app is started again days later
    const c = page({ stm: { on: true, text: 'Two minutes left' } }); await sleep(900); ok('The app is started again: an old message to the platform stays down', c.posts.length > 0 && c.posts.every(x => !x.stg || !x.stg.msg), c.posts.map(x => x.stg && x.stg.msg)); c.W.close(); }

  /* ---- ProPresenter on the stage: what it shows changes in one go, and F2 takes it down ---- */
  { let at = 1; const pp = (t) => t === '/v1/status/slide' ? { current: { text: 'Line ' + at, notes: 'note ' + at }, next: { text: 'Line ' + (at + 1) } } : t === '/v1/status/layers' ? { slide: true, media: true } : {};
    const cfg = (x) => Object.assign({ elements: [], conn: { host: '10.0.0.9', port: 1025, pollMs: 60 } }, x), o = boot({}, 'http://localhost:7777/output?screen=stg', { pp }); await sleep(60);
    o.es[0].onmessage({ data: JSON.stringify({ type: 'program', cfg: cfg() }) }); o.es[0].onmessage({ data: JSON.stringify({ type: 'show', state: state({ src: 'pp', stg: { next: null, pres: '', notes: '', timer: '', msg: '' } }) }) }); await sleep(500);
    const t0 = seen(o.D);
    ok('ProPresenter\'s slide, the next one and its notes are on the stage', /Line 1/.test(t0) && /Line 2/.test(t0) && /note 1/.test(t0), t0);
    const mixed = []; at = 2; for (let i = 0; i < 60; i++) { await sleep(8); const t = seen(o.D); if (/Line 1/.test(t) && /Line 3/.test(t) || /note 2/.test(t) && /Line 1/.test(t)) mixed.push(t); }
    ok('...and change together, never the next one before the slide', !mixed.length && /Line 2/.test(seen(o.D)) && /Line 3/.test(seen(o.D)), mixed[0] || seen(o.D));
    o.es[0].onmessage({ data: JSON.stringify({ type: 'program', cfg: cfg({ _clearLive: { n: Date.now(), kind: 'slide' } }) }) }); await sleep(500); const t2 = seen(o.D);
    ok('F2 takes ProPresenter\'s slide off the stage as well, though ProPresenter still has it', !/Line 2/.test(t2) && !/note/.test(t2), t2); o.W.close(); }

  /* ---- screen looks and switches, checked again ---- */
  { const c = page({}, DOC({ screens: [{ id: 'main' }, { id: 'sdi1', name: 'SDI', kind: 'sdi', dest: { device: 'x' } }, { id: 'obs2', name: 'Side', kind: 'obs' }, { id: 'proj', name: 'Projector', kind: 'display', dest: { display: '7' } }, { id: 'stg', name: 'Stage', kind: 'display', dest: { display: '1' }, role: 'stage', stage: STAGE() }] }), { desktop: true }), X = c.W.ltShows, S2 = (id) => X.doc().screens.find(s => s.id === id), say = () => (c.D.getElementById('shToast') || {}).textContent || ''; await sleep(450);
    X.slook('r:stream'); await sleep(20); ok('"Stream only" leaves SDI and a second OBS source on: they are the stream', !S2('sdi1').dark && !S2('obs2').dark && S2('proj').dark === true, X.doc().screens.map(s => s.id + ':' + !!s.dark));
    X.slook('r:usual'); const e = X.doc(); e.screens.forEach(s => { if (s.id !== 'stg') { s.show.props = false; } }); X.set(e); await sleep(20);
    const mix = json(X.doc().screens); X.slook('r:full'); await sleep(40); ok('A mix of your own is replaced by a ready-made look: the page says so', /mix/.test(say()), say());
    const bk = [...c.D.querySelectorAll('#shToast button')].find(b => /Put it back/.test(b.textContent)); bk && bk.click(); await sleep(30); ok('...and Put it back puts it back', !!bk && json(X.doc().screens) === mix);
    X.screens(); await sleep(80); const add = c.D.getElementById('shSlkAdd'); add.click(); await sleep(40); const inp = [...c.D.querySelectorAll('.lt-ask')].pop().querySelector('input'); inp.value = 'Baptism'; const go = [...[...c.D.querySelectorAll('.lt-ask')].pop().querySelectorAll('button')].find(b => /Save|OK|Add/.test(b.textContent)); go.click(); await sleep(900);
    const disk = () => (JSON.parse(c.W.localStorage.getItem('pplt.shows.v1')).slooks || []).map(l => l.name); ok('A screen look you save is on the disk at once', disk().join() === 'Baptism', disk());
    c.W.close(); }
  { const c = page({}, null, { desktop: true }), X = c.W.ltShows, b = () => c.D.getElementById('shRoomBtn'); await sleep(450); b().click(); await sleep(40); X.slook('r:stream'); await sleep(60); ok('The Room switch says when what is open is black', /black/.test(b().title) && b().classList.contains('part'), b().title);
    X.screens(); await sleep(60); const pic = [...c.D.querySelectorAll('.sh-dlg button')].find(b => /Projector/.test(b.textContent + b.title)); pic && pic.click(); await sleep(40); const k = [...c.D.querySelectorAll('.sh-dlg select')].find(s => [...s.options].some(o => o.value === 'sdi')); k.value = [...k.options].map(o => o.value).find(v => v !== 'display' && v !== 'sdi' && v !== 'obs') || 'obs'; k.onchange(); await sleep(40);
    ok('An open display given another job: its window is closed', c.disp.some(x => /^close proj/.test(x)) && !X.doc().screens.find(s => s.id === 'proj').on, c.disp);
    const key = () => c.D.dispatchEvent(new c.W.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })), n = () => c.D.querySelectorAll('.lt-ask').length; c.D.getElementById('shSlkAdd').click(); await sleep(30); const two = n(); key(); ok('Escape closes the box in front, and only that', two === 2 && n() === 1, [two, n()]); c.W.close(); }
  { const d = DOC(); d.screens.forEach(s => { if (s.id !== 'stg') s.show = { lower: true, slides: 'auto', media: true, ann: false, props: true, msgs: true }; }); const c = page({}, d); await sleep(450); c.W.ltShows.go('pb', 0); await sleep(40); const t = (c.D.getElementById('shToast') || {}).textContent || '';
    ok('A stage screen doesn\'t count when announcements are off everywhere', /off on every screen/.test(t), t); c.W.close(); }

  /* ---- this computer's own ---- */
  { const c = page({}, null), T2 = c.W.ltShows; await sleep(400); const parts = c.W.eval('SHOWS_SYNCED.slice()'); ok('Screens and screen looks stay on their own computer', parts.indexOf('screens') < 0 && parts.indexOf('slooks') < 0, parts.join());
    T2.addScreen({ name: 'New' }); T2.undo(); ok('...and Undo is for the show, not for them', T2.doc().screens.some(s => s.name === 'New')); c.W.close(); }

  console.log('\nSHOWS-SCREENS RESULT  pass=' + pass + '  fail=' + fail + '  ERRORS=' + (errors.length ? '\n - ' + errors.slice(0, 8).join('\n - ') : 'NONE'));
  process.exit(fail || errors.length ? 1 : 0);
})().catch(e => { console.log('**FAIL**  crashed: ' + (e && e.stack || e)); console.log('\nSHOWS-SCREENS RESULT  pass=' + pass + '  fail=' + (fail + 1)); process.exit(1); });
