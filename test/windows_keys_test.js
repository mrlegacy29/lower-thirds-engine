// WINDOWS AND THEIR KEYS, and what was hard to read or to find: Tab stays in the window that is on top, typed words are kept,
// Enter is the button meant for it, and the scrolling lyrics' new switch, its size note and its jumps.
//
// Checked here:
//   - Tab and Shift+Tab go round in the top window, whichever kind it is, and never to the page behind it; without one the page is as before;
//   - Paste lyrics and a chord sheet still have their words after Escape or a click beside them; Cancel and Make empty them;
//   - Enter in a one-line field presses the window's main button; a window that takes something away starts on the safe one;
//   - Paste lyrics: how the song looks on the stream, "Fills the screen" to begin with, in the same step for Undo;
//   - a group named "Empty Grave" is sung, "Blank 2" isn't, "Title: ..." still isn't;
//   - "Jumps go quickly": off in all that is saved, on in what is new, 400 ms at most, only for more than two slides;
//   - "Fly through": what comes back from behind the viewer fades in where it belongs, and a next slide is as it was;
//   - why the words are smaller than Size says; the Next picture fills its frame; the greeting stands under the OBS line;
//   - white words on red and the names of the macros can be read (4.5 to 1), here and on the phone; the small letters;
//   - the search of Settings knows the everyday words.
const fs = require('fs'), path = require('path'), { JSDOM } = require('jsdom'), { settings, done } = require('./_settings');
const MARK = '  let presets=loadPresets();', raw = fs.readFileSync(process.env.LT_HTML || path.join(__dirname, '..', 'lt.html'), 'utf8'), html = raw.replace(MARK, () => '  window.__ev=(c)=>eval(c);\n' + MARK);
let pass = 0, fail = 0; const errors = [], J = JSON.stringify, t0 = Date.now(), ok = (n, c, x) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || x === undefined ? '' : '   -> ' + J(x))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < (ms || 5000);) { let x = false; try { x = await f(); } catch (e) {} if (x) return true; await sleep(10); } return false; };
const part = async (name, f) => { try { await f(); } catch (e) { ok(name + ' ran to its end', false, String(e && e.message || e).slice(0, 200)); } };
const PRES = [{ id: 'pa', name: 'Song', kind: 'song', groups: [{ id: 'g1', name: 'Verse 1', slides: [{ id: 'a1', text: 'first words' }, { id: 'a2', text: 'second words' }] }] },
  { id: 'pb', name: 'Medley', kind: 'song', groups: [{ id: 'h0', name: 'Title', slides: [{ id: 'b0', text: 'Medley' }] }, { id: 'h1', name: 'Empty Grave', slides: [{ id: 'b1', text: 'The stone is gone' }, { id: 'b2', text: 'The cloths lie still' }] }, { id: 'h2', name: 'Blank 2', slides: [{ id: 'b3', text: 'not this one' }] }, { id: 'h3', name: 'Title: Living Hope', slides: [{ id: 'b4', text: 'nor this' }] }, { id: 'h4', name: 'Living Hope', slides: [{ id: 'b5', text: 'How great the distance' }] }] }];

