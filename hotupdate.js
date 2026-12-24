/* ============================================================================
   Lower Thirds Engine — hot updates (no installer)
   ----------------------------------------------------------------------------
   Almost every release changes only the app's own page and server: lt.html, the
   relay, the Media bin's store, the looks and the OBS scenes. None of those need
   an installer. So a release also publishes:
     lt-hot.json              which version, which "shell" it runs on, and a hash of
                              every file (built by tools/hot-bundle.js)
     lt-hot-<version>.bin     those files, gzipped
   and the app fetches them itself (a megabyte or two), checks every hash, keeps
   them in its own data folder (<userData>/hot/<version>/), and loads the relay and
   lt.html from there the next time it starts. "Restart now" in the banner is the
   whole update: no installer, no dragging to Applications.

   THE SHELL. The parts that can't change this way - main.js, preload.js, sdi.js,
   macupdate.js, this file, the dependencies and Electron itself - are hashed into a
   "shell id". A release whose shell id matches the running app's goes in hot; one
   that changes the shell goes the long way (the Windows installer, or the Mac's own
   in-place swap in macupdate.js).

   A NEW VERSION THAT WON'T START. The first start on a new version is a trial: until
   main.js sees the console come up and calls confirm(), the version is "trying". If
   the app dies or the console never appears, the next start (or rollback() right
   away) marks it bad and goes back to the version that last worked, and a bad
   version is never fetched again.

   Plain Node: test/hot_update_test.js drives all of it against a local server.
   ========================================================================== */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const zlib = require("zlib");
const mac = require("./macupdate");          // request(), isNewer(), parseVersion(), OWNER/REPO

const MANIFEST = "lt-hot.json";
const FORMAT = 1;
function bundleName(version) { return "lt-hot-" + version + ".bin"; }

// What the shell id is made of. A change to any of these needs a real install.
const SHELL_FILES = ["main.js", "preload.js", "sdi.js", "macupdate.js", "hotupdate.js", "displays.js", "keypass.js", "wins.js", "revive.js", "capture.js", "textmenu.js", "menus.js"];
// What a hot bundle may carry. Anything else in a bundle is refused.
const HOT_FILES = ["lt.html", "relay.js", "mediabin.js", "cast.js", "ndi.js"];
const HOT_DIRS = ["looks/", "overlays/"];
const REQUIRED = ["lt.html", "relay.js", "mediabin.js", "cast.js", "ndi.js"];
const MAX_BUNDLE = 64 * 1024 * 1024;

const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

/* ---------------- the shell id ---------------- */
// Stable JSON (sorted keys), so the same dependencies hash the same on every machine.
function stable(v) {
  if (Array.isArray(v)) return "[" + v.map(stable).join(",") + "]";
  if (v && typeof v === "object") return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + stable(v[k])).join(",") + "}";
  return JSON.stringify(v === undefined ? null : v);
}
// root: the folder holding main.js etc. (the app's asar, or the checkout).
// electron: the Electron version (process.versions.electron at run time; the
// installed electron package's version when tools/hot-bundle.js builds a release).
// Line endings are normalised: a Windows checkout gives the same id as a Mac one.
function shellId({ root, electron }) {
  const h = crypto.createHash("sha256");
  h.update("lt-shell/1\n");
  h.update("electron:" + String(electron || "") + "\n");
  let deps = {};
  try { deps = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).dependencies || {}; } catch (e) {}
  h.update("deps:" + stable(deps) + "\n");
  for (const f of SHELL_FILES) {
    let txt = "";
    try { txt = fs.readFileSync(path.join(root, f), "utf8"); } catch (e) { txt = "<missing>"; }
    h.update(f + "\n" + txt.replace(/\r\n/g, "\n") + "\n");
  }
  return h.digest("hex");
}

