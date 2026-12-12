/* ============================================================================
   Lower Thirds Engine — Mac updates
   ----------------------------------------------------------------------------
   Windows updates itself through electron-updater. The Mac app can't use it:
   Squirrel.Mac only installs an update signed by the same Apple Developer ID as
   the running app, and this app is ad-hoc signed (there is no paid Apple
   account behind it). So on a Mac the app does the update in three steps:
     1) checks GitHub for a newer release that carries a Mac .dmg,
     2) downloads that .dmg in the background into the app's own support folder,
     3) on "Install", opens the installer window and closes itself, and the
        operator drags the new app onto Applications (Replace).
   The app downloads the file itself (a browser would mark it as quarantined), so the
   updated app opens straight away, without the "Open Anyway" step the first install needed.

   Plain Node (http/https/fs): test/mac_update_test.js drives it against a local
   server, and main.js only calls it on macOS.
   ========================================================================== */

const fs = require("fs");
const path = require("path");
const http = require("http");
const https = require("https");

const OWNER = "mrlegacy29";
const REPO = "lower-thirds-engine";
const BASE = "https://github.com";
const UA = "Lower-Thirds-Engine-updater";

// Must match build.mac.artifactName in package.json ("Lower-Thirds-Engine-${version}-mac.${ext}").
function dmgName(version) { return "Lower-Thirds-Engine-" + version + "-mac.dmg"; }

/* ---------------- versions ---------------- */
function parseVersion(v) {
  const m = String(v == null ? "" : v).trim().replace(/^v/i, "").match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/);
  return m ? { nums: [+m[1], +m[2], +m[3]], pre: m[4] || "" } : null;
}
// true when `candidate` is a later version than `current`. A pre-release
// (1.9.0-beta) sorts before its release (1.9.0); anything unparsable is never newer.
function isNewer(candidate, current) {
  const a = parseVersion(candidate), b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a.nums[i] !== b.nums[i]) return a.nums[i] > b.nums[i];
  if (a.pre === b.pre) return false;
  if (!a.pre) return true;        // 1.9.0 > 1.9.0-beta
  if (!b.pre) return false;
  return a.pre > b.pre;
}

/* ---------------- http ---------------- */
// One request. With follow (the default) it follows redirects, as a release download
// needs: GitHub sends it on to its file host. follow:false hands back the redirect itself.
function request(url, { method = "GET", headers = {}, follow = true, maxRedirects = 6, timeout = 30000 } = {}) {
  return new Promise((resolve, reject) => {
    let u;
    try { u = new URL(url); } catch (e) { reject(new Error("Bad update URL: " + url)); return; }
    const lib = u.protocol === "https:" ? https : u.protocol === "http:" ? http : null;
    if (!lib) { reject(new Error("Unsupported update URL: " + url)); return; }
    const req = lib.request(u, { method, headers: Object.assign({ "User-Agent": UA }, headers) }, (res) => {
      const code = res.statusCode || 0;
      if (follow && [301, 302, 303, 307, 308].includes(code) && res.headers.location) {
        res.resume();
        if (maxRedirects <= 0) { reject(new Error("Too many redirects fetching " + url)); return; }
        const next = new URL(res.headers.location, u).toString();
        resolve(request(next, { method: code === 303 ? "GET" : method, headers, follow, maxRedirects: maxRedirects - 1, timeout }));
        return;
      }
      resolve(res);
    });
    // Idle timeout: a dropped church network must fail the check, not hang it forever.
    req.setTimeout(timeout, () => req.destroy(new Error("Update server timed out")));
    req.on("error", reject);
    req.end();
  });
}
const isRedirect = (code) => [301, 302, 303, 307, 308].includes(code);

function readBody(res, limit = 256 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    res.on("data", (c) => { size += c.length; if (size > limit) { res.destroy(new Error("Response too large")); return; } chunks.push(c); });
    res.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    res.on("error", reject);
  });
}

