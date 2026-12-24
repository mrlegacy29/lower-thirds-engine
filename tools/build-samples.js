// Writes overlays/samples/library.json: the sample library that "Add samples" in Shows puts in.
//
//   node tools/build-samples.js          writes it
//   node tools/build-samples.js --check  only says what the app's own check would change in it
//
// The pictures, films and sounds beside it come from build-sample-media.js and build-sample-sounds.js.
// Every id begins with "smp": that is how the app finds the samples again to take them out.
// The words are the app's own, the King James Bible, and hymns in the public domain. Nothing here
// goes on air, sends or starts by itself: the calendar's entries are off, equipment is at 127.0.0.1.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const { JSDOM } = require('jsdom');
const ROOT = path.join(__dirname, '..'), DIR = path.join(ROOT, 'overlays', 'samples');
const { SILENT } = require('./build-sample-sounds.js');

const SANS = "'LTE Archivo','Segoe UI',Arial,sans-serif", SERIF = "Georgia,'Times New Roman',serif";
const ICE = '#8CC8FF', GOLD = '#F4C77B', INK = '#2B2420', RUST = '#9A4B2C';

/* ---------- the app's own functions, out of lt.html ---------- */
function engine() {
  const dom = new JSDOM(fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8'), { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} }; w.EventSource = class { close() {} };
      w.fetch = async () => ({ ok: true, status: 200, json: async () => ({}), text: async () => '{}' });
      w.Element.prototype.animate = () => ({ cancel() {}, finished: Promise.resolve() });
      w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
      w.console.error = () => {};
    } });
  return dom.window;
}

