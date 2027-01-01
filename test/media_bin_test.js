// Media bin: the operator's library of pictures and videos (lt.html "Media bin", files kept by
// the relay in mediabin.js, the list carried by Cloud sync, the files in Storage).
//
// Pinned here:
//   A. the relay's store, over real HTTP: a file is named by its SHA-256, listed, served with
//      Range (video seeking) and a save-as name, refused cross-site, refused when not a
//      picture/video, deleted; a .zip of bin files + pack looks that a real unzip accepts
//      (UTF-8 names, folders, duplicate names, CRCs); the cloud transfer against a fake
//      Storage server: whole files and numbered parts, "already there" counts as done, a
//      missing file says so, a file that arrives with the wrong content is thrown away;
//   B. the list's pure pieces: cleaning a hostile list, the three-way merge (add, edit,
//      delete, a folder deleted under an item, the same file added on both PCs), the list
//      riding inside the Cloud sync document, and a cloud copy written by 1.9 (no "bin" at
//      all) NOT wiping this PC's bin;
//   C. two consoles ("Mac" and "Church") with their own relays and one fake cloud: a picture
//      imported on the Mac reaches the Church PC's bin, file and thumbnail included; a
//      favourite and a rename come back; a delete reaches the other PC; the inspector's
//      "Choose from the Media bin" puts a /bin/ address in the look; "Use" adds a full-frame
//      layer; "Download all" asks the relay for the right zip; the output page never touches
//      the cloud;
//   D. the Christmas pack's media list (overlays/christmas/media.json): exactly the files the
//      render tool makes, each well-formed, with a thumbnail in the app, served by the relay.
process.env.LT_BIN_PART = '65536';           // small parts, so the part logic runs on small files
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http');
const crypto = require('crypto'), zlib = require('zlib');
const { JSDOM } = require('jsdom');
const relay = require('../relay.js');
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
const PART = 65536;

let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + extra)); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const errors = [];
async function waitFor(fn, ms) { const t0 = Date.now(); while (Date.now() - t0 < (ms || 8000)) { try { if (await fn()) return true; } catch (e) {} await sleep(20); } return false; }
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

/* ---------------------------------------------------------------- a tiny unzip */
function unzip(buf) {
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('no end record');
  const n = buf.readUInt16LE(e + 10), cdOff = buf.readUInt32LE(e + 16);
  const out = []; let p = cdOff;
  for (let i = 0; i < n; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('bad central header');
    const flags = buf.readUInt16LE(p + 8), method = buf.readUInt16LE(p + 10), crc = buf.readUInt32LE(p + 16);
    const size = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32);
    const lho = buf.readUInt32LE(p + 42), name = buf.slice(p + 46, p + 46 + nl).toString('utf8');
    if (buf.readUInt32LE(lho) !== 0x04034b50) throw new Error('bad local header');
    const lnl = buf.readUInt16LE(lho + 26), lxl = buf.readUInt16LE(lho + 28);
    const data = buf.slice(lho + 30 + lnl + lxl, lho + 30 + lnl + lxl + size);
    out.push({ name, flags, method, crc, data, crcOk: (zlib.crc32(data) >>> 0) === crc, localCrc: buf.readUInt32LE(lho + 14) });
    p += 46 + nl + xl + cl;
  }
  return out;
}