/* ---------------- check ---------------- */
// The newest published release, and whether it has a Mac .dmg:
//   { version, tag, page, url }   (url is null when the release has no Mac build)
// Uses github.com rather than api.github.com, which allows only 60 unauthenticated
// calls an hour. github.com answers /releases/latest with a redirect to the release's
// tag, so read the tag off the redirect; a JSON answer (tag_name) is accepted as well.
async function latest({ base = BASE, owner = OWNER, repo = REPO, timeout } = {}) {
  const root = base + "/" + owner + "/" + repo + "/releases";
  const res = await request(root + "/latest", { headers: { Accept: "application/json" }, follow: false, timeout });
  let tag = "";
  if (isRedirect(res.statusCode)) {
    res.resume();
    const m = /\/releases\/tag\/([^/?#]+)/.exec(String(res.headers.location || ""));
    if (m) tag = decodeURIComponent(m[1]);
  } else {
    const body = await readBody(res);
    if (res.statusCode !== 200) throw new Error("Update check failed (HTTP " + res.statusCode + ")");
    try { tag = String(JSON.parse(body).tag_name || ""); } catch (e) {}
  }
  const version = tag.replace(/^v/i, "");
  if (!parseVersion(version)) throw new Error("Update check: no release version found");
  const page = root + "/tag/" + encodeURIComponent(tag);
  const url = root + "/download/" + encodeURIComponent(tag) + "/" + dmgName(version);
  // The Windows build publishes a release even if the Mac build failed. Then there is
  // nothing for a Mac to install: report no url, and the app stays quiet.
  // Don't follow the redirect: GitHub's file host refuses HEAD on the signed link (401).
  const head = await request(url, { method: "HEAD", follow: false, timeout });
  head.resume();
  if (head.statusCode === 404) return { version, tag, page, url: null };
  if (head.statusCode !== 200 && !isRedirect(head.statusCode)) {
    throw new Error("Update check failed (HTTP " + head.statusCode + " for the Mac download)");
  }
  return { version, tag, page, url };
}

/* ---------------- download ---------------- */
// Saves the release's .dmg into `dir` and resolves to its path. Re-uses a finished
// download of the same file (so a relaunch doesn't fetch it again) and clears out
// older ones. onProgress(percent) is called as the whole percent changes.
async function download(rel, dir, { onProgress, timeout = 60000 } = {}) {
  if (!rel || !rel.url) throw new Error("No Mac download in this release");
  const name = dmgName(rel.version);
  fs.mkdirSync(dir, { recursive: true });
  const dest = path.join(dir, name);
  for (const f of fs.readdirSync(dir)) {
    if (f !== name && /\.(dmg|part)$/i.test(f)) { try { fs.unlinkSync(path.join(dir, f)); } catch (e) {} }
  }
  const res = await request(rel.url, { timeout });
  if (res.statusCode !== 200) { res.resume(); throw new Error("Download failed (HTTP " + res.statusCode + ")"); }
  const total = +res.headers["content-length"] || 0;
  if (total && fs.existsSync(dest) && fs.statSync(dest).size === total) {
    res.destroy();
    if (onProgress) onProgress(100);
    return dest;
  }
  const part = dest + ".part";
  await new Promise((resolve, reject) => {
    const out = fs.createWriteStream(part);
    let got = 0, last = -1, settled = false;
    const fail = (e) => {
      if (settled) return; settled = true;
      try { res.destroy(); } catch (x) {}
      out.destroy();
      out.once("close", () => { try { fs.unlinkSync(part); } catch (x) {} reject(e); });
    };
    res.on("data", (c) => {
      got += c.length;
      if (onProgress && total) { const p = Math.min(100, Math.floor(got * 100 / total)); if (p !== last) { last = p; onProgress(p); } }
    });
    res.on("error", fail);
    res.on("aborted", () => fail(new Error("Download interrupted")));
    out.on("error", fail);
    out.on("finish", () => {
      if (settled) return;
      if (total && got !== total) { fail(new Error("Download incomplete (" + got + " of " + total + " bytes)")); return; }
      settled = true; resolve();
    });
    res.pipe(out);
  });
  fs.renameSync(part, dest);
  return dest;
}

/* ---------------- controller ---------------- */
// The update steps main.js runs on a Mac, kept here (with Electron passed in) so the test
// suite can drive them. It reports the same banner states electron-updater gives Windows
// (checking, available, downloading, ready, current, error); "manual: true" tells the
// banner that Install opens an installer instead of applying the update itself.
//   o.currentVersion()  o.isPackaged()  o.dir()   the running app and where to save
//   o.setState(state)                             push a state to the banner
//   o.openPath(file) -> Promise<"" | error text>  Electron's shell.openPath
//   o.quit()  o.onReady(ready)  o.source          quit the app; download done; {base,owner,repo}
function controller(o) {
  let busy = false, announce = false;
  let ready = null;                                  // { version, file } once the .dmg is on disk
  const set = (s) => { try { o.setState(s); } catch (e) {} };

  async function check(manual) {
    announce = announce || !!manual;                 // a manual check during a background one still gets its answer
    if (!o.isPackaged()) {
      // `npm start` on a Mac: don't download real releases into a dev checkout.
      set({ status: "error", message: "Updater not available in dev mode.", quiet: !announce });
      announce = false; return;
    }
    if (busy) return;
    if (ready) { announce = false; set({ status: "ready", newVersion: ready.version, manual: true }); return; }
    busy = true;
    set({ status: "checking" });
    try {
      const rel = await latest(o.source || {});
      // A newest release with no .dmg (its Mac build failed) counts as up to date.
      if (!rel.url || !isNewer(rel.version, o.currentVersion())) { set({ status: "current", announce }); return; }
      set({ status: "available", newVersion: rel.version, manual: true });
      const file = await download(rel, o.dir(), {
        onProgress: (percent) => set({ status: "downloading", percent, newVersion: rel.version, manual: true }),
      });
      ready = { version: rel.version, file };
      if (o.onReady) { try { o.onReady(ready); } catch (e) {} }
      set({ status: "ready", newVersion: rel.version, manual: true });
    } catch (e) {
      set({ status: "error", message: String((e && e.message) || e), quiet: !announce });
    } finally {
      busy = false; announce = false;
    }
  }

  // Open the downloaded installer (Finder mounts it and shows the drag-to-Applications
  // window), then quit: Finder won't replace an app that is still running.
  async function install() {
    if (!ready) return false;
    let err = "";
    try { err = await o.openPath(ready.file); } catch (e) { err = String((e && e.message) || e); }
    if (err) {
      ready = null;                                  // gone or unreadable: the next check fetches it again
      set({ status: "error", message: "Couldn't open the installer: " + err });
      return false;
    }
    setTimeout(() => o.quit(), o.quitDelay == null ? 1500 : o.quitDelay);
    return true;
  }

  return { check, install, get ready() { return ready; } };
}

module.exports = { OWNER, REPO, dmgName, parseVersion, isNewer, request, latest, download, controller };
