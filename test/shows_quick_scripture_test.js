// SHOWS, a scripture into a playlist: the box at the foot of a playlist, and the ways to it.
//
// Checked here:
//   - the reader: several references typed at once, and the ones in somebody's pasted notes,
//     without taking times, dates or names for one;
//   - typing and Enter: it is in the playlist, one Undo takes it out, the box is ready for the next;
//   - what isn't there is said and stays in the box, and the rest goes in;
//   - words of a verse: a list to choose from, and Enter adds the one that is picked, never unseen;
//   - after an item, in the place of a placeholder, the same passage twice (one in the library);
//   - the other Bible, two on a slide, a Bible typed at the end, one that is not here;
//   - pasted notes, the shortcut with and without a playlist, Escape, the menus;
//   - the Bible window: Ctrl+Enter, and Add beside each verse that was found;
//   - nothing of this goes on air.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), vm = require('vm');
const { JSDOM } = require('jsdom');
const ROOT = path.join(__dirname, '..'), html = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const until = async (f, ms) => { for (let t = 0; t < (ms || 3000); t += 20) { let v = false; try { v = f(); } catch (e) {} if (v) return v; await sleep(20); } return false; };
const errors = [];
const pack = (id) => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'looks', 'bibles', id + '.json.gz'))));
const INDEX = JSON.parse(fs.readFileSync(path.join(ROOT, 'looks', 'bibles', 'index.json'), 'utf8')).bibles, KJV = pack('kjv'), RV = pack('rv1909');

/* ---------- the reader on its own ---------- */
{
  const a = html.indexOf('const BOOKS=('), z = html.lastIndexOf('/* ====', html.indexOf('SCRIPTURE OPTIONS', a)), cx = {}; vm.createContext(cx);
  vm.runInContext(html.slice(a, z) + '\nthis.X={bibMany,bibNotes,bibTitle,bibFind};', cx); const X = cx.X, tags = INDEX.map(b => b.short);
  const many = (q) => { const m = X.bibMany(q, tags); return m.list.map(g => X.bibTitle(g.items) + (g.tag ? ' ' + g.tag : '') + (g.tag2 ? '/' + g.tag2 : '')).join(' + ') + (m.bad.length ? ' ! ' + m.bad.join(', ') : '') + (m.book ? ' ? ' + m.book : ''); };
  const says = { 'John 3:16': 'John 3:16', 'jn 3 16; rom 5 8': 'John 3:16 + Romans 5:8', 'john 3:16; 4:2': 'John 3:16 + John 4:2', 'john 3:16, 18': 'John 3:16, 18', 'john 3:16\nromans 5:8\n\npsalm 23': 'John 3:16 + Romans 5:8 + Psalm 23',
    'john 3:16, romans 5:8': 'John 3:16 + Romans 5:8', 'john 3:16; romans 5:8 kjv': 'John 3:16 KJV + Romans 5:8 KJV', 'john 3:16 rv1909; romans 5:8 kjv': 'John 3:16 RV1909 + Romans 5:8 KJV', 'john 3:16; hello there': 'John 3:16 ! hello there', 'john 3:16; luke': 'John 3:16 ? LUK', 'john 3:16;': 'John 3:16', 'so loved the world': ' ! so loved the world', 'john': ' ? JHN' };
  Object.assign(says, { 'john 3;17': 'John 3:17', 'john 3;17-18': 'John 3:17-18', 'ps 23;1; hosea 6;6': 'Psalm 23:1 + Hosea 6:6', 'john 3; 17': 'John 3 + John 17', 'john 3:16;4:2': 'John 3:16 + John 4:2' });      // (the colon without Shift, and no other ;)
  const off = Object.keys(says).filter(q => many(q) !== says[q]).map(q => JSON.stringify(q) + ' => ' + many(q)); ok('several references typed at once (' + Object.keys(says).length + ')', !off.length, off.join(' | '));
  const notes = (t) => [...X.bibNotes(t, tags)].join('; ');
  const N = 'Sunday 10:30 am, December 20\n1. Welcome\n2. Reading: Luke 2:1-14 (Mark reads)\n3) Isaiah 9:6\n- Romans 5:8, then prayer\nJohn has the offering at 11:15.\nSee also John 3:16-17 and Psalm 23. Then 2 Corinthians 5:17!\nLuke 2:1-14 again at the end\nActs of kindness 4 all';
  ok('the references in pasted notes, each once, and no times or names', notes(N) === 'Luke 2:1-14; Isaiah 9:6; Romans 5:8; John 3:16-17; Psalm 23; 2 Corinthians 5:17', notes(N));
  ok('notes without any', notes('Doors open 9:15\nMark and John serve coffee\nMeet at 12:30') === '', notes('Doors open 9:15\nMark and John serve coffee\nMeet at 12:30'));
  const F = (near) => X.bibFind(KJV, 'shepherd', null, 8, near); ok('the word just as it is typed comes first', F(true).hits.every(h => /\bshepherd\b/i.test(h.t)) && F(true).n === F().n && F().hits[0].b === 'GEN');
}

