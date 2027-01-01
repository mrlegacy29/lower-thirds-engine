// SHOWS, the Bible panel: looking a passage up in the Bibles on this computer (KJV and Reina-Valera
// 1909 come with the app) and putting it up.
//
// Checked here:
//   - the reader: what somebody types or says as a reference, in English and Spanish, and what is
//     not one; every slide made is read back by the lower thirds' own parser as that same verse;
//   - the slides: one verse each or as many as fit, a long verse split, verse numbers, the
//     reference under or over the words, two translations on a slide;
//   - finding words: the exact phrase first, then every word, then most of them;
//   - the page: typing, Enter once to look up and again to put it up, books and chapters, the verse
//     numbers, the verse that is up staying up when more of its chapter is opened, closing it and
//     the playlist going on from where it was, a passage kept in a playlist, Undo, a restart;
//   - on a full screen the reference is smaller and stays in its place;
//   - more Bibles: getting one and taking it off again.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), vm = require('vm');
const { clicks } = require('./_settings');
const { JSDOM } = require('jsdom');
const ROOT = path.join(__dirname, '..'), html = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const until = async (f, ms) => { for (let t = 0; t < (ms || 3000); t += 20) { let v = false; try { v = f(); } catch (e) {} if (v) return v; await sleep(20); } return false; };
const errors = [];
const pack = (id) => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'looks', 'bibles', id + '.json.gz'))));
const INDEX = JSON.parse(fs.readFileSync(path.join(ROOT, 'looks', 'bibles', 'index.json'), 'utf8')).bibles, KJV = pack('kjv'), RV = pack('rv1909');
const TINY = { id: 'web', short: 'WEB', name: 'World English Bible', lang: 'en', language: 'English', books: { JHN: [[], [], [...Array(15).fill('x'), 'For God so loved the world, that he gave his only born Son']] } };

