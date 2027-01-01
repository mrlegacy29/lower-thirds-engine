// SHOWS in a hurry: what goes wrong when somebody runs a service fast, and what was made for it.
//
// Checked here:
//   - after a clear, the arrow keys start with what was opened since, not with the old song;
//   - C goes back to the start of the chorus that is up, and the song goes on from there;
//   - the live place stays on its chorus when the order is changed under it;
//   - an announcement over a slide, and the scripture list behind a song, are said once, with a button;
//   - Undo and Redo from the keyboard say what they did;
//   - a double-click on a prop or a message puts it up and leaves it up;
//   - the slide editor: no key moves or deletes a layer nobody picked, and the song goes on from its bar;
//   - the search box and the verse box: a clicker works in them, and Enter opens what was found;
//   - several songs into a playlist, one after the other.
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync(process.env.LT_HTML || path.join(__dirname, '..', 'lt.html'), 'utf8').replace('  let presets=loadPresets();', (m) => m + 'window.__ev=(c)=>eval(c);');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const errors = [];

function boot(seed) {
  const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null;
      w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = () => {};
      w.fetch = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}), text: () => Promise.resolve('') });
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
      w.console.error = (...a) => errors.push(a.join(' ').slice(0, 300));
      w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message));
      Object.keys(seed).forEach(k => w.localStorage.setItem(k, typeof seed[k] === 'string' ? seed[k] : JSON.stringify(seed[k])));
    } });
  return { W: dom.window, D: dom.window.document };
}
const g = (id, name, l) => ({ id, name, color: '#2E7CF6', slides: l.map((t, i) => ({ id: id + (i + 1), text: t })) });
const DOC = () => ({ v: 1,
  pres: [
    { id: 'pa', name: 'Song A', kind: 'song', groups: [g('v', 'Verse 1', ['verse one', 'more of one']), g('c', 'Chorus', ['chorus top', 'chorus end']), g('w', 'Verse 2', ['verse two']), g('b', 'Bridge', ['the bridge'])],
      arrs: [{ id: 'ar', name: 'Usual', order: ['v', 'c', 'w', 'c', 'b', 'c'] }], arr: 'ar' },
    { id: 'pb', name: 'Song B', kind: 'song', groups: [g('x', 'Verse 1', ['joy one', 'joy two'])] },
    { id: 'pc', name: 'Grace', kind: 'song', groups: [g('y', 'Verse 1', ['grace one'])] },
    { id: 'ps', name: 'John 3:16', kind: 'scripture', groups: [{ id: 's', name: '', slides: [{ id: 's1', text: 'For God so loved the world\nJohn 3:16 KJV', label: '16' }] }] },
    { id: 'pn', name: 'Coffee', kind: 'announcement', dest: 'ann', groups: [g('n', '', ['Coffee after the service', 'Youth on Friday'])] }],
  playlists: [{ id: 'l1', name: 'Sunday', items: [{ id: 'h1', kind: 'header', name: 'Song time', color: '#2A2A66' }, { id: 'i1', kind: 'pres', ref: 'pa' }, { id: 'i2', kind: 'pres', ref: 'pb' }, { id: 'i3', kind: 'pres', ref: 'ps' }] }],
  props: [{ id: 'o1', name: 'Logo', text: 'LOGO' }], msgs: [{ id: 'm1', text: 'Blue Honda, your lights are on', color: '#E5484D' }],
  screens: [{ id: 'main', show: { lower: true, slides: 'auto', media: true } }] });

