// Updates without reinstalling (1.18):
//   hotupdate.js  - a release's own files (lt.html, the relay, the bin store, the packs)
//                   fetched, checked, kept in the app's data folder and run from the next
//                   start; a new version that doesn't come up is rolled back and never
//                   fetched again; a release that changes the app shell goes the long way.
//   tools/hot-bundle.js - what the release workflow publishes (lt-hot.json + .bin).
//   macupdate.js  - a full Mac update replaces the app in place (no dragging).
//   preload.js    - the banner says "Restart now".
//   relay.js + lt.html - the relay names its build; an OBS output page reloads itself
//                   onto a new build at a quiet moment, never cutting a verse.
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { execFileSync, spawn } = require('child_process');
const { JSDOM, VirtualConsole } = require('jsdom');
const hu = require('../hotupdate');
const mu = require('../macupdate');

const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (n, c) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await sleep(20); } return !!f(); };
const rejects = async (p) => { try { await p; return null; } catch (e) { return e; } };
const throwsMsg = (f) => { try { f(); return null; } catch (e) { return e.message; } };
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const made = [], tmp = (p) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), p)); made.push(d); return d; };
process.on('exit', () => made.forEach((d) => { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch (e) { /* still held open */ } }));   // whole copies of the app, about 70 MB a run
const ELECTRON = '42.4.0';

// A copy of the checkout's shell + hot files, to change one thing at a time.
// only: which of the hot files go along (all of them, unless told)
function copyApp(dest, { crlf = false, only = () => true } = {}) {
  const files = hu.SHELL_FILES.concat(['package.json']).concat(hu.listHotFiles(ROOT).filter(only));
  for (const f of files) {
    const d = path.join(dest, f);
    fs.mkdirSync(path.dirname(d), { recursive: true });
    let b = fs.readFileSync(path.join(ROOT, f));
    if (crlf && /\.js$/.test(f)) b = Buffer.from(b.toString('utf8').replace(/\r?\n/g, '\r\n'));
    fs.writeFileSync(d, b);
  }
  return dest;
}
// A bundle the way a hostile or broken server could hand one over: entries as given,
// a manifest that matches the bytes (so only the content checks can catch it).
function craft(version, entries, { hashes, docVersion } = {}) {
  const bundle = zlib.gzipSync(Buffer.from(JSON.stringify({ format: 1, version: docVersion || version,
    files: entries.map(e => ({ path: e.path, data: Buffer.from(e.data).toString('base64') })) })));
  const files = hashes || {};
  if (!hashes) entries.forEach(e => { files[e.path] = sha(Buffer.from(e.data)); });
  return { manifest: { format: 1, version, shell: 's', bundle: { name: hu.bundleName(version), size: bundle.length, sha256: sha(bundle) }, files }, bundle };
}
const MIN = [{ path: 'lt.html', data: '<html>x</html>' }, { path: 'relay.js', data: 'module.exports={}' }, { path: 'mediabin.js', data: '' }, { path: 'cast.js', data: '' }];

