// WORDS THAT GO UP FAST: a verse, a countdown and a name typed in a hurry.
//
// Checked here:
//   - "john 3;17" (the colon without Shift) is John 3:17, and every other ; means what it did;
//   - "jhon 3:17": which reference it was most likely meant to be is asked, in the Bible window and in the playlist's
//     box, never gone by unasked, and not when two fit;
//   - the verses that were found, from the keys: Down, Up, Enter opens it, the next Enter puts it up;
//   - a Bible typed with a verse: said under the box, with a way back to the one before;
//   - a timer to a time of day says how far off that is, or that it has passed, there and as it is shown; midnight tonight;
//   - a message that comes down as its countdown ends: only where one stops at zero, and no saved message does by itself;
//   - a new name on air (or on Preview) in the same press, and its slide in the middle of the list;
//   - how a slide's words come in, in the Slide tab.
// LT_HTML: another lt.html to hold this against.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), { JSDOM } = require('jsdom'), ROOT = path.join(__dirname, '..');
const src = fs.readFileSync(process.env.LT_HTML || path.join(ROOT, 'lt.html'), 'utf8'), MARK = '  let presets=loadPresets();', html = src.replace(MARK, () => '  window.__ev=(c)=>eval(c);\n' + MARK);
let pass = 0, fail = 0; const errors = [], J = JSON.stringify, ok = (n, c, x) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || x === undefined ? '' : '   -> ' + (typeof x === 'string' ? x : J(x) || '').slice(0, 500))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), until = async (f, ms) => { for (let t = 0; t < (ms || 3000); t += 20) { let v = false; try { v = f(); } catch (e) {} if (v) return v; await sleep(20); } return false; };
const pack = (id) => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'looks', 'bibles', id + '.json.gz')))), BOOKS = { kjv: pack('kjv'), rv1909: pack('rv1909') }, INDEX = JSON.parse(fs.readFileSync(path.join(ROOT, 'looks', 'bibles', 'index.json'), 'utf8')).bibles;
const part = async (n, f) => { try { await f(); } catch (e) { ok(n + ' ran', false, String(e && e.stack || e).slice(0, 400)); } };
setTimeout(() => { ok('in time', false); process.exit(1); }, 110000).unref();

// the page, its clock standing at a time of day (at), and moved on with p.on(seconds)
const open = async (doc, ui, at) => { const T0 = (at || new Date(2026, 11, 31, 16, 14, 40)).getTime(); let off = 0; const seen = [];
  const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
    const Real = w.Date, r0 = Real.now(), now = () => T0 + off + Real.now() - r0; w.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(now()); } static now() { return now(); } };
    Object.entries({ 'pplt.shows.v1': doc, 'pplt.view.v1': '"shows"', 'pplt.showsui.v1': ui || {} }).forEach(([k, v]) => w.localStorage.setItem(k, typeof v === 'string' ? v : J(v)));
    w.LT_PP_HOME = null; w.LT_SIGNIN = false; w.ResizeObserver = class { observe() {} disconnect() {} }; w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} }; w.requestAnimationFrame = (c) => setTimeout(c, 0);
    w.fetch = async (u) => { const b = /\/bibles(?:\/([a-z0-9]+))?$/.exec(String(u)); let j = { ok: true }, st = 200; if (b && !b[1]) j = { ok: true, bibles: INDEX.map(x => Object.assign({}, x, { have: BOOKS[x.id] ? 'app' : '' })) }; else if (b) { if (BOOKS[b[1]]) j = JSON.parse(J(BOOKS[b[1]])); else { st = 404; j = { ok: false }; } }
      return { ok: st === 200, status: st, headers: { get: () => 'application/json' }, json: async () => j, text: async () => J(j) }; };
    w.Element.prototype.animate = () => ({ cancel() {}, finished: Promise.resolve() }); w.Element.prototype.scrollIntoView = function (o) { seen.push([this, o && o.block]); }; w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
    w.console.error = (...a) => { const m = a.join(' ').slice(0, 300); if (!/getContext/.test(m)) errors.push(m); }; w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message)); w.addEventListener('unhandledrejection', (e) => errors.push('unhandled: ' + e.reason)); } });
  const W = dom.window, D = W.document; if (!await until(() => W.ltShows && W.__ev, 20000)) throw new Error('the page didn’t start: ' + errors.join(' / ')); await sleep(300);
  const $ = (id) => D.getElementById(id), all = (s, r) => [...(r || D).querySelectorAll(s)], click = (n) => { if (!n) throw new Error('nothing to click'); n.dispatchEvent(new W.MouseEvent('mousedown', { bubbles: true, cancelable: true })); n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })); };
  return { W, D, T: W.ltShows, ev: (c) => W.__ev(c), $, all, click, seen, on: (s) => { off += s * 1000; }, key: (k, n, o) => { const e = new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o)); (n || D.activeElement || D.body).dispatchEvent(e); return e; },
    type: (n, v) => { n.focus(); n.value = v; n.dispatchEvent(new W.Event('input', { bubbles: true })); }, put: (n, v) => { n.value = v; n.dispatchEvent(new W.Event('change', { bubbles: true })); }, btn: (t, r) => all('button', r).find(b => b.textContent.trim() === t),
    live: () => ((W.ltShows.state() || {}).slide || {}).text || '', toast: () => ($('shToast') || { textContent: '' }).textContent, shut: () => W.close() }; };