/* ---------- the engine on its own ---------- */
{
  const a = html.indexOf('const BOOKS=('), z = html.lastIndexOf('/* ====', html.indexOf('SCRIPTURE OPTIONS', a)), cx = {}; vm.createContext(cx);
  vm.runInContext(html.slice(a, z) + '\nthis.X={parseScripture,bibParse,bibTitle,bibSlides,bibFind,bibMake,bibRefLine,bibWhy,bibCut,bibVerses,bibName,bibLone,BIB_CODES};', cx); const X = cx.X;
  const tags = INDEX.map(b => b.short), read = (q) => { const p = X.bibParse(q, tags); return p ? (p.items.length ? X.bibTitle(p.items) : p.book) + (p.tag ? ' ' + p.tag : '') + (p.tag2 ? '/' + p.tag2 : '') : null; };
  const says = { 'John 3:16': 'John 3:16', 'jn 3 16-18': 'John 3:16-18', 'john 3 16 18': 'John 3:16-18', 'jn 3:16,18, 20-22': 'John 3:16, 18, 20-22', 'john 3:16; romans 5:8 kjv': 'John 3:16; Romans 5:8 KJV', 'exodus 20:1-17, deuteronomy 5:6': 'Exodus 20:1-17; Deuteronomy 5:6',
    'first john 4 8 to 10': '1 John 4:8-10', 'I John 4:8': '1 John 4:8', '2nd tim 3 16': '2 Timothy 3:16', 'ii timothy 1:7': '2 Timothy 1:7', '1cor 13:4-8a': '1 Corinthians 13:4-8', 'psalms 23': 'Psalm 23', 'ps 23, 24': 'Psalm 23, 24', 'John 3\u20134': 'John 3-4',
    'jn 3:16-4:2': 'John 3:16-4:2', 'gen 1:1-2:3': 'Genesis 1:1-2:3', 'john chapter 3 verse 16': 'John 3:16', 'john 3 verse 16 through 18': 'John 3:16-18', 'psalms 23 verses 1 and 4': 'Psalm 23:1, 4', 'jude 3': 'Jude 1:3', 'jude 1': 'Jude 1', 'jude 1:3-5': 'Jude 1:3-5', 'Ps. 119:105': 'Psalm 119:105',
    'song of sol 2 4': 'Song of Solomon 2:4', 'juan 3.16 a 18': 'John 3:16-18', '\u00e9xodo 20:1-3': 'Exodus 20:1-3', 'exodo 20:1': 'Exodus 20:1', 'apocalipsis 21 4': 'Revelation 21:4', '1 corintios 13': '1 Corinthians 13', 'john 3:16 kjv / rv1909': 'John 3:16 KJV/RV1909', 'john 3:16 rv 1909': 'John 3:16 RV1909',
    'john 3:18-16': 'John 3:18', 'john 3:': 'John 3', 'john 3:16-': 'John 3:16', 'john': 'JHN', '1 pet': '1PE' };
  const wrong = Object.keys(says).filter(q => read(q) !== says[q]).map(q => q + ' => ' + read(q));
  ok('references as people type and say them (' + Object.keys(says).length + ')', !wrong.length, wrong.join(' | '));
  const more = { 'john 3 v16': 'John 3:16', 'romans 8 v28': 'Romans 8:28', 'john 3 vv16-18': 'John 3:16-18', 'john ch3 v16': 'John 3:16', '1 ch 3': '1 Chronicles 3', '2 ch 7 14': '2 Chronicles 7:14', 'juan 3,16': 'John 3:16', 'juan 3,16-18': 'John 3:16-18', 'juan 3,16-4,2': 'John 3:16-4:2', 'juan 3,16,18': 'John 3:16, 18', 'john 3, 16': 'John 3, 16', 'jude 3,5': 'Jude 1:3, 5',
    '1\u00aa corintios 13': '1 Corinthians 13', '1\u00ba samuel 16': '1 Samuel 16', '1a corintios 13': '1 Corinthians 13', '2da timoteo 3:16': '2 Timothy 3:16', '1ro de samuel 3': '1 Samuel 3', '1. corintios 13': '1 Corinthians 13', 'primera a los corintios 13': '1 Corinthians 13', 'primer samuel 3': '1 Samuel 3', 'segundo reyes 2': '2 Kings 2',
    'jude 1; john 3:16': 'Jude 1; John 3:16', 'jude 1-4': 'Jude 1:1-4', 'john 3 16, 4 2': 'John 3:16, 4:2', 'john 3 16, 18 20': 'John 3:16, 18-20' }, off = Object.keys(more).filter(q => read(q) !== more[q]).map(q => q + ' => ' + read(q));
  ok('...and the other ways, Spanish ones too (' + Object.keys(more).length + ')', !off.length, off.join(' | '));
  const shift = { 'john 3;17': 'John 3:17', 'john 3;17-18': 'John 3:17-18', 'ps 23;1': 'Psalm 23:1', 'hosea 6;6': 'Hosea 6:6', 'juan 3;16 rv1909': 'John 3:16 RV1909', 'john 3; 17': 'John 3, 17', 'john 3:16;4:2': 'John 3:16, 4:2', 'john 3;4:2': 'John 3; John 4:2' }, miss = Object.keys(shift).filter(q => read(q) !== shift[q]).map(q => q + ' => ' + read(q));
  ok('the colon without Shift: john 3;17, and no other ;', !miss.length, miss.join(' | '));
  const not = ['so loved the world', '1 a day', 'ver', 'v16', 'i am the way', 'god is love', 'acts 2:00', '3:16', '1', 'john 3:16 hello', 'peter 3', 'love', 'mark 6:30 pm', '', '   ', 'the lord is my shepherd', ';', '-'];
  const took = not.filter(q => read(q) !== null).map(q => q + ' => ' + read(q)); ok('words, times and half a book name are not references', !took.length, took.join(' | '));
  const S = (q, b, o) => X.bibSlides(KJV, b, X.bibParse(q, tags).items, o), P = X.parseScripture;
  let s = S('john 3:16');
  ok('one verse, its words and its reference on a line of its own', s.length === 1 && /^For God so loved the world.*everlasting life\.\nJohn 3:16 KJV$/.test(s[0].text) && s[0].label === '16', s[0].text);
  ok('...which the lower thirds read as the reference, the translation and the words', (r => r.ref === 'John 3:16' && r.translation === 'KJV' && /^For God.*life\.$/.test(r.body))(P(s[0].text)));
  s = S('john 3:16', RV); ok('two translations: one under the other, both named', /everlasting life\.\n\nPorque de tal manera.*eterna\.\nJohn 3:16 KJV \/ RV1909$/s.test(s[0].text) && (r => r.ref === 'John 3:16' && r.translation === 'KJV / RV1909')(P(s[0].text)), s[0].text);
  s = X.bibSlides(RV, null, X.bibParse('john 3:16').items); ok('a Spanish Bible names its books in Spanish, and that is read back too', /\nJuan 3:16 RV1909$/.test(s[0].text) && P(s[0].text).ref === 'Juan 3:16' && P(X.bibSlides(RV, null, X.bibParse('exodus 20:1').items)[0].text).ref === '\u00c9xodo 20:1');
  s = S('john 3:16-18', null, { per: 'fill', max: 400 }); ok('as many as fit: numbered, and the reference says which', s.length === 2 && /^16 For God.* 17 For God sent/.test(s[0].text) && /John 3:16-17 KJV$/.test(s[0].text) && /John 3:18 KJV$/.test(s[1].text) && !/^18 /.test(s[1].text), s.map(x => x.text));
  ok('verse numbers always, or never', /^16 For/.test(S('john 3:16', null, { nums: 'on' })[0].text) && /^For/.test(S('john 3:16-17', null, { per: 'fill', max: 900, nums: 'off' })[0].text) && !/ 17 /.test(S('john 3:16-17', null, { per: 'fill', max: 900, nums: 'off' })[0].text));
  s = S('john 3:16-18', null, { ref: 'whole', at: 'above', tag: false }); ok('the whole passage\'s reference, over the words, without the Bible\'s name', s.length === 3 && s.every(x => x.text.split('\n')[0] === 'John 3:16-18'));
  ok('no reference at all', !/John/.test(S('john 3:16', null, { ref: 'none' })[0].text));
  s = S('esther 8:9'); ok('a long verse is split where the voice rests, not in the middle of a word', s.length === 2 && s.every(x => /Esther 8:9 KJV$/.test(x.text)) && KJV.books.EST[7][8] === s.map(x => x.text.split('\n')[0]).join(' ') && /[,;:.]$/.test(s[0].text.split('\n')[0]) && s[0].id !== s[1].id && s[1].label === '9 (2/2)');
  ok('a passage over two chapters', S('gen 1:31-2:2').map(x => x.c + ':' + x.v).join() === '1:31,2:1,2:2' && S('gen 1:31-2:2', null, { per: 'fill', max: 900 }).length === 2);
  ok('an end past the chapter stops at the chapter\'s end', S('john 3:35-99').length === 2 && S('rom 8:28ff').length === 12);
  ok('what isn\'t there is said plainly', X.bibWhy(KJV, X.bibParse('john 25').items[0]) === 'John has 21 chapters.' && X.bibWhy(KJV, X.bibParse('john 3:99').items[0]) === 'John 3 has 36 verses.' && /only the New Testament/.test(X.bibWhy({ short: 'X', books: { MAT: [['a']] } }, { b: 'GEN', c1: 1 })));
  let n = 0, bad = []; [KJV, RV].forEach(B => X.BIB_CODES.forEach(b => X.bibSlides(B, null, [{ b, c1: 1, v1: 0, c2: 200, v2: 0 }], {}).forEach(x => { n++; const r = P(x.text); if (!r || r.ref !== X.bibName(b, B.lang) + ' ' + x.c + ':' + x.v || r.translation !== B.short || r.body !== x.text.slice(0, x.text.lastIndexOf('\n')).trim()) bad.push(x.id); })));
  ok('every verse of both Bibles reads back as itself (' + n + ' slides)', n > 62000 && !bad.length, bad.slice(0, 4));
  const m = X.bibMake(KJV, RV, X.bibParse('john 3:16; romans 5:8').items); ok('a passage is a presentation, a group for each chapter', m.name === 'John 3:16; Romans 5:8 (KJV / RV1909)' && m.groups.map(g => g.name).join() === 'John 3,Romans 5' && new Set(m.groups.flatMap(g => g.slides.map(x => x.id))).size === 2, m.name);
  const F = (q, b) => X.bibFind(KJV, q, b), at = (h) => h && h.b + h.c + ':' + h.v;
  ok('the exact words come first', at(F('so loved the world').hits[0]) === 'JHN3:16' && F('so loved the world').exact === 1);
  ok('...every word in any order', at(F('world loved god son gave').hits[0]) === 'JHN3:16');
  ok('...and most of them, for a verse half remembered', (r => r.some && r.hits.some(h => at(h) === 'PSA23:1'))(F('lord is my shepherd i shall never want')));
  ok('a tiny word is found whole, a longer one by its start', F('so zzz').n === 0 && F('so').hits.every(h => /\bso\b/i.test(h.t)) && F('loveth').n < F('love').n);
  ok('only in some books', F('shepherd', ['JHN']).hits.every(h => h.b === 'JHN') && F('shepherd', ['JHN']).n > 3 && F('zzzz').n === 0);
  ok('accents don\'t matter', X.bibFind(RV, 'de tal manera amo dios').n === 1 && X.bibFind(RV, 'De tal manera am\u00f3 Dios').n === 1);
  const B1 = (lang, ...v) => ({ id: 'x', short: 'X', lang, books: { GEN: [v] } }), hit = (b, q) => X.bibFind(b, q).n;
  ok('Hindi vowels, Hebrew points, Arabic marks, Chinese without spaces', hit(B1('hi', '\u092a\u0930\u092e\u0947\u0936\u094d\u0935\u0930 \u0928\u0947'), '\u092a\u0930\u092e\u0947\u0936\u094d\u0935\u0930') === 1 && hit(B1('hi', '\u092a\u0930\u092e\u0947\u0936\u094d\u0935\u0930 \u0928\u0947'), '\u092a\u0930\u092e\u0936\u094d\u0935\u0930') === 0
    && hit(B1('hbo', '\u05d1\u05b0\u05bc\u05e8\u05b5\u05d0\u05e9\u05b4\u05c1\u05d9\u05ea'), '\u05d1\u05e8\u05d0\u05e9\u05d9\u05ea') === 1 && hit(B1('ar', '\u0671\u0644\u0644\u0651\u064e\u0647\u064f'), '\u0627\u0644\u0644\u0647') === 1 && hit(B1('zh', '\u795e\u7231\u4e16\u4eba\uff0c\u751a\u81f3\u5c06\u4ed6'), '\u795e\u7231\u4e16\u4eba\u751a\u81f3') === 1);
  ok('two translations that count their verses differently: said, and never side by side', RV.off && RV.off.JON2 === 1 && RV.off.JOB39 === 1 && RV.off.NUM30 === 1 && !RV.off.JHN3 && !RV.off.PSA23 && Object.keys(RV.off).length < 40 && !KJV.off
    && /number these verses differently, so only the KJV/.test(X.bibLone(KJV, RV, X.bibParse('jonah 2:1').items)) && X.bibLone(KJV, RV, X.bibParse('john 3').items) === '' && /RV1909$/.test(S('jonah 1:16', RV)[0].text) && !/RV1909/.test(S('jonah 1:17', RV)[0].text) && !/RV1909/.test(S('jonah 2:3', RV)[0].text));
  ok('a slide\'s reference line, first or last', (r => r.ref === 'John 3:16 KJV' && r.body === 'words' && !r.above)(X.bibRefLine('words\nJohn 3:16 KJV')) && X.bibRefLine('John 3:16\nwords').above && !X.bibRefLine('two\nlines') && !X.bibRefLine('John 3:16 KJV'));
  ok('the reader still reads what ProPresenter sends', P('For God so loved\nJohn 3:16 (NASB95)').translation === 'NASB95' && P('John 3:16 For God so loved').body === 'For God so loved' && P('Santiago 1:5 Y si alguno').ref === 'Santiago 1:5' && !P('Service at 6:30') && P('Genesis 1:1 In the beginning').ref === 'Genesis 1:1' && P('Exodo 3:14 Y respondi\u00f3').ref === '\u00c9xodo 3:14');
}

