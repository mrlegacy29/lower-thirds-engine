// SHOWS, the page itself: laid out and worked like ProPresenter. The library's folders and the
// playlists in a tree on the left with what is in the chosen one under them, a playlist from end
// to end in the middle, the clear buttons beside Program, and the saved looks as one-tap tiles
// (those are in operator_test.js, which came with the pages the tiles moved from).
//
// Checked here:
//   - what was saved by the older page opens the same playlist or presentation;
//   - the tree: folders filter the list and take what is dropped on them, with Undo;
//   - the middle: a part per playlist item, a header's words readable on its color, folding, a
//     cue, filling a placeholder; nothing is redrawn that didn't change;
//   - stepping: a playlist somebody only opened starts at its first item, cue included; the page
//     follows the live slide unless something else is open or a slide is being typed into;
//   - the three views, the size of the slides from many in a row to one alone, the usual transition, the clear buttons, the column widths, Ctrl+F;
//   - Click: Preview: a slide and a background wait together, and → goes on from the right place;
//   - what an outside review of the page found (12 things), each one here.
const fs = require('fs'), path = require('path');
const { clicks } = require('./_settings');
const { JSDOM } = require('jsdom');
const MARK = '  let presets=loadPresets();', html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8').replace(MARK, () => '  window.__ev=(c)=>eval(c);' + MARK);
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + extra)); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const errors = [];

function boot(seed) {
  const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null;
      w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = () => {};
      w.fetch = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}), text: () => Promise.resolve('') });
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
      w.console.error = (...a) => errors.push(a.join(' ').slice(0, 300));
      w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message));
      Object.keys(seed).forEach(k => w.localStorage.setItem(k, typeof seed[k] === 'string' ? seed[k] : JSON.stringify(seed[k])));
    } });
  return { W: dom.window, D: dom.window.document };
}
const DOC = () => ({ v: 1,
  folders: [{ id: 'f1', name: 'Songs', kind: 'library' }, { id: 'f2', name: 'Readings', kind: 'library' }, { id: 'k1', name: 'Christmas', kind: 'playlist' }],
  pres: [
    { id: 'pa', name: 'Song A', kind: 'song', folder: 'f1', groups: [{ id: 'av', name: 'Verse 1', color: '#2E7CF6', slides: [{ id: 'a1', text: 'verse one', label: 'Slow' }, { id: 'a2', text: 'verse two', notes: 'wait for the band' }] }, { id: 'ac', name: 'Chorus', color: '#F2E14A', slides: [{ id: 'a3', text: 'the chorus' }] }] },
    { id: 'pb', name: 'Reading B', kind: 'scripture', folder: 'f2', groups: [{ id: 'bg', name: '', slides: [{ id: 'b1', text: 'Luke 2:8 shepherds' }] }] },
    { id: 'pc', name: 'Welcome', kind: 'announcement', groups: [{ id: 'cg', name: 'Welcome', slides: [{ id: 'c1', text: 'good morning' }, { id: 'c2', text: 'please stand' }] }] }],
  playlists: [
    { id: 'l1', name: 'Sunday', items: [{ id: 'i0', kind: 'media', name: 'Loop', media: { src: '/bin/loop.mp4', type: 'video' } }, { id: 'i1', kind: 'header', name: 'Worship', color: '#F2E14A' }, { id: 'i2', kind: 'pres', ref: 'pa' }, { id: 'i3', kind: 'pres', ref: 'pb' }, { id: 'i4', kind: 'pres', ref: 'pa' }, { id: 'i5', kind: 'placeholder', name: 'Special song' }, { id: 'i6', kind: 'header', name: 'End', color: '#2A2A66' }] },
    { id: 'l2', name: 'Empty one', folder: 'k1', items: [] }],
  themes: [{ id: 't1', name: 'Gold' }], screens: [{ id: 'main', show: { lower: true, slides: 'auto', media: true } }] });
const page = (ui, doc) => { const o = { 'pplt.shows.v1': doc || DOC(), 'pplt.view.v1': '"shows"' }; if (ui) o['pplt.showsui.v1'] = ui; return boot(o); };

