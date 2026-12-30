// SHOWS, a theme with slides of its own: the words, a title, a passage, a lower third, each with a design.
//
// Checked here:
//   - a theme without them is kept letter for letter as it was; with them, names and layers put right;
//   - which one a slide is drawn as: by name, a passage by itself, the first one, a name that is gone;
//   - what goes to the screens: only the ones in use, with their words, parts, links and backgrounds;
//   - the menus and the pop-up that choose one, for one slide and for several, and another theme;
//   - the Themes window: add, rename, move, delete; and the slide editor on a theme's own slides;
//   - a slide's design made into a theme, or added to one; Undo; a theme deleted.
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), errors = [];
function boot(seed, url) {
  const posts = [], dom = new JSDOM(html, { url: url || 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} disconnect() {} };
      w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => { errors.push('it asked'); return true; }; w.alert = (m) => errors.push('alert: ' + m);
      w.fetch = (u, q) => { u = String(u); let j = {}; if (/\/bin$/.test(u)) j = { files: [], dir: '/x' }; if (/\/show$/.test(u) && q && q.method === 'POST') posts.push(JSON.parse(q.body));
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(j), text: () => Promise.resolve(JSON.stringify(j)) }); };
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
      w.console.error = (...a) => { const m = a.join(' ').slice(0, 300); if (!/getContext/.test(m)) errors.push(m); }; w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message));
      Object.keys(seed).forEach(k => w.localStorage.setItem(k, typeof seed[k] === 'string' ? seed[k] : JSON.stringify(seed[k])));
    } });
  return { W: dom.window, D: dom.window.document, posts };
}
const lay = (id, text, o) => Object.assign({ id, type: 'text', name: id, visible: true, layer: 5, layout: { x: 100, y: 100, w: 800, h: 200 }, source: { kind: 'manual' }, content: { text }, box: { style: 'minimal' }, style: { text: { size: 60 } }, anim: {} }, o);
const live = (id, part, o) => lay(id, '', Object.assign({ source: part ? { kind: 'live', part } : { kind: 'live' } }, o));
const THEMES = () => [{ id: 't1', name: 'Blue', size: 80, color: '#112233', slides: [{ id: 'w', label: 'Words', text: 'try me' },
  { id: 'ti', label: 'Title', text: 'Welcome\nhello', bg: { src: 'bin:title.jpg', name: 'title.jpg', type: 'image' }, layers: [live('f', 'first'), live('r', 'rest'), lay('nx', 'Next: {next: words}')] },
  { id: 'sc', label: 'Scripture', text: 'v\nJohn 3:16', layers: [live('b', 'body'), live('ref', 'ref')] }] }, { id: 't2', name: 'Plain', color: '#445566' }, { id: 't3', name: 'Red', slides: [{ id: 'z1', label: 'Everything', layers: [live('zz')] }, { id: 'z2', label: 'title', layers: [live('zt')] }] }];
const DOC = () => ({ v: 1, folders: [], themes: THEMES(), props: [], msgs: [], timers: [{ id: 'tm', name: 'Doors', kind: 'down', secs: 300 }],
  pres: [{ id: 'pa', name: 'Song', kind: 'song', theme: 't1', groups: [{ id: 'g1', name: 'Verse 1', slides: [{ id: 'a1', text: 'one\ntwo\nthree' }, { id: 'a2', text: 'four' }, { id: 'a3', text: 'five', layers: [lay('own', 'mine'), live('ow')] }, { id: 'a4', text: '' }] }] },
    { id: 'pb', name: 'John 3', kind: 'scripture', theme: 't1', groups: [{ id: 'g3', name: '', slides: [{ id: 'b1', text: 'For God so loved the world\nJohn 3:16 KJV' }] }] },
    { id: 'pc', name: 'Talk', kind: 'pres', theme: '', groups: [{ id: 'g4', name: '', slides: [{ id: 'c1', text: 'point' }] }] }],
  playlists: [], screens: [{ id: 'main', show: { lower: true, slides: 'theme', media: true } }] });

