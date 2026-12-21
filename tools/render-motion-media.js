// Renders the Motion overlays pack's videos - the full-screen, see-through loops the console's
// Media bin lists under "Motion overlays" (snow, snowflakes, particles, rain, haze and clouds,
// fireflies, dust and embers, leaves and petals, candlelight, fireworks) - and writes overlays/motion/media.json, the
// list the bin reads, plus a small thumbnail of each (overlays/motion/thumbs/<id>.jpg).
//
//   node tools/render-motion-media.js                     everything, into ./media-out/motion
//   node tools/render-motion-media.js --only=rain --jobs=3 --out=/tmp/m
//   node tools/render-motion-media.js --list              what it would make
//
// Every video is drawn by the very page OBS can show live (overlays/motion/<page>.html), so a
// download always matches the browser source. Each one is a 30-second, 1920x1080 WebM (VP9)
// with transparency, and a SEAMLESS loop with no cross-fade: the pages draw every frame as a
// function of time alone, and every motion in them repeats exactly after 30 seconds (see
// motion.js), so the frame after the last one is the first one. Before rendering, the tool
// asks the page to prove it (window.__motion.seam(): the picture at 30 s must equal the
// picture at 0 s, pixel for pixel) and refuses to make a video that would jump.
//
// The pages run on a virtual clock: time, timers and animation frames advance exactly 1/30 s
// per captured frame, so a slow machine renders the same video as a fast one; the particles
// are placed by a seeded hash, so every run makes the same file.
//
// The files themselves are not in git or in the app: they are big, so the bin downloads each
// one when it is first used (see the README, "Media bin"). media.json records each file's
// SHA-256, size and shape; the bin fetches motion/<sha256>.<ext> from the pack media store.
// Upload media-out/motion/* there (bucket lt-packs) before shipping a new media.json.
//
// Needs Playwright with its Chromium, and ffmpeg with libvpx-vp9 (LT_FFMPEG, else the one on
// the PATH) - dev tools only.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const PACK = path.join(ROOT, 'overlays', 'motion');
const MANIFEST = path.join(PACK, 'media.json');
const THUMBS = path.join(PACK, 'thumbs');
const FFMPEG = process.env.LT_FFMPEG || 'ffmpeg';
const W = 1920, H = 1080, FPS = 30;
const LOOP = 30;              // seconds: every page's default loop (motion.js LOOP)
const THUMB_AT = 3;           // seconds in: the moment each thumbnail shows (an item's `at` moves it)

const arg = (k, d) => { const a = process.argv.find((x) => x === '--' + k || x.startsWith('--' + k + '=')); return a ? (a.includes('=') ? a.slice(a.indexOf('=') + 1) : true) : d; };

// The colour each page's see-through pixels are given in the video (see encoder()): about the
// colour of what the page draws, so a white flake's edge is white-into-white for the colour
// stream and only the alpha stream has to carry its shape.
const FILL = {
  'snow.html': '255,252,245', 'flakes.html': '236,246,255', 'particles.html': '255,244,225', 'rain.html': '228,236,246',
  'haze.html': '236,240,245', 'fireflies.html': '255,200,80', 'motes.html': '255,244,224', 'leaves.html': '214,124,56',
  'candles.html': '255,190,100', 'fireworks.html': '255,214,150', 'candle.html': '255,190,100',
  'shimmer.html': '255,226,160', 'lightleak.html': '255,190,120', 'stardust.html': '255,228,170',
};

