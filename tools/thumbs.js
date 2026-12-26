// The small pictures of a pack in one file, overlays/<pack>/thumbs.bin, which relay.js hands out one by one as
// /overlays/<pack>/thumbs/<name>.jpg. An update writes every file it carries on its own: 1,345 of them for one pack
// took a Windows computer longer than the rest of the update together (Dec 26 2026).
//
//   four bytes (the length of the list, little endian), the list {"name.jpg":[start,length]}, the pictures one after the other
//
// The build tools work in overlays/<pack>/thumbs/ as before: unpack puts the pictures there, pack takes them away again.
'use strict';
const fs = require('fs'), path = require('path');
const FILE = 'thumbs.bin', file = (dir) => path.join(dir, FILE), folder = (dir) => path.join(dir, 'thumbs');
function read(dir) {
  const b = fs.readFileSync(file(dir)), n = 4 + b.readUInt32LE(0);
  return new Map(Object.entries(JSON.parse(b.toString('utf8', 4, n))).map(([k, [at, len]]) => [k, b.subarray(n + at, n + at + len)]));
}
function make(pictures) {
  const list = {}, parts = []; let at = 0;
  for (const [k, b] of [...pictures].sort((a, c) => (a[0] < c[0] ? -1 : 1))) { list[k] = [at, b.length]; parts.push(b); at += b.length; }
  const head = Buffer.from(JSON.stringify(list)), n = Buffer.alloc(4); n.writeUInt32LE(head.length, 0); return Buffer.concat([n, head, ...parts]);
}
function unpack(dir) { if (!fs.existsSync(file(dir))) return; fs.mkdirSync(folder(dir), { recursive: true }); for (const [k, b] of read(dir)) if (!fs.existsSync(path.join(folder(dir), k))) fs.writeFileSync(path.join(folder(dir), k), b); }
function pack(dir) { const names = fs.readdirSync(folder(dir)).filter((n) => /\.jpg$/.test(n)); fs.writeFileSync(file(dir), make(names.map((n) => [n, fs.readFileSync(path.join(folder(dir), n))]))); fs.rmSync(folder(dir), { recursive: true }); return names.length; }
module.exports = { FILE, read, make, unpack, pack };