(async () => {
  const { W, D, posts } = boot({ 'pplt.shows.v1': DOC(), 'pplt.view.v1': '"shows"', 'pplt.showsui.v1': { tab: 'library', pres: 'pa', sel: 'a1' } }), T = W.ltShows; await sleep(450);
  const E = (s) => W.eval(s), $ = (id) => D.getElementById(id), all = (s, r) => [...(r || D).querySelectorAll(s)], click = (n, o) => n.dispatchEvent(new W.MouseEvent('click', Object.assign({ bubbles: true, detail: 1 }, o)));
  const last = () => posts[posts.length - 1], lbl = (b) => (b.querySelector('.lb,.lbl,.t') || b).textContent.replace(/^[\u2713\s]+/, ''), item = (t) => all('.ctx-it').filter(b => lbl(b) === t || lbl(b).startsWith(t)).pop();
  const open = (t) => { const b = item(t); b.dispatchEvent(new W.MouseEvent('mouseenter')); click(b); }, slide = (id) => [].concat(...T.doc().pres.map(p => [].concat(...p.groups.map(g => g.slides)))).find(s => s.id === id), th = (id) => T.doc().themes.find(t => t.id === id), names = (id) => th(id).slides.map(s => s.label).join();
  const find = (m, ...path) => path.reduce((l, t) => { const x = l.find(i => i && i.label && i.label.startsWith(t)); if (!x) throw new Error('no "' + t + '" in ' + l.map(i => i && (i.label || i.heading))); return x.sub || x; }, m);
  const key = (k) => D.dispatchEvent(new W.KeyboardEvent('keydown', { key: k, bubbles: true })), done = () => click(all('.lt-ask button').filter(b => b.textContent.trim() === 'Done').pop()), type = async (v) => { const i = all('.lt-ask input').pop(); i.value = v; const b = all('.lt-ask button').filter(x => /primary|ok/.test(x.className)).pop() || all('.lt-ask button').pop(); click(b); await sleep(40); };

  // ---------- kept as it is ----------
  const nt = (t) => { W._t = t; return JSON.parse(E('JSON.stringify(normTheme(_t))')); };
  ok('A theme without slides says nothing about them', !('slides' in nt({ id: 'x', name: 'X' })) && !('slides' in th('t2')));
  { const s = nt({ slides: [{ label: ' ', layers: [live('l', '', { build: { i: 'line' } })] }, null, { id: 'q', label: 'A' }, { id: 'q', label: 'B' }] }).slides; ok('A slide has a name and an id of its own, and its words don\u2019t come in by parts', s.length === 3 && s[0].label === 'Slide 1' && !('build' in s[0].layers[0]) && s[1].id !== s[2].id, s.map(x => [x.id, x.label])); }
  ok('Broken ones are left out', nt({ slides: 'x' }).slides === undefined && nt({ slides: [] }).slides.length === 0);

  // ---------- which one ----------
  const pick = (t, sl) => { W._t = t; W._s = sl; return E('(themePick(_t,_s)||{}).label'); }, t1 = th('t1');
  ok('By its name, whatever the capitals', pick(t1, { tv: ' TITLE ' }) === 'Title' && pick(t1, { tv: 'Scripture' }) === 'Scripture');
  ok('The first for one that asks for nothing, or for a name it hasn\u2019t got', pick(t1, {}) === 'Words' && pick(t1, { tv: 'Lyrics big' }) === 'Words');
  ok('A passage takes the one for Scripture by itself, unless it asks for another', pick(t1, { kind: 'scripture' }) === 'Scripture' && pick(t1, { kind: 'scripture', tv: 'Title' }) === 'Title' && pick(th('t3'), { kind: 'scripture' }) === 'Everything');
  ok('A theme with none: none', pick(th('t2'), { tv: 'Title' }) === undefined);

  // ---------- on the screens ----------
  const draw = (media) => { W._st = last(); W._m = media === undefined ? { media: true } : media === null ? {} : { media }; return JSON.parse(E('JSON.stringify(showLayersFor(_st,normScreen({id:"main",show:Object.assign({slides:"theme"},_m)}),"shows",{}))')); }, texts = () => draw().filter(e => e.type === 'text').map(e => e.content.text);
  T.go('pa', 0); await sleep(120); let L = last();
  ok('The first one has no design: it looks as the theme says', texts().join('|') === 'one\ntwo\nthree' && draw().find(e => e.type === 'text').style.text.color === '#112233', texts());
  ok('Only the one in use goes along', L.themes.t1.slides.map(s => s.label).join() === 'Words' && !('tv' in L.slide) && !('ln' in L), L.themes.t1.slides.map(s => s.label));
  { const m = find(T.slideMenu('pa', 0), 'Look', 'Theme'); ok('The menu of a slide says which one it is', m[0].heading === 'Blue' && find(m, 'Words').check === true && !find(m, 'Title').check && find(m, 'Plain').run && find(m, 'Red').length === 2, m.map(x => x.label || x.heading || x)); }
  find(T.slideMenu('pa', 0), 'Look', 'Theme', 'Title').run(); await sleep(150); L = last();
  ok('Another one: the slide that is up changes there and then', slide('a1').tv === 'Title' && L.slide.tv === 'Title' && L.themes.t1.slides.map(s => s.label).join() === 'Words,Title', [L.slide.tv, L.themes.t1.slides.map(s => s.label)]);
  ok('Its layers, each with its part of the words, and the next slide\u2019s', texts().sort().join('|') === 'Next: {next: words}|one|two\nthree', texts());
  ok('What its linked words need is sent', L.ln && L.ln.next && L.ln.next.words === 'four', L.ln);
  { const back = (m) => draw(m).some(e => /title\.jpg/.test(JSON.stringify(e))); ok('Its background is under it, on a screen that has backgrounds', back()); ok('... not over the cameras: the stream, where nobody chose them', !back(null) && !back('pics')); }
  { const r = E('(o)=>{ const th=themeFor(o.themes.t1,{}); return th.layers===null&&!("slides" in th); }')(L); ok('A screen of an older version sees the plain theme', r && L.themes.t1.color === '#112233' && !L.slide.layers); }
  T.go('pa', 3); await sleep(80); ok('A slide without words shows nothing of a design', texts().length === 0, texts());
  T.go('pa', 2); await sleep(80); ok('One with a design of its own keeps it', texts().sort().join() === 'five,mine', texts());
  T.go('pb', 0); await sleep(120); ok('A passage: the verse and its reference, each in its place', texts().sort().join('|') === 'For God so loved the world|John 3:16 KJV' && last().themes.t1.slides.map(s => s.label).join() === 'Words,Scripture', texts());
  { const s = JSON.stringify(last()); W._st = JSON.parse(s); W._st.screens = [{ id: 'main', theme: 't3', show: { slides: 'theme' } }]; W._st.themes.t3 = th('t3'); const o = JSON.parse(E('JSON.stringify(showLayersFor(_st,normScreen(_st.screens[0]),"shows",{}))')).filter(e => e.type === 'text'); ok('A screen with a theme of its own uses that one\u2019s slides', o.length === 1 && /^For God/.test(o[0].content.text), o.length); }

  // ---------- parts ----------
  { const d = T.doc(), s = d.pres[0].groups[0].slides[0]; s.bw = 'line'; T.set(d); await sleep(60); T.go('pa', 0); await sleep(120); const b0 = last().slide.bld; T.step(1); await sleep(120); const b1 = last().slide.bld; ok('Line by line: the title is there, what is under it comes in one by one', b0 && b1 && b0.text === 1 && b1.text === 2 && last().slide.id === 'a1' && draw().some(e => e.content.text === 'one'), [b0, b1]);
    const d2 = T.doc(); delete d2.pres[0].groups[0].slides[0].bw; T.set(d2); await sleep(60); }

  // ---------- several at once, another theme, a design given up ----------
  T.clear('all'); await sleep(80); T.open('pa'); await sleep(60);
  click(all('.sh-tile[data-slide="a2"]')[0], { metaKey: true, ctrlKey: true }); click(all('.sh-tile[data-slide="a3"]')[0], { metaKey: true, ctrlKey: true }); await sleep(20); find(T.picksMenu(), 'Look', 'Theme', 'Title').run(); await sleep(60);
  ok('Several slides at once; a design of its own is given up for it', slide('a2').tv === 'Title' && slide('a3').tv === 'Title' && !slide('a3').layers, [slide('a2').tv, slide('a3')]);
  T.undo(); await sleep(60); ok('Undo brings it back', (slide('a3').layers || []).length === 2 && !slide('a3').tv && !slide('a2').tv);
  find(T.slideMenu('pa', 1), 'Look', 'Theme', 'Red', 'title').run(); await sleep(60);
  ok('A slide of another theme, for this slide only', slide('a2').th === 't3' && slide('a2').tv === 'title' && T.doc().pres[0].theme === 't1');
  T.go('pa', 1); await sleep(120); ok('...and that theme goes to the screens with it', last().slide.theme === 't3' && last().themes.t3.slides.length === 2 && texts().join() === 'four', [last().slide.theme, texts()]);
  { const n = all('.sh-tile[data-slide="a2"] .sh-th')[0]; ok('Its picture is drawn in it', !!n && /four/.test(n.textContent), n && n.textContent); }

  // ---------- the pop-up ----------
  T.clear('all'); await sleep(60); click(all('.sh-tile[data-slide="a1"]')[0]); await sleep(60); T.clear('all'); await sleep(60); click($('shThemeBtn')); await sleep(30);
  ok('The Theme pop-up shows this slide\u2019s choices', all('#shThSlides button').map(b => b.dataset.tv).join() === 'Words,Title,Scripture' && $('shThSlides').querySelector('.on').dataset.tv === 'Title');
  click($('shThSlides').querySelector('[data-tv="Words"]')); await sleep(60); ok('Back to the first: it asks for nothing', slide('a1').tv === '', slide('a1').tv);

  // ---------- the Themes window ----------
  click($('shThemeBtn')); await sleep(30); click($('shThEdit')); await sleep(60);
  ok('The window shows the theme\u2019s slides', all('#shThList button').map(b => b.textContent.match(/Words$|Title$|Scripture$/)[0]).join() === 'Words,Title,Scripture');
  click($('shThAdd')); await sleep(20); click(item('Lower third')); await sleep(60); ok('Add a slide', names('t1') === 'Words,Title,Scripture,Lower third' && all('#shThList button').length === 4, names('t1'));
  click($('shThAdd')); await sleep(20); click(item('Title')); await sleep(60); ok('No two of the same name', /,Title 2$/.test(names('t1')), names('t1'));
  const menuOf = async (l) => { all('#shThList button')[th('t1').slides.findIndex(s => s.label === l)].dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 })); await sleep(20); };
  { const d = T.doc(); d.pres[0].groups[0].slides[0].tv = 'Title'; d.pres[2].groups[0].slides[0].tv = 'Title'; T.set(d); await sleep(60); done(); click($('shThemeBtn')); await sleep(30); click($('shThEdit')); await sleep(60); }
  await menuOf('Title'); click(item('Rename')); await sleep(40); await type('Big title'); ok('A new name: the slides drawn as it go along, others don\u2019t', slide('a1').tv === 'Big title' && slide('a2').tv === 'title' && slide('c1').tv === 'Title' && /^Words,Big title,/.test(names('t1')), [slide('a1').tv, names('t1')]);
  await menuOf('Title 2'); click(item('Make it the first')); await sleep(40); ok('Make it the first', /^Title 2,Words/.test(names('t1')), names('t1'));
  await menuOf('Title 2'); click(item('Move down')); await sleep(40); await menuOf('Title 2'); click(item('Delete')); await sleep(40); ok('Move and delete', names('t1') === 'Words,Big title,Scripture,Lower third', names('t1'));

  // ---------- designed in the slide editor ----------
  click(all('#shThList button')[1]); await sleep(150);
  ok('A click opens it in the slide editor', !!$('shEdForm') && $('shEdName').value === 'Big title' && all('#shEdStrip [data-slide]').length === 4 && !D.querySelector('.lt-ask'), $('shEdName') && $('shEdName').value);
  ok('...without what is only for a presentation', !$('shEdUse') && !$('shEdTheme') && !(($('shEdBuilds') || {}).textContent));
  click($('shEdShape')); await sleep(20); click(all('.sh-pop button').find(b => /Circle|Ellipse/.test(b.title + b.textContent))); await sleep(900); ok('A change is kept in the theme, not in a slide', th('t1').slides[1].layers.length === 4 && !(slide('a1').layers || []).length, th('t1').slides[1].layers.map(l => l.name));
  click($('shEdStrip').querySelector('[data-slide="w"]')); await sleep(120); ok('The one with no design starts from the theme\u2019s look', !!th('t1').slides[0] && all('#layers .layer, #layerList > *').length < 3 && !th('t1').slides[0].layers);
  click($('shEdAdd')); await sleep(20); click(item('Title')); await sleep(120); ok('New slide, from here', /Words,Title,Big title/.test(names('t1')) && $('shEdName').value === 'Title', names('t1'));
  click(all('button').filter(b => b.textContent.trim() === 'Done' && b.closest('#shEdBar, .sh-edbar, header, div')).pop()); await sleep(120); ok('Done goes back to the Themes window; the song is still open', !!$('shThList') && T.ui().pres === 'pa', T.ui().pres);
  done(); await sleep(40);

  // ---------- made from a slide ----------
  T.open('pa'); await sleep(40); click($('shEditBtn')); await sleep(120); click($('shEdStrip').querySelector('[data-slide="a3"]')); await sleep(120); click($('shEdUse')); await sleep(20); open('Add it to a theme'); await sleep(20); click(item('Plain')); await sleep(40); await type('Notice');
  ok('Its design, added to a theme that had no slides', names('t2') === 'Words,Notice' && th('t2').slides[1].layers.length === 2 && !th('t2').slides[0].layers, th('t2').slides);
  T.undo(); await sleep(40); ok('Undo: the theme has none again, and says so to the other computers', Array.isArray(th('t2').slides) && !th('t2').slides.length, th('t2').slides);
  click($('shEdUse')); await sleep(20); click(item('Make it a theme')); await sleep(40); await type('From a slide');
  { const n = T.doc().themes.find(t => t.name === 'From a slide'); ok('Made a theme: more than the words goes along as its first slide', n && n.slides && n.slides.length === 1 && n.slides[0].layers.length === 2, n && n.slides); }
  click(all('button').filter(b => b.textContent.trim() === 'Done').pop()); await sleep(80);

  // ---------- the rest ----------
  { const d = T.doc(); d.themes[0].slides[1].layers = [lay('tk', '{timer: Doors} {file: Host}'), live('q')]; d.pres[2].groups[0].slides[0].th = 't1'; T.set(d); await sleep(40); E('0'); const was = JSON.stringify(T.doc().themes[0]); ok('Themes come through a save as they are', JSON.stringify(E('(d)=>normShows(d)')(T.doc()).themes[0]) === was); }
  click($('shThemeBtn')); await sleep(30); click($('shThEdit')); await sleep(60); click(all('.lt-ask button').find(b => b.textContent.trim() === 'Delete theme')); await sleep(60);
  ok('A theme that is deleted: its slides go back to their presentation\u2019s', !th('t1') && T.doc().pres[0].theme === '' && slide('c1').th === '', slide('c1'));
  done(); T.undo(); await sleep(60); ok('...and Undo', !!th('t1') && slide('c1').th === 't1');
  console.log('---- ' + pass + ' passed, ' + fail + ' failed');
  if (errors.length) console.log(errors.slice(0, 5)); process.exit(fail || errors.length ? 1 : 0);
})().catch(e => { console.log('**FAIL** ' + (e && e.stack || e)); process.exit(1); });
