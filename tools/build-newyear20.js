// Makes the pack "New Year's 2027, Set 2" out of the files tools/newyear20/render.js drew:
//   overlays/new-year-2027-b/pack.json, media.json, thumbs/*.jpg   and   looks/new-year-2027-b/<design>.json
//
//   node tools/build-newyear20.js [--in=media-out/newyear20] [--files=<dir>]   --files: also copies each file there under the
//                                                                              name the app asks for (its SHA-256), to be put with the release below
//   node tools/build-newyear20.js --looks                                      only the looks, from the media.json there is
//
// Like the other packs: the files are not in the repository, they lie with the release FROM names, and the app fetches
// each one the first time it is used. A file that is drawn again gets another name: put it with a NEW release and change FROM.
// tools/build-newyear30.js makes "New Year's 2027, Set 3" the same way, of its own designs (make, below).
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFile } = require('child_process'), K = require('./newyear20/kit.js');
const ROOT = path.join(__dirname, '..');
const arg = (k, d) => { const a = process.argv.find((x) => x === '--' + k || x.startsWith('--' + k + '=')); return a ? (a.includes('=') ? a.slice(a.indexOf('=') + 1) : true) : d; };
const FF = process.env.LT_FFMPEG || path.join(ROOT, 'vendor', 'ffmpeg', process.platform === 'win32' ? 'win' : 'mac', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
const PLATES = { plate: ['Scripture plates', 'scripture plate'], song: ['Song plates', 'song plate'], picture: ['Picture plates', 'picture plate'], lower: ['Lower third plates', 'lower third plate'] }, SHAPE = { wide: 'wide (16:9)', standard: 'standard (4:3)', ultra: 'extra wide (21:9)' };
// S: ID, NAME, FROM (where its files lie), SET (the folder of its designs and of what was drawn), COMES (how each frame comes in), ABOUT,
// SEASON (the time of the year it is for; null: all of it), SMALL (how hard the small pictures are pressed, ffmpeg's -q:v; they travel with every update). A design may say where its medallion and the church's name stand (brand) and where its plates end (foot), and that its letters have only one weight (thin)
function make(S) {
const { ID, NAME, FROM, SET, COMES, ABOUT, SEASON = ['12-01', '01-15'], SMALL = 5 } = S, { LIST, LEVELS } = require('./' + SET + '/designs.js'), PACK = path.join(ROOT, 'overlays', ID), LOOKS = path.join(ROOT, 'looks', ID);
const GROUPS = [...LEVELS.map((l) => l + ' frames'), ...Object.values(PLATES).map((p) => p[0]), 'Camera frames', 'Name plates'];
// how each frame comes in, and how its plates come out of it: from behind what stands at the bottom left, or up out of its line
const LONG = { dissolve: 700, corners: 900, sides: 900, trace: 1300, runround: 1300 };
const tin = (d) => ({ type: COMES[d.id], dur: LONG[COMES[d.id]], ease: 'smooth' }), ptx = (d) => d.out ? { type: 'wipe', dir: 'right', dur: 760, ease: 'smooth' } : { type: 'drawer', dir: 'auto', dur: 760, ease: 'smooth' };
const all = LEVELS.flatMap((l) => LIST.filter((d) => d.level === l)).map((d) => ({ id: d.id, name: d.name, d })), write = (p, o) => fs.writeFileSync(p, JSON.stringify(o, null, 1) + '\n');
const run = (a) => new Promise((ok, no) => execFile(FF, a, (e, o, err) => e ? no(new Error(err || e)) : ok()));

async function media() {
  const src = path.resolve(String(arg('in', path.join(ROOT, 'media-out', SET)))), out = arg('files', ''), items = [], thumbs = []; fs.rmSync(path.join(PACK, 'thumbs'), { recursive: true, force: true }); fs.mkdirSync(path.join(PACK, 'thumbs'), { recursive: true }); if (out) fs.mkdirSync(out, { recursive: true });
  const two = ([w, h], m) => [(w + 2 * m) * 2, (h + 2 * m) * 2], film = (w, h) => [w, h].map((v) => Math.ceil(v / 2 / 2) * 2);
  // the still, and the film of the same thing: half as large, with the still's little picture
  const add = (item, name, group, [w, h], more, half) => { for (const vid of [false, true]) { const ext = vid ? 'webm' : 'png', file = path.join(src, item + '.' + ext), buf = fs.readFileSync(file), sha = crypto.createHash('sha256').update(buf).digest('hex'), [W, H] = vid ? item.startsWith('frame-') ? [1920, 1080] : film(w, h) : [w, h];
    if (!vid) thumbs.push([file, item, w / h === 16 / 9 ? '640:360' : '600:320:force_original_aspect_ratio=decrease']); if (out) fs.copyFileSync(file, path.join(out, sha + '.' + ext));
    items.push({ id: item + (vid ? '-video' : ''), item, name: name + (vid ? ' (moving)' : ''), group, kind: vid ? 'video' : 'image', ext, mime: vid ? 'video/webm' : 'image/png', file: ID + '-' + item + '.' + ext, bytes: buf.length, sha256: sha, w: W, h: H, alpha: true, thumb: 'thumbs/' + item + '.jpg', ...(vid && half ? { ...more, ...half } : more), ...(vid ? { dur: K.LOOP, loop: true } : {}) }); } };
  const safe = await Promise.all(all.map((a) => require('./build-pieces.js').safeOf(path.join(src, 'frame-' + a.id + '.png')))), N = K.NAME;
  for (const [i, { id, name, d }] of all.entries()) add('frame-' + id, name + ' frame', d.level + ' frames', [3840, 2160], { safe: safe[i], tin: tin(d), ptx: ptx(d), ...(d.low ? { front: 1 } : {}) });
  for (const [k, [group, words]] of Object.entries(PLATES)) for (const { id, name } of all) add(k + '-' + id, name + ' ' + words, group, two(K.SIZE[k], k === 'picture' ? K.M : K.LOW), {});
  for (const s of Object.keys(SHAPE)) for (const { id, name } of all) { const key = 'camera-' + s + '-' + id, q = JSON.parse(fs.readFileSync(path.join(src, 'wins-' + id + '.json'), 'utf8'))[key]; add(key, name + ' camera frame, ' + SHAPE[s], 'Camera frames', [q.w, q.h], { win: q.win }, { win: q.win.map((v) => v / 2) }); }
  for (const { id, name, d } of all) add('name-' + id, name + ' name plate', 'Name plates', [(N.w + 2 * N.m) * 2, (2 * N.r + 16 + 2 * N.m) * 2], { brand: { coin: 'gold', ink: d.ink, accent: d.ink2, panel: d.bar, font: letters(d), bold: !d.thin } });
  // a plate is shown whole, on the dark of the bin
  for (let i = 0; i < thumbs.length; i += 6) await Promise.all(thumbs.slice(i, i + 6).map(([file, item, fit]) => run(['-y', '-loglevel', 'error', '-i', file, '-f', 'lavfi', '-i', 'color=c=0x39404f:s=640x360', '-filter_complex', '[0]scale=' + fit + ':flags=lanczos[a];[1][a]overlay=(W-w)/2:(H-h)/2:shortest=1', '-frames:v', '1', '-q:v', String(SMALL), '-bitexact', '-map_metadata', '-1', path.join(PACK, 'thumbs', item + '.jpg')])));
  require('./thumbs.js').pack(PACK);      // all in one file: an update writes each of its files on its own
  write(path.join(PACK, 'media.json'), { format: 'lt-pack-media', version: 1, pack: ID, from: FROM, items }); return items;
}

const letters = (d) => "'LTE " + d.font + "','" + d.font + "'," + (/Lora|Alegreya|Garamond|Cardo|Cinzel|Marcellus|Playfair|Caslon|Baskerville|Crimson|Spectral|Domine|Bitter|Zilla|Serif|Merriweather|Fraunces|Literata|Aleo|Gelasio|STIX|Ruhl|Kreon|Slab/.test(d.font) ? 'serif' : 'sans-serif');
const NONE = { style: 'minimal', opacity: 0, useGrad: false, radius: 0, padX: 0, padY: 0, shadow: false, border: false, accent: false };
const EASE = { easing: 'cubic-bezier(.22,.61,.36,1)', dist: 40, delay: 0 }, FADE = { in: 'fade', out: 'fade', durIn: 650, durOut: 420, ...EASE }, RISE = { ...FADE, in: 'slide-up' };
// where the plates stand: they begin at LEFT and end at the frame's foot
const LEFT = 262, FOOT = K.FOOT;
function parts(a, items) {
  const { d, id } = a, u = d.up || 1, font = letters(d), bin = (key) => { const x = items.find((i) => i.id === key); if (!x) throw new Error('no ' + key); return '/bin/' + x.sha256 + '.' + x.ext; }, coin = require('./build-pieces.js').coin, M = K.LOW, st = (size, weight, color, o) => ({ font, size: Math.round(size * (o && o.top ? 1 : u)), weight: String(weight), color, lh: 1.2, ...o, top: undefined }), foot = d.foot || FOOT, W = Math.min(700, d.w), B = d.thin ? d.w : 700, line = Array.isArray(d.line) ? d.line[0] : d.line;
  // a plate of w by h dots; up: the room above and under the words. Its film, half as large as the still, so its border counts once (edgeK)
  const plate = (kind, [w, h], left, right, up, still) => ({ layout: { x: LEFT - M, y: foot - h - M, w: w + 2 * M, h: h + 2 * M },
    box: { style: 'solid', useGrad: false, fill1: d.bar, fill2: d.bar, gradAngle: 180, opacity: 1, radius: 0, padX: Math.round((left + right) / 2) + M, textX: Math.round((left - right) / 2), padY: up + M, shadow: false, blur: 0, border: false, borderColor: line, borderW: 1, accent: false, accentColor: d.acc, accentW: 5, accentSide: 'left', align: 'left', valign: 'center', mediaSrc: bin(kind + '-' + id + (still ? '' : '-video')), mediaType: still ? 'image' : 'video', mediaFit: 'edges', edgeK: still ? .5 : 1 }, anim: RISE });
  const link = { vis: 'linked', visWith: 'xFrame', clearImmune: true, anim: FADE }, shade = { shadow: true, shadowColor: '#040816', shadowAlpha: .7, shadowBlur: 12, shadowX: 0, shadowY: 2 };
  const words = (n, name, more, y, h, style, text) => ({ id: n, type: 'text', ...more, name, source: { kind: 'manual' }, content: { text }, style: { text: { ...style, ...(/^#[0-7]/.test(style.color) ? {} : shade), maxLines: 1 } }, layout: { x: 162, y, w: 700, h }, box: { ...NONE, align: 'left', valign: 'center' }, fit: { on: true, min: 45 }, ...link });
  const k = .85, ph = Math.round(K.SIZE.picture[1] * k), pw = Math.round(ph * 16 / 9), m = Math.round(K.M * k), T = tin(d);      // (as wide as a slide: none of it is cut off at the sides)
  // the medallion and the church's name where the design wants them, and no line for the event: that is for a feast
  const seat = d.brand && (([X, Y, r], [nx, ny, px, , color, face]) => [{ ...words('xChurch', 'Church name', { brand: 'name' }, Math.round(ny - px), 2 * px, { ...st(px, B, color, { letter: Math.round(px * .8) / 10, top: true }), font: letters({ font: face || d.font }) }, 'VICTORY WORLD OUTREACH'), layout: { x: nx, y: Math.round(ny - px), w: 860, h: 2 * px } },
    { id: 'xCoin', type: 'media', brand: 'coin', name: 'Medallion', source: { kind: 'manual' }, layout: { x: X - r, y: Y - r, w: 2 * r, h: 2 * r }, box: { ...NONE, mediaSrc: coin('coin-gold-video'), mediaType: 'video', mediaFit: 'contain' }, ...link }])(d.brand.coin, d.brand.name);
  return {
    frame: { id: 'xFrame', type: 'media', name: d.name + ' frame', layout: { x: 0, y: 0, w: 1920, h: 1080 }, source: { kind: 'manual' }, box: { style: 'minimal', opacity: 0, radius: 0, padX: 0, padY: 0, shadow: false, border: false, accent: false, mediaSrc: bin('frame-' + id + '-video'), mediaType: 'video', mediaFit: 'contain' }, anim: { ...FADE, tin: T, tout: { ...T, dur: Math.round(T.dur * .7) } }, ptx: ptx(d), ...(d.low ? { front: 1 } : {}), clearImmune: true },
    top: seat || [words('xEvent', 'Event', {}, 62, 50, st(35, d.w, '#ffffff', { top: true }), 'New Year\u2019s Eve Service'), words('xChurch', 'Church name', { brand: 'name' }, 113, 34, st(19, W, '#ffffff', { letter: 2, top: true }), 'VICTORY WORLD OUTREACH'),
      { id: 'xCoin', type: 'media', brand: 'coin', name: 'Medallion', source: { kind: 'manual' }, layout: { x: 62, y: 62, w: 86, h: 86 }, box: { ...NONE, mediaSrc: coin('coin-gold-video'), mediaType: 'video', mediaFit: 'contain' }, ...link }],
    plates: [
      { id: 'xScripture', type: 'scripture', name: 'Scripture', source: { kind: 'live', requireRef: true }, content: { ref: d.verse[0], translation: 'KJV', body: d.verse[1] }, style: { ref: st(26, B, d.ink2, { upper: false, letter: .5 }), body: st(35, W, d.ink, { lh: 1.22, maxLines: 3 }) }, showTr: true, ...plate('plate', K.SIZE.plate, 82, 96, 16) },
      { id: 'xSong', type: 'text', name: 'Song', source: { kind: 'live' }, content: { text: 'Great is thy faithfulness! Morning by morning new mercies I see' }, style: { text: st(37, B, d.ink, { maxLines: 2 }) }, ...plate('song', K.SIZE.song, 82, 92, 14) },
      // the picture stands at the right, so that whoever speaks stays in sight
      { id: 'xPicture', type: 'text', name: 'Picture or video', source: { kind: 'live', pic: 'only', any: true }, content: { text: '' }, layout: { x: 1838 - pw - m, y: foot - 6 - ph - m, w: pw + 2 * m, h: ph + 2 * m }, box: { ...plate('picture', [10, 10], 0, 0, 0, true).box, padX: m + 12, padY: m + 12, textX: 0, edgeK: .5 * k, align: 'center' }, anim: FADE },
      { id: 'xName', type: 'name', name: 'Name and title', source: { kind: 'manual' }, content: { name: 'Pastor Name', title: 'Lead Pastor' }, style: { name: st(50, d.w, d.ink), title: st(26, B, d.ink2, { upper: false, letter: .5, italic: false }) }, ...plate('lower', K.SIZE.lower, 82, 92, 14), visible: false },
      { id: 'xTitle', type: 'sermonTitle', name: 'Message title', source: { kind: 'manual' }, content: { title: 'Message title', sub: d.verse[0] }, style: { title: st(56, d.w, d.ink), sub: st(29, B, d.ink2, { italic: false }) }, ...plate('plate', [1240, 206], 82, 96, 16), visible: false }] };
}
// the frame brings its plates: a template that takes the plate of the frame that is up (Builder, "wear") wears these
const lend = (P, a) => P.plates.map((e) => ({ to: e.id, name: a.name + ' ' + { xScripture: 'scripture', xSong: 'song', xPicture: 'picture', xName: 'name', xTitle: 'title' }[e.id] + ' plate', from: 'auto:' + ID + ':' + a.id + '.json', look: { ttype: e.type, layout: e.layout, box: e.box, ...(e.style ? { style: e.style } : {}) } }));
// a live slide that has a reference is a scripture, not a song
const RULES = [{ id: 'rSongOffForVerse', enabled: true, on: 'ref', match: 'regex', pattern: '\\S', act: 'hide', target: 'xSong' }];
function look(a, items) { const P = parts(a, items), d = a.d; return { format: 'lower-thirds-engine', version: 1, kind: 'look', name: NAME + ' - ' + d.level + ' - ' + a.name, config: { out: { bg: 'transparent', safe: false }, theme: { accent: d.acc, ink: d.ink, muted: d.ink2, panel: d.bar, display: letters(d), body: letters(d) }, rules: RULES, data: { sources: [] }, elements: JSON.parse(JSON.stringify([{ ...P.frame, attach: lend(P, a) }, ...P.top, ...P.plates])) } }; }
function build(items) {
  fs.mkdirSync(LOOKS, { recursive: true }); const want = new Set(all.map((a) => a.id + '.json')); for (const n of fs.readdirSync(LOOKS)) if (!want.has(n)) fs.unlinkSync(path.join(LOOKS, n)); for (const a of all) write(path.join(LOOKS, a.id + '.json'), look(a, items));
  write(path.join(PACK, 'pack.json'), { name: NAME, ...(SEASON ? { season: SEASON } : {}), about: ABOUT, folders: LEVELS, scenes: [] });
}
const main = async () => { const items = arg('looks', false) ? JSON.parse(fs.readFileSync(path.join(PACK, 'media.json'), 'utf8')).items : await media(); build(items); console.log(items.length + ' files, ' + (items.reduce((n, i) => n + i.bytes, 0) / 1e6).toFixed(1) + ' MB; ' + all.length + ' looks'); };
return { all, look, build, main, FROM, ID, NAME, GROUPS, PLATES, SHAPE, LEFT, FOOT, tin, ptx };
}
const SET2 = { ID: 'new-year-2027-b', NAME: 'New Year\'s 2027, Set 2', FROM: 'https://github.com/mrlegacy29/lower-thirds-engine/releases/download/newyear20-1/', SET: 'newyear20',
  COMES: { flip: 'sides', loading: 'trace', planes: 'trace', terrazzo: 'sides', city: 'dissolve', fans: 'corners', bursts: 'corners', stars: 'dissolve', bow: 'runround', leaf: 'trace', hourglass: 'trace', door: 'trace', road: 'runround', morning: 'trace', bell: 'sides', page: 'sides', streamers: 'corners', confetti: 'dissolve', balloons: 'corners', party: 'corners' },
  ABOUT: 'Twenty more frames for the turn of the year: elegant, meaningful, modern and festive. A station board that turns to 2027, an open door, an hourglass, balloons, a road sign and more. Each still and moving, with its own scripture, song, picture and lower third plates that come out of it, three frames for a small camera and a plate for the church\u2019s name.' };
module.exports = { make, ...make(SET2) };
if (require.main === module) module.exports.main().catch((e) => { console.error(e); process.exit(1); });
