// Videos and radio from the web, and watched folders: what the relay does for them (mediabin.js).
//
// The video tool is a stand-in (a few lines of node, written below), so no address is asked and no
// port is used but this test's own.
//
//   A. an address: what is at it (a live stream, a song, a station's name), plain words when there is
//      nothing; only web addresses, never a file; one fetch however many screens look; each screen gets a
//      stream that starts at 0 with a whole picture; where it should be; stopped when nobody looks;
//      started again after it breaks; a copy kept in the bin, or only its sound;
//   B. a watched folder: what is in it comes once, a changed file takes the old one's place, one still
//      being copied waits, a folder that is gone says so; kept over a restart;
//   C. nobody else's web page may ask for any of it.
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http'), crypto = require('crypto');
const { createMediaBin } = require('../mediabin');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < (ms || 8000);) { if (await f()) return true; await sleep(20); } return false; };
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-web-')), LOG = path.join(T, 'runs.txt'), FAKE = path.join(T, 'tool.js');

/* The stand-in: says what is at an address, sends the parts of an MP4 (a picture and a sound track, a whole
   picture every fourth part, its clock starting at 100 s as a live stream's does), or writes a copy. */
fs.writeFileSync(FAKE, `
const fs = require('fs'), a = process.argv.slice(2), u = a[a.indexOf('-i') + 1], out = a[a.length - 1] === u ? '' : a[a.length - 1], snd = a.includes('-vn') || !/video|cam|clip|once/.test(u) || !a.includes('-c:v');
fs.appendFileSync(${JSON.stringify(LOG)}, (out ? out === 'pipe:1' ? 'play ' : 'copy ' : 'look ') + u + ' ' + a.join('|').replace(/\\n/g, ' ') + '\\n');
const say = (t) => process.stderr.write(t + '\\n');
if (!out) {
  if (/nothing/.test(u)) say('Server returned 404 Not Found'); else if (/locked/.test(u)) say('Server returned 401 Unauthorized');
  else if (/radio/.test(u)) say('    icy-name        : Pretend FM\\n  Duration: N/A, start: 0.0\\n  Stream #0:0: Audio: mp3, 44100 Hz, stereo');
  else if (/song/.test(u)) say('  Duration: 00:03:20.50, start: 0.0\\n  Stream #0:0: Audio: mp3, 44100 Hz\\n  Stream #0:1: Video: mjpeg, yuvj420p, 600x600 [SAR 1:1] (attached pic)');
  else if (/clip/.test(u)) say('  Duration: 00:00:42.00, start: 0.0\\n  Stream #0:0: Video: h264 (High), yuv420p, 1280x720 [SAR 1:1], 30 fps\\n  Stream #0:1: Audio: aac, 48000 Hz');
  else say('  Duration: N/A, start: 100.0\\n  Stream #0:0: Video: h264 (High), yuv420p, 1920x1080 [SAR 1:1], 30 fps\\n  Stream #0:1: Audio: aac, 48000 Hz');
  say('At least one output file must be specified'); process.exit(1);
} else if (out === 'pipe:1') {
  const w = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0); return b; }, box = (t, ...p) => { const b = Buffer.concat(p); return Buffer.concat([w(b.length + 8), Buffer.from(t, 'latin1'), b]); };
  const trak = (id, scale, kind) => box('trak', box('tkhd', w(0), w(0), w(0), w(id), w(0)), box('mdia', box('mdhd', w(0), w(0), w(0), w(scale), w(0)), box('hdlr', w(0), w(0), Buffer.from(kind, 'latin1'), w(0))));
  const pic = !snd; process.stdout.write(Buffer.concat([box('ftyp', Buffer.from('isom')), box('moov', ...(pic ? [trak(1, 1000, 'vide')] : []), trak(2, 48000, 'soun'))])); let n = 0;
  const traf = (id, at, key) => box('traf', box('tfhd', w(0x020000), w(id)), box('tfdt', w(0), w(at)), box('trun', w(4), w(1), w(key ? 0x02000000 : 0x01010000)));
  const part = () => { const t = 100 + n / 10; process.stdout.write(Buffer.concat([box('moof', box('mfhd', w(0), w(n)), ...(pic ? [traf(1, Math.round(t * 1000), n % 4 === 0)] : []), traf(2, Math.round(t * 48000), true)), box('mdat', Buffer.from('part ' + n + '.'))])); n++; if (/once/.test(u) && n > 6) { say('Connection reset by peer'); process.exit(1); } };
  part(); setInterval(part, 100); process.on('SIGTERM', () => { if (/late/.test(u)) { for (let i = 0; i < 5; i++) part(); setTimeout(() => process.exit(0), 250); } else process.exit(0); });
} else { console.log('out_time_us=21000000'); setTimeout(() => { fs.writeFileSync(out, Buffer.from('a copy of ' + u + (snd ? ' sound' : ' picture'))); process.exit(0); }, 250); }
`);
const runs = (k) => (fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8') : '').split('\n').filter((l) => l.startsWith(k));

(async () => {
  const gate = { cors() {}, deny: (res, w) => { res.writeHead(403); res.end(w); }, read: (q) => q.headers['x-from'] !== 'elsewhere', write: (q) => q.headers['x-from'] !== 'elsewhere' };
  const make = () => createMediaBin({ dir: path.join(T, 'bin'), ffmpeg: process.execPath, ffmpegPre: [FAKE], streamStall: 1500, streamLeave: 300, watchQuiet: 250, home: path.join(T, 'home') });
  let bin = make(); const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'); if (!bin.handle(q, r, { pathname: u.pathname, query: Object.fromEntries(u.searchParams) }, gate)) { r.writeHead(404); r.end(); } });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const port = srv.address().port;
  const ask = (p, b, h) => new Promise((res) => { const q = http.request({ host: '127.0.0.1', port, path: p, method: b ? 'POST' : 'GET', headers: Object.assign({ 'Content-Type': 'application/json' }, h || {}) }, (r) => { const c = []; r.on('data', (d) => c.push(d)); r.on('end', () => { const t = Buffer.concat(c).toString('utf8'); let j = null; try { j = JSON.parse(t); } catch (e) {} res({ code: r.statusCode, j, t }); }); }); q.on('error', () => res({ code: 0 })); q.end(b ? JSON.stringify(b) : undefined); });
  // a screen: reads the stream and keeps each part's times
  const watch = (id, v) => { const o = { parts: [], text: '', ended: false, head: null, init: 0 }; let buf = Buffer.alloc(0);
    o.q = http.get({ host: '127.0.0.1', port, path: '/bin/stream/' + id + '?v=' + v }, (r) => { o.head = r.headers; o.code = r.statusCode; r.on('data', (d) => { buf = Buffer.concat([buf, d]);
      while (buf.length >= 8 && buf.length >= buf.readUInt32BE(0)) { const n = buf.readUInt32BE(0), t = buf.toString('latin1', 4, 8), b = buf.subarray(0, n); buf = buf.subarray(n); if (t === 'ftyp' || t === 'moov') o.init++; if (t === 'mdat') o.text += b.toString('latin1', 8);
        if (t === 'moof') { const at = []; let i = 0; while ((i = b.indexOf('tfdt', i + 1, 'latin1')) > 0) at.push(b.readUInt32BE(i + 8)); const k = b.indexOf('trun', 0, 'latin1'); o.parts.push({ at, key: !(b.readUInt32BE(k + 12) & 0x10000) }); } } }); r.on('end', () => { o.ended = true; }); r.on('error', () => { o.ended = true; }); }); o.q.on('error', () => { o.ended = true; }); o.stop = () => o.q.destroy(); return o; };
  const at = (id, v) => ask('/bin/stream/' + id + '/at?v=' + v).then((r) => r.j && r.j.pos), says = async (id) => (await ask('/bin/streams')).j.list.find((x) => x.id === id);

  // ---- A. an address
  let r = await ask('/bin/streams', { look: 'https://church.example/video.m3u8' }); ok('A live stream: no length, its size, its sound', r.j.ok && r.j.live && r.j.w === 1920 && r.j.h === 1080 && r.j.video === 'h264' && r.j.audio === 'aac', r.j);
  r = await ask('/bin/streams', { look: 'https://church.example/clip.mp4' }); ok('A video with an end: how long', r.j.ok && !r.j.live && r.j.dur === 42, r.j);
  r = await ask('/bin/streams', { look: 'https://church.example/radio' }); ok('A radio station: only sound, and what it calls itself', r.j.ok && r.j.live && !r.j.video && r.j.audio === 'mp3' && r.j.name === 'Pretend FM', r.j);
  r = await ask('/bin/streams', { look: 'https://church.example/song.mp3' }); ok('A song: the picture on its sleeve is no video', r.j.ok && !r.j.video && r.j.w === 0 && r.j.dur === 200.5, r.j);
  r = await ask('/bin/streams', { look: 'https://church.example/nothing' }); ok('Nothing there: said in plain words', r.code === 422 && r.j.error === 'There is nothing at that address.', r.j); r = await ask('/bin/streams', { look: 'https://church.example/locked' }); ok('One that asks for a password', /password/.test(r.j.error), r.j);
  { const n = runs('look').length; for (const u of ['file:///etc/passwd', '/etc/passwd', 'concat:a|b', 'https://a.example/x" -f x', 'javascript:1', 'pipe:0', '-i']) { r = await ask('/bin/streams', { look: u }); if (r.code !== 400) ok('Refused: ' + u, false, r); } ok('Only web addresses: a file, a pipe, a quote are never handed on', runs('look').length === n); }
  ok('The tool may only use the web', runs('look').every((l) => /-protocol_whitelist\|http,https/.test(l) && !/whitelist\|[^|]*file/.test(l)));

  r = await ask('/bin/streams', { list: [{ id: 'live1', url: 'https://church.example/video.m3u8' }, { id: 'fm22', url: 'https://church.example/radio' }, { id: '../x', url: 'https://a.example/video' }, { id: 'bad2', url: 'file:///etc/passwd' }] }); ok('The list is kept, without what isn\u2019t one', r.j.list.map((x) => x.id).join() === 'live1,fm22', r.j.list);
  ok('Nothing is fetched until a screen looks', !runs('play').length && (await says('live1')).state === '');
  const a = watch('live1', 'a'); await until(() => a.parts.length >= 6); const b = watch('live1', 'b'); await until(() => b.parts.length >= 6);
  ok('Two screens, one fetch', runs('play').length === 1 && (await says('live1')).views === 2 && (await says('live1')).state === 'on');
  ok('Each starts at 0, with a whole picture', a.parts[0].at[0] === 0 && a.parts[0].key && b.parts[0].at[0] === 0 && b.parts[0].key && a.init === 2 && b.init === 2, [a.parts[0], b.parts[0]]);
  ok('Its sound keeps its place beside the picture', a.parts[5].at[0] === 500 && a.parts[5].at[1] === 24000, a.parts[5]);
  { await sleep(500); const pa = await at('live1', 'a'), pb = await at('live1', 'b'), za = a.text.split('.').length, d = (parseInt(b.text.slice(5), 10) - parseInt(a.text.slice(5), 10)) / 10; ok('Both are told the same moment', Math.abs(pa - pb - d) < .12, { pa, pb, d, za }); ok('... which has come in already', pa > .2 && pa <= a.parts.length / 10 + .15, { pa, n: a.parts.length });
    await sleep(700); const p2 = await at('live1', 'a'); ok('... and goes on as time does', Math.abs(p2 - pa - .72) < .2, p2 - pa); ok('A screen nobody knows is told nothing', (await at('live1', 'zz')) === null); }
  a.stop(); await until(async () => (await says('live1')).views === 1); await sleep(500); ok('One leaves: the other goes on', !b.ended && (await says('live1')).state === 'on'); b.stop(); ok('The last one leaves: the fetch stops', await until(async () => (await says('live1')).state === ''));
  // what still comes in from a fetch that has been stopped is nobody's: not a stream that is "on", nor the start of the next one
  if (process.platform !== 'win32') { await ask('/bin/streams', { list: [{ id: 'late1', url: 'https://church.example/late-video' }] }); const e = watch('late1', 'e'); await until(() => e.parts.length >= 3); e.stop(); await until(async () => (await says('late1')).state === ''); await sleep(150); ok('Parts that come in after it was stopped do not turn it on again', (await says('late1')).state === '', (await says('late1')).state);
    await ask('/bin/streams', { list: [{ id: 'live1', url: 'https://church.example/video.m3u8' }, { id: 'fm22', url: 'https://church.example/radio' }] }); }
  const c = watch('fm22', 'c'); await until(() => c.parts.length >= 3); ok('Radio: only sound, from any part', c.parts[0].at.length === 1 && c.parts[0].at[0] === 0 && /-vn|0:a:0/.test(runs('play').pop()), runs('play').pop()); c.stop();
  await ask('/bin/streams', { list: [{ id: 'live1', url: 'https://church.example/once-video' }] }); { const d = watch('live1', 'd'); ok('It breaks: the screen is let go, to come back', await until(() => d.ended)); const s = await says('live1'); ok('... and why is kept, without the address', s.state === 'again' && /reset/.test(s.said) && !/church/.test(s.said), s); const n = runs('play').length, e = watch('live1', 'e'); ok('It comes back: fetched again', await until(() => e.parts.length > 2) && runs('play').length === n + 1 && e.parts[0].at[0] === 0); e.stop(); }
  ok('An address that isn\u2019t in the list is not found', (await ask('/bin/stream/nope99')).code === 404);
  { let j = (await ask('/bin/streams', { copy: 'https://church.example/clip.mp4' })).j; ok('A copy: being made', j.ok && j.state === 'working', j); ok('... and there in the end, in the bin', await until(async () => { j = (await ask('/bin/streams', { copy: 'https://church.example/clip.mp4' })).j; return j.state === 'ready'; }) && /^[0-9a-f]{64}\.mp4$/.test(j.name) && j.dur === 42 && fs.existsSync(path.join(T, 'bin', j.name)), j); const n = runs('copy').length; await ask('/bin/streams', { copy: 'https://church.example/clip.mp4' }); ok('Asked again: the same copy', runs('copy').length === n);
    await until(async () => { j = (await ask('/bin/streams', { copy: 'https://church.example/song.mp3', sound: true })).j; return j.state !== 'working'; }); ok('A song: kept as a sound', j.state === 'ready' && /\.mp3$/.test(j.name) && j.dur === 200.5, j); await until(async () => { j = (await ask('/bin/streams', { copy: 'https://church.example/video.m3u8' })).j; return j.state !== 'working'; }); ok('A live stream has no end to copy', j.state === 'failed' && /no end/.test(j.error), j);
    ok('Nothing half-made is left behind', !fs.readdirSync(path.join(T, 'bin')).some((f) => /^\.tmp/.test(f))); }

  // ---- B. watched folders
  const F = path.join(T, 'home', 'Pictures', 'Loops'); fs.mkdirSync(path.join(F, 'Older'), { recursive: true }); fs.writeFileSync(path.join(F, 'One.png'), 'one'); fs.writeFileSync(path.join(F, 'Two.mp4'), 'two'); fs.writeFileSync(path.join(F, 'notes.txt'), 'no'); fs.writeFileSync(path.join(F, '.hidden.png'), 'no');
  r = await ask('/bin/dirs'); ok('Choosing one: starts at the usual places', r.j.places.some((p) => p.name === 'Pictures') && r.j.places.some((p) => p.name === 'Home'), r.j.places); r = await ask('/bin/dirs?at=' + encodeURIComponent(F)); ok('... and shows what is in it', r.j.count === 2 && r.j.dirs.map((d) => d.name).join() === 'Older' && r.j.files.join() === 'One.png,Two.mp4' && r.j.name === 'Loops', r.j); ok('A folder that isn\u2019t there says so', (await ask('/bin/dirs?at=' + encodeURIComponent(path.join(T, 'none')))).j.state === 'gone');
  r = await ask('/bin/watch', { add: { path: F, folder: 'f1' } }); const id = r.j.id; ok('Watched', r.j.ok && !!id); ok('Twice is once', (await ask('/bin/watch', { add: { path: F } })).j.id === id); ok('Not the bin\u2019s own folder', (await ask('/bin/watch', { add: { path: path.join(T, 'bin') } })).code === 400); ok('Not one that isn\u2019t there', (await ask('/bin/watch', { add: { path: path.join(T, 'none') } })).code === 403);
  const list = async () => (await ask('/bin/watch')).j, fresh = async (n) => { let j; await until(async () => { j = await list(); return j.fresh.length >= n; }, 4000); return j.fresh; }, take = async (f) => { const t = (await ask('/bin/watch', { take: { id, file: f } })).j; await ask('/bin/watch', { done: { id, file: f } }); return t; };
  let l = await fresh(2); ok('What is in it is new: pictures and videos, nothing else', l.map((x) => x.file).join() === 'One.png,Two.mp4' && l.every((x) => x.was === ''), l);
  const one = await take('One.png'); ok('Taken into the bin under its own content', one.name === crypto.createHash('sha256').update('one').digest('hex') + '.png' && fs.existsSync(path.join(T, 'bin', one.name)), one); await take('Two.mp4'); ok('... and then it isn\u2019t new any more', !(await list()).fresh.length);
  fs.writeFileSync(path.join(F, 'One.png'), 'one, corrected'); l = await fresh(1); ok('Changed: it comes again, with what it takes the place of', l.length === 1 && l[0].file === 'One.png' && l[0].was === one.name, l); await take('One.png');
  { const big = path.join(F, 'Big.mp4'); let early = false, n = 0; const t = setInterval(() => { n++; fs.appendFileSync(big, 'x'.repeat(1000)); }, 60); for (let i = 0; i < 8; i++) { await sleep(80); if ((await list()).fresh.some((x) => x.file === 'Big.mp4')) early = true; } clearInterval(t); ok('One that is still being copied waits', !early && n > 4); ok('... until it is done', (await fresh(1))[0].file === 'Big.mp4'); }
  { const { stat } = fs.promises; fs.promises.stat = async (...a) => { const r = await stat.apply(fs.promises, a); await new Promise((k) => setTimeout(k, 60)); return r; };      // a slow disk: both have asked before it answers
    const [p, q] = await Promise.all([ask('/bin/watch', { take: { id, file: 'Big.mp4' } }), ask('/bin/watch', { take: { id, file: 'Big.mp4' } })]); fs.promises.stat = stat; ok('Two windows, one of them takes it', [p, q].filter((x) => x.j.name).length === 1 && [p, q].filter((x) => x.j.taken).length === 1, [p.j, q.j]); await ask('/bin/watch', { done: { id, file: 'Big.mp4' } }); }
  ok('Nothing outside the folder can be asked for', (await ask('/bin/watch', { take: { id, file: '../secret.png' } })).code === 400 && (await ask('/bin/watch', { take: { id, file: 'notes.txt' } })).code === 400);
  await ask('/bin/watch', { to: { id, folder: 'f2' } }); bin.close(); bin = make(); l = await list(); ok('Kept over a restart, and what was taken too', l.dirs.length === 1 && l.dirs[0].folder === 'f2' && l.dirs[0].path === F && !l.fresh.length, l); ok('So is the list of addresses', (await ask('/bin/streams', { list: [{ id: 'live1', url: 'https://church.example/once-video' }] })).j.list.length === 1);
  fs.renameSync(F, F + ' 2'); ok('Its folder is gone: said, and nothing deleted', (await list()).dirs[0].state === 'gone' && fs.existsSync(path.join(T, 'bin', one.name))); fs.renameSync(F + ' 2', F); ok('Back again: goes on, nothing comes twice', (await list()).dirs[0].state === '' && !(await list()).fresh.length);
  ok('No longer watched: what came stays', (await ask('/bin/watch', { remove: id })).j.ok && !(await list()).dirs.length && fs.existsSync(path.join(T, 'bin', one.name)));

  // ---- C. from another web page
  { const h = { 'x-from': 'elsewhere' }, n = runs('look').length, out = []; for (const [p, q] of [['/bin/streams'], ['/bin/streams', { look: 'https://a.example/video' }], ['/bin/watch'], ['/bin/watch', { add: { path: F } }], ['/bin/dirs?at=' + encodeURIComponent(F)], ['/bin/stream/live1'], ['/bin/stream/live1/at?v=a']]) out.push((await ask(p, q, h)).code); ok('Another site\u2019s page may ask for none of it', out.every((x) => x === 403) && runs('look').length === n, out); }

  bin.close(); srv.close(); await sleep(150); fs.rmSync(T, { recursive: true, force: true }); console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('**FAIL**  ' + (e && e.stack || e)); process.exit(1); });