/* ---------- the page ---------- */
const have = new Set(['kjv', 'rv1909']), asked = [];
function boot(seed, o) {
  const posts = [];
  const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = (m) => errors.push('alert: ' + m);
      w.fetch = (u, q) => { u = String(u); let j = {}, st = 200; const how = (q && q.method) || 'GET', b = /\/bibles(?:\/([a-z0-9]+))?$/.exec(u);
        if (b) { asked.push(how + ' ' + (b[1] || ''));
          if (!b[1]) j = { ok: true, bibles: INDEX.map(x => Object.assign({}, x, { have: have.has(x.id) ? (/^(kjv|rv1909)$/.test(x.id) ? 'app' : 'here') : '' })) };
          else if (how === 'POST') { if (b[1] === 'asv') { st = 502; j = { ok: false, error: 'no internet connection' }; } else { have.add(b[1]); j = { ok: true }; } } else if (how === 'DELETE') { have.delete(b[1]); j = { ok: true }; }
          else if (!have.has(b[1])) { st = 404; j = { ok: false }; } else j = JSON.parse(JSON.stringify({ kjv: KJV, rv1909: RV, web: TINY }[b[1]])); }
        if (/\/show$/.test(u)) { if (how === 'POST') posts.push(JSON.parse(q.body)); else if (o && o.show) j = o.show; }
        return Promise.resolve({ ok: st === 200, status: st, json: () => Promise.resolve(j), text: () => Promise.resolve(JSON.stringify(j)) }); };
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
      w.console.error = (...a) => errors.push(a.join(' ').slice(0, 300));
      w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message)); w.addEventListener('unhandledrejection', (e) => errors.push('unhandled: ' + e.reason));
      Object.keys(seed).forEach(k => w.localStorage.setItem(k, typeof seed[k] === 'string' ? seed[k] : JSON.stringify(seed[k])));
    } });
  return { W: dom.window, D: dom.window.document, posts };
}
const DOC = () => ({ v: 1, folders: [{ id: 'f1', name: 'Readings', kind: 'library' }],
  pres: [{ id: 'pa', name: 'Song A', kind: 'song', groups: [{ id: 'ag', name: 'Verse 1', slides: ['one', 'two', 'three', 'four'].map((t, i) => ({ id: 'a' + (i + 1), text: 'verse ' + t })) }] },
    { id: 'pb', name: 'Song B', kind: 'song', groups: [{ id: 'bg', name: 'Verse 1', slides: [{ id: 'b1', text: 'second song' }] }] }],
  playlists: [{ id: 'l1', name: 'Sunday', items: [{ id: 'i1', kind: 'pres', ref: 'pa' }, { id: 'i2', kind: 'pres', ref: 'pb' }] }], themes: [{ id: 't1', name: 'Gold', color: '#ffcc00' }], props: [], msgs: [],
  screens: [{ id: 'main', show: { lower: true, slides: 'theme', media: true } }] });

