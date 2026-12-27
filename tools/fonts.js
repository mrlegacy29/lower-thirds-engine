#!/usr/bin/env node
/* Packs the fonts that come with the app: looks/fonts/fonts.bin (every file, one after the other, with where each begins),
   looks/fonts/LICENSES.txt, and the list in lt.html (between its two marks).
     node tools/fonts.js <folder>
   The folder holds pick.json ([{f:family, c:kind, by:[designers], lic:"ofl"|"apache", files:[[weight, "" or "i", file, bytes]]}]),
   w/ (the woff2 files, Latin letters, from Google Fonts) and lic/ (their licences, from github.com/google/fonts).
   An update may hold only so many files, so they are one. relay.js hands them out as /fonts/<file>. */
const fs = require("fs"), path = require("path"), crypto = require("crypto"), ROOT = path.join(__dirname, ".."), D = path.resolve(process.argv[2] || "."), OUT = path.join(ROOT, "looks", "fonts");
const pick = JSON.parse(fs.readFileSync(path.join(D, "pick.json"), "utf8")), parts = [], index = {}; let at = 0;
pick.forEach(p => p.files.forEach(f => { const b = fs.readFileSync(path.join(D, "w", f[2])); if (b.toString("latin1", 0, 4) !== "wOF2") throw new Error(f[2] + " is no woff2"); index[f[2]] = [at, b.length]; parts.push(b); at += b.length; }));
const j = Buffer.from(JSON.stringify(index)), n = Buffer.alloc(4); n.writeUInt32LE(j.length, 0);
fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, "fonts.bin"), Buffer.concat([n, j, ...parts]));
// each font's own copyright lines, then each licence once
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, ""), body = {}, rows = pick.slice().sort((a, b) => a.f.localeCompare(b.f)).map(p => { const t = fs.readFileSync(path.join(D, "lic", slug(p.f) + "." + p.lic), "utf8").replace(/\r/g, "");
  if (p.lic === "ofl") { const i = t.search(/^\s*This Font Software is licensed under the SIL/m); if (i < 0) throw new Error("no licence in " + p.f); if (!body.ofl) body.ofl = t.slice(i).trim(); return p.f + " (SIL Open Font License 1.1)\n" + t.slice(0, i).trim(); }
  if (!body[p.lic]) body[p.lic] = t.trim(); return p.f + " (Apache License 2.0)\nby " + p.by.join(", "); });
fs.writeFileSync(path.join(OUT, "LICENSES.txt"), "The fonts that come with Lower Thirds Engine. They are free to use, also on air. Letters: Latin.\nIn the app their names begin with LTE, so that they never stand in for a font of the same name on a computer.\n\n" + rows.join("\n\n") + "\n\n\n" + Object.keys(body).sort().reverse().map(k => "=".repeat(70) + "\n" + body[k]).join("\n\n\n") + "\n");
// the list in the page: kind, then its families, "Name:weights", an i after a weight for slanted letters
const kinds = [...new Set(pick.map(p => p.c))], L = kinds.map(k => JSON.stringify([k, pick.filter(p => p.c === k).map(p => p.f + ":" + p.files.map(f => f[0].replace(" ", "-") + f[1]).join(",")).join(";")]).replace(/[^\x20-\x7e]/g, c => "\\u" + ("000" + c.charCodeAt(0).toString(16)).slice(-4)));
const file = path.join(ROOT, "lt.html"), html = fs.readFileSync(file, "utf8"), A = "/*fonts>*/", Z = "/*<fonts*/", i = html.indexOf(A), k = html.indexOf(Z); if (i < 0 || k < i) throw new Error("lt.html has no place for the list");
fs.writeFileSync(file, html.slice(0, i + A.length) + L.join(",\r\n  ") + html.slice(k));
console.log(pick.length + " fonts, " + parts.length + " files, " + Math.round(at / 1024) + " KB, " + crypto.createHash("sha256").update(fs.readFileSync(path.join(OUT, "fonts.bin"))).digest("hex").slice(0, 12));