/* ---------- the page ---------- */
let have, slow;
const boot = (seed) => { const posts = []; have = new Set(['kjv', 'rv1909']); slow = 0;
  const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = (m) => errors.push('alert: ' + m);
      w.fetch = async (u, q) => { u = String(u); let j = {}, st = 200; const how = (q && q.method) || 'GET', b = /\/bibles(?:\/([a-z0-9]+))?$/.exec(u);
        if (b) { if (slow) await sleep(slow); if (!b[1]) j = { ok: true, bibles: INDEX.map(x => Object.assign({}, x, { have: have.has(x.id) ? 'app' : '' })) }; else if (!have.has(b[1])) { st = 404; j = { ok: false }; } else j = JSON.parse(JSON.stringify({ kjv: KJV, rv1909: RV }[b[1]])); }
        if (/\/show$/.test(u) && how === 'POST') posts.push(JSON.parse(q.body));
        return { ok: st === 200, status: st, json: () => Promise.resolve(j), text: () => Promise.resolve(JSON.stringify(j)) }; };
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
      w.console.error = (...a) => errors.push(a.join(' ').slice(0, 300));
      w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message)); w.addEventListener('unhandledrejection', (e) => errors.push('unhandled: ' + e.reason));
      Object.keys(seed).forEach(k => w.localStorage.setItem(k, typeof seed[k] === 'string' ? seed[k] : JSON.stringify(seed[k])));
    } });
  return { W: dom.window, D: dom.window.document, posts };
};
const DOC = () => ({ v: 1, folders: [], pres: [{ id: 'pa', name: 'Song A', kind: 'song', groups: [{ id: 'ag', name: 'Verse 1', slides: [{ id: 'a1', text: 'verse one' }, { id: 'a2', text: 'verse two' }] }] }],
  playlists: [{ id: 'l1', name: 'Sunday', items: [{ id: 'i1', kind: 'pres', ref: 'pa' }, { id: 'i2', kind: 'placeholder', name: 'Reading' }, { id: 'i3', kind: 'header', name: 'Message' }] }, { id: 'l2', name: 'Midweek', items: [] }], themes: [{ id: 't1', name: 'Gold' }], props: [], msgs: [] });
const UI = { tab: 'playlists', list: 'l1', mid: 'l1' };

