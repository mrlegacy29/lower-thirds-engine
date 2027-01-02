// SHOWS, macros and sound.
//
// Checked here:
//   - macros: every kind of step does what it says, in order, whatever a click on a slide does;
//     a step that can't be done is named and the others still happen; what the outputs are SENT;
//   - one that clears and then shows something: nothing of ProPresenter's is asked to clear
//     after it (its answer would take the new slide down), and the slide keeps its transition;
//   - a slide's own macro: runs before the slide, by a click, the arrow keys and Take; never
//     round in circles; not again when a slide only changes layer;
//   - the tab, its menu of steps, order, delete and Undo; the picker and the mark on a slide;
//   - sound: music one at a time, effects over it, the volume, fading, what happens at the end,
//     the output it comes out of, a file that isn't here yet or won't play; F1 and the Audio
//     button stop it, F2 doesn't;
//   - adding files: what is taken, what isn't; they count as used and go with Cloud sync;
//   - an older version's library, and its copy in the cloud, lose nothing.
const fs = require('fs'), path = require('path');
const { done: setDone, clicks } = require('./_settings');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + extra)); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const errors = [], H = (c, x) => c.repeat(64) + '.' + (x || 'mp3');
function boot(seed, o) {
  o = o || {}; const posts = [], asks = [], ups = [], made = [];
  const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = (m) => errors.push('alert: ' + m);
      w.fetch = (u, q) => { u = String(u); let j = {}, good = true;
        if (/\/bin$/.test(u)) j = { files: (o.files || [H('a'), H('b'), H('c'), H('d')]).map(name => ({ name, bytes: 1000 })), dir: '/x' };
        if (/\/v1\/clear\//.test(decodeURIComponent(u))) asks.push(decodeURIComponent(u));
        if (/\/bin\/upload/.test(u)) { ups.push(u); if (o.full) { good = false; j = { error: 'the disk is full' }; } else j = { ok: true, name: H(String(ups.length), /ext=(\w+)/.exec(u)[1]), bytes: 5000 }; }
        if (/\/show$/.test(u) && q && q.method === 'POST') posts.push(JSON.parse(q.body));
        return Promise.resolve({ ok: good, status: good ? 200 : 507, json: () => Promise.resolve(j), text: () => Promise.resolve(JSON.stringify(j)) }); };
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
      // a player that keeps time only when told to
      w.Audio = class { constructor(src) { this._s = src || ''; this.volume = 1; this.loop = false; this.paused = true; this.currentTime = 0; this.duration = NaN; this.sink = ''; made.push(this); }
        get src() { return this._s; } set src(v) { this._s = v; setTimeout(() => { if (/9{64}/.test(v) || o.broken) { if (this.onerror) this.onerror(); } else { this.duration = 200; if (this.onloadedmetadata) this.onloadedmetadata(); } }, 1); }
        play() { if (o.refuse) return Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' })); this.paused = false; this.duration = 200; if (this.onplay) this.onplay(); return Promise.resolve(); }
        pause() { this.paused = true; if (this.onpause) this.onpause(); } load() {} removeAttribute() { this._s = ''; }
        setSinkId(id) { if (id === 'gone') return Promise.reject(new Error('x')); this.sink = id; return Promise.resolve(); } };
      Object.defineProperty(w.navigator, 'mediaDevices', { value: { addEventListener() {}, getUserMedia: () => Promise.reject(new Error('no')),
        enumerateDevices: () => Promise.resolve([{ kind: 'audiooutput', deviceId: 'default', label: 'Default' }, { kind: 'audiooutput', deviceId: 'hdmi2', label: 'HDMI TV' }, { kind: 'videoinput', deviceId: 'v', label: 'Cam' }]) } });
      w.console.error = (...a) => errors.push(a.join(' ').slice(0, 300));
      w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message));
      Object.keys(seed).forEach(k => w.localStorage.setItem(k, JSON.stringify(seed[k])));
    } });
  return { W: dom.window, D: dom.window.document, posts, asks, ups, made };
}
let LOOKS = { folders: [{ id: 'f', name: 'Sunday', items: [{ id: 'L1', name: 'Red bar', config: { elements: [] } }] }] };
const S = (o) => Object.assign({ do: 'clear', what: 'props' }, o);
const DOC = (more) => Object.assign({ v: 1, folders: [],
  pres: [{ id: 'pa', name: 'Welcome', kind: 'song', groups: [{ id: 'g', name: 'Verse 1', slides: [{ id: 'a1', text: 'One' }, { id: 'a2', text: 'Two', mac: 'm2' }, { id: 'a3', text: 'Three', mac: 'loop' }] }] },
    { id: 'pb', name: 'News', kind: 'announcement', dest: 'ann', groups: [{ id: 'h', name: '', slides: [{ id: 'b1', text: 'Picnic', off: true }, { id: 'b2', text: 'Choir' }] }] }],
  playlists: [], themes: [], props: [{ id: 'o1', name: 'Logo', text: 'LOGO' }, { id: 'o2', name: 'Clock', text: '{time}' }],
  msgs: [{ id: 'g1', text: 'Move the Honda' }, { id: 'g2', text: 'Parent of {child}' }], timers: [{ id: 't1', name: 'Service', kind: 'down', secs: 300 }, { id: 't2', name: 'Doors', kind: 'to', at: '09:30' }],
  audio: [{ id: 's1', name: 'Pad', file: H('a'), dur: 200, end: 'next' }, { id: 's2', name: 'Bell', file: H('b'), fx: true, dur: 3 }, { id: 's3', name: 'Song', file: H('c'), dur: 180, vol: 50 }, { id: 's4', name: 'Away', file: H('e'), dur: 60 }],
  macros: [
    { id: 'm1', name: 'Start', color: '#E5484D', steps: [{ do: 'look', id: 'L1' }, { do: 'prop', id: 'o1', on: true }, { do: 'msg', id: 'g1', on: true }, { do: 'timer', id: 't1', act: 'restart' }, { do: 'bg', media: { src: '/bin/' + H('d', 'png'), type: 'image', name: 'Sky' } }, { do: 'audio', act: 'play', id: 's1' }, { do: 'slide', id: 'pa', slide: 'a1' }] },
    { id: 'm2', name: 'With two', steps: [{ do: 'prop', id: 'o1', on: false }, { do: 'prop', id: 'o2' }] },
    { id: 'bad', name: 'Partly', steps: [{ do: 'prop', id: 'nope' }, { do: 'msg', id: 'g2' }, { do: 'look', id: 'zz' }, { do: 'slide', id: 'pa', slide: 'zz' }, { do: 'audio', id: 's4' }, { do: 'prop', id: 'o1' }] },
    { id: 'new', name: 'Newer', steps: [{ do: 'warp', id: 'a' }, { do: 'prop', id: 'o1' }] },
    { id: 'clr', name: 'Reset', steps: [{ do: 'clear', what: 'all' }, { do: 'slide', id: 'pa' }] }, { id: 'off', name: 'All off', steps: [{ do: 'clear', what: 'all' }] },
    { id: 'loop', name: 'Loop', steps: [{ do: 'slide', id: 'pa', slide: 'a3' }, { do: 'slide', id: 'pb' }] }, { id: 'none', name: 'Empty', steps: [] }],
  screens: [{ id: 'main', show: { lower: true, slides: 'theme', media: true } }] }, more || {});
