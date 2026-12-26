// Makes the pack "Victory World Outreach" (overlays/victory, looks/victory) and gives the packs from before it, Everyday
// and New Year's 2027, their frames for a small camera and their plates for the church's name:
//
//   node_modules/.bin/electron tools/render-everyday-media.js --art=tools/church/art.js --out=media-out/church
//   node_modules/.bin/electron tools/church/coin.js --out=media-out/church
//   node_modules/.bin/electron tools/render-pieces.js --set=church|everyday|newyear27 --out=media-out/pieces
//   node tools/build-pieces.js [--in=media-out/church] [--pieces=media-out/pieces] [--files=<dir>]
//                                          --files: also copies each file there under the name the app asks for (its SHA-256), to be put with the release below
//                                          --some: only the frames that are drawn so far, to look at them
//   node tools/build-pieces.js --looks     only the looks of the three packs, from the media.json there are
//
// Like the other packs: the files are not in the repository, they lie with the release FROM names, and the app fetches
// each one the first time it is used. In a pack from before, each new file says itself where it lies (from).
// The thirty frames made here are the pack's "Earlier frames" now: the calm ones in front of them come from tools/build-calm.js.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process'), T = require('./thumbs.js');
const ROOT = path.join(__dirname, '..'), ID = 'victory', PACK = path.join(ROOT, 'overlays', ID), LOOKS = path.join(ROOT, 'looks', ID);
const arg = (k, d) => { const a = process.argv.find((x) => x === '--' + k || x.startsWith('--' + k + '=')); return a ? (a.includes('=') ? a.slice(a.indexOf('=') + 1) : true) : d; };
const FF = process.env.LT_FFMPEG || path.join(ROOT, 'vendor', 'ffmpeg', process.platform === 'win32' ? 'win' : 'mac', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
const FROM = 'https://github.com/mrlegacy29/lower-thirds-engine/releases/download/frames-3-1/', LOOP = 20;
const EARLIER = 'Earlier frames', STYLES = ['TV broadcast', 'Modern stream', 'Cinematic worship', 'Colorado and nature'];
const GROUPS = [...STYLES.map((s) => s + ' frames'), 'Scripture plates', 'Song plates', 'Picture plates', 'Camera frames', 'Name plates', 'Medallion'];
const PIECES = [['frame', 'png', 'frame'], ['frame', 'webm', 'frame (moving)'], ['plate', 'png', 'scripture plate'], ['song', 'png', 'song plate'], ['picture', 'png', 'picture plate']];
const SHAPE = { wide: 'wide (16:9)', standard: 'standard (4:3)', ultra: 'extra wide (21:9)' };
const METAL = { silver: 'silver', gold: 'gold', steel: 'steel', rose: 'rose gold', 'silver-light': 'silver on white', 'gold-light': 'gold on white' };
const WORDS = {
  newsroom: ['Isaiah 52:7', 'How beautiful upon the mountains are the feet of him that bringeth good tidings, that publisheth peace.', 'Victory in Jesus, my Savior forever'],
  arena: ['1 Corinthians 15:57', 'But thanks be to God, which giveth us the victory through our Lord Jesus Christ.', 'Onward, Christian soldiers, marching as to war'],
  headline: ['Psalm 118:24', 'This is the day which the LORD hath made; we will rejoice and be glad in it.', 'Holy, holy, holy! Lord God Almighty! Early in the morning our song shall rise to thee'],
  frosted: ['Psalm 46:10', 'Be still, and know that I am God: I will be exalted among the heathen, I will be exalted in the earth.', 'When peace, like a river, attendeth my way'],
  pulse: ['Ephesians 5:14', 'Awake thou that sleepest, and arise from the dead, and Christ shall give thee light.', 'O for a thousand tongues to sing my great Redeemer\u2019s praise'],
  flow: ['John 7:38', 'He that believeth on me, as the scripture hath said, out of his belly shall flow rivers of living water.', 'Come, thou Fount of every blessing, tune my heart to sing thy grace'],
  premiere: ['John 3:16', 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.', 'Amazing grace! how sweet the sound, that saved a wretch like me'],
  glory: ['Isaiah 60:1', 'Arise, shine; for thy light is come, and the glory of the LORD is risen upon thee.', 'To God be the glory, great things he hath done'],
  rose: ['James 1:17', 'Every good gift and every perfect gift is from above, and cometh down from the Father of lights.', 'Fairest Lord Jesus, ruler of all nature'],
  'front-range': ['Psalm 121:1-2', 'I will lift up mine eyes unto the hills, from whence cometh my help. My help cometh from the LORD, which made heaven and earth.', 'Then sings my soul, my Savior God, to thee'],
  aspen: ['Psalm 1:3', 'And he shall be like a tree planted by the rivers of water, that bringeth forth his fruit in his season; his leaf also shall not wither.', 'This is my Father\u2019s world, and to my listening ears all nature sings'],
  'high-country': ['Psalm 19:1', 'The heavens declare the glory of God; and the firmament sheweth his handywork.', 'O Lord my God, when I in awesome wonder consider all the worlds thy hands have made'],
};
const list = (dir) => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'media.json'), 'utf8')).items; } catch (e) { return []; } };
const kept = (dir) => list(dir).filter((i) => i.from);
let coins = null; const coin = (key) => { coins = coins || list(PACK); const x = coins.find((i) => i.id === key); if (!x) throw new Error('no ' + key); return '/bin/' + x.sha256 + '.' + x.ext; };
const write = (p, o) => fs.writeFileSync(p, JSON.stringify(o, null, 1) + '\n');
const C = () => require('./build-calm.js'), E = () => require('./build-everyday.js'), N = () => require('./build-newyear27.js');
const all = () => require('./church/art.js').FAMILIES.flatMap((d) => d.colors.map((c) => ({ f: { ...d, kit: { ...d.kit, font: E().FONTS[d.kit.font] || d.kit.font } }, c, id: d.id + '-' + c.id, name: d.name + ', ' + c.name })));

