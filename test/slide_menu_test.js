// SHOWS, the right-click menu of a slide, and of several: what is where, and the look of its words.
const fs = require('fs'), path = require('path');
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
  const { W, D } = page(), T = W.ltShows; await sleep(500);
  const S = (id) => [].concat(...[].concat(...T.doc().pres.map(p => p.groups)).map(g => g.slides)).find(s => s.id === id);
  const find = (l, ...p) => p.reduce((k, n) => { const y = (k.sub || k).find(x => x && x.label && x.label.indexOf(n) === 0); if (!y) throw new Error('no "' + n + '"'); return y; }, l), M = (i) => T.slideMenu('pa', i || 0), names = (l) => l.filter(Boolean).map(x => x === '-' ? '-' : x.label || '#' + x.heading);
  const click = (n, o) => n.dispatchEvent(new W.MouseEvent('click', Object.assign({ bubbles: true, detail: 1 }, o || {}))), tile = (id) => D.querySelector('.sh-tile[data-slide="' + id + '"]');

  // ---- what is where ----
  const KINDS = ['Words', 'Pictures and background', 'Theme', 'Template', 'Transition and timing', 'Screens and builders', 'Lighting cue', 'Actions and macros', 'Group and label'], n = names(M());
  ok('The kinds of thing, in this order', KINDS.every((k, i) => { const at = n.findIndex(x => x.indexOf(k) === 0); return at >= 0 && (!i || at > n.findIndex(x => x.indexOf(KINDS[i - 1]) === 0)); }), n);
  ok('... sixteen lines at most, Delete last', n.filter(x => x !== '-').length <= 16 && n[n.length - 1] === 'Delete slide', n.length);
  // no menu has two lines in a row, nor one at its start or its end
  const lines = (l, at) => { const k = names(l), bad = []; k.forEach((x, i) => { if (x === '-' && (!i || i === k.length - 1 || k[i - 1] === '-')) bad.push(at + ' ' + i); }); l.forEach(x => { if (x && Array.isArray(x.sub)) bad.push(...lines(x.sub, at + ' > ' + x.label)); }); return bad; };
  ok('No empty part in it, at any level', !lines(M(), 'slide').length, lines(M(), 'slide'));

  // ---- the look of its words ----
  find(M(), 'Words', 'Bold').run(); ok('Bold: every word', S('a1').mk.length === 1 && S('a1').mk[0].a === 0 && S('a1').mk[0].e === 3 && find(M(), 'Words', 'Bold').check !== find(M(1), 'Words', 'Bold').check, JSON.stringify(S('a1').mk));
  find(M(), 'Words', 'Size', '150%').run(); find(M(), 'Words', 'Color', 'Orange').run(); ok('A size and a color go with it', S('a1').mk[0].z === 150 && /f2a23a/i.test(S('a1').mk[0].c) && find(M(), 'Words', 'Size').label === 'Size: 150%', JSON.stringify(S('a1').mk));
  find(M(), 'Words', 'Words as designed again').run(); ok('... and off again, all of it', !(S('a1').mk || []).length); T.undo(); ok('Undo brings it back', S('a1').mk[0].z === 150); ok('Its words are the same', S('a1').text === 'One');

  // ---- several ----
  click(tile('a2')); click(tile('a3'), { shiftKey: true }); await sleep(20); const pn = names(T.picksMenu()); ok('The menu of several has the same order', KINDS.every((k, i) => { const at = pn.findIndex(x => x.indexOf(k) === 0); return at >= 0 && (!i || at > pn.findIndex(x => x.indexOf(KINDS[i - 1]) === 0)); }), pn); ok('... and no empty part', !lines(T.picksMenu(), 'several').length, lines(T.picksMenu(), 'several'));
  find(T.picksMenu(), 'Words', 'Italic').run(); ok('Italic on each of them, no other', !!S('a2').mk[0].i && !!S('a3').mk[0].i && !(S('c1').mk || []).length); T.undo(); ok('... one step of Undo', !(S('a2').mk || []).length && !(S('a3').mk || []).length);
  ok('The log is clean', !errors.length, errors.slice(0, 3).join(' | '));
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  threw: ' + (e && e.stack || e)); process.exit(1); });
