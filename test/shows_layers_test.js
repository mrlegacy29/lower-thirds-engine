// SHOWS, the layers above the slide and the media drawer.
//
// Checked here:
//   - what goes on a screen: messages over props over announcements over the slide, each one
//     switched on or off per screen; an announcement stands in for the slide, which comes back;
//   - one clear for each layer (F2 slide, F3 media, F4 props, F6 messages, F7 announcement),
//     and everything for F1 and for ProPresenter's own Clear All;
//   - a presentation that goes to Announcements: air, the arrow keys, Preview then Take, typing;
//   - props and messages: up, down, edited while up, deleted while up, Undo, designed in Builder;
//   - a restart puts back what was up; a library from an older version reads unchanged, and an
//     older computer's copy in the cloud doesn't wipe the props and messages;
//   - ProPresenter with the air already: its Clear All, its next slide; the words in a lower third;
//   - what the outputs are SENT (the last POST), not only what the console thinks is up;
//   - a video in front: the words come down, the next slide takes it away;
//   - the media drawer: folders, search, a click, Preview, dragging to a playlist and a slide.
const fs = require('fs'), path = require('path');
const { clicks } = require('./_settings');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + extra)); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const errors = [];
const H = (c) => c.repeat(64), F = { sky: H('a') + '.jpg', loop: H('b') + '.mp4', logo: H('c') + '.png', far: H('d') + '.jpg', t: H('e') + '.webp' };
const BIN = { folders: [{ id: 'bf', name: 'Christmas' }, { id: 'bk', name: 'Loops', parent: 'bf' }], items: [
  { id: 'm1', file: F.sky, name: 'Blue sky', kind: 'image', bytes: 10, added: 3, thumb: F.t }, { id: 'm2', file: F.loop, name: 'Snow loop', kind: 'video', dur: 30, bytes: 10, folder: 'bk', added: 2 },
  { id: 'm3', file: F.logo, name: 'Church logo', kind: 'image', alpha: true, fav: true, bytes: 10, added: 1 }, { id: 'm4', file: F.far, name: 'Far away', kind: 'image', bytes: 10, added: 0 }] };

function boot(seed, o) {
  const posts = [];
  const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = (m) => errors.push('alert: ' + m);
      w.fetch = (u, q) => { u = String(u); let j = {};
        if (/\/bin$/.test(u)) j = { files: [F.sky, F.loop, F.logo, F.t].map(name => ({ name, bytes: 10 })), dir: '/x' };
        if (/\/show$/.test(u)) { if (q && q.method === 'POST') posts.push(JSON.parse(q.body)); else if (o && o.show) j = o.show; }
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(j), text: () => Promise.resolve(JSON.stringify(j)) }); };
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
      w.console.error = (...a) => errors.push(a.join(' ').slice(0, 300));
      w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message));
      Object.keys(seed).forEach(k => w.localStorage.setItem(k, typeof seed[k] === 'string' ? seed[k] : JSON.stringify(seed[k])));
    } });
  return { W: dom.window, D: dom.window.document, posts };
}
const slides = (id, ...t) => [{ id: id + 'g', name: 'Verse 1', slides: t.map((text, i) => ({ id: id + (i + 1), text })) }];
const DOC = () => ({ v: 1, folders: [],
  pres: [{ id: 'pa', name: 'Song A', kind: 'song', groups: slides('a', 'verse one', 'verse two', 'verse three') },
    { id: 'pn', name: 'Notices', kind: 'announcement', dest: 'ann', groups: slides('n', 'Potluck Sunday', 'Youth group Friday') }],
  playlists: [{ id: 'l1', name: 'Sunday', items: [{ id: 'i1', kind: 'pres', ref: 'pa' }, { id: 'i2', kind: 'pres', ref: 'pn' }] }], themes: [],
  props: [{ id: 'o1', name: 'Logo', media: { src: '/bin/logo.png', type: 'image' }, pos: 'tr', size: 12 }, { id: 'o2', name: 'Phones', text: 'Silence your phones', pos: 'bl' }],
  msgs: [{ id: 'g1', text: 'Blue Honda, lights on', pos: 'bottom' }, { id: 'g2', text: 'Nursery needs a parent', pos: 'top', color: '#00AA00' }],
  screens: [{ id: 'main', show: { lower: true, slides: 'theme', media: true } }] });
const page = (ui, doc, o) => boot(Object.assign({ 'pplt.shows.v1': doc || DOC(), 'pplt.view.v1': '"shows"', 'pplt.bin.v1': BIN }, ui ? { 'pplt.showsui.v1': ui } : {}), o);

