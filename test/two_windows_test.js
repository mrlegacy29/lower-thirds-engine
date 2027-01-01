// TWO WINDOWS of the app on one computer (a second browser), and the line to the app's server.
//
// Checked here, with a pretend server that the windows share as they do the real one:
//   - opening a second window, with a library of its own, changes nothing that is on air, by itself or while
//     somebody works in it; a click or a change of what is up there does;
//   - what another window puts up or takes down is what every window shows, with its sound in one of them only;
//   - its timers and the scripture list as well, and every window keeps what is up for the next start;
//   - the line that says so at the top and in Check, and that it waits for a second look;
//   - the server was away and comes back with nothing: what this window had on air goes out once more, and only then;
//   - the app closed with a slide up: one button puts it back, and nothing comes back by itself;
//   - a message that comes down by itself keeps its time when the page is loaded again;
//   - a full storage: no box in the way of the next slide, a true sentence, and Check says it beforehand;
//   - a real screen is not called a browser tab, a lost file isn't "coming from the cloud", All on says which
//     screens have nowhere to go, a plugged-in display is offered by its name, and what a song does on the stream.
const fs = require('fs'), path = require('path'), { JSDOM } = require('jsdom');
const MARK = '  let presets=loadPresets();', html = fs.readFileSync(process.env.LT_HTML || path.join(__dirname, '..', 'lt.html'), 'utf8').replace(MARK, () => '  window.__ev=(c)=>eval(c);' + MARK);
let pass = 0, fail = 0; const errors = [];
const ok = (n, c, x) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || x === undefined ? '' : '   -> ' + (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 400))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < (ms || 5000);) { let x = false; try { x = await f(); } catch (e) {} if (x) return true; await sleep(20); } return false; };
const song = (id, name, n, more) => Object.assign({ id, name, kind: 'song', groups: Array.from({ length: n }, (_, i) => ({ id: id + 'g' + (i + 1), name: 'Verse ' + (i + 1), slides: [{ id: id + (i + 1), text: name + ' line ' + (i + 1) }] })) }, more || {});
const DOC = (more) => Object.assign({ v: 1, folders: [], themes: [], macros: [], audio: [], pres: [song('a', 'Amazing Grace', 5), song('b', 'Be Thou My Vision', 3)], playlists: [],
  props: [{ id: 'logo', name: 'Logo', layers: [] }], msgs: [{ id: 'm1', name: 'Parents', text: 'Parents to room {room}' }, { id: 'm2', name: 'Short', text: 'Back in a minute', secs: 20 }], timers: [{ id: 't1', name: 'Countdown', kind: 'down', secs: 300 }],
  screens: [{ id: 'main', show: { lower: true, slides: 'auto', media: 'pics', props: true, msgs: true, ann: true } }, { id: 'stage', name: 'Stage', role: 'stage', kind: 'display' }] }, more || {});

/* The pretend server: /show, /config, /status and the open lines, as relay.js has them */
function hub() {
  const H = { show: null, config: null, up: true, posts: [], lines: new Set(), kinds: { obs: 1 }, outs: 1, extra: 0 };
  const tell = (m) => H.lines.forEach(l => l.say(m));
  H.answer = (u, q) => { const post = q && q.method === 'POST', p = new URL(u, 'http://localhost:7777/').pathname;
    if (p === '/show') { if (!post) return H.show ? Object.assign({}, H.show, { now: Date.now() }) : {}; const st = JSON.parse(q.body); H.show = st; H.posts.push(st); tell({ type: 'show', state: Object.assign({}, st, { now: Date.now() }) }); return { ok: true }; }
    if (p === '/config') { if (!post) return H.config || {}; H.config = JSON.parse(q.body); tell({ type: 'program', cfg: H.config }); return { ok: true }; }
    if (p === '/status') return { ok: true, clients: H.outs, kinds: H.kinds, screens: {}, consoles: H.lines.size + H.extra, hasProgram: !!H.config, build: 'b' };
    if (p === '/bin') return { files: H.files || [], dir: '/x' }; return {}; };
  H.stop = () => { H.up = false; H.show = H.config = null; [...H.lines].forEach(l => l.cut()); }; H.start = () => { H.up = true; };
  // (as JSON: nothing of one window may reach the other by being the same object)
  H.source = (w, mine) => class { constructor() { this.readyState = 0; mine.push(this); this.go(); }
    go() { w.setTimeout(() => { if (this.readyState === 2) return; if (!H.up) { this.onerror && this.onerror(); w.setTimeout(() => this.go(), 300); return; } this.readyState = 1; H.lines.add(this); this.onopen && this.onopen(); this.say({ type: 'hello', build: 'b' }); if (H.config) this.say({ type: 'program', cfg: H.config }); if (H.show) this.say({ type: 'show', state: H.show }); }, 5); }
    say(m) { const s = JSON.stringify(m); w.setTimeout(() => { if (H.lines.has(this) && this.onmessage) this.onmessage({ data: s }); }, 2); }
    cut() { H.lines.delete(this); this.readyState = 0; this.onerror && this.onerror(); this.go(); } close() { this.readyState = 2; H.lines.delete(this); } };
  return H; }

