// Renders the Christmas pack's downloadable media - the pictures and videos the console's
// Media bin lists under "Christmas" - and writes overlays/christmas/media.json, the list
// the bin reads, plus a small thumbnail of each (overlays/christmas/thumbs/<id>.jpg).
//
//   node tools/render-christmas-media.js                  everything, into ./media-out
//   node tools/render-christmas-media.js --only=frame-santa --jobs=2 --out=/tmp/m
//   node tools/render-christmas-media.js --stills         pictures only (fast)
//
// What it makes, from the very pages OBS shows (so a download always matches what is on air):
//   Edge frames      every frame style in both tones: a transparent PNG and a 30-second loop
//                    (one full turn of the medallion) as WebM with transparency
//   Scripture plates the plate of every style and tone, where it sits on a 1920x1080 frame:
//                    a transparent PNG and a 7-second WebM of it rising and settling back
//   Slates           welcome and closing, in both colours and tones: a PNG and a 30-second
//                    MP4 loop; the welcome slate also as a 5-minute countdown MP4
//   Christmas Eve    the 5- and 3-minute countdowns (countdown.html, running past 0:00 to its
//                    end line) as MP4s; the pre- and post-service loops as 30-second MP4
//                    loops and a PNG of each slide; the Silent Night candle lighting as a PNG
//                    and a 30-second loop, full screen in both colours and see-through
//                    (low on the screen, transparent PNG + WebM) - all in both tones
//   Snow             the snowfall layer, both tones: a 30-second transparent WebM loop
//   Medallion        the church medallion, black and white: 1024 px transparent PNGs
//
// The files themselves are not in git or in the app: they are big, so the bin downloads each
// one when it is first used (see the README, "Media bin"). media.json records each file's
// SHA-256, size and shape; the bin fetches <pack>/<sha256>.<ext> from the pack media store.
//
// Every page runs on a virtual clock: time, timers, animation frames and CSS animations all
// advance exactly 1/30 s per captured frame, so a slow machine renders the same video as a
// fast one, and Math.random is seeded, so the snow falls the same way every run.
//
// Needs Playwright with its Chromium, and ffmpeg (libvpx-vp9 + libx264) - dev tools only.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFileSync } = require('child_process');
const { frameStyles, TONES } = require('./render-christmas-plates.js');

const ROOT = path.join(__dirname, '..');
const PACK = path.join(ROOT, 'overlays', 'christmas');
const PLATES = path.join(ROOT, 'looks', 'christmas', 'plates');
const MANIFEST = path.join(PACK, 'media.json');
const THUMBS = path.join(PACK, 'thumbs');
const W = 1920, H = 1080, FPS = 30;
const LOOP = 30;      // seconds: one full turn of the medallion (Medallion.TURN)
const XF = 1;         // seconds of cross-fade that hide the seam where a loop wraps
const WARM = 4;       // seconds run before a loop starts, so intro fades are over

const arg = (k, d) => { const a = process.argv.find((x) => x === '--' + k || x.startsWith('--' + k + '=')); return a ? (a.includes('=') ? a.slice(a.indexOf('=') + 1) : true) : d; };

const pack = JSON.parse(fs.readFileSync(path.join(PACK, 'pack.json'), 'utf8'));
const optLabel = (file, key, val) => {
  const sc = pack.scenes.find((s) => s.file === file);
  const p = sc && sc.params.find((x) => x.key === key);
  const o = p && (p.options || []).find((x) => x[0] === val);
  return o ? o[1] : val;
};
const toneSuffix = (t) => (t === 'classic' ? '' : '-' + t);
const toneLabel = (t) => (t === 'classic' ? '' : ' (Refined)');

