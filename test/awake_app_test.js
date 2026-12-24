// THE CONSOLE NEVER SLEEPS (main.js). On 23 December 2026 the console's page stood still for as long as its window was out of
// sight: no timers, no slides by themselves, no cloud. This opens the window with main.js's own createWindow and its own
// switches, in Electron, see-through and never in front, hides it, and counts: a timer goes on at its pace, animation
// frames too, and the page isn't told that it is hidden. The same page in an ordinary window shows that the check can fail.
// And keepAwake: what keeps the computer, or a monitor of the room, from falling asleep, and when it lets go again.
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), J = JSON.stringify, src = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8').replace(/\r\n/g, '\n');
const part = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('not in main.js: ' + a); return src.slice(i, j + b.length); };
if (process.versions.electron) app(); else outside();

function outside() {
  let pass = 0, fail = 0; const ok = (n, c, x) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || x === undefined ? '' : '   -> ' + J(x))); c ? pass++ : fail++; }, done = () => { console.log('AWAKE APP RESULT  pass=' + pass + '  fail=' + fail); process.exit(fail ? 1 : 0); };
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')); ok('macOS is told not to put the app to sleep', pkg.build.mac.extendInfo.LSAppNapIsDisabled === true && /setUserDefault\("NSAppSleepDisabled", "boolean", true\)/.test(src));
  // keepAwake, with stand-ins
  { const run = [], st = { rooms: 0, cast: false, out: false }; let n = 0; const P = { start(k) { run.push(k); return ++n; }, stop(i) { run.push('stop ' + i); } };
    const f = new Function('powerSaveBlocker', 'displaysApi', 'casting', 'relayServer', part('const awake = {', 'catch (e) {}\n}') + '\nreturn keepAwake;')(P, { count: () => st.rooms }, () => st.cast, { inUse: () => st.out }), step = (o) => { Object.assign(st, o); run.length = 0; f(); f(); return run.join(); };
    ok('Nothing shows what the app sends: the computer may sleep', step({}) === ''); ok('OBS shows it: the computer stays awake, asked for once', step({ out: true }) === 'prevent-app-suspension'); ok('A screen of the room opens: its monitor stays on, and the other is let go', step({ rooms: 1 }) === 'prevent-display-sleep,stop 1', run); ok('It closes, a recording runs', step({ rooms: 0, out: false, cast: true }) === 'prevent-app-suspension,stop 2', run); ok('Everything has ended: the computer may sleep again', step({ cast: false }) === 'stop 3', run); }
  // what counts as showing it
  { const rl = fs.readFileSync(path.join(ROOT, 'relay.js'), 'utf8'), m = /server\.inUse = (\(\) => .*);\r?\n/.exec(rl), use = (...c) => new Function('sseClients', 'return (' + m[1] + ')()')(new Set(c.map(x => Object.assign({ _role: 'output', _live: null }, x)))); ok('In use: a room screen, a TV, SDI, a recording, OBS with the source in its picture', [{ _via: 'display' }, { _via: 'net' }, { _via: 'sdi' }, { _via: 'cast' }, { _via: 'obs', _live: true }, { _via: 'obs' }].every(x => use(x)) && !use({ _via: 'obs', _live: false }) && !use({ _via: 'browser' }) && !use({ _role: 'console' }) && !use()); }
  let exe = ''; try { exe = require('electron'); } catch (e) {} if (typeof exe !== 'string' || !fs.existsSync(exe)) { console.log('no Electron here'); return done(); }
  const env = Object.assign({}, process.env); delete env.ELECTRON_RUN_AS_NODE; const kid = require('child_process').spawn(exe, [__filename].concat(process.platform === 'linux' ? ['--no-sandbox'] : []), { env, stdio: ['ignore', 'pipe', 'pipe'] }); let out = '', err = ''; kid.stdout.on('data', d => { out += d; }); kid.stderr.on('data', d => { err = (err + d).slice(-2000); }); const lim = setTimeout(() => kid.kill('SIGKILL'), 60000);
  kid.on('close', () => { clearTimeout(lim); const l = out.split(/\r?\n/).find(x => x[0] === '@'), r = l ? JSON.parse(l.slice(1)) : null; if (!r || r.error) { ok('The window opens', false, [r, err]); return done(); }
    if (r.plain.hidden) ok('An ordinary window, hidden, is told so and draws nothing (so this check can fail)', r.plain.frames < 5, r.plain); else console.log('here an ordinary window isn\'t slowed down: ' + J(r.plain));
    ok('The console\'s own window, out of sight: a timer of a tenth of a second keeps its pace', r.ours.ticks >= 32, r.ours); ok('...the page isn\'t told that it is hidden', r.ours.hidden === false, r.ours); ok('...and it goes on drawing', r.ours.frames > 20, r.ours); done(); });
}

function app() {
  const E = require('electron'), http = require('http'); E.app.setPath('userData', fs.mkdtempSync(path.join(require('os').tmpdir(), 'lt-awake-'))); try { E.app.dock.hide(); } catch (e) {} const say = (x) => { console.log('@' + J(x)); setTimeout(() => E.app.exit(0), 100); };
  const page = '<title>x</title><script>let n=0,f=0;setInterval(()=>n++,100);const d=()=>{f++;requestAnimationFrame(d)};d();window.got=()=>({ticks:n,frames:f,hidden:document.hidden});window.zero=()=>{n=0;f=0}</script>';
  new Function('app', 'process', 'systemPreferences', part('for (const s of ["disable-background', 'appendSwitch(s);'))(E.app, process, null);
  E.app.whenReady().then(async () => { try {
    const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(page); }); await new Promise(r => srv.listen(0, '127.0.0.1', r)); const PORT = srv.address().port, nap = (ms) => new Promise(r => setTimeout(r, ms));
    const Win = class extends E.BrowserWindow { constructor(o) { super(Object.assign({}, o, { show: false, opacity: 0, skipTaskbar: true, focusable: false, webPreferences: Object.assign({}, o.webPreferences, { preload: undefined }) })); this.setOpacity(0); } };
    const open = new Function('BrowserWindow', 'PORT', 'path', '__dirname', 'process', 'pushUpdateState', 'shell', 'textMenu', 'casting', 'displaysApi', 'let win = null;\n' + part('function createWindow() {', 'displaysApi.closeAll(); } catch (e) {} } });\n}') + '\ncreateWindow(); return win;');
    const look = async (w) => { await new Promise(r => (w.webContents.isLoading() ? w.webContents.once('did-finish-load', r) : r())); w.showInactive(); await nap(700); w.hide(); await nap(400); await w.webContents.executeJavaScript('zero()'); await nap(4000); return w.webContents.executeJavaScript('got()'); };
    const a = open(Win, PORT, path, ROOT, process, () => {}, E.shell, null, () => false, null), b = new Win({ width: 600, height: 400, webPreferences: { contextIsolation: true } }); b.loadURL('http://localhost:' + PORT + '/'); const r = await Promise.all([look(a), look(b)]); say({ ours: r[0], plain: r[1] });
  } catch (e) { say({ error: String(e && e.stack || e) }); } });
}