const open = [];
function boot(H, o) { o = o || {}; let shut = false; const lines = [], alerts = [];
  const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
    w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} disconnect() {} }; w.EventSource = H.source(w, lines); w.requestAnimationFrame = (c) => w.setTimeout(c, 0);
    w.confirm = () => true; w.alert = (m) => alerts.push(String(m).slice(0, 90)); w.fetch = (u, q) => { if (!H.up || shut) return Promise.reject(new TypeError('no server')); const j = JSON.stringify(H.answer(String(u), q)); return new Promise(r => w.setTimeout(() => r({ ok: true, status: 200, json: () => Promise.resolve(JSON.parse(j)), text: () => Promise.resolve(j) }), 3)); };
    w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; }; ['play', 'pause', 'load'].forEach(k => { w.HTMLMediaElement.prototype[k] = () => Promise.resolve(); }); w.HTMLCanvasElement.prototype.getContext = () => null; w.URL.createObjectURL = () => 'blob:x';
    w.console.error = (...a) => { if (!shut && !/could not save/.test(a[0])) errors.push(a.join(' ').slice(0, 300)); }; w.addEventListener('error', (e) => { if (!shut) errors.push('uncaught: ' + e.message); });
    if (o.desk) w.ltDesktop = o.desk(w); if (o.win) o.win(w);
    const ls = o.ls || { 'pplt.shows.v1': JSON.stringify(o.doc || DOC()), 'pplt.view.v1': '"shows"', 'pplt.showsui.v1': JSON.stringify(Object.assign({ tab: 'library', pres: 'a', sel: 'a1' }, o.ui || {})) };
    Object.keys(ls).forEach(k => w.localStorage.setItem(k, ls[k])); Object.keys(o.ss || {}).forEach(k => w.sessionStorage.setItem(k, o.ss[k])); } });
  const W = dom.window, D = W.document, $ = (i) => D.getElementById(i), copy = (s) => { const r = {}; for (let i = 0; i < s.length; i++) r[s.key(i)] = s.getItem(s.key(i)); return r; };
  const P = { W, D, $, ev: (c) => W.__ev(c), T: () => W.ltShows, live: () => W.ltShows.live(), top: (k, id) => W.__ev('shToggleTop("' + k + '","' + id + '")'), all: (s) => [...D.querySelectorAll(s)], click: (n) => n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })), key: (k) => D.dispatchEvent(new W.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })),
    tile: (id) => D.querySelector('#shGrid .sh-tile[data-slide="' + id + '"]'), tap: async (id) => { if (!await until(() => P.tile(id))) throw new Error('no slide ' + id + ' on the page'); P.click(P.tile(id).querySelector('.sh-th')); await sleep(60); }, boxes: () => P.all('.modal-back, .tell-back, .sh-dlg, .dlg-back').filter(b => !b.querySelector('.ck-box')).map(b => b.textContent.slice(0, 80)).concat(alerts).join(), air: () => $('pgTitle').classList.contains('on'), lit: () => P.all('#shGrid .sh-tile.live').map(t => t.dataset.slide).join(), toast: () => (($('shToast') || {}).textContent || ''), bar: (id) => { const b = $(id); return b && b.style.display !== 'none' ? b.textContent : ''; },
    btn: (t, at) => [...(at || D).querySelectorAll('button')].find(b => b.textContent.trim() === t), menu: () => P.all('.ctx-it'), close: () => { shut = true; lines.forEach(l => l.close()); const s = { ls: copy(W.localStorage), ss: copy(W.sessionStorage) }; W.close(); open.splice(open.indexOf(P), 1); return s; } };
  P.ready = until(() => W.ltShows && D.querySelector('#shGrid')).then(() => sleep(400)); open.push(P); return P; }
const same = (H, was) => JSON.stringify(H.show) === was;
const onAir = (H) => ((H.show || {}).slide || {}).id || '';

