#!/usr/bin/env node
/* Build the small part that joins the app to NDI (native/ndi.c), and the pretend NDI the tests use.

     node tools/build-ndi.js

   Writes vendor/ndi/<win|mac>/ndi.node (git-ignored), which electron-builder copies into the app's resources
   folder, and vendor/ndi/test/ (never shipped). NDI itself is not built, fetched or shipped: people install its
   own free software. Node-API only, so one build fits every Electron and Node.
   Windows: needs "Desktop development with C++" (GitHub's machines have it); node-gyp fetches the headers.
   Mac: needs Xcode's command line tools; one file for both kinds of Mac. */
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const ROOT = path.join(__dirname, ".."), SRC = path.join(ROOT, "native"), plat = process.platform === "win32" ? "win" : "mac", OUT = path.join(ROOT, "vendor", "ndi", plat), TEST = path.join(ROOT, "vendor", "ndi", "test");
if (process.platform !== "win32" && process.platform !== "darwin") { console.log("NDI: only built on Windows and Mac"); process.exit(0); }
for (const d of [OUT, TEST]) { fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }); }
const run = (c, a, o) => { console.log("  > " + path.basename(c) + " " + a.join(" ")); execFileSync(c, a, Object.assign({ stdio: "inherit" }, o)); };
if (plat === "win") {
  const v = require("electron/package.json").version;
  run(process.execPath, [require.resolve("node-gyp/bin/node-gyp.js"), "rebuild", "--directory", SRC, "--target=" + v, "--arch=x64", "--dist-url=https://electronjs.org/headers"]);
  const r = path.join(SRC, "build", "Release"); fs.copyFileSync(path.join(r, "ndi.node"), path.join(OUT, "ndi.node")); fs.copyFileSync(path.join(r, "fakendi.dll"), path.join(TEST, "fakendi.dll"));
} else {
  const inc = [path.join(path.dirname(fs.realpathSync(process.execPath)), "..", "include", "node"), "/usr/local/include/node", "/opt/homebrew/include/node"].find((d) => fs.existsSync(path.join(d, "node_api.h"))); if (!inc) { console.error("node_api.h isn't on this Mac"); process.exit(1); }
  const cc = ["-O2", "-Wall", "-arch", "arm64", "-arch", "x86_64", "-mmacosx-version-min=12.0"];
  run("clang", cc.concat(["-bundle", "-undefined", "dynamic_lookup", "-framework", "Accelerate", "-DNAPI_VERSION=8", "-I" + inc, path.join(SRC, "ndi.c"), "-o", path.join(OUT, "ndi.node")]));
  run("clang", cc.concat(["-dynamiclib", path.join(SRC, "fake_ndi.c"), "-o", path.join(TEST, "libfakendi.dylib")]));
  // Syphon, for a program on the same Mac (native/syphon.m): its own part is ProPresenter's or OBS's, so nothing of it is built or shipped here either
  const sy = cc.concat(["-fobjc-arc", "-framework", "Foundation", "-framework", "IOSurface"]);
  run("clang", sy.concat(["-bundle", "-undefined", "dynamic_lookup", "-framework", "Metal", "-framework", "CoreGraphics", "-DNAPI_VERSION=8", "-I" + inc, path.join(SRC, "syphon.m"), "-o", path.join(OUT, "syphon.node")]));
  run("clang", sy.concat(["-dynamiclib", path.join(SRC, "fake_syphon.m"), "-o", path.join(TEST, "libfakesyphon.dylib")]));
}
const n = require(path.join(OUT, "ndi.node")); if (typeof n.load !== "function" || n.load(path.join(OUT, "nothing here")) !== "") { console.error("the NDI part doesn't answer"); process.exit(1); }
console.log("NDI part built: " + path.join("vendor", "ndi", plat, "ndi.node") + ", " + fs.statSync(path.join(OUT, "ndi.node")).size + " bytes");
