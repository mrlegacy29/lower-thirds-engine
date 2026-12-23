// Recording and slides as pictures, for real: the app's own hidden window (capture.js), the real page with its sound
// mix, cast.js and ffmpeg, together in Electron. No window is shown, nothing is heard, no microphone, no network but
// this computer's own. Runs on the Windows and Mac machines that test each change, as the church's PC is a Windows one.
//
// Checked here:
//   - a recording of a slide and then of a white picture with a tone: the right size, the picture changes, the tone is in
//     it as loud as it was played, and the two begin together;
//   - slides as PNG files: one for each, different from each other, see-through where asked;
//   - a screen as NDI (native/fake_ndi.c stands in for NDI): see-through where nothing is, then the picture, with its sound;
//   - slides as pictures come out whole on a computer that draws only two pictures a second (GitHub's Macs have no graphics card);
//   - a hidden window is as large as asked, on a monitor that is smaller (GitHub's Windows computers have one of 1024 x 768);
//   - the hidden windows are gone afterwards, and none of them was counted as an output.
const fs = require('fs'), path = require('path'), os = require('os'), ROOT = path.join(__dirname, '..');

const PART = path.join(ROOT, 'vendor', 'ndi', process.platform === 'win32' ? 'win' : 'mac', 'ndi.node'), FAKE = path.join(ROOT, 'vendor', 'ndi', 'test', process.platform === 'win32' ? 'fakendi.dll' : 'libfakendi.dylib');
if (process.versions.electron) app(); else outside();

