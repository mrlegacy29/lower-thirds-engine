// SHOWS, timers: any number, by name, counted by each screen for itself.
//
// Checked here:
//   - the counting (down, down to a time, up; past zero or stopping there), and the names and
//     times a timer may have;
//   - {timer: Name} and {time} in the words of a message, a prop, a slide on a screen of its own
//     and one on a lower third: they count without anything being sent, never show their braces,
//     and count by the clock of the computer Shows runs on;
//   - start, pause, reset, from the tab and from the toolbar; what the outputs are SENT;
//   - renaming one changes the words that name it; delete and Undo; a restart keeps it running;
//   - messages: blanks filled in when one goes up (never up with one empty by a click, never
//     yesterday's), what can be put in the words, and one that takes itself down;
//   - the clock layer made in Builder finds them by name, and ProPresenter's too;
//   - an older version's library, and its copy in the cloud, lose nothing.
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + extra)); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const errors = [];
function boot(seed, o) {
  o = o || {}; const posts = [], es = [];
  const dom = new JSDOM(html, { url: 'http://localhost:7777/' + (o.at || ''), runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { es.push(this); setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = (m) => errors.push('alert: ' + m);
      w.fetch = (u, q) => { u = String(u); let j = {};
        if (/\/bin$/.test(u)) j = { files: [], dir: '/x' };
        if (/\/show$/.test(u)) { if (q && q.method === 'POST') posts.push(JSON.parse(q.body)); else if (o.show) j = o.show; }
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(j), text: () => Promise.resolve(JSON.stringify(j)) }); };
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
      w.console.error = (...a) => errors.push(a.join(' ').slice(0, 300));
      w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message));
      Object.keys(seed).forEach(k => w.localStorage.setItem(k, JSON.stringify(seed[k])));
    } });
  return { W: dom.window, D: dom.window.document, posts, es };
}
const DOC = (more) => Object.assign({ v: 1, folders: [],
  pres: [{ id: 'pa', name: 'Welcome', kind: 'song', groups: [{ id: 'g', name: 'Verse 1', slides: [{ id: 'a1', text: 'Starting in {timer: Service}' }, { id: 'a2', text: 'Welcome' }] }] }],
  playlists: [], themes: [], props: [{ id: 'o1', name: 'Clock', text: '{time}', pos: 'tr' }],
  msgs: [{ id: 'g1', text: 'Service in {timer: Service}' }, { id: 'g2', text: 'Gone {timer: Nobody}!' }],
  timers: [{ id: 't1', name: 'Service', kind: 'down', secs: 300 }, { id: 't2', name: 'Sermon', kind: 'up' }, { id: 't3', name: 'Doors', kind: 'to', at: '09:30' }],
  screens: [{ id: 'main', show: { lower: true, slides: 'theme', media: true } }] }, more || {});
const page = (ui, doc, o) => boot({ 'pplt.shows.v1': doc || DOC(), 'pplt.view.v1': 'shows', 'pplt.showsui.v1': Object.assign({ tab: 'library', pres: 'pa' }, ui || {}) }, o);

