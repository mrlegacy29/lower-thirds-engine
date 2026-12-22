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
     GET    /bin/pp                      can this PC make ProPresenter files? {available, why}
     POST   /bin/pp    {name}            turn <hash>.webm into a HAP Alpha .mov; answers
                                         {state: waiting|working|ready|failed, pct, url};
                                         post again to follow it (it runs once)
     GET    /bin/pp/<hash>-hap1.mov[?dl=name]   the result
     GET    /bin/web                     can this PC make a playable copy? {available, why}
     POST   /bin/web   {name}            a copy of a video that browsers and OBS can play
                                         (ProRes, HAP or HEVC .mov -> H.264 MP4, or VP9 WebM
                                         when it has transparency), added to the bin; answers
                                         {state, pct, name, bytes, alpha}; post again to follow

   pull/push are how the bin follows Cloud sync between PCs: the console says
   where, the relay streams it, so a big video never has to pass through page
   memory or a browser CORS check. Files over PART bytes travel as numbered
   parts (<url>.p0, .p1, ...) because a storage bucket caps one object's size.
   Every file that arrives is hashed and kept only if the hash matches its name.

   "Download for ProPresenter": ProPresenter 7 keeps a video's transparency only for
   HAP Alpha or ProRes 4444 (.mov), and the bin's transparent videos are WebM. /bin/pp
   converts one on this PC with ffmpeg (the desktop app ships it: tools/fetch-ffmpeg.js),
   one at a time, into <dir>/propresenter/. A HAP Alpha file is ~300 MB per 30 s, so
   only the last PP_KEEP results are kept; a newer one pushes the oldest out.

   "Make a copy that plays": the other way round. OBS's browser source (Chromium) can't
   decode ProRes, HAP or (on most PCs) HEVC, which is what church motion loops usually are,
   so such a layer shows nothing. /bin/web converts one into H.264 MP4, or VP9 WebM with
   its alpha when it is see-through, files the result in the bin like an upload (by its
   hash), and remembers which copy came from which file (web-copies.json).
   ========================================================================== */
"use strict";
const fs     = require("fs");
const path   = require("path");
const os     = require("os");
const crypto = require("crypto");
const http   = require("http");
const { spawn } = require("child_process");
const https  = require("https");
const zlib   = require("zlib");
const url    = require("url");
const { pipeline } = require("stream");

const NAME = /^([0-9a-f]{64})\.([a-z0-9]{2,5})$/;
const TYPES = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp",
  avif: "image/avif", svg: "image/svg+xml", mp4: "video/mp4", m4v: "video/x-m4v",
  webm: "video/webm", mov: "video/quicktime",
  // the sounds Shows plays: kept and synced the same way, listed on its Audio tab
  mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", wav: "audio/wav", ogg: "audio/ogg", flac: "audio/flac",
};
// One stored object in the cloud, at most (a bucket caps object size). LT_BIN_PART is for
// the tests; the console reads the value from GET /bin, so the two always agree.
const PART = Math.max(1024, parseInt(process.env.LT_BIN_PART || "", 10) || 32 * 1024 * 1024);
const BIN_MAX = Math.max(1e6, parseInt(process.env.LT_BIN_MAX || "", 10) || 4 * 1024 * 1024 * 1024);
const ZIP_MAX = 0xFFFFFFFF - 1024 * 1024;           // no ZIP64: one zip stays under 4 GB
const ZIP_TTL = 15 * 60 * 1000;
const PASS_HEADERS = ["apikey", "authorization", "x-lt-code"];
const PP_KEEP = 4;                // converted files kept for ProPresenter
const PP_TAG = "hap1";            // part of each result's name: change it when the conversion changes
const PP_IDLE = 120 * 1000;       // ffmpeg silent this long = stuck
const WEB_TAG = "web2";           // in web-copies.json: change it when the conversion changes
// pixel formats that carry transparency (ProRes 4444, HAP Alpha, PNG/QuickTime Animation...)
const ALPHA_PIX = /\b(yuva\w*|rgba\w*|bgra|argb|abgr|gbrap\w*|ya8|ya16\w*|pal8)\b/;

