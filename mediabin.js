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
                       {name} alone: a file of a pack the app gets by itself (see "A pack's files")
     POST   /bin/push  {url, headers, name}  upload from the store (PC -> cloud)
     GET    /bin/pp                      can this PC make ProPresenter files? {available, why}
     POST   /bin/pp    {name}            turn <hash>.webm into a HAP Alpha .mov; answers
                                         {state: waiting|working|ready|failed, pct, url};
                                         post again to follow it (it runs once)
     GET    /bin/pp/<hash>-hap1.mov[?dl=name]   the result
     POST   /bin/small {names}           the console asks for smaller copies of see-through
                                         videos for its own monitors -> {ready, wait}
     GET    /bin/small/<hash>.webm       such a copy
     GET    /bin/web                     can this PC make a playable copy? {available, why}
     POST   /bin/web   {name}            a copy of a video that browsers and OBS can play
     POST   /bin/remake {name, lut, sh...} the film with other colors or another shape: a new
                                         file of the bin; GET ?id= says how far it is
                                         (ProRes, HAP or HEVC .mov -> H.264 MP4, or VP9 WebM
                                         when it has transparency), added to the bin; answers
                                         {state, pct, name, bytes, alpha}; post again to follow
     GET    /bin/dirs[?at=<folder>]      the folders of this PC, to choose one from
     GET    /bin/watch                   the folders being watched, and the files in them that
                                         are not in the bin yet
     POST   /bin/watch {add|remove|to|take|done}   watch one, stop, file it elsewhere; bring a
                                         file in (take), and say it is in the bin (done)
     GET    /bin/text?at=<path>          the words of a text file on this computer, for a layer
                                         that says them (/bin/dirs?texts=1 lists them)
     GET    /bin/streams                 the videos from the web, and how each is doing
     POST   /bin/streams {list|look|copy}   which there are ({id, url}); what is at an address
                                         {live, dur, w, h, sound}; keep a copy of one in the bin
     GET    /bin/stream/<id>?v=<key>     the video itself, as it comes in
     GET    /bin/stream/<id>/at?v=<key>  where that one should be by now, so that all are in step

   pull/push are how the bin follows Cloud sync between PCs: the console says
   where, the relay streams it, so a big video never has to pass through page
   memory or a browser CORS check. Files over PART bytes travel as numbered
   parts (<url>.p0, .p1, ...) because a storage bucket caps one object's size.
   Every file that arrives is hashed and kept only if the hash matches its name.

   A pack's files: the pictures and videos of a pack whose media.json says "from" (the everyday
   frames) lie with the app's releases on GitHub. One that a look or a screen asks for and that
   isn't here is fetched then, once, checked by its hash and kept: no setup, on every computer.
   Only names that a media.json shipped with the app lists, from that address and no other.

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

   "Small copies": a see-through video (VP8 or VP9 with alpha) is decoded by the processor, never
   by the graphics chip: at 1920x1080 a third of a core each time it is drawn, and the console
   draws it on Preview, on Program and in every small picture of a screen. So its monitors play
   a copy a quarter that size (<dir>/monitor/), made here once, one at a time and behind
   everything else the computer does. OBS, the screens and a recording always get the file itself.

   "Watch a folder": pictures and videos saved into a folder of this PC come into the bin by
   themselves. The console asks every few seconds; a file counts once it has stopped growing.
   What has come in is remembered by its size and time (watch.json), so one deleted from the
   bin stays deleted, and one saved again under the same name comes in again, in place of the
   old one. Only the folder itself, not the ones inside it; nothing in it is ever changed.

   "A video from the web": a live stream or a video by its address (HLS, RTMP, RTSP, SRT, a
   plain MP4...). OBS and the browsers can't open most of those, so ffmpeg reads the address
   once and passes it on as fragmented MP4, to as many screens as show it: each starts at the
   last whole picture with its clock at zero. H.264 goes through as it is, anything else is
   turned into it. It runs while a screen shows it, and is tried again when it breaks off.
   A screen asks now and then where it should be, and runs a little faster or slower to get
   there: the same moment on every screen, and in the sound.
   Only the addresses the console gave are opened, and never a file of this PC.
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

// a file, or a part of it, as the answer. The browser may have given up on it (a video swapped at once)
// before the file was looked up: then there is nobody to send it to, and pipeline would throw
const pourFile = (fp, part, res) => { if (res.destroyed || res.writableEnded) return; pipeline(fs.createReadStream(fp, part), res, () => {}); };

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
// where the files of a pack that the app gets by itself may lie: with this app's own releases
const OWN_FROM = /^https:\/\/github\.com\/mrlegacy29\/lower-thirds-engine\/releases\/download\/[a-z0-9][a-z0-9.-]{0,60}\/$/;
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
function runTool(bin, args, onOut, low, cwd) {
  return new Promise((resolve, reject) => {
    let child;
    try { child = spawn(bin, args, Object.assign({ windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }, cwd ? { cwd } : null)); }
    catch (e) { return reject(e); }
    if (low && child.pid) try { os.setPriority(child.pid, os.constants.priority.PRIORITY_LOW); } catch (e) {}   // everything else first
    let out = "", err = "";
    child.stdout.on("data", (c) => { out += c; if (out.length > 1e6) out = out.slice(-5e5); if (onOut) onOut(String(c), child); });
    child.stderr.on("data", (c) => { err += c; if (err.length > 2e5) err = err.slice(-1e5); });
    child.on("error", reject);
    child.on("close", (code, sig) => resolve({ code, sig, out, err }));
    if (onOut) onOut("", child);
  });
}

/* HOW FAST A VIDEO MOVES, for the speed of scrolling lyrics (relay.js, /pp/pace): percent of its width a second, or null when that can't be told.
   Its first 8 seconds, 128 by 72 and 24 a second, in grey: what changed from one picture to the next, over how much there was to see at that place
   (only edges tell movement), and without what the whole of it got lighter or darker. That holds for less than half a dot between the two. So it starts with
   pictures a sixth of a second apart, where grain counts little; what goes further by then is looked at closer together, and then half as fine and once more:
   sparks, snow and stars would seem to slow down the faster they are. The quickest tenth and the slowest quarter don't count: a cut, a pause. Everything else
   on this computer goes first. */
const FLOW = { w: 128, h: 72, fps: 24, secs: 8, far: .45 };
function flowStep(p, c, W, H, reg) { let num = 0, den = reg, all = 0; for (let i = 0; i < W * H; i++) all += c[i] - p[i]; all /= W * H;
  for (let y = 1; y < H - 1; y++) for (let i = y * W + 1, e = i + W - 2; i < e; i++) { const gx = (c[i + 1] - c[i - 1] + p[i + 1] - p[i - 1]) / 4, gy = (c[i + W] - c[i - W] + p[i + W] - p[i - W]) / 4, g = gx * gx + gy * gy; num += Math.abs(c[i] - p[i] - all) * Math.sqrt(g); den += g; }
  return num / den; }