function make(W) {
  const E = (n) => W.eval(n), themeElement = E('themeElement'), createElement = E('createElement'), boxDefaults = E('boxDefaults'), animDefaults = E('animDefaults'), loopDefaults = E('loopDefaults'), styleDefaults = E('styleDefaults');

  /* ---------- the files ---------- */
  const media = [], F = {}, KIND = { jpg: 'image', png: 'image', mp4: 'video', mp3: 'audio' };
  const file = (file, name, more) => { const b = fs.readFileSync(path.join(DIR, file)), sha = crypto.createHash('sha256').update(b).digest('hex'), ext = file.split('.').pop(), k = file.replace(/\..*/, '');
    media.push(Object.assign({ file, name, kind: KIND[ext], ext, bytes: b.length, sha }, more)); F[k] = { sha: sha + '.' + ext, name, type: KIND[ext], bytes: b.length }; };
  file('mountain.jpg', 'Mountain morning'); file('dawn.jpg', 'Dawn over the hills'); file('night.jpg', 'Night over the town'); file('candles.jpg', 'Candlelight'); file('rays.jpg', 'Blue rays'); file('paper.jpg', 'Paper and window light');
  file('logo.png', 'Your Church logo'); file('mark.png', 'Your Church mark'); file('chart.png', 'Amazing Grace chord chart');
  file('countdown.mp4', 'Countdown, ten seconds'); file('drift.mp4', 'Drifting light'); file('dust.mp4', 'Gold dust'); file('snow.mp4', 'Snowfall at night');
  file('walk-in.mp3', 'Walk in'); file('pad.mp3', 'Soft pad'); file('silent-night.mp3', 'Silent Night, piano'); file('chime.mp3', 'Chime');
  const pic = (k, o) => Object.assign({ src: '/bin/' + F[k].sha, type: F[k].type, name: F[k].name, fit: 'cover' }, F[k].type === 'video' ? { loop: true } : {}, o);

  /* ---------- layers ---------- */
  let n = 0; const id = (p) => p + (++n).toString(36);
  // words: at x, y, w, h. o: as a theme's look, and part (live words), anim, loop, build, when, style (more of the letters'), box
  const T = (name, [x, y, w, h], text, o) => { o = o || {};
    if (o.valign === 'bottom' && !o.padY) { y -= 28; h += 56; o = Object.assign({}, o, { padY: 28 }); }      // room under tight letters, or they are taken to run over and get smaller
    const e = themeElement(Object.assign({ font: SANS, size: 48, weight: '500', color: '#FFFFFF', align: 'left', valign: 'top', padX: 0, padY: 0, lh: 1.28, shadow: true }, o), text, null);
    e.id = o.id || id('smpe'); e.name = name; e.clearImmune = false; e.layer = o.z == null ? n : o.z; e.layout = { x, y, w, h }; e.dock = { on: false, to: '', x, y, w, h };
    e.anim = animDefaults(Object.assign({ in: 'fade', out: 'fade', durIn: 400, durOut: 400 }, o.anim)); if (o.part != null) e.source = Object.assign({ kind: 'live' }, o.part ? { part: o.part } : {});
    if (o.style) Object.assign(e.style.text, o.style); if (o.box) Object.assign(e.box, o.box); if (o.loop) e.loop = loopDefaults(o.loop); if (o.build) e.build = o.build; if (o.when) e.when = o.when; if (o.mk) e.content.mk = o.mk; return e; };
  // a shape: a panel, a line, a circle
  const P = (name, at, fill, o) => { o = o || {}; return T(name, at, '', Object.assign({}, o, { box: Object.assign({ style: 'solid', useGrad: false, fill1: fill, opacity: o.op == null ? 1 : o.op, radius: o.r || 0, shadow: false, blur: 0, accent: false, padX: 0, padY: 0 }, o.box) })); };
  const grad = (ang, ...st) => ({ useGrad: true, gradAngle: ang, fill1: st[0][1], fill2: st[st.length - 1][1], grad: { k: 'lin', st: st.map(q => q[2] === 1 ? q.slice(0, 2) : q) } });
  // the picture gets darker toward the words
  const SCRIM = (ang, a, b) => P('Shade', [0, 0, 1920, 1080], '#04070F', { z: 0, box: grad(ang, [0, '#04070F', a == null ? .82 : a], [100, '#04070F', b || 0]) });
  const M = (name, [x, y, w, h], k, o) => { o = o || {}; const e = createElement('media'); e.id = id('smpe'); e.name = name; e.layer = o.z == null ? n : o.z; e.layout = { x, y, w, h }; e.dock = { on: false, to: '', x, y, w, h };
    e.box = boxDefaults(Object.assign({ style: 'minimal', useGrad: false, opacity: 0, accent: false, shadow: !!o.shadow, blur: 0, padX: 0, padY: 0, radius: o.r || 0, mediaSrc: '/bin/' + F[k].sha, mediaType: F[k].type, mediaFit: o.fit || 'cover' }, o.box));
    e.anim = animDefaults(Object.assign({ in: 'fade', out: 'fade', durIn: 400, durOut: 400 }, o.anim)); if (o.loop) e.loop = loopDefaults(o.loop); if (o.build) e.build = o.build; if (o.when) e.when = o.when; return e; };
  const BAR = (x, y, w, c, o) => P('Accent line', [x, y, w || 120, 6], c || ICE, Object.assign({ r: 3 }, o));
  const click = (n, by, rest) => ({ i: Object.assign({ n, on: 'click' }, by ? { by } : {}, rest ? { rest } : {}) });
  const eyebrow = (x, y, text, c, o) => T('Small line', [x, y, 1500, 50], text, Object.assign({ size: 28, weight: '700', letter: 7, upper: true, color: c || ICE, valign: 'center', shadow: false }, o));

  /* ---------- themes: each with slides of its own ---------- */
  const TH = (t, slides) => Object.assign({ area: 'full', font: SANS, size: 80, weight: '700', color: '#FFFFFF', align: 'center', valign: 'center', upper: false, italic: false, lh: 1.24, letter: 0, shadow: true, padX: 150, padY: 100, bgOpacity: 0, bgColor: '#060A14' }, t, { slides });
  const LV = (name, at, part, o) => T(name, at, '', Object.assign({ part }, o));
  const themes = [
    TH({ id: 'smp-th-modern', name: 'Modern dark', bg: pic('rays') }, [
      { id: 'words', label: 'Words', text: 'Amazing grace! how sweet the sound\nThat saved a wretch like me!', layers: null },
      { id: 'title', label: 'Title', text: 'A Light in the Dark\nThe first week of the series', layers: [
        LV('First line', [160, 300, 1600, 330], 'first', { size: 140, weight: '800', valign: 'bottom', lh: 1.04, letter: -2 }), BAR(164, 664, 180), LV('The rest', [160, 706, 1500, 200], 'rest', { size: 50, weight: '400', color: '#C9D6EA' })] },
      { id: 'scripture', label: 'Scripture', text: 'The light shineth in darkness; and the darkness comprehended it not.\nJohn 1:5 (KJV)', layers: [
        LV('Verse', [180, 130, 1560, 690], 'body', { size: 70, weight: '500', align: 'center', valign: 'center', lh: 1.34 }), BAR(900, 858, 120), LV('Reference', [180, 886, 1560, 80], 'ref', { size: 38, weight: '700', color: ICE, align: 'center', valign: 'center', letter: 2 })] },
      { id: 'lower', label: 'Lower third', text: 'Alex Morgan\nGuest speaker', layers: [
        P('Panel', [110, 800, 1000, 178], '#0A1424', { r: 16, op: .97 }), P('Edge', [110, 800, 12, 178], ICE, { r: 6 }), LV('Name', [160, 816, 920, 88], 'first', { size: 62, weight: '800', valign: 'center', shadow: false }), LV('What they do', [160, 900, 920, 58], 'rest', { size: 34, weight: '400', color: '#C9D6EA', valign: 'center', shadow: false })] },
      { id: 'guide', label: 'Guide', text: 'Click a slide and it is up\nWhat to try, in a sentence or two.', layers: [
        SCRIM(90, .55, .15), LV('First line', [160, 250, 1600, 230], 'first', { size: 104, weight: '800', valign: 'bottom', lh: 1.06, letter: -1 }), BAR(164, 512, 120, GOLD), LV('What to try', [160, 556, 1500, 400], 'rest', { size: 50, weight: '400', color: '#DCE6F5', lh: 1.42 })] },
      { id: 'quote', label: 'Quote', text: 'Our heart is restless, until it repose in Thee.\nAugustine', layers: [
        T('Mark', [150, 90, 400, 340], '\u201c', { size: 420, font: SERIF, weight: '400', color: ICE, lh: 1, shadow: false }), LV('Quote', [220, 330, 1480, 420], 'first', { size: 76, font: SERIF, weight: '400', italic: true, valign: 'center', lh: 1.3 }), LV('Who said it', [220, 790, 1480, 100], 'rest', { size: 38, weight: '700', color: ICE, letter: 2 })] }]),
    TH({ id: 'smp-th-mountain', name: 'Mountain morning', bg: pic('mountain'), size: 84, valign: 'center' }, [
      { id: 'words', label: 'Words', text: 'Through many dangers, toils and snares,\nI have already come;', layers: [SCRIM(180, .5, .5), LV('Words', [120, 120, 1680, 840], '', { size: 78, weight: '700', align: 'center', valign: 'center', lh: 1.3 })] },
      { id: 'title', label: 'Title', text: 'Amazing Grace\nJohn Newton, 1779', layers: [SCRIM(180, .3, .55), LV('First line', [120, 330, 1680, 260], 'first', { size: 150, weight: '800', align: 'center', valign: 'bottom', lh: 1.05, letter: -2 }), LV('The rest', [120, 620, 1680, 120], 'rest', { size: 44, weight: '400', align: 'center', color: '#E7E3F2' })] }]),
    TH({ id: 'smp-th-classic', name: 'Candlelight, with serifs', font: SERIF, weight: '400', size: 82, lh: 1.3, bg: pic('candles'), bgColor: '#120904' }, [
      { id: 'words', label: 'Words', text: 'O come, let us adore Him,\nChrist the Lord!', layers: [SCRIM(180, .42, .42), LV('Words', [140, 110, 1640, 860], '', { font: SERIF, weight: '400', size: 86, align: 'center', valign: 'center', lh: 1.32 })] },
      { id: 'title', label: 'Title', text: 'Christmas Eve\nCarols and readings by candlelight', layers: [SCRIM(180, .35, .45), LV('First line', [140, 310, 1640, 270], 'first', { font: SERIF, weight: '400', size: 148, align: 'center', valign: 'bottom', lh: 1.05 }), BAR(885, 616, 150, GOLD), LV('The rest', [140, 652, 1640, 130], 'rest', { font: SERIF, weight: '400', italic: true, size: 48, align: 'center', color: '#F3DFC0' })] },
      { id: 'scripture', label: 'Scripture', text: 'Glory to God in the highest, and on earth peace, good will toward men.\nLuke 2:14 (KJV)', layers: [SCRIM(180, .5, .5), LV('Verse', [200, 110, 1520, 720], 'body', { font: SERIF, weight: '400', size: 68, align: 'center', valign: 'center', lh: 1.38 }), LV('Reference', [200, 880, 1520, 80], 'ref', { font: SERIF, weight: '400', italic: true, size: 40, align: 'center', valign: 'center', color: GOLD })] }]),
    TH({ id: 'smp-th-paper', name: 'Paper, with dark words', font: SERIF, weight: '400', size: 78, color: INK, shadow: false, lh: 1.34, bg: pic('paper'), bgColor: '#F6EFDF' }, [
      { id: 'words', label: 'Words', text: 'He leadeth me beside the still waters.', layers: null },
      { id: 'title', label: 'Title', text: 'Psalm 23\nThe Lord is my shepherd', layers: [LV('First line', [160, 330, 1600, 250], 'first', { font: SERIF, weight: '400', size: 150, color: INK, shadow: false, valign: 'bottom', lh: 1.05 }), BAR(166, 612, 150, RUST), LV('The rest', [160, 650, 1600, 130], 'rest', { font: SERIF, weight: '400', italic: true, size: 50, color: '#6A5648', shadow: false })] },
      { id: 'scripture', label: 'Scripture', text: 'The LORD is my shepherd; I shall not want.\nPsalm 23:1 (KJV)', layers: [LV('Verse', [190, 130, 1540, 700], 'body', { font: SERIF, weight: '400', size: 74, color: INK, shadow: false, valign: 'center', lh: 1.4 }), BAR(194, 866, 90, RUST), LV('Reference', [190, 890, 1540, 80], 'ref', { font: SANS, weight: '700', size: 34, color: RUST, shadow: false, valign: 'center', letter: 2 })] }]),
  ];

  /* ---------- presentations ---------- */
  // "A[G]mazing [G7]grace!": the chords stand in the words
  const sung = (t) => { const ch = []; let out = ''; t.split(/(\[[^\]]+\])/).forEach(x => { const m = /^\[(.+)\]$/.exec(x); if (m) ch.push({ a: out.length, c: m[1] }); else out += x; }); return { text: out, ...(ch.length ? { ch } : {}) }; };
  const COL = { verse: '#2E7CF6', chorus: '#E5484D', ending: '#8E4EC6', title: '#6E7B8B', gold: '#8A6D2F', teal: '#12A594', orange: '#F2A23A', green: '#46A758', cyan: '#3DB9CF' };
  const G = (gid, name, color, slides) => ({ id: gid, name, color, slides: slides.map((s, i) => Object.assign({ id: gid + '-' + (i + 1), text: '', layers: null }, typeof s === 'string' ? sung(s) : s.sung ? Object.assign(sung(s.sung), s, { sung: undefined }) : s)) });
  const pres = [], put = (p) => { p.groups.forEach(g => g.slides.forEach(s => { Object.keys(s).forEach(k => s[k] === undefined && delete s[k]); })); pres.push(Object.assign({ arrs: [], arr: '', notes: '', copyright: '', tx: null, updated: 0 }, p)); };
  const bgOn = (p, m) => { p[0].slides[0].bg = m; return p; }, D = (type, dur, o) => Object.assign({ type, dur, ease: 'smooth' }, o);
  const PD = 'Public domain.';

  put({ id: 'smp-p-grace', name: 'Amazing Grace', kind: 'song', folder: 'smp-f-songs', theme: 'smp-th-mountain', tx: D('dissolve', 700), ck: 'G', pk: 'G', copyright: 'Words: John Newton, 1779; last verse anonymous. Tune: New Britain, American folk melody.\n' + PD,
    notes: 'Chords are over the words, for the stage screens. Change the key it is played in under Presentation, on the right, and every chord follows.',
    groups: bgOn([
      G('t', 'Title', COL.title, [{ text: 'Amazing Grace\nJohn Newton, 1779', tv: 'Title', notes: 'Piano alone, four bars.' }]),
      G('v1', 'Verse 1', COL.verse, [{ sung: 'A[G]mazing [G7]grace! how [C]sweet the [G]sound\nThat [G]saved a wretch like [D]me!', cc: pic('chart', { fit: 'contain' }), label: 'Quiet', lc: '#3DB9CF' }, { sung: 'I [G]once was [G7]lost, but [C]now am [G]found,\nWas [Em]blind, but [D]now I [G]see.', cc: pic('chart', { fit: 'contain' }) }]),
      G('v2', 'Verse 2', COL.verse, ["'Twas [G]grace that [G7]taught my [C]heart to [G]fear,\nAnd [G]grace my fears re[D]lieved;", 'How [G]precious [G7]did that [C]grace ap[G]pear\nThe [Em]hour I [D]first be[G]lieved!']),
      G('v3', 'Verse 3', COL.verse, ['Through [G]many [G7]dangers, [C]toils and [G]snares,\nI [G]have already [D]come;', "'Tis [G]grace hath [G7]brought me [C]safe thus [G]far,\nAnd [Em]grace will [D]lead me [G]home."]),
      G('v4', 'Verse 4', COL.verse, [{ sung: 'When [G]we\u2019ve been [G7]there ten [C]thousand [G]years,\nBright [G]shining as the [D]sun,', label: 'Everyone', lc: '#F2A23A' }, 'We\u2019ve [G]no less [G7]days to [C]sing God\u2019s [G]praise\nThan [Em]when we\u2019d [D]first be[G]gun.']),
    ], pic('mountain')),
    arrs: [{ id: 'all', name: 'All four verses', order: ['t', 'v1', 'v2', 'v3', 'v4'] }, { id: 'short', name: 'Short: first and last', order: ['v1', 'v4'] }], arr: 'all' });

  put({ id: 'smp-p-faithful', name: 'O Come, All Ye Faithful', kind: 'song', folder: 'smp-f-songs', theme: 'smp-th-classic', tx: D('candle', 900), copyright: 'Words: Latin, John Francis Wade, about 1743; English, Frederick Oakeley, 1841. Tune: Adeste Fideles.\n' + PD,
    notes: 'The chorus is there once and sung three times: the arrangement says when.',
    groups: bgOn([
      G('v1', 'Verse 1', COL.verse, ['O come, all ye faithful,\njoyful and triumphant,', 'O come ye, O come ye\nto Bethlehem.', 'Come and behold Him,\nborn the King of angels;']),
      G('c', 'Chorus', COL.chorus, ['O come, let us adore Him,\nO come, let us adore Him,', 'O come, let us adore Him,\nChrist the Lord!']),
      G('v2', 'Verse 2', COL.verse, ['Sing, choirs of angels,\nsing in exultation,', 'Sing, all ye citizens\nof heaven above:', 'Glory to God,\nall glory in the highest;']),
      G('v3', 'Verse 3', COL.verse, ['Yea, Lord, we greet Thee,\nborn this happy morning;', 'Jesus, to Thee be\nall glory given;', 'Word of the Father,\nnow in flesh appearing;']),
    ], pic('dust')),
    arrs: [{ id: 'sung', name: 'As it is sung', order: ['v1', 'c', 'v2', 'c', 'v3', 'c'] }, { id: 'once', name: 'One verse', order: ['v1', 'c'] }], arr: 'sung' });

  const lines = ['Silent night, holy night,', 'All is calm, all is bright', 'Round yon virgin mother and Child.', 'Holy Infant, so tender and mild,', 'Sleep in heavenly peace,', 'Sleep in heavenly peace.'];
  put({ id: 'smp-p-silent', name: 'Silent Night, with piano', kind: 'song', folder: 'smp-f-songs', theme: 'smp-th-classic', tx: D('dissolve', 1200), ck: 'Bb', pk: 'Bb', copyright: 'Words: Joseph Mohr, 1818; English, John Freeman Young, 1859. Music: Franz Xaver Gruber.\n' + PD,
    notes: 'The first slide starts the piano, and the words follow it by themselves. Press Audio under the picture on the right to stop it.',
    groups: bgOn([G('t', 'Title', COL.title, [{ text: 'Silent Night\nClick once: the piano plays, and the words follow it', tv: 'Title' }]), G('v1', 'Verse 1', COL.verse, lines.map((t) => ({ text: t })))], pic('night')),
    tl: { a: 'smp-a-silent', go: true, t: [{ s: 't-1', i: 0, at: 0 }].concat(lines.map((t, i) => ({ s: 'v1-' + (i + 1), i: 0, at: SILENT.cues[i] }))) } });

  const lx = (q, name) => [{ do: 'lx', id: 'smpdesk', c: { w: 'cue', l: '1', q: String(q), name } }];
  put({ id: 'smp-p-joy', name: 'Joy to the World', kind: 'song', folder: 'smp-f-songs', theme: 'smp-th-modern', tx: D('snow', 900), copyright: 'Words: Isaac Watts, 1719. Music: Lowell Mason, 1848.\n' + PD,
    notes: 'Keys 1 to 4 jump to a verse. The first slide of each has a lighting cue: it is only sent once this computer controls the equipment.',
    groups: bgOn([
      G('v1', 'Verse 1', COL.verse, [{ text: 'Joy to the world! the Lord is come;\nLet earth receive her King;', key: '1', acts: lx(1, 'Bright and warm') }, 'Let every heart prepare Him room,\nAnd heaven and nature sing.']),
      G('v2', 'Verse 2', COL.verse, [{ text: 'Joy to the earth! the Savior reigns;\nLet men their songs employ;', key: '2', acts: lx(2, 'Blue') }, 'While fields and floods,\nrocks, hills and plains\nRepeat the sounding joy.']),
      G('v3', 'Verse 3', COL.verse, [{ text: 'No more let sins and sorrows grow,\nNor thorns infest the ground;', key: '3', acts: lx(3, 'Low') }, 'He comes to make His blessings flow\nFar as the curse is found.']),
      G('v4', 'Verse 4', COL.verse, [{ text: 'He rules the world with truth and grace,\nAnd makes the nations prove', key: '4', acts: lx(4, 'Everything up') }, 'The glories of His righteousness,\nAnd wonders of His love.']),
    ], pic('snow')) });

  put({ id: 'smp-p-holy', name: 'Holy, Holy, Holy', kind: 'song', folder: 'smp-f-songs', theme: 'look:smplooksong', tx: D('push', 600, { dir: 'left' }), copyright: 'Words: Reginald Heber, 1826. Music: Nicaea, John B. Dykes, 1861.\n' + PD,
    notes: 'This song is drawn with one of Builder\u2019s looks in place of a theme. Change the look in Builder and the song follows.',
    groups: bgOn([
      G('v1', 'Verse 1', COL.verse, ['Holy, holy, holy!\nLord God Almighty!', 'Early in the morning\nour song shall rise to Thee;', 'Holy, holy, holy,\nmerciful and mighty!', 'God in three Persons,\nblessed Trinity!']),
      G('v2', 'Last verse', COL.verse, ['Holy, holy, holy!\nLord God Almighty!', 'All Thy works shall praise Thy name,\nin earth, and sky, and sea;', 'Holy, holy, holy,\nmerciful and mighty!', 'God in three Persons,\nblessed Trinity!']),
    ], pic('rays')) });

  /* readings, out of the Bibles that come with the app */
  const bib = (i) => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'looks', 'bibles', i + '.json.gz')))), KJV = bib('kjv'), RV = bib('rv1909'), many = E('bibMany'), bibMake = E('bibMake');
  const read = (pid, ref, b, opt, more, fix) => { const p = JSON.parse(JSON.stringify(bibMake(KJV, b, many(ref, []).list[0].items, opt))); p.groups.forEach(g => { delete g.k; g.slides.forEach(s => { s.layers = null; }); }); if (fix) fix([].concat(...p.groups.map(g => g.slides)), p); put(Object.assign(p, { id: pid, folder: 'smp-f-read' }, more)); };
  read('smp-p-luke', 'Luke 2:1-14', null, { per: 'fill', max: 230 }, { theme: 'smp-th-classic', tx: D('dissolve', 600), copyright: 'King James Version. ' + PD }, (s) => { s[0].bg = pic('night'); s[1].tx = D('book', 1200, { dir: 'left' }); s[s.length - 1].bg = pic('dust'); });
  read('smp-p-psalm', 'Psalm 23', null, { per: 'fill', max: 200 }, { theme: 'smp-th-paper', tx: D('wipe', 700, { dir: 'left' }), copyright: 'King James Version. ' + PD }, (s) => { s[0].bg = pic('paper'); s[1].tx = D('page', 1100, { dir: 'left' }); });
  read('smp-p-john', 'John 3:16-17', RV, { per: 'one', max: 420 }, { theme: 'smp-th-modern', tx: D('dissolve', 600), copyright: 'King James Version and Reina-Valera 1909. ' + PD }, (s, p) => { s[0].bg = pic('dawn'); p.name = 'John 3:16\u201317, English and Spanish'; });

  /* slides of other kinds */
  put({ id: 'smp-p-welcome', name: 'Welcome', kind: 'custom', folder: 'smp-f-slides', theme: 'smp-th-modern', tx: D('iris', 900),
    notes: 'The clock and the next item fill themselves in: they are linked words.',
    groups: bgOn([G('w', 'Welcome', COL.teal, [
      { text: 'Welcome\nWe are glad you are here', label: 'With a clock', layers: [SCRIM(90, .78, 0), M('Logo', [156, 130, 407, 110], 'logo', { fit: 'contain' }), eyebrow(160, 380, '{date: long}', GOLD), LV('First line', [160, 430, 1500, 200], 'first', { size: 172, weight: '800', letter: -4, lh: 1.05, valign: 'center' }), LV('The rest', [160, 640, 1300, 90], 'rest', { size: 54, weight: '400', color: '#E4EAF5' }), T('Until we begin', [160, 850, 1400, 90], 'We begin at 11:00, in {timer: Until 11:00}', { size: 40, weight: '600', color: '#FFFFFF', valign: 'center' })] },
      { text: 'Make yourself at home\nCoffee and tea are in the lobby\nChildren\u2019s rooms are down the hall on the left\nA question? Ask anyone with a name badge', label: 'One line at a time', layers: [SCRIM(90, .86, .2), LV('First line', [160, 170, 1600, 180], 'first', { size: 104, weight: '800', letter: -1, valign: 'bottom' }), BAR(164, 384, 140, GOLD), LV('Lines', [160, 440, 1500, 460], 'rest', { size: 56, weight: '400', lh: 1.75, anim: { in: 'slide-up', durIn: 500, dist: 40 }, build: { i: { n: 0, on: 'with', by: 'line', rest: 'click' } } })] },
      { text: 'Coming up next\n{playlist: next}', label: 'The next item', layers: [SCRIM(90, .8, .1), eyebrow(160, 400, 'Coming up next', GOLD), T('Next item', [160, 450, 1600, 300], '{playlist: next}', { size: 120, weight: '800', letter: -2, lh: 1.08 })] },
    ])], pic('dawn')) });

  const mark = (text, w, o) => { const a = text.indexOf(w); if (a < 0) throw new Error(w); return Object.assign({ a, e: a + w.length, t: w }, o); };
  const s1 = 'Darkness is only where\nthe light has not come yet.', s2 = 'You are the light of the world. A city on a hill cannot be hid.', fill = 'God\u2019s light is near,\nit is free,\nand it is for you.';
  put({ id: 'smp-p-message', name: 'The Message: A Light in the Dark', kind: 'custom', folder: 'smp-f-slides', theme: 'smp-th-modern', tx: D('dissolve', 500),
    notes: 'Everything a message needs: a title, points that come one at a time, words to fill in, a verse, a quote, and notes only the speaker sees.',
    groups: bgOn([
      G('a', 'Opening', COL.teal, [{ text: 'A Light in the Dark\nJohn 1:1\u20135', tv: 'Title', notes: 'Welcome everyone. Ask: when did you last sit in the dark?' }, { text: 'The light shineth in darkness; and the darkness comprehended it not.\nJohn 1:5 (KJV)', tv: 'Scripture', notes: 'Read it twice, slowly.', tx: D('candle', 1000) }]),
      G('b', 'Points', COL.verse, [
        { text: 'Three things about light\nIt comes to us\nIt shows the way\nIt is meant to be shared', label: 'Click for each point', notes: 'One click for each point. Pause after the second.', layers: [
          SCRIM(90, .6, .1), LV('Heading', [160, 130, 1600, 150], 'first', { size: 92, weight: '800', letter: -1, valign: 'center' }),
          ...['It comes to us', 'It shows the way', 'It is meant to be shared'].reduce((l, t, i) => { const y = 350 + i * 200, a = { in: 'slide-left', durIn: 550, dist: 90 }; return l.concat(P('Panel ' + (i + 1), [160, y, 1300, 160], '#FFFFFF', { r: 18, op: .09, anim: a, build: click(i * 3) }), T('Number ' + (i + 1), [160, y, 170, 160], String(i + 1), { size: 88, weight: '800', color: [ICE, GOLD, '#9BE3B4'][i], align: 'center', valign: 'center', shadow: false, anim: a, build: { i: { n: i * 3 + 1, on: 'with' } } }), T('Point ' + (i + 1), [350, y, 1080, 160], t, { size: 58, weight: '600', valign: 'center', shadow: false, anim: a, build: { i: { n: i * 3 + 2, on: 'with' } } })); }, [])] },
        { text: fill, bw: 'ul', label: 'Fill in the blanks', notes: 'Near. Free. For you. A click fills in each one.', mk: [mark(fill, 'near', { u: 1, c: GOLD }), mark(fill, 'free', { u: 1, c: GOLD }), mark(fill, 'for you', { u: 1, c: GOLD })] },
        { text: s1, label: 'Words with a look of their own', mk: [mark(s1, 'Darkness', { c: '#7D8BA3' }), mark(s1, 'light', { w: '900', c: GOLD, z: 130 }), mark(s1, 'yet', { i: 1 })] },
        { text: s2 + '\nMatthew 5:14', tv: 'Quote', tx: D('push', 600, { dir: 'up' }) }]),
      G('c', 'Closing', COL.ending, [
        { text: 'One small light\nWho will you share it with this week?', label: 'A picture beside the words', notes: 'Give them a quiet minute.', tx: D('split', 700), layers: [P('Dark', [0, 0, 1920, 1080], '#0A0F1B', { z: 0 }), M('Picture', [960, 0, 960, 1080], 'candles', { anim: { in: 'zoom-out', durIn: 1200 } }), LV('First line', [120, 330, 780, 260], 'first', { size: 96, weight: '800', letter: -1, valign: 'bottom', lh: 1.06 }), BAR(124, 624, 120, GOLD), LV('The rest', [120, 662, 760, 240], 'rest', { size: 46, weight: '400', color: '#C9D6EA' })] },
        { text: 'Band: come back up quietly', stg: true, label: 'Only on the stage screens', notes: 'The room shows no words while this one is up.' }]),
    ], pic('drift')) });

  const card = (k, tag, color, title, when, more) => ({ text: title + '\n' + when + '\n' + more, layers: [M('Picture', [0, 0, 1920, 1080], k, { z: 0 }), SCRIM(90, .92, .1), P('Tag', [160, 230, 60 + tag.length * 25, 64], color, { r: 32 }), T('Tag words', [160, 230, 60 + tag.length * 25, 64], tag, { size: 28, weight: '800', letter: 3, upper: true, align: 'center', valign: 'center', color: '#0A0F1B', shadow: false }), LV('Title', [160, 330, 1300, 260], 'first', { size: 116, weight: '800', letter: -2, lh: 1.04, valign: 'bottom' }), T('When', [160, 630, 1300, 70], when, { size: 46, weight: '700', color }), T('More', [160, 712, 1100, 160], more, { size: 42, weight: '400', color: '#DCE6F5' })] });
  put({ id: 'smp-p-news', name: 'Announcements, going round', kind: 'announcement', dest: 'ann', folder: 'smp-f-slides', theme: 'smp-th-modern', tx: D('cube', 900, { dir: 'left' }), adv: { s: 7, end: 'loop' },
    notes: 'Seven seconds each, round and round, until you clear them (F7). They are a layer of their own: the slides underneath stay as they are.',
    groups: [G('n', 'This week', COL.orange, [card('rays', 'This week', ICE, 'Coffee after the service', 'Today, in the lobby', 'Stay a while. Meet somebody new.'), card('candles', 'Tuesday', GOLD, 'An evening of prayer', 'Tuesday, 7:00 in the evening', 'Come for ten minutes or for the hour.'), card('mountain', 'Saturday', '#9BE3B4', 'Walk in the hills', 'Saturday, 9:00 in the morning', 'Good shoes, a bottle of water and a friend.'), card('dawn', 'Food drive', '#FFB3A7', 'Fill a shelf', 'All this month', 'Cans, rice, pasta and soap. The boxes are by the door.')])] });

  put({ id: 'smp-p-quote', name: 'A quote', kind: 'quote', folder: 'smp-f-slides', theme: 'smp-th-modern', tx: D('ink', 1100), copyright: 'Translated by E. B. Pusey, 1838. ' + PD,
    groups: bgOn([G('q', 'Quote', COL.ending, [{ text: 'Thou madest us for Thyself, and our heart is restless, until it repose in Thee.\nAugustine, Confessions', tv: 'Quote' }])], pic('rays')) });

  const qr = createElement('qr'); Object.assign(qr, { id: 'smpeqr', layer: 60, layout: { x: 1240, y: 250, w: 480, h: 560 } }); qr.dock = Object.assign({ on: false, to: '' }, qr.layout); qr.content = { text: 'https://example.org/give', label: 'Example code', fg: '#0A0F1B', bg: '#ffffff', quiet: 3, plate: true }; qr.style.label = styleDefaults({ font: SANS, size: 28, weight: '700', color: '#FFFFFF', upper: true, letter: 4 });
  put({ id: 'smp-p-give', name: 'Giving', kind: 'custom', folder: 'smp-f-slides', theme: 'smp-th-modern', tx: D('soft', 700), notes: 'The code goes to example.org. Open the slide with Edit and click the code to put your own address in it.',
    groups: bgOn([G('g', 'Giving', COL.green, [{ text: 'Thank you for giving\nScan the code with your phone, or use the box by the door.', label: 'A code to scan', layers: [SCRIM(90, .85, .35), eyebrow(160, 300, 'Giving', '#9BE3B4'), LV('First line', [160, 350, 1000, 280], 'first', { size: 112, weight: '800', letter: -2, lh: 1.06, valign: 'center' }), LV('The rest', [160, 660, 900, 180], 'rest', { size: 46, weight: '400', color: '#DCE6F5', lh: 1.4 }), qr] }])], pic('mountain')) });

  put({ id: 'smp-p-names', name: 'Names, at the foot', kind: 'custom', folder: 'smp-f-slides', theme: 'smp-th-modern', tx: D('fade', 400), notes: 'These use the slide called Lower third of the theme. Nothing covers the camera.',
    groups: [G('n', 'Names', COL.cyan, [{ text: 'Alex Morgan\nGuest speaker', tv: 'Lower third' }, { text: 'Sam Rivera\nWelcome team', tv: 'Lower third' }, { text: 'Jordan Lee\nYouth and children', tv: 'Lower third' }])] });

  const DESIGN = (label, title, rest, layers, more) => Object.assign({ text: title + '\n' + rest, label, layers: [P('Dark', [0, 0, 1920, 1080], '#070B16', { z: 0, box: grad(125, [0, '#0B1730', 1], [100, '#060811', 1]) }), LV('First line', [120, 90, 1680, 120], 'first', { size: 72, weight: '800', letter: -1, valign: 'center', shadow: false }), LV('The rest', [120, 210, 1680, 70], 'rest', { size: 36, weight: '400', color: '#A9B8D0', valign: 'center', shadow: false }), ...layers] }, more);
  put({ id: 'smp-p-design', name: 'What a slide can have on it', kind: 'custom', folder: 'smp-f-slides', theme: 'smp-th-modern', tx: D('zoom', 600), notes: 'Open any of these with Edit to see how it is made. Copy a layer into a slide of your own.',
    groups: [G('d', 'Design', COL.ending, [
      DESIGN('Shapes', 'Shapes and blends', 'Rectangles, circles, stars, arrows, or your own drawing', [
        P('Circle', [160, 400, 340, 340], ICE, { box: Object.assign({ shape: 'ellipse' }, grad(135, [0, '#8CC8FF', 1], [100, '#2A5BD7', 1])) }), P('Star', [590, 390, 360, 360], GOLD, { box: Object.assign({ shape: 'star', sh: { n: 5, in: 45 } }, grad(160, [0, '#FFE3A8', 1], [100, '#E08A2E', 1])) }), P('Diamond', [1040, 400, 340, 340], '#C79BFF', { box: Object.assign({ shape: 'rhombus' }, grad(160, [0, '#E2C8FF', 1], [100, '#7A3FD0', 1])) }), P('Arrow', [1450, 450, 340, 240], '#9BE3B4', { box: Object.assign({ shape: 'arrow' }, grad(90, [0, '#2F9E6A', 1], [100, '#B9F2CD', 1])) }),
        P('Line', [160, 850, 1630, 4], '#FFFFFF', { op: .25 })]),
      DESIGN('Letters', 'Letters with a picture in them', 'Or a blend, an outline, a glow', [
        T('Picture letters', [100, 320, 1720, 420], 'LIGHT', { size: 400, weight: '900', align: 'center', valign: 'center', lh: 1, letter: -8, shadow: false, style: { fill: { k: 'media', src: '/bin/' + F.dawn.sha, type: 'image' } } }), T('Blend letters', [120, 780, 1680, 160], 'in every letter', { size: 110, weight: '800', align: 'center', valign: 'center', shadow: false, style: { fill: { k: 'grad', g: { k: 'lin', st: [[0, '#8CC8FF'], [50, '#C79BFF'], [100, '#F4C77B']] }, ang: 90 } } })]),
      DESIGN('Movement', 'Layers that move', 'Each comes in its own way; some never stand still', [
        P('Ring', [180, 390, 330, 330], '#0B1730', { box: { shape: 'ellipse', border: true, borderColor: ICE, borderW: 8 }, loop: { type: 'pulse', speed: 3, intensity: 8 }, anim: { in: 'pop', durIn: 700 } }), M('Picture', [640, 370, 640, 370], 'dawn', { r: 24, shadow: true, anim: { in: 'slide-up', durIn: 900, dist: 160 }, loop: { type: 'float', speed: 5, intensity: 10 } }), T('Letters', [1360, 390, 460, 330], 'One\nafter\nanother', { size: 84, weight: '800', valign: 'center', lh: 1.1, anim: { in: 'slide-left', durIn: 600, by: 'letter', gap: 45 } }),
        P('Strip', [0, 900, 1920, 90], '#8CC8FF', { op: .14 }), T('Words that run', [0, 900, 1920, 90], 'These words run along the foot of the screen for as long as the slide is up      \u2022      ', { size: 44, weight: '600', valign: 'center', shadow: false, loop: { type: 'ticker', speed: 18, dir: 'left' } })]),
      DESIGN('Shown only when', 'A layer that waits for its moment', 'Start the timer Ten seconds, under Timers on the right', [
        T('Time', [160, 330, 1600, 380], '{timer: Ten seconds}', { size: 330, weight: '800', align: 'center', valign: 'center', lh: 1, letter: -6 }), T('While it runs', [160, 730, 1600, 100], 'It is running', { size: 60, weight: '600', color: ICE, align: 'center', valign: 'center', when: { m: 'all', c: [{ k: 'timer', is: 'run', id: 'smp-t-ten', n: 'Ten seconds' }, { k: 'timer', is: 'left', id: 'smp-t-ten', n: 'Ten seconds' }] } }), T('When it is over', [160, 850, 1600, 130], 'Time is up!', { size: 90, weight: '900', color: GOLD, align: 'center', valign: 'center', when: { m: 'all', c: [{ k: 'timer', is: 'done', id: 'smp-t-ten', n: 'Ten seconds' }] } })]),
    ])] });

  const act = (title, rest, more) => Object.assign({ text: title + '\n' + rest, tv: 'Guide' }, more);
  put({ id: 'smp-p-acts', name: 'Slide actions, one of each', kind: 'custom', folder: 'smp-f-slides', theme: 'smp-th-modern', tx: D('dissolve', 400), notes: 'What a slide does besides showing its words is under Slide, on the right.',
    groups: bgOn([
      G('a', 'One of each', COL.orange, [
        act('A slide can do things', 'The next slides each do one thing as they go up. Press the right arrow key and watch the picture on the right.'),
        act('This one started a timer', 'Five minutes, counting down: {timer: Five minutes}', { acts: [{ do: 'timer', id: 'smp-t-five', act: 'restart' }], label: 'Timer' }),
        act('This one put the logo up', 'It is a prop. It stays while the slides under it change.', { acts: [{ do: 'prop', id: 'smp-o-logo', on: true }], label: 'Prop' }),
        act('This one put up a message', 'It is along the foot, with the time in it.', { acts: [{ do: 'msg', id: 'smp-m-soon', on: true }], label: 'Message' }),
        act('This one started music', 'A soft pad that goes round until somebody stops it.', { acts: [{ do: 'audio', act: 'play', id: 'smp-a-pad' }], label: 'Music' }),
        act('This one spoke to the platform', 'The stage screens say \u201cTwo minutes left\u201d. The room doesn\u2019t see it.', { acts: [{ do: 'stm', on: true, text: 'Two minutes left' }], label: 'Stage message' }),
        act('This one changed the picture', 'A new background with its own transition, and a chime.', { bg: pic('dawn'), tx: D('clouds', 1100), acts: [{ do: 'audio', act: 'play', id: 'smp-a-chime' }], label: 'Background and chime' }),
        act('This one goes on by itself', 'In {slide: auto} the last slide comes.', { adv: 6, label: 'Goes on by itself' }),
        act('And this one put it all away', 'One macro took down the logo, the message, the music and the note to the platform.', { mac: 'smp-x-away', label: 'Macro', bg: pic('drift') })])], pic('drift')) });

  // [name, transition, picture]: the slide comes in with what it is named after
  const L_ = { dir: 'left' }, PAGES = [['Page turn', D('page', 1100, L_), 'mountain'], ['Peel a corner', D('peel', 1100, L_), 'paper'], ['Book', D('book', 1200, L_), 'dawn'], ['Flip through a book', D('flipthru', 1600, L_), 'paper'], ['Spiral notepad', D('notepad', 1200), 'rays'], ['Tear in two', D('tear', 1100), 'candles'], ['Gatefold', D('gatefold', 1200), 'paper'], ['Fold a letter', D('letter', 1300), 'night'], ['Scroll', D('scroll', 1300), 'paper'], ['Spinning newspaper', D('newspaper', 1200), 'mountain']];
  const TX = [['Rays from above', D('glory', 1300), 'rays'], ['Gold edge', D('gilded', 1200, L_), 'candles'], ['Sunrise', D('dawn', 1300), 'dawn'], ['Church window', D('arch', 1100), 'mountain'], ['Northern lights', D('aurora', 1300), 'night'], ['Watercolor', D('watercolor', 1300), 'dawn'], ['Cube', D('cube', 1000, L_), 'rays'], ['Jigsaw', D('jigsaw', 1300), 'mountain'], ['Broken glass', D('shards', 1100), 'night'], ['Snowfall', D('snow', 1300), 'night'], ['Candlelight', D('candle', 1300), 'candles'], ['Stage curtain', D('curtain', 1300), 'dawn']];
  const named = ([name, tx, k]) => ({ text: name, tx, label: name, bg: pic(k), layers: k === 'paper' ? [LV('Name', [120, 240, 1680, 600], '', { size: 190, font: SERIF, weight: '400', color: INK, shadow: false, align: 'center', valign: 'center', lh: 1.05 })] : [SCRIM(180, .2, .5), LV('Name', [120, 240, 1680, 600], '', { size: 190, weight: '900', letter: -4, align: 'center', valign: 'center', lh: 1 })] });
  const own = (type, dur, o) => ({ in: 'fade', out: 'fade', durIn: dur, durOut: dur, tin: D(type, dur, o) }), both = (a, b) => Object.assign(own(...a), { tout: D(b[0], b[1], b[2]) });
  put({ id: 'smp-p-trans', name: 'Transitions to try', kind: 'custom', folder: 'smp-f-slides', theme: 'smp-th-modern', tx: D('dissolve', 400), notes: 'Each slide has a transition of its own. Under Slide, on the right, pick another and press the slide again.',
    groups: [G('t', 'Transitions', COL.title, [{ text: 'Transitions\nPress the right arrow key: each slide comes in its own way.', tv: 'Title', bg: pic('drift') }]),
      G('p', 'Turning pages', COL.gold, PAGES.map(named)), G('k', 'Light, shapes and movement', COL.cyan, TX.map(named)),
      G('i', 'Each thing in its own way', COL.ending, [
        { text: '', label: 'Each its own', notes: 'Open this slide with Edit, click one of its pieces, and look under Motion: In its own way.', bg: pic('drift'), layers: [
          T('Heading', [160, 130, 1600, 170], 'Each piece comes and goes its own way', { size: 84, weight: '800', valign: 'center', letter: -1, anim: both(['soft', 900, { dir: 'right' }], ['dissolve', 400]) }),
          M('Picture that opens like a book', [160, 370, 500, 520], 'mountain', { r: 18, shadow: true, anim: both(['book', 1200, L_], ['page', 900, L_]) }), M('Picture in a circle', [710, 370, 500, 520], 'candles', { r: 18, shadow: true, anim: both(['iris', 1100], ['shards', 900]) }), M('Picture in pieces', [1260, 370, 500, 520], 'dawn', { r: 18, shadow: true, anim: both(['jigsaw', 1300], ['ink', 900]) })] },
        { text: 'Even the words\ncan come in\none by one', label: 'Word by word', tx: D('dissolve', 500, { by: 'word', gap: 90 }), bg: pic('drift'), layers: [SCRIM(180, .2, .5), LV('Words', [120, 240, 1680, 600], '', { size: 130, weight: '900', letter: -2, align: 'center', valign: 'center', lh: 1 })] }])] });

  /* the words of the tour */
  const tour = (k, name, slides) => put({ id: 'smp-p-tour-' + k, name: 'Tour: ' + name, kind: 'custom', folder: 'smp-f-tour', theme: 'smp-th-modern', tx: D('dissolve', 400), groups: bgOn([G('s', name, COL.gold, slides.map(([a, b, more]) => Object.assign({ text: a + '\n' + b, tv: 'Guide' }, more)))], pic('drift')) });
  tour('start', 'start here', [
    ['Look around, click everything', 'All of this is a sample: change it, break it, try it out. Nothing starts by itself. Press the right arrow key to go on.'],
    ['A click puts a slide up', 'The picture on the right is what the room sees. The right arrow key goes to the next slide, the left one goes back.'],
    ['See it large', 'Your stream shows readings and names low, over the camera. For all of it full screen, press Screens at the top, then “Sample: everything, full screen”.'],
    ['F1 takes everything off', 'F2 takes off only the words and leaves the picture. The buttons under the picture on the right do each part.', { bg: pic('drift') }],
    ['Go down this playlist', 'Every stop has a colored line. The first item under it says what to try, and the items after it are there to try it with.']]);
  tour('songs', 'songs', [
    ['One chorus, sung three times', 'In O Come, All Ye Faithful the chorus was typed once. The arrangement says when it comes. Pick another one at the top of the song.'],
    ['Jump with one key', 'Put up Joy to the World, then press 1, 2, 3 or 4. Each verse has a key of its own.'],
    ['Chords for the band', 'Amazing Grace has chords over its words. Only the stage screens show them. Change its key under Presentation, on the right, and they all follow.']]);
  tour('bible', 'readings', [
    ['Type a verse, press Enter', 'Use the box at the foot of the playlist, on the left: John 3:16. Or several at once: Romans 5:8; Psalm 100.'],
    ['Turn the page', 'Psalm 23 has dark words on paper, and its second slide turns like a page.'],
    ['Two languages', 'John 3:16\u201317 has English and Spanish on each slide. Pick any two of your Bibles with Bible, at the top.']]);
  tour('media', 'pictures, films and sound', [
    ['A film in the playlist', 'Click the countdown under this. It plays once, with its sound, and stays on \u201cWelcome\u201d.'],
    ['Your pictures are at the bottom', 'Click one in Media to put it behind the words. Drag one onto a slide and it belongs to that slide.'],
    ['A song that follows the piano', 'Click the first slide of Silent Night and take your hands away. The words come in time with the music.'],
    ['Music before the service', 'Audio, on the right, has a playlist called Before the service. One piece runs into the next.']]);
  tour('over', 'over the slides', [
    ['A logo that stays', 'Under Props, on the right, click Logo. Change slides: it stays until you click it again.'],
    ['A message with blanks', 'Under Messages, click Parent needed. Type a name and a room, and it runs along the foot of the screen.'],
    ['Announcements go round alone', 'The next item loops on a layer of its own. F7 ends it, and what was underneath is still there.'],
    ['One click, many things', 'Under Macros, click Before the service: a picture, music and a clock. Put it all away undoes it.']]);
  tour('slides', 'slides that do more', [
    ['More than words', 'The next items have points that come one at a time, blanks to fill in, moving layers, and slides that start a timer or music.'],
    ['Open one with Edit', 'See how it is made: every piece is a layer you can move, change or copy.']]);
  tour('look', 'how it looks', [
    ['Change the theme', 'Open Amazing Grace, press Theme at the top and pick another. Its slides change; its words don\u2019t.'],
    ['A look from Builder', 'Holy, Holy, Holy is drawn with one of Builder\u2019s looks. More of them are in Looks, in the folder Samples.'],
    ['Transitions', 'The last item here has page turns, light, shapes and more. The button under the slides sets the usual one. A slide can have its own, and so can each thing on it.']]);
  tour('stage', 'the platform and the room', [
    ['Screens for the platform', 'Add a stage screen under Screens. It can show the words, what comes next, your notes and a timer. Two sample layouts are there.'],
    ['Lights and other equipment', 'A practice lighting console is set up to talk to this computer only. No light in the building moves.'],
    ['The calendar', 'Two samples show how a playlist can open by itself on Sunday. Both are switched off.']]);
  tour('end', 'when you are done', [
    ['Keep what you like', 'Duplicate a sample and the copy is yours. It stays when the samples go.'],
    ['Take the samples out', 'Press + beside Library, on the left, then Take the samples out. Everything of your own stays.']]);

  /* ---------- playlists ---------- */
  const list = (lid, name, folder, items) => ({ id: lid, name, folder, items: items.map((x, i) => Object.assign({ id: lid.slice(4) + '-' + (i + 1) }, x)) });
  const H = (name, color) => ({ kind: 'header', name, color }), I = (ref, arr) => ({ kind: 'pres', ref: 'smp-p-' + ref, ...(arr ? { arr } : {}) }), MD = (k, name, o) => ({ kind: 'media', name, media: pic(k, o) }), W_ = (name) => ({ kind: 'placeholder', name });
  const FILM = MD('countdown', 'Countdown, ten seconds', { loop: false });
  const playlists = [
    list('smp-l-tour', 'Try everything: a guided tour', 'smp-f-lists', [H('1. Start here', '#2E7CF6'), I('tour-start'), I('welcome'), H('2. Songs', '#8E4EC6'), I('tour-songs'), I('faithful'), I('joy'), I('grace'), H('3. Readings', '#8A6D2F'), I('tour-bible'), I('psalm'), I('john'), H('4. Pictures, films and sound', '#12A594'), I('tour-media'), FILM, MD('dust', 'Gold dust'), I('silent'), H('5. Over the slides', '#F2A23A'), I('tour-over'), I('news'), I('names'), H('6. Slides that do more', '#D6409F'), I('tour-slides'), I('message'), I('design'), I('acts'), H('7. How it looks', '#3DB9CF'), I('tour-look'), I('holy'), I('trans'), H('8. The platform and the room', '#46A758'), I('tour-stage'), H('9. When you are done', '#6E7B8B'), I('tour-end')]),
    list('smp-l-sunday', 'Sunday morning', 'smp-f-lists', [H('Before the service', '#F2A23A'), I('news'), MD('drift', 'Drifting light'), FILM, H('Worship', '#2E7CF6'), I('welcome'), I('grace'), I('holy'), H('The Word', '#8A6D2F'), I('psalm'), I('message'), H('Response', '#46A758'), I('quote'), I('give'), I('grace', 'short'), H('Going out', '#6E7B8B'), W_('A last song: drop one here')]),
    list('smp-l-eve', 'Christmas Eve', 'smp-f-lists', [H('Gathering', '#F2A23A'), MD('snow', 'Snowfall at night'), FILM, H('Carols and readings', '#E5484D'), I('faithful'), I('luke'), I('joy'), H('Candles', '#8A6D2F'), MD('candles', 'Candlelight'), I('silent')]),
  ];
  const tpls = [
    list('smp-z-sunday', 'A Sunday, to fill in', '', [H('Before the service', '#F2A23A'), I('news'), FILM, H('Worship', '#2E7CF6'), W_('First song'), W_('Second song'), W_('Third song'), H('The Word', '#8A6D2F'), W_('Reading'), W_('Message'), H('Response', '#46A758'), W_('Song'), I('give')]),
    list('smp-z-eve', 'An evening of carols, to fill in', '', [H('Gathering', '#F2A23A'), MD('snow', 'Snowfall at night'), H('Carols and readings', '#E5484D'), W_('Carol'), W_('Reading'), W_('Carol'), W_('Reading'), H('Candles', '#8A6D2F'), I('silent')]),
  ];

  /* ---------- over the slides ---------- */
  const props = [
    { id: 'smp-o-logo', name: 'Logo', media: pic('logo', { fit: 'contain' }), text: '', layers: null, pos: 'br', size: 18, tx: D('dissolve', 500), col: 'smp-c-props' },
    { id: 'smp-o-mark', name: 'Small mark in the corner', media: pic('mark', { fit: 'contain' }), text: '', layers: null, pos: 'tr', size: 10, tx: D('zoom', 500), col: 'smp-c-corner' },
    { id: 'smp-o-clock', name: 'The time', media: null, text: '{time}', layers: null, pos: 'tr', size: 24, tx: D('dissolve', 400), col: 'smp-c-corner' },
    { id: 'smp-o-name', name: 'A name, for eight seconds', media: null, text: '', pos: 'full', size: 100, secs: 8, col: 'smp-c-props', layers: [
      P('Panel', [110, 800, 940, 170], '#F7F3EA', { r: 14, box: { shadow: true, shadowBlur: 40, shadowY: 12, shadowAlpha: .4 }, anim: { in: 'wipe', out: 'fade', durIn: 600, durOut: 400 } }), P('Edge', [110, 800, 14, 170], '#D9622B', { r: 7, anim: { in: 'wipe', durIn: 400 } }), T('Name', [160, 812, 860, 86], 'Alex Morgan', { size: 62, weight: '800', color: '#141821', shadow: false, valign: 'center', anim: { in: 'slide-up', durIn: 500, dist: 30, delay: 250 } }), T('What they do', [160, 894, 860, 56], 'Guest speaker', { size: 34, weight: '500', color: '#5B6472', shadow: false, valign: 'center', anim: { in: 'slide-up', durIn: 500, dist: 30, delay: 380 } })] },
    { id: 'smp-o-ticker', name: 'News along the foot', media: null, text: '', pos: 'full', size: 100, col: 'smp-c-props', layers: [
      P('Strip', [0, 1000, 1920, 80], '#0A1424', { op: .92, anim: { in: 'slide-up', out: 'slide-down', durIn: 500, durOut: 400 } }), P('Edge', [0, 996, 1920, 4], ICE, { anim: { in: 'slide-up', out: 'slide-down', durIn: 500, durOut: 400 } }), T('News', [0, 1000, 1920, 80], '{feed: Sample news}  ', { size: 38, weight: '600', shadow: false, valign: 'center', loop: { type: 'ticker', speed: 40, dir: 'left' } })] },
  ];
  const msgs = [
    { id: 'smp-m-parent', name: 'Parent needed', text: 'Parent of {child}, please come to {room}', pos: 'bottom', color: '#B3261E', ink: '#FFFFFF', tx: D('push', 400, { dir: 'up' }), col: 'smp-c-msgs' },
    { id: 'smp-m-car', name: 'Lights left on', text: 'A {color} {car} has its lights on', pos: 'bottom', color: '#F2A23A', ink: '#1B1206', secs: 30, tx: D('dissolve', 400), col: 'smp-c-msgs' },
    { id: 'smp-m-soon', name: 'We begin soon', text: 'We begin in {timer: Until 11:00}. It is {time} now', pos: 'bottom', color: '#17365F', ink: '#FFFFFF', tx: D('dissolve', 400), col: 'smp-c-msgs' },
    { id: 'smp-m-theme', name: 'In a theme: phones', text: 'Phones to silent, please\nThank you', pos: 'bottom', color: '#17365F', ink: '#FFFFFF', secs: 12, col: 'smp-c-msgs', th: 'smp-th-modern', tv: 'Lower third' },
  ];
  const timers = [
    { id: 'smp-t-five', name: 'Five minutes', kind: 'down', secs: 300, at: '11:00', over: false, low: [{ s: 60, c: '#F5B301' }, { s: 10, c: '#FF5A4F' }] },
    { id: 'smp-t-ten', name: 'Ten seconds', kind: 'down', secs: 10, at: '11:00', over: false },
    { id: 'smp-t-eleven', name: 'Until 11:00', kind: 'to', secs: 300, at: '11:00', over: false },
    { id: 'smp-t-message', name: 'Length of the message', kind: 'up', secs: 300, at: '11:00', over: true, low: [{ s: 1800, c: '#FF5A4F' }, { s: 1500, c: '#F5B301' }] },
  ];
  const audio = [['walk', 'walk-in', 'Walk in', 26.7, 'next'], ['pad', 'pad', 'Soft pad', 32, 'loop'], ['silent', 'silent-night', 'Silent Night, piano', 44, ''], ['chime', 'chime', 'Chime', 4, '', true]].map(([i, k, name, dur, end, fx]) => ({ id: 'smp-a-' + i, name, file: F[k].sha, bytes: F[k].bytes, dur, vol: 80, end, ...(fx ? { fx: true } : {}) }));
  const auls = [{ id: 'smp-u-before', name: 'Before the service', items: ['smp-a-walk', 'smp-a-pad'], mix: false, once: false, xf: 4 }];
  const cols = [{ id: 'smp-c-macros', k: 'macros', name: 'Samples' }, { id: 'smp-c-light', k: 'macros', name: 'Samples: practice lights' }, { id: 'smp-c-props', k: 'props', name: 'Samples' }, { id: 'smp-c-corner', k: 'props', name: 'Samples: one at a time', one: true }, { id: 'smp-c-msgs', k: 'msgs', name: 'Samples' }];
  const macros = [
    { id: 'smp-x-before', name: 'Before the service', color: '#F2A23A', col: 'smp-c-macros', steps: [{ do: 'clear', what: 'slide' }, { do: 'bg', media: pic('drift') }, { do: 'audio', act: 'play', id: 'smp-a-walk' }, { do: 'prop', id: 'smp-o-logo', on: true }, { do: 'msg', id: 'smp-m-soon', on: true }] },
    { id: 'smp-x-message', name: 'The message begins', color: '#2E7CF6', col: 'smp-c-macros', steps: [{ do: 'audio', act: 'fade' }, { do: 'msg', id: 'smp-m-soon', on: false }, { do: 'timer', id: 'smp-t-message', act: 'restart' }, { do: 'slide', id: 'smp-p-message', slide: 'a-1' }] },
    { id: 'smp-x-prayer', name: 'Quiet for prayer', color: '#8E4EC6', col: 'smp-c-macros', steps: [{ do: 'clear', what: 'slide' }, { do: 'bg', media: pic('candles') }, { do: 'audio', act: 'play', id: 'smp-a-pad' }] },
    { id: 'smp-x-away', name: 'Put it all away', color: '#6E7B8B', col: 'smp-c-macros', steps: [{ do: 'prop', id: 'smp-o-logo', on: false }, { do: 'prop', id: 'smp-o-mark', on: false }, { do: 'prop', id: 'smp-o-clock', on: false }, { do: 'prop', id: 'smp-o-name', on: false }, { do: 'prop', id: 'smp-o-ticker', on: false }, { do: 'msg', id: 'smp-m-soon', on: false }, { do: 'audio', act: 'fade' }, { do: 'stm', on: false }, { do: 'timer', id: 'smp-t-five', act: 'reset' }, { do: 'timer', id: 'smp-t-message', act: 'reset' }] },
    { id: 'smp-x-warm', name: 'Lights: warm (practice)', color: '#E5484D', col: 'smp-c-light', steps: [{ do: 'gear', id: 'smplights', cmd: 'warm' }] },
    { id: 'smp-x-cue', name: 'Lights: next cue (practice)', color: '#12A594', col: 'smp-c-light', steps: [{ do: 'gear', id: 'smpdesk', cmd: '_go' }] },
  ];
  const clears = [{ id: 'smp-k-words', name: 'Words off, picture stays', color: '#2E7CF6', icon: 'slide', what: ['slide', 'msgs'], logo: null }, { id: 'smp-k-logo', name: 'Clear to the logo', color: '#F2A23A', icon: 'image', what: ['slide', 'props', 'msgs', 'ann'], logo: pic('logo', { fit: 'contain', mx: { zoom: 60 } }) }];

  /* ---------- the platform, the room, the media ---------- */
  const st = (name, at, text, o) => T(name, at, text, Object.assign({ shadow: false, weight: '700', lh: 1.18 }, o));
  const say = () => st('Your message', [0, 890, 1920, 190], '{stage: message}', { size: 88, align: 'center', valign: 'center', padX: 48, padY: 14, plate: true, plateColor: '#C62828', plateOpacity: 1, lh: 1.1 });
  const stgs = [
    { id: 'smp-s-band', label: 'Sample: band, with chords', text: '', layers: [st('Song', [48, 30, 1100, 70], '{show: name}  \u00b7  {slide: group}', { size: 44, color: '#8A93A3', valign: 'center' }), st('Key', [1180, 30, 330, 70], 'Key {show: key}', { size: 44, color: GOLD, valign: 'center', align: 'right' }), st('Time', [1530, 30, 342, 70], '{time}', { size: 60, color: '#B9C0CC', align: 'right', valign: 'center' }), st('Words now', [48, 130, 1824, 540], '{slide: words}', { size: 104, style: { ch: 'abc' } }), P('Line', [48, 700, 1824, 3], '#FFFFFF', { op: .25 }), st('Words next', [48, 730, 1824, 310], '{next: words}', { size: 72, color: '#F5C451', style: { ch: 'abc' } }), say()] },
    { id: 'smp-s-speaker', label: 'Sample: speaker, notes and time', text: '', layers: [st('Length', [48, 30, 900, 190], '{timer: Length of the message}', { size: 170, color: '#7CE38B', valign: 'center', lh: 1 }), st('Time', [972, 30, 900, 190], '{time}', { size: 120, color: '#B9C0CC', align: 'right', valign: 'center', lh: 1 }), P('Line', [48, 240, 1824, 3], '#FFFFFF', { op: .25 }), st('Notes', [48, 270, 1824, 440], '{slide: notes}', { size: 78, color: '#8FD0FF' }), P('Panel', [48, 740, 1824, 290], '#FFFFFF', { op: .07, r: 16 }), st('On the screen', [84, 762, 1752, 246], '{slide: words}', { size: 56, color: '#FFFFFF', weight: '500', valign: 'center' }), say()] },
  ];
  const med = [{ id: F.mountain.sha, kb: 30 }, { id: F.countdown.sha, lp: 'once' }];
  const fxs = [{ id: 'smp-q-soft', name: 'Sample: soft and dim', fx: { bri: 60, blur: 8 } }, { id: 'smp-q-gold', name: 'Sample: old gold', fx: { sepia: 60, con: 108, vig: 50 } }];
  const mls = [
    { id: 'smp-j-quiet', name: 'Quiet pictures', items: ['mountain', 'dawn', 'rays', 'night'].map((k, i) => pic(k, { id: 'q' + (i + 1) })), sec: 12, mix: false, end: '', tx: D('dissolve', 1500) },
    { id: 'smp-j-films', name: 'Moving light', items: ['drift', 'dust', 'snow'].map((k, i) => pic(k, { id: 'f' + (i + 1), sec: 20, loop: true })), sec: 20, mix: true, end: '', tx: D('soft', 1200) },
  ];
  const webs = [{ id: 'smpweb1', name: 'A video by its address', url: 'http://localhost:7777/overlays/samples/drift.mp4' }];
  const txts = [{ id: 'smp-w-news', k: 'feed', name: 'Sample news', at: 'http://localhost:7777/overlays/samples/news.txt' }];
  const cals = [
    { id: 'smp-d-sunday', name: 'Sample: open Sunday morning', on: false, t: '09:30', color: '#F2A23A', w: [0], steps: [{ do: 'list', id: 'smp-l-sunday' }, { do: 'mac', id: 'smp-x-before' }] },
    { id: 'smp-d-eve', name: 'Sample: Christmas Eve', on: false, t: '18:30', color: '#E5484D', d: '2027-12-24', steps: [{ do: 'list', id: 'smp-l-eve' }] },
  ];
  const gear = [
    { id: 'smpdesk', kind: 'desk', name: 'Practice lighting console', p: 'eos', l: '1', host: '127.0.0.1', port: 8000, cmds: [{ id: 'bright', name: 'Bright and warm', w: 'cue', l: '1', q: '1' }, { id: 'blue', name: 'Blue', w: 'cue', l: '1', q: '2' }, { id: 'low', name: 'Low', w: 'cue', l: '1', q: '3', f: 3 }] },
    { id: 'smplights', kind: 'lights', name: 'Practice stage lights', p: 'artnet', host: '127.0.0.1', uni: 0, cmds: [{ id: 'warm', name: 'Warm', ms: 2000, set: [{ c: '1', rgb: '#FFB36B' }, { c: '4', v: 200 }] }, { id: 'blue', name: 'Blue', ms: 2000, set: [{ c: '1', rgb: '#2A5BD7' }] }] },
  ];
  // these stay on each computer, with its screens
  const slooks = [{ id: 'smp-v-over', name: 'Sample: words over the camera', set: { main: { show: { lower: true, slides: 'auto', media: false, ann: true, props: true, msgs: true } } } }, { id: 'smp-v-full', name: 'Sample: everything, full screen', set: { main: { show: { lower: false, slides: 'theme', media: true, ann: true, props: true, msgs: true } } } }];

  /* ---------- looks for Builder ---------- */
  const EL = (type, name, [x, y, w, h], o) => { const e = createElement(type); e.id = id('smpb'); e.name = name; e.layout = { x, y, w, h }; e.dock = { on: false, to: '', x, y, w, h }; return Object.assign(e, o); };
  const look = (lid, name, els) => { els.forEach((e, i) => { e.layer = i; }); return { id: lid, name, config: { elements: els, rules: [] } }; };
  const sty = (o) => styleDefaults(Object.assign({ font: SANS }, o));
  const verse = (name, at, box, ref, body, o) => { const e = EL('scripture', name, at, o); e.box = boxDefaults(box); e.style = { ref: sty(ref), body: sty(body) }; e.anim = animDefaults(o && o.anim); return e; };
  const live = (name, at, o) => { const e = T(name, at, '', Object.assign({ part: '' }, o)); e.vis = 'auto'; return e; };
  const looks = [
    look('smplooksong', 'Song, full screen', [P('Blend', [0, 0, 1920, 1080], '#04070F', { box: grad(180, [0, '#04070F', .15], [100, '#04070F', .8]) }), live('Words', [160, 560, 1600, 380], { size: 92, weight: '800', align: 'left', valign: 'bottom', lh: 1.16, letter: -1 }), P('Accent line', [166, 966, 160, 6], ICE, { r: 3 })].map((e, i) => { if (i !== 1) e.vis = 'always'; return e; })),
    look('smplookmodern', 'Scripture, modern', [verse('Scripture', [110, 730, 1700, 270], { style: 'solid', useGrad: true, fill1: '#0A1424', fill2: '#12305A', gradAngle: 100, opacity: .94, radius: 18, padX: 56, padY: 30, accent: true, accentColor: ICE, accentW: 10, border: false }, { size: 34, weight: '800', color: ICE, letter: 2, upper: true }, { size: 48, weight: '500', color: '#FFFFFF', lh: 1.28, maxLines: 3 }, { anim: { in: 'wipe', out: 'fade', durIn: 650, durOut: 350 } })]),
    look('smplookclassic', 'Scripture, on paper', [verse('Scripture', [160, 720, 1600, 280], { style: 'solid', useGrad: false, fill1: '#F6EFDF', opacity: .97, radius: 6, padX: 64, padY: 34, accent: true, accentColor: RUST, accentW: 8, border: false }, { size: 32, weight: '700', color: RUST, letter: 2, upper: true }, { font: SERIF, size: 48, weight: '400', color: INK, lh: 1.3, maxLines: 3 }, { anim: { in: 'slide-up', out: 'slide-down', durIn: 550, durOut: 400 } })]),
    look('smplookname', 'Name of a speaker', [(() => { const e = EL('name', 'Name', [110, 810, 980, 180]); e.content = { name: 'Alex Morgan', title: 'Guest speaker' }; e.style = { name: sty({ size: 64, weight: '800', color: '#141821' }), title: sty({ size: 34, weight: '500', color: '#5B6472' }) }; e.box = boxDefaults({ style: 'solid', useGrad: false, fill1: '#F7F3EA', opacity: 1, radius: 14, padX: 50, padY: 22, accent: true, accentColor: '#D9622B', accentW: 14 }); e.anim = animDefaults({ in: 'slide-left', out: 'fade', durIn: 550, durOut: 350, dist: 120 }); return e; })()]),
    look('smplooktime', 'Time and logo', [(() => { const e = EL('clock', 'Time', [1480, 60, 380, 130]); e.content = Object.assign({}, e.content, { mode: 'time', label: '' }); e.style = { label: sty({ size: 24, weight: '700', color: ICE, upper: true, letter: 3 }), time: sty({ size: 78, weight: '800', color: '#FFFFFF' }) }; e.box = boxDefaults({ style: 'solid', useGrad: false, fill1: '#0A1424', opacity: .82, radius: 20, padX: 30, padY: 12, accent: false, align: 'center' }); return e; })(), M('Logo', [64, 64, 444, 120], 'logo', { fit: 'contain' })]),
  ];

  const doc = { v: 1, folders: [['smp-f-tour', 'Sample tour', 'library'], ['smp-f-songs', 'Sample songs', 'library'], ['smp-f-read', 'Sample readings', 'library'], ['smp-f-slides', 'Sample slides', 'library'], ['smp-f-lists', 'Samples', 'playlist']].map(([i, name, kind]) => ({ id: i, name, kind })),
    pres, playlists, tpls, themes, props, msgs, timers, macros, audio, auls, cols, clears, stgs, med, fxs, mls, webs, txts, cals, gear, slooks };
  return { media, doc, looks };
}

