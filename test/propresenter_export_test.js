// "Download for ProPresenter": the Media bin turns a transparent WebM into a HAP Alpha .mov,
// the one kind of file (with ProRes 4444) that ProPresenter 7 plays with its transparency.
// The relay does it with ffmpeg (mediabin.js /bin/pp); the desktop app ships ffmpeg
// (tools/fetch-ffmpeg.js -> vendor/ffmpeg/<win|mac>/ -> the installer's resources).
//
// Pinned here:
//   A. the relay, over real HTTP, with a real ffmpeg: a transparent VP9 clip comes back as
//      HAP Alpha ("Hap5") with its see-through pixels still see-through and its colour
//      intact, padded to the 4-pixel blocks HAP needs with clear pixels; a clip without
//      alpha comes back as plain HAP ("Hap1"); progress runs 0 -> 100; asking again is
//      instant; the file is served with Range and a save-as name; MP4 / bad names / files
//      not in the bin / cross-site callers are refused; a damaged clip fails with a reason
//      and the next ask tries again; deleting the source deletes its .mov; only the last few
//      results are kept; with no ffmpeg, it says the desktop app has it;
//   B. the console: a WebM card's Download offers "as it is" and "for ProPresenter", the
//      second follows the conversion and saves "<name>.mov"; a picture's Download saves at
//      once; the same choice is in the card's menu and on the Christmas pack's videos; with
//      no ffmpeg the operator is told why;
//   C. shipping it: both installers carry ffmpeg as a resource (outside app.asar, where a
//      program can't run), every build fetches it first, main.js hands its path to the relay,
//      the downloads are pinned by SHA-256 with their licence and source noted, git ignores
//      them, and the fetch tool's zip reader reads stored and deflated entries and refuses a
//      damaged one.
//
// The ffmpeg used: LT_FFMPEG, else the app's own (vendor/ffmpeg/<win|mac>/ once
// tools/fetch-ffmpeg.js has run, as it has on CI), else one on PATH. With none that can,
// part A's conversions are skipped (said loudly) unless LT_REQUIRE_FFMPEG=1, which CI sets.
const fs = require('fs'), path = require('path'), os = require('os');
const crypto = require('crypto'), zlib = require('zlib');
const { spawnSync } = require('child_process');
const { JSDOM } = require('jsdom');
const relay = require('../relay.js');
const { PP_KEEP } = require('../mediabin.js');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8');

let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + extra)); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
// what a click started has come to rest: nothing saved, no menu opened or closed for a while (a slow computer needs longer than a fixed wait)
const calm = async (C) => { const say = () => C.log.saved.length + '|' + C.doc.querySelectorAll('.mb-menu').length + '|' + C.doc.body.childElementCount; for (let was = '', same = 0; same < 6;) { await sleep(25); const now = say(); same = now === was ? same + 1 : 0; was = now; } };
async function waitFor(fn, ms) { const t0 = Date.now(); while (Date.now() - t0 < (ms || 8000)) { try { if (await fn()) return true; } catch (e) {} await sleep(25); } return false; }
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const tmpDir = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));