/* ---------------------------------------------------------------- fake Storage (HTTP) */
// Just enough of Supabase Storage: POST /storage/v1/object/<bucket>/<path> (409 when the
// object exists), GET /storage/v1/object/{authenticated,public}/<bucket>/<path> (400 with
// statusCode "404" when it doesn't). A private object needs the right x-lt-code.
function fakeStorageServer(codes) {
  const objects = new Map(); const log = [];
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'); log.push(req.method + ' ' + u.pathname);
    const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
    let m;
    const okCode = (folder) => codes.get(req.headers['x-lt-code']) === folder;
    if (req.method === 'POST' && (m = /^\/storage\/v1\/object\/(lt-media|lt-packs)\/(.+)$/.exec(u.pathname))) {
      const key = m[1] + '/' + m[2], folder = m[2].split('/')[0];
      if (m[1] === 'lt-media' && !okCode(folder)) { req.resume(); return send(400, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' }); }
      const chunks = []; req.on('data', c => chunks.push(c)); req.on('end', () => {
        if (objects.has(key)) return send(400, { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' });
        objects.set(key, Buffer.concat(chunks)); send(200, { Key: key });
      });
      return;
    }
    if (req.method === 'GET' && (m = /^\/storage\/v1\/object\/(authenticated|public)\/(lt-media|lt-packs)\/(.+)$/.exec(u.pathname))) {
      const key = m[2] + '/' + m[3], folder = m[3].split('/')[0];
      if (m[2] === 'lt-media' && (m[1] !== 'authenticated' || !okCode(folder))) return send(400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
      if (!objects.has(key)) return send(400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
      const b = objects.get(key); res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': b.length }); return res.end(b);
    }
    send(404, { message: 'no route' });
  });
  return { srv, objects, log };
}
function listen(srv) { return new Promise(r => srv.listen(0, '127.0.0.1', () => r('http://127.0.0.1:' + srv.address().port))); }
async function req(base, p, opt) {
  const r = await fetch(base + p, opt);
  const buf = Buffer.from(await r.arrayBuffer());
  let json = null; try { json = JSON.parse(buf.toString('utf8')); } catch (e) {}
  return { status: r.status, headers: r.headers, buf, json };
}

/* ================================================================ A. the relay's store */
async function partA() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-bin-'));
  const server = relay.createServer(path.join(__dirname, '..', 'lt.html'), { mediaDir: dir });
  const base = await listen(server);
  const png = fs.readFileSync(path.join(__dirname, '..', 'build', 'icon.png'));
  let r = await req(base, '/bin/upload?ext=png', { method: 'POST', body: png });
  const name = r.json && r.json.name;
  ok('upload: stored under its SHA-256', r.status === 200 && name === sha(png) + '.png' && r.json.bytes === png.length, JSON.stringify(r.json));
  ok('upload: the file is on disk, byte for byte', fs.readFileSync(path.join(dir, name)).equals(png));
  r = await req(base, '/bin/upload?ext=png', { method: 'POST', body: png });
  ok('upload: the same file twice is one file', r.json.name === name && fs.readdirSync(dir).filter(f => /\.png$/.test(f)).length === 1);
  r = await req(base, '/bin/upload?ext=jpeg', { method: 'POST', body: Buffer.from('jpegbytes') });
  ok('upload: .jpeg is kept as .jpg', /\.jpg$/.test(r.json.name));
  { const s = Buffer.from('ID3 pretend song'); r = await req(base, '/bin/upload?ext=mp3', { method: 'POST', body: s }); const n = r.json.name, g = await req(base, '/bin/' + n), h = await req(base, '/bin/' + n, { headers: { Range: 'bytes=4-10' } });
    ok('upload: a sound is kept too, and played from any point', n === sha(s) + '.mp3' && g.headers.get('content-type') === 'audio/mpeg' && h.status === 206 && String(h.buf) === 'pretend', r.status + ' ' + h.status + h.buf); }
  r = await req(base, '/bin/upload?ext=exe', { method: 'POST', body: Buffer.from('MZ') });
  ok('upload: not a picture or video -> 415', r.status === 415);
  r = await req(base, '/bin/upload?ext=png', { method: 'POST', body: Buffer.alloc(0) });
  ok('upload: an empty file is refused', r.status === 400);
  r = await req(base, '/bin/upload?ext=png', { method: 'POST', body: png, headers: { 'Sec-Fetch-Site': 'cross-site' } });
  ok('upload: refused from another site', r.status === 403);
  r = await req(base, '/bin/upload?ext=png', { method: 'POST', body: png, headers: { Origin: 'https://evil.example' } });
  ok('upload: refused from a remote origin', r.status === 403);
  ok('upload: nothing half-written left behind', !fs.readdirSync(dir).some(f => /^\.tmp-/.test(f)));

  r = await req(base, '/bin');
  ok('list: names, sizes, the folder and the part size', r.status === 200 && r.json.files.some(f => f.name === name && f.bytes === png.length) && r.json.part === PART && r.json.dir === path.resolve(dir));
  ok('list: the .crc sidecars are not listed', !r.json.files.some(f => /crc$/.test(f.name)));
  r = await req(base, '/bin', { headers: { 'Sec-Fetch-Site': 'cross-site' } });
  ok('list: refused cross-site', r.status === 403);

  r = await req(base, '/bin/' + name);
  ok('get: the file, typed, immutable', r.status === 200 && r.buf.equals(png) && r.headers.get('content-type') === 'image/png' &&
     /immutable/.test(r.headers.get('cache-control')) && r.headers.get('x-content-type-options') === 'nosniff');
  r = await req(base, '/bin/' + name, { headers: { Range: 'bytes=10-19' } });
  ok('get: a byte range (video seeking)', r.status === 206 && r.buf.equals(png.slice(10, 20)) && r.headers.get('content-range') === 'bytes 10-19/' + png.length);
  r = await req(base, '/bin/' + name, { headers: { Range: 'bytes=999999-' } });
  ok('get: an impossible range -> 416', r.status === 416);
  r = await req(base, '/bin/' + name + '?dl=' + encodeURIComponent('Navidad: logo/ñ'));
  const cd = r.headers.get('content-disposition') || '';
  ok('get: ?dl= saves it under a safe name, UTF-8 kept', /^attachment; filename="Navidad_ logo__\.png"; filename\*=UTF-8''Navidad_%20logo_%C3%B1\.png$/.test(cd), cd);
  r = await req(base, '/bin/' + name, { headers: { 'Sec-Fetch-Site': 'cross-site' } });
  ok('get: refused cross-site (no probing this PC from a web page)', r.status === 403);
  r = await req(base, '/bin/' + '0'.repeat(64) + '.png');
  ok('get: unknown file -> 404', r.status === 404);
  r = await req(base, '/bin/..%2f..%2frelay.js');
  ok('get: no path tricks', r.status === 404);
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  const sv = (await req(base, '/bin/upload?ext=svg', { method: 'POST', body: svg })).json.name;
  r = await req(base, '/bin/' + sv);
  ok('get: an SVG can never run script on the relay\'s origin', /default-src 'none'/.test(r.headers.get('content-security-policy') || ''));

  // zip
  r = await req(base, '/bin/zip', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Navidad 2026', entries: [
    { name: 'Christmas/Stills/Logo', file: name }, { name: 'Christmas/Stills/Logo', file: name },
    { name: '../../evil/Ñandú.png', file: name }, { name: 'Christmas/Looks/frame-santa.json', look: 'christmas/frame-santa.json' },
    { name: 'nope', look: '../relay.js' }, { name: 'nope2', file: 'abc.png' }] }) });
  ok('zip: prepared', r.status === 200 && /^\/bin\/zip\/[0-9a-f]{24}\/Navidad%202026\.zip$/.test(r.json.url) && r.json.files === 4, JSON.stringify(r.json));
  const z = await req(base, r.json.url);
  const zcd = z.headers.get('content-disposition') || '';
  let ents = []; try { ents = unzip(z.buf); } catch (e) { ents = []; }
  ok('zip: streams as Navidad 2026.zip', z.status === 200 && z.headers.get('content-type') === 'application/zip' && /Navidad 2026\.zip/.test(zcd));
  ok('zip: names, folders, a duplicate numbered, ".." made harmless', ents.map(e => e.name).join('|') ===
     'Christmas/Stills/Logo.png|Christmas/Stills/Logo (2).png|evil/Ñandú.png|Christmas/Looks/frame-santa.json', ents.map(e => e.name).join('|'));
  ok('zip: stored, UTF-8 flagged, every CRC right (local and central)', ents.length === 4 && ents.every(e => e.method === 0 && (e.flags & 0x800) && e.crcOk && e.localCrc === e.crc));
  ok('zip: the contents are the files', ents[0].data.equals(png) && ents[3].data.equals(fs.readFileSync(path.join(__dirname, '..', 'looks', 'christmas', 'frame-santa.json'))));
  let unzipOk = true; try { require('child_process').execFileSync('unzip', ['-tq', '-'], { input: z.buf, stdio: ['pipe', 'pipe', 'pipe'] }); } catch (e) { unzipOk = e.code === 'ENOENT' || /stdin/.test(String(e.stderr || '')); }
  ok('zip: a real unzip accepts it (when one is installed)', unzipOk || (() => { const t = path.join(dir, 't.zip'); fs.writeFileSync(t, z.buf); try { require('child_process').execFileSync('unzip', ['-tq', t]); return true; } catch (e) { return e.code === 'ENOENT'; } })());
  r = await req(base, '/bin/zip', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'x', entries: [{ name: 'gone', file: 'f'.repeat(64) + '.png' }] }) });
  ok('zip: a file that isn\'t here -> 409, named', r.status === 409 && /gone/.test(r.json.error));
  r = await req(base, '/bin/zip/' + 'a'.repeat(24) + '/x.zip');
  ok('zip: an unknown or expired download -> 404', r.status === 404);
  r = await req(base, '/bin/zip', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'cross-site' }, body: '{}' });
  ok('zip: refused cross-site', r.status === 403);

  // delete
  r = await req(base, '/bin/' + sv, { method: 'DELETE', headers: { 'Sec-Fetch-Site': 'cross-site' } });
  ok('delete: refused cross-site', r.status === 403 && fs.existsSync(path.join(dir, sv)));
  r = await req(base, '/bin/' + sv, { method: 'DELETE' });
  ok('delete: gone, sidecar too', r.status === 200 && !fs.existsSync(path.join(dir, sv)) && !fs.existsSync(path.join(dir, sv + '.crc')));
  r = await req(base, '/bin/' + sv, { method: 'DELETE' });
  ok('delete: twice is fine', r.status === 200);

  // packs: thumbs + media.json are served, pack.json is not
  r = await req(base, '/overlays/christmas/pack.json');
  ok('packs: pack.json still not served raw', r.status === 404);
  r = await req(base, '/packs');
  ok('packs: /packs says whether a pack has media', r.json.packs.every(p => typeof p.media === 'boolean'));

  // cloud transfer against a fake Storage
  const codes = new Map([['lt_' + 'c'.repeat(64), 'aaaaaaaa-0000-4000-8000-000000000001']]);
  const fake = fakeStorageServer(codes); const sbase = await listen(fake.srv);
  const folder = 'aaaaaaaa-0000-4000-8000-000000000001', hdr = { apikey: 'k', 'x-lt-code': 'lt_' + 'c'.repeat(64) };
  const big = crypto.randomBytes(PART * 2 + 1234);
  const bn = (await req(base, '/bin/upload?ext=mp4', { method: 'POST', body: big })).json.name;
  const push = (body) => req(base, '/bin/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const pull = (b2, body) => req(b2, '/bin/pull', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  r = await push({ url: sbase + '/storage/v1/object/lt-media/' + folder + '/' + name, headers: hdr, name });
  ok('push: a small file goes up whole', r.status === 200 && r.json.parts === 0 && fake.objects.get('lt-media/' + folder + '/' + name).equals(png));
  r = await push({ url: sbase + '/storage/v1/object/lt-media/' + folder + '/' + bn, headers: hdr, name: bn });
  ok('push: a big file goes up in numbered parts', r.status === 200 && r.json.parts === 3 &&
     Buffer.concat([0, 1, 2].map(i => fake.objects.get('lt-media/' + folder + '/' + bn + '.p' + i))).equals(big));
  r = await push({ url: sbase + '/storage/v1/object/lt-media/' + folder + '/' + bn, headers: hdr, name: bn });
  ok('push: again -> "already there" counts as done', r.status === 200);
  r = await push({ url: sbase + '/storage/v1/object/lt-media/' + folder + '/' + name, headers: { apikey: 'k' }, name });
  ok('push: without the sync code -> refused, said so', r.status === 502 && /row-level security/.test(r.json.error));
  r = await push({ url: 'http://192.168.1.10/x', headers: hdr, name });
  ok('push: only https (or this machine)', r.status === 400);
  r = await push({ url: sbase + '/x', headers: hdr, name: '../relay.js' });
  ok('push: only a bin file name', r.status === 400);
  r = await push({ url: sbase + '/x', headers: hdr, name }, );
  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-bin2-'));
  const server2 = relay.createServer(path.join(__dirname, '..', 'lt.html'), { mediaDir: dir2 });
  const base2 = await listen(server2);
  r = await pull(base2, { url: sbase + '/storage/v1/object/authenticated/lt-media/' + folder + '/' + bn, headers: hdr, name: bn, bytes: big.length });
  ok('pull: the parts come down as one file, checked', r.status === 200 && fs.readFileSync(path.join(dir2, bn)).equals(big));
  r = await pull(base2, { url: sbase + '/storage/v1/object/authenticated/lt-media/' + folder + '/' + name, headers: hdr, name, bytes: png.length });
  ok('pull: a whole file', r.status === 200 && fs.readFileSync(path.join(dir2, name)).equals(png));
  r = await pull(base2, { url: sbase + '/storage/v1/object/authenticated/lt-media/' + folder + '/' + name, headers: hdr, name, bytes: png.length });
  ok('pull: already here -> nothing fetched', r.status === 200 && r.json.had === true);
  const miss = 'e'.repeat(64) + '.png';
  r = await pull(base2, { url: sbase + '/storage/v1/object/authenticated/lt-media/' + folder + '/' + miss, headers: hdr, name: miss, bytes: 10 });
  ok('pull: not in the cloud -> 404 "not in the cloud yet"', r.status === 404 && /not in the cloud yet/.test(r.json.error));
  fake.objects.set('lt-media/' + folder + '/' + 'd'.repeat(64) + '.png', Buffer.from('not what the name says'));
  // Windows can hold a new file for a moment (a virus scan): the first two tries to remove it fail here, on every computer
  const really = fs.promises.unlink; let held = 0; fs.promises.unlink = (f) => /[\\/]\.tmp-/.test(String(f)) && held < 2 ? (held++, Promise.reject(Object.assign(new Error('EBUSY'), { code: 'EBUSY' }))) : really.call(fs.promises, f);
  r = await pull(base2, { url: sbase + '/storage/v1/object/authenticated/lt-media/' + folder + '/' + 'd'.repeat(64) + '.png', headers: hdr, name: 'd'.repeat(64) + '.png', bytes: 22 });
  for (let i = 0; i < 250 && fs.readdirSync(dir2).some(f => /^\.tmp-/.test(f)); i++) await new Promise(q => setTimeout(q, 20));      // (Windows lets go of a file a moment later)
  ok('pull: content that doesn\'t match its name is thrown away', r.status === 422 && !fs.existsSync(path.join(dir2, 'd'.repeat(64) + '.png')) &&
     !fs.readdirSync(dir2).some(f => /^\.tmp-/.test(f)) && held === 2, [r.status, held, fs.readdirSync(dir2)]); fs.promises.unlink = really;
  r = await pull(base2, { url: sbase + '/storage/v1/object/authenticated/lt-media/' + folder + '/' + name, headers: { apikey: 'k' }, name: 'f'.repeat(64) + '.png', bytes: 5 });
  ok('pull: without the code the cloud shows nothing', r.status === 404);
  server.close(); server2.close(); fake.srv.close();
}

