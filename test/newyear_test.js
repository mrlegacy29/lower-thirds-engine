// New Year's Eve pack: the lower-thirds looks (looks/newyear/*.json) and the OBS scenes
// (overlays/newyear/*.html) for a watch-night service.
//
// The looks are brought in through Graphics -> Import or the console's Ready-made packs panel,
// both of which run parseGfx(). That importer DROPS a field it does not know, without a word,
// so the core check is that every value written in a file survives it, leaf by leaf.
//
// Pinned here:
//   - the 30 looks (3 colourways x plated / text only / framed / night sky background /
//     background + text only x Classic and Refined) are exactly what
//     tools/build-newyear-looks.js writes;
//   - each imports clean, every @token is in its own theme, its fonts are Brand-theme fonts,
//     the extras (quote, midnight clock, greeting, QR) ship OFF, and it renders on the OBS
//     output page;
//   - no two layers overlap, except the verse, the quote and the song, which take turns (a
//     rule takes the song down whenever the live slide has a scripture reference: checked
//     with the engine's own evalRules);
//   - the colours are frame.html's (STYLES for Classic, REFINED_STYLES for Refined), and the
//     Refined twin keeps every box where the Classic one has it;
//   - the framed looks' plate is frame.html's own mode=plate render, current with the page
//     (tools/render-newyear-plates.js stamps a hash), cut to the box it sits in;
//   - the background looks are the plated / text-only looks with sky.js's night sky behind;
//   - pack.json matches the pages: every choice is a real setting, every default the page's
//     own, every look file there;
//   - the midnight clock: the next New Year, the last ten seconds, the celebration, and
//     rehearse=N, on a fake clock - in the page itself (jsdom), and the 3 / 5 minute
//     countdowns and the before / after slides likewise;
//   - every script parses.
const { JSDOM, VirtualConsole, requestInterceptor } = require('jsdom');
const fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8');
const LOOK_DIR = path.join(ROOT, 'looks', 'newyear');
const OVL_DIR = path.join(ROOT, 'overlays', 'newyear');
const Slate = require(path.join(OVL_DIR, 'slate.js'));
const NYSky = require(path.join(OVL_DIR, 'sky.js'));

let pass = 0, fail = 0;
const ok = (n, c) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const errors = [];
const boot = (url) => new JSDOM(html, {
  url, runScripts: 'dangerously', pretendToBeVisual: true,
  beforeParse(w) {
    w.ResizeObserver = class { observe() {} };
    w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
    w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = () => {};
    w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
    w.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    w.console.error = (...a) => errors.push(a.join(' ')); w.onerror = (m) => errors.push(String(m));
  }
});

// Every leaf of `src` whose value did not land in `dst`.
function lost(src, dst, at, out) {
  for (const k of Object.keys(src)) {
    const p = at + '.' + k, v = src[k];
    if (v && typeof v === 'object' && !Array.isArray(v)) lost(v, dst && dst[k], p, out);
    else if (JSON.stringify(dst && dst[k]) !== JSON.stringify(v)) out.push(p);
  }
  return out;
}
const hits = (p, q) => p.x < q.x + q.w && p.x + p.w > q.x && p.y < q.y + q.h && p.y + p.h > q.y;
const svgOf = (uri) => { const pre = 'data:image/svg+xml;base64,';
  return typeof uri === 'string' && uri.startsWith(pre) ? Buffer.from(uri.slice(pre.length), 'base64').toString('utf8') : ''; };

// A 2-D context that draws nothing, so the pages' canvases (sky drift, sparkle, fireworks,
// the medallion's flat fallback) run in jsdom. WebGL is refused, as on a PC without it.
function fake2d(canvas) {
  const t = { canvas };
  return new Proxy(t, {
    get(o, k) {
      if (k in o) return o[k];
      if (typeof k !== 'string') return undefined;
      if (k === 'measureText') return () => ({ width: 0 });
      if (k === 'getImageData' || k === 'createImageData') return (a, b, w, h) => ({ data: new Uint8ClampedArray(4 * (w || 1) * (h || 1)) });
      // drawing calls are counted on the canvas, so a test can tell a clear screen from a busy one
      if (/^(fill|fillRect|stroke|drawImage|fillText)$/.test(k)) return () => { canvas.__draws = (canvas.__draws || 0) + 1; };
      return () => ({ addColorStop() {} });
    },
    set(o, k, v) { o[k] = v; return true; },
  });
}
// The edge frame a slate puts in an iframe is not this test's business (the frame has its own
// checks below): it loads as an empty page here.
const noFrame = requestInterceptor((req) => {
  if (/\/frame\.html/.test(req.url)) return new Response('<!doctype html><title>frame</title>', { headers: { 'Content-Type': 'text/html' } });
});
// Opens an overlay page on a clock the test moves: clock.t is what Date.now() says.
async function openPage(file, query, clock) {
  const errs = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => { if (!/Not implemented/.test(e.message)) errs.push(e.message); });
  vc.on('error', (...a) => errs.push(a.join(' ')));
  const full = path.join(OVL_DIR, file);
  const dom = await JSDOM.fromFile(full, {
    url: 'file://' + full + (query ? '?' + query : ''), runScripts: 'dangerously', resources: { interceptors: [noFrame] },
    pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      w.Date.now = () => clock.t;
      w.HTMLCanvasElement.prototype.getContext = function (k) { return k === '2d' ? fake2d(this) : null; };
      w.addEventListener('error', (e) => errs.push(String(e.message || e)));
    },
  });
  await new Promise((r) => { if (dom.window.document.readyState === 'complete') r(); else dom.window.addEventListener('load', r); });
  await sleep(30);
  return { dom, W: dom.window, D: dom.window.document, errs, close: () => dom.window.close() };
}
const local = (...a) => new Date(...a).getTime();