const F1 = async () => {      // opening a second window
  const H = hub(), p = boot(H); await p.ready; await p.tap('a2'); p.top('props', 'logo'); await sleep(300); p.ev('shTmSet(shDoc.timers[0],{r:Date.now(),f:0,b:0})'); await sleep(3000);
  ok('A slide, a prop and a stage screen with its timer are on air', onAir(H) === 'a2' && H.show.props.length === 1 && H.show.timers.length === 1 && !!H.show.stg, [onAir(H), H.show && H.show.props, H.show && H.show.timers]);
  p.ev('program.elements=program.elements.slice(0,1); program.elements[0].name="Only this one"; bus.publish(program)'); await sleep(300); const was = JSON.stringify(H.show), cfg = JSON.stringify(H.config), n = H.posts.length;
  const two = boot(H, { doc: { v: 1, folders: [], pres: [song('z', 'Another song', 3)], playlists: [], props: [], msgs: [], timers: [], themes: [] }, ui: { pres: 'z', sel: 'z1' } }); await two.ready; await sleep(6000);
  ok('A second window with a library of its own opens: nothing that is on air changes', same(H, was), H.posts.slice(n).map(s => [s.ev, s.props.length, s.timers.length]));
  ok('The look on Program stays too', JSON.stringify(H.config) === cfg);
  two.ev('shEdit(()=>{ shDoc.pres[0].groups[0].slides[0].text="Other words"; }); shLiveText(); shPaintLive();'); two.ev('lpSay(); if(_looksTouch) _looksTouch();'); two.T().set(Object.assign(two.T().doc(), { timers: [{ id: 'tx', name: 'From the cloud', kind: 'down', secs: 60 }] })); await sleep(2500);
  ok('Working in it on something else, and what comes from the cloud, sends nothing either', same(H, was), H.posts.slice(n).map(s => [s.ev, s.props.length, s.timers.length]));
  await two.tap('z2'); await sleep(200); ok('A click in it goes on air, as always', onAir(H) === 'z2', onAir(H)); two.close();
  const three = boot(H); await three.ready; await three.tap('a1'); await sleep(200); three.top('msgs', 'm1'); await sleep(200); const four = boot(H); await four.ready; await sleep(1500); const k = H.posts.length;
  four.ev('shEdit(()=>{ shDoc.msgs[0].text="Parents to the lobby"; })'); await sleep(600); ok('A message that is up, changed in a second window: the change goes out', H.posts.length > k && /lobby/.test(JSON.stringify(H.show.msgs)) && onAir(H) === 'a1', [H.posts.length - k, H.show.msgs]);
  const m = H.posts.length; four.ev('shEdit(()=>{ const s=shFind(shPres("a"),"a1").s; s.text="New words"; }); shLiveSoon();'); await sleep(800); ok('So do the words of the slide that is up', H.posts.length > m && H.show.slide.text === 'New words', H.show.slide.text);
  four.close(); three.close(); p.close(); };

const F2 = async () => {      // every window shows what is up
  const H = hub(), p = boot(H), q = boot(H); await p.ready; await q.ready; await p.tap('a2'); await sleep(200);
  ok('A slide put up in one window is live in the other', q.live().slide === 'a2' && q.lit() === 'a2', [q.live().slide, q.lit()]); ok('And it says ON AIR there', p.air() && q.air(), [p.air(), q.air()]);
  ok('Only one window has the sound of a video', p.ev('shVsMine') === true && q.ev('shVsMine') === false);
  const n = H.posts.length; q.key('F2'); await sleep(200); ok('F2 in the second: the first says so too', !onAir(H) && !p.live().slide && p.lit() === '' && !p.air(), [p.live().slide, p.lit(), p.air()]); await sleep(1500); ok('It was sent once: the windows don\u2019t answer each other', H.posts.length === n + 1, H.posts.length - n);
  p.key('ArrowRight'); await sleep(200); ok('The right arrow in the first goes on from there', onAir(H) === 'a3' && q.lit() === 'a3', [onAir(H), q.lit()]);
  q.top('msgs', 'm1'); await sleep(200); ok('A message from the second shows as up in the first, over the same slide', p.live().msgs.join() === 'm1' && p.live().slide === 'a3' && p.lit() === 'a3', [p.live().msgs, p.live().slide]);
  ok('The sound went along to the window that sent last', p.ev('shVsMine') === false && q.ev('shVsMine') === true);
  p.top('msgs', 'm1'); await sleep(200); ok('The first can take it down', !H.show.msgs.length && !q.live().msgs.length && onAir(H) === 'a3', [H.show.msgs, q.live().msgs]);
  for (const [x, y] of [[p, q], [q, p]]) { x.click(x.tile('a4').querySelector('.sh-th')); await sleep(2); y.click(y.tile('a5').querySelector('.sh-th')); await sleep(1500); ok('Two clicks at almost the same moment: both windows and what is on air agree in the end', !!onAir(H) && p.live().slide === onAir(H) && q.live().slide === onAir(H), [onAir(H), p.live().slide, q.live().slide]); }
  for (const id of ['a1', 'a2', 'a3', 'a4', 'a5', 'a1']) p.click(p.tile(id).querySelector('.sh-th')); await sleep(600); ok('Many clicks in a row: the last one is up, in both', onAir(H) === 'a1' && p.live().slide === 'a1' && q.live().slide === 'a1', [onAir(H), p.live().slide, q.live().slide]);
  // what waits on Preview stays there
  q.ev('shUI.clickPv=true'); q.click(q.tile('a4').querySelector('.sh-th')); await sleep(100); p.click(p.tile('a2').querySelector('.sh-th')); await sleep(300); ok('What waits for Take in the second stays waiting', !!q.live().pend && q.live().pend.slide === 'a4' && q.live().slide === 'a2', [q.live().pend && q.live().pend.slide, q.live().slide]);
  // another library: it has no such song
  const z = boot(H, { doc: { v: 1, folders: [], pres: [song('z', 'Another song', 3)], playlists: [], props: [], msgs: [], timers: [], themes: [] }, ui: { pres: 'z', sel: 'z1' } }); await z.ready; const was = JSON.stringify(H.show); z.click(z.tile('z1').querySelector('.sh-th')); await sleep(300);
  ok('A song the first doesn\u2019t have: nothing of its own is marked live', p.lit() === '' && p.live().slide === 'z1' && p.air(), [p.lit(), p.live().slide, p.air()]); z.key('F2'); await sleep(300); ok('And down again', !p.live().slide && !p.air()); z.close(); ok('(the state was another one before)', was !== JSON.stringify(H.show)); q.close(); p.close(); };