function flowHalf(a, W, H) { const w = W >> 1, h = H >> 1, o = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * 2 * W + x * 2; o[y * w + x] = (a[i] + a[i + 1] + a[i + W] + a[i + W + 1]) / 4; } return o; }
// what one picture after the other says, without the ends
function flowMid(v) { v.sort((x, y) => x - y); const l = v.slice(Math.floor(v.length * .25), Math.max(1, Math.ceil(v.length * .9))); return l.reduce((x, y) => x + y, 0) / l.length; }
function flowOf(ffmpeg, file) {
  const { w: W, h: H, fps } = FLOW, N = W * H, turn = () => new Promise((r) => setImmediate(r));
  return new Promise((ok) => { if (!ffmpeg) return ok(null); let child, n = 0; const b = [];
    try { child = spawn(ffmpeg, ["-v", "error", "-nostdin", "-threads", "2", "-i", file, "-t", String(FLOW.secs), "-an", "-vf", "fps=" + fps + ",scale=" + W + ":" + H + ":flags=area,format=gray", "-f", "rawvideo", "pipe:1"], { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }); } catch (e) { return ok(null); }
    if (child.pid) try { os.setPriority(child.pid, os.constants.priority.PRIORITY_LOW); } catch (e) {}
    const T = setTimeout(() => { try { child.kill(); } catch (e) {} }, 40000);
    child.stdout.on("data", (d) => { n += d.length; if (n <= N * fps * (FLOW.secs + 1)) b.push(d); }); child.on("error", () => { clearTimeout(T); ok(null); }); child.on("close", () => { clearTimeout(T); ok(Buffer.concat(b)); });
  }).then(async (b) => { const n = b ? Math.floor(b.length / N) : 0; if (n < 12) return null; let l = [], out = 0; for (let k = 0; k < n; k++) l.push(b.subarray(k * N, (k + 1) * N));
    for (let w = W, h = H, gap = 4; ;) { const v = [], reg = 200 * w * w / W / W; for (let k = gap; k < n; k++) { if (!(k % 12)) await turn(); v.push(flowStep(l[k - gap], l[k], w, h, reg)); }
      const px = flowMid(v), is = px * fps / gap / w * 100; if (px < FLOW.far) { out = is; break; } out = Math.max(out, is); if (gap > 1) { gap /= 2; continue; } if (w <= W / 4) break;
      for (let k = 0; k < n; k++) { if (!(k % 24)) await turn(); l[k] = flowHalf(l[k], w, h); } w >>= 1; h >>= 1; }
    return Math.round(out * 10) / 10; });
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
  const packFrom = opts.packFrom || process.env.LT_PACK_FROM || "";      // the tests' own server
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

  // A temp file that is done with. Windows can hold a new file for a moment (a virus scan), and
  // one try left it lying there until the next start: tried again, later each time, for half a
  // minute. The answer waits for the first try only.
  function drop(f, wait = 100) {
    return fs.promises.unlink(f).catch((e) => {
      if (e.code === "ENOENT" || wait > 12800) return;
      const t = setTimeout(() => drop(f, wait * 2), wait); if (t.unref) t.unref();
    });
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
        ws.destroy(); drop(tmp);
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
            if (have === bytes) await drop(tmp);
            else await fs.promises.rename(tmp, fp);
            await fs.promises.writeFile(fp + ".crc", (crc >>> 0).toString(16).padStart(8, "0")).catch(() => {});
            resolve({ name, bytes });
          } catch (e) { failed = true; await drop(tmp); reject(e); }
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
    const own = !fs.existsSync(fileOf(name)) && ownGet(name);
    if (own) return void own.then(() => { if (!res.destroyed) serveFile(name, req, res, query); }, () => { if (!res.destroyed) sendJson(res, 404, { error: "not in the media bin", name }); });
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
        return pourFile(fp, { start, end }, res);
      }
      headers["Content-Length"] = st.size;
      res.writeHead(200, headers);
      if (req.method === "HEAD") return res.end();
      pourFile(fp, undefined, res);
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
  // GitHub answers with where the file lies: that is followed, a few times, and nothing of ours is sent there
  async function requestTo(t, headers, hops) {
    const r = await request(t, "GET", headers);
    if (!(r.statusCode >= 300 && r.statusCode < 400 && r.headers.location)) return r;
    r.resume(); const to = hops > 0 ? target(new url.URL(r.headers.location, t).href) : null;
    if (!to) throw Object.assign(new Error("the download led nowhere"), { status: 502 });
    return requestTo(to, to.host === t.host ? headers : passHeaders(null), hops - 1);
  }
  let ownMap = null, ownAt = 0; const ownBusy = new Map(), ownBad = new Map();
  // (read again, at most every few seconds, for a name that isn't in it: an update may have brought a newer list)
  function ownFiles(name) {
    if (ownMap && (!name || ownMap.has(name) || Date.now() - ownAt < 5000)) return ownMap; ownMap = new Map(); ownAt = Date.now(); if (!packRoot) return ownMap;
    let ids = []; try { ids = fs.readdirSync(path.join(packRoot, "overlays")); } catch (e) {}
    for (const id of ids) try {
      const j = JSON.parse(fs.readFileSync(path.join(packRoot, "overlays", id, "media.json"), "utf8")), ok = (f) => { const from = f ? packFrom || String(f) : ""; return OWN_FROM.test(from) || (packFrom && target(from)) ? from : ""; }, all = ok(j.from);
      // a file that came to the pack later lies with another release, and says so itself
      for (const m of j.items || []) { const from = m && m.from ? ok(m.from) : all; if (from && NAME.test(m.sha256 + "." + m.ext)) ownMap.set(m.sha256 + "." + m.ext, from + m.sha256 + "." + m.ext); }
    } catch (e) { /* a pack without media, or a broken list: nothing to fetch */ }
    return ownMap;
  }
  // -> the download, or null: not such a file. Asked for by several screens at once it is fetched once; after a failure, not again for a few seconds
  function ownGet(name) {
    const from = ownFiles(name).get(name); if (!from) return null;
    if (ownBusy.has(name)) return ownBusy.get(name);
    const bad = ownBad.get(name); if (bad && Date.now() - bad.t < 5000) return Promise.reject(bad.e);
    const p = pull({ name, url: from, whole: true }).then((r) => { ownBad.delete(name); return r; }, (e) => {
      if (/ENOTFOUND|EAI_AGAIN|ENETUNREACH|ENETDOWN|EHOSTUNREACH/.test((e && e.code) || "")) e = Object.assign(new Error("There is no internet connection. This file is downloaded the first time it is used."), { status: 502 });
      ownBad.set(name, { t: Date.now(), e }); throw e; }).finally(() => ownBusy.delete(name));
    ownBusy.set(name, p); return p;
  }
  // cloud -> this PC
  async function pull(body) {
    const name = String(body && body.name || "");
    const m = NAME.exec(name);
    if (!m || !TYPES[m[2]]) throw Object.assign(new Error("bad file name"), { status: 400 });
    // it is here already: looked at in a list, a screen that showed it, another window. Asked for by its name alone (the app's own graphics) that was refused as a "bad source address"
    if (fs.existsSync(fileOf(name))) return { ok: true, name, had: true };
    if (!body.url && ownFiles(name).has(name)) return ownGet(name);
    const t = target(body.url);
    if (!t) throw Object.assign(new Error(body.url ? "bad source address" : "That file isn't on this computer, and no pack of the app says where to get it. Updating the app usually brings the list."), { status: 400 });
    const bytes = Number(body.bytes) || 0, n = body.whole === true ? 0 : partsFor(bytes);
    const headers = passHeaders(body.headers);
    const { PassThrough } = require("stream");
    const pipe = new PassThrough();
    const done = intake(pipe, m[2], name);
    let storeErr = null;
    done.catch((e) => { storeErr = e; });          // seen at once, never an unhandled rejection
    try {
      for (let i = 0; i < Math.max(1, n); i++) {
        const tu = n ? target(t.href + ".p" + i) : t;
        const r = await requestTo(tu, headers, 5);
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
        if (!/^\s*V\S*\s+hap\s/m.test(enc.out)) return { available: false, why: "This computer's ffmpeg has no HAP encoder." };
        if (!/^\s*V\S*\s+libvpx-vp9\s/m.test(dec.out)) return { available: false, why: "This computer's ffmpeg can't read transparent WebM (it has no libvpx)." };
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
    const z = /Video: [^\n]*?[ ,](\d{2,5})x(\d{2,5})[ ,\n]/.exec(t) || [0, 0, 0];
    return { codec: v[1], alpha: /alpha_mode\s*:\s*1/.test(t), w: +z[1], h: +z[2], dur: d ? (+d[1]) * 3600 + (+d[2]) * 60 + (+d[3]) : 0 };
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
      drop(tmp);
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
  /* ----- small copies for the console's own monitors ------------------------ */
  const SM_W = 960, SM_LONG = 30 * 60;      // how wide a copy is; a longer video than this (seconds) is left alone
  const smDir = path.join(dir, "monitor");
  const smJobs = new Map();                 // name -> "wait" | "ready" | "no" (none needed, or it can't be made)
  let smQueue = Promise.resolve(), smChild = null, smTidied = null;
  // what a crash left behind, and copies of videos that are gone from the bin
  function smTidy() {
    if (!smTidied) smTidied = fs.promises.readdir(smDir).then((names) => Promise.all(names.map((n) => {
      if (NAME.test(n) && fs.existsSync(fileOf(n))) return null; return fs.promises.unlink(path.join(smDir, n)).catch(() => {}); }))).catch(() => {});
    return smTidied;
  }
  async function smRun(name) {
    const src = fileOf(name), out = path.join(smDir, name), tmp = path.join(smDir, ".tmp-" + crypto.randomBytes(8).toString("hex") + ".webm"); let idle = null;
    try {
      if (closed) throw new Error("the app is closing");
      const i = await ppProbe(src);
      if (!i.alpha || !/^vp[89]$/.test(i.codec) || Math.max(i.w, i.h) < SM_W * 1.3 || !(i.dur > 0) || i.dur > SM_LONG) return smJobs.set(name, "no");
      await fs.promises.mkdir(smDir, { recursive: true });
      const kick = (child) => { smChild = child; clearTimeout(idle); idle = setTimeout(() => { try { child.kill(); } catch (e) {} }, PP_IDLE); };
      const r = await runTool(ffmpeg, ["-hide_banner", "-nostdin", "-y", "-loglevel", "error", "-nostats", "-progress", "pipe:1",
        "-c:v", i.codec === "vp8" ? "libvpx" : "libvpx-vp9", "-i", src, "-map", "0:v:0", "-an",
        "-vf", i.w >= i.h ? "scale=" + SM_W + ":-2" : "scale=-2:" + SM_W, "-pix_fmt", "yuva420p",
        "-c:v", "libvpx-vp9", "-deadline", "realtime", "-cpu-used", "8", "-threads", "2", "-crf", "33", "-b:v", "0", "-g", "60", "-auto-alt-ref", "0", "-f", "webm", tmp], (c, child) => kick(child), true);
      if (r.code !== 0 || !(await fs.promises.stat(tmp)).size) throw new Error(r.err.trim().slice(-300) || "ffmpeg ended with code " + r.code);
      if (!fs.existsSync(src)) throw new Error("deleted meanwhile");
      await fs.promises.rename(tmp, out); smJobs.set(name, "ready");
    } catch (e) { drop(tmp); smJobs.set(name, "no"); }      // the monitors go on with the file itself
    finally { clearTimeout(idle); smChild = null; }
  }
  async function smAsk(body) {
    const names = [...new Set((Array.isArray(body && body.names) ? body.names : []).map(String).filter((n) => { const m = NAME.exec(n); return !!m && m[2] === "webm"; }))].slice(0, 60);
    if (!ffmpeg || closed) return { ok: true, ready: [], wait: false };
    await smTidy();
    names.forEach((n) => { if (smJobs.has(n) && smJobs.get(n) !== "ready") return; if (fs.existsSync(path.join(smDir, n))) return smJobs.set(n, "ready"); if (!fs.existsSync(fileOf(n))) return smJobs.delete(n);
      smJobs.set(n, "wait"); smQueue = smQueue.then(() => smRun(n)); });
    return { ok: true, ready: names.filter((n) => smJobs.get(n) === "ready"), wait: names.some((n) => smJobs.get(n) === "wait") };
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
        if (!vp9) return { available: false, why: "This computer's ffmpeg can't write WebM (it has no libvpx)." };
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
      await drop(tmp); tmp = null;
      await webRemember(job.src, { name: got.name, bytes: got.bytes, alpha, w, h, dur, tag: WEB_TAG }).catch(() => {});
      Object.assign(job, { state: "ready", pct: 100, name: got.name, bytes: got.bytes, alpha, w, h, dur });
    } catch (e) {
      ppChild = null;
      if (tmp) drop(tmp);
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

  /* ----- a film with other colors, another shape, other edges ----------------
     The page works out what changes (lt.html, RC) and sends it: a table of colors, how the
     shape moves, and small pictures of what stays (keep), of the light on its edges (shade)
     and of its outline (cut). ffmpeg does it to every picture of the film, which stays as it
     was; the new one is a file of the bin like any other. mapOf is the page's own, word for
     word (test/recolor_test.js holds them to it). */
/*[lt-map*/
  // where each dot of the new shape comes from: f(x, y), then f.u and f.v. w: the opening [l,t,r,b] or null; marks: [[x,y,w,h]] what is written
  // or set on a side, which isn't stretched; all in dots of W x H
  function mapOf(sh,w,marks,W,H){ const z=[0,0,0,0], c=(sh.c||z).map(v=>v*H), hump=(p)=>p<=0||p>=1?0:4*p*(1-p), lim=(v,a,b)=>v<a?a:v>b?b:v;
    if(!w){ const e=c.map(v=>Math.max(0,-v)), f=(x,y)=>{ const p=hump(x/W), q=hump(y/H), T=e[0]+c[0]*p, B=e[2]+c[2]*p, L=e[3]+c[3]*q, R=e[1]+c[1]*q; f.u=(x-L)/Math.max(1,W-L-R)*W; f.v=(y-T)/Math.max(1,H-T-B)*H; }; return f; }
    const [l,t,r,b]=w, s=(sh.s||z).map(v=>v*H), X0=l?lim(l+s[3],1,W*.4):0, X1=W-(r?lim(r+s[1],1,W*.4):0), Y0=t?lim(t+s[0],1,H*.4):0, Y1=H-(b?lim(b+s[2],1,H*.4):0), R=Math.min((sh.ri||0)*H,(X1-X0)*.5,(Y1-Y0)*.5);
    const seg=(v,a,b,n,a0,b0)=>v<a?v*a0/a:v>b?n-(n-v)*(n-b0)/Math.max(1,n-b):a0+(v-a)*(b0-a0)/Math.max(1,b-a), way=(v,o,i)=>{ let k=1; while(k<o.length-1&&v>o[k]) k++; return i[k-1]+(v-o[k-1])*(i[k]-i[k-1])/Math.max(.5,o[k]-o[k-1]); };
    // a mark keeps its size: it goes along with the inside edge if it stands over it, else it stays in the middle of its side. o, i: the steps on the way across, new and old, from the middle of the picture to its edge
    const one=(p,q,n,e0,e1)=>{ if(q>n-2) q=n-2; const over=p<e0-2, d=over?Math.min(e1-e0,n-q):lim((e1-e0)/2,e1+3-p,n-q); return over?{d,o:[n/2,p+d,q+d,n],i:[n/2,p,q,n]}:{d,o:[n/2,e1,p+d,q+d,n],i:[n/2,e0,p,q,n],own:true}; };
    const M=[], moved=[], stop=[0,0,0,0]; (marks||[]).forEach(([x,y,mw,mh])=>{ const cy=y+mh/2, cx=x+mw/2, low=cy>H*.6, top=cy<H*.4, lf=cx<W/2, near=Math.min(cx,W-cx)<W*.12, L=[]; let dx=0, dy=0;
      if((low||top)&&(top?t:b)){ const h=hump((cx-X0)/(X1-X0)), k=top?one(H-y-mh,H-y,H,H-t,H-Y0-c[0]*h):one(y,y+mh,H,H-b,Y1-c[2]*h); dy=top?-(k.d):k.d; L.push(Object.assign(k,{ax:1,m:top})); }
      if((near||!(low||top))&&(lf?l:r)){ const h=hump((cy-Y0)/(Y1-Y0)), k=lf?one(W-x-mw,W-x,W,W-l,W-X0-c[3]*h):one(x,x+mw,W,W-r,X1-c[1]*h); dx=lf?-(k.d):k.d; L.push(Object.assign(k,{ax:0,m:lf})); }
      L.forEach(k=>{ k.a=k.ax?x+dx:y+dy; k.b=k.a+(k.ax?mw:mh); M.push(k); }); moved.push([x+dx,y+dy,mw,mh]); if(near&&(low||top)) stop[(low?2:0)+(lf?0:1)]=1; });      // (a corner with a medallion in it isn't rounded)
    const f=(x,y)=>{ if(R>0){ const lf=x<X0+R, rt=x>X1-R, up=y<Y0+R, dn=y>Y1-R; if((lf||rt)&&(up||dn)&&!stop[(dn?2:0)+(rt?1:0)]){ const cx=lf?X0+R:X1-R, cy=up?Y0+R:Y1-R, dx=x-cx, dy=y-cy, p=Math.sqrt(dx*dx+dy*dy); if(p>.01){ const cs=Math.abs(dx)/p, sn=Math.abs(dy)/p, k=1/Math.max(cs,sn), out=Math.min((lf?cx:W-cx)/Math.max(cs,1e-6),(up?cy:H-cy)/Math.max(sn,1e-6)), g=(p<=R||out-R<1?p*k:R*k+(p-R)*(out-R*k)/(out-R))/p; x=cx+dx*g; y=cy+dy*g; } } }
      let hx=false, hy=false; for(let j=0;j<M.length;j++){ const k=M[j]; if(k.ax){ if(x>=k.a&&x<=k.b&&(k.m?y<H/2:y>=H/2)){ if(k.own) k.o[1]=Math.min(k.o[2]-1,k.m?H-Y0-c[0]*hump((x-X0)/(X1-X0)):Y1-c[2]*hump((x-X0)/(X1-X0))); f.v=k.m?H-way(H-y,k.o,k.i):way(y,k.o,k.i); hy=true; } } else if(y>=k.a&&y<=k.b&&(k.m?x<W/2:x>=W/2)){ if(k.own) k.o[1]=Math.min(k.o[2]-1,k.m?W-X0-c[3]*hump((y-Y0)/(Y1-Y0)):X1-c[1]*hump((y-Y0)/(Y1-Y0))); f.u=k.m?W-way(W-x,k.o,k.i):way(x,k.o,k.i); hx=true; } }
      if(!hx){ const q=hump((y-Y0)/(Y1-Y0)); f.u=seg(x,Math.max(l?1:0,X0+c[3]*q),Math.min(r?W-1:W,X1-c[1]*q),W,l,W-r); } if(!hy){ const p=hump((x-X0)/(X1-X0)); f.v=seg(y,Math.max(t?1:0,Y0+c[0]*p),Math.min(b?H-1:H,Y1-c[2]*p),H,t,H-b); } }; f.marks=moved; f.hold=true; return f; }
/*lt-map]*/
  const reJobs = new Map(), RE_N = 33; let reTidied = false;
  const reStatus = (job) => { const o = webStatus(job); o.id = job.id; return o; };
  // the two maps ffmpeg's remap reads: for each dot, the dot it comes from. A few rows at a time: this
  // is the program that answers OBS too
  async function reMaps(q, w, h, W, H, at) {
    const f = mapOf(q.sh, q.win ? q.win.map((v, i) => v * (i & 1 ? H : W)) : null, (q.marks || []).map((m) => m.map((v, i) => v * (i & 1 ? H : W))), W, H);
    const head = Buffer.from("P5\n" + W + " " + H + "\n65535\n"), bx = Buffer.alloc(head.length + W * H * 2), by = Buffer.alloc(bx.length); head.copy(bx); head.copy(by);
    let o = head.length;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++, o += 2) { f(x + 0.5, y + 0.5); let u = Math.floor(f.u), v = Math.floor(f.v); if (f.hold) { u = Math.max(0, Math.min(W - 1, u)); v = Math.max(0, Math.min(H - 1, v)); } const ok = u >= 0 && v >= 0 && u < W && v < H; bx.writeUInt16BE(ok ? u : 65535, o); by.writeUInt16BE(ok ? v : 65535, o); }
      if (y % 24 === 23) { await new Promise((r) => setImmediate(r)); if (closed) throw new Error("the app is closing"); }
    }
    await fs.promises.writeFile(path.join(at, "x.pgm"), bx); await fs.promises.writeFile(path.join(at, "y.pgm"), by);
  }
  async function reRun(job) {
    if (closed) { job.state = "failed"; job.error = "the app is closing"; return; }
    job.state = "working"; job.pct = 0; const q = job.q, src = fileOf(job.src), at = path.join(dir, ".remake-" + job.id.slice(0, 16)); let tmp = null; job.q = null;
    try {
      const i = await ppProbe(src), w = i.w & ~1, h = i.h & ~1; if (!(w > 1 && h > 1)) throw new Error("ffmpeg found no size in it");
      await ensureDir(); if (!reTidied) { reTidied = true; for (const x of await fs.promises.readdir(dir)) if (/^\.remake-[0-9a-f]{16}$/.test(x)) await fs.promises.rm(path.join(dir, x), { recursive: true, force: true }).catch(() => {}); }      // what a crash left behind
      await fs.promises.mkdir(at, { recursive: true });
      const args = ["-hide_banner", "-nostdin", "-y", "-loglevel", "error", "-nostats", "-progress", "pipe:1"], g = []; let n = 1, now = "v0";
      if (/^vp[89]$/.test(i.codec)) args.push("-c:v", i.codec === "vp8" ? "libvpx" : "libvpx-vp9"); args.push("-i", src);
      const add = async (name, data) => { await fs.promises.writeFile(path.join(at, name), data); args.push("-i", path.join(at, name)); return n++; }, step = (f, to) => { g.push(f); now = to; };
      g.push("[0:v:0]scale=" + w + ":" + h + ":in_color_matrix=bt709:in_range=tv:flags=bicubic+full_chroma_int+accurate_rnd,format=gbrap[v0]");
      if (q.lut) {
        const N = RE_N, t = q.lut, l = ["LUT_3D_SIZE " + N]; for (let k = 0; k < N * N * N * 3; k += 3) l.push((t[k] / 255).toFixed(5) + " " + (t[k + 1] / 255).toFixed(5) + " " + (t[k + 2] / 255).toFixed(5)); await fs.promises.writeFile(path.join(at, "c.cube"), l.join("\n") + "\n");
        if (q.keep) { const k = await add("keep.png", q.keep); step("[" + now + "]split[ka][kb];[ka]lut3d=file=c.cube:interp=tetrahedral[kc];[" + k + ":v]scale=" + w + ":" + h + ",format=gray,format=gbrap[kk];[kc][kb][kk]maskedmerge=planes=7[v1]", "v1"); }
        else step("[" + now + "]lut3d=file=c.cube:interp=tetrahedral[v1]", "v1");
      }
      if (q.sh) {
        // twice as large and back again: remap takes the nearest dot. See-through dots must not lend their color to the edge: premultiplied
        await reMaps(q, w, h, w * 2, h * 2, at); args.push("-i", path.join(at, "x.pgm"), "-i", path.join(at, "y.pgm")); n += 2;
        step("[" + now + "]premultiply=inplace=1,scale=" + w * 2 + ":" + h * 2 + ":flags=bilinear,format=gbrap[ra];[ra][" + (n - 2) + ":v][" + (n - 1) + ":v]remap=fill=black@0,scale=" + w + ":" + h + ":flags=area,format=gbrap,unpremultiply=inplace=1[v2]", "v2");
      }
      if (q.shade) { const k = await add("shade.png", q.shade); step("[" + now + "]split[sa][sb];[sb]alphaextract[sc];[sa]format=gbrp[sd];[" + k + ":v]scale=" + w + ":" + h + ",format=gbrap[se];[sd][se]overlay=format=gbrp[sf];[sf][sc]alphamerge,format=gbrap[v3]", "v3"); }
      if (q.cut) { const k = await add("cut.png", q.cut); step("[" + now + "]split[ca][cb];[cb]alphaextract[cc];[" + k + ":v]scale=" + w + ":" + h + ",format=gray[cd];[cc][cd]blend=all_mode=multiply[ce];[ca][ce]alphamerge,format=gbrap[v4]", "v4"); }
      g.push("[" + now + "]scale=out_color_matrix=bt709:out_range=tv:flags=bicubic+full_chroma_int+accurate_rnd,format=yuva420p[out]");
      tmp = fileOf(".tmp-" + crypto.randomBytes(8).toString("hex") + ".webm");
      args.push("-filter_complex", g.join(";"), "-map", "[out]", "-an", "-sn", "-dn", "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-b:v", "0", "-crf", "22", "-deadline", "realtime", "-cpu-used", "6", "-row-mt", "1", "-tile-columns", "2", "-auto-alt-ref", "0",
        "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-f", "webm", tmp);
      let idle = null; const kick = (child) => { clearTimeout(idle); idle = setTimeout(() => { job.stuck = true; try { child.kill(); } catch (e) {} }, PP_IDLE); };
      const r = await runTool(ffmpeg, args, (chunk, child) => {
        ppChild = child; job.child = child; kick(child);
        const t = [...chunk.matchAll(/out_time_(?:us|ms)=(\d+)/g)].pop(); if (t && i.dur > 0) job.pct = Math.max(job.pct, Math.min(99, (Number(t[1]) / 1e6) / i.dur * 100));
      }, true, at);
      clearTimeout(idle); ppChild = null; job.child = null;
      if (job.gone) throw new Error("stopped");
      if (r.code !== 0) throw new Error((job.stuck ? "ffmpeg stopped responding" : closed ? "the app is closing" : (r.err.trim().split(/\r?\n/).filter(Boolean).slice(-2).join(" ") || ("ffmpeg ended with code " + r.code))).slice(0, 400));
      const got = await intake(fs.createReadStream(tmp), "webm", null); await drop(tmp); tmp = null;
      Object.assign(job, { state: "ready", pct: 100, name: got.name, bytes: got.bytes, alpha: true, w, h, dur: i.dur });
    } catch (e) { ppChild = null; job.child = null; if (tmp) drop(tmp); Object.assign(job, { state: "failed", error: String((e && e.message) || e) }); }
    finally { fs.promises.rm(at, { recursive: true, force: true }).catch(() => {}); }
  }
  async function reStart(body) {
    const bad = (t) => { throw Object.assign(new Error(t), { status: 400 }); }, name = String(body && body.name || ""), m = NAME.exec(name); if (!m || !/^(webm|mp4|mov|m4v)$/.test(m[2])) bad("not a video in the media bin");
    if (body.stop) { for (const j of reJobs.values()) if (j.src === name && (j.state === "waiting" || j.state === "working")) { j.gone = true; try { if (j.child) j.child.kill(); } catch (e) {} } return { ok: true }; }
    const raw = (k, max) => { if (body[k] == null) return null; const b = Buffer.from(String(body[k]), "base64"); if (!b.length || b.length > max) bad("bad " + k); return b; }, png = (k) => { const b = raw(k, 12e6); if (b && b.readUInt32BE(0) !== 0x89504e47) bad("bad " + k); return b; };
    const nums = (l, n, a, b) => { if (l == null) return null; if (!Array.isArray(l) || l.length !== n || !l.every((v) => typeof v === "number" && v >= a && v <= b)) bad("bad numbers"); return l; };
    const q = { lut: raw("lut", RE_N ** 3 * 3), keep: png("keep"), shade: png("shade"), cut: png("cut") }; if (q.lut && q.lut.length !== RE_N ** 3 * 3) bad("bad lut");
    if (body.sh) { const s = body.sh; q.sh = { s: nums(s.s, 4, -1, 1), c: nums(s.c, 4, -1, 1), ri: Math.max(0, Math.min(1, +s.ri || 0)) }; q.win = nums(body.win, 4, 0, 1); q.marks = (Array.isArray(body.marks) ? body.marks : []).slice(0, 12).map((k) => nums(k, 4, 0, 1)); }
    if (!q.lut && !q.sh && !q.shade && !q.cut) bad("nothing to change");
    const id = crypto.createHash("sha1").update(JSON.stringify(body)).digest("hex"), was = reJobs.get(id); if (was && !was.gone && (was.state !== "failed") && (was.state !== "ready" || fs.existsSync(fileOf(was.name)))) return reStatus(was);
    const cap = await webCheck(); if (!cap.available) throw Object.assign(new Error(cap.why), { status: 503, unavailable: true }); if (!fs.existsSync(fileOf(name))) throw Object.assign(new Error("not in the media bin"), { status: 404 });
    const job = { id, src: name, q, state: "waiting", pct: 0, seq: ++ppSeq }; if (reJobs.size > 60) for (const [k, j] of reJobs) if (j.state === "ready" || j.state === "failed") { reJobs.delete(k); break; } reJobs.set(id, job);
    ppQueue = ppQueue.then(() => (job.gone ? Object.assign(job, { state: "failed", error: "stopped", q: null }) : reRun(job)), () => reRun(job)); return reStatus(job);
  }

  /* ----- watched folders ----------------------------------------------------- */
  const KEEPS = new Set(Object.keys(TYPES).filter((x) => /^(image|video)\//.test(TYPES[x])));
  const extOf = (n) => { const e = path.extname(n).slice(1).toLowerCase(); return e === "jpeg" ? "jpg" : e; };
  const isMedia = (n) => !/^(\.|~\$)/.test(n) && KEEPS.has(extOf(n));
  const watchFile = path.join(dir, "watch.json"), claims = new Map(), sizes = new Map(), QUIET = opts.watchQuiet == null ? 2500 : opts.watchQuiet;
  let watch = null, watchSave = Promise.resolve();
  function watchLoad() {
    if (watch) return Promise.resolve(watch);
    return ensureDir().then(() => fs.promises.readFile(watchFile, "utf8")).then((t) => JSON.parse(t), () => null).then((j) => {
      if (watch) return watch;
      const l = j && Array.isArray(j.dirs) ? j.dirs : [];
      watch = { dirs: l.filter((d) => d && typeof d.path === "string" && path.isAbsolute(d.path)).slice(0, 30).map((d) => ({ id: String(d.id || "").slice(0, 24) || crypto.randomBytes(6).toString("hex"), path: d.path, folder: String(d.folder || "").slice(0, 40), seen: d.seen && typeof d.seen === "object" ? d.seen : {} })) };
      return watch; });
  }
  // written whole, then put in place of the old one, one after another
  function watchKeep() {
    watchSave = watchSave.catch(() => {}).then(async () => { const tmp = watchFile + ".new"; await fs.promises.writeFile(tmp, JSON.stringify({ v: 1, dirs: watch.dirs })); await fs.promises.rename(tmp, watchFile); });
    return watchSave;
  }
  const why = (e) => (e && (e.code === "EPERM" || e.code === "EACCES") ? "denied" : "gone");
  // the pictures and videos of a folder: [{file, key, bytes, quiet}]
  async function mediaIn(at) {
    const names = (await fs.promises.readdir(at)).filter(isMedia).slice(0, 5000), out = [];
    for (let i = 0; i < names.length; i += 32) (await Promise.all(names.slice(i, i + 32).map((n) => fs.promises.stat(path.join(at, n)).then((st) => (st.isFile() && st.size ? { file: n, key: st.size + ":" + Math.round(st.mtimeMs), bytes: st.size, quiet: Date.now() - st.mtimeMs > QUIET } : null), () => null)))).forEach((x) => { if (x) out.push(x); });
    return out.sort((a, b) => a.file.localeCompare(b.file, undefined, { numeric: true }));
  }
  async function watchList() {
    await watchLoad(); const fresh = [], dirs = []; let more = 0; const now = Date.now();
    for (const d of watch.dirs) {
      const o = { id: d.id, path: d.path, name: path.basename(d.path) || d.path, folder: d.folder, state: "" }; dirs.push(o);
      let l; try { l = await mediaIn(d.path); } catch (e) { o.state = why(e); continue; }
      for (const f of l) {
        const id = d.id + "/" + f.file, was = d.seen[f.file]; if (was && was.k === f.key) continue;
        const before = sizes.get(id); sizes.set(id, f.key); if (!f.quiet || (QUIET && before !== f.key)) { more++; continue; }      // still being copied, or just now seen
        const c = claims.get(id); if (c && now - c.t < 120000) { more++; continue; }
        if (fresh.length < 40) fresh.push({ id: d.id, file: f.file, bytes: f.bytes, was: (was && was.n) || "" }); else more++;
      }
    }
    return { ok: true, dirs, fresh, more };
  }
  async function watchPost(b) {
    await watchLoad(); const bad = (m, s) => Object.assign(new Error(m), { status: s || 400 }), of = (id) => { const d = watch.dirs.find((x) => x.id === id); if (!d) throw bad("that folder is not being watched", 404); return d; };
    if (b && b.add) {
      const at = path.normalize(String(b.add.path || "")); if (!path.isAbsolute(at) || /^\\\\/.test(at)) throw bad("not a folder of this computer");
      const same = watch.dirs.find((d) => path.relative(d.path, at) === ""); if (same) return { ok: true, id: same.id, had: true };
      if (watch.dirs.length >= 30) throw bad("30 folders are being watched already"); if (path.relative(dir, at) === "") throw bad("that is the folder the Media bin keeps its own files in");
      try { await fs.promises.readdir(at); } catch (e) { throw bad(why(e) === "denied" ? "denied" : "that folder can't be read", 403); }
      const d = { id: crypto.randomBytes(6).toString("hex"), path: at, folder: String(b.add.folder || "").slice(0, 40), seen: {} }; watch.dirs.push(d); await watchKeep(); return { ok: true, id: d.id };
    }
    if (b && b.remove) { const d = of(b.remove); watch.dirs = watch.dirs.filter((x) => x !== d); await watchKeep(); return { ok: true }; }
    if (b && b.to) { of(b.to.id).folder = String(b.to.folder || "").slice(0, 40); await watchKeep(); return { ok: true }; }
    if (b && b.take) {
      const d = of(b.take.id), n = String(b.take.file || ""); if (n !== path.basename(n) || !isMedia(n)) throw bad("not a picture or video");
      const id = d.id + "/" + n, c = claims.get(id); if (c && Date.now() - c.t < 120000) return { ok: true, taken: true };
      claims.set(id, { t: Date.now(), k: "", n: "" });                    // before anything is waited for: two windows ask at the same moment
      const fp = path.join(d.path, n), st = await fs.promises.stat(fp).catch((e) => { claims.delete(id); throw e; }), k = st.size + ":" + Math.round(st.mtimeMs), was = d.seen[n]; if (was && was.k === k) { claims.delete(id); return { ok: true, taken: true }; }
      claims.set(id, { t: Date.now(), k, n: "" });
      try { const r = await intake(fs.createReadStream(fp), extOf(n), null); claims.set(id, { t: Date.now(), k, n: r.name }); return { ok: true, name: r.name, bytes: r.bytes, was: (was && was.n) || "" }; }
      catch (e) { claims.delete(id); if (e && e.status === 413) { d.seen[n] = { k, n: "" }; await watchKeep(); } throw e; }
    }
    if (b && b.done) { const d = of(b.done.id), n = String(b.done.file || ""), id = d.id + "/" + n, c = claims.get(id); if (!c) return { ok: true }; claims.delete(id); d.seen[n] = { k: c.k, n: c.n }; await watchKeep(); return { ok: true }; }
    throw bad("nothing to do");
  }
  // the folders of this PC, one level at a time, for the window that chooses one
  const soon = (p, ms) => Promise.race([p, new Promise((r) => { const t = setTimeout(() => r(null), ms); if (t.unref) t.unref(); })]);
  const isDir = (p) => soon(fs.promises.stat(p).then((s) => s.isDirectory(), () => false), 1200);
  async function places() {
    const h = opts.home || os.homedir(), win = process.platform === "win32", out = [], add = async (name, p) => { if (await isDir(p)) out.push({ name, path: p }); };
    for (const n of ["Desktop", "Documents", "Downloads", "Pictures", win ? "Videos" : "Movies"]) await add(n, path.join(h, n));
    await add("Home", h);
    const cloud = path.join(h, "Library", "CloudStorage"); for (const n of await fs.promises.readdir(cloud).catch(() => [])) if (!/^\./.test(n)) await add(n.replace(/-.*$/, "").replace(/([a-z])([A-Z])/g, "$1 $2"), path.join(cloud, n));
    if (win) { for (const n of await fs.promises.readdir(h).catch(() => [])) if (/^(OneDrive|Dropbox|Google Drive)/i.test(n)) await add(n, path.join(h, n)); await Promise.all("CDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((c) => add(c + ":", c + ":\\"))); }
    else for (const n of await fs.promises.readdir("/Volumes").catch(() => [])) if (!/^\./.test(n)) await add(n, path.join("/Volumes", n));
    return out;
  }
  /* The words of a text file, for a layer that says them. Only files that are plain words, by their name and
     by where a link really leads; never a hidden one, or one in a hidden folder. */
  const WORDS = /\.(txt|text|csv|tsv|md)$/i, WORDS_MAX = 64 * 1024;
  async function textAt(at) {
    const bad = (m) => Object.assign(new Error(m), { status: 400 }), hidden = (p) => p.split(/[\\/]/).some((x) => /^\.[^.]/.test(x));
    at = path.normalize(String(at || "")); if (!path.isAbsolute(at) || /^\\\\/.test(at) || !WORDS.test(at) || hidden(at)) throw bad("That is not a text file on this computer.");
    let fh = null; const out = { ok: true, text: "", at };
    try { const real = await soon(fs.promises.realpath(at), 4000); if (!real) throw bad("That file isn\u2019t answering just now."); if (!WORDS.test(real) || hidden(real)) throw bad("That is not a text file on this computer.");
      fh = await fs.promises.open(real, "r"); const st = await fh.stat(); if (!st.isFile()) throw bad("That is not a text file on this computer.");
      const b = Buffer.alloc(Math.min(WORDS_MAX, st.size)), r = b.length ? await fh.read(b, 0, b.length, 0) : { bytesRead: 0 }; out.text = wordsOf(b.subarray(0, r.bytesRead)); out.more = st.size > WORDS_MAX; }
    catch (e) { if (e && e.status) throw e; throw bad(e && e.code === "ENOENT" ? "That file isn\u2019t there any more." : /^(EACCES|EPERM)$/.test((e && e.code) || "") ? "This computer doesn\u2019t let the app read that file." : "That file can\u2019t be read."); }
    finally { if (fh) await fh.close().catch(() => {}); }
    return out;
  }
  // as it was saved: Notepad and Excel don't always write UTF-8
  function wordsOf(b) {
    const as = (n, x) => new TextDecoder(n).decode(x); if (b[0] === 0xff && b[1] === 0xfe) return as("utf-16le", b); if (b[0] === 0xfe && b[1] === 0xff) return as("utf-16be", b);
    for (let cut = 0; cut < 4; cut++) { try { return new TextDecoder("utf-8", { fatal: true }).decode(b.subarray(0, b.length - cut)); } catch (e) { if (b.length < WORDS_MAX) break; } }      // (a long one can end in the middle of a letter)
    return as("windows-1252", b);
  }
  async function dirsAt(at, words) {
    const o = { ok: true, places: await places(), at: "", name: "", up: "", dirs: [], count: 0, bytes: 0, state: "" }; if (!at) return o;
    at = path.normalize(at); if (!path.isAbsolute(at) || /^\\\\/.test(at)) throw Object.assign(new Error("not a folder of this computer"), { status: 400 });
    o.at = at; o.name = path.basename(at) || at; const up = path.dirname(at); o.up = up === at ? "" : up;
    try { const l = await fs.promises.readdir(at, { withFileTypes: true }); o.dirs = l.filter((d) => (d.isDirectory() || d.isSymbolicLink()) && !/^[.$]/.test(d.name) && !/\.(app|photoslibrary|bundle)$/i.test(d.name)).slice(0, 2000).map((d) => ({ name: d.name, path: path.join(at, d.name), link: d.isSymbolicLink() }));
      for (const d of o.dirs.filter((x) => x.link)) if (!(await isDir(d.path))) d.gone = true; o.dirs = o.dirs.filter((d) => !d.gone).map((d) => ({ name: d.name, path: d.path })).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
      if (words) { o.texts = l.filter((d) => (d.isFile() || d.isSymbolicLink()) && !/^[.$]/.test(d.name) && WORDS.test(d.name)).slice(0, 2000).map((d) => ({ name: d.name, path: path.join(at, d.name) })).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" })); return o; }
      const m = await mediaIn(at); o.files = m.slice(0, 80).map((x) => x.file); o.count = m.length; o.bytes = m.reduce((a, x) => a + x.bytes, 0); }
    catch (e) { o.state = why(e); }
    return o;
  }

  /* ----- videos from the web ------------------------------------------------- */
  const STREAM = /^(https?|rtsps?|rtmps?|srt|udp|rtp):\/\/[^\s"'<>\\]{3,2000}$/i, PRE = opts.ffmpegPre || [];
  const streamFile = path.join(dir, "streams.json"), streams = new Map(), copies = new Map(); let streamP = null, streamSave = Promise.resolve();
  function streamLoad() {
    if (!streamP) streamP = ensureDir().then(() => fs.promises.readFile(streamFile, "utf8")).then((t) => JSON.parse(t), () => null).then((j) => { (j && Array.isArray(j.list) ? j.list : []).forEach((x) => { if (x && /^[a-z0-9]{4,40}$/i.test(x.id) && STREAM.test(x.url) && !streams.has(x.id)) streams.set(x.id, { id: x.id, url: x.url, info: x.info || null }); }); });
    return streamP;
  }
  function streamKeep() { streamSave = streamSave.catch(() => {}).then(() => fs.promises.writeFile(streamFile, JSON.stringify({ v: 1, list: [...streams.values()].map((s) => ({ id: s.id, url: s.url, info: s.info })) })).catch(() => {})); }
  function streamIn(u) {
    const s = u.split(":")[0].toLowerCase(), a = ["-protocol_whitelist", "http,https,httpproxy,tcp,tls,crypto,data,rtp,srtp,udp,rtsp,rtmp,rtmps,rtmpt,srt", "-analyzeduration", "4000000", "-probesize", "8000000"];
    if (/^http/.test(s)) a.push("-rw_timeout", "15000000");      // no -reconnect: it asks for a playlist that has ended over and over
    else if (/^rtsp/.test(s)) a.push("-rtsp_transport", "tcp", "-timeout", "15000000"); else if (/^rtmp/.test(s)) a.push("-rw_timeout", "15000000");
    return a;
  }
  // what is at an address: {live, dur, w, h, video, audio, plain}
  async function streamLook(u) {
    if (!STREAM.test(u)) throw Object.assign(new Error("not a web address of a video"), { status: 400 });
    if (!ffmpeg) throw Object.assign(new Error("Videos from the web need the Lower Thirds Engine desktop app."), { status: 501 });
    let kid = null; const t = setTimeout(() => { try { kid && kid.kill(); } catch (e) {} }, 25000);
    const run = new Promise((resolve, reject) => { let err = ""; try { kid = spawn(ffmpeg, PRE.concat(["-hide_banner", "-nostdin"], streamIn(u), ["-i", u]), { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] }); } catch (e) { return reject(e); }
      kid.stderr.on("data", (c) => { err = (err + c).slice(-64e3); }); kid.on("error", reject); kid.on("close", () => resolve(err)); });
    let err; try { err = await run; } finally { clearTimeout(t); }
    const v = (/Stream #\d+:\d+[^\n]*?: Video: [^\n]*/.exec(err) || [""])[0], a = (/Stream #\d+:\d+[^\n]*?: Audio: (\w+)/.exec(err) || [])[1] || "", codec = /\(attached pic\)/.test(v) ? "" : (/Video: (\w+)/.exec(v) || [])[1] || "";      // (a song's cover is no video)
    if (!codec && !a) {
      const said = /40[13] |401|403 Forbidden|Unauthorized/i.test(err) ? "It asks for a password." : /404|Not Found/i.test(err) ? "There is nothing at that address." : /Failed to resolve|Name or service|nodename|No address/i.test(err) ? "That address can't be found. Check it, and the internet connection." : /refused|timed out|timeout|unreachable|Input\/output/i.test(err) || !err.trim() ? "Nothing answered at that address." : "There is no video and no sound at that address.";
      throw Object.assign(new Error(said), { status: 422 }); }
    const d = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(err), dur = d ? (+d[1]) * 3600 + (+d[2]) * 60 + (+d[3]) : 0, wh = /, (\d{2,5})x(\d{2,5})[ ,\[]/.exec(v);
    return { live: !dur, dur: Math.round(dur * 10) / 10, w: wh && codec ? +wh[1] : 0, h: wh && codec ? +wh[2] : 0, video: codec, audio: a, name: codec ? "" : ((/icy-name\s*: ([^\n]+)/.exec(err) || [])[1] || "").trim().slice(0, 80), plain: codec === "h264" && /yuvj?420p[,( ]/.test(v) };
  }
  // the parts of an MP4 as they arrive: whole boxes, one after another
  function boxes(on) {
    let parts = [], have = 0;
    return (c) => { parts.push(c); have += c.length;
      for (;;) { if (have < 8) return; if (parts[0].length < 16 && parts.length > 1) parts = [Buffer.concat(parts)]; const h = parts[0]; let n = h.readUInt32BE(0); if (n === 1) { if (h.length < 16) return; n = Number(h.readBigUInt64BE(8)); } if (n < 8 || n > 256e6) throw new Error("not an MP4"); if (have < n) return;
        const all = parts.length > 1 ? Buffer.concat(parts) : h; on(all.toString("latin1", 4, 8), all.subarray(0, n)); parts = all.length > n ? [all.subarray(n)] : []; have -= n; } };
  }
  // the boxes inside b from i on: [type, start, end]
  function inside(b, i, end) { const out = []; while (i + 8 <= end) { const n = b.readUInt32BE(i); if (n < 8 || i + n > end) break; out.push([b.toString("latin1", i + 4, i + 8), i, i + n]); i += n; } return out; }
  const find = (b, i, end, t) => inside(b, i, end).filter((x) => x[0] === t);
  // each track's clock, and which one is the picture
  function tracksOf(moov) { const m = new Map(); find(moov, 8, moov.length, "trak").forEach(([, s, e]) => { const tk = find(moov, s + 8, e, "tkhd")[0], md = find(moov, s + 8, e, "mdia")[0]; if (!tk || !md) return; const mh = find(moov, md[1] + 8, md[2], "mdhd")[0], hd = find(moov, md[1] + 8, md[2], "hdlr")[0];
    m.set(moov.readUInt32BE(tk[1] + (moov[tk[1] + 8] ? 28 : 20)), { scale: moov.readUInt32BE(mh[1] + (moov[mh[1] + 8] ? 28 : 20)), pic: moov.toString("latin1", hd[1] + 16, hd[1] + 20) === "vide" }); }); return m; }
  // a fragment: where each track's time is written, and whether it starts with a whole picture
  function fragOf(moof, tracks) { const at = []; let key = false, pic = false; find(moof, 8, moof.length, "traf").forEach(([, s, e]) => { const tf = find(moof, s + 8, e, "tfhd")[0], td = find(moof, s + 8, e, "tfdt")[0], tr = find(moof, s + 8, e, "trun")[0]; if (!tf || !td) return; const id = moof.readUInt32BE(tf[1] + 12), t = tracks.get(id); if (!t) return;
      const big = moof[td[1] + 8] === 1; at.push({ p: td[1] + 12, big, v: big ? Number(moof.readBigUInt64BE(td[1] + 12)) : moof.readUInt32BE(td[1] + 12), t }); if (!t.pic || !tr) return; pic = true;
      const ff = moof.readUInt32BE(tf[1] + 8) & 0xffffff, rf = moof.readUInt32BE(tr[1] + 8) & 0xffffff; let fl = 0, p = tr[1] + 16 + (rf & 1 ? 4 : 0);
      if (rf & 4) fl = moof.readUInt32BE(p); else if (rf & 0x400) fl = moof.readUInt32BE(p + (rf & 0x100 ? 4 : 0) + (rf & 0x200 ? 4 : 0)); else if (ff & 0x20) fl = moof.readUInt32BE(tf[1] + 16 + (ff & 1 ? 8 : 0) + (ff & 2 ? 4 : 0) + (ff & 8 ? 4 : 0) + (ff & 0x10 ? 4 : 0)); key = !(fl & 0x10000); }); if (![...tracks.values()].some((t) => t.pic)) key = true; return { at, key, pic }; }
  // the same fragment for one screen, its clock counted from when that screen came in
  function fragFor(f, zero) { const m = Buffer.from(f.moof); f.at.forEach((x) => { const v = Math.max(0, x.v - Math.round(zero * x.t.scale)); if (x.big) m.writeBigUInt64BE(BigInt(v), x.p); else m.writeUInt32BE(v, x.p); }); return m; }
  const STALL = opts.streamStall || 20000, LEAVE = opts.streamLeave || 5000;
  function streamStart(s) {
    if (s.run || closed) return; const run = s.run = { init: [], tracks: null, tail: [], moof: null, last: Date.now(), err: "", bytes: 0, t0: Date.now(), base: null, at: 0 }; s.state = "starting";
    (async () => {
      if (!s.info) { s.info = await streamLook(s.url); streamKeep(); } if (s.run !== run) return;
      const i = s.info, own = /^(rtsp|rtmp|srt|udp|rtp)/i.test(s.url);
      const args = PRE.concat(["-hide_banner", "-nostdin", "-loglevel", "error"], streamIn(s.url), own ? ["-fflags", "nobuffer"] : ["-readrate", "1", "-readrate_initial_burst", "3"], ["-i", s.url], i.video ? ["-map", "0:v:0", "-map", "0:a:0?"] : ["-map", "0:a:0", "-vn"], ["-sn", "-dn"],
        !i.video ? [] : i.plain ? ["-c:v", "copy"] : ["-vf", "scale='min(1920,iw)':-2,format=yuv420p", "-c:v", "libx264", "-preset", "veryfast", "-tune", "zerolatency", "-crf", "21", "-g", "30"], ["-c:a", "aac", "-b:a", "160k", "-ac", "2", "-af", "aresample=async=1"],      // sound that is AAC already too: a stream's can't be put in a fragmented MP4 as it is
        ["-max_muxing_queue_size", "1024", "-movflags", "frag_keyframe+empty_moov+default_base_moof", "-frag_duration", "400000", "-f", "mp4", "pipe:1"]);
      const kid = run.kid = spawn(ffmpeg, args, { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
      const take = boxes((t, b) => {
        if (t === "ftyp") run.init = [Buffer.from(b)]; else if (t === "moov") { run.init.push(Buffer.from(b)); run.tracks = tracksOf(b); }
        else if (t === "moof") run.moof = Buffer.from(b);
        else if (t === "mdat" && run.moof && run.tracks) {
          const f = Object.assign({ moof: run.moof, mdat: Buffer.from(b) }, fragOf(run.moof, run.tracks)); run.moof = null; s.state = "on"; s.said = ""; run.bytes += b.length;
          const p = f.at.find((x) => x.t.pic) || f.at[0]; if (p) { const now = (Date.now() - run.t0) / 1000; const lead = p.v / p.t.scale - now; run.base = run.base == null ? lead : Math.min(lead, run.base + 0.005 * (now - run.at)); run.at = now; }      // back at once when it runs late, forward again only little by little
          if (!i.video) { run.tail.push(f); if (run.tail.length > 6) run.tail.shift(); } else if (f.key) run.tail = []; if (i.video) if (f.key || run.tail.length) run.tail.push(f); if (run.tail.length > 400) run.tail = [];      // a camera that sends a whole picture too seldom: the next one starts it again
          s.views.forEach((v) => streamGive(s, v, f)); } });
      kid.stdout.on("data", (c) => { if (s.run !== run) return; run.last = Date.now(); try { take(c); } catch (e) { run.err = String(e.message || e); streamStop(s, run); } });
      kid.stderr.on("data", (c) => { run.err = (run.err + c).slice(-2000); });
      kid.on("error", (e) => { run.err = String((e && e.message) || e); streamStop(s, run); }); kid.on("close", () => streamStop(s, run));
      run.t = setInterval(() => { if (Date.now() - run.last > STALL) { run.err = "Nothing came in for " + Math.round(STALL / 1000) + " seconds."; streamStop(s, run); } }, Math.min(1000, STALL / 2)); if (run.t.unref) run.t.unref();
    })().catch((e) => { run.err = String((e && e.message) || e); streamStop(s, run); });
  }
  function streamGive(s, v, f) {
    const run = s.run; if (!v.on) { if (!f.key) return; const p = f.at.find((x) => x.t.pic) || f.at[0]; v.zero = p ? p.v / p.t.scale : 0; v.on = true; run.init.forEach((b) => v.res.write(b)); }
    v.res.write(fragFor(f, v.zero)); v.res.write(f.mdat); if (v.res.writableLength > 48e6) { s.views.delete(v); v.res.destroy(); }      // it can't keep up: it comes back and starts afresh
  }
  function streamStop(s, run) {
    if (s.run !== run) return; s.run = null; clearInterval(run.t); if (run.kid) { try { run.kid.kill(run.bytes ? "SIGTERM" : "SIGKILL"); } catch (e) {} }
    s.state = s.views.size ? "again" : ""; s.said = run.err ? run.err.trim().split(/\r?\n/).pop().replace(/[a-z]+:\/\/\S+/gi, "the address").slice(0, 200) : ""; s.views.forEach((v) => { try { v.res.end(); } catch (e) {} }); s.views.clear();
  }
  // where a screen should be: as late in the stream as can be had without running dry, going by how it has come in
  function streamAt(id, key) {
    const s = streams.get(id), v = s && s.views && [...s.views].find((x) => x.key === key && x.on); if (!v || !s.run || s.run.base == null) return { ok: true, pos: null };
    return { ok: true, pos: Math.max(0, (Date.now() - s.run.t0) / 1000 + s.run.base - 0.35 - v.zero) };
  }
  function streamServe(id, key, req, res) {
    const s = streams.get(id); if (!s || !ffmpeg) { res.writeHead(404); return res.end("not found"); }
    if (!s.views) s.views = new Set();
    res.writeHead(200, { "Content-Type": "video/mp4", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Accept-Ranges": "none" }); if (req.method === "HEAD") return res.end();
    const v = { res, on: false, zero: 0, key }; s.views.add(v); clearTimeout(s.leave);
    res.on("close", () => { s.views.delete(v); if (!s.views.size) { clearTimeout(s.leave); s.leave = setTimeout(() => { if (!s.views.size && s.run) streamStop(s, s.run); }, LEAVE); if (s.leave.unref) s.leave.unref(); } }); res.on("error", () => {});
    if (s.run && s.run.tail.length) s.run.tail.slice().forEach((f) => streamGive(s, v, f)); else if (!s.run) streamStart(s);
  }
  const streamSays = () => ({ ok: true, able: !!ffmpeg, list: [...streams.values()].map((s) => ({ id: s.id, url: s.url, state: s.state || "", said: s.said || "", views: s.views ? s.views.size : 0, info: s.info || null })) });
  async function streamsPost(b) {
    await streamLoad();
    if (b && Array.isArray(b.list)) {
      const want = new Map(b.list.slice(0, 200).filter((x) => x && /^[a-z0-9]{4,40}$/i.test(x.id) && STREAM.test(x.url)).map((x) => [x.id, x.url])); let moved = false;
      [...streams.keys()].forEach((id) => { if (!want.has(id)) { const s = streams.get(id); if (s.run) streamStop(s, s.run); streams.delete(id); moved = true; } });
      want.forEach((u, id) => { const s = streams.get(id); if (s && s.url === u) return; if (s && s.run) { s.url = u; s.info = null; streamStop(s, s.run); } else streams.set(id, { id, url: u, info: null }); moved = true; });
      if (moved) streamKeep(); return streamSays();
    }
    if (b && b.look) return Object.assign({ ok: true }, await streamLook(String(b.look)));
    if (b && b.copy) return streamCopy(String(b.copy), b.sound === true);
    throw Object.assign(new Error("nothing to do"), { status: 400 });
  }
  // a copy of it in the bin: {state, pct, name, bytes, dur}; ask again to follow it. snd: only its sound
  function streamCopy(u, snd) {
    const at = (snd ? "s " : "v ") + u, j0 = copies.get(at); if (j0 && (j0.state === "working" || (j0.state === "ready" && fs.existsSync(fileOf(j0.name))))) return Object.assign({ ok: true }, j0);
    if (j0 && j0.state === "failed") { copies.delete(at); if (Date.now() - j0.t < 20000) return Object.assign({ ok: true }, j0); }      // why is told once; asked again after that, it is tried again
    if (!STREAM.test(u)) throw Object.assign(new Error("not a web address of a video"), { status: 400 });
    const job = { state: "working", pct: 0 }; copies.set(at, job); const tmp = fileOf(".tmp-" + crypto.randomBytes(8).toString("hex") + ".mp4");
    (async () => { const i = await streamLook(u); if (!i.dur) throw new Error("A live stream has no end, so it can't be copied."); if (i.dur > 4 * 3600) throw new Error("That is longer than four hours."); await ensureDir();
      const pic = !!i.video && !snd, ext = pic ? "mp4" : i.audio === "mp3" ? "mp3" : "m4a";
      const r = await new Promise((resolve, reject) => { let err = "", idle = 0; const kid = spawn(ffmpeg, PRE.concat(["-hide_banner", "-nostdin", "-y", "-loglevel", "error", "-nostats", "-progress", "pipe:1"], streamIn(u), ["-i", u, ...(pic ? ["-map", "0:v:0", "-map", "0:a:0?"] : ["-map", "0:a:0", "-vn"]), "-sn", "-dn"], !pic ? [] : i.plain ? ["-c:v", "copy"] : ["-vf", "format=yuv420p", "-c:v", "libx264", "-preset", "veryfast", "-crf", "19"], i.audio === "aac" || ext === "mp3" ? ["-c:a", "copy"] : ["-c:a", "aac", "-b:a", "192k"], ext === "mp3" ? ["-f", "mp3", tmp] : ["-movflags", "+faststart", "-f", "mp4", tmp]), { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
        job.kid = () => { try { kid.kill(); } catch (e) {} }; const kick = () => { clearTimeout(idle); idle = setTimeout(job.kid, PP_IDLE); }; kick();
        kid.stdout.on("data", (c) => { kick(); const t = [...String(c).matchAll(/out_time_(?:us|ms)=(\d+)/g)].pop(); if (t) job.pct = Math.max(job.pct, Math.min(99, Math.round(Number(t[1]) / 1e4 / i.dur))); }); kid.stderr.on("data", (c) => { err = (err + c).slice(-4000); }); kid.on("error", reject); kid.on("close", (code) => { clearTimeout(idle); resolve({ code, err }); }); });
      if (r.code !== 0) throw new Error("It broke off before the end. Try again."); const got = await intake(fs.createReadStream(tmp), ext, null); Object.assign(job, { state: "ready", pct: 100, name: got.name, bytes: got.bytes, dur: i.dur }); })()
      .catch((e) => { Object.assign(job, { state: "failed", t: Date.now(), error: String((e && e.message) || e) }); }).then(() => drop(tmp));
    return Object.assign({ ok: true }, job);
  }

  function close() {
    closed = true; streams.forEach((s) => { clearTimeout(s.leave); if (s.run) streamStop(s, s.run); }); copies.forEach((j) => { if (j.state === "working" && j.kid) j.kid(); });
    if (ppChild) { try { ppChild.kill(); } catch (e) {} }
    if (smChild) { try { smChild.kill(); } catch (e) {} }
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
    if (p === "/bin/remake" && method === "POST") {
      if (!gate.write(req)) { gate.deny(res, "cross-origin use of the media bin"); return true; }
      readJson(req, 50e6).then(reStart).then(ok, fail);
      return true;
    }
    if (p === "/bin/remake" && method === "GET") {
      if (!gate.read(req)) { gate.deny(res, "cross-origin use of the media bin"); return true; }
      const j = reJobs.get(String(u.query.id || "")); Promise.resolve(j ? reStatus(j) : { ok: true, state: "gone" }).then(ok, fail);
      return true;
    }
    if (p === "/bin/dirs" && method === "GET") {
      if (!gate.write(req)) { gate.deny(res, "cross-origin use of the media bin"); return true; }
      dirsAt(String(u.query.at || ""), !!u.query.texts).then(ok, fail);
      return true;
    }
    if (p === "/bin/text" && method === "GET") {
      if (!gate.write(req)) { gate.deny(res, "cross-origin use of the media bin"); return true; }
      textAt(String(u.query.at || "")).then(ok, fail);
      return true;
    }
    if (p === "/bin/watch" && method === "GET") {
      if (!gate.write(req)) { gate.deny(res, "cross-origin use of the media bin"); return true; }
      watchList().then(ok, fail);
      return true;
    }
    if (p === "/bin/watch" && method === "POST") {
      if (!gate.write(req)) { gate.deny(res, "cross-origin use of the media bin"); return true; }
      readJson(req, 64e3).then(watchPost).then(ok, fail);
      return true;
    }
    if (p === "/bin/streams" && (method === "GET" || method === "POST")) {
      if (!gate.write(req)) { gate.deny(res, "cross-origin use of the media bin"); return true; }
      if (method === "GET") streamLoad().then(() => ok(streamSays()), fail); else readJson(req, 1e6).then(streamsPost).then(ok, fail);
      return true;
    }
    if ((m = /^\/bin\/stream\/([a-z0-9]{4,40})(\/at)?$/i.exec(p)) && (method === "GET" || method === "HEAD")) {
      if (!gate.read(req)) { gate.deny(res, "cross-origin use of the media bin"); return true; }
      const key = String((u.query && u.query.v) || "").slice(0, 40), id = m[1], where = m[2];
      streamLoad().then(() => { if (where) return ok(streamAt(id, key)); gate.cors(res, req); streamServe(id, key, req, res); }, fail);
      return true;
    }
    if ((m = /^\/bin\/pp\/([0-9a-f]{64}-[a-z0-9]{2,8}\.mov)$/.exec(p)) && (method === "GET" || method === "HEAD")) {
      if (!gate.read(req)) { gate.deny(res, "cross-origin use of the media bin"); return true; }
      gate.cors(res, req);
      sendFile(path.join(ppDir, m[1]), m[1], "mov", TYPES.mov, "private, no-cache", req, res, u.query);
      return true;
    }
    if (p === "/bin/small" && method === "POST") {
      if (!gate.write(req)) { gate.deny(res, "cross-origin use of the media bin"); return true; }
      readJson(req, 64e3).then(smAsk).then(ok, fail);
      return true;
    }
    if ((m = /^\/bin\/small\/([0-9a-f]{64}\.webm)$/.exec(p)) && (method === "GET" || method === "HEAD")) {
      if (!gate.read(req)) { gate.deny(res, "cross-origin use of the media bin"); return true; }
      gate.cors(res, req);
      sendFile(path.join(smDir, m[1]), m[1], "webm", TYPES.webm, "private, max-age=86400", req, res, u.query);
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
                     /\.webm$/.test(m[1]) ? fs.promises.unlink(path.join(ppDir, ppOutName(m[1]))).catch(() => {}) : null,
                     // and the monitors' copy of it
                     /\.webm$/.test(m[1]) ? fs.promises.unlink(path.join(smDir, m[1])).catch(() => {}).then(() => { smJobs.delete(m[1]); }) : null])
          .then(() => ok({ ok: true }), fail);
        return true;
      }
    }
    res.writeHead(404); res.end("not found");
    return true;
  }

  return { handle, dir, list, intake, ownGet, pull, push, makeZip, ppStart, ppCheck, smAsk, webStart, webCheck, watchList, watchPost, dirsAt, textAt, streamsPost, streamSays, close, PART, ffmpeg, flow: (file) => flowOf(ffmpeg, file) };
}

module.exports = { createMediaBin, defaultDir, partsFor, safeName, findFfmpeg, pourFile, readJson, PART, TYPES, PP_KEEP };
