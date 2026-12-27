// Puts the films of the calm frames (tools/calm/film.js) into the pack "Victory World Outreach", beside their stills:
//
//   node_modules/.bin/electron tools/calm/film.js --in=media-out/calm --out=media-out/calm-films
//   node tools/build-calm-films.js [--in=media-out/calm-films] [--files=<dir>] [--some]
//                                --files: also puts each film there under the name the app asks for (its SHA-256), in folders,
//                                one for each release below (GitHub takes a thousand files with one)
//                                --some: only the films that are made so far, to look at them
//
// A film is an item of its own: the still's, with the same item, version, design and picture in the lists, "-video" behind its id. So the
// app finds the one from the other (mateOf in lt.html), and what it knows of the still (where the name is, how far it reaches in) holds for both.
// Run it after tools/build-calm.js, which leaves the films there are as they are.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto'), { execFileSync } = require('child_process');
const B = require('./build-pieces.js'), C = require('./build-calm.js'), { LOOP } = require('./calm/motion.js');
const ROOT = path.join(__dirname, '..'), PACK = path.join(ROOT, 'overlays', B.ID), arg = (k, d) => { const a = process.argv.find((x) => x === '--' + k || x.startsWith('--' + k + '=')); return a ? (a.includes('=') ? a.slice(a.indexOf('=') + 1) : true) : d; };
const FF = process.env.LT_FFMPEG || path.join(ROOT, 'vendor', 'ffmpeg', process.platform === 'win32' ? 'win' : 'mac', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
// the frames in two halves by what is on them, then everything else
const FROM = C.FILMS, where = (i) => i.ver ? (C.VERS.indexOf(i.ver) < 5 ? 0 : 1) : 2;
// how large the picture is: the still's, by half (a multiple of four, as film.js draws it); a medallion stands small
const size = (i) => /^coin-/.test(i.id) ? [512, 512] : [Math.round(i.w / 8) * 4, Math.round(i.h / 8) * 4];

function item(i, buf, sha) {
  const [w, h] = size(i), k = w / i.w, { id, from, mime, ext, kind, bytes, sha256, file, thumb, win, ...rest } = i;
  return { id: id + '-video', ...rest, name: i.name + ' (moving)', kind: 'video', ext: 'webm', mime: 'video/webm', file: B.ID + '-' + id + '.webm', bytes: buf.length, sha256: sha, w, h, alpha: true, thumb, ...(win ? { win: win.map((x) => Math.round(x * k * 100) / 100) } : {}), dur: LOOP, loop: true, from: FROM[where(i)] };
}
function films() {
  const src = path.resolve(String(arg('in', path.join(ROOT, 'media-out', 'calm-films')))), out = arg('files', ''), some = arg('some', false), all = JSON.parse(fs.readFileSync(path.join(PACK, 'media.json'), 'utf8')).items.filter((i) => !C.film(i)), stills = all.filter((i) => C.is(i) && i.kind === 'image');
  const seen = new Set(), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-films-')), made = [], sum = (b) => crypto.createHash('sha256').update(b).digest('hex'); if (out) for (const f of FROM) fs.mkdirSync(path.join(String(out), path.basename(f)), { recursive: true });
  for (const i of stills) {
    const f = path.join(src, i.id + '.webm'); if (!fs.existsSync(f)) { if (some) continue; throw new Error('no film of ' + i.id); } let buf = fs.readFileSync(f), sha = sum(buf);
    // two that move alike must still be two files (tools/build-calm.js): the second has its name written in it
    if (seen.has(sha)) { const t = path.join(tmp, i.id + '.webm'); execFileSync(FF, ['-loglevel', 'error', '-y', '-i', f, '-c', 'copy', '-metadata', 'title=' + i.id, '-fflags', '+bitexact', t]); buf = fs.readFileSync(t); sha = sum(buf); if (seen.has(sha)) throw new Error('still the same: ' + i.id); }
    seen.add(sha); made.push(item(i, buf, sha)); if (out) { const to = path.join(String(out), path.basename(FROM[where(i)]), sha + '.webm'); if (!fs.existsSync(to)) fs.writeFileSync(to, buf); }
  }
  fs.rmSync(tmp, { recursive: true, force: true }); const last = all.reduce((n, i, k) => C.is(i) ? k + 1 : n, 0);
  // (the little pictures are the stills': nothing to make, and nothing to throw away)
  B.write(path.join(PACK, 'media.json'), { ...JSON.parse(fs.readFileSync(path.join(PACK, 'media.json'), 'utf8')), items: [...all.slice(0, last), ...made, ...all.slice(last)] }); return made;
}
module.exports = { FROM, where, size };
if (require.main === module) { const l = films(), n = [0, 0, 0]; l.forEach((i) => n[FROM.indexOf(i.from)]++); console.log(l.length + ' films (' + n.join(', ') + '), ' + Math.round(l.reduce((s, i) => s + i.bytes, 0) / 1e6) + ' MB'); }
