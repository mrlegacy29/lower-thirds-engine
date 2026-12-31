// SHOWS, stage layouts of the operator's own: made in the slide editor out of linked words, timers and
// pictures of the slide that is up and the next one.
//
// Checked here:
//   - what is kept of one; a screen's choice; a layout that is gone leaves the ready-made one;
//   - a ready-made one turned into layers says what it said, and its captions go when there is nothing under them;
//   - what is sent: only the layouts in use, and the whole next slide only when a picture of it is asked for;
//   - an output page: the words, the message, both pictures, nothing within a picture of itself; ProPresenter's words;
//   - the pictures that choose one, in the Stage tab and the Screens window; the menu; Undo;
//   - the slide editor on them: what is held back until Done, the Stage pieces, a new one, a copy, delete;
//   - the step that changes it, on every stage screen or one, found by name on another computer.
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), errors = [];
function boot(seed, url) {
  const posts = [], es = [], dom = new JSDOM(html, { url: url || 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} disconnect() {} };
      w.EventSource = class { constructor(u) { this.url = u; es.push(this); setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => { errors.push('it asked'); return true; }; w.alert = (m) => errors.push('alert: ' + m);
      w.fetch = (u, q) => { u = String(u); let j = {}; if (/\/bin$/.test(u)) j = { files: [], dir: '/x' }; if (/\/show$/.test(u) && q && q.method === 'POST') posts.push(JSON.parse(q.body));
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(j), text: () => Promise.resolve(JSON.stringify(j)) }); };
      if (url) { Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { get() { return 1920; } }); Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', { get() { return 1080; } }); }
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
      w.console.error = (...a) => { const m = a.join(' ').slice(0, 300); if (!/getContext/.test(m)) errors.push(m); }; w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message));
      Object.keys(seed || {}).forEach(k => w.localStorage.setItem(k, typeof seed[k] === 'string' ? seed[k] : JSON.stringify(seed[k])));
    } });
  return { W: dom.window, D: dom.window.document, posts, es };
}
const words = (id, text, o) => Object.assign({ id, type: 'text', name: id, visible: true, layer: 5, layout: { x: 100, y: 100, w: 800, h: 200 }, source: { kind: 'manual' }, content: { text }, box: { style: 'minimal' }, style: { text: { size: 60 } }, anim: {} }, o);
const pic = (id, src) => ({ id, type: 'media', name: id, visible: true, layer: 6, layout: { x: 100, y: 400, w: 960, h: 540 }, content: {}, box: { mediaSrc: src, mediaType: 'image', mediaFit: 'contain' }, style: {}, anim: {} });
const STGS = () => [{ id: 'L1', label: 'Band', layers: [words('w', '{slide: words}'), words('n', '{next: words}'), words('m', '{stage: message}')] }, { id: 'L2', label: 'Pictures', bg: { src: 'bin:back.jpg', name: 'back.jpg', type: 'image' }, layers: [pic('pn', 'slide:now'), pic('px', 'slide:next')] }];
const stage = (x) => Object.assign({ now: true, next: true, notes: false, group: true, clock: true, timer: '', size: 100 }, x);
const DOC = (more) => Object.assign({ v: 1, folders: [], themes: [{ id: 't1', name: 'Blue', size: 80, slides: [{ id: 'w', label: 'Words', text: 'try' }, { id: 'ti', label: 'Title', layers: [words('big', '', { source: { kind: 'live' } })] }] }], props: [], msgs: [], timers: [{ id: 'tm', name: 'Doors', kind: 'down', secs: 300 }, { id: 'tn', name: 'Sermon', kind: 'down', secs: 900 }], macros: [], stgs: STGS(),
  pres: [{ id: 'pa', name: 'Song', kind: 'song', theme: 't1', groups: [{ id: 'g1', name: 'Verse 1', slides: [{ id: 'a1', text: 'first words', notes: 'Watch Sarah' }, { id: 'a2', text: 'second words', th: 'Title', bg: { src: 'bin:next.jpg', name: 'next.jpg', type: 'image' } }] }, { id: 'g2', name: 'Chorus', slides: [{ id: 'a3', text: 'third words' }] }] }],
  playlists: [], screens: [{ id: 'main' }, { id: 's1', name: 'Stage left', role: 'stage', kind: 'net', stage: stage() }, { id: 's2', name: 'Stage right', role: 'stage', kind: 'net', stage: stage({ now: false, next: false, group: false, timer: '*' }) }] }, more);