// back: the color behind the small picture of a see-through one
function files(pack, out, back) {
  T.unpack(pack);
  const items = [], want = new Set(), jobs = [], was = new Map(list(pack).map((i) => [i.id, i.sha256])); fs.mkdirSync(path.join(pack, 'thumbs'), { recursive: true }); if (out) fs.mkdirSync(out, { recursive: true });
  // a plate is shown whole, on the dark of the bin; libvpx reads a WebM's transparency, ffmpeg's own decoder drops it
  const add = (src, key, item, name, group, w, h, more, put) => {
    const ext = path.extname(src).slice(1), vid = ext === 'webm', buf = fs.readFileSync(src), sha = crypto.createHash('sha256').update(buf).digest('hex'), th = path.join(pack, 'thumbs', key + '.jpg'), fit = Math.abs(w / h - 16 / 9) < .001 ? '640:360' : '600:320:force_original_aspect_ratio=decrease';
    if (was.get(key) !== sha || !fs.existsSync(th)) jobs.push(['-y', '-loglevel', 'error', ...(vid ? ['-ss', '6', '-c:v', 'libvpx-vp9'] : []), '-i', src, '-f', 'lavfi', '-i', 'color=c=' + (back || '0x39404f') + ':s=640x360', '-filter_complex', '[0]scale=' + fit + ':flags=lanczos[a];[1][a]overlay=(W-w)/2:(H-h)/2:shortest=1', '-frames:v', '1', '-q:v', '5', '-bitexact', '-map_metadata', '-1', th]); want.add(key + '.jpg');
    if (put || out) fs.copyFileSync(src, path.join(put || out, sha + '.' + ext));
    items.push({ id: key, item, name, group, kind: vid ? 'video' : 'image', ext, mime: vid ? 'video/webm' : 'image/png', file: path.basename(pack) + '-' + item + '.' + ext, bytes: buf.length, sha256: sha, w, h, alpha: true, thumb: 'thumbs/' + key + '.jpg', ...more });
  };
  return { items, want, jobs, add };
}
// four at a time: a picture out of a film takes ffmpeg a moment
async function thumbs(jobs) { const { execFile } = require('child_process'); let i = 0; await Promise.all([0, 1, 2, 3].map(async () => { while (i < jobs.length) { const a = jobs[i++]; await new Promise((ok, no) => execFile(FF, a, (e, o, err) => e ? no(new Error(String(err || e))) : ok())); } })); }
// one dot out of the middle: the color of the plate behind its picture
const middle = (src) => '#' + execFileSync(FF, ['-loglevel', 'error', '-i', src, '-vf', 'crop=8:8,scale=1:1,format=rgb24', '-frames:v', '1', '-f', 'rawvideo', '-']).toString('hex').slice(0, 6);