(async () => {
  let { W, D, posts } = boot({ 'pplt.shows.v1': DOC(), 'pplt.view.v1': '"shows"', 'pplt.showsui.v1': { tab: 'playlists', list: 'l1', mid: 'l1' } }), T = W.ltShows, B = T.bible; await sleep(450);
  const $ = (id) => D.getElementById(id), all = (s, r) => [...(r || D).querySelectorAll(s)], click = (n, o) => n.dispatchEvent(new W.MouseEvent('click', Object.assign({ bubbles: true, detail: 1 }, o || {})));
  const key = (k, o, t) => { const e = new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o || {})); (t || D.activeElement || D.body).dispatchEvent(e); return e; };
  const tiles = () => all('#shGrid .sh-tile'), type = (v) => { const q = $('shBibQ'); q.focus(); q.value = v; q.dispatchEvent(new W.Event('input', { bubbles: true })); }, cur = () => B.cur(), title = () => (cur() || {}).name || '', vs = (n) => D.querySelector('#shBibVs [data-v="' + n + '"]');
  const live = () => (T.state() && T.state().slide || {}).text || '', ref = () => live().split('\n').pop();
  const upB = () => ($('shBibUpB') || {}).textContent;
  const enter = async (v) => { type(v); key('Enter', {}, $('shBibQ')); await until(() => B.state().ui.on && title() && B.state().done === $('shBibQ').value.trim()); };

  T.go('pa', 1, { list: 'l1', item: 'i1' }); await sleep(30);
  ok('a song from the playlist is up', live() === 'verse two' && !$('shBib').classList.contains('open') && !$('shBibBtn').classList.contains('on'));
  key('b', { ctrlKey: true }, D.body); await until(() => all('#shBibBody .bk button').length);
  ok('Ctrl+B opens the Bible, with the books to pick from and the box ready to type in', $('shBib').classList.contains('open') && $('shBibBtn').classList.contains('on') && all('#shBibBody .bk button').length === 66 && D.activeElement === $('shBibQ') && D.querySelector('.sh-mid').classList.contains('bibpick'));
  ok('opening it changes nothing on air', live() === 'verse two');
  ok('both of the app\'s Bibles are offered, and a second one under the first', all('#shBibA option').map(o => o.value).join() === 'kjv,rv1909,+' && all('#shBibB option').map(o => o.value).join() === ',rv1909,+');

  /* ---- typing ---- */
  type('jn 3 16-18'); await until(() => /John 3:16-18/.test(title()));
  ok('the slides are there as it is typed', tiles().length === 3 && title() === 'John 3:16-18 (KJV)' && !D.querySelector('.sh-mid').classList.contains('bibpick'));
  ok('...nothing has gone up, and the box keeps what was typed', live() === 'verse two' && $('shBibQ').value === 'jn 3 16-18' && D.activeElement === $('shBibQ'));
  ok('...the library hasn\'t changed either', T.doc().pres.length === 2 && T.doc().bibs.length === 1);
  key('Enter', {}, $('shBibQ')); await sleep(60);
  ok('Enter the first time only looks it up, and says what the next one does', live() === 'verse two' && /Enter again/.test($('shBibHint').textContent) && upB() === 'Put verses 16 to 18 on air', upB());
  key('Enter', {}, $('shBibQ')); await sleep(60);
  ok('Enter again puts the first verse up', ref() === 'John 3:16 KJV' && D.activeElement !== $('shBibQ') && posts[posts.length - 1].slide.kind === 'scripture');
  ok('...and it is marked as up', tiles()[0].classList.contains('live'));
  key('ArrowRight', {}, D.body); await sleep(30); ok('the arrow keys go on through the passage', ref() === 'John 3:17 KJV');
  key('ArrowRight', {}, D.body); key('ArrowRight', {}, D.body); await sleep(30); ok('...and stop at its end', ref() === 'John 3:18 KJV');
  const typed = key('j', {}, D.body); await sleep(20); ok('a letter pressed at a passage doesn\'t put anything up', ref() === 'John 3:18 KJV' && !typed.defaultPrevented);

  /* ---- more of the chapter while a verse is up ---- */
  const sent = posts.length; click(all('#shBibNav .all')[0]); await until(() => tiles().length === 36);
  ok('All opens the whole chapter', title() === 'John 3 (KJV)' && $('shBibQ').value === 'John 3');
  ok('...the verse that was up is still up, and marked there', ref() === 'John 3:18 KJV' && tiles()[17].classList.contains('live') && posts.length === sent);
  key('ArrowRight', {}, D.body); await sleep(30); ok('...and the arrow key goes on to the next verse', ref() === 'John 3:19 KJV' && tiles()[18].classList.contains('live'));
  click(vs(5)); await until(() => tiles().length === 1); ok('a verse number opens that verse', title() === 'John 3:5 (KJV)' && vs(5).classList.contains('on'));
  click(vs(8)); await until(() => tiles().length === 4); ok('...a later one next takes everything up to it', title() === 'John 3:5-8 (KJV)' && all('#shBibVs .on').length === 4);
  click(vs(20)); await until(() => tiles().length === 1); ok('...and the one after that starts again', title() === 'John 3:20 (KJV)');
  click(vs(30), { ctrlKey: true }); await until(() => tiles().length === 2); ok('Ctrl-click adds one', title() === 'John 3:20, 30 (KJV)', title());
  click(all('#shBibNav .all').pop()); await until(() => tiles().length === 3); ok('+ Next takes one more verse at the end', title() === 'John 3:20, 30-31 (KJV)', title());
  click(all('#shBibNav .sh-ib')[1]); await until(() => /John 4/.test(title())); ok('the next chapter', title() === 'John 4 (KJV)' && tiles().length === 54);
  await B.look('malachi 4'); click(all('#shBibNav .sh-ib')[1]); await until(() => /Matthew/.test(title())); ok('...and on into the next book', title() === 'Matthew 1 (KJV)');
  click(all('#shBibNav .sh-ib')[0]); await until(() => /Malachi/.test(title())); ok('...and back', title() === 'Malachi 4 (KJV)');

  /* ---- books and chapters ---- */
  click($('shBibBook')); await until(() => all('#shBibBody .bk button').length); ok('the book button shows the books, with what was up lately', /John 3:16-18|John 3 /.test(all('#shBibNav .rc button').map(b => b.textContent).join()));
  click(D.querySelector('#shBibBody [data-b="PSA"]')); await until(() => all('#shBibNav .ch button').length === 150); ok('a book shows its chapters', all('#shBibNav .ch button').length === 150);
  click(D.querySelector('#shBibNav [data-c="23"]')); await until(() => /Psalm 23/.test(title())); ok('a chapter shows its verses as slides', title() === 'Psalm 23 (KJV)' && tiles().length === 6);
  click($('shBibBook')); await until(() => D.querySelector('#shBibBody [data-b="JUD"]')); click(D.querySelector('#shBibBody [data-b="JUD"]')); await until(() => /Jude/.test(title())); ok('a book of one chapter opens at once', title() === 'Jude 1 (KJV)' && tiles().length >= 25);

  /* ---- finding words ---- */
  type('so loved the world'); await sleep(300); ok('words are not looked for until Enter', B.state().view === '' && /Press Enter to find/.test($('shBibHint').textContent));
  key('Enter', {}, $('shBibQ')); await until(() => all('#shBibBody .hit').length); ok('Enter finds the verse', all('#shBibBody .hit').length === 1 && /John 3:16/.test(D.querySelector('.hit b').textContent) && all('.hit mark').map(m => m.textContent).join(' ') === 'so loved the world', all('.hit mark').map(m => m.textContent).join(' '));
  click(D.querySelector('.hit')); await until(() => /John 3:16 /.test(title())); ok('...a click opens it', tiles().length === 1 && B.state().view === '');
  await B.look('shepherd'); const every = B.state().found.n; const wh = D.querySelector('.fh select'); wh.value = 'nt'; wh.onchange(); await until(() => B.state().found.n < every); ok('...in the New Testament only', B.state().found.n > 5 && B.state().found.n < every);
  D.querySelector('.fh select').value = ''; D.querySelector('.fh select').onchange(); await sleep(30);
  await B.look('zzqq'); ok('nothing found is said plainly', /Nothing in the KJV has/.test($('shBibBody').textContent));

  /* ---- what isn't there ---- */
  await B.look('john 3:16'); await B.look('john 3:99'); ok('a verse that isn\'t there', /John 3 has 36 verses/.test($('shBibHint').textContent) && $('shBibHint').classList.contains('bad'));
  await B.look('john 3:16 niv'); ok('a Bible that isn\'t set up is said to be, with the way to it, and the passage still opens', /NIV isn.t set up on this computer/.test($('shBibHint').textContent) && /Get more Bibles/.test($('shBibHint').textContent) && title() === 'John 3:16 (KJV)');
  await B.look('john 3:16 web'); ok('one that can be had says where', /WEB isn.t on this computer/.test($('shBibHint').textContent) && !!$('shBibHint').querySelector('button'));
  await B.look('john 3:16 rv1909'); ok('a Bible named after the reference is used', title() === 'Juan 3:16 (RV1909)' && $('shBibA').value === 'rv1909', title());
  $('shBibA').value = 'kjv'; $('shBibA').onchange(); await until(() => /KJV/.test(title())); ok('another translation, the same passage', title() === 'John 3:16 (KJV)' && $('shBibQ').value === 'John 3:16');
  $('shBibB').value = 'rv1909'; $('shBibB').onchange(); await until(() => /RV1909/.test(title())); ok('a second one under it', title() === 'John 3:16 (KJV / RV1909)' && /Porque de tal manera/.test(cur().groups[0].slides[0].text));
  $('shBibB').value = ''; $('shBibB').onchange(); await until(() => title() === 'John 3:16 (KJV)');
  B.set({ per: 'fill', max: 420 }); await sleep(60); await B.look('ps 23'); ok('as many verses as fit', tiles().length < 6 && /^1 The LORD.* 2 He/.test(cur().groups[0].slides[0].text)); B.set({ per: 'one', max: 260 }); await sleep(60);

  /* ---- kept in a playlist ---- */
  await B.look('rom 8:28'); const row = D.querySelector('#shGrid .sh-sh'), add = all('button', row).find(b => /Add to Sunday/.test(b.textContent));
  ok('the playlist listed on the left is where Add puts it', !!add && B.state().ui.on); click(add); await sleep(40);
  let doc = T.doc(), kept = doc.pres.find(p => /Romans 8:28/.test(p.name));
  ok('it is in the playlist and the library, and the Bible stays open', !!kept && kept.kind === 'scripture' && !/^bib:/.test(kept.id) && doc.playlists[0].items[2].ref === kept.id && B.state().ui.on);
  click(all('button', D.querySelector('#shGrid .sh-sh')).find(b => /Add to Sunday/.test(b.textContent))); await sleep(30); ok('added again it isn\'t kept twice', T.doc().pres.filter(p => /Romans/.test(p.name)).length === 1 && T.doc().playlists[0].items.length === 4);
  T.undo(); T.undo(); await sleep(30); ok('Undo takes it out again, and the passage is still open', T.doc().pres.length === 2 && T.doc().playlists[0].items.length === 2 && /Romans/.test(title()));
  B.save(); await sleep(20); ok('Save keeps it in the library only', T.doc().pres.length === 3 && T.doc().playlists[0].items.length === 2);

  /* ---- editing and undoing a passage ---- */
  T.go(cur().id, 0); await sleep(30); click(D.querySelector('#shInsp [data-tab="slide"]')); await sleep(20);
  const ta = $('shText'); ta.value = 'AND WE KNOW\nRomans 8:28 KJV'; ta.dispatchEvent(new W.Event('input', { bubbles: true })); await sleep(400);
  ok('its words can be changed while it is up', /^AND WE KNOW/.test(live())); T.undo(); await sleep(60); ok('...and Undo puts them back, on air too', /^And we know/.test(live()) && T.doc().pres.length === 3, live());

  /* ---- closing it ---- */
  ok('a song was up before the verse: that place is remembered', B.state().from && B.state().from.pres === 'pa' && B.state().from.idx === 1, B.state().from);
  click($('shBibBtn')); await sleep(60);
  ok('closed, the playlist is back where it was', !$('shBib').classList.contains('open') && T.ui().mid === 'l1' && T.ui().pres === 'pa' && !D.querySelector('.sh-mid').classList.contains('bibpick') && /Romans 8:28/.test(live()));
  ok('...what comes next is the song\'s next verse', T.next() && T.next().slide === 'a3', T.next()); key('ArrowLeft', {}, D.body); await sleep(30); ok('...and Back is the verse the reading came after', live() === 'verse two', live());
  key('ArrowRight', {}, D.body); await sleep(30); ok('...then on as usual', live() === 'verse three' && !B.state().from);
  { const lit = () => ['shShowBtn', 'shBibBtn'].map(id => +$(id).classList.contains('on')).join(''), was = live(), at = JSON.stringify([T.ui().mid, T.ui().pres, T.ui().sel]), say = () => [lit(), live(), JSON.stringify([T.ui().mid, T.ui().pres, T.ui().sel])];
    ok('Show is at the top beside the Bible, and lit while the slides are open', lit() === '10' && $('shShowBtn').textContent === 'Show' && $('shShowBtn').getAttribute('aria-pressed') === 'true', lit()); click($('shBibBtn')); await sleep(60);
    ok('...in the Bible the light is on Bible', lit() === '01' && $('shBib').classList.contains('open') && $('shBibBtn').getAttribute('aria-pressed') === 'true', lit()); click($('shShowBtn')); await sleep(60);
    ok('Show goes back to what was open, and what is up stays up', lit() === '10' && !$('shBib').classList.contains('open') && live() === was && JSON.stringify([T.ui().mid, T.ui().pres, T.ui().sel]) === at, say()); click($('shShowBtn')); await sleep(40);
    ok('...pressed again it changes nothing', lit() === '10' && live() === was && JSON.stringify([T.ui().mid, T.ui().pres, T.ui().sel]) === at, say()); key('b', { ctrlKey: true }); await sleep(60); const k = lit(); key('Escape', {}, D.body); await sleep(60);
    ok('Ctrl+B and Esc move the light too', k === '01' && lit() === '10', [k, lit()]); }
  B.toggle(true); await sleep(80); ok('opened again it shows the last passage', /Romans 8:28/.test(title())); T.go(cur().id, 0); await sleep(20);
  click(D.querySelector('#shTree .sh-row[data-list="l1"]') || all('#shTree .sh-row').find(r => /Sunday/.test(r.textContent))); await sleep(60);
  ok('opening a playlist closes the Bible, the verse stays up', !B.state().ui.on && T.ui().mid === 'l1' && /Romans/.test(live())); ok('...and next is still where the song had got to', T.next() && T.next().slide === 'a4', T.next());
  T.open('pb'); await sleep(20); ok('a presentation opened by hand is next instead', T.next() && T.next().slide === 'b1', T.next());

  /* ---- Preview ---- */
  key('b', { metaKey: true }, D.body); await sleep(60); W.eval('0'); clicks(W, true); await sleep(20);
  await enter('psalm 1:1'); const before = live(); key('Enter', {}, $('shBibQ')); await sleep(60);
  ok('with Click: Preview it waits there', live() === before && T.live().pend && /Psalm 1:1/.test($('shGrid').textContent) && upB() === 'Put verse 1 on Preview', upB()); T.take(); await sleep(60); ok('...until Take', /Psalm 1:1 KJV$/.test(live()));
  const air = all('#shRun button').find(b => /air|Live/i.test(b.textContent)); if (air) click(air); await sleep(20);

  /* ---- full screen ---- */
  const L = (sl, th) => W.eval('(s,t)=>showLayersFor({slide:s,themes:{x:t}},normScreen({id:"main",show:{slides:"theme"}}),"shows",{})')(sl, th), v1 = { text: 'Short.\nJohn 11:35 KJV', kind: 'scripture', theme: 'x' }, v2 = { text: 'A much longer verse than the other one was.\nJohn 3:16 KJV', kind: 'scripture', theme: 'x' };
  const one = L(v1, { size: 80 }), two = L(v2, { size: 80 }), get = (l, k) => l.find(d => d.id === 'sh:' + k);
  ok('full screen: the reference is a layer of its own, smaller', get(one, 'text').content.text === 'Short.' && get(one, 'ref').content.text === 'John 11:35 KJV' && get(one, 'ref').style.text.size === 48);
  ok('...in the same place for every verse, and never on the words', JSON.stringify(get(one, 'ref').layout) === JSON.stringify(get(two, 'ref').layout) && get(one, 'text').layout.y + get(one, 'text').layout.h <= get(one, 'ref').layout.y + 110);
  ok('...at the top when it is over the words', get(L({ text: 'John 3:16\nWords.', kind: 'scripture', theme: 'x' }, {}), 'ref').layout.y < 200);
  ok('a song with a reference in it is left as it is', !get(L({ text: 'Words\nJohn 3:16', theme: 'x' }, {}), 'ref') && !get(L(v1, { plate: true }), 'ref'));
  ok('the tiles are drawn the same way', !!D.querySelector('#shGrid .sh-tile .sh-tr') && /Psalm 1:1 KJV/.test(D.querySelector('#shGrid .sh-tr').textContent));

  /* ---- more Bibles ---- */
  B.more(); await until(() => all('.sh-dlg .br').length > 40); ok('the list has them all, with who to thank', all('.sh-dlg .br[data-id]').length === INDEX.length && all('.sh-dlg .br small').every(s => s.textContent.length > 5));
  ok('...and the ones that need a key are above them', all('.sh-dlg .br[data-site]').map(b => b.dataset.site).join() === 'esv,api' && /over the internet/.test(all('.sh-dlg h4')[0].textContent)); const br = (id) => D.querySelector('.sh-dlg .br[data-id="' + id + '"] button');
  ok('the app\'s own can\'t be removed', br('kjv').disabled && br('kjv').textContent === 'In the app'); click(br('web')); await until(() => br('web').textContent === 'Remove');
  ok('Get brings one down, and it can be used', asked.includes('POST web') && all('#shBibA option').some(o => o.value === 'web')); click(br('asv')); await until(() => /Couldn/.test(D.querySelector('.sh-dlg .hint').textContent)); ok('one that didn\'t come says why', /no internet connection/.test(D.querySelector('.sh-dlg .hint').textContent) && br('asv').textContent === 'Get');
  key('Escape', {}, D.body); await sleep(20); await B.look('john 3:16 web'); ok('...the passage in it', title() === 'John 3:16 (WEB)');
  B.more(); await until(() => br('web')); click(br('web')); await until(() => br('web').textContent === 'Get'); await until(() => /KJV/.test(title())); ok('Remove takes it off, and the passage is back in the KJV', asked.includes('DELETE web') && $('shBibA').value === 'kjv' && title() === 'John 3:16 (KJV)', title()); key('Escape', {}, D.body);

  /* ---- a restart ---- */
  await enter('john 3:16-18'); key('Enter', {}, $('shBibQ')); await sleep(60); key('ArrowRight', {}, D.body); await sleep(500);
  const store = {}; for (let i = 0; i < W.localStorage.length; i++) { const k = W.localStorage.key(i); store[k] = W.localStorage.getItem(k); } const last = posts[posts.length - 1];
  const b2 = boot(store, { show: last }); await sleep(600); const T2 = b2.W.ltShows;
  ok('after a restart the passage is open and its verse still up', b2.D.getElementById('shBib').classList.contains('open') && T2.bible.cur() && /John 3:16-18/.test(T2.bible.cur().name) && b2.D.querySelectorAll('#shGrid .sh-tile')[1].classList.contains('live') && b2.D.getElementById('shBibQ').value === 'John 3:16-18'); ok('...with its chapter and verses to pick from', await until(() => b2.D.querySelectorAll('#shBibVs [data-v]').length === 36) && b2.D.getElementById('shBibBook').textContent === 'John' && b2.D.querySelectorAll('#shBibVs .on').length === 3);
  ok('...and what comes next is named like a verse', (b2.D.querySelector('#shNext .nh') || {}).textContent === 'Next: John 3:18', (b2.D.querySelector('#shNext .nh') || {}).textContent);
  T2.step(1); await sleep(30); ok('...and the arrow key goes on', /John 3:18 KJV$/.test(T2.state().slide.text));
  ok('looked-up passages are never sent to the cloud', !('bibs' in W.eval('(d)=>showsForCloud(d)')(T.doc())) && T.doc().bibs.length > 0 && T.doc().bibs.length <= 16); const n0 = T.doc().bibs.length; T.set(DOC()); await sleep(30); ok('...and a sync leaves them alone', T.doc().bibs.length === n0);

  /* ==== what a review of this stage found: one check for each ==== */
  const page = async (seed, o) => { const b = boot(Object.assign({ 'pplt.shows.v1': DOC(), 'pplt.view.v1': '"shows"', 'pplt.showsui.v1': { tab: 'playlists', list: 'l1', mid: 'l1' } }, seed || {}), o); await sleep(450); const w = b.W, d = b.D, t = w.ltShows, q = () => d.getElementById('shBibQ');
    const c = { W: w, D: d, T: t, B: t.bible, posts: b.posts, all: (s) => [...d.querySelectorAll(s)], q, live: () => ((t.state() || {}).slide || {}).text || '', ref: () => (((t.state() || {}).slide || {}).text || '').split('\n').pop(), title: () => (t.bible.cur() || {}).name || '', hint: () => d.getElementById('shBibHint').textContent,
      key: (k, x, n) => { const e = new w.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, x || {})); (n || d.body).dispatchEvent(e); return e; }, click: (n) => n.dispatchEvent(new w.MouseEvent('click', { bubbles: true, detail: 1 })),
      type: (v) => { q().focus(); q().value = v; q().dispatchEvent(new w.Event('input', { bubbles: true })); } };
    c.enter = async (v) => { c.type(v); c.key('Enter', {}, q()); await until(() => c.B.state().done === q().value.trim()); await sleep(20); }; c.up = async (v) => { await c.enter(v); c.key('Enter', {}, q()); await sleep(30); };
    c.right = async () => { c.key('ArrowRight'); await sleep(30); }; c.left = async () => { c.key('ArrowLeft'); await sleep(30); }; c.store = () => { const s = {}; for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); s[k] = w.localStorage.getItem(k); } return s; }; return c; };
  const inPreview = (c) => clicks(c.W, true);

  { // a reading goes on from where it is, whatever is changed about it
    for (const [what, how] of [['verse numbers', { nums: 'on' }], ['the theme', { theme: 't1' }], ['the reference', { ref: 'whole' }], ['a second translation', { b: 'rv1909' }], ['another translation', { a: 'rv1909' }]]) { const c = await page(); c.B.toggle(true); await c.up('john 3:16-20'); await c.right(); await c.right(); c.B.set(how); await sleep(120);
      const was = c.ref(), next = c.B.cur().groups[0].slides[3].text; await c.right(); ok('changing ' + what + ' in the middle of a reading: the next verse is still the next one', /3:18/.test(was) && c.live() === next, c.live()); if (how.nums) { await c.left(); ok('...and back is the one before it', c.live() === c.B.cur().groups[0].slides[2].text, c.live()); } }
    const c = await page(); c.B.toggle(true); c.B.set({ per: 'fill' }); await sleep(60); await c.up('john 3:16-18'); const last = +/(\d+) KJV$/.exec(c.ref())[1]; c.click(c.all('#shBibNav .all')[0]); await until(() => /John 3 \(/.test(c.title())); await c.right();
    ok('several verses to a slide, then the whole chapter: it goes on after them', new RegExp('(^|[:-])' + (last + 1) + '\\b').test(c.ref().split(' ')[1]) || +/-(\d+) KJV$/.exec(c.ref())[1] > last, last + ' then ' + c.ref());
    c.B.set({ per: 'one' }); await sleep(60); await c.up('john 3:16'); c.key('F2'); await sleep(20); c.click(c.all('#shBibNav .all').pop()); await until(() => /16-17/.test(c.title())); await c.right(); ok('cleared, one more verse taken: it goes on to that one', c.ref() === 'John 3:17 KJV', c.ref()); }
  { // Enter, Enter is always the first verse asked for
    const c = await page(); c.B.toggle(true); await c.up('john 3:16-18'); await c.right(); await c.right(); await c.up('john 3:16-18'); ok('the same passage asked for again starts at its first verse', c.ref() === 'John 3:16 KJV', c.ref());
    await c.up('john 3:18'); await c.up('john 3:14-20'); ok('...and so does one with the verse that is up in it', c.ref() === 'John 3:14 KJV', c.ref());
    c.type('john 3:20'); c.key('Enter', {}, c.q()); await sleep(200); c.key('Enter', { repeat: true }, c.q()); await sleep(30); ok('Enter held down is one press', c.ref() === 'John 3:14 KJV', c.ref());
    inPreview(c); await sleep(20); await c.enter('john 3:21'); ok('with Click: Preview the button and the hint say so', /on Preview$/.test(c.D.getElementById('shBibUpB').textContent) && /Preview/.test(c.hint())); c.click(c.all('#shRun button').find(b => /air|Live/i.test(b.textContent))); await sleep(20); ok('...and change back with it', /on air$/.test(c.D.getElementById('shBibUpB').textContent) && !/Press Enter again/.test(c.hint())); }
  { // two translations: only where the verses are the same ones
    const c = await page(); c.B.toggle(true); c.B.set({ b: 'rv1909' }); await sleep(60); await c.B.look('jonah 2:1-3'); const sl = () => c.B.cur().groups[0].slides;
    ok('Jonah 2 is numbered differently in Spanish: it isn\'t put beside the wrong verse', sl().length === 3 && sl().every(s => / KJV$/.test(s.text) && !/Jehov/.test(s.text)) && /number these verses differently/.test(c.hint()) && c.title() === 'Jonah 2:1-3 (KJV)', c.title() + ' | ' + sl()[0].text + ' | ' + c.hint());
    await c.B.look('psalm 23'); ok('Psalm 23 is, all of it', sl().length === 6 && sl().every(s => / KJV \/ RV1909$/.test(s.text)) && !/differently/.test(c.hint()), sl()[0].text); }
  { // a passage that was changed isn't what the Bible says
    const c = await page(); c.B.toggle(true); await c.up('john 3:16-18'); const n = c.T.doc().bibs.length; await c.B.look('psalm 1'); await c.B.look('john 3:16-18'); ok('looked up again it is the same one', c.T.doc().bibs.length === n + 1);
    c.click(c.all('#shGrid .sh-tile')[1]); await sleep(20); c.click(c.D.querySelector('#shInsp [data-tab="slide"]')); await sleep(20); const t = c.D.getElementById('shText'); t.value = 'typed by mistake'; t.dispatchEvent(new c.W.Event('input', { bubbles: true })); await sleep(450);
    ok('...a change to it shows', c.live() === 'typed by mistake'); await c.B.look('psalm 1'); await c.B.look('john 3:16-18'); ok('...and looked up again it is the Bible\'s words', /^For God sent not/.test(c.B.cur().groups[0].slides[1].text), c.B.cur().groups[0].slides[1].text);
    c.B.save(); await sleep(20); const lib = c.T.doc().pres.length; c.B.save(); await sleep(20); ok('saved twice it is kept once', c.T.doc().pres.length === lib); c.all('#shGrid .sh-tile')[1].dispatchEvent(new c.W.MouseEvent('contextmenu', { bubbles: true, clientX: 5, clientY: 5 })); await sleep(20);
    const sk = c.all('body *').find(x => x.textContent.trim() === 'Skip this slide' && !x.children.length); (sk.closest('button') || sk).click(); await sleep(30); c.B.save(); await sleep(20); ok('...but with a slide skipped it is another one', c.T.doc().pres.length === lib + 1); }
  { // the playlist goes on from where it was
    const m = { src: '/bin/abc.mp4', type: 'video', name: 'Bumper', fg: true }, doc = DOC(); doc.playlists[0].items.splice(1, 0, { id: 'c1', kind: 'media', name: 'Bumper', media: m }); let c = await page({ 'pplt.shows.v1': doc }); c.T.go('pa', 3, { list: 'l1', item: 'i1' }); await c.right(); c.B.toggle(true); await c.up('john 3:16'); c.B.toggle(false); await sleep(40);
    ok('a video, a verse, the Bible closed: next is what comes after the video', c.T.next() && c.T.next().slide === 'b1', c.T.next());
    c = await page(); c.B.toggle(true); await c.up('john 3:16'); c.B.toggle(false); await sleep(40); await c.right(); ok('a verse before anything else: then the playlist from its top', c.live() === 'verse one', c.live());
    c = await page(); c.T.go('pa', 1, { list: 'l1', item: 'i1' }); c.B.toggle(true); await c.up('john 3:16'); await sleep(500); c = await page(c.store(), { show: c.posts[c.posts.length - 1] }); c.B.toggle(false); await sleep(40); await c.right(); ok('...and after a restart in the middle too', c.live() === 'verse three', c.live());
    c = await page(); c.T.go('pa', 1, { list: 'l1', item: 'i1' }); c.B.toggle(true); inPreview(c); await sleep(20); await c.up('john 3:16'); c.B.toggle(false); await sleep(40); ok('a verse left waiting on Preview doesn\'t lose the place', c.T.next() && c.T.next().slide === 'a3', c.T.next()); }
  { // the passage from last time is only there to look at
    const c = await page({ 'pplt.showsui.v1': { tab: 'library', list: '', mid: '', pres: 'pa' } }); c.B.toggle(true); await c.B.look('john 3:16'); c.B.toggle(false); await sleep(30); c.T.open('pa'); c.T.go('pa', 1); c.B.toggle(true); await sleep(60);
    ok('opening the Bible over a song: the arrow keys stay with the song', /John 3:16/.test(c.title()) && c.T.next().slide === 'a3', c.T.next()); await c.B.look('john 3:17'); await c.B.look('shepherd'); ok('...and so they do with a list of what was found over the passage', c.B.state().view === 'find' && c.T.next().slide === 'a3', c.T.next());
    const wh = c.D.querySelector('.fh select'); wh.value = 'nt'; wh.onchange(); await sleep(60); await c.B.look('green pastures'); const box = c.D.getElementById('shBibBody'); ok('nothing found says where it looked', /New Testament/.test(box.textContent) && !!c.D.getElementById('shBibAll')); c.click(c.D.getElementById('shBibAll')); await until(() => c.all('#shBibBody .hit').length); ok('...and looks in the whole Bible with one click', /Psalm 23:2/.test(box.textContent)); }
  { // a Bible taken off this computer, in what was looked up lately
    const c = await page({}, {}); have.add('web'); c.B.toggle(true); await sleep(60); await c.B.look('john 3:16 kjv'); const long = 'romans 3:23, 6:23, 5:8; ephesians 2:8-9; john 14:6; acts 4:12; 1 timothy 2:5; 2 corinthians 5:17; 1 corinthians 15:3-4; 2 thessalonians 1:8-9; 1 thessalonians 4:16-17; philippians 2:9-11; colossians 1:15-17; hebrews 9:27; 1 peter 3:18; 1 john 1:9; titus 3:5; isaiah 53:5-6; jeremiah 29:11; matthew 11:28-30; revelation 3:20';
    await c.B.look(long); const n = c.T.doc().bibs.find(p => p.id === c.B.cur().id).groups.reduce((a, g) => a + g.slides.length, 0); c.B.set({ a: 'rv1909' }); await sleep(120); ok('a long list of references is kept whole in another translation', n > 25 && c.B.cur().groups.reduce((a, g) => a + g.slides.length, 0) === n && /Apocalipsis 3:20/.test(c.B.cur().groups.pop().slides.pop().text), n); }
  ok('a short band keeps the reference with the words', !L(v1, { area: 'lower', lh: 2.4 }).find(d => d.id === 'sh:ref') || get(L(v1, { area: 'lower', lh: 2.4 }), 'text').layout.h >= 288);

  await sleep(300); ok('no errors on the page', !errors.length, errors.slice(0, 4).join(' | '));
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL** crashed: ' + e.stack); process.exit(1); });
