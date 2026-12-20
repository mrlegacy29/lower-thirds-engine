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
//   - the framed looks' scripture plate is a piece of overlays/christmas/frame.html: its
//     art is the frame's own mode=plate render (looks/christmas/plates/<style>.svg, stamped
//     with a hash of frame.html so a stale render fails here), embedded byte-for-byte,
//     laid out on exactly the box the frame cut it from, and it docks on the bottom edge;
//   - every look has a Refined twin (<name>-refined.json): the same boxes, panels in
//     frame.html's REFINED_STYLES colours (a shade deeper than classic), a slim gold rule
//     and no outline; the framed ones carry the refined plate (plates/<style>-refined.svg),
//     cut from frame.html?tone=refined and just as current;
//   - every look has a Song lyric layer (a Text layer on the live slide, centred, shipping
//     off), on the plate's lane in the framed looks, in the plate's own colours;
//   - the two palettes also come text only (<palette>[-framed]-text.json): no panel, border
//     or rule, only a soft shadow behind the words, the framed ones on the frame's lanes;
//   - frame.html draws one border for every scene (no lyrics panel any more), Classic unless
//     tone=refined asks otherwise;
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
// A Song lyric is a Text layer: its lines come from ProPresenter's slide, so a text layer keeps
// its line breaks (it used to run "Silent night, holy night All is calm" into one line).
ok('lt.html: a text layer keeps its line breaks (.t-text white-space: pre-line)', /\.t-text\{white-space:pre-line\}/.test(html));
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
  const CLASSIC = ['candlelight-framed.json', 'candlelight.json', 'evergreen-gold-framed.json', 'evergreen-gold.json',
     'frame-candycane.json', 'frame-lights.json', 'frame-ornaments-emerald.json', 'frame-ornaments-midnight.json',
     'frame-ornaments-onyx.json', 'frame-ornaments-royal.json', 'frame-ornaments-snow.json', 'frame-ornaments.json',
     'frame-santa.json', 'frame-tinsel.json',
     'candlelight-text.json', 'candlelight-framed-text.json', 'evergreen-gold-text.json', 'evergreen-gold-framed-text.json'];
  const twin = (f) => f.replace(/\.json$/, '-refined.json');
  ok('both palettes (plain and framed, plated and text only), all five decorated frames and the ornaments colourways are present, each with its Refined twin',
     JSON.stringify(files) === JSON.stringify(CLASSIC.concat(CLASSIC.map(twin)).sort()));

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
  const REFINED_STYLES = Function('return ' + frameSrc.match(/const REFINED_STYLES = (\{[\s\S]*?\n\});/)[1])();
  // Which frame style each framed look is built for, and in which tone.
  const isRefined = (f) => /-refined\.json$/.test(f);
  const styleOf = (f) => { f = f.replace(/-refined\.json$/, '.json');
    return f.startsWith('frame-') ? f.slice(6, -5) : /candlelight/.test(f) ? 'candlelight' : 'evergreen'; };
  ok('frame.html gives every style a refined colour (glass, band and accent)',
     JSON.stringify(Object.keys(REFINED_STYLES)) === JSON.stringify(Object.keys(FRAME_STYLES)) &&
     Object.values(REFINED_STYLES).every(r => ['glass', 'band', 'accent'].every(k => /^#[0-9a-f]{6}$/.test(r[k]))));
  ok('frame.html is Classic unless tone=refined asks, and Classic draws exactly as before',
     /const TONE = q\.get\("tone"\) === "refined" \? "refined" : "classic";/.test(frameSrc) &&
     frameSrc.includes('(REFINED ? drawRefined : DRAW[STYLE])()') && /const CSPOT = REFINED \? RSPOT : SPOT;/.test(frameSrc));
  ok('the refined frame has no crest, badge or bow: logo=crest goes to a corner, in a plain ring',
     /const RLOGO = LOGO === "crest" \? "bottomleft" : LOGO;/.test(frameSrc) && /function rCoinRing\(sp\)/.test(frameSrc) &&
     !/BADGE|bow\(|crest\(/.test(frameSrc.slice(frameSrc.indexOf('function rCoinRing'), frameSrc.indexOf('function drawRefined'))));
  ok('frame.html exposes its geometry', GEOM && GEOM.plate && GEOM.band > 0 && GEOM.plate.margin > 0);
  ok('frame.html has no lyrics panel: every scene draws the same border',
     !/GEOM\.tab|const lyrics\b|mode"\) === "lyrics"/.test(frameSrc));
  const { frameHash, TONES, plateName } = require(path.join(ROOT, 'tools', 'render-christmas-plates.js'));
  const HASH = frameHash(frameSrc);
  const PLATE_DIR = path.join(LOOK_DIR, 'plates');
  const plateFile = (s) => path.join(PLATE_DIR, s + '.svg');
  ok('the plate tool cuts both tones', JSON.stringify(TONES) === '["classic","refined"]' && plateName('santa', 'classic') === 'santa' &&
     plateName('santa', 'refined') === 'santa-refined');
  const allPlates = Object.keys(FRAME_STYLES).flatMap(s => TONES.map(t => plateName(s, t)));
  const noArt = allPlates.filter(s => !fs.existsSync(plateFile(s)));
  ok('every frame style has a rendered scripture plate in both tones' + (noArt.length ? ' — missing: ' + noArt.join(',') : ''), noArt.length === 0);
  const stale = allPlates.filter(s => fs.existsSync(plateFile(s)) && !fs.readFileSync(plateFile(s), 'utf8').includes('#' + HASH));
  ok('the plate renders are current with frame.html (else run tools/render-christmas-plates.js)' +
     (stale.length ? ' — stale: ' + stale.join(',') : ''), stale.length === 0);
  // The refined plates are the style's glass, trimmed like the frame, with a little holly:
  // nothing twinkles, no velvet or bow, and a fraction of the busiest classic plates' weight.
  const busy = Object.keys(FRAME_STYLES).filter(s => { const t = fs.existsSync(plateFile(s + '-refined')) ? fs.readFileSync(plateFile(s + '-refined'), 'utf8') : '';
    return !t || /class="tw"|url\(#goldV\)|url\(#vel\)|url\(#satin/.test(t) || !t.includes('url(#rGlass)') || !t.includes('url(#holly)') || t.length > 40000; });
  ok('the refined plates are glass with a trim and a little holly, nothing more' + (busy.length ? ' — not: ' + busy.join(',') : ''), busy.length === 0);
  const undrawn = Object.keys(FRAME_STYLES).filter(k => !new RegExp('\\n\\s+"?' + k + '"?\\(\\)\\s*\\{').test(frameSrc));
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
    // The carols: a Song is a Text layer on the live slide, centred, shipping off.
    {
      const song = byType('text'), rawSong = raw.config.elements.find(e => e.type === 'text');
      ok(f + ': has a Song lyric layer on the live slide, centred, shipping OFF', !!song && song.name === 'Song lyric' &&
         song.source.kind === 'live' && song.visible === false && song.box.align === 'center' &&
         /Silent night/.test(song.content.text) && song.style.text.maxLines === 2 && song.style.text.size >= 34);
      ok(f + ': a long verse of a carol shrinks to fit rather than being cut off', !!rawSong && !!rawSong.fit && rawSong.fit.on === true && rawSong.fit.min >= 50);
      ok(f + ': the song sits along the foot of the screen', !!rawSong && rawSong.layout.y >= 800 && rawSong.layout.y + rawSong.layout.h >= 1000 &&
         Math.abs(rawSong.layout.x + rawSong.layout.w / 2 - 960) <= 1);
    }
    // Text only: no panel, border, rule or box shadow - only the soft shadow behind the words.
    if (/-text(-refined)?\.json$/.test(f)) {
      const boxed = raw.config.elements.filter(e => e.box);
      const shadowOf = (e) => { const m = /^data:image\/svg\+xml;base64,(.+)$/.exec(e.box.mediaSrc || ''); return m ? Buffer.from(m[1], 'base64').toString('utf8') : ''; };
      ok(f + ': is named text only', /Text only(, Refined)?\)$/.test(raw.name));
      ok(f + ': text only - every layer is words with no panel, border, rule or box shadow', boxed.length >= 6 &&
         boxed.every(e => e.box.style === 'minimal' && e.box.opacity === 0 && !e.box.border && !e.box.accent && !e.box.shadow));
      ok(f + ': text only - a soft shadow in the palette\'s own dark colour sits behind the words, and can be turned down', boxed.every(e =>
         /<mask /.test(shadowOf(e)) && !/<filter/.test(shadowOf(e)) && shadowOf(e).includes(cfg.theme.panel) && e.box.mediaFit === 'stretch' && e.box.mediaOpacity === 1));
      if (/-framed-text/.test(f)) {
        const P = GEOM.plate, L = byType('scripture').layout;
        ok(f + ': framed text only - the verse keeps the plate\'s lane, clear of the bottom band', L.x === P.x - P.margin && L.y === P.top - P.margin &&
           L.y + L.h === 1080 && byType('scripture').box.valign === 'bottom' && byType('scripture').box.padY >= GEOM.band + 12);
        const hits = cfg.elements.filter(e => e.type !== 'scripture' && e.type !== 'text').filter(e => { const o = e.layout;
          return o.x < L.x + L.w && o.x + o.w > L.x && o.y < L.y + L.h && o.y + o.h > L.y; }).map(e => e.type);
        ok(f + ': framed text only - the other layers stay clear of that lane' + (hits.length ? ' — ' + hits.join(',') : ''), hits.length === 0);
      }
    }
    // The layers that ship ON never land on each other. Two did: in the plain looks the name
    // bar sat inside the verse plate's box, so "Pastor Name" was painted over the scripture;
    // in the framed ones the reference list ended on the name bar's line, so two or more
    // readings ran down under it. Now: verse plate, name bar on it, readings above, title on top.
    {
      const on = cfg.elements.filter(e => e.visible !== false);
      const clash = [];
      on.forEach((a, i) => on.slice(i + 1).forEach(b => { const p = a.layout, q = b.layout;
        if (p.x < q.x + q.w && p.x + p.w > q.x && p.y < q.y + q.h && p.y + p.h > q.y) clash.push(a.type + '/' + b.type); }));
      ok(f + ': the layers that ship on don\'t overlap' + (clash.length ? ' — ' + clash.join(',') : ''), clash.length === 0);
      const hl = byType('history').layout, nl = byType('name').layout, sl = byType('scripture').layout;
      ok(f + ': stacked top to bottom: readings, name bar, verse plate',
         hl.y + hl.h <= nl.y && nl.y + nl.h <= sl.y);
      // 262px holds the heading and five readings at these sizes (checked on the output page)
      ok(f + ': the reading list has room for the five readings it keeps',
         hl.h >= 262 && byType('history').content.max <= 5);
    }
    ok(f + ': no ProPresenter connection is carried in', !('conn' in res.payload.config) || !res.payload.config.conn.host);

    // Refined: the classic twin's boxes, a shade deeper. Every plated element has a slim gold
    // rule and no outline; the theme is frame.html's refined colour.
    if (isRefined(f)) {
      const r = REFINED_STYLES[styleOf(f)], classic = JSON.parse(fs.readFileSync(path.join(LOOK_DIR, f.replace(/-refined\.json$/, '.json')), 'utf8'));
      ok(f + ': is the Refined twin of ' + f.replace(/-refined/, ''), !!r && /Refined\)$/.test(raw.name) &&
         raw.name.replace(/ \(Refined\)$|, Refined\)$/, (m) => m[0] === ',' ? ')' : '') === classic.name);
      ok(f + ': same boxes as its classic twin (switching tone moves nothing)',
         JSON.stringify(raw.config.elements.map(e => [e.id, e.type, e.layout])) === JSON.stringify(classic.config.elements.map(e => [e.id, e.type, e.layout])));
      ok(f + ': theme is frame.html\'s refined glass and accent', !!r && cfg.theme.panel === r.glass && cfg.theme.accent === r.accent);
      // (Text only has no panels; a framed song stands in for the plate, in its colours.)
      const plated = raw.config.elements.filter(e => e.box && !e.box.mediaSrc && !(e.type === 'text' && /-framed|^frame-/.test(f)));
      if (!/-text-refined\.json$/.test(f))
      ok(f + ': every panel has a slim gold rule and no outline', plated.length >= 4 &&
         plated.every(e => e.box.opacity < 0.94 && e.box.border === false && (!e.box.accent || e.box.accentW <= 3)));
    }

    if (/-framed(-refined)?\.json$|^frame-/.test(f)) {
      const scr = byType('scripture'), L = scr.layout, b = scr.box, P = GEOM.plate;
      const style = styleOf(f), theme = FRAME_STYLES[style], R = isRefined(f), art0 = R ? style + '-refined' : style;
      ok(f + ': is built for a style frame.html draws', !!theme);
      if (!theme) continue;
      // The element's box is exactly the piece frame.html cut out: the plate plus the margin
      // its trim overhangs, standing on the bottom edge of the screen.
      ok(f + ': plate box is the box the frame cut the plate from',
         L.x === P.x - P.margin && L.y === P.top - P.margin && L.w === P.w + 2 * P.margin && L.y + L.h === 1080);
      ok(f + ': plate top clears the frame band', L.y > GEOM.band && P.top + 60 < 1080 - GEOM.band);
      // Its picture is the frame's own render, byte for byte.
      const pre = 'data:image/svg+xml;base64,';
      const art = typeof b.mediaSrc === 'string' && b.mediaSrc.startsWith(pre) ? Buffer.from(b.mediaSrc.slice(pre.length), 'base64').toString('utf8') : '';
      ok(f + ': plate picture is the frame\'s ' + art0 + ' plate render',
         b.mediaType === 'image' && b.mediaFit === 'stretch' && fs.existsSync(plateFile(art0)) && art === fs.readFileSync(plateFile(art0), 'utf8'));
      const svg = (art.match(/<svg [^>]*>/) || [''])[0];
      ok(f + ': plate render is cut to the element box (no stretching)',
         svg.includes(`width="${L.w}"`) && svg.includes(`height="${L.h}"`) && svg.includes(`viewBox="${L.x} ${L.y} ${L.w} ${L.h}"`));
      ok(f + ': plate render is current with frame.html', art.includes('#' + HASH));
      if (R) {
        const r = REFINED_STYLES[style];
        ok(f + ': plate render is the refined glass standing on its band', art.includes(r.glass) && art.includes(r.band) &&
           cfg.theme.panel === r.glass);
      } else
      ok(f + ': plate render uses the frame\'s panel and outline colours',
         art.includes(theme.panelTop || theme.panel) && art.includes(theme.plate.color) && cfg.theme.panel === theme.panel);
      // The engine adds nothing of its own around the picture.
      ok(f + ': engine draws no box, border, shadow or accent over the picture',
         b.opacity === 1 && b.border === false && b.shadow === false && b.accent === false && b.radius === 0);
      // The verse sits at the foot of the plate, inside its trim: padded in from the sides,
      // and clear of the border's bottom band with a little room to spare.
      ok(f + ': text sits at the foot of the plate, clear of the bottom border',
         b.valign === 'bottom' && b.padX >= P.margin + 40 && b.padY >= GEOM.band + 12 && L.y + b.padY >= P.top);
      // Cameras: with a verse up the shot must still read, so the plate is a low strip along
      // the bottom - 224px, 30% shorter than the first 320px plate.
      ok(f + ': plate is a low strip along the bottom of the screen', 1080 - P.top <= 224);
      // Longer verses: three lines of body plus the reference line (about 1.75x the reference
      // size with its gap) fit between the bottom padding and the plate's top trim (20px under
      // its edge), so the clamp, not the plate edge, is what limits a verse - at a readable size.
      const body = scr.style.body, refH = scr.style.ref.size * 1.75;
      ok(f + ': plate holds a three-line verse at a readable size',
         body.maxLines >= 3 && body.size >= 30 && (1080 - b.padY) - (P.top + 20) >= refH + body.maxLines * body.size * body.lh);
      // The song takes the plate's place when the carols are on: the plate's own lane, its own
      // colours and outline, rising out of the bottom border - without carrying its art twice.
      {
        const sg = byType('text'), sl = sg.layout, sb = sg.box, C = R ? REFINED_STYLES[style] : theme;
        ok(f + ': the song stands where the plate stands, its top corners on screen and its foot past the bottom',
           sl.x === P.x && sl.w === P.w && sl.y === P.top && sl.y + sl.h > 1080 && sb.radius === P.radius &&
           sg.anim.in === 'fly' && sg.anim.angle === 90 && sl.y + sg.anim.dist >= 1080);
        ok(f + ': the song wears the plate\'s own colours and outline, and no second copy of its picture',
           !sb.mediaSrc && sb.opacity === 1 && sb.border === true && sb.fill2 === (R ? C.glass : C.panel) &&
           sb.borderColor === (R ? (C.edge || C.accent) : C.plate.color));
        ok(f + ': the song\'s words sit above the bottom band', sb.valign === 'bottom' && sl.y + sl.h - sb.padY <= 1080 - GEOM.band - 8);
      }
      // Nothing else in the look lands on the plate (the song, off, is the plate's stand-in).
      const hits = cfg.elements.filter(e => e !== scr && e.type !== 'text').filter(e => {
        const o = e.layout;
        return o.x < L.x + L.w && o.x + o.w > L.x && o.y < L.y + L.h && o.y + o.h > L.y;
      }).map(e => e.type);
      ok(f + ': the other layers stay clear of the plate' + (hits.length ? ' — ' + hits.join(',') : ''), hits.length === 0);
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

  // The church medallion: one shared script (overlays/christmas/medallion.js) that the frame
  // and both slates load from their own folder. It carries the mark itself, so it works offline.
  {
    const med = fs.readFileSync(path.join(OVL_DIR, 'medallion.js'), 'utf8');
    const chk = path.join(tmp, 'medallion.check.js');
    fs.writeFileSync(chk, med);
    let parsed = true; try { execFileSync('node', ['--check', chk], { stdio: 'pipe' }); } catch (e) { parsed = false; }
    ok('medallion.js parses', parsed);
    ok('medallion.js embeds the mark and offers the black and white finishes',
       /const MASK = "data:image\/png;base64,[A-Za-z0-9+/=]{4000,}"/.test(med) && /\bblack: \{/.test(med) && /\bwhite: \{/.test(med));
    ok('medallion.js falls back to a flat coin without WebGL, and holds still for reduced motion',
       /function flatPainter/.test(med) && /prefers-reduced-motion/.test(med));
    for (const f of ['frame.html', 'welcome.html', 'closing.html'])
      ok(f + ': loads the medallion from its own folder',
         /<script src="medallion\.js"><\/script>/.test(fs.readFileSync(path.join(OVL_DIR, f), 'utf8')));
    ok('frame.html sets the medallion in a bottom-left corner badge on every style, and greets from Victory World Outreach only with it on the crest',
       frameSrc.includes('"Merry Christmas from Victory World Outreach"') && /\? q\.get\("logo"\) : "bottomleft";/.test(frameSrc) &&
       /FAMILY === "ornaments" \|\| CORNER_LOGO \? "Merry Christmas" :/.test(frameSrc));
    ok('every frame style offers the seal, wreath and poinsettia badges (seal by default), the plain frames in gold line',
       /const BADGES = \["wreath", "poinsettia", "seal"\];/.test(frameSrc) && /\? q\.get\("badge"\) : "seal";/.test(frameSrc) &&
       ['BADGE_DRAW', 'PLAIN_BADGE'].every(set => { const i = frameSrc.indexOf('const ' + set + ' = {');
         return i > 0 && ['wreath(sp){', 'poinsettia(sp){', 'seal(sp){'].every(k => frameSrc.indexOf(k, i) > i); }) &&
       /CORNER_LOGO \? \(PLAIN_STYLE \? PLAIN_BADGE : BADGE_DRAW\)\[BADGE\]\(sp\)/.test(frameSrc) &&
       frameSrc.includes('VICTORY WORLD OUTREACH'));
    // The medallion turns slowly and alike everywhere: one speed, set in medallion.js, that
    // neither the frame nor the slates override.
    const turnS = +((med.match(/const TURN = (\d+);/) || [])[1] || 0);
    ok('the medallion turns slowly (one shared speed, ' + turnS + 's a turn) on the frame and both slates',
       turnS >= 20 && /opts\.turn == null \? TURN :/.test(med) && /\? \(window\.Medallion && Medallion\.TURN\) \|\| 30 :/.test(frameSrc) &&
       ['welcome.html', 'closing.html'].every(f => !/turn:/.test(fs.readFileSync(path.join(OVL_DIR, f), 'utf8'))));
    // Behind the coin the well is see-through: the badge is cut away inside the ring and only a
    // light tint stays, so the picture shows through as the coin turns edge-on.
    const well = +((frameSrc.match(/const WELL = ([\d.]+);/) || [])[1] || 1);
    ok('the medallion\'s well is see-through (badge cut away, a ' + Math.round(well * 100) + '% tint)',
       well > 0 && well <= 0.5 && /<g filter="url\(#sh\)" mask="url\(#well\)">/.test(frameSrc) && /fill="url\(#recess\)" opacity="\$\{WELL\}"/.test(frameSrc));
    ok('a corner badge keeps the moving bulbs, glints and sparkles off it',
       (frameSrc.match(/clearOfBadge\(/g) || []).length >= 3);
    ok('frame.html offers every medallion spot',
       ['crest', 'topleft', 'topright', 'bottomleft', 'bottomright', 'plate', 'none'].every(k => frameSrc.includes('"' + k + '"')));
    ok('both slates name the church', /church: +"Victory World Outreach"/.test(fs.readFileSync(path.join(OVL_DIR, 'welcome.html'), 'utf8')) &&
       /thanks: +"Victory World Outreach"/.test(fs.readFileSync(path.join(OVL_DIR, 'closing.html'), 'utf8')));
  }

  // Overlay scenes: the inline script must parse, and the settings block must be there.
  for (const f of ['welcome.html', 'closing.html', 'snowfall.html', 'frame.html',
                   'countdown.html', 'preservice.html', 'candlelight.html', 'postservice.html']) {
    const src = fs.readFileSync(path.join(OVL_DIR, f), 'utf8');
    const m = src.match(/<script>([\s\S]*)<\/script>/);
    const chk = path.join(tmp, f + '.js');
    fs.writeFileSync(chk, m ? m[1] : 'syntax error(');
    let parsed = true; try { execFileSync('node', ['--check', chk], { stdio: 'pipe' }); } catch (e) { parsed = false; }
    ok(f + ': script parses', parsed);
    ok(f + ': no color-mix() (older OBS builds cannot render it)', !/color-mix\(/.test(src));
  }

  // The Christmas Eve slates share slate.js and slate.css: both parse/load, and avoid what
  // older OBS builds can't draw.
  {
    const sj = fs.readFileSync(path.join(OVL_DIR, 'slate.js'), 'utf8'), sc = fs.readFileSync(path.join(OVL_DIR, 'slate.css'), 'utf8');
    const chk = path.join(tmp, 'slate.check.js'); fs.writeFileSync(chk, sj);
    let parsed = true; try { execFileSync('node', ['--check', chk], { stdio: 'pipe' }); } catch (e) { parsed = false; }
    ok('slate.js parses', parsed);
    ok('slate.css and slate.js use no color-mix()', !/color-mix\(/.test(sc) && !/color-mix\(/.test(sj));
    for (const f of ['countdown.html', 'preservice.html', 'candlelight.html', 'postservice.html']) {
      const src = fs.readFileSync(path.join(OVL_DIR, f), 'utf8');
      ok(f + ': loads slate.css and slate.js from its own folder', /<link rel="stylesheet" href="slate\.css">/.test(src) && /<script src="slate\.js"><\/script>/.test(src));
    }
    ok('the slates that carry the medallion load it from their own folder', ['countdown.html', 'preservice.html', 'postservice.html'].every(f =>
       /<script src="medallion\.js"><\/script>/.test(fs.readFileSync(path.join(OVL_DIR, f), 'utf8'))));
    ok('the slates\' edge frames are frame.html\'s own styles', JSON.stringify(Function(sj.match(/const FRAMES = (\[[\s\S]*?\]);/)[0] + '; return FRAMES;')().slice().sort()) ===
       JSON.stringify(Object.keys(FRAME_STYLES).sort()));
  }

  ok('nothing threw', errors.length === 0);
  console.log('\nCHRISTMAS-LOOKS RESULT  pass=' + pass + '  fail=' + fail +
              '  ERRORS=' + (errors.length ? errors.slice(0, 3).join(' | ') : 'NONE'));
  process.exit(fail ? 1 : 0);
})();