/* ================================================================ B. the list's pure pieces */
function partB() {
  const dom = new JSDOM(html, { url: 'http://localhost:7777/output', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) { w.ResizeObserver = class { observe() {} }; w.EventSource = class { close() {} }; w.fetch = () => new Promise(() => {}); w.requestAnimationFrame = (c) => setTimeout(c, 0); } });
  const W = dom.window;
  const F = (c) => c.repeat(64);
  const it = (id, f, extra) => Object.assign({ id, file: F(f) + '.png', name: id.toUpperCase(), kind: 'image', bytes: 10, w: 1920, h: 1080, dur: 0, alpha: false, folder: '', fav: false, added: 1, thumb: '' }, extra || {});
  const c = W.binClean({ folders: [{ id: 'f1', name: 'Logos' }, { id: 'f1', name: 'dup' }, { id: 7 }, null, { id: 'f2', name: 'x'.repeat(200) }],
    items: [it('a', 'a', { folder: 'f1' }), it('a', 'b'), { id: 'b', file: '../../relay.js' }, it('c', 'c', { folder: 'gone', bytes: -5, w: 'x', thumb: 'javascript:alert(1)' }),
            it('d', 'd', { file: F('d') + '.mp4', kind: 'image', name: '' }), 'junk', it('e', 'e', { thumb: F('9') + '.webp', fav: 1 })] });
  ok('clean: duplicates, junk and bad files dropped', c.folders.map(f => f.id).join() === 'f1,f2' && c.items.map(i => i.id).join() === 'a,c,d,e');
  ok('clean: names capped, folder kept only if it exists', c.folders[1].name.length === 60 && c.items[0].folder === 'f1' && c.items[1].folder === '');
  ok('clean: numbers sane, a thumbnail is only ever a bin file', c.items[1].bytes === 0 && c.items[1].w === 0 && c.items[1].thumb === '' && c.items[3].thumb === F('9') + '.webp' && c.items[3].fav === true);
  ok('clean: the kind comes from the file, a blank name becomes "Untitled"', c.items[2].kind === 'video' && c.items[2].name === 'Untitled');
  ok('clean: anything else -> an empty bin', JSON.stringify(W.binClean('x')) === '{"folders":[],"items":[]}' && JSON.stringify(W.binClean([1])) === '{"folders":[],"items":[]}');

  const base = { folders: [{ id: 'f1', name: 'Logos' }, { id: 'f2', name: 'Loops' }], items: [it('a', 'a', { folder: 'f1' }), it('b', 'b', { folder: 'f2' }), it('c', 'c')] };
  const B = W.binIndex(base), cl = (o) => JSON.parse(JSON.stringify(o));
  const ids = (m) => m.items.map(i => i.id).sort().join();
  let L = cl(base), R = cl(base); L.items.push(it('x', '1')); R.items.push(it('y', '2'));
  ok('merge: added on each side -> both', ids(W.binMerge(B, L, R)) === 'a,b,c,x,y');
  L = cl(base); R = cl(base); R.items = R.items.filter(i => i.id !== 'c');
  ok('merge: deleted there, untouched here -> gone', ids(W.binMerge(B, L, R)) === 'a,b');
  L = cl(base); R = cl(base); L.items[2].name = 'C here'; R.items = R.items.filter(i => i.id !== 'c');
  ok('merge: renamed here, deleted there -> kept, renamed', W.binMerge(B, L, R).items.find(i => i.id === 'c').name === 'C here');
  L = cl(base); R = cl(base); L.items[0].fav = true; R.items[1].name = 'B there';
  let M = W.binMerge(B, L, R);
  ok('merge: a favourite here and a rename there both survive', M.items.find(i => i.id === 'a').fav && M.items.find(i => i.id === 'b').name === 'B there');
  L = cl(base); R = cl(base); L.items[0].name = 'here'; R.items[0].name = 'there';
  ok('merge: the same item changed on both -> this PC wins', W.binMerge(B, L, R).items.find(i => i.id === 'a').name === 'here');
  L = cl(base); R = cl(base); R.folders = R.folders.filter(f => f.id !== 'f2');
  M = W.binMerge(B, L, R);
  ok('merge: a folder deleted there -> gone, its item moves to the top level', M.folders.map(f => f.id).join() === 'f1' && M.items.find(i => i.id === 'b').folder === '');
  L = cl(base); R = cl(base); L.items.push(it('x', '7')); R.items.push(it('y', '7'));
  ok('merge: the same file added in the same place on both PCs -> once', W.binMerge(B, L, R).items.filter(i => i.file === F('7') + '.png').length === 1);
  ok('merge: nothing changed -> the same index', JSON.stringify(W.binIndex(W.binMerge(B, cl(base), cl(base)))) === JSON.stringify(B));

  // inside the Cloud sync document
  const media = {};
  const doc = W.cloudDocFromLocal({ folders: [] }, { labels: [], groups: [] }, media, base);
  ok('doc: the bin rides in the synced document', doc.bin && doc.bin.items.length === 3 && W.cloudIndex(doc).bin && Object.keys(W.cloudIndex(doc).bin.i).length === 3);
  const old = W.cloudCleanDoc({ v: 1, folders: [], pplib: { labels: [], groups: [] } });
  ok('doc: a cloud copy without a bin (written by 1.9) reads as "no bin", not as "empty bin"', old.bin === null);
  const M2 = W.cloudMerge(W.cloudIndex(doc), doc, old);
  ok('doc: ...and merging it keeps this PC\'s bin', M2.bin && M2.bin.items.length === 3);
  ok('marker: a small file is itself, a big one its last part', W.binMarker('f.mp4', 10, 100) === 'f.mp4' && W.binMarker('f.mp4', 250, 100) === 'f.mp4.p2' && W.binMarker('f.mp4', 200, 100) === 'f.mp4.p1');
  const refs = W.binRefs({ a: '/bin/' + F('a') + '.png', b: ['x', { c: '/bin/' + F('b') + '.mp4' }], d: '/bin/' + F('c') + '.png?x', e: '/media?src=/bin/x' });
  ok('refs: every /bin/ file a look points at', [...refs].sort().join() === [F('a') + '.png', F('b') + '.mp4'].sort().join());
  dom.window.close();
}

