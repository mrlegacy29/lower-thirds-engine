// Christmas look pack (looks/christmas/*.json) and its full-screen OBS scenes
// (overlays/christmas/*.html).
//
// The look files are imported by operators through Graphics -> Import, which runs
// parseGfx(). That importer is deliberately unforgiving: a field with an unknown name or
// the wrong type is DROPPED without a word. So a typo in a look file does not fail the
// import, it silently ships a plate in the factory colours. The core assertion here is
// therefore "every value written in the file survives the importer", leaf by leaf.
//
// Also pinned:
//   - the committed JSON is exactly what tools/build-christmas-looks.js produces;
//   - every "@token" a style uses exists in the look's own theme;
//   - the theme fonts are byte-identical to a THEME_FONTS entry (or the Brand theme
//     dropdown shows the wrong face after import);
//   - the extras (countdown, greeting, QR) ship OFF so importing never puts them on air;
//   - each look renders on the OBS output page without throwing;
//   - the framed looks' scripture plate lines up with overlays/christmas/frame.html: same
//     x and width as the frame's lyrics panel, the frame's own colours, opaque, and
//     running past the bottom of the screen so it docks onto the rail with no seam;
//   - the overlay pages' scripts parse.
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8');
const LOOK_DIR = path.join(ROOT, 'looks', 'christmas');
const OVL_DIR = path.join(ROOT, 'overlays', 'christmas');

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

// Walk every leaf of `src` and report the paths whose value did not land in `dst`.
function lost(src, dst, at, out) {
  for (const k of Object.keys(src)) {
    const p = at + '.' + k, v = src[k];
    if (v && typeof v === 'object' && !Array.isArray(v)) lost(v, dst && dst[k], p, out);
    else if (JSON.stringify(dst && dst[k]) !== JSON.stringify(v)) out.push(p);
  }
  return out;
}

