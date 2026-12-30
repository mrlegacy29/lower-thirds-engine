// SHOWS, what a slide does besides showing its words, and several slides at once.
//
// Checked here:
//   - a slide's actions: done as it goes up, after its macro and before its words, by a click,
//     the arrow keys and Take; one that can't be done is named and the slide still goes up;
//   - the two kinds of step that came with them: run another macro (never in circles), and a
//     message to the platform;
//   - the Actions tab: finding one, a click and a drag, one at a time and onto several;
//   - picking several slides with Shift and Cmd/Ctrl: nothing goes on air; copy, paste,
//     duplicate, move, group, delete, and each as one step of Undo;
//   - typing right on a slide; labels with a color; a key for one slide, before a group's;
//   - a slide only the platform sees: no words in the room or the lower third, all of them there;
//   - an older version's copy in the cloud loses none of it, and taking it away is kept too.
const fs = require('fs'), path = require('path');
const { clicks } = require('./_settings');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + extra)); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const errors = [];
function boot(seed, url) {
  const posts = [], es = [];
  const dom = new JSDOM(html, { url: url || 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { es.push(this); setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = (m) => errors.push('alert: ' + m);
      w.fetch = (u, q) => { u = String(u); if (/\/show$/.test(u) && q && q.method === 'POST') posts.push(JSON.parse(q.body));
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(/\/bin$/.test(u) ? { files: [], dir: '/x' } : {}), text: () => Promise.resolve('{}') }); };
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.Element.prototype.scrollIntoView = function () {};
      w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
      w.console.error = (...a) => errors.push(a.join(' ').slice(0, 300));
      w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message));
      Object.keys(seed).forEach(k => w.localStorage.setItem(k, JSON.stringify(seed[k])));
    } });
  return { W: dom.window, D: dom.window.document, posts, es };
}
const on = (id) => ({ do: 'prop', id, on: true });
const DOC = (more) => Object.assign({ v: 1, folders: [],
  pres: [{ id: 'pa', name: 'Grace', kind: 'song', groups: [
      { id: 'g1', name: 'Verse 1', slides: [{ id: 'a1', text: 'One' }, { id: 'a2', text: 'Two', mac: 'm2', acts: [on('o1'), { do: 'timer', id: 't1', act: 'restart' }] }, { id: 'a3', text: 'Three' }] },
      { id: 'g2', name: 'Chorus', slides: [{ id: 'c1', text: 'Sing' }, { id: 'c2', text: 'Loud' }] }], arrs: [{ id: 'ar', name: 'Sunday', order: ['g1', 'g2', 'g1'] }], arr: '' },
    { id: 'pb', name: 'News', kind: 'announcement', dest: 'ann', groups: [{ id: 'h', name: '', slides: [{ id: 'b1', text: 'Picnic' }] }] }],
  playlists: [], themes: [], props: [{ id: 'o1', name: 'Logo', text: 'LOGO' }, { id: 'o2', name: 'Clock', text: '{time}' }],
  msgs: [{ id: 'x1', text: 'Move the Honda' }], timers: [{ id: 't1', name: 'Service', kind: 'down', secs: 300 }, { id: 't2', name: 'Doors', kind: 'to', at: '09:30' }], audio: [],
  macros: [{ id: 'm1', name: 'Both', steps: [{ do: 'mac', id: 'm2' }, { do: 'msg', id: 'x1', on: true }] }, { id: 'm2', name: 'Clock up', steps: [on('o2')] },
    { id: 'r1', name: 'Round', steps: [{ do: 'mac', id: 'r2' }, on('o1')] }, { id: 'r2', name: 'And round', steps: [{ do: 'mac', id: 'r1' }, on('o2')] }],
  screens: [{ id: 'main', show: { lower: true, slides: 'theme', media: true } }, { id: 'st', name: 'Platform', role: 'stage', kind: 'link' }] }, more || {});
const page = (ui, doc) => boot({ 'pplt.shows.v1': doc || DOC(), 'pplt.view.v1': 'shows', 'pplt.showsui.v1': Object.assign({ tab: 'library', pres: 'pa', sel: 'a1' }, ui || {}) });

