// The relay and the Media bin under the conditions a service actually throws at them.
//
// Pinned here, over real HTTP against relay.createServer:
//   A. DNS rebinding: a request whose Host is not this machine's loopback name is refused,
//      even when it looks same-origin (no Origin, Sec-Fetch-Site: same-origin) - and the
//      normal names (localhost, 127.0.0.1, [::1], no Host) still work;
//   B. one bad request never takes the relay down: a NUL byte in /media?src= (fs throws on it
//      synchronously) and a request line url.parse cannot read both get an answer, and the
//      relay keeps serving /output afterwards;
//   C. a cancelled download closes its file: Range requests to /bin/<file> and /media, and a
//      /bin/zip, each dropped part-way, leave no file handles open (Linux: /proc/self/fd);
//   D. a full disk never files a half-written upload under the content's hash: the upload
//      fails, nothing is stored, and the same file sent again once there is room is whole;
//      a short copy left on disk by an older version is replaced by a good upload;
//   E. a request that is too large is answered 413 with a reason, not a connection reset
//      (a /bin/zip body over its limit; an upload over LT_BIN_MAX, in a child process);
//   F. SDI (sdi.js, with a fake offscreen window and a fake DeckLink): Stop pressed while the
//      output page is still loading, or while the card is still opening, leaves it stopped,
//      gives the card back and lets the next Start work - it used to hang Start for good, or
//      turn the output back on with nothing rendering into it.
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http'), net = require('net');
const crypto = require('crypto');
const { fork } = require('child_process');
const relay = require('../relay.js');
const LT = path.join(__dirname, '..', 'lt.html');

let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + extra)); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
function listen(srv) { return new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv.address().port))); }