async function boot(o) {
  o = o || {}; const S = {}, dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
    w.LT_PP_HOME = null; w.LT_SIGNIN = false; w.ResizeObserver = class { constructor(f) { this.f = f; } observe() {} disconnect() {} }; w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
    Object.defineProperty(w.navigator, 'platform', { value: 'MacIntel' }); w.confirm = () => false; w.alert = () => {}; w.requestAnimationFrame = (c) => setTimeout(c, 0);
    w.fetch = async (u) => { u = String(u); let j = {}; if (/\/bin$/.test(u)) j = { files: [], dir: '/x' }; if (/\/status$/.test(u)) j = { screens: {}, outputs: 0 }; return { ok: true, status: 200, json: () => Promise.resolve(j), text: () => Promise.resolve(J(j)) }; };
    w.HTMLCanvasElement.prototype.getContext = function () { return new Proxy({ measureText: () => ({ width: 100 }), createLinearGradient: () => ({ addColorStop() {} }) }, { get: (q, k) => (k in q ? q[k] : () => {}), set: () => true }); };
    w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; }; w.Element.prototype.scrollIntoView = () => {}; ['play', 'pause', 'load'].forEach(k => { w.HTMLMediaElement.prototype[k] = () => Promise.resolve(); });
    w.console.error = (...a) => { const m = a.join(' ').slice(0, 300); if (!/getContext|parse CSS/.test(m)) errors.push(m); }; w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message));
    const seed = Object.assign({ 'pplt.view.v1': 'shows', 'pplt.shows.v1': J({ v: 1, folders: [], themes: [], props: [], msgs: [], timers: [], macros: [], playlists: [], pres: PRES, screens: [{ id: 'main', name: 'Stream' }] }) }, o.seed); Object.keys(seed).forEach(k => { if (seed[k] != null) w.localStorage.setItem(k, seed[k]); });
  } }), W = dom.window, D = W.document; await until(() => W.ltShows && W.ltShows.doc()); await sleep(300);
  return Object.assign(S, { W, D, ev: (c) => W.__ev(c), $: (i) => D.getElementById(i), all: (s) => [...D.querySelectorAll(s)], wins: () => [...D.querySelectorAll('.lt-ask')], top: () => [...D.querySelectorAll('.lt-ask,.mb-back')].pop(),
    click: (n) => { if (!n) throw new Error('nothing to click'); n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })); }, key: (k, x, at) => { const e = new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, x)); (at || D.activeElement || D.body).dispatchEvent(e); return e.defaultPrevented; },
    type: (n, v) => { n.value = v; n.dispatchEvent(new W.Event('input', { bubbles: true })); }, btn: (t) => [...[...D.querySelectorAll('.lt-ask')].pop().querySelectorAll('button')].find(b => b.textContent.trim() === t) });
}
// what the browser does with Tab when nobody takes it: the next one in the page that can have it
const FOC = 'button,input,select,textarea,summary,a[href],[tabindex]';
const stops = (S) => [...S.D.querySelectorAll(FOC)].filter(n => n.tabIndex >= 0 && !n.disabled && !n.closest('[hidden]'));
function tab(S, back, l) {
  if (S.key('Tab', { shiftKey: !!back })) return; const at = S.D.activeElement, i = l.indexOf(at);
  const next = i >= 0 ? l[i + (back ? -1 : 1)] : back ? l.filter(n => at.compareDocumentPosition(n) & 2).pop() : l.find(n => at.compareDocumentPosition(n) & 4); if (next) next.focus(); else at.blur();
}
const out = (S, win, back, n) => { let o = 0; const l = stops(S); for (let i = 0; i < n; i++) { tab(S, back, l); if (!win.contains(S.D.activeElement)) o++; } return o; };
const shut = (S) => { for (let i = 0; i < 6 && S.top(); i++) S.key('Escape'); S.wins().forEach(n => n.remove()); };
// how well a color is read on another one
const lum = (h) => { const f = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4)); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; }, ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
const hex = (c) => { c = String(c).trim(); if (/^#[0-9a-f]{3}$/i.test(c)) return '#' + c.slice(1).split('').map(x => x + x).join(''); const m = /rgb\((\d+), ?(\d+), ?(\d+)/.exec(c); return m ? '#' + m.slice(1).map(x => (+x).toString(16).padStart(2, '0')).join('') : c; };

(async () => {
  const S = await boot(), { W, D, $, all, click, key, type, ev } = S;

  /* ---- Tab stays in the window on top ---- */
  await part('Tab', async () => {
    const kinds = [['a window of Shows', () => ev('shLyricsDialog()')], ['Settings', () => click($('btnSet'))], ['a question with a field', () => { ev('askText("A name","x")'); }], ['the Media bin', () => ev('openMediaBin({})')], ['a question with two buttons', () => { ev('ltBox("Take it out?\\n\\nIt goes.",[["Cancel",null],["Take it out",true,"danger"]],()=>{})'); }]];
    for (const [n, open] of kinds) { try { open(); } catch (e) { ok('Opens: ' + n, false, e.message); continue; } await sleep(30); const w = S.top(); if (!w) { ok('Opens: ' + n, false); continue; } const a = out(S, w, true, 25), b = out(S, w, false, 60); ok('Tab and Shift+Tab stay in ' + n, a + b === 0, [a, b]); shut(S); await sleep(10); }
    ev('shLyricsDialog()'); const under = S.top(); ev('shAskText("Save","Name","",()=>{})'); const w = S.top(); ok('Of two windows, in the one on top', w !== under && out(S, w, true, 12) + out(S, w, false, 12) === 0); shut(S);
    $('btnSet').focus(); ok('With no window the page has its Tab', !key('Tab')); ok('...and with one, in the middle of it, the browser does it itself', (() => { ev('shLyricsDialog()'); const q = S.top().querySelector('select'); q.focus(); const t = key('Tab'); shut(S); return !t; })());
    ev('shLyricsDialog()'); ok('A key that somebody has taken is left alone', (() => { const t = S.top(), i = t.querySelector('textarea'), f = (e) => { if (e.key === 'Tab') e.preventDefault(); }; i.addEventListener('keydown', f); i.focus(); key('Tab'); return D.activeElement === i; })()); shut(S); });

  /* ---- typed words are kept ---- */
  await part('Kept words', async () => {
    const open = () => { ev('shLyricsDialog()'); const t = S.top(); return [t.querySelector('input'), t.querySelector('textarea')]; };
    let [n, a] = open(); type(n, 'A new song'); type(a, 'one line\ntwo lines\n\nthree'); a.focus(); key('Escape'); ok('Escape shuts Paste lyrics', !S.top()); [n, a] = open(); ok('Opened again, the title and the words are there', n.value === 'A new song' && a.value === 'one line\ntwo lines\n\nthree', [n.value, a.value]); ok('...and it says so', /from before are still here/.test(S.top().textContent));
    { const back = S.top(); back.dispatchEvent(new W.MouseEvent('mousedown', { bubbles: true })); back.dispatchEvent(new W.MouseEvent('click', { bubbles: true })); } ok('So they are after a click beside it', !S.top() && open()[1].value.startsWith('one line')); click(S.btn('Cancel')); ok('Cancel empties it', open()[1].value === '' && !/from before/.test(S.top().textContent));
    { const t = S.top(); type(t.querySelector('input'), 'Made one'); type(t.querySelector('textarea'), 'some words'); click([...t.querySelectorAll('button')].find(b => /^Make/.test(b.textContent))); } await sleep(20); ok('Make makes it, and the next one starts empty', W.ltShows.doc().pres.some(p => p.name === 'Made one') && open()[1].value === ''); shut(S);
    ev('shChSheet(shDoc.pres.find(p=>p.id==="pa"))'); type(S.top().querySelector('textarea'), 'G   C\nfirst words'); key('Escape', {}, S.top().querySelector('textarea')); ev('shChSheet(shDoc.pres.find(p=>p.id==="pa"))'); ok('A chord sheet is kept the same way', S.top().querySelector('textarea').value === 'G   C\nfirst words', S.top().querySelector('textarea').value); ev('shChSheet(shDoc.pres.find(p=>p.id==="pb"))'); ok('...for its own song only', S.top().querySelector('textarea').value !== 'G   C\nfirst words'); shut(S); });

  /* ---- Enter, and the button that is the safe one ---- */
  await part('Enter', async () => {
    ev('shClrDialog()'); const t = S.top(), i = [...t.querySelectorAll('input')].find(x => /^(text|)$/.test(x.getAttribute('type') || '')); i.focus(); type(i, 'Words only'); const was = W.ltShows.doc().clears.length; key('Enter', {}, i); await sleep(10); ok('New clear button: Enter in its name makes it', W.ltShows.doc().clears.length === was + 1 && !t.isConnected); shut(S);
    ev('shLyricsDialog()'); { const a = S.top().querySelector('textarea'); type(S.top().querySelector('input'), 'Typed'); type(a, 'words'); a.focus(); const p = W.ltShows.doc().pres.length; key('Enter', {}, a); ok('Enter in the words is a new line, not Make', !!S.top() && W.ltShows.doc().pres.length === p); const n = S.top().querySelector('input'); n.focus(); key('Enter', { isComposing: true }, n); ok('...nor while letters are being put together', W.ltShows.doc().pres.length === p); key('Enter', {}, n); ok('...and in the title it is Make', W.ltShows.doc().pres.length === p + 1); } shut(S);
    ev('shAllOff()'); ok('"Switch every output off?" starts on Cancel', D.activeElement.textContent === 'Cancel', D.activeElement.textContent.slice(0, 40)); shut(S); });

  /* ---- a song's look, where it is made ---- */
  await part('On the stream', async () => {
    ev('shLyricsDialog()'); ok('With no template for songs there is no list', !$('shLyOn')); shut(S); ev('tplSmpAdd(true)'); ev('shLyricsDialog()'); const s = $('shLyOn'); ok('With one there is: Fills the screen first', !!s && s.selectedIndex === 0 && s.options[0].textContent === 'Fills the screen', s && [...s.options].map(o => o.textContent)); if (!s) return shut(S);
    ok('...then the templates, by where they are', /^Low on the screen \(.+\)$/.test(s.options[1].textContent) && ![...s.options].some(o => /\(sample\)/.test(o.textContent)), [...s.options].map(o => o.textContent)); const mk = (n, i) => { ev('shLyricsDialog()'); const q = S.top(); type(q.querySelector('input'), n); type(q.querySelector('textarea'), 'some words'); if (i != null) { $('shLyOn').selectedIndex = i; $('shLyOn').dispatchEvent(new W.Event('change', { bubbles: true })); } click([...q.querySelectorAll('button')].find(b => /^Make/.test(b.textContent))); return W.ltShows.doc().pres.find(p => p.name === n); };
    shut(S); const a = mk('Plain'); ok('Left alone, a song is made as it always was', a && !(a.tp || []).length, a && a.tp); const n = W.ltShows.doc().pres.length, b = mk('Low', 1); ok('Chosen, the song has that template', b && b.tp && b.tp[0] === 'tpl-sample-lyrics', b && b.tp); ev('shLyricsDialog()'); ok('The next song starts with what was chosen last', $('shLyOn').selectedIndex === 1); shut(S); ev('shUndo()'); ok('One Undo takes the song and its link back', W.ltShows.doc().pres.length === n); });

  /* ---- what is sung ---- */
  await part('Sung', async () => {
    const l = ev('lySlides(shDoc.pres.find(p=>p.id==="pb")).map(e=>e.s.id)'); ok('A group named "Empty Grave" is sung', l.includes('b1') && l.includes('b2'), l); ok('..."Blank 2" and the title are not', !l.includes('b3') && !l.includes('b0') && !l.includes('b4') && l.includes('b5'), l);
    const t = ev('(l=>l.filter(x=>LY_SKIP.test(x)))')(['Blank', 'black', 'Empty', 'Blank slide', 'Blank slides', 'Black Slide 2', 'Blank (2)', 'Empty_3', 'Title', 'Title: Goodness of God', 'CCLI Song # 123', 'Copyright info', 'Logo', 'Credits', 'Empty Grave', 'Black as Night', 'Blank Page Song', 'Verse 1', 'Empty Hands 2']); ok('The names that are left out', J(t) === J(['Blank', 'black', 'Empty', 'Blank slide', 'Blank slides', 'Black Slide 2', 'Blank (2)', 'Empty_3', 'Title', 'Title: Goodness of God', 'CCLI Song # 123', 'Copyright info', 'Logo', 'Credits']), t); });

  /* ---- how the words move ---- */
  const host = D.createElement('div'); D.body.append(host); const many = Array.from({ length: 12 }, (_, i) => ({ t: 'line ' + i })), song = (at, l) => ({ id: 's', title: 's', on: true, song: true, at, l: l || many });
  const mover = (look) => { host.textContent = ''; const y = ev('createLyrics')(host); y.fit(1920, 1080); y.set(song(8), look); return { y, ms: () => host.querySelector('.ly').style.getPropertyValue('--ms'), l: () => [...host.querySelectorAll('.ly-l')], go: (at) => y.set(song(at), look) }; };
  await part('Jumps', async () => {
    { const m = mover({ k: 'stack', ms: 1000 }); m.go(2); ok('What is saved jumps as it did', m.ms() === '1000ms', m.ms()); m.y.stop(); } const m = mover({ k: 'stack', ms: 1000, jump: true }); m.go(7); ok('One or two slides: the usual time', m.ms() === '1000ms', m.ms()); m.go(5); ok('...two as well', m.ms() === '1000ms'); m.go(1); ok('More than two: 400 ms', m.ms() === '400ms', m.ms()); await sleep(560); ok('...and the next one is the usual again', m.ms() === '1000ms', m.ms()); m.go(9); m.go(10); ok('...at once, when it comes sooner', m.ms() === '1000ms'); m.y.stop();
    { const q = mover({ k: 'stack', ms: 300, jump: true }); q.go(1); ok('A quick one is not made slower', q.ms() === '300ms', q.ms()); q.y.stop(); } { const q = mover({ k: 'stack', mv: 'fade', ms: 1000, jump: true }); q.go(1); await sleep(240); ok('Fading over in place: it has changed after 180 ms, not 450', q.l()[1].className.includes('now'), q.l()[1].className); q.y.stop(); }
    const N = ev('normLy'); ok('Nothing saved has it, and what has it keeps it', !('jump' in N({ k: 'stack' })) && !('jump' in N({ k: 'strip', jump: 1 })) && N({ k: 'stack', jump: true }).jump === true); ok('The ready-made styles are found with and without it', ev('lyReadyOf')(Object.assign({}, ev('LY_READY')[2][2], { jump: true })) === ev('LY_READY')[2][0]);
    const el = ev('[tplSeed("scroll")[0],tplSeed("scrollside")[0]].map(e=>e.box.ly.jump)'); ok('New templates have it', J(el) === '[true,true]', el); ok('"Put it back as it came" still knows an older sample', ev('(()=>{ const a=tplFresh("tpl-sample-scroll").els(), b=JSON.parse(JSON.stringify(a)); delete b[0].box.ly.jump; return tplSig(a)===tplSig(b); })()')); ok('A new screen has it', ev('(()=>{ const s=lyAdd(); return normLy(s.ly).jump; })()') === true); });
  await part('Fly through', async () => {
    const m = mover({ k: 'depth' }), tr = () => m.l().map(n => n.style.transition); ok('Standing still, nothing is different', tr().every(x => x === ''), tr()); m.go(9); ok('A next slide moves as it did', tr().every(x => x === '')); m.go(7); ok('...and so do two back', tr().every(x => x === '')); m.go(2); const t = tr(); ok('Back to a chorus: what was behind the viewer fades in where it belongs', /^opacity/.test(t[2]) && /^opacity/.test(t[3]), t.slice(0, 9)); ok('...what was in sight flies as before', t[7] === '' && t[8] === '', t.slice(5, 11)); m.go(3); ok('...and the next slide is as ever', tr().every(x => x === ''), tr()); m.go(9); ok('Far ahead: as before', tr().every(x => x === ''), tr()); m.y.stop();
    const s = mover({ k: 'stack' }); s.go(1); ok('The other styles are left alone', s.l().every(n => n.style.transition === '')); s.y.stop(); host.remove(); });

  /* ---- smaller than Size says ---- */
  await part('Size', async () => {
    Object.defineProperty(W.HTMLElement.prototype, 'offsetHeight', { configurable: true, get() { if (!this.classList.contains('ly-l')) return 0; const z = parseFloat(this.closest('.ly').style.getPropertyValue('--size')) || 0; return Math.round(z * 1.16 * this.textContent.split('\n').length); } });
    const h = D.createElement('div'); D.body.append(h); const y = ev('createLyrics')(h); y.fit(1920, 1080); const six = [{ t: 'a\nb' }, { t: 'a\nb\nc\nd\ne\nf' }], z = (size, l) => { y.set(song(0, l), { k: 'strip', size }); return y.size(); }; ok('Two lines at 66 are 66', z(66, [{ t: 'a\nb' }]).now === 66); const q = z(106, six); ok('With a slide of six lines they are far smaller, and it is known why', q.now < 40 && q.set === 106 && q.lines === 6 && q.by === 'tall', q); ok('Two lines at 106 are smaller too', z(106, [{ t: 'a\nb' }]).now < 100); y.stop(); h.remove();
    ev('setView("builder")'); ev('localStorage.setItem("pplt.itab.v1","style")'); ev('(()=>{ const d=addLyrLayer(); d.box.ly=normLy({k:"strip",of:"all",size:106}); lyNow.src="shows"; lyNow.st={id:"z",title:"Song",on:true,song:true,at:0,l:[{t:"a\\nb"},{t:"a\\nb\\nc\\nd\\ne\\nf"}]}; applyPreview(); renderPanels(); })()'); await until(() => $('lyFits') && !$('lyFits').hidden, 1500); const n = $('lyFits'); ok('Under Size it says so, in plain words', n && !n.hidden && /The longest slide has 6 lines, so all the words of this song are \d\d here, not 106\./.test(n.textContent), n && [n.hidden, n.textContent]); click(n.querySelector('button')); ok('...and its button goes to the height', D.activeElement && D.activeElement.id === 'ly_tall', D.activeElement && D.activeElement.id);
    ev('editTab(selected(),"style")'); type($('ly_size'), '24'); await until(() => $('lyFits').hidden, 1500); ok('It goes when the size is one that fits', $('lyFits').hidden, $('lyFits').textContent); ok('The switch is under Motion, off in what is saved', !!$('ly_jump') && !$('ly_jump').checked && $('ly_jump').closest('[data-cat]').dataset.cat === 'motion'); click($('ly_jump')); ok('...and it is kept in the layer', ev('selected().box.ly.jump') === true);
    const tile = all('#lyTiles button').find(b => !b.classList.contains('on')); click(tile); ok('Another ready-made style leaves it as it is', ev('selected().box.ly.jump') === true); delete W.HTMLElement.prototype.offsetHeight; ev('setView("shows")'); });

  /* ---- the Next picture, and the greeting ---- */
  await part('Next', async () => {
    Object.defineProperty(W.Element.prototype, 'clientWidth', { configurable: true, get() { return this.classList.contains('sh-th') ? 104 : 0; } }); ev('shOpen("pa")'); await sleep(20); click(all('.sh-tile[data-slide]')[0]); await sleep(60); const b = $('shNext'), t = b.querySelector('.sh-tin'); ok('The Next picture is as large as its frame', !!t && t.style.transform.includes('var(--k') && Math.abs(+b.style.getPropertyValue('--k') * 1920 - 104) < .01, t && [t.style.transform, b.style.getPropertyValue('--k')]); delete W.Element.prototype.clientWidth; key('F1', { keyCode: 112 }); });
  await part('Greeting', async () => {
    const P = W.Element.prototype, was = P.getBoundingClientRect; let line = 97; const R = (t, b, l, r) => ({ top: t, bottom: b, left: l, right: r, width: r - l, height: b - t }); P.getBoundingClientRect = function () { if (this.id === 'btnHelp') return R(14, 44, 1190, 1220); if (this.id === 'obsAlert') return line ? R(56, line, 0, 1280) : R(0, 0, 0, 0); return was.call(this); };
    try { ev('(()=>{ window.LT_HELLO=1; helloSt="new"; program.elements=[]; })()'); await until(() => { ev('helloSoon()'); return !!$('hello'); }, 3000); const h = $('hello'); ok('The greeting stands under the OBS line', !!h && parseFloat(h.style.top) > 97, h && h.style.top); line = 0; W.dispatchEvent(new W.Event('resize')); ok('...and under the Help button when that is closed', h && parseFloat(h.style.top) === 56, h && h.style.top); ev('helloEnd()'); } finally { P.getBoundingClientRect = was; } });

  /* ---- can it be read ---- */
  await part('Reading', async () => {
    const css = raw.slice(0, raw.indexOf('<script')), rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)], V = {}; for (const m of raw.matchAll(/--(live|livet):(#[0-9A-F]{6})/gi)) if (!V[m[1]]) V[m[1]] = m[2]; ok('The red of dots and frames is the one it was', V.live === '#EF3E33', V); const bad = [];
    for (const m of rules) { const b = /background:(?:var\(--(\w+)\)|(#[0-9a-f]{6}))/i.exec(m[2]), c = /(?:^|;)\s*color:#fff(?:fff)?\b/i.test(m[2]), h = b && (b[2] || V[b[1]]); if (!h || !/^(live|livet)$/.test(b[1] || 'live')) continue; const red = parseInt(h.slice(1, 3), 16) > 180 && parseInt(h.slice(3, 5), 16) < 110 && parseInt(h.slice(5, 7), 16) < 110; if (red && (c || /shClrAll\.up|\.st$|pending:hover/.test(m[1].trim())) && ratio(h, '#ffffff') < 4.5) bad.push(m[1].trim().slice(-50) + ' ' + ratio(h, '#ffffff').toFixed(2)); }
    ok('White words on red: 4.5 to 1 or better', bad.length === 0, bad); ok('The key on a red clear button is not see-through', /\.sh-cl\.up kbd\{opacity:1\}/.test(css));
    const cols = ev('SH_COLORS'), low = []; ev('shEdit(()=>{ shDoc.macros=SH_COLORS.map((c,i)=>normMacro({id:"mm"+i,name:"Macro "+i,color:c,steps:[]})); })'); ev('shUI.insp="macros"'); ev('shRenderRight()'); all('.sh-macs .sh-mac').forEach((b, i) => { const r = ratio(hex(b.style.color), hex(b.style.background)); if (r < 4.5) low.push(cols[i] + ' ' + r.toFixed(2)); }); ok('The names of macros, in every color', all('.sh-macs .sh-mac').length === cols.length && !low.length, low);
    if (!process.env.LT_HTML) { const ph = fs.readFileSync(path.join(__dirname, '..', 'overlays', 'remote', 'index.html'), 'utf8'), ink = new Function(/function ink\(c\)\{.*?\} {6}/.exec(ph)[0] + '; return ink;')(); ok('...and on the phone', cols.every(c => ratio(hex(ink(c)), c) >= 4.5), cols.map(c => ratio(hex(ink(c)), c).toFixed(2))); }
    const px = (sel) => { const m = rules.find(x => x[1].trim().split(',').some(y => y.trim() === sel) && /font(-size)?:/.test(x[2])); return m && parseFloat(/font(?:-size)?:[^;]*?([\d.]+)px/.exec(m[2])[1]); }, small = ['.t2 .sh-tb', '.sh-tb .n', '.sh-tile .kb', '.sh-m .du', '.sh-m .no', '.sh-row .sub'].map(x => [x, px(x)]); ok('The small letters are 12 px', small.every(x => x[1] >= 12), small); });

  /* ---- the words people type ---- */
  await part('Search', async () => {
    settings(W, 'general'); const f = $('pfFind'), hits = (w) => { type(f, w); return all('#pfNav .hit').map(h => h.querySelector('b').textContent); }, none = ['second screen', 'resolution', '4k', 'aspect ratio', 'mute', 'loop', 'undo', 'restore', 'text size', 'password', 'sign out', 'account', 'syphon', 'slow', 'spelling', 'tutorial', 'lower third', 'projector', 'wifi', 'volume', 'camera', 'font', 'update', 'shortcut', 'transition'].filter(w => !hits(w).length); ok('Twenty-five everyday words all find something', !none.length, none);
    ok('...and the right thing', hits('second screen')[0] === 'Set up screens' && hits('lower third').includes('Templates') && hits('mute')[0] === 'Volume' && hits('tutorial')[0] === 'Tutorial' && hits('undo')[0] === 'Undo and redo' && hits('password').includes('Sync code'), ['second screen', 'lower third', 'mute', 'tutorial', 'undo', 'password'].map(hits)); type(f, 'undo'); click(all('#pfNav .hit')[0]); ok('Undo opens the list of keys', S.wins().length === 2, S.wins().length); shut(S); });

  /* ---- the guide for ProPresenter ---- */
  await part('Guide', async () => { const s = ev('(()=>{ const n=document.createElement("div"); n.append(lyGuide(shDoc.screens[shDoc.screens.length-1].id,()=>{})); return n.textContent; })()'); await sleep(20); const t = ev('String(lyGuide)'); ok('"Lyrics on" goes on the first slide with words, not on a title', /first slide with words/.test(s + t) && !/on the first slide of a song/.test(s + t)); });

  ok('No errors on the page', errors.length === 0, errors.slice(0, 5)); W.close();
  console.log('\nWINDOWS AND KEYS RESULT  pass=' + pass + '  fail=' + fail + '  (' + Math.round((Date.now() - t0) / 1000) + ' s)'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  the suite stopped: ' + (e && e.stack || e)); process.exit(1); });
