// The Motion overlays pack (overlays/motion/): see-through snow, snowflakes, particles, rain,
// haze and clouds, fireflies, dust / embers / glitter, and leaves / petals, each a page OBS can
// show live and a 30-second loop the Media bin downloads (made by tools/render-motion-media.js).
//
// Pinned here:
//   - pack.json: every scene is a page that exists (and every page is a scene), every choice
//     is a value its page actually reads and accepts (motion.js records each setting a page
//     reads in Motion.used), and the manifest's defaults are the pages' own defaults;
//   - the pages, run in jsdom on a recording stand-in for the 2-D canvas: each loads without
//     an error, draws something, moves, is the same picture on every load (seeded, never
//     Math.random), changes with seed=, and - for every video the tool renders and every
//     scene's defaults - issues the very same drawing at the end of the loop as at its start
//     (the seam can't show), and fetches nothing from anywhere;
//   - media.json: the bin's rules (ids, sha256, ext, a thumbnail that exists and is a JPEG),
//     one entry per video the tool lists, 30 s, looping, see-through, and no stray thumbnail;
//   - the relay lists the pack (with christmas and newyear still there) and serves its pages
//     sandboxed, motion.js, media.json and the thumbnails;
//   - .gitattributes keeps the pack and its tool LF on a Windows checkout.
'use strict';
const http = require('http');
const fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const relay = require('../relay');
const tool = require('../tools/render-motion-media.js');
const ROOT = path.join(__dirname, '..');
const PACK = path.join(ROOT, 'overlays', 'motion');
const ENGINE = fs.readFileSync(path.join(PACK, 'motion.js'), 'utf8');

let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (!c && extra ? '  (' + extra + ')' : '')); c ? pass++ : fail++; };
const errors = [];

function get(port, p) {
  return new Promise((res, rej) => {
    const r = http.request({ host: '127.0.0.1', port, path: p, method: 'GET' }, (x) => {
      const bufs = []; x.on('data', d => bufs.push(d));
      x.on('end', () => res({ status: x.statusCode, buf: Buffer.concat(bufs), body: Buffer.concat(bufs).toString('utf8'), headers: x.headers }));
    });
    r.on('error', rej); r.end();
  });
}

// A stand-in 2-D context: every drawing call on the page's main canvas is written to a log
// (numbers kept, sprites by size), so two moments can be compared call by call.
function fakeContext(canvas) {
  const state = { globalAlpha: 1, globalCompositeOperation: 'source-over', fillStyle: '#000000', strokeStyle: '#000000',
    lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', filter: 'none', font: '10px sans-serif', shadowBlur: 0, shadowColor: 'rgba(0,0,0,0)',
    imageSmoothingEnabled: true };
  const arg = (a) => typeof a === 'number' ? a : a && a.tagName === 'CANVAS' ? 'c' + a.width + 'x' + a.height
    : typeof a === 'string' ? a : a && a.__grad ? 'grad' : typeof a;
  const imageData = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
  const own = {
    canvas,
    createLinearGradient: (...a) => ({ __grad: 1, addColorStop() {}, a }),
    createRadialGradient: (...a) => ({ __grad: 1, addColorStop() {}, a }),
    createPattern: () => ({ __grad: 1 }),
    createImageData: (w, h) => (typeof w === 'object' ? imageData(w.width, w.height) : imageData(w, h)),
    getImageData: (x, y, w, h) => imageData(w, h),
    measureText: () => ({ width: 0 }),
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
  };
  return new Proxy(own, {
    get(o, k) {
      if (k in o) return o[k];
      if (k in state) return state[k];
      if (typeof k !== 'string') return undefined;
      return (...a) => { if (canvas.__log) canvas.__log.push([k].concat(a.map(arg))); };
    },
    set(o, k, v) { state[k] = v; if (canvas.__log) canvas.__log.push(['=' + String(k), arg(v)]); return true; },
  });
}