const cameras = (F, dir, set, id, name, from) => { const W = JSON.parse(fs.readFileSync(path.join(dir, 'pieces-' + set + '.json'), 'utf8')); for (const s of Object.keys(SHAPE)) { const k = 'camera-' + s + '-' + id, q = W[k]; if (!q) throw new Error('no window for ' + k); F.add(path.join(dir, k + '.png'), k, k, name + ' camera frame, ' + SHAPE[s], 'Camera frames', q.w, q.h, { win: q.win, ...from }); } };
// brand: what the app needs to put the name and the medallion on that plate anywhere (Small camera, or "Use" in the Media bin)
const nameplate = (F, dir, set, { f, c, id, name }, panel, from) => { const { NAME, coinOf } = require('./render-pieces.js'), K = set === 'everyday' ? E().KIT[f.id] : f.kit, brand = { coin: coinOf(set, f, c), ink: c.ink, accent: c.accent, panel, font: K.font, bold: !!K.bold }; F.add(path.join(dir, 'name-' + id + '.png'), 'name-' + id, 'name-' + id, name + ' name plate', 'Name plates', (NAME.w + 2 * NAME.m) * 2, (2 * NAME.r + 16 + 2 * NAME.m) * 2, { brand, ...from }); };
// how far a frame reaches in from each side, away from its corners, in dots of the screen: what is put beside each other in it keeps clear of that
const SW = 480, SH = 270, alpha = (src) => ['-loglevel', 'error', '-i', src, '-vf', 'format=rgba,alphaextract,scale=' + SW + ':' + SH, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'];
function reach(b) {
  const a = (x, y) => b[y * SW + x] > 70, deep = (n, m, f) => { const v = []; for (let i = 0; i < n; i++) { let d = 0; for (let j = 0; j < m; j++) if (f(i, j)) d = j + 1; v.push(d); } return v.sort((x, y) => x - y)[Math.floor((n - 1) * .97)] * 4; };
  const y = 65, h = 140, x = 154, w = 172; return [deep(h, 144, (i, j) => a(j, y + i)), deep(w, 94, (i, j) => a(x + i, j)), deep(h, 144, (i, j) => a(SW - 1 - j, y + i)), deep(w, 94, (i, j) => a(x + i, SH - 1 - j))];
}
const safe = (src) => reach(execFileSync(FF, alpha(src))), safeOf = (src) => new Promise((ok, no) => require('child_process').execFile(FF, alpha(src), { encoding: 'buffer', maxBuffer: 1e7 }, (e, b) => e ? no(e) : ok(reach(b))));
// a pack from before: what it has stays as it is, its new files are put behind
async function older(B, dir, set, pieces, out) {
  const P = path.join(ROOT, 'overlays', dir), j = JSON.parse(fs.readFileSync(path.join(P, 'media.json'), 'utf8')), F = files(P, out), from = { from: FROM };
  // the color of the plates: taken from the plate itself where it is at hand, else from what the pack says already
  const old = j.items.filter((i) => i.brand), tone = (p, c) => { if (p && out && fs.existsSync(lie(p))) return middle(lie(p)); const o = old.find((i) => i.id === 'name-' + p.id.slice(6)); return o ? o.brand.panel : c.panel || (c.light ? '#fbf8f1' : '#10141c'); };
  const lie = (i) => out ? path.join(out, i.sha256 + '.' + i.ext) : ''; for (const i of j.items) if (/^frame-/.test(i.id) && i.kind === 'image' && !i.safe && out && fs.existsSync(lie(i))) i.safe = safe(lie(i));
  for (const a of B.all) cameras(F, pieces, set, a.id, a.name, from);
  for (const a of B.all) nameplate(F, pieces, set, a, tone(j.items.find((i) => i.id === 'plate-' + a.id), a.c), from);
  j.items = j.items.filter((i) => !i.from).concat(F.items); const have = new Set(j.items.map((i) => path.basename(i.thumb))); for (const n of fs.readdirSync(path.join(P, 'thumbs'))) if (!have.has(n)) fs.unlinkSync(path.join(P, 'thumbs', n));
  await thumbs(F.jobs); write(path.join(P, 'media.json'), j); return F.items;
}
async function church(src, pieces, out) {
  const F = files(PACK, out), { SIZE } = E(), M = require('./church/coin.js'), drawn = () => all().filter((a) => !arg('some', false) || fs.existsSync(path.join(src, 'frame-' + a.id + '.webm')) && fs.existsSync(path.join(src, 'picture-' + a.id + '.png')));
  for (const { f, id, name } of drawn()) for (const [kind, ext, words] of PIECES) { const vid = ext === 'webm', [w, h] = kind === 'frame' ? (vid ? [1920, 1080] : [3840, 2160]) : SIZE[kind].map((v) => (v + 52) * 2), file = path.join(src, kind + '-' + id + '.' + ext);
    F.add(file, kind + '-' + id + (vid ? '-video' : ''), kind + '-' + id, name + ' ' + words, kind === 'frame' ? f.level + ' frames' : { plate: 'Scripture plates', song: 'Song plates', picture: 'Picture plates' }[kind], w, h, { ...(vid ? { dur: LOOP, loop: true } : {}), ...(kind === 'plate' ? { panel: middle(file) } : {}), ...(kind === 'frame' && !vid ? { safe: safe(file) } : {}) }); }
  for (const { id, name } of drawn()) cameras(F, pieces, 'church', id, name, {});
  for (const a of drawn()) nameplate(F, pieces, 'church', a, F.items.find((i) => i.id === 'plate-' + a.id).panel, {});
  for (const m of Object.keys(M.METALS)) for (const ext of ['png', 'webm']) F.add(path.join(src, 'coin-' + m + '.' + ext), 'coin-' + m + (ext === 'webm' ? '-video' : ''), 'coin-' + m, 'Medallion, ' + METAL[m] + (ext === 'webm' ? ' (turning)' : ''), 'Medallion', M.SIZE, M.SIZE, ext === 'webm' ? { dur: M.LOOP, loop: true } : {});
  F.items.sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group)); await thumbs(F.jobs); save([...list(PACK).filter(C().is), ...F.items]); return F.items;
}
// the list: the calm frames, then the thirty from before in a folder of their own; the medallion in its metals stays with the first
function save(items) {
  for (const i of items) if (!C().is(i) && i.group !== 'Medallion') i.set = EARLIER; const have = new Set(items.map((i) => path.basename(i.thumb))); for (const n of fs.readdirSync(path.join(PACK, 'thumbs'))) if (!have.has(n)) fs.unlinkSync(path.join(PACK, 'thumbs', n));
  T.pack(PACK); coins = null; write(path.join(PACK, 'media.json'), { format: 'lt-pack-media', version: 1, pack: ID, from: FROM, items });
}
const look = (a, items) => { const [ref, body, song] = WORDS[a.f.id], p = items.find((i) => i.id === 'plate-' + a.id); return E().look({ ...a, f: { ...a.f, level: EARLIER }, c: { ...a.c, panel: p.panel } }, items, { id: ID, set: 'church', name: 'Victory World Outreach', ref, body, song, sub: ref }); };
function build() {
  const items = list(PACK), A = all().filter((a) => items.some((i) => i.id === 'frame-' + a.id)); fs.mkdirSync(LOOKS, { recursive: true }); const want = new Set([...A, ...C().all()].map((a) => a.id + '.json')); for (const n of fs.readdirSync(LOOKS)) if (!want.has(n)) fs.unlinkSync(path.join(LOOKS, n));
  for (const a of A) write(path.join(LOOKS, a.id + '.json'), look(a, items)); C().looks(items);
  write(path.join(PACK, 'pack.json'), { name: 'Victory World Outreach', about: 'Calm, modern frames for any service: forty-three designs in three colors each, sixteen with a larger name and medallion. Each comes with the name and the medallion, the name alone, the medallion alone, or blank, and the medallion as an outline, solid, silver or gold. With its own scripture, song, picture and name plate and three small camera frames. The thirty from before are under Earlier frames.', folders: [...C().LEVELS, EARLIER], scenes: [] });
  E().build(list(path.join(ROOT, 'overlays', 'everyday'))); N().build(list(path.join(ROOT, 'overlays', 'new-year-2027')));
}
module.exports = { ID, FROM, STYLES, EARLIER, GROUPS, SHAPE, all, look, kept, coin, list, files, thumbs, safeOf, save, write, build };
if (require.main === module) (async () => {
  if (!arg('looks', false)) { const src = path.resolve(String(arg('in', path.join(ROOT, 'media-out', 'church')))), pieces = path.resolve(String(arg('pieces', path.join(ROOT, 'media-out', 'pieces')))), out = arg('files', '');
    const n = [...await church(src, pieces, out), ...await older(E(), 'everyday', 'everyday', pieces, out), ...await older(N(), 'new-year-2027', 'newyear27', pieces, out)]; console.log(n.length + ' files, ' + Math.round(n.reduce((s, i) => s + i.bytes, 0) / 1e6) + ' MB'); }
  build(); console.log(fs.readdirSync(LOOKS).length + ' looks, and those of the two packs from before');
})().catch((e) => { console.error(e); process.exit(1); });
