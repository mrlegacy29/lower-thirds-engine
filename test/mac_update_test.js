// Mac app: the build settings that make a .dmg that opens, and the Mac update flow
// (macupdate.js + the banner in preload.js) against a local stand-in for GitHub that
// behaves the way github.com was measured to:
//   - /releases/latest answers 302 to /releases/tag/<tag> (not JSON),
//   - a release download answers 302 to a signed file-host link,
//   - that file host refuses HEAD (401), so the check must not follow the redirect.
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { JSDOM } = require('jsdom');
const mu = require('../macupdate');

const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (n, c) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const rejects = async (p) => { try { await p; return null; } catch (e) { return e; } };

(async () => {
  /* ---------- 1) build settings ---------- */
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const mac = pkg.build.mac || {};
  const tgt = (mac.target || [])[0] || {};
  ok('mac target is a .dmg', tgt.target === 'dmg');
  ok('one universal .dmg (Intel and Apple Silicon)', JSON.stringify(tgt.arch) === '["universal"]');
  ok('ad-hoc signed (identity "-"): Apple Silicon refuses an app whose signature is broken',
     mac.identity === '-');
  ok('hardened runtime off (ad-hoc + hardened runtime fails library validation)', mac.hardenedRuntime === false);
  ok('mac icon is the 512px png', mac.icon === 'build/icon.png' &&
     fs.readFileSync(path.join(ROOT, 'build/icon.png')).readUInt32BE(16) >= 512);
  // electron-builder copies build.files and a platform's own files as SEPARATE sets and
  // packs both: an exclusion in mac.files cannot remove what build.files includes (measured:
  // that put the tests, the plates and vendor/ in the Mac app). So vendor/ is only named in
  // win.files, with the main list's "no .md" rule repeated there. vendor/ffmpeg/ is not
  // packed into app.asar at all: it goes in as an extra resource (a file ffmpeg can run).
  ok('the Windows-only DeckLink binary is packaged for Windows only',
     !pkg.build.files.some(f => /^vendor/.test(f)) && !mac.files &&
     JSON.stringify((pkg.build.win || {}).files) === '["vendor/**","!vendor/ffmpeg/**","!**/*.md"]' &&
     (pkg.build.asarUnpack || []).includes('vendor/macadam/**'));
  ok('Local Network prompt explains itself (ProPresenter is on the LAN)',
     /ProPresenter/.test((mac.extendInfo || {}).NSLocalNetworkUsageDescription || ''));
  const expected = (mac.artifactName || '').replace('${version}', '1.2.3').replace('${ext}', 'dmg');
  ok('macupdate.js looks for the file name the build writes (' + expected + ')', mu.dmgName('1.2.3') === expected);
  ok('dist:mac script builds it', /--mac\b/.test(pkg.scripts['dist:mac'] || '') && /--universal/.test(pkg.scripts['dist:mac']));
  // every local module main.js loads must be packaged, or the installed app throws at launch
  const mainSrc = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  const local = [...mainSrc.matchAll(/require\("\.\/([\w-]+)"\)/g)].map(m => m[1] + '.js');
  ok('main.js local modules all in build.files (' + local.join(', ') + ')',
     local.length >= 3 && local.every(f => pkg.build.files.includes(f)));
  ok('macOS does not load electron-updater (it cannot install an ad-hoc signed update)',
     /if \(IS_MAC\)[^\n]*macupdate[^\n]*\n\s*else[^\n]*electron-updater/.test(mainSrc));
  ok('"activate" only reopens a window once boot() opened the first one',
     /app\.on\("activate",[^\n]*relayReady/.test(mainSrc));
  const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8'));
  ok('package-lock version matches package.json', lock.version === pkg.version && lock.packages[''].version === pkg.version);

  /* ---------- 2) versions ---------- */
  const cmp = [['1.8.1', '1.8.0', true], ['v1.9.0', '1.8.9', true], ['1.10.0', '1.9.9', true], ['2.0.0', '10.0.0', false],
               ['1.8.0', '1.8.0', false], ['1.8.0', '1.8.1', false], ['1.9.0', '1.9.0-beta', true],
               ['1.9.0-beta', '1.9.0', false], ['junk', '1.0.0', false], ['', '1.0.0', false]];
  ok('isNewer: ' + cmp.length + ' cases', cmp.every(([a, b, want]) => mu.isNewer(a, b) === want));

  /* ---------- 3) a stand-in for github.com ---------- */
  const BODY = Buffer.alloc(300 * 1024); for (let i = 0; i < BODY.length; i++) BODY[i] = (i * 7) & 255;
  const hits = { cdnGet: 0, cdnHead: 0 };
  let mode = { latest: 'redirect', tag: 'v1.9.0', dmg: true, truncate: false };
  const server = http.createServer((req, res) => {
    const u = req.url, base = 'http://127.0.0.1:' + server.address().port;
    if (u === '/o/r/releases/latest') {
      if (mode.latest === 'redirect') { res.writeHead(302, { Location: base + '/o/r/releases/tag/' + mode.tag, 'Content-Type': 'text/html' }); return res.end(); }
      if (mode.latest === 'json') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ tag_name: mode.tag })); }
      if (mode.latest === 'hang') return;                       // never answers
      res.writeHead(500); return res.end('boom');
    }
    const dl = /^\/o\/r\/releases\/download\/([^/]+)\/(.+)$/.exec(u);
    if (dl) {
      const want = mu.dmgName(decodeURIComponent(dl[1]).replace(/^v/, ''));
      if (!mode.dmg || dl[2] !== want) { res.writeHead(404); return res.end('Not Found'); }
      res.writeHead(302, { Location: base + '/cdn/asset?sig=abc' }); return res.end();
    }
    if (u.startsWith('/cdn/asset')) {
      if (req.method === 'HEAD') { hits.cdnHead++; res.writeHead(401, { 'Content-Length': 0 }); return res.end(); }
      hits.cdnGet++;
      res.writeHead(200, { 'Content-Length': BODY.length, 'Content-Type': 'application/octet-stream' });
      if (mode.truncate) { res.write(BODY.subarray(0, 1000)); setTimeout(() => res.socket.destroy(), 30); return; }
      let i = 0; (function pump() {                           // in chunks, so progress moves
        if (i >= BODY.length) return res.end();
        res.write(BODY.subarray(i, i + 32 * 1024)); i += 32 * 1024; setImmediate(pump);
      })();
      return;
    }
    res.writeHead(404); res.end();
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const source = { base: 'http://127.0.0.1:' + server.address().port, owner: 'o', repo: 'r' };

  let rel = await mu.latest(source);
  ok('latest(): reads the tag off github\'s redirect', rel.version === '1.9.0' && rel.tag === 'v1.9.0');
  ok('latest(): points at the Mac .dmg and the release page',
     /\/releases\/download\/v1\.9\.0\/Lower-Thirds-Engine-1\.9\.0-mac\.dmg$/.test(rel.url) && /\/releases\/tag\/v1\.9\.0$/.test(rel.page));
  ok('latest(): never sends HEAD to the file host (it answers 401)', hits.cdnHead === 0);
  mode = { latest: 'json', tag: 'v2.0.0', dmg: false };
  rel = await mu.latest(source);
  ok('latest(): accepts a JSON answer too; no .dmg in the release -> url null', rel.version === '2.0.0' && rel.url === null);
  mode = { latest: '500' };
  let err = await rejects(mu.latest(source));
  ok('latest(): a server error rejects', err && /HTTP 500/.test(err.message));
  mode = { latest: 'hang' };
  err = await rejects(mu.latest(Object.assign({ timeout: 300 }, source)));
  ok('latest(): a server that never answers times out', err && /timed out/i.test(err.message));

  /* ---------- 4) download ---------- */
  mode = { latest: 'redirect', tag: 'v1.9.0', dmg: true };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-macupd-'));
  fs.writeFileSync(path.join(dir, mu.dmgName('1.8.5')), 'old');
  fs.writeFileSync(path.join(dir, 'keep.txt'), 'not ours');
  rel = await mu.latest(source);
  const prog = [];
  const file = await mu.download(rel, dir, { onProgress: p => prog.push(p) });
  ok('download(): follows the redirect and saves the .dmg', path.basename(file) === mu.dmgName('1.9.0') && fs.readFileSync(file).equals(BODY));
  ok('download(): progress climbs to 100 (' + prog.length + ' steps)', prog.length > 3 && prog[prog.length - 1] === 100 && prog.every((p, i) => !i || p > prog[i - 1]));
  ok('download(): clears out an older .dmg, leaves other files', !fs.existsSync(path.join(dir, mu.dmgName('1.8.5'))) && fs.existsSync(path.join(dir, 'keep.txt')));
  ok('download(): no .part left behind', !fs.readdirSync(dir).some(f => f.endsWith('.part')));
  const before = fs.statSync(file).mtimeMs; await sleep(20);
  const again = await mu.download(rel, dir, {});
  ok('download(): a finished file of the right size is re-used, not rewritten', again === file && fs.statSync(file).mtimeMs === before);
  fs.unlinkSync(file);
  mode.truncate = true;
  err = await rejects(mu.download(rel, dir, {}));
  ok('download(): a cut-off download rejects', !!err);
  await sleep(50);
  ok('download(): ...and leaves neither a .dmg nor a .part', !fs.readdirSync(dir).some(f => /\.(dmg|part)$/.test(f)));
  mode.truncate = false;
  err = await rejects(mu.download({ version: '9.9.9', url: source.base + '/o/r/releases/download/v9.9.9/x.dmg' }, dir, {}));
  ok('download(): a missing file rejects', err && /HTTP 404/.test(err.message));

  /* ---------- 5) the controller main.js runs ---------- */
  function ctl(over) {
    const st = { states: [], opened: [], quits: 0, readies: 0 };
    const c = mu.controller(Object.assign({
      currentVersion: () => '1.8.1', isPackaged: () => true, dir: () => dir, source,
      setState: (s) => st.states.push(s), openPath: async (f) => { st.opened.push(f); return ''; },
      quit: () => st.quits++, onReady: () => st.readies++, quitDelay: 10,
    }, over || {}));
    return { c, st };
  }
  for (const f of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, f));
  let { c, st } = ctl();
  await c.check(false);
  const kinds = st.states.map(s => s.status);
  ok('check(): checking -> available -> downloading... -> ready',
     kinds[0] === 'checking' && kinds[1] === 'available' && kinds.includes('downloading') && kinds[kinds.length - 1] === 'ready');
  const last = st.states[st.states.length - 1];
  ok('check(): ready names the version and marks it manual (opens an installer)', last.newVersion === '1.9.0' && last.manual === true);
  ok('check(): onReady fired once (main.js stops the 5-minute poll there)', st.readies === 1);
  st.states.length = 0; await c.check(false);
  ok('check(): once downloaded, a later check just repeats "ready", no new download',
     st.states.length === 1 && st.states[0].status === 'ready' && hits.cdnGet === 2 + 1 + 1);
  ok('install(): opens the downloaded .dmg', (await c.install()) === true && st.opened[0] === c.ready.file);
  await sleep(40);
  ok('install(): then quits the app (Finder cannot replace a running app)', st.quits === 1);

  ({ c, st } = ctl({ currentVersion: () => '1.9.0' }));
  await c.check(true);
  ok('check(): same version -> "current", announced for a manual check',
     st.states.pop().status === 'current' && JSON.stringify(st.states.map(s => s.status)) === '["checking"]');
  ({ c, st } = ctl({ currentVersion: () => '1.9.0' }));
  await c.check(false);
  ok('check(): a background check that finds nothing stays silent', st.states.pop().announce === false);
  mode.dmg = false;
  ({ c, st } = ctl());
  await c.check(true);
  ok('check(): newer release without a Mac .dmg -> treated as current', st.states.pop().status === 'current');
  mode.dmg = true; mode.latest = '500';
  ({ c, st } = ctl());
  await c.check(false);
  let s = st.states.pop();
  ok('check(): a failed background check is a quiet error', s.status === 'error' && s.quiet === true);
  await c.check(true);
  s = st.states.pop();
  ok('check(): a failed manual check is shown', s.status === 'error' && s.quiet === false);
  mode.latest = 'redirect';
  ({ c, st } = ctl({ isPackaged: () => false }));
  await c.check(true);
  s = st.states.pop();
  ok('check(): `npm start` (not packaged) never downloads', s.status === 'error' && /dev mode/.test(s.message) && st.states.length === 0);
  ({ c, st } = ctl());
  const p1 = c.check(false), p2 = c.check(true);
  await Promise.all([p1, p2]);
  ok('check(): a second check while one runs does not start another', st.states.filter(x => x.status === 'checking').length === 1);
  ({ c, st } = ctl({ openPath: async () => 'Failed to open' }));
  await c.check(false);
  ok('install(): if the installer will not open, say so and do not quit',
     (await c.install()) === false && st.states.pop().status === 'error' && c.ready === null && (await sleep(40), st.quits === 0));
  ({ c, st } = ctl());
  ok('install(): nothing downloaded yet -> does nothing', (await c.install()) === false && st.quits === 0);
  server.close();

  /* ---------- 6) the banner (preload.js) ---------- */
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>',
                        { url: 'http://localhost:7777/', runScripts: 'outside-only', pretendToBeVisual: true });
  const handlers = {}, sent = [];
  dom.window.require = (m) => m === 'electron' ? {
    contextBridge: { exposeInMainWorld: () => {} },
    ipcRenderer: { on: (ch, cb) => { handlers[ch] = cb; }, send: (ch) => sent.push(ch), invoke: async () => {} },
  } : null;
  dom.window.eval(fs.readFileSync(path.join(ROOT, 'preload.js'), 'utf8'));
  // the preload holds updater messages until DOMContentLoaded, which jsdom fires async
  if (dom.window.document.readyState === 'loading') await new Promise(r => dom.window.addEventListener('DOMContentLoaded', r));
  const banner = () => dom.window.document.getElementById('lt-upd');
  const btn = () => banner().querySelector('.btn');
  handlers['updater:status'](null, { status: 'ready', newVersion: '1.9.0', manual: true });
  ok('banner (Mac): tells the operator to drag it onto Applications',
     /Update ready.*1\.9\.0.*Applications.*Replace/.test(banner().textContent));
  ok('banner (Mac): button reads "Install" and is shown', btn().textContent === 'Install' && btn().style.display === '');
  btn().click();
  ok('banner (Mac): Install sends updater:install', sent.includes('updater:install'));
  handlers['updater:status'](null, { status: 'ready', newVersion: '1.9.1' });
  ok('banner (Windows): installs itself when the app closes, or "Restart now"',
     /installs itself when you close the app/.test(banner().textContent) && btn().textContent === 'Restart now');
  handlers['updater:status'](null, { status: 'downloading', percent: 42, newVersion: '1.9.0', manual: true });
  ok('banner: download progress shows the same on a Mac', /42%/.test(banner().textContent) && btn().style.display === 'none');

  fs.rmSync(dir, { recursive: true, force: true });
  console.log('\nRESULT: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL** threw: ' + (e && e.stack || e)); process.exit(1); });
