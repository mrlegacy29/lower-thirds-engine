/* ============================================================================
   Lower Thirds Engine — Media bin store (served by relay.js under /bin)
   ----------------------------------------------------------------------------
   The console's Media bin keeps its files HERE, on this PC, not inside looks:
   one file per distinct content, named by its SHA-256 (<hash>.<ext>), in
     - the desktop app:  <userData>/media-bin   (main.js passes it)
     - standalone:       LT_MEDIA_DIR, else ~/.lower-thirds-engine/media-bin
   A look that uses a bin file points at /bin/<hash>.<ext> (about 80 bytes),
   so a 300 MB loop never goes near a config, localStorage or a Take.

   Routes (all answered by handle(); anything else falls through):
     GET    /bin                         list: [{name, bytes}]
     POST   /bin/upload?ext=png          body = the file; hashed while it streams
     GET    /bin/<hash>.<ext>[?dl=name]  the file (Range for video); dl= saves it
     DELETE /bin/<hash>.<ext>
     POST   /bin/zip   {name, entries}   -> {id, url}; then
     GET    /bin/zip/<id>/<name>.zip     streams one .zip (stored, not deflated:
                                         PNG/MP4/WebM are compressed already)
     POST   /bin/pull  {url, headers, name}  download into the store (cloud -> PC)
     POST   /bin/push  {url, headers, name}  upload from the store (PC -> cloud)

   pull/push are how the bin follows Cloud sync between PCs: the console says
   where, the relay streams it, so a big video never has to pass through page
   memory or a browser CORS check. Files over PART bytes travel as numbered
   parts (<url>.p0, .p1, ...) because a storage bucket caps one object's size.
   Every file that arrives is hashed and kept only if the hash matches its name.
   ========================================================================== */
"use strict";
const fs     = require("fs");
const path   = require("path");
const os     = require("os");
const crypto = require("crypto");
const http   = require("http");
const https  = require("https");
const zlib   = require("zlib");
const url    = require("url");

const NAME = /^([0-9a-f]{64})\.([a-z0-9]{2,5})$/;
const TYPES = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp",
  avif: "image/avif", svg: "image/svg+xml", mp4: "video/mp4", m4v: "video/x-m4v",
  webm: "video/webm", mov: "video/quicktime",
};
// One stored object in the cloud, at most (a bucket caps object size). LT_BIN_PART is for
// the tests; the console reads the value from GET /bin, so the two always agree.
const PART = Math.max(1024, parseInt(process.env.LT_BIN_PART || "", 10) || 32 * 1024 * 1024);
const BIN_MAX = Math.max(1e6, parseInt(process.env.LT_BIN_MAX || "", 10) || 4 * 1024 * 1024 * 1024);
const ZIP_MAX = 0xFFFFFFFF - 1024 * 1024;           // no ZIP64: one zip stays under 4 GB
const ZIP_TTL = 15 * 60 * 1000;
const PASS_HEADERS = ["apikey", "authorization", "x-lt-code"];

function defaultDir() {
  if (process.env.LT_MEDIA_DIR) return process.env.LT_MEDIA_DIR;
  return path.join(os.homedir(), ".lower-thirds-engine", "media-bin");
}
function partsFor(bytes) { return bytes > PART ? Math.ceil(bytes / PART) : 0; }

// A file name a person will see in Finder / Explorer: no path characters, no control
// characters, not empty, not a Windows device name, at most 120 characters.
function safeName(s, fallback) {
  let n = String(s == null ? "" : s).replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, "_").replace(/\s+/g, " ").trim();
  n = n.replace(/^\.+/, "").slice(0, 120).trim();
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(n)) n = "_" + n;
  return n || fallback || "file";
}
function sendJson(res, code, obj) {
  res.writeHead(code, { "Content-Type": "application/json", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" });
  res.end(JSON.stringify(obj));
}
function readJson(req, max) {
  return new Promise((resolve, reject) => {
    const chunks = []; let len = 0;
    req.on("data", (c) => { len += c.length; if (len > max) { reject(Object.assign(new Error("request too large"), { status: 413 })); req.destroy(); return; } chunks.push(c); });
    req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); } catch (e) { reject(Object.assign(new Error("bad json"), { status: 400 })); } });
    req.on("error", reject);
  });
}

