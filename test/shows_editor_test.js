// SHOWS, the slide editor (the Edit button): one page round one presentation.
//
// Checked here:
//   - opening it, on the picked slide; a slide in the theme starts as its words, drawn the same;
//     one that was only looked at gains nothing;
//   - adding words, a shape, a timer, the time, a QR code; what is made is kept on the slide a
//     moment later, and one Undo in Shows takes the whole visit back;
//   - moving through the slides (the strip, Page Up and Down), a new slide, duplicate, delete;
//   - the design used on other slides, taken away again, and made into a theme;
//   - a verse: its reference is a layer of its own (source.part), here and on a screen;
//   - all the words on one page: typing, a blank line makes ONE slide, Backspace joins, Undo;
//   - what is on air follows; Preview and the look are as they were afterwards; nothing of a
//     slide is ever taken to air as the look; F1 and F2 work from here; an Undo or another
//     computer changing the presentation, or deleting it, while it is open.
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), errors = [];
function boot(seed) {
  const posts = [];
  const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = (m) => errors.push('alert: ' + m);
      w.fetch = (u, q) => { u = String(u); let j = {}; if (/\/bin$/.test(u)) j = { files: [], dir: '/x' }; if (/\/bin\/upload/.test(u)) j = { name: 'c'.repeat(64) + '.png', bytes: 9 };
        if (/\/show$/.test(u) && q && q.method === 'POST') posts.push(JSON.parse(q.body));
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(j), text: () => Promise.resolve(JSON.stringify(j)) }); };
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
      w.console.error = (...a) => errors.push(a.join(' ').slice(0, 300)); w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message));
      Object.keys(seed).forEach(k => w.localStorage.setItem(k, typeof seed[k] === 'string' ? seed[k] : JSON.stringify(seed[k])));
    } });
  return { W: dom.window, D: dom.window.document, posts };
}
const DOC = () => ({ v: 1, folders: [], playlists: [], themes: [{ id: 'th', name: 'Gold', color: '#FFD700', size: 100 }], timers: [{ id: 't1', name: 'Sermon', kind: 'down', secs: 1500 }], props: [], msgs: [],
  pres: [{ id: 'pa', name: 'Song A', kind: 'song', theme: 'th', groups: [{ id: 'g1', name: 'Verse 1', slides: [{ id: 'a1', text: 'verse one\nline two', notes: 'Slowly' }, { id: 'a2', text: 'verse two' }] }, { id: 'g2', name: 'Chorus', slides: [{ id: 'c1', text: 'chorus one' }] }] },
    { id: 'pb', name: 'John 3', kind: 'scripture', groups: [{ id: 'g3', name: '', slides: [{ id: 'b1', text: 'For God so loved the world\nJohn 3:16 (KJV)' }] }] }],
  screens: [{ id: 'main', show: { lower: true, slides: 'theme', media: true } }] });
const page = (ui) => boot({ 'pplt.shows.v1': DOC(), 'pplt.view.v1': '"shows"', 'pplt.showsui.v1': Object.assign({ tab: 'library', pres: 'pa' }, ui) });