// Run a page of the pack in jsdom, with motion.js inlined and no animation frames (only the
// paints the test asks for). Returns { win, used, paint(t) -> log, errors }.
function loadPage(file, query) {
  const html = fs.readFileSync(path.join(PACK, file), 'utf8')
    .replace('<script src="motion.js"></script>', () => '<script>' + ENGINE + '</script>');
  const errs = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errs.push(String(e && e.message || e)));
  vc.on('error', (e) => errs.push(String(e)));
  const qs = new URLSearchParams(query || {}).toString();
  const dom = new JSDOM(html, {
    url: 'http://localhost:7777/overlays/motion/' + file + (qs ? '?' + qs : ''), runScripts: 'dangerously', virtualConsole: vc,
    beforeParse(w) {
      w.requestAnimationFrame = () => 0; w.cancelAnimationFrame = () => {};
      w.HTMLCanvasElement.prototype.getContext = function () { return this.__ctx || (this.__ctx = fakeContext(this)); };
      w.Math.random = () => { errs.push('Math.random was called'); return 0.5; };
      w.fetch = () => { errs.push('fetch was called'); return Promise.reject(new Error('no network')); };
      w.XMLHttpRequest = function () { errs.push('XMLHttpRequest was used'); };
    },
  });
  const win = dom.window;
  const main = win.document.getElementById('motion');
  return {
    win, errs, main,
    used: (win.Motion && win.Motion.used) || {},
    paint(t) { main.__log = []; win.__motion.paint(t); const l = main.__log; main.__log = null; return l; },
    close() { win.close(); },
  };
}

// The same drawing, call by call, numbers within a hair (float noise only).
function sameDrawing(a, b) {
  if (a.length !== b.length) return 'calls ' + a.length + ' vs ' + b.length;
  for (let i = 0; i < a.length; i++) {
    const x = a[i], y = b[i];
    if (x.length !== y.length || x[0] !== y[0]) return 'call ' + i + ': ' + x[0] + ' vs ' + y[0];
    for (let j = 1; j < x.length; j++) {
      if (typeof x[j] === 'number' && typeof y[j] === 'number') {
        if (Math.abs(x[j] - y[j]) > 1e-3 * Math.max(1, Math.abs(x[j]))) return 'call ' + i + ' (' + x[0] + ') arg ' + j + ': ' + x[j] + ' vs ' + y[j];
      } else if (x[j] !== y[j]) return 'call ' + i + ' (' + x[0] + ') arg ' + j + ': ' + x[j] + ' vs ' + y[j];
    }
  }
  return '';
}
const draws = (log) => log.filter(c => /^(drawImage|fill|stroke|fillRect|putImageData)$/.test(c[0])).length;