/* ================================================================ C. two consoles */
const URL0 = 'https://fake-project.supabase.co', KEY = 'sb_publishable_TESTKEY';
function fakeCloud() {
  const S = { codes: new Map(), lib: new Map(), media: new Map(), objects: new Map(), log: [], n: 0 };
  S.makeLibrary = (name) => { const id = 'bbbbbbbb-0000-4000-8000-00000000000' + (++S.n), c = 'lt_' + crypto.randomBytes(32).toString('hex');
    S.lib.set(id, { id, name, data: null, rev: 0, by: '' }); S.codes.set(c, id); return { id, code: c }; };
  const res = (status, body) => Promise.resolve({ ok: status >= 200 && status < 300, status,
    text: () => Promise.resolve(body == null ? '' : JSON.stringify(body)), json: () => Promise.resolve(body) });
  const copy = (o) => JSON.parse(JSON.stringify(o));
  S.fetch = async (u, opt) => {
    opt = opt || {}; const p = new URL(u).pathname, fn = p.replace('/rest/v1/rpc/', ''); S.log.push(fn);
    await sleep(1);
    if ((opt.headers || {}).apikey !== KEY) return res(401, { message: 'Invalid API key' });
    const b = JSON.parse(opt.body || '{}'), id = S.codes.get(b.p_code), row = id && S.lib.get(id);
    if (!row) return res(403, { code: '28000', message: 'lt_sync: unknown sync code' });
    if (fn === 'lt_sync_head') return res(200, { id, name: row.name, rev: row.rev, by: row.by });
    if (fn === 'lt_sync_get') return res(200, { rev: row.rev, by: row.by, data: row.data == null ? null : copy(row.data) });
    if (fn === 'lt_sync_put') { if (row.rev !== b.p_rev) return res(200, { ok: false, rev: row.rev });
      Object.assign(row, { data: copy(b.p_data), rev: row.rev + 1, by: b.p_by }); return res(200, { ok: true, rev: row.rev }); }
    const hs = Array.isArray(b.p_hashes) ? b.p_hashes : [];
    if (fn === 'lt_media_have') return res(200, hs.filter(x => S.media.has(id + ':' + x)));
    if (fn === 'lt_media_get') return res(200, hs.filter(x => S.media.has(id + ':' + x)).map(x => ({ hash: x, data: S.media.get(id + ':' + x) })));
    if (fn === 'lt_media_put') { S.media.set(id + ':' + b.p_hash, b.p_data); return res(200, { ok: true }); }
    if (fn === 'lt_bin_have') return res(200, { folder: id, have: (b.p_names || []).filter(n => S.objects.has('lt-media/' + id + '/' + n)) });
    return res(404, { code: 'PGRST202', message: 'Could not find the function' });
  };
  return S;
}
// One PC's relay, in memory: what the console's /bin calls reach. push/pull talk to the
// shared fake cloud the way mediabin.js talks to Storage (parts, the code header).
function fakeRelay(S) {
  const R = { files: new Map(), zips: [], log: [] };
  const res = (status, body) => Promise.resolve({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)) });
  const folderFor = (h) => S.codes.get(h && h['x-lt-code']);
  R.fetch = async (u, opt) => {
    opt = opt || {}; const url = new URL(u), p = url.pathname, m = opt.method || 'GET';
    R.log.push(m + ' ' + p);
    await sleep(1);
    if (R.shut) return new Promise(() => {});
    if (p === '/bin' && m === 'GET') return res(200, { ok: true, dir: '/fake/media-bin', part: PART, files: [...R.files].map(([name, b]) => ({ name, bytes: b.length })) });
    if (p === '/bin/upload' && m === 'POST') {
      const buf = Buffer.from(await opt.body.arrayBuffer()), name = sha(buf) + '.' + url.searchParams.get('ext');
      R.files.set(name, buf); return res(200, { ok: true, name, bytes: buf.length });
    }
    if ((p === '/bin/push' || p === '/bin/pull') && m === 'POST') {
      const b = JSON.parse(opt.body), lib = folderFor(b.headers), key = b.url.replace(/^.*\/storage\/v1\/object\/(authenticated\/)?/, '');
      if (!lib || key.split('/')[1] !== lib) return res(502, { ok: false, error: 'new row violates row-level security policy' });
      if (p === '/bin/push') {
        const buf = R.files.get(b.name); if (!buf) return res(404, { ok: false, error: 'not in the media bin' });
        const n = buf.length > PART ? Math.ceil(buf.length / PART) : 0;
        if (!n) S.objects.set(key, buf); else for (let i = 0; i < n; i++) S.objects.set(key + '.p' + i, buf.slice(i * PART, (i + 1) * PART));
        return res(200, { ok: true, parts: n });
      }
      const n = b.bytes > PART ? Math.ceil(b.bytes / PART) : 0;
      const parts = n ? [...Array(n).keys()].map(i => S.objects.get(key + '.p' + i)) : [S.objects.get(key)];
      if (parts.some(x => !x)) return res(404, { ok: false, error: 'not in the cloud yet' });
      const buf = Buffer.concat(parts); if (sha(buf) + '.' + b.name.split('.').pop() !== b.name) return res(422, { ok: false, error: 'wrong content' });
      R.files.set(b.name, buf); return res(200, { ok: true, name: b.name, bytes: buf.length });
    }
    if (p === '/bin/zip' && m === 'POST') { const b = JSON.parse(opt.body); R.zips.push(b); return res(200, { id: 'z'.repeat(24), url: '/bin/zip/' + 'z'.repeat(24) + '/' + encodeURIComponent(b.name) + '.zip' }); }
    let mm;
    if ((mm = /^\/bin\/([0-9a-f]{64}\.[a-z0-9]{2,5})$/.exec(p)) && m === 'DELETE') { R.files.delete(mm[1]); return res(200, { ok: true }); }
    // the bundled packs come from a real relay (the files on disk), as in the app
    if (REAL_RELAY && (p === '/packs' || /^\/(overlays|looks)\//.test(p))) {
      const r = await fetch(REAL_RELAY + p + url.search); const b = Buffer.from(await r.arrayBuffer());
      return Promise.resolve({ ok: r.ok, status: r.status, json: () => Promise.resolve(JSON.parse(b.toString('utf8'))), text: () => Promise.resolve(b.toString('utf8')),
        blob: () => Promise.resolve(new Blob([b], { type: r.headers.get('content-type') || '' })) });
    }
    return res(200, {});
  };
  return R;
}
function memStorage(seed) {
  const mem = {}; for (const k in (seed || {})) mem[k] = String(seed[k]);
  return { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; },
           clear: () => {}, key: i => Object.keys(mem)[i] || null, get length() { return Object.keys(mem).length; }, _mem: mem };
}
function boot(S, name, seed, url) {
  const st = memStorage(seed), R = fakeRelay(S), log = { other: [], saved: [] };
  const dom = new JSDOM(html, {
    url: url || 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.ltToday = '12-20';      // (a pack for another season is at the bottom, under a heading)
      Object.defineProperty(w, 'localStorage', { configurable: true, get: () => st });
      w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0);
      w.confirm = () => true; w.alert = (m) => log.other.push('alert: ' + m); w.open = () => null;
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      // a <video> that "plays" (play on hover): it says so, as a browser does once a frame is up
      w.HTMLMediaElement.prototype.play = function () { this._playing = true; setTimeout(() => this.dispatchEvent(new w.Event('playing')), 3); return Promise.resolve(); };
      w.HTMLMediaElement.prototype.pause = function () { this._playing = false; };
      w.HTMLMediaElement.prototype.load = function () {};
      // what the browser does with pictures, enough for the bin's probe: a size, a thumbnail
      w.Image = class { set src(v) { this._s = v; setTimeout(() => { this.naturalWidth = 1920; this.naturalHeight = 1080; this.onload && this.onload(); }, 2); } get src() { return this._s; } };
      w.HTMLCanvasElement.prototype.getContext = function () { return { drawImage() {}, getImageData: (x, y, ww, hh) => ({ data: new Uint8ClampedArray(ww * hh * 4).fill(255) }) }; };
      w.HTMLCanvasElement.prototype.toBlob = function (cb, type) { setTimeout(() => cb(new w.Blob(['thumb-of-' + name + Math.random()], { type: 'image/webp' })), 1); };
      w.HTMLAnchorElement.prototype.click = function () { log.saved.push({ href: this.getAttribute('href'), download: this.getAttribute('download') }); };
      w.fetch = (u, o) => {
        const s = String(u);
        if (s.indexOf(URL0) === 0) { log.cloud = (log.cloud || 0) + 1; return S.fetch(s, o); }
        if (/^http:\/\/localhost:7777\//.test(s)) return R.fetch(s, o);
        log.other.push(s);
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}), text: () => Promise.resolve('{}') });
      };
      w.console.error = (...a) => errors.push(name + ': ' + a.join(' ')); w.onerror = (m) => errors.push(name + ': ' + String(m));
    }
  });
  return { dom, w: dom.window, st, R, log, name };
}
let REAL_RELAY = null;
async function partC() {
  const realSrv = relay.createServer(path.join(__dirname, '..', 'lt.html'), { mediaDir: fs.mkdtempSync(path.join(os.tmpdir(), 'lt-bin4-')) });
  REAL_RELAY = await listen(realSrv);
  const S = fakeCloud(), L = S.makeLibrary('Lower thirds');
  const seed = (dev) => ({ 'pplt.cloud.v1': JSON.stringify({ url: URL0, key: KEY, code: L.code, device: dev }) });
  const mac = boot(S, 'Mac', seed('Mac'));
  await sleep(300);
  const png = Buffer.concat([Buffer.from('PNG-logo-'), crypto.randomBytes(PART + 100)]);   // over one part
  const file = new mac.w.File([png], 'Church Logo.png', { type: 'image/png' });
  await mac.w.ltBin.importFiles([file], '');
  const mi = mac.w.ltBin.list().items;
  ok('import: the picture is in the Mac\'s bin, named, sized, with a thumbnail', mi.length === 1 && mi[0].name === 'Church Logo' && mi[0].file === sha(png) + '.png' &&
     mi[0].bytes === png.length && mi[0].w === 1920 && mi[0].h === 1080 && /\.webp$/.test(mi[0].thumb), JSON.stringify(mi));
  ok('import: a file dropped on nothing in particular is filed by what it is: a logo under Logos', ((mac.w.ltBin.list().folders.find(f => f.id === mi[0].folder)) || {}).name === 'Logos', JSON.stringify(mac.w.ltBin.list().folders));
  ok('import: the file and its thumbnail went to the Mac\'s relay', mac.R.files.has(mi[0].file) && mac.R.files.has(mi[0].thumb));
  await mac.w.ltCloud.syncNow(); await mac.w.ltBin.syncFiles();
  const row = S.lib.get(L.id);
  ok('cloud: the list is in the synced library', row.data && row.data.bin && row.data.bin.items.length === 1 && row.data.bin.items[0].file === mi[0].file);
  await waitFor(() => S.objects.has('lt-media/' + L.id + '/' + mi[0].thumb), 8000);      // (it had begun by itself: what was asked for comes after it)
  ok('cloud: the file is in Storage, in parts, under the library\'s folder', S.objects.has('lt-media/' + L.id + '/' + mi[0].file + '.p1') && S.objects.has('lt-media/' + L.id + '/' + mi[0].thumb), [...S.objects.keys()].slice(0, 5).join(' ') + ' ' + JSON.stringify(mac.w.ltBin.status()));

  const church = boot(S, 'Church', seed('Church'));
  await waitFor(() => church.w.ltBin.list().items.length === 1, 6000);
  await church.w.ltBin.syncFiles();
  const ci = church.w.ltBin.list().items;
  ok('second PC: the Mac\'s picture is in the Church bin', ci.length === 1 && ci[0].name === 'Church Logo');
  ok('second PC: ...and its file and thumbnail arrived, intact', church.R.files.has(ci[0].file) && church.R.files.get(ci[0].file).equals(png) && church.R.files.has(ci[0].thumb));
  ok('second PC: status says every file is here', /every file is on this computer and in the cloud/.test((require('./_settings').settings(church.w, 'media').querySelector('[data-set="binc"]') || {}).textContent || '')); require('./_settings').done(church.w);

  // favourite + folder on the Church PC through the window, back on the Mac
  church.w.ltBin.open();
  await sleep(30);
  const doc = church.w.document;
  doc.querySelector('.mb-star').click();
  ok('window: the star marks a favourite', church.w.ltBin.list().items[0].fav === true);
  await church.w.ltCloud.syncNow(); await mac.w.ltCloud.syncNow();
  ok('favourite made on the Church PC shows on the Mac', mac.w.ltBin.list().items[0].fav === true);
  // download all -> the relay is asked for the right zip
  const dlAll = [...doc.querySelectorAll('.mb-bar button')].find(b => /^Download all/.test(b.textContent));
  dlAll.click(); await waitFor(() => church.R.zips.length === 1, 2000); await sleep(20);
  ok('window: "Download all" zips the view, under the item names', church.R.zips[0] && church.R.zips[0].name === 'All your media' &&
     church.R.zips[0].entries[0].name === 'Logos/Church Logo.png' && church.R.zips[0].entries[0].file === ci[0].file);
  ok('window: ...and saves the zip from the relay', church.log.saved.some(s => /\/bin\/zip\/z{24}\/All%20your%20media\.zip$/.test(s.href)));
  const dl = [...doc.querySelectorAll('.mb-acts button')].find(b => b.textContent === 'Download'); dl.click(); await sleep(30);
  ok('window: "Download" saves the original under its name', church.log.saved.some(s => s.href === 'http://localhost:7777/bin/' + ci[0].file + '?dl=Church%20Logo.png' && s.download === 'Church Logo.png'));
  doc.querySelector('.mb-win .btn:not(.primary)') && [...doc.querySelectorAll('.mb-head button')].find(b => b.textContent === 'Close').click();

  // the inspector's picker puts a /bin/ address in the look
  const addMedia = [...mac.w.document.querySelectorAll('.addmenu button')].find(b => /Image \/ Media/.test(b.textContent));
  addMedia.click(); await sleep(20);
  const choose = [...mac.w.document.querySelectorAll('#panels button')].find(b => /Choose from the Media bin/.test(b.textContent));
  ok('inspector: "Choose from the Media bin" is offered', !!choose);
  choose.click(); await sleep(30);
  mac.w.document.querySelector('.mb-card').click(); await sleep(30);
  const pv = () => { try { return JSON.parse(mac.st.getItem('pplt.preview.v2')); } catch (e) { return null; } };
  await waitFor(() => pv() && JSON.stringify(pv()).indexOf('/bin/') >= 0, 2000);
  const bound = mac.w.ltBin.list().items[0].file;
  ok('inspector: picking a card puts /bin/<file> in the element', JSON.stringify(pv()).indexOf('"mediaSrc":"/bin/' + bound + '"') >= 0 && !mac.w.document.querySelector('.mb-win'));
  ok('inspector: it says where it came from', /From the Media bin: \u201cChurch Logo\u201d/.test(mac.w.document.getElementById('panels').textContent));
  // "Use" with a non-media layer selected adds a full-frame layer
  const rows = [...mac.w.document.querySelectorAll('[data-el] .nm')];
  const nonMedia = rows.find(n => !/\bmedia$/.test((n.querySelector('.ty') || {}).textContent || ''));
  nonMedia.click(); await sleep(20);
  mac.w.ltBin.open(); await sleep(20);
  const n0 = pv().elements.length;
  [...mac.w.document.querySelectorAll('.mb-acts button')].find(b => b.textContent === 'Use').click();
  await waitFor(() => pv().elements.length === n0 + 1, 2000);
  const last = pv().elements[0];      // (not see-through and as large as the screen: behind the rest)
  ok('use: a 1920x1080 picture becomes a new full-frame layer in Preview, at the back', pv().elements.length === n0 + 1 && last.type === 'media' &&
     last.layout.x === 0 && last.layout.w === 1920 && last.layout.h === 1080 && last.box.mediaSrc === '/bin/' + bound && last.box.mediaFit === 'contain', JSON.stringify(last && last.layout));

  // delete on the Church PC: gone on the Mac; the Mac keeps the file because a look uses it
  church.w.ltBin.open(); await sleep(20);
  const more = [...church.w.document.querySelectorAll('.mb-acts button')].find(b => b.title === 'More'); more.click(); await sleep(10);
  [...church.w.document.querySelectorAll('.mb-menu button')].find(b => b.textContent === 'Delete').click(); await sleep(40);
  ok('delete: gone from the Church bin; the file waits, so it can be undone', church.w.ltBin.list().items.length === 0 && church.R.files.has(ci[0].file));
  const undo = () => church.w.document.querySelector('.mb-foot .mb-un button');
  ok('delete: the foot of the window says so, with Undo beside it', !!undo() && undo().textContent === 'Undo' && /deleted/.test(church.w.document.querySelector('.mb-foot .mb-un').textContent));
  undo().click(); await sleep(20);
  ok('delete, undone: the item is back, under its own name and with its file', church.w.ltBin.list().items.length === 1 && church.w.ltBin.list().items[0].name === ci[0].name && church.R.files.has(ci[0].file));
  await church.w.ltBin.tidy();
  ok('...and nothing is taken from the disk afterwards', church.R.files.has(ci[0].file));
  [...church.w.document.querySelectorAll('.mb-acts button')].find(b => b.title === 'More').click(); await sleep(10);
  [...church.w.document.querySelectorAll('.mb-menu button')].find(b => b.textContent === 'Delete').click(); await sleep(40);
  await church.w.ltBin.tidy();
  ok('delete, left alone: gone from the bin, and the file from its disk', church.w.ltBin.list().items.length === 0 && !church.R.files.has(ci[0].file));
  await church.w.ltCloud.syncNow(); await mac.w.ltCloud.syncNow();
  ok('delete: gone from the Mac\'s bin too', mac.w.ltBin.list().items.length === 0);
  ok('delete: the Mac keeps the file a look in Preview still uses', mac.R.files.has(bound));

  // a 1.9 PC writes the library without a "bin": the Mac's bin survives, and is put back
  const fresh = new mac.w.File([Buffer.from('second picture')], 'Slide.png', { type: 'image/png' });
  await mac.w.ltBin.importFiles([fresh], ''); await mac.w.ltCloud.syncNow();
  const r1 = S.lib.get(L.id); const d19 = JSON.parse(JSON.stringify(r1.data)); delete d19.bin;
  Object.assign(r1, { data: d19, rev: r1.rev + 1, by: 'Old PC' });
  await mac.w.ltCloud.syncNow();
  ok('1.9 wrote the library: the Mac\'s bin is untouched', mac.w.ltBin.list().items.length === 1 && mac.w.ltBin.list().items[0].name === 'Slide');
  ok('...and the Mac puts the bin back in the cloud', S.lib.get(L.id).data.bin && S.lib.get(L.id).data.bin.items.length === 1);

  // the Christmas pack in the bin: every picture and video, with its thumbnail from the app
  mac.w.ltBin.open({ view: 'pack:christmas' });
  await waitFor(() => mac.w.document.querySelectorAll('.mb-card').length >= 5 && mac.w.document.querySelector('.mb-win .pcat'), 6000);
  const mjson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'overlays', 'christmas', 'media.json'), 'utf8'));
  const thumbsNow = () => [...mac.w.document.querySelectorAll('.mb-card img')].map(i => i.getAttribute('src') || '').filter(x => /\/overlays\/christmas\/thumbs\/[a-z0-9-]+\.jpg$/.test(x));
  const srcs = [...mac.w.document.querySelectorAll('.mb-card img')].map(i => i.getAttribute('src') || '');
  const packThumbs = thumbsNow();
  // the first Christmas set here; the Christmas Eve set ("set" in media.json) is a collection of its own
  const firstSet = mjson.items.filter(m => !m.set), eveSet = mjson.items.filter(m => m.set === 'Christmas Eve');
  // one card for a design, its colors as dots on it; the kinds, and what a plate is for, are choices above. Every file is behind one of them
  const inWin = (q) => [...mac.w.document.querySelectorAll('.mb-win ' + q)], pic = (c) => ((c.querySelector('img') || {}).src || c.dataset.k).split('/').pop(), all1 = new Set(), sum = () => { for (let i = 0, n = inWin('.mb-card').length; i < n; i++) { const at = () => inWin('.mb-card')[i], d = at().querySelectorAll('.cdots>*').length; all1.add(pic(at())); for (let k = 0; k < d; k++) { at().querySelectorAll('.cdots>*')[k].click(); all1.add(pic(at())); } } };
  const every = async () => { all1.clear(); const over = (sets, then) => sets.length ? sets[0].forEach(k => { const b = inWin('[data-opt="' + k + '"]')[0]; if (b) b.click(); over(sets.slice(1), then); }) : then();
    for (const k of inWin('.mb-seg button').map(b => b.textContent).filter(t => t !== 'Looks')) { inWin('.mb-seg button').find(b => b.textContent === k).click(); await sleep(5);
      for (const c of inWin('.pcat button').length ? inWin('.pcat button').map(b => b.dataset.cat) : [null]) { if (c !== null) { const b = inWin('.pcat [data-cat="' + c + '"]')[0]; if (!b) continue; b.click(); } await sleep(5);
        const by = {}; inWin('[data-opt]').forEach(b => { const o = b.dataset.opt; (by[o.split(':')[0]] = by[o.split(':')[0]] || []).push(o); }); over(Object.values(by), () => sum()); } } return all1.size; };
  const n1 = await every(), cards1 = inWin('.mb-card').length;
  ok('pack view: every picture and video of the first Christmas set is behind a card, each design once', n1 === firstSet.length && cards1 < 40, n1 + ' of ' + firstSet.length + ', ' + cards1 + ' cards');
  ok('pack view: each shows its thumbnail from /overlays/christmas/thumbs/', packThumbs.length >= 5 && packThumbs.length === srcs.length && packThumbs.every(t => firstSet.some(m => t === 'http://localhost:7777/overlays/christmas/' + m.thumb)), packThumbs.length + ' of ' + srcs.length + ' e.g. ' + srcs.slice(0, 2).join(' '));
  ok('pack view: ...and none of the Christmas Eve set', eveSet.length > 40 && eveSet.every(m => packThumbs.indexOf('http://localhost:7777/overlays/christmas/' + m.thumb) < 0));
  let nEve = 0; const findEve = () => [...mac.w.document.querySelectorAll('.mb-side .mb-nav')].find(b => b.querySelector('.t') && b.querySelector('.t').textContent === 'Christmas Eve');
  await waitFor(findEve, 4000);
  const eveNav = findEve();
  ok('pack view: Christmas Eve is its own entry under its pack', !!eveNav && eveNav.querySelector('.t').textContent === 'Christmas Eve');
  eveNav.click();
  await waitFor(() => mac.w.document.querySelector('.mb-path').textContent === 'Christmas Eve' && thumbsNow().length, 4000);
  ok('pack view: Christmas Eve shows exactly its own pictures and videos', thumbsNow().every(t => eveSet.some(m => t === 'http://localhost:7777/overlays/christmas/' + m.thumb)) && (nEve = await every()) === eveSet.length, nEve + ' of ' + eveSet.length);
  ok('pack view: ...titled Christmas Eve, with no looks of its own', mac.w.document.querySelector('.mb-path').textContent === 'Christmas Eve' &&
     ![...mac.w.document.querySelectorAll('.mb-badge')].some(b => /^look$/i.test(b.textContent)), mac.w.document.querySelector('.mb-path').textContent);
  mac.w.ltBin.open({ view: 'pack:christmas' });
  await waitFor(() => mac.w.document.querySelectorAll('.mb-card').length >= 5 && mac.w.document.querySelector('.mb-win .pcat'), 6000);

  // play on hover: a pack video plays from the cloud over its still while the pointer is on it
  const D = mac.w.document, PE = (n, t) => n.dispatchEvent(new mac.w.PointerEvent(t, { pointerType: 'mouse' }));
  // the grid is drawn again by itself when files arrive: begin once it has been left alone for a while
  { const q = D.querySelector('.mb-win input[type="text"],.mb-win input[type="search"]'); q.value = 'frame'; q.dispatchEvent(new mac.w.Event('input', { bubbles: true })); await sleep(50); const b = [...D.querySelectorAll('.mb-seg button')].find(b => /^All/.test(b.textContent)); if (b) b.click(); await waitFor(() => D.querySelector('.mb-card[data-k$="-video"]'), 5000); }
  const film = (c) => /-video$/.test(c.dataset.k); let drawnAt = Date.now(); const seen = new mac.w.MutationObserver((l) => { if (l.some(m => [...m.removedNodes].some(x => x.querySelector && (x.classList.contains('mb-card') || x.querySelector('.mb-card'))))) drawnAt = Date.now(); }); seen.observe(D.body, { childList: true, subtree: true });
  await waitFor(() => Date.now() - drawnAt > 1500, 12000);
  let vCard = [...D.querySelectorAll('.mb-card')].find(film);
  const pCard = [...D.querySelectorAll('.mb-card')].find(c => /^pk:/.test(c.dataset.k) && !film(c));
  const vItem = mjson.items.find(m => 'pk:' + m.id === vCard.dataset.k && m.kind === 'video');
  ok('hover: a video card has no player until the pointer comes', !!vItem && !vCard.querySelector('video'));
  PE(vCard, 'pointerenter'); await sleep(60);
  ok('hover: ...nor in the first moment (a pointer passing over starts nothing)', !vCard.querySelector('video'));
  await waitFor(() => vCard.querySelector('.mb-thumb.hv-on'), 2000);
  // a slow computer may draw the list again just then: the pointer is over the new card
  for (let i = 0; i < 4 && !vCard.querySelector('video.hv-vid'); i++) { vCard = [...D.querySelectorAll('.mb-card')].find(c => c.dataset.k === 'pk:' + vItem.id) || vCard; PE(vCard, 'pointerenter'); await waitFor(() => vCard.querySelector('.mb-thumb.hv-on'), 3000); }
  const hv = vCard.querySelector('video.hv-vid');
  ok('hover: a pack video plays its file from the cloud (the first part of one kept in parts), muted and looping', !!hv && hv.getAttribute('src') === URL0 + '/storage/v1/object/public/lt-packs/christmas/' + vItem.sha256 + '.' + vItem.ext + (vItem.bytes > PART ? '.p0' : '') &&
     hv.muted && hv.loop && hv._playing, hv && hv.getAttribute('src'));
  ok('hover: ...over its still, with the bar along the bottom', vCard.querySelector('.mb-thumb').classList.contains('hv-on') && !!vCard.querySelector('.hv-bar'));
  PE(pCard, 'pointerenter'); PE(vCard, 'pointerleave'); await sleep(250);
  ok('hover: leaving puts the still back and lets the file go; a picture plays nothing', !D.querySelector('video.hv-vid') && !vCard.querySelector('.hv-on,.hv-bar') && !hv._playing && !hv.getAttribute('src'));
  let vCard2; for (let i = 0; i < 4; i++) {       // tiles that were drawn again while the pointer moved: with the new ones
    const [a, b] = [...D.querySelectorAll('.mb-card')].filter(film); vCard2 = b;
    PE(a, 'pointerenter'); await waitFor(() => !a.isConnected || a.querySelector('video.hv-vid'), 3000); PE(b, 'pointerenter'); await waitFor(() => !b.isConnected || b.querySelector('video.hv-vid'), 3000); await sleep(100);
    if (a.isConnected && b.isConnected) break; }
  seen.disconnect();
  ok('hover: one clip at a time', D.querySelectorAll('video.hv-vid').length === 1 && !!vCard2.querySelector('video.hv-vid'), D.querySelectorAll('video.hv-vid').length);
  [...mac.w.document.querySelectorAll('.mb-head button')].find(b => b.textContent === 'Close').click();
  ok('hover: closing the bin stops it', !D.querySelector('video.hv-vid'));
  realSrv.close();

  // the output page never reaches the cloud or the bin's management routes
  const out = boot(S, 'Output', {}, 'http://localhost:7777/output');
  await sleep(200);
  ok('output page: no cloud calls, no /bin management', !out.R.log.some(l => /\/bin/.test(l)) && !out.log.cloud, JSON.stringify(out.R.log) + ' cloud=' + out.log.cloud);
  // nothing more is answered, and what is under way gets to stop first: a window closed in the middle of a sync has no page left to draw on
  [mac, church, out].forEach(x => { x.R.shut = true; }); await sleep(400);
  [mac, church, out].forEach(x => x.w.close());
}