(async () => {
  /* ---- what the older page saved ---- */
  let a = page({ tab: 'playlists', list: 'l1', pres: 'pb', listItem: 'i3' }), b = page({ tab: 'library', pres: 'pa' }), c = page({ tab: 'playlists', list: 'gone', pres: 'gone', listItem: 'x', view: 'odd' });
  await sleep(450);
  const secs = (D) => [...D.querySelectorAll('#shGrid > .sh-sec')];
  ok('a playlist left open by the older page: all of it is in the middle, at the same song', secs(a.D).length === 7 && a.D.querySelector('.sh-sec.act').dataset.sec === 'i3');
  ok('a presentation left open by the older page: it is there on its own', secs(b.D).length === 1 && b.D.querySelectorAll('#shGrid .sh-tile').length === 3 && !b.D.querySelector('.sh-sec.act'));
  ok('what was open has been deleted since: a place to start instead, and no error', secs(c.D).length === 0 && !!c.D.querySelector('#shGrid .sh-start') && c.D.querySelectorAll('#shList [data-pres]').length === 3 && errors.length === 0, errors[0]);
  a.W.close(); b.W.close(); c.W.close();

  const { W, D } = page(); await sleep(450);
  const T = W.ltShows, $ = (id) => D.getElementById(id), q = (s) => D.querySelector(s), all = (s) => [...D.querySelectorAll(s)];
  const click = (n) => n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true }));
  const key = (k, o) => D.dispatchEvent(new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o || {})));
  const say = () => T.state() && T.state().slide && T.state().slide.text, sec = (id) => q('#shGrid .sh-sec[data-sec="' + id + '"]');
  const menu = (n) => n.dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 }));
  const pick = async (re) => { const it = all('.ctx-menu .ctx-l').find(x => re.test(x.textContent)); if (!it) throw new Error('no menu item ' + re); click(it); await sleep(20); };
  const ask = async (v) => { const i = q('.lt-ask input'); if (i) { i.value = v; i.dispatchEvent(new W.Event('input', { bubbles: true })); } click(q('.lt-ask [data-ask="ok"]')); await sleep(30); };
  const drag = (from, to) => { const ev = (t) => new W.MouseEvent(t, { bubbles: true, cancelable: true }); from.dispatchEvent(ev('dragstart')); to.dispatchEvent(ev('dragover')); to.dispatchEvent(ev('drop')); from.dispatchEvent(ev('dragend')); };
  const names = () => all('#shList [data-pres] .nm').map(n => n.textContent).join();

  /* ---- the tree ---- */
  ok('the tree has the folders and the playlists, with how many are in each', all('#shTree [data-folder]').map(r => r.querySelector('.nm').textContent + ' ' + r.querySelector('.sub').textContent).join() === 'All presentations 3,Readings 1,Songs 1,Not in a folder 1', all('#shTree [data-folder]').map(r => r.textContent).join());
  click(q('#shTree [data-folder="f1"]')); await sleep(10);
  ok('a folder lists what is in it', names() === 'Song A' && $('shOf').textContent === 'Songs' && $('shCount').textContent === '1' && $('shCount').title === '1 item');
  $('shSearch').value = 'shepherds'; $('shSearch').dispatchEvent(new W.Event('input', { bubbles: true })); await sleep(10);
  ok('...a search looks through the whole library, by the words in the slides too', names() === 'Reading B');
  $('shSearch').value = ''; $('shSearch').dispatchEvent(new W.Event('input', { bubbles: true })); await sleep(10);
  click($('shItemAdd')); await sleep(10); await pick(/^Song$/);
  for (let i = 0; i < 40 && !q('.lt-ask'); i++) await sleep(10); await ask('Song New');
  ok('...and is named straight away', !q('.lt-ask') && T.doc().pres[3].name === 'Song New');
  ok('a new presentation goes into the folder that is open', T.doc().pres.length === 4 && T.doc().pres[3].folder === 'f1', JSON.stringify(T.doc().pres.map(p => [p.name, p.folder])));
  T.undo(); while (T.doc().pres.length > 3) T.undo(); await sleep(20);
  click(q('#shTree [data-folder="*"]')); await sleep(10);
  drag(q('#shList [data-pres="pc"]'), q('#shTree [data-folder="f2"]')); await sleep(20);
  ok('a presentation dropped on a folder moves there', T.doc().pres.find(p => p.id === 'pc').folder === 'f2' && /Moved .Welcome. to Readings/.test($('shToast').textContent));
  click(q('#shToast .btn')); await sleep(20);
  ok('...and Undo puts it back', T.doc().pres.find(p => p.id === 'pc').folder === '');

  /* ---- a playlist, from end to end ---- */
  click(q('#shTree [data-list="l1"]')); await sleep(20);
  ok('a playlist fills the middle: a part for each of its items, in order', all('#shGrid > .sh-sec').map(s => s.dataset.sec).join() === 'i0,i1,i2,i3,i4,i5,i6');
  const ink = (id) => sec(id).querySelector('.sh-hb').style.color.replace(/\s/g, '');
  ok('a header is its color, with dark words on a light one and white on a dark one', /rgb\(20,22,26\)/.test(ink('i1')) && /rgb\(255,255,255\)/.test(ink('i6')), ink('i1') + ' ' + ink('i6'));
  { const t = [...sec('i2').querySelectorAll('.sh-tile')];
    ok('under each slide: its number, its group on the group\'s first slide, its label and its key', t.map(x => x.querySelector('.no').textContent + x.querySelector('.gn').textContent + '/' + x.querySelector('.lb').textContent).join() === '1Verse 1/Slow,2/,3Chorus/' && !!t[0].querySelector('.kb') && !t[1].querySelector('.kb'), t.map(x => x.querySelector('.ft').textContent).join()); }
  key(' '); await sleep(20);
  ok('Space on a playlist that was only opened starts at its first item: the cue', T.state().bg && T.state().bg.src === '/bin/loop.mp4' && sec('i0').querySelector('.sh-cue').classList.contains('live'), JSON.stringify(T.live()));
  ok('...and the Media clear button lights up, Slide doesn\'t', $('shClrMedia').classList.contains('up') && $('shClrAll').classList.contains('up') && !$('shClrSlide').classList.contains('up'));
  ok('...with the next slide marked in the first place it is played', all('#shGrid .sh-tile.next').length === 1 && sec('i2').querySelector('.sh-tile.next').dataset.slide === 'a1');
  const kept = { a: sec('i2'), b: sec('i3'), d: sec('i4') };
  key('ArrowRight'); await sleep(20);
  ok('the next step is the first slide, live in one place only though the song is there twice', say() === 'verse one' && all('#shGrid .sh-tile.live').length === 1 && !!sec('i2').querySelector('.live'));
  ok('...and the Slide clear button lights up', $('shClrSlide').classList.contains('up'));
  click(sec('i3').querySelector('.sh-tile')); await sleep(20);
  ok('a click in another song puts it up and makes it the open one', say() === 'Luke 2:8 shepherds' && T.live().item === 'i3' && T.ui().listItem === 'i3' && sec('i3').classList.contains('act') && !sec('i2').classList.contains('act'));
  ok('none of that redraws the page', sec('i2') === kept.a && sec('i3') === kept.b && sec('i4') === kept.d);
  key('ArrowRight'); await sleep(20);
  ok('...→ goes into the same song further down', T.live().item === 'i4' && T.ui().listItem === 'i4' && !!sec('i4').querySelector('.live') && !sec('i2').querySelector('.live'));

  // typing changes its own song everywhere it is, and nothing else
  click(sec('i3').querySelector('.sh-tile')); await sleep(20); const other = sec('i2');
  { const box = $('shText'); box.focus(); box.value = 'Luke 2:8 typed'; box.dispatchEvent(new W.Event('input', { bubbles: true })); await sleep(20);
    ok('typing shows on the slide at once', /Luke 2:8 typed/.test(sec('i3').textContent) && sec('i2') === other && D.activeElement === $('shText'));
    T.step(1); await sleep(20);
    ok('...and going on while a slide is typed into leaves the box alone', T.live().item === 'i4' && D.activeElement === $('shText') && T.ui().pres === 'pb' && $('shText').value === 'Luke 2:8 typed', JSON.stringify([T.live().item, T.ui().pres]));
    $('shText').blur(); }

  // looking something else up while the playlist runs
  T.go('pa', 0, { list: 'l1', item: 'i2', arr: '' }); await sleep(20);
  click(q('#shTree [data-folder="*"]')); await sleep(10); click(q('#shList [data-pres="pc"]')); await sleep(20);
  ok('a presentation opened from the library is shown on its own', all('#shGrid > .sh-sec').length === 1 && !!q('#shGrid .sh-tile[data-slide="c1"]'));
  key('ArrowRight'); await sleep(20);
  ok('...while → goes on through the playlist that is on air, and what was opened stays open', say() === 'verse two' && T.live().item === 'i2' && T.ui().pres === 'pc' && all('#shGrid > .sh-sec').length === 1, say());
  click(q('#shTree [data-list="l1"]')); await sleep(20);
  ok('back to the playlist: at the slide that is live', T.ui().listItem === 'i2' && T.ui().sel === 'a2' && sec('i2').querySelector('.live').classList.contains('sel'));

  // folding, headers, placeholder
  click(sec('i2').querySelector('.chev')); await sleep(20);
  ok('a song folds away to its title row', sec('i2').classList.contains('shut') && !sec('i2').querySelector('.sh-tile') && sec('i4').querySelectorAll('.sh-tile').length === 3);
  click(sec('i2').querySelector('.chev')); await sleep(20);
  ok('...and opens again, still live', sec('i2').querySelectorAll('.sh-tile.live').length === 1);
  menu(sec('i5').querySelector('.sh-ph')); ok('a placeholder offers what fills it', all('.ctx-menu .ctx-l').some(x => /Choose|Fill|presentation/i.test(x.textContent))); D.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  drag(sec('i2').querySelector('.sh-tile[data-slide="a1"]'), sec('i3').querySelector('.sh-tile')); await sleep(20);
  ok('a slide can\'t be dropped into another song by mistake', T.doc().pres[0].groups[0].slides.map(s => s.id).join() === 'a1,a2' && T.doc().pres[1].groups[0].slides.length === 1);
  drag(sec('i2').querySelector('.sh-tile[data-slide="a1"]'), sec('i2').querySelector('.sh-tile[data-slide="a3"]')); await sleep(20);
  ok('...but moves within its own', T.doc().pres[0].groups.map(g => g.slides.map(s => s.id).join('')).join() !== 'a1a2,a3', JSON.stringify(T.doc().pres[0].groups.map(g => g.slides.map(s => s.id))));
  T.undo(); await sleep(20);

  // made from the playlist: in the library and in the running order
  click(q('#shRun .sh-ib')); await sleep(10);
  ok('the + at the foot offers the open song and the playlist', all('.ctx-menu').some(m => /New slide/.test(m.textContent) && /Header/i.test(m.textContent)), all('.ctx-menu').map(m => m.textContent).join());
  D.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  click(q('#shTree [data-list="l2"]')); await sleep(20);
  ok('an empty playlist says what to do', /is empty/.test(q('#shGrid .sh-start').textContent) && T.ui().pres === '');
  click(q('#shTree [data-folder="*"]')); await sleep(10); drag(q('#shList [data-pres="pb"]'), q('#shTree [data-list="l2"]')); await sleep(20);
  ok('a presentation dropped on a playlist\'s name is added to it, and shows', T.doc().playlists[1].items.length === 1 && all('#shGrid > .sh-sec').length === 1 && !q('#shGrid .sh-start'));
  T.undo(); await sleep(20);

  /* ---- views ---- */
  click(q('#shTree [data-list="l1"]')); await sleep(20);
  click(q('.sh-vws [data-view="easy"]')); await sleep(20);
  ok('Words: the text of each slide in full, no pictures', $('shGrid').classList.contains('v-easy') && sec('i2').querySelector('.sh-tile .wd').textContent === 'verse one' && !sec('i2').querySelector('.sh-th'));
  ok('...what is live stays marked', all('#shGrid .sh-tile.live').length === 1);
  click(q('.sh-vws [data-view="table"]')); await sleep(20);
  ok('Table: a row with its picture, words, label and notes', !!sec('i2').querySelector('.sh-tile .sh-th') && /wait for the band/.test(sec('i2').querySelectorAll('.sh-tile')[1].querySelector('.nt').textContent));
  click(sec('i2').querySelectorAll('.sh-tile')[2]); await sleep(20);
  ok('...a click on a row puts it up', say() === 'the chorus');
  ok('the size slider and the view are kept', !!q('#shRun .sh-size input') && JSON.parse(W.localStorage.getItem('pplt.showsui.v1')).view === 'table');
  click(q('.sh-vws [data-view="grid"]')); await sleep(20);

  /* ---- how large the slides are ---- */
  { const ev = (c) => W.__ev(c), g = $('shGrid'), z = () => q('#shSize'), n = () => ev('shRowN.n'), tw = () => parseFloat(g.style.getPropertyValue('--tw')), set = (v) => { z().value = String(v); z().dispatchEvent(new W.Event('input', { bubbles: true })); }, size = (w, h) => { Object.defineProperty(g, 'clientWidth', { configurable: true, value: w }); Object.defineProperty(g, 'clientHeight', { configurable: true, value: h }); ev('shFit()'); };
    const was = ev('shUI.size'); size(1200, 900); ok('the slider has a step for every number of slides in a row', z().min === '1' && z().max === '8' && z().step === '1', [z().min, z().max]); const seen = []; for (let v = 1; v <= 8; v++) { set(v); seen.push(n()); } ok('...and each step is one slide fewer, down to one', seen.join() === '8,7,6,5,4,3,2,1', seen);
    ok('at the end one slide fills the page', tw() === 1167 && z().value === '8' && /one slide at a time/i.test(z().title), [tw(), z().title]); ok('...and the size is kept', JSON.parse(W.localStorage.getItem('pplt.showsui.v1')).size === ev('shUI.size') && ev('shUI.size') > 340, ev('shUI.size'));
    size(1200, 500); ok('a low window: the slide is as large as it is seen whole', tw() * 9 / 16 + 25 < 446 && tw() >= 700 && g.classList.contains('one'), tw()); size(1000, 900); ok('the column a little narrower: still one', n() === 1); size(1400, 900); ok('...and a little wider', n() === 1); size(1200, 900); set(7); size(1100, 900); ok('two stay two as well', n() === 2, n()); size(1300, 900); ok('...both ways', n() === 2, n());
    const wheel = (d, o) => { const e = new W.WheelEvent('wheel', Object.assign({ deltaY: d, bubbles: true, cancelable: true }, o)); g.dispatchEvent(e); return e.defaultPrevented; }; ok('Ctrl and the wheel: larger', wheel(-100, { ctrlKey: true }) && n() === 1, n()); ok('...and smaller', wheel(100, { metaKey: true }) && n() === 2, n()); ok('the wheel alone scrolls, as always', !wheel(100) && n() === 2);
    const m = ev('shSizes().map(x=>(x.check?"*":"")+x.label).join()'); ok('the same sizes in the menu of Tiles', /\*Two in a row,One at a time$/.test(m) && /^Small/.test(m), m); ev('shSizes().pop().run()'); ok('...one click: one at a time', n() === 1 && z().value === z().max); size(1900, 1000); ok('...and it stays one in a window twice as large', n() === 1 && z().value === z().max, n()); ok('the page that got smaller or larger keeps the size that was chosen', (() => { const s = ev('shUI.size'); ev('shZoomTo()'); return ev('shUI.size') === s && n() === 1; })()); size(1200, 900);
    click(q('.sh-vws [data-view="easy"]')); await sleep(20); ok('Words: the same slider makes the letters larger, further than before', z().max === '490' && z().step === '4', z().max); set(488); ok('...', parseFloat(g.style.getPropertyValue('--ez')) > 40, g.style.getPropertyValue('--ez')); click(q('.sh-vws [data-view="grid"]')); await sleep(20);
    delete g.clientWidth; delete g.clientHeight; ev(`shUI.size=${was}; shSaveUI(); shFit()`); await sleep(20); }

  /* ---- the usual transition ---- */
  T.set(Object.assign(T.doc(), {})); const ui0 = T.ui();
  const chip = () => sec('i2').querySelector('.sh-chip.txp'); ok('the usual transition is the built-in one until it is chosen', !ui0.tx && /Dissolve/.test(chip().textContent), chip().textContent);
  click(chip()); await sleep(20); click(all('.sh-txp .hd .seg button').find(b => b.textContent === 'Usual')); await sleep(20);
  click(q('.sh-pop [data-tx="cut"]'));
  await sleep(20); D.body.dispatchEvent(new W.Event('pointerdown', { bubbles: true })); ok('...its box closes with a click elsewhere', !q('.sh-pop')); T.go('pa', 0, { list: 'l1', item: 'i2', arr: '' }); await sleep(10);
  ok('chosen beside the title of a song, every slide without its own uses it', T.ui().tx && T.state().tx.type === T.ui().tx.type && /Cut/i.test(chip().textContent) && T.state().tx.type !== 'dissolve', JSON.stringify([T.ui().tx, T.state().tx]));
  { const d = T.doc(); d.pres[0].tx = { type: 'dissolve', dur: 900 }; T.set(d); await sleep(10); T.go('pa', 1, { list: 'l1', item: 'i2', arr: '' }); await sleep(10); }
  ok('...a presentation with its own keeps it', T.state().tx.type === 'dissolve' && T.state().tx.dur === 900);
  click(sec('i2').querySelectorAll('.sh-sh .sh-ib')[1]); await sleep(10); await pick(/^Transition and timing/); await pick(/^Use the usual transition/);
  ok('...until it is told to use the usual one', !T.doc().pres[0].tx);

  /* ---- the clear buttons do what the keys do ---- */
  T.bg({ src: '/bin/x.png', type: 'image' }); T.go('pa', 0, { list: 'l1', item: 'i2', arr: '' }); await sleep(20);
  click($('shClrSlide')); await sleep(20);
  ok('Clear Slide takes the words and leaves the background', !T.state().slide && !!T.state().bg && !$('shClrSlide').classList.contains('up') && $('shClrMedia').classList.contains('up'));
  click($('shClrMedia')); await sleep(20);
  ok('Clear Media takes the background; Clear everything is lit only while something is still up', !T.state().bg && !$('shClrMedia').classList.contains('up') && $('shClrAll').classList.contains('up') === /On air/.test($('shPos').textContent), $('shPos').textContent);
  T.bg({ src: '/bin/x.png', type: 'image' }); T.go('pa', 0, { list: 'l1', item: 'i2', arr: '' }); await sleep(20); click($('shClrAll')); await sleep(20);
  ok('Clear all takes both', !T.state().slide && !T.state().bg && !all('.sh-cl.up').length);

  /* ---- find, text, theme ---- */
  key('f', { ctrlKey: true }); await sleep(20);
  ok('Ctrl+F finds a presentation from anywhere on the page', !!q('.lt-ask') && /Find a presentation/.test(q('.lt-ask').textContent));
  key('f', { ctrlKey: true }); await sleep(10); ok('...once', all('.lt-ask').length === 1);
  D.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); { const x = q('.lt-ask'); if (x) { const cb = [...x.querySelectorAll('button')].find(z => /Cancel|Close/i.test(z.textContent + z.title)); if (cb) click(cb); else x.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); } } await sleep(20);
  click(q('#shInsp > .seg button:nth-child(3)')); await sleep(10); click($('shTextBtn')); await sleep(60);
  ok('Text goes straight to the selected slide\'s words', D.activeElement === $('shText') && !!$('shText').value, T.ui().insp); $('shText').blur();
  click($('shThemeBtn')); await sleep(10); { const g = all('.sh-pop .sh-tp button').find(x => /Gold/.test(x.textContent)); if (!g) throw new Error('no picture of the Gold theme'); click(g); await sleep(20); }
  ok('Theme sets the open presentation\'s', T.doc().pres.find(p => p.id === T.ui().pres).theme === 't1');

  /* ---- the columns ---- */
  const bar = q('.sh-vsplit.r'), ptr = (n, t, x) => { const e = new W.MouseEvent(t, { bubbles: true, cancelable: true, clientX: x, button: 0 }); n.dispatchEvent(e); };
  ptr(bar, 'pointerdown', 250); ptr(W, 'pointermove', 610); ptr(W, 'pointerup', 610); await sleep(10);
  ok('a column is dragged wider, within reason, and kept', JSON.parse(W.localStorage.getItem('pplt.showsui.v1')).wl === 360 && $('console-root').style.getPropertyValue('--shl') === '360px' && !D.body.classList.contains('sh-sizing'), JSON.stringify(T.ui().wl));
  bar.dispatchEvent(new W.MouseEvent('dblclick', { bubbles: true })); await sleep(10);
  ok('...a double-click gives it its usual width', !T.ui().wl && !$('console-root').style.getPropertyValue('--shl'));

  /* ---- deleted from somewhere else ---- */
  { const d = T.doc(); d.playlists = d.playlists.filter(l => l.id !== 'l1'); T.sync(W.showsForCloud(d)); await sleep(30); }
  ok('the open playlist deleted on another computer: the page settles on what is left', !q('#shTree [data-list="l1"]') && T.ui().mid === '' && T.ui().tab === 'library' && all('#shList [data-pres]').length === 3);
  { const d = T.doc(); d.folders = d.folders.filter(f => f.kind !== 'library'); T.sync(W.showsForCloud(d)); await sleep(30); }
  ok('...folders too: everything is still listed', all('#shList [data-pres]').length === 3 && all('#shTree [data-folder]').length === 1);

  W.close();

  /* ---- Click: Preview, and where → goes on from ---- */
  const kit = (ui, doc) => { const x = page(ui, doc), W = x.W, D = x.D; return Object.assign(x, {
    $: (id) => D.getElementById(id), q: (s) => D.querySelector(s), all: (s) => [...D.querySelectorAll(s)], sec: (id) => D.querySelector('#shGrid .sh-sec[data-sec="' + id + '"]'),
    click: (n) => n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true })), key: (k, o) => D.dispatchEvent(new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o || {}))),
    set: (n, v, t) => { n.value = v; n.dispatchEvent(new W.Event(t || 'input', { bubbles: true })); },
    menu: (n) => n.dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 })),
    pick: async (re) => { const it = [...D.querySelectorAll('.ctx-menu .ctx-l')].find(z => re.test(z.textContent)); if (!it) throw new Error('no menu item ' + re); it.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true })); await sleep(20); },
    say: () => W.ltShows.state() && W.ltShows.state().slide && W.ltShows.state().slide.text, bg: () => (W.ltShows.state() && W.ltShows.state().bg || {}).src || '',
    preview: async (on) => { clicks(W, on); await sleep(15); }, take: async () => { x.click(D.getElementById('btnTrans')); await sleep(40); } }); };
  { // the picture the Media button brings back
    const x = kit({ tab: 'playlists', list: 'l1', mid: 'l1', pres: 'pa', listItem: 'i2' }); await sleep(450); const T = x.W.ltShows, { $, q, all, sec, click, key, say, bg, preview, take } = x;
    const media = async () => { T.picked({ src: '/bin/pic.png', type: 'image', name: 'Pic' }); await sleep(20); };
    T.go('pb', 0, { list: 'l1', item: 'i3', arr: '' }); await sleep(10); click(q('#shTree [data-folder="*"]')); await sleep(10); click(q('#shList [data-pres="pc"]')); await sleep(20);
    await preview(true); await media(); ok('Preview: a picture from the Media button waits, nothing goes to air', T.live().pend.bg.src === '/bin/pic.png' && bg() === '' && say() === 'Luke 2:8 shepherds');
    key('ArrowRight'); await sleep(20);
    ok('...→ still goes on through the playlist that is live, not into what is open to look at', T.live().pend.slide === 'a1' && T.live().pend.item === 'i4', JSON.stringify(T.live().pend));
    ok('...and the picture waits with that slide', T.live().pend.bg && T.live().pend.bg.src === '/bin/pic.png' && /pic\.png/.test($('pvMon').innerHTML), $('pvMon').innerHTML.slice(0, 200));
    await take(); ok('...Take sends both', say() === 'verse one' && bg() === '/bin/pic.png' && T.live().item === 'i4' && !T.live().pend, say() + ' ' + bg());

    click(q('#shTree [data-list="l1"]')); await sleep(20); T.clear('all'); await sleep(10);
    click(sec('i2').querySelectorAll('.sh-tile')[1]); await sleep(10); await media();
    ok('a slide waiting, then a picture: the slide still waits', T.live().pend.slide === 'a2' && T.live().pend.bg.src === '/bin/pic.png' && !!sec('i2').querySelector('.pend'));
    await take(); ok('...and both go up', say() === 'verse two' && bg() === '/bin/pic.png');
    T.clear('all'); await sleep(10); click(sec('i2').querySelectorAll('.sh-tile')[0]); await sleep(10); click(sec('i0').querySelector('.sh-cue')); await sleep(10);
    ok('a playlist\'s cue after a waiting slide: both wait, both marked', T.live().pend.slide === 'a1' && !!sec('i2').querySelector('.sh-tile.pend') && sec('i0').querySelector('.sh-cue').classList.contains('pend'));
    await take(); ok('...both go up, and the cue is where → goes on from', say() === 'verse one' && bg() === '/bin/loop.mp4' && T.live().item === 'i0' && T.live().cue === true && sec('i0').querySelector('.sh-cue').classList.contains('live'), JSON.stringify([say(), bg(), T.live().item]));
    ok('...with the slide still marked on air, in its own place only, and in the list', all('#shGrid .sh-tile.live').length === 1 && !!sec('i2').querySelector('.sh-tile.live') && q('#shList [data-item="i2"]').classList.contains('airing') && q('#shList [data-item="i0"]').classList.contains('airing') && !q('#shList [data-item="i4"]').classList.contains('airing'));
    await preview(false); await media();
    ok('another picture put up over a cue\'s: the cue is no longer marked on air', bg() === '/bin/pic.png' && !sec('i0').querySelector('.sh-cue').classList.contains('live') && !q('#shList [data-item="i0"]').classList.contains('airing'));
    // Esc drops all of it
    await preview(true); click(sec('i2').querySelectorAll('.sh-tile')[2]); await sleep(10); key('Escape'); await sleep(10);
    ok('Esc: nothing waits any more', !T.live().pend && !q('#shGrid .pend') && say() === 'verse one');
    // a slide with its own background keeps it; typing keeps what waits with it
    { const d = T.doc(); d.pres[1].groups[0].slides[0].bg = { src: '/bin/own.png', type: 'image' }; T.set(d); await sleep(20); }
    await media(); click(sec('i3').querySelector('.sh-tile')); await sleep(10); await take();
    ok('a slide that brings its own background uses it', say() === 'Luke 2:8 shepherds' && bg() === '/bin/own.png', bg());
    click(sec('i2').querySelectorAll('.sh-tile')[0]); await sleep(10); await media(); x.set($('shText'), 'verse one, typed'); await sleep(420);
    ok('typing into the waiting slide keeps the picture waiting with it', T.live().pend && T.live().pend.bg && T.live().pend.bg.src === '/bin/pic.png'); await take();
    ok('...and Take sends the new words with it', say() === 'verse one, typed' && bg() === '/bin/pic.png');
    x.W.close(); }

  { // a restart, with a playlist only looked at
    const x = kit(); await sleep(450); x.click(x.q('#shTree [data-list="l1"]')); await sleep(20);
    const kept = JSON.parse(x.W.localStorage.getItem('pplt.showsui.v1')); x.W.close();
    const y = kit(kept); await sleep(450); ok('after a restart, Next is still the top of the playlist: its cue', y.sec('i0').querySelector('.sh-cue').classList.contains('next'));
    y.key(' '); await sleep(20); ok('...and Space runs it', y.bg() === '/bin/loop.mp4' && !y.say()); y.W.close(); }

  { // something from the library first, then the service
    const x = kit(); await sleep(450); const T = x.W.ltShows; x.click(x.q('#shList [data-pres="pc"]')); await sleep(20); x.click(x.q('#shGrid .sh-tile')); await sleep(20);
    x.click(x.q('#shTree [data-list="l1"]')); await sleep(20); x.key(' '); await sleep(20);
    ok('a library presentation still up: Space goes on through it', x.say() === 'please stand' && T.live().pres === 'pc');
    x.key('F1'); T.clear('all'); await sleep(20); x.click(x.q('#shTree [data-list="l2"]')); await sleep(10); x.click(x.q('#shTree [data-list="l1"]')); await sleep(20);
    ok('...cleared, and the playlist opened: Next is its top', x.sec('i0').querySelector('.sh-cue').classList.contains('next'));
    x.key(' '); await sleep(20); ok('...and Space starts it', x.bg() === '/bin/loop.mp4' && T.live().list === 'l1'); x.W.close(); }

  /* ---- the right column is always about what is selected ---- */
  { const d = DOC(); d.pres[0].arrs = [{ id: 'z1', name: 'Short', order: ['av'] }];
    const x = kit({ tab: 'playlists', list: 'l1', mid: 'l1', pres: 'pa', listItem: 'i2' }, d); await sleep(450); const T = x.W.ltShows, { $, q, all, sec, click } = x;
    click(sec('i2').querySelector('.sh-tile')); await sleep(20); click(sec('i2').querySelector('.sh-title')); await sleep(10); click(sec('i4').querySelector('.sh-tile')); await sleep(20);
    { const s = [...$('shInsp').querySelectorAll('select')].find(n => /order its groups/.test(n.title)); x.set(s, 'z1', 'change'); await sleep(20); }
    ok('the same song further down: its order is changed there, not at the first place', T.doc().playlists[0].items.find(i => i.id === 'i4').arr === 'z1' && !T.doc().playlists[0].items.find(i => i.id === 'i2').arr, JSON.stringify(T.doc().playlists[0].items.map(i => i.arr)));
    x.menu(sec('i3').querySelector('.sh-sh')); await sleep(10); ok('a right-click on another song\'s title: the right column is that song\'s', $('shPName').value === 'Reading B'); x.D.dispatchEvent(new x.W.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    // changes drawn by hand go back with Undo
    x.set($('shPName'), 'Renamed'); await sleep(10); ok('a new name shows in the title row at once', sec('i3').querySelector('.sh-title').textContent === 'Renamed'); T.undo(); await sleep(20);
    ok('...and Undo takes it back there too', sec('i3').querySelector('.sh-title').textContent === 'Reading B');
    const chip = () => sec('i3').querySelector('.sh-sh .sh-chip'), was = chip().textContent; click(chip()); await sleep(10); click(q('.sh-pop [data-tx="push"]')); await sleep(10); click(chip()); await sleep(10);
    click(chip()); await sleep(10); x.set(q('.sh-pop input[type=range]'), '900'); await sleep(10);
    ok('a song\'s own transition: opened again, only the length changes', T.doc().pres[1].tx.type === 'push' && T.doc().pres[1].tx.dur === 900, JSON.stringify(T.doc().pres[1].tx)); click(chip()); await sleep(10);
    T.undo(); T.undo(); await sleep(20); ok('...and Undo takes that back in the title row', !T.doc().pres[1].tx && chip().textContent === was, chip().textContent);
    { const s = [...$('shInsp').querySelectorAll('select')].find(n => /kind of presentation/.test(n.title)), dot = () => sec('i3').querySelector('.kd').style.background, k0 = dot(); x.set(s, 'song', 'change'); await sleep(20); ok('its kind\'s color changes in the middle as well', dot() !== k0); T.undo(); }
    click(q('.sh-vws [data-view="table"]')); await sleep(20); click(sec('i2').querySelector('.sh-tile')); await sleep(20); click(q('#shInsp > .seg button')); await sleep(10); x.set($('shNotes'), 'softly now'); await sleep(10);
    ok('Table: notes show in their row as they are typed', /softly now/.test(sec('i2').querySelector('.sh-tile .nt').textContent) && /softly now/.test(sec('i4').querySelector('.sh-tile .nt').textContent)); x.W.close(); }

  { // the first thing in an empty playlist; the open folder deleted
    const x = kit({ tab: 'playlists', list: 'l2', mid: 'l2' }); await sleep(450); const T = x.W.ltShows, { $, q, all, click } = x;
    const drag = (from, to) => { const ev = (t) => new x.W.MouseEvent(t, { bubbles: true, cancelable: true }); from.dispatchEvent(ev('dragstart')); to.dispatchEvent(ev('dragover')); to.dispatchEvent(ev('drop')); from.dispatchEvent(ev('dragend')); };
    click(q('#shTree [data-folder="f1"]')); await sleep(10); drag(q('#shList [data-pres="pa"]'), q('#shTree [data-list="l2"]')); await sleep(20);
    ok('the first song put in an empty playlist is open on the right as well', T.ui().pres === 'pa' && $('shText') && $('shText').value === 'verse one');
    x.menu(q('#shTree [data-folder="f1"]')); await sleep(10); await x.pick(/^Delete folder/);
    ok('the open folder deleted: everything is listed, nothing looks lost', T.ui().folder === '*' && all('#shList [data-pres]').length === 3 && $('shCount').textContent === '3'); x.W.close(); }

  { // a song that is there twice, deleted while its second place is live
    const d = DOC(); d.playlists[0].items.splice(5, 0, { id: 'i7', kind: 'pres', ref: 'pc' });
    const x = kit({ tab: 'playlists', list: 'l1', mid: 'l1', pres: 'pa', listItem: 'i4' }, d); await sleep(450); const T = x.W.ltShows;
    T.go('pa', 0, { list: 'l1', item: 'i4', arr: '' }); await sleep(20); x.click(x.q('#shTree [data-folder="*"]')); await sleep(10);
    x.menu(x.q('#shList [data-pres="pa"]')); await sleep(10); await x.pick(/^Delete presentation/);
    ok('a song that was there twice, deleted while live: Next is what came after it', !!x.q('#shNext .nt') && /good morning/.test(x.q('#shNext .nt').textContent), x.$('shNext').textContent);
    x.key('ArrowRight'); await sleep(20); ok('...and → puts it up', x.say() === 'good morning' && T.live().item === 'i7'); x.W.close(); }

  ok('no errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log('\nSHOWS-LAYOUT RESULT  pass=' + pass + '  fail=' + fail + '  ERRORS=' + (errors.length ? errors.slice(0, 3).join(' | ') : 'NONE'));
  process.exit(fail || errors.length ? 1 : 0);
})().catch(e => { console.log('**FAIL**  threw: ' + e.stack); console.log('\nSHOWS-LAYOUT RESULT  pass=' + pass + '  fail=' + (fail + 1) + '  ERRORS=THREW'); process.exit(1); });
