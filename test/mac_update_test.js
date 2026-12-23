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
     JSON.stringify((pkg.build.win || {}).files) === '["vendor/**","!vendor/ffmpeg/**","!vendor/ndi/**","!**/*.md"]' &&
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

  /* ---------- 1b) the main executable gets a UUID of its own ---------- */
  // Every Electron app ships the same executable, so ours shares its Mach-O UUID with all of
  // them, and macOS Local Network privacy (which uses that UUID) "may behave weirdly": no
  // prompt, or a permission that doesn't stick, and ProPresenter at the Mac's own address
  // can't be reached. tools/mac-unique-uuid.js runs as electron-builder's afterPack.
  {
    const uu = require('../tools/mac-unique-uuid');
    ok('afterPack hook is the UUID patcher', pkg.build.afterPack === './tools/mac-unique-uuid.js' && typeof require(path.join(ROOT, pkg.build.afterPack)) === 'function');
    ok('...and the patcher is not packed into the app', !pkg.build.files.some(f => /^tools/.test(f)));
    // a made-up universal binary: two 64-bit slices (arm64, x86_64), each with a segment
    // command, an LC_UUID and a trailing command
    const thin = (cputype, uuidByte) => {
      const cmds = [];
      const seg = Buffer.alloc(72); seg.writeUInt32LE(0x19, 0); seg.writeUInt32LE(72, 4); seg.write('__TEXT', 8); cmds.push(seg);
      const u = Buffer.alloc(24); u.writeUInt32LE(0x1b, 0); u.writeUInt32LE(24, 4); u.fill(uuidByte, 8); cmds.push(u);
      const ver = Buffer.alloc(16); ver.writeUInt32LE(0x32, 0); ver.writeUInt32LE(16, 4); cmds.push(ver);
      const body = Buffer.concat(cmds);
      const h = Buffer.alloc(32); h.writeUInt32LE(0xfeedfacf, 0); h.writeUInt32LE(cputype, 4); h.writeUInt32LE(2, 12);
      h.writeUInt32LE(cmds.length, 16); h.writeUInt32LE(body.length, 20);
      return Buffer.concat([h, body, Buffer.alloc(4096 - 32 - body.length, 0xee)]);
    };
    const A = thin(0x0100000c, 0xaa), X = thin(0x01000007, 0xbb);
    const fat = Buffer.alloc(8 + 2 * 20); fat.writeUInt32BE(0xcafebabe, 0); fat.writeUInt32BE(2, 4);
    [[0x0100000c, 4096, A.length], [0x01000007, 8192, X.length]].forEach(([c, off, size], i) => {
      const e = 8 + i * 20; fat.writeUInt32BE(c, e); fat.writeUInt32BE(0, e + 4); fat.writeUInt32BE(off, e + 8); fat.writeUInt32BE(size, e + 12); fat.writeUInt32BE(12, e + 16);
    });
    const file = Buffer.concat([fat, Buffer.alloc(4096 - fat.length), A, X]);
    const tmp = path.join(os.tmpdir(), 'lte-uuid-' + process.pid);
    fs.writeFileSync(tmp, file);
    const r1 = uu.patchFile(tmp, 'com.lowerthirds.engine');
    const after = fs.readFileSync(tmp);
    const want = (c) => uu.uuidFor('com.lowerthirds.engine', c);
    ok('both slices of a universal binary get a new UUID',
       r1.length === 2 && after.subarray(4096 + 32 + 72 + 8, 4096 + 32 + 72 + 24).equals(want(0x0100000c)) &&
       after.subarray(8192 + 32 + 72 + 8, 8192 + 32 + 72 + 24).equals(want(0x01000007)), JSON.stringify(r1));
    ok('...a different one per CPU, never the stock one', !want(0x0100000c).equals(want(0x01000007)) && r1[0].before === 'AAAAAAAA-AAAA-AAAA-AAAA-AAAAAAAAAAAA');
    let diff = 0; for (let i = 0; i < file.length; i++) if (file[i] !== after[i]) diff++;
    ok('...and nothing else in the file changes', diff <= 32 && after.length === file.length, diff + ' bytes');
    uu.patchFile(tmp, 'com.lowerthirds.engine');
    ok('patching again (afterPack runs per arch and again for universal) changes nothing', fs.readFileSync(tmp).equals(after));
    ok('the same UUID in every release (a Local Network permission keeps matching)', uu.hex(want(0x0100000c)) === uu.hex(uu.uuidFor('com.lowerthirds.engine', 0x0100000c)) &&
       /^[0-9A-F]{8}-[0-9A-F]{4}-5[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/.test(uu.hex(want(0x0100000c))));
    fs.writeFileSync(tmp, Buffer.from('#!/bin/sh\necho not a mach-o\n'));
    ok('a file that is not Mach-O is refused, not mangled', !!(() => { try { uu.patchFile(tmp, 'x'); return null; } catch (e) { return e; } })() && /not a mach-o/.test(fs.readFileSync(tmp, 'utf8')));
    fs.unlinkSync(tmp);
    let skipped = true;
    await uu({ electronPlatformName: 'win32', appOutDir: '/nonexistent', packager: { appInfo: { productFilename: 'X', id: 'x' } } }).catch(() => { skipped = false; });
    ok('the hook does nothing for a Windows or Linux build', skipped);
  }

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
  const coming = async (cur, manual) => { const st = []; await mu.controller({ isPackaged: () => true, currentVersion: () => cur, dir: () => os.tmpdir(), setState: (s) => st.push(s), source }).check(manual); return st[st.length - 1]; };
  let c1 = await coming('1.9.0', true);
  ok('controller: asked while the newest release has no .dmg yet -> says which version is coming', c1.status === 'current' && c1.announce === true && c1.waiting === '2.0.0');
  c1 = await coming('2.0.0', true);
  ok('controller: ...already on that version -> plain "up to date"', c1.status === 'current' && c1.announce === true && !c1.waiting);
  c1 = await coming('1.9.0', false);
  ok('controller: ...a background look doesn\'t announce it', c1.status === 'current' && c1.announce === false);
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