(async () => {
  // ------------------------------------------------------------------ the manifest
  const man = JSON.parse(fs.readFileSync(path.join(PACK, 'pack.json'), 'utf8'));
  ok('pack.json names the pack "Motion overlays"', man.name === 'Motion overlays');
  ok('…and its about fits the relay (400 characters: never cut mid-sentence)', typeof man.about === 'string' && man.about.length > 40 && man.about.length <= 400);
  const scenes = Array.isArray(man.scenes) ? man.scenes : [];
  const pages = fs.readdirSync(PACK).filter(f => /\.html$/.test(f)).sort();
  ok('every page in the pack is a scene, and every scene a page', JSON.stringify(scenes.map(s => s.file).sort()) === JSON.stringify(pages) && pages.length === 14,
    pages.join(','));
  ok('scene files are names the relay serves', scenes.every(s => /^[a-z0-9][a-z0-9._-]{0,80}\.html$/i.test(s.file)));
  ok('every scene has a name and a hint', scenes.every(s => s.name && s.hint));
  {
    const bad = [];
    for (const s of scenes) {
      const params = s.params || [];
      const keys = params.map(p => p.key);
      if (new Set(keys).size !== keys.length) bad.push(s.file + ': a key twice');
      for (const p of params) {
        const vals = (p.options || []).map(o => Array.isArray(o) ? String(o[0]) : String(o));
        if (!p.key || !p.label || !vals.length) bad.push(s.file + ': ' + p.key + ' has no label or options');
        if (new Set(vals).size !== vals.length) bad.push(s.file + ': ' + p.key + ' offers a value twice');
        if (p.default != null && !vals.includes(String(p.default))) bad.push(s.file + ': ' + p.key + ' default ' + p.default + ' is not an option');
        for (const k of Object.keys(p.when || {})) {
          const q = params.find(x => x.key === k);
          const qv = q ? (q.options || []).map(o => String(o[0])) : [];
          if (!q || !(p.when[k] || []).every(v => qv.includes(String(v)))) bad.push(s.file + ': ' + p.key + ' "when" names ' + k + ' wrongly');
        }
      }
    }
    ok('every choice: a key, a label, options without repeats, a default among them, "when" naming real values', !bad.length, bad.slice(0, 3).join(' | '));
  }

  // ------------------------------------------------------------------ the pages
  {
    const leaks = pages.filter(f => {
      const src = fs.readFileSync(path.join(PACK, f), 'utf8');
      const scripts = [...src.matchAll(/<script\b[^>]*\bsrc="([^"]*)"/g)].map(m => m[1]);
      return /https?:\/\//.test(src.replace(/<!--[\s\S]*?-->/g, '')) || /<link\b|@import|\bimport\(/.test(src) || scripts.some(x => x !== 'motion.js') || scripts.length !== 1;
    });
    ok('the pages need nothing from the network: one script, motion.js, beside them', !leaks.length, leaks.join(','));
    ok('motion.js reaches for no network either', !/fetch\(|XMLHttpRequest|https?:\/\//.test(ENGINE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')));
  }

  for (const s of scenes) {
    const P = loadPage(s.file, {});
    const name = s.file;
    try {
      ok(name + ': loads without an error, never touching Math.random or the network', !P.errs.length, P.errs.slice(0, 2).join(' | '));
      ok(name + ': a 30-second loop by default', P.win.__motion && Math.abs(P.win.__motion.loop - tool.LOOP) < 1e-9);
      ok(name + ': draws onto one 1920x1080 canvas', P.main && P.main.width === 1920 && P.main.height === 1080);
      // every choice the manifest offers is read by the page, and accepted as it is
      const bad = [];
      for (const p of s.params || []) {
        const u = P.used[p.key];
        if (!u) { bad.push(p.key + ' is never read'); continue; }
        for (const o of p.options) {
          const v = String(o[0]);
          if (u.pick && !u.pick.includes(v)) bad.push(p.key + '=' + v + ' is not one of ' + u.pick.join('/'));
          if (u.num && !(isFinite(+v) && +v >= u.num[0] && +v <= u.num[1])) bad.push(p.key + '=' + v + ' is outside ' + u.num.join('..'));
        }
        if (p.default != null && String(u.def) !== String(p.default) && +u.def !== +p.default) bad.push(p.key + ': the page defaults to ' + u.def + ', the manifest to ' + p.default);
      }
      ok(name + ': every choice in pack.json is one the page reads and accepts, with the same default', !bad.length, bad.slice(0, 3).join(' | '));
      ok(name + ': also takes speed= and seed= (motion.js)', P.used.speed && P.used.seed && P.used.loop);
      // Some pages are clear between moments (a shimmer every 10 s, a wash of light): they are
      // sampled through the loop, and the moments compared are ones that draw.
      const a = P.paint(0), b = P.paint(tool.LOOP);
      const times = [0.7, 2.1, 4.2, 5.6, 7.3, 8.9, 10, 11.8, 13.4, 15.5, 17.2, 19.6, 22.3, 24.1, 26.7, 28.5];
      const lit = times.map(t => [t, P.paint(t)]).filter(x => draws(x[1]) > 0);
      ok(name + ': draws something', lit.length >= 2, lit.length + ' of ' + times.length + ' moments');
      const seam = sameDrawing(a, b);
      ok(name + ': the end of the loop is its start, call for call (no jump)', !seam, seam);
      ok(name + ': …and it moves in between', lit.length >= 2 && !!sameDrawing(lit[0][1], lit[lit.length - 1][1]));
      const at = lit.length ? lit.reduce((m, x) => draws(x[1]) > draws(m[1]) ? x : m)[0] : 4.2;   // the busiest moment
      ok(name + ': painting is a function of time alone (repaint t=' + at + ' = t=' + at + ')', !sameDrawing(P.paint(at), P.paint(at)));
      const Q = loadPage(s.file, {});
      ok(name + ': the same picture on every load', !sameDrawing(P.paint(at), Q.paint(at)));
      Q.close();
      const R = loadPage(s.file, { seed: 2 });
      ok(name + ': seed=2 arranges it differently', !!sameDrawing(P.paint(at), R.paint(at)) && !R.errs.length);
      R.close();
      if (P.errs.length) errors.push(name + ': ' + P.errs[0]);
    } finally { P.close(); }
  }

  // Warm light, play=once (to cover a change of shot): one wash when the source is shown, then clear.
  {
    const P = loadPage('lightleak.html', { style: 'wash', play: 'once' });
    const times = [...Array(40)].map((_, i) => i * 0.25);
    ok('lightleak.html?play=once: its wash plays when the source is shown', times.some(t => draws(P.paint(t)) > 0) && !P.errs.length, P.errs[0]);
    const real = P.win.performance.now.bind(P.win.performance);
    P.win.performance.now = () => real() + 60000;
    ok('…and once it has played, the screen stays clear', times.every(t => draws(P.paint(t)) === 0));
    P.close();
  }

  // every video the tool renders: a page, a query the page reads, and a seamless loop
  const items = tool.items();
  {
    const ids = items.map(i => i.id), names = items.map(i => i.name);
    ok('the tool lists ' + items.length + ' videos with unique ids and names', items.length >= 25 && new Set(ids).size === ids.length && new Set(names).size === names.length);
    ok('…each in a group short enough for the bin (40 characters)', items.every(i => i.group && i.group.length <= 40));
    const bad = [], seams = [];
    for (const it of items) {
      const P = loadPage(it.page, it.q);
      for (const [k, v] of Object.entries(it.q)) {
        const u = P.used[k];
        if (!u || (u.pick && !u.pick.includes(String(v))) || (u.num && !(+v >= u.num[0] && +v <= u.num[1]))) bad.push(it.id + ': ' + k + '=' + v);
      }
      if (P.errs.length) bad.push(it.id + ': ' + P.errs[0]);
      const d = sameDrawing(P.paint(0), P.paint(tool.LOOP));
      if (d) seams.push(it.id + ': ' + d);
      P.close();
    }
    ok('every video\'s settings are ones its page reads and accepts', !bad.length, bad.slice(0, 3).join(' | '));
    ok('every video loops without a jump (its page draws the same at 30 s as at 0 s)', !seams.length, seams.slice(0, 3).join(' | '));
  }

  // ------------------------------------------------------------------ media.json + thumbs
  const media = JSON.parse(fs.readFileSync(path.join(PACK, 'media.json'), 'utf8'));
  ok('media.json is a pack media list for "motion"', media.format === 'lt-pack-media' && media.version === 1 && media.pack === 'motion' && Array.isArray(media.items));
  {
    const list = media.items || [];
    const bad = [];
    const ids = new Set(), shas = new Set();
    for (const m of list) {
      const where = m && m.id || '?';
      if (!/^[a-z0-9][a-z0-9-]{0,80}$/.test(m.id || '')) bad.push(where + ': id');
      if (!/^[0-9a-f]{64}$/.test(m.sha256 || '')) bad.push(where + ': sha256');
      if (ids.has(m.id)) bad.push(where + ': id twice'); ids.add(m.id);
      if (shas.has(m.sha256)) bad.push(where + ': same file as another'); shas.add(m.sha256);
      if (m.kind !== 'video' || m.ext !== 'webm' || m.mime !== 'video/webm') bad.push(where + ': not a WebM video');
      if (m.w !== 1920 || m.h !== 1080) bad.push(where + ': size');
      if (m.alpha !== true || m.loop !== true || m.dur !== tool.LOOP) bad.push(where + ': not a see-through 30 s loop');
      if (!(m.bytes > 100000 && m.bytes < 40e6)) bad.push(where + ': ' + m.bytes + ' bytes');
      if (m.file !== 'motion-' + m.item + '.webm') bad.push(where + ': file ' + m.file);
      if (m.id !== m.item + '-video') bad.push(where + ': id/item');
      if (typeof m.name !== 'string' || !m.name || m.name.length > 120) bad.push(where + ': name');
      if (typeof m.group !== 'string' || !m.group || m.group.length > 40) bad.push(where + ': group');
      const th = /^thumbs\/([a-z0-9][a-z0-9._-]{0,80}\.jpg)$/.exec(m.thumb || '');
      if (!th) { bad.push(where + ': thumb ' + m.thumb); continue; }
      const tf = path.join(PACK, 'thumbs', th[1]);
      if (!fs.existsSync(tf)) { bad.push(where + ': no ' + m.thumb); continue; }
      const jb = fs.readFileSync(tf);
      if (!(jb[0] === 0xff && jb[1] === 0xd8 && jb[2] === 0xff) || jb.length < 400 || jb.length > 60000) bad.push(where + ': ' + m.thumb + ' is not a small JPEG');
    }
    ok('every media.json entry keeps the bin\'s rules (id, sha256, WebM, 1920x1080, see-through 30 s loop, a JPEG thumbnail)', list.length > 0 && !bad.length, bad.slice(0, 3).join(' | '));
    ok('one entry per video the tool makes, in the tool\'s order, with its name and group',
      JSON.stringify(list.map(m => [m.item, m.name, m.group])) === JSON.stringify(items.map(i => [i.id, i.name, i.group])));
    const thumbs = fs.readdirSync(path.join(PACK, 'thumbs'));
    ok('no stray thumbnail', thumbs.every(f => list.some(m => m.thumb === 'thumbs/' + f)), thumbs.filter(f => !list.some(m => m.thumb === 'thumbs/' + f)).join(','));
    const total = list.reduce((s, m) => s + m.bytes, 0);
    ok('the whole pack stays a sensible download (' + (total / 1e6).toFixed(0) + ' MB for ' + list.length + ' videos)', total < 250e6);
  }

  // ------------------------------------------------------------------ the relay
  const server = relay.createServer(path.join(ROOT, 'lt.html'));
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  try {
    const r = await get(port, '/packs');
    const j = JSON.parse(r.body);
    const pk = (j.packs || []).find(p => p.id === 'motion');
    ok('/packs lists the Motion overlays pack, with its scenes and media', r.status === 200 && pk && pk.name === 'Motion overlays' &&
      pk.media === true && pk.scenes.length === scenes.length && pk.looks.length === 0 && pk.about === man.about);
    ok('…and still lists Christmas and New Year\'s Eve', ['christmas', 'newyear'].every(id => (j.packs || []).some(p => p.id === id)));
    const pg = await get(port, '/overlays/motion/snow.html');
    ok('a page is served, sandboxed', pg.status === 200 && /^text\/html/.test(pg.headers['content-type']) && /sandbox allow-scripts/.test(pg.headers['content-security-policy'] || ''));
    const js = await get(port, '/overlays/motion/motion.js');
    ok('motion.js is served beside it', js.status === 200 && /javascript/.test(js.headers['content-type']) && js.body === ENGINE);
    const mj = await get(port, '/overlays/motion/media.json');
    ok('media.json is served for the bin', mj.status === 200 && JSON.parse(mj.body).items.length === media.items.length);
    const first = media.items[0];
    const th = await get(port, '/overlays/motion/' + first.thumb);
    ok('a thumbnail is served as a JPEG', th.status === 200 && th.headers['content-type'] === 'image/jpeg' && th.buf[0] === 0xff);
    const pj = await get(port, '/overlays/motion/pack.json');
    ok('the manifest itself is read through /packs only', pj.status === 404);
  } finally { server.close(); }

  // ------------------------------------------------------------------ line endings
  {
    const ga = fs.readFileSync(path.join(ROOT, '.gitattributes'), 'utf8');
    const jpg = ga.indexOf('*.jpg binary');
    ok('.gitattributes keeps overlays/motion/** and the tool LF (before the pictures turn binary)',
      /^overlays\/motion\/\*\* text eol=lf$/m.test(ga) && /^tools\/\*motion\*\.js text eol=lf$/m.test(ga) && ga.indexOf('overlays/motion/**') < jpg);
  }

  ok('nothing threw', errors.length === 0);
  console.log('\nMOTION PACK RESULT  pass=' + pass + '  fail=' + fail +
              '  ERRORS=' + (errors.length ? errors.slice(0, 3).join(' | ') : 'NONE'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  threw: ' + (e && e.stack || e)); console.log('\nMOTION PACK RESULT  pass=' + pass + '  fail=' + (fail + 1) + '  ERRORS=THREW'); process.exit(1); });
