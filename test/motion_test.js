// Motion graphics: videos run by a player, not by slides.
//
// Brandon imported a 30-second snow loop and it never came on. Two reasons, both pinned here:
//   1. A layer made from a bin video was an ordinary "auto" layer, so ProPresenter's Clear
//      All held it off air whenever nothing was live (before the service, between songs)
//      while the interactive Preview showed it. A video loop is now on air through clears,
//      and a layer started with Play is on air until Stop, whatever ProPresenter does.
//   2. Church motion loops are usually ProRes, HAP or HEVC .mov files, which OBS's browser
//      source can't decode: the layer is up and shows nothing. The console says so on the
//      layer and the relay makes a copy that plays (H.264 MP4, or VP9 WebM with its alpha).
//
// And what he asked for: Play / Pause, Stop, a bar with the clip's length, where it is and
// what's left (click it to jump), and what happens at the end - loop, hold the last frame,
// fade out, fade to black, cut off.
//
//   A. the relay's /bin/web over real HTTP with a real ffmpeg (skipped without one unless
//      LT_REQUIRE_FFMPEG=1, as CI sets): a transparent ProRes 4444 comes back VP9 WebM with
//      its see-through pixels still see-through, an opaque one as H.264 MP4; it lands in the
//      bin; asking again (even after a restart) is instant; refusals; a damaged file fails
//      and the next ask tries again; no ffmpeg says the desktop app has it.
//   B. the OBS output page: the loop through a clear, Play's clock (every page works out the
//      same place), Pause, looping, every end action, back to loop, Stop, and a clip without
//      Play; and "24:00" counting down to midnight tonight.
//   C. the console: the player on the layer card, in the bottom bar and in the inspector;
//      Play / Pause / seek / At the end / Stop change PREVIEW only, like every edit, and Take
//      sends them (Pause then Play carries on, Stop then Play starts over); a tile switches
//      a layer off in Preview and stops its player there, and Take sends it; a clip that can't play
//      says so and is swapped for the copy; Motion background / overlay; the bin's defaults.
const fs = require('fs'), path = require('path'), os = require('os');
const http = require('http');
const { spawnSync } = require('child_process');
const { JSDOM } = require('jsdom');
const relay = require('../relay.js');
const { painted } = require('./_onair');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8');

let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + extra)); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function until(fn, ms) { const t = Date.now(); while (Date.now() - t < (ms || 3000)) { try { if (await fn()) return true; } catch (e) {} await sleep(25); } return false; }
const near = (a, b, tol) => Math.abs(Number(a) - Number(b)) <= (tol == null ? 0.5 : tol);

/* ---------------------------------------------------------------- which ffmpeg */
function canWeb(bin) {
  const e = spawnSync(bin, ['-hide_banner', '-encoders'], { encoding: 'utf8', windowsHide: true });
  return !e.error && /^\s*V\S*\s+libvpx-vp9\s/m.test(e.stdout || '') && /^\s*V\S*\s+prores_ks\s/m.test(e.stdout || '');
}
function pickFfmpeg() {
  const plat = process.platform === 'win32' ? 'win' : process.platform === 'darwin' ? 'mac' : '';
  const cands = [process.env.LT_FFMPEG, plat && path.join(ROOT, 'vendor', 'ffmpeg', plat, plat === 'win' ? 'ffmpeg.exe' : 'ffmpeg'), 'ffmpeg'].filter(Boolean);
  for (const c of cands) if ((c === 'ffmpeg' || fs.existsSync(c)) && canWeb(c)) return c;
  return null;
}
const FF = pickFfmpeg();
const ff = (args) => spawnSync(FF, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y'].concat(args), { windowsHide: true, maxBuffer: 64e6 });

function req(port, method, p, body, headers) {
  return new Promise((res, rej) => {
    const r = http.request({ host: '127.0.0.1', port, path: p, method, headers: Object.assign({ Host: 'localhost:' + port }, headers || {}) }, (x) => {
      const bufs = []; x.on('data', d => bufs.push(d));
      x.on('end', () => { const b = Buffer.concat(bufs); let j = null; try { j = JSON.parse(b.toString('utf8')); } catch (e) {}
        res({ status: x.statusCode, body: b, json: j }); });
    });
    r.on('error', rej);
    if (body != null) r.write(Buffer.isBuffer(body) ? body : JSON.stringify(body));
    r.end();
  });
}
const listen = (srv) => new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv.address().port)));
const stop = (srv) => new Promise(r => { try { srv.closeAllConnections && srv.closeAllConnections(); } catch (e) {} srv.close(() => r()); });