// The ffmpeg that converts for ProPresenter: the desktop app passes the one it ships;
// LT_FFMPEG names another; a source checkout uses vendor/ffmpeg/<win|mac>/ once
// tools/fetch-ffmpeg.js has put it there. None (or given === false): the bin works, and
// the conversion says why it can't.
function findFfmpeg(given) {
  if (given === false) return null;
  if (given) return given;
  if (process.env.LT_FFMPEG) return process.env.LT_FFMPEG;
  const plat = process.platform === "win32" ? "win" : process.platform === "darwin" ? "mac" : "";
  if (plat) {
    const f = path.join(__dirname, "vendor", "ffmpeg", plat, plat === "win" ? "ffmpeg.exe" : "ffmpeg");
    try { if (fs.statSync(f).isFile()) return f; } catch (e) {}
  }
  return null;
}
// Run a program to the end: {code, out, err}. Never through a shell.
function runTool(bin, args, onOut) {
  return new Promise((resolve, reject) => {
    let child;
    try { child = spawn(bin, args, { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }); }
    catch (e) { return reject(e); }
    let out = "", err = "";
    child.stdout.on("data", (c) => { out += c; if (out.length > 1e6) out = out.slice(-5e5); if (onOut) onOut(String(c), child); });
    child.stderr.on("data", (c) => { err += c; if (err.length > 2e5) err = err.slice(-1e5); });
    child.on("error", reject);
    child.on("close", (code, sig) => resolve({ code, sig, out, err }));
    if (onOut) onOut("", child);
  });
}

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
// An error answered while the request body is still arriving (too large, disk full): keep
// reading and dropping the rest for a while instead of closing at once. Closing a socket
// that still has unread data sends a reset, and a reset can throw away the answer before
// the client has read it (on Windows it does), so the console said "network error"
// instead of why. Bounded, so a huge upload is not read to its end.
const LINGER_BYTES = 256 * 1024 * 1024, LINGER_MS = 15000;
function linger(req) {
  if (!req || req.complete || req.destroyed || req._ltLinger) return;
  req._ltLinger = true;
  let left = LINGER_BYTES;
  const stop = () => { clearTimeout(t); try { req.destroy(); } catch (e) {} };
  const t = setTimeout(stop, LINGER_MS); if (t.unref) t.unref();
  req.on("data", (c) => { left -= c.length; if (left <= 0) stop(); });
  req.on("end", () => clearTimeout(t));
  req.on("close", () => clearTimeout(t));
  req.resume();
}
function readJson(req, max) {
  return new Promise((resolve, reject) => {
    const chunks = []; let len = 0;
    // Over the limit: stop keeping it, but let the rest drain. req.destroy() here reset the
    // connection, so the console saw "network error" instead of the 413 that says why.
    let over = false;
    req.on("data", (c) => { if (over) return; len += c.length; if (len > max) { over = true; chunks.length = 0; reject(Object.assign(new Error("request too large"), { status: 413 })); return; } chunks.push(c); });
    req.on("end", () => { if (over) return; try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); } catch (e) { reject(Object.assign(new Error("bad json"), { status: 400 })); } });
    req.on("error", reject);
  });
}

