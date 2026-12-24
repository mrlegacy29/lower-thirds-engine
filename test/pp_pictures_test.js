// THE PICTURE OR VIDEO ON A PROPRESENTER SLIDE, found by the slide's name (relay.js: /pp/names, /pp/find, /pp/thumb).
//
// Checked here, on a relay of this test's own and a pretend ProPresenter:
//   - a slide named after a file finds that file in the Media bin first, then in ProPresenter's own media folder;
//   - only names are looked for: no path, no folder outside ProPresenter's, nothing for a page of another site;
//   - ProPresenter's own picture of a slide comes through when the file isn't here, one question at a time, and only a real picture.
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), relay = require('../relay');
let pass = 0, fail = 0; const J = JSON.stringify, ok = (n, c, x) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || x === undefined ? '' : '   -> ' + J(x).slice(0, 400))); c ? pass++ : fail++; };
const ask = (port, method, p, o = {}) => new Promise((res, rej) => { const h = {}; if (o.origin) h.Origin = o.origin; if (o.body != null) h['Content-Type'] = 'application/json'; const r = http.request({ host: '127.0.0.1', port, path: p, method, headers: h }, (x) => { const b = []; x.on('data', d => b.push(d)); x.on('end', () => { const d = Buffer.concat(b); let j = null; try { j = JSON.parse(d); } catch (e) {} res({ s: x.statusCode, d, j, type: x.headers['content-type'] }); }); }); r.on('error', rej); r.end(o.body == null ? undefined : J(o.body)); });
const listen = (s) => new Promise(r => s.listen(0, '127.0.0.1', () => r(s.address().port)));
setTimeout(() => { ok('in time', false); process.exit(1); }, 60000).unref();
(async () => {
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-pp-')), bin = path.join(T, 'app', 'media-bin'), ws = path.join(T, 'ProPresenter'), out = path.join(T, 'Elsewhere'); fs.mkdirSync(bin, { recursive: true });
  const put = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t || 'x'); return f; }, A = 'a'.repeat(64) + '.png', B = 'b'.repeat(64) + '.mp4';
  put(path.join(bin, A), 'bin picture'); const film = put(path.join(ws, 'Media', 'Assets', '01_Title A Tale.mp4'), 'film'); put(path.join(ws, 'Media', 'Assets', 'Deep', 'Page 2.PNG'), 'page'); put(path.join(ws, 'Media', 'Assets', 'Both.jpg')); put(path.join(ws, 'Media', 'Assets', 'Both.mp4')); put(path.join(ws, 'Media', 'Assets', 'In bin.mp4')); put(path.join(out, 'Media', 'Secret.png')); put(path.join(ws, 'Media', 'notes.txt'));
  const srv = relay.createServer(path.join(__dirname, '..', 'lt.html'), { mediaDir: bin }), port = await listen(srv);
  const pres = path.join(ws, 'Libraries', 'Default', 'Images & Videos.pro'), find = (n, p) => ask(port, 'GET', '/pp/find?n=' + encodeURIComponent(n) + '&path=' + encodeURIComponent(p === undefined ? pres : p));

  let r = await find('01_Title A Tale'); ok('A slide named after a film finds the film', r.s === 200 && r.j.kind === 'video' && r.j.src === '/media?src=' + encodeURIComponent(film), r.j);
  r = await ask(port, 'GET', r.j.src); ok('...and the film comes', r.s === 200 && r.d.toString() === 'film', [r.s, r.d.toString().slice(0, 40)]);
  r = await find('page 2'); ok('Capitals and folders in between don’t matter', r.j.kind === 'image' && /Page%202\.PNG$/.test(r.j.src), r.j);
  r = await find('Both'); ok('A film and a still with one name: the film', r.j.kind === 'video', r.j); r = await find('notes'); ok('A file that is neither is never offered', J(r.j) === '{}', r.j); r = await find('No such thing'); ok('Nothing by that name: nothing', r.s === 200 && J(r.j) === '{}', r.j);
  for (const [n, p, t] of [['Secret', path.join(out, 'Libraries', 'x.pro'), 'A folder that isn’t ProPresenter’s isn’t looked into'], ['../../Elsewhere/Media/Secret', undefined, 'A path isn’t a name'], ['Secret', '', 'No presentation file: no folder'], ['Secret', 'ProPresenter/Libraries/x.pro', 'A folder that isn’t named whole']]) { r = await find(n, p); ok(t, r.s === 200 && J(r.j) === '{}', r.j); }

  r = await ask(port, 'POST', '/pp/names', { body: [['In bin', A, 'image'], ['Gone', B, 'video'], ['Bad', '../../x.png', 'image']] }); ok('The console tells the names of the Media bin', r.s === 200, r.s);
  r = await find('in bin.png'); ok('The Media bin comes first', r.j.src === '/bin/' + A, r.j); r = await find('Gone'); ok('A file of the bin that isn’t on this computer isn’t offered', J(r.j) === '{}', r.j); r = await find('Bad'); ok('A name that points somewhere else is left out', J(r.j) === '{}', r.j);
  { const s2 = relay.createServer(path.join(__dirname, '..', 'lt.html'), { mediaDir: bin }), p2 = await listen(s2); const q = await ask(p2, 'GET', '/pp/find?n=In%20bin&path='); ok('The names are still known after the app was closed', q.j.src === '/bin/' + A, q.j); s2.close(); }
  r = await ask(port, 'POST', '/pp/names', { body: [], origin: 'http://evil.example' }); ok('Another site can’t change them', r.s === 403, r.s); r = await ask(port, 'GET', '/pp/find?n=In%20bin&path=', { origin: 'http://evil.example' }); ok('...nor ask', r.s === 403, r.s);

  // ProPresenter's own picture of a slide
  let n = 0, busy = 0, most = 0, bad = false; const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(500, 7)]), seen = [];
  const pp = http.createServer((q, s) => { n++; seen.push(q.method + ' ' + q.url); busy++; most = Math.max(most, busy); setTimeout(() => { busy--; s.writeHead(200, { 'Content-Type': 'text/html' }); s.end(bad ? '<h1>hello</h1>' : JPG); }, 40); }), pport = await listen(pp), at = encodeURIComponent('http://127.0.0.1:' + pport), uid = '0F44C852-6677-4AF9-B2E9-50A0B065ADD8', th = (i, u) => ask(port, 'GET', '/pp/thumb?at=' + at + '&uid=' + (u || uid) + '&i=' + i);
  r = await th(3); ok('ProPresenter’s own picture of the slide', r.s === 200 && r.type === 'image/jpeg' && r.d.equals(JPG), [r.s, r.type]); ok('...asked for only by looking', seen.every(x => /^GET \/v1\/presentation\/[^/]+\/thumbnail\/3\?quality=1920$/.test(x)), seen);
  await th(3); ok('...the same one isn’t asked for twice', n === 1, n); await Promise.all([4, 5, 6].map(i => th(i))); ok('Several: one after another, ProPresenter may be on air', n === 4 && most === 1, [n, most]);
  bad = true; r = await th(9); ok('Something that isn’t a picture isn’t passed on', r.s !== 200 && !/hello/.test(r.d), [r.s, String(r.d).slice(0, 60)]); r = await th(1, '../../x'); ok('Something that isn’t a presentation: refused', r.s === 400, r.s); r = await th(-1); ok('...or not a slide', r.s === 400, r.s);
  r = await ask(port, 'GET', '/pp/thumb?at=' + at + '&uid=' + uid + '&i=3', { origin: 'http://evil.example' }); ok('...or another site', r.s === 403, r.s);
  srv.close(); pp.close(); fs.rmSync(T, { recursive: true, force: true });
  console.log('\nRESULT pass=' + pass + ' fail=' + fail); process.exit(fail ? 1 : 0);
})().catch(e => { ok('it ran', false, String(e && e.stack)); process.exit(1); });