(async () => {
  let { W, D, posts } = page({ tab: 'library', pres: 'pa' }), T = W.ltShows; await sleep(450);
  const $ = (id) => D.getElementById(id), all = (s, r) => [...(r || D).querySelectorAll(s)], click = (n, o) => n.dispatchEvent(new W.MouseEvent('click', Object.assign({ bubbles: true, detail: 1 }, o || {})));
  const key = (k, o, t) => { const e = new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o || {})); (t || D.body).dispatchEvent(e); return e; };
  const ids = () => T.onStage().ids, on = (re) => ids().some(i => re.test(i)), up = () => all('.sh-cl.up').map(b => b.id).sort().join(' ');
  const layers = (st, sc, src) => W.eval('(s,c,r)=>showLayersFor(s,normScreen(c),r||"shows",{})')(st, sc || { id: 'main', show: { slides: 'theme', media: true } }, src);
  const tab = (k) => click(D.querySelector('#shInsp [data-tab="' + k + '"]'));

  /* ---- what goes on a screen ---- */
  const st = { slide: { text: 'words', theme: '' }, bg: { src: '/bin/x.png', type: 'image' }, ann: { text: 'notice', theme: '' }, props: DOC().props, msgs: DOC().msgs, themes: {}, tx: null };
  const z = (re, l) => l.filter(d => re.test(d.id)).map(d => d.layer);
  let L = layers(st);
  ok('messages are over props, props over the announcement, the announcement over the media', Math.min(...z(/^sh:m:/, L)) > Math.max(...z(/^sh:p:/, L)) && Math.min(...z(/^sh:p:/, L)) > Math.max(...z(/^sh:a:/, L)) && Math.min(...z(/^sh:a:/, L)) > Math.max(...z(/^sh:bg:/, L)));
  ok('...and all of it over any lower third', Math.min(...z(/^sh:[apm]:/, L)) > 1000);
  ok('an announcement stands in for the slide: words never sit on words', !L.some(d => d.id === 'sh:text') && L.some(d => d.id === 'sh:a:text'));
  ok('...on a screen that leaves announcements out, the slide is still there', (l => l.some(d => d.id === 'sh:text') && !l.some(d => /^sh:a:/.test(d.id)))(layers(st, { id: 's2', show: { slides: 'theme', ann: false } })));
  ok('a screen can leave out props', !layers(st, { id: 's2', show: { props: false } }).some(d => /^sh:p:/.test(d.id)));
  ok('a screen can leave out messages', !layers(st, { id: 's2', show: { msgs: false } }).some(d => /^sh:m:/.test(d.id)));
  ok('a screen saved before this shows all three', (s => s.ann && s.props && s.msgs)(W.eval('normScreen({id:"x",show:{slides:"off"}}).show')));
  ok('with ProPresenter on air they are up just the same', (l => [/^sh:a:/, /^sh:p:/, /^sh:m:/].every(r => l.some(d => r.test(d.id))) && !l.some(d => d.id === 'sh:text'))(layers(st, null, 'pp')));
  const m2 = L.filter(d => /^sh:m:/.test(d.id)), b2 = layers({ msgs: [{ id: 'x', text: 'one' }, { id: 'y', text: 'two' }] }).filter(d => /^sh:m:/.test(d.id));
  ok('one message at the top and one at the foot are where they say', m2.find(d => /g2/.test(d.id)).layout.y === 0 && m2.find(d => /g1/.test(d.id)).layout.y > 900);
  ok('two at the foot stack, they don\'t cover each other', b2[0].layout.y !== b2[1].layout.y);
  ok('a prop in a corner stays inside the screen', L.filter(d => /^sh:p:/.test(d.id)).every(d => d.layout.x >= 0 && d.layout.y >= 0 && d.layout.x + d.layout.w <= 1920 && d.layout.y + d.layout.h <= 1080));

  /* ---- a presentation that goes to Announcements ---- */
  T.go('pa', 1); await sleep(20);
  ok('a slide is up', on(/^sh:text$/) && T.state().slide.text === 'verse two' && up() === 'shClrAll shClrSlide', up());
  T.open('pn'); await sleep(20); click(all('#shGrid .sh-tile')[0]); await sleep(30);
  ok('its slide goes to the announcement layer, and the slide under it is left alone', T.state().ann.text === 'Potluck Sunday' && T.state().slide.text === 'verse two');
  ok('...the outputs hear both', (p => p.ann && p.slide && p.v === 1)(posts[posts.length - 1]));
  ok('...it is what shows', on(/^sh:a:text$/) && !on(/^sh:text$/));
  ok('...and it is marked as live', all('#shGrid .sh-tile')[0].classList.contains('live'));
  ok('...with its own clear lit', up() === 'shClrAll shClrAnn shClrSlide', up());
  ok('its title says where it goes', /Announcements/.test(D.querySelector('.sh-dest').textContent));
  key('ArrowRight'); await sleep(30);
  ok('the arrow keys go on through the announcements', T.state().ann.text === 'Youth group Friday' && T.state().slide.text === 'verse two' && all('#shGrid .sh-tile')[1].classList.contains('live'));
  const ta = $('shText'); ta.value = 'Youth group SATURDAY'; ta.dispatchEvent(new W.Event('input', { bubbles: true })); await sleep(400);
  ok('words typed while it is up follow on air', T.state().ann.text === 'Youth group SATURDAY');
  key('F7'); await sleep(30);
  ok('F7 takes the announcement down, and the slide under it is back', !T.state().ann && on(/^sh:text$/) && !on(/^sh:a:/) && T.state().slide.text === 'verse two');
  T.go('pn', 0); await sleep(20); T.go('pa', 2); await sleep(20);
  ok('a new slide under an announcement leaves the announcement up', T.state().ann.text === 'Potluck Sunday' && T.state().slide.text === 'verse three');
  key('F2'); await sleep(30);
  ok('F2 takes only the slide', !T.state().slide && !!T.state().ann);
  T.clear('all'); await sleep(20);

  /* ---- props ---- */
  T.go('pa', 0); tab('props'); await sleep(20);
  const prop = (i) => all('#shProps .sh-look')[i], msg = (i) => all('#shMsgsList .sh-msgr')[i];
  ok('the Props tab has a tile for each prop', all('#shProps .sh-look').length === 2);
  click(prop(0)); await sleep(30);
  ok('a click puts one up, and the slide stays', T.state().props.length === 1 && on(/^sh:p:o1/) && on(/^sh:text$/) && prop(0).classList.contains('live'));
  click(prop(1)); await sleep(30);
  ok('another joins it', T.state().props.map(p => p.id).join() === 'o1,o2');
  T.go('pa', 1); await sleep(20);
  ok('they stay up when the slide changes', T.state().props.length === 2 && on(/^sh:p:o1/) && on(/^sh:p:o2/));
  click(prop(0)); await sleep(30);
  ok('a second click takes that one down', T.state().props.map(p => p.id).join() === 'o2' && !on(/^sh:p:o1/));
  click(prop(1)); click(prop(1)); await sleep(30);
  const pt = $('shPropText'); pt.value = 'Phones off please'; pt.dispatchEvent(new W.Event('input', { bubbles: true })); await sleep(400);
  ok('changing one that is up changes it on air', T.state().props[0].text === 'Phones off please');
  click(all('.sh-pos button')[4]); await sleep(400);
  ok('...its place too', T.state().props[0].pos === 'cc' && all('.sh-pos button')[4].classList.contains('on'));
  key('F4'); await sleep(30);
  ok('F4 takes every prop down, and nothing else', !T.state().props.length && !!T.state().slide && !on(/^sh:p:/) && !prop(1).classList.contains('live'));
  T.toggle('props', 'o1', true); await sleep(20); const n0 = T.doc().props.length;
  T.set(Object.assign(T.doc(), { props: T.doc().props.filter(p => p.id !== 'o1') })); await sleep(400);
  ok('deleting one that is up takes it off the screens', T.doc().props.length === n0 - 1 && !T.state().props.length && !on(/^sh:p:o1/));
  T.set(DOC()); tab('props'); await sleep(20);
  W.eval('0'); prop(0).dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true })); await sleep(10);
  const item = (t) => all('.ctx button, .ctxm button, [role=menuitem]').find(b => b.textContent.trim().startsWith(t));
  ok('right-click has Edit, Design, Duplicate and Delete', ['Edit', 'Design in Builder', 'Duplicate', 'Delete prop'].every(item));
  click(item('Delete prop')); await sleep(20);
  ok('Delete prop deletes it, and Undo brings it back', T.doc().props.length === 1 && (T.undo(), T.doc().props.length === 2));

  /* ---- designed in Builder ---- */
  tab('props'); click(prop(1)); await sleep(20); T.clear('props');
  click(all('#shInsp .acts button').find(b => /Design/.test(b.textContent))); await sleep(60);
  ok('Design in Builder opens the prop as layers', /Designing a prop/.test($('shEdBar').textContent));
  T.layersDone(true); await sleep(60);
  ok('...and saving puts them on the prop', (p => p.layers && p.layers.length === 1 && p.layers[0].type === 'text')(T.doc().props[1]) && !$('shEdBar'));
  T.toggle('props', 'o2', true); await sleep(20);
  ok('...which goes up as designed, words and all', on(/^sh:p:o2/) && /Silence your phones/.test(JSON.stringify(T.state().props[0].layers)));
  T.clear('all');

  /* ---- messages ---- */
  tab('msgs'); await sleep(20); T.go('pa', 0);
  click(msg(0)); await sleep(30);
  ok('a click shows a message over the slide', T.state().msgs[0].text === 'Blue Honda, lights on' && on(/^sh:m:g1/) && on(/^sh:text$/) && msg(0).classList.contains('live'));
  ok('...and its clear is lit', $('shClrMsgs').classList.contains('up'));
  key('F6'); await sleep(30);
  ok('F6 takes messages down, and nothing else', !T.state().msgs.length && !!T.state().slide && !msg(0).classList.contains('live'));
  click($('shMsgAdd')); await sleep(20); const mt = $('shMsgText'); mt.value = 'Red Ford, please move'; mt.dispatchEvent(new W.Event('input', { bubbles: true })); key('Enter', {}, mt); await sleep(400);
  ok('a new one: type it, Enter shows it', T.state().msgs.length === 1 && T.state().msgs[0].text === 'Red Ford, please move' && T.doc().msgs.length === 3);
  T.toggle('props', 'o1', true); T.bg({ src: '/bin/x.png', type: 'image' }); T.go('pn', 0); await sleep(30);
  ok('everything up at once lights every clear', all('.sh-cl.up').length === 6, up());
  key('F3'); await sleep(20); ok('F3 takes only the media', !T.state().bg && !!T.state().ann && T.state().props.length === 1 && T.state().msgs.length === 1);
  click($('shClrAll')); await sleep(40);
  ok('Clear all takes every layer', !up() && !ids().filter(i => /^sh:/.test(i)).length && !T.state().ann && !T.state().props.length && !T.state().msgs.length, up());
  await sleep(520); T.toggle('msgs', 'g1', true); await sleep(20); click($('shClrAll')); await sleep(30);     // one press, one clear: a second within half a second is the same press
  ok('...a message alone too, with no slide of Shows\' on air', !T.state().msgs.length && !up());

  /* ---- Preview, then Take ---- */
  T.go('pa', 0); await sleep(20); T.open('pn'); await sleep(20);
  clicks(W, true); await sleep(20); click(all('#shGrid .sh-tile')[0]); await sleep(40);
  ok('Click: Preview: the announcement waits, nothing has changed on air', !T.state().ann && T.live().pend && T.onStage('pv').ids.some(i => /^sh:a:text/.test(i)) && all('#shGrid .sh-tile')[0].classList.contains('pend'));
  click($('btnTrans')); await sleep(60);
  ok('...Take sends it, over the slide', T.state().ann && T.state().ann.text === 'Potluck Sunday' && T.state().slide.text === 'verse one' && !T.live().pend);
  click(all('#shRun .seg button')[0]); T.clear('all'); await sleep(20);

  /* ---- a video in front ---- */
  T.go('pa', 0); await sleep(20); T.bg({ src: '/bin/w.mp4', type: 'video', fg: true, loop: false }); await sleep(30);
  ok('a video played in front takes the words down', !T.state().slide && T.state().bg.fg && T.state().bg.loop === false && !on(/^sh:text$/));
  T.go('pa', 1); await sleep(30);
  ok('...and the next slide takes it away', T.state().slide.text === 'verse two' && !T.state().bg);
  T.bg({ src: '/bin/w.mp4', type: 'video' }); await sleep(20); T.go('pa', 2); await sleep(20);
  ok('...while a background stays behind the slides', T.state().bg && !T.state().bg.fg && T.state().slide.text === 'verse three'); T.clear('all');

  /* ---- the media drawer ---- */
  ok('the drawer is open where there is room for it', $('shBin').classList.contains('open')); click(all('#shBin .sh-ib').find(b => /^Fold the media/.test(b.title))); await sleep(60); ok('...its arrow folds it away', !$('shBin').classList.contains('open') && !!$('shBinShow'));
  click($('shBinShow')); await sleep(160);
  const media = () => all('#shBinGrid .sh-m'), names = () => media().map(b => b.querySelector('.nm').textContent).join('|'), tile = (n) => media().find(b => b.querySelector('.nm').textContent === n);
  ok('...and Show opens it again: motion graphics, then stills, newest first in each', $('shBin').classList.contains('open') && names() === 'Snow loop|Blue sky|Church logo|Far away', names());
  ok('...along the foot of the whole page, under all three columns', $('shBin').parentNode === $('showsRoot') && $('showsRoot').lastElementChild === $('shBin') && /\.sh-bin\{[^}]*grid-column:1\/-1/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'lt.html'), 'utf8')));
  ok('...with the bin\'s folders beside it, one inside the other', all('#shBinSide .sh-row').map(r => r.querySelector('.nm').textContent).join('|') === 'All your media|Favorites|Live inputs|Christmas|Loops');
  click(all('#shBinSide .sh-row')[3]); ok('a folder shows what is in it and in the folders inside', names() === 'Snow loop');
  click(all('#shBinSide .sh-row')[1]); ok('Favorites', names() === 'Church logo');
  click(all('#shBinSide .sh-row')[0]); const bq = $('shBinQ'); bq.value = 'loop'; bq.dispatchEvent(new W.Event('input', { bubbles: true })); ok('search finds by name', names() === 'Snow loop'); bq.value = ''; bq.dispatchEvent(new W.Event('input', { bubbles: true }));
  const seg = (t) => all('#shBinKinds button').find(b => b.textContent.trim() === t); click(seg('Motion')); ok('Motion graphics only', names() === 'Snow loop', names()); click(seg('Stills')); ok('Stills only', names() === 'Blue sky|Church logo|Far away', names()); click(seg('All'));
  T.go('pa', 0); await sleep(20); click(tile('Blue sky'));
  ok('a click puts it up at once, behind the slide', T.state().bg.src === '/bin/' + F.sky && T.state().bg.name === 'Blue sky' && !!T.state().slide);
  ok('...and it is marked', tile('Blue sky').classList.contains('live') && !tile('Snow loop').classList.contains('live'));
  click(tile('Far away')); await sleep(20); ok('one whose file isn\'t here says so, and what is up stays', T.state().bg.src === '/bin/' + F.sky && /isn.t on this computer any more/.test(D.body.textContent));
  clicks(W, true); await sleep(20); click(tile('Snow loop')); await sleep(30);
  ok('Click: Preview: it waits there instead', T.state().bg.src === '/bin/' + F.sky && tile('Snow loop').classList.contains('pend')); key('Escape'); click(all('#shRun .seg button')[0]); await sleep(20);
  tile('Snow loop').dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true })); await sleep(10); click(item('Play it in front')); await sleep(30);
  ok('right-click: play it in front, once', T.state().bg.fg && T.state().bg.loop === false && T.state().bg.name === 'Snow loop' && !T.state().slide); T.clear('all');
  const drag = (from, to) => { from.dispatchEvent(new W.Event('dragstart', { bubbles: true })); const ev = (k) => { const e = new W.Event(k, { bubbles: true, cancelable: true }); to.dispatchEvent(e); return e.defaultPrevented; }; const took = ev('dragover'); ev('drop'); from.dispatchEvent(new W.Event('dragend')); return took; };
  T.open('pa'); await sleep(20);
  ok('dropped on a slide it becomes that slide\'s background', drag(tile('Blue sky'), all('#shGrid .sh-tile')[1]) && (await sleep(20), T.doc().pres[0].groups[0].slides[1].bg.name === 'Blue sky') && !T.state().bg);
  ok('...with Undo', (T.undo(), !T.doc().pres[0].groups[0].slides[1].bg));
  ok('dropped on a playlist it joins it as a cue', drag(tile('Snow loop'), D.querySelector('[data-list="l1"]')) && (await sleep(20), (i => i.length === 3 && i[2].kind === 'media' && i[2].media.type === 'video')(T.doc().playlists[0].items)));
  tab('props'); ok('dropped on the Props tab it becomes a prop', drag(tile('Church logo'), D.querySelector('.sh-looks')) && (await sleep(20), (p => p.length === 3 && p[2].name === 'Church logo')(T.doc().props)));
  click(all('.sh-binh .sh-ib').find(b => (b.getAttribute('title') || b.getAttribute('data-tip') || b.getAttribute('aria-label') || '').startsWith('Fold the media'))); await sleep(20); ok('folded away it stays that way', !$('shBin').classList.contains('open') && T.ui().bin === false);
  W.close();

  /* ---- what the outputs are sent, and ProPresenter with the air ---- */
  { const L1 = { id: 'l1', name: 'Sunday', items: [{ id: 'j1', kind: 'pres', ref: 'pn' }, { id: 'jv', kind: 'media', name: 'Welcome', media: { src: '/bin/w.mp4', type: 'video', fg: true, loop: false } }, { id: 'j2', kind: 'pres', ref: 'pa' }, { id: 'j3', kind: 'media', name: 'Pic', media: { src: '/bin/p.jpg', type: 'image' } }] };
    const { W, D, posts } = page({ tab: 'library', pres: 'pa', insp: 'msgs', bin: true }), T = W.ltShows, $ = (id) => D.getElementById(id); await sleep(450);
    const sent = () => posts[posts.length - 1], hit = (k, t) => { const e = new W.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }); (t || D.body).dispatchEvent(e); return e; };
    const say = (o) => { o = o || sent(); return [o.slide && o.slide.text, o.ann && o.ann.text, o.bg && o.bg.src].map(x => x || '-').join(' / '); };
    const type = (id, v) => { const n = $(id); n.focus(); n.value = v; n.dispatchEvent(new W.Event('input', { bubbles: true })); return n; };
    const row = (n) => D.querySelectorAll('#shMsgsList .sh-msgr')[n], reset = async (doc) => { T.clear('all'); await sleep(10); if (doc) { T.set(doc); await sleep(10); } };
    T.go('pa', 0); await sleep(20); click(row(0)); await sleep(20); let n = posts.length; const ta = type('shMsgText', 'Red Honda, lights on'); await sleep(400);
    ok('a message corrected while it is up is sent to the screens', posts.length > n && sent().msgs[0].text === 'Red Honda, lights on');
    hit('F6', ta); await sleep(20); ok('F6 works while typing in its box, as F1 and F2 do', !sent().msgs.length);
    T.toggle('msgs', 'g1', true); T.toggle('props', 'o2', true); await sleep(20); n = posts.length; const there = T.doc(); there.props[1].text = 'Phones off'; T.sync(there); await sleep(450);
    ok('a prop another computer changed is sent as well', posts.length > n && sent().props[0].text === 'Phones off', JSON.stringify(sent().props));
    $('shMsgText').focus(); const gone = T.doc(); gone.msgs = gone.msgs.filter(m => m.id !== 'g1'); T.sync(gone); await sleep(400);
    ok('a message deleted on another computer comes down, and its box closes', !sent().msgs.length && ![...D.querySelectorAll('#shMsgText')].some(t => /Red Honda/.test(t.value)) && T.toggle('msgs', 'g1', true) === false);

    const on = { layers: { slide: true }, allOff: false, group: '', label: '' }, off = { layers: { slide: false, media: false }, allOff: true };
    await reset(DOC()); T.pp('PP verse 1', true, false, on); await sleep(20); T.pp('PP verse 2', true, false, on); T.toggle('props', 'o1', true); T.toggle('msgs', 'g2', true); T.go('pn', 0); T.bg({ src: '/bin/p.jpg', type: 'image' }); await sleep(20);
    T.pp('PP verse 3', true, false, on); await sleep(20); ok('ProPresenter\'s next slide leaves the layers up', T.src() === 'pp' && !!sent().ann && sent().props.length === 1 && !!sent().bg, say());
    T.pp('', false, true, off); await sleep(30); ok('...its Clear All takes them all down, with ProPresenter on air', !sent().ann && !sent().props.length && !sent().msgs.length && !sent().bg && !T.onStage().ids.length, JSON.stringify(T.onStage().ids));
    T.toggle('props', 'o1', true); await sleep(20); T.pp('', false, true, off); await sleep(20); ok('...once: a prop put up while it stays cleared is left alone', sent().props.length === 1);
    T.pp('PP verse 4', true, false, on); await sleep(20); T.bg({ src: '/bin/w.mp4', type: 'video', fg: true, loop: false }); await sleep(20); const f1 = T.onStage().ids.find(i => /^sh:bg:/.test(i));
    await sleep(5); T.bg({ src: '/bin/w.mp4', type: 'video', fg: true, loop: false }); await sleep(20); const f2 = sent(); ok('the same video in front again starts again', f1 && f2.bg.n > 0 && !!T.onStage().ids.find(i => /^sh:bg:/.test(i) && i !== f1), f1 + ' ' + T.onStage().ids);
    T.pp('PP verse 5', true, false, on); await sleep(30); ok('...and ProPresenter\'s next slide takes it away', T.src() === 'pp' && !sent().bg, say());

    // the arrow keys after an announcement
    await reset(DOC()); T.open('pa'); T.go('pa', 1); T.open('pn'); T.go('pn', 0); await sleep(20); hit('F7'); await sleep(20); hit('ArrowRight'); await sleep(20);
    ok('the announcement taken down, the arrow keys go on with the song', say() === 'verse three / - / -', say());
    await reset(); T.go('pa', 1); T.go('pn', 0); await sleep(20); hit('F7'); T.open('pa'); await sleep(20); hit('ArrowRight'); await sleep(20); ok('...from where it was, opened again or not', say() === 'verse three / - / -', say());
    await reset(Object.assign(DOC(), { playlists: [L1] })); T.open('pn', { list: 'l1', item: 'j1' }); await sleep(20); const walk = []; for (let i = 0; i < 7; i++) { hit('ArrowRight'); await sleep(20); walk.push(say()); }
    ok('a playlist goes from announcements to the welcome video to the song, one at a time', walk.join(' | ') === '- / Potluck Sunday / - | - / Youth group Friday / - | - / - / /bin/w.mp4 | verse one / - / - | verse two / - / - | verse three / - / - | verse three / - / /bin/p.jpg', walk.join(' | '));
    await reset(Object.assign(DOC(), { playlists: [{ id: 'l1', name: 'S', items: [L1.items[0], L1.items[2]] }] })); T.open('pn', { list: 'l1', item: 'j1' }); T.go('pn', 1, { list: 'l1', item: 'j1' }); await sleep(20); hit('ArrowRight'); await sleep(20); ok('...and straight to the song: it isn\'t left hidden under the announcement', say() === 'verse one / - / -', say());
    T.go('pn', 0); await sleep(10); T.clear('slide'); T.go('pa', 0); await sleep(20); ok('a slide clicked under an announcement leaves it up, and says so', say() === 'verse one / Potluck Sunday / -' && /still up, over this slide/.test(D.body.textContent), say());

    // Preview, then Take
    const seg = (i) => clicks(W, !!i), vid = () => ({ src: '/bin/w.mp4', type: 'video', fg: true, loop: false }), take = () => T.take();
    await reset(Object.assign(DOC(), { playlists: [L1] })); T.open('pa'); seg(1); T.go('pa', 0); T.picked(vid()); await sleep(20); take(); await sleep(20); ok('words waiting, then a video in front: Take plays the video alone', say() === '- / - / /bin/w.mp4', say());
    T.picked(vid()); T.go('pa', 1); await sleep(20); take(); await sleep(20); ok('...the other way round, the words', say() === 'verse two / - / -', say());
    T.go('pn', 0); take(); await sleep(20); ok('an announcement over it', say() === 'verse two / Potluck Sunday / -', say()); seg(0); await reset();

    // where it goes, changed while it is up
    T.go('pn', 0); await sleep(20); T.open('pn'); await sleep(20); click(D.querySelector('#shInsp [data-tab="pres"]')); await sleep(20); const dest = (v) => { const d = $('shDest'); d.value = v; d.dispatchEvent(new W.Event('change', { bubbles: true })); };
    dest(''); await sleep(30); ok('"Goes to" changed to Slide while it is up: it goes along', say() === 'Potluck Sunday / - / -', say());
    dest('ann'); await sleep(30); ok('...and back', say() === '- / Potluck Sunday / -', say()); await reset();

    // the drawer
    const tiles = () => [...D.querySelectorAll('#shBinGrid .sh-m')], t0 = tiles()[1]; T.binSaved(); await sleep(120); ok('the drawer keeps its tiles when the bin is saved again', tiles()[1] === t0 && tiles().length === 4);
    const clip = (n) => ({ src: '/bin/' + n + '.mp4', type: 'video', name: n }), pack = (n) => { let done; const p = new Promise(r => { done = r; }); T.binUse({ name: n, pm: {} }, p); return () => { done(clip(n)); return sleep(20); }; };
    await reset(DOC()); let here = pack('star'); await here(); ok('a pack\'s video goes up when its download ends', say() === '- / - / /bin/star.mp4', say());
    await reset(); here = pack('star'); T.go('pa', 0); await sleep(10); await here(); ok('...but not over a slide put up while it came down: it asks for another click', say() === 'verse one / - / -' && /star.? is here now/.test(D.body.textContent), say());
    await reset(); T.go('pa', 0); here = pack('star'); T.clear('all'); await sleep(10); await here(); ok('...nor after a clear', say() === '- / - / -', say());
    await reset(); here = pack('star'); const second = pack('snow'); await second(); await here(); ok('...and of two, the one clicked last', say() === '- / - / /bin/snow.mp4', say());
    await reset(); T.pp('PP verse 6', true, false, on); await sleep(20); here = pack('star'); T.pp('PP verse 7', true, false, on); await sleep(10); await here(); ok('...nor once ProPresenter has moved on', !sent().bg, say());

    // away in Builder and back: other media, other keys
    const view = (v) => { click(D.querySelector('[data-view="' + v + '"]')); return sleep(60); }; await view('builder'); const bin = JSON.parse(JSON.stringify(BIN)); bin.items.push({ id: 'm5', file: F.sky, name: 'New picture', kind: 'image', bytes: 10, added: 9 }); T.binSaved(bin); await sleep(20); await view('shows');
    ok('media added in Builder is in the drawer on the way back', tiles().length === 5 && /New picture/.test($('shBinGrid').textContent), tiles().length);
    ok('F3 clears the media', /F3/.test($('shClrMedia').textContent)); await view('builder'); W.localStorage.setItem('pplt.clearkey.v1', JSON.stringify({ key: 'F3', on: true })); await view('shows');
    ok('...unless F3 has been given to another clear in Settings: its button says so', !/F3/.test($('shClrMedia').textContent), $('shClrMedia').textContent);
    W.close(); }
  { // a look whose lower third takes the words, on the usual "auto" screen
    const look = W0 => { const c = W0.eval('defaultConfig()'); c.elements = c.elements.filter(e => e.type === 'scripture').slice(0, 1).map(e => { e.source = { kind: 'live', requireRef: false }; e.visible = true; e.vis = 'auto'; return e; }); return JSON.stringify(c); };
    const a = page(null, null); await sleep(450); const cfg = look(a.W); a.W.close(); const doc = DOC(); doc.screens = [{ id: 'main', show: { lower: true, slides: 'auto', media: true } }];
    const { W, D } = boot({ 'pplt.shows.v1': doc, 'pplt.view.v1': '"shows"', 'pplt.program.v2': cfg, 'pplt.preview.v2': cfg }), T = W.ltShows; await sleep(500);
    const lower = () => T.onStage().look.length; T.go('pa', 0); await sleep(700); const before = lower(), own = T.onStage().ids.join();
    T.go('pn', 0); await sleep(900); const during = lower(); T.clear('ann'); await sleep(700);
    ok('an announcement stands in for the words of a lower third too, and they come back', before === 1 && !own && during === 0 && lower() === 1, [before, own, during, lower()].join(' '));
    T.pp('Romans 8:28 And we know', true, false, { layers: { slide: true }, allOff: false }); await sleep(600); const pb = lower(); T.go('pn', 0); await sleep(900);
    ok('...ProPresenter\'s as well', pb === 1 && lower() === 0, pb + ' ' + lower()); W.close(); }

  /* ---- a restart, a library from before, and an older computer in the cloud ---- */
  const last = { v: 1, seq: 5, at: Date.now(), src: 'shows', ev: 'top', slide: { id: 'a2', text: 'verse two', theme: '' }, bg: null, ann: { id: 'n2', text: 'Youth group Friday', theme: '' }, props: [DOC().props[0]], msgs: [DOC().msgs[1]], themes: {}, screens: DOC().screens,
    pos: { pres: 'pa', idx: 1, at: 'a2', slide: 'a2', run: 'ann', ann: { pres: 'pn', arr: '', idx: 1, at: 'n2', list: '', item: '' } } };
  let b = page({ tab: 'library', pres: 'pn' }, null, { show: last }); await sleep(700); let U = b.W.ltShows;
  ok('after a restart what was up is still up: announcement, prop and message', (l => l.ann && l.ann.up && l.props.join() === 'o1' && l.msgs.join() === 'g2')(U.live()) && b.D.getElementById('shClrAnn').classList.contains('up') && b.D.getElementById('shClrProps').classList.contains('up'), JSON.stringify([U.live().ann, U.live().props, U.live().msgs]));
  ok('...and marked where it is', b.D.querySelectorAll('#shGrid .sh-tile')[1].classList.contains('live'));
  U.toggle('props', 'o2', true); await sleep(20); ok('...and a change keeps the rest', U.state().ann && U.state().props.length === 2 && U.state().msgs.length === 1); b.W.close();
  const old = DOC(); delete old.props; delete old.msgs; old.pres.forEach(p => delete p.dest);
  b = page(null, old); await sleep(400); U = b.W.ltShows;
  ok('a library from before reads as it was, with no props or messages', U.doc().pres.length === 2 && !U.doc().pres.some(p => 'dest' in p) && Array.isArray(U.doc().props) && !U.doc().props.length);
  const E = (s) => b.W.eval(s), mine = DOC(), theirs = DOC(); delete theirs.props; delete theirs.msgs; theirs.pres[0].name = 'Renamed there';
  const r = E('(B,L,R)=>showsMerge(showsIndex(showsForCloud(B)),showsForCloud(L),cloudCleanDoc({folders:[],shows:R}).shows)')(DOC(), mine, theirs);
  ok('a copy an older version put in the cloud changes a song and leaves the props and messages', r.pres.find(p => p.id === 'pa').name === 'Renamed there' && r.props.length === 2 && r.msgs.length === 2);
  const del = DOC(); del.props = [del.props[1]]; const r2 = E('(B,L,R)=>showsMerge(showsIndex(showsForCloud(B)),showsForCloud(L),cloudCleanDoc({folders:[],shows:R}).shows)')(DOC(), mine, del);
  ok('...while one deleted on a computer that knows them is deleted here too', r2.props.map(p => p.id).join() === 'o2');
  b.W.close();

  // ---- a slide with a design of its own: its words are up once ----
  { const lay = (id, kind, text) => { const e = E('createElement')('text'); e.id = id; e.source = { kind }; e.content = { text }; return e; };
    const say = (show, layers) => E('showLayersFor')({ slide: { id: 'a', text: 'Hello', theme: '', layers }, themes: {} }, E('normScreen')({ id: 'p', show }), 'shows', { elements: [] }).filter(x => x.type === 'text').map(x => x.id + '=' + x.content.text).join();
    const own = [lay('w1', 'live', ''), lay('w2', 'manual', 'Est. 1960')];
    ok('A designed slide, full screen: its own words, not the theme\'s as well', say({ slides: 'theme' }, own) === 'sh:c:w1=Hello,sh:c:w2=Est. 1960', say({ slides: 'theme' }, own));
    ok('...where the look\'s lower thirds carry the words, only the rest of its design', say({ slides: 'feed' }, own) === 'sh:c:w2=Est. 1960', say({ slides: 'feed' }, own));
    ok('...one with no design is drawn in the theme', say({ slides: 'theme' }, null) === 'sh:text=Hello' && say({ slides: 'theme' }, []) === 'sh:text=Hello', say({ slides: 'theme' }, null)); }

  ok('no errors', !errors.length, errors.slice(0, 4).join(' | '));
  console.log('\nSHOWS-LAYERS RESULT  pass=' + pass + '  fail=' + fail + '  ERRORS=' + (errors.length ? errors.length : 'NONE'));
  process.exit(fail || errors.length ? 1 : 0);
})().catch(e => { console.log('**FAIL**  crashed: ' + (e && e.stack || e)); process.exit(1); });