function outside() {
  const { spawn, spawnSync } = require('child_process'), net = require('net'), { findFfmpeg } = require('../mediabin'); let exe = ''; try { exe = require('electron'); } catch (e) {} const FF = findFfmpeg();
  if (typeof exe !== 'string' || !fs.existsSync(exe) || !FF) { console.log('no Electron or no ffmpeg here\nCAST APP RESULT  pass=0  fail=0  SKIPPED'); if (process.env.LT_REQUIRE_FFMPEG) console.log('**FAIL**  it has to run here'); process.exit(process.env.LT_REQUIRE_FFMPEG ? 1 : 0); }
  let pass = 0, fail = 0; const J = JSON.stringify, ok = (n, c, x) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + ((c && !process.env.LT_SAY) || x === undefined ? '' : '   -> ' + J(x))); c ? pass++ : fail++; }, T = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-castapp-')), run = (...a) => spawnSync(FF, ['-hide_banner', '-nostdin'].concat(a), { maxBuffer: 1 << 28 });
  run('-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=8:sample_rate=44100', '-af', 'volume=4', path.join(T, 'tone.wav')); run('-loglevel', 'error', '-f', 'lavfi', '-i', 'color=white:s=320x180', '-frames:v', '1', path.join(T, 'white.png'));
  const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const port = s.address().port; s.close(() => {
    const env = Object.assign({}, process.env, { LT_T: T, LT_P: String(port), LT_FFMPEG: FF, FAKE_NDI_LOG: path.join(T, 'ndi.txt') }); delete env.ELECTRON_RUN_AS_NODE; const kid = spawn(exe, [__filename, '--mute-audio'].concat(process.platform === 'linux' ? ['--no-sandbox'] : []), { env, cwd: T, stdio: ['ignore', 'pipe', 'pipe'] }), R = {}; let out = '', err = '';
    kid.stdout.on('data', d => { out += d; }); kid.stderr.on('data', d => { err = (err + d).slice(-3000); }); const lim = setTimeout(() => { R.late = true; kid.kill('SIGKILL'); }, 80000);
    kid.on('close', () => { clearTimeout(lim); out.split(/\r?\n/).forEach(l => { if (l[0] === '@') try { const [k, v] = JSON.parse(l.slice(1)); R[k] = v; } catch (e) {} });
      ok('The app\'s parts run together, to the end', R.end === true && !R.error, [R, err.slice(-900)]); if (!R.end) return done();
      const f = path.join(T, 'rec', R.stop.last || 'x'), t = String(run('-i', f).stderr), px = run('-i', f, '-vf', 'scale=2:2,format=gray', '-f', 'rawvideo', '-').stdout, au = run('-i', f, '-ac', '1', '-ar', '48000', '-f', 's16le', '-').stdout; let v = -1, a = -1, top = 0; for (let i = 0; i < px.length / 4; i++) if (px[i * 4] > 200) { v = i / 30; break; } for (let i = 0; i < au.length / 2; i++) { const x = Math.abs(au.readInt16LE(i * 2)); if (a < 0 && x > 2000) a = i / 48000; if (x > top) top = x; }
      ok('The recording: a film with the right size, picture and sound', /h264/.test(t) && /1280x720/.test(t) && /Audio: aac/.test(t) && px.length / 4 > 100, t.slice(-600)); ok('The slide, then the white picture', px[4 * 20] < 60 && v > 1, [v, px[4 * 20]]); ok('The tone is in it', a > 1, [a, top, R.run]); ok('...as loud as it was played: half', Math.abs(top / 32767 - .25) < .06, top / 32767); ok('The picture and the tone begin together', v > 0 && a > 0 && Math.abs(v - a) < .5, [v, a]); ok('Nothing was skipped', R.run.lost < 1, R.run);
      ok('A hidden window is as large as asked, whatever the monitor', R.large === '3840x2160@1', R.large);
      ok('The hidden window wasn\'t counted as an output', R.run.clients === 0, R.run); ok('...and is gone afterwards', R.gone === 0 && R.gone2 === 0, [R.gone, R.gone2]);
      const im = R.pics.files.map(x => run('-i', path.join(R.pics.dir, x), '-f', 'rawvideo', '-pix_fmt', 'rgba', '-').stdout), N = 1280 * 720 * 4; ok('Slides as pictures: a file for each, the right size', R.pics.files.join() === '01 Verse.png,02 Verse.png,03 Verse.png' && im.every(b => b.length === N), [R.pics, im.map(b => b.length)]);
      const lit = (b) => { let n = 0; for (let i = 0; i < b.length; i += 4) if (b[i] > 180) n++; return n; }; ok('...the words on them, the background too', lit(im[0]) > 300 && lit(im[0]) < N / 8 && lit(im[1]) > N / 5, im.map(lit)); let clear = 0; for (let i = 3; i < N; i += 4) if (im[2][i] === 0) clear++; ok('...and see-through where asked', clear > N / 8 && im[2][3] === 0 && im[0][3] === 255, clear);
      if (!fs.existsSync(PART) || !fs.existsSync(FAKE)) { console.log('the NDI part isn\'t built here'); if (process.env.LT_REQUIRE_NDI) ok('The NDI part has to be here', false); return done(); }
      const nd = fs.readFileSync(path.join(T, 'ndi.txt'), 'utf8').split('\n'), vi = nd.filter(l => /^video/.test(l)), so = nd.filter(l => /^audio/.test(l)).map(l => +l.split(' ').pop()), corner = vi.map(l => l.split(' ').slice(-2)[0]), none = corner.indexOf('00000000'), white = corner.indexOf('ffffffff', Math.max(0, none));
      ok('NDI: the screen under its name, the right size and speed', R.ndi && R.ndi.st === 'on' && vi.length > 40 && vi.every(l => l.startsWith('video LTE Room|1280x720 BGRA 30000/1000 178 1 1 ')), [R.ndi, vi[0], vi.length]); ok('...see-through where nothing is, then the white picture', none >= 0 && white > none && corner[corner.length - 1] === 'ffffffff', [none, white, vi[5], vi[vi.length - 1]]); ok('...its sound, as loud as it was played', so.length > 10 && Math.abs(Math.max(...so) / 32767 - .25) < .06, [so.length, Math.max(...so)]); ok('...ended', nd.includes('close LTE Room') && R.gone3 === 0, [nd.slice(-3), R.gone3]); done(); });
    function done() { for (let i = 0; i < 5; i++) try { fs.rmSync(T, { recursive: true, force: true }); break; } catch (e) {} console.log('CAST APP RESULT  pass=' + pass + '  fail=' + fail); process.exit(fail ? 1 : 0); } }); });
}

