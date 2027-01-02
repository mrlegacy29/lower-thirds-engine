// SHOWS, slides that come in by parts, and words with a look of their own.
//
// Checked here:
//   - marks (bold, color, underline ... on some of the words): cleaned, kept on their words while
//     the slide is typed in, cut and joined; drawn as spans; a slide without any is plain text;
//   - lists, a marker behind the words, tabs; the lines a build shows, and blanks filled in;
//   - the plan of a slide (buildPlan): what comes with the slide, what waits for a click, "after"
//     and "with", delays, lines, blanks, going out;
//   - live: Next brings in the next part before the next slide, Back takes it back, and going
//     back to a slide has everything there; a click on the slide brings its next part, and once all
//     of it is there changes nothing (its menu starts it over); by itself; the
//     phone; an announcement; reloaded part-way; edited while it is up;
//   - what a screen draws from it (createStage), and a transition of the words by letters;
//   - the toolbar, the menus, the build order under the slide, and Undo.
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), errors = [];
function boot(seed, show) {
  const posts = [], anims = [];
  const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = (m) => errors.push('alert: ' + m);
      w.fetch = (u, q) => { u = String(u); let j = {}; if (/\/bin$/.test(u)) j = { files: [], dir: '/x' };
        if (/\/show$/.test(u)) { if (q && q.method === 'POST') posts.push(JSON.parse(q.body)); else if (show) j = show; }
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(j), text: () => Promise.resolve(JSON.stringify(j)) }); };
      w.Element.prototype.animate = function (kf, o) { anims.push({ n: this, kf, o }); return { cancel() {}, finished: Promise.resolve() }; };
      w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
      w.console.error = (...a) => errors.push(a.join(' ').slice(0, 300)); w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message));
      Object.keys(seed).forEach(k => w.localStorage.setItem(k, typeof seed[k] === 'string' ? seed[k] : JSON.stringify(seed[k])));
    } });
  return { W: dom.window, D: dom.window.document, posts, anims };
}
const B0 = { style: 'minimal', fill1: '#000000', fill2: '#000000', opacity: 0, padX: 0, padY: 0, align: 'center', valign: 'center' };
const A = { in: 'fade', out: 'fade', durIn: 400, durOut: 400, delay: 0 };
const DOC = () => ({ v: 1, folders: [], playlists: [], themes: [{ id: 'th', name: 'Gold', color: '#FFD700', size: 100, weight: '700' }], timers: [], props: [], msgs: [], tx: { type: 'dissolve', dur: 200, ease: 'smooth', dir: 'left' },
  pres: [{ id: 'pa', name: 'Points', kind: 'song', theme: 'th', groups: [{ id: 'g1', name: 'Points', slides: [
      { id: 's1', text: 'First\nSecond\n\nThird', bw: 'line' },
      { id: 's2', text: 'By grace you are saved through faith', bw: 'ul', mk: [{ a: 3, e: 8, t: 'grace', u: 1 }, { a: 31, e: 36, t: 'faith', u: 1 }] },
      { id: 's3', text: 'plain' },
      { id: 's4', text: 'four', layers: [{ id: 'w', type: 'text', name: 'Words', visible: true, source: { kind: 'live' }, content: { text: '' }, layout: { x: 0, y: 0, w: 900, h: 200 }, anim: A, box: B0 },
        { id: 'p', type: 'text', name: 'Box', visible: true, source: { kind: 'manual' }, content: { text: 'one\ntwo' }, layout: { x: 0, y: 300, w: 900, h: 200 }, anim: A, box: B0, build: { i: { n: 0, on: 'click' }, o: { n: 1, on: 'click' } } },
        { id: 'q', type: 'text', name: 'Late', visible: true, source: { kind: 'manual' }, content: { text: 'late' }, layout: { x: 0, y: 600, w: 900, h: 200 }, anim: A, box: B0, build: { i: { n: 2, on: 'after', delay: 100 } } }] }] }] },
    { id: 'pn', name: 'Notices', kind: 'announcement', dest: 'ann', theme: 'th', groups: [{ id: 'g2', name: '', slides: [{ id: 'n1', text: 'A\nB', bw: 'line' }, { id: 'n2', text: 'C' }] }] }],
  screens: [{ id: 'main', show: { lower: true, slides: 'theme', media: true } }] });