(async () => {
  /* =============================================================== the looks */
  const files = fs.readdirSync(LOOK_DIR).filter(f => f.endsWith('.json')).sort();
  const COLOURS = ['midnight', 'champagne', 'royal'];
  const KINDS = ['', '-text', '-framed', '-backdrop', '-backdrop-text'];
  const expected = COLOURS.flatMap(c => KINDS.flatMap(k => [c + k + '.json', c + k + '-refined.json'])).sort();
  ok('all 30 looks are there: 3 colourways x plated, text only, framed, background, background + text only, each Classic and Refined',
     JSON.stringify(files) === JSON.stringify(expected));

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'newyear-'));
  execFileSync('node', [path.join(ROOT, 'tools', 'build-newyear-looks.js')], { env: Object.assign({}, process.env, { LOOKS_OUT: tmp }), stdio: 'pipe' });
  const drift = files.filter(f => !fs.existsSync(path.join(tmp, f)) ||
    fs.readFileSync(path.join(tmp, f), 'utf8') !== fs.readFileSync(path.join(LOOK_DIR, f), 'utf8'));
  ok('every committed look is exactly what tools/build-newyear-looks.js writes' + (drift.length ? ' — differs: ' + drift.join(',') : ''), drift.length === 0);
  ok('the generator writes nothing else', fs.readdirSync(tmp).filter(f => f.endsWith('.json')).length === files.length);

  const frameSrc = fs.readFileSync(path.join(OVL_DIR, 'frame.html'), 'utf8');
  const block = (name) => Function('return ' + frameSrc.match(new RegExp('const ' + name + ' = (\\{[\\s\\S]*?\\n\\});'))[1])();
  const GEOM = block('GEOM'), STYLES = block('STYLES'), REFINED = block('REFINED_STYLES');
  ok('frame.html draws the three colourways, each with refined colours (glass, band and accent)',
     JSON.stringify(Object.keys(STYLES)) === JSON.stringify(COLOURS) && JSON.stringify(Object.keys(REFINED)) === JSON.stringify(COLOURS) &&
     Object.values(REFINED).every(r => ['glass', 'band', 'accent'].every(k => /^#[0-9a-f]{6}$/.test(r[k]))));
  ok('slate.js and frame.html agree on the frame styles', JSON.stringify(Slate.FRAMES) === JSON.stringify(Object.keys(STYLES)) &&
     JSON.stringify(Slate.THEMES) === JSON.stringify(COLOURS));

  const { frameHash, frameStyles, TONES, plateName } = require(path.join(ROOT, 'tools', 'render-newyear-plates.js'));
  const HASH = frameHash(frameSrc);
  const plateFile = (s) => path.join(LOOK_DIR, 'plates', s + '.svg');
  ok('the plate tool reads the styles from frame.html and cuts both tones',
     JSON.stringify(frameStyles(frameSrc)) === JSON.stringify(COLOURS) && JSON.stringify(TONES) === '["classic","refined"]' &&
     plateName('royal', 'refined') === 'royal-refined' && plateName('royal', 'classic') === 'royal');
  const allPlates = COLOURS.flatMap(s => TONES.map(t => plateName(s, t)));
  const noArt = allPlates.filter(s => !fs.existsSync(plateFile(s)));
  ok('every colourway has its scripture plate in both tones' + (noArt.length ? ' — missing: ' + noArt.join(',') : ''), noArt.length === 0);
  const stale = allPlates.filter(s => fs.existsSync(plateFile(s)) && !fs.readFileSync(plateFile(s), 'utf8').includes('#' + HASH));
  ok('the plates are current with frame.html (else run tools/render-newyear-plates.js, then the looks)' +
     (stale.length ? ' — stale: ' + stale.join(',') : ''), stale.length === 0);
  ok('the plates are plain SVG, no script', allPlates.every(s => fs.existsSync(plateFile(s)) && !/<script|on\w+=/i.test(fs.readFileSync(plateFile(s), 'utf8'))));

  const con = boot('http://localhost:7777/');
  await sleep(300);
  const W = con.window;
  const fontSrc = html.match(/const THEME_FONTS=\[([\s\S]*?)\];/);
  const themeFonts = fontSrc ? [...fontSrc[1].matchAll(/\["((?:[^"\\]|\\.)*)"/g)].map(m => m[1]) : [];
  ok('the Brand-theme font list was read', themeFonts.length > 3);

  const styleOf = (f) => f.split(/[-.]/)[0];
  const kindOf = (f) => f.replace(/^[a-z]+/, '').replace(/-refined\.json$|\.json$/, '');
  const isRefined = (f) => /-refined\.json$/.test(f);
  const raws = {}, cfgs = {};
  const payloads = [];
  const P = GEOM.plate, plateBox = { x: P.x - P.margin, y: P.top - P.margin, w: P.w + 2 * P.margin, h: 1080 - (P.top - P.margin) };
  for (const f of files) raws[f] = JSON.parse(fs.readFileSync(path.join(LOOK_DIR, f), 'utf8'));
  for (const f of files) {
    const text = fs.readFileSync(path.join(LOOK_DIR, f), 'utf8');
    const raw = raws[f];
    const res = W.parseGfx(text);
    ok(f + ': imports as a look', res.ok && res.kind === 'look');
    if (!res.ok) continue;
    const cfg = cfgs[f] = res.payload.config;
    payloads.push({ f, cfg });
    const style = styleOf(f), kind = kindOf(f), R = isRefined(f);
    ok(f + ': is called "New Year\'s Eve - …", so the packs panel shows it without the pack name',
       res.payload.name === raw.name && /^New Year's Eve - /.test(raw.name) && /\(Refined\)$/.test(raw.name) === R && raw.name.length <= 80);
    ok(f + ': all ' + raw.config.elements.length + ' layers survive', cfg.elements.length === raw.config.elements.length &&
       cfg.elements.every((e, i) => e.type === raw.config.elements[i].type && e.name === raw.config.elements[i].name));
    const missing = [];
    raw.config.elements.forEach((e, i) => { const { id, ...rest } = e; lost(rest, cfg.elements[i], e.name, missing); });
    lost(raw.config.theme, cfg.theme, 'theme', missing);
    ok(f + ': every value survives the importer' + (missing.length ? ' — dropped: ' + missing.slice(0, 6).join(', ') : ''), missing.length === 0);
    const tokens = new Set();
    JSON.stringify(raw.config.elements).replace(/"@(\w+)"/g, (m, k) => tokens.add(k));
    const unknown = [...tokens].filter(k => !(k in cfg.theme));
    ok(f + ': every @token is in the theme' + (unknown.length ? ' — ' + unknown.join(',') : ''), unknown.length === 0);
    ok(f + ': theme fonts are Brand-theme fonts', themeFonts.includes(cfg.theme.display) && themeFonts.includes(cfg.theme.body));
    ok(f + ': no ProPresenter connection is carried in', !('conn' in raw.config) || !raw.config.conn.host);

    const by = (name) => cfg.elements.find(e => e.name === name);
    const scr = by('Scripture'), song = by('Song lyrics'), quote = by('Quote'), clock = by('Midnight countdown'),
      greet = by('Happy New Year greeting'), qr = by('Give / connect QR'), nm = by('Name / title'), ser = by('Message title'),
      hist = by('Scripture reference list');
    ok(f + ': has the verse, quote, song, name, message title, reading list, midnight clock, greeting and QR',
       [scr, song, quote, clock, greet, qr, nm, ser, hist].every(Boolean) && scr.type === 'scripture' && quote.type === 'scripture' &&
       song.type === 'text' && clock.type === 'clock' && greet.type === 'logo' && qr.type === 'qr' && nm.type === 'name' &&
       ser.type === 'sermonTitle' && hist.type === 'history');
    if (![scr, song, quote, clock, greet, qr, nm, ser, hist].every(Boolean)) continue;
    ok(f + ': the verse and the song follow the live slide; the verse only with a reference',
       scr.source.kind === 'live' && scr.source.requireRef === true && song.source.kind === 'live');
    ok(f + ': the quote, midnight clock, greeting and QR ship OFF', [quote, clock, greet, qr].every(e => e.visible === false));
    ok(f + ': the midnight clock counts down to 24:00, reads Happy New Year! at zero, and rides ProPresenter clears',
       clock.content.mode === 'countdown' && clock.content.target === '24:00' && clock.content.zeroText === 'Happy New Year!' &&
       clock.content.hideAtZero === false && clock.clearImmune === true);
    ok(f + ': the greeting says Happy New Year! from Victory World Outreach',
       greet.content.title === 'Happy New Year!' && greet.content.sub === 'from Victory World Outreach');
    // The song gives way to a verse: the engine's own rule check, with the ids parseGfx gave.
    const rule = (cfg.rules || []).find(r => r.target === song.id);
    const onVerse = W.evalRules(cfg.rules, { ref: 'Lamentations 3:22-23', text: 'It is of the LORD’s mercies' });
    const onLyric = W.evalRules(cfg.rules, { ref: '', text: 'O God, our help in ages past' });
    ok(f + ': a rule takes the song down while the live slide has a scripture reference, and only then',
       !!rule && rule.act === 'hide' && rule.on === 'ref' && onVerse[song.id] === false && onLyric[song.id] === true && cfg.rules.length === 1);

    // No two layers overlap, the verse / quote / song excepted (they take turns), and the full
    // screen sky (behind everything).
    const turns = new Set([scr.id, quote.id, song.id]);
    const layers = cfg.elements.filter(e => e.name !== 'Night sky');
    const clash = [];
    layers.forEach((a, i) => layers.slice(i + 1).forEach(b => {
      if (turns.has(a.id) && turns.has(b.id)) return;
      if (hits(a.layout, b.layout)) clash.push(a.name + '/' + b.name); }));
    ok(f + ': no two layers overlap (the verse, quote and song take turns)' + (clash.length ? ' — ' + clash.join(', ') : ''), clash.length === 0);
    ok(f + ': every layer is on the screen', cfg.elements.every(e => e.layout.x >= 0 && e.layout.y >= 0 &&
       e.layout.x + e.layout.w <= 1920 && e.layout.y + e.layout.h <= 1080));
    const hl = hist.layout, nl = nm.layout, sl = scr.layout, tl = ser.layout;
    ok(f + ': top to bottom: message title, readings, name bar, verse', tl.y + tl.h <= hl.y && hl.y + hl.h <= nl.y && nl.y + nl.h <= sl.y);
    ok(f + ': the reading list has room for its five readings', hl.h >= 262 && hist.content.max <= 5);
    ok(f + ': the verse holds three lines at a readable size', scr.style.body.maxLines >= 3 && scr.style.body.size >= 30);

    // Colours: frame.html's.
    if (R) ok(f + ': theme is frame.html\'s refined glass and accent', cfg.theme.panel === REFINED[style].glass && cfg.theme.accent === REFINED[style].accent);
    else ok(f + ': theme is frame.html\'s panel and metal', cfg.theme.panel === STYLES[style].panel && cfg.theme.accent === STYLES[style].plate.color);
    if (R) {
      const twin = raws[f.replace(/-refined\.json$/, '.json')];
      ok(f + ': is the Refined twin of ' + f.replace(/-refined/, ''), !!twin && raw.name === twin.name + ' (Refined)');
      ok(f + ': same boxes as its Classic twin (switching tone moves nothing)', !!twin &&
         JSON.stringify(raw.config.elements.map(e => [e.id, e.type, e.layout])) === JSON.stringify(twin.config.elements.map(e => [e.id, e.type, e.layout])));
    }

    // Text only: no panel, a feather drawn to each box's own size behind the words.
    const TEXT = kind === '-text' || kind === '-backdrop-text';
    const boxed = cfg.elements.filter(e => e.box && e.type !== 'qr' && e.type !== 'history' && e.name !== 'Night sky');
    const onPlate = kind === '-framed' ? new Set(['Scripture', 'Quote', 'Song lyrics']) : new Set();
    if (TEXT) {
      const bad = boxed.filter(e => { const b = e.box, s = svgOf(b.mediaSrc);
        return b.style !== 'minimal' || b.shadow !== false || b.border !== false || b.accent !== false || b.mediaFit !== 'stretch' ||
          !s.includes(`width="${e.layout.w}"`) || !s.includes(`height="${e.layout.h}"`); });
      ok(f + ': text only: every box is a soft feather the size of the box, with no panel, shadow or outline' +
         (bad.length ? ' — not: ' + bad.map(e => e.name).join(',') : ''), boxed.length >= 6 && bad.length === 0);
    } else if (kind !== '-framed') {
      const bad = boxed.filter(e => e.box.mediaSrc || e.box.style !== 'solid' || !e.box.useGrad);
      ok(f + ': plated: every box is a panel' + (bad.length ? ' — not: ' + bad.map(e => e.name).join(',') : ''), bad.length === 0);
      ok(f + (R ? ': Refined panels: a slim rule, no outline' : ': Classic panels: a metal hairline and a metal rule'),
         boxed.filter(e => !e.box.mediaSrc).every(e => R ? e.box.border === false && (!e.box.accent || e.box.accentW <= 3)
                                                          : e.box.border === true && e.box.borderColor === STYLES[style].plate.color));
    }

    // Framed: the verse, quote and song sit on frame.html's own plate.
    if (kind === '-framed') {
      const art0 = plateName(style, R ? 'refined' : 'classic');
      const want = fs.existsSync(plateFile(art0)) ? fs.readFileSync(plateFile(art0), 'utf8') : null;
      for (const e of [scr, quote, song]) {
        const L = e.layout, b = e.box, art = svgOf(b.mediaSrc);
        ok(f + ': ' + e.name + ' sits on the box the frame cut its plate from', JSON.stringify(L) === JSON.stringify(plateBox) && L.y + L.h === 1080);
        ok(f + ': ' + e.name + '\'s picture is the frame\'s ' + art0 + ' plate, byte for byte', !!want && art === want &&
           b.mediaType === 'image' && b.mediaFit === 'stretch');
        ok(f + ': ' + e.name + ': the engine draws no box, border, shadow or accent over it',
           b.opacity === 1 && b.border === false && b.shadow === false && b.accent === false && b.radius === 0);
        ok(f + ': ' + e.name + ' sits at the foot of the plate, inside its trim', b.valign === 'bottom' && b.padX >= P.margin + 40 &&
           b.padY >= GEOM.band + 12 && L.y + b.padY >= P.top);
        ok(f + ': ' + e.name + ' rises from below the screen and leaves the same way',
           e.anim.in === 'fly' && e.anim.out === 'fly' && e.anim.angle === 90 && L.y + e.anim.dist >= 1080);
      }
      const svg = (svgOf(scr.box.mediaSrc).match(/<svg [^>]*>/) || [''])[0];
      ok(f + ': the plate render is cut to the box (no stretching)', svg.includes(`width="${plateBox.w}"`) &&
         svg.includes(`height="${plateBox.h}"`) && svg.includes(`viewBox="${plateBox.x} ${plateBox.y} ${plateBox.w} ${plateBox.h}"`));
      ok(f + ': the plate render is current with frame.html', svgOf(scr.box.mediaSrc).includes('#' + HASH));
      ok(f + ': the plate is a low strip along the bottom', 1080 - P.top <= 224);
      const refH = scr.style.ref.size * 1.75, body = scr.style.body;
      ok(f + ': three lines of verse and the reference fit between the plate\'s trim and its foot',
         (1080 - scr.box.padY) - (P.top + 20) >= refH + body.maxLines * body.size * body.lh);
      const st = song.style.text;
      ok(f + ': two lines of song fit on the plate', (1080 - song.box.padY) - (P.top + 20) >= st.maxLines * st.size * st.lh);
      const over = cfg.elements.filter(e => !onPlate.has(e.name) && hits(e.layout, plateBox)).map(e => e.name);
      ok(f + ': every other layer stays clear of the plate' + (over.length ? ' — ' + over.join(',') : ''), over.length === 0);
      const crestFoot = GEOM.band + GEOM.crestWide.depth;
      const out = cfg.elements.filter(e => !onPlate.has(e.name) && (e.layout.x < GEOM.band || e.layout.x + e.layout.w > 1920 - GEOM.band ||
        e.layout.y < crestFoot)).map(e => e.name);
      ok(f + ': every other layer is inside the border and under the crest' + (out.length ? ' — ' + out.join(',') : ''), out.length === 0);
    }

    // Night sky background: the sky first (the back), up through clears, sky.js's own picture,
    // then exactly the plated / text-only look.
    if (kind === '-backdrop' || kind === '-backdrop-text') {
      const sky = cfg.elements[0], rs = raw.config.elements[0];
      ok(f + ': the night sky is the back layer, full screen, always up, through ProPresenter clears',
         sky.name === 'Night sky' && sky.type === 'media' && JSON.stringify(sky.layout) === '{"x":0,"y":0,"w":1920,"h":1080}' &&
         sky.vis === 'always' && sky.clearImmune === true && sky.box.mediaFit === 'cover');
      ok(f + ': its picture is sky.js\'s ' + style + (R ? ' refined' : '') + ' sky', svgOf(rs.box.mediaSrc) === NYSky.svg({ theme: style, tone: R ? 'refined' : 'classic' }));
      const base = raws[f.replace(/-backdrop/, '')];
      ok(f + ': is ' + f.replace(/-backdrop/, '') + ' with the sky behind it', !!base &&
         JSON.stringify(raw.config.elements.slice(1)) === JSON.stringify(base.config.elements) &&
         JSON.stringify(raw.config.theme) === JSON.stringify(base.config.theme));
    } else ok(f + ': no background of its own (see-through)', !cfg.elements.some(e => e.name === 'Night sky'));
  }
  ok('sky.js draws the same sky every time (the generator is repeatable)',
     COLOURS.every(c => NYSky.svg({ theme: c }) === NYSky.svg({ theme: c }) && NYSky.svg({ theme: c, tone: 'refined' }) === NYSky.svg({ theme: c, tone: 'refined' })));
  ok('the skies are small enough to carry in a look', COLOURS.every(c => NYSky.svg({ theme: c }).length < 60000));
  con.window.close();

  // Each look on the OBS output page, every layer switched on.
  for (const { f, cfg } of payloads) {
    const c = JSON.parse(JSON.stringify(cfg));
    c.elements.forEach(e => { e.visible = true; e.clearImmune = true; if (e.source.kind === 'live') e.source = { kind: 'manual' }; });
    c.rules = [];
    const enc = Buffer.from(unescape(encodeURIComponent(JSON.stringify(c))), 'binary').toString('base64');
    const before = errors.length;
    const out = boot('http://localhost:7777/output#cfg=' + encodeURIComponent(enc));
    await sleep(350);
    const txt = out.window.document.body.textContent;
    ok(f + ': renders on the output page', /Lamentations 3:22-23/.test(txt) && /Happy New Year!/.test(txt) && /Pastor Name/.test(txt) &&
       /A New Thing/.test(txt) && /Ring out the old/.test(txt) && /O God, our help in ages past/.test(txt) && errors.length === before);
    out.window.close();
  }

  /* ============================================================ the manifest */
  const man = JSON.parse(fs.readFileSync(path.join(OVL_DIR, 'pack.json'), 'utf8'));
  const opts = (sc, k) => ((sc.params.find(p => p.key === k) || {}).options || []).map(o => o[0]);
  ok('the pack is called New Year\'s Eve and says what is in it', man.name === "New Year's Eve" && /Happy New Year!/.test(man.about));
  ok('it offers the eleven OBS scenes, the frame first', man.scenes.map(s => s.file).join() ===
     'frame.html,backdrop.html,midnight.html,countdown.html,preservice.html,postservice.html,celebrate.html,yearflip.html,cannons.html,balloons.html,corner.html');
  ok('every scene names a page that is there', man.scenes.every(s => fs.existsSync(path.join(OVL_DIR, s.file)) && s.name && s.hint));
  ok('every scene offers the tone, Classic first and the default', man.scenes.every(sc => opts(sc, 'tone').join() === 'classic,refined' &&
     !sc.params.find(p => p.key === 'tone').default));
  ok('the "when" rules name real params and real values', man.scenes.every(sc => sc.params.every(p => !p.when ||
     Object.keys(p.when).every(k => { const q = sc.params.find(x => x.key === k); return q && p.when[k].every(v => opts(sc, k).includes(v)); }))));
  ok('every pattern is a valid one', man.scenes.every(sc => sc.params.every(p => { if (!p.pattern) return true;
     try { new RegExp(p.pattern); return true; } catch (e) { return false; } })));
  // The console's own choice for a param nobody has touched (lt.html packParamVal).
  const consoleDefault = (p) => { if (p.options && p.options.length) { const v = p.options.map(o => o[0]);
    return v.includes(p.default) ? p.default : v[0]; } return String(p.default || ''); };
  {
    const frame = man.scenes[0];
    const LOGOS = JSON.parse(frameSrc.match(/const LOGOS = (\[[^\]]*\]);/)[1]);
    const BADGES = JSON.parse(frameSrc.match(/const BADGES = (\[[^\]]*\]);/)[1]);
    ok('frame: the styles are frame.html\'s', opts(frame, 'style').join() === Object.keys(STYLES).join());
    ok('frame: the medallion spots are real ones', opts(frame, 'logo').length >= 5 && opts(frame, 'logo').every(s => LOGOS.includes(s)));
    ok('frame: the settings are frame.html\'s', opts(frame, 'badge').slice().sort().join() === BADGES.slice().sort().join());
    ok('frame: Refined has no setting to choose (it shows with Classic only)', JSON.stringify(frame.params.find(p => p.key === 'badge').when.tone) === '["classic"]');
    ok('frame: the coin is black or white, the middle see-through or night sky', opts(frame, 'coin').join() === 'black,white' && opts(frame, 'fill').join() === 'none,backdrop');
    const dflt = (k) => consoleDefault(frame.params.find(p => p.key === k));
    ok('frame: untouched, the console asks for what frame.html does by itself', dflt('style') === 'midnight' && dflt('logo') === 'bottomleft' &&
       dflt('badge') === 'seal' && dflt('coin') === 'black' && dflt('fill') === 'none' &&
       /const LOGO = LOGOS\.includes\(q\.get\("logo"\)\) \? q\.get\("logo"\) : "bottomleft";/.test(frameSrc) &&
       /const BADGE = BADGES\.includes\(q\.get\("badge"\)\) \? q\.get\("badge"\) : "seal";/.test(frameSrc) &&
       /const STYLE = STYLES\[q\.get\("style"\)\] \? q\.get\("style"\) : "midnight";/.test(frameSrc));
    ok('frame: it says Happy New Year! and 2027 unless told otherwise, the same in the manifest',
       dflt('greeting') === 'Happy New Year!' && dflt('year') === '2027' &&
       /if \(g === null\) return "Happy New Year!";/.test(frameSrc) && /if \(y === null\) return "2027";/.test(frameSrc));
    ok('frame: every colourway has its matching framed look, and the file is there',
       frame.look.by === 'style' && opts(frame, 'style').every(s => frame.look.files[s] === s + '-framed.json' && fs.existsSync(path.join(LOOK_DIR, frame.look.files[s]))));
    const rf = ((frame.look.variant || {}).files || {}).refined || {};
    ok('frame: the Refined tone picks the Refined framed look', frame.look.variant.by === 'tone' && Object.keys(frame.look.variant.files).join() === 'refined' &&
       opts(frame, 'style').every(s => rf[s] === s + '-framed-refined.json' && fs.existsSync(path.join(LOOK_DIR, rf[s]))));
    ok('frame.html is Classic unless tone=refined asks, and Refined moves the crest medallion to a corner',
       /const TONE = q\.get\("tone"\) === "refined" \? "refined" : "classic";/.test(frameSrc) && /const RLOGO = LOGO === "crest" \? "bottomleft" : LOGO;/.test(frameSrc));
  }
  const pageSettings = (f) => {
    const src = fs.readFileSync(path.join(OVL_DIR, f), 'utf8');
    const i = src.indexOf('const SETTINGS = {'); if (i < 0) return null;
    const body = src.slice(i, src.indexOf('};', i));
    const SET = {}; for (const m of body.matchAll(/^\s+(\w+):\s+"([^"]*)"/gm)) SET[m[1]] = m[2];
    return SET;
  };
  for (const sc of man.scenes.slice(1)) {
    const f = sc.file, SET = pageSettings(f);
    ok(f + ': has a SETTINGS block', !!SET);
    if (!SET) continue;
    const unknown = sc.params.filter(p => !(p.key in SET)).map(p => p.key);
    ok(f + ': every choice is one of the page\'s own settings' + (unknown.length ? ' — ' + unknown.join(',') : ''), unknown.length === 0);
    // The console leaves a text field out of the address when it equals its default, so the
    // manifest's default MUST be the page's own; a choice nobody touched must be the page's too.
    const off = sc.params.filter(p => p.key in SET && consoleDefault(p) !== SET[p.key]).map(p => p.key + '=' + consoleDefault(p) + ' (page: ' + SET[p.key] + ')');
    ok(f + ': untouched, every choice is the page\'s own default' + (off.length ? ' — ' + off.join(', ') : ''), off.length === 0);
    if (opts(sc, 'theme').length) ok(f + ': the colourways are the three', opts(sc, 'theme').join() === COLOURS.join());
    if (opts(sc, 'frame').length) ok(f + ': the edge frame is none or one of frame.html\'s', opts(sc, 'frame').join() === ['none'].concat(Object.keys(STYLES)).join());
    if (opts(sc, 'coin').length) ok(f + ': the coin shows only with the medallion on', JSON.stringify(sc.params.find(p => p.key === 'coin').when) === '{"logo":["on"]}');
    if (opts(sc, 'place').length && opts(sc, 'bg').length) ok(f + ': the panel\'s place shows only when see-through', JSON.stringify(sc.params.find(p => p.key === 'place').when) === '{"bg":["clear"]}');
  }
  {
    const mid = man.scenes.find(s => s.file === 'midnight.html'), cd = man.scenes.find(s => s.file === 'countdown.html');
    const re = new RegExp(mid.params.find(p => p.key === 'rehearse').pattern);
    ok('midnight: rehearse takes a number of seconds, nothing else', re.test('60') && re.test('300') && !re.test('1m') && !re.test('-5') && !re.test(''));
    ok('countdown: 5 minutes or 3', opts(cd, 'min').join() === '5,3');
    const pre = man.scenes.find(s => s.file === 'preservice.html');
    const tre = new RegExp(pre.params.find(p => p.key === 'time').pattern);
    ok('before the service: the start time is a 24-hour time', tre.test('22:00') && tre.test('9:30') && !tre.test('24:00') && !tre.test('10pm'));
    const cel = man.scenes.find(s => s.file === 'celebrate.html');
    ok('celebrate: the amounts are numbers', opts(cel, 'amount').every(v => /^\d+(\.\d+)?$/.test(v)));
    const celSrc = fs.readFileSync(path.join(OVL_DIR, 'celebrate.html'), 'utf8');
    const COL = Function('return ' + celSrc.match(/const COLOURS = (\{[\s\S]*?\n\});/)[1])();
    ok('celebrate.html\'s colours are slate.js\'s (the midnight page and this layer match)', JSON.stringify(COL) === JSON.stringify(Slate.SPARKS));
    ok('the slates and celebrate read tone=refined', /S\.tone === "refined"/.test(fs.readFileSync(path.join(OVL_DIR, 'slate.js'), 'utf8')) &&
       /S\.tone === "refined"/.test(celSrc) && /tone === "refined"/.test(fs.readFileSync(path.join(OVL_DIR, 'backdrop.html'), 'utf8')));
    ok('the slates name the church', ['midnight.html', 'countdown.html', 'preservice.html', 'postservice.html'].every(f =>
       Object.values(pageSettings(f)).some(v => /Victory World Outreach/.test(v))));
  }

  /* ============================================================ the clocks */
  {
    const nye = local(2026, 11, 31, 22, 0, 0), ny = local(2027, 0, 1);
    ok('the next New Year from New Year\'s Eve is 00:00 on 1 January', Slate.newYearAt(nye) === ny);
    ok('…from the summer, the same', Slate.newYearAt(local(2026, 6, 4, 12)) === ny);
    ok('…on New Year\'s Day, the midnight just gone (it keeps saying Happy New Year)', Slate.newYearAt(local(2027, 0, 1, 0, 20)) === ny);
    ok('…from 2 January, the next one', Slate.newYearAt(local(2027, 0, 2)) === local(2028, 0, 1));
    let t = nye; const fake = () => t;
    const real = Slate.midnight('', fake);
    ok('without rehearse it counts the real time', real.target === ny && real.now() === nye && real.offset === 0);
    t = local(2026, 6, 4, 12);
    const reh = Slate.midnight('60', fake);
    ok('rehearse=60: the page opens 60 seconds before midnight, any day', reh.target === ny && reh.target - reh.now() === 60000);
    t += 15000;
    ok('…and runs on with the real clock', reh.target - reh.now() === 45000);
    ok('a rehearse that is not a number is ignored', Slate.midnight('soon', fake).offset === 0 && Slate.midnight(' ', fake).offset === 0);
    ok('rehearse is capped (no years before midnight)', Slate.midnight('99999999', fake).target - Slate.midnight('99999999', fake).now() === 86400 * 400 * 1000);
    ok('more than ten seconds out: the clock', Slate.phase(10.01).phase === 'count' && Slate.phase(7200).phase === 'count');
    ok('the last ten seconds: one number, 10 down to 1', Slate.phase(10).phase === 'final' && Slate.phase(10).n === 10 &&
       Slate.phase(9.2).n === 10 && Slate.phase(0.3).n === 1);
    ok('at midnight and after: Happy New Year', Slate.phase(0).phase === 'new' && Slate.phase(-30).phase === 'new');
    ok('the clock groups: hours while there are hours', JSON.stringify(Slate.units(2 * 3600 + 14 * 60 + 9)) === '[["02","hours"],["14","minutes"],["09","seconds"]]' &&
       JSON.stringify(Slate.units(3600 + 5)) === '[["01","hour"],["00","minutes"],["05","seconds"]]');
    ok('…minutes and seconds always, days when there are days', JSON.stringify(Slate.units(59.2)) === '[["01","minutes"],["00","seconds"]]' &&
       JSON.stringify(Slate.units(42)) === '[["00","minutes"],["42","seconds"]]' && Slate.units(86400 * 3 + 5)[0].join() === '3,days');
    ok('the short countdown clock reads 5:00 down to 0:00', Slate.clock(300) === '5:00' && Slate.clock(299.4) === '5:00' && Slate.clock(61) === '1:01' &&
       Slate.clock(9) === '0:09' && Slate.clock(-2) === '0:00' && Slate.clock(3725) === '1:02:05');
    ok('year=auto is the year midnight begins, none is no year, anything else as typed (short)', Slate.yearFor('auto', ny) === '2027' &&
       Slate.yearFor('', ny) === '2027' && Slate.yearFor('none', ny) === '' && Slate.yearFor('2027!', ny) === '2027' &&
       Slate.yearFor('<b>2027</b>', ny).length <= 8);
    ok('the start time: seconds to go, and the 12-hour words', Slate.until('22:00', local(2026, 11, 31, 21, 30)) === 1800 &&
       Slate.until('', nye) === null && Slate.ampm('22:00') === '10:00 PM' && Slate.ampm('0:05') === '12:05 AM' && Slate.ampm('12:30') === '12:30 PM');
    ok('settings: the address overrides, an unknown colourway falls back to midnight',
       Slate.settings({ theme: 'midnight', title: 'x' }, '?theme=gold&title=Hello').theme === 'midnight' &&
       Slate.settings({ theme: 'midnight', title: 'x' }, '?theme=royal&title=Hello').title === 'Hello' &&
       Slate.settings({ theme: 'midnight' }, '?theme=royal').theme === 'royal');
  }

  /* ======================================================= the pages, in jsdom */
  {
    // The watch night: two hours out, the last seconds, then midnight.
    const clock = { t: local(2026, 11, 31, 22, 0, 0) };
    const pg = await openPage('midnight.html', '', clock);
    const $ = (id) => pg.D.getElementById(id);
    const shown = () => ['pCount', 'pFinal', 'pNew'].filter(id => !$(id).hidden).join();
    ok('midnight.html opens with everything on (sky, medallion, glitter) without an error' + (pg.errs.length ? ' — ' + pg.errs[0] : ''),
       pg.errs.length === 0 && !!pg.D.querySelector('.sky svg') && !!pg.D.querySelector('.rule .seal canvas') && !!$('sparkle'));
    ok('two hours out it shows the clock: 02 hours 00 minutes 00 seconds', shown() === 'pCount' && pg.D.body.dataset.phase === 'count' &&
       $('units').textContent.replace(/\s+/g, ' ').trim() === '02hours:00minutes:00seconds');
    ok('it names the night and the year that begins', $('title').textContent === 'Watch Night' && $('year').textContent === '2027' &&
       $('greet').textContent === 'Happy New Year!' && $('from').textContent === 'from Victory World Outreach' && $('label').textContent === 'Midnight in');
    clock.t = local(2026, 11, 31, 23, 59, 52, 500);
    pg.W.Midnight.tick();
    ok('7.5 seconds out: one big number, 8', shown() === 'pFinal' && $('n').textContent === '8');
    clock.t = local(2026, 11, 31, 23, 59, 59, 100);
    pg.W.Midnight.tick();
    ok('…down to 1', $('n').textContent === '1' && !$('fireworks'));
    clock.t = local(2027, 0, 1, 0, 0, 0, 50);
    pg.W.Midnight.tick();
    ok('at midnight: Happy New Year 2027, and the fireworks start', shown() === 'pNew' && pg.D.body.dataset.phase === 'new' && !!$('fireworks'));
    clock.t += 60000; pg.W.Midnight.tick();
    ok('…and it stays there', shown() === 'pNew' && pg.D.querySelectorAll('#fireworks').length === 1);
    ok('no error at any point' + (pg.errs.length ? ' — ' + pg.errs[0] : ''), pg.errs.length === 0);
    pg.close();
  }
  {
    // A rehearsal on an ordinary afternoon: rehearse=30, see-through, no fireworks.
    const clock = { t: local(2026, 6, 4, 15, 0, 0) };
    const pg = await openPage('midnight.html', 'rehearse=30&bg=clear&place=lower&fireworks=off&logo=off&sparkle=off&theme=royal&tone=refined', clock);
    const $ = (id) => pg.D.getElementById(id);
    ok('rehearse=30 opens 30 seconds before midnight', pg.D.body.dataset.phase === 'count' && $('units').textContent.replace(/\s+/g, '') === '00minutes:30seconds');
    ok('see-through, lower, royal, refined, a star on the rule and no sky', pg.D.body.classList.contains('clear') && pg.D.body.classList.contains('lower') &&
       pg.D.body.classList.contains('t-royal') && pg.D.body.classList.contains('refined') && !pg.D.querySelector('.sky') &&
       !!pg.D.querySelector('.rule .star') && !$('sparkle'));
    ok('the year is still the coming one', $('year').textContent === '2027');
    clock.t += 25000; pg.W.Midnight.tick();
    ok('25 seconds on: 5', pg.D.body.dataset.phase === 'final' && $('n').textContent === '5');
    clock.t += 5100; pg.W.Midnight.tick();
    ok('then Happy New Year, and fireworks=off keeps the sky quiet', pg.D.body.dataset.phase === 'new' && !$('fireworks'));
    ok('no error' + (pg.errs.length ? ' — ' + pg.errs[0] : ''), pg.errs.length === 0);
    pg.close();
  }
  {
    const clock = { t: local(2026, 11, 31, 21, 55, 0) };
    const pg = await openPage('countdown.html', 'min=3&frame=royal', clock);
    const $ = (id) => pg.D.getElementById(id);
    ok('countdown.html?min=3 starts at 3:00', $('clock').textContent === '3:00' && !$('clock').hidden);
    ok('it says what it is counting to', $('title').textContent === "New Year's Eve" && $('sub').textContent === 'Watch Night Service' &&
       $('label').textContent === 'Service begins in');
    const fr = pg.D.querySelector('iframe.edge');
    ok('frame=royal puts the royal edge frame round it, without its own medallion or words', !!fr &&
       fr.getAttribute('src') === 'frame.html?style=royal&tone=classic&logo=none&greeting=none&year=none');
    clock.t += 61000; await sleep(260);
    ok('a minute on: 1:59', $('clock').textContent === '1:59');
    clock.t += 200000; await sleep(260);
    ok('at 0:00 the clock gives way to "Our service is beginning"', $('clock').hidden && $('label').hidden && $('ended').textContent === 'Our service is beginning' && !$('ended').hidden);
    ok('no error' + (pg.errs.length ? ' — ' + pg.errs[0] : ''), pg.errs.length === 0);
    pg.close();
    const clock5 = { t: local(2026, 11, 31, 21, 55, 0) };
    const p5 = await openPage('countdown.html', 'end=&when=10%3A00%20PM&logo=off&sparkle=off&bg=clear', clock5);
    ok('the 5-minute countdown is the default; a "when" joins the subtitle', p5.D.getElementById('clock').textContent === '5:00' &&
       p5.D.getElementById('sub').textContent === 'Watch Night Service  ·  10:00 PM');
    clock5.t += 400000; await sleep(260);
    ok('with no end line it holds 0:00', p5.D.getElementById('clock').textContent === '0:00' && !p5.D.getElementById('clock').hidden);
    p5.close();
  }
  {
    const clock = { t: local(2026, 11, 31, 21, 30, 0) };
    const pg = await openPage('preservice.html', 'time=22:00&verses=off', clock);
    const $ = (id) => pg.D.getElementById(id);
    ok('before the service: the welcome slide first', $('s1').classList.contains('on') && $('church').textContent === 'Victory World Outreach' &&
       /glad you/.test($('welcome').textContent));
    ok('time=22:00 counts down to the service: 30:00, Tonight at 10:00 PM', $('begins').textContent === '30:00' && !$('begins').hidden &&
       $('at').textContent === 'Tonight at 10:00 PM');
    ok('verses=off leaves the four verse slides out', [...pg.D.querySelectorAll('.verse-slide')].length === 4 &&
       [...pg.D.querySelectorAll('.verse-slide')].every(s => s.hidden));
    clock.t = local(2026, 11, 31, 22, 0, 30); await sleep(300);
    ok('once it has begun the countdown goes', $('begins').hidden && $('beginsLabel').hidden);
    ok('no error' + (pg.errs.length ? ' — ' + pg.errs[0] : ''), pg.errs.length === 0);
    pg.close();
    const p2 = await openPage('preservice.html', 'show=3', { t: local(2026, 11, 31, 21, 30) });
    const v = p2.D.querySelector('.slide.on');
    ok('the verse slides carry KJV verses with their references', !!v && v.classList.contains('verse-slide') && !!v.querySelector('.ref') &&
       /\d+:\d+/.test(v.querySelector('.ref').textContent) && [...p2.D.querySelectorAll('.verse-slide')].every(s => !s.hidden));
    p2.close();
  }
  {
    const pg = await openPage('postservice.html', '', { t: local(2027, 0, 1, 0, 40) });
    const $ = (id) => pg.D.getElementById(id);
    ok('after the service (just past midnight): Happy New Year 2027, from the church', $('greet').textContent === 'Happy New Year' &&
       $('year').textContent === '2027' && $('from').textContent === 'from Victory World Outreach' && $('s1').classList.contains('on'));
    ok('…the thank-you and the next service, and no web / giving slide until there is something to show',
       $('thanks').textContent === 'Thank you for worshiping with us' && $('next').textContent === 'Sunday Service' &&
       $('nextWhen').textContent === 'Sunday, January 3' && $('s4').hidden);
    ok('no error' + (pg.errs.length ? ' — ' + pg.errs[0] : ''), pg.errs.length === 0);
    pg.close();
    const p2 = await openPage('postservice.html', 'web=vwo.church&give=Text%20GIVE', { t: local(2026, 11, 31, 23, 50) });
    ok('before midnight it names the year about to begin; a web address brings the last slide in',
       p2.D.getElementById('year').textContent === '2027' && !p2.D.getElementById('s4').hidden && p2.D.getElementById('web').textContent === 'vwo.church');
    p2.close();
  }
  for (const [f, q] of [['backdrop.html', 'theme=champagne'], ['celebrate.html', 'theme=royal&burst=once&seed=7']]) {
    const pg = await openPage(f, q, { t: local(2026, 11, 31, 23) });
    ok(f + ' opens without an error' + (pg.errs.length ? ' — ' + pg.errs[0] : ''), pg.errs.length === 0 &&
       (f === 'backdrop.html' ? !!pg.D.querySelector('svg') : !!pg.W.show && typeof pg.W.show.stop === 'function'));
    pg.close();
  }

  /* ===================================================== the corner countdown */
  {
    // corner.html: a small see-through countdown for a corner, kept up all evening.
    const clock = { t: local(2026, 11, 31, 22, 0, 0) };
    const pg = await openPage('corner.html', '', clock);
    const q = (sel) => pg.D.querySelector(sel);
    ok('corner.html opens as a glass pill in the top right, see-through, with the medallion' + (pg.errs.length ? ' — ' + pg.errs[0] : ''),
       pg.errs.length === 0 && pg.W.Corner.style === 'pill' && pg.D.body.classList.contains('c-tr') && pg.D.body.classList.contains('right') &&
       pg.D.body.classList.contains('clear') && !q('.sky') && !!q('.st-pill .coin canvas'));
    ok('two hours out: Midnight in 2:00:00', q('.lab').textContent === 'Midnight in' && q('.t').textContent === '2:00:00');
    clock.t = local(2026, 11, 31, 23, 59, 52, 500); pg.W.Corner.tick();
    ok('7.5 seconds out: 8, on its own', q('.t').textContent === '8' && q('.t').classList.contains('last'));
    ok('the last minute is marked', q('.v').classList.contains('soon'));
    clock.t = local(2027, 0, 1, 0, 0, 0, 50); pg.W.Corner.tick();
    ok('at midnight: Happy New Year! 2027, with sparks round it', q('.greet').textContent === 'Happy New Year!' && q('.yr').textContent === '2027' &&
       !!q('canvas.layer') && q('.v').classList.contains('cheer') && !q('.v').classList.contains('soon'));
    clock.t += 60000; pg.W.Corner.tick();
    ok('…and it stays (after=stay), no error' + (pg.errs.length ? ' — ' + pg.errs[0] : ''), q('.greet').textContent === 'Happy New Year!' && !q('.w.gone') && pg.errs.length === 0);
    pg.close();
  }
  for (const [st, want] of [['minimal', (q) => q('.t').textContent === '2:00:00' && !!q('.hl')],
    ['card', (q, D) => [...D.querySelectorAll('.g b')].map(b => b.textContent).join() === '02,00,00' && [...D.querySelectorAll('.g small')].map(x => x.textContent).join() === 'hours,minutes,seconds' && !!q('.coin')],
    ['ring', (q, D) => D.querySelectorAll('line.tk').length === 60 && q('.t').textContent === '2:00:00' && D.querySelectorAll('line.tk.on').length === 60],
    ['flip', (q, D) => [...D.querySelectorAll('.tile .up b')].map(b => b.textContent).join('') === '020000' && D.querySelectorAll('.pair small').length === 3]]) {
    const pg = await openPage('corner.html', 'style=' + st + '&corner=bl&theme=champagne&tone=refined&size=large', { t: local(2026, 11, 31, 22, 0, 0) });
    const q = (sel) => pg.D.querySelector(sel);
    ok('corner ' + st + ': draws its clock, bottom left, champagne, refined' + (pg.errs.length ? ' — ' + pg.errs[0] : ''), pg.errs.length === 0 &&
       want(q, pg.D) && pg.D.body.classList.contains('c-bl') && !pg.D.body.classList.contains('right') && pg.D.body.classList.contains('t-champagne') &&
       pg.D.body.classList.contains('refined') && q('.w').style.getPropertyValue('--k') === '1.3');
    pg.close();
  }
  {
    // the ring: the seconds go round the rim, the rest of the hour is the arc
    const clock = { t: local(2026, 11, 31, 23, 30, 15) };
    const pg = await openPage('corner.html', 'style=ring', clock);
    const D = pg.D, arc = D.querySelector('circle.arc'), circ = +arc.getAttribute('stroke-dasharray');
    ok('ring: 29:45 to go - 45 ticks lit, the arc about half the hour', D.querySelector('.t').textContent === '29:45' &&
       D.querySelectorAll('line.tk.on').length === 45 && Math.abs(+arc.getAttribute('stroke-dashoffset') - circ * (1 - 1785 / 3600)) < 1);
    pg.close();
  }
  {
    // the flip clock turns over to the new year
    const clock = { t: local(2027, 0, 1, 0, 0, 0, 20) };
    const pg = await openPage('corner.html', 'style=flip&rehearse=1', clock);
    clock.t += 1100; pg.W.Corner.tick(); await sleep(1300);
    const D = pg.D;
    ok('flip: at zero the words become the greeting and the tiles turn over to 2027',
       D.querySelector('.lab').textContent === 'Happy New Year!' && [...D.querySelectorAll('.tile .up b')].map(b => b.textContent).join('') === '2027' &&
       [...D.querySelectorAll('.tile .dn b')].map(b => b.textContent).join('') === '2027' && pg.errs.length === 0);
    pg.close();
  }
  {
    // counting to a time today instead: rehearse opens it that many seconds before
    const clock = { t: local(2026, 11, 31, 18, 20, 0) };
    const pg = await openPage('corner.html', 'to=19:00&label=Service%20starts%20in&greeting=Welcome&rehearse=30&fireworks=off&logo=off', clock);
    const q = (sel) => pg.D.querySelector(sel);
    ok('to=19:00, rehearse=30: Service starts in 0:30, no medallion', q('.lab').textContent === 'Service starts in' && q('.t').textContent === '0:30' && !q('.coin'));
    clock.t += 30100; pg.W.Corner.tick();
    ok('…then Welcome, with no year and no sparks', q('.greet').textContent === 'Welcome' && q('.yr').hidden && !q('canvas.layer'));
    pg.close();
    const p2 = await openPage('corner.html', 'to=19:00', { t: local(2026, 11, 31, 18, 0, 0) });
    ok('to=19:00 without rehearse counts to 7 PM today: 1:00:00', p2.D.querySelector('.t').textContent === '1:00:00' && p2.W.Corner.year === '');
    p2.close();
    const c3 = { t: local(2026, 11, 31, 23, 59, 59, 500) };
    const p3 = await openPage('corner.html', 'fireworks=full', c3);
    c3.t += 700; p3.W.Corner.tick();
    ok('fireworks=full: the fireworks over the whole screen at zero', !!p3.D.getElementById('fireworks') && p3.errs.length === 0);
    p3.close();
  }
  {
    const man2 = JSON.parse(fs.readFileSync(path.join(OVL_DIR, 'pack.json'), 'utf8'));
    const cs = man2.scenes.find(s => s.file === 'corner.html');
    const src = fs.readFileSync(path.join(OVL_DIR, 'corner.html'), 'utf8');
    const PAGE = JSON.parse(src.match(/const STYLES = (\[[^\]]*\]);/)[1].replace(/'/g, '"'));
    ok('corner: the looks are the page\'s, plain to rich', opts(cs, 'style').join() === PAGE.join() && PAGE.join() === 'minimal,pill,card,ring,flip');
    ok('corner: four corners, top right first', opts(cs, 'corner').join() === 'tr,tl,br,bl');
    const re = new RegExp(cs.params.find(p => p.key === 'to').pattern);
    ok('corner: "count to" takes midnight or a 24-hour time', re.test('midnight') && re.test('19:00') && re.test('9:30') && !re.test('7pm') && !re.test('24:00') && !re.test(''));
    ok('corner: the medallion is offered only for the looks that carry it', JSON.stringify(cs.params.find(p => p.key === 'logo').when) === '{"style":["pill","card"]}');
  }

  /* ================================================ the midnight pieces */
  // Each plays once: a moment after it is shown (when=show), or at midnight by this computer's
  // clock (when=midnight, rehearse= opens it that many seconds before). Everything on them is a
  // function of the time since that moment, so the test moves the clock and asks for a tick.
  const drawsOn = (pg) => [...pg.D.querySelectorAll('canvas')].reduce((n, c) => n + (c.__draws || 0), 0);
  const zero = (pg) => pg.D.querySelectorAll('canvas').forEach(c => { c.__draws = 0; });
  const busy = (pg) => { zero(pg); pg.W.__show.tick(); return drawsOn(pg); };
  {
    const clock = { t: local(2026, 11, 31, 21, 0, 0) };
    const pg = await openPage('yearflip.html', '', clock);
    const S = pg.W.__show, q = (sel) => pg.D.querySelector(sel);
    ok('yearflip.html opens on 2026 in the light look, see-through, no sky or frame' + (pg.errs.length ? ' — ' + pg.errs[0] : ''),
       pg.errs.length === 0 && S.style === 'light' && S.old === '2026' && S.year === '2027' && pg.D.body.classList.contains('clear') &&
       !q('.sky') && !q('iframe') && S.tick().phase === 'old' && S.state(-1).shows === '2026');
    ok('it never wears slate.css\'s full-size year or star rule (its own class names)', !q('.year') && !q('.rule') && !!q('#year') && !!q('#rule'));
    clock.t += 3000 + 400; const mid = S.tick();
    ok('3 seconds after it is shown it turns over', mid.phase === 'turning' && mid.shows === '');
    clock.t += Math.ceil(S.landed * 1000) + 2000; const end = S.tick();
    ok('…and lands on 2027 with Happy New Year! under it, and stays', end.phase === 'new' && end.shows === '2027' && !end.gone &&
       q('#greet').textContent.replace(/\s+/g, ' ').trim() === 'Happy New Year!' && +q('#yf').style.opacity === 1 && pg.errs.length === 0);
    pg.close();
  }
  for (const st of ['fade', 'roll', 'flap', 'light']) {
    const clock = { t: local(2026, 11, 31, 21, 0, 0) };
    const pg = await openPage('yearflip.html', 'style=' + st + '&panel=glass&place=lower&size=large&theme=royal&tone=refined&after=10', clock);
    const S = pg.W.__show, yf = pg.D.getElementById('yf');
    clock.t += 3000 + Math.ceil(S.landed * 1000) + 300; const a = S.tick();
    clock.t += 12000; const b = S.tick();
    ok('year flip ' + st + ': turns to 2027 on a glass panel, low, large, royal, refined, then fades after 10 s' + (pg.errs.length ? ' — ' + pg.errs[0] : ''),
       pg.errs.length === 0 && S.style === st && a.phase === 'new' && !a.gone && b.gone && +yf.style.opacity === 0 &&
       yf.classList.contains('panel') && yf.classList.contains('l') && yf.classList.contains('s-large') &&
       pg.D.body.classList.contains('t-royal') && pg.D.body.classList.contains('refined'));
    pg.close();
  }
  {
    const clock = { t: local(2026, 11, 31, 23, 59, 30) };
    const pg = await openPage('yearflip.html', 'when=midnight&rehearse=10&year=2030&greeting=', clock);
    const S = pg.W.__show;
    ok('when=midnight, rehearse=10: 10 seconds of 2029 first (year=2030), then it turns', S.old === '2029' && S.year === '2030' &&
       S.tick().phase === 'old' && Math.abs(S.target - local(2027, 0, 1, 0, 0, 0)) < 1);
    clock.t += 10000 + Math.ceil(S.landed * 1000) + 2000;
    ok('…with no words under it when the greeting is blank', S.tick().shows === '2030' && pg.D.getElementById('greet').textContent.trim() === '' && pg.errs.length === 0);
    pg.close();
  }
  {
    const clock = { t: local(2026, 11, 31, 22, 0, 0) };
    const pg = await openPage('cannons.html', '', clock);
    const S = pg.W.__show;
    ok('cannons.html: a salvo of six pops, paper and streamers' + (pg.errs.length ? ' — ' + pg.errs[0] : ''),
       pg.errs.length === 0 && S.pops === 6 && S.pieces > 500 && S.ribbons > 20 && S.end > 3 && S.end < 20);
    clock.t += 1200;
    ok('it fires as soon as it is shown: a second in, the screen is full of paper', busy(pg) > 300);
    clock.t += Math.ceil(S.end * 1000);
    ok('…and once the last piece has fallen the screen is clear', busy(pg) === 0 && pg.errs.length === 0);
    pg.close();
    const counts = {};
    for (const q of ['style=burst', 'style=finale', 'style=burst&side=left', 'tone=refined', 'amount=lots']) {
      const p2 = await openPage('cannons.html', q, { t: local(2026, 11, 31, 22, 0, 0) });
      counts[q] = p2.W.__show; if (p2.errs.length) counts[q] = { err: p2.errs[0] };
      p2.close();
    }
    ok('cannons: a burst is two pops, one from each corner; one from the left alone; the finale more, with glitter after',
       counts['style=burst'].pops === 2 && counts['style=burst&side=left'].pops === 1 && counts['style=finale'].pops > 5 &&
       counts['style=finale'].glints > 100 && counts['style=burst'].glints === 0);
    ok('cannons: refined throws less, lots throws more', counts['tone=refined'].pieces < S.pieces && counts['amount=lots'].pieces > S.pieces);
    const c3 = { t: local(2026, 11, 31, 23, 59, 55) };
    const p3 = await openPage('cannons.html', 'when=midnight&delay=99', c3);
    ok('when=midnight: nothing before midnight', busy(p3) === 0 && Math.abs(p3.W.__show.target - local(2027, 0, 1)) < 1);
    c3.t += 6000;
    ok('…and fires at midnight', busy(p3) > 300 && p3.errs.length === 0);
    p3.close();
  }
  {
    const clock = { t: local(2026, 11, 31, 22, 0, 0) };
    const pg = await openPage('balloons.html', '', clock);
    const S = pg.W.__show;
    ok('balloons.html: a full drop' + (pg.errs.length ? ' — ' + pg.errs[0] : ''), pg.errs.length === 0 && S.balloons > 40 && S.end > 5 && S.end < 30);
    clock.t += 2500;
    ok('balloons are falling a moment after it is shown', busy(pg) > 40);
    clock.t += Math.ceil(S.end * 1000);
    ok('…and once they have fallen past the camera the screen is clear', busy(pg) === 0 && pg.errs.length === 0);
    pg.close();
    const few = await openPage('balloons.html', 'style=few', { t: local(2026, 11, 31, 22, 0, 0) });
    ok('balloons: style=few is a dozen or so', few.W.__show.balloons >= 10 && few.W.__show.balloons <= 16 && few.errs.length === 0);
    few.close();
    const c2 = { t: local(2026, 11, 31, 22, 0, 0) };
    const net = await openPage('balloons.html', 'style=net', c2);
    const N = net.W.__show;
    c2.t += 1500;
    ok('balloons: the net hangs full across the top for 3 seconds before it opens', N.lead === 3 && N.paper > 0 && busy(net) > 60 &&
       Math.abs(N.target - (local(2026, 11, 31, 22, 0, 0) + 3000)) < 1);
    net.close();
    const r = await openPage('balloons.html', 'style=net&tone=refined', { t: local(2026, 11, 31, 22, 0, 0) });
    ok('balloons: refined drops fewer and leaves out the confetti', r.W.__show.balloons < N.balloons && r.W.__show.paper === 0 && r.errs.length === 0);
    r.close();
    const c4 = { t: local(2026, 11, 31, 23, 59, 50) };
    const m = await openPage('balloons.html', 'style=net&when=midnight', c4);
    ok('when=midnight: the net comes down 6 seconds before', m.W.__show.lead === 6 && busy(m) === 0);
    c4.t += 5000;
    ok('…and is up there, full, as midnight comes', busy(m) > 60 && m.errs.length === 0);
    m.close();
  }
  {
    const man3 = JSON.parse(fs.readFileSync(path.join(OVL_DIR, 'pack.json'), 'utf8'));
    for (const f of ['yearflip.html', 'cannons.html', 'balloons.html']) {
      const sc = man3.scenes.find(s => s.file === f), src = fs.readFileSync(path.join(OVL_DIR, f), 'utf8');
      const SET = Function('return ' + src.match(/const SETTINGS = (\{[\s\S]*?\n\});/)[1])();
      const bad = sc.params.filter(p => !(p.key in SET) || (p.default != null && String(p.default) !== String(SET[p.key])) ||
        (!p.type && p.default == null && String(p.options[0][0]) !== String(SET[p.key])));
      ok(f + ': every choice in pack.json is one the page reads, with its default first or named', !bad.length, bad.map(p => p.key).join(','));
      const reh = sc.params.find(p => p.key === 'rehearse'), rx = new RegExp(reh.pattern);
      ok(f + ': rehearse takes a number of seconds, offered only when it plays at midnight',
         rx.test('10') && !rx.test('ten') && reh.default === '' && JSON.stringify(reh.when) === '{"when":["midnight"]}');
    }
  }

  /* ============================================================ the scripts */
  for (const f of fs.readdirSync(OVL_DIR).filter(f => /\.(html|js)$/.test(f))) {
    const src = fs.readFileSync(path.join(OVL_DIR, f), 'utf8');
    const code = f.endsWith('.js') ? src : [...src.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n;\n');
    const chk = path.join(tmp, f + '.check.js');
    fs.writeFileSync(chk, code || 'syntax error(');
    let parsed = true; try { execFileSync('node', ['--check', chk], { stdio: 'pipe' }); } catch (e) { parsed = false; }
    ok(f + ': script parses', parsed);
    ok(f + ': no color-mix() (older OBS builds cannot draw it)', !/color-mix\(/.test(src));
    ok(f + ': loads nothing from the internet (works with no connection)', !/(src|href)=["']https?:|@import|fetch\(/.test(src));
  }
  {
    const med = fs.readFileSync(path.join(OVL_DIR, 'medallion.js'), 'utf8');
    ok('medallion.js carries the church mark and its flat fallback', /const MASK = "data:image\/png;base64,[A-Za-z0-9+/=]{4000,}"/.test(med) && /function flatPainter/.test(med));
    for (const f of ['frame.html', 'midnight.html', 'countdown.html', 'preservice.html', 'postservice.html', 'corner.html'])
      ok(f + ': loads the medallion from its own folder', /<script src="medallion\.js"><\/script>/.test(fs.readFileSync(path.join(OVL_DIR, f), 'utf8')));
    const fw = fs.readFileSync(path.join(OVL_DIR, 'fireworks.js'), 'utf8');
    ok('fireworks.js keeps a ceiling on sparks and paper, and holds still for reduced motion', /MAX_SPARKS = \d+, MAX_PAPER = \d+/.test(fw) && /prefers-reduced-motion/.test(fw));
    ok('no glasses, bottles or toasts anywhere in the pack', !fs.readdirSync(OVL_DIR).filter(f => /\.(html|js|json|css)$/.test(f))
       .some(f => /champagne glass|bottle|toast|\bcheers\b|wine/i.test(fs.readFileSync(path.join(OVL_DIR, f), 'utf8'))));
  }

  /* ======================================================= the media list */
  // overlays/newyear/media.json: the stills and videos tools/render-newyear-media.js made,
  // which the Media bin lists under the pack (the files are in the pack store, not here).
  if (fs.existsSync(path.join(OVL_DIR, 'media.json'))) {
    const med = JSON.parse(fs.readFileSync(path.join(OVL_DIR, 'media.json'), 'utf8'));
    const { items, seconds } = require(path.join(ROOT, 'tools', 'render-newyear-media.js'));
    const want = items().flatMap(it => (it.still ? [it.id] : []).concat(it.video ? [it.id + '-video'] : []));
    const got = (med.items || []).map(e => e.id);
    ok('media.json is the New Year pack\'s list', med.format === 'lt-pack-media' && med.version === 1 && med.pack === 'newyear');
    ok('media.json lists everything the renderer makes, in its order' + (JSON.stringify(got) === JSON.stringify(want) ? '' :
       ' — missing: ' + want.filter(x => !got.includes(x)).slice(0, 5).join(',')), JSON.stringify(got) === JSON.stringify(want));
    const bad = (med.items || []).filter(e => !/^[0-9a-f]{64}$/.test(e.sha256) || !(e.bytes > 0) || e.file !== 'newyear-' + e.item + '.' + e.ext ||
      !fs.existsSync(path.join(OVL_DIR, e.thumb)) || e.w !== 1920 || e.h !== 1080 ||
      { png: 'image/png', webm: 'video/webm', mp4: 'video/mp4' }[e.ext] !== e.mime || (e.kind === 'video') !== /webm|mp4/.test(e.ext));
    ok('every entry has its hash, size, file name, shape and thumbnail' + (bad.length ? ' — not: ' + bad.map(e => e.id).slice(0, 5).join(',') : ''), bad.length === 0);
    ok('the see-through pieces are see-through (frames, plates, the fireworks layer)', (med.items || []).filter(e => /^(frame|plate|celebrate)-/.test(e.item))
       .every(e => e.alpha === true && (e.kind === 'image' || e.ext === 'webm')));
    ok('the videos are as long as the renderer says', (med.items || []).filter(e => e.kind === 'video').every(e => {
       const it = items().find(i => i.id === e.item); return it && (it.video.loop ? e.loop && e.dur === it.video.loop : e.dur === (it.video.reveal ? 7 : it.video.length)); }));
    ok('the midnight video is the last minute and the celebration', (med.items || []).some(e => e.id === 'midnight-midnight-video' && e.dur === 90) &&
       seconds(items().find(i => i.id === 'midnight-midnight')) === 90);
  }

  fs.rmSync(tmp, { recursive: true, force: true });
  ok('nothing threw', errors.length === 0);
  console.log('\nNEWYEAR RESULT  pass=' + pass + '  fail=' + fail +
              '  ERRORS=' + (errors.length ? errors.slice(0, 3).join(' | ') : 'NONE'));
  process.exit(fail ? 1 : 0);
})();
