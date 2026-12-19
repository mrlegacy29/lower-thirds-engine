#!/usr/bin/env node
/* ============================================================================
   Fetch the ffmpeg the desktop app ships, for the Media bin's
   "Download for ProPresenter" (a transparent WebM -> HAP Alpha .mov, see
   mediabin.js). ProPresenter keeps transparency only for HAP Alpha or ProRes
   4444, so the app converts on the PC that downloads.

     node tools/fetch-ffmpeg.js            this computer's platform
     node tools/fetch-ffmpeg.js win|mac    a given one (mac needs `lipo`, so a Mac)

   Writes vendor/ffmpeg/<win|mac>/ (git-ignored), which electron-builder copies
   into the app's resources folder (package.json build.win/mac.extraResources):
     ffmpeg[.exe]   the program
     LICENSE.txt    GNU GPL v3, the build's licence
     SOURCE.txt     which build this is and where its source code is
   Every download is pinned by SHA-256 and kept in .cache/ffmpeg/, so a second run
   is offline. Both builds are GPL v3 with nothing "nonfree" in them (that would
   make them unlawful to hand out), and both have the two parts the conversion
   needs: libvpx (reads VP9 *with* its alpha) and libsnappy (the HAP encoder).

   To move to newer builds: change the URLs and hashes below, run this, then
   `npm test` (test/propresenter_export_test.js converts a real transparent clip
   with whatever is in vendor/ffmpeg/ for this platform).
   ========================================================================== */
"use strict";
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const crypto = require("crypto");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const CACHE = path.join(ROOT, ".cache", "ffmpeg");
const OUT = path.join(ROOT, "vendor", "ffmpeg");

const BUILDS = {
  // FFmpeg 9.1, Windows x64, gyan.dev "full" build (the "essentials" one has no libsnappy,
  // so no HAP encoder). GitHub-hosted, so the URL stays put.
  win: {
    exe: "ffmpeg.exe",
    zips: [{
      url: "https://github.com/GyanD/codexffmpeg/releases/download/9.1/ffmpeg-9.1-full_build.zip",
      sha256: "f9a83be8f97b8989a223a15e4af234accd0842bacf7c126af5a3aae759785e48",
      take: {
        "ffmpeg-9.1-full_build/bin/ffmpeg.exe": "ffmpeg.exe",
        "ffmpeg-9.1-full_build/LICENSE": "LICENSE.txt",
        "ffmpeg-9.1-full_build/README.txt": "BUILD-README.txt",
      },
    }],
    source: [
      "Build:  FFmpeg 9.1, Windows x64, static \"full\" build by gyan.dev (https://www.gyan.dev/ffmpeg/builds/)",
      "        downloaded from https://github.com/GyanD/codexffmpeg/releases/tag/9.1",
      "Source: FFmpeg 9.1 - https://ffmpeg.org/releases/ffmpeg-9.1.tar.xz",
      "        (the build's own note names the exact commit: https://github.com/FFmpeg/FFmpeg/commit/74e4393595)",
      "        Every library built into it, with its version and source, is listed in BUILD-README.txt.",
    ],
  },
  // FFmpeg 9.1, macOS, Martin Riedl's static builds: one for Apple Silicon, one for Intel,
  // joined here into one universal file (the app itself is universal).
  mac: {
    exe: "ffmpeg",
    zips: [{
      url: "https://ffmpeg.martin-riedl.de/download/macos/arm64/1795207104_9.1/ffmpeg.zip",
      sha256: "1f66e9a690a7f1c9e60b012379f8869c11818d1797f45b21dbb2f2564ba61ae1",
      cacheAs: "ffmpeg-9.1-macos-arm64.zip",
      take: { "ffmpeg": "ffmpeg-arm64" },
    }, {
      url: "https://ffmpeg.martin-riedl.de/download/macos/amd64/1795212433_9.1/ffmpeg.zip",
      sha256: "35b3d82cccc2c1d644d49d15f5e57eb913a08ef68f798042c90eecec62c51f1e",
      cacheAs: "ffmpeg-9.1-macos-amd64.zip",
      take: { "ffmpeg": "ffmpeg-x86_64" },
    }],
    licence: path.join(__dirname, "ffmpeg-GPLv3.txt"),
    universal: ["ffmpeg-arm64", "ffmpeg-x86_64"],
    source: [
      "Build:  FFmpeg 9.1, macOS static builds by Martin Riedl (https://ffmpeg.martin-riedl.de/),",
      "        Apple Silicon (arm64) and Intel (amd64), joined into this one universal file with lipo.",
      "        https://ffmpeg.martin-riedl.de/download/macos/arm64/1795207104_9.1/ffmpeg.zip",
      "        https://ffmpeg.martin-riedl.de/download/macos/amd64/1795212433_9.1/ffmpeg.zip",
      "Source: FFmpeg 9.1 - https://ffmpeg.org/releases/ffmpeg-9.1.tar.xz",
      "        The build scripts, which fetch every library's source: https://gitlab.com/martinr92/ffmpeg",
      "        Library versions: https://ffmpeg.martin-riedl.de/download/macos/arm64/1795207104_9.1/versions.txt",
    ],
  },
};

function sha256(buf) { return crypto.createHash("sha256").update(buf).digest("hex"); }