function app() {
  const { app, BrowserWindow, ipcMain, shell } = require('electron'), T = process.env.LT_T, PORT = +process.env.LT_P, say = (k, v) => fs.writeSync(1, '@' + JSON.stringify([k, v]) + '\n'), nap = (ms) => new Promise(r => setTimeout(r, ms)), bad = (e) => { say('error', String(e && e.stack || e)); app.exit(1); };
  process.on('uncaughtException', bad); process.on('unhandledRejection', bad); app.setPath('userData', path.join(T, 'ud')); if (app.dock) app.dock.hide(); app.on('window-all-closed', () => {});
  // a computer that draws only this many pictures a second, for the windows opened while it is set
  let slow = 0; app.on('web-contents-created', (_e, wc) => { if (slow) { const set = wc.setFrameRate.bind(wc), n = slow; wc.setFrameRate = () => set(n); } });
  app.whenReady().then(async () => {
    const relay = require('../relay'), view = require('../capture').createCapture({ BrowserWindow, shell, dialog: { showOpenDialog: async () => ({ canceled: false, filePaths: [path.join(T, 'pics')] }) }, port: PORT });
    const srv = relay.start({ port: PORT, htmlFile: path.join(ROOT, 'lt.html'), quiet: true, view, ffmpeg: process.env.LT_FFMPEG, mediaDir: path.join(T, 'media'), castDir: path.join(T, 'rec'), netHost: '127.0.0.1', ndiPart: PART, ndiFind: () => [FAKE] }); await nap(300); ipcMain.on('cast:sound', (_e, b) => srv.cast.pcm(b));
    for (const k of ['clearkey:set', 'clearkey:get', 'clearallkey:set', 'clearallkey:get', 'clearslidekey:set', 'clearslidekey:get', 'passkey:status', 'app:info']) ipcMain.handle(k, () => null);
    const base = 'http://localhost:' + PORT, up = async (f, ext) => (await (await fetch(base + '/bin/upload?ext=' + ext, { method: 'POST', body: fs.readFileSync(path.join(T, f)) })).json()).name, song = await up('tone.wav', 'wav'), white = await up('white.png', 'png');
    const w = new BrowserWindow({ show: false, width: 1280, height: 800, webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } }); w.webContents.setAudioMuted(true);
    const js = async (s) => { const r = await w.webContents.executeJavaScript('(async()=>{try{return {v:await (' + s + ')}}catch(e){return {e:String(e&&e.stack||e)}}})()', true); if (r.e) throw new Error(s.slice(0, 90) + ' => ' + r.e); return r.v; }, wait = async (s) => { for (let i = 0; i < 100; i++) { if (await js(s)) return; await nap(100); } throw new Error('waited for ' + s); };
    await w.loadURL(base + '/'); await wait('!!window.ltShows&&!!ltShows.ca.st()'); const c = srv.cast;
    await js(`(()=>{ document.querySelector("[data-view=shows]").click(); const d=ltShows.doc(); d.pres=[{id:"p1",name:"Trial: 1/2",groups:[{id:"g1",name:"Verse",slides:[{id:"s1",text:"First slide"},{id:"s2",text:"Second",bg:{src:"/bin/${white}",type:"image",name:"White"}},{id:"s3",text:"Third"}]}]}]; d.audio=[{id:"a1",name:"Tone",file:"${song}",vol:50}]; d.screens=[{id:"main",name:"Stream"},{id:"room",name:"Room",kind:"display",show:{lower:false,slides:true}}]; ltShows.set(d); return 1; })()`);
    await c.control({ do: 'set', set: Object.assign({}, c.info().set, { screen: 'room', size: '720', fps: 30 }) }); await js('ltShows.go("p1",0)'); let r = await c.control({ do: 'rec', on: true }); if (!r.ok) throw new Error(r.error);
    await wait('!!ltShows.ca.mix()'); await nap(2500); await js('(ltShows.audio.play("a1"),ltShows.go("p1",1),1)'); await nap(2500); say('run', { lost: c.info().lost, sound: c.info().sound, clients: (await (await fetch(base + '/status')).json()).clients });
    r = await c.control({ do: 'rec', on: false }); say('stop', r.rec); await nap(200); say('gone', view.count()); await js('ltShows.audio.list().forEach(u=>u.el.pause())');
    fs.mkdirSync(path.join(T, 'pics')); slow = +(process.env.LT_SLOW || 2); const a = await js('ltShows.ca.stills("p1",{screen:"room",size:"720"})'), dir = a.dir; await nap(200); const b = await js('ltShows.ca.stills("p1",{screen:"room",size:"720",clear:true})'); const files = fs.readdirSync(dir).sort(); fs.copyFileSync(path.join(b.dir, files[2]), path.join(dir, files[2])); slow = 0; say('pics', { dir, files }); await nap(300); say('gone2', view.count());
    if (fs.existsSync(PART) && fs.existsSync(FAKE)) {
      await js('ltShows.go("p1",0)'); await nap(1500); r = await srv.ndi.control({ do: 'set', screen: 'room', set: { name: 'Room', on: true, size: '720', clear: true, sound: true } }); if (!r.ok) throw new Error(r.error); await wait('ltShows.nd.st().sound&&!!ltShows.ca.mix()'); await nap(700); say('ndi', srv.ndi.info().outs.room);
      await js('(ltShows.audio.play("a1"),ltShows.go("p1",1),1)'); await nap(2500); await srv.ndi.control({ do: 'set', screen: 'room', set: { on: false } }); await nap(600); say('gone3', view.count()); }
    { const f = await view.frames({ url: base + '/output?via=still', w: 3840, h: 2160, fps: 30 }, () => {}); say('large', await f.run('innerWidth+"x"+innerHeight+"@"+devicePixelRatio')); f.close(); }
    say('end', true); await srv.cast.close(); app.exit(0);
  }).catch(bad);
}