/* ---------------------------------------------------------------- which ffmpeg */
function canConvert(bin) {
  const e = spawnSync(bin, ['-hide_banner', '-encoders'], { encoding: 'utf8', windowsHide: true });
  const d = spawnSync(bin, ['-hide_banner', '-decoders'], { encoding: 'utf8', windowsHide: true });
  return !e.error && /^\s*V\S*\s+hap\s/m.test(e.stdout || '') && /^\s*V\S*\s+libvpx-vp9\s/m.test(d.stdout || '') &&
    /^\s*V\S*\s+libvpx-vp9\s/m.test(e.stdout || '');     // and can make the test clip
}
function pickFfmpeg() {
  const plat = process.platform === 'win32' ? 'win' : process.platform === 'darwin' ? 'mac' : '';
  const cands = [process.env.LT_FFMPEG, plat && path.join(ROOT, 'vendor', 'ffmpeg', plat, plat === 'win' ? 'ffmpeg.exe' : 'ffmpeg'), 'ffmpeg'].filter(Boolean);
  for (const c of cands) if ((c === 'ffmpeg' || fs.existsSync(c)) && canConvert(c)) return c;
  return null;
}
const FF = pickFfmpeg();
const ff = (args) => spawnSync(FF, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y'].concat(args), { windowsHide: true, maxBuffer: 64e6 });

// A small clip, made with the same ffmpeg: half-see-through red (alpha) or plain blue.
function makeClip(dir, name, opt) {
  const out = path.join(dir, name);
  const src = opt.alpha ? 'color=c=red@0.5:s=' + opt.size + ':d=' + opt.dur + ':r=10,format=yuva420p'
                        : 'color=c=blue:s=' + opt.size + ':d=' + opt.dur + ':r=10,format=yuv420p';
  const r = ff(['-f', 'lavfi', '-i', src, '-c:v', 'libvpx-vp9', '-pix_fmt', opt.alpha ? 'yuva420p' : 'yuv420p', '-auto-alt-ref', '0', '-b:v', '200k', out]);
  if (r.status !== 0) throw new Error('could not make ' + name + ': ' + String(r.stderr));
  return fs.readFileSync(out);
}
// One decoded frame of a .mov, as RGBA bytes, plus what ffmpeg says it is.
function inspectMov(file) {
  const probe = spawnSync(FF, ['-hide_banner', '-i', file], { encoding: 'utf8', windowsHide: true }).stderr || '';
  const tag = /Video: hap[^\n]*?\((\w{4}) \//.exec(probe);
  const size = /Video: hap[^\n]*?, (\d+)x(\d+)/.exec(probe);
  const raw = ff(['-i', file, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1']).stdout;
  return { probe, tag: tag && tag[1], w: size ? +size[1] : 0, h: size ? +size[2] : 0, raw };
}
const px = (m, x, y) => { const i = (y * m.w + x) * 4; return [m.raw[i], m.raw[i + 1], m.raw[i + 2], m.raw[i + 3]]; };

/* ---------------------------------------------------------------- HTTP helpers */
function listen(srv) { return new Promise(r => srv.listen(0, '127.0.0.1', () => r('http://127.0.0.1:' + srv.address().port))); }
async function req(base, p, opt) {
  const r = await fetch(base + p, opt);
  const buf = Buffer.from(await r.arrayBuffer());
  let json = null; try { json = JSON.parse(buf.toString('utf8')); } catch (e) {}
  return { status: r.status, headers: r.headers, buf, json };
}
const post = (base, p, body, headers) => req(base, p, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, headers || {}), body: JSON.stringify(body) });
const upload = async (base, buf, ext) => (await req(base, '/bin/upload?ext=' + (ext || 'webm'), { method: 'POST', body: buf })).json;
async function convert(base, name, seen) {
  let r;
  for (let i = 0; i < 600; i++) {
    r = await post(base, '/bin/pp', { name });
    if (seen) seen.push(r.json && r.json.state + ':' + r.json.pct);
    if (!r.json || r.status !== 200 || r.json.state === 'ready' || r.json.state === 'failed') return r;
    await sleep(100);
  }
  return r;
}

/* ================================================================ A. the relay */
async function partA() {
  const mediaDir = tmpDir('lt-pp-');
  const srv = relay.createServer(path.join(ROOT, 'lt.html'), { mediaDir, ffmpeg: FF || false });
  const base = await listen(srv);
  const ppDir = path.join(mediaDir, 'propresenter');

  // ---- no ffmpeg at all: the bin still works, and the conversion says where to get it
  const srv0 = relay.createServer(path.join(ROOT, 'lt.html'), { mediaDir: tmpDir('lt-pp0-'), ffmpeg: false });
  const base0 = await listen(srv0);
  let r = await req(base0, '/bin/pp');
  ok('no ffmpeg: /bin/pp says it is not available, and that the desktop app has it', r.status === 200 && r.json.available === false && /desktop app/.test(r.json.why), JSON.stringify(r.json));
  const up0 = await upload(base0, Buffer.from('not really a video'), 'webm');
  r = await post(base0, '/bin/pp', { name: up0.name });
  ok('no ffmpeg: asking to convert answers 503 with the reason', r.status === 503 && /desktop app/.test(r.json.error), r.status + ' ' + JSON.stringify(r.json));
  r = await req(base0, '/bin');
  ok('no ffmpeg: the rest of the bin is unaffected', r.status === 200 && r.json.files.some(f => f.name === up0.name));
  srv0.close();
  // an ffmpeg that isn't there
  const srvX = relay.createServer(path.join(ROOT, 'lt.html'), { mediaDir: tmpDir('lt-ppx-'), ffmpeg: path.join(os.tmpdir(), 'no-such-dir-' + Date.now(), 'ffmpeg') });
  const baseX = await listen(srvX);
  r = await req(baseX, '/bin/pp');
  ok('a missing ffmpeg: not available, "didn\'t start"', r.json && r.json.available === false && /didn't start/.test(r.json.why), JSON.stringify(r.json));
  srvX.close();

  // ---- requests it refuses (these need no conversion)
  r = await post(base, '/bin/pp', { name: 'a'.repeat(64) + '.mp4' });
  ok('an MP4 is refused: ProPresenter plays it as it is', r.status === 400 && /MP4 as it is/.test(r.json.error), r.status + ' ' + JSON.stringify(r.json));
  r = await post(base, '/bin/pp', { name: '../../etc/passwd.webm' });
  ok('a name that is not a bin file is refused', r.status === 400, r.status);
  r = await post(base, '/bin/pp', { name: 'b'.repeat(64) + '.webm' }, { 'Sec-Fetch-Site': 'cross-site', Origin: 'https://evil.example' });
  ok('a cross-site page cannot start a conversion', r.status === 403, r.status);
  r = await req(base, '/bin/pp/' + 'b'.repeat(64) + '-hap1.mov', { headers: { 'Sec-Fetch-Site': 'cross-site' } });
  ok('a cross-site page cannot read a result', r.status === 403, r.status);

  if (!FF) {
    const must = process.env.LT_REQUIRE_FFMPEG === '1';
    ok('an ffmpeg with HAP + libvpx to test the conversion with' + (must ? '' : ' (SKIPPED: none here; CI runs it)'), !must,
       'set LT_FFMPEG, or run node tools/fetch-ffmpeg.js');
    srv.close(); return;
  }
  console.log('      (converting with ' + FF + ')');
  r = await req(base, '/bin/pp');
  ok('this ffmpeg can: /bin/pp says available', r.json && r.json.available === true, JSON.stringify(r.json));
  r = await post(base, '/bin/pp', { name: 'c'.repeat(64) + '.webm' });
  ok('a WebM that is not in the bin: 404', r.status === 404, r.status + ' ' + JSON.stringify(r.json));

  // ---- small copies of see-through videos, for the console's own monitors
  const work = tmpDir('lt-ppclip-');
  { const big = await upload(base, makeClip(work, 'big.webm', { alpha: true, size: '1600x900', dur: 1 })), solid = await upload(base, makeClip(work, 'solid.webm', { alpha: false, size: '1600x900', dur: 1 })), little = await upload(base, makeClip(work, 'little.webm', { alpha: true, size: '640x360', dur: 1 }));
    const names = [big.name, solid.name, little.name], ask = async () => (await post(base, '/bin/small', { names: names.concat(['../x.webm', 'e'.repeat(64) + '.webm']) })).json; let j = await ask(); ok('small copies: it says it is at it', j.ok && j.wait && !j.ready.length, JSON.stringify(j)); for (let i = 0; i < 300 && j.wait; i++) { await sleep(100); j = await ask(); }
    ok('...only the big see-through one gets one', !j.wait && JSON.stringify(j.ready) === JSON.stringify([big.name]), JSON.stringify(j)); r = await req(base, '/bin/small/' + big.name); const f = path.join(work, 'small.webm'); fs.writeFileSync(f, r.buf);
    const said = spawnSync(FF, ['-hide_banner', '-i', f], { encoding: 'utf8', windowsHide: true }).stderr || '', raw = ff(['-c:v', 'libvpx-vp9', '-i', f, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1']).stdout, at = (270 * 960 + 480) * 4;
    ok('...960 across, still see-through', r.status === 200 && r.headers.get('content-type') === 'video/webm' && /960x540/.test(said) && Math.abs(raw[at + 3] - 128) < 14 && raw[at] > 180, r.status + ' ' + said.split('\n').filter(l => /Video:/.test(l)).join() + ' ' + [...raw.subarray(at, at + 4)]);
    r = await post(base, '/bin/small', { names }, { 'Sec-Fetch-Site': 'cross-site', Origin: 'https://evil.example' }); ok('...not for another web page', r.status === 403 && (await req(base, '/bin/small/' + big.name, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status === 403);
    const host = (h) => new Promise((res) => { const q = require('http').request(base + '/bin/small/' + big.name, { headers: { Host: h, Origin: base } }, (x) => { x.resume(); res(x.statusCode); }); q.end(); }); ok('...a window with a name of its own may have it', await host('abcd1234.localhost:' + new URL(base).port) === 200);
    await req(base, '/bin/' + big.name, { method: 'DELETE' }); for (let i = 0; i < 40 && fs.existsSync(path.join(mediaDir, 'monitor', big.name)); i++) await sleep(25); ok('...it goes when the video is deleted', !fs.existsSync(path.join(mediaDir, 'monitor', big.name)));
    for (const x of [solid, little]) await req(base, '/bin/' + x.name, { method: 'DELETE' }); }

  // ---- a transparent clip, 66x50 (not a multiple of 4), 3 seconds
  const clip = makeClip(work, 'alpha.webm', { alpha: true, size: '66x50', dur: 3 });
  const up = await upload(base, clip, 'webm');
  ok('the test clip is in the bin', up && up.name === sha(clip) + '.webm', JSON.stringify(up));
  const seen = [];
  const t0 = Date.now();
  r = await convert(base, up.name, seen);
  const took = Date.now() - t0;
  ok('converted: ready, with the address of the .mov', r.status === 200 && r.json.state === 'ready' && r.json.url === '/bin/pp/' + sha(clip) + '-hap1.mov' && r.json.bytes > 0,
     r.status + ' ' + JSON.stringify(r.json));
  ok('progress: it said waiting/working before ready, and the percentage only went up',
     seen[0] && /^(waiting|working|ready):/.test(seen[0]) && seen.map(s => +s.split(':')[1]).every((v, i, a) => !i || v >= a[i - 1]), seen.join(' '));
  r = await req(base, '/bin/pp/' + sha(clip) + '-hap1.mov?dl=' + encodeURIComponent('Santa frame.mov'));
  ok('served: a QuickTime file, saved as "Santa frame.mov"', r.status === 200 && r.headers.get('content-type') === 'video/quicktime' &&
     /attachment; filename="Santa frame\.mov"/.test(r.headers.get('content-disposition') || ''), r.status + ' ' + r.headers.get('content-disposition'));
  const movFile = path.join(work, 'out.mov'); fs.writeFileSync(movFile, r.buf);
  const mv = inspectMov(movFile);
  ok('it is HAP Alpha ("Hap5"), the format ProPresenter keeps transparent', mv.tag === 'Hap5', mv.probe.split('\n').filter(l => /Video:/.test(l)).join(' | '));
  ok('padded to 4-pixel blocks: 66x50 became 68x52', mv.w === 68 && mv.h === 52, mv.w + 'x' + mv.h);
  const mid = mv.w ? px(mv, 30, 24) : [];
  ok('the colour survived: red stays red', mid[0] > 200 && mid[1] < 50 && mid[2] < 50, mid.join(','));
  ok('the transparency survived: half see-through stays half (alpha ~128)', Math.abs(mid[3] - 128) <= 12, mid.join(','));
  const pad = mv.w ? px(mv, 67, 51) : [];
  ok('the padding is clear, not black', pad[3] === 0, pad.join(','));
  r = await req(base, '/bin/pp/' + sha(clip) + '-hap1.mov', { headers: { Range: 'bytes=0-15' } });
  ok('Range works on the result', r.status === 206 && r.buf.length === 16 && /^bytes 0-15\//.test(r.headers.get('content-range') || ''), r.status);
  const t1 = Date.now();
  r = await post(base, '/bin/pp', { name: up.name });
  ok('asking again is instant: it is kept', r.json && r.json.state === 'ready' && Date.now() - t1 < Math.max(400, took / 2), (Date.now() - t1) + 'ms vs ' + took + 'ms');

  // ---- no alpha: plain HAP
  const blue = makeClip(work, 'blue.webm', { alpha: false, size: '64x48', dur: 1 });
  const upB = await upload(base, blue, 'webm');
  r = await convert(base, upB.name);
  const mvB = r.json && r.json.state === 'ready' ? (fs.writeFileSync(path.join(work, 'b.mov'), (await req(base, r.json.url)).buf), inspectMov(path.join(work, 'b.mov'))) : {};
  ok('a clip without alpha comes back as plain HAP ("Hap1"), smaller', mvB.tag === 'Hap1', JSON.stringify(r.json) + ' ' + mvB.tag);
  ok('...still blue', mvB.raw && (() => { const p = px(mvB, 10, 10); return p[2] > 200 && p[0] < 50 && p[3] === 255; })(), mvB.raw && px(mvB, 10, 10).join(','));

  // ---- a damaged clip: fails with a reason, once; the next ask tries again
  const junk = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), crypto.randomBytes(4000)]);
  const upJ = await upload(base, junk, 'webm');
  r = await convert(base, upJ.name);
  ok('a damaged clip: failed, with ffmpeg\'s reason', r.json && r.json.state === 'failed' && typeof r.json.error === 'string' && r.json.error.length > 3, JSON.stringify(r.json));
  r = await post(base, '/bin/pp', { name: upJ.name });
  ok('...and asking again starts again (it is not stuck as failed)', r.json && (r.json.state === 'waiting' || r.json.state === 'working'), JSON.stringify(r.json));
  await convert(base, upJ.name);
  ok('no half-written files are left behind', !fs.readdirSync(ppDir).some(n => /^\.tmp-/.test(n)), fs.readdirSync(ppDir).join(' '));

  // ---- only the newest PP_KEEP results are kept
  const made = [];
  for (let i = 0; i < PP_KEEP + 1; i++) {
    const c = makeClip(work, 'k' + i + '.webm', { alpha: true, size: '32x32', dur: 1 + i * 0.1 });
    const u2 = await upload(base, c, 'webm');
    await convert(base, u2.name); made.push(u2.name);
    await sleep(30);   // distinct modification times
  }
  const movs = fs.readdirSync(ppDir).filter(n => /\.mov$/.test(n));
  ok('only the newest ' + PP_KEEP + ' results stay on disk', movs.length === PP_KEEP && made.slice(1).every(n => movs.indexOf(n.replace('.webm', '-hap1.mov')) >= 0), movs.join(' '));
  r = await convert(base, made[0]);
  ok('one that was pushed out is simply made again', r.json && r.json.state === 'ready', JSON.stringify(r.json));

  // ---- deleting the source deletes what was made from it
  r = await req(base, '/bin/' + made[0], { method: 'DELETE' });
  ok('deleting a WebM from the bin deletes its ProPresenter copy too', r.status === 200 && !fs.existsSync(path.join(ppDir, made[0].replace('.webm', '-hap1.mov'))));

  srv.close();
  return { base };
}

/* ================================================================ B. the console */
function memStorage(seed) {
  const mem = {}; for (const k in (seed || {})) mem[k] = String(seed[k]);
  return { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; },
           clear: () => {}, key: i => Object.keys(mem)[i] || null, get length() { return Object.keys(mem).length; } };
}
const errors = [];
// A console whose http://localhost:7777/ is a real relay on another port.
function boot(realBase, seed) {
  const st = memStorage(seed), log = { alerts: [], saved: [], status: [] };
  const dom = new JSDOM(html, {
    url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.ltToday = '12-20';
      Object.defineProperty(w, 'localStorage', { configurable: true, get: () => st });
      w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0);
      w.confirm = () => true; w.alert = (m) => log.alerts.push(String(m)); w.open = () => null;
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.HTMLAnchorElement.prototype.click = function () { log.saved.push({ href: this.getAttribute('href'), download: this.getAttribute('download') }); };
      w.fetch = (u, o) => {
        const s = String(u);
        if (/^http:\/\/localhost:7777\//.test(s)) {
          const p = s.slice('http://localhost:7777'.length);
          if (/^\/(pp|status|events)/.test(p)) return Promise.resolve({ ok: false, status: 503, json: () => Promise.resolve({}), text: () => Promise.resolve('') });
          return fetch(realBase + p, o && { method: o.method, headers: o.headers, body: o.body }).then(r => r.arrayBuffer().then(b => {
            const buf = Buffer.from(b);
            return { ok: r.ok, status: r.status, headers: r.headers, json: () => Promise.resolve(JSON.parse(buf.toString('utf8'))), text: () => Promise.resolve(buf.toString('utf8')) };
          }));
        }
        return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}), text: () => Promise.resolve('') });
      };
      w.console.error = (...a) => errors.push(a.join(' ')); w.onerror = (m) => errors.push(String(m));
    }
  });
  return { dom, w: dom.window, doc: dom.window.document, log };
}
const btn = (doc, text, scope) => [...(scope || doc).querySelectorAll('button')].find(b => b.textContent === text);