// The list of videos. `id` names the files and the bin entries; `crf` trades size for detail
// (VP9: higher = smaller): the busy ones (heavy rain, blizzard) get a little more squeeze.
function items() {
  const v = (id, group, name, page, q, crf, fill, at) => ({ id, group, name, page, q, crf: crf || 30, fill: fill || FILL[page], at: at || THUMB_AT });
  return [
    v('snow-flurries', 'Snow', 'Snowfall \u2014 flurries', 'snow.html', { amount: 'flurries' }),
    v('snow-light', 'Snow', 'Snowfall \u2014 light', 'snow.html', { amount: 'light' }),
    v('snow-medium', 'Snow', 'Snowfall \u2014 medium', 'snow.html', { amount: 'medium' }),
    v('snow-heavy', 'Snow', 'Snowfall \u2014 heavy', 'snow.html', { amount: 'heavy' }, 32),
    v('snow-blizzard', 'Snow', 'Snowfall \u2014 blizzard', 'snow.html', { amount: 'blizzard' }, 34),
    v('flakes-light', 'Snowflakes', 'Snowflakes \u2014 light', 'flakes.html', { amount: 'light' }, 34),
    v('flakes-medium', 'Snowflakes', 'Snowflakes \u2014 medium', 'flakes.html', { amount: 'medium' }, 34),
    v('flakes-heavy', 'Snowflakes', 'Snowflakes \u2014 heavy', 'flakes.html', { amount: 'heavy' }, 35),
    v('particles-bokeh', 'Particles', 'Particles \u2014 soft bokeh snow', 'particles.html', { style: 'bokeh' }),
    v('particles-sparkle', 'Particles', 'Particles \u2014 sparkle dust', 'particles.html', { style: 'sparkle' }),
    v('particles-orbs', 'Particles', 'Particles \u2014 floating orbs', 'particles.html', { style: 'dreamy' }),
    v('rain-drizzle', 'Rain', 'Rain \u2014 light drizzle', 'rain.html', { amount: 'drizzle' }, 33),
    v('rain-steady', 'Rain', 'Rain \u2014 steady', 'rain.html', { amount: 'steady' }, 35),
    v('rain-heavy', 'Rain', 'Rain \u2014 heavy downpour', 'rain.html', { amount: 'heavy' }, 37),
    v('fog-low', 'Haze & clouds', 'Fog \u2014 low drifting band', 'haze.html', { style: 'fog' }),
    v('haze-soft', 'Haze & clouds', 'Haze \u2014 soft, full screen', 'haze.html', { style: 'haze' }),
    v('clouds-drifting', 'Haze & clouds', 'Clouds \u2014 drifting', 'haze.html', { style: 'clouds' }),
    v('mist-wisps', 'Haze & clouds', 'Mist \u2014 rolling wisps', 'haze.html', { style: 'mist' }),
    v('fireflies-few', 'Fireflies', 'Fireflies \u2014 a few', 'fireflies.html', { amount: 'few' }, 32),
    v('fireflies-some', 'Fireflies', 'Fireflies \u2014 some', 'fireflies.html', { amount: 'some' }, 32),
    v('fireflies-many', 'Fireflies', 'Fireflies \u2014 lots', 'fireflies.html', { amount: 'many' }, 32),
    v('fireflies-green', 'Fireflies', 'Fireflies \u2014 yellow-green', 'fireflies.html', { amount: 'some', color: 'green' }, 32, '190,255,90'),
    v('dust-beams', 'Dust, embers & glitter', 'Dust motes \u2014 in beams of light', 'motes.html', { style: 'dust', beam: 'on' }),
    v('dust-floating', 'Dust, embers & glitter', 'Dust motes \u2014 floating', 'motes.html', { style: 'dust', beam: 'off' }),
    v('embers-rising', 'Dust, embers & glitter', 'Embers \u2014 rising sparks', 'motes.html', { style: 'embers' }, 32, '255,150,60'),
    v('glitter-gold', 'Dust, embers & glitter', 'Gold glitter \u2014 gentle sparkle', 'motes.html', { style: 'glitter' }, 32, '255,214,130'),
    v('leaves-autumn', 'Leaves & petals', 'Falling leaves \u2014 autumn', 'leaves.html', { style: 'autumn' }, 32),
    v('petals-blossom', 'Leaves & petals', 'Falling petals \u2014 cherry blossom', 'leaves.html', { style: 'blossom' }, 32, '255,214,224'),
    v('petals-roses', 'Leaves & petals', 'Falling petals \u2014 red roses', 'leaves.html', { style: 'roses' }, 32, '180,30,50'),
    v('candles-glow', 'Candlelight', 'Candlelight \u2014 soft glows', 'candles.html', { style: 'glow' }, 32),
    v('candles-twinkle', 'Candlelight', 'Candlelight \u2014 twinkling points', 'candles.html', { style: 'twinkle' }, 32),
    v('candles-white', 'Candlelight', 'Candlelight \u2014 soft white twinkle, still', 'candles.html', { style: 'twinkle', color: 'white', flicker: 'still', amount: 'few' }, 32, '255,244,226'),
    v('candles-bokeh', 'Candlelight', 'Candlelight \u2014 warm bokeh', 'candles.html', { style: 'bokeh' }, 32),
    v('candles-bokeh-sides', 'Candlelight', 'Candlelight \u2014 bokeh at the sides', 'candles.html', { style: 'bokeh', area: 'sides' }, 32),
    v('candles-rising', 'Candlelight', 'Candlelight \u2014 rising lights', 'candles.html', { style: 'rising' }, 32),
    v('candles-lanterns', 'Candlelight', 'Candlelight \u2014 floating lanterns', 'candles.html', { style: 'lanterns' }, 32),
    v('candles-vigil', 'Candlelight', 'Candlelight \u2014 a vigil of candles', 'candles.html', { style: 'vigil' }, 32),
    v('fireworks-distant', 'Fireworks', 'Fireworks \u2014 far away', 'fireworks.html', { style: 'distant' }, 33),
    v('fireworks-classic', 'Fireworks', 'Fireworks \u2014 classic bursts', 'fireworks.html', { style: 'classic' }, 33),
    v('fireworks-gold', 'Fireworks', 'Fireworks \u2014 all gold', 'fireworks.html', { style: 'classic', color: 'gold' }, 33),
    v('fireworks-royal', 'Fireworks', 'Fireworks \u2014 silver & royal blue', 'fireworks.html', { style: 'classic', color: 'royal' }, 33, '214,226,255'),
    v('fireworks-willow', 'Fireworks', 'Fireworks \u2014 golden willows', 'fireworks.html', { style: 'willow' }, 33),
    v('fireworks-crackle', 'Fireworks', 'Fireworks \u2014 crackle & glitter', 'fireworks.html', { style: 'crackle' }, 34),
    v('fireworks-edges', 'Fireworks', 'Fireworks \u2014 at the sides only', 'fireworks.html', { style: 'edges' }, 33),
    v('fireworks-finale', 'Fireworks', 'Fireworks \u2014 finale', 'fireworks.html', { style: 'finale' }, 35),
    v('candle-flame', 'Corner candle', 'Corner candle \u2014 the flame alone', 'candle.html', { style: 'flame' }, 32),
    v('candle-taper', 'Corner candle', 'Corner candle \u2014 a taper', 'candle.html', { style: 'taper' }, 32),
    v('candle-pillar', 'Corner candle', 'Corner candle \u2014 a church candle', 'candle.html', { style: 'pillar' }, 32),
    v('candle-trio', 'Corner candle', 'Corner candle \u2014 three candles', 'candle.html', { style: 'trio' }, 32),
    v('candle-wreath', 'Corner candle', 'Corner candle \u2014 in a wreath', 'candle.html', { style: 'wreath' }, 32),
    v('shimmer-sheen', 'Glitter shimmer', 'Shimmer \u2014 a soft sheen, gold', 'shimmer.html', { style: 'sheen' }, 32, null, 1.8),
    v('shimmer-glints', 'Glitter shimmer', 'Shimmer \u2014 sheen and glints, gold', 'shimmer.html', { style: 'glints' }, 32, null, 1.8),
    v('shimmer-glitter', 'Glitter shimmer', 'Shimmer \u2014 a sweep of glitter, gold', 'shimmer.html', { style: 'glitter' }, 33, null, 1.8),
    v('shimmer-silver', 'Glitter shimmer', 'Shimmer \u2014 sheen and glints, silver', 'shimmer.html', { style: 'glints', color: 'silver' }, 32, '236,240,248', 1.8),
    v('light-edges', 'Warm light', 'Warm light \u2014 a glow at the edges', 'lightleak.html', { style: 'edges' }, 32),
    v('light-leaks', 'Warm light', 'Warm light \u2014 drifting light leaks', 'lightleak.html', { style: 'leaks' }, 32),
    v('light-leaks-rose', 'Warm light', 'Warm light \u2014 light leaks, amber & rose', 'lightleak.html', { style: 'leaks', color: 'rose' }, 32, '255,170,150'),
    v('light-wash', 'Warm light', 'Warm light \u2014 a wash every 10 seconds', 'lightleak.html', { style: 'wash' }, 32, null, 1.2),
    v('light-flare', 'Warm light', 'Warm light \u2014 a sweep of light', 'lightleak.html', { style: 'flare' }, 32, null, 1.5),
    v('stardust-dust', 'Star dust', 'Star dust \u2014 fine dust along the top', 'stardust.html', { style: 'dust' }, 32),
    v('stardust-garland', 'Star dust', 'Star dust \u2014 a garland of light', 'stardust.html', { style: 'garland' }, 32),
    v('stardust-ribbon', 'Star dust', 'Star dust \u2014 a ribbon of stars', 'stardust.html', { style: 'ribbon' }, 33),
    v('stardust-both', 'Star dust', 'Star dust \u2014 top and bottom, silver', 'stardust.html', { style: 'garland', edge: 'both', color: 'silver' }, 32, '236,240,248'),
  ];
}