// The list of things to render. `id` names the files and the bin entries.
function items() {
  const out = [];
  const styles = frameStyles(fs.readFileSync(path.join(PACK, 'frame.html'), 'utf8'));
  for (const tone of TONES) for (const style of styles) {
    const id = 'frame-' + style + toneSuffix(tone), label = optLabel('frame.html', 'style', style);
    out.push({ id, group: 'Edge frames', name: label + ' frame' + toneLabel(tone),
      page: 'frame.html', q: { style, tone }, still: true, video: { loop: LOOP, alpha: true } });
  }
  for (const tone of TONES) for (const style of styles) {
    const file = path.join(PLATES, style + toneSuffix(tone) + '.svg');
    if (!fs.existsSync(file)) continue;
    out.push({ id: 'plate-' + style + toneSuffix(tone), group: 'Scripture plates',
      name: optLabel('frame.html', 'style', style) + ' scripture plate' + toneLabel(tone),
      plate: file, still: true, video: { reveal: true, alpha: true } });
  }
  for (const tone of TONES) for (const theme of ['evergreen', 'candlelight']) {
    const t = optLabel('welcome.html', 'theme', theme);
    out.push({ id: 'welcome-' + theme + toneSuffix(tone), group: 'Slates', name: 'Welcome slate · ' + t + toneLabel(tone),
      page: 'welcome.html', q: { theme, tone, time: '' }, still: true, video: { loop: LOOP } });
    out.push({ id: 'countdown-' + theme + toneSuffix(tone), group: 'Countdowns', name: '5-minute countdown · ' + t + toneLabel(tone),
      page: 'welcome.html', q: { theme, tone, time: '18:00' }, clockAt: [17, 55, 0], video: { length: 301 } });
    out.push({ id: 'closing-' + theme + toneSuffix(tone), group: 'Slates', name: 'Closing slate · ' + t + toneLabel(tone),
      page: 'closing.html', q: { theme, tone }, still: true, video: { loop: LOOP } });
  }
  // Christmas Eve: the slate.js scenes. The loops run past 5:00 PM (clockAt), so the start-time
  // slide shows the time without a countdown that a recording would freeze at the wrong number.
  // They are a set of their own (set: 'Christmas Eve'): the Media bin shows them apart from the
  // first Christmas set, with groups of their own inside.
  const EVE = 'Christmas Eve';
  for (const tone of TONES) for (const theme of ['evergreen', 'candlelight']) {
    const t = optLabel('countdown.html', 'theme', theme), sfx = '-' + theme + toneSuffix(tone);
    for (const min of [5, 3]) {
      out.push({ id: 'countdown' + min + sfx, group: 'Countdowns', set: EVE, name: min + '-minute countdown · Christmas Eve · ' + t + toneLabel(tone),
        page: 'countdown.html', q: { min: String(min), theme, tone }, video: { length: min * 60 + 5 } });
    }
    for (const [page, key, label, slides] of [
      ['preservice.html', 'preservice', 'Pre-service', ['Welcome', 'Service begins', 'Find a seat']],
      ['postservice.html', 'postservice', 'Post-service', ['Merry Christmas', 'Thank you', 'Watch Night']]]) {
      slides.forEach((nm, i) => out.push({ id: key + (i + 1) + sfx, group: label, set: EVE, name: label + ' · ' + nm + ' · ' + t + toneLabel(tone),
        page, q: { theme, tone, show: String(i + 1) }, clockAt: [17, 30, 0], still: true }));
      out.push({ id: key + sfx, group: label, set: EVE, name: label + ' loop · ' + t + toneLabel(tone),
        page, q: { theme, tone }, clockAt: [17, 30, 0], video: { loop: LOOP } });
    }
    out.push({ id: 'candle' + sfx, group: 'Candle lighting', set: EVE, name: 'Candle lighting · ' + t + toneLabel(tone),
      page: 'candlelight.html', q: { theme, tone }, still: true, video: { loop: LOOP } });
  }
  for (const tone of TONES) {
    out.push({ id: 'candle-candlelight-clear' + toneSuffix(tone), group: 'Candle lighting', set: 'Christmas Eve', name: 'Candle lighting, see-through · Candlelight' + toneLabel(tone),
      page: 'candlelight.html', q: { theme: 'candlelight', tone, bg: 'clear', place: 'lower' }, still: true, video: { loop: LOOP, alpha: true } });
  }
  for (const tone of TONES) {
    out.push({ id: 'snowfall' + toneSuffix(tone), group: 'Snow', name: 'Snowfall layer' + toneLabel(tone),
      page: 'snowfall.html', q: { tone, amount: '60' }, video: { loop: LOOP, alpha: true } });
  }
  for (const finish of ['black', 'white']) {
    out.push({ id: 'medallion-' + finish, group: 'Medallion', name: 'Medallion · ' + finish[0].toUpperCase() + finish.slice(1), medallion: finish, still: true });
  }
  return out;
}