function createMediaBin(opts) {
  opts = opts || {};
  const dir = path.resolve(opts.dir || defaultDir());
  const packRoot = opts.packRoot || null;
  const ffmpeg = findFfmpeg(opts.ffmpeg);
  const ppDir = path.join(dir, "propresenter");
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
        if (err && err.code === "ENOSPC") err = Object.assign(new Error("the disk is full - free some space and try again"), { status: 507 });
        // An upload from the console: let the rest of it drain so the answer reaches the
        // console (a destroyed request is just a connection reset; the route lingers, then
        // closes). A stream of ours (a cloud pull): stop it.
        if ((err && err.status === 413) || src instanceof http.IncomingMessage) { try { src.resume && src.resume(); } catch (e) {} }
        else { try { src.destroy && src.destroy(); } catch (e) {} }
        ws.destroy(); fs.promises.unlink(tmp).catch(() => {});
        reject(err);
      };
      src.on("data", (c) => {
        if (failed) return;
        bytes += c.length;
        if (bytes > (max || BIN_MAX)) return fail(Object.assign(new Error("file too large for the media bin"), { status: 413 }));
        sha.update(c); crc = zlib.crc32(c, crc);
        if (!ws.write(c)) { src.pause && src.pause(); ws.once("drain", () => src.resume && src.resume()); }
      });
      src.on("error", (e) => fail(e));
      src.on("aborted", () => fail(new Error("upload interrupted")));
      src.on("end", () => {
        if (failed) return;
        ws.end(async (werr) => {
          if (failed) return;
          // A write that failed (a full disk) still calls this, sometimes before 'error'.
          // Filing that half-written temp file under the content's hash made it permanent:
          // served as immutable, "already have it" to every later upload and pull, and
          // pushed to the cloud as is.
          if (werr) return fail(werr);
          if (ws.bytesWritten !== bytes) return fail(Object.assign(new Error("the file could not be written in full - is the disk full?"), { status: 507 }));
          // Windows: let go of the temp file before it is renamed or removed, so it is gone
          // by the time the answer goes out
          if (!ws.closed) await new Promise((r) => { ws.once("close", r); ws.once("error", r); });
          try {
            if (!bytes) throw Object.assign(new Error("empty file"), { status: 400 });
            const name = sha.digest("hex") + "." + ext;
            if (expectName && name !== expectName) throw Object.assign(new Error("the file that arrived is not " + expectName), { status: 422 });
            const fp = fileOf(name);
            // same content already here - unless what is here is a short copy left by an
            // older version on a full disk: then this good one replaces it
            let have = -1; try { have = (await fs.promises.stat(fp)).size; } catch (e) {}
            if (have === bytes) await fs.promises.unlink(tmp);
            else await fs.promises.rename(tmp, fp);
            await fs.promises.writeFile(fp + ".crc", (crc >>> 0).toString(16).padStart(8, "0")).catch(() => {});
            resolve({ name, bytes });
          } catch (e) { failed = true; await fs.promises.unlink(tmp).catch(() => {}); reject(e); }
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
    // content-addressed: the bytes behind a name never change
    sendFile(fileOf(name), name, m[2], type, "private, max-age=31536000, immutable", req, res, query);
  }
  function sendFile(fp, name, ext, type, cache, req, res, query) {
    fs.stat(fp, (err, st) => {
      if (err || !st.isFile()) return sendJson(res, 404, { error: "not in the media bin", name });
      const headers = {
        "Content-Type": type, "X-Content-Type-Options": "nosniff", "Accept-Ranges": "bytes",
        "Cache-Control": cache,
      };
      if (type === "image/svg+xml") headers["Content-Security-Policy"] = "default-src 'none'; style-src 'unsafe-inline'";
      if (query && typeof query.dl === "string") {
        let dl = safeName(query.dl, name);
        if (!new RegExp("\\." + ext + "$", "i").test(dl)) dl += "." + ext;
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
        // pipeline, not pipe: a cancelled request (a seek, a video swapped by a Take, a
        // stopped download) otherwise leaves the file open for the life of the app
        return pipeline(fs.createReadStream(fp, { start, end }), res, () => {});
      }
      headers["Content-Length"] = st.size;
      res.writeHead(200, headers);
      if (req.method === "HEAD") return res.end();
      pipeline(fs.createReadStream(fp), res, () => {});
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
    // A cancelled download never drains: every wait below also ends when the response closes,
    // or the loop sat forever holding its file open.
    let gone = false;
    res.on("close", () => { gone = true; });
    const isGone = () => gone || res.destroyed;
    const write = (buf) => new Promise((resolve, reject) => {
      if (isGone()) return reject(new Error("download cancelled"));
      if (res.write(buf)) return resolve();
      const done = () => { res.off("drain", done); res.off("close", done); isGone() ? reject(new Error("download cancelled")) : resolve(); };
      res.on("drain", done); res.on("close", done);
    });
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
            if (isGone()) return reject(new Error("download cancelled"));
            const rs = fs.createReadStream(fileOf(en.file));
            const onClose = () => { rs.destroy(); reject(new Error("download cancelled")); };
            res.once("close", onClose);
            rs.on("data", (chunk) => { if (!res.write(chunk)) { rs.pause(); res.once("drain", () => rs.resume()); } });
            rs.on("end", () => { res.off("close", onClose); resolve(); });
            rs.on("error", (e) => { res.off("close", onClose); reject(e); });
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
      if (body && typeof body.pipe === "function") {
        // a request that fails mid-upload must close the file it was reading
        rq.on("error", () => { try { body.destroy && body.destroy(); } catch (e) {} });
        body.pipe(rq);
      }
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
    let storeErr = null;
    done.catch((e) => { storeErr = e; });          // seen at once, never an unhandled rejection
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
          // the store gave up (a full disk): stop downloading and say why
          const storeFailed = () => { r.destroy(); reject(storeErr || new Error("could not save the file")); };
          done.catch(storeFailed);
          r.on("data", (c) => { if (storeErr) return storeFailed(); if (!pipe.write(c)) { r.pause(); pipe.once("drain", () => r.resume()); } });
          r.on("end", resolve); r.on("error", reject); r.on("aborted", () => reject(new Error("download interrupted")));
        });
        if (storeErr) throw storeErr;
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

  /* ----- for ProPresenter -------------------------------------------------- */
  const ppJobs = new Map();          // source name -> job
  let ppQueue = Promise.resolve();   // one conversion at a time: each one uses every core
  let ppChild = null, ppCheckP = null, ppSeq = 0, closed = false;

  // Does this PC have an ffmpeg that can do it? (asked once; asked again after a failure)
  function ppCheck() {
    if (!ppCheckP) ppCheckP = (async () => {
      if (!ffmpeg) return { available: false, why: "Converting for ProPresenter needs ffmpeg, which comes with the Lower Thirds Engine desktop app (Windows or Mac)." };
      try {
        const enc = await runTool(ffmpeg, ["-hide_banner", "-encoders"]);
        const dec = await runTool(ffmpeg, ["-hide_banner", "-decoders"]);
        if (!/^\s*V\S*\s+hap\s/m.test(enc.out)) return { available: false, why: "This PC's ffmpeg has no HAP encoder." };
        if (!/^\s*V\S*\s+libvpx-vp9\s/m.test(dec.out)) return { available: false, why: "This PC's ffmpeg can't read transparent WebM (it has no libvpx)." };
        return { available: true };
      } catch (e) { return { available: false, why: "ffmpeg didn't start: " + ((e && e.message) || e) }; }
    })().then((r) => { if (!r.available) ppCheckP = null; return r; });
    return ppCheckP;
  }
  const ppOutName = (src) => NAME.exec(src)[1] + "-" + PP_TAG + ".mov";
  function ppStatus(job) {
    const o = { ok: true, state: job.state, pct: Math.round(job.pct || 0) };
    // waiting: how many conversions are ahead of it (0 = it starts next)
    if (job.state === "waiting") o.ahead = [...ppJobs.values()].filter(j => j !== job && j.seq < job.seq && (j.state === "working" || j.state === "waiting")).length;
    if (job.state === "ready") { o.url = "/bin/pp/" + job.out; o.bytes = job.bytes; o.pct = 100; }
    if (job.state === "failed") o.error = job.error;
    return o;
  }
  // What's in the file: its codec (vp9 needs libvpx-vp9 to keep the alpha), alpha, length.
  async function ppProbe(src) {
    const r = await runTool(ffmpeg, ["-hide_banner", "-nostdin", "-i", src]);   // no output: exits 1, describes the input
    const t = r.err;
    const v = /Stream #\d+:\d+[^\n]*?: Video: (\w+)/.exec(t);
    if (!v) throw new Error("ffmpeg found no video in it");
    const d = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(t);
    return { codec: v[1], alpha: /alpha_mode\s*:\s*1/.test(t), dur: d ? (+d[1]) * 3600 + (+d[2]) * 60 + (+d[3]) : 0 };
  }
  async function ppRun(job) {
    if (closed) { job.state = "failed"; job.error = "the app is closing"; return; }
    job.state = "working"; job.pct = 0;
    const src = fileOf(job.src), out = path.join(ppDir, job.out);
    const tmp = path.join(ppDir, ".tmp-" + crypto.randomBytes(8).toString("hex") + ".mov");
    try {
      await fs.promises.mkdir(ppDir, { recursive: true });
      const info = await ppProbe(src);
      job.alpha = info.alpha;
      const args = ["-hide_banner", "-nostdin", "-y", "-loglevel", "error", "-nostats", "-progress", "pipe:1"];
      // ffmpeg's own VP9/VP8 decoders drop the alpha; libvpx keeps it
      if (info.codec === "vp9") args.push("-c:v", "libvpx-vp9"); else if (info.codec === "vp8") args.push("-c:v", "libvpx");
      args.push("-i", src, "-map", "0:v:0", "-map", "0:a:0?",
        // HAP works in 4x4 blocks: pad to a multiple of 4 with clear pixels (1920x1080 needs none)
        "-vf", "pad=ceil(iw/4)*4:ceil(ih/4)*4:0:0:color=black@0,format=rgba",
        "-c:v", "hap", "-format", info.alpha ? "hap_alpha" : "hap", "-compressor", "snappy",
        "-c:a", "pcm_s16le", "-f", "mov", tmp);
      let idle = null;
      const kick = (child) => { clearTimeout(idle); idle = setTimeout(() => { job.stuck = true; try { child.kill(); } catch (e) {} }, PP_IDLE); };
      const r = await runTool(ffmpeg, args, (chunk, child) => {
        ppChild = child; kick(child);
        // -progress writes key=value lines; out_time_us is how far it has got (microseconds)
        const t = [...chunk.matchAll(/out_time_(?:us|ms)=(\d+)/g)].pop();
        if (t && info.dur > 0) job.pct = Math.max(job.pct, Math.min(99, (Number(t[1]) / 1e6) / info.dur * 100));
      });
      clearTimeout(idle); ppChild = null;
      if (r.code !== 0) {
        const why = job.stuck ? "ffmpeg stopped responding" : closed ? "the app is closing"
          : (r.err.trim().split(/\r?\n/).filter(Boolean).slice(-2).join(" ") || ("ffmpeg ended with code " + r.code));
        throw new Error(why.slice(0, 400));
      }
      const st = await fs.promises.stat(tmp);
      if (!st.size) throw new Error("ffmpeg wrote an empty file");
      await fs.promises.rename(tmp, out);
      Object.assign(job, { state: "ready", pct: 100, bytes: st.size });
      ppPrune(job.out);
    } catch (e) {
      ppChild = null;
      fs.promises.unlink(tmp).catch(() => {});
      Object.assign(job, { state: "failed", error: String((e && e.message) || e) });
    }
  }
  // Keep the newest PP_KEEP results (and always `keep`, the one just made).
  async function ppPrune(keep) {
    try {
      const all = [];
      for (const n of await fs.promises.readdir(ppDir)) {
        const fp = path.join(ppDir, n);
        if (/^\.tmp-/.test(n) && !ppChild) { fs.promises.unlink(fp).catch(() => {}); continue; }
        if (!/\.mov$/.test(n) || n === keep) continue;
        try { all.push({ n, t: (await fs.promises.stat(fp)).mtimeMs }); } catch (e) {}
      }
      all.sort((a, b) => b.t - a.t);
      for (const f of all.slice(Math.max(0, PP_KEEP - 1))) {
        await fs.promises.unlink(path.join(ppDir, f.n)).catch(() => {});   // in use on Windows: next time
        for (const [k, j] of ppJobs) if (j.out === f.n) ppJobs.delete(k);
      }
    } catch (e) {}
  }
  async function ppStart(body) {
    const name = String(body && body.name || "");
    const m = NAME.exec(name);
    if (!m || !TYPES[m[2]]) throw Object.assign(new Error("bad file name"), { status: 400 });
    if (m[2] !== "webm") throw Object.assign(new Error("only WebM videos need converting: ProPresenter plays " + m[2].toUpperCase() + " as it is"), { status: 400 });
    const cap = await ppCheck();
    if (!cap.available) throw Object.assign(new Error(cap.why), { status: 503, unavailable: true });
    const out = ppOutName(name), outFile = path.join(ppDir, out);
    let job = ppJobs.get(name);
    if (job && (job.state === "waiting" || job.state === "working")) return ppStatus(job);
    if (fs.existsSync(outFile)) {
      const now = new Date(); fs.promises.utimes(outFile, now, now).catch(() => {});   // used again: newest
      job = { src: name, out, state: "ready", bytes: fs.statSync(outFile).size };
      ppJobs.set(name, job);
      return ppStatus(job);
    }
    if (job && job.state === "failed") { ppJobs.delete(name); return ppStatus(job); }   // say so once; the next ask tries again
    if (!fs.existsSync(fileOf(name))) throw Object.assign(new Error("not in the media bin"), { status: 404 });
    job = { src: name, out, state: "waiting", pct: 0, seq: ++ppSeq };
    ppJobs.set(name, job);
    ppQueue = ppQueue.then(() => ppRun(job), () => ppRun(job));
    return ppStatus(job);
  }
  /* ----- a copy that plays in OBS ------------------------------------------ */
  const webJobs = new Map();         // source name -> job
  const webMap = () => path.join(dir, "web-copies.json");
  let webCheckP = null;
  async function webKnown() {
    try { const j = JSON.parse(await fs.promises.readFile(webMap(), "utf8")); return (j && typeof j === "object") ? j : {}; }
    catch (e) { return {}; }
  }
  async function webRemember(src, rec) {
    const j = await webKnown(); j[src] = rec;
    const tmp = webMap() + ".tmp-" + crypto.randomBytes(4).toString("hex");
    await fs.promises.writeFile(tmp, JSON.stringify(j));
    await fs.promises.rename(tmp, webMap());
  }
  function webCheck() {
    if (!webCheckP) webCheckP = (async () => {
      if (!ffmpeg) return { available: false, why: "Making a copy that plays needs ffmpeg, which comes with the Lower Thirds Engine desktop app (Windows or Mac)." };
      try {
        const enc = await runTool(ffmpeg, ["-hide_banner", "-encoders"]);
        const vp9 = /^\s*V\S*\s+libvpx-vp9\s/m.test(enc.out), x264 = /^\s*V\S*\s+libx264\s/m.test(enc.out);
        if (!vp9) return { available: false, why: "This PC's ffmpeg can't write WebM (it has no libvpx)." };
        return { available: true, h264: x264 };
      } catch (e) { return { available: false, why: "ffmpeg didn't start: " + ((e && e.message) || e) }; }
    })().then((r) => { if (!r.available) webCheckP = null; return r; });
    return webCheckP;
  }
  function webStatus(job) {
    const o = { ok: true, state: job.state, pct: Math.round(job.pct || 0) };
    if (job.state === "waiting") o.ahead = [...webJobs.values(), ...ppJobs.values()].filter(j => j !== job && j.seq < job.seq && (j.state === "working" || j.state === "waiting")).length;
    if (job.state === "ready") Object.assign(o, { pct: 100, name: job.name, bytes: job.bytes, alpha: !!job.alpha, w: job.w || 0, h: job.h || 0, dur: job.dur || 0 });
    if (job.state === "failed") o.error = job.error;
    return o;
  }
  async function webRun(job) {
    if (closed) { job.state = "failed"; job.error = "the app is closing"; return; }
    job.state = "working"; job.pct = 0;
    const src = fileOf(job.src);
    let tmp = null;
    try {
      const cap = await webCheck();
      const r0 = await runTool(ffmpeg, ["-hide_banner", "-nostdin", "-i", src]);
      const line = (/Stream #\d+:\d+[^\n]*?: Video: [^\n]*/.exec(r0.err) || [""])[0];
      const codec = (/Video: (\w+)/.exec(line) || [])[1];
      if (!codec) throw new Error("ffmpeg found no video in it");
      const d = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(r0.err);
      const dur = d ? (+d[1]) * 3600 + (+d[2]) * 60 + (+d[3]) : 0;
      const alpha = ALPHA_PIX.test(line) || /alpha_mode\s*:\s*1/.test(r0.err);
      // its size, which a browser can't read from a file it can't decode (the console sizes the layer from it)
      const wh = /, (\d{2,5})x(\d{2,5})[ ,\[]/.exec(line);
      const w = wh ? (+wh[1]) & ~1 : 0, h = wh ? (+wh[2]) & ~1 : 0;
      const webm = alpha || !cap.h264;
      tmp = fileOf(".tmp-" + crypto.randomBytes(8).toString("hex") + (webm ? ".webm" : ".mp4"));
      await ensureDir();
      const args = ["-hide_banner", "-nostdin", "-y", "-loglevel", "error", "-nostats", "-progress", "pipe:1"];
      if (codec === "vp9") args.push("-c:v", "libvpx-vp9"); else if (codec === "vp8") args.push("-c:v", "libvpx");
      args.push("-i", src, "-map", "0:v:0", "-an", "-sn", "-dn",
        // even width and height (both encoders need it), and a pixel format a browser decodes
        "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2," + (alpha ? "format=yuva420p" : "format=yuv420p"));
      // VP9's realtime mode: about three times quicker than "good" (a 30 s 1080p loop in well
      // under a minute on four cores), and crf 24 keeps the quality where "good" at 30 had it
      if (webm) args.push("-c:v", "libvpx-vp9", "-pix_fmt", alpha ? "yuva420p" : "yuv420p", "-b:v", "0", "-crf", "24",
        "-deadline", "realtime", "-cpu-used", "6", "-row-mt", "1", "-tile-columns", "2", "-auto-alt-ref", "0", "-f", "webm", tmp);
      else args.push("-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
        "-movflags", "+faststart", "-f", "mp4", tmp);
      let idle = null;
      const kick = (child) => { clearTimeout(idle); idle = setTimeout(() => { job.stuck = true; try { child.kill(); } catch (e) {} }, PP_IDLE); };
      const r = await runTool(ffmpeg, args, (chunk, child) => {
        ppChild = child; kick(child);
        const t = [...chunk.matchAll(/out_time_(?:us|ms)=(\d+)/g)].pop();
        if (t && dur > 0) job.pct = Math.max(job.pct, Math.min(99, (Number(t[1]) / 1e6) / dur * 100));
      });
      clearTimeout(idle); ppChild = null;
      if (r.code !== 0) {
        const why = job.stuck ? "ffmpeg stopped responding" : closed ? "the app is closing"
          : (r.err.trim().split(/\r?\n/).filter(Boolean).slice(-2).join(" ") || ("ffmpeg ended with code " + r.code));
        throw new Error(why.slice(0, 400));
      }
      const got = await intake(fs.createReadStream(tmp), webm ? "webm" : "mp4", null);
      await fs.promises.unlink(tmp).catch(() => {}); tmp = null;
      await webRemember(job.src, { name: got.name, bytes: got.bytes, alpha, w, h, dur, tag: WEB_TAG }).catch(() => {});
      Object.assign(job, { state: "ready", pct: 100, name: got.name, bytes: got.bytes, alpha, w, h, dur });
    } catch (e) {
      ppChild = null;
      if (tmp) fs.promises.unlink(tmp).catch(() => {});
      Object.assign(job, { state: "failed", error: String((e && e.message) || e) });
    }
  }
  async function webStart(body) {
    const name = String(body && body.name || "");
    const m = NAME.exec(name);
    if (!m || !TYPES[m[2]] || !/^video\//.test(TYPES[m[2]])) throw Object.assign(new Error("not a video in the media bin"), { status: 400 });
    let job = webJobs.get(name);
    if (job && (job.state === "waiting" || job.state === "working")) return webStatus(job);
    // made before (this run or an earlier one) and still in the bin: that copy
    const known = (await webKnown())[name];
    if (known && known.tag === WEB_TAG && NAME.test(known.name) && fs.existsSync(fileOf(known.name))) {
      job = { src: name, state: "ready", name: known.name, bytes: known.bytes, alpha: !!known.alpha, w: known.w || 0, h: known.h || 0, dur: known.dur || 0 };
      webJobs.set(name, job);
      return webStatus(job);
    }
    if (job && job.state === "failed") { webJobs.delete(name); return webStatus(job); }   // say so once; the next ask tries again
    const cap = await webCheck();
    if (!cap.available) throw Object.assign(new Error(cap.why), { status: 503, unavailable: true });
    if (!fs.existsSync(fileOf(name))) throw Object.assign(new Error("not in the media bin"), { status: 404 });
    job = { src: name, state: "waiting", pct: 0, seq: ++ppSeq };
    webJobs.set(name, job);
    ppQueue = ppQueue.then(() => webRun(job), () => webRun(job));
    return webStatus(job);
  }

  function close() {
    closed = true;
    if (ppChild) { try { ppChild.kill(); } catch (e) {} }
  }

  /* ----- routing --------------------------------------------------------------
     gate: {cors(res,req), deny(res,why), read(req) -> bool, write(req) -> bool}
     read = proxyAllowed (no cross-site browser loads); write = the same, for anything
     that changes the store or reaches the network. */
  function handle(req, res, u, gate) {
    const p = u.pathname;
    if (p !== "/bin" && p.indexOf("/bin/") !== 0) return false;
    const fail = (e) => { gate.cors(res, req);
      sendJson(res, (e && e.status) || 500, { ok: false, error: String((e && e.message) || e) });
      linger(req); };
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
      if (!TYPES[ext]) { req.resume(); fail(Object.assign(new Error("not a picture, video or sound the bin keeps"), { status: 415 })); return true; }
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
    if (p === "/bin/pp" && method === "GET") {
      if (!gate.read(req)) { gate.deny(res, "cross-origin use of the media bin"); return true; }
      ppCheck().then((c) => ok(Object.assign({ ok: true }, c)), fail);
      return true;
    }
    if (p === "/bin/pp" && method === "POST") {
      if (!gate.write(req)) { gate.deny(res, "cross-origin use of the media bin"); return true; }
      readJson(req, 4e3).then(ppStart).then(ok, fail);
      return true;
    }
    if (p === "/bin/web" && method === "GET") {
      if (!gate.read(req)) { gate.deny(res, "cross-origin use of the media bin"); return true; }
      webCheck().then((c) => ok(Object.assign({ ok: true }, c)), fail);
      return true;
    }
    if (p === "/bin/web" && method === "POST") {
      if (!gate.write(req)) { gate.deny(res, "cross-origin use of the media bin"); return true; }
      readJson(req, 4e3).then(webStart).then(ok, fail);
      return true;
    }
    if ((m = /^\/bin\/pp\/([0-9a-f]{64}-[a-z0-9]{2,8}\.mov)$/.exec(p)) && (method === "GET" || method === "HEAD")) {
      if (!gate.read(req)) { gate.deny(res, "cross-origin use of the media bin"); return true; }
      gate.cors(res, req);
      sendFile(path.join(ppDir, m[1]), m[1], "mov", TYPES.mov, "private, no-cache", req, res, u.query);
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
                     fs.promises.unlink(fileOf(m[1]) + ".crc").catch(() => {}),
                     // and what was made from it for ProPresenter
                     /\.webm$/.test(m[1]) ? fs.promises.unlink(path.join(ppDir, ppOutName(m[1]))).catch(() => {}) : null])
          .then(() => ok({ ok: true }), fail);
        return true;
      }
    }
    res.writeHead(404); res.end("not found");
    return true;
  }

  return { handle, dir, list, intake, pull, push, makeZip, ppStart, ppCheck, webStart, webCheck, close, PART, ffmpeg };
}

module.exports = { createMediaBin, defaultDir, partsFor, safeName, findFfmpeg, PART, TYPES, PP_KEEP };