const song = (id, name, n) => ({ id, name, kind: 'song', groups: [{ id: id + 'g', name: 'Verse 1', slides: Array.from({ length: n || 2 }, (_, i) => ({ id: id + (i + 1), text: name + ' ' + (i + 1) })) }] });
const DOC = (o) => Object.assign({ v: 1, folders: [], pres: [song('pa', 'Song A')], playlists: [{ id: 'l1', name: 'Sunday', items: [{ id: 'i1', kind: 'pres', ref: 'pa' }] }], themes: [], props: [], msgs: [], timers: [], macros: [], screens: [{ id: 'main', show: { lower: true, slides: 'theme', media: true, msgs: true } }] }, o);

(async () => {
  if (src.split(MARK).length !== 2) throw new Error('the place for the test’s own line moved');
  const UI = { tab: 'playlists', list: 'l1', mid: 'l1' };

  await part('The Bible', async () => {
    const p = await open(DOC(), UI), { ev, T, $, D, all, click, key, type } = p, B = T.bible, tags = INDEX.map(b => b.short);
    const read = (q) => ev(`(r=>r?(r.items.length?bibTitle(r.items):"book "+r.book)+(r.tag?" "+r.tag:""):"")(bibParse(${J(q)},${J(tags)}))`), many = (q) => ev(`(m=>m.list.map(g=>bibTitle(g.items)).concat(m.bad.map(x=>"? "+x)).join(" + "))(bibMany(${J(q)},${J(tags)}))`);

    /* ---- F4: the colon without Shift ---- */
    const says = { 'john 3;17': 'John 3:17', 'john 3;17-18': 'John 3:17-18', 'jn 3;16,18': 'John 3:16, 18', 'ps 23;1': 'Psalm 23:1', 'hosea 6;6': 'Hosea 6:6', '1 john 4;8': '1 John 4:8', 'juan 3;16 rv1909': 'John 3:16 RV1909', 'jude 1;3': 'Jude 1:3', 'john 3;16; romans 5;8': 'John 3:16; Romans 5:8' };
    const off = (f, m) => Object.keys(m).filter(q => f(q) !== m[q]).map(q => q + ' => ' + f(q)); ok('john 3;17 is John 3:17 in the Bible window', !off(read, says).length, off(read, says));
    const two = { 'john 3;17': 'John 3:17', 'john 3;17-18': 'John 3:17-18', 'ps 23;1': 'Psalm 23:1', 'john 3;16;romans 5;8': 'John 3:16 + Romans 5:8', 'john 3;16; 4:2': 'John 3:16 + John 4:2' }; ok('...and in the playlist’s box', !off(many, two).length, off(many, two));
    const was = { 'john 3; 17': 'John 3, 17', 'john 3:16;4:2': 'John 3:16, 4:2', 'john 3;4:2': 'John 3; John 4:2', 'jude 3;5': 'Jude 1:3; Jude 5', 'john 3:16; romans 5:8': 'John 3:16; Romans 5:8' }, was2 = { 'john 3; 17': 'John 3 + John 17', 'john 3:16;4:2': 'John 3:16 + John 4:2', 'john 3;4;5': 'John 3 + John 4 + John 5' };
    ok('Any other ; means what it did', !off(read, was).length && !off(many, was2).length, off(read, was).concat(off(many, was2)));

    key('b', p.D.body, { ctrlKey: true }); await until(() => all('#shBibBody .bk button').length); const q = () => $('shBibQ'), hint = () => $('shBibHint').hidden ? '' : $('shBibHint').textContent, title = () => (B.cur() || {}).name || '';
    type(q(), 'john 3;17'); key('Enter', q()); ok('Typed there it opens', await until(() => title() === 'John 3:17 (KJV)'), title());

    /* ---- I2: a verse that was found, from the keys ---- */
    const find = async (v) => { type(q(), v); key('Enter', q()); await until(() => B.state().view === 'find' && (B.state().found || {}).hits != null && all('#shBibBody .fh').length); await sleep(40); }, on = () => all('#shBibBody .hr').findIndex(n => n.classList.contains('on'));
    await find('good shepherd'); ok('What was found says how to choose one', all('#shBibBody .hr').length > 1 && /↑ ↓ to choose, Enter to open it/.test(hint()) && on() === -1, hint());
    p.seen.length = 0; const e1 = key('ArrowDown', q()); ok('Down goes to the first verse, and the box keeps the keys', on() === 0 && e1.defaultPrevented && D.activeElement === q() && p.seen.some(x => x[0] === all('#shBibBody .hr')[0]), on());
    key('ArrowDown', q()); ok('...and on to the next', on() === 1); key('ArrowUp', q()); key('ArrowUp', q()); ok('Up from the first one goes back to the box', on() === -1 && D.activeElement === q()); ok('Nothing is on air, or opened, by looking', !p.live() && B.state().view === 'find');
    key('ArrowDown', q()); key('ArrowDown', q()); const want = (all('#shBibBody .hr.on b')[0] || {}).textContent || '?'; key('Enter', q()); await until(() => title().indexOf(want) === 0); ok('Enter opens the marked verse', title().indexOf(want) === 0 && q().value === want, title() + ' / ' + want); ok('...and puts nothing on air', !p.live());
    await sleep(40); ok('...it says what Enter does next', /Press Enter again to put it up/.test(hint()), hint()); key('Enter', q()); await sleep(60); ok('The next Enter puts it up', p.live().indexOf(want) > 0, p.live());
    await find('good shepherd'); key('ArrowDown', q()); type(q(), 'good shepherds'); ok('Typing on takes the mark away', on() === -1);

    /* ---- I3: did you mean ---- */
    await find('jhon 3:17'); ok('“jhon 3:17” is asked about', /Did you mean John 3:17\?/.test(hint()), hint()); ok('...and not opened', B.state().view === 'find'); key('Enter', q()); ok('Enter takes it', await until(() => title() === 'John 3:17 (KJV)' && q().value === 'John 3:17'), title()); ok('...without putting it up', p.live().indexOf('John 3:17') < 0);
    await find('pslam 23'); const b = p.btn('Open Psalm 23', $('shBibHint')); ok('...a click takes it too', !!b); if (b) click(b); ok('...', await until(() => title() === 'Psalm 23 (KJV)'), title());
    const near = (x) => ev(`typeof bibNear==="function"?bibNear(${J(x)},${J(tags)},Object.assign({},${J({ lang: 'en' })},{books:window.__k})):"none"`); p.W.__k = BOOKS.kjv.books;
    const N = { 'jhon 3:17': 'John 3:17', 'pslam 23': 'Psalm 23', 'roamns 8:28': 'Romans 8:28', 'revelaton 21:4': 'Revelation 21:4', '1 corinthans 13:4-8': '1 Corinthians 13:4-8', 'jonh 3:16': 'John 3:16', 'genisis 1:1 rv1909': 'Genesis 1:1 RV1909' }; ok('One or two letters off, two that changed places too', !off(near, N).length, off(near, N));
    const no = ['hello there', 'love 3:16', 'table 5', 'xyzzy 1:1', 'jhon 3:99', 'john 3:17', 'grace 23', '12:30', 'jhon']; ok('No guess for words, a verse that isn’t there, or what reads as it is', no.every(x => near(x) === ''), no.map(x => x + ' => ' + near(x)));

    /* ---- F5: the Bible that was typed ---- */
    const line = () => { const n = $('shBibWas'); return !n || n.hidden ? '' : n.textContent; }; ok('Nothing said while it is the one that was picked', line() === '');
    type(q(), 'romans 8:28 rv1909'); key('Enter', q()); await until(() => /RV1909/.test(title())); await sleep(40); ok('A Bible typed with a verse is the one from then on, as it was', B.state().ui.a === 'rv1909' && $('shBibA').value === 'rv1909'); ok('...and that is said, with the way back', line() === 'Now in RV1909.Back to KJV', line());
    type(q(), 'john 3:16'); key('Enter', q()); await until(() => /John 3:16|Juan 3:16/.test(title())); ok('...for the next verse too', line() === 'Now in RV1909.Back to KJV' && /RV1909/.test(title()), title()); const air = p.live();
    click($('shBibWasB') || p.btn('Back to KJV')); ok('The click goes back, this passage too', await until(() => title() === 'John 3:16 (KJV)' && $('shBibA').value === 'kjv'), title()); ok('...the line is gone, and nothing on air changed', line() === '' && p.live() === air);
    type(q(), 'romans 8:28 rv1909'); key('Enter', q()); await until(() => /RV1909/.test(title())); p.put($('shBibA'), 'kjv'); await sleep(60); p.put($('shBibA'), 'rv1909'); await until(() => /RV1909/.test(title())); await sleep(40); ok('One picked from the list is not gone back from', line() === '', line());
    B.toggle(false); await sleep(40); p.T.bible.set({ a: 'kjv' }); await sleep(60);

    /* ---- I3 in the playlist's box ---- */
    const Q = $('shQsQ'), n0 = () => T.doc().playlists[0].items.length, had = n0(), say = () => $('shQsSay').textContent; type(Q, 'jhon 3:17'); await until(() => T.qs.st().of === 'jhon 3:17' && !T.qs.st().busy);
    ok('The playlist’s box asks as well', /Did you mean John 3:17\?/.test(say()) && /^John 3:17/.test((all('#shQsList .qr')[0] || {}).textContent || ''), say()); ok('...and adds nothing by itself', n0() === had); key('Enter', Q); ok('Enter adds it', await until(() => n0() === had + 1) && /John 3:17/.test(T.doc().pres.slice(-1)[0].name), T.doc().pres.slice(-1)[0].name);
    type(Q, 'pslam 23'); key('Enter', Q); await until(() => T.qs.st().of === 'pslam 23' && !T.qs.st().busy); await sleep(60); ok('Typed fast with Enter: it is shown first, not added unseen', n0() === had + 1 && /Did you mean Psalm 23\?/.test(say()), say());
    { const r = await open(DOC(), Object.assign({ bib: { a: 'rv1909', was: { a: 'kjv', b: '' } } }, UI)); r.key('b', r.D.body, { ctrlKey: true }); await until(() => r.all('#shBibBody .bk button').length); await sleep(60); ok('The way back is still there after a restart', !!r.$('shBibWas') && /Back to KJV/.test(r.$('shBibWas').textContent) && !r.$('shBibWas').hidden); r.shut(); }
    type(Q, 'john 3;17'); await until(() => T.qs.st().of === 'john 3;17' && !T.qs.st().busy); ok('...and john 3;17 is one reference there', all('#shQsList .qr').length === 1 && /^John 3:17/.test(all('#shQsList .qr')[0].textContent), all('#shQsList .qr').map(x => x.textContent.slice(0, 30))); p.shut();
  });

  const TMS = [{ id: 'c', name: 'Count', kind: 'down', secs: 60 }, { id: 'o', name: 'Over', kind: 'down', secs: 60, over: true }, { id: 'u', name: 'Sermon', kind: 'up' }, { id: 'n', name: 'Service', kind: 'to', at: '07:30' }];
  await part('The time of day', async () => {
    const p = await open(DOC({ timers: TMS, msgs: [{ id: 'old', text: 'Doors close in {timer: Count}' }] }), Object.assign({ insp: 'timers', tm: 'n' }, UI)), { T, $, D, click, type } = p, far = () => $('shTmFar') || { textContent: '', classList: { contains: () => false } }, amber = () => far().classList.contains('warn'), tm = (id) => T.doc().timers.find(t => t.id === (id || 'n'));
    ok('7:30 at a quarter past four: it has passed', far().textContent === 'That time has passed today' && amber(), far().textContent);
    click($('shTmShow')); await sleep(60); ok('...shown, it says so, and it is up all the same', /That time has passed today, so it says 0:00\./.test(p.toast()) && T.live().msgs.length === 1, p.toast()); await sleep(900); ok('...and stays: it was put up at 0:00', T.live().msgs.length === 1); click($('shTmShow')); await sleep(40); ok('...taken down again', !T.live().msgs.length); click($('shTmShow')); await sleep(60); const noted = /has passed/.test(p.toast());
    type($('shTmAt'), '23:30'); ok('The time in the box, as it is typed', far().textContent === 'In 7 h 15 min' && !amber(), far().textContent); $('shTmAt').blur(); await sleep(60); ok('...and once it is kept', tm().at === '23:30' && far().textContent === 'In 7 h 15 min', far().textContent); ok('...what was said of the time before is gone', noted && !p.toast(), p.toast());
    p.on(3600 * 3 + 60); await sleep(600); ok('It follows the clock', far().textContent === 'In 4 h 14 min', far().textContent); p.on(3600 * 4 + 14 * 60 - 10); await sleep(600); ok('...to the last minute', far().textContent === 'In less than a minute', far().textContent); p.on(30); await sleep(600); ok('...and past it', far().textContent === 'That time has passed today', far().textContent);
    const mid = () => $('shTmMid'); ok('Midnight tonight is there to press', !!mid() && mid().textContent === 'Midnight tonight' && mid().getAttribute('aria-pressed') === 'false'); if (mid()) click(mid()); await sleep(60);
    ok('...it is the midnight at the end of today', tm().at === '24:00' && $('shTmAt').value === '00:00' && mid().getAttribute('aria-pressed') === 'true' && /^In 29 min$|^In 30 min$/.test(far().textContent), [tm().at, far().textContent]); p.on(1860); await sleep(600); ok('...and after it that it has passed', /^That time has passed/.test(far().textContent) && amber(), far().textContent);
    click(D.querySelector('#shTmList [data-tm="c"] .pk')); await sleep(40); ok('A timer that runs for a time has no such line', !$('shTmFar') && !$('shTmMid')); p.shut();
  });

  await part('A message and its timer', async () => {
    const p = await open(DOC({ timers: TMS, msgs: [{ id: 'old', text: 'Doors close in {timer: Count}' }, { id: 'plain', text: 'Blue Honda' }, { id: 'ov', text: 'Gone {timer: Over}' }, { id: 'up', text: '{timer: Sermon}' }] }), Object.assign({ insp: 'msgs', msg: 'old' }, UI)), { T, $, D, all, click, put, type } = p;
    const offs = () => all('#shMsgOff option').map(o => o.textContent), pick = async (id) => { p.ev(`shUI.msg=${J(id)}; shRenderRight()`); await sleep(40); }, msg = (id) => T.doc().msgs.find(m => m.id === id), up = (id) => T.live().msgs.indexOf(id) >= 0, END = 'When its timer ends', run = (id, a) => p.ev(`${a}(shTmById(${J(id)}))`);
    ok('A message with a countdown can come down with it', offs()[1] === END, offs()); ok('...a saved one doesn’t by itself', $('shMsgOff').value === '0' && !('end' in msg('old')) && !('end' in p.ev('normMsg({text:"x"})')));
    run('c', 'shTmStart'); T.toggle('msgs', 'old', true); p.on(70); await sleep(600); ok('...and stays up at 0:00 as it always did', up('old')); T.toggle('msgs', 'old', false);
    await pick('plain'); ok('Not for words without a countdown', offs().length > 3 && offs().indexOf(END) < 0); type($('shMsgText'), 'Blue Honda {timer: Count}'); ok('...it comes as one is typed', offs()[1] === END, offs()); type($('shMsgText'), 'Blue Honda'); ok('...and goes with it', offs().indexOf(END) < 0);
    await pick('ov'); ok('Not for one that goes on past zero', offs().length > 3 && offs().indexOf(END) < 0); await pick('up'); ok('...or that counts up', offs().length > 3 && offs().indexOf(END) < 0);

    await pick('old'); run('c', 'shTmReset'); put($('shMsgOff'), 'timer'); await sleep(40); ok('Chosen, it is kept with the message', msg('old').end === 'timer' && !msg('old').secs, msg('old'));
    T.toggle('msgs', 'old', true); await sleep(600); const left = () => $('shMsgLeft').textContent; ok('Up with the timer standing: it waits for it', up('old') && /once its timer has run out/.test(left()), left());
    run('c', 'shTmStart'); await sleep(600); ok('Running: it says when', up('old') && /^Comes down in (1:00|0:5\d)$/.test(left()), left()); p.on(50); await sleep(600); ok('...still up with time left', up('old')); p.on(12); await sleep(700); ok('At zero it comes down', !up('old')); ok('...for the screens too', !((T.state() || {}).msgs || []).length);
    T.toggle('msgs', 'old', true); await sleep(900); ok('Put up again at 0:00 it stays', up('old') && /already/.test(left()), left()); run('c', 'shTmStart'); await sleep(600); p.on(61); await sleep(700); ok('...until the timer has run once more', !up('old'));
    put($('shMsgOff'), '10'); ok('A time of its own instead', msg('old').secs === 10 && !msg('old').end); T.undo(); await sleep(40); ok('...and Undo', msg('old').end === 'timer' && !msg('old').secs, msg('old')); put($('shMsgOff'), '0'); ok('When I take it down', !msg('old').end && !msg('old').secs);
    p.ev('shUI.insp="timers"; shUI.tm="c"; shRenderRight(); shDoc.msgs.splice(0,1)'); await sleep(40); click($('shTmShow')); await sleep(60); const made = T.doc().msgs.slice(-1)[0]; ok('The message a countdown makes for itself comes down with it', /Count/.test(made.text) && made.end === 'timer', made);
    p.ev('shUI.tm="u"; shDoc.msgs=shDoc.msgs.filter(m=>m.id!=="up"); shRenderRight()'); await sleep(40); click($('shTmShow')); await sleep(60);
    ok('A computer with the version before doesn\u2019t lose it', p.ev('(()=>{ const L=normShows({v:1,msgs:[{id:"q",text:"x",end:"timer"}]}), R=normShows({v:1,msgs:[{id:"q",text:"y"}]}); return showsHeal(R,L,R,{},null).msgs[0].end; })()') === 'timer');
    ok('...one that counts up has no end', !('end' in T.doc().msgs.slice(-1)[0]) && /Sermon/.test(T.doc().msgs.slice(-1)[0].text)); p.shut();
  });

  await part('A name', async () => {
    const names = { id: 'nm', name: 'Names', kind: 'custom', tp: [], groups: [{ id: 'ng', name: '', slides: Array.from({ length: 30 }, (_, i) => ({ id: 'n' + i, text: 'Guest ' + i + ' | Speaker' })) }] };
    const p = await open(DOC({ pres: [song('pa', 'Song A'), names] }), UI), { ev, T, $, D, all, click } = p, ask = async (n) => { ev('nmAsk()'); await until(() => D.querySelector('.nmf input')); all('.nmf input:not([type=checkbox])')[0].value = n; }, box = () => D.querySelector('.lt-ask'), last = () => ev('(p=>p.groups[p.groups.length-1].slides.slice(-1)[0])(nmPres())');
    T.go('pa', 0, { list: 'l1', item: 'i1' }); await sleep(40); const before = p.live();
    await ask('Ana Lopez'); ok('Add a name can put it up as well', !!p.btn('Put it up now', box()), all('button', box()).map(b => b.textContent).slice(-4)); ok('...Add is still the main one', p.btn('Add', box()).classList.contains('primary') && all('.df .primary', box()).length === 1);
    p.seen.length = 0; p.key('Enter', all('.nmf input')[0]); await sleep(80); ok('Enter adds it, and nothing goes on air', /^Ana Lopez/.test(last().text) && p.live() === before); const t = D.querySelector('.sh-tile[data-slide="' + last().id + '"]'); ok('...its slide is in the middle of the list', p.seen.some(x => x[0] === t && x[1] === 'center'), p.seen.map(x => (x[0].dataset.slide || x[0].className) + ' ' + x[1])); ok('...and it says where it is', /is in Names\. Click it to put it up/.test(p.toast()), p.toast());
    await ask('Sam Reed'); click(p.btn('Put it up now', box())); await sleep(120); ok('Put it up now: on air in the same press', /^Sam Reed/.test(p.live()) && T.live().slide === last().id && !box(), p.live()); ok('...with its slide marked', D.querySelector('.sh-tile[data-slide="' + last().id + '"]').classList.contains('live')); ok('...and nothing tells you to click it', !/Sam Reed/.test(p.toast()), p.toast());
    await ask(''); const n = ev('(p=>p.groups[0].slides.length)(nmPres())'); click(p.btn('Put it up now', box())); await sleep(40); ok('Without a name it does nothing', !!box() && ev('(p=>p.groups[0].slides.length)(nmPres())') === n); click(p.btn('Cancel', box()));
    ev('shSetClick(true)'); await ask('Joy Kim'); ok('Where a click goes to Preview, so does this', !!p.btn('Put it on Preview', box()) && !p.btn('Put it up now', box())); click(p.btn('Put it on Preview', box())); await sleep(120); ok('...it waits there, and Sam is still on air', /^Sam Reed/.test(p.live()) && (T.live().pend || {}).slide === last().id, T.live().pend); p.shut();
  });

  await part('How its words come in', async () => {
    const lay = (live) => [{ id: 'd1', type: 'text', name: 'Words', source: live ? { kind: 'live' } : { kind: 'manual' }, content: { text: 'Fixed' } }], S = song('pa', 'Song A'); S.groups[0].slides = [{ id: 'pa1', text: 'Line one\nLine two' }, { id: 'pa2', text: '' }, { id: 'pa3', text: 'Words', layers: lay(false) }, { id: 'pa4', text: 'Words', layers: lay(true) }, { id: 'pa5', text: 'Another', bw: 'line' }];
    const p = await open(DOC({ pres: [S] }), Object.assign({ insp: 'slide', pres: 'pa', sel: 'pa1' }, UI)), { ev, T, $, D, all, click, type } = p, sel = async (id) => { ev(`shUI.sel=${J(id)}; shRenderRight()`); await sleep(40); }, b = () => $('shBwS'), sl = (id) => T.doc().pres[0].groups[0].slides.find(x => x.id === id);
    await sel('pa1'); ok('The Slide tab says it, next to the transition', !!b() && !b().hidden && b().textContent === 'Words all at once' && b().parentNode === $('shTxSlide').parentNode, (b() || {}).textContent); ok('...a slide that has it already says so', (await sel('pa5'), b().textContent === 'Words line by line'), b().textContent); await sel('pa1');
    click(b()); await sleep(40); const it = all('.ctx-menu .ctx-it').find(x => /One line at a time/.test(x.textContent)); ok('A click opens the same choices as the right-click', !!it && all('.ctx-menu .ctx-it').some(x => /All at once/.test(x.textContent))); click(it); await sleep(80); ok('...and sets it', sl('pa1').bw === 'line' && b().textContent === 'Words line by line', [sl('pa1').bw, b().textContent]); T.undo(); await sleep(40); ok('...one Undo takes it back', !sl('pa1').bw);
    await sel('pa2'); ok('Not on a slide without words', !!b() && b().hidden); type($('shText'), 'Now it has some'); ok('...until there are some', !b().hidden); type($('shText'), ' '); ok('...', b().hidden);
    await sel('pa3'); ok('Not on a design without the slide’s words', !!b() && b().hidden); await sel('pa4'); ok('...but on one that shows them', !b().hidden); p.shut();
  });

  ok('No errors', !errors.length, errors.slice(0, 4).join(' / ')); console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  ' + (e && e.stack || e)); process.exit(1); });