// The virtual clock, injected before any page script runs. to(ms) sets the time exactly (no
// sum of 1/30 s steps to drift), fires any timers that fell due, then one animation frame.
function clockScript(seed) {
  return `(() => {
    const RealDate = Date;
    const T0 = new RealDate(2026, 11, 20, 12, 0, 0, 0).getTime();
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
    window.__lt = {
      now: () => T,
      to(end) {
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
      },
    };
  })();`;
}

function sha256(file) { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); }

// PNG frames in, one VP9 WebM with its alpha out. No cross-fade: the pages loop by themselves.
// The colour of a see-through pixel is never seen, but it still costs: the browser hands it
// over as black (a white snowflake on black is a hard edge the colour stream pays for, frame
// after frame), and in an almost see-through pixel - the faint rim of a glow - the colour is
// rounding noise (8-bit premultiplied, then divided by a tiny alpha) that flickers every
// frame. That colour, not the shapes, was most of every file. So every pixel at most ALPHA_KEEP
// of 255 opaque is given `fill`, about the colour of the effect, before encoding: the shapes
// (the alpha) are untouched, a visible pixel changes by a hair at most, and the videos come
// out 3 to 15 times smaller (steady rain 58 MB -> 5 MB, yellow-green fireflies 30 MB -> 2 MB;
// the whole pack about 400 MB -> under 100 MB).
const ALPHA_KEEP = 8;
function encoder(out, crf, fill) {
  const [r, g, b] = String(fill || '255,255,255').split(',').map((x) => Math.max(0, Math.min(255, Math.round(+x) || 0)));
  const graph = '[0]format=gbrap,split=3[f][m][c];[c]lutrgb=r=' + r + ':g=' + g + ':b=' + b + ':a=0[fill];' +
    "[m]alphaextract,lut=c0='if(gt(val," + ALPHA_KEEP + "),255,0)',format=gbrap[mask];[fill][f][mask]maskedmerge,format=yuva420p[v]";
  const p = spawn(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
    '-filter_complex', graph, '-map', '[v]', '-r', String(FPS),
    '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', String(crf), '-row-mt', '1', '-deadline', 'good', '-cpu-used', '3',
    '-auto-alt-ref', '0', '-g', String(FPS * 2), '-an', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => p.on('close', (c) => (c ? rej(new Error('ffmpeg exited ' + c + ' for ' + out)) : res())));
  return { write: (buf) => new Promise((res) => (p.stdin.write(buf) ? res() : p.stdin.once('drain', res))), end: () => { p.stdin.end(); return done; } };
}

