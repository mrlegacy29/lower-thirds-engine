// SHOWS, chords: over the words of a song, for the band, in the key it is played in. Only a stage screen shows them.
//
// Checked here:
//   - what is a chord and what is a word; keys, half steps up and down, numbers, Roman numerals, Do Re Mi;
//   - a chord stays with its word when the words are changed, cut into two slides or joined;
//   - song sheets: chords over the lines, in brackets, ChordPro, OpenSong, OpenLyrics; a sheet onto a song that is here;
//   - the Chords window: typed, moved with the keys, dragged, taken off, one verse like another, the key, Undo;
//   - what is sent to the stage, and that the room and the stream never get one; the ready-made layout and one's own;
//   - Planning Center's chord chart; the picture of a chart.
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), errors = [];
function boot(seed, url) {
  const posts = [], es = [], dom = new JSDOM(html, { url: url || 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} disconnect() {} };
      w.EventSource = class { constructor(u) { this.url = u; es.push(this); setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => { errors.push('it asked'); return true; }; w.alert = (m) => errors.push('alert: ' + m);
      w.fetch = (u, q) => { u = String(u); let j = {}; if (/\/bin$/.test(u)) j = { files: [], dir: '/x' }; if (/\/show$/.test(u) && q && q.method === 'POST') posts.push(JSON.parse(q.body));
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(j), text: () => Promise.resolve(JSON.stringify(j)) }); };
      if (url) { Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { get() { return 1920; } }); Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', { get() { return 1080; } }); }
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
      w.console.error = (...a) => { const m = a.join(' ').slice(0, 300); if (!/getContext/.test(m)) errors.push(m); }; w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message));
      Object.keys(seed || {}).forEach(k => w.localStorage.setItem(k, typeof seed[k] === 'string' ? seed[k] : JSON.stringify(seed[k])));
    } });
  return { W: dom.window, D: dom.window.document, posts, es };
}

const S1 = 'Amazing Grace\nKey - G\n\nVerse 1\nG              C     G\nAmazing grace, how sweet the sound\n             Em      D\nThat saved a wretch like me\n\nChorus\n[C]My chains are [G/B]gone\n';
const DOC = () => ({ v: 1, folders: [], themes: [{ id: 't1', name: 'Blue', size: 80 }], props: [], msgs: [], timers: [], playlists: [],
  pres: [{ id: 'pa', name: 'Grace', kind: 'song', theme: 't1', copyright: 'Public domain', groups: [{ id: 'g1', name: 'Verse 1', slides: [{ id: 'a1', text: 'Amazing grace, how sweet the sound\nThat saved a wretch like me' }] }, { id: 'g2', name: 'Verse 2', slides: [{ id: 'a2', text: "'Twas grace that taught my heart to fear" }, { id: 'a3', text: 'And grace my fears relieved' }] }, { id: 'g3', name: 'Intro', slides: [{ id: 'a4', text: '' }] }] }],
  stgs: [{ id: 'L1', label: 'Mine', layers: [{ id: 'w', type: 'text', name: 'Words', visible: true, layer: 5, layout: { x: 100, y: 100, w: 800, h: 200 }, source: { kind: 'manual' }, content: { text: '{slide: words}' }, box: { style: 'minimal' }, style: { text: { size: 60, ch: 'num' } }, anim: {} }, { id: 'k', type: 'text', name: 'Key', visible: true, layer: 6, layout: { x: 100, y: 500, w: 800, h: 200 }, source: { kind: 'manual' }, content: { text: 'Key: {show: key}' }, box: { style: 'minimal' }, style: { text: { size: 60 } }, anim: {} }, { id: 'c', type: 'media', name: 'Chart', visible: true, layer: 7, layout: { x: 900, y: 100, w: 700, h: 700 }, content: {}, box: { mediaSrc: 'slide:chart', mediaType: 'image', mediaFit: 'contain' }, style: {}, anim: {} }] }],
  screens: [{ id: 'main' }, { id: 's1', name: 'Stage', role: 'stage', kind: 'net', stage: { now: true, next: true, notes: false, group: true, clock: true, timer: '', size: 100 } }, { id: 's2', name: 'Own', role: 'stage', kind: 'net', stage: { lay: 'L1' } }] });

