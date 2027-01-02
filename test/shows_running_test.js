// SHOWS, running a service: the play controls, clear buttons of your own, and a playlist's extras.
//
// Checked here:
//   - a row for each video that is up and for the music, none for a picture; its time and what is left;
//   - pause, play, back and on 15 seconds, dragging, and the last 10 to 60 seconds: sent to every
//     screen as one clock, and kept when the next slide has the same background;
//   - a video that plays once: over at its end, played again from the top; a loop goes round;
//   - picking a paused background again plays it from the top;
//   - an output page put to the same moment, by the console's clock and not its own;
//   - clear buttons: only their own layers, lit while one of those is up, one that leaves a logo,
//     as a step of a macro, from a button box, moved, deleted, and undone;
//   - items of a playlist that are skipped by the arrow keys and still go up with a click;
//   - templates: saved, started from, saved over, and what has been deleted since left out;
//   - the operator's note above the slides;
//   - an older version's copy in the cloud loses none of it.
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), near = (a, b, by) => Math.abs(a - b) <= (by || 0.6);
const errors = [];
function boot(seed, url, now) {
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
      w.HTMLMediaElement.prototype.play = function () { this._p = true; return Promise.resolve(); }; w.HTMLMediaElement.prototype.pause = function () { this._p = false; }; w.HTMLMediaElement.prototype.load = () => {};
      Object.defineProperty(w.HTMLMediaElement.prototype, 'paused', { configurable: true, get() { return !this._p; } });
      w.console.error = (...a) => errors.push(a.join(' ').slice(0, 300));
      w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message));
      if (now) { const D0 = w.Date.now; w.Date.now = () => D0.call(w.Date) + now; }
      Object.keys(seed).forEach(k => w.localStorage.setItem(k, JSON.stringify(seed[k])));
    } });
  return { W: dom.window, D: dom.window.document, posts, es };
}
const V = '/bin/aa.mp4', V2 = '/bin/bb.mp4', PIC = '/bin/cc.png', vid = (src, o) => Object.assign({ src, type: 'video', name: 'Clouds' }, o || {});
const DOC = (more) => Object.assign({ v: 1, folders: [],
  pres: [{ id: 'pa', name: 'Grace', kind: 'song', notes: 'Capo 2. Sam starts it', groups: [{ id: 'g1', name: 'Verse 1', slides: [{ id: 'a1', text: 'One', bg: vid(V) }, { id: 'a2', text: 'Two', bg: vid(V) }, { id: 'a3', text: 'Three', bg: vid(V2) }] }] },
    { id: 'pb', name: 'News', kind: 'announcement', dest: 'ann', groups: [{ id: 'h', name: '', slides: [{ id: 'b1', text: 'Picnic', bg: vid('/bin/dd.mp4', { name: '' }) }] }] },
    { id: 'pc', name: 'Hope', kind: 'song', groups: [{ id: 'k', name: '', slides: [{ id: 'c1', text: 'Hope' }] }] }],
  playlists: [{ id: 'l1', name: 'Sunday', folder: '', items: [{ id: 'i1', kind: 'header', name: 'Worship', color: '#2E7CF6' }, { id: 'i2', kind: 'pres', ref: 'pa' }, { id: 'i3', kind: 'pres', ref: 'pc' }, { id: 'i4', kind: 'media', name: 'Welcome', media: vid(V2, { fg: true, loop: false }) }, { id: 'i5', kind: 'pres', ref: 'pc' }] }],
  themes: [], props: [{ id: 'o1', name: 'Logo', text: 'LOGO' }], msgs: [{ id: 'x1', text: 'Move the Honda' }], timers: [], audio: [{ id: 'u1', name: 'Walk in', file: 'ee.mp3', dur: 200 }],
  macros: [{ id: 'm1', name: 'Tidy', steps: [{ do: 'clg', id: 'k1' }] }],
  clears: [{ id: 'k1', name: 'Words', icon: 'slide', color: '#E5484D', what: ['slide', 'props'] }, { id: 'k2', name: 'To logo', icon: 'image', what: ['slide', 'bg', 'props', 'audio', 'msgs', 'ann'], logo: { src: PIC, name: 'Church logo' } }],
  screens: [{ id: 'main', show: { lower: true, slides: 'theme', media: true } }] }, more || {});
const page = (ui, doc) => boot({ 'pplt.shows.v1': doc || DOC(), 'pplt.view.v1': 'shows', 'pplt.showsui.v1': Object.assign({ tab: 'library', pres: 'pa', sel: 'a1' }, ui || {}) });