const F2auto = async () => {      // slides that go on by themselves
  const doc = DOC({ pres: [song('a', 'Amazing Grace', 5, { adv: { s: 3, end: 'stop' } })], msgs: [{ id: 'm2', name: 'Short', text: 'Back', secs: 4 }] }), H = hub(), p = boot(H, { doc }), q = boot(H, { doc }); await p.ready; await q.ready; await sleep(4500);
  await p.tap('a1'); const n = H.posts.length; await sleep(4000); ok('Two windows open: the slides go on once, not twice', onAir(H) === 'a2' && H.posts.filter(s => s.slide && s.slide.id === 'a2' && s.ev === 'slide').length === 1 && q.lit() === 'a2', [onAir(H), H.posts.slice(n).map(s => s.ev + ' ' + (s.slide || {}).id), q.lit()]);
  p.close(); await sleep(9000); ok('The window that did it is closed: the other one goes on with it', /a[345]/.test(onAir(H)), onAir(H)); q.close(); };

const line = async () => {      // the line at the top, and Check
  const H = hub(), p = boot(H); await p.ready; await sleep(4500); ok('One window: no line', !p.bar('winAlert')); p.ev('shCheck()'); await sleep(300); ok('Nor in Check', !p.D.querySelector('[data-ck="two"]'));
  H.extra = 1; await until(() => p.D.querySelector('[data-ck="two"]') || p.bar('winAlert'), 1500); H.extra = 0; await sleep(4500); H.extra = 1; await sleep(1900); H.extra = 0; const flash = p.bar('winAlert'); await sleep(2100); ok('One look that counts two is no reason (a page being loaded again)', !flash && !p.bar('winAlert'), flash);
  H.extra = 1; await sleep(4600); ok('Two looks: the line says it', /This app is open in another window too\. What is clicked there goes on air as well\./.test(p.bar('winAlert')), p.bar('winAlert')); await until(() => p.D.querySelector('[data-ck="two"]'), 3000); const r = p.D.querySelector('[data-ck="two"]'); ok('And Check has it too', !!r && /open in another window too/.test(r.textContent), r && r.textContent);
  p.click(p.$('winAlert').querySelector('.oa-x')); ok('It can be put away', !p.bar('winAlert')); await sleep(4200); ok('And stays away', !p.bar('winAlert')); H.extra = 0; await sleep(2200); H.extra = 1; await sleep(4600); ok('Until another window is opened', !!p.bar('winAlert')); p.close(); };

const F5 = async () => {      // the server was away
  const H = hub(), p = boot(H); await p.ready; await p.tap('a2'); H.stop(); await sleep(500); await p.tap('a4'); await sleep(1000); ok('The server is away: a click doesn\u2019t reach it', !H.show && p.live().slide === 'a4'); H.start(); await sleep(4000);
  ok('It is back with nothing: what the console says is on air goes out again', onAir(H) === 'a4', H.show); ok('And the look on Program', !!H.config); const n = H.posts.length; await sleep(5000); ok('Once', H.posts.length === n, H.posts.length - n);
  // somebody else has put something up meanwhile
  H.stop(); await sleep(300); H.show = Object.assign({}, H.posts[0], { v: 1, seq: Date.now() + 50, slide: null, src: 'pp', ev: 'pp', props: [], msgs: [] }); const k = H.posts.length; H.start(); await sleep(4000); ok('A server that already has something is left alone', H.posts.length === k && !onAir(H), H.posts.length - k); p.close();
  const H2 = hub(), a = boot(H2), b = boot(H2); await a.ready; await b.ready; await a.tap('a2'); H2.stop(); await sleep(400); H2.start(); await sleep(4000); ok('With two windows open only the one that put it up sends it', H2.posts.filter(s => s.slide && s.slide.id === 'a2').length === 2 && onAir(H2) === 'a2', H2.posts.map(s => s.ev + (s.slide || {}).id)); a.close(); b.close(); };