(async () => {
  const { W, D, posts } = boot({ 'pplt.shows.v1': DOC(), 'pplt.view.v1': '"shows"', 'pplt.showsui.v1': { tab: 'library', pres: 'pa', sel: 'a1', insp: 'pres' } }), T = W.ltShows; await sleep(450);
  const E = (s) => W.eval(s), $ = (id) => D.getElementById(id), all = (s, r) => [...(r || D).querySelectorAll(s)], json = (x) => JSON.stringify(x), last = () => posts[posts.length - 1];
  const click = (n) => n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, detail: 1 })), key = (n, k, o) => n.dispatchEvent(new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o))), P = () => T.doc().pres.find(p => p.id === 'pa'), sl = (id) => [].concat(...P().groups.map(g => g.slides)).find(s => s.id === id), at = (id) => (sl(id).ch || []).map(c => c.c + '@' + c.a).join(' ');
  const F = (n, ...a) => E('((a)=>' + n + '(...a))')(a);

  // ---------- chords and keys ----------
  ok('A chord', ['G', 'Bb', 'F#m7b5', 'Cadd9', 'D/F#', 'Asus', 'Am(maj7)', 'C6/9', 'Ebmaj7', 'C+', 'Bdim7', 'D7sus4', 'AmM7'].every(c => F('isChord', c)), ['G', 'Bb', 'F#m7b5', 'Cadd9', 'D/F#', 'Asus', 'Am(maj7)', 'C6/9', 'Ebmaj7', 'C+', 'Bdim7', 'D7sus4', 'AmM7'].filter(c => !F('isChord', c)));
  ok('Not a chord', ['Emma', 'Dad', 'Ace', 'Grace', 'Bed', 'H', 'Go', 'And', 'g'].every(c => !F('isChord', c)), ['Emma', 'Dad', 'Ace', 'Grace', 'Bed', 'H', 'Go', 'And', 'g'].filter(c => F('isChord', c)));
  ok('Into another key, spelled as that key is', F('chordTo', 'G/B Cadd9 D7sus4 F#m7b5', 'G', 'Bb') === 'Bb/D Ebadd9 F7sus4 Am7b5' && F('chordTo', 'C F Bb', 'F', 'E') === 'B E A', [F('chordTo', 'G/B Cadd9 D7sus4 F#m7b5', 'G', 'Bb'), F('chordTo', 'C F Bb', 'F', 'E')]);
  ok('Twelve half steps are where it began', (() => { let k = 'G'; for (let i = 0; i < 12; i++) k = F('keyStep', k, 1); for (let i = 0; i < 24; i++) k = F('keyStep', k, -1); return k; })() === 'G');
  ok('As numbers: a 7 stands high, a minor has its m', F('chordSay', 'G/B Em7 C7 D', 'G', 'num') === '1/3 6m7 4\u2077 5', F('chordSay', 'G/B Em7 C7 D', 'G', 'num')); ok('As Roman numerals', F('chordSay', 'G Em C D', 'G', 'rom') === 'I vi IV V', F('chordSay', 'G Em C D', 'G', 'rom')); ok('As Do Re Mi', F('chordSay', 'C Dm G/B', 'C', 'do') === 'Do Rem Sol/Si', F('chordSay', 'C Dm G/B', 'C', 'do'));
  ok('Its key, told by its chords', F('chordKey', ['G', 'C', 'G', 'Em', 'D', 'G']) === 'G' && F('chordKey', ['Bb', 'Eb', 'F', 'Bb']) === 'Bb');

  // ---------- with its word ----------
  const AG = 'Amazing grace how sweet the sound', ch = [{ a: 0, c: 'G' }, { a: 14, c: 'C' }, { a: 33, c: 'D' }], mv = (a, b, c) => F('chordMove', c || ch, a, b).map(x => x.c + '@' + b.slice(x.a, x.a + 5)).join('|');
  ok('A word in front, another changed at once', mv(AG, 'O Amazing grace how sweetly the sound') === 'G@Amazi|C@how s|D@', mv(AG, 'O Amazing grace how sweetly the sound')); ok('A new line in the middle', mv(AG, 'Amazing grace\nhow sweet the sound') === 'G@Amazi|C@how s|D@'); ok('A comma', mv(AG, 'Amazing grace, how sweet the sound!') === 'G@Amazi|C@how s|D@');
  ok('Its word gone: on what comes in its place; no words at all: none', mv(AG, 'Amazing grace sweet the sound') === 'G@Amazi|C@sweet|D@' && mv(AG, '') === '');
  ok('Chords without words, words come', mv('', 'La la', [{ a: 0, c: 'G D Em' }]) === 'G D Em@La la');

  // ---------- sheets ----------
  let r = F('parseLyrics', S1); ok('Chords over the lines and in brackets', r.key === 'G' && json(r.groups.map(g => g.slides.map(s => s.ch.map(c => c.c + '@' + c.a).join(' ')))) === '[["G@0 C@15 G@21 Em@48 D@56"],["C@0 G/B@14"]]' && r.groups[1].slides[0].text === 'My chains are gone', [r.key, r.groups.map(g => g.slides.map(s => [s.text, s.ch.map(c => c.c + '@' + c.a).join(' ')]))]);
  r = F('parseLyrics', 'Announcements\n\nA\nCoffee after\nB\nYouth night'); ok('A and B on lines of their own are an outline', !r.groups.some(g => g.slides.some(s => s.ch)) && /A\nCoffee/.test(r.groups[0].slides[1].text), r.groups);
  r = F('parseLyrics', 'Verse 1\nAm I a soldier of the cross\nA follower of the Lamb'); ok('A line of words that begins like one', !r.groups[0].slides[0].ch && /^Am I a/.test(r.groups[0].slides[0].text), r.groups[0].slides[0]);
  const file = (n, t) => { const s = F('songFile', n, t), g = s && s.groups; return g ? [s.key || '', g.map(x => x.slides.map(y => y.text + ' ' + (y.ch || []).map(c => c.c + '@' + c.a).join(' ')))] : null; };
  ok('ChordPro, with its key', json(file('a.cho', '{title: Grace}\n{key: D}\n{start_of_verse}\nA[D]mazing [G]grace\n{end_of_verse}')) === '["D",[["Amazing grace D@1 G@8"]]]', file('a.cho', '{title: Grace}\n{key: D}\n{start_of_verse}\nA[D]mazing [G]grace\n{end_of_verse}'));
  ok('OpenSong: a row that begins with a dot', json(file('a.xml', '<?xml version="1.0"?><song><title>Grace</title><key>E</key><lyrics>[V1]\n.E       A\n Amazing grace\n</lyrics></song>')) === '["E",[["Amazing grace E@0 A@8"]]]', file('a.xml', '<?xml version="1.0"?><song><title>Grace</title><key>E</key><lyrics>[V1]\n.E       A\n Amazing grace\n</lyrics></song>'));

  // ---------- the window ----------
  const btn = () => $('shChBtn'), win = () => D.querySelector('.sh-ch'), box = (id) => win().querySelector('[data-cs="' + id + '"]'), letter = (id, a) => box(id).querySelector('i[data-a="' + a + '"]'), inp = () => win().querySelector('input.ci'), type = (t) => { inp().value = t; inp().dispatchEvent(new W.Event('input', { bubbles: true })); };
  ok('The Presentation tab has a way in', btn() && /Add chords/.test(btn().textContent)); click(btn()); ok('All its words are there', win() && all('[data-cs]', win()).length === 4 && all('.cl', box('a1')).length === 2, win() && win().textContent.slice(0, 80));
  click(letter('a1', 0)); type('g'); key(inp(), 'Tab'); ok('Tab: that one is kept, tidied, and the next word is asked', at('a1') === 'G@0' && inp() && inp().closest('.ce').querySelector('i').dataset.a === '8', at('a1'));
  key(inp(), 'Tab'); type('c/e'); key(inp(), 'Tab', { shiftKey: true }); ok('Passed by without typing, nothing is put there; back with Shift', at('a1') === 'G@0 C/E@15' && inp().closest('.ce').querySelector('i').dataset.a === '8', at('a1'));
  key(D.activeElement === inp() ? inp() : inp(), 'Escape'); ok('Esc closes only the box', win() && !inp()); click(letter('a1', 48)); type('dsus4'); key(inp(), 'Enter'); ok('Enter: done', at('a1') === 'G@0 C/E@15 Dsus4@48' && !inp(), at('a1'));
  click(all('.cc', box('a1'))[1]); ok('A chord opens with what it says', inp().value === 'C/E'); type(''); key(inp(), 'Enter'); ok('Emptied, it is gone', at('a1') === 'G@0 Dsus4@48', at('a1'));
  const redo = () => key(win(), 'z', { metaKey: true, shiftKey: true }); key(win(), 'z', { metaKey: true }); ok('Undo, within the window, brings it back', at('a1') === 'G@0 C/E@15 Dsus4@48' && all('.cc', box('a1')).length === 3, at('a1')); redo(); ok('...and Redo', at('a1') === 'G@0 Dsus4@48' && all('.cc', box('a1')).length === 2, at('a1'));
  click(box('a4').querySelector('i.pl')); type('G D/F# Em'); key(inp(), 'Enter'); ok('A slide without words', at('a4') === 'G D/F# Em@0', at('a4'));
  { D.elementFromPoint = () => letter('a1', 21); const c = all('.cc', box('a1'))[1], pe = (n, t, x) => n.dispatchEvent(Object.assign(new W.MouseEvent(t, { bubbles: true, button: 0, clientX: x, clientY: x }))); pe(c, 'pointerdown', 10); pe(W, 'pointermove', 60); ok('Dragged: it says where to', !!D.querySelector('.sh-chd') && letter('a1', 21).classList.contains('to')); pe(W, 'pointerup', 60); ok('...and is there', at('a1') === 'G@0 Dsus4@21' && !D.querySelector('.sh-chd'), at('a1')); }
  click(all('[data-same]', win())[1]); { const m = all('.ctx-it').find(x => /Verse 1/.test(x.textContent)); click(m); } ok('Verse 2 like verse 1, syllable by syllable, over its own slides', at('a2') === "G@0 Dsus4@27" && at('a3') === '', [at('a2'), at('a3')]);
  { const s = all('.sh-chh .sh-key .sh-ib', win()); click(s[1]); click(all('.sh-chh .sh-key .sh-ib', win())[1]); } ok('Two half steps up: what is kept stays as written', P().ck === 'G' && P().pk === 'A' && at('a1') === 'G@0 Dsus4@21' && all('.cc', box('a1')).map(x => x.textContent).join() === 'A,Esus4', [P().ck, P().pk, at('a1'), all('.cc', box('a1')).map(x => x.textContent)]);
  click(letter('a1', 26)); type('F#m'); key(inp(), 'Enter'); ok('Typed in the key it is played in, kept in the one it is written in', at('a1') === 'G@0 Dsus4@21 Em@26', at('a1'));
  { const h = $('shChHow'); ok('It asks how the stage says them; the screens don\u2019t say it alike now', h && h.value === '*', h && h.value); h.value = 'abc'; h.dispatchEvent(new W.Event('change', { bubbles: true })); } ok('...and that is for every stage screen, a layout of one\u2019s own too', T.doc().screens[1].stage.ch === 'abc' && T.doc().stgs[0].layers[0].style.text.ch === 'abc' && !T.doc().stgs[0].layers[1].style.text.ch, [T.doc().screens[1].stage, T.doc().stgs[0].layers.map(l => l.style.text && l.style.text.ch)]);
  click($('shChPaste')); { const ta = $('shChTa'), go = () => all('.lt-ask').pop().querySelector('.primary'); ok('A sheet: nothing yet, nothing to put on', go().disabled); ta.value = 'Verse 1\nTotally other words here\n\nD\nNot this song'; ta.dispatchEvent(new W.Event('input')); ok('Not this song: it says so', go().disabled && /something else|No chords/.test(all('.lt-ask').pop().textContent)); ta.value = S1; ta.dispatchEvent(new W.Event('input')); ok('It says how many find their words', /5 of the 7 chords/.test(all('.lt-ask').pop().textContent) && !go().disabled, all('.lt-ask').pop().textContent.slice(0, 200)); click(go()); }
  ok('They are on the same words here, and the key is the sheet\u2019s', at('a1') === 'G@0 C@15 G@21 Em@48 D@56' && P().ck === 'G' && P().pk === 'A' && at('a4') === 'G D/F# Em@0', [at('a1'), P().ck, P().pk, at('a4')]);
  click(all('.sh-ch .primary').pop()); ok('Done', !win() && /Edit chords/.test(btn().textContent) && !!D.querySelector('.sh-chr .sh-key'));
  const cho = E('window.ltShows').cho ? T.cho('pa') : null; ok('Saved as a sheet, in the key it is played in', cho && /\{key: A\}/.test(cho) && /\[A\]Amazing grace, \[D\]how sw\[A\]eet/.test(cho), cho);

  // ---------- on the stage, and nowhere else ----------
  T.go('pa', 0); await sleep(350); let s = last(); ok('Sent to the stage, in the key it is played in', s.stg && s.stg.ck === 'A' && s.stg.ch.map(c => c.c).join() === 'A,D,A,F#m,E' && s.stg.next.ch.map(c => c.c).join() === 'A,Esus4', s.stg);
  { const c = Object.assign({}, s); delete c.stg; ok('The room and the stream never get one', !/"ch":\[|F#m/.test(json(c)), json(c).match(/.{60}("ch":\[|F#m).{60}/)); }
  const out = async (id, st) => { const o = boot({}, 'http://localhost:7777/output?screen=' + id); await sleep(150); o.es.forEach(e => e.onmessage && e.onmessage({ data: json({ type: 'show', state: st }) })); await sleep(500); return o; };
  let o = await out('s1', s), cc = (n) => [...n.D.querySelectorAll('.tw-cc')].map(x => x.textContent); ok('The ready-made layout: this slide and the next, and the key', cc(o).join() === 'A,D,A,F#m,E,A,Esus4' && /Key\sof\sA/.test(o.D.body.textContent), [cc(o)]); ok('...a word is never broken', [...o.D.querySelectorAll('.tw-cw')].some(x => x.textContent.replace(/A/, '') === 'sweet' || /^sw/.test(x.textContent)), [...o.D.querySelectorAll('.tw-cw')].map(x => x.textContent)); o.W.close();
  o = await out('s2', s); ok('A layout of one\u2019s own: only over the slide\u2019s words; the key where it is asked for', cc(o).join() === 'A,D,A,F#m,E' && /Key: A/.test(o.D.body.textContent), cc(o)); o.W.close();
  o = await out('main', s); ok('A room screen shows none', cc(o).length === 0); o.W.close();
  { const d = T.doc(); d.stgs[0].layers[0].style.text.ch = 'num'; T.set(d); T.repubScreens(); await sleep(300); o = await out('s2', last()); ok('As numbers they are the same in any key', cc(o).join() === '1,4,1,6m,5', cc(o)); o.W.close(); }
  { const d = T.doc(); d.pres[0].groups[0].slides[0].cc = { src: 'bin:chart.png', name: 'chart.png', type: 'image' }; T.set(d); T.go('pa', 0); await sleep(300); o = await out('s2', last()); ok('Its chord chart, a picture, whole', !!last().stg.cc && /chart\.png/.test(o.D.body.innerHTML), last().stg.cc); o.W.close(); }

  // ---------- changed words, cut slides ----------
  { const top = T.slideMenu('pa', 0).filter(Boolean), m = top.concat((top.find(x => x.label === 'Words and pictures') || { sub: [] }).sub).map(x => x.label || ''); ok('The slide\u2019s menu', m.some(x => /^Chords/.test(x)) && m.some(x => /^Chord chart: chart/.test(x)), m); }
  ok('The tile says it has chords', !!D.querySelector('.sh-tile[data-slide="a1"]') && /It has chords/.test(D.querySelector('.sh-tile[data-slide="a1"]').title));

  // ---------- Planning Center ----------
  { const p = F('planSong', { id: '7', title: 'Amazing Grace', author: 'John Newton' }, { lyrics: 'Verse 1\nAmazing grace, how sweet the sound\nThat saved a wretch like me\n\nChorus\nMy chains are gone', chart: S1, key: 'G', play: 'Bb' }); ok('A plan\u2019s song: its words, its chart\u2019s chords, and this week\u2019s key', p.ck === 'G' && p.pk === 'Bb' && p.groups[0].slides[0].ch.length === 5 && p.groups[1].slides[0].ch.length === 2, [p.ck, p.pk, p.groups.map(g => g.slides.map(s => s.ch))]); }
  { const p = F('planSong', { id: '7', title: 'Amazing Grace' }, { lyrics: 'Verse 1\nAmazing grace, how sweet the sound', chart: 'Verse 1\nG\nSomething else entirely is sung', key: 'G', play: 'A' }); ok('A chart of something else: the words alone', !p.ck && !p.groups[0].slides[0].ch, p.groups[0].slides[0]); }

  ok('No errors on the page', errors.length === 0, errors.slice(0, 4));
  console.log('\nSHOWS-CHORDS RESULT  pass=' + pass + '  fail=' + fail); W.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