/* ---------- what the app's own check (normShows) leaves out or changes: nothing should be ---------- */
function lost(doc, norm) {
  const out = []; const go = (a, b, at) => { if (at.endsWith('.tx.type') && /^(page|book)$/.test(a)) return;      // (kinds an older app shows as a dissolve)
    if (a === null || a === '' || a === false || a === undefined) { if (b) out.push(at + ': ' + JSON.stringify(b)); return; }
    if (typeof a !== 'object') { if (a !== b) out.push(at + ': ' + JSON.stringify(a) + ' -> ' + JSON.stringify(b)); return; }
    if (!b) { out.push(at + ': gone'); return; } if (Array.isArray(a) && a.length !== b.length) { out.push(at + ': ' + a.length + ' -> ' + b.length); return; }
    Object.keys(a).forEach(k => go(a[k], b[k], at + '.' + k)); };
  Object.keys(doc).forEach(k => go(doc[k], norm[k], k)); return out; }

function build() {
  const W = engine(), raw = make(W), plain = (x) => JSON.parse(JSON.stringify(x)), doc = plain(raw.doc), bad = lost(doc, plain(W.eval('normShows')(plain(doc)))); W.close();
  const out = { format: 'lt-samples', version: 1, media: raw.media, looks: plain(raw.looks), doc };
  // one thing to a line, so a change can be read
  const row = (l) => '[\n' + l.map(x => '  ' + JSON.stringify(x)).join(',\n') + '\n ]';
  const text = '{\n "format": "lt-samples",\n "version": 1,\n "media": ' + row(out.media) + ',\n "looks": ' + row(out.looks) + ',\n "doc": {\n  "v": 1,\n' + Object.keys(doc).filter(k => k !== 'v').map(k => '  ' + JSON.stringify(k) + ': ' + row(doc[k])).join(',\n') + '\n }\n}\n';
  return { text, bad };
}
module.exports = { build, lost };
if (require.main === module) { const { text: t, bad } = build(); bad.forEach(x => console.log('CHANGED  ' + x)); if (process.argv.includes('--check')) process.exit(bad.length ? 1 : 0); fs.writeFileSync(path.join(DIR, 'library.json'), t); const j = JSON.parse(t); console.log('library.json: ' + (t.length / 1024).toFixed(0) + ' KB'); Object.keys(j.doc).forEach(k => k !== 'v' && console.log('  ' + k + ': ' + j.doc[k].length)); console.log('  looks: ' + j.looks.length + ', files: ' + j.media.length); process.exit(0); }