(async () => {
  const files = fs.readdirSync(LOOK_DIR).filter(f => f.endsWith('.json')).sort();
  ok('both palettes (plain and framed) and all five decorated frames are present', JSON.stringify(files) === JSON.stringify(
    ['candlelight-framed.json', 'candlelight.json', 'evergreen-gold-framed.json', 'evergreen-gold.json',
     'frame-candycane.json', 'frame-lights.json', 'frame-ornaments.json', 'frame-santa.json', 'frame-tinsel.json']));

  // Generator and committed files agree.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'xmas-'));
  execFileSync('node', [path.join(ROOT, 'tools', 'build-christmas-looks.js')], { env: Object.assign({}, process.env, { LOOKS_OUT: tmp }), stdio: 'pipe' });
  for (const f of files) {
    ok(f + ': committed file matches the generator',
       fs.readFileSync(path.join(tmp, f), 'utf8') === fs.readFileSync(path.join(LOOK_DIR, f), 'utf8'));
  }

  const con = boot('http://localhost:7777/');
  await sleep(300);
  const W = con.window;
  const fontSrc = html.match(/const THEME_FONTS=\[([\s\S]*?)\];/);
  const themeFonts = fontSrc ? [...fontSrc[1].matchAll(/\["((?:[^"\\]|\\.)*)"/g)].map(m => m[1]) : [];

  // The frame page's geometry and colours, read from its source rather than restated here.
  const frameSrc = fs.readFileSync(path.join(OVL_DIR, 'frame.html'), 'utf8');
  const GEOM = Function('return ' + frameSrc.match(/const GEOM = (\{[\s\S]*?\n\});/)[1])();
  const FRAME_STYLES = Function('return ' + frameSrc.match(/const STYLES = (\{[\s\S]*?\n\});/)[1])();
  // Which frame style each framed look is built for.
  const styleOf = (f) => f.startsWith('frame-') ? f.slice(6, -5) : /candlelight/.test(f) ? 'candlelight' : 'evergreen';
  ok('frame.html exposes its geometry', GEOM && GEOM.tab && GEOM.band > 0);
  const undrawn = Object.keys(FRAME_STYLES).filter(k => !new RegExp('\\n\\s+' + k + '\\(\\)\\s*\\{').test(frameSrc));
  ok('every frame style has drawing code' + (undrawn.length ? ' — missing: ' + undrawn.join(',') : ''), undrawn.length === 0);

  const payloads = [];
  for (const f of files) {
    const text = fs.readFileSync(path.join(LOOK_DIR, f), 'utf8');
    const raw = JSON.parse(text);
    const res = W.parseGfx(text);
    ok(f + ': imports as a look', res.ok && res.kind === 'look');
    if (!res.ok) continue;
    const cfg = res.payload.config;
    payloads.push(cfg);
    ok(f + ': keeps its name', res.payload.name === raw.name);
    ok(f + ': all ' + raw.config.elements.length + ' elements survive',
       cfg.elements.length === raw.config.elements.length &&
       cfg.elements.every((e, i) => e.type === raw.config.elements[i].type));

    const missing = [];
    raw.config.elements.forEach((e, i) => {
      const { id, ...rest } = e;                       // ids are re-issued on import by design
      lost(rest, cfg.elements[i], e.name, missing);
    });
    lost(raw.config.theme, cfg.theme, 'theme', missing);
    ok(f + ': every styled value survives the importer' + (missing.length ? ' — dropped: ' + missing.slice(0, 6).join(', ') : ''), missing.length === 0);

    const tokens = new Set();
    JSON.stringify(raw.config.elements).replace(/"@(\w+)"/g, (m, k) => tokens.add(k));
    const unknown = [...tokens].filter(k => !(k in cfg.theme));
    ok(f + ': every @token is defined by the theme' + (unknown.length ? ' — ' + unknown.join(',') : ''), unknown.length === 0);
    ok(f + ': theme fonts match a Brand-theme dropdown entry',
       themeFonts.includes(cfg.theme.display) && themeFonts.includes(cfg.theme.body));

    const byType = (t) => cfg.elements.find(e => e.type === t);
    ok(f + ': countdown, greeting and QR ship OFF',
       byType('clock').visible === false && byType('logo').visible === false && byType('qr').visible === false);
    ok(f + ': countdown stays up through ProPresenter clears', byType('clock').clearImmune === true);
    ok(f + ': scripture follows the live slide', byType('scripture').source.kind === 'live');
    ok(f + ': no ProPresenter connection is carried in', !('conn' in res.payload.config) || !res.payload.config.conn.host);

    if (/-framed\.json$|^frame-/.test(f)) {
      const scr = byType('scripture'), L = scr.layout, b = scr.box;
      const theme = FRAME_STYLES[styleOf(f)];
      ok(f + ': is built for a style frame.html draws', !!theme);
      if (!theme) continue;
      ok(f + ': plate takes the frame panel\'s x and width', L.x === GEOM.tab.x && L.w === GEOM.tab.w);
      ok(f + ': plate runs past the bottom edge (no bottom border on screen)', L.y + L.h > 1080);
      ok(f + ': plate top clears the frame band', L.y > GEOM.band && L.y + 40 < 1080 - GEOM.band);
      // Plain styles: a flat panel colour. Decorated styles: the same top-to-bottom shade as
      // the frame's lyrics panel (panelTop at the top edge, panel at the bottom of the screen).
      const shade = theme.panelTop
        ? b.useGrad === true && b.gradAngle === 180 && b.fill1 === theme.panelTop && b.fill2 === '@panel'
        : b.useGrad === false;
      ok(f + ': plate is opaque and shaded exactly like the frame\'s panel',
         b.opacity === 1 && shade && cfg.theme.panel === theme.panel && b.shadow === false);
      ok(f + ': plate outline matches the frame panel\'s outline',
         b.border === true && b.borderColor === theme.plate.color && b.borderW === theme.plate.width);
      ok(f + ': plate corners match the frame panel', b.radius === GEOM.tab.radius);
      ok(f + ': plate rises from below the screen and leaves the same way',
         scr.anim.in === 'fly' && scr.anim.out === 'fly' && scr.anim.angle === 90 && L.y + scr.anim.dist >= 1080);
    }
  }

  // Render each look on the OBS output page with everything switched on.
  for (const cfg of payloads) {
    const c = JSON.parse(JSON.stringify(cfg));
    c.elements.forEach(e => { e.visible = true; e.clearImmune = true; if (e.source.kind === 'live') e.source = { kind: 'manual' }; });
    const enc = Buffer.from(unescape(encodeURIComponent(JSON.stringify(c))), 'binary').toString('base64');
    const before = errors.length;
    const out = boot('http://localhost:7777/output#cfg=' + encodeURIComponent(enc));
    await sleep(400);
    const txt = out.window.document.body.textContent;
    ok(cfg.theme.panel + ': renders on the output page', /Luke 2:10-11/i.test(txt) && /Merry Christmas/.test(txt) && errors.length === before);
    out.window.close();
  }

  // Overlay scenes: the inline script must parse, and the settings block must be there.
  for (const f of ['welcome.html', 'closing.html', 'snowfall.html', 'frame.html']) {
    const src = fs.readFileSync(path.join(OVL_DIR, f), 'utf8');
    const m = src.match(/<script>([\s\S]*)<\/script>/);
    const chk = path.join(tmp, f + '.js');
    fs.writeFileSync(chk, m ? m[1] : 'syntax error(');
    let parsed = true; try { execFileSync('node', ['--check', chk], { stdio: 'pipe' }); } catch (e) { parsed = false; }
    ok(f + ': script parses', parsed);
    ok(f + ': no color-mix() (older OBS builds cannot render it)', !/color-mix\(/.test(src));
  }

  ok('nothing threw', errors.length === 0);
  console.log('\nCHRISTMAS-LOOKS RESULT  pass=' + pass + '  fail=' + fail +
              '  ERRORS=' + (errors.length ? errors.slice(0, 3).join(' | ') : 'NONE'));
  process.exit(fail ? 1 : 0);
})();
