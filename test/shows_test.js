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
const { clicks } = require('./_settings');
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
    const outText = () => [...O.D.body.children].filter(e => e.tagName !== 'SCRIPT').map(e => e.textContent).join(' ');   // what is shown, not the page's own code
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
    clicks(W, true); await sleep(40);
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
    ok('...and the output shows ProPresenter\'s slide', await until(() => /Sermon point one/.test(outText()) || outText().indexOf('Twas grace') < 0, 3000));

    // Undo
    const n0 = W.ltShows.doc().pres.length;
    click(W, [...D.querySelectorAll('#shLib button')].find(b => (b.title || '').match(/New presentation/))); await sleep(40);
    const menu = D.querySelector('.ctx-menu');
    const songItem = menu && [...menu.querySelectorAll('.ctx-l')].find(b => b.textContent.trim() === 'Song');
    click(W, songItem); await sleep(50);
    ok('+ → Song adds a presentation (and asks for its name)', W.ltShows.doc().pres.length === n0 + 1);
    await sleep(60); key(W, 'Escape'); await sleep(40);
    ok('...Escape there: nothing is made after all', W.ltShows.doc().pres.length === n0 && !D.querySelector('.lt-ask'));
    click(W, [...D.querySelectorAll('#shLib button')].find(b => (b.title || '').match(/New presentation/))); await sleep(40);
    click(W, [...D.querySelectorAll('.ctx-menu .ctx-l')].find(b => b.textContent.trim() === 'Song')); await sleep(110);
    key(W, 'Enter'); await sleep(40);
    ok('...Enter keeps it', W.ltShows.doc().pres.length === n0 + 1 && !D.querySelector('.lt-ask'));
    key(W, 'z', { ctrlKey: true }); await sleep(40);
    ok('Ctrl+Z takes it away again', W.ltShows.doc().pres.length === n0);

    // persistence
    const saved = JSON.parse(W.localStorage.getItem('pplt.shows.v1'));
    ok('the library is kept in localStorage (pplt.shows.v1)', saved && saved.pres.length === n0 && saved.pres[0].name === 'Amazing Grace');

    // the slide editor: Builder with the slide's layers on Preview, then back
    const ed = W.ltShows.doc().pres[0], edSlide = ed.groups[0].slides[0];
    const pvBefore = W.localStorage.getItem('pplt.preview.v2');
    W.ltShows.editLayers(ed.id, edSlide.id); await sleep(200);      // (long enough for the sweep of the hover tips: the check below needs it)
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
    ok('back in Builder, Program is home again', !!D.querySelector('#bSide #pgMon') && !D.querySelector('#shMons #pgMon') && D.getElementById('showsRoot').hidden);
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
    click(W, [...D.querySelectorAll('.ctx-menu .ctx-l')].find(b => b.textContent.trim() === 'Import')); await sleep(60);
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

  /* ======================= Shows under use: what used to go wrong ======================= */
  {
    const DOC = { v: 1, folders: [{ id: 'fw', name: 'Worship', kind: 'library' }],
      pres: [
        { id: 'pa', name: 'Song A', kind: 'song', folder: 'fw', groups: [
          { id: 'av', name: 'Verse 1', slides: [{ id: 'a1', text: 'verse one' }, { id: 'a2', text: 'verse two' }] },
          { id: 'ac', name: 'Chorus', slides: [{ id: 'a3', text: 'the chorus' }] },
          { id: 'ab', name: 'Bridge', slides: [{ id: 'a4', text: 'the bridge' }] }],
          arrs: [{ id: 'aa', name: 'Sunday', order: ['av', 'ac', 'ab', 'ac'] }], arr: 'aa' },
        { id: 'pb', name: 'Reading B', kind: 'scripture', folder: '', groups: [{ id: 'bg', name: '', slides: [{ id: 'b1', text: 'Luke 2:8 shepherds' }, { id: 'b2', text: 'Luke 2:10 fear not' }] }] },
        { id: 'pc', name: 'Quote C', kind: 'quote', folder: '', groups: [{ id: 'cg', name: '', slides: [{ id: 'c1', text: 'a quote' }] }] }],
      playlists: [{ id: 'l1', name: 'Christmas Eve', items: [
        { id: 'i1', kind: 'header', name: 'Worship' }, { id: 'i2', kind: 'pres', ref: 'pa', arr: '' }, { id: 'i3', kind: 'pres', ref: 'pb' },
        { id: 'i4', kind: 'media', name: 'Candles', media: { src: '/bin/c.mp4', type: 'video', name: 'Candles' } }, { id: 'i5', kind: 'pres', ref: 'pa', arr: '*' }, { id: 'i6', kind: 'placeholder', name: 'To come' }] }],
      themes: [], screens: [{ id: 'main', show: { lower: true, slides: 'auto', media: true } }] };
    const P = { text: '', messages: false, uuid: 'deck', group: 'Sermon' };
    const pp = (p) => {
      if (p === '/v1/status/slide') return { current: { text: P.text }, next: { text: '' } };
      if (p === '/v1/status/layers') return { slide: !!P.text, media: false, props: false, messages: P.messages, announcements: false, audio: false, video_input: false };
      if (p === '/v1/presentation/active') return P.text ? { presentation: { id: { uuid: P.uuid }, groups: [{ name: P.group, slides: [{ label: '' }] }] } } : { presentation: null };
      if (p === '/v1/presentation/slide_index') return { presentation_index: { index: 0, presentation_id: { uuid: P.uuid } } };
      if (p === '/v1/groups') return [];
      return undefined;
    };
    const look = JSON.stringify({ conn: { host: '127.0.0.1', port: 1025, pollMs: 80 }, elements: [] });
    const seed = { 'pplt.preview.v2': look, 'pplt.program.v2': look, 'pplt.shows.v1': JSON.stringify(DOC), 'pplt.view.v1': JSON.stringify('shows') };
    await call('POST', '/show', '{}').catch(() => {});
    const { W, D } = boot({ name: 'use', pp, seed, sse: false });
    await sleep(400);
    const T = W.ltShows, tiles = () => [...(D.querySelector('#shGrid .sh-sec.act') || D.getElementById('shGrid')).querySelectorAll('.sh-tile')], cls = (c) => tiles().map((t, i) => t.classList.contains(c) ? i : -1).filter(i => i >= 0).join();
    const say = () => T.state().slide && T.state().slide.text, toast = () => (D.getElementById('shToast') || {}).textContent || '';
    const type = (n, v) => { n.focus(); n.value = v; n.dispatchEvent(new W.Event('input', { bubbles: true })); };
    const libRow = (id) => D.querySelector('#shList .sh-row[data-pres="' + id + '"]'), item = (id) => D.querySelector('#shList .sh-row[data-item="' + id + '"]');
    const menuPick = (re) => { const it = [...D.querySelectorAll('.ctx-menu .ctx-l')].find(x => re.test(x.textContent)); click(W, it); return !!it; };

    // ProPresenter's other layers don't take air; its slide moving on does
    P.text = 'Announcement loop'; await until(() => /ProPresenter/.test(D.getElementById('shPos').textContent), 2500);
    T.open('pa'); await sleep(20); click(W, tiles()[0]); await sleep(300);
    P.messages = true; await sleep(400);
    ok('air: a message put up in ProPresenter (same slide) leaves the Shows slide on air', T.src() === 'shows' && say() === 'verse one', T.src());
    P.messages = false; await sleep(250);
    ok('air: ...and so does taking it down', T.src() === 'shows' && T.live().slide === 'a1');

    // a chorus that comes round twice: one is live, one is selected, → goes on from that one
    click(W, tiles()[4]); await sleep(30);
    ok('a chorus sung twice: only the one clicked is live and selected', cls('live') === '4' && cls('sel') === '4', cls('live') + ' / ' + cls('sel'));
    ok('...at the end of the song nothing is marked next', cls('next') === '' && /End of Song A/.test(D.getElementById('shNext').textContent), D.getElementById('shNext').textContent);
    click(W, tiles()[2]); await sleep(20); key(W, 'ArrowRight'); await sleep(20);
    ok('...the first one goes on to the bridge', say() === 'the bridge' && cls('live') === '3' && cls('next') === '4');

    // editing the song that is on air
    click(W, tiles()[1]); await sleep(20);
    let seq0 = T.state().seq; type(D.getElementById('shText'), 'verse two, fixed'); await sleep(450);
    ok('a word fixed on the live slide goes out by itself, with no transition', say() === 'verse two, fixed' && T.state().seq > seq0 && T.state().tx.type === 'cut' && T.live().idx === 1);
    ok('...the tile shows it, still live, and the cursor stays in the box', /fixed/.test(tiles()[1].textContent) && cls('live') === '1' && D.activeElement === D.getElementById('shText'));
    key(W, 'Escape'); D.getElementById('shText').dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await sleep(10);
    ok('Esc leaves the box, so the arrow keys work the slides again', D.activeElement !== D.getElementById('shText'));
    let d = T.doc(); d.pres[0].groups[0].slides.unshift({ id: 'a0', text: 'a new first slide' }); T.set(d); await sleep(20);
    ok('a slide added before the live one: the live mark and Next move with it', cls('live') === '2' && cls('next') === '3' && T.live().idx === 2, cls('live') + ' / ' + cls('next'));
    tiles()[2].dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 })); menuPick(/^Delete slide/); await sleep(20);
    ok('the live slide deleted: it stays on air, → goes to the one after it', say() === 'verse two, fixed' && T.next().slide === 'a3' && /Deleted slide/.test(D.getElementById('shPos').textContent), JSON.stringify(T.next()));
    ok('...with Undo offered in the message', /Slide deleted/.test(toast()) && !!D.querySelector('#shToast .btn'));
    click(W, D.querySelector('#shToast .btn')); await sleep(20);
    ok('...Undo puts it back, live again in its place', cls('live') === '2' && T.live().at === 'a2' && !toast());

    // opening something to look at changes nothing
    const before = W.localStorage.getItem('pplt.shows.v1');
    click(W, libRow('pb')); await sleep(20); click(W, libRow('pa')); await sleep(450);
    ok('opening a presentation writes nothing to the library', W.localStorage.getItem('pplt.shows.v1') === before);
    ok('...and opens it at the slide that is live', cls('sel') === '2' && T.live().slide === 'a2');

    // playlists: each place keeps its own order, and → runs on through the list
    const plist = (id) => D.querySelector('#shTree .sh-row[data-list="' + id + '"]'), air = () => [...D.querySelectorAll('#shLib .airing')].map(r => r.dataset.item || r.dataset.list || r.dataset.pres).join();
    click(W, plist('l1')); await sleep(20);
    ok('a playlist opens under the lists, with its header, songs, cue and placeholder', D.querySelectorAll('#shList .sh-plist .sh-row').length === 7, D.querySelectorAll('#shList .sh-plist .sh-row').length);
    ok('...and the middle shows all of it, end to end', [...D.querySelectorAll('#shGrid > .sh-sec')].map(s => s.className.match(/sh-sec (\w+)/)[1]).join() === 'header,pres,pres,media,pres,placeholder', [...D.querySelectorAll('#shGrid > .sh-sec')].map(s => s.className).join());
    click(W, item('i5')); await sleep(20);
    ok('the same song twice in a playlist: here in "All groups in order", four slides and the added one', tiles().length === 5, tiles().length);
    click(W, item('i2')); await sleep(20);
    ok('...and there in its own arrangement', tiles().length === 6, tiles().length);
    click(W, tiles()[5]); await sleep(20);
    ok('the playlist and the item on air are marked, once', air().split(',').sort().join() === 'i2,l1', air());
    ok('...in the middle too: only the place it is played from, not the same song further down', D.querySelectorAll('#shGrid .sh-tile.live').length === 1 && D.querySelectorAll('#shGrid .sh-sec.airing').length === 1 && D.querySelector('#shGrid .sh-sec.airing').dataset.sec === 'i2');
    ok('past the song\'s end, Next is the reading', /Next: Reading B/.test(D.getElementById('shNext').textContent), D.getElementById('shNext').textContent);
    key(W, 'ArrowRight'); await sleep(20);
    ok('...→ goes there, and its slides open', say() === 'Luke 2:8 shepherds' && T.ui().pres === 'pb' && T.ui().listItem === 'i3' && cls('live') === '0');
    // the list is changed while it runs
    d = T.doc(); { const it = d.playlists[0].items; it.splice(1, 0, it.splice(2, 1)[0]); } T.sync(W.showsForCloud(d)); await sleep(20);
    ok('the running order changed on another computer: the live item is followed', T.live().itemAt === 1 && item('i3').classList.contains('airing'));
    key(W, 'ArrowRight'); await sleep(10); key(W, 'ArrowRight'); await sleep(20);
    ok('...and → goes on to what comes after it now', T.live().item === 'i2' && say() === 'a new first slide', T.live().item + ' ' + say());
    d = T.doc(); { const it = d.playlists[0].items; it.splice(2, 0, it.splice(1, 1)[0]); } T.set(d); await sleep(20);
    T.go('pb', 1, { list: 'l1', item: 'i3', arr: '' }); await sleep(10); key(W, 'ArrowRight'); await sleep(20);
    ok('a media cue in its turn: the background goes up, the cue is marked, and so is the reading whose slide is still up over it', T.state().bg && T.state().bg.src === '/bin/c.mp4' && item('i4').classList.contains('airing') && item('i3').classList.contains('airing') && !item('i2').classList.contains('airing'));
    key(W, 'F2'); await sleep(20);
    ok('F2 leaves the background up, and the header still says ON AIR', !T.state().slide && !!T.state().bg && D.getElementById('opAirTxt').textContent === 'ON AIR' && D.getElementById('shPos').textContent === 'On air: Background', D.getElementById('opAirTxt').textContent + ' ' + D.getElementById('shPos').textContent);
    key(W, 'F3'); await sleep(20);
    ok('...until the background goes too', !T.state().bg && D.getElementById('opAirTxt').textContent === 'STANDBY' && D.getElementById('shPos').textContent === 'Nothing on air', D.getElementById('opAirTxt').textContent + ' ' + D.getElementById('shPos').textContent);
    key(W, 'ArrowRight'); await sleep(20);
    ok('...then the next song, in the order set for that place', T.live().item === 'i5' && T.live().arr === '*' && tiles().length === 5);
    item('i5').dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 }));
    menuPick(/^Remove from playlist/); await sleep(20);
    ok('taking an item out of the playlist asks nothing and offers Undo', T.doc().playlists[0].items.length === 5 && /Removed “Song A”/.test(toast()) && T.doc().pres.length === 3, toast());
    key(W, 'z', { ctrlKey: true }); await sleep(20);
    ok('...Ctrl+Z puts it back where it was', T.doc().playlists[0].items[4].id === 'i5');

    // drag and drop: a presentation into a playlist, a slide along the row
    const drag = (from, to, x) => { const ev = (t) => { const e = new W.MouseEvent(t, { bubbles: true, cancelable: true, clientX: x || 0 }); return e; };
      from.dispatchEvent(ev('dragstart')); to.dispatchEvent(ev('dragover')); to.dispatchEvent(ev('drop')); from.dispatchEvent(ev('dragend')); };
    drag(item('i6'), item('i2')); await sleep(20);
    ok('an item dragged onto another goes before it', T.doc().playlists[0].items.map(i => i.id).join() === 'i1,i6,i2,i3,i4,i5', T.doc().playlists[0].items.map(i => i.id).join());
    drag(item('i6'), D.querySelector('#shList .addr')); await sleep(20);
    ok('...and onto the last row, to the end', T.doc().playlists[0].items.map(i => i.id).join() === 'i1,i2,i3,i4,i5,i6');
    click(W, D.querySelector('#shTree .sh-row[data-folder="*"]')); await sleep(20);
    ok('the library listed on the left leaves the playlist in the middle', !!libRow('pc') && !!D.querySelector('#shGrid .sh-sec[data-sec="i2"]'));
    { const row = libRow('pc'), ev = (t) => new W.MouseEvent(t, { bubbles: true, cancelable: true }); row.dispatchEvent(ev('dragstart'));
      plist('l1').dispatchEvent(ev('dragover')); await sleep(520);
      const add = D.querySelector('#shList .addr'); ok('a presentation held over a playlist opens it, still in hand', !!add && row.isConnected);
      add.dispatchEvent(ev('dragover')); add.dispatchEvent(ev('drop')); row.dispatchEvent(ev('dragend')); await sleep(20);
      ok('...and drops into one', T.doc().playlists[0].items.length === 7 && T.doc().playlists[0].items[6].ref === 'pc' && !D.querySelector('.sh-hold')); }

    // the place kept in the lists
    click(W, D.querySelector('#shTree .sh-row[data-folder="*"]')); await sleep(20);
    const list = D.getElementById('shList'), sb = D.getElementById('shSearch'); list.scrollTop = 40;
    d = T.doc(); d.pres.push({ id: 'pz', name: 'From the other computer', groups: [{ slides: [{ text: 'z' }] }] });
    type(sb, 'song'); T.sync(W.showsForCloud(d)); await sleep(20);
    ok('a sync while searching: the box keeps its words and the cursor, the list its place', D.activeElement === sb && D.getElementById('shSearch') === sb && sb.value === 'song' && list.scrollTop === 40);
    sb.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await sleep(10);
    ok('...Esc empties the search first', sb.value === '' && T.ui().q === '');
    sb.blur();

    // a sync while the operator types a slide
    T.open('pc'); await sleep(20); const box = D.getElementById('shText'); type(box, 'a quote, being typed');
    d = T.doc(); d.pres.find(p => p.id === 'pa').name = 'Song A, renamed there'; T.sync(W.showsForCloud(d)); await sleep(20);
    ok('a sync while typing: the box, the cursor and the words stay', D.getElementById('shText') === box && D.activeElement === box && box.value === 'a quote, being typed');
    type(box, 'a quote, typed on'); await sleep(20);
    ok('...what is typed after it still lands on the slide', T.doc().pres.find(p => p.id === 'pc').groups[0].slides[0].text === 'a quote, typed on' && T.doc().pres.some(p => p.name === 'Song A, renamed there'));
    box.blur();
    // Undo takes back this computer's change, not the other's
    d = T.doc(); d.pres.push({ id: 'pq', name: 'Added there', groups: [{ slides: [{ text: 'q' }] }] }); T.sync(W.showsForCloud(d)); await sleep(20);
    T.undo(); await sleep(10); T.undo(); await sleep(20);
    ok('Undo after a sync takes back only what was done here', T.doc().pres.some(p => p.id === 'pq') && T.doc().pres.find(p => p.id === 'pc').groups[0].slides[0].text === 'a quote', T.doc().pres.find(p => p.id === 'pc').groups[0].slides[0].text);

    // "All groups in order" is what it says, whatever was used last
    T.open('pa'); await sleep(20);
    const sel = D.querySelector('#shGrid .sh-sh select'); ok('a song with arrangements: the title bar offers them', [...sel.options].map(o => o.textContent).join('|') === 'All groups in order|Sunday|New arrangement…', [...sel.options].map(o => o.textContent).join('|'));
    sel.value = ''; sel.dispatchEvent(new W.Event('change', { bubbles: true })); await sleep(20);
    ok('...All groups in order plays each once', tiles().length === 5 && T.doc().pres[0].arr === '');
    T.open('pb'); await sleep(20);
    ok('a presentation with one group has no order to choose', !D.querySelector('#shGrid .sh-sh select') && !!D.querySelector('#shGrid .sh-sh'));

    // delete the presentation that is live
    T.open('pc'); click(W, tiles()[0]); await sleep(20);
    libRow('pc') || click(W, D.querySelector('#shTree .sh-row[data-folder="*"]')); await sleep(20);
    libRow('pc').dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 })); menuPick(/^Delete presentation/); await sleep(20);
    ok('deleting the presentation on air leaves its words up', say() === 'a quote' && T.src() === 'shows' && !T.doc().pres.some(p => p.id === 'pc') && T.doc().playlists[0].items.length === 6);
    click(W, D.querySelector('#shToast .btn')); await sleep(20);
    ok('...Undo brings it back, in the playlist too', T.doc().pres.some(p => p.id === 'pc') && T.doc().playlists[0].items.length === 7);

    // no room to save: said, marked, and made good at the next save
    const set0 = W.Storage.prototype.setItem; let full = true;
    W.Storage.prototype.setItem = function (k, v) { if (full && k === 'pplt.shows.v1') { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; } return set0.call(this, k, v); };
    d = T.doc(); d.pres[0].name = 'Song A'; T.set(d); await sleep(20);
    const marked = W.localStorage.getItem('pplt.shows.unsaved');
    full = false; T.set(d); await sleep(20); W.Storage.prototype.setItem = set0;
    ok('a library too big to save here: marked, so a restart takes the cloud\'s copy, and unmarked once it saves', marked === '1' && W.localStorage.getItem('pplt.shows.unsaved') === null, marked);

    // a reload in the middle of a song goes on from where it was
    T.open('pa'); await sleep(10); T.go('pa', 1, { list: 'l1', item: 'i2', arr: '' }); await sleep(120);
    const kept = {}; for (let i = 0; i < W.localStorage.length; i++) { const k = W.localStorage.key(i); kept[k] = W.localStorage.getItem(k); }
    W.close();
    const B = boot({ name: 'reloaded', pp, seed: kept, sse: false }); await sleep(500);
    const R = B.W.ltShows;
    ok('the console reloaded with a slide on air: it is still marked live, at its place in the playlist', R.src() === 'shows' && R.live().slide === 'a1' && R.live().item === 'i2' && [...B.D.querySelectorAll('#shGrid .sh-tile')].some(t => t.classList.contains('live')), JSON.stringify([R.src(), R.live().slide, R.live().item]));
    key(B.W, 'ArrowRight'); await sleep(30);
    ok('...and → goes on to the next slide', R.state().slide.id === 'a2', R.state().slide && R.state().slide.id);

    // a projector that drops out comes back by itself
    B.W.close();
    const opened = []; let cb = null; const mon = [{ id: 1, label: 'Mac', width: 1512, height: 982, primary: true }, { id: 2, label: 'Projector', width: 1920, height: 1080 }];
    const DD = JSON.parse(JSON.stringify(DOC)); DD.screens.push({ id: 'proj', name: 'Sanctuary', kind: 'display', on: true, dest: { display: '2' }, show: { slides: 'theme' } });
    const Q = boot({ name: 'projector', pp, seed: Object.assign({}, seed, { 'pplt.shows.v1': JSON.stringify(DD) }), sse: false,
      before: (w) => { w.ltDesktop = { displays: { list: () => Promise.resolve(mon), open: (r) => { opened.push(r); return Promise.resolve({ ok: true }); }, close: () => Promise.resolve({ ok: true }), onChange: (f) => { cb = f; } } }; } });
    await until(() => opened.length === 1, 4000);
    ok('a display screen left open opens again with the app', opened.length === 1 && opened[0].screen === 'proj' && opened[0].display === '2', JSON.stringify(opened));
    cb(mon); await sleep(700); ok('...its own window opening is not a display coming back', opened.length === 1);
    cb(mon.slice(0, 1)); await sleep(30);
    ok('the projector drops out: the console says so', /Sanctuary lost its display/.test((Q.D.getElementById('shToast') || {}).textContent || ''));
    cb(mon); await until(() => opened.length === 2, 2000);
    ok('...and when it is back its window opens again', opened.length === 2 && opened[1].display === '2');
    Q.W.close();
  }

  /* ======================= what is on the tile is what goes up, and clears always clear ======================= */
  {
    const DOC = { v: 1, folders: [], pres: [
        { id: 'pa', name: 'Song A', kind: 'song', theme: 't1', groups: [{ id: 'av', name: 'Verse 1', slides: [{ id: 'a1', text: 'verse one' }, { id: 'a2', text: 'verse two' }] }, { id: 'ac', name: 'Chorus', slides: [{ id: 'a3', text: 'the chorus' }] }, { id: 'ab', name: 'Bridge', slides: [{ id: 'a4', text: 'the bridge' }] }],
          arrs: [{ id: 'aa', name: 'Chorus first', order: ['ac', 'av', 'ab'] }, { id: 'as', name: 'Short', order: ['av', 'ac'] }] },
        { id: 'pb', name: 'Reading B', kind: 'scripture', groups: [{ id: 'bg', name: '', slides: [{ id: 'b1', text: 'Luke 2:8 shepherds' }] }] }],
      playlists: [{ id: 'l1', name: 'Christmas Eve', items: [{ id: 'i2', kind: 'pres', ref: 'pa', arr: 'aa' }, { id: 'i3', kind: 'pres', ref: 'pb' }] }, { id: 'l2', name: 'Sunday', items: [{ id: 'j1', kind: 'pres', ref: 'pb' }] }],
      themes: [{ id: 't1', name: 'Gold' }], screens: [{ id: 'main', show: { lower: true, slides: 'auto', media: true } }] };
    const pp = (p) => p === '/v1/status/slide' ? { current: { text: '' }, next: { text: '' } } : p === '/v1/status/layers' ? { slide: false, media: false, props: false, messages: false, announcements: false, audio: false, video_input: false } : p === '/v1/presentation/active' ? { presentation: null } : p === '/v1/groups' ? [] : undefined;
    const T0 = boot({ name: 'tmp2' }); await sleep(150); const lk = T0.W.defaultConfig(), ly = T0.W.createElement('text'); ly.name = 'Lyrics'; ly.source = { kind: 'live' }; ly.anim = Object.assign({}, ly.anim, { durIn: 0, durOut: 0 });
    lk.elements = [ly]; lk.conn = Object.assign({}, lk.conn, { host: '127.0.0.1', port: 1025, pollMs: 80 }); const look = JSON.stringify(lk); T0.W.close();
    const seed = { 'pplt.preview.v2': look, 'pplt.program.v2': look, 'pplt.shows.v1': JSON.stringify(DOC), 'pplt.view.v1': JSON.stringify('shows') };
    await call('POST', '/show', '{}').catch(() => {});
    let { W, D } = boot({ name: 'sure', pp, seed, sse: false });
    await sleep(400);
    let T = W.ltShows; const tiles = () => [...(D.querySelector('#shGrid .sh-sec.act') || D.getElementById('shGrid')).querySelectorAll('.sh-tile')], say = () => T.state() && T.state().slide && T.state().slide.text;
    const lrow = (q) => D.querySelector('#shTree .sh-row[' + q + ']');
    const words = (t) => ((t.querySelector('.sh-th') || t).textContent || '').trim(), menuPick = (re) => { const it = [...D.querySelectorAll('.ctx-menu .ctx-l')].find(x => re.test(x.textContent)); click(W, it); };
    const row = (q) => D.querySelector('#shList .sh-row[' + q + ']'), stored = () => JSON.parse(W.localStorage.getItem('pplt.preview.v2')).elements.map(e => e.name).join();
    click(W, lrow('data-list="l1"')); await sleep(20);
    click(W, row('data-item="i2"')); await sleep(20);
    ok('a song in the order of its place in the playlist', /the chorus/.test(words(tiles()[0])), words(tiles()[0]));
    click(W, lrow('data-folder="*"')); await sleep(10); click(W, tiles()[0]); await sleep(20);
    ok('the library listed on the left: a click still puts up the slide that was clicked', say() === 'the chorus' && T.live().item === 'i2' && T.live().list === 'l1', say());
    click(W, lrow('data-list="l2"')); await sleep(10); click(W, tiles()[0]); await sleep(20);
    ok('another playlist opened: its own slides are shown and go up from it', say() === 'Luke 2:8 shepherds' && T.live().item === 'j1' && T.live().list === 'l2', say());
    click(W, lrow('data-list="l1"')); await sleep(10); click(W, row('data-item="i2"')); await sleep(10); click(W, tiles()[1]); await sleep(20);
    ok('...and back in the first one', say() === 'verse one' && T.live().item === 'i2', say());
    // its arrangement changed while it is live
    const sel = D.querySelector('#shGrid .sh-sec.act .sh-sh select'); sel.value = 'as'; sel.dispatchEvent(new W.Event('change', { bubbles: true })); await sleep(20);
    ok('its order changed while it is live: the live slide keeps its place in the new one, and Next follows what is shown', tiles()[0].classList.contains('live') && T.next().slide === 'a2' && tiles().length === 3, JSON.stringify(T.next()));
    T.go('pa', 1, { list: 'l1', item: 'i2', arr: 'as' }); await sleep(10);
    ok('...at the end of a group too', T.next().slide === 'a3', JSON.stringify(T.next()));
    // Group list left with the focus
    T.open('pa', { list: 'l1', item: 'i2' }); await sleep(20);
    const gl = [...D.querySelectorAll('#shInsp select')].find(x => [...x.options].some(o => o.textContent === 'Bridge')), was = JSON.stringify(T.doc().pres);
    gl.focus(); const kd = new W.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }); gl.dispatchEvent(kd); await sleep(20);
    ok('→ with a list still focused goes to the next slide and changes nothing', say() === 'the chorus' && kd.defaultPrevented && JSON.stringify(T.doc().pres) === was, say());
    const g2 = [...D.querySelectorAll('#shInsp select')][0]; g2.focus(); g2.dispatchEvent(new W.KeyboardEvent('keydown', { key: '1', bubbles: true, cancelable: true })); await sleep(20);
    ok('...and a group key jumps', say() === 'verse one' && JSON.stringify(T.doc().pres) === was, say());
    // deleted while it runs, then Undo
    T.go('pa', 2, { list: 'l1', item: 'i2', arr: 'as' }); await sleep(10);
    ok('at the end of the song, Next is the reading', T.next().item === 'i3');
    const l1 = lrow('data-list="l1"'); l1.dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 })); menuPick(/^Delete/); await sleep(20);
    { const y = [...D.querySelectorAll('.lt-ask button')].find(b => /Delete/.test(b.textContent)); if (y) { click(W, y); await sleep(20); } }
    ok('the running playlist deleted: nothing comes next, and the slide stays up', !T.doc().playlists.some(l => l.id === 'l1') && T.next() === null && say() === 'the chorus');
    T.undo(); await sleep(20);
    ok('...Undo: it carries on where it was', T.next() && T.next().item === 'i3', JSON.stringify(T.next()));
    let d = T.doc(); const gone = d.pres.shift(); T.set(d); await sleep(20);
    T.bg({ src: '/bin/x.png', type: 'image' }); await sleep(10);
    ok('the live song missing for a while (a sync): its words stay up in its theme', say() === 'the chorus' && !!T.state().themes.t1);
    d.pres.unshift(gone); T.set(d); await sleep(20);
    ok('...and back, it is live in its place', T.live().pres === 'pa' && T.live().slide === 'a3' && T.next().item === 'i3', JSON.stringify(T.next()));
    T.clear('bg');
    // Undo takes back what was typed here, never what a sync brought into the same song
    T.open('pa'); await sleep(20); click(W, tiles()[0]); await sleep(20);
    const box = D.getElementById('shText'), type = (v) => { box.focus(); box.value = v; box.dispatchEvent(new W.Event('input', { bubbles: true })); };
    type('verse one x'); d = T.doc(); d.pres[0].groups[1].slides[0].text = 'the chorus, fixed there'; T.sync(W.showsForCloud(d)); await sleep(10); type('verse one xy'); await sleep(10); T.undo(); await sleep(10);
    ok('typing across a sync: Undo leaves the other computer\'s fix alone', T.doc().pres[0].groups[1].slides[0].text === 'the chorus, fixed there' && T.doc().pres[0].groups[0].slides[0].text === 'verse one x', T.doc().pres[0].groups.map(g => g.slides[0].text).join('|'));
    box.blur();
    // screens are not Undo's business
    T.undo(); d = T.doc(); const names = () => T.doc().screens.map(s => s.name).join();
    T.screens(); await sleep(30); click(W, [...D.querySelectorAll('.sh-dlg button')].find(b => /Add screen/.test(b.textContent))); await sleep(10); menuPick(/^Room screen/); await sleep(30);
    const n1 = names(); click(W, [...D.querySelectorAll('.sh-dlg .df button')].find(b => b.textContent === 'Done')); await sleep(10);
    key(W, 'z', { ctrlKey: true }); await sleep(20);
    ok('Undo never touches the screens, and they are saved', T.doc().screens.length === 2 && names() === n1 && JSON.parse(W.localStorage.getItem('pplt.shows.v1')).screens.length === 2, names());
    // a slide designed in Builder, left by the view switch
    T.open('pa'); await sleep(10); T.editLayers('pa', 'a4'); await sleep(30);
    ok('Design in Builder: Preview holds the slide, its saved copy is still the look', !D.getElementById('shEdBar').hidden && stored() === 'Lyrics', stored());
    const pg = W.localStorage.getItem('pplt.program.v2'); click(W, D.getElementById('btnTrans')); await sleep(30);
    ok('...Take is refused: that design is not the look', W.localStorage.getItem('pplt.program.v2') === pg && /Save the slide/.test(D.querySelector('.tb-cap').textContent));
    click(W, D.querySelector('#viewSwitch [data-view="shows"]')); await sleep(30);
    ok('...left by the view switch: the look is back, and a slide only looked at is unchanged', !D.getElementById('shEdBar') && stored() === 'Lyrics' && !T.doc().pres[0].groups[2].slides[0].layers);
    T.editLayers('pa', 'a4'); await sleep(20); ok('...and it opens again', !!D.getElementById('shEdBar')); click(W, D.querySelector('#viewSwitch [data-view="shows"]')); await sleep(20);
    // Preview mode: Esc lets the waiting slide go
    clicks(W, true); await sleep(10); T.open('pa'); await sleep(10);
    const pvText = () => D.getElementById('pvMon').textContent; click(W, tiles()[3]); await sleep(30); const staged = /the bridge/.test(pvText()); key(W, 'Escape'); await sleep(30);
    ok('Click: Preview, then Esc: the waiting words leave Preview', staged && !/the bridge/.test(pvText()) && !T.live().pend, staged + ' ' + pvText().slice(0, 80));
    click(W, [...D.querySelectorAll('.sh-run .seg button')].find(b => b.textContent === 'On air')); await sleep(10);
    // cleared, then reloaded
    T.go('pa', 1); await sleep(10); key(W, 'F2'); { let was = ''; await until(() => { const now = W.localStorage.getItem('pplt.showlive.v1') || ''; const same = now && now === was; was = now; return same && !T.live().slide; }, 3000); await sleep(400); }      // written down before the page goes, also on a busy computer
    const kept = {}; for (let i = 0; i < W.localStorage.length; i++) { const k = W.localStorage.key(i); kept[k] = W.localStorage.getItem(k); } W.close();
    ({ W, D } = boot({ name: 'cleared', pp, seed: kept, sse: false })); await sleep(500); T = W.ltShows; await until(() => T.src() === 'shows' && T.next().slide === 'a3', 5000);
    ok('reloaded after F2: still clear, and → goes on from there', T.src() === 'shows' && !T.live().slide && T.next().slide === 'a3', JSON.stringify([T.src(), T.next()]));
    // the app restarted (an empty relay) with an OBS page still showing a slide
    const O = boot({ name: 'obs', url: 'http://localhost:7777/output', pp, sse: true, seed: { 'pplt.program.v2': look } }); await sleep(300); const { onAirText } = require('./_onair'), obs = () => onAirText(O.D, O.W, '#out-scaler'), mkMux = W.createSourceMux;
    T.go('pa', 0); await until(() => /verse one/.test(obs()), 2500); const up = obs();
    W.close(); await call('POST', '/show', '{}').catch(() => {});
    ({ W, D } = boot({ name: 'restarted', pp, seed: kept, sse: false })); await sleep(700);
    ok('the app restarted while OBS stayed open: OBS lets the old slide go, as the console says', /verse one/.test(up) && !/verse one/.test(obs()) && W.ltShows.src() === 'pp', up + ' -> ' + obs());
    // the page hears of ProPresenter's change after the console did
    const got = []; const M = P_mux(); M.pp('John 3:16', true, false, {}); M.show({ v: 1, seq: 1, src: 'shows', ev: 'slide', ppSig: M.ppSig(), slide: { id: 'x', text: 'song' } }); got.length = 0;
    M.show({ v: 1, seq: 2, src: 'pp', ev: 'pp', ppSig: '' });
    ok('ProPresenter cleared, this page not told yet: a clear, never the old verse', got.join() === '', got.join('|'));
    M.show({ v: 1, seq: 3, src: 'shows', ev: 'slide', ppSig: M.ppSig(), slide: { id: 'y', text: 'song 2' } }); got.length = 0; M.show({ v: 1, seq: 4, src: 'pp', ev: 'pp', ppSig: '["John 3:17","",""]' }); const none = got.length; M.pp('John 3:17', true, false, {});
    ok('...moved on: nothing until this page has the new verse', none === 0 && got.join() === 'John 3:17', none + ' ' + got.join('|'));
    M.show({ v: 1, seq: 5, src: 'shows', ev: 'slide', ppSig: M.ppSig(), slide: { id: 'z', text: 'song 3' } }); got.length = 0; M.show({ v: 1, seq: 6, src: 'pp', ev: 'pp', ppSig: null });
    ok('...and a restarted console leaves ProPresenter\'s live verse up', got.join() === 'John 3:17', got.join('|'));
    function P_mux() { return mkMux({ onSlide: (t) => got.push(t) }); }
    W.close(); O.W.close();
  }

  /* ======================= import: what is here is never lost ======================= */
  {
    let answer = {}, hold = null;
    const pp = (p) => {
      if (p === '/v1/libraries') return [{ id: { uuid: 'L', name: 'Songs' } }];
      if (p === '/v1/library/L') return { items: [{ uuid: 'u1', name: 'One' }, { uuid: 'u2', name: 'Two' }] };
      const m = /^\/v1\/presentation\/(.+)$/.exec(p); if (m) { if (hold) hold(); return answer[m[1]]; }
      if (p === '/v1/playlists' || p === '/v1/themes' || p === '/v1/messages' || p === '/v1/groups') return [];
      return undefined;
    };
    const G = (...g) => ({ presentation: { id: { uuid: 'x', name: 'One' }, groups: g.map(([name, ...sl]) => ({ name, slides: sl.map(text => ({ text })) })) } });
    const { W } = boot({ name: 'import2', pp, seed: { 'pplt.preview.v2': JSON.stringify({ conn: { host: '127.0.0.1', port: 1025, pollMs: 5000 }, elements: [] }), 'pplt.view.v1': JSON.stringify('shows') } });
    await sleep(300); const T = W.ltShows, ids = (p) => [].concat(...p.groups.map(g => g.slides.map(s => s.id)));
    answer = { u1: G(['Chorus', 'aa', 'bb'], ['Chorus', 'aa', 'cc']), u2: G(['', 'two']) };
    await T.importPP({}); await T.importPP({});
    let one = T.doc().pres.find(p => p.pp.uuid === 'u1'), all = ids(one);
    ok('importing twice, with two groups of one name: every slide keeps an id of its own', all.length === 4 && new Set(all).size === 4 && new Set(one.groups.map(g => g.id)).size === 2, all.join());
    // a background set here stays with its words when ProPresenter's copy gets a slide before it
    let d = T.doc(); d.pres.find(p => p.pp.uuid === 'u1').groups[0].slides[1].bg = { src: '/bin/k.png', type: 'image' }; T.set(d);
    answer.u1 = G(['Chorus', 'new', 'aa', 'bb'], ['Chorus', 'aa', 'cc']); await T.importPP({});
    one = T.doc().pres.find(p => p.pp.uuid === 'u1');
    ok('a slide added in ProPresenter: the background set here stays with its words', one.groups[0].slides.map(s => s.text + (s.bg ? '*' : '')).join() === 'new,aa,bb*', one.groups[0].slides.map(s => s.text + (s.bg ? '*' : '')).join());
    // half an answer
    const was = JSON.stringify(T.doc().pres);
    answer = { u1: { presentation: { id: { name: 'One' }, groups: [] } }, u2: { error: 'busy' } };
    const r = await T.importPP({});
    ok('ProPresenter answering with nothing in them: both left as they were, and counted', JSON.stringify(T.doc().pres) === was && r.failed === 2 && r.updated === 0, JSON.stringify(r));
    // stopped part-way, and something typed while it reads
    answer = { u1: G(['Chorus', 'changed']), u2: G(['', 'changed']) };
    let stop = false; hold = () => { stop = true; };
    const r2 = await T.importPP({ stopped: () => stop });
    ok('an import stopped part-way changes nothing', r2 === null && JSON.stringify(T.doc().pres) === was);
    hold = () => { hold = null; const x = T.doc(); x.pres.push({ id: 'mine', name: 'Made meanwhile', groups: [{ slides: [{ text: 'm' }] }] }); T.set(x); };
    await T.importPP({});
    ok('what is made while it reads is kept', T.doc().pres.some(p => p.id === 'mine') && T.doc().pres.find(p => p.pp && p.pp.uuid === 'u2').groups[0].slides[0].text === 'changed');
    T.undo();
    ok('one Undo takes the whole import back', T.doc().pres.find(p => p.pp && p.pp.uuid === 'u2').groups[0].slides[0].text === 'two');

    // lyrics as they really arrive
    const L = (t, o) => W.parseLyrics(t, o), names = (r) => r.groups.map(g => g.name).join('|'), words = (r) => r.groups.map(g => g.slides.map(s => s.text.replace(/\n/g, '/')).join('+')).join('|');
    let x = L('Verse 1\na b\n\nChorus\nc d\n\nVerse 2\ne\n\nChorus\nC, d!');
    ok('lyrics: a chorus typed out again is the same chorus, played again', names(x) === 'Verse 1|Chorus|Verse 2' && x.arrangement.length === 4, names(x));
    x = L('Verse\na b\n\nChorus\nc d\n\nChorus\nc d changed');
    ok('lyrics: ...but with other words it is kept as its own', words(x) === 'a b|c d|c d changed', words(x));
    x = L('Verse 1\nHe said unto them:\nGo and tell\n\nJoy:\nto the world');
    ok('lyrics: a line that only ends in a colon is words, not a heading', /He said unto them:\/Go and tell/.test(words(x)) && /Joy:/.test(words(x)), words(x));
    x = L('I love You Lord\nFor Your mercy never fails me\n\nChorus\nAll my life');
    ok('lyrics: a first verse with no heading is a verse, not a title', !x.title && /I love You Lord/.test(words(x)), x.title + ' / ' + words(x));
    x = L('one\n\n\u00a9 2020 Me\n\nfour\nfive\nsix\nseven\n\neight');
    ok('lyrics: a copyright line in the middle does not swallow what follows', /four\/five\/six\/seven/.test(words(x)) && /eight/.test(words(x)), words(x));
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
    { let wins = []; monitors = [{ id: 1, label: 'iMac', bounds: { x: 0, y: 0, width: 2560, height: 1440 }, internal: true, displayFrequency: 60 }, { id: 2, label: 'Main', bounds: { x: 2560, y: 0, width: 3840, height: 2160 }, displayFrequency: 29.97 }, { id: 3, label: 'Stage', bounds: { x: 0, y: 1440, width: 1920, height: 1080 }, displayFrequency: 60 }];
      const f = createDisplays({ BrowserWindow: FakeWin, screen: scr, fills: () => { if (wins === null) throw new Error('no'); return wins; } }), on = () => f.list().filter(x => x.pp).map(x => x.label).join();
      ok('displays: ProPresenter shows nowhere: none', on() === '' && f.list()[1].hz === 30); wins = [[100, 60, 1800, 1100, 0], [2560, 0, 3840, 2160, 25]]; ok('...its window lies over a whole display: that one', on() === 'Main'); wins = [[0, 0, 2560, 1440, 0], [2560, 0, 3840, 2160, 0]]; ok('...its own window fills the display with the menu bar: not that one', on() === 'Main'); wins = [[0, 0, 2560, 1440, 25], [0, 1440, 1920, 1080, 25], [2560, 0, 3840, 2160, 0]]; ok('...what lies above everything is an output, there too', on() === 'iMac,Stage'); wins = [[2560, 0, 3840, 1080, 25]]; ok('...half of one: no', on() === ''); wins = null; ok('...the Mac doesn\'t say: none', on() === ''); monitors = [monitors[1]]; }
    monitors = [{ id: 2, label: 'Projector', bounds: { x: 1512, y: 0, width: 1920, height: 1080 } }];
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
