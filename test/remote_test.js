// PHONES, TABLETS AND WI-FI SCREENS, the server's half (relay.js, createNet). Over real HTTP, on
// 127.0.0.1 only: no port is opened to the network here. The console's half is
// shows_remote_test.js.
//
// Checked here:
//   - it is off until it is switched on, and stays on over a restart; the devices are kept, and
//     only a hash of their keys;
//   - letting one in: the code, once, while it is shown; wrong tries; the phone's page;
//   - what a device can ask for, and that everything else is refused: with no key, with a screen's
//     key, with a phone's; another site's page, another name, a file or an address nobody named;
//   - a phone's action goes to the console used last, and its answer comes back; no console, one
//     that doesn't answer, one that is closed while another is open;
//   - removing a device, giving it another screen, switching off: at once, and it is told.
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), relay = require('../relay');
let pass = 0, fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || x === undefined ? '' : '   -> ' + JSON.stringify(x))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const until = async (f) => { for (const t = Date.now(); Date.now() - t < 4000;) { let x = false; try { x = await f(); } catch (e) {} if (x) return true; await sleep(15); } return false; };
const PORT = 7931, NET = 7932, UA = { phone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1', tv: 'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0) AppleWebKit/537.36' };
function ask(port, method, p, o) {
  o = o || {}; const h = Object.assign({}, o.headers); if (o.key) h.Cookie = 'lt_dev=' + o.key; if (o.ua) h['User-Agent'] = o.ua; const b = o.body === undefined ? null : typeof o.body === 'string' ? o.body : JSON.stringify(o.body); if (b != null && !h['Content-Type']) h['Content-Type'] = 'application/json';
  return new Promise((res, rej) => { const r = http.request({ host: '127.0.0.1', port, path: p, method, headers: h }, (x) => { const c = []; x.on('data', d => c.push(d)); x.on('end', () => { const t = Buffer.concat(c); let j = null; try { j = JSON.parse(t.toString()); } catch (e) {} res({ s: x.statusCode, h: x.headers, t, j }); }); x.on('error', () => res({ s: 0 })); }); r.on('error', rej); r.end(b == null ? undefined : b); });
}
// an event stream: got holds what came
function hear(port, p, key) { const c = { got: [], shut: false }; const r = http.get({ host: '127.0.0.1', port, path: p, headers: key ? { Cookie: 'lt_dev=' + key } : {} }, (x) => { c.s = x.statusCode; let b = ''; x.on('data', d => { b += d; let i; while ((i = b.indexOf('\n\n')) >= 0) { const m = /^data: (.*)$/m.exec(b.slice(0, i)); b = b.slice(i + 2); if (m) c.got.push(JSON.parse(m[1])); } }); x.on('end', () => { c.shut = true; }); x.on('error', () => { c.shut = true; }); }); r.on('error', () => { c.shut = true; }); c.close = () => r.destroy(); c.last = (t) => c.got.filter(m => m.type === t).pop(); return c; }

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-remote-')), file = path.join(dir, 'remote.json'), pic = path.join(dir, 'pic.png'), secret = path.join(dir, 'secret.png'); fs.writeFileSync(pic, 'PIC'); fs.writeFileSync(secret, 'SECRET');
  const start = async () => { const s = relay.createServer(path.join(__dirname, '..', 'lt.html'), { mediaDir: path.join(dir, 'media'), remoteFile: file, netHost: '127.0.0.1', netPing: 300 }); await new Promise(r => s.listen(PORT, '127.0.0.1', r)); s.remote.resume(); return s; };
  let server = await start(); const net = (b) => ask(PORT, 'POST', '/net', { body: b }).then(r => r.j), info = () => ask(PORT, 'GET', '/net').then(r => r.j), up = () => until(async () => (await info()).up);
  const shut = (s) => new Promise(r => { s.close(r); if (s.closeAllConnections) s.closeAllConnections(); });

  /* ---- off, on ---- */
  let i = await info(); ok('Off until somebody switches it on', i.ok && !i.on && !i.up && !server.remote.address() && !fs.existsSync(file), i);
  ok('...no code either while it is off', !(await net({ do: 'pair' })).pair);
  ok('A page of another site can\'t switch it on, nor read it', (await ask(PORT, 'POST', '/net', { body: { do: 'on', port: NET }, headers: { Origin: 'https://evil.example' } })).s === 403 && (await ask(PORT, 'GET', '/net', { headers: { Origin: 'https://evil.example' } })).s === 403 && !(await info()).on);
  ok('A port that can\'t be is refused', (await net({ do: 'on', port: 80 })).bad === 'port' && (await net({ do: 'on', port: PORT })).bad === 'port' && !(await info()).on);
  await net({ do: 'on', port: NET }); await up(); i = await info(); ok('Switched on', i.on && i.up && i.port === NET && !i.error, i);
  ok('In a test it listens on this computer only', server.remote.address().address === '127.0.0.1', server.remote.address());

  /* ---- the page, and nothing more, for a stranger ---- */
  let r = await ask(NET, 'GET', '/'); ok('A stranger gets the page that asks for the numbers', r.s === 200 && /six numbers/.test(r.t.toString()) && /default-src 'none'/.test(r.h['content-security-policy'] || ''), [r.s]);
  { const paths = ['/me', '/live', '/output', '/events', '/config', '/show', '/status', '/net', '/bin', '/bibles', '/pp?target=http://127.0.0.1:1/v1/status/slide', '/fetch?target=http://127.0.0.1:1/', '/media?src=' + encodeURIComponent(pic), '/overlays/remote/index.html', '/lt.html', '/../relay.js']; const l = await Promise.all(paths.map(p => ask(NET, 'GET', p).then(x => x.s))); ok('...and nothing else; an old bookmark of a screen leads to the numbers', l.every((s, k) => s === (paths[k] === '/output' ? 302 : 401)) && (await ask(NET, 'GET', '/output?screen=s2')).h.location === '/', l); }
  ok('...can\'t act', (await ask(NET, 'POST', '/do', { body: { a: 'next' } })).s === 401);
  ok('Another name for this computer is refused (DNS rebinding)', (await ask(NET, 'GET', '/', { headers: { Host: 'evil.example:' + NET } })).s === 403); ok('...its own name isn\'t', (await ask(NET, 'GET', '/', { headers: { Host: os.hostname().replace(/\.local$/, '') + '.local:' + NET } })).s === 200);

  /* ---- letting one in ---- */
  const pair = (code, o) => ask(NET, 'POST', '/pair', Object.assign({ body: { code } }, o)), key = (x) => (/lt_dev=([^;]+)/.exec(String(x.h['set-cookie'])) || [])[1];
  ok('No code is shown: nobody gets in', (await pair('123456')).j.error === 'closed');
  let code = (await net({ do: 'pair', role: 'control' })).pair.code; ok('The code is six numbers, the same while the box is open', /^\d{6}$/.test(code) && (await net({ do: 'pair', role: 'control' })).pair.code === code, code);
  const no = code === '000000' ? '111111' : '000000'; ok('Wrong numbers', (await pair(no)).j.error === 'code'); ok('From another site\'s page, not even the right ones', (await pair(code, { headers: { Origin: 'https://evil.example' } })).s === 403);
  r = await pair(code.slice(0, 3) + ' ' + code.slice(3), { ua: UA.phone }); const phone = key(r); ok('The right ones let it in', r.j.ok && r.j.role === 'control' && r.j.name === 'iPhone' && !!phone, r.j); ok('...with a key scripts and other sites can\'t have', /HttpOnly/.test(r.h['set-cookie']) && /SameSite=Strict/.test(r.h['set-cookie']));
  ok('...once: the same numbers don\'t work again', (await pair(code)).j.error === 'code' && (await info()).pair.code !== code);
  ok('Only a hash of the key is kept', !fs.readFileSync(file, 'utf8').includes(phone) && JSON.parse(fs.readFileSync(file, 'utf8')).devices.length === 1 && (os.platform() === 'win32' || (fs.statSync(file).mode & 0o077) === 0)); ok('...and the console isn\'t told it', !JSON.stringify(await info()).includes('hash'));
  for (let k = 0; k < 6; k++) r = await pair(no); ok('Trying numbers one after another has to wait', r.s === 429 && r.j.error === 'wait', r.j); code = (await info()).pair.code; ok('...with the right ones too', (await pair(code)).s === 429);
  await net({ do: 'unpair' }); ok('The box is closed: the code is gone', !(await info()).pair);

  /* ---- the console, and a phone that acts ---- */
  ok('Nobody at the computer has the app open: said so', (await ask(NET, 'POST', '/do', { key: phone, body: { a: 'next' } })).j.error === 'nohost');
  const live = hear(NET, '/live', phone); await until(() => live.last('host')); ok('A phone is told so', live.last('host') && live.last('host').on === false, live.got);
  const con = hear(PORT, '/events?role=console&sid=pageA123'); await until(() => con.last('netinfo')); ok('The console hears who is there', con.last('netinfo').info.devices[0].name === 'iPhone' && con.last('netinfo').info.devices[0].on === true, con.last('netinfo'));
  const st = (b) => ask(PORT, 'POST', '/net/state', { body: b }).then(x => x.j); ok('What it sends reaches the phone', (await st({ sid: 'pageA123', doc: { pres: null, n: 1 }, live: { x: 1 } })).host && await until(() => live.last('doc') && live.last('live')) && live.last('doc').doc.n === 1 && +live.last('live').live.now > 0, live.got);
  { const p = ask(NET, 'POST', '/do', { key: phone, body: { a: 'go', i: 2 } }); await until(() => con.last('net')); const m = con.last('net'); ok('A phone\'s action comes to the console', m.cmd.a === 'go' && m.cmd.i === 2 && m.from === 'iPhone', m); await ask(PORT, 'POST', '/net/done', { body: { id: m.id, data: { t: 'hi' } } }); r = await p; ok('...and the answer goes back', r.j.ok && r.j.data.t === 'hi', r.j); }
  { const was = con.got.length, x = await ask(NET, 'POST', '/do', { key: phone, body: { a: 'next', t: Date.now() - 5000 } }); ok('A tap that arrives five seconds late isn\'t passed on', x.s === 409 && x.j.error === 'late' && !con.got.slice(was).some(m => m.type === 'net'), [x.s, x.j]); }
  { const p = ask(NET, 'POST', '/do', { key: phone, body: { a: 'next' } }), was = con.got.length; await until(() => con.got.length > was && con.last('net').cmd.a === 'next'); await ask(PORT, 'POST', '/net/done', { body: { id: con.last('net').id, err: 'That was the last slide.' } }); r = await p; ok('...the reason too, when it wasn\'t done', !r.j.ok && r.j.error === 'That was the last slide.', r.j); }
  { const con2 = hear(PORT, '/events?role=console&sid=pageB123'); await until(() => con2.last('netinfo')); ok('A second console: the first goes on being the one', (await st({ sid: 'pageB123', live: { x: 9 } })).host === false); ok('...until somebody uses the second', (await st({ sid: 'pageB123', claim: true, doc: { n: 2 }, live: { x: 2 } })).host && await until(() => live.last('doc').doc.n === 2));
    con2.close(); await until(() => con.last('netneed')); ok('It is closed: the first is asked for what it has', !!con.last('netneed') && live.last('host').on === false); await st({ sid: 'pageA123', doc: { n: 3 }, live: { x: 3 } }); ok('...and the phone goes on', await until(() => live.last('doc').doc.n === 3)); }
  ok('Too much at once has to wait', (await Promise.all(Array.from({ length: 40 }, () => new Promise(res => { const q = http.request({ host: '127.0.0.1', port: NET, path: '/do', method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: 'lt_dev=' + phone } }, x => { res(x.statusCode); q.destroy(); }); q.on('error', () => res(0)); setTimeout(() => { res(1); q.destroy(); }, 700); q.end('{"a":"x"}'); })))).filter(s => s === 429).length >= 10);
  ok('An action from another site\'s page, or not as JSON, is refused', (await ask(NET, 'POST', '/do', { key: phone, body: { a: 'next' }, headers: { Origin: 'https://evil.example' } })).s === 403 && (await ask(NET, 'POST', '/do', { key: phone, body: 'a=next', headers: { 'Content-Type': 'text/plain' } })).s === 415);

  /* ---- a screen ---- */
  code = (await net({ do: 'pair', role: 'screen', screen: 's2' })).pair.code; await sleep(10); { const w = await pair(code, { ua: UA.tv }); ok('(the wrong tries are still remembered)', w.s === 429); }
  await shut(server); con.close(); live.close(); server = await start(); await up(); i = await info(); ok('Started again: still on, and the phone is still let in', i.on && i.up && i.devices.length === 1 && (await ask(NET, 'GET', '/me', { key: phone })).j.role === 'control', i);
  code = (await net({ do: 'pair', role: 'screen', screen: 's2' })).pair.code; r = await pair(code, { ua: UA.tv }); const tv = key(r); ok('A TV is let in to show one screen', r.j.role === 'screen' && r.j.screen === 's2' && r.j.name === 'TV', r.j);
  ok('...it can\'t run Shows', (await ask(NET, 'POST', '/do', { key: tv, body: { a: 'next' } })).s === 404 && (await ask(NET, 'GET', '/live', { key: tv })).s === 404);
  r = await ask(NET, 'GET', '/output?screen=s2&via=net', { key: tv }); ok('...it gets the output page', r.s === 200 && /<html/i.test(r.t.toString().slice(0, 400))); r = await ask(NET, 'GET', '/output?screen=s2&via=net', { key: tv, headers: { 'Accept-Encoding': 'gzip' } }); ok('...packed, when it can take that', r.h['content-encoding'] === 'gzip' && require('zlib').gunzipSync(r.t).length > 1e6, r.h['content-encoding']);
  await ask(PORT, 'POST', '/config', { body: { elements: [{ id: 'a', type: 'media', box: { mediaSrc: '/media?src=' + encodeURIComponent(pic) } }, { id: 'b', type: 'text', content: { text: '/media?src=' + encodeURIComponent(secret) } }], conn: { host: '127.0.0.1', port: 7933 }, data: { sources: [{ id: 'd', url: 'http://127.0.0.1:7933/sheet.csv' }] }, _take: 1 } });
  const out = hear(NET, '/events?role=console&via=obs&sid=tvtv1234', tv); await until(() => out.got.length); ok('...and what is on air', out.got.some(m => m.type === 'program' || m.config || m.elements), out.got.map(m => m.type)); { const k = (await ask(PORT, 'GET', '/status')).j.kinds; ok('...as a network screen, whatever it calls itself: not OBS, not the console', k.net === 1 && !k.obs, k); }
  await ask(PORT, 'POST', '/show', { body: { v: 1, seq: 1, stg: { msg: '/media?src=' + encodeURIComponent(secret) }, msgs: [{ id: 'k', text: '/media?src=' + encodeURIComponent(secret) }] } }); ok('A picture the look has, but no other file: not even one named among the words, as a phone could', (await ask(NET, 'GET', '/media?src=' + encodeURIComponent(pic), { key: tv })).s === 200 && (await ask(NET, 'GET', '/media?src=' + encodeURIComponent(secret), { key: tv })).s === 403 && (await ask(NET, 'GET', '/media?src=' + encodeURIComponent('/etc/hosts'), { key: tv })).s === 403);
  let hits = 0; const pp = http.createServer((q, s) => { hits++; setTimeout(() => { s.setHeader('Content-Type', 'application/json'); s.end('{"ok":1}'); }, 20); }); await new Promise(res => pp.listen(7933, '127.0.0.1', res)); const PP = (p, port) => ask(NET, 'GET', '/pp?target=' + encodeURIComponent('http://127.0.0.1:' + (port || 7933) + p), { key: tv }).then(x => x.s);
  { const l = await Promise.all([1, 2, 3, 4, 5, 6].map(() => PP('/v1/status/slide'))); ok('ProPresenter can be read, once for all who ask at the same time', l.every(s => s === 200) && hits === 1, [l, hits]); } hits = 0; ok('...only read, only there', await PP('/v1/clear/layer/slide') === 403 && await PP('/v1/trigger/next') === 403 && await PP('/v1/status/slide', PORT) === 403 && await PP('/v1/status/slide?x=1') === 403 && hits === 0, hits);
  ok('The look\'s live data, and no other address', (await ask(NET, 'GET', '/fetch?target=' + encodeURIComponent('http://127.0.0.1:7933/sheet.csv'), { key: tv })).s === 200 && (await ask(NET, 'GET', '/fetch?target=' + encodeURIComponent('http://127.0.0.1:7933/other'), { key: tv })).s === 403);
  { const paths = ['/config', '/show', '/status', '/net', '/bin', '/bibles', '/lt.html', '/relay.js', '/looks/', '/overlays/../relay.js', '/%2e%2e/relay.js', '/self?host=x'], all = await Promise.all([tv, phone].flatMap(k => paths.map(p => ask(NET, 'GET', p, { key: k }).then(x => p + ' ' + x.s)))), w = await Promise.all([tv, phone].flatMap(k => ['/config', '/show', '/net', '/net/done', '/net/state', '/bin', '/reload-outputs'].map(p => ask(NET, 'POST', p, { key: k, body: {} }).then(x => p + ' ' + x.s)))); ok('Nothing of the console\'s own is there, let in or not', all.concat(w).every(x => /40[134]$/.test(x)), all.concat(w)); }

  /* ---- changing and removing ---- */
  const dev = (n) => i.devices.find(d => d.name === n); i = await info(); await net({ do: 'name', id: dev('TV').id, name: '  Lobby\nTV ' }); i = await info(); ok('A device can be renamed', !!dev('Lobby TV'), i.devices.map(d => d.name));
  await net({ do: 'screen', id: dev('Lobby TV').id, screen: 'main' }); ok('It is told which screen it is as it connects, in case that changed while it was away', out.last('screen') && out.last('screen').screen !== 'main', out.last('screen')); await until(() => out.last('screen').screen === 'main'); ok('...given another screen, and it is told', out.last('screen').screen === 'main' && (await ask(NET, 'GET', '/me', { key: tv })).j.screen === 'main'); await net({ do: 'screen', id: dev('iPhone').id, screen: 'main' }); ok('...a phone that runs Shows isn\'t one', (await ask(NET, 'GET', '/me', { key: phone })).j.role === 'control');
  await until(() => out.last('ping')); await net({ do: 'forget', id: dev('Lobby TV').id }); await until(() => out.shut); ok('It hears something all the time, to know its line is good', !!out.last('ping') && Math.abs(Date.now() - out.last('ping').now) < 5000, out.last('ping')); ok('Removed: cut off at once, told to go black, and not let back in', !!out.last('gone') && out.shut && (await ask(NET, 'GET', '/output', { key: tv })).s === 302 && (await ask(NET, 'GET', '/me', { key: tv })).s === 401 && (await info()).devices.length === 1);
  r = await ask(NET, 'POST', '/leave', { key: phone, body: {} }); ok('A device can leave by itself', r.s === 200 && (await ask(NET, 'GET', '/me', { key: phone })).s === 401 && !(await info()).devices.length);
  code = (await net({ do: 'pair', role: 'control' })).pair.code; const p2 = key(await pair(code)), l2 = hear(NET, '/live', p2); await until(() => l2.got.length); await net({ do: 'off' }); await until(() => l2.shut); ok('Switched off: everybody is cut off, and nothing listens', !!l2.last('gone') && l2.shut && await ask(NET, 'GET', '/').then(() => false, () => true) && !server.remote.address());
  await net({ do: 'on' }); await up(); ok('...on again: they come back by themselves', (await ask(NET, 'GET', '/me', { key: p2 })).s === 200); out.close();

  /* ---- nobody keeps the others out ---- */
  const net2 = require('net'), l3 = hear(NET, '/live', p2), idle = []; await until(() => l3.got.length); for (let k = 0; k < 90; k++) idle.push(net2.connect(NET, '127.0.0.1').on('error', () => {}).on('close', function () { this.gone = true; })); await until(() => idle.filter(c => c.gone).length >= 45);
  ok('Ninety silent lines from one place: the oldest make room', idle.filter(c => !c.gone).length <= 41, idle.filter(c => !c.gone).length); ok('...a phone that was let in stays, and is answered', !l3.shut && (await ask(NET, 'GET', '/me', { key: p2 })).s === 200 && (await ask(NET, 'GET', '/')).s === 200); idle.forEach(c => c.destroy());
  code = (await net({ do: 'pair', role: 'control' })).pair.code; ok('Something that isn\'t a number as the numbers: an answer all the same', (await ask(NET, 'POST', '/pair', { body: { code: { toString: 1 } } })).j.error === 'code' && (await ask(NET, 'POST', '/pair', { body: { code: [code] } })).j.error === 'code');
  { const tk = key(await pair((await net({ do: 'pair', role: 'screen', screen: 's2' })).pair.code)), t3 = hear(NET, '/events?sid=oldtv123', tk); await until(() => t3.got.length); for (let k = 0; k < 60; k++) await pair((await net({ do: 'pair', role: 'control' })).pair.code); const n = (await info()).devices; ok('Sixty more are let in: one that is here now isn\'t dropped for them', n.length === 60 && !t3.shut && (await ask(NET, 'GET', '/me', { key: tk })).s === 200, n.length); t3.close(); } l3.close();

  /* ---- a port that is taken ---- */
  await net({ do: 'off' }); const other = http.createServer((q, s) => s.end('x')); await new Promise(res => other.listen(NET, '127.0.0.1', res)); await net({ do: 'on' }); await until(async () => (await info()).error); i = await info(); ok('A port something else has is said, not hidden', i.on && !i.up && i.error === 'EADDRINUSE', i); await net({ do: 'on', port: NET + 2 }); ok('...and another one can be chosen', await up() && (await info()).port === NET + 2 && !(await info()).error); other.close();

  await shut(server); pp.close(); fs.rmSync(dir, { recursive: true, force: true });
  console.log('\nREMOTE RESULT  pass=' + pass + '  fail=' + fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  crashed: ' + (e && e.stack || e)); console.log('\nREMOTE RESULT  pass=' + pass + '  fail=' + (fail + 1)); process.exit(1); });