function createMediaBin(opts) {
  opts = opts || {};
  const dir = path.resolve(opts.dir || defaultDir());
  const packRoot = opts.packRoot || null;
  const zips = new Map();
  let ready = null;

  function ensureDir() {
    if (!ready) ready = fs.promises.mkdir(dir, { recursive: true }).then(() => {
      // tmp files left by a crash mid-upload
      return fs.promises.readdir(dir).then((names) => Promise.all(names.filter(n => /^\.tmp-/.test(n))
        .map(n => fs.promises.unlink(path.join(dir, n)).catch(() => {}))));
    }).catch((e) => { ready = null; throw e; });
    return ready;
  }
  const fileOf = (name) => path.join(dir, name);

  // CRC-32 of each stored file, kept next to it (<name>.crc), so a zip can write its
  // headers before the data and never has to read a big video twice.
  async function crcOf(name) {
    try { const t = (await fs.promises.readFile(fileOf(name) + ".crc", "utf8")).trim(); if (/^[0-9a-f]{8}$/.test(t)) return parseInt(t, 16); } catch (e) {}
    let crc = 0;
    await new Promise((resolve, reject) => {
      const rs = fs.createReadStream(fileOf(name));
      rs.on("data", (c) => { crc = zlib.crc32(c, crc); });
      rs.on("end", resolve); rs.on("error", reject);
    });
    fs.promises.writeFile(fileOf(name) + ".crc", (crc >>> 0).toString(16).padStart(8, "0")).catch(() => {});
    return crc >>> 0;
  }

  // Stream `src` (a readable) into the store. expectName: keep it only if the content
  // really is that file. Returns {name, bytes}.
  function intake(src, ext, expectName, max) {
    return ensureDir().then(() => new Promise((resolve, reject) => {
      const tmp = fileOf(".tmp-" + crypto.randomBytes(8).toString("hex"));
      const ws = fs.createWriteStream(tmp);
      const sha = crypto.createHash("sha256");
      let crc = 0, bytes = 0, failed = false;
      const fail = (err) => {
        if (failed) return; failed = true;
        try { src.destroy && src.destroy(); } catch (e) {}
        ws.destroy(); fs.promises.unlink(tmp).catch(() => {});
        reject(err);
      };
      src.on("data", (c) => {
        bytes += c.length;
        if (bytes > (max || BIN_MAX)) return fail(Object.assign(new Error("file too large for the media bin"), { status: 413 }));
        sha.update(c); crc = zlib.crc32(c, crc);
        if (!ws.write(c)) { src.pause && src.pause(); ws.once("drain", () => src.resume && src.resume()); }
      });
      src.on("error", (e) => fail(e));
      src.on("aborted", () => fail(new Error("upload interrupted")));
      src.on("end", () => {
        if (failed) return;
        ws.end(async () => {
          if (failed) return;
          try {
            if (!bytes) throw Object.assign(new Error("empty file"), { status: 400 });
            const name = sha.digest("hex") + "." + ext;
            if (expectName && name !== expectName) throw Object.assign(new Error("the file that arrived is not " + expectName), { status: 422 });
            const fp = fileOf(name);
            if (fs.existsSync(fp)) await fs.promises.unlink(tmp);
            else await fs.promises.rename(tmp, fp);
            await fs.promises.writeFile(fp + ".crc", (crc >>> 0).toString(16).padStart(8, "0")).catch(() => {});
            resolve({ name, bytes });
          } catch (e) { fs.promises.unlink(tmp).catch(() => {}); failed = true; reject(e); }
        });
      });
      ws.on("error", (e) => fail(e));
    }));
  }

  async function list() {
    await ensureDir();
    const out = [];
    for (const n of await fs.promises.readdir(dir)) {
      if (!NAME.test(n) || !TYPES[NAME.exec(n)[2]]) continue;
      try { const st = await fs.promises.stat(fileOf(n)); if (st.isFile()) out.push({ name: n, bytes: st.size }); } catch (e) {}
    }
    return out;
  }

  function serveFile(name, req, res, query) {
    const m = NAME.exec(name); const type = m && TYPES[m[2]];
    if (!type) { res.writeHead(404); return res.end("not found"); }
    fs.stat(fileOf(name), (err, st) => {
      if (err || !st.isFile()) return sendJson(res, 404, { error: "not in the media bin", name });
      const headers = {
        "Content-Type": type, "X-Content-Type-Options": "nosniff", "Accept-Ranges": "bytes",
        // content-addressed: the bytes behind a name never change
        "Cache-Control": "private, max-age=31536000, immutable",
      };
      if (type === "image/svg+xml") headers["Content-Security-Policy"] = "default-src 'none'; style-src 'unsafe-inline'";
      if (query && typeof query.dl === "string") {
        let dl = safeName(query.dl, name);
        if (!/\.[a-z0-9]{2,5}$/i.test(dl)) dl += "." + m[2];
        const ascii = dl.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "_");
        headers["Content-Disposition"] = "attachment; filename=\"" + ascii + "\"; filename*=UTF-8''" + encodeURIComponent(dl);
      }
      const r = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ""));
      if (r && (r[1] !== "" || r[2] !== "")) {
        const start = r[1] === "" ? Math.max(0, st.size - parseInt(r[2], 10)) : parseInt(r[1], 10);
        const end = (r[1] !== "" && r[2] !== "") ? Math.min(parseInt(r[2], 10), st.size - 1) : st.size - 1;
        if (isNaN(start) || isNaN(end) || start > end || start >= st.size) { res.writeHead(416, { "Content-Range": "bytes */" + st.size }); return res.end(); }
        headers["Content-Range"] = "bytes " + start + "-" + end + "/" + st.size;
        headers["Content-Length"] = end - start + 1;
        res.writeHead(206, headers);
        if (req.method === "HEAD") return res.end();
        const rs = fs.createReadStream(fileOf(name), { start, end });
        rs.on("error", () => { try { res.destroy(); } catch (e) {} });
        return rs.pipe(res);
      }
      headers["Content-Length"] = st.size;
      res.writeHead(200, headers);
      if (req.method === "HEAD") return res.end();
      const rs = fs.createReadStream(fileOf(name));
      rs.on("error", () => { try { res.destroy(); } catch (e) {} });
      rs.pipe(res);
    });
  }

  /* ----- zip ---------------------------------------------------------------- */
  // entries: [{name:"Christmas/Stills/frame-santa.png", file:"<hash>.png"} |
  //           {name:"Christmas/Looks/frame-santa.json", look:"christmas/frame-santa.json"}]
  async function makeZip(body) {
    const raw = Array.isArray(body && body.entries) ? body.entries : [];
    if (!raw.length) throw Object.assign(new Error("nothing to zip"), { status: 400 });
    if (raw.length > 5000) throw Object.assign(new Error("too many files for one zip"), { status: 413 });
    const used = new Set(), entries = [];
    let total = 0;
    for (const e of raw) {
      if (!e || typeof e !== "object") continue;
      let src;
      if (typeof e.file === "string" && NAME.test(e.file) && TYPES[NAME.exec(e.file)[2]]) {
        let st; try { st = await fs.promises.stat(fileOf(e.file)); } catch (x) { throw Object.assign(new Error("not in the media bin yet: " + (e.name || e.file)), { status: 409 }); }
        src = { kind: "file", file: e.file, bytes: st.size, ext: NAME.exec(e.file)[2] };
      } else if (typeof e.look === "string" && packRoot) {
        const m = /^([a-z0-9][a-z0-9-]{0,40})\/([a-z0-9][a-z0-9._-]{0,80}\.json)$/i.exec(e.look);
        if (!m) continue;
        let buf; try { buf = await fs.promises.readFile(path.join(packRoot, "looks", m[1], m[2])); } catch (x) { continue; }
        src = { kind: "buf", buf, bytes: buf.length, ext: "json" };
      } else continue;
      // folders inside the zip: each segment made safe on its own
      const segs = String(e.name || "").split(/[\\/]/).filter(s => s && !/^\.+$/.test(s.trim())).map(s => safeName(s, "")).filter(Boolean);
      let leaf = segs.pop() || (src.file || "file");
      if (!new RegExp("\\." + src.ext + "$", "i").test(leaf)) leaf += "." + src.ext;
      let full = segs.concat(leaf).join("/"), k = 2;
      while (used.has(full.toLowerCase())) { full = segs.concat(leaf.replace(/(\.[^.]+)$/, " (" + (k++) + ")$1")).join("/"); }
      used.add(full.toLowerCase());
      src.path = full;
      total += src.bytes + 128 + Buffer.byteLength(full) * 2;
      if (total > ZIP_MAX) throw Object.assign(new Error("that is over 4 GB - download it in smaller groups"), { status: 413 });
      entries.push(src);
    }
    if (!entries.length) throw Object.assign(new Error("nothing to zip"), { status: 400 });
    for (const en of entries) en.crc = en.kind === "buf" ? zlib.crc32(en.buf) >>> 0 : await crcOf(en.file);
    const id = crypto.randomBytes(12).toString("hex");
    const name = safeName(body.name, "media").replace(/\.zip$/i, "") + ".zip";
    zips.set(id, { entries, name, t: Date.now() });
    for (const [k2, z] of zips) if (Date.now() - z.t > ZIP_TTL) zips.delete(k2);
    return { id, url: "/bin/zip/" + id + "/" + encodeURIComponent(name), files: entries.length, bytes: total };
  }
  function dosTime(d) {
    return { time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
             date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() };
  }
  function streamZip(job, res) {
    const now = dosTime(new Date());
    let offset = 0;
    const central = [];
    res.writeHead(200, {
      "Content-Type": "application/zip", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store",
      "Content-Disposition": "attachment; filename=\"" + job.name.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "_") + "\"; filename*=UTF-8''" + encodeURIComponent(job.name),
    });
    const write = (buf) => new Promise((resolve) => { if (res.write(buf)) resolve(); else res.once("drain", resolve); });
    (async () => {
      for (const en of job.entries) {
        const nameBuf = Buffer.from(en.path, "utf8");
        const h = Buffer.alloc(30);
        h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6);   // UTF-8 names
        h.writeUInt16LE(0, 8); h.writeUInt16LE(now.time, 10); h.writeUInt16LE(now.date, 12);
        h.writeUInt32LE(en.crc, 14); h.writeUInt32LE(en.bytes, 18); h.writeUInt32LE(en.bytes, 22);
        h.writeUInt16LE(nameBuf.length, 26); h.writeUInt16LE(0, 28);
        const c = Buffer.alloc(46);
        c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8);
        c.writeUInt16LE(0, 10); c.writeUInt16LE(now.time, 12); c.writeUInt16LE(now.date, 14);
        c.writeUInt32LE(en.crc, 16); c.writeUInt32LE(en.bytes, 20); c.writeUInt32LE(en.bytes, 24);
        c.writeUInt16LE(nameBuf.length, 28); c.writeUInt32LE(offset, 42);
        central.push(Buffer.concat([c, nameBuf]));
        await write(Buffer.concat([h, nameBuf]));
        offset += 30 + nameBuf.length;
        if (en.kind === "buf") { await write(en.buf); }
        else {
          await new Promise((resolve, reject) => {
            const rs = fs.createReadStream(fileOf(en.file));
            rs.on("data", (chunk) => { if (!res.write(chunk)) { rs.pause(); res.once("drain", () => rs.resume()); } });
            rs.on("end", resolve); rs.on("error", reject);
          });
        }
        offset += en.bytes;
      }
      const cd = Buffer.concat(central);
      const end = Buffer.alloc(22);
      end.writeUInt32LE(0x06054b50, 0);
      end.writeUInt16LE(central.length, 8); end.writeUInt16LE(central.length, 10);
      end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
      await write(cd); res.end(end);
    })().catch(() => { try { res.destroy(); } catch (e) {} });
  }

  /* ----- cloud transfer ------------------------------------------------------ */
  function target(u) {
    let t; try { t = new url.URL(String(u || "")); } catch (e) { return null; }
    if (t.protocol === "https:") return t;
    // plain http only to this machine (the tests' fake storage)
    if (t.protocol === "http:" && /^(127\.0\.0\.1|localhost|\[::1\])$/i.test(t.hostname)) return t;
    return null;
  }
  function passHeaders(h) {
    const out = { "User-Agent": "LowerThirdsEngine" };
    if (h && typeof h === "object") for (const k of PASS_HEADERS) {
      const v = h[k] != null ? h[k] : h[k.replace(/(^|-)([a-z])/g, (m, a, b) => a + b.toUpperCase())];
      if (typeof v === "string" && v.length < 4096 && !/[\r\n]/.test(v)) out[k] = v;
    }
    return out;
  }
  function request(t, method, headers, body) {
    return new Promise((resolve, reject) => {
      const mod = t.protocol === "https:" ? https : http;
      const rq = mod.request({ hostname: t.hostname, port: t.port || (t.protocol === "https:" ? 443 : 80),
        path: t.pathname + t.search, method, headers, timeout: 60000 }, (r) => resolve(r));
      rq.on("timeout", () => rq.destroy(new Error("the cloud stopped answering")));
      rq.on("error", reject);
      if (body && typeof body.pipe === "function") body.pipe(rq);
      else rq.end(body || undefined);
    });
  }
  async function errText(r) {
    const chunks = []; for await (const c of r) { chunks.push(c); if (chunks.length > 64) break; }
    const t = Buffer.concat(chunks).toString("utf8").slice(0, 400);
    let j = null; try { j = JSON.parse(t); } catch (e) {}
    return { text: (j && (j.message || j.error)) || t || ("HTTP " + r.statusCode), json: j };
  }
  // cloud -> this PC
  async function pull(body) {
    const name = String(body && body.name || "");
    const m = NAME.exec(name);
    if (!m || !TYPES[m[2]]) throw Object.assign(new Error("bad file name"), { status: 400 });
    const t = target(body.url);
    if (!t) throw Object.assign(new Error("bad source address"), { status: 400 });
    if (fs.existsSync(fileOf(name))) return { ok: true, name, had: true };
    const bytes = Number(body.bytes) || 0, n = partsFor(bytes);
    const headers = passHeaders(body.headers);
    const { PassThrough } = require("stream");
    const pipe = new PassThrough();
    const done = intake(pipe, m[2], name);
    try {
      for (let i = 0; i < Math.max(1, n); i++) {
        const tu = n ? target(t.href + ".p" + i) : t;
        const r = await request(tu, "GET", headers);
        if (r.statusCode !== 200) {
          const e = await errText(r);
          // Supabase Storage answers a missing object with 400 {"statusCode":"404",...}
          const missing = r.statusCode === 404 || (e.json && String(e.json.statusCode) === "404") || /not.?found/i.test(e.text);
          throw Object.assign(new Error(missing ? "not in the cloud yet" : e.text), { status: missing ? 404 : 502, missing });
        }
        await new Promise((resolve, reject) => {
          r.on("data", (c) => { if (!pipe.write(c)) { r.pause(); pipe.once("drain", () => r.resume()); } });
          r.on("end", resolve); r.on("error", reject); r.on("aborted", () => reject(new Error("download interrupted")));
        });
      }
      pipe.end();
    } catch (e) { pipe.destroy(e); done.catch(() => {}); throw e; }
    const got = await done;
    return { ok: true, name: got.name, bytes: got.bytes };
  }
  // this PC -> cloud
  async function push(body) {
    const name = String(body && body.name || "");
    const m = NAME.exec(name);
    if (!m || !TYPES[m[2]]) throw Object.assign(new Error("bad file name"), { status: 400 });
    const t = target(body.url);
    if (!t) throw Object.assign(new Error("bad destination address"), { status: 400 });
    let st; try { st = await fs.promises.stat(fileOf(name)); } catch (e) { throw Object.assign(new Error("not in the media bin"), { status: 404 }); }
    const n = partsFor(st.size);
    const base = passHeaders(body.headers);
    for (let i = 0; i < Math.max(1, n); i++) {
      const start = n ? i * PART : 0, end = n ? Math.min(st.size, start + PART) - 1 : st.size - 1;
      const tu = n ? target(t.href + ".p" + i) : t;
      const headers = Object.assign({}, base, {
        "Content-Type": n ? "application/octet-stream" : TYPES[m[2]],
        "Content-Length": String(end - start + 1), "x-upsert": "false", "cache-control": "max-age=31536000",
      });
      const r = await request(tu, "POST", headers, fs.createReadStream(fileOf(name), { start, end }));
      if (r.statusCode >= 200 && r.statusCode < 300) { r.resume(); continue; }
      const e = await errText(r);
      // content-addressed: "already there" is success
      if (r.statusCode === 409 || /duplicate|already exists/i.test(e.text) || (e.json && String(e.json.statusCode) === "409")) continue;
      throw Object.assign(new Error(e.text), { status: 502 });
    }
    return { ok: true, name, bytes: st.size, parts: n };
  }

  /* ----- routing --------------------------------------------------------------
     gate: {cors(res,req), deny(res,why), read(req) -> bool, write(req) -> bool}
     read = proxyAllowed (no cross-site browser loads); write = the same, for anything
     that changes the store or reaches the network. */
  function handle(req, res, u, gate) {
    const p = u.pathname;
    if (p !== "/bin" && p.indexOf("/bin/") !== 0) return false;
    const fail = (e) => { gate.cors(res, req); sendJson(res, (e && e.status) || 500, { ok: false, error: String((e && e.message) || e) }); };
    const ok = (obj) => { gate.cors(res, req); sendJson(res, 200, obj); };
    const method = req.method;
    let m;
    if (p === "/bin" && method === "GET") {
      if (!gate.read(req)) { gate.deny(res, "cross-origin use of the media bin"); return true; }
      list().then(files => ok({ ok: true, dir, part: PART, files }), fail);
      return true;
    }
    if (p === "/bin/upload" && method === "POST") {
      if (!gate.write(req)) { gate.deny(res, "cross-origin write to the media bin"); return true; }
      const ext = String(u.query.ext || "").toLowerCase().replace(/^jpeg$/, "jpg");
      if (!TYPES[ext]) { req.resume(); fail(Object.assign(new Error("not a picture or video the bin keeps"), { status: 415 })); return true; }
      intake(req, ext, null).then((r) => ok(Object.assign({ ok: true }, r)), (e) => { req.resume(); fail(e); });
      return true;
    }
    if (p === "/bin/zip" && method === "POST") {
      if (!gate.write(req)) { gate.deny(res, "cross-origin use of the media bin"); return true; }
      readJson(req, 4e6).then(makeZip).then(ok, fail);
      return true;
    }
    if ((m = /^\/bin\/zip\/([0-9a-f]{24})\/[^/]{1,400}$/.exec(p)) && method === "GET") {
      if (!gate.read(req)) { gate.deny(res, "cross-origin use of the media bin"); return true; }
      const job = zips.get(m[1]);
      if (!job) { fail(Object.assign(new Error("that download has expired - start it again"), { status: 404 })); return true; }
      streamZip(job, res);
      return true;
    }
    if ((p === "/bin/pull" || p === "/bin/push") && method === "POST") {
      if (!gate.write(req)) { gate.deny(res, "cross-origin use of the media bin"); return true; }
      readJson(req, 64e3).then(p === "/bin/pull" ? pull : push).then(ok, fail);
      return true;
    }
    if ((m = /^\/bin\/([0-9a-f]{64}\.[a-z0-9]{2,5})$/.exec(p))) {
      if (method === "GET" || method === "HEAD") {
        if (!gate.read(req)) { gate.deny(res, "cross-origin use of the media bin"); return true; }
        gate.cors(res, req); serveFile(m[1], req, res, u.query);
        return true;
      }
      if (method === "DELETE") {
        if (!gate.write(req)) { gate.deny(res, "cross-origin write to the media bin"); return true; }
        Promise.all([fs.promises.unlink(fileOf(m[1])).catch((e) => { if (e.code !== "ENOENT") throw e; }),
                     fs.promises.unlink(fileOf(m[1]) + ".crc").catch(() => {})])
          .then(() => ok({ ok: true }), fail);
        return true;
      }
    }
    res.writeHead(404); res.end("not found");
    return true;
  }

  return { handle, dir, list, intake, pull, push, makeZip, PART };
}

module.exports = { createMediaBin, defaultDir, partsFor, safeName, PART, TYPES };