function req(port, p, o) {
  o = o || {};
  return new Promise((resolve) => {
    const r = http.request({ host: '127.0.0.1', port, path: p, method: o.method || 'GET', headers: o.headers || {} }, (res) => {
      const ch = []; res.on('data', c => ch.push(c));
      res.on('end', () => { const body = Buffer.concat(ch); let json = null; try { json = JSON.parse(body.toString('utf8')); } catch (e) {} resolve({ status: res.statusCode, headers: res.headers, body, json }); });
      res.on('error', (e) => resolve({ status: 0, error: e.code || e.message }));
    });
    r.on('error', (e) => resolve({ status: 0, error: e.code || e.message }));
    if (o.body) r.end(o.body); else r.end();
  });
}
// Send a body in pieces, a pause between them, so the server answers while the rest is
// still arriving - the way a big upload from the console meets a full disk or a limit.
// `sendErr` records a reset while sending: the server cut the connection instead of
// reading the rest (on Windows that reset also throws away the answer).
function reqInPieces(port, p, parts, o) {
  o = o || {};
  return new Promise((resolve) => {
    let out = null, sendErr = null, sent = false, over = false;
    const done = () => { if (!over && out && sent) { over = true; clearTimeout(limit); resolve(Object.assign(out, { sendErr })); } };
    // no answer at all is a failure too, never a hang
    const limit = setTimeout(() => { if (over) return; over = true; try { r.destroy(); } catch (e) {} resolve(Object.assign(out || { status: 0, error: 'no answer in 10 s' }, { sendErr: sendErr || (out ? 'never finished sending' : 'no answer') })); }, 10000);
    const r = http.request({ host: '127.0.0.1', port, path: p, method: o.method || 'POST', headers: Object.assign({ 'Content-Length': String(parts.reduce((n, b) => n + b.length, 0)) }, o.headers || {}) }, (res) => {
      const ch = []; res.on('data', c => ch.push(c));
      res.on('end', () => { const body = Buffer.concat(ch); let json = null; try { json = JSON.parse(body.toString('utf8')); } catch (e) {} out = { status: res.statusCode, headers: res.headers, json }; done(); });
    });
    r.on('error', (e) => { sendErr = e.code || e.message; if (!out) out = { status: 0, error: sendErr }; sent = true; done(); });
    let i = 0;
    (function next() {
      if (r.destroyed) return;
      if (i === parts.length - 1) { r.end(parts[i], () => { setTimeout(() => { sent = true; done(); }, 50); }); return; }
      r.write(parts[i++]); setTimeout(next, o.gap || 80);
    })();
  });
}
// Start a download and drop it after the first chunk, the way a <video> does on a seek.
function cancelAfterFirstChunk(port, p, o) {
  o = o || {};
  return new Promise((resolve) => {
    const r = http.request({ host: '127.0.0.1', port, path: p, method: o.method || 'GET', headers: o.headers || {} }, (res) => {
      res.once('data', () => { r.destroy(); resolve(res.statusCode); });
      res.on('end', () => resolve(res.statusCode));
    });
    r.on('error', () => resolve(0));
    if (o.body) r.end(o.body); else r.end();
  });
}
const FD_DIR = '/proc/self/fd';
const canCountFds = (() => { try { return fs.readdirSync(FD_DIR).length > 0; } catch (e) { return false; } })();
function openFiles(dir) {
  // only the handles on files in `dir`: sockets come and go with keep-alive on their own
  let n = 0;
  for (const fd of fs.readdirSync(FD_DIR)) { try { if (fs.readlinkSync(path.join(FD_DIR, fd)).indexOf(dir) === 0) n++; } catch (e) {} }
  return n;
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-harden-'));
  const binDir = path.join(dir, 'bin');
  const server = relay.createServer(LT, { mediaDir: binDir });
  const port = await listen(server);

  /* ---------------- A. Host header */
  let r = await req(port, '/bin', { headers: { Host: 'rebind.attacker.example:' + port, 'Sec-Fetch-Site': 'same-origin' } });
  ok('A: a rebound name is refused on /bin', r.status === 403, r.status);
  r = await req(port, '/pp?u=' + encodeURIComponent('http://127.0.0.1:9/v1/status/slide'), { headers: { Host: 'rebind.attacker.example' } });
  ok('A: ... and on the ProPresenter proxy', r.status === 403, r.status);
  r = await req(port, '/output', { headers: { Host: 'evil.example:' + port } });
  ok('A: ... and on /output', r.status === 403, r.status);
  for (const h of ['localhost:' + port, '127.0.0.1:' + port, '[::1]:' + port, 'LOCALHOST']) {
    r = await req(port, '/output', { headers: { Host: h } });
    ok('A: Host ' + h + ' still gets the output page', r.status === 200, r.status);
  }
  r = await req(port, '/bin', { headers: { Host: 'localhost:' + port } });
  ok('A: the bin list still answers on localhost', r.status === 200 && r.json && r.json.ok === true, r.status);

  /* ---------------- B. inputs that used to throw */
  r = await req(port, '/media?src=' + encodeURIComponent('C:\\loop\u0000.mp4'));
  ok('B: a NUL byte in /media?src= is a 400, not a crash', r.status === 400, r.status);
  const raw = await new Promise((resolve) => {
    const s = net.connect(port, '127.0.0.1', () => s.write('GET http://[::1/output HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n'));
    let got = ''; s.on('data', d => got += d); s.on('end', () => resolve(got)); s.on('error', () => resolve(got));
    setTimeout(() => { s.destroy(); resolve(got); }, 3000);
  });
  ok('B: a request line url.parse cannot read is answered', /^HTTP\/1\.1 (400|404)/.test(raw), raw.slice(0, 40));
  r = await req(port, '/output');
  ok('B: the relay is still serving /output afterwards', r.status === 200 && /<html/i.test(r.body.toString()), r.status);

  /* ---------------- C. cancelled downloads close their files */
  const big = crypto.randomBytes(3 * 1024 * 1024);
  r = await req(port, '/bin/upload?ext=mp4', { method: 'POST', body: big });
  const bigName = r.json && r.json.name;
  ok('C: a 3 MB video goes into the bin', !!bigName && bigName === sha(big) + '.mp4', JSON.stringify(r.json));
  const loose = path.join(dir, 'loop.mp4'); fs.writeFileSync(loose, big);
  if (!canCountFds) console.log('NOTE  no /proc/self/fd here: the handle counts are checked on Linux (CI runs them in the container)');
  else {
    const base = openFiles(dir);
    for (let i = 0; i < 8; i++) await cancelAfterFirstChunk(port, '/bin/' + bigName, { headers: { Range: 'bytes=0-' } });
    for (let i = 0; i < 4; i++) await cancelAfterFirstChunk(port, '/bin/' + bigName);
    await sleep(300);
    ok('C: 12 cancelled /bin downloads leave no file open', openFiles(dir) === base, openFiles(dir) + ' open, was ' + base);
    for (let i = 0; i < 8; i++) await cancelAfterFirstChunk(port, '/media?src=' + encodeURIComponent(loose), { headers: { Range: 'bytes=1000-' } });
    for (let i = 0; i < 4; i++) await cancelAfterFirstChunk(port, '/media?src=' + encodeURIComponent(loose));
    await sleep(300);
    ok('C: 12 cancelled /media downloads leave no file open', openFiles(dir) === base, openFiles(dir) + ' open, was ' + base);
    const job = (await req(port, '/bin/zip', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Service', entries: [{ file: bigName, name: 'a.mp4' }, { file: bigName, name: 'b.mp4' }] }) })).json;
    ok('C: a zip of the video twice is ready to download', !!(job && job.url), JSON.stringify(job));
    for (let i = 0; i < 4; i++) await cancelAfterFirstChunk(port, job.url);
    await sleep(400);
    ok('C: 4 cancelled zip downloads leave no file open', openFiles(dir) === base, openFiles(dir) + ' open, was ' + base);
  }
  r = await req(port, '/bin/' + bigName, { headers: { Range: 'bytes=10-19' } });
  ok('C: a whole Range request still works', r.status === 206 && r.body.equals(big.slice(10, 20)), r.status);
  const one = (await req(port, '/bin/zip', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'One', entries: [{ file: bigName, name: 'a.mp4' }] }) })).json;
  r = await req(port, one.url);
  ok('C: a whole zip still downloads', r.status === 200 && r.body.readUInt32LE(0) === 0x04034b50 && r.body.indexOf(big) > 0 && r.body.readUInt32LE(r.body.length - 22) === 0x06054b50, r.status + ' ' + r.body.length + '/' + one.bytes);

  /* ---------------- D. a full disk */
  const logo = crypto.randomBytes(30000), logoName = sha(logo) + '.png';
  const realCWS = fs.createWriteStream;
  fs.createWriteStream = function (p, o) {
    const ws = realCWS.call(fs, p, o);
    const enospc = () => Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' });
    ws._write = (chunk, enc, cb) => cb(enospc());
    ws._writev = (chunks, cb) => cb(enospc());
    return ws;
  };
  try {
    r = await req(port, '/bin/upload?ext=png', { method: 'POST', body: logo });
    ok('D: an upload onto a full disk fails', r.status >= 400 && r.json && r.json.ok === false, r.status + ' ' + JSON.stringify(r.json));
    // the disk fills while the upload is still arriving: the console must still be told why
    r = await reqInPieces(port, '/bin/upload?ext=png', [logo.slice(0, 10000), logo.slice(10000, 20000), logo.slice(20000)]);
    ok('D: ... and says the disk is full, even with the upload still arriving', r.status === 507 && r.json && /disk is full/.test(r.json.error || ''), r.status + ' ' + (r.error || JSON.stringify(r.json)));
    ok('D: ... without resetting the connection under it', !r.sendErr, r.sendErr);
  } finally { fs.createWriteStream = realCWS; }
  ok('D: nothing is filed under the hash', !fs.existsSync(path.join(binDir, logoName)));
  ok('D: no temp file is left behind', !fs.readdirSync(binDir).some(n => /^\.tmp-/.test(n)), fs.readdirSync(binDir).join(','));
  r = await req(port, '/bin/upload?ext=png', { method: 'POST', body: logo });
  ok('D: with room again the same file uploads', r.status === 200 && r.json && r.json.name === logoName && r.json.bytes === logo.length, JSON.stringify(r.json));
  r = await req(port, '/bin/' + logoName);
  ok('D: ... and is served whole', r.status === 200 && r.body.equals(logo), r.status + ' ' + (r.body && r.body.length));
  // A short copy an older version left on a full disk: the next good upload replaces it.
  const pic = crypto.randomBytes(20000), picName = sha(pic) + '.png';
  fs.writeFileSync(path.join(binDir, picName), pic.slice(0, 5000));
  r = await req(port, '/bin/upload?ext=png', { method: 'POST', body: pic });
  ok('D: a good upload replaces a short copy under its hash', r.status === 200 && fs.statSync(path.join(binDir, picName)).size === pic.length, fs.statSync(path.join(binDir, picName)).size);

  /* ---------------- E. 413 is an answer, not a reset */
  const huge = JSON.stringify({ name: 'x', entries: [], pad: 'x'.repeat(5e6) });
  r = await req(port, '/bin/zip', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: huge });
  ok('E: a zip request over its limit gets 413 with a reason', r.status === 413 && r.json && /too large/.test(r.json.error || ''), r.status + ' ' + (r.error || JSON.stringify(r.json)));
  const pad = Buffer.from('x'.repeat(1.5e6));
  r = await reqInPieces(port, '/bin/zip', [Buffer.from('{"name":"x","entries":[],"pad":"'), pad, pad, pad, Buffer.from('"}')], { headers: { 'Content-Type': 'application/json' } });
  ok('E: ... also when the limit is passed with more still arriving', r.status === 413 && r.json && /too large/.test(r.json.error || ''), r.status + ' ' + (r.error || JSON.stringify(r.json)));
  ok('E: ... and the rest is read, not reset (a reset loses the answer on Windows)', !r.sendErr, r.sendErr);
  r = await req(port, '/output');
  ok('E: the relay carries on after it', r.status === 200, r.status);

  server.close();

  // An upload over LT_BIN_MAX. The limit is read when mediabin.js loads, so this runs in a child.
  const childDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-harden-c-'));
  const child = fork(path.join(__dirname, 'helpers', 'relay_child.js'), [childDir], { env: Object.assign({}, process.env, { LT_BIN_MAX: '1000000' }), stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
  const cport = await new Promise((resolve) => { child.on('message', (m) => resolve(m.port)); setTimeout(() => resolve(0), 8000); });
  ok('E: a relay with a 1 MB bin limit starts', cport > 0);
  if (cport) {
    r = await req(cport, '/bin/upload?ext=mp4', { method: 'POST', body: crypto.randomBytes(3 * 1024 * 1024) });
    ok('E: an upload over the limit gets 413 with a reason, not a reset', r.status === 413 && r.json && /too large/.test(r.json.error || ''), r.status + ' ' + (r.error || JSON.stringify(r.json)));
    const mb = crypto.randomBytes(800 * 1024);
    r = await reqInPieces(cport, '/bin/upload?ext=mp4', [mb, mb, mb]);
    ok('E: ... also sent in pieces, the limit passed mid-upload, with no reset', r.status === 413 && !r.sendErr, r.status + ' ' + (r.sendErr || r.error || ''));
    ok('E: ... and nothing was kept', fs.readdirSync(childDir).filter(n => !/^\./.test(n)).length === 0, fs.readdirSync(childDir).join(','));
    r = await req(cport, '/bin/upload?ext=png', { method: 'POST', body: logo });
    ok('E: an upload under the limit still works there', r.status === 200 && r.json && r.json.name === logoName, r.status);
  }
  child.kill();

  /* ---------------- F. SDI: Stop during Start */
  const settle = (p, ms) => Promise.race([p.then(v => ({ v }), e => ({ e })), sleep(ms).then(() => ({ hung: true }))]);
  {
    const { sdi, t } = require('./helpers/sdi_fake.js')(path.join(__dirname, '..', 'sdi.js'), { pageMs: 600, cardMs: 50 });
    const p = sdi.start({ url: 'http://localhost/output?via=sdi' });
    await sleep(150);                                   // the page is still loading
    const st = await sdi.stop();
    const res = await settle(p, 3000);
    ok('F: Stop while the page loads: Start does not hang', !res.hung, 'still waiting after 3 s');
    ok('F: ... it ends stopped, not on', st.on === false && sdi.status().on === false && !(res.v && res.v.on), JSON.stringify(res.v || res.e && String(res.e)));
    ok('F: ... the card was never opened', t.opened === 0, t.opened);
    ok('F: ... and no error is shown for a Stop', !sdi.status().error, sdi.status().error);
    const again = await settle(sdi.start({ url: 'http://localhost/output?via=sdi' }), 3000);
    ok('F: the next Start works', again.v && again.v.on === true, JSON.stringify(again));
    await sdi.stop();
  }
  {
    const { sdi, t } = require('./helpers/sdi_fake.js')(path.join(__dirname, '..', 'sdi.js'), { pageMs: 20, cardMs: 600 });
    const p = sdi.start({ url: 'http://localhost/output?via=sdi' });
    await sleep(200);                                   // the page is up, the card is still opening
    const st = await sdi.stop();
    const res = await settle(p, 3000);
    await sleep(300);
    ok('F: Stop while the card opens: Start ends stopped', !res.hung && st.on === false && sdi.status().on === false && !(res.v && res.v.on), JSON.stringify(res.v || res));
    ok('F: ... the card it opened is given straight back', t.opened === 1 && t.closed === 1, 'opened ' + t.opened + ', closed ' + t.closed);
    ok('F: ... and nothing is sent to it', t.frames === 0, t.frames + ' frames');
    const again = await settle(sdi.start({ url: 'http://localhost/output?via=sdi' }), 3000);
    await sleep(200);
    ok('F: the next Start works and sends frames', again.v && again.v.on === true && t.frames > 3, JSON.stringify(again) + ' frames ' + t.frames);
    await sdi.stop();
    ok('F: ... and its Stop gives the card back', t.closed === 2, t.closed);
  }

  try { fs.rmSync(dir, { recursive: true, force: true }); fs.rmSync(childDir, { recursive: true, force: true }); } catch (e) {}
  console.log('\nRELAY HARDENING RESULT  pass=' + pass + '  fail=' + fail);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