async function shot(cdp) {
  const r = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, captureBeyondViewport: false });
  return Buffer.from(r.data, 'base64');
}

async function renderItem(browser, it, outDir, opts) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => { errors.push(e.message); console.log('  [' + it.id + '] page error:', e.message); });
  const seed = parseInt(crypto.createHash('md5').update(it.id).digest('hex').slice(0, 8), 16);
  await page.addInitScript({ content: clockScript(seed) });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  try {
    await page.goto('file://' + path.join(PACK, it.page) + '?' + new URLSearchParams(it.q).toString());
    await page.waitForFunction(() => window.__motion && window.__motion.paint);
    const loop = await page.evaluate(() => window.__motion.loop);
    if (Math.abs(loop - LOOP) > 1e-9) throw new Error(it.id + ': the page loops every ' + loop + ' s, not ' + LOOP);
    // The seam: the picture one whole loop on must be the picture at the start.
    const seam = await page.evaluate(() => window.__motion.seam());
    if (seam.max > 0) throw new Error(it.id + ': the loop would jump (' + seam.diff + ' pixels differ at ' + LOOP + ' s, by up to ' + seam.max + ')');
    // (a page that is clear between sweeps is checked at its thumbnail's moment instead)
    const lit = seam.lit || await page.evaluate((t) => { const c = document.getElementById('motion'); window.__motion.paint(t);
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let j = 3; j < d.length; j += 4) if (d[j]) return 1; return 0; }, it.at);
    if (!lit) throw new Error(it.id + ': the page draws nothing');
    if (errors.length) throw new Error(it.id + ': ' + errors[0]);
    const file = path.join(outDir, 'motion-' + it.id + '.webm');
    const still = path.join(outDir, '.thumb-' + it.id + '.png');
    const n = LOOP * FPS;
    const enc = encoder(file, it.crf, it.fill);
    const t0 = Date.now();
    for (let i = 0; i < n; i++) {
      await page.evaluate((ms) => window.__lt.to(ms), (i * 1000) / FPS);
      const buf = await shot(cdp);
      if (i === Math.round(it.at * FPS)) fs.writeFileSync(still, buf);
      await enc.write(buf);
      if (opts.progress && i && i % (FPS * 10) === 0) console.log('  [' + it.id + '] ' + Math.round(i / n * 100) + '%  ' + ((Date.now() - t0) / i).toFixed(0) + ' ms/frame');
    }
    await enc.end();
    if (errors.length) throw new Error(it.id + ': ' + errors[0]);
    return { file, still, dur: LOOP, seam };
  } finally {
    await page.close();
  }
}