function kit(ui, doc) {
  const { W, D } = boot({ 'pplt.shows.v1': doc || DOC(), 'pplt.view.v1': '"shows"', 'pplt.showsui.v1': ui || { tab: 'playlists', list: 'l1', mid: 'l1', pres: 'pa', listItem: 'i1' } });
  const T = W.ltShows, $ = (id) => D.getElementById(id), q = (s) => D.querySelector(s), all = (s) => [...D.querySelectorAll(s)];
  const k = { W, D, T, $, q, all, ev: (c) => W.__ev(c) };
  k.click = (n, o) => n.dispatchEvent(new W.MouseEvent('click', Object.assign({ bubbles: true, cancelable: true, detail: 1 }, o || {})));
  k.key = (c, o, on) => { const e = new W.KeyboardEvent('keydown', Object.assign({ key: c, bubbles: true, cancelable: true }, o || {})); (on || (D.activeElement && D.activeElement !== D.body ? D.activeElement : D.body)).dispatchEvent(e); return e; };
  k.air = () => { const s = T.state(); return s && s.slide ? s.slide.text : ''; };
  k.ann = () => { const s = T.state(); return s && s.ann ? s.ann.text : ''; };
  k.next = () => { const n = q('#shNext .nt'); return n ? n.textContent : ''; };
  k.row = (t) => all('#shList .sh-row').find(r => r.querySelector('.nm') && r.querySelector('.nm').textContent === t);
  k.toast = () => { const t = $('shToast'); return t ? t.querySelector('span').textContent : ''; };
  k.toastB = (t) => all('#shToast button').find(b => b.textContent === t);
  k.type = (n, v) => { n.focus(); n.value = v; n.dispatchEvent(new W.Event('input', { bubbles: true })); };
  k.at = () => { const L = T.live(); return L.pres + '#' + L.idx; };
  k.it = (t) => all('.ctx-menu .ctx-l, .ctx-menu button').find(x => t.test(x.textContent));
  return k;
}
const from = { list: 'l1', item: 'i1', arr: '' };