// A video's first stream and its alpha (rgba of one pixel), through the same ffmpeg.
function probe(file) {
  const r = spawnSync(FF, ['-hide_banner', '-nostdin', '-i', file], { encoding: 'utf8', windowsHide: true });
  return { line: (/Stream #\d+:\d+[^\n]*?: Video: [^\n]*/.exec(r.stderr) || [''])[0], all: r.stderr };
}
function pixel(file, vp9, x, y, w) {
  const args = ['-hide_banner', '-loglevel', 'error', '-nostdin'].concat(vp9 ? ['-c:v', 'libvpx-vp9'] : [])
    .concat(['-i', file, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1']);
  const r = spawnSync(FF, args, { windowsHide: true, maxBuffer: 64e6 });
  const o = (y * w + x) * 4; const b = r.stdout || Buffer.alloc(0);
  return b.length > o + 3 ? [b[o], b[o + 1], b[o + 2], b[o + 3]] : null;
}

/* ===================================================== A. the relay: a copy that plays */
async function partA() {
  if (!FF) {
    if (process.env.LT_REQUIRE_FFMPEG === '1') { ok('an ffmpeg that can make a playable copy is here (LT_REQUIRE_FFMPEG=1)', false, 'none found'); return; }
    console.log('SKIP  A: no ffmpeg with libvpx-vp9 + prores_ks here (set LT_FFMPEG); the conversions are not checked');
  } else {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-motion-'));
    const media = path.join(work, 'bin');
    // ProRes 4444 with alpha: clear everywhere but a white square; and an opaque ProRes 422
    const aMov = path.join(work, 'snow.mov'), oMov = path.join(work, 'bg.mov');
    ff(['-f', 'lavfi', '-i', 'color=c=black@0.0:s=320x180:d=2:r=25,format=rgba[b];color=c=white:s=60x60:d=2:r=25,format=rgba[s];[b][s]overlay=100:60:format=auto',
        '-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le', aMov]);
    ff(['-f', 'lavfi', '-i', 'testsrc2=s=322x180:d=2:r=25', '-c:v', 'prores_ks', '-profile:v', '2', oMov]);   // odd width on purpose
    ok('made a transparent ProRes 4444 and an opaque ProRes test clip', fs.existsSync(aMov) && fs.existsSync(oMov) && /yuva/.test(probe(aMov).line));

    let srv = relay.createServer(path.join(ROOT, 'lt.html'), { mediaDir: media, ffmpeg: FF });
    let port = await listen(srv);
    const cap = await req(port, 'GET', '/bin/web');
    ok('GET /bin/web: this PC can make a copy that plays', cap.status === 200 && cap.json && cap.json.available === true, JSON.stringify(cap.json));

    const up = async (f, ext) => (await req(port, 'POST', '/bin/upload?ext=' + ext, fs.readFileSync(f))).json;
    const a = await up(aMov, 'mov'), o = await up(oMov, 'mov');
    ok('both clips are in the bin', a && a.ok && o && o.ok);

    const follow = async (name, seen) => {
      let r; const t0 = Date.now();
      do { r = (await req(port, 'POST', '/bin/web', { name })).json || {}; if (seen) seen.add(r.state);
           if (r.state !== 'ready' && r.state !== 'failed') await sleep(150); }
      while (r.state !== 'ready' && r.state !== 'failed' && Date.now() - t0 < 60000);
      return r;
    };
    const seen = new Set();
    const ra = await follow(a.name, seen);
    ok('the transparent clip converts', ra.state === 'ready' && /^[0-9a-f]{64}\.webm$/.test(ra.name || ''), JSON.stringify(ra));
    ok('...to WebM, saying it kept its transparency, and its size', ra.alpha === true && ra.pct === 100 && ra.bytes > 0 && ra.w === 320 && ra.h === 180);
    ok('...and the answer went through working on the way', seen.has('working') || seen.has('waiting'), [...seen].join(','));
    const aFile = path.join(media, ra.name || 'x');
    const pa = probe(aFile);
    ok('...VP9 with an alpha channel, the kind OBS plays transparent', /Video: vp9/.test(pa.line) && /alpha_mode\s*:\s*1/.test(pa.all), pa.line);
    const clear = pixel(aFile, true, 10, 10, 320), solid = pixel(aFile, true, 130, 90, 320);
    ok('...its clear pixels are still clear and its square still solid white', clear && solid && clear[3] < 10 && solid[3] > 245 && solid[0] > 230,
      JSON.stringify([clear, solid]));
    const ro = await follow(o.name);
    const wantMp4 = /^\s*V\S*\s+libx264\s/m.test(spawnSync(FF, ['-hide_banner', '-encoders'], { encoding: 'utf8' }).stdout || '');
    ok('the opaque clip converts to ' + (wantMp4 ? 'H.264 MP4' : 'VP9 WebM (this ffmpeg has no x264)'), ro.state === 'ready' && ro.alpha === false &&
       new RegExp('\\.' + (wantMp4 ? 'mp4' : 'webm') + '$').test(ro.name || ''), JSON.stringify(ro));
    const po = probe(path.join(media, ro.name || 'x'));
    ok('...even-sized (an odd width is one encoders refuse), in a pixel format browsers play', /, 322x180|, 320x180/.test(po.line) &&
       /yuv420p/.test(po.line) && /Video: (h264|vp9)/.test(po.line), po.line);
    const served = await req(port, 'GET', '/bin/' + ro.name);
    ok('the copy is served from the bin like any upload', served.status === 200 && served.body.length === ro.bytes);
    const listed = (await req(port, 'GET', '/bin')).json;
    ok('...and listed in it', listed && listed.files.some(f => f.name === ra.name) && listed.files.some(f => f.name === ro.name));
    const t0 = Date.now(), again = (await req(port, 'POST', '/bin/web', { name: a.name })).json;
    ok('asking again is instant, the same copy', again.state === 'ready' && again.name === ra.name && Date.now() - t0 < 1000);
    await stop(srv);
    srv = relay.createServer(path.join(ROOT, 'lt.html'), { mediaDir: media, ffmpeg: FF }); port = await listen(srv);
    const after = (await req(port, 'POST', '/bin/web', { name: o.name })).json;
    ok('...even after the app restarts (web-copies.json)', after.state === 'ready' && after.name === ro.name, JSON.stringify(after));

    // refusals
    const png = await up(path.join(ROOT, 'build', 'icon.png'), 'png');
    const rPng = await req(port, 'POST', '/bin/web', { name: png.name });
    ok('a picture is refused', rPng.status === 400);
    const r404 = await req(port, 'POST', '/bin/web', { name: 'f'.repeat(64) + '.mov' });
    ok('a video that isn\'t in the bin is refused', r404.status === 404);
    const rBad = await req(port, 'POST', '/bin/web', { name: '../../etc/passwd' });
    ok('a bad name is refused', rBad.status === 400);
    const rX = await req(port, 'POST', '/bin/web', { name: a.name }, { Origin: 'http://evil.example', 'Sec-Fetch-Site': 'cross-site' });
    ok('a cross-site caller is refused', rX.status === 403);
    // a damaged file fails with a reason, and the next ask tries again
    const junk = await req(port, 'POST', '/bin/upload?ext=mov', Buffer.from('this is not a quicktime movie at all'.repeat(40)));
    const rj = await follow(junk.json.name);
    ok('a damaged video fails with a reason', rj.state === 'failed' && typeof rj.error === 'string' && rj.error.length > 0, JSON.stringify(rj));
    const rj2 = (await req(port, 'POST', '/bin/web', { name: junk.json.name })).json;
    ok('...and the next ask tries again', rj2.state === 'waiting' || rj2.state === 'working' || rj2.state === 'failed');
    await follow(junk.json.name);
    await stop(srv);
    fs.rmSync(work, { recursive: true, force: true });
  }
  // no ffmpeg at all
  const media2 = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-motion-none-'));
  const srv2 = relay.createServer(path.join(ROOT, 'lt.html'), { mediaDir: media2, ffmpeg: false });
  const port2 = await listen(srv2);
  const c2 = (await req(port2, 'GET', '/bin/web')).json;
  ok('with no ffmpeg, it says the desktop app has it', c2 && c2.available === false && /desktop app/.test(c2.why || ''), JSON.stringify(c2));
  const up2 = (await req(port2, 'POST', '/bin/upload?ext=mp4', Buffer.from('x'.repeat(100)))).json;
  const p2 = await req(port2, 'POST', '/bin/web', { name: up2.name });
  ok('...and a conversion asked for is a 503 with that reason', p2.status === 503 && /desktop app/.test((p2.json || {}).error || ''));
  await stop(srv2);
  fs.rmSync(media2, { recursive: true, force: true });
}

/* ================================================ a <video> jsdom can pretend to play */
function fakeVideo(w) {
  const V = w.HTMLMediaElement.prototype;
  w.__clips = {};                       // src -> {dur, bad}
  const st = (el) => el.__st || (el.__st = { t: 0, paused: true, seeks: 0 });
  const clip = (el) => w.__clips[el.getAttribute('src')] || null;
  const def = (k, g, s) => Object.defineProperty(V, k, { configurable: true, get: g, set: s });
  def('duration', function () { const c = clip(this); return c && this.__meta ? c.dur : NaN; });
  def('currentTime', function () { return st(this).t; }, function (v) { st(this).t = Number(v); st(this).seeks++; });
  def('paused', function () { return st(this).paused; });
  def('ended', function () { return false; });
  def('readyState', function () { return this.__meta ? 4 : 0; });
  // videoWidth lives on HTMLVideoElement in jsdom: defined on HTMLMediaElement it is shadowed
  Object.defineProperty(w.HTMLVideoElement.prototype, 'videoWidth', { configurable: true,
    get() { const c = clip(this); return this.__meta && c && !c.bad ? 1920 : 0; } });
  def('error', function () { const c = clip(this); return c && c.bad === 'error' ? { code: 4 } : null; });
  def('loop', function () { return this.hasAttribute('loop'); }, function (v) { if (v) this.setAttribute('loop', ''); else this.removeAttribute('loop'); });
  def('muted', function () { return true; }, function () {});
  V.play = function () { st(this).paused = false; return Promise.resolve(); };
  V.pause = function () { st(this).paused = true; };
  V.load = function () {};
}
const meta = (W, v) => { if (v && !v.__meta) { v.__meta = true; v.dispatchEvent(new W.Event('loadedmetadata')); } };

const SRC = '/bin/' + 'a'.repeat(64) + '.mp4';         // the 30-second snow loop
const BAD = '/bin/' + 'b'.repeat(64) + '.mov';         // a ProRes .mov this browser can't play
const COPY = 'c'.repeat(64) + '.webm';                 // the copy the relay makes of it
const FG = 'd'.repeat(64) + '.webm', BGV = 'e'.repeat(64) + '.mp4', SNOWMOV = 'f'.repeat(64) + '.mov';

/* ===================================================== B. the OBS output page */
async function partB() {
  let sse = null, layers = null;
  const errors = [];
  const ALL_OFF = { slide: false, media: false, props: false, messages: false, announcements: false, audio: false, video_input: false };
  const dom = new JSDOM(html, {
    url: 'http://localhost:7777/output', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      fakeVideo(w);
      w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { sse = this; setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0);
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.fetch = (u) => {
        const s = String(u);
        const J = (o) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(o), text: () => Promise.resolve(JSON.stringify(o)) });
        if (/active/.test(s)) return J({ presentation: { id: { uuid: 'x', name: 'Deck', index: 0 } } });
        if (/layers/.test(s)) return J(layers || ALL_OFF);
        if (/slide/.test(s)) return J({ current: { text: '' } });
        return J({});
      };
      w.console.error = (...a) => errors.push(a.join(' ')); w.onerror = (m) => errors.push(String(m));
    }
  });
  const W = dom.window, D = W.document;
  W.__clips[SRC] = { dur: 30 };
  await sleep(150);
  ok('B: the output page booted', D.body.classList.contains('output'));

  let take = 500;
  const cfgWith = (extra, bump) => {
    const cfg = W.defaultConfig();
    const e = W.createElement('media');
    Object.assign(e, { id: 'snow', name: 'Snow loop', layout: { x: 0, y: 0, w: 1920, h: 1080 } });
    e.box.mediaSrc = SRC; e.box.mediaType = 'video';
    e.anim = Object.assign({}, e.anim, { durIn: 0, durOut: 0 });
    Object.assign(e, extra || {});
    cfg.elements = [e];
    cfg.conn = Object.assign({}, cfg.conn, { host: '127.0.0.1', port: 1025, pollMs: 80 });
    if (bump) cfg._take = ++take; else cfg._take = take;
    return cfg;
  };
  const push = (cfg) => sse && sse.onmessage && sse.onmessage({ data: JSON.stringify({ type: 'program', cfg }) });
  const vid = () => D.querySelector('#out-scaler video');
  const root = () => vid() && vid().closest('.lt-el');
  const onAir = () => !!root() && painted(root(), W, D) && root().style.opacity === '1';
  const mfx = () => root() && root().querySelector('.lt-mfx');
  const mediaBox = () => root() && root().querySelector('.lt-media');
  const pb = (end, fade) => ({ end, fade: fade == null ? 800 : fade });

  // the bug: ProPresenter cleared (nothing live), an ordinary layer made from the loop
  push(cfgWith({ clr: 'both' }, true)); await sleep(450);
  ok('ProPresenter shows nothing live (Clear All)', true);
  meta(W, vid());
  ok('the reported bug: an ordinary layer holding the loop stays off air while ProPresenter is cleared', !!vid() && !onAir());
  push(cfgWith({})); await sleep(150);
  ok('one over the whole screen with nothing chosen for it stays up until Clear All (1.85: frames and snow)', onAir());
  push(cfgWith({ clearImmune: true })); await sleep(150);
  ok('a loop that stays up through clears (what a bin video now gets) is on air', onAir());
  ok('...playing, looping', vid().paused === false && vid().loop === true);

  // Play: on air until Stop, whatever ProPresenter does; every page works out the same place
  const now = () => Date.now();
  push(cfgWith({ clr: 'both', _play: { state: 'play', at: now() - 5000 }, playback: pb('loop') })); await sleep(150);
  ok('Play puts it on air with ProPresenter cleared, on an ordinary layer', onAir());
  ok('...at the place the player\'s clock says (5 s in)', near(vid().currentTime, 5, 0.6) && vid().paused === false, vid().currentTime);
  push(cfgWith({ _play: { state: 'pause', pos: 12.5 }, playback: pb('loop') })); await sleep(150);
  ok('Pause holds the frame the console paused on', onAir() && vid().paused === true && near(vid().currentTime, 12.5, 0.05), vid().currentTime);
  push(cfgWith({ _play: { state: 'play', at: now() - 65000 }, playback: pb('loop') })); await sleep(150);
  ok('a loop that has gone round twice is 5 s into its third pass', near(vid().currentTime, 5, 0.6) && vid().loop === true, vid().currentTime);

  // the end actions
  push(cfgWith({ _play: { state: 'play', at: now() - 30500 }, playback: pb('black') })); await sleep(150);
  ok('Fade to black: at its end the video fades to black', mfx().style.opacity === '1' && /opacity 800ms/.test(mfx().style.transition) &&
     vid().paused === true && vid().loop === false, mfx().style.opacity + ' ' + mfx().style.transition);
  ok('...and the layer stays up, black', onAir());
  // a page that comes to it long after the end (OBS reopened) goes straight to black
  push(cfgWith({ _play: { state: 'play', at: now() - 1000 }, playback: pb('loop') })); await sleep(120);
  push(cfgWith({ _play: { state: 'play', at: now() - 300000 }, playback: pb('black') })); await sleep(150);
  ok('...a page that opens long after the end is black at once, no fade', mfx() && mfx().style.opacity === '1' && mfx().style.transition === 'none',
    mfx() && mfx().style.transition);
  push(cfgWith({ _play: { state: 'play', at: now() - 31000 }, playback: pb('hold') })); await sleep(150);
  ok('Hold the last frame: stopped on it, picture still up', vid().paused === true && near(vid().currentTime, 29.96, 0.1) &&
     mfx().style.opacity === '0' && mediaBox().style.opacity === '1', vid().currentTime + ' ' + mfx().style.opacity);
  push(cfgWith({ _play: { state: 'play', at: now() - 30400 }, playback: pb('fadeout', 1500) })); await sleep(150);
  ok('Fade out: the video fades away over its fade length', mediaBox().style.opacity === '0' && /opacity 1500ms/.test(mediaBox().style.transition),
    mediaBox().style.transition);
  push(cfgWith({ _play: { state: 'play', at: now() - 30400 }, playback: pb('cut') })); await sleep(150);
  ok('Cut off: gone at its last frame', mediaBox().style.opacity === '0' && mediaBox().style.transition === 'none');
  push(cfgWith({ _play: { state: 'play', at: now() - 2000 }, playback: pb('loop') })); await sleep(150);
  ok('Play again (back to Loop): the picture is back and running from the top', mediaBox().style.opacity === '1' && mfx().style.opacity === '0' &&
     vid().paused === false && near(vid().currentTime, 2, 0.6) && vid().loop === true, vid().currentTime);

  // Stop
  push(cfgWith({ visible: false, playback: pb('loop') })); await sleep(150);
  ok('Stop: off air, the decoder paused', !onAir() && vid().paused === true);

  // a clip without Play, that doesn't loop: starts from the top each time it comes up, holds at its end
  push(cfgWith({ clearImmune: true, playback: pb('hold') })); await sleep(150);
  ok('without Play, a clip set to Hold plays once from the top when it comes up', onAir() && vid().paused === false && vid().loop === false && near(vid().currentTime, 0, 0.01));
  vid().currentTime = 29.97; vid().dispatchEvent(new W.Event('ended')); await sleep(20);
  ok('...and stops on its last frame', vid().paused === true && mfx().style.opacity === '0');
  push(cfgWith({ clearImmune: true, visible: false, playback: pb('hold') })); await sleep(120);
  push(cfgWith({ clearImmune: true, playback: pb('hold') })); await sleep(150);
  ok('...the next time it comes up it plays from the top again', onAir() && vid().paused === false && near(vid().currentTime, 0, 0.01));

  // the watch-night countdown
  const nye = new Date(2026, 11, 31, 23, 55, 0);
  ok('"24:00" counts down to midnight tonight (5 minutes at 11:55 PM)', W.secsUntilClock('24:00', nye) === 300, W.secsUntilClock('24:00', nye));
  ok('...and an ordinary time is unchanged', W.secsUntilClock('23:59', nye) === 240 && W.secsUntilClock('25:00', nye) === null && W.secsUntilClock('24:01', nye) === null);
  { const at = (h, m, s, ms) => new Date(2026, 11, 31, h, m, s || 0, ms || 0), S = (t, d) => W.secsUntilClock(t, d);      // 1.124.0: as it is often typed
    ok('a time typed with AM or PM counts too', S('9:30 PM', at(21, 0)) === 1800 && S('9:30pm', at(21, 0)) === 1800 && S('9 PM', at(20, 0)) === 3600 && S(' 10:15 a.m. ', at(10, 0)) === 900 && S('12:30 PM', at(12, 0)) === 1800, [S('9:30 PM', at(21, 0)), S('9 PM', at(20, 0))].join());
    ok('...and 12:00 AM is tonight\u2019s midnight, all day long', S('12:00 AM', at(23, 55)) === 300 && S('12:00 am', at(14, 0)) === 36000 && S('12:30 AM', at(23, 0)) === 5400, [S('12:00 AM', at(14, 0)), S('12:30 AM', at(23, 0))].join());
    ok('...what is no time is still none', ['13:00 PM', '0:30 AM', '24:01', '99:99', '9', '', 'PM'].every(t => S(t, at(9, 0)) === null));
    ok('each second lasts to its end: zero comes at midnight, not before', S('24:00', at(23, 59, 59, 700)) === 1 && S('24:00', new Date(2027, 0, 1, 0, 0, 0)) === 0); }
  // 1.124.0: a service that goes on past midnight
  const at = (d, h, m, s) => new Date(2026, 11, d, h, m, s || 0), S = W.secsUntilClock;
  ok('...at midnight it is at zero, and stays there: no 24:00:00', S('24:00', at(31, 23, 59, 59)) === 1 && S('24:00', at(32, 0, 0)) === 0 && S('24:00', at(32, 0, 0, 5)) === -5 && S('24:00', at(32, 3, 0)) === -10800, [S('24:00', at(32, 0, 0)), S('24:00', at(32, 0, 0, 5))].join());
  ok('...so is one to 11:45 PM', S('23:45', at(32, 0, 0)) === -900, S('23:45', at(32, 0, 0))); ok('Midnight typed as 0:00, and 12:30 AM, count the evening before', S('0:00', at(31, 23, 0)) === 3600 && S('00:30', at(31, 23, 0)) === 5400 && S('00:30', at(32, 0, 10)) === 1200, [S('0:00', at(31, 23, 0)), S('00:30', at(31, 23, 0))].join());
  ok('...in the daytime a time is today\'s, as before', S('24:00', at(32, 8, 0)) === 57600 && S('11:00', at(32, 0, 0)) === 39600 && S('11:00', at(32, 14, 0)) === -10800 && S('19:00', at(32, 8, 0)) === 39600 && S('11:00', at(31, 23, 59)) === -46740);
  ok('B: no errors on the output page', errors.length === 0, errors.join(' | ').slice(0, 300));
  W.close();
}

/* ===================================================== C. the console */
async function partC() {
  // the configs, made by the engine itself
  const mk = new JSDOM(html, { url: 'http://localhost:7777/output', runScripts: 'dangerously', beforeParse(w) {
    w.ResizeObserver = class { observe() {} }; w.EventSource = class { close() {} }; w.fetch = () => new Promise(() => {}); } });
  const MW = mk.window;
  const cfg = MW.defaultConfig();
  const snow = MW.createElement('media');
  Object.assign(snow, { id: 'snow', name: 'Snow loop', layout: { x: 0, y: 0, w: 1920, h: 1080 }, visible: false });
  snow.box.mediaSrc = SRC; snow.box.mediaType = 'video';
  const bad = MW.createElement('media');
  Object.assign(bad, { id: 'prores', name: 'Candles', clearImmune: true });   // the size a layer gets when the browser can't read the video's
  bad.box.mediaSrc = BAD; bad.box.mediaType = 'video';
  const sc = cfg.elements.find(e => e.type === 'scripture');
  cfg.elements = [snow, bad].concat(sc ? [sc] : []);
  const seedCfg = JSON.stringify(cfg);
  MW.close();
  const binSeed = JSON.stringify({ folders: [], items: [
    { id: 'i1', file: 'b'.repeat(64) + '.mov', name: 'Candles', kind: 'video', bytes: 900, w: 1920, h: 1080, dur: 20, alpha: false, folder: '', fav: false, added: 1, thumb: '' },
    { id: 'i2', file: FG, name: 'Confetti', kind: 'video', bytes: 500, w: 1920, h: 1080, dur: 10, alpha: true, folder: '', fav: false, added: 2, thumb: '' },
    { id: 'i3', file: BGV, name: 'Gold bokeh', kind: 'video', bytes: 700, w: 1920, h: 1080, dur: 15, alpha: false, folder: '', fav: false, added: 3, thumb: '' },
    { id: 'i4', file: SNOWMOV, name: 'Snowfall', kind: 'video', bytes: 800, w: 0, h: 0, dur: 0, alpha: false, folder: '', fav: false, added: 4, thumb: '' }] });

  const errors = [], posts = [];
  let webCalls = 0;
  const dom = new JSDOM(html.replace('  let presets=loadPresets();', (m) => '  window.__ev=(c)=>eval(c);\n' + m), {
    url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      fakeVideo(w);
      w.localStorage.setItem('pplt.preview.v2', seedCfg);
      w.localStorage.setItem('pplt.program.v2', seedCfg);
      w.localStorage.setItem('pplt.bin.v1', binSeed);
      w.LT_PP_HOME = null;
      w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0);
      w.confirm = () => true; w.alert = (m) => errors.push('alert: ' + m); w.open = () => null;
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.Element.prototype.scrollIntoView = function () {};
      const gbcr = w.Element.prototype.getBoundingClientRect;
      w.Element.prototype.getBoundingClientRect = function () {
        if (this.classList && this.classList.contains('mtr-track')) return { left: 0, top: 0, width: 200, height: 10, right: 200, bottom: 10, x: 0, y: 0 };
        return gbcr.call(this);
      };
      const mon = (el) => el.id === 'pvMon' || el.id === 'pgMon';
      Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return mon(this) ? 960 : 0; } });
      Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', { configurable: true, get() { return mon(this) ? 540 : 0; } });
      const J = (o, st) => Promise.resolve({ ok: (st || 200) < 300, status: st || 200, headers: { get: () => null },
        json: () => Promise.resolve(o), text: () => Promise.resolve(JSON.stringify(o)) });
      w.fetch = (u, o) => {
        const s = String(u), method = (o && o.method) || 'GET';
        if (/\/pp\?/.test(s)) return Promise.reject(new Error('offline'));
        if (/\/bin\/web$/.test(s) && method === 'POST') {
          webCalls++;
          return webCalls === 1 ? J({ ok: true, state: 'working', pct: 40 }) : J({ ok: true, state: 'ready', pct: 100, name: COPY, bytes: 4321, alpha: false, w: 1920, h: 1080, dur: 20 });
        }
        if (/\/bin$/.test(s)) return J({ ok: true, dir: '/x', part: 33554432, files: [
          { name: 'b'.repeat(64) + '.mov', bytes: 900 }, { name: FG, bytes: 500 }, { name: BGV, bytes: 700 }, { name: COPY, bytes: 4321 }, { name: SNOWMOV, bytes: 800 }] });
        if (method === 'POST') posts.push(s);
        return J({});
      };
      w.console.error = (...a) => errors.push(a.join(' ')); w.onerror = (m) => errors.push(String(m));
    }
  });
  const W = dom.window, D = W.document;
  W.__clips[SRC] = { dur: 30 };
  W.__clips[BAD] = { dur: 20, bad: 'error' };
  W.__clips['/bin/' + COPY] = { dur: 20 };
  W.__clips['/bin/' + FG] = { dur: 10 };
  W.__clips['/bin/' + BGV] = { dur: 15 };
  const click = (n) => n && n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true, clientX: (n.__x || 0) }));
  const ls = (k) => JSON.parse(W.localStorage.getItem(k));
  const pgEl = (id) => ls('pplt.program.v2').elements.find(e => e.id === id);
  const pvEl = (id) => ls('pplt.preview.v2').elements.find(e => e.id === id);
  const pgVid = (src) => D.querySelector('#pg-scaler video[src="' + (src || SRC) + '"]');
  const bar = () => D.querySelector('#motionStrip .mtr[data-mtr="snow"]');
  const take = () => D.getElementById('btnTrans');
  await until(() => D.querySelector('.elrow'), 4000);
  await sleep(500);
  D.querySelectorAll('video').forEach(v => meta(W, v));
  await sleep(300);

  const card = [...D.querySelectorAll('.elrow')].find(r => /Snow loop/.test(r.querySelector('.nm').textContent));
  ok('C: the video layer\'s card has a player', !!card && !!card.querySelector('.mtr .mtr-play') && !!card.querySelector('.mtr .mtr-stop') && !!card.querySelector('.mtr .mtr-track'));
  ok('the bottom bar has a Motion strip with a player for each video on Program', !!D.getElementById('motionStrip') && !D.getElementById('motionStrip').hidden &&
     D.querySelectorAll('#motionStrip .mtr').length === 2 && /Snow loop/.test(bar().textContent));
  ok('...showing the clip\'s length', /0:00 \/ 0:30/.test(bar().querySelector('.mtr-time').textContent) && /Length 0:30/.test(bar().textContent),
    bar().querySelector('.mtr-time').textContent);
  ok('...and that it is off', /^Off$/.test(bar().querySelector('.mtr-st').textContent) && take().classList.contains('synced'), bar().querySelector('.mtr-st').textContent + ' / ' + take().className);
  const opts = [...bar().querySelectorAll('.mtr-end option')].map(o => o.textContent);
  ok('"At the end" offers Loop, Hold, Fade out, Fade to black, Cut off', opts.join('|') === 'Loop|Hold the last frame|Fade out|Fade to black|Cut off', opts.join('|'));
  const pvVid = (src) => D.querySelector('#pv-scaler video[src="' + (src || SRC) + '"]');
  const st = () => bar().querySelector('.mtr-st').textContent;
  const pg0 = JSON.stringify(pgEl('snow')), posts0 = posts.length;

  // Play: Preview only, like every other edit
  click(bar().querySelector('.mtr-play')); await sleep(300);
  let V = pvEl('snow');
  ok('Play plays it in PREVIEW: the layer up, the player running there', V.visible === true && V._play && V._play.state === 'play' && Math.abs(V._play.at - Date.now()) < 2000);
  ok('...Program and OBS untouched until Take', JSON.stringify(pgEl('snow')) === pg0 && posts.length === posts0 && pgVid().paused === true);
  ok('...Take has it to send', take().classList.contains('pending'));
  ok('...the Preview monitor plays it', !!pvVid() && pvVid().paused === false);
  await until(() => /Playing/.test(st()), 1500);
  ok('...the bar says Playing, not taken yet, with a Pause button', /^Playing, Take to send$/.test(st()) && bar().classList.contains('on') && bar().classList.contains('unsent') &&
     bar().querySelector('.mtr-play').getAttribute('aria-label') === 'Pause', st() + ' / ' + bar().className);
  const fill0 = parseFloat(bar().querySelector('.mtr-fill').style.width);
  ok('the bar shows where the clip is and what\'s left', /^0:0\d \/ 0:30$/.test(bar().querySelector('.mtr-time').textContent) &&
     /^\u22120:2\d to the loop$/.test(bar().querySelector('.mtr-left').textContent) && fill0 >= 0 && fill0 < 34,
     bar().querySelector('.mtr-time').textContent + ' ' + bar().querySelector('.mtr-left').textContent + ' ' + fill0);
  await sleep(1300);
  ok('...and moves as it plays', parseFloat(bar().querySelector('.mtr-fill').style.width) > fill0, bar().querySelector('.mtr-fill').style.width);

  // Pause, seek, Play: it carries on from where it was
  click(bar().querySelector('.mtr-play')); await sleep(250);
  V = pvEl('snow');
  ok('Pause: Preview holds the frame it was on', V._play.state === 'pause' && typeof V._play.pos === 'number' && V._play.pos > 0.5 && V.visible === true, JSON.stringify(V._play));
  ok('...the bar says Paused, and the Play button is there to carry on', /^Paused/.test(st()) && bar().classList.contains('paused') && pvVid().paused === true &&
     bar().querySelector('.mtr-play').getAttribute('aria-label') === 'Play' && !bar().querySelector('.mtr-play').disabled);
  const tr = bar().querySelector('.mtr-track'); tr.__x = 100; click(tr); await sleep(250);
  ok('clicking the middle of the bar jumps to 0:15 (still paused)', near(pvEl('snow')._play.pos, 15, 0.1) && pvEl('snow')._play.state === 'pause', JSON.stringify(pvEl('snow')._play));
  tr.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); await sleep(200);
  ok('the right arrow on the bar goes 5 s on', near(pvEl('snow')._play.pos, 20, 0.1), JSON.stringify(pvEl('snow')._play));
  click(bar().querySelector('.mtr-play')); await sleep(250);
  V = pvEl('snow');
  ok('Play after Pause carries on from there', V._play.state === 'play' && near((Date.now() - V._play.at) / 1000, 20, 1));
  ok('...and still nothing on Program', JSON.stringify(pgEl('snow')) === pg0);

  // Take sends it
  click(take()); await sleep(300);
  let P = pgEl('snow');
  ok('Take puts it on air, playing from where Preview is', P.visible === true && P._play && P._play.state === 'play' && near((Date.now() - P._play.at) / 1000, 20.6, 1.5),
     JSON.stringify(P._play));
  ok('...the Program monitor plays it and the bar says on air', !!pgVid() && pgVid().paused === false && /^Playing, on air$/.test(st()) && take().classList.contains('synced'), st());

  // Pause after Take: Preview pauses, air keeps playing until the next Take
  click(bar().querySelector('.mtr-play')); await sleep(250);
  ok('Pause after Take pauses Preview only: air keeps playing', pvEl('snow')._play.state === 'pause' && pgEl('snow')._play.state === 'play' && /^Paused, Take to send$/.test(st()), st());
  click(take()); await sleep(250);
  ok('...Take pauses it on air at that frame', pgEl('snow')._play.state === 'pause' && near(pgEl('snow')._play.pos, pvEl('snow')._play.pos, 0.01) && pgVid().paused === true);
  click(bar().querySelector('.mtr-play')); await sleep(200); click(take()); await sleep(250);
  ok('...and Play then Take carries on on air, in step with Preview', pgEl('snow')._play.state === 'play' && pgEl('snow')._play.at === pvEl('snow')._play.at);
  // another clip in the same layer: it plays in Preview, but the one on air is still the old one
  W.__ev('(()=>{ const e=preview.elements.find(x=>x.id==="snow"); window._was=e.box.mediaSrc; e.box.mediaSrc="/bin/'+'9'.repeat(64)+'.webm"; applyPreview(); paintMotion(); })()'); await sleep(250);
  ok('Another clip in the layer: the bar doesn\u2019t say it is on air', !/on air/.test(st()) && /Take to send$/.test(st()) && bar().classList.contains('unsent') && pgEl('snow').visible === true, st());
  W.__ev('(()=>{ preview.elements.find(x=>x.id==="snow").box.mediaSrc=window._was; applyPreview(); paintMotion(); })()'); await sleep(250); ok('...and does again with the clip that is', /on air$/.test(st()) && take().classList.contains('synced'), st());

  // At the end
  const sel = bar().querySelector('.mtr-end'); sel.value = 'black'; sel.dispatchEvent(new W.Event('change', { bubbles: true })); await sleep(250);
  ok('At the end: Fade to black, in Preview, waiting for Take', pvEl('snow').playback.end === 'black' && pgEl('snow').playback.end !== 'black' && take().classList.contains('pending'));
  const at0 = (Date.now() - pvEl('snow')._play.at) / 1000;
  ok('...the running clip finishes THIS pass (counted from where it is now)', at0 < 30, at0);
  click(take()); await sleep(250);
  ok('...and Take sends it', pgEl('snow').playback.end === 'black' && take().classList.contains('synced'));
  const sel2 = bar().querySelector('.mtr-end'); sel2.value = 'loop'; sel2.dispatchEvent(new W.Event('change', { bubbles: true })); await sleep(200);
  click(take()); await sleep(250);

  // the inspector
  const pickCard = [...D.querySelectorAll('.elrow')].find(r => /Snow loop/.test(r.querySelector('.nm').textContent));
  click(pickCard.querySelector('.nm') || pickCard); await sleep(300);
  const grp = [...D.querySelectorAll('.grp')].find(g => { const h = g.querySelector('.gh'); return h && h.textContent.trim() === 'Playback'; });
  ok('the inspector has a Playback group with the player', !!grp && !!grp.querySelector('.mtr .mtr-play'));
  ok('...on the Content tab', grp && /content/.test(grp.getAttribute('data-cat') || ''));

  // Stop: off Preview and back to the start; Take takes it off air; Play starts it over
  click(bar().querySelector('.mtr-stop')); await sleep(250);
  ok('Stop takes it off PREVIEW and forgets where it was', pvEl('snow').visible === false && !pvEl('snow')._play && /^Off, Take to send$/.test(st()), st());
  ok('...air still plays until Take', pgEl('snow').visible === true && pgEl('snow')._play.state === 'play');
  click(bar().querySelector('.mtr-play')); await sleep(250);
  ok('Play after Stop starts it over from the beginning', pvEl('snow')._play.state === 'play' && (Date.now() - pvEl('snow')._play.at) / 1000 < 1.5);
  click(bar().querySelector('.mtr-stop')); await sleep(200);
  click(take()); await sleep(250);
  ok('Stop then Take takes it off air', pgEl('snow').visible === false && !pgEl('snow')._play && /^Off$/.test(st()), st());

  // the bottom bar's tiles wait for Take too
  click(bar().querySelector('.mtr-play')); await sleep(200); click(take()); await sleep(300);
  const tile = () => [...D.querySelectorAll('#logoBtns .ltile')].find(b => /Snow loop/.test(b.textContent));
  ok('its tile in the bottom bar says ON AIR', !!tile() && /ON AIR/.test(tile().textContent));
  click(tile()); await sleep(300);
  ok('switching it off with the tile stops it in Preview only', pvEl('snow').visible === false && !pvEl('snow')._play &&
     pgEl('snow').visible === true && pgEl('snow')._play.state === 'play' && /off in Preview: Take to send/.test(tile().textContent));
  click(take()); await sleep(300);
  P = pgEl('snow');
  ok('...and Take takes it off air, player and all', P.visible === false && !P._play);

  // a clip that can't play
  const badBar = () => D.querySelector('#motionStrip .mtr[data-mtr="prores"]');
  await until(() => badBar() && !badBar().querySelector('.mtr-warn').hidden, 2000);
  const warn = badBar().querySelector('.mtr-warn');
  ok('a ProRes .mov the browser can\'t play is called out on its player', !warn.hidden && /won't play in OBS/.test(warn.textContent) && /Can't play/.test(badBar().textContent),
    warn.textContent);
  const mk2 = [...warn.querySelectorAll('button')].find(b => /Make a copy that plays/.test(b.textContent));
  ok('...with "Make a copy that plays"', !!mk2);
  click(mk2);
  await until(() => /40%/.test((badBar() || {}).textContent || ''), 1500);
  ok('...which shows its progress', /Making a copy that plays… 40%/.test(badBar().textContent), badBar().textContent);
  await until(() => pgEl('prores').box.mediaSrc === '/bin/' + COPY, 4000);
  ok('...and swaps the layer to the copy, on Program and Preview', pgEl('prores').box.mediaSrc === '/bin/' + COPY && pvEl('prores').box.mediaSrc === '/bin/' + COPY);
  const items = ls('pplt.bin.v1').items;
  ok('...the copy joins the bin beside the original', items.some(i => i.file === COPY && i.name === 'Candles (plays in OBS)' && i.kind === 'video' && i.w === 1920));
  const L = pgEl('prores').layout;
  ok('...and a layer left at the small default size (its size was unknown) now fills the screen', L.x === 0 && L.y === 0 && L.w === 1920 && L.h === 1080 &&
     pvEl('prores').layout.w === 1920, JSON.stringify(L));
  await sleep(400);
  ok('...and the warning is gone', !D.querySelector('#motionStrip .mtr[data-mtr="prores"] .mtr-warn:not([hidden])'));

  // Motion background / overlay, and a bin video's defaults
  const before = ls('pplt.preview.v2').elements.length;
  const addBtn = (t) => [...D.querySelectorAll('.addmenu button')].find(b => b.textContent === t);
  ok('the Add-a-layer menu has Motion background and Motion overlay', !!addBtn('Motion background') && !!addBtn('Motion overlay'));
  click(addBtn('Motion background')); await sleep(300);
  const cardOf = (name) => [...D.querySelectorAll('.mb-card')].find(c => c.textContent.includes(name));
  ok('...which opens the Media bin to choose a video', !!D.querySelector('.mb-win') && !!cardOf('Gold bokeh'));
  click(cardOf('Gold bokeh')); await sleep(300);
  let els = ls('pplt.preview.v2').elements;
  const bg = els[0];
  ok('a Motion background goes in at the back, full screen, looping, up through clears', els.length === before + 1 && bg.box.mediaSrc === '/bin/' + BGV &&
     bg.layout.w === 1920 && bg.layout.h === 1080 && bg.clearImmune === true && bg.playback.end === 'loop' && bg.name === 'Gold bokeh' &&
     bg.layer <= Math.min(...els.slice(1).map(e => Number(e.layer) || 0)));
  click(addBtn('Motion overlay')); await sleep(300);
  click(cardOf('Confetti')); await sleep(60); ok('...several can be chosen: a click ticks it', !!D.querySelector('.mb-win') && cardOf('Confetti').classList.contains('sel'));
  click(D.querySelector('.mb-selbar .primary')); await sleep(300);
  els = ls('pplt.preview.v2').elements;
  const fg = els[els.length - 1];
  ok('a Motion overlay goes in at the front', fg.box.mediaSrc === '/bin/' + FG && fg.clearImmune === true &&
     fg.layer >= Math.max(...els.slice(0, -1).map(e => Number(e.layer) || 0)));
  // the bin's "Use": a see-through full-screen video in front, an opaque one at the back
  const scr = [...D.querySelectorAll('.elrow')].find(r => r.querySelector('.ty') && r.querySelector('.ty').textContent === 'scripture');
  if (scr) { click(scr.querySelector('.nm') || scr); await sleep(200); }
  const n0 = ls('pplt.preview.v2').elements.length;
  W.ltBin.open(); await sleep(300);
  const use = (name) => { const c = cardOf(name); const b = c && [...c.querySelectorAll('button')].find(x => x.textContent === 'Use'); click(b); return !!b; };
  ok('the bin\'s Use button is there', use('Gold bokeh')); await sleep(300);
  els = ls('pplt.preview.v2').elements;
  ok('Use on an opaque full-screen video: a new layer at the back, up through clears', els.length === n0 + 1 && els[0].box.mediaSrc === '/bin/' + BGV && els[0].clearImmune === true);
  if (scr) { const s2 = [...D.querySelectorAll('.elrow')].find(r => r.querySelector('.ty') && r.querySelector('.ty').textContent === 'scripture'); click(s2.querySelector('.nm') || s2); await sleep(200); }
  W.ltBin.open(); await sleep(300);
  use('Confetti'); await sleep(300);
  els = ls('pplt.preview.v2').elements;
  ok('Use on a see-through one (snow, confetti): in front of everything', els[els.length - 1].box.mediaSrc === '/bin/' + FG && els[els.length - 1].clearImmune === true);

  // a video the browser couldn't measure (a ProRes .mov): full screen, in front
  { const s3 = [...D.querySelectorAll('.elrow')].find(r => r.querySelector('.ty') && r.querySelector('.ty').textContent === 'scripture'); if (s3) { click(s3.querySelector('.nm') || s3); await sleep(200); } }
  W.ltBin.open(); await sleep(300);
  use('Snowfall'); await sleep(300);
  els = ls('pplt.preview.v2').elements;
  const sn = els[els.length - 1];
  ok('Use on a video whose size the browser couldn\'t read: full screen, in front, up through clears', sn.box.mediaSrc === '/bin/' + SNOWMOV &&
     sn.layout.x === 0 && sn.layout.w === 1920 && sn.layout.h === 1080 && sn.clearImmune === true, JSON.stringify(sn.layout));

  ok('C: no errors in the console', errors.filter(e => !/media failed to load/.test(e)).length === 0, errors.join(' | ').slice(0, 400));
  W.close();
}

(async () => {
  await partA();
  await partB();
  await partC();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
