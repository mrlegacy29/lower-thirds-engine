// Bundled packs: the seasonal looks and OBS scenes that ship INSIDE the app.
//
// relay.js serves looks/<pack>/*.json and overlays/<pack>/* (so OBS points at
// http://localhost:7777/overlays/... and an app update delivers new ones), and the console's
// "Ready-made packs" panel loads a pack's looks and builds the OBS address for its scenes.
//
// Pinned here:
//   - the routes serve exactly the pack files and nothing else: no traversal in any
//     spelling, no other file types, no plates, no manifest;
//   - an overlay page is served SANDBOXED (an opaque origin: it can't read the console's
//     localStorage or write /config as the console), while medallion.js still loads for it;
//   - a missing or broken pack folder never breaks the relay;
//   - the Christmas manifest only offers values its pages accept, every scene offers both
//     tones (Classic first, the default), and every frame style has a matching look file in
//     each tone;
//   - the panel: loads a look into Preview (keeping the ProPresenter connection), adds the
//     pack to the presets without duplicating on a second click, builds the OBS address
//     from the choices (hiding the ones that don't apply), loads the Refined look when the
//     tone is Refined, keeps text-field focus, warns
//     on a bad start time, and says what to do from a file:// copy or a dead relay;
//   - the installer ships the pack folders.
const http = require('http');
const fs = require('fs'), path = require('path'), os = require('os');
const { JSDOM } = require('jsdom');
const relay = require('../relay');
const ROOT = path.join(__dirname, '..');
const HTML_FILE = path.join(ROOT, 'lt.html');
const html = fs.readFileSync(HTML_FILE, 'utf8');
const LOOK_DIR = path.join(ROOT, 'looks', 'christmas');
const OVL_DIR = path.join(ROOT, 'overlays', 'christmas');

let pass = 0, fail = 0;
const ok = (n, c) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < (ms || 15000);) { let x = false; try { x = f(); } catch (e) {} if (x) return true; await sleep(20); } return false; };      // (a busy computer takes its time: wait for the thing, not the clock)
const errors = [];

function get(port, p, headers) {
  return new Promise((res, rej) => {
    const r = http.request({ host: '127.0.0.1', port, path: p, method: 'GET', headers: headers || {} }, (x) => {
      const bufs = []; x.on('data', d => bufs.push(d));
      x.on('end', () => res({ status: x.statusCode, body: Buffer.concat(bufs).toString('utf8'), headers: x.headers }));
    });
    r.on('error', rej); r.end();
  });
}
async function listen(htmlFile) {
  const s = relay.createServer(htmlFile);
  await new Promise(r => s.listen(0, '127.0.0.1', r));
  return s;
}

// The console in jsdom, with fetch answered by a REAL relay (the page thinks it is on :7777).
function bootConsole(port, opts) {
  opts = opts || {};
  const log = { fetched: [], confirms: [], alerts: [], copied: [] };
  log.confirmAnswer = true;
  const dom = new JSDOM(html, {
    url: opts.url || 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      if (opts.memoryStorage) {   // jsdom refuses localStorage on file://; browsers allow it
        const mem = {};
        const st = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); },
                     removeItem: k => { delete mem[k]; }, clear: () => {}, key: () => null, get length() { return Object.keys(mem).length; } };
        Object.defineProperty(w, 'localStorage', { configurable: true, get: () => st });
      }
      for (const k in (opts.seed || {})) w.localStorage.setItem(k, opts.seed[k]);
      w.ltToday = '12-20'; w.ResizeObserver = class { observe() {} };      // (out of season, a pack is at the bottom under a heading)
      w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0);
      w.confirm = (m) => { log.confirms.push(String(m)); return log.confirmAnswer; };
      w.alert = (m) => { log.alerts.push(String(m)); };
      w.open = () => null;
      w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      Object.defineProperty(w.navigator, 'clipboard', { configurable: true,
        value: { writeText: (t) => { log.copied.push(String(t)); return Promise.resolve(); } } });
      w.fetch = (u, o) => {
        const s = String(u); log.fetched.push(s);
        const m = /^http:\/\/localhost:7777(\/(?:packs|looks\/|overlays\/).*)$/.exec(s);
        if (!m) return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}), text: () => Promise.resolve('{}') });
        if (opts.deadRelay) return Promise.reject(new TypeError('Failed to fetch'));
        return get(port, m[1]).then(r => ({ ok: r.status >= 200 && r.status < 300, status: r.status,
          json: () => Promise.resolve(JSON.parse(r.body)), text: () => Promise.resolve(r.body) }));
      };
      w.console.error = (...a) => errors.push(a.join(' ')); w.onerror = (m) => errors.push(String(m));
    }
  });
  return { dom, W: dom.window, D: dom.window.document, log };
}
// The Ready-made packs section lists every pack the app ships, one block each (.grp, headed by
// the pack's name). This suite drives the Christmas block; packIn() reaches any other.
const packsSection = (D) => [...D.querySelectorAll('details.sec')].find(x => /Ready-made packs/.test(x.querySelector('summary')?.textContent || ''));
const packIn = (D, name) => { const s = packsSection(D);
  const at = () => s && [...s.querySelectorAll('.pk-blk')].find(g => (g.querySelector('.pk-h .t') || {}).textContent === name), g = at(), h = g && g.querySelector('.pk-h[aria-expanded="false"]'); if (h) { h.click(); return at(); } return g; };      // one pack at a time is open
const packSec = (D) => packIn(D, 'Christmas') || packsSection(D);
const byPk = (D, k) => packSec(D) && packSec(D).querySelector('[data-pk="' + k + '"]');
const urlOf = (D) => { const i = packSec(D) && packSec(D).querySelector('input.pk-url'); return i ? i.value : ''; };
function choose(W, D, k, v) { const s = byPk(D, k); s.value = v; s.dispatchEvent(new W.Event('change')); }
function type(W, D, k, v) { const i = byPk(D, k); i.value = v; i.dispatchEvent(new W.Event('input')); return i; }
const lsJSON = (W, k) => { try { return JSON.parse(W.localStorage.getItem(k)); } catch (e) { return null; } };