(async () => {
  /* ---- F1: after a clear ---- */
  { const k = kit(); await sleep(450); const { T } = k;
    T.go('pa', 3, from); await sleep(20); T.clear('all'); await sleep(20);
    ok('cleared, nothing opened: Next is the same song', k.next() === 'verse two', k.next());
    k.click(k.row('Song B')); await sleep(30);
    ok('cleared, the next song opened: Next shows its first slide at once', k.next() === 'joy one', k.next());
    k.key(' '); await sleep(30); ok('...and space puts that up, not the old song', k.air() === 'joy one' && T.ui().pres === 'pb', k.air());
    k.key('ArrowRight'); await sleep(20); ok('...and it goes on from there', k.air() === 'joy two', k.air());
    T.go('pa', 3, from); await sleep(20); k.click(k.row('Song B')); await sleep(20); ok('a song opened while another is live: the live one goes on', k.next() === 'verse two', k.next());
    T.clear('slide'); await sleep(20); k.key('ArrowRight'); await sleep(20); ok('opened before the clear: that changes nothing either', k.air() === 'verse two', k.air());
    T.go('pa', 3, from); await sleep(20); T.clear('slide'); await sleep(20); k.click(k.row('Song A')); await sleep(20); k.key('ArrowRight'); await sleep(20); ok('the same song clicked again after a clear goes on where it was', k.air() === 'verse two', k.air());
    T.go('pa', 3, from); await sleep(20); T.clear('slide'); await sleep(20); k.ev('shActivate(shSecs.find(s=>s.item==="i2"))'); k.key('ArrowRight'); await sleep(20); ok('a part that only became the open one (no click on it in the list) changes nothing', k.air() === 'verse two', k.air());
    T.go('pa', 3, from); await sleep(20); T.clear('all'); await sleep(20); k.click(k.row('Song B')); await sleep(10); T.clear('all'); await sleep(10); k.key('ArrowRight'); await sleep(20); ok('a second clear with nothing up keeps what was opened', k.air() === 'joy one', k.air());
    T.go('pa', 3, from); await sleep(20); T.clear('all'); await sleep(20); k.click(k.row('Song B')); await sleep(20); const n = k.ev('(()=>{ const n=shNetNext(1); return n&&n.e.s.text; })()'); ok('a phone goes on with the same one', n === 'joy one', n);
    k.W.close(); }

  /* ---- F2: C, for the chorus ---- */
  { const k = kit(); await sleep(450); const { T } = k, live = async (i) => { k.click(k.row('Song A')); T.go('pa', i, from); await sleep(20); };      // v1 v2 c1 c2 w1 c1 c2 b1 c1 c2
    await live(6); k.key('c'); await sleep(20); ok('C in the second half of a chorus goes to the start of that chorus', k.at() === 'pa#5' && k.air() === 'chorus top', k.at());
    k.key('ArrowRight'); k.key('ArrowRight'); await sleep(20); ok('...so the bridge comes after it', k.air() === 'the bridge', k.air());
    await live(5); k.key('c'); await sleep(20); ok('C on the first slide of a chorus goes to the next one', k.at() === 'pa#8', k.at());
    await live(4); k.key('c'); await sleep(20); ok('C in a verse goes to the next chorus', k.at() === 'pa#5', k.at());
    await live(9); k.key('c'); await sleep(20); ok('C at the end of the last chorus: the start of that one, not the first of the song', k.at() === 'pa#8', k.at());
    await live(9); k.key('2'); await sleep(20); ok('none ahead: the nearest one before', k.at() === 'pa#4', k.at());
    k.W.close(); }

  /* ---- F3: an announcement left over the song ---- */
  { const k = kit({ tab: 'library', pres: 'pa' }); await sleep(450); const { T } = k;
    T.go('pa', 0); await sleep(20); T.go('pn', 0); await sleep(20); T.go('pa', 1); await sleep(20);
    ok('a wrong click on an announcement, then the same song again: it says the announcement is still up', /still up, over this slide/.test(k.toast()) && k.ann() === 'Coffee after the service', k.toast());
    const b = k.toastB('Announcement down'); k.click(b || k.D.body); await sleep(20); ok('...and its button takes it down, with the slide left up', !k.ann() && k.air() === 'more of one' && !k.$('shToast'), [k.ann(), k.air(), k.toast()]);
    T.go('pn', 0); await sleep(20); T.go('pa', 1); await sleep(20); k.click(k.q('#shToast .sh-tx') || k.D.body); T.go('pa', 2); T.go('pb', 0); await sleep(20); ok('said once: not for the slides and songs after it', !k.toast(), k.toast());
    T.go('pn', 1); await sleep(10); T.go('pa', 0); await sleep(20); ok('...nor when it goes on to its next slide', !k.toast() && k.ann() === 'Youth on Friday', k.toast());
    k.key('F7'); await sleep(20); T.go('pn', 0); await sleep(20); T.go('pa', 1); await sleep(20); ok('put up again, it is said again', /still up, over this slide/.test(k.toast()), k.toast());
    k.key('F7'); await sleep(20); ok('taken down some other way: the message goes too', !k.toast() && !k.ann(), k.toast());
    k.W.close(); }

  /* ---- F7: the live place, with the order changed under it ---- */
  { const k = kit(); await sleep(450);
    const f = (ids, near, idx) => k.ev('shTrack(' + JSON.stringify([...ids]) + ',' + JSON.stringify([...near]) + ',' + idx + ',' + JSON.stringify(near[idx]) + ')');
    ok('the first chorus taken out: the live place stays on the one with the bridge after it', f('VWcdBcdV', 'VcdWcdBcdV', 5) === 3, f('VWcdBcdV', 'VcdWcdBcdV', 5));
    ok('the last chorus taken out: it stays where it is', f('VcdWcdB', 'VcdWcdBcd', 5) === 5); ok('the one that is live taken out: the nearest one', f('VcdWBcd', 'VcdWcdBcd', 5) === 2 || f('VcdWBcd', 'VcdWcdBcd', 5) === 6, f('VcdWBcd', 'VcdWcdBcd', 5));
    ok('the same number as before: still the second of them', f('cdVcd', 'VcdWcd'.replace('W', ''), 4) === 4, f('cdVcd', 'Vcdcd', 4));
    const { T } = k; T.go('pa', 6, from); await sleep(20); k.ev('shEdit(()=>{ const a=shPres("pa").arrs[0]; a.order=a.order.concat("v"); })'); k.ev('shEdit(()=>{ const a=shPres("pa").arrs[0]; a.order=["v","w","c","b","c","v"]; })'); await sleep(20);
    k.key('ArrowRight'); await sleep(20); ok('...and the right arrow puts the bridge up', k.air() === 'the bridge', [k.air(), k.at()]); k.W.close(); }

  /* ---- F8: a double-click on a prop or a message ---- */
  { const k = kit({ tab: 'library', pres: 'pa', insp: 'props' }); await sleep(450); const { T } = k, dbl = (s) => { k.click(k.q(s)); k.click(k.q(s), { detail: 2 }); };
    dbl('[data-top="o1"][data-k="props"]'); await sleep(20); ok('a prop that is double-clicked is up', T.live().props.join() === 'o1', T.live().props);
    k.click(k.q('[data-top="o1"][data-k="props"]')); await sleep(20); ok('...and one click takes it down', !T.live().props.length);
    k.click(k.q('#shInsp [data-tab="msgs"]')); await sleep(20); dbl('[data-top="m1"][data-k="msgs"]'); await sleep(20); ok('a message that is double-clicked is up', T.live().msgs.join() === 'm1', T.live().msgs);
    k.click(k.q('[data-top="m1"][data-k="msgs"]'), { detail: 0 }); await sleep(20); ok('...and the keyboard takes it down', !T.live().msgs.length); k.W.close(); }

  /* ---- F6: the scripture list behind a song ---- */
  { const k = kit({ tab: 'library', pres: 'pa' }); await sleep(450); const { T } = k, list = () => k.ev('liveLog.length'), LIST = /scripture list is still up behind this song/;
    T.go('pa', 0); await sleep(20); ok('a song with no verse before it says nothing', !k.toast(), k.toast());
    T.go('ps', 0); await sleep(60); ok('a verse says nothing', list() === 1 && !k.toast(), [list(), k.toast()]);
    T.go('pa', 0); await sleep(60); ok('the first song slide after a verse says the scripture list is still up', LIST.test(k.toast()) && list() === 1, k.toast());
    k.click(k.toastB('Take the list down') || k.D.body); await sleep(60); ok('...and its button empties it, with the song left up', list() === 0 && k.air() === 'verse one' && !k.toast(), [list(), k.air(), k.toast()]);
    T.go('ps', 0); await sleep(60); T.go('pa', 0); await sleep(60); ok('the next list is said too', LIST.test(k.toast())); k.ev('manualClearList(true)'); await sleep(30); ok('...and F5 takes the message with it', !k.toast(), k.toast());
    T.go('ps', 0); await sleep(60); T.go('pa', 0); await sleep(60); k.click(k.q('#shToast .sh-tx') || k.D.body); T.go('pa', 1); T.go('ps', 0); await sleep(40); T.go('pa', 2); await sleep(60); ok('left up: said once for a list', list() > 0 && !k.toast(), k.toast());
    k.ev('manualClearList(true)'); await sleep(20); T.go('ps', 0); await sleep(60); T.go('pn', 0); await sleep(20); T.go('pa', 0); await sleep(60);
    ok('an announcement over it as well: that first', /announcement is still up/.test(k.toast()), k.toast()); k.click(k.toastB('Announcement down') || k.D.body); await sleep(20); T.go('pa', 1); await sleep(60); ok('...and the list with the next slide', LIST.test(k.toast()), k.toast());
    k.W.close(); }

  /* ---- F5: Undo says what it did ---- */
  { const k = kit(); await sleep(450); const { T } = k, z = (o) => k.key('z', Object.assign({ metaKey: true }, o || {}), k.D.body);
    z(); await sleep(10); ok('nothing to undo: it says so', k.toast() === 'There is nothing to undo.', k.toast());
    k.ev('shItemIn(shList("l1"),{ref:"pn"})'); await sleep(20); T.go('pa', 0, from); await sleep(10); k.key('F2'); await sleep(10); z(); await sleep(20);
    ok('Undo says what it took back', k.toast() === 'Undone: \u201cCoffee\u201d added to Sunday.', k.toast());
    k.click(k.toastB('Redo') || k.D.body); await sleep(20); ok('...and Redo in the note puts it back', T.doc().playlists[0].items.length === 5 && !k.toast(), [T.doc().playlists[0].items.length, k.toast()]);
    z(); await sleep(10); z({ shiftKey: true }); await sleep(10); ok('Redo from the keyboard says it too', k.toast() === 'Redone: \u201cCoffee\u201d added to Sunday.' && T.doc().playlists[0].items.length === 5, k.toast());
    k.ev('shEdit(()=>{ shDoc.msgs[0].text="Red Ford"; })'); await sleep(10); ok('a new change takes the note away: its button would undo that instead', !k.toast(), k.toast());
    const say = (code) => { k.ev('shEdit(()=>{ ' + code + ' })'); z(); return k.toast(); }, L = [
      ['shDoc.msgs[0].text="Gray van"', 'Undone: message \u201cGray van\u201d changed.'], ['shDoc.props.push(normProp({name:"Bulletin"}))', 'Undone: prop \u201cBulletin\u201d added.'], ['shDoc.pres=shDoc.pres.filter(p=>p.id!=="pc")', 'Undone: \u201cGrace\u201d deleted.'],
      ['shPres("pb").groups[0].slides.pop()', 'Undone: 1 slide taken out of \u201cSong B\u201d.'], ['shPres("pb").groups[0].slides[0].text="joy"', 'Undone: \u201cSong B\u201d changed.'], ['shList("l1").items.splice(1,2)', 'Undone: 2 items taken out of Sunday.'], ['shList("l1").name="Easter"', 'Undone: playlist \u201cEaster\u201d changed.'], ['shDoc.pres.reverse()', 'Undone: the order of the presentations.']];
    const bad = L.map(([c, w]) => [say(c), w]).filter(x => x[0] !== x[1]); ok('in a few words, whatever it was', !bad.length, bad);
    k.ev('shItemIn(shList("l1"),{ref:"pn"})'); k.click(k.toastB('Undo')); await sleep(10); ok('the Undo in a note needs no second note', !k.toast() && T.doc().playlists[0].items.length === 5, k.toast());
    k.W.close(); }

  /* ---- F9 and I4: the slide editor in the middle of a song ---- */
  { const k = kit({ tab: 'library', pres: 'pa' }); await sleep(450); const { T } = k, on = k.D, sl = (id) => [].concat(...T.doc().pres.map(p => [].concat(...p.groups.map(x => x.slides)))).find(s => s.id === id), L = () => k.ev('preview.elements.map(e=>[e.layout.x,e.layout.y])');
    T.go('pa', 2); await sleep(20); k.ev('shEdOpen("c1")'); await sleep(60); const was = JSON.stringify(L());
    for (const c of ['ArrowRight', 'ArrowRight', 'ArrowDown']) k.key(c, {}, on.body); await sleep(420);
    ok('the editor just opened: the arrow keys leave the words alone, and the slide has no design of its own', JSON.stringify(L()) === was && !(sl('c1').layers || []).length, [was, L()]);
    const steps = k.ev('uPast.length'); k.key('Delete', {}, on.body); k.key('Backspace', {}, on.body); await sleep(420); ok('...and so do Delete and Backspace', k.ev('uPast.length') === steps && !k.toast(), [steps, k.ev('uPast.length'), k.toast()]);
    k.ev('pvStage.pickMany([selectedId],selectedId)'); await sleep(20); k.key('ArrowRight', {}, on.body); await sleep(20); ok('...clicked, the arrows move them', JSON.stringify(L()) !== was, L());
    k.ev('histGo(true)'); await sleep(20); k.ev('shEdGo("v1")'); await sleep(40); const w2 = JSON.stringify(L()); k.key('ArrowRight', {}, on.body); await sleep(20); ok('another slide chosen: not until it is clicked there', JSON.stringify(L()) === w2);
    const nm = k.q('.elrow .nm'); k.click(nm); await sleep(20); k.key('ArrowRight', {}, on.body); await sleep(20); ok('...or picked in the Layers list', JSON.stringify(L()) !== w2, L());
    k.ev('shEdGo("v2")'); await sleep(40);

    const bar = () => k.$('shEdAir'), b = (i) => bar() && bar().querySelectorAll('button')[i], ta = k.$('shEdTa');
    ok('the bar says where the song is', !!bar() && !bar().hidden && bar().textContent === 'On air 3 of 10', bar() && bar().textContent);
    if (ta) k.type(ta, 'more of one, corrected'); k.click(b(1) || on.body); await sleep(60);
    ok('Next there goes on with the song', k.air() === 'chorus end' && !!bar() && bar().textContent === 'On air 4 of 10', k.air());
    ok('...the slide being edited stays open, with its words kept', k.ev('shEdOn()&&shLayerEdit.slide') === 'v2' && k.$('shEdTa').value === 'more of one, corrected' && sl('v2').text === 'more of one, corrected', [k.ev('shEdOn()&&shLayerEdit.slide'), sl('v2').text]);
    const dot = () => k.ev('[...document.querySelectorAll("#shEdStrip .sh-et.air")].map(t=>t.dataset.slide).join()'), liveId = () => k.ev('shLive.slide'); ok('...and the red dot in the strip is on the slide that is on air', dot() === liveId() && dot() !== '', [dot(), liveId()]);
    k.ev('pvStage.pickMany([selectedId],selectedId)'); k.key('ArrowDown', {}, on.body); k.click(b(1) || on.body); await sleep(20); ok('...and a layer moved a moment ago is kept first', (sl('v2').layers || []).length > 0 && k.air() === 'verse two', [(sl('v2').layers || []).length, k.air()]);
    k.click(b(0) || on.body); await sleep(20); ok('Back goes back', k.air() === 'chorus end', k.air());
    k.ev('shClear("slide")'); await sleep(20); ok('nothing up: it isn\'t there', !!bar() && bar().hidden); ok('...and no slide in the strip has the dot', dot() === '', dot());
    k.ev('shLayersDone(true)'); await sleep(40); T.open('pb'); T.go('pa', 2); T.open('pb'); await sleep(20); k.ev('shEdOpen()'); await sleep(60); k.click(b(1) || on.body); await sleep(40); ok('another song open in the editor: the one on air goes on', k.air() === 'chorus end' && k.ev('shEdOn()&&shLayerEdit.pres') === 'pb', k.air());
    k.W.close(); }

  /* ---- I2 and I5: the search box and the verse box ---- */
  { const k = kit(); await sleep(450); const { T } = k, s = k.$('shSearch');
    T.go('pa', 0, from); await sleep(20); s.focus(); k.key('ArrowRight'); await sleep(20); ok('the right arrow in an empty search box goes on with the song, and leaves the box', k.air() === 'more of one' && k.D.activeElement !== s, k.air());
    s.focus(); k.key(' '); await sleep(20); ok('...space is typed', k.air() === 'more of one' && k.D.activeElement === s);
    k.type(s, 'joy'); k.key('ArrowRight'); await sleep(20); ok('with words in the box the arrows are the box\'s', k.air() === 'more of one' && k.D.activeElement === s); k.key('PageDown'); await sleep(20); ok('...but a clicker still works', k.air() === 'chorus top' && k.D.activeElement !== s, k.air());
    s.focus(); k.key('PageUp'); await sleep(20); ok('...both ways', k.air() === 'more of one', k.air()); k.type(s, '');
    { const v = k.$('shQsQ') || k.D.body; v.focus(); k.key('ArrowRight', {}, v); await sleep(20); ok('the verse box does the same', v !== k.D.body && k.air() === 'chorus top' && k.D.activeElement !== v, k.air()); }

    const up = k.air(); k.type(s, 'song'); k.key('Enter'); await sleep(30); ok('Enter in the search box opens the first presentation, not a header', T.ui().pres === 'pa' && k.D.activeElement !== s, [T.ui().pres, k.D.activeElement.id]);
    k.type(s, 'joy'); k.key('Enter'); await sleep(30); ok('...the one that matches', T.ui().pres === 'pb' && T.ui().listItem === 'i2', T.ui().pres);
    k.ev('shEdit(()=>{ shPres("pb").name="Every verse"; })'); T.open('pa'); k.type(s, 'verse'); k.key('Enter'); await sleep(30); ok('...and a name goes before words on a slide', T.ui().pres === 'pb', T.ui().pres);
    k.type(s, 'grace'); k.key('Enter'); await sleep(30); ok('none in the playlist: Enter looks in the library', T.ui().tab === 'library' && s.value === 'grace' && !!k.row('Grace'), T.ui().tab); k.key('Enter'); await sleep(30); ok('...and Enter again opens it', T.ui().pres === 'pc', T.ui().pres);
    ok('nothing went on air by it', k.air() === up, k.air());
    T.clear('all'); await sleep(20); k.type(s, 'joy'); k.key('Enter'); await sleep(20); k.key('ArrowRight'); await sleep(20); ok('opened with Enter after a clear: the arrows start with it', k.air() === 'joy one', k.air()); k.W.close(); }

  /* ---- I3: several songs into a playlist ---- */
  { const k = kit(); await sleep(450); const { T } = k, box = () => k.q('.lt-ask input[type="text"]'), n = () => T.doc().playlists[0].items.length, was = n();
    k.click(k.$('shItemAdd')); await sleep(20); k.click(k.it(/^From the library/)); await sleep(30);
    k.type(box(), 'grace'); k.key('Enter', {}, box()); await sleep(30); ok('From the library: after one song the box stays open, empty, and says what was added', n() === was + 1 && !!box() && box().value === '' && /Added: Grace/.test(k.q('.lt-ask').textContent), [n(), !!box()]);
    if (box()) { k.type(box(), 'song b'); k.key('Enter', {}, box()); await sleep(30); } ok('...and the next one goes in after it', T.doc().playlists[0].items.slice(-2).map(i => i.ref).join() === 'pc,pb', T.doc().playlists[0].items.map(i => i.ref));
    { const r = k.all('.lt-ask .sh-row').find(x => /^Coffee/.test(x.textContent)) || k.D.body; k.click(r); await sleep(10); const r2 = k.all('.lt-ask .sh-row').find(x => /^Coffee/.test(x.textContent)) || k.D.body; k.click(r2, { detail: 2 }); await sleep(20); ok('a double-click adds it once', n() === was + 3, n()); }
    const d = k.all('.lt-ask button').find(b => b.textContent === 'Done'); k.click(d || k.D.body); await sleep(20); ok('Done closes it', !!d && !k.q('.lt-ask')); T.undo(); ok('each song is its own step of Undo', n() === was + 2, n());
    k.key('f', { metaKey: true }, k.D.body); await sleep(30); k.type(box(), 'grace'); k.key('Enter', {}, box()); await sleep(30); ok('Find a presentation still closes on the first one', !k.q('.lt-ask') && T.ui().pres === 'pc', T.ui().pres); k.W.close(); }

  ok('no errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log('\nSHOWS-HURRY RESULT  pass=' + pass + '  fail=' + fail + '  ERRORS=' + (errors.length ? errors.slice(0, 3).join(' | ') : 'NONE'));
  process.exit(fail || errors.length ? 1 : 0);
})().catch(e => { console.log('**FAIL**  threw: ' + e.stack); console.log('\nSHOWS-HURRY RESULT  pass=' + pass + '  fail=' + (fail + 1) + '  ERRORS=THREW'); process.exit(1); });