// The virtual clock, injected before any page script runs.
function clockScript(clockAt, seed) {
  return `(() => {
    const RealDate = Date;
    const at = ${JSON.stringify(clockAt || [12, 0, 0])};
    const T0 = new RealDate(2026, 11, 24, at[0], at[1], at[2], 0).getTime();
    let T = 0, nextId = 1, rafs = [];
    const timers = new Map();
    let s = ${seed >>> 0} || 1;
    Math.random = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    performance.now = () => T;
    class FakeDate extends RealDate {
      constructor(...a) { if (a.length) super(...a); else super(T0 + T); }
      static now() { return T0 + T; }
    }
    window.Date = FakeDate;
    window.setTimeout = (fn, ms, ...args) => { const id = nextId++; timers.set(id, { t: T + Math.max(0, +ms || 0), fn, args, iv: 0 }); return id; };
    window.setInterval = (fn, ms, ...args) => { const id = nextId++; const iv = Math.max(1, +ms || 0); timers.set(id, { t: T + iv, fn, args, iv }); return id; };
    window.clearTimeout = window.clearInterval = (id) => { timers.delete(id); };
    window.requestAnimationFrame = (cb) => { const id = nextId++; rafs.push({ id, cb }); return id; };
    window.cancelAnimationFrame = (id) => { rafs = rafs.filter((r) => r.id !== id); };
    const seen = new WeakMap();
    window.__lt = {
      now: () => T,
      onFrame: null,
      advance(ms) {
        const end = T + ms;
        for (let guard = 0; guard < 100000; guard++) {
          let id = null, tm = null;
          for (const [k, v] of timers) if (v.t <= end && (!tm || v.t < tm.t)) { id = k; tm = v; }
          if (!tm) break;
          T = tm.t;
          if (tm.iv) tm.t += tm.iv; else timers.delete(id);
          try { typeof tm.fn === 'function' ? tm.fn(...tm.args) : (0, eval)(String(tm.fn)); } catch (e) { console.error(e); }
        }
        T = end;
        const q = rafs; rafs = [];
        for (const r of q) { try { r.cb(T); } catch (e) { console.error(e); } }
        if (window.__lt.onFrame) try { window.__lt.onFrame(T); } catch (e) { console.error(e); }
        for (const a of document.getAnimations()) {
          if (!seen.has(a)) seen.set(a, T);
          try { a.pause(); a.currentTime = T - seen.get(a); } catch (e) {}
        }
      },
    };
  })();`;
}

// A plate as it sits on air: its own picture, at its own place on a 1920x1080 frame. For the
// reveal it rises the way the look's scripture element does (anim "fly", 288 px up, 750 ms
// in, 550 ms out, cubic-bezier(.2,.7,.2,1), opacity with it) - the numbers come from the look.
function platePage(file) {
  const svg = fs.readFileSync(file, 'utf8').replace(/^<!--[\s\S]*?-->\s*/, '');
  const vb = /viewBox="([\d.\s-]+)"/.exec(svg)[1].trim().split(/\s+/).map(Number);
  return `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:transparent;overflow:hidden;width:${W}px;height:${H}px}
#p{position:absolute;left:${vb[0]}px;top:${vb[1]}px;width:${vb[2]}px;height:${vb[3]}px}#p svg{display:block;width:100%;height:100%}</style>
<div id="p">${svg}</div><script>
function bez(x1,y1,x2,y2){const cx=3*x1,bx=3*(x2-x1)-cx,ax=1-cx-bx,cy=3*y1,by=3*(y2-y1)-cy,ay=1-cy-by;
 const X=t=>((ax*t+bx)*t+cx)*t,Y=t=>((ay*t+by)*t+cy)*t,dX=t=>(3*ax*t+2*bx)*t+cx;
 return x=>{if(x<=0)return 0;if(x>=1)return 1;let t=x;for(let i=0;i<8;i++){const e=X(t)-x,d=dX(t);if(Math.abs(e)<1e-6||!d)break;t-=e/d;}return Y(Math.min(1,Math.max(0,t)));};}
const ease=bez(.2,.7,.2,1), IN=750, HOLD=5200, OUT=550, LEAD=300, DIST=288;
window.__reveal=function(T){const p=document.getElementById('p');let o=0,y=DIST;const t=T-LEAD;
 if(t<0){o=0;y=DIST}else if(t<IN){const e=ease(t/IN);o=e;y=DIST*(1-e)}else if(t<IN+HOLD){o=1;y=0}
 else{const e=ease(Math.min(1,(t-IN-HOLD)/OUT));o=1-e;y=DIST*e}
 p.style.opacity=o;p.style.transform='translateY('+y.toFixed(2)+'px)';};
</script>`;
}

function writePlatePage(it, outDir) {
  const dir = path.join(outDir, '.pages'); fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, it.id + '.html'); fs.writeFileSync(f, platePage(it.plate)); return f;
}
function sha256(file) { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); }