async function partB() {
  const mediaDir = tmpDir('lt-ppB-');
  const srv = relay.createServer(path.join(ROOT, 'lt.html'), { mediaDir, ffmpeg: FF || false });
  const base = await listen(srv);
  // what's in this PC's bin: a transparent clip and a picture
  let clip = Buffer.from('placeholder webm ' + Date.now());
  if (FF) clip = makeClip(tmpDir('lt-ppB2-'), 'c.webm', { alpha: true, size: '64x36', dur: 1 });
  const vUp = await upload(base, clip, 'webm');
  const pUp = await upload(base, Buffer.from('\x89PNG picture ' + Date.now()), 'png');
  const seed = { 'pplt.bin.v1': JSON.stringify({ folders: [], items: [
    { id: 'v1', file: vUp.name, name: 'Santa frame', bytes: clip.length, w: 64, h: 36, dur: 1, alpha: true, added: 1 },
    { id: 'p1', file: pUp.name, name: 'Church logo', bytes: 20, w: 1920, h: 1080, added: 2 }] }) };
  const C = boot(base, seed);
  await sleep(300);
  C.w.ltBin.open(); await waitFor(() => C.doc.querySelectorAll('.mb-card').length >= 2, 20000); await sleep(150);
  const cards = [...C.doc.querySelectorAll('.mb-card')];
  const cardOf = (name) => cards.find(c => (c.querySelector('.mb-name') || {}).textContent === name);
  const vCard = cardOf('Santa frame'), pCard = cardOf('Church logo');
  ok('console: both bin items have cards', !!vCard && !!pCard, cards.map(c => c.textContent).join(' | '));

  // a picture: Download saves right away
  // (the first download asks the server what is on this computer before it saves: wait for the answer, however slow the computer)
  btn(C.doc, 'Download', pCard).click(); await waitFor(() => C.log.saved.length + C.log.alerts.length > 0, 20000); await calm(C);
  ok('a picture\'s Download saves it at once (no choice to make)', C.log.saved.length === 1 && C.log.saved[0].href === 'http://localhost:7777/bin/' + pUp.name + '?dl=Church%20logo.png' &&
     !C.doc.querySelector('.mb-menu'), JSON.stringify(C.log.saved));

  // a WebM: Download offers the two ways
  btn(C.doc, 'Download', vCard).click(); await calm(C);
  let menu = C.doc.querySelector('.mb-menu');
  const labels = menu ? [...menu.querySelectorAll('button')].map(b => b.textContent) : [];
  ok('a WebM\'s Download offers "as it is" and "for ProPresenter"', labels.join('|') === 'Download (.webm)|Download for ProPresenter (.mov)', labels.join('|'));
  ok('...and says what the ProPresenter copy is', menu && /HAP Alpha/.test(btn(C.doc, 'Download for ProPresenter (.mov)', menu).title));
  btn(C.doc, 'Download (.webm)', menu).click(); await waitFor(() => C.log.saved.length > 1 || C.log.alerts.length > 0, 20000); await calm(C);
  ok('"Download (.webm)" saves the WebM as it is', C.log.saved.length === 2 && C.log.saved[1].href === 'http://localhost:7777/bin/' + vUp.name + '?dl=Santa%20frame.webm', JSON.stringify(C.log.saved[1]));

  // the card's ⋯ menu has both too
  vCard.querySelector('button[title="More"]').click(); await calm(C);
  menu = C.doc.querySelector('.mb-menu');
  const more = menu ? [...menu.querySelectorAll('button')].map(b => b.textContent) : [];
  ok('the card\'s ⋯ menu has both downloads', more.indexOf('Download (.webm)') >= 0 && more.indexOf('Download for ProPresenter (.mov)') >= 0, more.join('|'));
  menu.remove();

  if (FF) {
    btn(C.doc, 'Download', vCard).click(); await calm(C);
    menu = C.doc.querySelector('.mb-menu');
    const statuses = [];
    const watch = setInterval(() => { const s = C.w.ltBin.status().cur; if (s) statuses.push(s); }, 5);
    btn(C.doc, 'Download for ProPresenter (.mov)', menu).click();
    const saved = await waitFor(() => C.log.saved.length === 3, 60000);
    clearInterval(watch);
    const want = 'http://localhost:7777/bin/pp/' + sha(clip) + '-hap1.mov?dl=Santa%20frame.mov';
    ok('"Download for ProPresenter" converts, then saves "Santa frame.mov"', saved && C.log.saved[2].href === want && C.log.saved[2].download === 'Santa frame.mov',
       JSON.stringify(C.log.saved[2]));
    ok('...telling the operator while it works', statuses.some(s => /Making “Santa frame” for ProPresenter/.test(s)), statuses.slice(0, 3).join(' / '));
    ok('...and the file it points at is HAP Alpha', (() => { const f = path.join(mediaDir, 'propresenter', sha(clip) + '-hap1.mov'); return fs.existsSync(f) && fs.readFileSync(f).indexOf('Hap5') > 0; })());
    await waitFor(() => !C.w.ltBin.status().cur, 20000);
    ok('...and clears its status line after', !C.w.ltBin.status().cur, C.w.ltBin.status().cur);
    ok('no alerts on the way', C.log.alerts.length === 0, C.log.alerts.join(' / '));
  }

  // the Christmas pack: its WebM videos get the choice, its pictures and MP4s don't
  C.w.ltBin.open({ view: 'pack:christmas' });
  await waitFor(() => C.doc.querySelectorAll('.mb-card').length >= 5 && C.doc.querySelector('.mb-win .pcat'), 30000);
  const kindOf = async (re) => { const b = [...C.doc.querySelectorAll('.mb-win .pcat button')].find(b => re.test(b.textContent)); if (b) b.click(); await calm(C); return [...C.doc.querySelectorAll('.mb-card')]; }, cats = [...C.doc.querySelectorAll('.mb-win .pcat button')].map(b => b.textContent);
  const slate = (await kindOf(/^Slates/)).find(c => /Welcome/.test(c.textContent) && /-video$/.test(c.dataset.k)), slateOk = !!slate && (() => { const b = btn(C.doc, 'Download', slate); return b && !/ProPresenter/.test(b.title); })();
  const snow = (await kindOf(/^Motion overlays/)).find(c => /Snowfall/.test(c.querySelector('.mb-name').textContent) && /-video$/.test(c.dataset.k));
  ok('pack view: the snowfall video and a slate video are there', !!snow && !!slate, cats);
  const before = C.log.saved.length;
  btn(C.doc, 'Download', snow).click(); await calm(C);
  menu = C.doc.querySelector('.mb-menu');
  ok('pack: a transparent WebM\'s Download offers the ProPresenter copy', !!menu && !!btn(C.doc, 'Download for ProPresenter (.mov)', menu));
  btn(C.doc, 'Download for ProPresenter (.mov)', menu).click();
  await waitFor(() => C.log.alerts.length > 0, 20000);
  ok('pack: without Cloud sync it says the sync code is needed (the pack files come from the cloud)',
     C.log.alerts.length === 1 && /sync code/.test(C.log.alerts[0]) && C.log.saved.length === before, C.log.alerts.join(' / '));
  C.log.alerts.length = 0;
  ok('pack: an MP4 slate\'s Download needs no choice', slateOk);
  snow.querySelector('button[title="More"]').click(); await calm(C);
  menu = C.doc.querySelector('.mb-menu');
  ok('pack: the ⋯ menu of a WebM has "Download for ProPresenter (.mov)" too', !!menu && !!btn(C.doc, 'Download for ProPresenter (.mov)', menu));
  if (menu) menu.remove();
  srv.close();

  // no ffmpeg (a browser on a PC without the desktop app): the operator is told why
  const srv0 = relay.createServer(path.join(ROOT, 'lt.html'), { mediaDir: tmpDir('lt-ppB0-'), ffmpeg: false });
  const base0 = await listen(srv0);
  const vUp0 = await upload(base0, clip, 'webm');
  const C0 = boot(base0, { 'pplt.bin.v1': JSON.stringify({ folders: [], items: [{ id: 'v1', file: vUp0.name, name: 'Santa frame', bytes: clip.length, added: 1 }] }) });
  await sleep(300);
  C0.w.ltBin.open(); await waitFor(() => C0.doc.querySelector('.mb-card'), 20000); await sleep(150);
  const c0 = C0.doc.querySelector('.mb-card');
  btn(C0.doc, 'Download', c0).click(); await calm(C0);
  btn(C0.doc, 'Download for ProPresenter (.mov)', C0.doc.querySelector('.mb-menu')).click();
  await waitFor(() => C0.log.alerts.length > 0, 20000);
  ok('no ffmpeg: the operator is told the desktop app does it, and nothing is saved',
     C0.log.alerts.length === 1 && /ProPresenter copy of “Santa frame”/.test(C0.log.alerts[0]) && /desktop app/.test(C0.log.alerts[0]) && C0.log.saved.length === 0,
     C0.log.alerts.join(' / '));
  srv0.close();
  ok('no page errors', errors.length === 0, errors.slice(0, 3).join(' / '));
}