const I1 = async () => {      // the app closed with a slide up
  const H = hub(), p = boot(H); await p.ready; await p.tap('a3'); await sleep(200); const kept = p.close(); H.show = H.config = null;
  const q = boot(H, { ls: kept.ls }); await q.ready; ok('The app is opened again: nothing is on air by itself', !onAir(H) && !q.live().slide, onAir(H)); ok('It says what was up', /^Amazing Grace, Verse 3 was on air when the app closed\.Put it back/.test(q.bar('backAlert')), q.bar('backAlert'));
  const n = H.posts.length, b = q.btn('Put it back'); if (b) q.click(b); await sleep(300); ok('One click: it is up again, and the line is gone', onAir(H) === 'a3' && q.lit() === 'a3' && !q.bar('backAlert') && H.posts.slice(n).filter(s => s.ev === 'slide').length === 1, [onAir(H), q.bar('backAlert')]); q.key('ArrowRight'); await sleep(200); ok('The right arrow goes on from there', onAir(H) === 'a4', onAir(H)); const k2 = q.close();
  const again = async (ls, name, want, more) => { H.show = null; const w = boot(H, { ls }); await w.ready; if (more) await more(w); ok(name, !!w.bar('backAlert') === want, w.bar('backAlert')); w.close(); };
  await again(k2.ls, '(offered)', true); await again(k2.ls, 'Something else goes up: it isn\u2019t offered any more', false, (w) => w.tap('a1'));
  const live = (fn) => { const o = Object.assign({}, k2.ls), s = JSON.parse(o['pplt.showlive.v1']); fn(s, o); o['pplt.showlive.v1'] = JSON.stringify(s); return o; };
  await again(live(s => { s.at -= 16 * 60000; }), 'Sixteen minutes old: not offered', false); await again(live((s, o) => { const d = JSON.parse(o['pplt.shows.v1']); d.pres = d.pres.filter(x => x.id !== 'a'); o['pplt.shows.v1'] = JSON.stringify(d); }), 'Deleted since: not offered', false);
  await again(live(s => { s.slide = null; s.ev = 'clear'; }), 'Nothing was up: not offered', false); };

const F9 = async () => {      // a message that comes down by itself
  const H = hub(), p = boot(H); await p.ready; await p.tap('a1'); p.top('msgs', 'm2'); await sleep(12000); ok('A message with 20 seconds is up', H.show.msgs.length === 1); const k = p.close(), q = boot(H, { ls: k.ls, ss: k.ss }); await q.ready; ok('The page is loaded again: it is still up', H.show.msgs.length === 1 && q.live().msgs.join() === 'm2', q.live().msgs);
  await sleep(4000); ok('It hasn\u2019t come down too early', H.show.msgs.length === 1); await sleep(5000); ok('And comes down when it was going to', !H.show.msgs.length, H.show.msgs); q.close(); };