(async () => {
  let { W, D, posts } = page(), T = W.ltShows; await sleep(500);
  const $ = (id) => D.getElementById(id), q = (s) => D.querySelector(s), all = (s) => [...D.querySelectorAll(s)], MAC = W.eval('typeof KEY_MAC!=="undefined"&&KEY_MAC');
  const click = (n, o) => n.dispatchEvent(new W.MouseEvent('click', Object.assign({ bubbles: true, detail: 1 }, o || {}))), more = () => (MAC ? { metaKey: true } : { ctrlKey: true });
  const key = (k, o, on2) => { const e = new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o || {})); (on2 || D.body).dispatchEvent(e); return e; }, cmd = (k) => key(k, more());
  const type = (n, v) => { n.value = v; n.dispatchEvent(new W.Event('input', { bubbles: true })); }, fire = (n, t) => n.dispatchEvent(new W.Event(t, { bubbles: true, cancelable: true }));
  const tile = (id) => q('.sh-tile[data-slide="' + id + '"]'), last = () => posts[posts.length - 1], toast = () => ($('shToast') || {}).textContent || '', S = (id) => [].concat(...[].concat(...T.doc().pres.map(p => p.groups)).map(g => g.slides)).find(s => s.id === id);
  const order = () => T.doc().pres[0].groups.map(g => g.name + ':' + g.slides.map(s => s.text).join('')).join(' '), has = (k, id) => T.live()[k].indexOf(id) >= 0;
  const find = (l, ...p) => p.reduce((k, n) => (k.sub || k).find(x => x && x.label && x.label.indexOf(n) === 0), l), reset = async () => { T.clear('all'); T.set(DOC()); await sleep(30); };

  // ---- what is kept ----
  const ns = W.eval('normSlide');
  ok('A slide with none of it keeps no trace of it', !['acts', 'lc', 'key', 'stg'].some(k => k in ns({ text: 'x' })));
  ok('Odd values are put right', (() => { const s = ns({ acts: [null, on('o1'), { do: 'bg', media: {} }, { do: 'slide', id: 'pa' }], lc: 'red', key: '%', stg: true }); return s.acts.length === 1 && s.lc === '' && s.key === '' && s.stg === true; })());
  ok('A small letter becomes a capital, and there are at most 20 actions', ns({ key: 'b' }).key === 'B' && ns({ acts: Array(30).fill(on('o1')) }).acts.length === 20);
  ok('A step for a newer kind of thing is kept as it came', JSON.stringify(ns({ acts: [{ do: 'warp', id: 'a', deep: 1 }] }).acts) === '[{"do":"warp","id":"a","deep":1}]');
  const st = W.eval('normStep'); ok('A message to the platform needs words, unless it takes one down', st({ do: 'stm', text: ' ' }) === null && st({ do: 'stm', text: 'Hi' }).on === true && JSON.stringify(st({ do: 'stm', on: false })) === '{"do":"stm","on":false}');

  // ---- done as it goes up ----
  posts.length = 0; click(tile('a2')); await sleep(60);
  ok('A click: its macro, its actions, then its words', T.live().slide === 'a2' && has('props', 'o1') && has('props', 'o2') && T.ui().tr.t1.r === 1);
  ok('... the slide is the last thing sent', last().ev === 'slide' && last().slide.id === 'a2' && last().props.length === 2, posts.map(p => p.ev).join());
  await reset(); T.go('pa', 0); T.step(1); await sleep(40); ok('With the arrow keys as well', T.live().slide === 'a2' && has('props', 'o1'));
  await reset(); clicks(W, true); T.go('pa', 1); await sleep(40); ok('On Preview nothing is done yet', T.live().pend.slide === 'a2' && !has('props', 'o1')); T.take(); await sleep(60); ok('... Take does it', T.live().slide === 'a2' && has('props', 'o1')); click(q('#shRun .seg button:first-child'));
  { const d = DOC(); d.pres[0].groups[0].slides[0].acts = [on('gone'), on('o2')]; T.clear('all'); T.set(d); T.go('pa', 0); await sleep(40); ok('One that can’t be done is named; the rest is done and the slide goes up', T.live().slide === 'a1' && has('props', 'o2') && /This slide went up\. One of its actions wasn.t done/.test(toast()), toast()); }
  await reset(); T.macro('m1'); await sleep(40); ok('A macro that runs another does all of both', has('props', 'o2') && has('msgs', 'x1'));
  await reset(); T.macro('r1'); await sleep(40); ok('Two that run each other: each once, and it ends', has('props', 'o1') && has('props', 'o2') && T.steps('r1')[0] === 'Run the macro “And round”', T.steps('r1').join('|'));
  { await reset(); const d = DOC(); d.pres[0].groups[0].slides[0].acts = [{ do: 'stm', on: true, text: 'Two more songs' }]; d.pres[0].groups[0].slides[2].acts = [{ do: 'stm', on: false }]; T.set(d); T.go('pa', 0); await sleep(320); ok('A message to the platform goes to the stage screens', JSON.stringify(T.stageOut()).includes('Two more songs'), JSON.stringify(T.stageOut())); T.go('pa', 2); await sleep(320); ok('... and is taken down', !JSON.stringify(T.stageOut()).includes('Two more songs')); }

  // ---- on the tile, and in the Slide tab ----
  await reset(); ok('Small pictures on the tile, one for each kind of thing', all('.sh-tile[data-slide="a2"] .mk').length === 3 && !tile('a1').querySelector('.mk'), all('.sh-tile[data-slide="a2"] .mk').length);
  ok('Its tip says each of them', /Runs the macro “Clock up”/.test(tile('a2').title) && /Put up the prop “Logo”\.\nStart the timer “Service” from the top\./.test(tile('a2').title), tile('a2').title);
  T.open('pa'); click(q('#shInsp [data-tab="slide"]')); await sleep(20); tile('a2').dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true })); await sleep(10); key('Escape'); await sleep(20);
  ok('The Slide tab lists them', $('shActSteps') && $('shActSteps').children.length === 2 && T.ui().sel === 'a2', T.ui().sel);
  T.drag({ t: 'step', i: 1, of: 'a2' }); fire($('shActSteps').children[0], 'dragover'); fire($('shActSteps').children[0], 'drop'); await sleep(20); ok('Dragged into another order', S('a2').acts[0].do === 'timer');
  click($('shActSteps').children[0].querySelector('.sh-ib')); await sleep(20); ok('Taken out', S('a2').acts.length === 1 && all('.sh-tile[data-slide="a2"] .mk').length === 2); T.undo(); ok('... and Undo puts it back', S('a2').acts.length === 2);
  const menu = T.slideMenu('pa', 0); find(menu, 'Actions and macros', 'Add an action', 'Prop', 'Put up', 'Logo').run(); await sleep(20);
  ok('Added from the right-click menu', S('a1').acts && S('a1').acts.length === 1 && S('a1').acts[0].do === 'prop', JSON.stringify(S('a1').acts));
  ok('A slide’s menu of actions has no slide and no background: it has its own', !find(menu, 'Actions and macros', 'Add an action').sub.some(x => x && /Show a slide|Background/.test(x.label)));

  // ---- the Actions tab ----
  await reset(); click(q('#shInsp [data-tab="acts"]')); await sleep(20); const chips = () => all('#shActs .sh-act'), chip = (t) => chips().find(b => b.textContent === t);
  ok('Everything there is to do, by kind', chip('Show Logo') && chip('Take down Clock') && chip('Both') && chip('Start: Service') && chip('Message to the platform…') && !chips().some(b => /Doors/.test(b.textContent)), chips().map(b => b.textContent).join('|'));
  type($('shActQ'), 'logo'); ok('Finding one', chips().map(b => b.textContent).join() === 'Show Logo,Take down Logo', chips().map(b => b.textContent).join()); type($('shActQ'), 'zzz'); ok('... or none', !chips().length && /No action has “zzz”/.test($('shActs').textContent)); type($('shActQ'), '');
  const sel0 = T.ui().sel; click(chip('Show Clock')); await sleep(20); ok('A click adds it to the selected slide, and nothing goes on air', S(sel0).acts.some(a => a.id === 'o2') && !T.live().slide && !has('props', 'o2'), sel0);
  { const n = S(sel0).acts.length; click(chip('Show Clock')); await sleep(20); ok('Not twice the same', S(sel0).acts.length === n && /does it already/.test(toast()), toast()); }
  T.drag({ t: 'act', step: { do: 'msg', id: 'x1', on: true } }); fire(tile('c1'), 'dragover'); fire(tile('c1'), 'drop'); await sleep(20); ok('Dragged onto any slide', S('c1').acts[0].do === 'msg');
  T.drag({ t: 'prop', i: 0 }); fire(tile('c2'), 'dragover'); fire(tile('c2'), 'drop'); await sleep(20); ok('So is a prop from its own tab', S('c2').acts[0].do === 'prop' && S('c2').acts[0].id === 'o1');
  T.drag({ t: 'tm', i: 1 }); fire(tile('c2'), 'dragover'); fire(tile('c2'), 'drop'); await sleep(20); ok('A timer that counts to a time of day has nothing to start', S('c2').acts.length === 1); T.drag(null);

  // ---- several at once ----
  await reset(); click(tile('a1')); await sleep(30); const air = T.live().slide; click(tile('a3'), { shiftKey: true }); await sleep(20);
  ok('Shift-click: everything between, and nothing goes on air', T.picks().join() === 'a1,a2,a3' && T.live().slide === air && all('.sh-tile.pick').length === 3, T.picks().join());
  click(tile('c1'), more()); await sleep(10); ok('Cmd/Ctrl-click: one more', T.picks().join() === 'a1,a2,a3,c1'); click(tile('a2'), more()); await sleep(10); ok('... or one fewer', T.picks().join() === 'a1,a3,c1');
  click(q('#shInsp [data-tab="slide"]')); await sleep(20); ok('The Slide tab is for all of them', !!$('shMany') && /3 slides selected/.test($('shMany').textContent) && !$('shText'));
  find(T.picksMenu(), 'Group and label', 'Label', 'Repeat').run(); await sleep(20); ok('A label on each, in its color', ['a1', 'a3', 'c1'].every(i => S(i).label === 'Repeat' && S(i).lc === '#F2A23A') && !S('a2').label, JSON.stringify(S('a1'))); T.undo(); ok('... one step of Undo', !S('a1').label && !S('c1').label);
  T.drag({ t: 'act', step: on('o1') }); fire(tile('a3'), 'dragover'); fire(tile('a3'), 'drop'); await sleep(20); ok('An action dropped on one of them is for all', ['a1', 'a3', 'c1'].every(i => (S(i).acts || []).some(a => a.id === 'o1')), T.picks().join()); T.drag(null);
  key('Escape'); await sleep(20); ok('Esc lets go of them; what is on air stays', !T.picks().length && !q('.sh-tile.pick') && T.live().slide === air);
  await reset(); T.open('pa'); await sleep(20); click(tile('a1')); click(tile('a2'), { shiftKey: true }); cmd('c'); ok('Copied', /2 slides copied/.test(toast()), toast()); key('Escape'); cmd('v'); await sleep(20);
  ok('Pasted after the selected slide, with new ids', T.doc().pres[0].groups[0].slides.length === 5 && T.picks().length === 2 && new Set(T.doc().pres[0].groups[0].slides.map(s => s.id)).size === 5, order()); T.undo();
  await reset(); click(tile('a1')); click(tile('a3'), more()); cmd('d'); await sleep(20); ok('Duplicated together', order() === 'Verse 1:OneTwoThreeOneThree Chorus:SingLoud', order()); T.undo();
  await reset(); click(tile('a1')); click(tile('a2'), { shiftKey: true }); key('Delete'); await sleep(20); ok('Delete, for several only, and Undo', order() === 'Verse 1:Three Chorus:SingLoud' && (T.undo(), order() === 'Verse 1:OneTwoThree Chorus:SingLoud'), order());
  click(tile('a1')); key('Delete'); await sleep(10); ok('One slide is never lost to a stray key', order() === 'Verse 1:OneTwoThree Chorus:SingLoud');
  await reset(); click(tile('a1')); click(tile('a3'), more()); T.drag({ t: 'slide', id: 'a1', pres: 'pa', ids: ['a1', 'a3'] }); { const ev = new W.MouseEvent('dragover', { bubbles: true, cancelable: true }); tile('c1').dispatchEvent(ev); tile('c1').dispatchEvent(new W.MouseEvent('drop', { bubbles: true, cancelable: true })); } await sleep(20);
  ok('Dragged together into another group', /^Verse 1:Two Chorus:/.test(order()) && order().replace(/[^A-Za-z]/g, '').includes('OneThree'), order()); T.drag(null); T.undo();
  await reset(); click(tile('a2')); click(tile('a3'), { shiftKey: true }); find(T.picksMenu(), 'Group and label', 'Group', 'A new group', 'Another name').run(); await sleep(20); { const box = q('.lt-ask input'); type(box, 'Bridge'); click(all('.lt-ask button').find(b => b.textContent === 'Create')); await sleep(30); }
  ok('A group of their own, in its place, in the song order too', order() === 'Verse 1:One Bridge:TwoThree Chorus:SingLoud' && T.doc().pres[0].arrs[0].order.length === 5, order() + ' ' + T.doc().pres[0].arrs[0].order.length);
  await reset(); click(tile('a1')); cmd('a'); await sleep(10); ok('Cmd/Ctrl+A: all of them', T.picks().length === 5); T.open('pb'); await sleep(20); ok('Another presentation has its own', !T.picks().length); T.open('pa'); await sleep(20);
  find(T.slideMenu('pa', 0), 'Copy, paste, insert', 'Copy').run(); { const ta = D.createElement('textarea'); D.body.append(ta); ta.focus(); const e = key('v', more(), ta); await sleep(10); ok('In a box to type in, paste is the box’s own', !e.defaultPrevented && T.doc().pres[0].groups[0].slides.length === 3); ta.remove(); }

  // ---- a key of its own ----
  { const d = DOC(); d.pres[0].groups[1].slides[1].key = 'V'; T.set(d); T.clear('all'); await sleep(20); T.open('pa'); await sleep(20); T.key('V'); await sleep(30); ok('A slide’s own key comes before its group’s', T.live().slide === 'c2', T.live().slide); T.key('C'); await sleep(30); ok('A group’s still works', T.live().slide === 'c1'); ok('It is on the tile', tile('c2').querySelector('.kb') && tile('c2').querySelector('.kb').textContent === 'V'); }
  await reset(); T.open('pa'); click(tile('a1')); click(q('#shInsp [data-tab="slide"]')); await sleep(20); type($('shHot'), '7'); await sleep(20); ok('Typed in the Slide tab', S('a1').key === '7'); type($('shHot'), '#'); ok('Only a letter or a number', S('a1').key === '' && $('shHot').value === '');

  // ---- typed right on it ----
  await reset(); T.clear('all'); await sleep(200); T.go('pa', 0); await sleep(20); posts.length = 0; T.quick('pa', 'a1'); await sleep(20); ok('Its words, ready to type', D.activeElement === $('shQe') && $('shQe').value === 'One' && /Verse 1, slide 1 of 5/.test(q('.sh-qe').textContent), q('.sh-qe').textContent);
  type($('shQe'), 'One day'); await sleep(400); ok('The slide and what is on air follow', S('a1').text === 'One day' && last() && last().slide.text === 'One day', last() && last().slide.text);
  key('Tab', {}, $('shQe')); ok('Tab: the next slide, without putting it up', $('shQe').value === 'Two' && T.live().slide === 'a1' && T.ui().sel === 'a2'); key('Tab', { shiftKey: true }, $('shQe')); ok('Shift+Tab: back', $('shQe').value === 'One day');
  $('shQe').setSelectionRange(3, 3); key('Enter', { altKey: true }, $('shQe')); await sleep(20); ok('Alt+Enter splits it where the cursor is', order().startsWith('Verse 1:OnedayTwoThree') && $('shQe').value === 'day' && $('shQe').selectionStart === 0, order());
  key('Escape', {}, $('shQe')); ok('Esc: done, and still on air', !q('.sh-qe') && T.live().slide === 'a1'); T.undo(); await sleep(10); ok('Undo joins them again', S('a1').text === 'One day' && T.doc().pres[0].groups[0].slides.length === 3, order());
  T.quick('pa', 'a1'); await sleep(10); key('F3', {}, $('shQe')); ok('The clear keys work while typing', !!q('.sh-qe') && !T.live().bg); key('Escape', {}, $('shQe'));

  // ---- only the platform sees it ----
  { const d = DOC(); d.pres[0].groups[0].slides[0].stg = true; d.pres[0].groups[0].slides[0].bg = { src: 'http://localhost:7777/x.png', type: 'image', name: 'Sky' }; T.clear('all'); T.set(d); await sleep(20); posts.length = 0; T.go('pa', 0); await sleep(320);
    const p = posts.filter(x => x.ev === 'slide').pop(); ok('The room and the stream get no words, but its background', p.slide.id === 'a1' && p.slide.text === '' && p.bg.name === 'Sky', JSON.stringify(p.slide)); ok('No other message carries them to a room screen', !posts.some(x => x.slide && x.slide.text === 'One'));
    ok('The stage screens get them', T.stageOut().now === 'One', JSON.stringify(T.stageOut())); ok('It says so on the tile', /Stage only/.test(tile('a1').textContent));
    { const o = boot({}, 'http://localhost:7777/output?screen=st'); await sleep(120); const es = o.es[o.es.length - 1], seen = () => [...o.D.querySelectorAll('.lt-el,[data-el],.el')].map(e => e.textContent).join(' ') || o.D.body.textContent; es.onmessage({ data: JSON.stringify({ type: 'show', state: Object.assign({}, T.sent(), { stg: T.stageOut() }) }) }); await sleep(120); ok('... and a stage screen draws them', /One/.test(seen()), seen().slice(0, 200)); o.W.close(); }
    T.go('pa', 1); await sleep(320); ok('The next one is ordinary again', T.stageOut().now === undefined && last().slide.text === 'Two'); }
  { const d = DOC(); d.pres[1].groups[0].slides[0].stg = true; T.set(d); T.clear('all'); T.go('pb', 0); await sleep(40); ok('An announcement is always for the room', T.live().ann && T.live().ann.out.text === 'Picnic', JSON.stringify(T.live().ann && T.live().ann.out)); }

  // ---- the cloud ----
  { const NEW = ['acts', 'lc', 'key', 'stg'], d = DOC(); Object.assign(d.pres[0].groups[0].slides[0], { acts: [on('o1')], lc: '#46A758', label: 'Wait', key: 'W', stg: true }); const one = W.normShows(d), old = JSON.parse(JSON.stringify(one));
    old.pres[0].groups[0].slides.forEach(x => NEW.forEach(k => delete x[k])); old.pres[0].name = 'Renamed there'; const h = W.normShows(W.showsHeal(old, one, old, {}, null)), s = h.pres[0].groups[0].slides[0];
    ok('Saved by a version that doesn\u2019t know them: nothing is lost', h.pres[0].name === 'Renamed there' && s.acts && s.acts.length === 1 && s.lc === '#46A758' && s.key === 'W' && s.stg === true, JSON.stringify(s));
    await reset(); find(T.slideMenu('pa', 0), 'Actions and macros', 'Add an action', 'Prop', 'Put up', 'Logo').run(); find(T.slideMenu('pa', 0), 'Group and label', 'Label', 'Repeat').run(); T.undo(); T.undo(); await sleep(20); const u = S('a1');
    ok('Taken away, it says so, or that version would bring it back', Array.isArray(u.acts) && !u.acts.length && u.lc === '', JSON.stringify(u)); }
  ok('The log is clean', !errors.length, errors.slice(0, 3).join(' | '));
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  threw: ' + (e && e.stack || e)); process.exit(1); });
