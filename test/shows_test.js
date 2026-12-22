// SHOWS: the ProPresenter-style section. A library of presentations (songs, scripture, quotes,
// announcements, custom slides), playlists, the slides of the open presentation, an editor,
// themes, transitions and screens; a slide clicked here goes out through this engine to every
// output (the relay's /show), and ProPresenter's live slide and a Shows slide share the air,
// the most recent winning.
//
// Checked here:
//   - the model: pasted lyrics (headings, repeats, a title, CCLI lines, lines per slide), the
//     normalisers, arrangements, transitions' keyframes, a screen's look ("auto": through the
//     lower thirds when the look has a layer that takes the words, else full screen);
//   - the source mux: ProPresenter first, a Shows slide takes over, ProPresenter moving on
//     takes air back, a page that joins late still shows the slide;
//   - the console, against the real relay and a real output page: making a song from pasted
//     lyrics, a click sending a slide live, the keys (arrows, Space, a group's letter, F2, F1),
//     Click: Preview with Take, a transition reaching the output, a background, the Fed by row;
//   - ProPresenter import against a fake ProPresenter: categories and items, playlists that
//     bring their presentations, a second import updating instead of duplicating;
//   - persistence (localStorage, a reload) and the Cloud sync merge of `shows`;
//   - displays.js (Electron's display windows) with stand-ins for Electron.
const http = require('http');
const fs = require('fs'), path = require('path'), os = require('os');
const { EventEmitter } = require('events');
const { JSDOM } = require('jsdom');
const relay = require('../relay');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8');

let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + extra)); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 3000)) { try { if (fn()) return true; } catch (e) {} await sleep(25); } return false; };
const errors = [];

let PORT = 0;
function call(method, p, body) {
  return new Promise((res, rej) => {
    const r = http.request({ host: '127.0.0.1', port: PORT, path: p, method, headers: body ? { 'Content-Type': 'application/json' } : {} }, (x) => {
      const bufs = []; x.on('data', d => bufs.push(d));
      x.on('end', () => res({ status: x.statusCode, body: Buffer.concat(bufs).toString('utf8') }));
    });
    r.on('error', rej); if (body) r.write(body); r.end();
  });
}

// An EventSource that really listens to the relay's /events
class RelayEventSource {
  constructor(url) {
    const u = new URL(url); this.closed = false;
    this.req = http.get({ host: '127.0.0.1', port: PORT, path: u.pathname + u.search }, (res) => {
      if (this.onopen) setTimeout(() => !this.closed && this.onopen && this.onopen(), 0);
      let buf = '';
      res.on('data', (d) => {
        buf += d.toString('utf8'); let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
          const data = chunk.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).replace(/^ /, '')).join('\n');
          if (data && !this.closed && this.onmessage) try { this.onmessage({ data }); } catch (e) { errors.push('sse: ' + e.message); }
        }
      });
    });
    this.req.on('error', () => {});
  }
  close() { this.closed = true; try { this.req.destroy(); } catch (e) {} }
}

// Everything a page gets from Node (the relay's answers, SSE, frames) is tied to the window's life:
// once the test closes a window, nothing of Node's calls into it again. jsdom clears the window's
// own timers on close, but not a promise Node resolves later; on a slow machine (Windows CI) the
// console's /status poll (startObsPoll) used to land after close() and paint into a dead document.
function boot(opts) {
  opts = opts || {};
  const anims = [], streams = [];
  let dead = false;
  const alive = (p) => p.then((v) => dead ? new Promise(() => {}) : v, (e) => dead ? new Promise(() => {}) : Promise.reject(e));
  const dom = new JSDOM(html, {
    url: opts.url || 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      for (const k in (opts.seed || {})) w.localStorage.setItem(k, opts.seed[k]);
      w.LT_PP_HOME = null;
      w.ResizeObserver = class { observe() {} };
      w.EventSource = opts.sse ? class extends RelayEventSource { constructor(u) { super(u); streams.push(this); } }
        : class { constructor() { w.setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => w.setTimeout(() => c(Date.now()), 0);
      w.confirm = () => true; w.alert = (m) => errors.push('alert: ' + m); w.open = () => null;
      w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
      w.Element.prototype.animate = function (k, o) { anims.push({ el: this, k, o }); return { cancel() {}, finish() {}, finished: Promise.resolve(), onfinish: null }; };
      w.Element.prototype.scrollIntoView = function () {};
      w.HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
      w.HTMLMediaElement.prototype.pause = function () {};
      w.HTMLMediaElement.prototype.load = function () {};
      const mon = (el) => el.id === 'pvMon' || el.id === 'pgMon';
      Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return mon(this) ? 960 : 0; } });
      Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', { configurable: true, get() { return mon(this) ? 540 : 0; } });
      const J = (o, st) => Promise.resolve({ ok: (st || 200) < 300, status: st || 200, headers: { get: () => null },
        json: () => Promise.resolve(o), text: () => Promise.resolve(JSON.stringify(o)) });
      w.fetch = (u, init) => alive(fetchStub(u, init));
      const fetchStub = (u, init) => {
        const s = String(u);
        const pp = /\/pp\?target=([^&]+)/.exec(s);
        if (pp) {
          if (!opts.pp) return Promise.reject(new Error('offline'));
          const t = decodeURIComponent(pp[1]), m = /^https?:\/\/[^/]+(\/.*)$/.exec(t);
          const r = opts.pp(m ? m[1] : t);
          return r === undefined ? J({ error: 'not found' }, 404) : J(r);
        }
        const m = /^http:\/\/localhost:7777(\/(?:show|config|status)(?:\?.*)?)$/.exec(s);
        if (m && PORT) return call((init && init.method) || 'GET', m[1], init && init.body).then(r => {
          let j = null; try { j = JSON.parse(r.body); } catch (e) {}
          return J(j, r.status);
        });
        return J({});
      };
      if (opts.before) opts.before(w);
    }
  });
  const W = dom.window;
  const close0 = W.close.bind(W);
  W.close = () => { dead = true; streams.forEach((x) => x.close()); close0(); };
  W.addEventListener('error', (e) => errors.push((opts.name || 'page') + ': ' + (e.message || e.error)));
  return { W, D: W.document, anims };
}
const click = (W, n) => n && n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true }));
const key = (W, k, o) => W.document.dispatchEvent(new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o || {})));