const page = (ui, doc, o) => boot({ 'pplt.shows.v1': doc || DOC(), 'pplt.view.v1': 'shows', 'pplt.presets.v2': LOOKS, 'pplt.preview.v2': { conn: { host: '10.0.0.9', port: 1025 } }, 'pplt.program.v2': { conn: { host: '10.0.0.9', port: 1025 } }, 'pplt.showsui.v1': Object.assign({ tab: 'library', pres: 'pa', sel: 'a1' }, ui || {}) }, o);

(async () => {
  { const w = page().W, el = w.eval("createElement('text')"); el.id = 'e1'; el.name = 'Bar'; el.source = { kind: 'manual' }; el.content = { text: 'hello' }; el.vis = 'always'; LOOKS.folders[0].items[0].config.elements = [JSON.parse(JSON.stringify(el))]; await sleep(300); w.close(); }
  let { W, D, posts, asks, made } = page({ insp: 'macros' }), T = W.ltShows; await sleep(500);
  let $ = (id) => D.getElementById(id), q = (s) => D.querySelector(s), all = (s) => [...D.querySelectorAll(s)], click = (n) => n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, detail: 1 }));
  let last = () => posts[posts.length - 1], toast = () => ($('shToast') || {}).textContent || '', key = (k) => D.dispatchEvent(new W.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })), type = (n, v) => { n.value = v; n.dispatchEvent(new W.Event('input', { bubbles: true })); };
  const has2 = (id) => T.live().msgs.indexOf(id) >= 0, has = (k, id) => T.live()[k].indexOf(id) >= 0, tile = (id) => q('#shMacList [data-mac="' + id + '"]');

  // ---- what a macro may be ----
  const nm = W.eval('normMacro'), st = W.eval('normStep');
  ok('A macro from nothing has a name, a color and no steps', nm(null).name === 'Macro' && /^#/.test(nm(null).color) && nm({ steps: 'x' }).steps.length === 0);
  ok('A step from a newer version is kept as it came (or it would be lost from the cloud)', JSON.stringify(nm({ steps: [{ do: 'warp', id: 'a', deep: { n: 1 } }] }).steps) === '[{"do":"warp","id":"a","deep":{"n":1}}]');
  ok('One with nothing to act on, or that isn’t a step, is left out', nm({ steps: [null, 'x', { do: 'a b' }, { do: 'prop' }, { do: 'clear', what: 'the bank' }, { do: 'bg' }, { do: 'clear', what: 'ann' }] }).steps.length === 1);
  ok('Timer and sound steps say only what they can do', st({ do: 'timer', id: 't', act: 'boil' }).act === 'start' && st({ do: 'audio', act: 'fade', id: 'x' }).id === undefined && st({ do: 'audio' }) === null);
  ok('A sound needs a real file, and odd values are put right', W.eval('normAudio')({ file: 'x.mp3' }) === null && W.eval('normAudio')({ file: H('a', 'exe') }) === null && W.eval('normAudio')({ file: H('a'), vol: 900, end: 'zz' }).vol === 100 && W.eval('normAudio')({ file: H('a'), vol: 0 }).vol === 0 && W.eval('normAudio')({ file: H('a'), end: 'zz' }).end === '');

  // ---- running one ----
  ok('A tile for each, in its color', all('#shMacList .sh-mac').length === 8 && tile('m1').style.background.includes('229') || tile('m1').style.background.toLowerCase().includes('e5484d'), tile('m1').style.background);
  ok('Its tip says what it will do, step by step', /1\. Look “Red bar”\n2\. Put up the prop “Logo”\n3\. Show the message “Move the Honda”\n4\. Start the timer “Service” from the top\n5\. Background “Sky”\n6\. Play “Pad”\n7\. Slide “One” from Welcome/.test(tile('m1').title), tile('m1').title);
  T.ui(); W.eval('0'); const pubs = []; click(tile('m1')); await sleep(120);
  const L = T.live();
  ok('One click: the slide, the background, the prop, the message, the timer and the music', L.slide === 'a1' && L.bg.name === 'Sky' && has('props', 'o1') && has('msgs', 'g1') && T.ui().tr.t1.r === 1 && T.audio.list().length === 1 && !made[made.length - 1].paused);
  ok('... and the look is on air', JSON.stringify(W.ltComp.shown().program.elements).includes('hello'));
  ok('The outputs are sent all of it', last().slide.id === 'a1' && last().bg.name === 'Sky' && last().props.length === 1 && last().msgs.length === 1 && last().timers[0].r === 1);
  ok('Nothing is said when every step was done', !/wasn.t done/.test(toast()), toast());
  const n0 = made.length; click(tile('m1')); await sleep(80);
  ok('Run again: the music that is already playing is left alone', made.length === n0 && T.audio.list().length === 1);
  click(tile('bad')); await sleep(80);
  ok('What can’t be done is named, and the rest is still done', /5 steps weren.t done/.test(toast()) && /“child” hasn.t been filled in/.test(toast()) && /slide has been deleted/.test(toast()) && /isn.t on this computer any more/.test(toast()) && has('props', 'o1') && !has('msgs', 'g2'), toast());
  T.clear('props'); click(tile('new')); await sleep(30); ok('A step from a newer version: skipped, saying why, and the rest is done', /newer version/.test(toast()) && has('props', 'o1'), toast());
  click(tile('none')); await sleep(20); ok('One with no steps says so', /has no steps yet/.test(toast()), toast());

  // ---- clearing, then showing ----
  asks.length = 0; posts.length = 0; click(tile('clr')); await sleep(120);
  ok('Clear everything, then a slide: only the slide is up, and the music is off', T.live().slide === 'a1' && !T.live().bg && !T.live().props.length && !T.live().msgs.length && !T.audio.list().some(u => !u.out));
  ok('... the slide before it was never taken down on the way (its transition is kept)', !posts.some(p => p.ev === 'clear') && last().ev === 'slide', posts.map(p => p.ev).join());
  ok('... and ProPresenter isn’t asked to clear: its answer would take the new slide down', asks.length === 0, asks.join());
  click(tile('off')); await sleep(120);
  ok('Clear everything on its own is F1: the slide goes, and ProPresenter clears too', !T.live().slide && asks.length === 7, asks.length);
  click(tile('m1')); await sleep(40); W.ltClearAll(); await sleep(260);
  ok('F1 straight after a macro still clears everything', !T.live().slide && !T.live().props.length && !T.audio.list().length);
  // ProPresenter has a slide up; a macro clears and shows one of ours
  T.pp('His verse', true, false, {}); await sleep(30); ok('(ProPresenter is on air)', T.src() === 'pp');
  click(tile('clr')); await sleep(60); T.pp('His verse', true, false, {}); await sleep(40);
  ok('Over ProPresenter’s slide, ours goes up and stays up', T.src() === 'shows' && T.live().slide === 'a1');

  // ---- a slide's own ----
  T.toggle('props', 'o1', true); posts.length = 0; T.go('pa', 1); await sleep(40);
  ok('A slide’s macro runs as it goes up', T.live().slide === 'a2' && !has('props', 'o1') && has('props', 'o2'));
  ok('... before it, so the slide is the last thing sent', last().ev === 'slide' && last().slide.id === 'a2' && last().props.length === 1, posts.map(p => p.ev).join());
  T.toggle('props', 'o2', false); T.go('pa', 0); T.step(1); await sleep(30); ok('With the arrow keys as well', T.live().slide === 'a2' && has('props', 'o2'));
  T.go('pa', 2); await sleep(40); ok('One that shows a slide of its own doesn’t go round in circles; an announcement of it does go up', T.live().slide === 'a3' && T.live().ann && T.live().ann.up && T.live().ann.at === 'b2', JSON.stringify(T.live().ann && T.live().ann.at));
  T.clear('ann'); T.toggle('props', 'o2', false);
  clicks(W, true); T.go('pa', 1); await sleep(40); ok('Clicks go to Preview: nothing runs yet', T.live().slide === 'a3' && !has('props', 'o2') && T.live().pend.slide === 'a2');
  click(tile('off')); await sleep(40); click(tile('m1')); await sleep(80);
  ok('A macro from its tile acts on air all the same, and what waits on Preview still waits', T.live().slide === 'a1' && T.live().pend && T.live().pend.slide === 'a2', JSON.stringify(T.live().pend && T.live().pend.slide));
  T.take(); await sleep(60); ok('Take: the slide, and its macro', T.live().slide === 'a2' && has('props', 'o2') && !T.live().pend); click(q('#shRun .seg button:first-child'));

  // ---- the tab ----
  T.clear('all'); await sleep(200); click($('shMacAdd')); await sleep(20);
  ok('New: its name is ready to type', D.activeElement === $('shMacName') && T.doc().macros.length === 9 && /No steps yet/.test($('shSteps').textContent));
  type($('shMacName'), 'Altar call'); const id = T.doc().macros[8].id; ok('Its tile follows the name', tile(id).textContent === 'Altar call' && T.doc().macros[8].name === 'Altar call');
  const menu = T.stepMenu(id), find = (l, ...p) => p.reduce((k, n) => (k.sub || k).find(x => x && x.label && x.label.indexOf(n) === 0), l);
  ok('The menu of steps', menu.filter(x => x !== '-' && x.label).map(x => x.label).join() === 'Show a slide,Start a playlist,Background,Builder,Look,Layer,Every screen,One screen,Prop,Message,Clear,Timer,Sound,Play controls,Macro,Stage layout,Message to the platform,Lighting cue,Equipment,OBS,ATEM,Record and stream', menu.map(x => x.label).join());
  find(menu, 'Show a slide', 'The selected slide').run(); find(menu, 'Look', 'Sunday', 'Red bar').run(); find(menu, 'Prop', 'Take down', 'Clock').run(); find(menu, 'Timer', 'Service', 'Pause').run(); find(menu, 'Sound', 'Fade').run(); find(menu, 'Clear', 'The messages').run(); await sleep(20);
  ok('Each is added in turn', T.steps(id).join('|') === 'Slide “' + T.doc().pres[0].groups[0].slides.find(s => s.id === T.ui().sel).text + '” from Welcome|Look “Red bar”|Take down the prop “Clock”|Pause the timer “Service”|Fade the music out|Clear the messages', T.steps(id).join('|'));
  ok('A timer that counts to a time of day can’t be started or stopped', find(menu, 'Timer', 'Doors', 'Start').disabled === true);
  click($('shSteps').querySelectorAll('li .sh-ib')[1]); await sleep(10); ok('A step taken out', T.steps(id).length === 5 && !T.steps(id).join().includes('Red bar')); T.undo(); ok('... and Undo puts it back', T.steps(id).length === 6);
  { const li = $('shSteps').children, fire = (n, t) => n.dispatchEvent(new W.Event(t, { bubbles: true, cancelable: true })); T.drag({ t: 'step', i: 5, of: id }); fire(li[0], 'dragover'); fire(li[0], 'drop'); await sleep(10); }
  ok('Dragged to the top', T.steps(id)[0] === 'Clear the messages', T.steps(id).join('|'));
  ok('A step whose prop was deleted is marked', (() => { const d = T.doc(); d.props = d.props.filter(p => p.id !== 'o2'); T.set(d); return !!q('#shSteps li.gone') && /\(deleted\)/.test(q('#shSteps li.gone').textContent); })());
  T.set(DOC()); T.clear('all'); await sleep(200); click(tile('m1').parentNode.querySelector('.ed')); await sleep(10);
  ok('The pencil opens it without running it', $('shMacName').value === 'Start' && !T.live().slide);
  ok('“Run it” can be pressed, and runs it', !$('shMacRun').disabled && (click($('shMacRun')), T.live().slide === 'a1')); click(tile('none').parentNode.querySelector('.ed')); await sleep(10); ok('... not with no steps', $('shMacRun').disabled); T.clear('all'); await sleep(200);

  // ---- on a slide ----
  click(q('#shInsp [data-tab="slide"]')); await sleep(20); const sel = $('shMacSel');
  ok('The Slide tab has a Macro list', !!sel && sel.options.length === 10 && sel.options[0].text === 'None' && sel.options[9].text === 'New macro…', sel && sel.options.length + sel.value);
  sel.value = 'm2'; sel.dispatchEvent(new W.Event('change')); await sleep(20); const sid = T.ui().sel, of = (s) => T.doc().pres[0].groups[0].slides.find(x => x.id === s).mac;
  ok('Picking one puts it on the slide, with a mark on its tile', of(sid) === 'm2' && !!q('.sh-tile[data-slide="' + sid + '"] .mk'));
  T.undo(); await sleep(10); ok('Undo takes it off', of(sid) === (sid === 'a2' ? 'm2' : sid === 'a3' ? 'loop' : undefined), of(sid));
  { const t = q('.sh-tile[data-slide="a1"]'), fire = (n, k) => n.dispatchEvent(new W.Event(k, { bubbles: true, cancelable: true })); T.drag({ t: 'mac', i: 0, id: 'm1' }); fire(t, 'dragover'); fire(t, 'drop'); await sleep(10); }
  ok('Dropped on a slide from the list', of('a1') === 'm1');
  ok('A slide with none keeps no trace of it', !('mac' in T.doc().pres[1].groups[0].slides[0]));
  { const d = T.doc(); d.macros = d.macros.filter(m => m.id !== 'm1'); T.set(d); T.go('pa', 0); await sleep(20); ok('A slide whose macro was deleted just goes up', T.live().slide === 'a1' && !q('.sh-tile[data-slide="a1"] .mk')); }
  { T.set(DOC()); T.clear('all'); T.go('pa', 1); T.toggle('props', 'o2', false); const p = q('#shInsp [data-tab="pres"]'); click(p); await sleep(20); const d = all('#shInsp select').find(x => [...x.options].some(o => o.value === 'ann')); d.value = 'ann'; d.dispatchEvent(new W.Event('change')); await sleep(40);
    ok('A slide moved to another layer doesn’t run it again', T.live().ann && T.live().ann.up && !has('props', 'o2')); }

  // ---- sound ----
  ({ W, D, posts, asks, made } = page({ insp: 'audio' })); T = W.ltShows; await sleep(500);
  const A = T.audio, row = (i) => q('#shAuList [data-au="' + i + '"]'), go = (i) => click(row(i).querySelector('.go')), on = () => A.list().filter(u => !u.out), info = (i) => row(i).querySelector('.kd').textContent;
  ok('A row for each: what it is, how long', info('s1') === 'Music, then the next one' && info('s2') === 'Effect' && row('s1').querySelector('.tm').textContent === '3:20', info('s1') + '|' + row('s1').textContent);
  ok('One whose file isn’t here says so', /its file is missing/.test(info('s4')), info('s4'));
  { let asked = 0; $('shAuFile').click = () => { asked++; }; click($('shAuAdd')); ok('“Add sounds” can be pressed, and asks for files', !$('shAuAdd').disabled && asked === 1); }
  ok('Nothing plays by itself, and Stop is hidden', !A.list().length && row('s1').querySelector('.stop').style.visibility === 'hidden' && !$('shAuPos'));
  go('s1'); await sleep(30); const pad = on()[0];
  ok('Play: from the app, on the page, and the Audio button is lit', pad.id === 's1' && /\/bin\/a{64}\.mp3$/.test(pad.el.src) && !pad.el.paused && $('shClrAudio').classList.contains('up') && $('shClrAll').classList.contains('up') && row('s1').classList.contains('run'));
  pad.el.currentTime = 65; pad.el.ontimeupdate(); ok('Time gone, and time left', $('shAuGone').textContent === '1:05' && $('shAuLeft').textContent === '-2:15' && row('s1').querySelector('.tm').textContent === '-2:15', $('shAuLeft').textContent);
  click($('shAuFwd')); ok('On 15 seconds, back 15', pad.el.currentTime === 80 && (click($('shAuBack')), click($('shAuBack')), pad.el.currentTime === 50)); type($('shAuPos'), '120'); ok('Dragged to a place', pad.el.currentTime === 120);
  go('s1'); ok('The same button pauses it, and goes on', pad.el.paused && $('shAuHold').textContent === 'Play' && row('s1').classList.contains('held') && (go('s1'), !pad.el.paused) && on().length === 1);
  go('s2'); await sleep(20); go('s2'); await sleep(20); ok('An effect plays over it, as often as it is pressed', on().length === 3 && on().filter(u => u.fx).length === 2 && !pad.el.paused);
  go('s3'); await sleep(20); ok('Other music takes its place, the old fading out under it', on().filter(u => !u.fx).map(u => u.id).join() === 's3' && A.list().some(u => u.id === 's1' && u.old)); await sleep(600); ok('... and gone soon after', !A.list().some(u => u.id === 's1') && pad.el.paused);
  ok('Its own volume and the volume of all of it', Math.abs(on().find(u => u.id === 's3').vol - .5) < .001 && (type($('shAuVol'), '40'), Math.abs(on().find(u => u.id === 's3').vol - .2) < .001));
  T.clear('slide'); await sleep(20); key('F2'); await sleep(20); ok('F2 leaves the sound alone', on().some(u => u.id === 's3'));
  click($('shClrAudio')); await sleep(260); ok('The Audio button stops all of it', !A.list().length && !$('shClrAudio').classList.contains('up') && !$('shAuPos'));
  go('s1'); await sleep(20); key('F1'); await sleep(260); ok('So does F1, with nothing else up', !A.list().length);
  go('s3'); await sleep(20); const song = on()[0]; click($('shAuFade')); await sleep(300); ok('Fade out: going down, still heard, and it says so', song.el.volume < .2 && song.el.volume > 0 && !song.el.paused && /Fading out/.test($('shInsp').textContent)); go('s3'); await sleep(20); ok('Played again while it fades: from the top', on().length === 1 && on()[0].el !== song.el); click($('shAuStop')); await sleep(260); ok('Stop is at once', !A.list().length);
  // the end
  go('s1'); await sleep(20); on()[0].el.onended(); await sleep(30); ok('At its end, the next music in the list (never an effect)', on().map(u => u.id).join() === 's3'); on()[0].el.onended(); await sleep(20); ok('One set to stop, stops', !A.list().length);
  { const d = T.doc(); d.audio[2].end = 'next'; T.set(d); await sleep(10); go('s3'); await sleep(20); on()[0].el.onended(); await sleep(20); ok('Past the last (and one that isn’t here), the first again', on().map(u => u.id).join() === 's1', on().map(u => u.id).join()); T.clear('audio'); await sleep(220); T.set(DOC()); }
  click(row('s1').querySelector('.pk')); await sleep(20); ok('Its name opens it below, without playing it', !A.list().length && $('shAuName').value === 'Pad'); go('s1'); await sleep(20); click(all('#shInsp .seg button').find(b => b.textContent === 'Repeat')); await sleep(10); ok('Repeat, chosen while it plays', on()[0].el.loop === true && T.doc().audio[0].end === 'loop');
  $('shAuFx').checked = true; $('shAuFx').dispatchEvent(new W.Event('change')); await sleep(10); ok('Made an effect: “Play the next” is no longer offered', T.doc().audio[0].fx === true && !all('#shInsp .seg button').some(b => b.textContent === 'Play the next')); T.clear('audio'); await sleep(200); T.set(DOC()); await sleep(10);
  // where it comes out
  click($('shAuSet')); await sleep(20); ok('The outputs are listed by name', [...$('shAuOut').options].map(o => o.text).join() === 'This computer\'s usual output,HDMI TV', [...$('shAuOut').options].map(o => o.text).join());
  $('shAuOut').value = 'hdmi2'; $('shAuOut').dispatchEvent(new W.Event('change')); setDone(W); go('s1'); await sleep(20); ok('It comes out of the one chosen', on()[0].el.sink === 'hdmi2' && T.ui().auOut.label === 'HDMI TV'); T.clear('audio'); await sleep(200);
  // deleting one that plays
  go('s1'); await sleep(20); { const r = row('s1'); r.dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true })); await sleep(10); click(all('.ctx-it').find(b => /Delete sound/.test(b.textContent))); await sleep(260); } ok('Deleted while it plays: it stops, and Undo brings it back', !A.list().length && T.doc().audio.length === 3 && (T.undo(), T.doc().audio.length === 4 && T.doc().audio[0].id === 's1'));
  // adding
  const F = (name, t) => ({ name, type: t || '' }); let got = await A.add([F('Offering.mp3'), F('Bell.opus'), F('notes.txt'), F('odd', 'audio/x-m4a')]);
  ok('Added: by its name or its kind; what isn’t a sound is named', got.length === 3 && got.map(x => x.name).join() === 'Offering,Bell,odd' && got[1].file.endsWith('.ogg') && got[2].file.endsWith('.m4a') && got[0].dur === 200 && /“notes\.txt” isn.t a sound/.test(toast()), JSON.stringify(got) + toast());
  ok('Their files count as used, as do the pictures of slides and macros', got.every(x => A.used().includes(x.file)) && A.used().includes(H('d', 'png')));
  T.undo(); ok('One Undo for the lot', T.doc().audio.length === 4);
  const sync = W.eval('showsForCloud')(T.doc()); ok('Macros and sounds go with Cloud sync', sync.macros.length === 8 && sync.audio.length === 4);
  const merge = W.eval('showsMerge'), old = Object.assign({}, sync); delete old.macros; delete old.audio; const m = merge(W.eval('showsIndex')(sync), sync, old); ok('A copy from a version without them deletes nothing', m.macros.length === 8 && m.audio.length === 4);
  ok('A library from before them loads', W.eval('normShows')({ v: 1, pres: [], props: [] }).macros.length === 0 && W.eval('normShows')({ v: 1 }).audio.length === 0);

  // ---- the column under the mouse, and timers by name ----
  ({ W, D } = page({ insp: 'msgs', msg: 'g1' })); T = W.ltShows; await sleep(500);
  const down = (n) => n.dispatchEvent(new W.MouseEvent('pointerdown', { bubbles: true, button: 0, buttons: 1 })), up = () => D.body.dispatchEvent(new W.MouseEvent('pointerup', { bubbles: true, button: 0 })), change = (n) => n.dispatchEvent(new W.Event('change', { bubbles: true }));
  { let t = $('shMsgText'); t.focus(); type(t, 'Move {plate}, '); down($('shMsgIns')); change(t); await sleep(20); ok('A redraw waits while the button is down', $('shMsgText') === t); up(); click($('shMsgIns')); await sleep(30);
    ok('... and comes after it, with the menu open', $('shMsgText') !== t && all('.ctx-it').length > 2); $('shMsgText').setSelectionRange(99, 99); click(all('.ctx-it').find(b => /time of day/.test(b.textContent))); await sleep(10);
    ok('+ Insert goes in the box that is there now', $('shMsgText').value === 'Move {plate}, {time}' && T.doc().msgs[0].text === 'Move {plate}, {time}', $('shMsgText').value + ' / ' + T.doc().msgs[0].text); }
  { const s = $('shMsgOff'); down(s); up(); T.render(); await sleep(20); ok('A list that is open stays where it is through a redraw', $('shMsgOff') === s); s.value = '10'; change(s); await sleep(20); ok('... until something is chosen', T.doc().msgs[0].secs === 10 && $('shMsgOff') !== s && $('shMsgOff').value === '10');
    const c = q('#shInsp .colr input[type=color]'); down(c); up(); T.render(); await sleep(20); ok('A color box too', q('#shInsp .colr input[type=color]') === c); down(D.body); await sleep(20); ok('... until a click somewhere else', q('#shInsp .colr input[type=color]') !== c); up(); }
  { const d = T.doc(); d.msgs.push({ id: 'g3', text: 'Doors in {timer:Service}' }); T.set(d); await sleep(20); click(q('#shInsp [data-tab="timers"]')); await sleep(20); click(q('#shTmList [data-tm="t1"] .pk')); await sleep(20); const n = T.doc().msgs.length; click($('shTmShow')); await sleep(20);
    ok('A timer named without the space is found: its own message goes up, not a new one', T.doc().msgs.length === n && has2('g3'), T.doc().msgs.length + ' / ' + T.live().msgs.join());
    const row1 = q('#shTmList [data-tm="t1"]'); row1.dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true })); await sleep(10); const del = all('.ctx-it').find(x => /Delete timer/.test(x.textContent)); const e = T.doc(); e.timers = e.timers.filter(t => t.id !== 't1'); T.set(e); if (del) click(del); await sleep(10);
    ok('Delete, on a timer another computer has just deleted, takes no other with it', !!del && T.doc().timers.map(t => t.id).join() === 't2', T.doc().timers.map(t => t.id).join()); }
  { const r = W.eval(`(()=>{ const e=createElement('sermonTitle'); e.vis='always'; e.source={kind:'manual'}; e.content=Object.assign({},e.content,{title:'We start in {timer: Service}',sub:''}); e.loop={type:'ticker',speed:20};
      const c=defaultConfig(); c.elements=[e]; const box=document.createElement('div'); document.body.append(box); const st=createStage(box,{interactive:false}); st.setConfig(c); const tm=(secs)=>st.setShow({src:'pp',own:false,layers:[],timers:[{id:'t1',name:'Service',kind:'down',secs,r:0,f:0,b:0}]});
      const t=()=>box.querySelector('.lt-track'); tm(600); const a=t(), x=a&&a.textContent; tm(599); const b=t(), y=b&&b.textContent; e.content.title='Starting in {timer: Service}'; st.setConfig(c); return [a===b,x,y,t()!==b]; })()`);
    ok('A timer in a ticker counts where it is: the scroll isn’t started again each second', r[0] && /10:00/.test(r[1]) && /9:59/.test(r[2]) && !/10:00/.test(r[2]), JSON.stringify(r)); ok('... new words do start it again', r[3]); }

  // ---- when it can't ----
  ({ W, D } = page({ insp: 'audio', auOut: { id: 'gone', label: 'Old speaker' } })); T = W.ltShows; await sleep(500);
  click($('shAuSet')); await sleep(20); ok('An output that has gone is still named', /Old speaker \(not connected\)/.test($('shAuOut').textContent), $('shAuOut').textContent); setDone(W); click(q('[data-au="s1"] .go')); await sleep(40); ok('... and the sound comes out of the usual one, saying so', !T.audio.list()[0].el.paused && /“Old speaker” isn.t connected/.test(toast()), toast());
  ({ W, D } = page({ insp: 'audio' }, null, { refuse: true })); T = W.ltShows; await sleep(500); click(q('[data-au="s1"] .go')); await sleep(40); ok('Held back by the browser: says what to do', !T.audio.list().length && /Click anywhere/.test(toast()), toast());
  click(q('[data-au="s4"] .go')); await sleep(20); ok('Not here: says so', /isn.t on this computer any more/.test(toast()), toast());
  ({ W, D } = page({ insp: 'audio' }, null, { broken: true })); T = W.ltShows; await sleep(500); got = await T.audio.add([{ name: 'bad.mp3', type: '' }]); ok('A file that can’t be read isn’t added', !got.length && T.doc().audio.length === 4 && /couldn.t be read as a sound/.test(toast()), toast());
  ({ W, D } = page({ insp: 'audio' }, null, { full: true })); T = W.ltShows; await sleep(500); got = await T.audio.add([{ name: 'big.mp3', type: '' }]); ok('Nor one that couldn’t be kept, with the reason', !got.length && /the disk is full/.test(toast()), toast());

  ok('no errors', errors.length === 0, errors.slice(0, 5).join(' | '));
  console.log('\nSHOWS-MACROS RESULT  pass=' + pass + '  fail=' + fail + '  ERRORS=' + (errors.length ? errors.length : 'NONE'));
  process.exit(fail || errors.length ? 1 : 0);
})().catch(e => { console.log('CRASH', e); process.exit(1); });