(async () => {
  /* ================================ relay routes ================================ */
  const server = await listen(HTML_FILE);
  const port = server.address().port;
  {
    const r = await get(port, '/packs');
    let j = null; try { j = JSON.parse(r.body); } catch (e) {}
    ok('/packs answers JSON', r.status === 200 && /application\/json/.test(r.headers['content-type']) && j && Array.isArray(j.packs));
    const xm = j && j.packs.find(p => p.id === 'christmas');
    const lookFiles = fs.readdirSync(LOOK_DIR).filter(f => f.endsWith('.json')).sort();
    ok('/packs lists the Christmas pack by its manifest name', !!xm && xm.name === 'Christmas' && xm.about.length > 0);
    ok('/packs lists every Christmas look file, each with its own name',
       !!xm && JSON.stringify(xm.looks.map(l => l.file)) === JSON.stringify(lookFiles) &&
       xm.looks.every(l => l.name === JSON.parse(fs.readFileSync(path.join(LOOK_DIR, l.file), 'utf8')).name));
    ok('/packs lists the nine OBS scenes, in service order', !!xm && xm.scenes.map(s => s.file).join() === 'frame.html,preservice.html,welcome.html,countdown.html,corner.html,candlelight.html,postservice.html,closing.html,snowfall.html');
    ok('every pack\'s description fits the 400 characters /packs gives it (never cut mid-sentence)',
       !!j && j.packs.length >= 3 && j.packs.every(p => { const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'overlays', p.id, 'pack.json'), 'utf8')); return m.about.length <= 400 && p.about === m.about; }));
    // The New Year's Eve pack rides the same routes (test/newyear_test.js checks its content).
    const ny = j && j.packs.find(p => p.id === 'newyear');
    const nyFiles = fs.readdirSync(path.join(ROOT, 'looks', 'newyear')).filter(f => f.endsWith('.json')).sort();
    ok('/packs lists the New Year\'s Eve pack after Christmas, with its 30 looks and eleven scenes', !!ny && ny.name === "New Year's Eve" &&
       j.packs.findIndex(p => p.id === 'christmas') < j.packs.findIndex(p => p.id === 'newyear') &&
       JSON.stringify(ny.looks.map(l => l.file)) === JSON.stringify(nyFiles) && nyFiles.length === 30 && ny.scenes.length === 11);
    for (const f of ['frame.html', 'midnight.html', 'countdown.html', 'preservice.html', 'postservice.html', 'backdrop.html', 'celebrate.html', 'corner.html',
      'yearflip.html', 'cannons.html', 'balloons.html']) {
      const x = await get(port, '/overlays/newyear/' + f);
      ok('serves overlays/newyear/' + f + ', sandboxed', x.status === 200 && /sandbox allow-scripts/.test(x.headers['content-security-policy'] || ''));
    }
    for (const [f, t] of [['slate.js', /javascript/], ['sky.js', /javascript/], ['fireworks.js', /javascript/], ['medallion.js', /javascript/], ['slate.css', /^text\/css/]]) {
      const x = await get(port, '/overlays/newyear/' + f);
      ok('serves overlays/newyear/' + f, x.status === 200 && t.test(x.headers['content-type'] || ''));
    }
    ok('serves a New Year look', (await get(port, '/looks/newyear/royal-framed.json')).status === 200);
  }
  {
    const r = await get(port, '/overlays/christmas/frame.html?style=santa');
    const csp = String(r.headers['content-security-policy'] || '');
    ok('an overlay page is served as HTML', r.status === 200 && /^text\/html/.test(r.headers['content-type']) &&
       r.body === fs.readFileSync(path.join(OVL_DIR, 'frame.html'), 'utf8'));
    ok('an overlay page is SANDBOXED: scripts run, but as an opaque origin',
       /(^|;)\s*sandbox allow-scripts\s*(;|$)/.test(csp) && !/allow-same-origin/.test(csp));
    ok('an overlay page is nosniff + no-cache', r.headers['x-content-type-options'] === 'nosniff' && /no-cache/.test(r.headers['cache-control'] || ''));
    const js = await get(port, '/overlays/christmas/medallion.js', { 'Sec-Fetch-Site': 'cross-site', Origin: 'null' });
    ok('medallion.js loads for the sandboxed page (cross-site, Origin null)', js.status === 200 &&
       /^text\/javascript/.test(js.headers['content-type']) && js.body === fs.readFileSync(path.join(OVL_DIR, 'medallion.js'), 'utf8'));
    for (const f of ['welcome.html', 'closing.html', 'snowfall.html', 'countdown.html', 'preservice.html', 'candlelight.html', 'postservice.html', 'corner.html']) {
      const x = await get(port, '/overlays/christmas/' + f);
      ok('serves overlays/christmas/' + f, x.status === 200 && /sandbox allow-scripts/.test(x.headers['content-security-policy'] || ''));
    }
    // The Christmas Eve slates' shared script and style load for the sandboxed pages too.
    for (const [f, type] of [['slate.js', /^text\/javascript/], ['slate.css', /^text\/css/]]) {
      const x = await get(port, '/overlays/christmas/' + f, { 'Sec-Fetch-Site': 'cross-site', Origin: 'null' });
      ok(f + ' loads for the sandboxed slates (cross-site, Origin null)', x.status === 200 && type.test(x.headers['content-type']) &&
         x.body === fs.readFileSync(path.join(OVL_DIR, f), 'utf8'));
    }
    const lk = await get(port, '/looks/christmas/frame-santa.json');
    ok('a look is served as JSON, byte for byte', lk.status === 200 && /application\/json/.test(lk.headers['content-type']) &&
       lk.headers['x-content-type-options'] === 'nosniff' && lk.body === fs.readFileSync(path.join(LOOK_DIR, 'frame-santa.json'), 'utf8'));
  }
  {
    const refused = [
      '/overlays/christmas/pack.json',            // the manifest is read through /packs only
      '/looks/christmas/plates/santa.svg',        // build inputs, not served
      '/looks/christmas/plates',
      '/overlays/christmas/..%2f..%2frelay.js',
      '/overlays/christmas/%2e%2e%2f%2e%2e%2frelay.js',
      '/overlays/christmas/%2e%2e',
      '/overlays/../relay.js',
      '/overlays/christmas/../../relay.js',
      '/looks/christmas/..%2f..%2fpackage.json',
      '/looks/../package.json',
      '/looks/christmas/%2e%2e%5c%2e%2e%5cpackage.json',
      '/overlays/christmas/..\\..\\relay.js',
      '/overlays/christmas/.hidden.js',
      '/overlays/christmas/frame.html/',
      '/overlays/christmas//frame.html',
      '/overlays/christmas/frame.exe',
      '/overlays/christmas/nope.html',
      '/overlays/nope/frame.html',
      '/overlays/.git/config',
      '/looks/christmas/frame-santa.json.bak',
      '/looks/christmas/frame-santa',
      '/looks/christmas',
      '/overlays/christmas',
      '/overlays/christmas/frame.html%00.js',
    ];
    const secrets = [fs.readFileSync(path.join(ROOT, 'relay.js'), 'utf8').slice(0, 200), '"devDependencies"'];
    for (const u of refused) {
      const r = await get(port, u);
      ok('refused: ' + u, r.status === 404 && !secrets.some(s => r.body.includes(s)));
    }
    const post = await new Promise((res) => {
      const r = http.request({ host: '127.0.0.1', port, path: '/overlays/christmas/frame.html', method: 'POST' }, x => { x.resume(); x.on('end', () => res(x.statusCode)); });
      r.end('x');
    });
    ok('a POST to an overlay is not served', post === 404);
  }
  server.close();

  /* ========================= a missing or broken pack folder ======================== */
  {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-packs-'));
    fs.writeFileSync(path.join(tmp, 'lt.html'), '<!doctype html><title>x</title>');
    let s = await listen(path.join(tmp, 'lt.html'));
    let r = await get(s.address().port, '/packs');
    ok('no looks/ or overlays/ folder: /packs is an empty list, not an error', r.status === 200 && JSON.parse(r.body).packs.length === 0);
    r = await get(s.address().port, '/overlays/christmas/frame.html');
    ok('no overlays/ folder: a scene is a plain 404', r.status === 404);
    s.close();

    fs.mkdirSync(path.join(tmp, 'looks', 'easter'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'overlays', 'easter'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'looks', 'Bad Name'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'looks', '.hidden'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'looks', 'Bad Name', 'a.json'), JSON.stringify({ kind: 'look', name: 'X', config: {} }));
    fs.writeFileSync(path.join(tmp, 'looks', '.hidden', 'a.json'), JSON.stringify({ kind: 'look', name: 'X', config: {} }));
    fs.writeFileSync(path.join(tmp, 'looks', 'easter', 'good.json'), JSON.stringify({ kind: 'look', name: 'Easter - Sunrise', config: { elements: [] } }));
    fs.writeFileSync(path.join(tmp, 'looks', 'easter', 'broken.json'), '{ not json');
    fs.writeFileSync(path.join(tmp, 'looks', 'easter', 'element.json'), JSON.stringify({ kind: 'element', element: {} }));
    fs.writeFileSync(path.join(tmp, 'overlays', 'easter', 'pack.json'), JSON.stringify({ name: 'Easter',
      scenes: [{ file: 'dawn.html', name: 'Dawn' }, { file: 'missing.html', name: 'Gone' }, { file: '../x.html' }, null, 5] }));
    fs.writeFileSync(path.join(tmp, 'overlays', 'easter', 'dawn.html'), '<p>dawn</p>');
    s = await listen(path.join(tmp, 'lt.html'));
    r = await get(s.address().port, '/packs');
    const pk = JSON.parse(r.body).packs;
    ok('a pack folder with a bad name is ignored', pk.length === 1 && pk[0].id === 'easter');
    ok('a broken look file is skipped, and a non-look file is not listed', pk[0].looks.length === 1 && pk[0].looks[0].file === 'good.json');
    ok('a manifest scene whose page is missing (or is not a plain name) is dropped', pk[0].scenes.length === 1 && pk[0].scenes[0].file === 'dawn.html');
    fs.writeFileSync(path.join(tmp, 'overlays', 'easter', 'pack.json'), '{ broken');
    r = await get(s.address().port, '/packs');
    ok('a broken manifest still lists the pack\'s looks', r.status === 200 && JSON.parse(r.body).packs[0].looks.length === 1 &&
       JSON.parse(r.body).packs[0].name === 'easter');
    s.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  /* ============================ the Christmas manifest ============================ */
  {
    const man = JSON.parse(fs.readFileSync(path.join(OVL_DIR, 'pack.json'), 'utf8'));
    const frameSrc = fs.readFileSync(path.join(OVL_DIR, 'frame.html'), 'utf8');
    const block = (name) => { const i = frameSrc.indexOf('const ' + name + ' = '); return frameSrc.slice(i, frameSrc.indexOf(';', i)); };
    const STYLES = [...block('STYLES').matchAll(/^\s+"?([a-z-]+)"?\s*:\s*\{/gm)].map(m => m[1]);
    const LOGOS = JSON.parse(block('LOGOS').replace(/^[^[]*/, ''));
    const BADGES = JSON.parse(block('BADGES').replace(/^[^[]*/, ''));
    ok('frame.html\'s own lists were read', STYLES.length === 12 && LOGOS.includes('bottomleft') && BADGES.includes('seal'));
    const opts = (sc, k) => ((sc.params.find(p => p.key === k) || {}).options || []).map(o => o[0]);
    const frame = man.scenes.find(s => s.file === 'frame.html');
    ok('the frame offers all twelve styles, and only real ones', opts(frame, 'style').length === 12 && opts(frame, 'style').every(s => STYLES.includes(s)));
    ok('the frame\'s medallion spots are real ones', opts(frame, 'logo').every(s => LOGOS.includes(s)));
    ok('the frame\'s settings are real ones', opts(frame, 'badge').length === BADGES.length && opts(frame, 'badge').every(s => BADGES.includes(s)));
    ok('the frame\'s coin is black or white', opts(frame, 'coin').join() === 'black,white');
    ok('every frame style has a matching look, and the file exists',
       opts(frame, 'style').every(s => frame.look.files[s] && fs.existsSync(path.join(LOOK_DIR, frame.look.files[s]))));
    // Both tones, everywhere: Classic first (the default), and every page understands both.
    ok('every scene offers the tone, Classic first and the default', man.scenes.every(sc => opts(sc, 'tone').join() === 'classic,refined' &&
       !sc.params.find(p => p.key === 'tone').default));
    ok('frame.html and snowfall.html read tone=refined, and default to classic',
       ['frame.html', 'snowfall.html'].every(f => fs.readFileSync(path.join(OVL_DIR, f), 'utf8').includes('q.get("tone") === "refined"')));
    const refinedFiles = ((frame.look.variant || {}).files || {}).refined || {};
    ok('the refined look map follows the tone', frame.look.variant && frame.look.variant.by === 'tone' &&
       Object.keys(frame.look.variant.files).join() === 'refined');
    ok('every frame style has a matching Refined look, and the file exists, named after its classic twin',
       opts(frame, 'style').every(s => refinedFiles[s] && fs.existsSync(path.join(LOOK_DIR, refinedFiles[s])) &&
         refinedFiles[s] === frame.look.files[s].replace(/\.json$/, '-refined.json')));
    ok('Refined has no badge setting: it shows only with the Classic tone',
       JSON.stringify(frame.params.find(p => p.key === 'badge').when.tone) === '["classic"]');
    ok('the "when" rules name real params and real values', man.scenes.every(sc => sc.params.every(p => !p.when ||
       Object.keys(p.when).every(k => { const q = sc.params.find(x => x.key === k); return q && p.when[k].every(v => opts(sc, k).includes(v)); }))));
    for (const f of ['welcome.html', 'closing.html']) {
      const src = fs.readFileSync(path.join(OVL_DIR, f), 'utf8');
      const i = src.indexOf('const SETTINGS = {'); const body = src.slice(i, src.indexOf('};', i));
      const SET = {}; for (const m of body.matchAll(/^\s+(\w+):\s+"([^"]*)"/gm)) SET[m[1]] = m[2];
      const sc = man.scenes.find(s => s.file === f);
      ok(f + ': every choice is one of the page\'s own settings', sc.params.every(p => p.key in SET));
      // The console leaves a text field out of the address when it equals the default, so the
      // manifest default MUST be the page's own default or that value would silently change.
      ok(f + ': each text default is the page\'s own default', sc.params.filter(p => !p.options).every(p => String(p.default || '') === SET[p.key]));
      ok(f + ': the page defaults to the classic tone and reads tone=refined', SET.tone === 'classic' && /S\.tone === "refined"/.test(src));
      ok(f + ': theme, coin and snow offer the page\'s values', opts(sc, 'theme').join() === 'evergreen,candlelight' &&
         opts(sc, 'coin').join() === 'black,white' && opts(sc, 'snow').join() === 'on,off');
    }
    // The Christmas Eve slates: their own settings, both tones (through slate.js), the frame
    // styles frame.html draws, full screen or see-through, and the panel's place only when
    // see-through.
    const slateSrc = fs.readFileSync(path.join(OVL_DIR, 'slate.js'), 'utf8');
    ok('slate.js reads tone=refined, bg=clear, place=lower and the frame styles', /S\.tone === "refined"/.test(slateSrc) &&
       /S\.bg === "clear"/.test(slateSrc) && /S\.place === "lower"/.test(slateSrc) && /FRAMES\.includes\(S\.frame\)/.test(slateSrc));
    for (const f of ['countdown.html', 'preservice.html', 'candlelight.html', 'postservice.html']) {
      const src = fs.readFileSync(path.join(OVL_DIR, f), 'utf8');
      const i = src.indexOf('const SETTINGS = {'); const body = src.slice(i, src.indexOf('};', i));
      const SET = {}; for (const m of body.matchAll(/^\s+(\w+):\s+"([^"]*)"/gm)) SET[m[1]] = m[2];
      const sc = man.scenes.find(s => s.file === f);
      ok(f + ': is in the manifest', !!sc);
      if (!sc) continue;
      ok(f + ': every choice is one of the page\'s own settings', sc.params.every(p => p.key in SET));
      ok(f + ': each text default is the page\'s own default', sc.params.filter(p => !p.options).every(p => String(p.default || '') === SET[p.key]));
      ok(f + ': the page defaults to the classic tone, full screen, no frame, and runs on slate.js', SET.tone === 'classic' && SET.bg === 'full' &&
         SET.frame === 'none' && SET.place === 'center' && /Slate\.settings\(SETTINGS\)/.test(src) && /Slate\.setup\(\)/.test(src));
      ok(f + ': offers full screen or see-through, and the panel\'s place only when see-through', opts(sc, 'bg').join() === 'full,clear' &&
         opts(sc, 'place').join() === 'center,lower' && JSON.stringify(sc.params.find(p => p.key === 'place').when) === '{"bg":["clear"]}');
      ok(f + ': offers no edge frame, or any style frame.html draws', opts(sc, 'frame')[0] === 'none' &&
         JSON.stringify(opts(sc, 'frame').slice(1)) === JSON.stringify(opts(frame, 'style')));
      ok(f + ': both colours, and snow on or off', opts(sc, 'theme').slice().sort().join() === 'candlelight,evergreen' && opts(sc, 'snow').join() === 'on,off');
      if (sc.params.some(p => p.key === 'coin')) ok(f + ': the coin is black or white', opts(sc, 'coin').join() === 'black,white');
      if (sc.params.some(p => p.key === 'show')) ok(f + ': can take turns or hold any one of its four slides',
        opts(sc, 'show').join() === 'all,1,2,3,4' && (src.match(/<section class="slide"/g) || []).length === 4 &&
        opts(sc, 'secs').every(v => /^\d+$/.test(v)) && opts(sc, 'secs').includes(SET.secs));
    }
    {
      const cd = man.scenes.find(s => s.file === 'countdown.html');
      ok('the countdown runs 5 or 3 minutes, from when it is shown, and says what it shows at 0:00',
         opts(cd, 'min').join() === '5,3' && /Refresh browser when scene becomes active/.test(cd.hint) && /0:00/.test(cd.hint) &&
         cd.params.find(p => p.key === 'end').label === 'At 0:00');
      const pre = man.scenes.find(s => s.file === 'preservice.html'), welcome = man.scenes.find(s => s.file === 'welcome.html');
      ok('the Christmas Eve service starts at 17:00 (5 PM) on the welcome countdown and the pre-service loop',
         welcome.params.find(p => p.key === 'time').default === '17:00' && pre.params.find(p => p.key === 'time').default === '17:00');
    }
    const snow = man.scenes.find(s => s.file === 'snowfall.html');
    ok('snowfall amounts are numbers', opts(snow, 'amount').every(v => /^\d+$/.test(v)));
    {
      // The corner countdown to the start of the service: its manifest against its own settings.
      const cs = man.scenes.find(s => s.file === 'corner.html');
      const src = fs.readFileSync(path.join(OVL_DIR, 'corner.html'), 'utf8');
      const i = src.indexOf('const SETTINGS = {'); const body = src.slice(i, src.indexOf('};', i));
      const SET = {}; for (const m of body.matchAll(/^\s+(\w+):\s+"([^"]*)"/gm)) SET[m[1]] = m[2];
      ok('corner.html: every choice is one of its settings, with its default first or named', !!cs && cs.params.every(p => p.key in SET &&
         String(p.default != null ? p.default : p.options[0][0]) === SET[p.key]));
      ok('corner.html: counts to 17:00 (5 PM) and says Merry Christmas at zero', SET.to === '17:00' && SET.greeting === 'Merry Christmas' &&
         SET.label === 'Service starts in');
      const re = new RegExp(cs.params.find(p => p.key === 'to').pattern);
      ok('corner.html: "count to" takes a 24-hour time or midnight', re.test('17:00') && re.test('9:30') && re.test('midnight') && !re.test('5pm') && !re.test('24:00'));
      ok('corner.html: five looks, plain to rich; both colours; the medallion only for the looks that carry it',
         opts(cs, 'style').join() === 'minimal,pill,card,ring,flip' && opts(cs, 'theme').join() === 'evergreen,candlelight' &&
         JSON.stringify(cs.params.find(p => p.key === 'logo').when) === '{"style":["pill","card"]}');
    }
  }

  /* ============================ the corner countdown, on a clock the test moves ============================ */
  {
    const fake2d = () => new Proxy({}, { get: (o, k) => k in o ? o[k] : k === 'measureText' ? () => ({ width: 0 })
      : k === 'getImageData' || k === 'createImageData' ? (a, b, w, h) => ({ data: new Uint8ClampedArray(4 * (w || 1) * (h || 1)) })
      : () => ({ addColorStop() {} }), set: (o, k, v) => { o[k] = v; return true; } });
    const open = async (query, clock) => {
      const errs = [];
      const full = path.join(OVL_DIR, 'corner.html');
      const vc = new (require('jsdom').VirtualConsole)();
      vc.on('jsdomError', (e) => { if (!/Not implemented/.test(e.message)) errs.push(e.message); });
      const dom = await JSDOM.fromFile(full, { url: 'file://' + full + (query ? '?' + query : ''), runScripts: 'dangerously', resources: 'usable',
        pretendToBeVisual: true, virtualConsole: vc,
        beforeParse(w) { w.Date.now = () => clock.t; w.HTMLCanvasElement.prototype.getContext = function (k) { return k === '2d' ? fake2d() : null; }; } });
      await new Promise((r) => { if (dom.window.document.readyState === 'complete') r(); else dom.window.addEventListener('load', r); });
      await sleep(30);
      return { W: dom.window, D: dom.window.document, errs, q: (sel) => dom.window.document.querySelector(sel), close: () => dom.window.close() };
    };
    const local = (...a) => new Date(...a).getTime();
    const clock = { t: local(2026, 11, 24, 16, 15, 0) };
    const pg = await open('', clock);
    ok('Christmas corner.html opens as a glass pill in the top right, see-through, with the medallion, no snow' + (pg.errs.length ? ' — ' + pg.errs[0] : ''),
       pg.errs.length === 0 && pg.W.Corner.style === 'pill' && pg.D.body.classList.contains('c-tr') && pg.D.body.classList.contains('clear') &&
       !!pg.q('.st-pill .coin canvas') && !pg.q('.snow, canvas.snow') && !pg.q('iframe'));
    ok('at 4:15 PM on Christmas Eve: Service starts in 45:00', pg.q('.lab').textContent === 'Service starts in' && pg.q('.t').textContent === '45:00');
    clock.t = local(2026, 11, 24, 16, 59, 15); pg.W.Corner.tick();
    ok('the last minute is marked', pg.q('.v').classList.contains('soon') && pg.q('.t').textContent === '0:45');
    clock.t = local(2026, 11, 24, 16, 59, 52, 500); pg.W.Corner.tick();
    ok('7.5 seconds out: 8, on its own', pg.q('.t').textContent === '8' && pg.q('.t').classList.contains('last'));
    clock.t = local(2026, 11, 24, 17, 0, 0, 50); pg.W.Corner.tick();
    ok('at 5 PM: Merry Christmas with a gold star, and glints round it', pg.q('.greet').textContent === 'Merry Christmas' && !!pg.q('.star svg') &&
       !!pg.q('canvas.layer') && pg.q('.v').classList.contains('cheer') && pg.errs.length === 0);
    pg.close();
    for (const [st, want] of [['minimal', (q) => q('.t').textContent === '45:00' && !!q('.hl')],
      ['card', (q, D) => [...D.querySelectorAll('.g b')].map(b => b.textContent).join() === '00,45,00' && !!q('.coin')],
      ['ring', (q, D) => D.querySelectorAll('line.tk').length === 60 && q('.t').textContent === '45:00'],
      ['flip', (q, D) => [...D.querySelectorAll('.tile .up b')].map(b => b.textContent).join('') === '004500']]) {
      const p = await open('style=' + st + '&corner=bl&theme=candlelight&tone=refined&size=large', { t: local(2026, 11, 24, 16, 15, 0) });
      ok('Christmas corner ' + st + ': draws its clock, bottom left, candlelight, refined' + (p.errs.length ? ' — ' + p.errs[0] : ''), p.errs.length === 0 &&
         want(p.q, p.D) && p.D.body.classList.contains('c-bl') && p.D.body.classList.contains('candlelight') && p.D.body.classList.contains('refined') &&
         p.q('.w').style.getPropertyValue('--k') === '1.3');
      p.close();
    }
    {
      const c2 = { t: local(2026, 11, 24, 10, 0, 0) };
      const p = await open('rehearse=20&greeting=Welcome&sparkle=off&after=stay', c2);
      ok('rehearse=20 opens 20 seconds before the start, any time of day', p.q('.t').textContent === '0:20');
      c2.t += 20100; p.W.Corner.tick();
      ok('…then the greeting, no glints with sparkle=off, and it stays', p.q('.greet').textContent === 'Welcome' && !p.q('canvas.layer') && !p.q('.w.gone'));
      p.close();
      const late = await open('', { t: local(2026, 11, 24, 18, 30, 0) });
      ok('opened after 5 PM it just says Merry Christmas (no glints for a moment long gone)', late.q('.greet').textContent === 'Merry Christmas' && !late.q('canvas.layer'));
      late.close();
    }
  }

  /* ================================ the console panel ================================ */
  const srv2 = await listen(HTML_FILE);
  const p2 = srv2.address().port;
  {
    const { W, D, log } = bootConsole(p2);
    await sleep(600); for (let t = Date.now(); Date.now() - t < 9000 && !(byPk(D, '__scene') && packIn(D, "New Year's Eve") && packIn(D, "New Year's Eve").querySelector('input.pk-url'));) await sleep(50);      // (a busy computer takes longer)
    const sec = packSec(D);
    ok('the console has a "Ready-made packs" section', !!sec);
    ok('it asked the relay for /packs', log.fetched.includes('http://localhost:7777/packs'));
    const rows = sec ? [...sec.querySelectorAll('.pk-looks .pn')] : [], count = (s) => [...s.querySelectorAll('.pk-looks .preset')].reduce((a, p) => a + Math.max(1, p.querySelectorAll('.cdots>*').length), 0);
    ok('it lists the 36 Christmas looks (18 in each tone), each design once, without the "Christmas - " prefix', count(sec) === 36 && rows.length < 36 &&
       rows.filter(r => r.textContent === 'Frame - Santa Suit').length === 2 && ['Classic', 'Refined'].every(t => sec.querySelector('details[data-tone="' + t + '"]')) &&
       rows.every(r => !/^Christmas - /.test(r.textContent)));
    ok('it offers the nine OBS scenes', byPk(D, '__scene') && byPk(D, '__scene').options.length === 9);
    // The New Year's Eve block, under the Christmas one: its looks and its edge frame.
    {
      const ny = () => packIn(D, "New Year's Eve");
      const nyPk = (k) => ny() && ny().querySelector('[data-pk="' + k + '"]');
      const nyURL = () => { const i = ny() && ny().querySelector('input.pk-url'); return i ? i.value : ''; };
      const nyPick = (k, v) => { const x = nyPk(k); x.value = v; x.dispatchEvent(new W.Event('change')); };
      const grps = [...packsSection(D).querySelectorAll('.pk-blk')].map(g => g.querySelector('.pk-h .t').textContent);
      ok('the New Year\'s Eve pack is listed under Christmas', grps.indexOf('Christmas') >= 0 && grps.indexOf("New Year's Eve") > grps.indexOf('Christmas'));
      const nyRows = ny() ? [...ny().querySelectorAll('.pk-looks .pn')].map(r => r.textContent) : [];
      ok('it lists its 30 looks, each design once with its colors, without the "New Year\'s Eve - " prefix', count(ny()) === 30 && nyRows.length < 30 &&
         nyRows.includes('Framed') && [...ny().querySelectorAll('.cdots>*')].some(d => d.title === 'Silver & Royal Blue') && nyRows.every(r => !/^New Year/.test(r)), nyRows);
      ok('its eleven scenes, and the frame address from its choices', !!nyPk('__scene') && nyPk('__scene').options.length === 11 &&
         nyURL() === 'http://localhost:7777/overlays/newyear/frame.html?tone=classic&style=midnight&logo=bottomleft&badge=seal&coin=black&fill=none');
      nyPick('style', 'royal');
      const nyMatch = () => ny() && [...ny().querySelectorAll('button')].find(b => /^Load the matching look:/.test(b.textContent));
      ok('the matching look follows the style', !!nyMatch() && nyMatch().textContent === 'Load the matching look: Silver & Royal Blue - Framed');
      nyPick('tone', 'refined');
      ok('…and the tone', !nyPk('badge') && nyMatch().textContent === 'Load the matching look: Silver & Royal Blue - Framed (Refined)' &&
         nyURL() === 'http://localhost:7777/overlays/newyear/frame.html?tone=refined&style=royal&logo=bottomleft&coin=black&fill=none');
      nyPick('tone', 'classic');
      nyPick('__scene', 'midnight.html');
      const yr = nyPk('rehearse'); yr.value = '60'; yr.dispatchEvent(new W.Event('input'));
      ok('the midnight countdown\'s address carries rehearse= when typed', /\/overlays\/newyear\/midnight\.html\?tone=classic&theme=midnight&bg=full&frame=none&rehearse=60&fireworks=on&logo=on&coin=black&sparkle=on$/.test(nyURL()));
      ok('the Christmas block is untouched by all that', urlOf(D) === 'http://localhost:7777/overlays/christmas/frame.html?tone=classic&style=ornaments&logo=bottomleft&badge=seal&coin=black');
    }
    ok('the frame address is built from its choices',
       urlOf(D) === 'http://localhost:7777/overlays/christmas/frame.html?tone=classic&style=ornaments&logo=bottomleft&badge=seal&coin=black');

    choose(W, D, 'logo', 'crest');
    ok('a top-crest medallion has no setting to choose, so "Setting" goes away', !byPk(D, 'badge') && !!byPk(D, 'coin'));
    ok('…and leaves the address', urlOf(D) === 'http://localhost:7777/overlays/christmas/frame.html?tone=classic&style=ornaments&logo=crest&coin=black');
    ok('the changed select keeps the focus', D.activeElement === byPk(D, 'logo'));
    choose(W, D, 'logo', 'none');
    ok('no medallion: no coin either', !byPk(D, 'coin') && /logo=none$/.test(urlOf(D)));
    choose(W, D, 'logo', 'topright'); choose(W, D, 'badge', 'wreath'); choose(W, D, 'style', 'santa');
    ok('picking a style updates the address', urlOf(D) === 'http://localhost:7777/overlays/christmas/frame.html?tone=classic&style=santa&logo=topright&badge=wreath&coin=black');
    const match = [...packSec(D).querySelectorAll('button')].find(b => /^Load the matching look:/.test(b.textContent));
    ok('the matching look follows the style', !!match && match.textContent === 'Load the matching look: Frame - Santa Suit');
    const st = lsJSON(W, 'pplt.packs.v1');
    ok('the choices are remembered', st && st.vals['christmas/frame.html'].style === 'santa' && st.vals['christmas/frame.html'].badge === 'wreath');

    // Load the matching look: Preview is replaced, the ProPresenter connection kept.
    const before = lsJSON(W, 'pplt.preview.v2') || {};
    const keepConn = JSON.stringify(before.conn);
    log.confirmAnswer = false;
    match.click(); await until(() => log.confirms.length); await sleep(60);
    ok('loading a look asks first, and Cancel changes nothing', log.confirms.length === 1 && /Frame - Santa Suit/.test(log.confirms[0]) &&
       JSON.stringify(lsJSON(W, 'pplt.preview.v2')) === JSON.stringify(before));
    log.confirmAnswer = true;
    [...packSec(D).querySelectorAll('button')].find(b => /^Load the matching look:/.test(b.textContent)).click(); await until(() => log.confirms.length > 1 && JSON.stringify(lsJSON(W, 'pplt.preview.v2')) !== JSON.stringify(before)); await sleep(60);
    const after = lsJSON(W, 'pplt.preview.v2') || {};
    const santa = JSON.parse(fs.readFileSync(path.join(LOOK_DIR, 'frame-santa.json'), 'utf8'));
    ok('OK loads the look into Preview', (after.elements || []).length === santa.config.elements.length &&
       JSON.stringify((after.elements || []).map(e => e.type)) === JSON.stringify(santa.config.elements.map(e => e.type)));
    ok('…keeping this PC\'s ProPresenter connection', JSON.stringify(after.conn) === keepConn);
    ok('the packs panel survived the re-render with its choices', urlOf(D).includes('style=santa'));

    // The Refined tone: no badge to set, the address says so, and the matching look is the
    // Refined twin. Back to Classic, everything is as it was.
    choose(W, D, 'tone', 'refined');
    ok('Refined: the badge setting goes away, and the address asks for the refined frame', !byPk(D, 'badge') &&
       urlOf(D) === 'http://localhost:7777/overlays/christmas/frame.html?tone=refined&style=santa&logo=topright&coin=black');
    const rMatch = () => [...packSec(D).querySelectorAll('button')].find(b => /^Load the matching look:/.test(b.textContent));
    ok('Refined: the matching look is the Refined twin', !!rMatch() && rMatch().textContent === 'Load the matching look: Frame - Santa Suit (Refined)');
    log.confirms.length = 0;
    rMatch().click(); await sleep(300); for (let t = Date.now(); Date.now() - t < 9000 && !log.confirms.length;) await sleep(50); await sleep(60);
    const santaR = JSON.parse(fs.readFileSync(path.join(LOOK_DIR, 'frame-santa-refined.json'), 'utf8'));
    const prevR = lsJSON(W, 'pplt.preview.v2') || {};
    ok('Refined: it loads the Refined look into Preview', /Santa Suit \(Refined\)/.test(log.confirms[0] || '') &&
       JSON.stringify((prevR.theme || {}).panel) === JSON.stringify(santaR.config.theme.panel) &&
       (prevR.elements || []).length === santaR.config.elements.length);
    choose(W, D, 'tone', 'classic');
    ok('back to Classic: the badge and its choice come back, and so does the classic look',
       (byPk(D, 'badge') || {}).value === 'wreath' && rMatch().textContent === 'Load the matching look: Frame - Santa Suit');

    // a row in the list loads too
    [...packSec(D).querySelectorAll('.pk-looks .pn')].find(r => r.textContent === 'Candlelight (Christmas Eve)').click(); await sleep(300);
    const cand = JSON.parse(fs.readFileSync(path.join(LOOK_DIR, 'candlelight.json'), 'utf8'));
    ok('clicking a look in the list loads it', (lsJSON(W, 'pplt.preview.v2').elements || []).length === cand.config.elements.length);

    // Copy
    [...packSec(D).querySelectorAll('button')].find(b => b.textContent === 'Copy').click(); await sleep(50);
    ok('Copy puts the address on the clipboard', log.copied.pop() === urlOf(D));

    // welcome: text fields
    choose(W, D, '__scene', 'welcome.html');
    ok('the welcome scene leaves defaults out of the address', urlOf(D) === 'http://localhost:7777/overlays/christmas/welcome.html?tone=classic&theme=evergreen&coin=black&snow=on');
    const title = type(W, D, 'title', 'Midnight Mass & Carols');
    ok('typing a title puts it in the address, encoded', urlOf(D).includes('title=Midnight%20Mass%20%26%20Carols'));
    ok('typing does not rebuild the panel (the field keeps its place)', title.isConnected && byPk(D, 'title') === title);
    const t = type(W, D, 'time', '6pm');
    const warn = t.parentNode.nextSibling;
    ok('a start time that isn\'t 24-hour is flagged', t.classList.contains('bad') && warn && warn.style.display !== 'none' && /24-hour/.test(warn.textContent));
    type(W, D, 'time', '18:30');
    ok('a good one clears the flag', !t.classList.contains('bad') && warn.style.display === 'none' && urlOf(D).includes('time=18%3A30'));
    type(W, D, 'time', '');
    ok('an emptied start time is sent empty, which hides the countdown', /[?&]time=(&|$)/.test(urlOf(D)) && !t.classList.contains('bad'));
    choose(W, D, '__scene', 'frame.html');
    ok('switching back to the frame keeps its choices', urlOf(D).includes('style=santa&logo=topright&badge=wreath'));
    choose(W, D, '__scene', 'welcome.html');
    ok('and the welcome slate keeps its own', urlOf(D).includes('title=Midnight%20Mass'));

    // A Christmas Eve countdown: the see-through panel's place shows only when see-through.
    choose(W, D, '__scene', 'countdown.html');
    ok('the countdown\'s address is built from its choices',
       urlOf(D) === 'http://localhost:7777/overlays/christmas/countdown.html?tone=classic&min=5&theme=evergreen&bg=full&frame=none&coin=black&snow=on');
    ok('full screen: no panel place to choose', !byPk(D, 'place'));
    choose(W, D, 'bg', 'clear'); choose(W, D, 'min', '3'); choose(W, D, 'frame', 'santa');
    ok('see-through: the panel\'s place appears, and the address says 3 minutes over the Santa frame', !!byPk(D, 'place') &&
       urlOf(D) === 'http://localhost:7777/overlays/christmas/countdown.html?tone=classic&min=3&theme=evergreen&bg=clear&place=center&frame=santa&coin=black&snow=on');
    choose(W, D, '__scene', 'preservice.html');
    ok('the pre-service loop starts at 17:00 and takes turns every 10 seconds by default', /^http:\/\/localhost:7777\/overlays\/christmas\/preservice\.html\?/.test(urlOf(D)) &&
       !/time=/.test(urlOf(D)) && /secs=10/.test(urlOf(D)) && /show=all/.test(urlOf(D)) && byPk(D, 'time').value === '17:00');
    type(W, D, 'web', 'vwo.church');
    ok('a website typed in goes into the address', /web=vwo\.church/.test(urlOf(D)));
    choose(W, D, '__scene', 'welcome.html');

    // Add all to my looks: one folder, 36 looks (both tones), no duplicates on a second run.
    const presetsBefore = lsJSON(W, 'pplt.presets.v2');
    const ownFolders = presetsBefore ? presetsBefore.folders.length : 1;
    log.confirms.length = 0; log.alerts.length = 0;
    const addBtn = () => [...packSec(D).querySelectorAll('button')].find(b => /Add all to my looks/.test(b.textContent));
    addBtn().click(); await sleep(500); for (let t = Date.now(); Date.now() - t < 9000 && !((lsJSON(W, 'pplt.presets.v2') || { folders: [] }).folders.find(f => f.name === 'Christmas'));) await sleep(50); await until(() => log.alerts.length);
    let lib = lsJSON(W, 'pplt.presets.v2');
    let xf = lib && lib.folders.find(f => f.name === 'Christmas');
    ok('"Add all" makes a Christmas folder with all 36 looks', !!xf && xf.items.length === 36 && lib.folders.length === ownFolders + 1);
    ok('…named as the looks are named, without a connection inside', xf && xf.items.every(it => /^Christmas - /.test(it.name) && it.config && !it.config.conn && it.config.elements.length > 0));
    ok('…with no confirm the first time, and a note of what it did', log.confirms.length === 0 && /36 added/.test(log.alerts[0] || ''), [log.confirms, log.alerts]);
    // the operator keeps something of their own in that folder
    xf.items.push({ id: 'mine1', name: 'My own Christmas look', config: xf.items[0].config });
    const safe3 = xf.items[3].config.out.safe, id3 = xf.items[3].id;
    xf.items[3].config.out.safe = !safe3;
    W.localStorage.setItem('pplt.presets.v2', JSON.stringify(lib));
    // the console holds presets in memory: start a fresh one on this storage
    const b3 = bootConsole(p2, { seed: { 'pplt.presets.v2': JSON.stringify(lib) } });
    const find3 = () => { const x = packIn(b3.D, 'Christmas'); return x && [...x.querySelectorAll('button')].find(b => /Add all to my looks/.test(b.textContent)); };
    await sleep(600); for (const t = Date.now(); Date.now() - t < 15000 && !find3();) await sleep(50);
    const add3 = find3();
    add3.click(); for (const t = Date.now(); Date.now() - t < 10000 && !b3.log.alerts.length;) await sleep(20); await sleep(100);
    lib = lsJSON(b3.W, 'pplt.presets.v2');
    xf = lib.folders.find(f => f.name === 'Christmas');
    ok('a second "Add all" asks before refreshing same-named looks', b3.log.confirms.length === 1 && /36 look\(s\)/.test(b3.log.confirms[0]), [b3.log.confirms, b3.log.alerts]);
    ok('…and refreshes them in place: still 36, plus the operator\'s own', xf.items.length === 37 && lib.folders.filter(f => f.name === 'Christmas').length === 1 &&
       xf.items.some(it => it.id === 'mine1'));
    ok('…restoring the bundled version of a changed one, under the same id', xf.items[3].id === id3 && xf.items[3].config.out.safe === safe3);
    b3.D.querySelector('#viewSwitch button[data-view="shows"]').click(); await sleep(50);
    b3.D.getElementById('shLooksBtn').click(); await sleep(50);
    const under = [...b3.D.querySelectorAll('#shLooks .sh-fh')].find(x => x.querySelector('.nm').textContent === 'Christmas');
    const tiles = under ? under.nextElementSibling.querySelectorAll('.sh-look').length : 0;
    ok('the looks are one-tap tiles in Shows too', tiles === 37, tiles);
    b3.D.querySelector('#viewSwitch button[data-view="builder"]').click(); await sleep(50);
    b3.log.confirms.length = 0; b3.log.confirmAnswer = false;
    [...packSec(b3.D).querySelectorAll('button')].find(b => /Add all to my looks/.test(b.textContent)).click(); await sleep(500);
    ok('Cancel on that question changes nothing', JSON.stringify(lsJSON(b3.W, 'pplt.presets.v2')) === JSON.stringify(lib));
  }
  {
    // A dead relay: the panel says so, and nothing else breaks.
    const { W, D } = bootConsole(p2, { deadRelay: true });
    await sleep(500);
    const sec = packSec(D);
    ok('a dead relay: the panel says it couldn\'t reach it', !!sec && /Couldn't reach the app's relay/.test(sec.textContent));
    ok('…and the rest of the console is there', [...D.querySelectorAll('details.sec')].some(x => /Looks & folders/.test(x.textContent)));
  }
  {
    // A plain file:// copy of lt.html never asks, and points at the app.
    const { W, D, log } = bootConsole(p2, { url: 'file:///C:/Users/op/Desktop/lt.html', memoryStorage: true });
    await sleep(500);
    const sec = packSec(D);
    ok('file://: the panel explains packs come with the app', !!sec && /come with the desktop app/.test(sec.textContent) && /localhost:7777/.test(sec.textContent));
    ok('file://: it never asked for /packs', !log.fetched.some(u => /\/packs$/.test(u)));
  }
  srv2.close();

  /* ================================ the installer ================================ */
  {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    const files = (pkg.build && pkg.build.files) || [];
    ok('the installer ships looks/** and overlays/**', files.includes('looks/**') && files.includes('overlays/**'));
    ok('…but not the plate renders (they are already inside the looks)', files.includes('!looks/*/plates/**'));
  }

  ok('nothing threw', errors.length === 0);
  console.log('\nPACKS RESULT  pass=' + pass + '  fail=' + fail +
              '  ERRORS=' + (errors.length ? errors.slice(0, 3).join(' | ') : 'NONE'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  threw: ' + (e && e.stack || e)); console.log('\nPACKS RESULT  pass=' + pass + '  fail=' + (fail + 1) + '  ERRORS=THREW'); process.exit(1); });
