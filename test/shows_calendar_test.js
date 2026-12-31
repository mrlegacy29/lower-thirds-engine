// SHOWS, what is done by itself: the calendar, folders of macros and props, timers that change color,
// and the steps that go with them.
//
// Checked here:
//   - the sums: when something on the calendar is due, next and last, days left out, the last day, the clocks changing;
//   - it is done on time, once, by the computers told to and by no other; late or missed, it asks;
//   - its window: a new one, once and every week, the list, one left empty;
//   - a macro when the app opens, and not when it starts again;
//   - folders: made, moved into, folded, deleted; of props only one at a time;
//   - props and messages that come down by themselves, with their own transition, a message in a theme;
//   - timers: all at once, more or less time, the color as time runs low, on a page too;
//   - the new steps, by themselves and in the menus.
process.env.TZ = 'America/Denver';
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), errors = [], near = (a, b, d) => Math.abs(a - b) <= (d || .01);
const until = async (f, ms) => { const t = Date.now(); while (!f() && Date.now() - t < (ms || 3000)) await sleep(20); return !!f(); };
function boot(seed, url, before) {
  const posts = [], es = [], dom = new JSDOM(html, { url: url || 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} disconnect() {} };
      w.EventSource = class { constructor(u) { this.url = u; es.push(this); setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => { errors.push('it asked'); return true; }; w.alert = (m) => errors.push('alert: ' + m);
      w.fetch = (u, q) => { u = String(u); let j = {}; if (/\/bin$/.test(u)) j = { files: [], dir: '/x' }; if (/\/show$/.test(u) && q && q.method === 'POST') posts.push(JSON.parse(q.body));
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(j), text: () => Promise.resolve(JSON.stringify(j)) }); };
      if (url) { w.innerWidth = 1000; w.innerHeight = 800; const px = (n, k, d) => { const v = parseFloat(n.id === 'output-root' ? n.style[k] : ''); return isFinite(v) ? v : d; };
        Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { get() { return px(this, 'width', w.innerWidth); } }); Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', { get() { return px(this, 'height', w.innerHeight); } }); }
      w.HTMLCanvasElement.prototype.getContext = function () { const c = this; return c._x || (c._x = new Proxy({ texts: [], fillText(t) { this.texts.push(t); }, measureText: () => ({ width: 100 }), createLinearGradient: () => ({ addColorStop() {} }) }, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } })); };
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
      w.console.error = (...a) => { const m = a.join(' ').slice(0, 300); if (!/getContext/.test(m)) errors.push(m); }; w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message));
      Object.keys(seed || {}).forEach(k => w.localStorage.setItem(k, typeof seed[k] === 'string' ? seed[k] : JSON.stringify(seed[k]))); if (before) before(w);
    } });
  return { W: dom.window, D: dom.window.document, posts, es };
}
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const DOC = (o) => Object.assign({ v: 1, folders: [], themes: [{ id: 't1', name: 'Blue', size: 80, color: '#00FFFF' }], playlists: [{ id: 'l1', name: 'Sunday', items: [{ id: 'h1', kind: 'header', name: 'Before' }, { id: 'i0', kind: 'pres', ref: 'pb', hid: true }, { id: 'i1', kind: 'pres', ref: 'pa' }] }, { id: 'l2', name: 'Empty', items: [] }],
  pres: [{ id: 'pa', name: 'Song', kind: 'song', theme: 't1', groups: [{ id: 'g1', name: 'Verse 1', slides: [{ id: 'a1', text: 'first words' }, { id: 'a2', text: 'second words' }] }] }, { id: 'pb', name: 'Other', groups: [{ id: 'g2', name: 'G', slides: [{ id: 'b1', text: 'other' }] }] }],
  props: [{ id: 'p1', name: 'Left', text: 'L', pos: 'tl' }, { id: 'p2', name: 'Right', text: 'R', pos: 'tr' }, { id: 'p3', name: 'Free', text: 'F' }], msgs: [{ id: 'm1', text: 'Car lights' }],
  timers: [{ id: 'c1', name: 'Countdown', kind: 'down', secs: 300 }, { id: 'c2', name: 'Sermon', kind: 'down', secs: 1800, over: true }, { id: 'c3', name: 'Elapsed', kind: 'up' }, { id: 'c4', name: 'Eleven', kind: 'to', at: '11:00' }],
  macros: [{ id: 'x1', name: 'Doors', steps: [{ do: 'prop', id: 'p3', on: true }] }, { id: 'x2', name: 'Close', steps: [{ do: 'clear', what: 'all' }] }], screens: [{ id: 'main' }, { id: 'room', name: 'Room', kind: 'net', show: { slides: 'theme', props: true, msgs: true } }] }, o);