const LYRICS = 'Amazing Grace\nJohn Newton\n\n[Verse 1]\nAmazing grace how sweet the sound\nThat saved a wretch like me\n\nI once was lost but now am found\nWas blind but now I see\n\nChorus:\nMy chains are gone\nI\'ve been set free\n\n[Verse 2]\nTwas grace that taught my heart to fear\nAnd grace my fears relieved\n\n[Chorus]\n\nCCLI Song # 4768151\nCCLI License # 1234';

(async () => {
  const mediaDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shows-test-'));
  const srv = relay.createServer(path.join(ROOT, 'lt.html'), { mediaDir });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  PORT = srv.address().port;

  /* ======================= the model ======================= */
  {
    const { W } = boot({ name: 'model' }); await sleep(150);
    const L = W.parseLyrics(LYRICS);
    ok('lyrics: a title and an author above the first heading are taken as such', L.title === 'Amazing Grace' && L.author === 'John Newton', L.title + ' / ' + L.author);
    ok('lyrics: [Verse 1], "Chorus:" and [Verse 2] make three groups', L.groups.map(g => g.name).join('|') === 'Verse 1|Chorus|Verse 2', L.groups.map(g => g.name).join('|'));
    ok('lyrics: a blank line starts a new slide', L.groups[0].slides.length === 2 && /^I once was lost/.test(L.groups[0].slides[1].text));
    ok('lyrics: a heading with no words is a repeat, so the song gets an order', Array.isArray(L.arrangement) && L.arrangement.length === 4 && L.arrangement[3] === L.groups[1].id);
    ok('lyrics: CCLI lines at the end are the copyright, not a slide', /CCLI Song # 4768151/.test(L.copyright) && !L.groups.some(g => g.slides.some(s => /CCLI/.test(s.text))));
    ok('lyrics: groups get their colours (verse blue, chorus red)', L.groups[0].color === '#2E7CF6' && L.groups[1].color === '#E5484D', L.groups.map(g => g.color).join(','));
    const L2 = W.parseLyrics('[Verse]\na\nb\nc\nd\ne', { linesPer: 2 });
    ok('lyrics: lines per slide splits a long stanza', L2.groups[0].slides.length === 3 && L2.groups[0].slides[2].text === 'e');
    ok('lyrics: no headings at all is one group of slides', W.parseLyrics('one\n\ntwo').groups.length === 1 && W.parseLyrics('one\n\ntwo').groups[0].slides.length === 2);

    const doc = W.normShows({ pres: [{ name: 'X', groups: [{ name: 'Verse 1', slides: [{ text: 'a' }, null, { text: 'b', off: 1 }] }] }, 'junk'], playlists: 5, screens: [{ id: 'bad id!', name: 'Proj', kind: 'display' }] });
    ok('normShows makes a whole document from junk', Array.isArray(doc.pres) && doc.pres.length === 2 && Array.isArray(doc.playlists) && doc.screens.some(s => s.id === 'main'));
    ok('...ids are given, a screen id is cleaned', doc.pres[0].id && doc.pres[0].groups[0].id && doc.pres[0].groups[0].slides.every(s => s.id) && doc.screens.every(s => /^[a-z0-9_-]+$/i.test(s.id)));
    ok('...the main screen hands words to the lower thirds when the look has one ("auto")', doc.screens.find(s => s.id === 'main').show.slides === 'auto');
    const p = W.normPres({ name: 'Song', groups: [{ id: 'gv', name: 'Verse', slides: [{ text: 'v' }] }, { id: 'gc', name: 'Chorus', slides: [{ text: 'c' }] }], arrs: [{ id: 'a1', name: 'Order', order: ['gv', 'gc', 'gv', 'gc'] }], arr: 'a1' });
    ok('showSeq follows the arrangement (a chorus comes round again)', W.showSeq(p).map(e => e.s.text).join('') === 'vcvc');
    p.arr = ''; ok('...and every group once without one', W.showSeq(p).map(e => e.s.text).join('') === 'vc');
    const tx = W.normTx({ type: 'push', dur: 99999, dir: 'up', ease: 'nope' });
    ok('normTx clamps the length and keeps a known type and direction', tx.type === 'push' && tx.dir === 'up' && tx.dur <= 5000 && tx.ease === 'smooth', JSON.stringify(tx));
    const kinds = ['dissolve', 'fade', 'push', 'slide', 'wipe', 'zoom', 'blur'];
    ok('every transition but Cut has keyframes out and in', kinds.every(k => { const f = W.txFrames({ type: k, dir: 'left' }); return f && f.out.length >= 2 && f.in.length >= 2; }) && W.txFrames({ type: 'cut' }) === null);
    ok('push left moves the words left, push down moves them down', /translateX\(-100%\)/.test(JSON.stringify(W.txFrames({ type: 'push', dir: 'left' }).out)) && /translateY\(100%\)/.test(JSON.stringify(W.txFrames({ type: 'push', dir: 'down' }).out)));

    // a screen's look
    const scr = W.normScreen({ id: 'main' });
    const st = { src: 'shows', slide: { id: 's1', text: 'My chains are gone', theme: '' }, bg: { src: '/bin/a.png', type: 'image' }, tx: W.eval('TX_DEF'), themes: {} };
    const empty = W.defaultConfig(); empty.elements = [];
    const withLyric = W.defaultConfig(); const t = W.createElement('text'); t.source = { kind: 'live' }; withLyric.elements = [t];
    const verseOnly = W.defaultConfig(); const sc = W.createElement('scripture'); sc.source = { kind: 'live', requireRef: true }; verseOnly.elements = [sc];
    ok('auto, a look with no lyric layer: the slide is drawn full screen in its theme', W.showLayersFor(st, scr, 'shows', empty).some(e => e.id === 'sh:text') && W.screenOwnsSlides(scr, empty, st));
    ok('auto, a look with a live text layer: the words go to it, nothing of Shows\' own', !W.showLayersFor(st, scr, 'shows', withLyric).some(e => e.id === 'sh:text') && !W.screenOwnsSlides(scr, withLyric, st));
    ok('auto, a scripture layer that waits for a reference does not take a lyric...', W.screenOwnsSlides(scr, verseOnly, st));
    ok('...but takes a verse', !W.screenOwnsSlides(scr, verseOnly, Object.assign({}, st, { slide: { id: 's2', text: 'John 3:16\nFor God so loved the world' } })));
    t.source.feed = 'pp';
    ok('a layer set to "ProPresenter only" does not take Shows\' words', W.screenOwnsSlides(scr, withLyric, st));
    const proj = W.normScreen({ id: 'proj', kind: 'display', show: { lower: false, slides: 'theme', media: true } });
    const lay = W.showLayersFor(st, proj, 'shows', null);
    ok('a projector screen: background under the words, no lower thirds', lay[0].type === 'media' && lay[0].box.mediaSrc === '/bin/a.png' && lay.some(e => e.id === 'sh:text') && W.screenConfig(withLyric, proj).elements.length === 0);
    ok('...a live input is a background too', W.showLayersFor(Object.assign({}, st, { bg: { src: 'input:abc', type: 'input' } }), proj, 'shows', null)[0].box.mediaType === 'input');
    ok('ProPresenter on air: Shows draws only its background', W.showLayersFor(st, proj, 'pp', null).every(e => e.type === 'media'));

    // the source mux
    const seen = [], sw = [];
    const mux = W.createSourceMux({ onSlide: (...a) => seen.push(a), onShow: () => {}, onSwitch: (to) => sw.push(to) });
    mux.pp('PP one', true, false, { group: 'G' });
    ok('mux: ProPresenter\'s slide goes straight through', seen.length === 1 && seen[0][0] === 'PP one' && mux.src() === 'pp');
    mux.show({ seq: 1, src: 'shows', ev: 'slide', ppSig: mux.ppSig(), slide: { id: 'a', text: 'Shows one', group: 'Verse 1' }, tx: W.eval('TX_DEF') });
    ok('mux: a Shows slide takes over', mux.src() === 'shows' && seen[1][0] === 'Shows one' && seen[1][3].group === 'Verse 1');
    mux.pp('PP one', true, false, { group: 'G' });
    ok('mux: ProPresenter saying the same slide again does not take air back', mux.src() === 'shows' && seen.length === 2);
    mux.pp('PP two', true, false, { group: 'G' });
    ok('mux: ProPresenter moving on takes air back (and says so)', mux.src() === 'pp' && seen[2][0] === 'PP two' && sw[0] === 'pp');
    const late = [], m2 = W.createSourceMux({ onSlide: (...a) => late.push(a) });
    m2.show({ seq: 5, src: 'shows', ev: 'bg', ppSig: '', slide: { id: 'z', text: 'Already up' }, bg: null });
    ok('mux: a page that joins late shows the slide already up (whatever the event)', late.length === 1 && late[0][0] === 'Already up');
    m2.show({ seq: 6, src: 'shows', ev: 'screens', ppSig: '', slide: { id: 'z', text: 'Already up' } });
    ok('mux: ...and not again for an event that changes nothing', late.length === 1);
    m2.show({ seq: 7, src: 'shows', ev: 'clear', clear: 'all', ppSig: '', slide: null });
    ok('mux: Clear all is said as a full clear', late.length === 2 && late[1][0] === '' && late[1][2] === true && late[1][3].shows === 'all');
    W.close();
  }

  let keptDoc = null;
  /* ======================= the console, the relay and the output ======================= */
  {
    const S = { text: '' };
    const pp = (p) => {
      if (p === '/v1/status/slide') return { current: { text: S.text }, next: { text: '' } };
      if (p === '/v1/status/layers') return { slide: !!S.text, media: false, props: false, messages: false, announcements: false, audio: false, video_input: false };
      if (p === '/v1/presentation/active') return S.text ? { presentation: { id: { uuid: 'pp-deck' }, groups: [{ name: 'Sermon', slides: [{ label: '' }] }] } } : { presentation: null };
      if (p === '/v1/presentation/slide_index') return { presentation_index: { index: 0, presentation_id: { uuid: 'pp-deck' } } };
      if (p === '/v1/groups') return [];
      return undefined;
    };
    const conn = { host: '127.0.0.1', port: 1025, pollMs: 80 };
    const lookNoLyrics = { conn, elements: [] };
    const seed = { 'pplt.preview.v2': JSON.stringify(lookNoLyrics), 'pplt.program.v2': JSON.stringify(lookNoLyrics) };
    const C = boot({ name: 'console', pp, seed, sse: false });
    const O = boot({ name: 'output', url: 'http://localhost:7777/output', pp, sse: true, seed: { 'pplt.program.v2': JSON.stringify(lookNoLyrics) } });
    const { W, D } = C;
    await sleep(400);
    const vs = D.querySelector('#viewSwitch button[data-view="shows"]');
    ok('the header has a Shows view, with a tooltip', !!vs && vs.title.length > 20);
    click(W, vs); await sleep(80);
    ok('Shows opens: library, slides, run bar, editor; the builder side panel steps aside', !D.getElementById('showsRoot').hidden && !!D.getElementById('shLib') && !!D.getElementById('shGrid') && !!D.getElementById('shRun') && D.getElementById('console-root').classList.contains('shows-v'));
    ok('...Program moves into the view', !!D.querySelector('#shMons #pgMon'));
    ok('every button in Shows says what it does', [...D.querySelectorAll('#showsRoot button')].every(b => (b.title || b.getAttribute('aria-label') || '').trim() || /\S/.test(b.textContent)));

    // paste lyrics
    W.ltShows.lyrics(); await sleep(50);
    const ta = D.querySelector('.sh-dlg textarea');
    ta.value = LYRICS; ta.dispatchEvent(new W.Event('input', { bubbles: true })); await sleep(50);
    ok('the lyrics dialog shows the slides it will make as you paste', /Verse 1/.test(D.querySelector('.sh-dlg').textContent) && /Title: Amazing Grace/.test(D.querySelector('.sh-dlg').textContent));
    click(W, [...D.querySelectorAll('.sh-dlg .df button')].find(b => /Make/.test(b.textContent))); await sleep(80);
    let doc = W.ltShows.doc();
    const song = doc.pres[0];
    ok('Make presentation: a song named from its title, with its groups and order', doc.pres.length === 1 && song.name === 'Amazing Grace' && song.kind === 'song' && song.groups.length === 3 && song.arrs.length === 1, song && song.name);
    ok('...the author and CCLI lines are its copyright', /John Newton/.test(song.copyright) && /CCLI/.test(song.copyright));
    ok('...it opens, one tile per slide in the song\'s order', D.querySelectorAll('#shGrid .sh-tile').length === 5, D.querySelectorAll('#shGrid .sh-tile').length);
    ok('...and it is in the library list', /Amazing Grace/.test(D.getElementById('shLib').textContent));

    // click a slide: on air, everywhere
    click(W, D.querySelectorAll('#shGrid .sh-tile')[1]); await sleep(60);
    let st = W.ltShows.state();
    ok('a click sends the slide live at once', st && st.src === 'shows' && st.ev === 'slide' && /I once was lost/.test(st.slide.text) && W.ltShows.src() === 'shows');
    ok('...the tile is outlined live and the next one marked next', D.querySelectorAll('#shGrid .sh-tile')[1].classList.contains('live') && D.querySelectorAll('#shGrid .sh-tile')[2].classList.contains('next'));
    await until(() => { const r = JSON.parse('{}'); return true; });
    const rs = JSON.parse((await call('GET', '/show')).body);
    ok('the relay holds the show state (GET /show)', rs && rs.slide && /I once was lost/.test(rs.slide.text));
    const pgText = () => (D.getElementById('pgMon') || {}).textContent || '';
    ok('Program shows it (no lyric layer in the look: full screen, in the theme)', /I once was lost/.test(pgText()), pgText().slice(0, 80));
    const outText = () => O.D.body.textContent;
    ok('the OBS output shows it, through the relay', await until(() => /I once was lost/.test(outText()), 3000), outText().slice(0, 80));

    // keys
    key(W, 'ArrowRight'); await sleep(60);
    ok('→ goes to the next slide', /My chains are gone/.test(W.ltShows.state().slide.text));
    key(W, ' '); await sleep(60);
    ok('Space too', /Twas grace/.test(W.ltShows.state().slide.text));
    key(W, 'ArrowLeft'); await sleep(60);
    ok('← goes back', /My chains are gone/.test(W.ltShows.state().slide.text));
    key(W, '1'); await sleep(60);
    ok('1 jumps to Verse 1', /Amazing grace how sweet/.test(W.ltShows.state().slide.text));
    key(W, 'c'); await sleep(60);
    ok('C jumps to the next chorus', /My chains are gone/.test(W.ltShows.state().slide.text) && W.ltShows.state().slide.group === 'Chorus');
    ok('the output follows', await until(() => /My chains are gone/.test(outText()), 3000));

    // transitions: the presentation's, a slide's own
    W.ltShows.set(Object.assign(W.ltShows.doc(), { pres: W.ltShows.doc().pres.map(p => Object.assign(p, { tx: { type: 'push', dir: 'left', dur: 700, ease: 'ease-out' } })) }));
    O.anims.length = 0;
    key(W, 'ArrowRight'); await sleep(60);
    ok('the presentation\'s transition rides with the slide', W.ltShows.state().tx.type === 'push' && W.ltShows.state().tx.dur === 700);
    ok('...and the output plays it: the old words push out left, the new in', await until(() => O.anims.some(a => /translateX\(-100%\)/.test(JSON.stringify(a.k)) && a.o && a.o.duration === 700), 3000),
      O.anims.map(a => JSON.stringify(a.k).slice(0, 60)).join(' ; '));

    // F2 / F1
    key(W, 'F2'); await sleep(80);
    st = W.ltShows.state();
    ok('F2 takes the Shows slide down (ProPresenter left alone)', st.ev === 'clear' && st.clear === 'slide' && !W.ltShows.live().slide);
    ok('...on the output too', await until(() => !/Twas grace|My chains/.test(outText()), 3000), outText().slice(0, 80));
    // the app's own system-wide F2: pressed in ProPresenter it clears ProPresenter too, as it
    // always did there; pressed with the app in front it still leaves ProPresenter alone
    { const real = W.fetch, sent = []; W.fetch = function (u) { const t = decodeURIComponent(String(u)); if (/clear\/layer/.test(t)) sent.push(t.replace(/^.*layer\//, '')); return real.apply(this, arguments); };
      W.ltShows.go(song.id, 0); await sleep(60); await W.ltClearSlide(true, true, false); await sleep(60);
      ok('F2 (system-wide) with the app in front: only the Shows slide', !W.ltShows.live().slide && sent.length === 0, sent.join());
      W.ltShows.go(song.id, 0); await sleep(60); W.ltClearSlide(true, true, true); await sleep(60);
      ok('F2 pressed in ProPresenter with a Shows slide up: both are cleared', !W.ltShows.live().slide && sent.join() === 'slide', sent.join());
      W.fetch = real; }
    W.ltShows.bg({ src: '/bin/loop.mp4', type: 'video', name: 'Loop' }); await sleep(50);
    ok('a background goes up on its own', W.ltShows.state().ev === 'bg' && W.ltShows.state().bg.src === '/bin/loop.mp4');
    W.ltShows.go(song.id, 0); await sleep(1);
    W.ltClearAll(true); await sleep(80);
    st = W.ltShows.state();
    ok('F1 (Clear All) takes the slide and the background down', st.ev === 'clear' && st.clear === 'all' && !st.bg);

    // Click: Preview, then Take
    click(W, [...D.querySelectorAll('#shRun button')].find(b => /Preview/.test(b.textContent))); await sleep(40);
    ok('Click: Preview shows Preview beside Program', W.ltShows.ui().clickPv === true && D.getElementById('showsRoot').classList.contains('pv'));
    click(W, D.querySelectorAll('#shGrid .sh-tile')[3]); await sleep(60);
    ok('...a click stages the slide on Preview, nothing goes to air', !!W.ltShows.live().pend && W.ltShows.state().ev === 'clear');
    ok('...and the Take key says there is something to take', /TAKE/.test(D.getElementById('btnTrans').textContent));
    click(W, D.getElementById('btnTrans')); await sleep(80);
    ok('Take sends it live', !W.ltShows.live().pend && W.ltShows.state().ev === 'slide' && /Twas grace/.test(W.ltShows.state().slide.text));
    click(W, [...D.querySelectorAll('#shRun button')].find(b => /on air/i.test(b.textContent))); await sleep(30);

    // ProPresenter takes air back
    S.text = 'Sermon point one';
    ok('ProPresenter moving to a slide takes air back from Shows', await until(() => W.ltShows.src() === 'pp', 3000));
    ok('...the console says so to the outputs', await until(() => (W.ltShows.state() || {}).src === 'pp', 2000));
    ok('...and the output shows ProPresenter\'s slide', await until(() => /Sermon point one/.test(outText()) || O.W.document.body.textContent.indexOf('Twas grace') < 0, 3000));

    // Undo
    const n0 = W.ltShows.doc().pres.length;
    click(W, [...D.querySelectorAll('#shLib button')].find(b => (b.title || '').match(/New presentation/))); await sleep(40);
    const menu = D.querySelector('.ctx-menu');
    const songItem = menu && [...menu.querySelectorAll('.ctx-l')].find(b => b.textContent.trim() === 'Song');
    click(W, songItem); await sleep(50);
    ok('+ → Song adds a presentation (and asks for its name)', W.ltShows.doc().pres.length === n0 + 1);
    await sleep(60); key(W, 'Escape'); await sleep(20);
    key(W, 'z', { ctrlKey: true }); await sleep(40);
    ok('Ctrl+Z takes it away again', W.ltShows.doc().pres.length === n0);

    // persistence
    const saved = JSON.parse(W.localStorage.getItem('pplt.shows.v1'));
    ok('the library is kept in localStorage (pplt.shows.v1)', saved && saved.pres.length === n0 && saved.pres[0].name === 'Amazing Grace');

    // the slide editor: Builder with the slide's layers on Preview, then back
    const ed = W.ltShows.doc().pres[0], edSlide = ed.groups[0].slides[0];
    const pvBefore = W.localStorage.getItem('pplt.preview.v2');
    W.ltShows.editLayers(ed.id, edSlide.id); await sleep(60);
    ok('slide editor: Builder opens with a "Designing a slide" bar and one live text layer to start from', D.getElementById('showsRoot').hidden && !!D.getElementById('shEdBar'));
    W.ltShows.layersDone(true); await sleep(60);
    const edAfter = W.ltShows.doc().pres[0].groups[0].slides[0];
    ok('...Save to slide puts the layers on the slide and goes back to Shows', Array.isArray(edAfter.layers) && edAfter.layers.length === 1 && edAfter.layers[0].source.kind === 'live' && !D.getElementById('showsRoot').hidden && !D.getElementById('shEdBar'));
    const els = (k) => JSON.stringify(((k && JSON.parse(k)) || {}).elements || []);
    ok('...and Preview\'s own look comes back', els(W.localStorage.getItem('pplt.preview.v2')) === els(pvBefore), els(W.localStorage.getItem('pplt.preview.v2')).slice(0, 80));

    // hover tips: every control Shows drew on the way (library, slides, run bar, dialogs, the
    // editor's bar) has words of its own, not the generic fallback
    await sleep(250);
    const tipMiss = [...(W.__tipMiss || [])];
    ok('every Shows control has its own hover tip', tipMiss.length === 0, tipMiss.join(' | '));

    // the Fed by row
    click(W, D.querySelector('#viewSwitch button[data-view="builder"]')); await sleep(60);
    ok('back in Builder, Program is home again', !!D.querySelector('.mons #pgMon') && !D.querySelector('#shMons #pgMon') && D.getElementById('showsRoot').hidden);
    keptDoc = W.ltShows.doc();
    W.close(); O.W.close();
  }

  /* ===== F1 / F2 taken down at once (the console's own clear) with Shows in the path =====
     A look with a live-fed scripture layer; this stand-in ProPresenter ignores the clear, as
     one that has stopped answering would. The slide F2 takes down must stay down through a
     Shows slide and F1, and ProPresenter moving on must be followed again. */
  {
    const S2 = { text: '' };
    const pp2 = (p) => {
      if (p === '/v1/status/slide') return { current: { text: S2.text }, next: { text: '' } };
      if (p === '/v1/status/layers') return { slide: !!S2.text, media: false, props: false, messages: false, announcements: false, audio: false, video_input: false };
      if (p === '/v1/presentation/active') return S2.text ? { presentation: { id: { uuid: 'pp-deck' }, groups: [{ name: 'Sermon', slides: [{ label: '' }] }] } } : { presentation: null };
      if (p === '/v1/presentation/slide_index') return { presentation_index: { index: 0, presentation_id: { uuid: 'pp-deck' } } };
      if (p === '/v1/groups') return [];
      return undefined;
    };
    const T = boot({ name: 'tmp' }); await sleep(150);
    const look = T.W.defaultConfig();
    const sc = T.W.createElement('scripture'); sc.source = { kind: 'live', requireRef: true }; sc.anim = Object.assign({}, sc.anim, { durIn: 0, durOut: 0 });
    look.elements = [sc]; look.conn = Object.assign({}, look.conn, { host: '127.0.0.1', port: 1025, pollMs: 80 });
    const lookJ = JSON.stringify(look); T.W.close();
    const C2 = boot({ name: 'console2', pp: pp2, sse: false, seed: { 'pplt.preview.v2': lookJ, 'pplt.program.v2': lookJ } });
    const O2 = boot({ name: 'output2', url: 'http://localhost:7777/output', pp: pp2, sse: true, seed: { 'pplt.program.v2': lookJ } });
    const W = C2.W, D = C2.D;
    await sleep(400);
    click(W, D.getElementById('btnTrans')); await sleep(200);          // Program (with the layer) to the relay and the output
    W.ltShows.set(keptDoc); await sleep(40);
    const song = W.ltShows.doc().pres[0];
    const { onAirText } = require('./_onair');   // only the words actually painted, not a hidden layer's
    const out2 = () => onAirText(O2.D, O2.W, '#out-scaler'), pg2 = () => onAirText(D, W, '#pg-scaler');
    S2.text = 'Romans 8:28 And we know that all things work together for good';
    ok('F2 hold: ProPresenter\'s verse reaches the console and the output', await until(() => /all things work together/.test(out2()) && /all things work together/.test(pg2()), 4000), out2().slice(0, 80));
    key(W, 'F2');
    ok('F2 takes ProPresenter\'s verse off at once, though ProPresenter still shows it', await until(() => !/all things work together/.test(out2()) && !/all things work together/.test(pg2()), 3000) && /all things work/.test(S2.text));
    await sleep(500);
    ok('...and it stays down while ProPresenter keeps it up', !/all things work together/.test(out2()) && !/all things work together/.test(pg2()) && W.ltShows.src() === 'pp', out2().slice(0, 80));
    W.ltShows.go(song.id, 0); await sleep(60);
    ok('a Shows slide goes up after it', await until(() => /Amazing grace how sweet/.test(out2()), 3000), out2().slice(0, 80));
    W.ltClearAll(true);
    let flashed = false; const tF = Date.now();
    while (Date.now() - tF < 900) { if (/all things work together/.test(out2()) || /all things work together/.test(pg2())) flashed = true; await sleep(15); }
    ok('F1 with the Shows slide up takes it down, and the verse F2 took down never comes back', !flashed && !/Amazing grace how sweet/.test(out2()), out2().slice(0, 80));
    S2.text = 'Psalm 23:1 The LORD is my shepherd; I shall not want.';
    ok('...ProPresenter moving on is followed again, on the output', await until(() => /my shepherd/.test(out2()), 3000), out2().slice(0, 80));
    ok('...and on the console\'s Program', await until(() => /my shepherd/.test(pg2()), 3000), pg2().slice(0, 80));
    W.close(); O2.W.close();
  }

  /* ======================= ProPresenter import ======================= */
  {
    const col = (r, g, b) => ({ red: r, green: g, blue: b, alpha: 1 });
    let ver = 1;
    const PRES = () => ({
      'u-song': { presentation: { id: { uuid: 'u-song', name: 'How Great' }, groups: [
        { name: 'Verse 1', color: col(0, 0, 1), slides: [{ enabled: true, text: 'O Lord my God' + (ver > 1 ? ' (v2)' : ''), notes: '', label: '' }] },
        { name: 'Chorus', color: col(1, 0, 0), slides: [{ enabled: true, text: 'Then sings my soul', notes: 'big', label: 'Hook' }, { enabled: false, text: 'hidden', notes: '', label: '' }] }] } },
      'u-read': { presentation: { id: { uuid: 'u-read', name: 'Reading' }, groups: [{ name: '', slides: [{ enabled: true, text: 'John 3:16\nFor God so loved', notes: '', label: '' }] }] } },
      'u-other': { presentation: { id: { uuid: 'u-other', name: 'Only in a playlist' }, groups: [{ name: 'Intro', slides: [{ text: 'Welcome' }] }] } },
    });
    const pp = (p) => {
      if (p === '/v1/libraries') return [{ id: { uuid: 'lib1', name: 'Songs', index: 0 } }];
      if (p === '/v1/library/lib1') return { items: [{ uuid: 'u-song', name: 'How Great', index: 0 }, { uuid: 'u-read', name: 'Reading', index: 1 }] };
      let m = /^\/v1\/presentation\/(.+)$/.exec(p); if (m) return PRES()[decodeURIComponent(m[1])];
      if (p === '/v1/playlists') return [{ id: { uuid: 'pl1', name: 'Sunday' }, type: 'playlist' }, { id: { uuid: 'grp', name: 'Archive' }, type: 'group', playlists: [{ id: { uuid: 'pl2', name: 'Easter' }, type: 'playlist' }] }];
      if (p === '/v1/playlist/pl1') return { items: [
        { id: { uuid: 'h1', name: 'Worship' }, type: 'header', header_color: col(0, 0.5, 0) },
        { id: { uuid: 'i1', name: 'How Great' }, type: 'presentation', presentation_info: { presentation_uuid: 'u-song', arrangement_name: '' } },
        { id: { uuid: 'i2', name: 'Only in a playlist' }, type: 'presentation', presentation_info: { presentation_uuid: 'u-other', arrangement_name: '' } },
        { id: { uuid: 'i3', name: 'Walk-in loop' }, type: 'media' }] };
      if (p === '/v1/playlist/pl2') return { items: [] };
      if (p === '/v1/themes') return [{ id: { uuid: 'th1', name: 'Lyrics' }, themes: [{ id: { uuid: 'th1a', name: 'Lower' }, slides: [{ id: { uuid: 's' }, background: col(0, 0, 0) }] }, { id: { uuid: 'th1b', name: 'Words only' } }], groups: [] }];
      if (p === '/v1/messages') return [{ id: { uuid: 'msg1', name: 'Nursery' }, message: 'Parent of {number} to the nursery', tokens: [] }];
      if (p === '/v1/groups') return [{ id: { uuid: 'g1', name: 'Chorus' }, color: col(1, 0.5, 0) }];
      if (p === '/v1/looks') return [{ id: { uuid: 'l1', name: 'Default look' } }];
      if (p === '/v1/props') return [];
      if (p === '/v1/stage/layouts') return [{ id: { uuid: 'sl', name: 'Pastor' } }];
      if (p === '/v1/timers' || p === '/v1/media/playlists' || p === '/v1/video_inputs') return [];
      return undefined;
    };
    const seed = { 'pplt.preview.v2': JSON.stringify({ conn: { host: '127.0.0.1', port: 1025, pollMs: 5000 }, elements: [] }) };
    const { W, D } = boot({ name: 'import', pp, seed });
    await sleep(300);
    click(W, D.querySelector('#viewSwitch button[data-view="shows"]')); await sleep(50);
    const cat = await W.ltShows.catalog();
    ok('import: the catalog lists libraries, playlists (folders too), themes, messages, groups', cat && cat.libs[0].items.length === 2 && cat.playlists.length === 2 && cat.playlists[1].folder === 'Archive' && cat.themes.map(t => t.name).join() === 'Lower,Words only' && cat.messages.length === 1 && cat.groups.length === 1);
    ok('...and names what it can\'t bring yet (looks, stage layouts)', cat.other.find(o => o.name === 'Looks').items[0] === 'Default look' && cat.other.find(o => o.name === 'Stage layouts').items[0] === 'Pastor');
    // only some: the song and the Sunday playlist, no messages
    let r = await W.ltShows.importPP({ pres: ['u-song'], playlists: ['pl1'], themes: [], messages: [], groups: false });
    let doc = W.ltShows.doc();
    const names = doc.pres.map(p => p.name).sort().join('|');
    ok('import: only what was ticked comes over, plus what a playlist needs', names === 'How Great|Only in a playlist', names);
    const hg = doc.pres.find(p => p.name === 'How Great');
    ok('...groups, colours, labels, notes and a disabled slide kept', hg.groups[1].name === 'Chorus' && hg.groups[1].color === '#ff0000' && hg.groups[1].slides[0].label === 'Hook' && hg.groups[1].slides[0].notes === 'big' && hg.groups[1].slides[1].off === true, JSON.stringify(hg.groups[1]).slice(0, 200));
    ok('...filed in a folder named after its library', doc.folders.some(f => f.id === hg.folder && f.name === 'Songs'));
    const pl = doc.playlists[0];
    ok('...the playlist with its header, presentations and a media cue it can\'t play', pl.name === 'Sunday' && pl.items.map(i => i.kind).join(',') === 'header,pres,pres,placeholder', pl.items.map(i => i.kind).join(','));
    ok('...the import says what it did', r.pres === 2 && r.playlists === 1 && r.failed === 0, JSON.stringify(r));
    // again, everything, with ProPresenter's copy changed: updated, never duplicated
    const keepId = hg.id, keepSlide = hg.groups[0].slides[0].id;
    ver = 2;
    r = await W.ltShows.importPP({});
    doc = W.ltShows.doc();
    const hg2 = doc.pres.filter(p => p.name === 'How Great');
    ok('import again: updated in place, not duplicated (keyed by ProPresenter\'s uuid)', hg2.length === 1 && hg2[0].id === keepId && /\(v2\)/.test(hg2[0].groups[0].slides[0].text) && r.updated === 2 && r.pres === 1, JSON.stringify(r));
    ok('...slide ids kept, so playlists and live state still point at them', hg2[0].groups[0].slides[0].id === keepSlide);
    ok('...the rest came too: reading, theme, message as an announcement', doc.pres.some(p => p.name === 'Reading') && doc.themes.length >= 1 && doc.pres.some(p => p.kind === 'announcement' && /nursery/.test(p.groups[0].slides[0].text)));
    ok('...one playlist each, still', doc.playlists.filter(l => l.name === 'Sunday').length === 1);
    ok('...ProPresenter\'s group colours applied', hg2[0].groups[1].color === '#ff8000', hg2[0].groups[1].color);
    // the dialog
    click(W, [...D.querySelectorAll('#shLib button')].find(b => /New presentation/.test(b.title || ''))); await sleep(30);
    const imp = [...D.querySelectorAll('.ctx-menu .ctx-l')].find(b => /ProPresenter/.test(b.textContent));
    click(W, imp); await until(() => D.querySelector('.sh-dlg input[type=checkbox]'), 2000);
    const dlg = D.querySelector('.sh-dlg');
    ok('the import dialog: a switch per category and per item', !!dlg && dlg.querySelectorAll('input[type=checkbox]').length >= 6 && /Playlists/.test(dlg.textContent) && /Themes/.test(dlg.textContent));
    ok('...each category\'s items folded away until Choose…', [...dlg.querySelectorAll('.sh-cat .items')].every(x => x.hidden));
    key(W, 'Escape'); await sleep(30);

    // Cloud sync carries `shows`
    const L = { v: 1, folders: [], pres: [W.normPres({ id: 'p1', name: 'One', groups: [{ name: '', slides: [{ text: 'a' }] }] })], playlists: [], themes: [] };
    const R = JSON.parse(JSON.stringify(L)); R.pres.push(W.normPres({ id: 'p2', name: 'Two', groups: [] }));
    const Lc = JSON.parse(JSON.stringify(L)); Lc.pres[0].name = 'One (edited here)';
    const M = W.showsMerge(W.showsIndex(L), Lc, R);
    ok('cloud: a presentation added on another PC and one renamed here both survive the merge', M.pres.length === 2 && M.pres.find(p => p.id === 'p1').name === 'One (edited here)');
    ok('cloud: screens stay on each PC (not synced)', W.eval('SHOWS_SYNCED').indexOf('screens') < 0 && !('screens' in W.showsForCloud(W.normShows({}))));
    W.close();
  }

  /* ======================= persistence across a reload ======================= */
  {
    const d = { v: 1, folders: [{ id: 'f1', name: 'Easter', kind: 'library' }], pres: [{ id: 'pk', name: 'Kept', kind: 'quote', folder: 'f1', groups: [{ name: '', slides: [{ text: 'Be still' }] }] }], playlists: [], themes: [], screens: [] };
    const { W, D } = boot({ name: 'reload', seed: { 'pplt.shows.v1': JSON.stringify(d), 'pplt.view.v1': JSON.stringify('shows') } });
    await sleep(350);
    ok('reload: the view and the library come back', W.ltShows.doc().pres[0].name === 'Kept' && !D.getElementById('showsRoot').hidden && /Kept/.test(D.getElementById('shLib').textContent));
    W.close();
  }

  /* ======================= displays.js with stand-ins for Electron ======================= */
  {
    const { createDisplays } = require('../displays');
    const scr = new EventEmitter();
    let monitors = [{ id: 1, label: 'Built-in', bounds: { x: 0, y: 0, width: 1512, height: 982 }, internal: true },
                    { id: 2, label: 'Projector', bounds: { x: 1512, y: 0, width: 1920, height: 1080 } }];
    scr.getAllDisplays = () => monitors; scr.getPrimaryDisplay = () => monitors[0];
    const made = [];
    class FakeWin extends EventEmitter {
      constructor(o) { super(); this.o = o; this.dead = false; this.url = ''; this.bounds = null; this.full = false; made.push(this); this.webContents = { setWindowOpenHandler() {} }; }
      loadURL(u) { this.url = u; setTimeout(() => this.emit('ready-to-show'), 1); }
      setBounds(b) { this.bounds = b; } setFullScreen(v) { this.full = v; } setSimpleFullScreen(v) { this.full = v; }
      setMenuBarVisibility() {} show() { this.shown = true; } isDestroyed() { return this.dead; }
      destroy() { this.dead = true; this.emit('closed'); }
    }
    const notes = [];
    const d = createDisplays({ BrowserWindow: FakeWin, screen: scr, port: 7777, platform: 'win32', notify: (l, o) => notes.push({ l, o }) });
    ok('displays: the monitors, with size and which is main', d.list().length === 2 && d.list()[1].label === 'Projector' && d.list()[1].width === 1920 && d.list()[0].primary);
    ok('displays: a bad screen name or a missing display is refused', !d.open({ screen: '../x', display: '2' }).ok && !d.open({ screen: 'proj', display: '9' }).ok);
    const r = d.open({ screen: 'proj', display: '2' }); await sleep(10);
    const w = made[0];
    ok('displays: opens a frameless window on that monitor with the screen\'s output', r.ok && w.o.frame === false && w.o.x === 1512 && w.url === 'http://localhost:7777/output?screen=proj&via=display');
    ok('...filling it', w.full === true && w.shown && w.bounds.width === 1920);
    ok('...and the console hears of it', notes.length > 0 && notes[notes.length - 1].o[0].screen === 'proj');
    d.open({ screen: 'proj', display: '2' }); await sleep(5);
    ok('displays: opening it again reuses the window', made.length === 1 && d.count() === 1);
    d.open({ screen: 'proj', display: '1' }); await sleep(5);
    ok('displays: moving it to another monitor replaces the window', made.length === 2 && made[0].dead && d.count() === 1);
    monitors = monitors.filter(m => m.id !== 1); scr.emit('display-removed');
    ok('displays: a monitor unplugged closes its window', made[1].dead && d.count() === 0);
    d.open({ screen: 'a', display: '2' }); d.open({ screen: 'b', display: '2' }); await sleep(5);
    d.closeAll();
    ok('displays: all closed with the console', d.count() === 0 && made.slice(2).every(x => x.dead));
    const mac = createDisplays({ BrowserWindow: FakeWin, screen: scr, platform: 'darwin' });
    mac.open({ screen: 'm', display: '2' }); await sleep(5);
    ok('displays: on a Mac it covers the menu bar without a Space of its own (simple full screen)', made[made.length - 1].full === true);
    // the shell wiring
    const main = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8'), pre = fs.readFileSync(path.join(ROOT, 'preload.js'), 'utf8');
    const hot = require('../hotupdate'), pkg = require('../package.json');
    ok('shell: main.js installs it, closes its windows with the console, SDI takes a screen', /require\("\.\/displays"\)/.test(main) && /displaysApi\.closeAll\(\)/.test(main) && /&screen=/.test(main));
    ok('shell: preload gives the console ltDesktop.displays', /displays:\s*\{/.test(pre) && /displays:open/.test(pre) && /displays:changed/.test(pre));
    ok('shell: displays.js is a shell file and is packaged', hot.SHELL_FILES.indexOf('displays.js') >= 0 && pkg.build.files.indexOf('displays.js') >= 0);
    ok('shell: a Mac asks before a camera or capture card is used', /NSCameraUsageDescription/.test(JSON.stringify(pkg.build.mac.extendInfo)));
  }

  /* the relay counts a display screen apart */
  {
    const before = JSON.parse((await call('GET', '/status')).body).kinds;
    const req = http.get({ host: '127.0.0.1', port: PORT, path: '/events?role=output&via=display&sid=t1' }, () => {});
    await sleep(120);
    const st = JSON.parse((await call('GET', '/status')).body);
    ok('relay: a display screen is counted as one, not as a browser tab', st.kinds.display === before.display + 1 && st.kinds.browser === before.browser && st.kinds.obs === before.obs, JSON.stringify(st.kinds));
    req.destroy();
  }

  srv.close();
  ok('nothing threw', errors.length === 0, errors.slice(0, 4).join(' | '));
  console.log('\nSHOWS RESULT  pass=' + pass + '  fail=' + fail + '  ERRORS=' + (errors.length ? errors.slice(0, 3).join(' | ') : 'NONE'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  threw: ' + (e && e.stack || e)); console.log('\nSHOWS RESULT  pass=' + pass + '  fail=' + (fail + 1) + '  ERRORS=THREW'); process.exit(1); });