// The bin's preview: the effect over the console's dark panel colour, so white snow and pale
// fog show (a see-through picture alone would look empty). Shrunk to 320x180, a 3 px snowflake
// or raindrop would vanish, so for the groups made of small specks each speck is first grown
// a little (ffmpeg's dilation, `grow` times): the thumbnail reads as the effect, not as noise.
const GROW = { Snow: 2, Snowflakes: 1, Particles: 2, Rain: 2, Fireflies: 2, 'Dust, embers & glitter': 2, Candlelight: 1, Fireworks: 1,
  'Glitter shimmer': 1, 'Star dust': 2 };
function thumb(src, dst, grow) {
  const pre = '[0]format=rgba' + ',dilation'.repeat(grow || 0) + '[o];';
  execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-i', src, '-f', 'lavfi', '-i', 'color=c=0x1d2230:s=' + W + 'x' + H,
    '-filter_complex', pre + '[1][o]overlay=shortest=1,scale=320:180:flags=lanczos', '-frames:v', '1', '-q:v', '4', dst]);
}

module.exports = { items, clockScript, LOOP, FPS };

if (require.main === module) (async () => {
  const only = arg('only', '') ? new RegExp(String(arg('only'))) : null;
  const list = items().filter((it) => !only || only.test(it.id));
  if (arg('list', false)) {
    for (const it of list) console.log(it.id.padEnd(20), it.group.padEnd(24), it.name.padEnd(40), it.page + '?' + new URLSearchParams(it.q));
    console.log(list.length + ' videos, ' + list.length * LOOP + ' s (' + list.length * LOOP * FPS + ' frames)');
    return;
  }
  const { chromium } = require('playwright');
  const outDir = path.resolve(String(arg('out', path.join(ROOT, 'media-out', 'motion'))));
  const jobs = Math.max(1, +arg('jobs', 2) || 2);
  const opts = { progress: !!arg('progress', false) };
  fs.mkdirSync(outDir, { recursive: true });
  fs.mkdirSync(THUMBS, { recursive: true });
  const prev = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : { items: [] };
  const byId = new Map((prev.items || []).map((x) => [x.id, x]));
  const browser = await chromium.launch({ args: ['--force-color-profile=srgb'] });
  let next = 0, failed = 0;
  const work = async () => {
    for (;;) {
      const it = list[next++];
      if (!it) return;
      const t0 = Date.now();
      let r;
      try { r = await renderItem(browser, it, outDir, opts); }
      catch (e) { failed++; console.error('FAILED', it.id, '-', e.message); continue; }
      const id = it.id + '-video';
      thumb(r.still, path.join(THUMBS, id + '.jpg'), GROW[it.group]);
      fs.unlinkSync(r.still);
      byId.set(id, {
        id, item: it.id, name: it.name, group: it.group, kind: 'video', ext: 'webm', mime: 'video/webm',
        file: path.basename(r.file), bytes: fs.statSync(r.file).size, sha256: sha256(r.file),
        w: W, h: H, alpha: true, thumb: 'thumbs/' + id + '.jpg', dur: r.dur, loop: true,
      });
      console.log(it.id.padEnd(20), (fs.statSync(r.file).size / 1e6).toFixed(1).padStart(5) + ' MB', ((Date.now() - t0) / 1000).toFixed(0) + 's');
    }
  };
  try { await Promise.all(Array.from({ length: jobs }, work)); }
  finally { await browser.close(); }
  // Keep the bin's order: the order of items().
  const order = new Map(items().map((it, i) => [it.id + '-video', i]));
  const all = [...byId.values()].filter((e) => order.has(e.id)).sort((a, b) => order.get(a.id) - order.get(b.id));
  fs.writeFileSync(MANIFEST, JSON.stringify({ format: 'lt-pack-media', version: 1, pack: 'motion', items: all }, null, 1) + '\n');
  const total = all.reduce((s, e) => s + e.bytes, 0);
  console.log('media.json:', all.length, 'files,', (total / 1e6).toFixed(0), 'MB in all');
  if (failed) { console.error(failed + ' failed'); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(1); });