/* ---------------- what may be in a bundle ---------------- */
function hotPathOk(p) {
  if (typeof p !== "string" || !p || p.length > 200) return false;
  if (!/^[A-Za-z0-9._\-/]+$/.test(p)) return false;
  if (p.split("/").some((s) => s === "" || s === "." || s === "..")) return false;
  if (HOT_FILES.indexOf(p) >= 0) return true;
  return HOT_DIRS.some((d) => p.indexOf(d) === 0) && !/\/plates\//.test(p);
}
// The files a release ships hot, from a checkout (tools/hot-bundle.js).
function listHotFiles(root) {
  const out = HOT_FILES.filter((f) => fs.existsSync(path.join(root, f)));
  const walk = (rel) => {
    let ents = [];
    try { ents = fs.readdirSync(path.join(root, rel), { withFileTypes: true }); } catch (e) { return; }
    ents.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const e of ents) {
      const r = rel + e.name;
      if (e.isDirectory()) walk(r + "/");
      else if (e.isFile() && hotPathOk(r)) out.push(r);
    }
  };
  HOT_DIRS.forEach(walk);
  return out;
}

/* ---------------- build (release side) ---------------- */
// -> { manifest, bundle: Buffer }
function buildBundle({ root, version, electron }) {
  if (!mac.parseVersion(version)) throw new Error("bad version " + version);
  const files = listHotFiles(root);
  REQUIRED.forEach((f) => { if (files.indexOf(f) < 0) throw new Error("missing " + f); });
  const hashes = {};
  const entries = files.map((f) => {
    const data = fs.readFileSync(path.join(root, f));
    hashes[f] = sha256(data);
    return { path: f, data: data.toString("base64") };
  });
  const bundle = zlib.gzipSync(Buffer.from(JSON.stringify({ format: FORMAT, version, files: entries })), { level: 9 });
  const manifest = {
    format: FORMAT, version,
    shell: shellId({ root, electron }), electron: String(electron || ""),
    bundle: { name: bundleName(version), size: bundle.length, sha256: sha256(bundle) },
    files: hashes,
  };
  return { manifest, bundle };
}

/* ---------------- unpack + check (app side) ---------------- */
// Every check a bundle has to pass before a byte of it is written. Throws on any doubt.
function unpack(manifest, bundle) {
  if (!manifest || manifest.format !== FORMAT) throw new Error("Unknown update format");
  if (!Buffer.isBuffer(bundle)) throw new Error("No update data");
  if (manifest.bundle && manifest.bundle.size !== bundle.length) throw new Error("Update download is the wrong size");
  if (!manifest.bundle || sha256(bundle) !== manifest.bundle.sha256) throw new Error("Update download doesn't match its checksum");
  let doc;
  try { doc = JSON.parse(zlib.gunzipSync(bundle, { maxOutputLength: 4 * MAX_BUNDLE }).toString("utf8")); }
  catch (e) { throw new Error("Update download is damaged"); }
  if (!doc || doc.format !== FORMAT || doc.version !== manifest.version || !Array.isArray(doc.files)) throw new Error("Update download is for another version");
  const want = manifest.files || {};
  const seen = {};
  const files = doc.files.map((e) => {
    if (!e || !hotPathOk(e.path) || seen[e.path]) throw new Error("Update carries a file it shouldn't: " + (e && e.path));
    seen[e.path] = true;
    const data = Buffer.from(String(e.data || ""), "base64");
    if (!want[e.path] || sha256(data) !== want[e.path]) throw new Error("Update file doesn't match its checksum: " + e.path);
    return { path: e.path, data };
  });
  Object.keys(want).forEach((p) => { if (!seen[p]) throw new Error("Update is missing " + p); });
  REQUIRED.forEach((p) => { if (!seen[p]) throw new Error("Update is missing " + p); });
  return files;
}

/* ---------------- the hot folder and its state ----------------
   <dir>/state.json   { active, pending, trying, bad: [] }
   <dir>/<version>/   the files, plus .hot.json (the manifest they came with)          */