// Frames in, one video out. Loops wrap with a cross-fade: the clip is rendered XF seconds
// long, its last XF seconds faded into its first, so frame 0 follows the last frame cleanly.
function encoder(out, { alpha, loop, length }) {
  const input = alpha ? ['-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-']
                      : ['-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-'];
  const pix = alpha ? 'yuva420p' : 'yuv420p';
  const filter = loop
    ? ['-filter_complex', `[0:v]format=${pix},split[a][b];[a]trim=0:${XF},setpts=PTS-STARTPTS[head];[b]trim=${XF}:${loop + XF},setpts=PTS-STARTPTS[body];[body][head]xfade=transition=fade:duration=${XF}:offset=${loop - XF},format=${pix}[v]`, '-map', '[v]']
    : ['-vf', 'format=' + pix];
  const codec = alpha
    ? ['-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '30', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '3', '-auto-alt-ref', '0', '-g', String(FPS * 2)]
    : ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'medium', '-crf', length > 60 ? '22' : '19', '-tune', 'animation', '-g', String(FPS * 2), '-movflags', '+faststart'];
  const p = spawn('ffmpeg', ['-y', '-loglevel', 'error', ...input, ...filter, '-r', String(FPS), ...codec, '-an', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => p.on('close', (c) => (c ? rej(new Error('ffmpeg exited ' + c + ' for ' + out)) : res())));
  return { write: (buf) => new Promise((res) => (p.stdin.write(buf) ? res() : p.stdin.once('drain', res))), end: () => { p.stdin.end(); return done; } };
}

// Chrome writes an RGB PNG when nothing on the page is see-through (the slates), RGBA when
// something is: read the PNG's colour type (IHDR byte 25: 4 grey+alpha, 6 RGBA).
function pngAlpha(buf) { return buf.length > 25 && (buf[25] === 4 || buf[25] === 6); }
async function shot(cdp, alpha) {
  const r = await cdp.send('Page.captureScreenshot', alpha
    ? { format: 'png', optimizeForSpeed: true, captureBeyondViewport: false }
    : { format: 'jpeg', quality: 92, optimizeForSpeed: true, captureBeyondViewport: false });
  return Buffer.from(r.data, 'base64');
}

async function renderItem(browser, it, outDir, opts) {
  const results = [];
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('  [' + it.id + '] page error:', e.message));
  const seed = parseInt(crypto.createHash('md5').update(it.id).digest('hex').slice(0, 8), 16);
  await page.addInitScript({ content: clockScript(it.clockAt, seed) });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  try {
    if (it.medallion) {
      await page.goto('file://' + path.join(PACK, 'frame.html') + '?style=ornaments&logo=none');
      await page.addScriptTag({ path: path.join(PACK, 'medallion.js') }).catch(() => {});
      const url = await page.evaluate((f) => window.Medallion.still(1024, { finish: f, yaw: 0 }), it.medallion);
      const file = path.join(outDir, 'christmas-' + it.id + '.png');
      const png = Buffer.from(url.split(',')[1], 'base64');
      fs.writeFileSync(file, png);
      results.push({ kind: 'image', file, w: 1024, h: 1024, alpha: pngAlpha(png) });
      return results;
    }
    // A plate page is written to a file and loaded, not set with setContent: init scripts
    // (the virtual clock) only run on a real navigation.
    const url = it.plate ? 'file://' + writePlatePage(it, outDir)
                         : 'file://' + path.join(PACK, it.page) + '?' + new URLSearchParams(it.q).toString();
    await page.goto(url);
    await page.evaluate(() => document.fonts && document.fonts.ready);
    await page.waitForTimeout(400);                        // let images and the coin decode
    // Every frame keeps time: a slate's edge frame is frame.html in an iframe, with its own clock.
    const adv = async (ms) => {
      await page.evaluate((m) => window.__lt.advance(m), ms);
      for (const f of page.frames()) if (f !== page.mainFrame()) await f.evaluate((m) => window.__lt && window.__lt.advance(m), ms).catch(() => {});
    };
    const reveal = () => page.evaluate(() => window.__reveal && window.__reveal(window.__lt.now()));

    if (it.still && !opts.videosOnly) {
      // At exactly one full turn the medallion faces the camera again.
      for (let t = 0; t < LOOP * 1000; t += 100) await adv(100);
      if (it.plate) await page.evaluate(() => window.__reveal(300 + 750 + 1000));
      const buf = await shot(cdp, true);
      const file = path.join(outDir, 'christmas-' + it.id + '.png');
      fs.writeFileSync(file, buf);
      results.push({ kind: 'image', file, w: W, h: H, alpha: pngAlpha(buf) });
    }
    if (it.video && !opts.stillsOnly) {
      // A fresh page, so the video starts from the same moment every run.
      await page.goto(url);
      await page.evaluate(() => document.fonts && document.fonts.ready);
      await page.waitForTimeout(400);
      const v = it.video, alpha = !!v.alpha;
      const ext = alpha ? 'webm' : 'mp4';
      const file = path.join(outDir, 'christmas-' + it.id + '.' + ext);
      let n, warm = 0;
      if (v.loop) { warm = WARM; n = (v.loop + XF) * FPS; }
      else if (v.reveal) n = 7 * FPS;
      else n = v.length * FPS;
      for (let i = 0; i < warm * FPS; i++) await adv(1000 / FPS);
      const enc = encoder(file, { alpha, loop: v.loop, length: v.length });
      const t0 = Date.now();
      for (let i = 0; i < n; i++) {
        if (i) await adv(1000 / FPS);
        if (v.reveal) await reveal();
        await enc.write(await shot(cdp, alpha));
        if (opts.progress && i && i % (FPS * 10) === 0) console.log('  [' + it.id + '] ' + Math.round(i / n * 100) + '%  ' + ((Date.now() - t0) / i).toFixed(0) + ' ms/frame');
      }
      await enc.end();
      results.push({ kind: 'video', file, w: W, h: H, alpha, loop: !!v.loop, dur: v.loop || (v.reveal ? 7 : v.length) });
    }
  } finally {
    await page.close();
  }
  return results;
}

