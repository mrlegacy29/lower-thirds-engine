// Makes the "Everyday" pack out of the files tools/render-everyday-media.js drew:
//   overlays/everyday/pack.json, media.json, thumbs/*.jpg   and   looks/everyday/<frame>.json
//
//   node tools/build-everyday.js [--in=media-out/everyday] [--files=<dir>]    --files: also copies each file there under the
//                                                                             name the app asks for (its SHA-256), to be put with the release below
//   node tools/build-everyday.js --looks                                      only the looks, from the media.json there is
//
// The files themselves are not in the repository (about 220 MB): they lie with the release FROM names, and the
// app fetches each one the first time it is used (mediabin.js, "A pack's files"). A file that is drawn again
// gets another name, so put it with a NEW release and change FROM: a copy of the app out there still asks for the old one.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process');
const { FAMILIES } = require('./everyday-art.js');
const ROOT = path.join(__dirname, '..'), PACK = path.join(ROOT, 'overlays', 'everyday'), LOOKS = path.join(ROOT, 'looks', 'everyday');
const arg = (k, d) => { const a = process.argv.find((x) => x === '--' + k || x.startsWith('--' + k + '=')); return a ? (a.includes('=') ? a.slice(a.indexOf('=') + 1) : true) : d; };
const FF = process.env.LT_FFMPEG || path.join(ROOT, 'vendor', 'ffmpeg', process.platform === 'win32' ? 'win' : 'mac', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
const FROM = 'https://github.com/mrlegacy29/lower-thirds-engine/releases/download/everyday-1/';
const LOOP = 20, LEVELS = ['Simple', 'Medium', 'Advanced'];

const SERIF = "Georgia,'Times New Roman',serif", SANS = "'Helvetica Neue',Arial,sans-serif", HUMAN = "'Trebuchet MS',sans-serif";
// for each frame: its letters; foot: how far up from the bottom of the screen its plates stand; pad: from the edge of
// the scripture plate to the words (side, top and bottom), song: the same on the song plate; pic: how wide the picture plate's border is
const KIT = {
  fineline: { font: SERIF, foot: 62, pad: [70, 30], song: [60, 22], pic: [14, 14] },
  brackets: { font: SANS, foot: 66, pad: [64, 28], song: [52, 20], pic: [14, 14], bold: true },
  glow: { font: SANS, foot: 46, pad: [64, 28], song: [54, 20], pic: [14, 14], bold: true },
  silk: { font: SERIF, foot: 58, pad: [170, 28], song: [120, 20], pic: [104, 16] },
  paper: { font: HUMAN, foot: 84, pad: [120, 28], song: [92, 20], pic: [56, 56] },
  metal: { font: SANS, foot: 72, pad: [70, 34], song: [56, 26], pic: [32, 32], bold: true },
  glass: { font: SERIF, foot: 106, pad: [84, 46], song: [66, 36], pic: [46, 46] },
  branch: { font: SERIF, foot: 66, pad: [210, 34], song: [170, 26], pic: [62, 54] },
  marble: { font: SERIF, foot: 100, pad: [80, 46], song: [64, 34], pic: [44, 44] },
  wood: { font: SERIF, foot: 100, pad: [76, 44], song: [60, 34], pic: [42, 42] },
};
const SIZE = { plate: [1480, 250], song: [1240, 168], picture: [1040, 620] };
const PIECES = [['frame', 'png', 'frame'], ['frame', 'webm', 'frame (moving)'], ['plate', 'png', 'scripture plate'], ['song', 'png', 'song plate'], ['picture', 'png', 'picture plate']];
const all = FAMILIES.flatMap((f) => f.colors.map((c) => ({ f, c, id: f.id + '-' + c.id, name: f.name + ', ' + c.name })));
const write = (p, o) => fs.writeFileSync(p, JSON.stringify(o, null, 1) + '\n');

function media() {
  const src = path.resolve(String(arg('in', path.join(ROOT, 'media-out', 'everyday')))), out = arg('files', ''), items = [], want = new Set();
  fs.mkdirSync(path.join(PACK, 'thumbs'), { recursive: true }); if (out) fs.mkdirSync(out, { recursive: true });
  for (const { f, id, name } of all) for (const [kind, ext, words] of PIECES) {
    const file = path.join(src, kind + '-' + id + '.' + ext), buf = fs.readFileSync(file), sha = crypto.createHash('sha256').update(buf).digest('hex'), vid = ext === 'webm', key = kind + '-' + id + (vid ? '-video' : ''), m = f.m || 26;
    const [w, h] = kind === 'frame' ? (vid ? [1920, 1080] : [3840, 2160]) : SIZE[kind].map((v) => (v + 2 * m) * 2);
    // a plate is shown whole, on the dark of the bin; libvpx reads a WebM's transparency, ffmpeg's own decoder drops it
    const th = path.join(PACK, 'thumbs', key + '.jpg'), fit = kind === 'frame' ? '640:360' : '600:320:force_original_aspect_ratio=decrease';
    execFileSync(FF, ['-y', '-loglevel', 'error', ...(vid ? ['-ss', '6', '-c:v', 'libvpx-vp9'] : []), '-i', file, '-f', 'lavfi', '-i', 'color=c=0x39404f:s=640x360', '-filter_complex', '[0]scale=' + fit + ':flags=lanczos[a];[1][a]overlay=(W-w)/2:(H-h)/2:shortest=1', '-frames:v', '1', '-q:v', '5', '-bitexact', '-map_metadata', '-1', th]); want.add(key + '.jpg');
    if (out) fs.copyFileSync(file, path.join(out, sha + '.' + ext));
    items.push({ id: key, item: kind + '-' + id, name: name + ' ' + words, group: kind === 'frame' ? f.level + ' frames' : { plate: 'Scripture plates', song: 'Song plates', picture: 'Picture plates' }[kind], kind: vid ? 'video' : 'image', ext, mime: vid ? 'video/webm' : 'image/png',
      file: 'everyday-' + key.replace(/-video$/, '') + '.' + ext, bytes: buf.length, sha256: sha, w, h, alpha: true, thumb: 'thumbs/' + key + '.jpg', ...(vid ? { dur: LOOP, loop: true } : {}) });
  }
  for (const n of fs.readdirSync(path.join(PACK, 'thumbs'))) if (!want.has(n) && !/^(camera|name)-/.test(n)) fs.unlinkSync(path.join(PACK, 'thumbs', n));
  // the camera frames and the plates for the church's name come from tools/build-pieces.js: they stay as they are
  items.push(...require('./build-pieces.js').kept(PACK));
  // the frames by level, then the plates
  const order = LEVELS.map((l) => l + ' frames').concat('Scripture plates', 'Song plates', 'Picture plates', 'Camera frames', 'Name plates'); items.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
  write(path.join(PACK, 'media.json'), { format: 'lt-pack-media', version: 1, pack: 'everyday', from: FROM, items });
  return items;
}

// pack: another pack that is made the same way (tools/build-newyear27.js, tools/build-pieces.js); its frames carry their own kit
const EVERYDAY = { id: 'everyday', name: 'Everyday', ref: 'Psalm 121:1-2', body: 'I will lift up mine eyes unto the hills, from whence cometh my help. My help cometh from the LORD, which made heaven and earth.', song: 'Great is thy faithfulness, O God my Father', sub: 'Psalm 121' };
function look({ f, c, id, name }, items, pack) {
  const Q = pack || EVERYDAY, K = pack ? f.kit : KIT[f.id], m = f.m || 26, bin = (key) => { const x = items.find((i) => i.id === key); if (!x) throw new Error('no ' + key); return '/bin/' + x.sha256 + '.' + x.ext; };
  const fill = c.panel || (c.light ? '#fbf8f1' : '#10141c'), W = (v) => (K.bold ? String(v) : '400');
  // k: how large, next to how it was drawn. The corners go by the same number, so at this size nothing of it is stretched
  const plate = (kind, w, h, y, pad, k = 1) => ({ layout: { x: Math.round((1920 - w) / 2 - m * k), y: Math.round(y - m * k), w: Math.round(w + 2 * m * k), h: Math.round(h + 2 * m * k) },
    box: { style: 'solid', useGrad: false, fill1: fill, fill2: fill, gradAngle: 180, opacity: 1, radius: 0, padX: Math.round((pad[0] + m) * k), padY: Math.round((pad[1] + m) * k), shadow: false, blur: 0, border: false, borderColor: c.accent, borderW: 1, accent: false, accentColor: c.accent, accentW: 5, accentSide: 'left', align: 'center', valign: 'center',
      mediaSrc: bin(kind + '-' + id), mediaType: 'image', mediaFit: 'edges', edgeK: 0.5 * k } });
  const anim = (i, o, dist) => ({ in: i, out: o, durIn: 650, durOut: 420, easing: 'cubic-bezier(.22,.61,.36,1)', dist: dist || 40, delay: 0 });
  const foot = (h) => 1080 - K.foot - h, P = SIZE.plate, S = SIZE.song, B = SIZE.picture;
  // the picture stands at the right, so that whoever speaks stays in sight
  const beside = (o) => { o.layout.x = Math.round(1920 - K.foot - 18 - o.layout.w + m * 0.85); return o; };
  const el = [
    { id: 'xFrame', type: 'media', name: f.name + ' frame', layout: { x: 0, y: 0, w: 1920, h: 1080 }, source: { kind: 'manual' }, box: { style: 'minimal', opacity: 0, radius: 0, padX: 0, padY: 0, shadow: false, border: false, accent: false, mediaSrc: bin(Q.still || 'frame-' + id + '-video'), mediaType: Q.still ? 'image' : 'video', mediaFit: 'contain' }, anim: anim('fade', 'fade'), clearImmune: true },
    { id: 'xScripture', type: 'scripture', name: 'Scripture', source: { kind: 'live', requireRef: true }, content: { ref: Q.ref, translation: 'KJV', body: Q.body },
      style: { ref: { font: K.font, color: c.accent, upper: false, letter: 1, weight: W(700), size: 27 }, body: { font: K.font, size: 36, weight: W(500), color: c.ink, lh: 1.24, maxLines: 3 } }, showTr: true, ...plate('plate', P[0], P[1], foot(P[1]), K.pad), anim: anim('slide-up', 'fade') },
    { id: 'xSong', type: 'text', name: 'Song', source: { kind: 'live' }, content: { text: Q.song },
      style: { text: { font: K.font, size: 42, weight: W(600), color: c.ink, lh: 1.22, maxLines: 2 } }, ...plate('song', S[0], S[1], foot(S[1]), K.song), anim: anim('slide-up', 'fade') },
    { id: 'xPicture', type: 'text', name: 'Picture or video', source: { kind: 'live', pic: 'only', any: true }, content: { text: '' }, ...beside(plate('picture', B[0] * 0.85, B[1] * 0.85, foot(B[1] * 0.85), K.pic, 0.85)), anim: anim('fade', 'fade') },
    { id: 'xName', type: 'name', name: 'Name and title', source: { kind: 'manual' }, content: { name: 'Pastor Name', title: 'Lead Pastor' },
      style: { name: { font: K.font, size: 52, weight: W(700), color: c.ink }, title: { font: K.font, color: c.accent, upper: false, letter: 1, weight: W(500), size: 26, italic: false } }, ...plate('song', 860, 168, foot(168), K.song), anim: anim('slide-up', 'fade'), visible: false },
    { id: 'xTitle', type: 'sermonTitle', name: 'Message title', source: { kind: 'manual' }, content: { title: 'Message title', sub: Q.sub },
      style: { title: { font: K.font, size: 62, weight: W(700), color: c.ink }, sub: { font: K.font, size: 30, weight: W(500), color: c.accent, italic: false } }, ...plate('plate', P[0] * 0.84, P[1] * 0.84, foot(P[1] * 0.84), K.pad, 0.84), anim: anim('slide-up', 'fade'), visible: false },
  ];
  // the frame brings its plates: a template that takes the plate of the frame that is up (Builder, "wear") wears these
  const lend = (to, what) => { const e = el.find((x) => x.id === to); return { to, name: name + what, from: 'auto:' + Q.id + ':' + id + '.json', look: { ttype: e.type, layout: e.layout, box: e.box, ...(e.style ? { style: e.style } : {}) } }; };
  el[0].attach = [lend('xScripture', ' scripture plate'), lend('xSong', ' song plate'), lend('xPicture', ' picture plate'), lend('xName', ' name plate'), lend('xTitle', ' title plate')];
  // the church's name and its medallion, over the frame and under what lies on it (still: a frame that has them in its picture)
  if (!Q.still) el.splice(1, 0, ...require('./brand.js').layers({ set: Q.set || 'everyday', f, c, id, K, bin, coin: require('./build-pieces.js').coin, frame: 'xFrame' }));
  return { format: 'lower-thirds-engine', version: 1, kind: 'look', name: Q.name + ' - ' + f.level + ' - ' + name, config: { out: { bg: 'transparent', safe: false },
    theme: { accent: c.accent, ink: c.ink, muted: c.soft, panel: fill, display: K.font, body: K.font },
    // a live slide that has a reference is a scripture, not a song
    rules: [{ id: 'rSongOffForVerse', enabled: true, on: 'ref', match: 'regex', pattern: '\\S', act: 'hide', target: 'xSong' }], data: { sources: [] }, elements: el } };
}

function build(items) {
  fs.mkdirSync(LOOKS, { recursive: true }); const want = new Set(all.map((a) => a.id + '.json')); for (const n of fs.readdirSync(LOOKS)) if (!want.has(n)) fs.unlinkSync(path.join(LOOKS, n));
  for (const a of all) write(path.join(LOOKS, a.id + '.json'), look(a, items));
  write(path.join(PACK, 'pack.json'), { name: 'Everyday', about: 'Frames for any service of the year: simple, medium and advanced, ten designs in three colors each. Every frame comes as a 4K still and as a film that loops, see-through in the middle for the camera, with a scripture plate, a song plate, a plate for pictures and videos, a plate for the church name and three frames for a small camera that match it.', folders: LEVELS, scenes: [] });
}
module.exports = { all, look, build, KIT, SIZE, FROM, FONTS: { serif: SERIF, sans: SANS, human: HUMAN } };
if (require.main === module) { const items = arg('looks', false) ? JSON.parse(fs.readFileSync(path.join(PACK, 'media.json'), 'utf8')).items : media(); build(items); console.log(items.length + ' files, ' + Math.round(items.reduce((n, i) => n + i.bytes, 0) / 1e6) + ' MB; ' + all.length + ' looks'); }
