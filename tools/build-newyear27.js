// Makes the "New Year's 2027" pack out of the files tools/newyear27/render.js drew:
//   overlays/new-year-2027/pack.json, media.json, thumbs/*.jpg   and   looks/new-year-2027/<frame>.json
//
//   node tools/build-newyear27.js [--in=media-out/newyear27] [--files=<dir>]   --files: also copies each file there under the
//                                                                              name the app asks for (its SHA-256), to be put with the release below
//   node tools/build-newyear27.js --looks                                      only the looks, from the media.json there is
//
// Like the everyday pack: the files are not in the repository, they lie with the release FROM names, and the app fetches
// each one the first time it is used. A file that is drawn again gets another name: put it with a NEW release and change FROM.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process');
const { DESIGNS, EFFECTS } = require('./newyear27/designs.js'), everyday = require('./build-everyday.js');
const ROOT = path.join(__dirname, '..'), ID = 'new-year-2027', PACK = path.join(ROOT, 'overlays', ID), LOOKS = path.join(ROOT, 'looks', ID);
const arg = (k, d) => { const a = process.argv.find((x) => x === '--' + k || x.startsWith('--' + k + '=')); return a ? (a.includes('=') ? a.slice(a.indexOf('=') + 1) : true) : d; };
const FF = process.env.LT_FFMPEG || path.join(ROOT, 'vendor', 'ffmpeg', process.platform === 'win32' ? 'win' : 'mac', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
const FROM = 'https://github.com/mrlegacy29/lower-thirds-engine/releases/download/newyear27-1/', LEVELS = ['Elegant', 'Meaningful', 'Festive'];
const PIECES = [['frame', 'png', 'frame'], ['frame', 'webm', 'frame (moving)'], ['plate', 'png', 'scripture plate'], ['song', 'png', 'song plate'], ['picture', 'png', 'picture plate']];
const GROUPS = ['Elegant frames', 'Meaningful frames', 'Festive frames', 'Effects', 'Backgrounds', 'Scripture plates', 'Song plates', 'Picture plates', 'Camera frames', 'Name plates'];
// a frame, as tools/build-everyday.js wants it: the panel of a plate behind its picture, the letters
const all = DESIGNS.flatMap((d) => d.colors.map((c) => ({ f: { ...d, kit: { ...d.kit, font: everyday.FONTS[d.kit.font] || d.kit.font } }, c: { ...c, panel: c.c[0] }, id: d.id + '-' + c.id, name: d.name + ', ' + c.name })));
const WORDS = { clock: ['Psalm 90:12', 'So teach us to number our days, that we may apply our hearts unto wisdom.'], seams: ['Revelation 21:5', 'And he that sat upon the throne said, Behold, I make all things new.'], glass: ['Revelation 22:16', 'I am the root and the offspring of David, and the bright and morning star.'], lanterns: ['Psalm 27:1', 'The LORD is my light and my salvation; whom shall I fear?'], marquee: ['Psalm 65:11', 'Thou crownest the year with thy goodness; and thy paths drop fatness.'], fireworks: ['Lamentations 3:22-23', 'His compassions fail not. They are new every morning: great is thy faithfulness.'] };
const write = (p, o) => fs.writeFileSync(p, JSON.stringify(o, null, 1) + '\n');

function media() {
  const src = path.resolve(String(arg('in', path.join(ROOT, 'media-out', 'newyear27')))), out = arg('files', ''), items = [], want = new Set();
  fs.mkdirSync(path.join(PACK, 'thumbs'), { recursive: true }); if (out) fs.mkdirSync(out, { recursive: true });
  const add = (key, item, name, group, ext, w, h, alpha, at, more) => {
    const file = path.join(src, item + '.' + ext), buf = fs.readFileSync(file), sha = crypto.createHash('sha256').update(buf).digest('hex'), vid = ext !== 'png';
    // a plate is shown whole, on the dark of the bin; libvpx reads a WebM's transparency, ffmpeg's own decoder drops it
    const th = path.join(PACK, 'thumbs', key + '.jpg'), fit = w / h === 16 / 9 ? '640:360' : '600:320:force_original_aspect_ratio=decrease';
    execFileSync(FF, ['-y', '-loglevel', 'error', ...(vid ? ['-ss', String(at)] : []), ...(ext === 'webm' ? ['-c:v', 'libvpx-vp9'] : []), '-i', file, '-f', 'lavfi', '-i', 'color=c=0x39404f:s=640x360', '-filter_complex', '[0]scale=' + fit + ':flags=lanczos[a];[1][a]overlay=(W-w)/2:(H-h)/2:shortest=1', '-frames:v', '1', '-q:v', '5', '-bitexact', '-map_metadata', '-1', th]); want.add(key + '.jpg');
    if (out) fs.copyFileSync(file, path.join(out, sha + '.' + ext));
    items.push({ id: key, item, name, group, kind: vid ? 'video' : 'image', ext, mime: ext === 'webm' ? 'video/webm' : ext === 'mp4' ? 'video/mp4' : 'image/png', file: ID + '-' + item + '.' + ext, bytes: buf.length, sha256: sha, w, h, alpha, thumb: 'thumbs/' + key + '.jpg', ...more });
  };
  for (const { f, id, name } of all) for (const [kind, ext, words] of PIECES) { const vid = ext === 'webm', m = f.m || 26, [w, h] = kind === 'frame' ? (vid ? [1920, 1080] : [3840, 2160]) : everyday.SIZE[kind].map((v) => (v + 2 * m) * 2);
    add(kind + '-' + id + (vid ? '-video' : ''), kind + '-' + id, name + ' ' + words, kind === 'frame' ? f.level + ' frames' : { plate: 'Scripture plates', song: 'Song plates', picture: 'Picture plates' }[kind], ext, w, h, true, f.still, vid ? { dur: f.loop, loop: true } : {}); }
  for (const d of EFFECTS) add('effect-' + d.id + '-video', 'effect-' + d.id, d.name, d.solid ? 'Backgrounds' : 'Effects', d.solid ? 'mp4' : 'webm', 1920, 1080, !d.solid, d.at, { dur: d.loop, loop: !d.once });
  items.push(...require('./build-pieces.js').kept(PACK));
  for (const n of fs.readdirSync(path.join(PACK, 'thumbs'))) if (!want.has(n) && !/^(camera|name)-/.test(n)) fs.unlinkSync(path.join(PACK, 'thumbs', n));
  items.sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group));
  write(path.join(PACK, 'media.json'), { format: 'lt-pack-media', version: 1, pack: ID, from: FROM, items }); return items;
}
const look = (a, items) => { const [ref, body] = WORDS[a.f.id]; return everyday.look(a, items, { id: ID, set: 'newyear27', name: "New Year's 2027", ref, body, song: 'Great is thy faithfulness! Morning by morning new mercies I see', sub: ref }); };
function build(items) {
  fs.mkdirSync(LOOKS, { recursive: true }); const want = new Set(all.map((a) => a.id + '.json')); for (const n of fs.readdirSync(LOOKS)) if (!want.has(n)) fs.unlinkSync(path.join(LOOKS, n));
  for (const a of all) write(path.join(LOOKS, a.id + '.json'), look(a, items));
  write(path.join(PACK, 'pack.json'), { name: "New Year's 2027", about: 'Six new frames for the last night of the year, each with its scripture, song, picture and name plates and three frames for a small camera: a clock face, broken stone mended with gold, a window from night to morning, sky lanterns, a theatre sign, fireworks over the mountains. And the effects: the last ten seconds, a sparkler that writes 2027, a fireworks finale, gold dust, falling foil.', folders: LEVELS, scenes: [] });
}
module.exports = { all, look, build, FROM, ID, GROUPS };
if (require.main === module) { const items = arg('looks', false) ? JSON.parse(fs.readFileSync(path.join(PACK, 'media.json'), 'utf8')).items : media(); build(items); console.log(items.length + ' files, ' + Math.round(items.reduce((n, i) => n + i.bytes, 0) / 1e6) + ' MB; ' + all.length + ' looks'); }