/* ================================================================ D. the Christmas pack's media list */
// overlays/christmas/media.json (written by tools/render-christmas-media.js) is what the bin
// lists under Ready-made packs -> Christmas; the files are in the lt-packs bucket, named by hash.
async function partD() {
  const PACKDIR = path.join(__dirname, '..', 'overlays', 'christmas');
  const mj = JSON.parse(fs.readFileSync(path.join(PACKDIR, 'media.json'), 'utf8'));
  const { TYPES } = require('../mediabin.js');
  const want = [];
  require('../tools/render-christmas-media.js').items().forEach(it => { if (it.still) want.push(it.id); if (it.video) want.push(it.id + '-video'); });
  ok('pack media: format, version, pack', mj.format === 'lt-pack-media' && mj.version === 1 && mj.pack === 'christmas');
  ok('pack media: exactly what the render tool makes, in its order', mj.items.map(m => m.id).join() === want.join(),
     'missing ' + want.filter(id => !mj.items.some(m => m.id === id)).join(' ') + ' / extra ' + mj.items.filter(m => want.indexOf(m.id) < 0).map(m => m.id).join(' '));
  const bad = mj.items.filter(m => !(/^[0-9a-f]{64}$/.test(m.sha256) && TYPES[m.ext] && TYPES[m.ext] === m.mime && m.bytes > 0 &&
    m.kind === (/^image\//.test(m.mime) ? 'image' : 'video') && m.item === m.id.replace(/-video$/, '') && m.file === 'christmas-' + m.item + '.' + m.ext &&
    typeof m.name === 'string' && m.name && typeof m.group === 'string' && m.group));
  ok('pack media: every entry well-formed (hash, type, size, kind, name)', bad.length === 0, bad.map(m => m.id).join(' '));
  ok('pack media: no file twice', new Set(mj.items.map(m => m.sha256)).size === mj.items.length);
  const sizeBad = mj.items.filter(m => /^medallion-/.test(m.id) ? !(m.w === 1024 && m.h === 1024) : !(m.w === 1920 && m.h === 1080));
  ok('pack media: 1920x1080 (the medallion 1024 square)', sizeBad.length === 0, sizeBad.map(m => m.id).join(' '));
  const alphaBad = mj.items.filter(m => !!m.alpha !== (/^(frame|plate|snowfall|medallion)-?/.test(m.id) || /-clear(-|$)/.test(m.id)));
  ok('pack media: frames, plates, snow, medallion and see-through slates are transparent; slates are not', alphaBad.length === 0, alphaBad.map(m => m.id).join(' '));
  // countdown-<theme> is the welcome slate's 5 minutes; countdown5- / countdown3- are Christmas Eve's.
  const cdMin = (id) => { const c = /^countdown(\d*)-/.exec(id); return c ? +(c[1] || 5) : 0; };
  const vidBad = mj.items.filter(m => m.kind === 'video' && !(m.dur > 0 && (cdMin(m.id) ? m.dur >= cdMin(m.id) * 60 && !m.loop : true)));
  ok('pack media: videos have a length; the countdowns run their minutes and do not loop', vidBad.length === 0, vidBad.map(m => m.id).join(' '));
  ok('pack media: Christmas Eve has 5- and 3-minute countdowns, pre- and post-service loops and the candle lighting',
     ['countdown5-evergreen-video', 'countdown3-candlelight-refined-video', 'preservice-evergreen-video', 'preservice2-candlelight', 'postservice3-evergreen-refined',
      'postservice-candlelight-video', 'candle-candlelight', 'candle-candlelight-clear-video'].every(id => mj.items.some(m => m.id === id)));
  // ...as a set of its own, apart from the first Christmas set, with groups of its own inside
  const eve = mj.items.filter(m => m.set);
  const eveId = (id) => /^(countdown[53]|preservice|postservice|candle)/.test(id);
  ok('pack media: the Christmas Eve items carry set "Christmas Eve"; nothing else has a set', eve.length === 52 && eve.every(m => m.set === 'Christmas Eve' && eveId(m.item)) &&
     mj.items.filter(m => !m.set).every(m => !eveId(m.item)), eve.length);
  ok('pack media: ...grouped as Countdowns, Pre-service, Post-service and Candle lighting',
     [...new Set(eve.map(m => m.group))].sort().join() === 'Candle lighting,Countdowns,Post-service,Pre-service', [...new Set(eve.map(m => m.group))].join());
  const gen = require('../tools/render-christmas-media.js').items();
  ok('pack media: the render tool gives the same sets and groups', gen.every(it => mj.items.filter(m => m.item === it.id).every(m => (m.set || '') === (it.set || '') && m.group === it.group)));
  const thBad = mj.items.filter(m => { try { const b = fs.readFileSync(path.join(PACKDIR, m.thumb)); return !(/^thumbs\/[a-z0-9-]+\.jpg$/.test(m.thumb) && b[0] === 0xff && b[1] === 0xd8 && b.length < 80000); } catch (e) { return true; } });
  ok('pack media: every entry has a small JPEG thumbnail in the app', thBad.length === 0, thBad.map(m => m.id).join(' '));
  // overlays/christmas/** is "text eol=lf" in .gitattributes; a picture under that rule gets its
  // CR LF bytes rewritten on commit (it happened to three of these). Pictures must be binary.
  let attr = null; try { attr = require('child_process').execFileSync('git', ['check-attr', 'text', '--', 'overlays/christmas/' + mj.items[0].thumb, 'overlays/christmas/thumbs/x.png'], { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch (e) { attr = null; }
  ok('pack media: git keeps the thumbnails binary (no line-ending rewrite)', attr === null || attr.trim().split('\n').every(l => /: text: unset$/.test(l)), attr);
  const stray = fs.readdirSync(path.join(PACKDIR, 'thumbs')).filter(f => !mj.items.some(m => m.thumb === 'thumbs/' + f));
  ok('pack media: no stray thumbnails', stray.length === 0, stray.join(' '));
  const server = relay.createServer(path.join(__dirname, '..', 'lt.html'), { mediaDir: fs.mkdtempSync(path.join(os.tmpdir(), 'lt-bin3-')) });
  const base = await listen(server);
  let r = await req(base, '/overlays/christmas/media.json');
  ok('relay: serves media.json as JSON', r.status === 200 && /application\/json/.test(r.headers.get('content-type')) && r.json && r.json.items.length === mj.items.length);
  r = await req(base, '/overlays/christmas/' + mj.items[0].thumb);
  ok('relay: serves the thumbnails', r.status === 200 && r.headers.get('content-type') === 'image/jpeg');
  r = await req(base, '/packs');
  ok('relay: /packs says the Christmas pack has media', r.json.packs.some(p => p.id === 'christmas' && p.media === true));
  server.close();
}

/* ---------- a file somebody has stopped waiting for ---------- */
async function partGone() {
  const { pourFile } = require('../mediabin.js'), { PassThrough } = require('stream'); let threw = '';
  const gone = new PassThrough(); gone.destroy(); await new Promise(r => setTimeout(r, 10)); try { pourFile(__filename, undefined, gone); } catch (e) { threw = e.code || e.message; }
  const over = new PassThrough(); over.end(); try { pourFile(__filename, { start: 0, end: 9 }, over); } catch (e) { threw = threw || e.code || e.message; }
  ok('a request that was closed before its file was looked up is left alone', !threw, threw);
  const here = new PassThrough(), got = []; here.on('data', d => got.push(d)); const done = new Promise(r => here.on('end', r)); pourFile(__filename, { start: 0, end: 9 }, here); await done; ok('...and one that is there gets the part it asked for', Buffer.concat(got).length === 10);
}

(async () => {
  try { await partGone(); } catch (e) { ok('the closed request part ran', false, e.stack); }
  try { await partA(); } catch (e) { ok('part A ran', false, e.stack); }
  try { partB(); } catch (e) { ok('part B ran', false, e.stack); }
  try { await partC(); } catch (e) { ok('part C ran', false, e.stack); }
  try { await partD(); } catch (e) { ok('part D ran', false, e.stack); }
  const bad = errors.filter(e => !/Not implemented/.test(e));
  ok('no page errors', bad.length === 0, bad.slice(0, 5).join(' | '));
  console.log('\nMEDIA-BIN RESULT  pass=' + pass + '  fail=' + fail + '  ERRORS=' + (bad.length ? bad.length : 'NONE'));
  process.exit(fail ? 1 : 0);
})();