/* ================================================================ C. shipping it */
function partC() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const er = (plat) => ((pkg.build[plat] || {}).extraResources || []);
  const carries = (plat) => er(plat).some(e => e.from === 'vendor/ffmpeg/' + plat && e.to === 'ffmpeg' && (e.filter || []).indexOf('!.pinned') >= 0);
  ok('the Windows installer carries vendor/ffmpeg/win as resources/ffmpeg', carries('win'), JSON.stringify(er('win')));
  ok('the Mac app carries vendor/ffmpeg/mac as Contents/Resources/ffmpeg', carries('mac'), JSON.stringify(er('mac')));
  ok('...and not inside app.asar, where a program cannot run', (pkg.build.win.files || []).indexOf('!vendor/ffmpeg/**') >= 0 &&
     !pkg.build.files.some(f => /^vendor/.test(f)) && !(pkg.build.asarUnpack || []).some(f => /ffmpeg/.test(f)));
  ok('every build fetches it first (dist, release, dist:mac), and makes the NDI part', pkg.scripts.predist === 'node tools/fetch-ffmpeg.js win && node tools/build-ndi.js' &&
     pkg.scripts.prerelease === pkg.scripts.predist && pkg.scripts['predist:mac'] === 'node tools/fetch-ffmpeg.js mac && node tools/build-ndi.js');
  const mainSrc = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  ok('main.js hands the relay resources/ffmpeg/ffmpeg[.exe]',
     /path\.join\(process\.resourcesPath, "ffmpeg", process\.platform === "win32" \? "ffmpeg\.exe" : "ffmpeg"\)/.test(mainSrc) && /ffmpeg: bundledFfmpeg\(\)/.test(mainSrc));
  const { BUILDS, unzip } = require('../tools/fetch-ffmpeg.js');
  const zips = [].concat(BUILDS.win.zips, BUILDS.mac.zips);
  ok('fetch-ffmpeg: every download is https and pinned by SHA-256', zips.length === 3 && zips.every(z => /^https:\/\//.test(z.url) && /^[0-9a-f]{64}$/.test(z.sha256)));
  ok('fetch-ffmpeg: Windows takes ffmpeg.exe with its licence; the Mac joins both chips into one',
     Object.values(BUILDS.win.zips[0].take).join() === 'ffmpeg.exe,LICENSE.txt,BUILD-README.txt' && BUILDS.mac.universal.join() === 'ffmpeg-arm64,ffmpeg-x86_64');
  ok('fetch-ffmpeg: each build says where its source is', [BUILDS.win, BUILDS.mac].every(b => b.source.join('\n').indexOf('https://ffmpeg.org/releases/ffmpeg-9.1.tar.xz') >= 0));
  ok('the GPL v3 text that goes with the Mac build is in the repository',
     /^\s*GNU GENERAL PUBLIC LICENSE\s+Version 3, 29 June 2007/.test(fs.readFileSync(path.join(ROOT, 'tools', 'ffmpeg-GPLv3.txt'), 'utf8')));
  const ign = spawnSync('git', ['check-ignore', '-q', 'vendor/ffmpeg/win/ffmpeg.exe'], { cwd: ROOT });
  ok('git ignores vendor/ffmpeg/ (fetched at build time, never committed)', ign.status === 0 || ign.error, ign.status);
  const plat = process.platform === 'win32' ? 'win' : process.platform === 'darwin' ? 'mac' : '';
  const vdir = plat && path.join(ROOT, 'vendor', 'ffmpeg', plat);
  if (vdir && fs.existsSync(vdir)) {
    ok('the fetched ffmpeg has its LICENSE.txt and SOURCE.txt beside it', ['LICENSE.txt', 'SOURCE.txt'].every(f => fs.existsSync(path.join(vdir, f))) &&
       /GNU General Public License version 3/.test(fs.readFileSync(path.join(vdir, 'SOURCE.txt'), 'utf8')));
  }
  // the zip reader, on a zip made here: one stored entry, one deflated
  const entry = (name, data, method) => {
    const body = method ? zlib.deflateRawSync(data) : data, nb = Buffer.from(name);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(method, 8); h.writeUInt32LE(zlib.crc32(data) >>> 0, 14);
    h.writeUInt32LE(body.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(nb.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(method, 10); c.writeUInt32LE(zlib.crc32(data) >>> 0, 16);
    c.writeUInt32LE(body.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(nb.length, 28);
    return { local: Buffer.concat([h, nb, body]), central: c, nb };
  };
  const mk = (list) => {
    let off = 0; const locals = [], cents = [];
    for (const e of list) { e.central.writeUInt32LE(off, 42); locals.push(e.local); cents.push(Buffer.concat([e.central, e.nb])); off += e.local.length; }
    const cd = Buffer.concat(cents), end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(list.length, 8); end.writeUInt16LE(list.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
    return Buffer.concat(locals.concat([cd, end]));
  };
  const big = Buffer.from('ffmpeg '.repeat(5000)), small = Buffer.from('GPL v3');
  const z = mk([entry('build/bin/ffmpeg.exe', big, 8), entry('build/LICENSE', small, 0)]);
  const got = unzip(z, { 'build/bin/ffmpeg.exe': 1, 'build/LICENSE': 1 });
  ok('fetch-ffmpeg reads a zip: a deflated and a stored entry, byte for byte', got['build/bin/ffmpeg.exe'].equals(big) && got['build/LICENSE'].equals(small));
  const bad = Buffer.from(z); bad[30 + 20 + 8] ^= 0xff;             // inside the deflated data (after the header and name)
  let threw = ''; try { unzip(bad, { 'build/bin/ffmpeg.exe': 1 }); } catch (e) { threw = e.message; }
  ok('...refuses a damaged entry', /damaged|invalid|incorrect|unexpected/i.test(threw), threw);
  threw = ''; try { unzip(z, { 'build/bin/nothere.exe': 1 }); } catch (e) { threw = e.message; }
  ok('...and says when a file it needs is missing', /has no build\/bin\/nothere\.exe/.test(threw), threw);
}

(async () => {
  console.log('-- ffmpeg: ' + (FF || 'none that can convert here'));
  console.log('-- A. the relay');
  await partA();
  console.log('-- B. the console');
  await partB();
  console.log('-- C. shipping it');
  partC();
  console.log('\nRESULT: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