(async () => {
  const { W, D } = boot({ 'pplt.shows.v1': DOC(), 'pplt.view.v1': '"shows"', 'pplt.showsui.v1': UI }), T = W.ltShows; await sleep(450);
  const $ = (id) => D.getElementById(id), all = (s, r) => [...(r || D).querySelectorAll(s)], click = (n) => n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
  const key = (k, o, t) => { const e = new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o || {})); (t || D.activeElement || D.body).dispatchEvent(e); return e; };
  const Q = () => $('shQsQ'), type = (v) => { const q = Q(); q.focus(); q.value = v; q.dispatchEvent(new W.Event('input', { bubbles: true })); }, st = () => T.qs.st(), rows = () => all('#shQsList .qr'), say = () => $('shQsSay').textContent;
  const doc = () => T.doc(), list = (id) => doc().playlists.find(l => l.id === (id || 'l1')), nameOf = (x) => x.kind === 'pres' ? (doc().pres.find(p => p.id === x.ref) || {}).name : '[' + x.name + ']', names = (id) => list(id).items.map(nameOf).join(', ');
  const look = async (v) => { type(v); await until(() => st().of === v && !st().busy); }, enter = async (n, id) => { const was = list(id).items.length; key('Enter', {}, Q()); await until(() => list(id).items.length === was + n && !st().busy); };
  const live = () => (T.state() && T.state().slide || {}).text || '', wait = () => sleep(60), back = (d) => { T.set(d || DOC()); };
  const menu = () => all('.ctx-menu .ctx-it'), pick = (t) => menu().find(b => b.textContent.indexOf(t) >= 0);

  T.go('pa', 1, { list: 'l1', item: 'i1' }); await wait();
  ok('the box is at the foot of the playlist', !!$('shQs') && !$('shQs').hidden && !!($('shList').compareDocumentPosition($('shQs')) & 4) && Q().placeholder === 'Verse: John 3:16');
  await until(() => $('shQsV').textContent === 'KJV'); ok('...with the Bible it takes them from', $('shQsV').textContent === 'KJV');

  await look('jn 3 16-18'); ok('typing shows what it is: the reference, the Bible, its slides, its words', rows().length === 1 && /John 3:16-18 \(KJV\)3 slidesFor God so loved the world/.test(rows()[0].textContent) && /Enter adds it/.test(say()), rows().map(r => r.textContent));
  ok('...and adds nothing yet', list().items.length === 3 && doc().pres.length === 1);
  await enter(1); ok('Enter: it is the last of the playlist', names() === 'Song A, [Reading], [Message], John 3:16-18 (KJV)', names());
  ok('...a scripture with a slide for each verse', (p => p.kind === 'scripture' && p.groups.reduce((a, g) => a + g.slides.length, 0) === 3 && /John 3:16 KJV$/.test(p.groups[0].slides[0].text) && p.bib.ref === 'John 3:16-18')(doc().pres[1]));
  ok('...the box is empty and ready for the next one', Q().value === '' && D.activeElement === Q() && !rows().length && $('shQsSay').hidden);
  ok('...the row says so for a moment, and so does a line with Undo', !!D.querySelector('#shList .just') && /Added \u201cJohn 3:16-18 \(KJV\)\u201d to Sunday\./.test(D.body.textContent));
  ok('...and what is on air is the same', live() === 'verse two');
  T.undo(); await wait(); ok('one Undo takes it out of the playlist and the library', names() === 'Song A, [Reading], [Message]' && doc().pres.length === 1);

  type('romans 5:8'); key('Enter', {}, Q()); await until(() => list().items.length === 4); ok('typed fast, with Enter before anything has been looked up', names().endsWith('Romans 5:8 (KJV)'), names());
  { const e = key('Enter', { repeat: true }, Q()); await wait(); ok('a held Enter adds no more', list().items.length === 4 && e.defaultPrevented); } back(); await wait();

  await look('john 3:16; ps 23; john 25; romans; hello there'); ok('several at once: a row each, and why for those that can\'t', rows().length === 5 && rows().filter(r => r.classList.contains('bad')).length === 3 && /John has 21 chapters\./.test(rows()[2].textContent) && /not|isn/.test(rows()[3].textContent + rows()[4].textContent), rows().map(r => r.textContent));
  ok('...the button says how many', $('shQsAdd').textContent === 'Add all 2'); await enter(2);
  ok('...Enter adds the good ones, in order', names() === 'Song A, [Reading], [Message], John 3:16 (KJV), Psalm 23 (KJV)', names()); ok('...the rest stays in the box to be put right', /John 25/.test(Q().value) && /Romans/.test(Q().value) && /hello there/.test(Q().value) && !/3:16/.test(Q().value), Q().value);
  T.undo(); await wait(); ok('...and one Undo takes them all out', list().items.length === 3); type('');

  await look('john 3:16; romans 5:8'); click(rows()[1]); await until(() => list().items.length === 4); ok('a click on one of the rows adds only that one', names().endsWith('[Message], Romans 5:8 (KJV)') && Q().value === 'John 3:16', names() + ' | ' + Q().value); back(); type(''); await wait();

  await look('john 3:16'); await enter(1); await look('john 3:16'); ok('one that is in the playlist already says so', /In it already/.test(rows()[0].textContent)); await enter(1);
  ok('...it can still go in again, and the library has it once', list().items.length === 5 && doc().pres.length === 2 && list().items[3].ref === list().items[4].ref); back(); await wait();

  await look('john'); ok('a book on its own: what comes next', !rows().length && /John: now the chapter and verse/.test(say()), say()); key('Enter', {}, Q()); await wait(); ok('...Enter adds nothing', list().items.length === 3 && Q().value === 'john');
  await look('john 3:99'); ok('a verse that isn\'t there: why', /John 3 has 36 verses\./.test(rows()[0].textContent) && !$('shQsAdd')); key('Enter', {}, Q()); await wait(); ok('...and Enter leaves it in the box', list().items.length === 3 && Q().value === 'john 3:99');
  await look('john 3:35-40'); ok('...a range past the end is what there is of it', /John 3:35-36/.test(rows()[0].textContent), rows().map(r => r.textContent));

  /* ---- words ---- */
  await look('shepherd'); ok('words of a verse: a list, the word itself first, marked', rows().length === 8 && rows()[0].classList.contains('on') && all('mark', rows()[0]).some(m => /^shepherd$/i.test(m.textContent)) && /to choose, Enter to add/.test(say()));
  key('ArrowDown', {}, Q()); key('ArrowDown', {}, Q()); key('ArrowUp', {}, Q()); const want = rows()[1].querySelector('b').textContent; ok('the arrow keys choose', rows()[1].classList.contains('on') && Q().getAttribute('aria-activedescendant') === 'shQsR1' && live() === 'verse two');
  await enter(1); ok('Enter adds the one that is chosen', names().endsWith(', ' + want) && Q().value === '', names()); back(); await wait();
  type('the lord is my shepherd'); key('Enter', {}, Q()); await until(() => rows().length); await wait(); ok('words and a quick Enter: they are shown first, not added unseen', list().items.length === 3 && /Psalm 23:1/.test(rows()[0].textContent)); await enter(1); ok('...the second Enter adds it', names().endsWith('Psalm 23:1 (KJV)')); back(); await wait();
  await look('xylophone zebra'); ok('words that are nowhere', !rows().length && /Nothing in the KJV has those words/.test(say()) && $('shQsSay').classList.contains('bad')); await look('xq'); ok('two letters look for nothing yet', !rows().length && $('shQsSay').hidden);

  /* ---- where it goes ---- */
  T.qs.open('l1', 'i1'); ok('after an item: it says after which', /After \u201cSong A\u201d/.test($('shQsAt').textContent) && D.activeElement === Q()); await look('john 3:16'); await enter(1); await look('romans 5:8'); await enter(1);
  ok('...the next one comes after that, in order', names() === 'Song A, John 3:16 (KJV), Romans 5:8 (KJV), [Reading], [Message]' && /After \u201cRomans 5:8 \(KJV\)\u201d/.test($('shQsAt').textContent), names());
  key('Escape', {}, Q()); ok('...Escape goes back to the end of the playlist', $('shQsAt').hidden && D.activeElement === Q()); back(); await wait();
  T.qs.open('l1', 'i2'); ok('a placeholder: in its place', /In place of \u201cReading\u201d/.test($('shQsAt').textContent)); await look('luke 2:1-14; john 3:16'); await enter(1); ok('...it is filled, and the next one comes after it', names() === 'Song A, Luke 2:1-14 (KJV), John 3:16 (KJV), [Message]' && list().items[1].id === 'i2', names()); T.undo(); await wait(); ok('...Undo gives the placeholder back', names() === 'Song A, [Reading], [Message]');
  T.qs.open('l1', 'i1'); T.set((d => { d.playlists[0].items.shift(); return d; })(DOC())); await wait(); ok('an item that is gone is forgotten', $('shQsAt').hidden);  back(); await wait();

  /* ---- Bibles ---- */
  await look('john 3:16 rv1909'); ok('a Bible typed at the end is for this one', /Juan 3:16 \(RV1909\)/.test(rows()[0].textContent) && $('shQsV').textContent === 'KJV', rows().map(r => r.textContent)); await enter(1); ok('...in Spanish', names().endsWith('Juan 3:16 (RV1909)'), names()); back();
  await look('john 3:16 asv'); ok('one that is not on this computer: the usual one, and it says so', /ASV isn\u2019t set up on this computer: this is the KJV/.test(rows()[0].textContent), rows().map(r => r.textContent)); type('');
  const M = T.qs.menu(), lab = (x) => String(x.label || x.heading || ''); ok('the Bible\'s button: the Bibles here, a second one, how the slides are made', M.some(x => /^KJV/.test(lab(x)) && x.check) && M.some(x => /^RV1909/.test(lab(x))) && M.some(x => /second one/.test(lab(x)) && x.sub.length === 2) && M.some(x => /Look in the Bible/.test(lab(x))));
  await look('john 3:16'); T.bible.set({ b: 'rv1909' }); await until(() => $('shQsV').textContent === 'KJV +'); ok('a second Bible under it: the button says so', $('shQsV').textContent === 'KJV +'); await sleep(250); await enter(1); ok('...and both are on the slide', (p => /everlasting life\.\n\nPorque de tal manera/.test(p.groups[0].slides[0].text) && /KJV \/ RV1909$/.test(p.groups[0].slides[0].text))(doc().pres[1]), names()); T.bible.set({ b: '' }); back(); await wait();
  T.bible.set({ per: 'fill' }); await look('ps 23'); const nFill = st().rows[0].n; await enter(1); ok('as many verses as fit: the row says as many slides as there are', nFill < 6 && doc().pres[1].groups.reduce((a, g) => a + g.slides.length, 0) === nFill, nFill); T.bible.set({ per: 'verse' }); back(); await wait();

  /* ---- pasted ---- */
  const paste = (t) => { const e = new W.Event('paste', { bubbles: true, cancelable: true }); e.clipboardData = { getData: () => t }; Q().focus(); Q().dispatchEvent(e); return e; };
  paste('Service notes, 10:30 am\n1. Luke 2:1-14\n2. Message: Isaiah 9:6 and John 1:14\n'); await until(() => rows().length === 3 && st().rows.every(r => r.n)); ok('notes pasted in: every scripture in them, ready to add', Q().value === 'Luke 2:1-14; Isaiah 9:6; John 1:14' && $('shQsAdd').textContent === 'Add all 3', Q().value); await enter(3); ok('...and one Enter adds them', names().endsWith('Luke 2:1-14 (KJV), Isaiah 9:6 (KJV), John 1:14 (KJV)')); back(); await wait();
  paste('Doors open 9:15\nCoffee with Mark'); await until(() => /no scripture reference/.test(say())); ok('notes without one say so, and aren\'t put in the box', Q().value === '' && /There is no scripture reference/.test(say())); ok('a short reference is pasted as usual', !paste('John 3:16').defaultPrevented);

  /* ---- ways to it ---- */
  await look('john 3:16'); { const e = key('Escape', {}, Q()); ok('Escape empties the box first, and clears nothing on air', Q().value === '' && e.defaultPrevented && live() === 'verse two' && !rows().length); }
  T.open('pa'); D.body.tabIndex = -1; Q() && Q().blur(); key('B', { ctrlKey: true, shiftKey: true }, D.body); await wait(); ok('Ctrl+Shift+B: the playlist and its box, from anywhere', !!$('shQs') && !$('shQs').hidden && D.activeElement === Q() && !$('shBib').classList.contains('open'));
  click(D.querySelector('[data-list="l2"]')); await wait(); ok('another playlist: the box is for that one', !$('shQs').hidden && !!Q()); await look('john 3:16'); await enter(1, 'l2'); ok('...and adds to it', names('l2') === 'John 3:16 (KJV)' && list().items.length === 3, names('l2'));
  const add = D.querySelector('#shList .add, #shAddItem, [data-additem]') || all('#shList button').find(b => /^\s*Add$/.test(b.textContent)); click(add); await wait(); ok('Add in the playlist offers it', !!pick('Scripture\u2026') && !!pick('Look it up in the Bible')); key('Escape', {}, D.body); await wait();
  { const d = DOC(); d.playlists = []; T.set(d); await wait(); T.qs.open(); await until(() => D.querySelector('.lt-ask input')); const q = D.querySelector('.lt-ask input'); ok('without a playlist it asks for a name', !!q); q.value = 'Christmas Eve'; click(all('.lt-ask button').find(b => b.textContent === 'Create')); await until(() => doc().playlists.length && D.activeElement === Q()); ok('...makes it, and is ready to type in', doc().playlists[0].name === 'Christmas Eve' && D.activeElement === Q()); } back(); click(D.querySelector('[data-list="l1"]')); await wait();

  /* ---- the Bible window ---- */
  T.bible.toggle(true); await sleep(80); const bq = $('shBibQ'); bq.focus(); bq.value = 'romans 8:28'; bq.dispatchEvent(new W.Event('input', { bubbles: true })); key('Enter', { ctrlKey: true }, bq); await until(() => list().items.length === 4);
  ok('in the Bible window, Ctrl+Enter adds what is typed', names().endsWith('Romans 8:28 (KJV)') && live() === 'verse two', names()); await wait(); ok('...the words are marked, to type over', bq.selectionStart === 0 && bq.selectionEnd === bq.value.length && /Added to Sunday/.test($('shBib').textContent));
  await T.bible.look('green pastures'); await until(() => all('#shBibBody .hr').length); const hr = D.querySelector('#shBibBody .hr'); click(hr.querySelector('.ha')); await until(() => list().items.length === 5); ok('Add beside a verse that was found', names().endsWith('Psalm 23:2 (KJV)') && live() === 'verse two' && !!D.querySelector('#shBibBody .hr'), names());
  T.bible.toggle(false); back(); await wait();

  /* ---- slow, and gone ---- */
  await look('john 3:16'); type('john 3:1'); type('romans 5:8'); await until(() => st().of === 'romans 5:8'); ok('only the last thing typed counts', rows().length === 1 && /Romans 5:8/.test(rows()[0].textContent)); type(''); await wait(); ok('an emptied box shows nothing', !rows().length);
  await sleep(300); ok('no errors on the page', !errors.length, errors.slice(0, 4).join(' | '));

  { // a Bible that is not here any more
    const o = boot({ 'pplt.shows.v1': DOC(), 'pplt.view.v1': '"shows"', 'pplt.showsui.v1': UI }); have.clear(); await sleep(450); const q = o.D.getElementById('shQsQ'); q.focus(); q.value = 'john 3:16'; q.dispatchEvent(new o.W.Event('input', { bubbles: true })); await until(() => o.D.querySelector('#shQsList .bad'));
    ok('no Bible to be had: it says why, and Enter adds nothing', /Couldn\u2019t open/.test(o.D.getElementById('shQsList').textContent)); q.dispatchEvent(new o.W.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await sleep(80); ok('...and the box keeps it', q.value === 'john 3:16' && o.W.ltShows.doc().playlists[0].items.length === 3); }

  console.log('\nRESULT  pass=' + pass + '  fail=' + fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL** crashed: ' + e.stack); process.exit(1); });