const F3 = async () => {      // the app's own storage is full
  const H = hub(), p = boot(H); await p.ready; await p.tap('a1'); const S = p.W.Storage.prototype, real = S.setItem; let full = true, skip = /$^/; S.setItem = function (k, v) { if (full && !skip.test(k)) { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; } return real.call(this, k, v); };
  await p.tap('a2'); await sleep(300); ok('Storage full: the slide goes up, with no box in the way', onAir(H) === 'a2' && !p.boxes(), [onAir(H), p.boxes()]); p.key('ArrowRight'); await sleep(200); ok('And the right arrow goes on', onAir(H) === 'a3', onAir(H));
  ok('What is only remembered (what is up, which slide is open) is not worth a word', !/last change/.test(p.toast()), p.toast());
  p.ev('lsSet(LS_PREVIEW,{elements:[]})'); await sleep(100); ok('A change that isn\u2019t kept: one true line', /^This computer couldn.t save your last change\. What is on air is fine\./.test(p.toast()) && !/picture/.test(p.toast()) && !p.boxes(), [p.toast(), p.boxes()]);
  p.$('shToast') && p.$('shToast').remove(); p.ev('lsSet(LS_PREVIEW,{elements:[]})'); full = false; p.ev('lsSet(LS_PROGRAM,{elements:[]})'); full = true; p.ev('lsSet(LS_PREVIEW,{elements:[]})'); await sleep(100); ok('Not at every change, also when one could be saved in between', !/last change/.test(p.toast()), p.toast());
  p.ev('shCheck()'); await sleep(200); const r = () => p.D.querySelector('[data-ck="store"]'); ok('Check says it in red, with the way to the looks', !!r() && r().classList.contains('bad') && /couldn.t save your last change/.test(r().textContent) && !!p.btn('Looks', r()), r() && r().outerHTML.slice(0, 300));
  full = false; p.ev('lsSet(LS_PREVIEW,{elements:[]}); shSaveUI(); lsSet("pplt.cal.v1",{done:{},at:0}); ckPaint()'); await sleep(100); ok('It can be saved again: gone from Check', !r(), r() && r().textContent); p.close();
  const q = boot(hub()); await q.ready; q.W.Storage.prototype.setItem = function () { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; }; q.ev('lsSet(LS_PRESETS,{folders:[{items:[{config:{src:"data:image/png;base64,AAAA"}}]}]})'); await sleep(100); ok('A look with a picture inside it: the picture is named', /picture or video inside it/.test(q.toast()), q.toast()); q.close(); };

const I3 = async () => {      // nearly full
  const H = hub(), p = boot(H); await p.ready; p.ev('shCheck()'); await sleep(200); const r = () => p.D.querySelector('[data-ck="store"]'); ok('Room enough: no line about it', !r()); p.ev('LS_KEEP=Storage.prototype.getItem; Storage.prototype.getItem=function(k){ return k==="big"?"x".repeat(4600000):LS_KEEP.call(this,k); }; localStorage.setItem("big","x"); ckPaint()'); await sleep(100);
  ok('Over nine tenths: Check says so beforehand', !!r() && r().classList.contains('warn') && /storage is almost full/.test(r().textContent) && /New looks may not be saved/.test(r().textContent), r() && r().textContent); p.close(); };

const F4 = async () => {      // OBS is not there, other outputs are
  const say = async (kinds, outs) => { const H = hub(); H.kinds = kinds; H.outs = outs; const p = boot(H); await p.ready; await until(() => p.bar('obsAlert'), 5000); const t = p.$('obsAlert') ? p.$('obsAlert').querySelector('.oa-t').textContent.trim() : '', pill = (p.$('obsPill') || p.$('opObsTxt') || {}).textContent, outsT = p.ev('outsText(obsView(_obsState))'); p.close(); return [t, outsT, pill]; };
  const a = await say({ obs: 0, browser: 0, display: 1 }, 1); ok('A projector is open: no browser tab is spoken of', a[0] === 'OBS isn\u2019t connected. Your other screens are working.'.replace('\u2019', "'"), a); ok('And it is counted as a display', /display/.test(a[1]) && !/browser/.test(a[1]), a[1]);
  const b = await say({ obs: 0, browser: 1, net: 2 }, 3); ok('Screens over Wi-Fi: the same', /Your other screens are working/.test(b[0]) && /2 Wi-Fi screens/.test(b[1]), b); const c = await say({ obs: 0, browser: 1 }, 1); ok('A browser tab alone is still called one', /^Only a browser tab/.test(c[0]), c); };