(async () => {
  let { W, D, posts } = page(), T = W.ltShows; await sleep(500);
  const $ = (id) => D.getElementById(id), q = (s) => D.querySelector(s), all = (s) => [...D.querySelectorAll(s)], last = () => posts[posts.length - 1], toast = () => ($('shToast') || {}).textContent || '';
  const click = (n) => n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, detail: 1 })), rows = () => all('#shMt .sh-mtr'), mt = (k) => T.mt.list().find(x => x.k === k), find = (l, ...p) => p.reduce((k, n) => (k.sub || k).find(x => x && x.label && x.label.indexOf(n) === 0), l);
  const reset = async (d) => { T.clear('all'); T.set(d || DOC()); await sleep(30); }, clr = (id) => q('#shClr [data-clr="' + id + '"]');

  // ---- play controls
  ok('Nothing playing, nothing there', !rows().length && $('shMt').style.display === 'none');
  T.bg({ src: PIC, type: 'image', name: 'Still' }); ok('A picture has none', !rows().length);
  T.go('pa', 0); T.mt.len(V, 60); await sleep(20);
  ok('A background video has a row, with its name', rows().length === 1 && rows()[0].dataset.mt === 'bg' && /Clouds/.test(rows()[0].textContent), $('shMt').textContent);
  ok('It says when it went up, and is left to run by itself', last().bg.at > 0 && !last().bg.pl && mt('bg').on && near(mt('bg').t, 0), last().bg);
  ok('What is left is shown', /-(1:00|0:59)/.test(q('.sh-mtr .left').textContent), q('.sh-mtr .left').textContent);
  T.mt.seek('bg', 20); ok('Moved: every screen is sent the same clock', last().bg.pl.state === 'play' && near((Date.now() - last().bg.pl.at) / 1000, 20) && near(mt('bg').t, 20), last().bg);
  click(q('.sh-mtr .go')); ok('Pause stops it where it is', last().bg.pl.state === 'pause' && near(last().bg.pl.pos, 20) && !mt('bg').on, last().bg.pl);
  ok('... and the button says Play', q('.sh-mtr .go').title === 'Play' && rows()[0].classList.contains('held'));
  click(all('.sh-mtr .sh-mtb')[1]); ok('On 15 seconds, still paused', last().bg.pl.state === 'pause' && near(last().bg.pl.pos, 35), last().bg.pl);
  click(all('.sh-mtr .sh-mtb')[0]); click(all('.sh-mtr .sh-mtb')[0]); click(all('.sh-mtr .sh-mtb')[0]); ok('Back, and never before the start', last().bg.pl.pos === 0, last().bg.pl);
  T.mt.seek('bg', 20); T.go('pa', 1); ok('The next slide has the same background: it stays where it was', last().bg.pl && last().bg.pl.state === 'pause' && near(last().bg.pl.pos, 20) && last().slide.text === 'Two', last().bg);
  T.mt.hold('bg'); ok('Play goes on from there', last().bg.pl.state === 'play' && near(mt('bg').t, 20), last().bg.pl);
  T.mt.last('bg', 10); ok('The last 10 seconds', near(mt('bg').t, 50), mt('bg'));
  { const m = T.mt.menu('bg'); ok('The last seconds are in its menu, those that fit', ['10 seconds', '20 seconds', '30 seconds', '60 seconds'].every(t => find(m, t)) && !find(m, '30 seconds').disabled && find(m, '60 seconds').disabled, m.map(x => x.label)); }
  T.mt.seek('bg', 59.9); await sleep(300); ok('A loop goes round', mt('bg').on && mt('bg').t < 2, mt('bg'));
  T.go('pa', 2); ok('Another background starts at its beginning, by itself', !last().bg.pl && last().bg.src === V2 && near(mt('bg').t, 0), last().bg);
  { const bar = q('.sh-mtr input'); T.mt.len(V2, 100); await sleep(20); const n = posts.length; for (const v of [10, 11, 12, 13, 14, 40]) { bar.value = String(v); bar.dispatchEvent(new W.Event('input', { bubbles: true })); }
    const during = posts.length - n; bar.dispatchEvent(new W.Event('change', { bubbles: true })); ok('Dragging sends few of the places, and always the last', during <= 2 && near(mt('bg').t, 40), [during, mt('bg')]); }
  T.mt.hold('bg'); T.bg({ src: V2, type: 'video' }); ok('Picked again while paused: from the top', last().bg.pl.state === 'play' && near(mt('bg').t, 0) && mt('bg').on, last().bg);
  T.bg(vid(V2, { fg: true, loop: false, name: 'Welcome' })); ok('A video in front has its row', rows().length === 1 && /Welcome/.test(rows()[0].textContent) && !last().slide);
  T.mt.last('bg', 10); await sleep(300); ok('Its last ten seconds are marked', rows()[0].classList.contains('soon'));
  T.mt.seek('bg', 99.99); await sleep(150); ok('Over at its end', !mt('bg').on, mt('bg')); T.mt.hold('bg'); ok('... and Play starts it again', mt('bg').on && near(mt('bg').t, 0), mt('bg'));
  T.go('pb', 0); T.mt.len('/bin/dd.mp4', 30); ok('An announcement\u2019s video has a row of its own', rows().some(r => r.dataset.mt === 'ann') && !!last().ann.bg.at, rows().map(r => r.dataset.mt));
  T.mt.seek('ann', 12); ok('... and its own place', near((Date.now() - last().ann.bg.pl.at) / 1000, 12), last().ann.bg); T.render(); await sleep(250); ok('... kept when the page is drawn again', near(mt('ann').t, 12), mt('ann'));
  T.clear('ann'); T.clear('bg'); ok('Taken down: the rows go', !rows().length);

  // ---- an output, on a computer whose clock is 40 seconds ahead
  { T.go('pa', 0); const t0 = Date.now(); T.mt.seek('bg', 20); const st = last(), out = boot({}, 'http://localhost:7777/output', 40000); await sleep(400);
    const el2 = out.W.eval('typeof mediaElement==="function"?(SHOW_SKEW=40000,JSON.stringify(mediaElement("x",' + JSON.stringify(st.bg) + ',0,null)._play)):""'); const P = el2 && JSON.parse(el2);
    ok('A screen works out the place by the console\u2019s clock', !!P && P.state === 'play' && near((out.W.Date.now() - P.at - (Date.now() - t0)) / 1000, 20, .5), P); out.W.close(); }
  await reset();

  // ---- clear buttons
  ok('Two of our own beside the usual seven', all('#shClr .sh-cl').length === 9 && clr('k1').textContent === 'Words');
  ok('Says what it does', T.clears.say('k1') === 'Takes down the slide and the props' && /^Takes down everything, and puts up \u201cChurch logo\u201d$/.test(T.clears.say('k2')), [T.clears.say('k1'), T.clears.say('k2')]);
  T.go('pa', 0); T.toggle('props', 'o1', true); T.toggle('msgs', 'x1', true); ok('Lit while something of it is up', clr('k1').classList.contains('up'));
  click(clr('k1')); ok('Takes its layers down and no others', !T.live().slide && !T.live().props.length && T.live().msgs.length === 1 && !!T.live().bg, T.live()); ok('... and goes dark', !clr('k1').classList.contains('up'));
  T.go('pa', 0); click(clr('k2')); await sleep(30); ok('To logo: everything down, the logo up', !T.live().slide && !T.live().msgs.length && T.live().bg.src === PIC && last().bg.src === PIC, T.live().bg);
  ok('... and it isn\u2019t lit for its own logo', !clr('k2').classList.contains('up'));
  T.toggle('msgs', 'x1', true); { const n = posts.length; T.clears.run('k2'); await sleep(600); ok('Pressed again with the logo up: it never leaves', posts.slice(n).every(p => p.bg && p.bg.src === PIC) && !T.live().msgs.length, posts.slice(n).map(p => p.bg)); }
  T.go('pa', 0); T.toggle('props', 'o1', true); T.macro('m1'); ok('As a step of a macro', !T.live().slide && !T.live().props.length); ok('... named there', T.steps('m1')[0] === 'Press the clear button \u201cWords\u201d', T.steps('m1'));
  T.go('pa', 0); ok('From a button box', T.btn.list().some(g => g.items.some(i => i.a === 'clear/c:k1')) && !T.btn.run('clear/c:k1').err && !T.live().slide);
  T.go('pa', 0); ok('... play and pause too', !T.btn.run('play/bg').err && !mt('bg').on && /No music/.test(T.btn.run('play/audio').err || ''), T.btn.run('play/audio'));
  ok('... one that was deleted says so', !!T.btn.run('clear/c:zz').err);
  T.clears.box(); await sleep(20); { const nm = $('shClrName'); nm.value = 'Band'; nm.dispatchEvent(new W.Event('input')); const box = q('.sh-dlg'), tick = (k, on) => { const i = box.querySelector('input[value="' + k + '"]'); i.checked = on; i.dispatchEvent(new W.Event('change')); };
    ['slide', 'bg'].forEach(k => tick(k, false)); const add = [...box.querySelectorAll('button')].find(b => b.textContent === 'Add it'); click(add); ok('One that does nothing isn\u2019t added', !!q('.sh-dlg') && /at least one/.test(box.textContent)); tick('audio', true); click(add);
    ok('Made in the box', T.doc().clears.length === 3 && T.doc().clears[2].name === 'Band' && T.doc().clears[2].what.join() === 'audio' && !q('.sh-dlg'), T.doc().clears[2]); }
  T.undo(); ok('... and undone', T.doc().clears.length === 2 && all('#shClr .own').length === 2);
  ok('Nonsense is put right', (() => { const c = W.normShows({ clears: [{ name: '', what: ['slide', 'zz', 'all'], icon: 'zz', color: 'red' }] }).clears[0]; return c.id && c.name === 'Clear' && c.what.join() === 'slide' && c.icon === 'x' && /^#/.test(c.color) && c.logo === null; })());

  // ---- a playlist
  await reset(); T.render(); const L = () => T.doc().playlists.find(l => l.id === 'l1');
  find(T.itemMenu('l1', 'i3'), 'Skip it').run(); ok('Skip it', L().items[2].hid === true && find(T.itemMenu('l1', 'i3'), 'Skip it').check);
  T.go('pa', 2, { list: 'l1', item: 'i2' }); { const n = T.next(); ok('Next passes over it', !!n && n.cue === 'i4', n); }
  T.go('pc', 0, { list: 'l1', item: 'i3' }); ok('A click still puts it up', T.live().slide === 'c1');
  T.undo(); ok('Undone: said as false, so an older copy can\u2019t bring it back', L().items[2].hid === false, L().items[2]); T.redo(); ok('... and done again', L().items[2].hid === true);
  { const old = JSON.parse(JSON.stringify(T.doc())); old.playlists[0].items.forEach(i => delete i.hid); delete old.clears; delete old.tpls; const mine = T.doc(), h = W.showsHeal(old, mine, old, {}, null);
    ok('An older version\u2019s copy in the cloud loses none of it', h.playlists[0].items[2].hid === true && h.clears.length === 2, [h.playlists[0].items[2], h.clears]); }

  // ---- templates
  const ask = async (v) => { await sleep(20); const i = q('.lt-ask input'); if (!i) return false; i.value = v; const b = [...D.querySelectorAll('.lt-ask button')].filter(x => /^(Save|Create|Rename)$/.test(x.textContent)).pop(); click(b); await sleep(30); return true; };
  ok('No templates yet: it says how', find(T.newListMenu(), 'From a playlist template').disabled);
  find(T.listMenu('l1'), 'Save, print or share', 'Save as a playlist template').run(); await ask('Usual Sunday'); ok('Saved', T.doc().tpls.length === 1 && T.doc().tpls[0].name === 'Usual Sunday' && T.doc().tpls[0].items.length === 5, T.doc().tpls);
  find(T.listMenu('l1'), 'Save, print or share', 'Save as a playlist template').run(); await ask('usual sunday'); ok('The same name is saved over, not twice', T.doc().tpls.length === 1);
  find(T.newListMenu(), 'From a playlist template', 'usual sunday').run(); await ask('Christmas Eve'); { const l = T.doc().playlists.find(x => x.name === 'Christmas Eve'); ok('Started from it, with ids of its own', !!l && l.items.length === 5 && l.items[0].name === 'Worship' && !l.items.some(i => L().items.some(j => j.id === i.id)) && l.items[2].hid === true, l); }
  { const d = T.doc(); d.pres = d.pres.filter(p => p.id !== 'pc'); T.set(d); ok('A deleted song goes from the template too', T.doc().tpls[0].items.length === 3, T.doc().tpls[0].items.length); }
  find(T.newListMenu(), 'From a playlist template', 'Delete one', 'usual sunday').run(); ok('Deleted', !T.doc().tpls.length); T.undo(); ok('... and brought back', T.doc().tpls.length === 1);

  // ---- the operator's note
  await reset(); T.open('pa'); await sleep(30); ok('A note above the slides', !!q('.sh-onote') && /Capo 2/.test(q('.sh-onote').textContent)); click(q('.sh-onote')); ok('Clicked: the place to change it', T.ui().insp === 'pres' && !!$('shPNotes'));
  { const n = $('shPNotes'); n.value = ''; n.dispatchEvent(new W.Event('input', { bubbles: true })); n.dispatchEvent(new W.Event('change', { bubbles: true })); ok('Emptied: the line goes', !q('.sh-onote')); }
  ok('Never sent to a screen', posts.every(p => !/Capo/.test(JSON.stringify(p))));

  ok('No errors', !errors.length, errors.slice(0, 4).join(' | '));
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  crashed: ' + (e && e.stack || e)); process.exit(1); });
