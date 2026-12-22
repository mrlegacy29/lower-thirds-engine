// The app's server and the Bibles for Shows (createBibles in relay.js):
//   - the list, what ships in the app, and that every shipped text is whole and clean;
//   - a download: through a redirect, once however often it is asked for, checked, kept, removed;
//   - what it refuses: a wrong file, one that is too big, one cut off, another site's page.
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const relay = require('../relay');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + extra)); c ? pass++ : fail++; };
const listen = (s) => new Promise(r => s.listen(0, '127.0.0.1', () => r(s.address().port)));
const req = (port, method, p, headers) => new Promise((res, rej) => { const q = http.request({ host: '127.0.0.1', port, method, path: p, headers }, r => { const c = []; r.on('data', d => c.push(d)); r.on('end', () => { const buf = Buffer.concat(c); let json = null; try { json = JSON.parse(r.headers['content-encoding'] === 'gzip' ? zlib.gunzipSync(buf) : buf); } catch (e) {} res({ status: r.statusCode, headers: r.headers, json, buf }); }); }); q.on('error', rej); q.end(); });
const ROOT = path.join(__dirname, '..');

(async () => {
  const INDEX = JSON.parse(fs.readFileSync(path.join(ROOT, 'looks/bibles/index.json'), 'utf8')).bibles;
  ok('the list has the free Bibles, KJV first, English and Spanish among them', INDEX.length > 40 && INDEX[0].id === 'kjv' && INDEX.some(b => b.lang === 'es') && new Set(INDEX.map(b => b.id)).size === INDEX.length);
  ok('...each with its licence, size and hash, and a tag for the screen', INDEX.every(b => b.license && b.attribution && b.size > 0 && /^[0-9a-f]{64}$/.test(b.sha256) && /^[A-Z]{2,6}\d{0,4}$/.test(b.short)));
  ok('...none of them a text that needs a licence bought', !INDEX.some(b => /^(NIV|NLT|ESV|NKJV|KJ21|NASB|NVI|RVR1960)$/i.test(b.short)));
  for (const id of ['kjv', 'rv1909']) {
    const buf = fs.readFileSync(path.join(ROOT, 'looks/bibles/' + id + '.json.gz')), b = INDEX.find(x => x.id === id), t = JSON.parse(zlib.gunzipSync(buf));
    ok(b.short + ' ships in the app, whole: 66 books, the hash in the list', buf.length === b.size && crypto.createHash('sha256').update(buf).digest('hex') === b.sha256 && Object.keys(t.books).length === 66 && Object.values(t.books).flat().length === 1189);
    ok('...with no editors\' marks in the words', !Object.values(t.books).flat(2).some(v => /[¶*†‡|\\=\[\]{}<>]/.test(v)));
    if (id === 'kjv') ok('...John 3:16', /^For God so loved the world, that he gave his only begotten Son/.test(t.books.JHN[2][15]), t.books.JHN[2][15]);
  }

  // a copy of the app folder with a short list, and a stand-in for the download page
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-bib-')), app = path.join(T, 'app'), keep = path.join(T, 'bibles'); fs.mkdirSync(path.join(app, 'looks/bibles'), { recursive: true });
  fs.writeFileSync(path.join(app, 'lt.html'), '<!doctype html><title>t</title>'); fs.copyFileSync(path.join(ROOT, 'looks/bibles/kjv.json.gz'), path.join(app, 'looks/bibles/kjv.json.gz'));
  const text = (id) => zlib.gzipSync(JSON.stringify({ format: 1, id, short: id.toUpperCase(), books: { JHN: [['In the beginning ' + id + crypto.randomBytes(200).toString('hex')]] } }));
  const F = {}; for (const id of ['web', 'bad', 'big', 'cut', 'gone', 'slow']) F[id] = text(id);
  const sha = (b) => crypto.createHash('sha256').update(b).digest('hex'), entry = (id, b) => ({ id, short: id.toUpperCase(), name: id + ' Bible', lang: 'en', language: 'English', books: 1, license: 'Public domain', attribution: 'x', source: '', size: b.length, sha256: sha(b) });
  fs.writeFileSync(path.join(app, 'looks/bibles/index.json'), JSON.stringify({ format: 1, bibles: [entry('kjv', fs.readFileSync(path.join(app, 'looks/bibles/kjv.json.gz'))), ...Object.keys(F).map(id => entry(id, F[id])), { id: '../evil', short: 'EV', size: 1, sha256: '0' }] }));
  const asked = {}; const store = http.createServer((q, r) => {
    const id = path.basename(q.url).replace('.json.gz', ''); asked[q.url] = (asked[q.url] || 0) + 1;
    if (q.url.startsWith('/dl/')) { r.writeHead(302, { Location: id === 'gone' ? 'http://example.com/x' : '/file/' + id + '.json.gz' }); return r.end(); }
    if (id === 'bad') { const b = Buffer.from(F.bad); b[b.length - 20] ^= 1; return r.end(b); }
    if (id === 'big') { r.write(F.big); return r.end(Buffer.alloc(500)); }
    if (id === 'cut') { r.writeHead(200, { 'Content-Length': F.cut.length }); r.write(F.cut.slice(0, 40)); return setTimeout(() => r.destroy(), 20); }
    if (id === 'slow') return setTimeout(() => r.end(F.slow), 120);
    r.end(F[id]); });
  const sp = await listen(store), srv = relay.createServer(path.join(app, 'lt.html'), { mediaDir: path.join(T, 'media-bin'), biblesUrl: 'http://127.0.0.1:' + sp + '/dl/' }), P = await listen(srv);
  let r = await req(P, 'GET', '/bibles'); const have = (id) => r.json.bibles.find(b => b.id === id).have;
  ok('the list says which are in the app and which are still to get', r.status === 200 && have('kjv') === 'app' && have('web') === '' && r.json.bibles.length === 7, JSON.stringify(r.json));
  r = await req(P, 'GET', '/bibles/kjv'); ok('one in the app is served, compressed', r.status === 200 && r.headers['content-encoding'] === 'gzip' && r.json.books.JHN.length === 21);
  r = await req(P, 'GET', '/bibles/web'); ok('one not here yet says so', r.status === 404 && /not on this computer/.test(r.json.error));
  r = await req(P, 'POST', '/bibles/web'); ok('it downloads, through the redirect', r.status === 200 && r.json.ok, JSON.stringify(r.json));
  r = await req(P, 'GET', '/bibles/web'); ok('...and is served from this computer', r.status === 200 && /^In the beginning web/.test(r.json.books.JHN[0][0]));
  ok('...kept beside the Media bin', fs.readdirSync(keep).join() === 'web.json.gz');
  r = await req(P, 'GET', '/bibles'); ok('...and the list knows', have('web') === 'here');
  await req(P, 'POST', '/bibles/web'); ok('asked for again, it is not fetched again', asked['/file/web.json.gz'] === 1);
  const two = await Promise.all([req(P, 'POST', '/bibles/slow'), req(P, 'POST', '/bibles/slow')]); ok('asked for twice at once, it is fetched once', two.every(x => x.json.ok) && asked['/file/slow.json.gz'] === 1);
  for (const [id, what] of [['bad', /isn't the right one/], ['big', /bigger/], ['cut', /cut off/], ['gone', /bad address/]]) { r = await req(P, 'POST', '/bibles/' + id); ok('refused: ' + id, r.status === 502 && what.test(r.json.error), JSON.stringify(r.json)); }
  ok('...and nothing of those is left behind', fs.readdirSync(keep).sort().join() === 'slow.json.gz,web.json.gz', fs.readdirSync(keep).join());
  r = await req(P, 'DELETE', '/bibles/web'); ok('a downloaded one can be taken off', r.json.ok && !fs.existsSync(path.join(keep, 'web.json.gz')));
  r = await req(P, 'DELETE', '/bibles/kjv'); ok('...one that is part of the app can\'t', r.status === 409 && fs.existsSync(path.join(app, 'looks/bibles/kjv.json.gz')));
  for (const p of ['/bibles/nope', '/bibles/..%2f..%2fetc', '/bibles/../lt.html', '/bibles/%2e%2e']) { r = await req(P, 'GET', p); ok('no such Bible: ' + p, r.status === 404 || r.status === 400, r.status); }
  r = await req(P, 'POST', '/bibles/web', { Origin: 'https://evil.example' }); ok('another site\'s page can\'t start a download', r.status === 403 && !fs.existsSync(path.join(keep, 'web.json.gz')), r.status);
  r = await req(P, 'GET', '/bibles', { 'Sec-Fetch-Site': 'cross-site' }); ok('...or read the list', r.status === 403);
  srv.close(); store.close(); fs.rmSync(T, { recursive: true, force: true });
  console.log('\nBIBLES-SERVER RESULT  pass=' + pass + '  fail=' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  crashed: ' + (e && e.stack || e)); process.exit(1); });
