// electron-builder afterPack hook: give the Mac app's main executable a Mach-O UUID of its own.
//
// Every Electron app ships the same prebuilt executable, renamed, so out of the box ours has
// the same LC_UUID as every other app built on this Electron version. macOS Local Network
// privacy uses the main executable's UUID to know which app it is talking to, and Apple says
// that when it "shares a UUID with other programs, local network privacy may behave weirdly"
// (TN3179). In practice: no Local Network prompt, or a permission that never sticks, and then
// the app can't reach ProPresenter at the Mac's own LAN address.
//
// The new UUID is derived from the app id and the slice's CPU type, so it is the same in every
// release (a permission granted once keeps matching) and the same however many times this runs
// (electron-builder calls afterPack for the x64 and arm64 packs and again for the universal
// app). It runs before signing, and electron-builder then signs the patched executable.
//
// Plain Node: test/mac_update_test.js patches a made-up universal binary with it, and
// tools/mac-smoke.sh checks the built app's executable carries these UUIDs.
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const LC_UUID = 0x1b;
const MH_MAGIC = 0xfeedface, MH_MAGIC_64 = 0xfeedfacf;   // read little-endian (every Mac CPU)
const FAT_MAGIC = 0xcafebabe, FAT_MAGIC_64 = 0xcafebabf; // read big-endian

// A name-based UUID (RFC 4122 layout, version 5 bits) for this app and CPU type.
function uuidFor(appId, cputype) {
  const h = crypto.createHash("sha256").update("lte-exe-uuid/1\n" + appId + "\n" + (cputype >>> 0)).digest();
  const u = Buffer.from(h.subarray(0, 16));
  u[6] = (u[6] & 0x0f) | 0x50;
  u[8] = (u[8] & 0x3f) | 0x80;
  return u;
}
const hex = (b) => b.toString("hex").toUpperCase().replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");

// Patch the LC_UUID of the thin Mach-O image that starts at `off`. Returns what it did.
function patchThin(buf, off, end, appId) {
  const magic = buf.readUInt32LE(off);
  if (magic !== MH_MAGIC && magic !== MH_MAGIC_64) throw new Error("not a Mach-O image at offset " + off);
  const header = magic === MH_MAGIC_64 ? 32 : 28;
  const cputype = buf.readUInt32LE(off + 4);
  const ncmds = buf.readUInt32LE(off + 16);
  let p = off + header;
  for (let i = 0; i < ncmds; i++) {
    if (p + 8 > end) throw new Error("load commands run past the image");
    const cmd = buf.readUInt32LE(p), size = buf.readUInt32LE(p + 4);
    if (size < 8 || p + size > end) throw new Error("bad load command size");
    if (cmd === LC_UUID) {
      if (size < 24) throw new Error("short LC_UUID");
      const before = hex(Buffer.from(buf.subarray(p + 8, p + 24)));
      const next = uuidFor(appId, cputype);
      next.copy(buf, p + 8);
      return { cputype, before, after: hex(next) };
    }
    p += size;
  }
  throw new Error("no LC_UUID in the image (cputype " + cputype + ")");
}

// Patch every slice of a thin or universal (fat) Mach-O file in place.
function patchFile(file, appId) {
  const buf = fs.readFileSync(file);
  const slices = [];
  const be = buf.readUInt32BE(0);
  if (be === FAT_MAGIC || be === FAT_MAGIC_64) {
    const n = buf.readUInt32BE(4), wide = be === FAT_MAGIC_64;
    for (let i = 0; i < n; i++) {
      const e = 8 + i * (wide ? 32 : 20);
      const off = wide ? Number(buf.readBigUInt64BE(e + 8)) : buf.readUInt32BE(e + 8);
      const size = wide ? Number(buf.readBigUInt64BE(e + 16)) : buf.readUInt32BE(e + 12);
      if (off + size > buf.length) throw new Error("fat slice runs past the file");
      slices.push(patchThin(buf, off, off + size, appId));
    }
  } else {
    slices.push(patchThin(buf, 0, buf.length, appId));
  }
  fs.writeFileSync(file, buf);
  return slices;
}

async function afterPack(ctx) {
  if (ctx.electronPlatformName !== "darwin" && ctx.electronPlatformName !== "mas") return;
  const info = ctx.packager.appInfo;
  const name = info.productFilename;
  const exe = path.join(ctx.appOutDir, name + ".app", "Contents", "MacOS", name);
  const done = patchFile(exe, info.id);
  done.forEach((s) => console.log("  • main executable UUID (cputype " + s.cputype + "): " + s.before + " -> " + s.after));
}

module.exports = afterPack;
module.exports.default = afterPack;
Object.assign(module.exports, { uuidFor, patchFile, patchThin, hex });

// node tools/mac-unique-uuid.js --expect <appId> : print the UUID each CPU type should carry
// (tools/mac-smoke.sh compares the built app against it).
if (require.main === module && process.argv[2] === "--expect") {
  const id = process.argv[3];
  [["arm64", 0x0100000c], ["x86_64", 0x01000007]].forEach(([a, c]) => console.log(a + " " + hex(uuidFor(id, c))));
}
