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
  click($('shEdShape')); click(D.querySelector('.ed-shp [data-shape="rect"]')); await sleep(30); ok('A piece added keeps the heading "Slide"', D.querySelector('.montitle.pv .mt').textContent === 'Slide');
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
  $('shEdStrip').querySelector('[data-slide="a1"]').dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, clientX: 5, clientY: 5 })); click(menu('Copy, paste, insert')); await sleep(60); click(menu('Duplicate')); await sleep(30);
  ok('Duplicate: the same words, notes and design, with an id of its own', slides('pa').length === 4 && slides('pa')[1].text === 'verse one, better' && slides('pa')[1].notes === 'Slowly' && slides('pa')[1].id !== 'a1' && slides('pa')[1].layers.length === 6);
  click($('shEdDone')); await sleep(40); ok('Done goes back to the show, on the slide that was open', !editing() && T.ui().sel === slides('pa')[1].id, T.ui().sel);

  /* ---- one visit is one Undo ---- */
  { const n0 = JSON.stringify(slide('c1')); T.ui().sel = 'c1'; click(D.querySelector('#showsRoot [data-slide="c1"]') || $('shEditBtn')); T.clear && T.clear('all'); if (!editing()) click($('shEditBtn')); await sleep(40);
    if ($('shEdTa').value !== 'chorus one') click($('shEdStrip').querySelector('[data-slide="c1"]')); await sleep(20);
    click($('shEdShape')); click(D.querySelector('.ed-shp [data-shape="rect"]')); await sleep(340); click($('shEdText')); await sleep(340); click($('shEdDone')); await sleep(30);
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
  T.open('pb'); await sleep(40); click($('shEditBtn')); await sleep(40); click($('shEdShape')); click(D.querySelector('.ed-shp [data-shape="rect"]')); await sleep(340); click($('shEdDone')); await sleep(40);
  L = slide('b1').layers; const ref = L.find(x => x.source.part === 'ref'), body = L.find(x => x.source.part === 'body');
  ok('A verse: the reference and the words are layers of their own', !!ref && !!body && L.length === 3, L.map(x => x.name + '/' + (x.source.part || '')));
  { const out = W.eval('showLayersFor')({ slide: { id: 'b1', text: slide('b1').text, theme: '', layers: L }, themes: {} }, W.eval('normScreen')({ id: 'p', show: { slides: 'theme' } }), 'shows', { elements: [] }).filter(x => x.type === 'text').map(x => x.content.text);
    ok('...on a screen each says its part, once', out.filter(t => /John 3:16/.test(t)).length === 1 && out.filter(t => /so loved/.test(t)).length === 1 && !out.some(t => /John 3:16/.test(t) && /loved/.test(t)), out); }

  /* ---- on air ---- */
  T.open('pa'); await sleep(30); T.go('pa', 0); await sleep(120); click($('shEditBtn')); await sleep(40); click($('shEdStrip').querySelector('[data-slide="a1"]')); await sleep(20);
  ok('The slide on air is marked in the strip', $('shEdStrip').querySelector('[data-slide="a1"]').classList.contains('air'));
  type($('shEdTa'), 'fixed on air'); await sleep(700); ok('Words fixed here change on air', last().slide && last().slide.text === 'fixed on air', last().slide && last().slide.text);
  const n1 = (last().slide.layers || []).length; click($('shEdShape')); click(D.querySelector('.ed-shp [data-shape="rect"]')); await sleep(400); ok('A design half made is not on air yet', (last().slide.layers || []).length === n1);
  click($('shEdDone')); await sleep(400); ok('...it is once you are done', last().slide.layers.length === n1 + 1, last().slide.layers.length);
  click($('shEditBtn')); await sleep(40); key('F2'); await sleep(200); ok('F2 takes the slide down from here', !last().slide, last().slide); ok('...and the editor stays', editing());
  T.go('pa', 0); await sleep(150); key('F1'); await sleep(200); ok('F1 clears everything from here', !last().slide);

  /* ---- changed under it ---- */
  { const d = JSON.parse(JSON.stringify(T.doc())); d.pres.find(p => p.id === 'pa').groups[0].slides.find(s => s.id === 'a1').text = 'from the other computer'; T.sync(d); await sleep(30);
    ok('Words changed on another computer show here', editing() && $('shEdTa').value === 'from the other computer', $('shEdTa').value); }
  click($('shEdShape')); click(D.querySelector('.ed-shp [data-shape="rect"]')); await sleep(340); const m = slide('a1').layers.length; T.undo(); await sleep(30); ok('An Undo from outside shows here at once', editing() && slide('a1').layers.length === m - 1 && all('#panels .elrow,.elrow').length === m - 1, [slide('a1').layers.length, all('.elrow').length]);
  { // a picture imported onto a slide goes in the Media bin: slides are sent again with everything that goes up
    const Im = W.Image; W.Image = class { set src(v) { setTimeout(() => this.onload && this.onload(), 0); } get naturalWidth() { return 40; } get naturalHeight() { return 40; } };
    const id = slide('a1').layers.slice(-1)[0].id; let inp = null; for (const t of all('.elrow')) { click(t); await sleep(20); inp = all('#panels input[type=file]').find(n => /image/.test(n.accept || '')); if (inp) break; }
    if (inp) { Object.defineProperty(inp, 'files', { value: [new W.File(['x'.repeat(9)], 'Logo.png', { type: 'image/png' })] }); inp.onchange(); for (const t = Date.now(); Date.now() - t < 8000 && !JSON.stringify(slide('a1').layers).includes('/bin/' + 'c'.repeat(64) + '.png');) await sleep(50); }
    const js = JSON.stringify(slide('a1').layers); ok('A picture from this computer put on a slide goes in the Media bin, the slide only points at it', !!inp && js.includes('/bin/' + 'c'.repeat(64) + '.png') && !js.includes('data:image'), [!!inp, id, js.slice(0, 200)]); W.Image = Im; }
  { const d = JSON.parse(JSON.stringify(T.doc())); d.pres = d.pres.filter(p => p.id !== 'pa'); T.sync(d); await sleep(40);
    ok('Its presentation deleted meanwhile: the editor closes, nothing breaks', !editing() && !errors.length, errors.slice(0, 2)); }
  ok('The look is untouched after all of it', W.localStorage.getItem('pplt.preview.v2') === look && JSON.stringify(Object.assign(kept('pplt.program.v2'), { _clearHist: undefined })) === JSON.stringify(Object.assign(JSON.parse(prog), { _clearHist: undefined })));   // (F1 empties the verse list)
  W.close();


  /* ---- what a review found, each on a page of its own ---- */
  const until = async (fn, ms) => { const end = Date.now() + (ms || 6000); for (;;) { let v; try { v = fn(); } catch (e) {} if (v || Date.now() > end) return v; await sleep(20); } };
  const open = async (ui, doc, more) => {
    const x = boot(Object.assign({ 'pplt.shows.v1': doc || DOC(), 'pplt.view.v1': '"shows"', 'pplt.showsui.v1': Object.assign({ tab: 'library', pres: 'pa', sel: 'a1' }, ui) }, more || {})); await until(() => x.W.ltShows && x.D.getElementById('shEditBtn'));
    await sleep(120); const { W, D, posts } = x, T = W.ltShows, $ = (i) => D.getElementById(i), all = (q, r) => [...(r || D).querySelectorAll(q)];
    const click = (n) => { n.dispatchEvent(new W.MouseEvent('pointerdown', { bubbles: true })); n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, detail: 1 })); };
    const key = (k, o, t) => { const e = new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o || {})); (t || D.body).dispatchEvent(e); return e; };
    const slides = (id) => [].concat(...T.doc().pres.find(p => p.id === (id || 'pa')).groups.map(g => g.slides)), slide = (id) => [].concat(...T.doc().pres.map(p => slides(p.id))).find(q => q.id === id);
    const type = (n, v, at, o) => { n.value = v; n.focus(); const c = at == null ? v.length : at; n.setSelectionRange(c, c); const e = new W.Event('input', { bubbles: true }); Object.assign(e, o || {}); if (o && o.isComposing) Object.defineProperty(e, 'isComposing', { value: true }); n.dispatchEvent(e); };
    return Object.assign(x, { T, $, all, click, key, slides, slide, type, strip: (id) => click($('shEdStrip').querySelector('[data-slide="' + id + '"]')), menu: (t) => all('.ctx-it').find(b => b.textContent.includes(t)), air: () => (posts[posts.length - 1] || {}).slide,
      words: (on) => click($('shEdBar').querySelector('[data-words="' + (on ? 1 : 0) + '"]')), box: (id) => all('#shEdWords textarea').find(t => t.dataset.slide === id), edit: async () => { click($('shEditBtn')); await until(() => $('shEdBar')); } }); };

  { // All the words: the keys that work on a layer have none to work on
    const x = await open(), { T, key, slide, slides, box, D, W } = x; await x.edit(); x.click(x.$('shEdShape')); x.click(x.D.querySelector('.ed-shp [data-shape="rect"]')); await until(() => (slide('a1').layers || []).length === 2); x.words(true); await sleep(20);
    box('a2').focus(); D.activeElement.blur(); const was = JSON.stringify(T.doc().pres); key('ArrowDown'); await sleep(420); const mid = JSON.stringify(T.doc().pres); key('Delete'); await sleep(420);
    ok('All the words: arrows and Delete away from the boxes change no slide', mid === was && JSON.stringify(T.doc().pres) === was && !slide('a2').layers, slides().map(s => (s.layers || []).length));
    x.type(box('a2'), 'verse two!'); D.activeElement.blur(); key('z', { ctrlKey: true }); await sleep(20); ok('...Ctrl+Z there takes back the last words typed, not a layer', slide('a2').text === 'verse two' && slide('a1').layers.length === 2 && !slide('a2').layers, slide('a2').text);
    x.words(false); await sleep(420); ok('...and back on a slide nothing of another one is on it', !slide('a2').layers, slide('a2').layers); W.close(); }

  { // an empty line that was there already
    const d = DOC(); d.pres[0].groups[0].slides[0].text = 'For God so loved\n\nPorque de tal manera'; const x = await open({}, d), { slides, slide, box, type, W } = x; await x.edit(); x.words(true); await sleep(20);
    type(box('a1'), 'For God so lovedX\n\nPorque de tal manera', 17); ok('A letter typed in a slide with an empty line of its own leaves it one slide', slides().length === 3 && slide('a1').text === 'For God so lovedX\n\nPorque de tal manera', slides().map(s => s.text));
    type(box('a2'), 'verse two\n\n', 11, { isComposing: true }); ok('...nor does anything while a character is still being put together', slides().length === 3);
    type(box('c1'), '\n\nchorus one', 2); await sleep(10); const ids = slides().map(s => s.id); ok('An empty line at the very top: the new slide goes before, this one stays itself', ids.length === 4 && ids[3] === 'c1' && slide('c1').text === 'chorus one' && slides()[2].text === '', slides().map(s => s.id + ':' + s.text));
    type(box('a2'), 'p1\n\np2\n \n\n  p3\n\n\n', 14); await sleep(10); ok('Pasted with empty lines round it: only the parts with words are slides', slides().filter(s => /p\d/.test(s.text)).length === 3 && slides().filter(s => !s.text.trim()).length === 1, slides().map(s => s.text)); W.close(); }

  { // what goes on air, and when
    const x = await open(), { T, slide, type, strip, air, $, click, W } = x; T.go('pa', 0); await until(() => air() && air().id === 'a1'); await x.edit(); strip('a1'); click($('shEdShape')); click($('shEdShape').ownerDocument.querySelector('.ed-shp [data-shape="rect"]')); await until(() => (slide('a1').layers || []).length === 2);
    type($('shEdTa'), 'verse one, fixed'); await until(() => air().text === 'verse one, fixed'); ok('Words fixed while designing go on air, the half-made design does not', air().text === 'verse one, fixed' && !air().layers, air().layers);
    strip('a2'); await until(() => air().layers); ok('...it does when you go to another slide', (air().layers || []).length === 2 && $('shEdBar'));
    strip('a1'); click($('shEdReset')); await sleep(500); ok('"Use the theme again" waits too', (air().layers || []).length === 2 && !slide('a1').layers); click($('shEdDone')); await until(() => !air().layers); ok('...until Done', !air().layers && air().text === 'verse one, fixed');
    await x.edit(); const d = JSON.parse(JSON.stringify(T.doc())); d.pres[0].groups[0].slides[0].text = 'from the other computer'; T.sync(d); await sleep(30); click($('shEdDone')); await sleep(450); ok('Done with nothing changed here sends nobody else\'s change', air().text === 'verse one, fixed', air().text); W.close(); }

  { // clicks set to Preview: a slide waits there
    const x = await open({ clickPv: true }), { T, type, $, W, D } = x; T.go('pa', 0); await until(() => T.live().pend); await x.edit(); const seen = () => [...D.querySelectorAll('#pvMon .lt-el')].filter(n => n.style.opacity !== '0' && /verse\s+one/.test(n.textContent)).length;
    type($('shEdTa'), 'verse one X'); await sleep(500); ok('A slide waiting on Preview stays out of the editor while you type', seen() === 1 && !T.onStage('pv').ids.length, [seen(), T.onStage('pv').ids]); x.click($('shEdDone')); await sleep(60); ok('...and waits again afterwards, with the new words', !!T.live().pend && /verse\s+one\s+X/.test($('pvMon').textContent)); W.close(); }

  { // a layer that says the slide's reference
    const x = await open({ pres: 'pb', sel: 'b1' }), { W } = x, mk = (t, o) => Object.assign(W.eval('createElement')(t), { source: Object.assign({ kind: 'live' }, o) }), sc = (sl) => W.eval('normScreen')({ id: 'p', show: { slides: sl } }), draw = (text, layers, sl) => W.eval('showLayersFor')({ slide: { id: 'q', text, theme: '', layers }, themes: {} }, sc(sl || 'theme'), 'shows', { elements: [] });
    const r = mk('reference'), one = draw('The Lord is my shepherd\nPsalm 23:1 (KJV)', [r])[0]; ok('A Reference layer set to the slide\'s words says this slide\'s, not the sample', one && one.content.ref === 'Psalm 23:1' && one.content.translation === 'KJV', one && one.content);
    ok('...nothing at all where there is no reference', !draw('just words', [r]).length && !draw('just words', [mk('text', { part: 'ref' })]).length); ok('...and it stands back where the look carries the words', !draw('The Lord is my shepherd\nPsalm 23:1 (KJV)', [r], 'feed').length); W.close(); }

  { // the theme, and a change taken back
    const x = await open(), { T, slide, click, $, key, D, strip, W } = x; await x.edit(); const d = JSON.parse(JSON.stringify(T.doc())); d.themes[0].color = '#00FF00'; T.sync(d); await sleep(40); click($('shEdShape')); click($('shEdShape').ownerDocument.querySelector('.ed-shp [data-shape="rect"]')); await until(() => slide('a1').layers);
    ok('The theme changed meanwhile: a slide drawn in it takes its new look along', slide('a1').layers[0].style.text.color === '#00FF00', slide('a1').layers[0].style.text.color);
    strip('a2'); await sleep(20); click($('shEdShape')); click($('shEdShape').ownerDocument.querySelector('.ed-shp [data-shape="rect"]')); await until(() => slide('a2').layers); D.activeElement.blur(); key('z', { ctrlKey: true }); await until(() => !slide('a2').layers); ok('Everything on a slide undone: it is drawn in the theme again, and says so', !slide('a2').layers && /Drawn in the theme/.test($('shEdHow').textContent));
    strip('c1'); await sleep(20); key('Delete'); await until(() => /theme again/.test(($('shToast') || {}).textContent)); ok('Its only layer deleted: the slide is drawn in the theme again, here too', !slide('c1').layers && x.all('.elrow').length === 1, x.all('.elrow').length);
    const b = $('shEdStrip').querySelector('[data-slide="c1"]'); key('Delete', {}, b); await sleep(20); ok('Delete with a slide picked on the left takes the slide', !slide('c1') && /Slide deleted/.test($('shToast').textContent)); click($('shEdShape')); click($('shEdShape').ownerDocument.querySelector('.ed-shp [data-shape="rect"]')); await until(() => !$('shToast')); ok('...its message goes with the next change, so its Undo takes back nothing else', !$('shToast')); W.close(); }

  { // F3, F4, F6, F7; joining what is on air; the order of layers; the last moment
    const x = await open(), { T, slide, click, $, key, air, all, box, slides, W, posts } = x; T.go('pa', 1); await until(() => air() && air().id === 'a2'); await x.edit(); const n = posts.length; ok('F3 works from here', key('F3').defaultPrevented && posts.length > n);
    x.words(true); await sleep(10); const t = box('a2'); t.focus(); t.setSelectionRange(0, 0); key('Backspace', {}, t); await until(() => /line two\nverse two/.test(air().text)); ok('The slide on air joined into the one above: the joined slide is what is up', slides().length === 2 && air().id === 'a1' && /verse two$/.test(air().text), air()); x.words(false); await sleep(10); $('shEdTa').blur();
    click($('shEdShape')); click($('shEdShape').ownerDocument.querySelector('.ed-shp [data-shape="rect"]')); click($('shEdMore')); await sleep(20); click(all('#panels button').find(b => /Name\/title/.test(b.textContent))); await until(() => (slide('a1').layers || []).length === 3); const L = slide('a1').layers; ok('A layer from More goes in front of what is there', L[2].type === 'name' && L[2].layer > L[1].layer && L[1].layer > L[0].layer, L.map(l => l.name + '@' + l.layer));
    const out = W.eval('showLayersFor')({ slide: { id: 'q', text: 'x', theme: '', layers: [Object.assign({}, L[0], { layer: -900 }), Object.assign({}, L[1], { layer: 300 }), Object.assign({}, L[2], { layer: 5 })] }, themes: {} }, W.eval('normScreen')({ id: 'p', show: { slides: 'theme' } }), 'shows', { elements: [] }).map(e => e.layer); ok('...and on screen they keep that order, together', out[0] < out[2] && out[2] < out[1] && out[1] - out[0] < 100, out);
    click($('shEdText')); W.dispatchEvent(new W.Event('pagehide')); ok('A change made just before the page closes is kept', JSON.parse(W.localStorage.getItem('pplt.shows.v1')).pres[0].groups[0].slides[0].layers.length === 4); W.close(); }

  { // files the look on Preview uses are in use while a slide is on Preview; a picture that arrives late
    const file = 'd'.repeat(64) + '.png', o = await open(), cfg = JSON.parse(look), m = JSON.parse(JSON.stringify(o.W.eval('createElement')('media'))); o.W.close(); m.box.mediaSrc = '/bin/' + file; cfg.elements.push(m); const y = await open({}, null, { 'pplt.preview.v2': cfg, 'pplt.program.v2': look });
    await y.edit(); ok('A picture only the look on Preview uses counts as used in the editor', y.T.audio.used().includes(file));
    let done = null; const Im = y.W.Image; y.W.Image = class { set src(v) { done = () => this.onload && this.onload(); } get naturalWidth() { return 40; } get naturalHeight() { return 40; } };
    y.click(y.$('shEdMore')); await sleep(20); const add = y.all('#panels button').find(b => /Image|Media/.test(b.textContent) && /\+/.test(b.textContent)); y.click(add); await until(() => (y.slide('a1').layers || []).length === 2); await sleep(20);
    let inp = null; for (const t of y.all('.elrow')) { y.click(t); await sleep(20); inp = y.all('#panels input[type=file]').find(n => /image/.test(n.accept || '')); if (inp) break; }
    if (inp) { Object.defineProperty(inp, 'files', { value: [new y.W.File(['x'.repeat(9)], 'Logo.png', { type: 'image/png' })] }); inp.onchange(); await until(() => done, 3000); y.strip('a2'); await sleep(20); for (let i = 0; i < 20 && !JSON.stringify(y.slide('a1').layers).includes('/bin/ccc'); i++) { if (done) { const f = done; done = null; f(); } await sleep(50); } }
    ok('A picture still importing when you go to another slide lands on the layer it was for', JSON.stringify(y.slide('a1').layers).includes('/bin/' + 'c'.repeat(64)) && !y.slide('a2').layers, [!!inp, y.slide('a2').layers]); y.W.Image = Im; y.W.close(); }

  ok('no errors', !errors.length, errors.slice(0, 4).join(' | '));
  console.log('\nSHOWS-EDITOR RESULT  pass=' + pass + '  fail=' + fail + '  ERRORS=' + (errors.length ? errors.length : 'NONE'));
  process.exit(fail || errors.length ? 1 : 0);
})().catch(e => { console.log('**FAIL**  crashed: ' + (e && e.stack || e)); process.exit(1); });