(async () => {
  const { W, D, posts } = boot({ 'pplt.shows.v1': DOC(), 'pplt.view.v1': '"shows"', 'pplt.showsui.v1': { tab: 'library', pres: 'pa', sel: 'a1', insp: 'stage', tmr: 'tm' } }), T = W.ltShows; await sleep(450);
  const E = (s) => W.eval(s), $ = (id) => D.getElementById(id), all = (s, r) => [...(r || D).querySelectorAll(s)], click = (n, o) => n.dispatchEvent(new W.MouseEvent('click', Object.assign({ bubbles: true, detail: 1 }, o)));
  const last = () => posts[posts.length - 1], json = (x) => JSON.stringify(x), scr = (id) => T.doc().screens.find(s => s.id === id), put = (more) => { T.set(DOC(more)); T.repubScreens(); };
  const find = (m, ...p) => p.reduce((l, t) => { const x = l.find(i => i && i.label && i.label.startsWith(t)); if (!x) throw new Error('no "' + t + '" in ' + l.map(i => i && (i.label || i.heading))); return x.sub || x; }, m);
  const lays = () => (last().stg || {}).lays, screens = (a, b) => [{ id: 'main' }, { id: 's1', name: 'Stage left', role: 'stage', kind: 'net', stage: stage(a ? { lay: a } : null) }, { id: 's2', name: 'Stage right', role: 'stage', kind: 'net', stage: stage(Object.assign({ now: false, next: false, group: false, timer: '*' }, b ? { lay: b } : null)) }];

  /* ---- what is kept ---- */
  let l = E('normLays')([{ id: 'x', layers: [Object.assign(words('a', 'x'), { build: { n: 1 } })], text: 'no', notes: 'no' }, null, 5, { id: 'x', label: ' ', layers: [] }, { id: 'y', label: 'Mine' }]);
  ok('A layout has a name, its layers and nothing of a slide\'s', l.length === 3 && l[0].label === 'Layout 1' && l[2].label === 'Mine' && !l[0].notes && !l[0].text && !('build' in l[0].layers[0]), l);
  ok('...and an id of its own', new Set(l.map(x => x.id)).size === 3, l.map(x => x.id)); ok('No layouts in an older library', json(E('normLays')(undefined)) === '[]');
  ok('A screen keeps its choice, and what it had before', E('normStage')(stage({ lay: 'L1', timer: '*' })).lay === 'L1' && E('normStage')(stage({ lay: 'L1', timer: '*' })).timer === '*' && !('lay' in E('normStage')(stage())));
  ok('They are part of what is synced', E('SHOWS_SYNCED').includes('stgs') && E('SHOWS_LATER').includes('stgs') && !E('SHOWS_SYNCED').includes('screens'));

  /* ---- what is sent ---- */
  { const S = E('stageLayers'), st = { stg: {}, timers: [] }, sc = { stage: stage() }, ids = (f) => S(st, sc, f).map(x => x.id), at = (f, id) => S(st, sc, f).find(x => x.id === id);
    ok('A slide with no words is there as a small picture, now and next', ids({ now: { text: '', pic: 1 }, next: { text: '', label: 'Page 2', pic: 1 } }).join() === 'sh:s:fill,sh:s:clock,sh:s:nowc,sh:s:nowp,sh:s:nextc,sh:s:nextp', ids({ now: { text: '', pic: 1 }, next: { text: '', label: 'Page 2', pic: 1 } }));
    const p = at({ now: { text: '', pic: 1 } }, 'sh:s:nowp'); ok('...the slide itself, whole, in its own shape', p.box.mediaSrc === 'slide:now' && p.box.mediaFit === 'contain' && Math.abs(p.layout.w / p.layout.h - 16 / 9) < .01 && p.layout.x + p.layout.w <= 1920, p.layout);
    ok('...words are words, as before', at({ now: { text: 'Sing' }, next: null }, 'sh:s:now').content.text === 'Sing' && !at({ now: { text: 'Sing' } }, 'sh:s:nowp'));
    // 1.124.0: the name of the song that comes next can be read from the platform; within one song nothing has moved
    const now = { text: 'Sing', pres: 'One' }, a = { now, next: { text: 'Go on' } }, b = { now, next: { text: 'Go on', pres: 'Holy' } }, c0 = at(a, 'sh:s:nextc'), c1 = at(b, 'sh:s:nextc'), w0 = at(a, 'sh:s:next').layout, w1 = at(b, 'sh:s:next').layout;
    ok('The next slide of this song: a small NEXT over it, as before', c0.content.text === 'NEXT' && c0.style.text.size === 26 && c0.layout.w === 400, [c0.content.text, c0.style.text.size, c0.layout]);
    ok('Another song: its name, large, the whole way across', c1.content.text === 'Next:  Holy' && c1.style.text.size >= 50 && c1.layout.w > 1800, [c1.content.text, c1.style.text.size, c1.layout]);
    ok('...with its first words under it, not on it, and no lower down at the end', w1.y >= c1.layout.y + c1.layout.h && w1.y + w1.h === w0.y + w0.h, [w0, w1, c1.layout]); ok('...what is up now stays where it was', json(at(a, 'sh:s:now').layout) === json(at(b, 'sh:s:now').layout) && json(at(a, 'sh:s:nowc')) === json(at(b, 'sh:s:nowc'))); }
  T.go('pa', 0); await sleep(40); ok('Ready-made ones only: no layouts are sent', last().stg && !('lays' in last().stg) && !('nx' in last().stg), last().stg);
  put({ screens: screens('L1') }); await sleep(40); ok('A layout in use is sent, the other isn\'t', lays() && Object.keys(lays()).join() === 'L1' && lays().L1.layers.length === 3, last().stg); ok('...without the whole next slide: nobody asks for it', !('nx' in last().stg));
  ok('...and the words it links to are', last().ln && last().ln.next && last().ln.next.words === 'second words', last().ln);
  put({ screens: screens('L1', 'L2') }); await sleep(40); { const s = last().stg; ok('With a picture of the next slide, that slide goes along: words, look and background', s.nx && s.nx.text === 'second words' && s.nx.bg && /next\.jpg/.test(s.nx.bg.src) && s.nth && Object.keys(s.nth).length === 1, s); ok('...and the layout\'s own background', lays().L2.bg && /back\.jpg/.test(lays().L2.bg.src)); }
  T.go('pa', 2); await sleep(40); ok('The last slide: there is no next one', !last().stg.next && !last().stg.nx, last().stg); T.go('pa', 0); await sleep(40);
  put({ screens: screens('gone') }); await sleep(40); ok('A layout that is gone: the screen has the ready-made one again', !('lays' in last().stg));

  /* ---- drawn ---- */
  const norm = E('normScreen'), layers = E('stageLayers'), S = { id: 's', role: 'stage', stage: stage({ lay: 'L1' }) }, st = { timers: [], stg: { lays: { L1: { layers: STGS()[0].layers, bg: null }, L2: { layers: STGS()[1].layers, bg: { src: '/x.jpg', type: 'image' } } } } };
  l = layers(st, norm(S), { now: { text: 'hi' } }); ok('Drawn: black, then its own layers', l[0].id === 'sh:s:fill' && l.length === 4 && l.slice(1).every(d => /^sh:s:/.test(d.id)), l.map(d => d.id));
  l = layers(st, norm(Object.assign({}, S, { stage: stage({ lay: 'L2' }) })), {}); ok('...its background between them', l[1].type === 'media' && l[1].layer > l[0].layer && l[1].layer < l[2].layer, l.map(d => [d.id, d.layer]));
  l = layers(st, norm(Object.assign({}, S, { stage: stage({ lay: 'zz' }) })), { now: { text: 'hi' } }); ok('A page that isn\'t told of its layout draws the ready-made one', l.some(d => d.id === 'sh:s:now'), l.map(d => d.id));

  /* ---- a ready-made one made into layers ---- */
  const seen = (d) => [...d.querySelectorAll('.lt-el')].filter(n => n.style.opacity !== '0' && !n.closest('.lt-sub')).map(n => n.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' | ');
  put({ screens: screens() }); const id = T.lays.make('singers', 'Our singers'); await sleep(20); const made = T.doc().stgs.find(x => x.id === id), txts = made.layers.map(d => d.content.text);
  ok('A ready-made one made into layers: the words now and next, the song, the clock, the message', ['{slide: words}', '{next: words}', '{stage: message}', '{time}'].every(t => txts.some(x => x.includes(t))) && txts.some(x => /\{show: name\}/.test(x)), txts);
  ok('...the captions only while there are words under them', made.layers.filter(d => /^Caption/.test(d.name)).every(d => d.when && d.when.c[0].ln), made.layers.map(d => [d.name, d.when])); ok('...no two layers with one id', new Set(made.layers.map(d => d.id)).size === made.layers.length);
  { const t2 = T.lays.make('timer', 'Clock'), x = T.doc().stgs.find(y => y.id === t2); ok('The timer one follows the toolbar\'s timer', x.layers.some(d => d.content.text === '{timer}'), x.layers.map(d => d.content.text)); }
  { const nid = T.lays.make('singers', 'Band'), nl = T.doc().stgs.find(x => x.id === nid).label; ok('A name that is taken gets a number', nl !== 'Band' && /^Band/.test(nl), nl); }

  /* ---- an output page ---- */
  const page = async (screen, s) => { const p = boot({}, 'http://localhost:7777/output?screen=' + screen); await sleep(120); p.send = async (q) => { p.es[p.es.length - 1].onmessage({ data: json({ type: 'show', state: q }) }); await sleep(120); }; await p.send(s); return p; };
  put({ screens: screens('L1', 'L2') }); T.go('pa', 0); await sleep(40); const state = JSON.parse(json(last())); state.screens = state.screens || T.doc().screens;
  let p = await page('s1', state); ok('On the screen: the words now and the words next', /first words/.test(seen(p.D)) && /second words/.test(seen(p.D)), seen(p.D)); ok('...no message while there is none', !/Wrap/.test(seen(p.D)));
  await p.send(Object.assign({}, state, { ln: Object.assign({}, state.ln, { stage: { message: 'Wrap up' } }), stg: Object.assign({}, state.stg, { msg: 'Wrap up' }) })); ok('Your message comes up on it', /Wrap up/.test(seen(p.D)), seen(p.D)); p.W.close();
  p = await page('s2', state); let subs = all('.lt-slp', p.D); ok('Two pictures: this slide and the next', subs.length === 2 && /first words/.test(subs[0].textContent) && /second words/.test(subs[1].textContent), subs.map(n => n.textContent)); ok('...the next one with its own background', /next\.jpg/.test(subs[1].innerHTML) && !/next\.jpg/.test(subs[0].innerHTML));
  ok('...fitted to their box', /scale\(0\.5\)/.test(subs[0].querySelector('.lt-sub').style.transform), subs[0].querySelector('.lt-sub').style.transform);
  await p.send(Object.assign({}, state, { slide: null, stg: Object.assign({}, state.stg, { next: null, nx: null }) })); subs = all('.lt-slp', p.D); ok('Nothing on air: both are black, and still there', subs.length === 2 && !/words/.test(subs.map(n => [...n.querySelectorAll('.lt-el')].filter(x => x.style.opacity !== '0').map(x => x.textContent).join()).join()), subs.map(n => n.textContent));
  { const loop = JSON.parse(json(state)); loop.slide.layers = [pic('self', 'slide:now'), words('t', 'inside')]; await p.send(loop); ok('A picture of the slide within the slide itself stays out of it', all('.lt-slp .lt-slp', p.D).length === 0); } p.W.close();
  { const f = E('showFor')(Object.assign({}, state), T.doc().screens.find(s => s.id === 's1') && norm(scr('s1')), 'pp', {}, null, null, { now: { text: 'from ProPresenter', group: 'Verse 9' }, next: { text: 'its next' }, notes: '' }); ok('ProPresenter on air: the links say what it has up', f.ln.slide.words === 'from ProPresenter' && f.ln.next.words === 'its next' && f.ln.slide.group === 'Verse 9', f.ln); ok('...and {timer} is the toolbar\'s', f.timers[0] && f.timers[0].id === 'tm', f.timers); }

  /* ---- choosing one ---- */
  put({ screens: screens() }); await sleep(20); T.open('pa'); const tiles = (i) => all('.sh-tp[role=group]', $('shInsp') || D).filter(n => /^Layout of/.test(n.getAttribute('aria-label')))[i || 0], tile = (id, i) => tiles(i).querySelector('[data-lay="' + id + '"]');
  ok('The Stage tab shows every layout as a picture: the four ready-made ones and yours', all('button', tiles()).map(b => b.dataset.lay).join() === 'singers,band,speaker,timer,L1,L2', tiles() && all('button', tiles()).map(b => b.dataset.lay)); ok('...for each stage screen, with the one it has marked', tile('singers').getAttribute('aria-pressed') === 'true' && tile('timer', 1).getAttribute('aria-pressed') === 'true');
  click(tile('L1')); await sleep(40); ok('One click and the screen has it', scr('s1').stage.lay === 'L1' && lays() && lays().L1 && tile('L1').getAttribute('aria-pressed') === 'true' && !scr('s2').stage.lay); click(tile('speaker')); await sleep(40); ok('...and back to a ready-made one', !scr('s1').stage.lay && scr('s1').stage.notes === true && !lays(), scr('s1').stage);

  /* ---- the slide editor ---- */
  click(tile('L1')); await sleep(40); T.lays.edit('L1'); await sleep(60); const con = $('console-root'), bar = () => $('shEdBar');
  ok('It opens in the slide editor', con.classList.contains('sh-ed') && /Band, 1 of 2/.test(bar().textContent) && $('shEdStg'), bar() && bar().textContent); ok('...with the layouts down the side', all('#shEdStrip .sh-et').length === 2 && /New layout/.test($('shEdAdd').textContent), $('shEdStrip').textContent);
  ok('...its name and what is behind it under the picture, no words to type', !D.querySelector('#shEdForm textarea') && [...D.querySelectorAll('input')].some(i => i.value === 'Band'));
  const before = json(lays().L1), n0 = T.doc().stgs[0].layers.length; find(T.lays.pieces(), 'The time of day').run(); await sleep(60); ok('A piece is added to it', D.querySelectorAll('.elrow').length === n0 + 1, D.querySelectorAll('.elrow').length); T.go('pa', 1); await sleep(60); ok('The stage keeps the old one while you design', json(lays().L1) === before, lays().L1.layers.length);
  click([...bar().querySelectorAll('button')].find(b => /Done/.test(b.textContent))); await sleep(120); ok('Done: the stage has the new one', !con.classList.contains('sh-ed') && lays().L1.layers.length === n0 + 1 && lays().L1.layers.some(d => d.content.text === '{time}'), lays().L1.layers.map(d => d.content && d.content.text));
  T.undo(); await sleep(60); ok('Undo takes it back, on the stage too', T.doc().stgs[0].layers.length === n0 && lays().L1.layers.length === n0, [T.doc().stgs[0].layers.length, lays().L1.layers.length]);
  T.lays.edit('L2'); await sleep(60); ok('A picture of the slide on the canvas shows the slide that is up', /second words/.test(all('.lt-slp').map(n => n.textContent).join()), all('.lt-slp').map(n => n.textContent)); ok('...over black', !!D.querySelector('.lt-el') && T.doc().stgs[1].layers.length === 2);
  click([...bar().querySelectorAll('button')].find(b => /Done/.test(b.textContent))); await sleep(80);
  { const names = T.lays.pieces().filter(x => x.label).map(x => x.label); ok('The Stage pieces: the words, notes, pictures, chord chart, scrolling song, key, song, clock, timer, video, message', names.length === 16 && names.some(n => /song, scrolling/.test(n)) && names.some(n => /chord chart/.test(n)) && names.some(n => /picture of the next slide/.test(n)) && names.some(n => /Time left in the video/.test(n)), names); }

  /* ---- its menu ---- */
  put({ screens: screens('L1') }); find(T.lays.menu('L1'), 'Duplicate').run(); await sleep(20); ok('Duplicate: a copy after it, with a name of its own', T.doc().stgs.length === 3 && T.doc().stgs[1].id !== 'L1' && T.doc().stgs[1].label !== 'Band' && T.doc().stgs[1].layers.length === 3, T.doc().stgs.map(x => x.label)); T.undo();
  find(T.lays.menu('L2'), 'Show it on', 'Stage right').run(); await sleep(20); ok('Show it on: that screen only', scr('s2').stage.lay === 'L2' && scr('s1').stage.lay === 'L1');
  find(T.lays.menu('L1'), 'Delete').run(); await sleep(40); ok('Deleted: its screen goes back to the ready-made one', T.doc().stgs.length === 1 && !(lays() || {}).L1 && tile('singers').getAttribute('aria-pressed') === 'true', T.doc().stgs.map(x => x.label)); T.undo(); await sleep(40); ok('Undo: it is back, on that screen too', T.doc().stgs.length === 2 && lays().L1, lays());
  { let got = null; find(T.lays.neu(x => { got = x; }), 'Empty').run(); await sleep(20); ok('New, empty', got && !(got.layers || []).length && T.doc().stgs.length === 3, got); find(T.lays.neu(x => { got = x; }), 'Speaker').run(); ok('New, from the speaker\'s', got.label === 'Speaker' && got.layers.some(d => d.content.text === '{slide: notes}'), got.label); }

  /* ---- a step ---- */
  const step = E('normStep'); ok('A step keeps the layout, its name and which screen', json(step({ do: 'stl', lay: 'L1', name: 'Band', scr: 's1', sn: 'Stage left', x: 1 })) === json({ do: 'stl', lay: 'L1', name: 'Band', scr: 's1', sn: 'Stage left' }) && step({ do: 'stl' }) === null, step({ do: 'stl', lay: 'L1', name: 'Band', scr: 's1', sn: 'Stage left' }));
  const mac = async (s) => { const d = T.doc(); d.macros = [{ id: 'mm', name: 'Go', steps: s }]; T.set(d); const r = T.macro('mm'); await sleep(40); return r; };
  put({ screens: screens() }); await mac([{ do: 'stl', lay: 'L1', name: 'Band' }]); ok('Every stage screen', scr('s1').stage.lay === 'L1' && scr('s2').stage.lay === 'L1' && lays().L1); ok('...said in words', T.steps('mm')[0] === 'Stage layout \u201cBand\u201d', T.steps('mm'));
  await mac([{ do: 'stl', lay: 'timer', name: 'Timer only', scr: 's2', sn: 'Stage right' }]); ok('One screen, a ready-made one', !scr('s2').stage.lay && scr('s2').stage.timer === '*' && scr('s1').stage.lay === 'L1', scr('s2').stage); ok('...said in words', /Timer only\u201d on Stage right/.test(T.steps('mm')[0]), T.steps('mm'));
  await mac([{ do: 'stl', lay: 'other', name: 'band', scr: 'elsewhere', sn: 'STAGE RIGHT' }]); ok('Made on another computer: both are found by name', scr('s2').stage.lay === 'L1');
  { const m = find(T.stepMenu(() => {}), 'Stage layout'); ok('In the menu of actions, for each screen', m.map(x => x.label).join() === 'Singers,Band, with chords,Speaker,Timer only,Band,Pictures' && m[0].sub.map(x => x.label).join() === 'Every stage screen,Stage left,Stage right', m.map(x => x.label)); }
  { const g = T.actGroups().find(x => x.name === 'Stage layout'); ok('...and in the Actions tab', g && g.items.some(i => i.t === 'Band') && g.items.some(i => i.t === 'Band on Stage left'), g && g.items.map(i => i.t)); }

  /* ---- links in them follow a new name ---- */
  put({ screens: screens('L1'), stgs: [{ id: 'L1', label: 'Band', layers: [words('t', '{timer: Doors}')] }] }); await sleep(20); ok('A layout\'s own timer is kept as written', T.doc().stgs[0].layers[0].content.text === '{timer: Doors}');
  ok('Nothing went wrong on the way', !errors.length, errors.slice(0, 4)); console.log('\n' + pass + ' passed, ' + fail + ' failed'); W.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  it stopped   -> ' + (e.stack || e)); process.exit(1); });