function thumb(src, dst, isVideo) {
  const pick = isVideo ? ['-ss', '3'] : [];
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...pick, '-i', src, '-f', 'lavfi', '-i', 'color=c=0x1d2230:s=' + W + 'x' + H,
    '-filter_complex', '[1][0]overlay=shortest=1,scale=320:180:flags=lanczos', '-frames:v', '1', '-q:v', '5', dst]);
}

if (require.main === module) (async () => {
  const { chromium } = require('playwright');
  const outDir = path.resolve(String(arg('out', path.join(ROOT, 'media-out'))));
  const only = arg('only', '') ? new RegExp(String(arg('only'))) : null;
  const jobs = Math.max(1, +arg('jobs', 2) || 2);
  const opts = { stillsOnly: !!arg('stills', false), videosOnly: !!arg('videos', false), progress: !!arg('progress', false) };
  fs.mkdirSync(outDir, { recursive: true });
  fs.mkdirSync(THUMBS, { recursive: true });
  const list = items().filter((it) => !only || only.test(it.id));
  const prev = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : { items: [] };
  const byId = new Map((prev.items || []).map((x) => [x.id, x]));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--force-color-profile=srgb'] });
  let next = 0;
  const work = async () => {
    for (;;) {
      const it = list[next++];
      if (!it) return;
      const t0 = Date.now();
      const res = await renderItem(browser, it, outDir, opts);
      for (const r of res) {
        const ext = path.extname(r.file).slice(1);
        const id = it.id + (r.kind === 'video' ? '-video' : '');
        const th = path.join(THUMBS, id + '.jpg');
        thumb(r.file, th, r.kind === 'video');
        const e = { id, item: it.id, name: it.name, group: it.group };
        if (it.set) e.set = it.set;
        Object.assign(e, {
          kind: r.kind, ext,
          mime: { png: 'image/png', webm: 'video/webm', mp4: 'video/mp4' }[ext],
          file: path.basename(r.file), bytes: fs.statSync(r.file).size, sha256: sha256(r.file),
          w: r.w, h: r.h, alpha: !!r.alpha, thumb: 'thumbs/' + id + '.jpg',
        });
        if (r.kind === 'video') { e.dur = r.dur; e.loop = !!r.loop; }
        byId.set(id, e);
      }
      console.log(it.id.padEnd(34), res.map((r) => path.extname(r.file).slice(1)).join('+').padEnd(9), ((Date.now() - t0) / 1000).toFixed(0) + 's');
    }
  };
  try { await Promise.all(Array.from({ length: jobs }, work)); }
  finally { await browser.close(); }
  // Keep the bin's order: the order of items(), stills before videos.
  const order = new Map(); items().forEach((it, i) => { order.set(it.id, i * 2); order.set(it.id + '-video', i * 2 + 1); });
  const all = [...byId.values()].filter((e) => order.has(e.id)).sort((a, b) => order.get(a.id) - order.get(b.id));
  fs.writeFileSync(MANIFEST, JSON.stringify({ format: 'lt-pack-media', version: 1, pack: 'christmas', items: all }, null, 1) + '\n');
  const total = all.reduce((s, e) => s + e.bytes, 0);
  console.log('media.json:', all.length, 'files,', (total / 1e6).toFixed(0), 'MB in all');
})().catch((e) => { console.error(e); process.exit(1); });

module.exports = { items, clockScript };