const SEED = (o, ui) => ({ 'pplt.shows.v1': DOC(o), 'pplt.view.v1': '"shows"', 'pplt.showsui.v1': Object.assign({ insp: 'macros' }, ui) });

(async () => {
  /* ---- the sums ---- */
  { const { W } = boot(SEED()); await sleep(350); const E = (s) => W.eval(s), T = W.ltShows, N = E('normCal'), at = (...a) => new Date(...a).getTime(), J = JSON.stringify;
    const wk = N({ id: 'a', name: 'Lobby', t: '08:30', w: [3, 0, 0, 9, 'x'], steps: [{ do: 'list', id: 'l1' }, { do: 'nonsense of 2030' }, null] }), one = N({ id: 'b', t: '16:30', d: '2026-12-24' });
    ok('Every week: its days in order, once each; a step from a newer version is kept', J(wk.w) === '[0,3]' && wk.on && wk.t === '08:30' && wk.steps.length >= 1 && !('d' in wk), wk);
    ok('Once: its day; a time that makes no sense is ten o\'clock', one.d === '2026-12-24' && !('w' in one) && N({ t: '27:80' }).t === '10:00' && /^20\d\d-/.test(N({ d: 'x' }).d));
    const next = E('calNext'), last = E('calLast'), wed = at(2026, 11, 23, 8, 30);
    ok('The next time, from Tuesday: Wednesday', next(wk, at(2026, 11, 22, 15)) === wed); ok('...from that very moment: Sunday', next(wk, wed) === at(2026, 11, 27, 8, 30)); ok('...and the last one is it', last(wk, wed) === wed && last(wk, wed - 1) === 0);
    ok('Yesterday evening still counts as the last one, two days ago doesn\'t', last(one, at(2026, 11, 25, 3)) === at(2026, 11, 24, 16, 30) && last(one, at(2026, 11, 26, 3)) === 0);
    ok('Once: next is there, then nothing', next(one, at(2026, 11, 1)) === at(2026, 11, 24, 16, 30) && next(one, at(2026, 11, 24, 16, 30)) === 0);
    ok('A day left out, and a last day', next(N({ t: '08:30', w: [0, 3], skip: ['2026-12-23'] }), at(2026, 11, 22, 15)) === at(2026, 11, 27, 8, 30) && next(N({ t: '08:30', w: [0, 3], to: '2026-12-23' }), wed) === 0);
    const dst = N({ t: '02:30', w: [0] }), a = next(dst, at(2027, 2, 13)); ok('The night the clocks go forward it is still done, an hour later', new Date(a).getDate() === 14 && [2, 3].indexOf(new Date(a).getHours()) >= 0 && next(dst, a) === at(2027, 2, 21, 2, 30), new Date(a).toString());
    ok('Nothing of the calendar runs on a computer that wasn\'t told to', !T.ui().cal);
    const mid = N({ t: '23:59', s: 50, d: '2026-12-31' }); ok('To the second: ten seconds before midnight', mid.s === 50 && next(mid, at(2026, 11, 31, 23, 59, 49)) === at(2026, 11, 31, 23, 59, 50) && last(mid, at(2026, 11, 31, 23, 59, 49)) === 0 && last(mid, at(2027, 0, 1, 0, 0, 5)) === at(2026, 11, 31, 23, 59, 50), mid);
    ok('...one without seconds has nothing new, and nonsense is left out', !('s' in wk) && ![0, 60, -5, 'x', null].some(q => 's' in N({ t: '10:00', s: q })));
    const P = E('normProp'), M = E('normMsg'), X = E('normMacro'), C = E('normCol'); ok('Props, messages and macros as they were have nothing new', !['secs', 'tx', 'col'].some(k => k in P({ id: 'p', text: 'x' }) || k in X({ id: 'x' })) && !['tx', 'col', 'th', 'secs'].some(k => k in M({ text: 'x' })) && !('low' in E('normTimer')({ secs: 5 })));
    ok('A folder: of one of three kinds, "one at a time" only for props', C({ k: 'props', one: true }).one === true && !('one' in C({ k: 'macros', one: true })) && C({ k: 'songs' }) === null && C({ k: 'msgs' }).name === 'Folder');
    const I = E('timerInk'), low = E('normTimer')({ kind: 'down', secs: 300, low: [{ s: 0, c: '#ff0000' }, { s: 60, c: '#ffff00' }, { s: -4 }, null] }); ok('The color as time runs low', J([I(low, 61), I(low, 60), I(low, 1), I(low, 0), I(low, -9)].map(c => c.toLowerCase())) === J(['', '#ffff00', '#ffff00', '#ff0000', '#ff0000']), low);
    ok('...counting up, once it has got there', I(E('normTimer')({ kind: 'up', low: [{ s: 60, c: '#ffff00' }, { s: 90, c: '#ff0000' }] }), 89).toLowerCase() === '#ffff00' && I({ kind: 'up', low: [{ s: 90, c: 'r' }, { s: 60, c: 'y' }] }, 95) === 'r'); W.close(); }

  /* ---- on time, once ---- */
  const now = new Date(), T0 = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 10, 0, 0).getTime(); let clock = T0 - 5000;
  const cal = (o) => Object.assign({ id: 'e1', name: 'Doors open', t: '10:00', d: day(0), steps: [{ do: 'mac', id: 'x1' }] }, o), fake = (w) => { w.Date.now = () => clock; };
  { const { W, D, posts } = boot(SEED({ cals: [cal()] }, { cal: true }), '', fake), T = W.ltShows; await sleep(350);
    T.cal.tick(); ok('Five seconds before: nothing', !T.live().props.length); clock = T0 + 400; T.cal.tick(); await sleep(30);
    ok('On the minute it is done', T.live().props.indexOf('p3') >= 0 && posts.some(p => (p.props || []).some(x => x.id === 'p3')), T.live().props); ok('...and says so', /Doors open.*from the calendar/.test(D.getElementById('shToast').textContent));
    T.clear('all'); clock += 1000; T.cal.tick(); clock += 30000; T.cal.tick(); ok('Only once', !T.live().props.length); const note = T.cal.note(); W.close();
    // the app closed and opened again within the minute, and a second window
    const b = boot(Object.assign(SEED({ cals: [cal()] }, { cal: true }), { 'pplt.cal.v1': note }), '', fake); await sleep(350); b.W.ltShows.cal.tick(); ok('...also when the app is started again within the minute', !b.W.ltShows.live().props.length); b.W.close(); }
  // the clock of the page really runs here, once it is there: the look before it is up to a second early, and it is still done right on the second
  { let t0 = 0; const at = () => T0 + 47600 + (t0 ? Date.now() - t0 : 0), { W } = boot(SEED({ cals: [cal({ s: 50 })] }, { cal: true }), '', (w) => { w.Date.now = at; }), T = W.ltShows; await sleep(350); T.cal.tick(); t0 = Date.now(); let when = null;
    await until(() => { if (when === null && T.live().props.length) when = at() - T0 - 50000; return when !== null; }, 8000); ok('To the second: done at that second, not up to a second late', when !== null && when >= 0 && when < 600, when); W.close(); }
  { clock = T0 + 400; const { W } = boot(SEED({ cals: [cal()] }, { cal: false }), '', fake); await sleep(350); W.ltShows.cal.tick(); ok('A computer that doesn\'t go by it does nothing', !W.ltShows.live().props.length); W.close(); }
  { clock = T0 + 400; const { W } = boot(SEED({ cals: [cal({ on: false })] }, { cal: true }), '', fake); await sleep(350); W.ltShows.cal.tick(); ok('One that is turned off isn\'t done', !W.ltShows.live().props.length); W.close(); }
  { clock = T0 + 3600000; const { W, D } = boot(Object.assign(SEED({ cals: [cal()] }, { cal: true }), { 'pplt.cal.v1': { done: { e1: T0 - 7200000 }, at: T0 - 7200000 } }), '', fake), T = W.ltShows; await sleep(350); T.cal.tick(); await sleep(20); const t = D.getElementById('shToast');
    ok('Missed while the app was closed: not done an hour late, it says so', !T.live().props.length && /Doors open.* was due at 10:00.*closed/.test(t.textContent), t && t.textContent); [...t.querySelectorAll('button')].find(b => b.textContent === 'Do it now').click(); ok('...and does it when told to', T.live().props.indexOf('p3') >= 0); W.close(); }
  { clock = T0 + 3600000; const { W, D } = boot(SEED({ cals: [cal()] }, { cal: true }), '', fake); await sleep(350); W.ltShows.cal.tick(); ok('One that has just come from another computer, its time gone: nothing is said', !D.getElementById('shToast')); W.close(); }

  /* ---- a macro when the app opens ---- */
  for (const [name, at, want] of [['opened after a day', T0 - 864e5, true], ['started again after an update', T0 - 60000, false], ['opened for the first time', 0, true]]) { clock = T0; const { W } = boot(Object.assign(SEED({}, { boot: 'x1' }), at ? { 'pplt.cal.v1': { done: {}, at } } : {}), '', fake); const T = W.ltShows; await sleep(350); T.cal.tick(); await sleep(1650); ok('A macro for when the app opens, ' + name + ': ' + (want ? 'it runs' : 'it doesn\'t'), (T.live().props.length > 0) === want); W.close(); }

  // in the last hour of a day the next full one is tomorrow's: a click on today still means today (New Year's Eve, the last ten seconds)
  { const n = new Date(), late = new Date(n.getFullYear(), n.getMonth(), n.getDate(), 23, 20).getTime(), { W, D } = boot(SEED(), '', (w) => { const Real = w.Date; w.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(late); } static now() { return late; } }; }), T = W.ltShows; await sleep(400);
    const hit = (x) => x.dispatchEvent(new W.MouseEvent('click', { bubbles: true, detail: 1 })), set = (x, v) => { x.value = v; x.dispatchEvent(new W.Event('input', { bubbles: true })); x.dispatchEvent(new W.Event('change', { bubbles: true })); }; hit(D.getElementById('shCalBtn')); await sleep(30);
    hit([...D.querySelectorAll('.sh-cal .dy')].find(d => d.dataset.d === day(0)).querySelector('.dn')); await sleep(30); let c = T.doc().cals[0]; ok('At twenty past eleven at night, a click on today: today, and still to come', !!c && c.d === day(0) && c.t === '23:59', c);
    hit(D.getElementById('shCalSec')); await sleep(20); set(D.getElementById('shCalTime'), '23:59:50'); await sleep(20); c = T.doc().cals[0]; ok('...and ten seconds before midnight is tonight\'s', c.d === day(0) && c.t === '23:59' && c.s === 50, c); W.close(); }

  /* ---- the window ---- */
  const { W, D, posts } = boot(SEED()), T = W.ltShows; await sleep(400);
  const $ = (id) => D.getElementById(id), all = (s, r) => [...(r || D).querySelectorAll(s)], click = (n) => n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, detail: 1 })), json = (x) => JSON.stringify(x), E = (s) => W.eval(s);
  const item = (re) => all('.ctx-it').filter(x => re.test(x.querySelector('.ctx-l').textContent)).pop(), menu = (re) => { const i = item(re); if (!i) throw new Error('no such menu item: ' + re + ' in ' + all('.ctx-l').map(x => x.textContent).join(', ')); click(i); }, into = menu;
  const put = (n, v) => { n.value = v; n.dispatchEvent(new W.Event('input', { bubbles: true })); n.dispatchEvent(new W.Event('change', { bubbles: true })); }, last = () => posts[posts.length - 1], tab = async (k) => { click(D.querySelector('#shInsp [data-tab="' + k + '"]')); await sleep(20); };
  click($('shCalBtn')); await sleep(20); ok('The Calendar button opens it: this month, today marked', !!$('shCal') && all('.sh-cal .dy.now').length === 1 && all('.sh-cal .dy.now')[0].dataset.d === day(0) && /Nothing on the calendar yet/.test($('shCal').textContent));
  click(all('.sh-cal .dy').find(d => d.dataset.d === day(0)).querySelector('.dn')); await sleep(20); let c = T.doc().cals[0];
  ok('A click on a day: a new one on it, and this computer goes by the calendar from now on', T.doc().cals.length === 1 && c.d === day(0) && T.ui().cal === true && $('shCalName').value === ''); put($('shCalName'), 'Before the service'); put($('shCalTime'), '09:55');
  ok('Its name and time, at once on the month', T.doc().cals[0].t === '09:55' && all('.sh-cal .ev').some(e => /9:55.*Before the service/.test(e.textContent)), all('.sh-cal .ev').map(e => e.textContent));
  ok('The time is to the minute, until seconds are asked for', $('shCalTime').getAttribute('step') === null && !!$('shCalSec')); click($('shCalSec')); await sleep(10); ok('To the second: the same field, with seconds', $('shCalTime').step === '1' && /^09:55:00/.test($('shCalTime').value + ':00') && !$('shCalSec')); put($('shCalTime'), '09:55:50'); await sleep(10);
  ok('...kept, and shown on the month and under it', T.doc().cals[0].t === '09:55' && T.doc().cals[0].s === 50 && all('.sh-cal .ev').some(e => /9:55:50/.test(e.textContent)), [T.doc().cals[0], all('.sh-cal .ev').map(e => e.textContent)]); put($('shCalTime'), '09:55'); await sleep(10); ok('...and gone again when they are taken off', !('s' in T.doc().cals[0]) && T.doc().cals[0].t === '09:55');
  click(all('.sh-cal .seg button')[1]); await sleep(10); c = T.doc().cals[0]; ok('Every week: on the same day of the week', json(c.w) === json([new Date().getDay()]) && !('d' in c) && all('.sh-cal .ev').length >= 4); const other = (new Date().getDay() + 2) % 7; click(all('.sh-cal .wk button')[other]); ok('...and on another one too', T.doc().cals[0].w.length === 2 && T.doc().cals[0].w.indexOf(other) >= 0);
  click($('shCalStep')); await sleep(10); into(/^Macro/); await sleep(10); menu(/^Doors$/); await sleep(20); ok('What is done is chosen from the menu a macro has', json(T.doc().cals[0].steps) === json([{ do: 'mac', id: 'x1' }]) && all('#shCalSteps li').length === 1);
  click($('shCalTry')); ok('Try it now', T.live().props.indexOf('p3') >= 0); T.clear('all'); click($('shCalBack')); await sleep(10); ok('The list: what comes up, soonest first', all('#shCalUp .ur').length === 1 && /every week/.test($('shCalUp').textContent) && T.cal.soon().length === 1);
  const fut = T.cal.soon()[0][1], fd = (() => { const d = new Date(fut); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })(); click(all('#shCalUp .ur')[0]); await sleep(10); click($('shCalSkip')); await sleep(10);
  ok('Leave this day out: the next is another day', json(T.doc().cals[0].skip) === json([fd]) && T.cal.soon()[0][1] > fut); click($('shCalSkip')); ok('...and put back', !T.doc().cals[0].skip && T.cal.soon()[0][1] === fut);
  click(all('.sh-cal .dy').find(d => !d.classList.contains('out')).querySelector('.dn')); await sleep(10); ok('Another one started...', T.doc().cals.length === 2); click($('shCalBack')); ok('...and left empty is gone again', T.doc().cals.length === 1);
  click(all('#shCalUp .ur')[0]); await sleep(10); click($('shCalDel')); ok('Deleted', !T.doc().cals.length); T.undo(); await sleep(800); ok('...Undo brings it back, also in the window', T.doc().cals.length === 1 && all('#shCalUp .ur').length === 1); click(all('.lt-ask .df .btn').pop()); await sleep(10); ok('Done closes it; the button says what is next', !$('shCal') && /Next: .*Before the service/.test($('shCalBtn').title), $('shCalBtn').title);

  /* ---- folders ---- */
  await tab('macros'); click($('shColAdd')); await sleep(20); put(D.querySelector('.lt-ask input'), 'Before the service'); click(all('.lt-ask .btn').find(b => b.textContent === 'Create')); await sleep(30); const col = T.doc().cols[0]; ok('A folder for macros', col.k === 'macros' && col.name === 'Before the service' && /Drag macros here/.test($('shInsp').textContent));
  const tile = (id) => D.querySelector('.sh-macs [data-mac="' + id + '"]').parentElement, ctx = (n) => n.dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 })); ctx(tile('x1')); await sleep(10); into(/^Folder/); await sleep(10); menu(/^Before the service$/); await sleep(20);
  ok('A macro put into it', T.doc().macros.find(m => m.id === 'x1').col === col.id && all('#shMacList [data-mac]').map(n => n.dataset.mac).join() === 'x2' && all('.sh-macs').length === 2); click(tile('x1').querySelector('.sh-mac')); ok('...it still runs with a click', T.live().props.indexOf('p3') >= 0 && T.doc().macros.length === 2); T.clear('all');
  click(D.querySelector('[data-col] ')); await sleep(10); ok('Folded away', !D.querySelector('.sh-macs [data-mac="x1"]')); click(D.querySelector('[data-col]')); await sleep(10);
  ctx(D.querySelector('[data-col]')); await sleep(10); menu(/^Delete folder/); await sleep(20); ok('Deleted, what was in it stays', !T.doc().cols.length && all('#shMacList [data-mac]').length === 2 && T.doc().macros.find(m => m.id === 'x1').col === '');
  { const d = T.doc(); d.cols = [{ id: 'q', k: 'props', name: 'Logos' }]; d.props[0].col = 'q'; d.props[1].col = 'q'; T.set(d); } await tab('props'); const prop = (id) => D.querySelector('.sh-props [data-top="' + id + '"]'); click(prop('p1')); click(prop('p2')); ok('Two props of a folder up together, as before', json(T.live().props) === '["p1","p2"]'); T.clear('all');
  ctx(D.querySelector('[data-col]')); await sleep(10); menu(/^Only one at a time/); await sleep(20); click(prop('p3')); click(prop('p1')); click(prop('p2')); ok('"Only one at a time": the one before goes, those outside stay', json(T.live().props) === '["p3","p2"]', T.live().props); T.clear('all');

  /* ---- props and messages ---- */
  put($('shPropOff'), '10'); ok('A prop comes down by itself', T.doc().props.some(p => p.secs === 10)); const pid = T.doc().props.find(p => p.secs === 10).id; T.clear('all'); click(prop(pid)); await sleep(20); const real = W.Date.now; W.Date.now = () => real() + 11000; await sleep(350); W.Date.now = real; ok('...after ten seconds', !T.live().props.length && !last().props.length);
  { const d = T.doc(); d.props[0].tx = { type: 'wipe', dir: 'left', dur: 900 }; d.msgs[0].tx = { type: 'dissolve', dur: 1200 }; T.set(d); T.repubScreens(); }
  { const l = []; try { E('propLayers')(l, T.doc().props[0], 0); } catch (e) { l.push(String(e)); } ok('A prop with its own transition', l.length === 1 && json(l[0]).indexOf('900') > 0, l); }
  await tab('msgs'); if (!$('shMsgLook')) { click(D.querySelector('.sh-mlist [data-top="m1"]')); await sleep(20); } T.clear('all'); ok('How a message looks: a bar, or a theme', $('shMsgLook').options.length === 2 && $('shMsgLook').value === ''); $('shMsgLook').selectedIndex = 1; $('shMsgLook').dispatchEvent(new W.Event('change')); await sleep(20);
  click(D.querySelector('.sh-mlist [data-top="m1"]')); await sleep(30); const sm = last().msgs[0]; ok('In a theme it goes out with how that theme writes', sm.th === 't1' && sm.lk && String(sm.lk.color).toUpperCase() === '#00FFFF' && !('lk' in T.doc().msgs[0]), sm);
  { const l = []; E('msgLayers')(l, [sm]); ok('...and is drawn in it', l.length === 1 && json(l[0].style).toUpperCase().indexOf('#00FFFF') > 0 && l[0].layer > 8000, l[0] && l[0].style); } T.clear('all');

  /* ---- timers ---- */
  await tab('timers'); const run = (id) => (T.ui().tr || {})[id] || { r: 0, b: 0 }, n0 = posts.length; click(D.querySelector('[data-all="start"]')); await sleep(30); ok('Start all: every timer that isn\'t to a time of day, in one go', ['c1', 'c2', 'c3'].every(i => run(i).r === 1) && !run('c4').r && posts.length - n0 <= 2, posts.length - n0);
  click(D.querySelector('[data-all="pause"]')); ok('Pause all', ['c1', 'c2', 'c3'].every(i => !run(i).r)); click(D.querySelector('[data-all="reset"]')); ok('Reset all', ['c1', 'c2', 'c3'].every(i => !run(i).r && !run(i).b));
  click(D.querySelector('#shTmList [data-tm="c2"] .pk')); await sleep(20); const secs = (id) => { const t = T.doc().timers.find(x => x.id === id), r = run(id); return E('timerSecs')(t, Object.assign({ f: 0 }, r), W.Date.now()); }; click(D.querySelector('[data-by="300"]')); ok('Five minutes more, on one that can go past zero', Math.round(secs('c2')) === 2100 && T.doc().timers[1].secs === 1800, secs('c2')); click(D.querySelector('[data-by="-60"]')); ok('One less', Math.round(secs('c2')) === 2040);
  click($('shLowAdd')); await sleep(20); ok('Its color as time runs low: yellow with a minute left, red at the end', json(T.doc().timers[1].low.map(x => x.s)) === '[60,0]' && all('#shTmLow .lw').length === 2); put($('shLow0'), '2:00'); ok('...or two', T.doc().timers[1].low[0].s === 120); T.undo(); ok('Undo', T.doc().timers[1].low[0].s === 60);

  /* ---- the steps ---- */
  const S = E('normStep'), step = (s) => { const d = T.doc(); d.macros = [{ id: 'zz', name: 'Z', steps: [s] }]; T.set(d); T.macro('zz'); const t = $('shToast'), w = t && /warn/.test(t.className) ? t.textContent : ''; if (t) t.remove(); return w; };
  ok('Steps are kept as they are', json([S({ do: 'tset', id: 'c1', secs: 90, go: true }), S({ do: 'tset', id: 'c1', add: -60 }), S({ do: 'list', id: 'l1' }), S({ do: 'tr', of: 'bg', act: 'last30' })]) === json([{ do: 'tset', id: 'c1', secs: 90, go: true }, { do: 'tset', id: 'c1', add: -60 }, { do: 'list', id: 'l1' }, { do: 'tr', of: 'bg', act: 'last30' }]) && S({ do: 'tr', of: 'bg', act: 'eat' }) === null && S({ do: 'tset', id: 'c1', secs: 0 }) === null);
  ok('Set a timer and start it', step({ do: 'tset', id: 'c1', secs: 90, go: true }) === '' && T.doc().timers[0].secs === 90 && run('c1').r === 1 && Math.abs(secs('c1') - 90) < 2); step({ do: 'tset', id: 'c1', add: -30 }); ok('...take half a minute off as it runs', Math.abs(secs('c1') - 60) < 2 && T.doc().timers[0].secs === 90 && run('c1').r === 1, secs('c1')); step({ do: 'timer', id: '*', act: 'pause' }); ok('Every timer at once', !run('c1').r && !run('c2').r);
  ok('Start a playlist: its first item that isn\'t a heading or hidden', step({ do: 'list', id: 'l1' }) === '' && T.live().pres === 'pa' && T.live().idx === 0, [T.live().pres, T.live().idx]); ok('...an empty one says so', /nothing in it/.test(step({ do: 'list', id: 'l2' })) && T.live().pres === 'pa'); ok('The music, when none plays, says so', /no music is playing/.test(step({ do: 'tr', of: 'audio', act: 'pause' })));
  { const items = json(T.stepMenu(() => {}).map(i => i.label)); ok('The menu has them', ['Play controls', 'Start a playlist', 'Timer'].every(l => items.indexOf(l) > 0), items); const g = T.actGroups().map(x => x.name); ok('...and the Actions tab', g.indexOf('Play controls') >= 0, g); }

  /* ---- on a page ---- */
  { const p = boot({}, 'http://localhost:7777/output?screen=room'); await sleep(300); const f = Date.now(), st = { v: 1, seq: 9, src: 'shows', slide: null, bg: null, ann: null, props: [{ id: 'p9', name: 'T', text: '{timer: Sermon}', pos: 'br', size: 20, media: null, layers: null }, { id: 'p8', name: 'T2', text: 'Ends in {timer: Sermon}', pos: 'tl', size: 20, media: null, layers: null }], msgs: [], timers: [{ id: 'c2', name: 'Sermon', kind: 'down', secs: 1800, over: true, low: [{ s: 60, c: '#F5B301' }, { s: 0, c: '#E5484D' }], r: 1, f: f - 1760000, b: 0 }], screens: [{ id: 'room', name: 'Room', kind: 'net', on: true, role: 'room', show: { slides: 'theme', media: true, props: true, msgs: true, ann: true }, fit: 'fit' }] };
    p.es.forEach(e => e.onmessage && e.onmessage({ data: json({ type: 'show', state: st }) })); await sleep(500); const words = [...p.D.querySelectorAll('.t-text')].filter(n => /\d:\d\d/.test(n.textContent)), a = words.find(n => !/Ends/.test(n.textContent)), b = words.find(n => /Ends/.test(n.textContent));
    ok('On a page: words that are only the timer take its color with 40 seconds left', !!a && /245, ?179, ?1|f5b301/i.test(a.style.color), a && [a.textContent, a.style.color]); ok('...a sentence with it in keeps its own', !!b && !/245, ?179, ?1|f5b301/i.test(b.style.color), b && b.style.color); p.W.close(); }

  ok('No errors', !errors.length, errors); console.log('\nSHOWS CALENDAR RESULT  pass=' + pass + '  fail=' + fail); W.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  crashed: ' + (e && e.stack || e)); process.exit(1); });