(async () => {
  let { W, D, posts } = page({ sel: 'a1' }), T = W.ltShows; await sleep(450);
  const $ = (id) => D.getElementById(id), all = (s, r) => [...(r || D).querySelectorAll(s)], click = (n) => n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, detail: 1 }));
  const key = (k, o, t) => { const e = new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o || {})); (t || D.body).dispatchEvent(e); return e; };
  const pres = (id) => T.doc().pres.find(p => p.id === id), slides = (id) => [].concat(...pres(id).groups.map(g => g.slides)), slide = (id) => [].concat(...T.doc().pres.map(p => slides(p.id))).find(s => s.id === id);
  const root = $('console-root'), editing = () => root.classList.contains('sh-ed'), menu = (t) => all('.ctx-it').find(b => b.textContent.includes(t)), toast = () => ($('shToast') || {}).textContent || '';
  const type = (n, v, at) => { n.value = v; n.focus(); n.setSelectionRange(at == null ? v.length : at, at == null ? v.length : at); n.dispatchEvent(new W.Event('input', { bubbles: true })); };
  const kept = (k) => JSON.parse(W.localStorage.getItem(k) || 'null'), last = () => posts[posts.length - 1] || {};
  const look = W.localStorage.getItem('pplt.preview.v2'), prog = W.localStorage.getItem('pplt.program.v2');

  /* ---- in, and out again with nothing changed ---- */
  const before = JSON.stringify(T.doc().pres);
  click($('shEditBtn')); await sleep(60);
  ok('Edit opens the editor on the picked slide', editing() && $('shEdTa').value === 'verse one\nline two' && all('#shEdStrip .sh-et').length === 3 && $('shEdStrip').querySelector('.on').dataset.slide === 'a1');
  ok('...the switch at the top still says Shows', $('viewSwitch').querySelector('.on').dataset.view === 'shows' && D.querySelector('.montitle.pv .mt').textContent === 'Slide');
  key('PageDown'); await sleep(20); ok('Page Down goes to the next slide', $('shEdTa').value === 'verse two');
  key('PageDown'); key('PageDown'); await sleep(20); ok('...and stops at the last', $('shEdTa').value === 'chorus one');
  key('PageUp'); click($('shEdStrip').querySelector('[data-slide="a1"]')); await sleep(350);
  click($('shEdDone')); await sleep(60);
  ok('Slides only looked at gain nothing', !editing() && JSON.stringify(T.doc().pres) === before);
  ok('...and the page is put back as it was', !$('shEdBar') && !$('shEdStrip') && !$('shEdForm') && !$('shEdWords') && root.classList.contains('shows-v'));

  /* ---- pieces ---- */
  key('e', { ctrlKey: true }); await sleep(40); ok('Ctrl+E opens it too', editing());
  click($('shEdShape')); await sleep(30); ok('A piece added keeps the heading "Slide"', D.querySelector('.montitle.pv .mt').textContent === 'Slide');
  await sleep(330); let L = slide('a1').layers;
  ok('A shape: the slide has its words and the shape, words still its own', L && L.length === 2 && L[0].source.kind === 'live' && L[1].name === 'Shape' && slide('a1').text === 'verse one\nline two', L);
  ok('...the words look as the theme had them', L[0].style.text.color === '#FFD700' && L[0].style.text.size === 100, L[0].style.text);
  click($('shEdText')); click($('shEdTm')); click(menu('Sermon')); click($('shEdTm')); click(menu('Time of day')); click($('shEdQr')); await sleep(350);
  L = slide('a1').layers; ok('Words, a timer, the time and a QR code', L.length === 6 && L[3].content.text === '{timer: Sermon}' && L[4].content.text === '{time}' && L[5].type === 'qr', L.map(x => x.type + ':' + x.name));
  ok('...each in front of the ones before', L.every((x, i) => !i || x.layer > L[i - 1].layer), L.map(x => x.layer));
  ok('...the slide in the strip says it has its own design', $('shEdStrip').querySelector('[data-slide="a1"] .ow').textContent === 'Own design');
  ok('Nothing of this is the look: Preview and Program are kept as they were', W.localStorage.getItem('pplt.preview.v2') === look && W.localStorage.getItem('pplt.program.v2') === prog);
  const tk = $('takeBtn') || D.querySelector('.takebtn'); if (tk) { click(tk); await sleep(60); }
  ok('...and a Take from here puts nothing on air', W.localStorage.getItem('pplt.program.v2') === prog);

  /* ---- words typed under the slide ---- */
  type($('shEdTa'), 'verse one, better'); ok('Typing changes the slide\'s words', slide('a1').text === 'verse one, better');
  ok('...a layer of the slide\'s words says so', /verse one, better/.test($('pvMon').textContent));

  /* ---- the design for other slides ---- */
  click($('shEdUse')); click(menu('Every slide of this presentation')); await sleep(40);
  ok('Use on every slide: the design goes over, the words stay', slides('pa').every(s => s.layers && s.layers.length === 6) && slide('c1').text === 'chorus one' && /2 more slides/.test(toast()), toast());
  click($('shEdStrip').querySelector('[data-slide="c1"]')); await sleep(20); click($('shEdReset')); await sleep(20);
  ok('Use the theme again: its own design is gone, the others keep theirs', !slide('c1').layers && slide('a2').layers.length === 6 && slide('c1').text === 'chorus one');
  click($('shEdUse')); ok('A slide with no design of its own has none to give', !!menu('no design of its own')); key('Escape');
  click($('shEdStrip').querySelector('[data-slide="a2"]')); await sleep(20); click($('shEdUse')); click(menu('Make it a theme')); await sleep(30);
  const box = D.querySelector('.lt-ask input'); box.value = 'Mine'; click(all('.lt-ask button').find(b => b.textContent === 'Make theme')); await sleep(40);
  const mine = T.doc().themes.find(t => t.name === 'Mine'); ok('Made into a theme: the words\' font, colour and size', mine && mine.color === '#FFD700' && mine.size === 100, mine);

  /* ---- slides ---- */
  click($('shEdAdd')); await sleep(40); ok('New slide: after this one, with its design', slides('pa').length === 4 && slides('pa')[2].layers.length === 6 && $('shEdTa').value === '');
  const nid = slides('pa')[2].id; $('shEdStrip').querySelector('[data-slide="' + nid + '"]').dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, clientX: 5, clientY: 5 })); click(menu('Delete slide')); await sleep(30);
  ok('Delete slide: gone, and the next one is open', slides('pa').length === 3 && $('shEdTa').value === 'chorus one', $('shEdTa').value);
  $('shEdStrip').querySelector('[data-slide="a1"]').dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, clientX: 5, clientY: 5 })); click(menu('Duplicate')); await sleep(30);
  ok('Duplicate: the same words, notes and design, with an id of its own', slides('pa').length === 4 && slides('pa')[1].text === 'verse one, better' && slides('pa')[1].notes === 'Slowly' && slides('pa')[1].id !== 'a1' && slides('pa')[1].layers.length === 6);
  click($('shEdDone')); await sleep(40); ok('Done goes back to the show, on the slide that was open', !editing() && T.ui().sel === slides('pa')[1].id, T.ui().sel);

  /* ---- one visit is one Undo ---- */
  { const n0 = JSON.stringify(slide('c1')); T.ui().sel = 'c1'; click(D.querySelector('#showsRoot [data-slide="c1"]') || $('shEditBtn')); T.clear && T.clear('all'); if (!editing()) click($('shEditBtn')); await sleep(40);
    if ($('shEdTa').value !== 'chorus one') click($('shEdStrip').querySelector('[data-slide="c1"]')); await sleep(20);
    click($('shEdShape')); await sleep(340); click($('shEdText')); await sleep(340); click($('shEdDone')); await sleep(30);
    ok('...two pieces made', (slide('c1').layers || []).length === 3); T.undo(); ok('One Undo in Shows takes the whole visit back', JSON.stringify(slide('c1')) === n0, slide('c1').layers); }

  /* ---- all the words on one page ---- */
  click($('shEditBtn')); await sleep(40); click($('shEdBar').querySelector('[data-words="1"]')); await sleep(30);
  let tas = () => all('#shEdWords textarea'), n0 = slides('pa').length;
  ok('All the words: a box for each slide', tas().length === n0 && root.classList.contains('sh-words'));
  { const t = tas().find(x => x.dataset.slide === 'a2'); t.value = 'verse two\n\nand more'; t.focus(); t.setSelectionRange(11, 11); const ev = () => t.dispatchEvent(new W.Event('input', { bubbles: true })); ev(); ev(); }
  ok('A blank line starts one new slide, however many events the typing sends', slides('pa').length === n0 + 1 && slide('a2').text === 'verse two' && slides('pa')[slides('pa').findIndex(s => s.id === 'a2') + 1].text === 'and more', slides('pa').map(s => s.text));
  ok('...in the same group, with the same design, the cursor in it', D.activeElement.value === 'and more' && D.activeElement.selectionStart === 0 && slides('pa')[slides('pa').findIndex(s => s.id === 'a2') + 1].layers.length === 6);
  key('Backspace', {}, D.activeElement); await sleep(10);
  ok('Backspace at its start joins it back', slides('pa').length === n0 && slide('a2').text === 'verse two\nand more' && D.activeElement.dataset.slide === 'a2' && D.activeElement.selectionStart === 10, [slide('a2').text, D.activeElement.selectionStart]);
  key('z', { ctrlKey: true }, D.activeElement); await sleep(20); ok('Undo from the page: two slides again', slides('pa').length === n0 + 1 && editing() && tas().length === n0 + 1);
  key('z', { ctrlKey: true, shiftKey: true }, tas()[0]); await sleep(20); ok('...Redo: one', slides('pa').length === n0 && tas().length === n0);
  { const t = tas()[0]; key('Backspace', {}, (t.focus(), t.setSelectionRange(0, 0), t)); ok('Backspace at the very first slide does nothing', slides('pa').length === n0); }
  click($('shEdDone')); await sleep(40);

  /* ---- a verse ---- */
  T.open('pb'); await sleep(40); click($('shEditBtn')); await sleep(40); click($('shEdShape')); await sleep(340); click($('shEdDone')); await sleep(40);
  L = slide('b1').layers; const ref = L.find(x => x.source.part === 'ref'), body = L.find(x => x.source.part === 'body');
  ok('A verse: the reference and the words are layers of their own', !!ref && !!body && L.length === 3, L.map(x => x.name + '/' + (x.source.part || '')));
  { const out = W.eval('showLayersFor')({ slide: { id: 'b1', text: slide('b1').text, theme: '', layers: L }, themes: {} }, W.eval('normScreen')({ id: 'p', show: { slides: 'theme' } }), 'shows', { elements: [] }).filter(x => x.type === 'text').map(x => x.content.text);
    ok('...on a screen each says its part, once', out.filter(t => /John 3:16/.test(t)).length === 1 && out.filter(t => /so loved/.test(t)).length === 1 && !out.some(t => /John 3:16/.test(t) && /loved/.test(t)), out); }

  /* ---- on air ---- */
  T.open('pa'); await sleep(30); T.go('pa', 0); await sleep(120); click($('shEditBtn')); await sleep(40); click($('shEdStrip').querySelector('[data-slide="a1"]')); await sleep(20);
  ok('The slide on air is marked in the strip', $('shEdStrip').querySelector('[data-slide="a1"]').classList.contains('air'));
  type($('shEdTa'), 'fixed on air'); await sleep(700); ok('Words fixed here change on air', last().slide && last().slide.text === 'fixed on air', last().slide && last().slide.text);
  const n1 = (last().slide.layers || []).length; click($('shEdShape')); await sleep(400); ok('A design half made is not on air yet', (last().slide.layers || []).length === n1);
  click($('shEdDone')); await sleep(400); ok('...it is once you are done', last().slide.layers.length === n1 + 1, last().slide.layers.length);
  click($('shEditBtn')); await sleep(40); key('F2'); await sleep(200); ok('F2 takes the slide down from here', !last().slide, last().slide); ok('...and the editor stays', editing());
  T.go('pa', 0); await sleep(150); key('F1'); await sleep(200); ok('F1 clears everything from here', !last().slide);

  /* ---- changed under it ---- */
  { const d = JSON.parse(JSON.stringify(T.doc())); d.pres.find(p => p.id === 'pa').groups[0].slides.find(s => s.id === 'a1').text = 'from the other computer'; T.sync(d); await sleep(30);
    ok('Words changed on another computer show here', editing() && $('shEdTa').value === 'from the other computer', $('shEdTa').value); }
  click($('shEdShape')); await sleep(340); const m = slide('a1').layers.length; T.undo(); await sleep(30); ok('An Undo from outside shows here at once', editing() && slide('a1').layers.length === m - 1 && all('#panels .elrow,.elrow').length === m - 1, [slide('a1').layers.length, all('.elrow').length]);
  { // a picture imported onto a slide goes in the Media bin: slides are sent again with everything that goes up
    const Im = W.Image; W.Image = class { set src(v) { setTimeout(() => this.onload && this.onload(), 0); } get naturalWidth() { return 40; } get naturalHeight() { return 40; } };
    const id = slide('a1').layers.slice(-1)[0].id; let inp = null; for (const t of all('.elrow')) { click(t); await sleep(20); inp = all('#panels input[type=file]').find(n => /image/.test(n.accept || '')); if (inp) break; }
    if (inp) { Object.defineProperty(inp, 'files', { value: [new W.File(['x'.repeat(9)], 'Logo.png', { type: 'image/png' })] }); inp.onchange(); await sleep(500); }
    const js = JSON.stringify(slide('a1').layers); ok('A picture from this computer put on a slide goes in the Media bin, the slide only points at it', !!inp && js.includes('/bin/' + 'c'.repeat(64) + '.png') && !js.includes('data:image'), [!!inp, id, js.slice(0, 200)]); W.Image = Im; }
  { const d = JSON.parse(JSON.stringify(T.doc())); d.pres = d.pres.filter(p => p.id !== 'pa'); T.sync(d); await sleep(40);
    ok('Its presentation deleted meanwhile: the editor closes, nothing breaks', !editing() && !errors.length, errors.slice(0, 2)); }
  ok('The look is untouched after all of it', W.localStorage.getItem('pplt.preview.v2') === look && JSON.stringify(Object.assign(kept('pplt.program.v2'), { _clearHist: undefined })) === JSON.stringify(Object.assign(JSON.parse(prog), { _clearHist: undefined })));   // (F1 empties the verse list)
  W.close();

  ok('no errors', !errors.length, errors.slice(0, 4).join(' | '));
  console.log('\nSHOWS-EDITOR RESULT  pass=' + pass + '  fail=' + fail + '  ERRORS=' + (errors.length ? errors.length : 'NONE'));
  process.exit(fail || errors.length ? 1 : 0);
})().catch(e => { console.log('**FAIL**  crashed: ' + (e && e.stack || e)); process.exit(1); });
