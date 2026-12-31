// A SCREEN THAT RESTS (1.121.1): while no program shows an NDI output, its hidden window draws four pictures a second. In 1.116.0 to 1.121.0 the check
// for frozen windows (capture.js) used a dot that was gone again after 120 ms: now and then it was never drawn, so a healthy window was thrown away and
// opened again about once a minute, with a notice each time.
//
// For real, in Electron: capture.js, ndi.js and native/ndi.c, with the pretend NDI library (nothing goes onto the network, no window is shown).
// Eight screens on which nothing moves, though their page asks for every turn, as a song's does (only then the dot was missed so often: seen 11 times
// of 24), resting for a while: none of them may be opened again. And one that really hangs is still noticed.
const fs = require('fs'), path = require('path'), os = require('os'), ROOT = path.join(__dirname, '..'), WIN = process.platform === 'win32';
const NODE = path.join(ROOT, 'vendor', 'ndi', WIN ? 'win' : 'mac', 'ndi.node'), FAKE = path.join(ROOT, 'vendor', 'ndi', 'test', WIN ? 'fakendi.dll' : 'libfakendi.dylib');
if (process.versions.electron) app(); else outside();

function outside() {
  const { spawn } = require('child_process'); let exe = '', pass = 0, fail = 0; try { exe = require('electron'); } catch (e) {} const J = JSON.stringify, ok = (n, c, x) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || x === undefined ? '' : '   -> ' + J(x))); c ? pass++ : fail++; };
  if (typeof exe !== 'string' || !fs.existsSync(exe) || !fs.existsSync(NODE) || !fs.existsSync(FAKE)) { const must = !!process.env.LT_REQUIRE_NDI; if (must) ok('It has to run here', false); console.log('REST APP RESULT  pass=0  fail=' + fail + '  SKIPPED: the app\'s own NDI part is needed'); process.exit(must ? 1 : 0); }
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-rest-')), env = Object.assign({}, process.env, { LT_T: T, FAKE_NDI_LOG: path.join(T, 'log.txt'), FAKE_NDI_SEEN: path.join(T, 'seen.txt') }); delete env.ELECTRON_RUN_AS_NODE; fs.writeFileSync(env.FAKE_NDI_SEEN, '0 0');
  const kid = spawn(exe, [__filename, '--mute-audio'], { env, cwd: T, stdio: ['ignore', 'pipe', 'pipe'] }), R = {}; let out = '', err = ''; kid.stdout.on('data', d => { out += d; }); kid.stderr.on('data', d => { err = (err + d).slice(-2000); }); const lim = setTimeout(() => kid.kill('SIGKILL'), 100000);
  kid.on('close', () => { clearTimeout(lim); out.split(/\r?\n/).forEach(l => { if (l[0] === '@') try { const [k, v] = JSON.parse(l.slice(1)); R[k] = v; } catch (e) {} });
    ok('It runs, to the end', R.end === true && !R.error, [R, err.slice(-600)]);
    if (R.end) { ok('Eight screens go out, and rest while nobody looks', R.up === 8 && R.rest === 8, R); ok('Resting for a while: not one is opened again', R.again === 0 && !R.why.length, [R.again, R.why]); ok('...and they do rest: a picture now and then, not sixty a second', R.pics > 8 && R.pics < 8 * 24 * 8, R.pics); ok('One that hangs is noticed all the same, and opened again', R.hung === true, R); }
    for (let i = 0; i < 5; i++) try { fs.rmSync(T, { recursive: true, force: true }); break; } catch (e) {} console.log('REST APP RESULT  pass=' + pass + '  fail=' + fail); process.exit(fail ? 1 : 0); });
}

function app() {
  const { app, BrowserWindow, shell, webContents } = require('electron'), http = require('http'), T = process.env.LT_T, say = (k, v) => fs.writeSync(1, '@' + JSON.stringify([k, v]) + '\n'), nap = (ms) => new Promise(r => setTimeout(r, ms)), bad = (e) => { say('error', String(e && e.stack || e)); app.exit(1); };
  process.on('uncaughtException', bad); process.on('unhandledRejection', bad); app.setPath('userData', path.join(T, 'ud')); if (app.dock) app.dock.hide(); app.on('window-all-closed', () => {});
  app.whenReady().then(async () => {
    const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end('<!doctype html><body style="margin:0;background:transparent"><p>still</p><script>(function f(){requestAnimationFrame(f)})()</script>'); }); await new Promise(r => srv.listen(0, '127.0.0.1', r)); const port = srv.address().port;
    // twice as quick as in the app, so that a short while here is a long one there
    const real = require('../capture').createCapture({ BrowserWindow, shell, dialog: {}, port, turn: 500 }); let opened = 0, pics = 0, on = false; const why = [];
    const view = { frames(q, got, gone) { opened++; return real.frames(q, (b) => { if (on) pics++; got(b); }, (w) => { why.push(w); gone(w); }); } };
    const N = require('../ndi').createNdi({ node: NODE, find: () => [FAKE], view, port: () => port, file: path.join(T, 'ndi.json'), say: () => {}, again: [.2], every: 500, rest: 500 });
    const ids = Array.from({ length: 8 }, (x, i) => 's' + i); for (const id of ids) await N.control({ do: 'set', screen: id, set: { name: 'Room ' + id, on: true, clear: true, size: '720', fps: 60 } });
    const outs = () => Object.values(N.info().outs); for (let i = 0; i < 100 && outs().filter(o => o.rest).length < 8; i++) await nap(100); say('up', outs().filter(o => o.st === 'on').length); say('rest', outs().filter(o => o.rest).length);
    const n = opened; on = true; await nap(24000); on = false; say('again', opened - n); say('why', why.slice(0, 3)); say('pics', pics);
    { const p = webContents.getAllWebContents().find(x => x.isOffscreen() && x.getURL().includes('screen=s0&')), m = opened; if (p) p.executeJavaScript('setTimeout(()=>{for(;;);},20);1').catch(() => {}); let back = false; for (let i = 0; i < 150 && !back; i++) { await nap(100); back = opened > m && N.info().outs.s0.st === 'on'; } say('hung', back); }
    N.close(); real.closeAll(); await nap(200); say('end', true); app.exit(0);
  }).catch(bad);
}
