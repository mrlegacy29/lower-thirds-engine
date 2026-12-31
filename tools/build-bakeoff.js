// Makes the pack "Bake Off" out of the files tools/bakeoff/render.js drew:
//   overlays/bake-off/pack.json, media.json, thumbs/*.jpg   and   looks/bake-off/<frame or winner plate>.json
//
//   node tools/build-bakeoff.js [--in=media-out/bakeoff] [--files=<dir>]   --files: also copies each file there under the
//                                                                          name the app asks for (its SHA-256), to be put with the release below
//   node tools/build-bakeoff.js --looks                                    only the looks, from the media.json there is
//
// Like the other packs: the files are not in the repository, they lie with the release FROM names, and the app fetches
// each one the first time it is used. A file that is drawn again gets another name: put it with a NEW release and change FROM.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process'), A = require('./bakeoff/art.js');
const ROOT = path.join(__dirname, '..'), ID = 'bake-off', NAME = 'Bake Off', PACK = path.join(ROOT, 'overlays', ID), LOOKS = path.join(ROOT, 'looks', ID);
const arg = (k, d) => { const a = process.argv.find((x) => x === '--' + k || x.startsWith('--' + k + '=')); return a ? (a.includes('=') ? a.slice(a.indexOf('=') + 1) : true) : d; };
const FF = process.env.LT_FFMPEG || path.join(ROOT, 'vendor', 'ffmpeg', process.platform === 'win32' ? 'win' : 'mac', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
const FROM = 'https://github.com/mrlegacy29/lower-thirds-engine/releases/download/bakeoff-1/', FOLDERS = ['Festive', 'Winners'];
const GROUPS = ['Festive frames', 'Scripture plates', 'Song plates', 'Picture plates', 'Camera frames', 'Name plates'];
const SHAPE = { wide: 'wide (16:9)', standard: 'standard (4:3)', ultra: 'extra wide (21:9)' }, PLACE = { gold: '1st Place', silver: '2nd Place', bronze: '3rd Place' }, KEY = 'bites-navy', TITLE = 'Bites, Navy', FONT = "'LTE Montserrat','Montserrat',sans-serif", INK = '#fff7db';
// how the frame comes in. With a way of its own, the app leaves its plates theirs (OUTOF)
const MOVES = { tin: { type: 'dissolve', dur: 650, ease: 'smooth' } };
const write = (p, o) => fs.writeFileSync(p, JSON.stringify(o, null, 1) + '\n');

async function media() {
  const src = path.resolve(String(arg('in', path.join(ROOT, 'media-out', 'bakeoff')))), out = arg('files', ''), items = []; fs.rmSync(path.join(PACK, 'thumbs'), { recursive: true, force: true }); fs.mkdirSync(path.join(PACK, 'thumbs'), { recursive: true }); if (out) fs.mkdirSync(out, { recursive: true });
  const wins = JSON.parse(fs.readFileSync(path.join(src, 'pieces-bakeoff.json'), 'utf8')), two = ([w, h], m) => [(w + 2 * m) * 2, (h + 2 * m) * 2];
  const add = (item, ext, name, group, [w, h], more) => {
    const file = path.join(src, item + '.' + ext), buf = fs.readFileSync(file), sha = crypto.createHash('sha256').update(buf).digest('hex'), vid = ext === 'webm', key = item + (vid ? '-video' : ''), fit = w / h === 16 / 9 ? '640:360' : '600:320:force_original_aspect_ratio=decrease';
    // a plate is shown whole, on the dark of the bin; libvpx reads a WebM's transparency, ffmpeg's own decoder drops it
    execFileSync(FF, ['-y', '-loglevel', 'error', ...(vid ? ['-ss', String(A.STILL), '-c:v', 'libvpx-vp9'] : []), '-i', file, '-f', 'lavfi', '-i', 'color=c=0x39404f:s=640x360', '-filter_complex', '[0]scale=' + fit + ':flags=lanczos[a];[1][a]overlay=(W-w)/2:(H-h)/2:shortest=1', '-frames:v', '1', '-q:v', '5', '-bitexact', '-map_metadata', '-1', path.join(PACK, 'thumbs', key + '.jpg')]);
    if (out) fs.copyFileSync(file, path.join(out, sha + '.' + ext));
    items.push({ id: key, item, name, group, kind: vid ? 'video' : 'image', ext, mime: vid ? 'video/webm' : 'image/png', file: ID + '-' + item + '.' + ext, bytes: buf.length, sha256: sha, w, h, alpha: true, thumb: 'thumbs/' + key + '.jpg', ...more });
  };
  add('frame-' + KEY, 'png', TITLE + ' frame', 'Festive frames', [3840, 2160], { safe: await require('./build-pieces.js').safeOf(path.join(src, 'frame-' + KEY + '.png')), ...MOVES }); add('frame-' + KEY, 'webm', TITLE + ' frame (moving)', 'Festive frames', [1920, 1080], { dur: A.LOOP, loop: true, ...MOVES });
  for (const [k, w] of [['plate', 'scripture'], ['song', 'song'], ['picture', 'picture']]) add(k + '-' + KEY, 'png', TITLE + ' ' + w + ' plate', w[0].toUpperCase() + w.slice(1) + ' plates', two(A.SIZE[k], k === 'picture' ? A.M : A.LOW));
  for (const s of Object.keys(SHAPE)) { const q = wins['camera-' + s + '-' + KEY]; add('camera-' + s + '-' + KEY, 'png', TITLE + ' camera frame, ' + SHAPE[s], 'Camera frames', [q.w, q.h], { win: q.win }); }
  const N = A.NAME; add('name-' + KEY, 'png', TITLE + ' name plate', 'Name plates', [(N.w + 2 * N.m) * 2, (2 * N.r + 16 + 2 * N.m) * 2], { brand: { coin: 'gold', ink: INK, accent: A.GOLD, panel: A.NAVY, font: FONT, bold: true } });
  for (const m of Object.values(A.METAL)) add('winner-' + m.id, 'png', PLACE[m.id] + ' winner plate, ' + m.name, 'Name plates', two(A.SIZE.winner, A.LOW));
  write(path.join(PACK, 'media.json'), { format: 'lt-pack-media', version: 1, pack: ID, from: FROM, items }); return items;
}

const NONE = { style: 'minimal', opacity: 0, useGrad: false, radius: 0, padX: 0, padY: 0, shadow: false, border: false, accent: false };
const EASE = { easing: 'cubic-bezier(.22,.61,.36,1)', dist: 40, delay: 0 }, FADE = { in: 'fade', out: 'fade', durIn: 650, durOut: 420, ...EASE };
// a plate comes out from behind the large cookie, and goes back behind it
const OUTOF = { in: 'fade', out: 'fade', durIn: 300, durOut: 300, ...EASE, tin: { type: 'wipe', dir: 'right', dur: 760, ease: 'smooth' }, tout: { type: 'wipe', dir: 'left', dur: 520, ease: 'smooth' } };
const st = (size, weight, color, o) => ({ font: FONT, size, weight: String(weight), color, lh: 1.2, ...o });
function parts(items) {
  const bin = (key) => { const x = items.find((i) => i.id === key); if (!x) throw new Error('no ' + key); return '/bin/' + x.sha256 + '.' + x.ext; }, coin = require('./build-pieces.js').coin, M = A.LOW;
  // a plate of w by h dots that ends at the frame's foot. left, right: from its ends to the words
  const plate = (key, [w, h], left, right, up, accent) => ({ layout: { x: A.LEFT - M, y: A.FOOT - h - M, w: w + 2 * M, h: h + 2 * M },
    box: { style: 'solid', useGrad: false, fill1: A.NAVY, fill2: A.NAVY, gradAngle: 180, opacity: 1, radius: 0, padX: Math.round((left + right) / 2) + M, textX: Math.round((left - right) / 2), padY: up + M, shadow: false, blur: 0, border: false, borderColor: accent || A.CREAM, borderW: 1, accent: false, accentColor: accent || A.GOLD, accentW: 5, accentSide: 'left', align: 'left', valign: 'center', mediaSrc: bin(key), mediaType: 'image', mediaFit: 'edges', edgeK: .5 }, anim: OUTOF });
  const link = { vis: 'linked', visWith: 'xFrame', clearImmune: true, anim: FADE }, shade = { shadow: true, shadowColor: '#040816', shadowAlpha: .7, shadowBlur: 12, shadowX: 0, shadowY: 2 };
  const words = (id, name, more, y, h, style, text) => ({ id, type: 'text', ...more, name, source: { kind: 'manual' }, content: { text }, style: { text: { ...style, ...shade, maxLines: 1 } }, layout: { x: 162, y, w: 700, h }, box: { ...NONE, align: 'left', valign: 'center' }, fit: { on: true, min: 45 }, ...link });
  const k = .85, ph = Math.round(A.SIZE.picture[1] * k), pw = Math.round(ph * 16 / 9), m = Math.round(A.M * k);      // (as wide as a slide: none of it is cut off at the sides)
  return { plate, song: 'song-' + KEY,
    frame: { id: 'xFrame', type: 'media', name: 'Bites frame', layout: { x: 0, y: 0, w: 1920, h: 1080 }, source: { kind: 'manual' }, box: { style: 'minimal', opacity: 0, radius: 0, padX: 0, padY: 0, shadow: false, border: false, accent: false, mediaSrc: bin('frame-' + KEY + '-video'), mediaType: 'video', mediaFit: 'contain' }, anim: { ...FADE, tin: MOVES.tin, tout: { ...MOVES.tin, dur: 460 } }, clearImmune: true },
    top: [words('xEvent', 'Event', {}, 62, 50, st(35, 800, INK), 'New Year\u2019s Eve Bake Off'), words('xChurch', 'Church name', { brand: 'name' }, 113, 34, st(19, 700, INK, { letter: 2 }), 'VICTORY WORLD OUTREACH'),
      { id: 'xCoin', type: 'media', brand: 'coin', name: 'Medallion', source: { kind: 'manual' }, layout: { x: 62, y: 62, w: 86, h: 86 }, box: { ...NONE, mediaSrc: coin('coin-gold-video'), mediaType: 'video', mediaFit: 'contain' }, ...link }],
    plates: [
      { id: 'xScripture', type: 'scripture', name: 'Scripture', source: { kind: 'live', requireRef: true }, content: { ref: 'Psalm 34:8', translation: 'KJV', body: 'O taste and see that the LORD is good: blessed is the man that trusteth in him.' }, style: { ref: st(26, 700, A.GOLD, { upper: false, letter: .5 }), body: st(35, 600, INK, { lh: 1.22, maxLines: 3 }) }, showTr: true, ...plate('plate-' + KEY, A.SIZE.plate, 82, 122, 16) },
      { id: 'xSong', type: 'text', name: 'Song', source: { kind: 'live' }, content: { text: 'Great is thy faithfulness! Morning by morning new mercies I see' }, style: { text: st(37, 700, INK, { maxLines: 2 }) }, ...plate('song-' + KEY, A.SIZE.song, 82, 108, 14) },
      // the picture stands at the right, so that whoever speaks stays in sight
      { id: 'xPicture', type: 'text', name: 'Picture or video', source: { kind: 'live', pic: 'only', any: true }, content: { text: '' }, layout: { x: 1838 - pw - m, y: A.FOOT - 6 - ph - m, w: pw + 2 * m, h: ph + 2 * m }, box: { ...plate('picture-' + KEY, [10, 10], 0, 0, 0).box, padX: m + 12, padY: m + 12, textX: 0, edgeK: .5 * k, align: 'center' }, anim: FADE },
      { id: 'xName', type: 'name', name: 'Name and title', source: { kind: 'manual' }, content: { name: 'Pastor Name', title: 'Lead Pastor' }, style: { name: st(50, 800, INK), title: st(26, 600, A.GOLD, { upper: false, letter: .5, italic: false }) }, ...plate('song-' + KEY, [900, 150], 82, 108, 14), visible: false },
      { id: 'xTitle', type: 'sermonTitle', name: 'Message title', source: { kind: 'manual' }, content: { title: 'Message title', sub: 'Psalm 34:8' }, style: { title: st(56, 800, INK), sub: st(29, 600, A.GOLD, { italic: false }) }, ...plate('plate-' + KEY, [1240, 206], 82, 122, 16), visible: false }],
    winner: (m) => ({ id: 'xWinner', type: 'name', name: 'Winner', source: { kind: 'manual' }, content: { name: 'Winner\u2019s Name', title: PLACE[m.id] + ', Category' }, style: { name: st(54, 800, INK), title: st(28, 700, m.ink, { upper: false, letter: .5, italic: false }) }, ...plate('winner-' + m.id, A.SIZE.winner, 176, 112, 14, m.ink) }) };
}
const file = (name, accent, rules, elements) => ({ format: 'lower-thirds-engine', version: 1, kind: 'look', name, config: { out: { bg: 'transparent', safe: false }, theme: { accent, ink: INK, muted: '#c9d2e8', panel: A.NAVY, display: FONT, body: FONT }, rules, data: { sources: [] }, elements } });
// the frame brings its plates: a template that takes the plate of the frame that is up (Builder, "wear") wears these
const lend = (P, id) => P.plates.map((e) => ({ to: e.id, name: TITLE + ' ' + { xScripture: 'scripture', xSong: 'song', xPicture: 'picture', xName: 'name', xTitle: 'title' }[e.id] + ' plate', from: 'auto:' + ID + ':' + id + '.json', look: { ttype: e.type, layout: e.layout, box: e.box, ...(e.style ? { style: e.style } : {}) } }));
// a live slide that has a reference is a scripture, not a song
const RULES = [{ id: 'rSongOffForVerse', enabled: true, on: 'ref', match: 'regex', pattern: '\\S', act: 'hide', target: 'xSong' }];
const all = [{ id: KEY, name: TITLE }, ...Object.values(A.METAL).map((m) => ({ id: 'winner-' + m.id, name: PLACE[m.id] + ', ' + m.name, m }))];
function look(a, items) { const P = parts(items), F = { ...P.frame, attach: lend(P, KEY) }; return a.m ? file(NAME + ' - Winners - ' + a.name, a.m.ink, [], [F, ...P.top, P.winner(a.m)]) : file(NAME + ' - Festive - ' + a.name, A.GOLD, RULES, [F, ...P.top, ...P.plates]); }
function build(items) {
  fs.mkdirSync(LOOKS, { recursive: true }); const want = new Set(all.map((a) => a.id + '.json')); for (const n of fs.readdirSync(LOOKS)) if (!want.has(n)) fs.unlinkSync(path.join(LOOKS, n)); for (const a of all) write(path.join(LOOKS, a.id + '.json'), look(a, items));
  write(path.join(PACK, 'pack.json'), { name: NAME, season: ['12-01', '01-15'], about: 'A frame for a bake off: a thin cream line with a bite out of two corners, and cookies that turn and get eaten. With a scripture, a song, a picture and a name plate that come out from behind the largest cookie, three frames for a small camera, and a plate for the winners in gold, silver and bronze.', folders: FOLDERS, scenes: [] });
}
module.exports = { all, look, build, FROM, ID, GROUPS, FOLDERS, KEY, PLACE };
if (require.main === module) (async () => { const items = arg('looks', false) ? JSON.parse(fs.readFileSync(path.join(PACK, 'media.json'), 'utf8')).items : await media(); build(items); console.log(items.length + ' files, ' + (items.reduce((n, i) => n + i.bytes, 0) / 1e6).toFixed(1) + ' MB; ' + all.length + ' looks'); })().catch((e) => { console.error(e); process.exit(1); });