const page = (ui, show, more) => boot(Object.assign({ 'pplt.shows.v1': DOC(), 'pplt.view.v1': '"shows"', 'pplt.showsui.v1': Object.assign({ tab: 'library', pres: 'pa' }, ui) }, more), show);

(async () => {
  let { W, D, posts } = page({ sel: 's1' }), T = W.ltShows; await sleep(450); const E = (s) => W.eval(s);
  const J = (x) => JSON.parse(JSON.stringify(x)), edit = (fn) => { const d = T.doc(); fn(d); T.set(d); };

  /* ---- marks ---- */
  const N = (l, t) => { W._a = [l, t]; return J(E('normMarks(_a[0],_a[1])')); };
  ok('A mark keeps what it knows, and drops what it doesn\'t', JSON.stringify(N([{ a: 0, e: 2, t: 'By', w: 700, c: '#FF0000', h: 'red', z: 150, v: 'up', q: 1, u: 1 }], 'By grace')) === '[{"a":0,"e":2,"t":"By","w":"700","u":1,"c":"#FF0000","z":150,"v":"up"}]', N([{ a: 0, e: 2, t: 'By', w: 700, c: '#FF0000', h: 'red', z: 150, v: 'up', q: 1, u: 1 }], 'By grace'));
  ok('...one that says nothing, or points nowhere, is no mark', N([{ a: 0, e: 2, t: 'By' }, { a: 5, e: 2, u: 1 }, null, 'x', { a: -1, e: 3, u: 1 }], 'By grace').length === 0);
  ok('...and one whose words moved finds them', N([{ a: 0, e: 5, t: 'grace', u: 1 }], 'By grace')[0].a === 3 && N([{ a: 0, e: 5, t: 'mercy', u: 1 }], 'By grace').length === 0);
  const mv = (mk, was, now) => { W._a = [mk, was, now]; return J(E('markMove(..._a)')); }, G = [{ a: 3, e: 8, t: 'grace', u: 1 }];
  ok('Typing before the words: the mark goes along', mv(G, 'By grace', 'Saved by grace')[0].t === 'grace' && mv(G, 'By grace', 'Saved by grace')[0].a === 9, mv(G, 'By grace', 'Saved by grace'));
  ok('...typing inside them: it grows', mv(G, 'By grace', 'By grXace')[0].t === 'grXace');
  ok('...typing after them: it stays', mv(G, 'By grace', 'By grace alone')[0].t === 'grace');
  ok('...taking them out: it goes', mv(G, 'By grace', 'By ').length === 0);
  W._a = ['By grace alone', [], 3, 14]; let mk = J(E('markSet(_a[0],_a[1],_a[2],_a[3],{u:1})')); W._a = ['By grace alone', mk, 3, 8]; mk = J(E('markSet(_a[0],_a[1],_a[2],_a[3],{c:"#ff0000"})'));
  ok('A look over part of another: two marks, side by side', mk.length === 2 && mk[0].t === 'grace' && mk[0].u && mk[0].c && mk[1].t === ' alone' && !mk[1].c, mk);
  W._a = ['By grace alone', mk]; ok('...what all of a pick has', JSON.stringify(E('markAt(_a[0],_a[1],3,14)')) === '{"u":1}'); W._a = ['By grace alone', mk]; ok('...taken off again, none is left', E('markSet(_a[0],_a[1],0,14,{u:null,c:null})').length === 0);
  W._a = ['Title\nBy grace alone', [{ a: 9, e: 14, t: 'grace', u: 1 }], 'By grace alone']; ok('For the part a layer says', J(E('markPart(_a[1],_a[0],_a[2])'))[0].a === 3);

  /* ---- drawn ---- */
  const put = (t, o) => { W._n = D.createElement('div'); W._o = [t, o || {}]; E('paintWords(_n,_o[0],_o[1])'); return W._n; };
  ok('Words without a look are plain text, as they always were', put('By grace').innerHTML === 'By grace');
  let n = put('By grace', { mk: [{ a: 3, e: 8, t: 'grace', w: '700', i: 1, c: '#ff0000', h: '#00ff00', z: 150, u: 1, s: 1 }] }), s = n.querySelector('.tw-m');
  ok('Some of them bold, italic, a color, a marker, bigger, underlined and struck through', n.textContent === 'By grace' && s.textContent === 'grace' && s.style.fontWeight === '700' && s.style.fontStyle === 'italic' && s.style.color === 'rgb(255, 0, 0)' && s.style.backgroundColor === 'rgb(0, 255, 0)' && s.style.fontSize === '1.5em' && /underline/.test(s.getAttribute('style')), s.getAttribute('style'));
  { const first = n.firstChild; E('paintWords(_n,_o[0],_o[1])'); ok('...drawn again with nothing new: left alone', n.firstChild === first); }
  n = put('a\n\tb\nc', { st: { list: 'number' }, align: 'left' }); ok('A numbered list, a tab one deeper', [...n.querySelectorAll('.tw-k')].map(x => x.textContent).join('|') === '1.|1.|2.', n.innerHTML);
  n = put('a\nb', { st: { list: 'letter' }, align: 'center' }); ok('...letters, in the middle', n.textContent === 'a. ab. b', n.textContent);
  ok('Roman numerals and letters past z', E('listMark("roman",14,0)') === 'xiv.' && E('listMark("letter",28,0)') === 'ab.');
  n = put('a\n\nb', { st: { hl: '#112233' } }); ok('A marker behind each line of words', n.querySelectorAll('.tw-h').length === 2 && n.querySelectorAll('.tw-l').length === 3);
  n = put('a\n\nb\nc', { lines: true }); E('wordsShow(_n,2,null)'); ok('The first two lines of a build: the empty one between them doesn\'t count', [...n.querySelectorAll('.tw-l')].map(x => x.classList.contains('off') ? 0 : 1).join('') === '1110', [...n.querySelectorAll('.tw-l')].map(x => x.className));
  ok('...the next: the line that was let in', E('wordsShow(_n,3,null)').length === 1 && !n.querySelector('.off'));
  n = put('By grace\nthrough faith', { mk: [{ a: 3, e: 16, t: 'grace\nthrough', u: 1 }, { a: 17, e: 22, t: 'faith', u: 1 }], lines: true }); E('wordsShow(_n,null,1)');
  ok('Blanks: the first filled in, over two lines, the second not yet', [...n.querySelectorAll('[data-u]')].map(x => x.dataset.u + (x.classList.contains('bl') ? '-' : '+')).join(' ') === '0+ 0+ 1-', n.innerHTML);
  E('paintWords(_n,"By grace",{})'); ok('...and plain again', n.innerHTML === 'By grace');

  /* ---- the plan ---- */
  const plan = (sl, tx) => { W._s = sl; W._t = tx; return J(E('buildPlan(normSlide(_s),_t||0)')); }, D0 = DOC().pres[0].groups[0].slides;
  let P = plan(D0[0]); ok('By line: the first with the slide, a click for each of the others', JSON.stringify(P) === '{"start":{"text":0},"go":[[{"t":0,"id":"text","v":1}],[{"t":0,"id":"text","v":2}],[{"t":0,"id":"text","v":3}]]}', P);
  P = plan(D0[1]); ok('Blanks: none filled in at first, a click for each', P.start.text === 'u0' && P.go.length === 3 && P.go[0].length === 0 && P.go[2][0].v === 'u2', P);
  P = plan(D0[3], 200); ok('Layers: in on a click, out on the next, one after it by itself', P.start.p === 0 && P.start.q === 0 && P.start.w === undefined && P.go.length === 3 && P.go[1][0].v === null && P.go[2][0].v === 0 && P.go[2][1].id === 'q' && P.go[2][1].t === 500, P);
  ok('...how it stands after each', (() => { W._p = P; return JSON.stringify([1, 2, 3].map(k => E('buildAt(_p,' + k + ')'))); })() === '[{"p":0,"q":0},{"q":0},{"p":0}]');
  ok('A slide with none has no plan; one line has no parts', plan(D0[2]) === null && plan({ id: 'x', text: 'one', bw: 'line' }) === null && plan({ id: 'x', text: 'no blanks', bw: 'ul' }) === null);
  P = plan({ id: 'x', text: '', layers: [{ id: 'k', type: 'text', source: { kind: 'manual' }, content: { text: 'a\nb\nc' }, anim: A, box: B0, build: { i: { n: 0, on: 'after', by: 'line', delay: 50 } } }] }, 200);
  ok('Lines that follow each other by themselves', P.go.length === 1 && P.go[0].map(b => b.t).join() === '250,700,1150' && P.go[0].map(b => b.v).join() === '1,2,3', P);
  W._s = { a: { i: { n: 2, on: 'boo', by: 'zz', delay: -3 }, o: null }, b: { i: 5 } }; ok('A build that makes no sense is put right, or left out', JSON.stringify(E('normBuild(_s.a)')) === '{"i":{"n":2,"on":"click"}}' && E('normBuild(_s.b)') === null);

  /* ---- live ---- */
  const last = () => posts[posts.length - 1] || {}, sl = () => last().slide || {};
  T.go('pa', 0); await sleep(30); ok('On air: the first line, and what is still to come', last().ev === 'slide' && sl().id === 's1' && JSON.stringify(sl().bld) === '{"text":1}', sl());
  const tile = (id) => D.querySelector('.sh-tile[data-slide="' + id + '"]'); ok('...its picture says how far it is', tile('s1').querySelector('.bd').textContent === '0/2' && tile('s2').querySelector('.bd').textContent === '2' && !tile('s3').querySelector('.bd'), tile('s1').querySelector('.bd').textContent);
  ok('...and Next says a part of it comes first', /part 1 of 2/.test(D.getElementById('shNext') ? D.getElementById('shNext').textContent : D.querySelector('.sh-next').textContent), (D.querySelector('.sh-next') || {}).textContent);
  T.step(1); ok('Next: the second line, the same slide', last().ev === 'build' && sl().id === 's1' && sl().bld.text === 2 && T.live().slide === 's1');
  T.step(1); ok('...the third', sl().bld.text === 3); T.step(-1); ok('Back takes it back', sl().bld.text === 2 && T.live().slide === 's1');
  T.step(1); T.step(1); ok('...and once all of it is there, the next slide', last().ev === 'slide' && sl().id === 's2' && sl().bld.text === 'u0' && sl().mk.length === 2, sl());
  T.step(1); ok('A blank filled in', sl().bld.text === 'u1'); T.step(-1); T.step(-1); ok('Back past the first part: the slide before, with everything there', sl().id === 's1' && !sl().bld, sl());
  T.step(-1); ok('...from there Back takes its parts away again', sl().id === 's1' && sl().bld.text === 2, sl()); T.go('pa', 0); ok('Put up anew it starts over', sl().bld.text === 1);
  T.go('pa', 3); await sleep(20); ok('A slide of its own design: its parts are not there yet', JSON.stringify(sl().bld) === '{"p":0,"q":0}'); T.step(1); T.step(1); ok('One out, and what follows it by itself waits', sl().bld.p === 0 && sl().bld.q === 0, sl().bld);
  await sleep(650); ok('...then comes', JSON.stringify(sl().bld) === '{"p":0}' && last().ev === 'build', sl().bld);
  T.go('pa', 3); T.step(1); T.step(1); T.step(-1); await sleep(700); ok('Taken back before it came: it stays away', JSON.stringify(sl().bld) === '{"q":0}', sl().bld);

  /* ---- a click on the slide itself ---- */
  { const tap = (id, n) => tile(id).dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true, detail: n || 1 })), n = () => posts.length, told = () => (D.getElementById('shToast') || {}).textContent || '', bd = (id) => tile(id).querySelector('.bd').textContent; let was;
    const menuOf = (id) => { tile(id).dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 })); const l = [...D.querySelectorAll('.ctx-it')], x = l.map(b => b.querySelector('.ctx-l') ? b.querySelector('.ctx-l').childNodes[0].textContent : b.textContent); return { x, press: (t) => l[x.indexOf(t)].click(), shut: () => D.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) }; };
    T.clear('slide'); await sleep(20); ok('A slide that is down can be put on air from its menu', (() => { const m = menuOf('s2'); m.shut(); return m.x.includes('Put it on air') && !m.x.includes('Start it over'); })());
    tap('s2'); ok('A click puts it up, its blanks open', sl().id === 's2' && sl().bld.text === 'u0' && bd('s2') === '0/2', [sl(), bd('s2')]); tap('s2', 2); ok('The second half of a double-click fills nothing in', sl().bld.text === 'u0' && bd('s2') === '0/2', sl());
    tap('s2'); ok('A click on it again fills in the next one', last().ev === 'build' && sl().id === 's2' && sl().bld.text === 'u1' && bd('s2') === '1/2', [last().ev, sl(), bd('s2')]); await sleep(470); tap('s2', 2); ok('...also when the clicks come fast after each other', sl().bld.text === 'u2' && bd('s2') === '2/2', sl());
    was = n(); tap('s2'); ok('With all of it there one more click changes nothing on air, and says so', n() === was && bd('s2') === '2/2' && /All of that slide is up/.test(told()) && /Start over/.test(told()), [n() - was, told()]);
    [...D.querySelectorAll('#shToast button')].find(b => /Start over/.test(b.textContent)).click(); ok('...with a button that starts it over', last().ev === 'slide' && sl().id === 's2' && sl().bld.text === 'u0' && bd('s2') === '0/2', sl());
    tap('s2'); { const m = menuOf('s2'); ok('...and so does its menu', m.x.includes('Start it over') && !m.x.includes('Put it on air'), m.x.slice(0, 3)); m.press('Start it over'); } ok('...from its first part', last().ev === 'slide' && sl().bld.text === 'u0', sl());
    tap('s2'); T.step(1); ok('A click and the arrow keys count together', sl().bld.text === 'u2'); T.step(-1); ok('...Back takes one away', sl().bld.text === 'u1'); T.step(1); T.step(1); ok('...and Next goes on to the slide after it', sl().id === 's3', sl());
    was = n(); tap('s3'); ok('A slide that comes in at once goes up again, as always', last().ev === 'slide' && sl().id === 's3' && n() > was);
    tap('s1'); tap('s1'); T.clear('slide'); await sleep(20); tap('s1'); ok('Cleared and clicked: from its beginning', last().ev === 'slide' && sl().id === 's1' && sl().bld.text === 1, sl());
    tap('s1'); tap('s1'); tap('s1'); const said = /All of that slide is up/.test(told()); tap('s3'); ok('That message goes when another slide goes up', said && !/All of that slide/.test(told()), told()); tap('s1');
    { const q = page({ sel: 's1', clickPv: true }); await sleep(450); const TT = q.W.ltShows, up = () => JSON.stringify((q.posts[q.posts.length - 1] || {}).slide); TT.go('pa', 0, { now: true }); await sleep(20); was = up(); q.D.querySelector('.sh-tile[data-slide="s1"]').dispatchEvent(new q.W.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })); await sleep(20);
      ok('Where a click goes to Preview, nothing changes on air', /"text":1/.test(was) && up() === was && (TT.live().pend || {}).slide === 's1', [was, up(), TT.live().pend]); q.W.close(); } T.clear('slide'); await sleep(20);
    const go = () => T.net.run({ a: 'go', pres: 'pa', i: 0, id: 's1' }); go(); ok('The phone puts it up', sl().id === 's1' && sl().bld.text === 1, sl()); go(); ok('...tapped twice at once it is one tap', sl().bld.text === 1, sl()); await sleep(470); go(); ok('...and a tap on it is the next part', last().ev === 'build' && sl().bld.text === 2, sl());
    go(); const end = JSON.stringify(go()); ok('...at the end it says so', /All of that slide is up/.test(end) && sl().bld.text === 3, end);
    T.open('pn'); await sleep(40); tap('n1'); ok('An announcement: up with its first line', (last().ann || {}).id === 'n1' && last().ann.bld.text === 1, last().ann); tap('n1'); ok('...a click on it brings the next', (last().ann || {}).id === 'n1' && last().ann.bld.text === 2, last().ann); T.step(1); ok('...and Next goes on from there', (last().ann || {}).id === 'n2', last().ann); T.clear('all'); T.open('pa'); await sleep(40); }

  /* ---- edited while it is up ---- */
  T.go('pa', 0); T.step(1); { T.ui().insp = 'slide'; const t = D.querySelector('.sh-tile[data-slide="s1"]'); T.ui().sel = 's1'; T.render && T.render(); edit(() => {}); await sleep(30); const x = D.getElementById('shText'); x.value = 'First\nSecond\n\nThird\nFourth'; x.dispatchEvent(new W.Event('input', { bubbles: true })); await sleep(500); }
  ok('Edited while it is up: it stands where it stood', sl().id === 's1' && sl().bld && sl().bld.text === 2 && /Fourth/.test(sl().text), sl()); T.step(1); T.step(1); ok('...and the new line is one more click', sl().bld.text === 4, sl());

  /* ---- by itself ---- */
  edit((d) => { d.pres[0].groups[0].slides[0].adv = 1; }); posts.length = 0; T.go('pa', 0); await sleep(1250); const b1 = sl().bld && sl().bld.text; await sleep(2300); ok('Going on by itself brings the parts first', b1 === 2 && posts.some(p => p.ev === 'build' && p.slide.bld.text === 4), [b1, sl()]); edit((d) => { d.pres[0].groups[0].slides[0].adv = 0; });

  /* ---- an announcement ---- */
  T.open('pn'); T.go('pn', 0); await sleep(30); const an = () => (last().ann || {}); ok('An announcement comes in by parts too', an().id === 'n1' && an().bld.text === 1, last()); T.step(1); ok('...Next brings its next line', an().bld.text === 2 && an().id === 'n1', an()); T.step(1); ok('...then the next one', an().id === 'n2', an());

  /* ---- the toolbar and the menus ---- */
  T.clear && T.clear('all'); T.open('pa'); await sleep(30); const ev = (x, t, o) => x.dispatchEvent(new W.MouseEvent(t, Object.assign({ bubbles: true, cancelable: true, detail: 1 }, o))), click = (x) => ev(x, 'click'), menu = (t) => [...D.querySelectorAll('.ctx-it')].find(b => b.textContent.includes(t));
  const slide = (id) => [].concat(...T.doc().pres.map(p => [].concat(...p.groups.map(g => g.slides)))).find(x => x.id === id);
  edit((d) => { d.pres[0].groups[0].slides[2].text = 'plain words here'; }); T.ui().insp = 'slide'; ev(tile('s3'), 'click'); await sleep(40); let ta = D.getElementById('shText'); ok('The slide\'s panel has the words, with a toolbar over them', ta && ta.value === 'plain words here' && !!D.querySelector('.sh-insp .sh-wb, .sh-wb'));
  ta.focus(); ta.setSelectionRange(6, 11); click(D.querySelector('.wb-u')); ok('Pick a word, press U: it is underlined', JSON.stringify(slide('s3').mk) === '[{"a":6,"e":11,"t":"words","u":1}]', slide('s3').mk);
  ta.setSelectionRange(8, 8); ta.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'b', ctrlKey: true, bubbles: true, cancelable: true })); ok('Ctrl+B with the cursor in a word: that word; the theme is bold, so it is not', slide('s3').mk[0].w === '400' && slide('s3').mk[0].t === 'words', slide('s3').mk);
  ok('...its picture shows it', tile('s3').querySelector('.tw-m').textContent === 'words');
  ta.value = 'some plain words here'; ta.dispatchEvent(new W.Event('input', { bubbles: true })); ok('Typing in front of it: it stays on its word', slide('s3').mk[0].t === 'words' && slide('s3').mk[0].a === 11, slide('s3').mk);
  T.undo(); T.undo(); T.undo(); ok('Undo takes each of them back', !(slide('s3').mk || []).length && slide('s3').text === 'plain words here', slide('s3'));
  ev(tile('s3'), 'contextmenu', { clientX: 5, clientY: 5 }); { const way = menu('Transition and timing'); if (way) { ev(way, 'mouseenter'); ev(way, 'pointerenter'); ev(way, 'click'); await sleep(60); } ok('The slide\'s menu: Transition and timing, Words come in', !!way && !!menu('Words come in')); }
  /* the menu's own search looks inside the lines that open */
  { D.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); D.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(20); ev(tile('s3'), 'contextmenu', { clientX: 5, clientY: 5 }); const q = D.querySelector('.ctx-menu .hp-find'), seen = () => [...D.querySelectorAll('.ctx-root .ctx-it')].filter(b => !b.hidden).map(b => b.querySelector('.ctx-l').childNodes[0].textContent + (b.querySelector('.ctx-w') ? ' < ' + b.querySelector('.ctx-w').textContent : '')), type = (t) => { q.value = t; q.dispatchEvent(new W.Event('input', { bubbles: true })); return seen(); };
    const all = seen().length; ok('A line inside a group is found by typing, with the way to it', type('words come').includes('Words come in < Transition and timing'), seen()); ok('...by the name of its group too', type('timing words').includes('Words come in < Transition and timing'), seen()); ok('...the nearest first, not more than twelve', type('a').filter(x => / < /.test(x)).length <= 12); ok('...emptied, the menu is as it was', type('').length === all && !D.querySelector('.ctx-it.deep'), [type('').length, all]);
    const n = () => T.doc().pres.flatMap(p => p.groups.flatMap(g => g.slides)).length, had = n(); type('new slide after'); q.focus(); q.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await sleep(40); ok('...and Enter does it', n() === had + 1 && !D.querySelector('.ctx-menu'), [had, n()]); T.undo(); await sleep(20); ok('(undone)', n() === had); ev(tile('s3'), 'click'); await sleep(20); } D.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

  /* ---- the build order in the editor ---- */
  edit((d) => { d.pres[0].groups[0].slides[2].text = 'one\ntwo'; }); T.ui().sel = 's3'; click(tile('s3')); click(D.getElementById('shEditBtn')); await sleep(60); const box = () => D.getElementById('shEdBuilds');
  ok('Under the slide: everything comes up with it', /Everything comes up with the slide/.test(box().textContent)); const pick = async (...l) => { for (const t of l) { const m = [...D.querySelectorAll('.ctx-it')].filter(b => b.textContent.includes(t)).pop(); if (!m) { ok('menu has ' + t, false, [...D.querySelectorAll('.ctx-it')].map(x => x.textContent)); return; } ev(m, 'pointerenter'); ev(m, 'mouseenter'); ev(m, 'mouseover'); click(m); await sleep(20); } };
  click(D.getElementById('shEdPart')); await pick('Slide words', 'One line at a time'); await sleep(40); ok('Its words by line: the slide stays in its theme', slide('s3').bw === 'line' && !slide('s3').layers && box().querySelectorAll('.bl').length === 1, slide('s3'));
  click(D.getElementById('shEdShape')); click(D.querySelector('.ed-shp [data-shape="rect"]')); await sleep(380); click(D.getElementById('shEdPart')); await pick('Shape', 'All at once'); await sleep(380); let L = slide('s3').layers;
  ok('A shape on a click: the slide has its own design, its words still by line', L && L.length === 2 && L[0].build.i.by === 'line' && L[1].build.i.on === 'click' && L[1].build.i.n === 1, L && L.map(x => x.build));
  ok('...two parts, on the first and the second click', [...box().querySelectorAll('.bn')].map(x => x.textContent).join() === '\u2013,1', box().textContent); click(box().querySelectorAll('.bl')[1].querySelectorAll('.sh-ib')[0]); await sleep(380);
  ok('Earlier: the shape first', slide('s3').layers.find(x => x.name === 'Shape').build.i.n === 0); click(D.getElementById('shEdPlay')); await sleep(60); ok('Play runs it on the slide', D.getElementById('shEdPlay').textContent === 'Stop'); click(D.getElementById('shEdPlay')); ok('...and Stop stops it', D.getElementById('shEdPlay').textContent === 'Play');
  click(box().querySelector('.bl').querySelectorAll('.sh-ib')[2]); await sleep(380); ok('Taken off the list: it comes with the slide', !slide('s3').layers.find(x => x.name === 'Shape').build); click(D.getElementById('shEdDone')); await sleep(40);
  W.close();

  /* ---- loaded again with the slide up ---- */
  { const st = { v: 1, seq: 5, src: 'shows', ev: 'build', slide: { id: 's1', text: 'First\nSecond\n\nThird', theme: 'th', bld: { text: 2 } }, screens: DOC().screens, pos: { pres: 'pa', idx: 0, slide: 's1', b: 2 } }; const q = page({ sel: 's1' }, st); await sleep(700); const TT = q.W.ltShows;
    if (TT.live().slide === 's1') { TT.step(1); const z = q.posts[q.posts.length - 1] || {}; ok('Loaded again part-way: the next click brings the next line', z.slide && z.slide.id === 's1' && z.slide.bld.text === 3, z.slide); } else ok('Loaded again part-way: the slide is still up', false, TT.live()); q.W.close(); }

  /* ---- what a screen draws ---- */
  { const out = boot({}), O = out.W, e = (x) => O.eval(x); const host = O.document.createElement('div'); O.document.body.append(host); O._h = host; O._d = DOC();
    const st = (slide, ev, tx) => { O._st = { src: 'shows', ev: ev || 'slide', slide, tx: tx || { type: 'dissolve', dur: 200, ease: 'smooth', dir: 'left' }, themes: O._d.themes, screens: O._d.screens }; return e('showLayersFor(_st,_st.screens[0],"shows",null)'); };
    let l = st({ id: 's1', text: 'First\nSecond', theme: 'th', bld: { text: 1 } }); let w = l.find(x => /text$/.test(x.id)); ok('A screen is told how many lines', w && w._ln === 1, l.map(x => x.id));
    l = st({ id: 's1', text: 'First\nSecond', theme: 'th' }); w = l.find(x => /text$/.test(x.id)); ok('...and with nothing said, all of them', w && w._ln === undefined);
    const own = { id: 's4', text: 'four', theme: 'th', layers: D0[3].layers }; l = st(Object.assign({ bld: { p: 0, q: 0 } }, own)); ok('A part that isn\'t there yet is not drawn', l.filter(x => /^sh:c:/.test(x.id)).length === 1, l.map(x => x.id));
    l = st(Object.assign({ bld: { q: 0 } }, own), 'build'); w = l.find(x => x.id === 'sh:c:p'); ok('...one that is comes in its own way, not with the slide\'s', w && w._bi && !w._tx && !w.build, w); l = st(own); ok('...with everything there it comes with the slide\'s', !l.find(x => x.id === 'sh:c:p')._bi && l.length >= 3);
    l = st({ id: 's3', text: 'plain', theme: 'th' }, 'slide', { type: 'dissolve', dur: 300, by: 'letter', gap: 20 }); w = l.find(x => /text$/.test(x.id)); ok('A transition by letters is the words\' own, and not one over the whole picture', w && w._by && w._by.by === 'letter' && !w._tx, w); ok('...kept, cleaned', JSON.stringify(e('normTx({type:"push",dur:300,by:"letter",gap:20.4,dir:"up"})')) === '{"type":"push","dur":300,"ease":"smooth","dir":"up","by":"letter","gap":20}' && !('by' in e('normTx({type:"push",by:"zz"})')), e('normTx({type:"push",dur:300,by:"letter",gap:20.4,dir:"up"})'));
    // through a real renderer
    e('_r=makeElRenderer(); _h.append(_r.root||_r.node||_r.el||_h.appendChild(document.createElement("i")))'); O._e = Object.assign(e('createElement("text")'), { id: 'z', anim: e('animDefaults({in:"fade",out:"fade",durIn:100,durOut:100,by:"letter",gap:10})') }); O._e.content = { text: 'Hi you' }; O._e.source = { kind: 'manual' };
    out.anims.length = 0; e('_r.showContent(_e,{})'); const txt = () => host.textContent; ok('By letters: each one moves on its own, one after the other', out.anims.length === 5 && out.anims.map(a => a.o.delay).join() === '0,10,20,30,40', out.anims.map(a => a.o.delay)); ok('...the words read the same meanwhile', txt() === 'Hi you' && host.querySelectorAll('.tw-p').length >= 5, txt());
    out.anims.length = 0; e('_r.showContent(_e,{})'); ok('...drawn again meanwhile: they go on', out.anims.length === 0); await sleep(260); ok('...and are whole again afterwards', !host.querySelector('.tw-p') && txt() === 'Hi you', host.innerHTML.slice(0, 300));
    e('_r.hide()'); ok('Going out by letters takes as long as the last of them', e('_r.outMs()') >= 140, e('_r.outMs()')); O.close(); }
  ok('Nothing went wrong meanwhile', !errors.length, errors.slice(0, 4));
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  crashed: ' + (e && e.stack || e)); console.log('errors', errors.slice(0, 5)); process.exit(1); });