const F6 = async () => {      // a file that is gone
  const at = async (cloud) => { const H = hub(), p = boot(H); await p.ready; await until(() => p.ev('!!binLocal')); p.ev('binIdx.items=[{id:"i1",file:"00000000000000aa.jpg",name:"Sunrise",kind:"image",bytes:10}]; binLocal=new Map(); binXfer.cloud=' + cloud + '; shBinGrid()'); const say = [], put = (k) => say.push(p.toast() + '|' + p.boxes());
    const tile = p.all('.sh-m').find(b => /Sunrise/.test(b.textContent)); say.push(tile ? (tile.querySelector('.aw') || {}).textContent : 'no tile'); p.click(tile); await sleep(50); put(); p.close(); return say; };
  const a = await at(false); ok('No cloud: the tile says Missing', a[0] === 'Missing', a); ok('And the click says what to do', /\u201cSunrise\u201d isn.t on this computer any more\. Import it again, or choose another\./.test(a[1]) && !/cloud/.test(a[1]), a[1]);
  const b = await at(true); ok('Signed in to the cloud: on its way, as before', b[0] === 'Coming from the cloud' && /still coming from the cloud/.test(b[1]), b);
  // the same words wherever the file is asked for
  const p = boot(hub()); await p.ready; const bad = html.split('\n').filter(l => /(still|text:")\s?coming from the cloud/i.test(l) && !/binGone\(\)|else if\(away\.length\)/.test(l)); ok('Nowhere else does it speak of the cloud without asking first', !bad.length, bad.map(l => l.trim().slice(0, 120))); p.close(); };

const MON = [{ id: 1, label: 'Built-in Display', width: 1512, height: 982, x: 0, y: 0, primary: true }, { id: 2, label: 'EPSON PJ', width: 1920, height: 1080, x: 1512, y: 0 }, { id: 3, label: 'LG TV', width: 3840, height: 2160, x: 3432, y: 0 }, { id: 4, label: 'Front wall', width: 1920, height: 1080, x: 9000, y: 0, pp: true }];
const desk = (C) => () => ({ isDesktop: true, cast: { sound() {} }, displays: { list: () => Promise.resolve(JSON.parse(JSON.stringify(C.mon || MON))), open: (r) => { C.opened.push(r.screen + '>' + r.display); return Promise.resolve({ ok: true }); }, close: () => Promise.resolve({ ok: true }), onChange() {}, on() {} } });
const SCR = [{ id: 'main', name: 'Stream', show: { lower: true, slides: 'auto', media: 'pics', props: true, msgs: true, ann: true } }, { id: 'w1', name: 'Side wall', kind: 'display' }, { id: 'w2', name: 'Platform', kind: 'display' }, { id: 'w3', name: 'Screen 6', kind: 'display' }];
const show = (id) => 'shScrAt="' + id + '"; shScreensDialog()';

const F8 = async () => {      // All on
  const C = { opened: [] }, p = boot(hub(), { doc: DOC({ screens: SCR }), desk: desk(C) }); await p.ready; p.ev(show('main')); await until(() => p.$('shOutOn')); await sleep(60); const sum = () => p.$('shOutSum').textContent;
  ok('Before: nothing about displays', sum() === 'Nothing is going out', sum()); p.click(p.$('shOutOn')); await sleep(200); ok('All on: the window itself says which screens have no display', sum() === 'Nothing is going out. 3 screens have no display yet: Side wall, Platform, Screen 6.', sum()); ok('And nothing behind it claims that everything is on', !/Everything/.test(p.toast()), p.toast());
  p.ev('shEdit(()=>{ shScrBy("w1").dest={display:"2"}; }); shWaysPaint()'); await sleep(50); ok('One has a display now: two are left', /2 screens have no display yet: Platform, Screen 6\./.test(sum()), sum()); p.click(p.$('shOutOn')); await sleep(200); ok('That one opens, the others are still named', C.opened.join() === 'w1>2' && /2 screens have no display yet/.test(sum()), [C.opened, sum()]); p.close(); };

const I1look = async () => {      // what is plugged in, by its name
  const C = { opened: [] }, p = boot(hub(), { doc: DOC({ screens: SCR.slice(0, 1).concat([{ id: 'tv', name: 'Foyer', kind: 'display', dest: { display: '3' } }]) }), desk: desk(C) }); await p.ready; p.ev(show('main')); await until(() => p.$('shScrAdd')); await sleep(100); p.click(p.$('shScrAdd')); await sleep(50); const it = () => p.menu().map(x => x.textContent.trim());
  ok('Add screen: the projector stands first, by name and size', /^EPSON PJ, 1920 \u00d7 1080/.test(it()[0]), it()); ok('Under a heading of its own', /Plugged in now/.test(p.menu()[0].parentElement.textContent)); ok('Without the display this window is on and the one that is in use', !it().some(x => /Built-in|LG TV/.test(x)), it());
  const pp = p.menu().find(x => /Front wall/.test(x.textContent)); ok('The one ProPresenter uses is marked and can\u2019t be picked', !!pp && /ProPresenter/.test(pp.textContent) && (pp.disabled || pp.getAttribute('aria-disabled') === 'true'), pp && pp.outerHTML.slice(0, 200)); ok('Room screen is still there', it().some(x => /^Room screen/.test(x)), it());
  p.click(p.menu()[0]); await sleep(60); const s = p.T().doc().screens[2]; ok('One click: a screen with its name and its display', !!s && s.name === 'EPSON PJ' && s.dest.display === '2' && s.kind === 'display', s); ok('Nothing opens by itself', !C.opened.length && !s.on, C.opened); p.click(p.$('shScrAdd')); await sleep(50); ok('It isn\u2019t offered twice', !it().some(x => /EPSON/.test(x)), it()); p.close();
  const C2 = { opened: [], mon: MON.slice(0, 1) }, q = boot(hub(), { desk: desk(C2) }); await q.ready; q.ev(show('main')); await until(() => q.$('shScrAdd')); await sleep(100); q.click(q.$('shScrAdd')); await sleep(50); ok('Nothing plugged in: the menu is as it was', /^Room screen/.test(q.menu()[0].textContent) && !/Plugged in now/.test(q.menu()[0].parentElement.textContent), q.menu().map(x => x.textContent)); q.close(); };

const F3look = async () => {      // what a song does on the stream
  const H = hub(), p = boot(H, { doc: DOC({ screens: SCR.slice(0, 2) }) }); await p.ready; p.ev('program.elements=[]'); await p.tap('a1'); const was = JSON.stringify(H.show); p.ev(show('main')); await until(() => p.$('shScrSays')); await sleep(60);
  ok('The stream\u2019s card says what a song does', /Songs with no template fill the stream\. Pick a template to put them low on the screen\./.test(p.$('shScrSays').textContent), p.$('shScrSays').textContent); const b = p.$('shScrTpl'); ok('With a button', !!b && /^Choose a template/.test(b.textContent)); if (b) p.click(b); await sleep(50); ok('That opens the templates for the presentation that is open', p.menu().some(x => /No template/.test(x.textContent)), p.menu().map(x => x.textContent)); ok('Nothing on air changes', same(H, was));
  p.ev('shScrAt="w1"'); p.ev(show('w1')); await sleep(60); ok('Not on a screen in the room', !p.all('#shScrTpl').length || p.all('#shScrSays').pop().textContent.indexOf('fill the stream') < 0); ok('The ready choice says it too', /A song needs a template for that, or it goes up large/.test(p.ev('JSON.stringify(shSlooks().map(x=>x.title||x.say||x))')), 'not there');
  p.ev('program.elements=[Object.assign(createElement("text"),{visible:true,source:{kind:"live"}})]'); p.ev(show('main')); await sleep(60); ok('A look with a place for songs: no such line', !/fill the stream/.test(p.all('#shScrSays').pop().textContent), p.all('#shScrSays').pop().textContent); p.close(); };

const F10 = async () => {      // what the second window knows when it takes over
  const bd = song('bb', 'John 3', 1, { kind: 'scripture' }); bd.groups[0].slides = [{ id: 'bb1', text: 'For God so loved the world\nJohn 3:16 KJV' }]; const doc = DOC(); doc.pres.push(bd); const H = hub(), p = boot(H, { doc }), q = boot(H, { doc }); await p.ready; await q.ready; await p.tap('a2');
  p.ev('shTmStart(shTmById("t1"))'); await sleep(1300); p.top('msgs', 'm1'); await sleep(200); const left = (w) => w.ev('shTmSecs(shDoc.timers[0])'), a = left(p), b = left(q); ok('A timer that runs in one window runs in the other, at the same time', a < 300 && Math.abs(a - b) < 1.2, [a, b]);
  q.top('props', 'logo'); await sleep(200); const r = H.show.timers.find(t => t.id === 't1'); ok('...and what the other one puts up next doesn\u2019t set it back', !!r && !!r.r && Math.abs(left(p) - left(q)) < 1.2, r);
  const kept = JSON.parse(q.W.localStorage.getItem('pplt.showlive.v1') || '{}'); await p.tap('a4'); await sleep(200); const k2 = JSON.parse(q.W.localStorage.getItem('pplt.showlive.v1') || '{}'); ok('The second window keeps what is up as well, for when it is closed last', (k2.slide || {}).id === 'a4', [(kept.slide || {}).id, (k2.slide || {}).id]);
  // the list, put back in one window
  p.ev('shGo("bb",0,{now:true})'); await sleep(150); p.ev('shGo("a",0,{now:true})'); await sleep(200); const ll = (w) => w.ev('liveLog.map(x=>x.ref).join()'); p.ev('liveLog.length||pushLog("John 3:16","KJV"); liveLog.length=1'); q.ev('liveLog.length=0'); await sleep(600); p.key('F1'); await sleep(300); const nb = p.btn('Put it back', p.$('shToast') || p.D.body); if (nb) p.click(nb); await sleep(300); ok('The scripture list that is put back in one window is there in the other', ll(p) === 'John 3:16' && ll(q) === 'John 3:16' && onAir(H) === 'a1', [ll(p), ll(q), onAir(H)]); q.close(); p.close(); };

(async () => {
  const all = { F1, F2, F2auto, line, F5, I1, F9, F3, I3, F4, F6, F8, I1look, F3look, F10 }, only = process.env.ONLY ? process.env.ONLY.split(',') : Object.keys(all);
  for (const k of only) { try { await all[k](); } catch (e) { ok(k + ' ran to its end', false, String(e && e.stack || e)); } open.slice().forEach(p => p.close()); }
  ok('No errors on the pages', !errors.length, [...new Set(errors)].slice(0, 6)); console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