(async () => {
  let { W, D, posts } = page({ insp: 'timers' }), T = W.ltShows; await sleep(450);
  const $ = (id) => D.getElementById(id), q = (s) => D.querySelector(s), click = (n) => n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, detail: 1 }));
  const set = (n, v) => { n.value = v; n.dispatchEvent(new W.Event('change', { bubbles: true })); }, last = () => posts[posts.length - 1], sent = (id) => last().timers.find(t => t.id === id);
  const row = (id) => q('#shTmList [data-tm="' + id + '"]'), time = (id) => row(id).querySelector('.tm').textContent, words = () => q('#pgStage, #pgMon') ? D.getElementById('pgMon').textContent : '';

  // ---- the counting ----
  const secs = W.eval('(t,r,n)=>timerSecs(normTimer(t),r,n)'), norm = W.eval('normTimer'), txt = W.eval('timerText'), tok = W.eval('(s,l,n)=>showTokens(s,l,n)');
  ok('Down: what is left, and a new one is full', secs({ secs: 60 }, null, 5e6) === 60 && secs({ secs: 60 }, { r: 1, f: 5e6, b: 0 }, 5e6 + 12000) === 48);
  ok('It says 1:00 for its first second and 0:00 only at the end', secs({ secs: 60 }, { r: 1, f: 0, b: 0 }, 300) === 60 && secs({ secs: 60 }, { r: 1, f: 0, b: 0 }, 59300) === 1 && secs({ secs: 60 }, { r: 1, f: 0, b: 0 }, 60002) === 0);
  ok('Down stops at zero, or goes on below it', secs({ secs: 60 }, { r: 1, f: 0, b: 0 }, 75000) === 0 && secs({ secs: 60, over: true }, { r: 1, f: 0, b: 0 }, 75500) === -15);
  ok('Up, paused with time gone, then an hour on', secs({ kind: 'up' }, { r: 0, f: 0, b: 90.4 }, 9e9) === 90 && secs({ kind: 'up' }, { r: 1, f: 0, b: 90 }, 3600e3) === 3690);
  const at = new Date(2026, 11, 24, 16, 59, 0).getTime();
  ok('To a time of day; past it, zero or below', secs({ kind: 'to', at: '17:00' }, null, at) === 60 && secs({ kind: 'to', at: '16:58' }, null, at) === 0 && secs({ kind: 'to', at: '16:58', over: true }, null, at) === -60);
  ok('24:00 is the end of today', secs({ kind: 'to', at: '24:00' }, null, at) === 7 * 3600 + 60 && norm({ kind: 'to', at: '24:30' }).at === '11:00');
  ok('Said as 5:00, 1:05:30 and -0:15', txt(300) === '5:00' && txt(3930) === '1:05:30' && txt(-15) === '-0:15');
  ok('Odd values are put right', norm({ secs: 'x', kind: '??', name: '{bad}' }).secs === 300 && norm({ kind: '??' }).kind === 'down' && norm({ name: '{bad}' }).name === 'bad' && norm({ secs: 1e9 }).secs === 359999 && norm({ at: '7:05' }).at === '07:05');
  const L = [{ name: 'A b', kind: 'down', secs: 90 }, { name: 'Other', kind: 'down', secs: 5 }];
  ok('Words: by name whatever its capitals or spaces, the first with none, blank for no such timer', tok('x {timer: a B } y {Timer} z {timer: Nope}.', L, 0) === 'x 1:30 y 1:30 z .');
  ok('{time} is the time of day, and other braces are left alone', tok('{time} {verse}', L, at) === '4:59 PM {verse}');

  // ---- the tab ----
  ok('A tab of its own, on a second row', !!q('#shInsp > .seg [data-tab="timers"].on') && !!q('#shInsp > .seg .br'));
  ok('A row for each, with its time', time('t1') === '5:00' && time('t2') === '0:00' && row('t3').textContent.includes('Down to 9:30 AM'));
  ok('One that counts to a time has nothing to start', !row('t3').querySelector('.go') && !!row('t1').querySelector('.go'));
  T.toggle('msgs', 'g1', true); await sleep(40);
  ok('In a message the time shows, not the braces', words().includes('Service in 5:00'), words().slice(0, 200));
  let n = posts.length; click(row('t1').querySelector('.go')); await sleep(30);
  ok('Start is sent once, as when it started', posts.length === n + 1 && sent('t1').r === 1 && Math.abs(sent('t1').f - Date.now()) < 3000 && sent('t1').secs === 300);
  n = posts.length; await sleep(1300);
  ok('It counts on the screen, with nothing more sent', /Service in 4:5[89]/.test(words()) && posts.length === n, words().slice(0, 80) + ' ' + (posts.length - n));
  ok('...and in the tab, and in the toolbar', /4:5[89]/.test(time('t1')) && $('shTimer').textContent === time('t1') && $('shTimer').classList.contains('run') && row('t1').classList.contains('run'));
  click(row('t1').querySelector('.go')); await sleep(30); const held = time('t1'); await sleep(1100);
  ok('Pause holds it, there and on the outputs', time('t1') === held && sent('t1').r === 0 && sent('t1').b > 1 && words().includes(held));
  click($('shTimer')); await sleep(20); ok('The toolbar\'s clock starts the same one again', sent('t1').r === 1 && sent('t1').b > 1);
  click(row('t1').querySelectorAll('.sh-ib')[1]); await sleep(20); ok('Reset goes back to the top and keeps running', sent('t1').r === 1 && sent('t1').b === 0 && /^(5:00|4:59)$/.test(time('t1')));
  click(row('t2').querySelector('.go')); await sleep(20); ok('Two at once, each its own', sent('t1').r === 1 && sent('t2').r === 1 && T.ui().tmr === 't2');
  T.toggle('msgs', 'g2', true); await sleep(30); ok('A name no timer has: nothing in its place', words().includes('Gone !') && !words().includes('{'));
  T.toggle('props', 'o1', true); await sleep(30); ok('The time of day on a prop', /\d{1,2}:\d\d [AP]M/.test(words()));
  T.go('pa', 0); await sleep(40); ok('In a slide\'s own words', /Starting in (5:00|4:5\d)/.test(words()));
  T.clear('all'); await sleep(20); ok('Clear All takes the words down and leaves the timers running', sent('t1').r === 1 && !T.state().msgs.length);

  // ---- editing ----
  click(row('t1').querySelector('.pk')); await sleep(20);
  ok('A click on a row opens it below', $('shTmName').value === 'Service' && $('shTmLen').value === '5:00' && row('t1').classList.contains('sel'));
  set($('shTmLen'), '7'); await sleep(20); ok('7 is seven minutes', T.doc().timers[0].secs === 420 && $('shTmLen').value === '7:00' && sent('t1').secs === 420);
  set($('shTmLen'), '1:02:03'); ok('1:02:03 too', T.doc().timers[0].secs === 3723); set($('shTmLen'), '90s'); ok('...and 90s', T.doc().timers[0].secs === 90);
  set($('shTmLen'), 'soon'); ok('Words are refused and the length stays', T.doc().timers[0].secs === 90 && $('shTmLen').value === '1:30');
  set($('shTmName'), 'Start {of} service'); await sleep(20);
  ok('Renamed: the message and the slide that named it follow', T.doc().msgs[0].text === 'Service in {timer: Start of service}' && T.doc().pres[0].groups[0].slides[0].text === 'Starting in {timer: Start of service}', T.doc().msgs[0].text);
  T.undo(); await sleep(20); ok('One Undo puts the name and the words back', T.doc().timers[0].name === 'Service' && T.doc().msgs[0].text === 'Service in {timer: Service}');
  click(row('t1').querySelector('.pk')); set($('shTmName'), 'sermon'); await sleep(20); ok('No two with one name', T.doc().timers[0].name === 'sermon 2'); T.undo(); await sleep(20);
  $('shTmName').focus(); $('shTmName').value = 'half typ'; T.render(); await sleep(20); ok('A redraw keeps what is being typed', $('shTmName').value === 'half typ'); $('shTmName').value = 'Service';
  click([...D.querySelectorAll('#shInsp .seg button')].find(b => b.textContent === 'To a time')); await sleep(20);
  ok('Changed to count to a time', T.doc().timers[0].kind === 'to' && $('shTmAt').value === '11:00' && !$('shTmLen')); set($('shTmAt'), '00:00'); ok('A time is not saved while it is being typed', T.doc().timers[0].at === '11:00'); $('shTmAt').dispatchEvent(new W.Event('blur')); ok('Midnight is the end of today', T.doc().timers[0].at === '24:00'); T.undo(); T.undo(); await sleep(20);
  $('shTmOver').checked = true; $('shTmOver').dispatchEvent(new W.Event('change')); await sleep(10); ok('Keep counting past zero', T.doc().timers[0].over === true && sent('t1').over === true);
  click($('shTmShow')); await sleep(30); ok('Show on the screens uses the message that has it', T.live().msgs.join() === 'g1' && T.doc().msgs.length === 2 && /Take it off/.test($('shTmShow').textContent)); click($('shTmShow')); await sleep(20); ok('...and takes it down', !T.live().msgs.length);
  click(row('t2').querySelector('.pk')); await sleep(10); click($('shTmShow')); await sleep(20); ok('With none, a message is made', T.doc().msgs.length === 3 && T.doc().msgs[2].text === '{timer: Sermon}' && T.live().msgs.length === 1);
  click([...D.querySelectorAll('#shInsp .acts button')].find(b => b.textContent === 'Delete')); await sleep(20); ok('Deleted', T.doc().timers.length === 2 && !sent('t2')); T.undo(); await sleep(300); ok('Undo brings it back', T.doc().timers.length === 3 && !!sent('t2'));
  click($('shTmAdd')); await sleep(20); ok('New timer: five minutes, its name ready to type over', T.doc().timers.length === 4 && $('shTmName').value === 'Countdown' && D.activeElement === $('shTmName'));

  // ---- messages: blanks, inserts, coming down by themselves ----
  const blanks = W.eval('msgBlanks'), fill = W.eval('msgFill'), pp = W.eval('ppMsgText'), tab = (k) => click(q('#shInsp [data-tab="' + k + '"]')), msg = (id) => q('#shMsgsList [data-top="' + id + '"]'), type = (n, v) => { n.value = v; n.dispatchEvent(new W.Event('input', { bubbles: true })); };
  const enter = (n) => n.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  ok('Blanks: each once, never a timer, the time or {{bound data}}', blanks('{Child} to {room}, {child} {time} {timer} {timer: X} {{sheet}} {}').join() === 'Child,room');
  ok('Filled whatever its capitals; one left empty leaves nothing', fill('{Child} to { room }{{x}}', { child: 'Ava', room: '' }) === 'Ava to {{x}}');
  ok('ProPresenter\'s: a timer and a clock are ours, words are a blank', pp({ message: '{Name} in {Count}, {Now}', tokens: [{ name: 'Name', text: { text: '' } }, { name: 'Count', timer: { name: 'Service' } }, { name: 'Now', clock: {} }] }) === '{Name} in {timer: Service}, {time}');
  T.clear('all'); tab('msgs'); await sleep(20); click($('shMsgAdd')); await sleep(20); type($('shMsgText'), 'Parent of {child}, come to {room}'); $('shMsgText').dispatchEvent(new W.Event('change')); await sleep(30);
  const mid = T.doc().msgs[T.doc().msgs.length - 1].id; ok('Typing a blank brings a box for it', $('shFill0') && $('shFill0').placeholder === 'child' && $('shFill1').placeholder === 'room' && !$('shFill2'));
  ok('The list shows where the gaps are', msg(mid).querySelector('.nm').textContent === 'Parent of ____, come to ____');
  click(msg(mid)); await sleep(20); ok('A click with one empty goes to it, and nothing goes up', !T.live().msgs.length && D.activeElement === $('shFill0'));
  type($('shFill0'), 'Ava'); enter($('shFill0')); ok('Enter goes to the next one', D.activeElement === $('shFill1') && !T.live().msgs.length); type($('shFill1'), 'room 4'); enter($('shFill1')); await sleep(30);
  ok('...and from the last one it goes up, filled in', T.live().msgs.join() === mid && last().msgs[0].text === 'Parent of Ava, come to room 4' && words().includes('Parent of Ava, come to room 4'));
  type($('shFill1'), 'room 5'); await sleep(350); ok('Changed while it is up', last().msgs[0].text.endsWith('room 5')); ok('What was typed is not in the library', !JSON.stringify(T.doc()).includes('Ava'));
  click($('shFillGo')); await sleep(20); ok('Take it down', !T.live().msgs.length && $('shFillGo').textContent === 'Show it');
  $('shMsgText').setSelectionRange(0, 0); click($('shMsgIns')); await sleep(20); const item = (re) => [...D.querySelectorAll('.lt-ctx button, .ctx button, [role="menuitem"]')].find(b => re.test(b.textContent)); ok('Insert offers a blank, the time and each timer', !!item(/blank/) && !!item(/time of day/) && !!item(/Timer: Service/)); click(item(/time of day/)); await sleep(20);
  ok('...and puts it where the caret was', T.doc().msgs.find(m => m.id === mid).text.startsWith('{time}Parent'));
  ok('A message that stays has nothing extra saved', !('secs' in T.doc().msgs.find(m => m.id === mid))); set($('shMsgOff'), '10'); ok('Comes down after 10 seconds', T.doc().msgs.find(m => m.id === mid).secs === 10);
  const real = W.Date.now; click(msg(mid)); await sleep(300); ok('It says how long is left', /Comes down in 0:(10|9|09)/.test($('shMsgLeft').textContent) && T.live().msgs.length === 1, $('shMsgLeft').textContent);
  W.Date.now = () => real() + 11000; await sleep(320); ok('...then takes itself down', !T.live().msgs.length && !last().msgs.length && !msg(mid).classList.contains('live')); W.Date.now = real;
  const mui = T.ui(); tab('timers'); await sleep(10);

  // ---- restart ----
  const ui = T.ui(), f = Date.now() - 100000; ui.fill = { [mid]: mui.fill[mid], old: { at: Date.now() - 864e5, v: { child: 'Ben' } } }; ui.tr = { t1: { r: 1, f, b: 0 }, t2: { r: 1, f: Date.now() - 2 * 864e5, b: 0 }, t9: 'x' };
  ({ W, D, posts } = page(ui)); T = W.ltShows; await sleep(500);
  ok('After a restart it is still running, from when it started', T.ui().tr.t1.f === f && /^3:(1[5-9]|20)$/.test(D.querySelector('[data-tm="t1"] .tm').textContent), D.querySelector('[data-tm="t1"] .tm').textContent);
  ok('One left running for days is not', !T.ui().tr.t2 && !T.ui().tr.t9);
  ok('Blanks typed today are kept, yesterday\'s are not', T.ui().fill[mid].v.child === 'Ava' && !T.ui().fill.old);
  ok('The outputs are told again', posts.length > 0 && last().timers.find(t => t.id === 't1').f === f);
  ({ W, D, posts } = page({}, DOC({ timers: undefined }))); T = W.ltShows; await sleep(450);
  ok('An older library reads as before, with no timers and nothing sent', T.doc().timers.length === 0 && T.doc().msgs.length === 2 && posts.every(p => !(p.timers || []).length));
  click(D.getElementById('shTimer')); await sleep(30); ok('The toolbar\'s clock still works with none: it makes one that counts up', T.doc().timers.length === 1 && T.doc().timers[0].kind === 'up' && last().timers[0].r === 1);
  const merge = W.eval('(B,L,R)=>showsMerge(B,L,R)'), mine = DOC(), older = DOC(); delete older.timers;
  ok('An older computer\'s copy in the cloud doesn\'t wipe them', merge(W.eval('showsIndex')(mine), mine, older).timers.length === 3);

  // ---- the buttons that say what is up, and the mouse ----
  {
    const clockAt = (name) => { const c = JSON.parse(JSON.stringify(W.eval('createElement')('clock'))); c.id = 'ck'; c.vis = 'always'; c.content.mode = 'pptimer'; c.content.timerName = name; return c; };
    const layer = (ty, content) => { const c = JSON.parse(JSON.stringify(W.eval('createElement')(ty))); c.id = 'l-' + ty; c.vis = 'always'; c.source = { kind: 'manual' }; c.content = Object.assign({}, c.content, content); return c; };
    const d = DOC({ props: [{ id: 'o1', name: 'Clock', text: '{time}', pos: 'tr' }, { id: 'o2', name: 'Made', layers: [layer('text', { text: 'On in {timer: Service}' }), clockAt('Service')] }] });
    d.pres[0].groups[0].slides[0].layers = [layer('text', { text: 'Back in {timer: Service}' }), layer('name', { name: 'Ana, {timer: Service}', title: '{time}' })]; d.msgs[0].secs = 1; d.msgs.push({ id: 'g3', text: '{who} in {timer: Doors}' });
    ({ W, D, posts } = page({ insp: 'timers', tm: 't1' }, d)); T = W.ltShows; await sleep(450);
    const key = (k) => D.dispatchEvent(new W.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })), press = (n) => n.dispatchEvent(new W.MouseEvent('pointerdown', { bubbles: true, button: 0, buttons: 1 })), lift = (n) => n.dispatchEvent(new W.MouseEvent('pointerup', { bubbles: true, button: 0 }));
    click($('shTmShow')); await sleep(20); ok('Shown: the button takes it off', /Take it off/.test($('shTmShow').textContent) && $('shTmShow').classList.contains('live')); key('F1'); await sleep(40);
    ok('F1 takes it down, and the button says Show again', !T.live().msgs.length && $('shTmShow').textContent === 'Show on the screens' && !$('shTmShow').classList.contains('live'));
    click($('shTmShow')); await sleep(20); const b = $('shTmShow'); T.toggle('msgs', 'g1', false); b.dataset.up = '1'; click(b); await sleep(20); ok('A press on "Take it off" never puts one up', !T.live().msgs.length);
    click($('shTmShow')); await sleep(1500); ok('One that comes down by itself: the button follows', !T.live().msgs.length && $('shTmShow').textContent === 'Show on the screens');
    click(row('t3').querySelector('.pk')); await sleep(10); click($('shTmShow')); await sleep(20); ok('A message with a blank still empty isn\'t the one put up', T.live().msgs.length === 1 && T.live().msgs[0] !== 'g3' && /Starting in/.test(last().msgs[0].text)); T.clear('all');
    // leaving a box saves it, which redraws the column: not between a button going down and coming up
    click(row('t1').querySelector('.pk')); await sleep(10); const go = row('t1').querySelector('.go'); $('shTmLen').focus(); press(go); set($('shTmLen'), '7'); $('shTmLen').blur(); await sleep(20); ok('The column isn\'t redrawn under a button being pressed', go.isConnected && T.doc().timers[0].secs === 420);
    lift(go); click(go); await sleep(30); ok('...so the first click counts, and it is redrawn after', sent('t1').r === 1 && !go.isConnected && $('shTmLen').value === '7:00');
    press($('shTmList')); $('shTmList').dispatchEvent(new W.MouseEvent('pointermove', { bubbles: true, buttons: 0 })); T.render(); ok('A button let go of outside the window doesn\'t leave the column stuck', !!$('shTmName') && row('t1').isConnected);
    // delete and Undo
    const was = T.ui().tr.t1; click([...D.querySelectorAll('#shInsp .acts button')].find(x => x.textContent === 'Delete')); await sleep(20); ok('Deleted while it runs', !sent('t1')); T.undo(); await sleep(300); ok('Undo: it is running, from when it started', sent('t1') && sent('t1').r === 1 && sent('t1').f === was.f);
    // every kind of layer, and a new name
    T.go('pa', 0); await sleep(60); ok('A time counts in a name layer too, never its braces', /Ana, (7:00|6:5\d)/.test(words()) && /Back in (7:00|6:5\d)/.test(words()) && !/\{t/.test(words()), words().slice(0, 160)); const w0 = words(); await sleep(1300); ok('...and goes on by itself', words() !== w0);
    click(row('t1').querySelector('.pk')); await sleep(10); set($('shTmName'), 'Worship'); await sleep(40); const x = T.doc(), sl = x.pres[0].groups[0].slides[0].layers, pl = x.props[1].layers;
    ok('Renamed: the layers of a designed slide and prop follow, a clock too', sl[0].content.text === 'Back in {timer: Worship}' && sl[1].content.name === 'Ana, {timer: Worship}' && pl[0].content.text === 'On in {timer: Worship}' && pl[1].content.timerName === 'Worship', JSON.stringify([sl[0].content.text, sl[1].content.name, pl[1].content.timerName]));
    ok('...and a look that still says the old name finds it', tok('{timer: Service}', x.timers, 0) !== '' && tok('{timer: Nobody}', x.timers, 0) === '' && x.timers[0].aka.join() === 'Service'); T.clear('all');
    // a blank from another day, with the app left open
    tab('msgs'); await sleep(20); T.set(DOC({ msgs: [{ id: 'g5', text: 'Parent of {child}' }] })); await sleep(20); tab('msgs'); await sleep(10); click(msg('g5')); await sleep(10); type($('shFill0'), 'Ava'); const rn = W.Date.now; W.Date.now = () => rn() + 13 * 36e5; click(msg('g5')); await sleep(20);
    ok('A name typed yesterday is gone today, the app left open', !T.live().msgs.length && $('shFill0').value === ''); W.Date.now = rn;
  }
  // a slide's own words, in a layer that shows live names
  {
    const cfg2 = W.eval('()=>{ const e=createElement("name"); e.id="nm"; e.vis="always"; e.source={kind:"live"}; return JSON.parse(JSON.stringify(Object.assign(defaultConfig(),{elements:[e]}))); }')(), x = boot({ 'pplt.shows.v1': DOC(), 'pplt.view.v1': 'shows', 'pplt.showsui.v1': { tab: 'library', pres: 'pa' }, 'pplt.program.v2': cfg2, 'pplt.preview.v2': cfg2 }); await sleep(450);
    x.W.ltShows.go('pa', 0); await sleep(80); const t = x.D.getElementById('pgMon').textContent; ok('A slide with a timer on a live name layer: the time, not the braces', /Starting in 5:00/.test(t) && !/\{timer/.test(t), t.slice(0, 160)); x.W.close();
  }

  // ---- an output page: another computer's, its clock ten minutes fast ----
  const out = async (st, cfg) => { const x = boot({}, { at: 'output' }); await sleep(250); const say = (m) => x.es.forEach(s => s.onmessage && s.onmessage({ data: JSON.stringify(m) })); if (cfg) say({ type: 'program', cfg }); say({ type: 'show', state: st }); await sleep(60); return Object.assign(x, { say }); };
  const now = Date.now() - 600000, st = { v: 1, seq: 5, src: 'shows', slide: null, bg: null, msgs: [{ id: 'g1', text: 'In {timer: Service}' }], props: [], timers: [{ id: 't1', name: 'Service', kind: 'down', secs: 300, r: 1, f: now - 60000, b: 0 }], screens: [], themes: {}, now };
  let o = await out(st); ok('An output counts by the clock of the computer that runs Shows', /In (4:00|3:59)/.test(o.D.body.textContent), o.D.body.textContent.slice(-80)); await sleep(1200);
  ok('...and goes on by itself', /In 3:5[789]/.test(o.D.body.textContent)); const el = [...o.D.querySelectorAll('.t-text')].find(n => /In 3/.test(n.textContent)); ok('Its digits keep their width', el && el.style.fontVariantNumeric === 'tabular-nums');
  const clock = W.eval('()=>{ const c=createElement("clock"); c.id="k"; c.vis="always"; c.content.mode="pptimer"; c.content.timerName="service"; return JSON.parse(JSON.stringify(Object.assign(defaultConfig?defaultConfig():{}, {elements:[c]}))); }');
  let cfg = null; try { cfg = clock(); } catch (e) { errors.push('config: ' + e.message); }
  if (cfg) { o = await out(Object.assign({}, st, { msgs: [] }), cfg); ok('Builder\'s clock layer finds a Shows timer by name', /3:59|4:00/.test(o.D.body.textContent), o.D.body.textContent.slice(-80)); }

  console.log('\nSHOWS-TIMERS RESULT  pass=' + pass + '  fail=' + fail + '  ERRORS=' + (errors.length ? '\n  ' + errors.slice(0, 8).join('\n  ') : 'NONE'));
  process.exit(fail || errors.length ? 1 : 0);
})();