(async () => {
  /* ---------- 1) the shell id: what decides "hot" versus "install" ---------- */
  const SHELL = hu.shellId({ root: ROOT, electron: ELECTRON });
  ok('shell id: a sha-256', /^[0-9a-f]{64}$/.test(SHELL));
  const a = copyApp(tmp('lt-hot-a-'));
  const crlf = copyApp(tmp('lt-hot-crlf-'), { crlf: true });
  ok('shell id: the same for a Windows (CRLF) and a Mac (LF) copy of the same files',
     hu.shellId({ root: a, electron: ELECTRON }) === SHELL && hu.shellId({ root: crlf, electron: ELECTRON }) === SHELL);
  fs.appendFileSync(path.join(a, 'lt.html'), '\n<!-- a hot change -->');
  fs.appendFileSync(path.join(a, 'relay.js'), '\n// a hot change');
  fs.writeFileSync(path.join(a, 'looks', 'christmas', 'new-look.json'), '{}');
  const pkgA = JSON.parse(fs.readFileSync(path.join(a, 'package.json'), 'utf8'));
  pkgA.version = '9.9.9'; pkgA.devDependencies = Object.assign({}, pkgA.devDependencies, { leftpad: '1.0.0' });
  fs.writeFileSync(path.join(a, 'package.json'), JSON.stringify(pkgA));
  ok('shell id: unchanged by lt.html, the relay, the packs, the version or devDependencies',
     hu.shellId({ root: a, electron: ELECTRON }) === SHELL);
  ok('shell id: changed by another Electron', hu.shellId({ root: a, electron: '43.0.0' }) !== SHELL);
  for (const f of hu.SHELL_FILES) {
    const b = copyApp(tmp('lt-hot-b-'), { only: () => false });
    fs.appendFileSync(path.join(b, f), '\n// shell change');
    ok('shell id: changed by ' + f, hu.shellId({ root: b, electron: ELECTRON }) !== SHELL);
    fs.rmSync(b, { recursive: true, force: true });
  }
  pkgA.dependencies = Object.assign({}, pkgA.dependencies, { 'some-native-thing': '1.0.0' });
  fs.writeFileSync(path.join(a, 'package.json'), JSON.stringify(pkgA));
  ok('shell id: changed by a new dependency', hu.shellId({ root: a, electron: ELECTRON }) !== SHELL);
  ok('the shell list is everything main.js loads that the hot list does not carry',
     [...fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8').matchAll(/require\("\.\/([\w-]+)"\)/g)]
       .map(m => m[1] + '.js').every(f => hu.SHELL_FILES.includes(f) || hu.HOT_FILES.includes(f)));
  ok('every hot file and shell file is packaged in the installer too',
     hu.SHELL_FILES.concat(hu.HOT_FILES).every(f => require('../package.json').build.files.includes(f)));

  /* ---------- 2) what may be in a bundle ---------- */
  const good = ['lt.html', 'relay.js', 'mediabin.js', 'cast.js', 'looks/christmas/a.json', 'overlays/christmas/frame.html', 'overlays/christmas/thumbs/x.jpg'];
  const bad = ['main.js', 'preload.js', 'capture.js', 'textmenu.js', 'menus.js', 'package.json', '../lt.html', 'looks/../main.js', '/etc/passwd', 'looks//a.json',
               'looks/christmas/plates/x.svg', 'node_modules/x.js', 'looks\\a.json', 'C:/x', 'looks/./a.json', '', null, 'x'.repeat(201)];
  ok('hotPathOk: the app\'s own files and packs', good.every(hu.hotPathOk));
  ok('hotPathOk: nothing of the shell, nothing outside, no ".." (' + bad.length + ' refused)', !bad.some(hu.hotPathOk));

  /* ---------- 3) the bundle a release publishes ---------- */
  const t0 = Date.now();
  const built = hu.buildBundle({ root: ROOT, version: '1.18.0', electron: ELECTRON });
  // each is written on its own, on computers with a virus scanner: a pack of many small pictures keeps them in one file (tools/thumbs.js)
  ok('An update is no more than 1,300 files', hu.listHotFiles(ROOT).length <= 1300, hu.listHotFiles(ROOT).length);
  const names = Object.keys(built.manifest.files);
  ok('bundle: carries lt.html, the relay, the bin store, the looks and the OBS scenes (' + names.length + ' files)',
     ['lt.html', 'relay.js', 'mediabin.js', 'cast.js'].every(f => names.includes(f)) &&
     names.some(f => /^looks\/christmas\/.+\.json$/.test(f)) && names.includes('overlays/christmas/frame.html') &&
     names.includes('overlays/christmas/pack.json') && names.includes('overlays/christmas/medallion.js'));
  ok('bundle: nothing else (no shell, tests, plates or tools)', names.every(hu.hotPathOk) && !names.some(f => /plates|test|tools|main\.js/.test(f)));
  ok('bundle: small (' + (built.bundle.length / 1048576).toFixed(2) + ' MB) and quick to build (' + (Date.now() - t0) + ' ms)',
     built.bundle.length < 46 * 1048576);      // (the sample library's pictures, films and sounds are 11 MB of it, the small pictures of the three ready-made packs 14, 2,485 of them the church's, the fonts 10, the tutorial 0.2: 1.102.0 was at 39.94; the looks and small pictures of the packs since then brought 1.128.0 to 42.1, what reads a PDF 1.143.0 to 44.3; the updater takes up to 64)
  ok('manifest: version, shell, Electron, bundle name/size/sha, a sha per file',
     built.manifest.version === '1.18.0' && built.manifest.shell === SHELL && built.manifest.electron === ELECTRON &&
     built.manifest.bundle.name === 'lt-hot-1.18.0.bin' && built.manifest.bundle.size === built.bundle.length &&
     built.manifest.bundle.sha256 === sha(built.bundle) && built.manifest.files['lt.html'] === sha(fs.readFileSync(path.join(ROOT, 'lt.html'))));
  const files = hu.unpack(built.manifest, built.bundle);
  ok('unpack: every file comes back byte for byte',
     files.length === names.length && files.every(f => f.data.equals(fs.readFileSync(path.join(ROOT, f.path)))));
  ok('buildBundle: refuses a bad version', !!throwsMsg(() => hu.buildBundle({ root: ROOT, version: 'next', electron: ELECTRON })));

  /* ---------- 4) every check a download has to pass ---------- */
  const m0 = JSON.parse(JSON.stringify(built.manifest));
  const flip = Buffer.from(built.bundle); flip[flip.length - 9] ^= 1;
  ok('unpack: a changed byte -> checksum', /checksum/.test(throwsMsg(() => hu.unpack(m0, flip))));
  ok('unpack: a short download -> wrong size', /wrong size/.test(throwsMsg(() => hu.unpack(m0, built.bundle.subarray(0, 1000)))));
  ok('unpack: another format -> refused', /format/.test(throwsMsg(() => hu.unpack(Object.assign({}, m0, { format: 2 }), built.bundle))));
  let c = craft('1.18.0', MIN.concat([{ path: '../main.js', data: 'evil' }]));
  ok('unpack: a path outside the app folder is refused', /shouldn't/.test(throwsMsg(() => hu.unpack(c.manifest, c.bundle))));
  c = craft('1.18.0', MIN.concat([{ path: 'main.js', data: 'evil' }]));
  ok('unpack: a shell file (main.js) is refused', /shouldn't/.test(throwsMsg(() => hu.unpack(c.manifest, c.bundle))));
  c = craft('1.18.0', MIN.concat([{ path: 'lt.html', data: 'twice' }]),
            { hashes: { 'lt.html': sha('<html>x</html>'), 'relay.js': sha('module.exports={}'), 'mediabin.js': sha(''), 'cast.js': sha('') } });
  ok('unpack: the same file twice is refused', /shouldn't/.test(throwsMsg(() => hu.unpack(c.manifest, c.bundle))));
  c = craft('1.18.0', MIN.slice(1));
  ok('unpack: without lt.html -> missing', /missing lt\.html/.test(throwsMsg(() => hu.unpack(c.manifest, c.bundle))));
  c = craft('1.18.0', MIN, { hashes: { 'lt.html': sha('other'), 'relay.js': sha('module.exports={}'), 'mediabin.js': sha(''), 'cast.js': sha('') } });
  ok('unpack: a file that doesn\'t match its own sha is refused', /lt\.html/.test(throwsMsg(() => hu.unpack(c.manifest, c.bundle)) || ''));
  c = craft('1.18.0', MIN, { docVersion: '1.17.9' });
  ok('unpack: a bundle for another version is refused', /another version/.test(throwsMsg(() => hu.unpack(c.manifest, c.bundle))));
  c = craft('1.18.0', MIN); c.manifest.files['overlays/x/y.html'] = sha('z');
  ok('unpack: a file the manifest lists but the bundle lacks -> missing', /missing/.test(throwsMsg(() => hu.unpack(c.manifest, c.bundle))));
  const gzBomb = zlib.gzipSync(Buffer.alloc(300 * 1048576));
  const bomb = { format: 1, version: '1.18.0', bundle: { size: gzBomb.length, sha256: sha(gzBomb) }, files: {} };
  ok('unpack: a gzip bomb is refused, not unpacked', /damaged/.test(throwsMsg(() => hu.unpack(bomb, gzBomb))));

  /* The whole app is some 1,300 files, and writing them all for every step took this suite up to its time limit at GitHub.
     It is packed, downloaded, unpacked and run in full in 3, 6 and 7; where only the steps count, this has its own files and one pack. */
  const LITE = copyApp(tmp('lt-hot-lite-'), { only: (f) => hu.HOT_FILES.includes(f) || /^(looks|overlays)\/christmas\/[^/]+$/.test(f) });
  ok('the small copy is the same shell, and an app of its own', hu.shellId({ root: LITE, electron: ELECTRON }) === SHELL && hu.listHotFiles(LITE).length > hu.HOT_FILES.length && hu.listHotFiles(LITE).length < 200, hu.listHotFiles(LITE).length);

  /* ---------- 5) the hot folder: stage, trial, confirm, roll back ---------- */
  const H = tmp('lt-hot-state-');
  const opt = { dir: H, shell: SHELL, bundledVersion: '1.18.0' };
  ok('a new install starts on its own files', hu.pickAtBoot(opt) === null);
  const v1 = hu.buildBundle({ root: LITE, version: '1.18.1', electron: ELECTRON });
  hu.stage(H, v1.manifest, hu.unpack(v1.manifest, v1.bundle));
  ok('stage: writes <dir>/1.18.1 (with .hot.json) and sets it pending',
     fs.existsSync(path.join(H, '1.18.1', 'lt.html')) && fs.existsSync(path.join(H, '1.18.1', 'looks', 'christmas')) &&
     JSON.parse(fs.readFileSync(path.join(H, '1.18.1', '.hot.json'), 'utf8')).version === '1.18.1' && hu.readState(H).pending === '1.18.1');
  ok('stage: leaves no temp folder', !fs.readdirSync(H).some(n => /tmp/.test(n)));
  let p = hu.pickAtBoot(opt);
  ok('next start: runs 1.18.1, as a trial', p && p.version === '1.18.1' && p.trial === true && p.dir === path.join(H, '1.18.1'));
  ok('...recorded as trying', hu.readState(H).trying === '1.18.1');
  hu.confirm(H);
  let s = hu.readState(H);
  ok('confirm (the console came up): 1.18.1 is the working version', s.active === '1.18.1' && !s.trying && !s.pending);
  p = hu.pickAtBoot(opt);
  ok('the start after that: 1.18.1, no longer a trial', p && p.version === '1.18.1' && p.trial === false);

  const v2 = hu.buildBundle({ root: LITE, version: '1.18.2', electron: ELECTRON });
  hu.stage(H, v2.manifest, hu.unpack(v2.manifest, v2.bundle));
  p = hu.pickAtBoot(opt);
  ok('1.18.2 arrives: tried on the next start', p.version === '1.18.2' && p.trial);
  // the app dies on 1.18.2 before the console comes up; it is started again
  p = hu.pickAtBoot(opt);
  s = hu.readState(H);
  ok('a trial that never confirmed: back to 1.18.1, and 1.18.2 is marked bad',
     p && p.version === '1.18.1' && p.trial === false && s.bad.includes('1.18.2') && !s.trying && !s.pending);
  hu.stage(H, v2.manifest, hu.unpack(v2.manifest, v2.bundle));
  p = hu.pickAtBoot(opt);
  ok('a bad version is not tried again even if it turns up pending', p.version === '1.18.1');

  const v3 = hu.buildBundle({ root: LITE, version: '1.18.3', electron: ELECTRON });
  hu.stage(H, v3.manifest, hu.unpack(v3.manifest, v3.bundle));
  p = hu.pickAtBoot(opt);
  s = hu.rollback(H, p.version);
  ok('rollback (main.js: the console didn\'t start in 45 s): marked bad, its folder removed, 1.18.1 kept',
     s.bad.includes('1.18.3') && !fs.existsSync(path.join(H, '1.18.3')) && s.active === '1.18.1');
  ok('...and the next start is on 1.18.1', hu.pickAtBoot(opt).version === '1.18.1');
  ok('a full install of 1.19.0 outranks the hot 1.18.1 (no stale files run)',
     hu.pickAtBoot({ dir: H, shell: SHELL, bundledVersion: '1.19.0' }) === null);
  ok('...and forgets it', hu.readState(H).active === null);
  hu.writeState(H, { active: '1.18.1', bad: s.bad });
  ok('files for another shell (an Electron bump) are never run', hu.pickAtBoot({ dir: H, shell: 'f'.repeat(64), bundledVersion: '1.18.0' }) === null);
  hu.writeState(H, { active: '1.18.1', bad: s.bad });
  fs.unlinkSync(path.join(H, '1.18.1', 'relay.js'));
  ok('an incomplete folder is never run', hu.pickAtBoot(opt) === null);
  fs.writeFileSync(path.join(H, 'state.json'), '{not json');
  ok('a damaged state file: starts on its own files', hu.pickAtBoot(opt) === null);
  const v4 = hu.buildBundle({ root: LITE, version: '1.18.4', electron: ELECTRON });
  hu.stage(H, v4.manifest, hu.unpack(v4.manifest, v4.bundle)); hu.pickAtBoot(opt); hu.confirm(H);
  ok('confirm tidies the folders it no longer needs', JSON.stringify(fs.readdirSync(H).sort()) === '["1.18.4","state.json"]');
  fs.rmSync(H, { recursive: true, force: true });

  /* ---------- 6) check(): against a stand-in for github.com ---------- */
  const hits = { manifest: 0, bundle: 0 };
  let rel = null;                                         // { manifest, bundle } or null (no lt-hot.json)
  let tamper = false;
  const server = http.createServer((req, res) => {
    const base = 'http://127.0.0.1:' + server.address().port;
    if (req.url === '/o/r/releases/latest/download/lt-hot.json') {
      hits.manifest++;
      if (!rel) { res.writeHead(404); return res.end('Not Found'); }
      res.writeHead(302, { Location: base + '/cdn/manifest' }); return res.end();
    }
    if (req.url === '/cdn/manifest') { res.writeHead(200, { 'Content-Type': 'application/octet-stream' }); return res.end(JSON.stringify(rel.manifest)); }
    const dl = /^\/o\/r\/releases\/download\/v([^/]+)\/(.+)$/.exec(req.url);
    if (dl && rel && dl[1] === rel.manifest.version && dl[2] === rel.manifest.bundle.name) {
      res.writeHead(302, { Location: base + '/cdn/bundle' }); return res.end();
    }
    if (req.url === '/cdn/bundle') {
      hits.bundle++;
      const b = Buffer.from(rel.bundle); if (tamper) b[100] ^= 1;
      res.writeHead(200, { 'Content-Length': b.length });
      let i = 0; (function pump() { if (i >= b.length) return res.end(); res.write(b.subarray(i, i + 64 * 1024)); i += 64 * 1024; setImmediate(pump); })();
      return;
    }
    res.writeHead(404); res.end();
  });
  // this process builds the bundles between two requests, and an old Mac takes more than the usual five seconds for one:
  // the kept connection must not have run out by then (the next request would find it closed, "ECONNRESET")
  server.keepAliveTimeout = 120000;
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const source = { base: 'http://127.0.0.1:' + server.address().port, owner: 'o', repo: 'r' };
  const D = tmp('lt-hot-check-');
  const chk = (over) => hu.check(Object.assign({ dir: D, shell: SHELL, current: '1.18.0', source }, over || {}));

  let r = await chk();
  ok('check: a release without lt-hot.json (1.17 and older) -> "none"', r.kind === 'none');
  rel = hu.buildBundle({ root: LITE, version: '1.18.0', electron: ELECTRON });
  r = await chk();
  ok('check: the version running -> "current", nothing downloaded', r.kind === 'current' && hits.bundle === 0);
  rel = hu.buildBundle({ root: LITE, version: '1.18.1', electron: '43.0.0' });
  r = await chk();
  ok('check: a newer release on another shell -> "full" (the installer path), nothing downloaded', r.kind === 'full' && r.version === '1.18.1' && hits.bundle === 0);
  rel = hu.buildBundle({ root: ROOT, version: '1.18.1', electron: ELECTRON });
  tamper = true;
  let e = await rejects(chk());
  ok('check: a download that doesn\'t match its checksum rejects and stages nothing',
     e && /checksum/.test(e.message) && !fs.existsSync(path.join(D, '1.18.1')) && hu.readState(D).pending === null);
  tamper = false;
  const prog = [];
  r = await chk({ onProgress: (x) => prog.push(x) });
  ok('check: a newer release on this shell -> downloaded, checked, staged: "ready"',
     r.kind === 'ready' && r.version === '1.18.1' && hu.readState(D).pending === '1.18.1' && fs.existsSync(path.join(D, '1.18.1', 'lt.html')));
  ok('check: download progress climbs to 100 (' + prog.length + ' steps)', prog.length >= 2 && prog[prog.length - 1] === 100);
  const nb = hits.bundle;
  r = await chk();
  ok('check: already staged -> "ready" again without downloading it again', r.kind === 'ready' && hits.bundle === nb);
  const st = hu.readState(D); st.bad = ['1.18.1']; st.pending = null; hu.writeState(D, st);
  r = await chk();
  ok('check: a version that failed to start here -> "bad", never fetched again', r.kind === 'bad' && hits.bundle === nb);
  rel = hu.buildBundle({ root: LITE, version: '1.18.1', electron: ELECTRON });
  rel.manifest.bundle.size = 200 * 1048576;
  e = await rejects(chk({ current: '1.17.0', dir: tmp('lt-hot-big-') }));
  ok('check: a bundle over the size limit is refused before downloading', e && /bad bundle/.test(e.message));
  server.close();
  e = await rejects(chk({ timeout: 500 }));
  ok('check: no network -> rejects (main.js reports it quietly)', !!e);

  /* ---------- 7) a staged version is complete: its relay serves its own files ---------- */
  const S = tmp('lt-hot-run-');
  const v9 = hu.buildBundle({ root: ROOT, version: '1.18.9', electron: ELECTRON });
  const vdir = hu.stage(S, v9.manifest, hu.unpack(v9.manifest, v9.bundle));
  const hotRelay = require(path.join(vdir, 'relay.js'));
  const PORT = 7700 + Math.floor(Math.random() * 80);
  const srv = hotRelay.start({ port: PORT, htmlFile: path.join(vdir, 'lt.html'), quiet: true, mediaDir: path.join(S, 'bin') });
  await new Promise(res => srv.once('listening', res));
  const get = (u) => new Promise((res, rej) => http.get({ host: '127.0.0.1', port: PORT, path: u, headers: { Host: 'localhost:' + PORT } }, (rs) => {
    const ch = []; rs.on('data', d => ch.push(d)); rs.on('end', () => res({ status: rs.statusCode, body: Buffer.concat(ch) }));
  }).on('error', rej));
  let g = await get('/');
  ok('the hot relay (loaded from the hot folder) serves the hot lt.html', g.status === 200 && g.body.equals(fs.readFileSync(path.join(vdir, 'lt.html'))));
  g = await get('/packs');
  ok('...and the Christmas pack from the hot folder', g.status === 200 && /christmas/.test(g.body.toString()));
  g = await get('/overlays/christmas/frame.html');
  ok('...and the OBS scenes', g.status === 200 && /<html/i.test(g.body.toString()));
  ok('the hot relay is the hot folder\'s, not the app\'s', require.resolve(path.join(vdir, 'relay.js')) !== require.resolve('../relay'));
  // the relay says which lt.html it serves, first thing on every connection
  const firstFrames = await new Promise((res) => {
    const rq = http.get({ host: '127.0.0.1', port: PORT, path: '/events?role=output&via=obs&sid=abcdefghij', headers: { Host: 'localhost:' + PORT } }, (rs) => {
      let buf = ''; rs.on('data', (d) => { buf += d; if (/data: /.test(buf)) { rq.destroy(); res(buf); } });
    });
  });
  const hello = JSON.parse((/data: (.*)/.exec(firstFrames) || [])[1] || 'null');
  ok('relay: the first event names its build (a hash of the lt.html it serves)',
     hello && hello.type === 'hello' && hello.build === sha(fs.readFileSync(path.join(vdir, 'lt.html'))).slice(0, 16));
  srv.close();
  fs.rmSync(S, { recursive: true, force: true });

  /* ---------- 8) tools/hot-bundle.js: what the release workflow runs ---------- */
  const O = tmp('lt-hot-out-');
  const outTxt = execFileSync(process.execPath, [path.join(ROOT, 'tools', 'hot-bundle.js'), O], { cwd: ROOT, encoding: 'utf8' });
  const ver = require('../package.json').version;
  const man = JSON.parse(fs.readFileSync(path.join(O, 'lt-hot.json'), 'utf8'));
  const bin = fs.readFileSync(path.join(O, 'lt-hot-' + ver + '.bin'));
  ok('hot-bundle.js: writes lt-hot.json + lt-hot-' + ver + '.bin', man.version === ver && man.bundle.name === 'lt-hot-' + ver + '.bin' && /lt-hot/.test(outTxt));
  ok('hot-bundle.js: the manifest matches the bundle and this checkout\'s shell',
     hu.unpack(man, bin).length === Object.keys(man.files).length &&
     man.shell === hu.shellId({ root: ROOT, electron: man.electron }) && /^\d+\.\d+\.\d+/.test(man.electron));
  let ev = ''; try { ev = require('electron/package.json').version; } catch (x) {}
  ok('hot-bundle.js: the Electron version is the one the installer is built with (' + man.electron + ')',
     !ev || man.electron === ev);
  fs.rmSync(O, { recursive: true, force: true });
  const rw = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'release.yml'), 'utf8');
  ok('release.yml: builds the hot bundle and attaches lt-hot.json + the .bin to the release',
     /tools\/hot-bundle\.js/.test(rw) && /lt-hot\.json/.test(rw) && /lt-hot-[^\s'"]*\.bin/.test(rw));

  /* ---------- 9) main.js: hot first, trial, rollback, restart ---------- */
  const main = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  ok('main.js: picks the hot folder at start (pickAtBoot) and loads its relay from there',
     /hot\.pickAtBoot\(/.test(main) && /require\(path\.join\(HOT\.dir, "relay\.js"\)\)/.test(main) && /HOT \? path\.join\(HOT\.dir, "lt\.html"\)/.test(main));
  ok('main.js: a hot relay that throws on load is marked bad, and the app picks again (the version that last worked, else its own)',
     /for \(let tries = 0;[^\n]*!relay; tries\+\+\)[\s\S]{0,200}hot\.pickAtBoot\([\s\S]{0,400}catch \(e\) \{[\s\S]{0,200}hot\.rollback\(hotDir\(\), HOT\.version\)[\s\S]{0,80}HOT = null; relay = null;/.test(main) &&
     /if \(!relay\) relay = require\("\.\/relay"\)/.test(main));
  ok('main.js: hot updates only in the packaged app (npm start runs the checkout)', /if \(hot && app\.isPackaged\)/.test(main));
  const probe = (/executeJavaScript\('([^']+)'/.exec(main) || [])[1] || '';
  ok('main.js: the trial is confirmed by the console really coming up (Clear All + header), within 45 s',
     /ltClearAll/.test(probe) && /\.apphead/.test(probe) && /45000/.test(main) && /hot\.confirm\(hotDir\(\)\)/.test(main));
  ok('main.js: a failed trial rolls back and relaunches', /function failTrial[\s\S]{0,200}hot\.rollback[\s\S]{0,80}app\.relaunch\(\);\s*app\.exit\(0\)/.test(main));
  ok('main.js: the check goes hot first; the installer path only for "full"/"none"', /async function checkHotFirst/.test(main) && /fullCheck\(\);\s*\}\s*function fullCheck/.test(main));
  ok('main.js: "Restart now" on a hot update is a relaunch', /if \(updateState && updateState\.hot\) \{ app\.relaunch\(\); app\.quit\(\); return; \}/.test(main));
  ok('main.js: the version shown is the hot one (About, banner, Mac check)',
     /function appVersion\(\) \{ return \(HOT && HOT\.version\) \|\| app\.getVersion\(\); \}/.test(main) &&
     /currentVersion: \(\) => appVersion\(\)/.test(main) && /version: appVersion\(\)/.test(main));
  // the probe must find what it looks for in the real console
  const html = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8');
  const errs = [];
  const vc = new VirtualConsole(); vc.on('jsdomError', (x) => errs.push(String(x && x.message || x)));
  const cdom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) { w.ResizeObserver = class { observe() {} }; w.EventSource = class { close() {} };
      w.requestAnimationFrame = (cb) => setTimeout(cb, 0); w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.fetch = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}), text: () => Promise.resolve('') }); } });
  await until(() => cdom.window.document.querySelector('.apphead'), 3000);
  ok('the console answers main.js\'s probe (' + probe.replace(/\s+/g, ' ').slice(0, 60) + '…)', cdom.window.eval(probe) === true);
  cdom.window.close();

  /* ---------- 10) Mac: replace the app in place ---------- */
  ok('appBundleOf: …/X.app/Contents/MacOS/X -> …/X.app',
     mu.appBundleOf('/Applications/Lower Thirds Engine.app/Contents/MacOS/Lower Thirds Engine') === '/Applications/Lower Thirds Engine.app' &&
     mu.appBundleOf('/usr/bin/node') === null);
  const M = tmp('lt-mac-swap-');
  const mkApp = (dir, name, version) => {
    const appP = path.join(dir, name);
    fs.mkdirSync(path.join(appP, 'Contents', 'MacOS'), { recursive: true });
    fs.writeFileSync(path.join(appP, 'Contents', 'Info.plist'),
      '<?xml version="1.0"?><plist><dict><key>CFBundleName</key><string>LTE</string>\n<key>CFBundleShortVersionString</key>\n  <string>' + version + '</string></dict></plist>');
    fs.writeFileSync(path.join(appP, 'Contents', 'MacOS', 'bin'), 'v' + version);
    return appP;
  };
  const appsDir = path.join(M, 'Applications'); fs.mkdirSync(appsDir);
  const OLD = mkApp(appsDir, 'Lower Thirds Engine.app', '1.18.0');
  ok('bundleVersion: reads CFBundleShortVersionString', mu.bundleVersion(OLD) === '1.18.0' && mu.bundleVersion(path.join(M, 'nope.app')) === '');
  ok('canSwap: an app in a folder this user can write to', mu.canSwap(OLD) === true);
  ok('canSwap: not from a mounted installer, App Translocation, or a non-app path',
     !mu.canSwap('/Volumes/Lower Thirds Engine/Lower Thirds Engine.app') &&
     !mu.canSwap('/private/var/folders/x/T/AppTranslocation/ABC/d/Lower Thirds Engine.app') && !mu.canSwap(appsDir) && !mu.canSwap(null));
  if (process.getuid && process.getuid() !== 0) {
    const ro = path.join(M, 'ro'); fs.mkdirSync(ro); const roApp = mkApp(ro, 'A.app', '1'); fs.chmodSync(ro, 0o555);
    ok('canSwap: not where this user can\'t write (an admin-owned /Applications)', mu.canSwap(roApp) === false);
    fs.chmodSync(ro, 0o755);
  }
  // stageApp with a stand-in for hdiutil/ditto: "attach" puts the new app on the mount point
  const UPD = path.join(M, 'updates'); fs.mkdirSync(UPD);
  const calls = [];
  const fakeExec = (newVersion) => async (cmd, args) => {
    calls.push([cmd].concat(args));
    if (cmd === 'hdiutil' && args[0] === 'attach') { mkApp(args[args.indexOf('-mountpoint') + 1], 'Lower Thirds Engine.app', newVersion); return ''; }
    if (cmd === 'ditto') { fs.cpSync(args[0], args[1], { recursive: true }); return ''; }
    if (cmd === 'hdiutil' && args[0] === 'detach') { fs.rmSync(args[1], { recursive: true, force: true }); fs.mkdirSync(args[1]); return ''; }
    throw new Error('unexpected ' + cmd);
  };
  const staged = await mu.stageApp(path.join(UPD, 'x.dmg'), UPD, { version: '1.19.0', exec: fakeExec('1.19.0') });
  ok('stageApp: mounts the .dmg read-only and hidden, copies the app out with ditto, unmounts',
     calls[0][0] === 'hdiutil' && calls[0].includes('-readonly') && calls[0].includes('-nobrowse') && calls[1][0] === 'ditto' &&
     calls[calls.length - 1][0] === 'hdiutil' && calls[calls.length - 1][1] === 'detach');
  ok('stageApp: the staged app is the new version, beside the downloads', staged === path.join(UPD, 'staged', 'Lower Thirds Engine.app') &&
     mu.bundleVersion(staged) === '1.19.0' && !fs.existsSync(path.join(UPD, 'staged', '.mnt')));
  calls.length = 0;
  e = await rejects(mu.stageApp(path.join(UPD, 'x.dmg'), UPD, { version: '1.19.0', exec: fakeExec('1.18.5') }));
  ok('stageApp: an installer holding another version is refused (and still unmounted)',
     e && /1\.18\.5, not 1\.19\.0/.test(e.message) && calls[calls.length - 1][1] === 'detach');

  // the swap script, run for real with /bin/sh (fake `open` and `xattr` on PATH). It is a
  // macOS script: on Windows there is no /bin/sh, so this part runs on the Mac and Linux.
  if (process.platform === 'win32') console.log('SKIP  swap script (no /bin/sh on Windows; the Mac CI job runs it)');
  else {
  const binDir = path.join(M, 'bin'); fs.mkdirSync(binDir);
  const logF = path.join(M, 'calls.log');
  for (const tool of ['open', 'xattr']) fs.writeFileSync(path.join(binDir, tool), '#!/bin/sh\necho "' + tool + ' $*" >> "' + logF + '"\n', { mode: 0o755 });
  const runSwap = async (pid, oldP, newP) => {
    const sh = mu.writeSwapScript(path.join(M, 'sw'));
    const ch = spawn('/bin/sh', [sh, String(pid), oldP, newP, 'open'], { env: Object.assign({}, process.env, { PATH: binDir + ':' + process.env.PATH }) });
    return new Promise((res) => ch.on('exit', (code) => res(code)));
  };
  await mu.stageApp(path.join(UPD, 'x.dmg'), UPD, { version: '1.19.0', exec: fakeExec('1.19.0') });
  const sleeper = spawn(process.execPath, ['-e', 'setTimeout(()=>{},700)']);
  const t1 = Date.now();
  let code = await runSwap(sleeper.pid, OLD, staged);
  ok('swap: waits for the app to quit first (' + (Date.now() - t1) + ' ms)', Date.now() - t1 >= 500);
  const log = fs.existsSync(logF) ? fs.readFileSync(logF, 'utf8') : '';
  ok('swap: the new version is where the old one was, nothing left over',
     code === 0 && mu.bundleVersion(OLD) === '1.19.0' && !fs.existsSync(staged) && !fs.existsSync(OLD + '.previous'));
  ok('swap: clears quarantine on it and opens it', /xattr -dr com\.apple\.quarantine .*Lower Thirds Engine\.app/.test(log) && /open .*Applications\/Lower Thirds Engine\.app/.test(log));
  fs.writeFileSync(logF, '');
  code = await runSwap(999999, OLD, path.join(UPD, 'staged', 'gone.app'));
  ok('swap: with no new app it changes nothing (the app stays put)', code !== 0 && mu.bundleVersion(OLD) === '1.19.0');
  }

  // the controller: in place when it can, the installer when it can't
  const BODY = Buffer.from('dmg bytes');
  const gh = http.createServer((req, res) => {
    const base = 'http://127.0.0.1:' + gh.address().port;
    if (req.url === '/o/r/releases/latest') { res.writeHead(302, { Location: base + '/o/r/releases/tag/v1.20.0' }); return res.end(); }
    if (req.url === '/o/r/releases/download/v1.20.0/' + mu.dmgName('1.20.0')) { res.writeHead(200, { 'Content-Length': BODY.length }); return res.end(BODY); }
    res.writeHead(404); res.end();
  });
  await new Promise(rr => gh.listen(0, '127.0.0.1', rr));
  const gsrc = { base: 'http://127.0.0.1:' + gh.address().port, owner: 'o', repo: 'r' };
  const mkCtl = (over) => {
    const st2 = { states: [], quits: 0, opened: [], spawned: [] };
    const dir = tmp('lt-mac-ctl-');
    const ctl = mu.controller(Object.assign({
      currentVersion: () => '1.19.0', isPackaged: () => true, dir: () => dir, source: gsrc,
      setState: (x) => st2.states.push(x), openPath: async (f) => { st2.opened.push(f); return ''; }, quit: () => st2.quits++,
      appPath: () => OLD, exec: fakeExec('1.20.0'), pid: 4242, quitDelay: 5,
      spawn: (cmd, args, opts) => { st2.spawned.push({ cmd, args, opts }); return { unref() {} }; },
    }, over || {}));
    return { ctl, st2, dir };
  };
  let { ctl, st2 } = mkCtl();
  await ctl.check(false);
  let last = st2.states[st2.states.length - 1];
  ok('Mac controller: a full update is staged and offered as "restart and it updates itself"',
     last.status === 'ready' && last.newVersion === '1.20.0' && last.inPlace === true && !last.manual && mu.bundleVersion(ctl.ready.staged) === '1.20.0');
  ok('Mac controller: Restart now starts the swap (detached) and quits; nothing to open',
     (await ctl.install()) === true && st2.spawned.length === 1 && st2.spawned[0].cmd === '/bin/sh' &&
     JSON.stringify(st2.spawned[0].args.slice(1)) === JSON.stringify(['4242', OLD, ctl.ready.staged, 'open']) &&
     st2.spawned[0].opts.detached === true && st2.opened.length === 0 && (await sleep(30), st2.quits === 1));
  ({ ctl, st2 } = mkCtl({ appPath: () => '/Volumes/Lower Thirds Engine/Lower Thirds Engine.app' }));
  await ctl.check(false);
  last = st2.states[st2.states.length - 1];
  ok('Mac controller: run from the installer itself -> the old way (open it, drag)', last.status === 'ready' && last.manual === true && !last.inPlace);
  ok('...Install opens the .dmg', (await ctl.install()) === true && st2.opened.length === 1 && st2.spawned.length === 0);
  ({ ctl, st2 } = mkCtl({ exec: async () => { throw new Error('hdiutil: no mount'); } }));
  await ctl.check(false);
  last = st2.states[st2.states.length - 1];
  ok('Mac controller: if the copy-out fails, the .dmg is still offered', last.status === 'ready' && last.manual === true && /no mount/.test(ctl.ready.stageError || ''));
  ({ ctl, st2 } = mkCtl({ appPath: () => null }));
  await ctl.check(false);
  ok('Mac controller: no app path (a dev checkout) -> the old way', st2.states[st2.states.length - 1].manual === true);
  gh.close();
  fs.rmSync(M, { recursive: true, force: true });

  /* ---------- 11) the banner ---------- */
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: 'http://localhost:7777/', runScripts: 'outside-only', pretendToBeVisual: true });
  const handlers = {}, sent = [];
  dom.window.require = (m) => m === 'electron' ? { contextBridge: { exposeInMainWorld: () => {} },
    ipcRenderer: { on: (ch, cb) => { handlers[ch] = cb; }, send: (ch) => sent.push(ch), invoke: async () => {} } } : null;
  dom.window.eval(fs.readFileSync(path.join(ROOT, 'preload.js'), 'utf8'));
  if (dom.window.document.readyState === 'loading') await new Promise(rr => dom.window.addEventListener('DOMContentLoaded', rr));
  const banner = () => dom.window.document.getElementById('lt-upd');
  const btn = () => banner().querySelector('.btn');
  handlers['updater:status'](null, { status: 'ready', newVersion: '1.18.1', hot: true });
  ok('banner (hot): "Update ready (v1.18.1) — restart to use it", button "Restart now"',
     /Update ready.*1\.18\.1.*restart to use it/.test(banner().textContent) && /next time you open the app/.test(banner().textContent) && btn().textContent === 'Restart now');
  btn().click();
  ok('banner (hot): Restart now sends updater:install (main.js relaunches)', sent.includes('updater:install'));
  handlers['updater:status'](null, { status: 'ready', newVersion: '1.20.0', inPlace: true });
  ok('banner (Mac, in place): "restart and the app updates itself", nothing about dragging',
     /restart and the app updates itself/.test(banner().textContent) && !/Applications/.test(banner().textContent) && btn().textContent === 'Restart now');
  handlers['updater:status'](null, { status: 'error', quiet: false, message: 'Version 1.18.2 didn\'t start on this computer, so the app stays on 1.18.1.' });
  ok('banner: a version that didn\'t start says so, and which one it stays on',
     /Update skipped\. Version 1\.18\.2 didn't start on this computer, so the app stays on 1\.18\.1\./.test(banner().textContent));
  /* ---------- 11b) you see it while the app is open, and after closing the banner ---------- */
  const shown = () => banner().classList.contains('show');
  const say = async (s) => { handlers['updater:status'](null, s); await sleep(40); };
  await say({ status: 'ready', newVersion: '1.30.0', hot: true });
  banner().querySelector('.x').click();
  await say({ status: 'ready', newVersion: '1.30.0', hot: true });
  ok('banner: closed with x, it stays closed for that version', !shown());
  await say({ status: 'ready', newVersion: '1.30.0', hot: true, asked: true });
  ok('banner: Check for Updates brings a closed one back, with its button', shown() && btn().style.display !== 'none' && /1\.30\.0/.test(banner().textContent));
  banner().querySelector('.x').click();
  await say({ status: 'ready', newVersion: '1.31.0', hot: true });
  ok('banner: a newer version shows by itself, also after the last one was closed', shown() && /1\.31\.0/.test(banner().textContent));
  await say({ status: 'current', announce: true, version: '1.31.0' });
  ok('banner: "You\'re up to date" when asked', shown() && /up to date.*1\.31\.0/.test(banner().textContent));
  await say({ status: 'ready', newVersion: '1.32.0', hot: true });
  await sleep(3700);
  ok('banner: an update that gets ready right after "You\'re up to date" is not taken down with it', shown() && /Update ready.*1\.32\.0/.test(banner().textContent));
  await say({ status: 'current', announce: true, waiting: '1.53.0', version: '1.52.0' });
  ok('banner (Mac): a version without its Mac app yet is called coming, not "up to date"',
     shown() && /1\.53\.0 is coming/.test(banner().textContent) && !/up to date/i.test(banner().textContent));
  await say({ status: 'current', announce: false, waiting: '1.53.0' });
  ok('banner (Mac): ...and only when asked', !shown());
  dom.window.close();

  // main.js's own update steps, run with the parts around them stood in for
  function bootMain(o) {
    const cut = (from, to) => { const a = main.indexOf(from), b = main.indexOf(to, a); if (a < 0 || b < 0) throw new Error('main.js: ' + from); return main.slice(a, b); };
    const src = cut('let updateState = ', '/* ----- hot updates') +
      cut('// asked: the operator asked', '/* ---------------- Mac updates') + '\nfunction macInstall() {}\nfunction casting() { return S.casting; }\nfunction mayEnd() { S.asked++; return S.yes; }\nfunction endCast(then) { S.casting = false; S.did.push("file ended"); then(); }\nfunction macCheck() { S.mac.push(manualCheck); if (S.onMac) S.onMac(setUpdate); }\n' +
      'return { check: (m) => { manualCheck = !!m; safeCheckForUpdates(); }, set: setUpdate, state: () => updateState, timer: () => !!updateTimer, start: () => { updateTimer = setInterval(() => {}, 1e6); } };';
    const S = { sent: [], checks: [], ipc: {}, mac: [], full: 0, did: [], ev: {}, onMac: null, answer: null, casting: false, asked: 0, yes: false };
    const up = { on: (n, f) => { S.ev[n] = f; }, checkForUpdates: () => { S.full++; return Promise.resolve(null); }, quitAndInstall: () => { S.did.push('install'); } };
    const f = new Function('S', 'hot', 'app', 'win', 'ipcMain', 'autoUpdater', 'macUpdate', 'IS_MAC', 'HOT', 'SHELL_ID', 'hotBusy', 'hotDir', 'appVersion', 'logInfo', 'IS_OK', src);
    const api = f(S, { check: async (a) => { S.checks.push(a.current); const r = S.answer; if (a.onProgress && r && r.kind === 'ready') a.onProgress(50); if (r instanceof Error) throw r; return r; } },
      { isPackaged: true, relaunch: () => S.did.push('relaunch'), quit: () => S.did.push('quit') },
      { isDestroyed: () => false, webContents: { send: (ch, s) => S.sent.push(s) } },
      { on: (ch, fn) => { S.ipc[ch] = fn; }, handle: () => {} }, o.mac ? null : up, o.mac ? {} : null, !!o.mac, { version: '1.50.0' }, 'shell', false, () => '/x', () => '1.50.0', () => {}, true);
    return Object.assign(api, { S, last: () => S.sent[S.sent.length - 1], go: async (ans, m) => { S.answer = ans; api.check(m); await sleep(15); } });
  }
  let m = bootMain({ mac: true }); m.start();
  await m.go({ kind: 'ready', version: '1.51.0' });
  ok('main.js: an update that is ready shows, and the app keeps looking', m.last().status === 'ready' && m.last().newVersion === '1.51.0' && m.timer());
  let n = m.S.sent.length;
  await m.go({ kind: 'current', version: '1.51.0' });
  ok('main.js: a later look that finds nothing newer leaves the banner alone (compared with the ready one)', m.S.sent.length === n && m.S.checks[m.S.checks.length - 1] === '1.51.0');
  await m.go(new Error('offline'));
  ok('main.js: ...so does one without internet', m.S.sent.length === n && m.state().newVersion === '1.51.0');
  await m.go({ kind: 'ready', version: '1.52.0' });
  ok('main.js: a newer one takes its place, with no "downloading" in between: one restart is enough',
     m.S.sent.length === n + 1 && m.last().status === 'ready' && m.last().newVersion === '1.52.0' && m.last().hot === true);
  m.S.onMac = (set) => set({ status: 'current', waiting: '1.53.0' });
  await m.go({ kind: 'full', version: '1.53.0' });
  ok('main.js (Mac): a whole-app version without its Mac app doesn\'t take the ready one away', m.S.mac.length === 1 && m.state().newVersion === '1.52.0');
  m.S.answer = { kind: 'current', version: '1.52.0' };
  m.S.ipc['updater:check'](); await sleep(15);
  ok('main.js: Check for Updates shows the ready one again', m.last().asked === true && m.last().status === 'ready' && m.last().newVersion === '1.52.0');
  { const did = m.S.did.length; m.S.casting = true; m.S.ipc['updater:install']();
    ok('main.js: Restart now while it records: it asks, and No leaves everything going', m.S.asked === 1 && m.S.did.length === did && m.S.casting);
    m.S.yes = true; const was = m.S.did.length; m.S.ipc['updater:install'](); ok('main.js: ...Yes: the file is finished first, then it restarts', m.S.did.slice(was).join() === 'file ended,relaunch,quit', m.S.did); m.S.did.length = did; m.S.yes = false; }
  m.S.ipc['updater:install']();
  ok('main.js: Restart now on it relaunches', m.S.did.join() === 'relaunch,quit');
  m.S.onMac = (set) => { set({ status: 'downloading', percent: 5 }); set({ status: 'ready', newVersion: '1.53.0', inPlace: true }); };
  await m.go({ kind: 'full', version: '1.53.0' });
  ok('main.js (Mac): the whole-app version takes over once it is ready', m.last().newVersion === '1.53.0' && m.last().inPlace === true && !m.last().hot);
  n = m.S.checks.length; await m.go({ kind: 'current', version: '1.53.0' });
  ok('main.js: a whole-app update on disk: no more looking', m.S.checks.length === n && m.state().newVersion === '1.53.0');
  m.set({ status: 'error', message: "Couldn't open the installer", force: true });
  ok('main.js: a ready update that turns out not to work is said', m.last().status === 'error');

  m = bootMain({ mac: false }); m.start();
  await m.go({ kind: 'full', version: '1.53.0' });
  ok('main.js (Windows): a whole-app version goes to the installer path', m.S.full === 1);
  const winMain = main.slice(main.indexOf('function setupUpdater'), main.indexOf('/* ----- IPC from the renderer'));
  ok('main.js (Windows): the downloaded installer stops the looking, and every state goes through setUpdate',
     /update-downloaded"[\s\S]{0,600}stopUpdateTimer\(\);\s*setUpdate\(\{ status: "ready"/.test(winMain) && !/updateState = \{/.test(main.slice(main.indexOf('function updateReady'))));
  await m.go({ kind: 'current', version: '1.50.0' }, true);
  ok('main.js: asked and nothing newer: "You\'re up to date"', m.last().status === 'current' && m.last().announce === true);
  await m.go({ kind: 'current', version: '1.50.0' });
  ok('main.js: the 5-minute look says nothing', m.last().status === 'current' && !m.last().announce);

  /* ---------- 12) OBS picks up the new build by itself, at a quiet moment ---------- */
  function bootOutput() {
    const sse = [], reloads = [];
    const vc2 = new VirtualConsole();
    vc2.on('jsdomError', (x) => { if (/navigation/i.test(String(x && x.message))) reloads.push(Date.now()); });
    const d = new JSDOM(html, { url: 'http://localhost:7777/output', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc2,
      beforeParse(w) {
        w.ResizeObserver = class { observe() {} };
        w.EventSource = class { constructor(u) { this.url = String(u); sse.push(this); setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
        w.requestAnimationFrame = (cb) => setTimeout(cb, 0);
        w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
        w.fetch = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}), text: () => Promise.resolve('') });
      } });
    const send = (obj) => sse[sse.length - 1].onmessage({ data: JSON.stringify(obj) });
    return { d, sse, reloads, send };
  }
  const W = cdomCfg();
  function cdomCfg() {
    // a Program with a frame that is always up and a lower third that shows on slides
    const w = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
      beforeParse(x) { x.ResizeObserver = class { observe() {} }; x.EventSource = class { close() {} };
        x.requestAnimationFrame = (cb) => setTimeout(cb, 0); x.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
        x.fetch = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}), text: () => Promise.resolve('') }); } }).window;
    return w;
  }
  await until(() => typeof W.createElement === 'function', 3000);
  const cfg = W.defaultConfig();
  const frame = W.createElement('media'); frame.name = 'frame'; frame.visible = true; frame.clearImmune = true; frame.ppMatch = '';
  cfg.elements = [frame].concat(cfg.elements.filter(x => x.type === 'scripture').slice(0, 1));
  const lt = cfg.elements[1]; lt.visible = true; lt.clearImmune = false;
  const CFG = JSON.parse(JSON.stringify(cfg));
  W.close();

  const o = bootOutput();
  await until(() => o.sse.length > 0, 2000); await sleep(30);
  o.send({ type: 'hello', build: 'aaaaaaaaaaaaaaaa' });
  o.send({ type: 'program', cfg: CFG });
  await sleep(100);
  ok('output: remembers the build it came from', o.d.window.ltOutputBuild().build === 'aaaaaaaaaaaaaaaa');
  o.send({ type: 'hello', build: 'aaaaaaaaaaaaaaaa' });
  await sleep(1500);
  ok('output: the same build on a reconnect -> no reload', o.reloads.length === 0 && o.d.window.ltOutputBuild().reloadFor === '');
  // the lower third is on air (as a slide would put it): the update must wait for it
  const roots = () => [...o.d.window.document.querySelectorAll('.lt-el')];
  await until(() => roots().length >= 2, 2000);
  const ltRoot = () => roots()[1];
  const pin = setInterval(() => { const n = ltRoot(); if (n && o.reloads.length === 0) n.style.opacity = '1'; }, 10);
  o.send({ type: 'hello', build: 'bbbbbbbbbbbbbbbb' });
  await sleep(3500);
  ok('output: a new build while a verse is on air -> waits (no reload yet)', o.reloads.length === 0 && o.d.window.ltOutputBuild().reloadFor === 'bbbbbbbbbbbbbbbb');
  clearInterval(pin);
  ltRoot().style.opacity = '0';
  await until(() => o.reloads.length > 0, 4000);
  ok('output: the verse clears -> it reloads onto the new build', o.reloads.length === 1);
  o.d.window.close();

  const o2 = bootOutput();
  await until(() => o2.sse.length > 0, 2000); await sleep(30);
  o2.send({ type: 'hello', build: 'aaaaaaaaaaaaaaaa' });
  const onlyFrame = JSON.parse(JSON.stringify(CFG)); onlyFrame.elements[1].visible = false;
  o2.send({ type: 'program', cfg: onlyFrame });
  await sleep(200);
  o2.send({ type: 'hello', build: 'cccccccccccccccc' });
  await until(() => o2.reloads.length > 0, 4000);
  ok('output: with only the always-up frame showing -> reloads straight away (it comes straight back)', o2.reloads.length === 1);
  o2.d.window.close();

  const o3 = bootOutput();
  await until(() => o3.sse.length > 0, 2000); await sleep(30);
  o3.send({ type: 'program', cfg: onlyFrame });
  o3.send({ type: 'hello', build: '' });
  o3.send({ type: 'hello', build: 'dddddddddddddddd' });
  await sleep(2000);
  ok('output: an empty build (relay can\'t read lt.html) never counts as a change', o3.reloads.length === 0 && o3.d.window.ltOutputBuild().build === 'dddddddddddddddd');
  o3.d.window.close();

  console.log('\nRESULT: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL** threw: ' + (e && e.stack || e)); process.exit(1); });