function readState(dir) {
  let s = {};
  try { s = JSON.parse(fs.readFileSync(path.join(dir, "state.json"), "utf8")) || {}; } catch (e) {}
  return { active: s.active || null, pending: s.pending || null, trying: s.trying || null, bad: Array.isArray(s.bad) ? s.bad.slice(-20) : [] };
}
function writeState(dir, s) {
  fs.mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, "state.json.tmp");
  fs.writeFileSync(tmp, JSON.stringify(s, null, 2));
  fs.renameSync(tmp, path.join(dir, "state.json"));
}
function rmrf(p) { try { fs.rmSync(p, { recursive: true, force: true }); } catch (e) {} }

// Write a checked bundle to <dir>/<version>/ (via a temp folder, so a half-written
// version is never picked) and make it the one to start next time.
function stage(dir, manifest, files) {
  fs.mkdirSync(dir, { recursive: true });
  const v = manifest.version;
  const tmp = path.join(dir, "." + v + ".tmp-" + process.pid + "-" + Date.now());
  rmrf(tmp);
  for (const f of files) {
    const dest = path.join(tmp, ...f.path.split("/"));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, f.data);
  }
  fs.writeFileSync(path.join(tmp, ".hot.json"), JSON.stringify(manifest));
  const final = path.join(dir, v);
  rmrf(final);
  fs.renameSync(tmp, final);
  const s = readState(dir);
  s.pending = v;
  writeState(dir, s);
  return final;
}

// Is <dir>/<version> a complete version for this shell, newer than the files the app
// shipped with? (After a full install of a newer version, the old hot folders lose.)
function usable(dir, version, { shell, bundledVersion }) {
  if (!version || !mac.parseVersion(version)) return false;
  if (!mac.isNewer(version, bundledVersion)) return false;
  const vd = path.join(dir, version);
  let m = null;
  try { m = JSON.parse(fs.readFileSync(path.join(vd, ".hot.json"), "utf8")); } catch (e) { return false; }
  if (!m || m.version !== version || m.shell !== shell) return false;
  return REQUIRED.every((f) => { try { return fs.statSync(path.join(vd, f)).isFile(); } catch (e) { return false; } });
}

// At start-up: which files to run. -> { dir, version, trial } or null (the shipped files).
function pickAtBoot({ dir, shell, bundledVersion }) {
  const s = readState(dir);
  let changed = false;
  // A trial that never confirmed: the app died (or was killed) on that version.
  if (s.trying) {
    if (s.bad.indexOf(s.trying) < 0) s.bad.push(s.trying);
    if (s.pending === s.trying) s.pending = null;
    if (s.active === s.trying) s.active = null;
    s.trying = null; changed = true;
  }
  let pick = null;
  if (s.pending && s.bad.indexOf(s.pending) < 0 && usable(dir, s.pending, { shell, bundledVersion })) {
    pick = { dir: path.join(dir, s.pending), version: s.pending, trial: true };
    s.trying = s.pending; changed = true;
  } else {
    if (s.pending) { s.pending = null; changed = true; }
    if (s.active && usable(dir, s.active, { shell, bundledVersion })) {
      pick = { dir: path.join(dir, s.active), version: s.active, trial: false };
    } else if (s.active) { s.active = null; changed = true; }
  }
  if (changed) { try { writeState(dir, s); } catch (e) {} }
  return pick;
}

// The console came up on the trial version: it is now the one that works. Older
// folders are removed (keeping the confirmed one and anything newer waiting).
function confirm(dir) {
  const s = readState(dir);
  if (s.trying) {
    s.active = s.trying;
    if (s.pending === s.trying) s.pending = null;
    s.trying = null;
    writeState(dir, s);
  }
  prune(dir, s);
  return s.active;
}
// The trial version didn't come up: never use it again.
function rollback(dir, version) {
  const s = readState(dir);
  const v = version || s.trying;
  if (v && s.bad.indexOf(v) < 0) s.bad.push(v);
  if (s.trying === v) s.trying = null;
  if (s.pending === v) s.pending = null;
  if (s.active === v) s.active = null;
  writeState(dir, s);
  if (v) rmrf(path.join(dir, v));
  return s;
}
function prune(dir, s) {
  s = s || readState(dir);
  let ents = [];
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
  for (const e of ents) {
    if (!e.isDirectory()) continue;
    if (e.name === s.active || e.name === s.pending || e.name === s.trying) continue;
    rmrf(path.join(dir, e.name));
  }
}

