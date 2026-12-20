#!/usr/bin/env node
/* Builds a release's hot-update files (see hotupdate.js):
     <out>/lt-hot.json              version, shell id, a hash of every file
     <out>/lt-hot-<version>.bin     lt.html, the relay, the Media bin's store, looks, OBS scenes
   The release workflow runs it and uploads both with the installers. The app checks
   lt-hot.json; when its shell id matches the running app's, the app takes the .bin
   and restarts into it, with no installer.

   usage: node tools/hot-bundle.js [out-dir]        (default: release/)
          node tools/hot-bundle.js --verify <app.asar>
   The Electron version in the shell id is the installed electron package's: the same
   one electron-builder packs into the installers.
   --verify checks that a built app (its app.asar) has the shell id this checkout's
   bundle names. If it didn't, every copy of that app would read each later release
   as "changes the shell" and take the installer path: CI runs it on both builds. */
const fs = require("fs");
const path = require("path");
const hot = require("../hotupdate");

const ROOT = path.join(__dirname, "..");
const out = path.resolve(process.argv[2] || path.join(ROOT, "release"));
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));

function electronVersion() {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, "node_modules", "electron", "package.json"), "utf8")).version; }
  catch (e) {}
  const spec = String((pkg.devDependencies || {}).electron || "");
  const v = spec.replace(/^[~^=v]+/, "");
  if (!/^\d+\.\d+\.\d+/.test(v)) throw new Error("can't tell the Electron version (run npm ci first)");
  return v;
}

const electron = electronVersion();

if (process.argv[2] === "--verify") {
  const asarFile = path.resolve(process.argv[3] || "");
  const asar = require("@electron/asar");
  const tmp = fs.mkdtempSync(path.join(require("os").tmpdir(), "lt-shell-"));
  try {
    for (const f of hot.SHELL_FILES.concat(["package.json"])) {
      let data;
      try { data = asar.extractFile(asarFile, f); }
      catch (e) { console.error("::error::" + f + " is not in " + asarFile); process.exit(1); }
      fs.writeFileSync(path.join(tmp, f), data);
    }
    const built = hot.shellId({ root: tmp, electron });
    const want = hot.shellId({ root: ROOT, electron });
    if (built !== want) {
      console.error("::error::The built app's shell id (" + built.slice(0, 12) + ") is not this checkout's (" + want.slice(0, 12) +
        "): hot updates would never apply to it. Is a shell file changed by the build?");
      process.exit(1);
    }
    console.log("shell id " + want.slice(0, 12) + " (Electron " + electron + "): the built app matches; hot updates apply to it");
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  process.exit(0);
}

const { manifest, bundle } = hot.buildBundle({ root: ROOT, version: pkg.version, electron });
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, manifest.bundle.name), bundle);
fs.writeFileSync(path.join(out, hot.MANIFEST), JSON.stringify(manifest, null, 2) + "\n");
console.log("hot update " + manifest.version + ": " + Object.keys(manifest.files).length + " files, " +
  (bundle.length / 1048576).toFixed(2) + " MB, shell " + manifest.shell.slice(0, 12) + " (Electron " + electron + ")");
console.log("  " + path.join(out, hot.MANIFEST));
console.log("  " + path.join(out, manifest.bundle.name));