async function download(z) {
  const name = z.cacheAs || path.basename(new URL(z.url).pathname);
  const file = path.join(CACHE, name);
  if (fs.existsSync(file)) {
    const buf = fs.readFileSync(file);
    if (sha256(buf) === z.sha256) { console.log("  have " + name); return buf; }
    console.log("  " + name + " in the cache is not the pinned file - downloading it again");
  }
  console.log("  downloading " + z.url);
  let buf = null, last = null;
  for (let i = 0; i < 4 && !buf; i++) {
    try {
      const r = await fetch(z.url, { redirect: "follow", headers: { "User-Agent": "LowerThirdsEngine-build" } });
      if (!r.ok) throw new Error("HTTP " + r.status + " for " + z.url);
      buf = Buffer.from(await r.arrayBuffer());
    } catch (e) { last = e; await new Promise(res => setTimeout(res, 2000 * (i + 1))); }
  }
  if (!buf) throw last;
  const got = sha256(buf);
  if (got !== z.sha256) throw new Error(name + " is not the pinned file (SHA-256 " + got + ", expected " + z.sha256 + ")");
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(file, buf);
  return buf;
}

// Read named files out of a .zip held in memory: the central directory says where each
// entry is and how big; stored (0) and deflated (8) entries, checked against their CRC.
function unzip(buf, wanted) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("not a zip file");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = {};
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("broken zip directory");
    const method = buf.readUInt16LE(p + 10), crc = buf.readUInt32LE(p + 16);
    const csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24);
    const nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nlen);
    p += 46 + nlen + xlen + clen;
    if (!Object.prototype.hasOwnProperty.call(wanted, name)) continue;
    if (csize === 0xFFFFFFFF || usize === 0xFFFFFFFF || local === 0xFFFFFFFF) throw new Error(name + ": ZIP64 entries are not handled");
    if (buf.readUInt32LE(local) !== 0x04034b50) throw new Error(name + ": broken zip entry");
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + csize);
    const data = method === 0 ? Buffer.from(raw) : method === 8 ? zlib.inflateRawSync(raw) : null;
    if (!data) throw new Error(name + ": unsupported zip method " + method);
    if (data.length !== usize || (zlib.crc32(data) >>> 0) !== crc) throw new Error(name + ": damaged in the zip");
    out[name] = data;
  }
  for (const k of Object.keys(wanted)) if (!out[k]) throw new Error("the zip has no " + k);
  return out;
}

async function fetchFor(plat) {
  const b = BUILDS[plat];
  if (!b) throw new Error("platform must be win or mac, not " + plat);
  const dir = path.join(OUT, plat);
  const stamp = b.zips.map(z => z.sha256).join("\n") + "\n";
  const stampFile = path.join(dir, ".pinned");
  if (fs.existsSync(path.join(dir, b.exe)) && fs.existsSync(stampFile) && fs.readFileSync(stampFile, "utf8") === stamp) {
    console.log("ffmpeg for " + plat + " is already in " + path.relative(ROOT, dir));
    return dir;
  }
  console.log("ffmpeg for " + plat + ":");
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  for (const z of b.zips) {
    const files = unzip(await download(z), z.take);
    for (const [from, to] of Object.entries(z.take)) fs.writeFileSync(path.join(dir, to), files[from], { mode: /\.txt$/.test(to) ? 0o644 : 0o755 });
  }
  if (b.universal) {
    const parts = b.universal.map(f => path.join(dir, f));
    execFileSync("lipo", ["-create", "-output", path.join(dir, b.exe)].concat(parts), { stdio: "inherit" });
    parts.forEach(f => fs.unlinkSync(f));
    const archs = execFileSync("lipo", ["-archs", path.join(dir, b.exe)], { encoding: "utf8" }).trim();
    if (!/arm64/.test(archs) || !/x86_64/.test(archs)) throw new Error("the joined ffmpeg is not universal: " + archs);
    console.log("  universal: " + archs);
  }
  fs.chmodSync(path.join(dir, b.exe), 0o755);
  if (b.licence) fs.copyFileSync(b.licence, path.join(dir, "LICENSE.txt"));
  fs.writeFileSync(path.join(dir, "SOURCE.txt"), [
    "Lower Thirds Engine runs this ffmpeg, as a separate program, to make the Media bin's",
    "\"Download for ProPresenter\" files (HAP Alpha .mov). It is not part of Lower Thirds Engine.",
    "ffmpeg is free software, under the GNU General Public License version 3 (LICENSE.txt).",
    "",
  ].concat(b.source).concat([""]).join("\n"));
  fs.writeFileSync(stampFile, stamp);
  // On the platform it's for, prove it has what the conversion needs.
  if ((plat === "win") === (process.platform === "win32") && (plat === "mac") === (process.platform === "darwin")) {
    const enc = execFileSync(path.join(dir, b.exe), ["-hide_banner", "-encoders"], { encoding: "utf8" });
    const dec = execFileSync(path.join(dir, b.exe), ["-hide_banner", "-decoders"], { encoding: "utf8" });
    if (!/^\s*V\S*\s+hap\s/m.test(enc)) throw new Error("this ffmpeg has no HAP encoder");
    if (!/^\s*V\S*\s+libvpx-vp9\s/m.test(dec)) throw new Error("this ffmpeg has no libvpx-vp9 decoder");
    console.log("  runs, with the HAP encoder and the libvpx-vp9 decoder");
  }
  console.log("  -> " + path.relative(ROOT, dir));
  return dir;
}

if (require.main === module) {
  const arg = process.argv[2] || (process.platform === "win32" ? "win" : process.platform === "darwin" ? "mac" : "");
  if (!arg) { console.error("This computer is neither Windows nor a Mac: say which, e.g. node tools/fetch-ffmpeg.js win"); process.exit(2); }
  fetchFor(arg).catch((e) => { console.error("fetch-ffmpeg: " + ((e && e.message) || e)); process.exit(1); });
}
module.exports = { fetchFor, unzip, BUILDS };