/* ---------------- check + download ----------------
   -> { kind: "current" }                  nothing newer
      { kind: "ready", version }           staged: applies on the next start
      { kind: "full", version }            newer, but it changes the shell: install it
      { kind: "bad", version }             newer, but it failed to start here before
      { kind: "none" }                     the release has no hot files (an older one)
   Throws on a network or checksum failure.                                           */
async function check({ dir, shell, current, source, onProgress, timeout = 30000 }) {
  source = source || {};
  const root = (source.base || "https://github.com") + "/" + (source.owner || mac.OWNER) + "/" + (source.repo || mac.REPO) + "/releases";
  const res = await mac.request(root + "/latest/download/" + MANIFEST, { timeout });
  if (res.statusCode === 404) { res.resume(); return { kind: "none" }; }
  if (res.statusCode !== 200) { res.resume(); throw new Error("Update check failed (HTTP " + res.statusCode + ")"); }
  const body = await readAll(res, 4 * 1024 * 1024);
  let m;
  try { m = JSON.parse(body.toString("utf8")); } catch (e) { throw new Error("Update check: unreadable " + MANIFEST); }
  if (!m || !mac.parseVersion(m.version)) throw new Error("Update check: no version in " + MANIFEST);
  if (!mac.isNewer(m.version, current)) return { kind: "current", version: m.version };
  if (m.shell !== shell) return { kind: "full", version: m.version };
  const s = readState(dir);
  if (s.bad.indexOf(m.version) >= 0) return { kind: "bad", version: m.version };
  // Already fetched (a restart hasn't happened yet): nothing to download.
  if (s.pending === m.version && usable(dir, m.version, { shell, bundledVersion: "0.0.0" })) return { kind: "ready", version: m.version };
  if (!m.bundle || !m.bundle.name || !(m.bundle.size > 0) || m.bundle.size > MAX_BUNDLE) throw new Error("Update check: bad bundle entry");
  const url = root + "/download/v" + encodeURIComponent(m.version) + "/" + encodeURIComponent(m.bundle.name);
  const bres = await mac.request(url, { timeout });
  if (bres.statusCode !== 200) { bres.resume(); throw new Error("Update download failed (HTTP " + bres.statusCode + ")"); }
  const data = await readAll(bres, MAX_BUNDLE, m.bundle.size, onProgress);
  const files = unpack(m, data);
  stage(dir, m, files);
  return { kind: "ready", version: m.version };
}
function readAll(res, limit, total, onProgress) {
  return new Promise((resolve, reject) => {
    const chunks = []; let got = 0, last = -1;
    res.on("data", (c) => {
      got += c.length;
      if (got > limit) { res.destroy(new Error("Update download too large")); return; }
      chunks.push(c);
      if (onProgress && total) { const p = Math.min(100, Math.floor(got * 100 / total)); if (p !== last) { last = p; try { onProgress(p); } catch (e) {} } }
    });
    res.on("end", () => resolve(Buffer.concat(chunks)));
    res.on("error", reject);
    res.on("aborted", () => reject(new Error("Update download interrupted")));
  });
}

module.exports = {
  MANIFEST, FORMAT, SHELL_FILES, HOT_FILES, HOT_DIRS, bundleName,
  shellId, hotPathOk, listHotFiles, buildBundle, unpack,
  readState, writeState, stage, usable, pickAtBoot, confirm, rollback, prune, check,
};
