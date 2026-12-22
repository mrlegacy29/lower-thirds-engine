// A stand-in for a Blackmagic ATEM switcher (a helper, not a suite), as OpenSwitcher's notes and
// Sofie's atem-connection describe the real one: UDP, the hello, everything it has in a few
// packets, then each change; it wants every packet acknowledged and sends it again when it isn't.
// `node test/fake_atem.js 9911` runs it for a look in a browser: start the relay with
// { atemPort: 9911 } and link to 127.0.0.1. It can lose, swap and repeat packets (state.lose…).
const dgram = require('dgram'), ALL = 32768;
const cmd = (name, d) => { const b = Buffer.alloc(8); b.writeUInt16BE(8 + d.length, 0); b.write(name, 4, 'latin1'); return Buffer.concat([b, d]); }, u16 = (n) => Buffer.from([n >> 8, n & 255]);
const text = (t, n) => { const b = Buffer.alloc(n); b.write(t, 'utf8'); return b; };
function create(o) {
  const st = Object.assign({ ver: 0x2001e, model: 'ATEM Mini Pro', prog: 1, prev: 2, black: false, keys: [false, false], ukeys: [false], macros: [[0, 'Walk-in'], [3, 'Sermon']], me: 1,
    inputs: [[1, 'Camera 1', 'CAM1', 0, 1], [2, 'Camera 2', 'CAM2', 0, 1], [3, 'Lyrics PC', 'PC', 0, 1], [4, 'Side camera', 'SIDE', 0, 1], [0, 'Black', 'BLK', 1, 1], [1000, 'Color Bars', 'BARS', 2, 1], [2001, 'Color 1', 'COL1', 3, 1], [3010, 'Media Player 1', 'MP1', 4, 1], [3011, 'Media Player 1 Key', 'MP1K', 5, 1], [10010, 'Program', 'PGM', 128, 0], [8001, 'Output', 'OUT', 129, 0]],
    got: [], hellos: 0, resent: 0, refuse: false, deaf: false, mute: false, lose: () => false, frames: 6, lag: 30, idle: false, onMacro: null, clients: new Map() }, o);
  const sock = dgram.createSocket('udp4'), out = (c, b) => { if (st.mute || st.lose(b, c)) return; try { sock.send(b, c.port, c.address, () => {}); } catch (e) {} };
  const inpr = (i) => { const b = Buffer.alloc(36); b.writeUInt16BE(i[0], 0); text(i[1], 20).copy(b, 2); text(i[2], 4).copy(b, 22); b[26] = 1; b.writeUInt16BE(2, 30); b[32] = i[3]; b[34] = 3; b[35] = i[4]; return cmd('InPr', b); };
  const ukeyed = (i) => cmd('KeOn', Buffer.from([0, i, st.ukeys[i] ? 1 : 0, 0])), keyed = (i) => cmd('DskS', Buffer.from([i, st.keys[i] ? 1 : 0, 0, 0, 0, 0, 0, 0])), src = (n, id) => cmd(n, Buffer.concat([Buffer.from([0, 0]), u16(id), Buffer.alloc(n === 'PrvI' ? 4 : 0)])), moved = (on, left, at) => cmd('TrPs', Buffer.from([0, on ? 1 : 0, left, 0, at >> 8, at & 255, 0, 0])), ftb = (busy, left) => cmd('FtbS', Buffer.from([0, st.black ? 1 : 0, busy ? 1 : 0, left]));
  const macro = ([i, n]) => { const t = Buffer.from(n); return cmd('MPrp', Buffer.concat([u16(i), Buffer.from([1, 0]), u16(t.length), u16(0), t, Buffer.alloc((4 - t.length % 4) % 4)])); };
  function push(c, body, flags) { const b = Buffer.alloc(12); c.id = (c.id + 1) % ALL; b.writeUInt16BE(((flags || 1) << 11) | (12 + body.length), 0); b.writeUInt16BE(c.sid, 2); b.writeUInt16BE(c.id, 10); const x = { id: c.id, b: Buffer.concat([b, body]), at: Date.now(), n: 0 }; c.fly.push(x); out(c, x.b); }
  const all = (...l) => st.clients.forEach((c) => { if (c.ready) push(c, Buffer.concat(l)); });
  function dump(c) {
    push(c, Buffer.concat([cmd('_ver', Buffer.from([0, st.ver >> 16, (st.ver >> 8) & 255, st.ver & 255])), cmd('_pin', Buffer.concat([text(st.model, 40), Buffer.from([13, 0, 0, 0])])), cmd('_top', Buffer.from([st.me, 20, st.keys.length, 1, 0, 1, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0])), cmd('_MeC', Buffer.from([0, st.ukeys.length, 0, 0])), cmd('Zzzz', Buffer.alloc(5))]));
    push(c, Buffer.concat(st.inputs.map(inpr))); push(c, Buffer.concat([src('PrgI', st.prog), src('PrvI', st.prev), ...(st.me > 1 ? [cmd('PrgI', Buffer.concat([Buffer.from([1, 0]), u16(4)]))] : []), moved(false, 0, 0), ftb(false, 0), ...st.keys.map((k, i) => keyed(i)), ...st.ukeys.map((k, i) => ukeyed(i)), ...st.macros.map(macro)])); c.ready = true; push(c, cmd('InCm', Buffer.alloc(4))); push(c, Buffer.alloc(0)); }
  let moving = false; const later = (f) => { const t = setTimeout(f, st.frames * 10); if (t.unref) t.unref(); };
  function swap() { [st.prog, st.prev] = [st.prev, st.prog]; all(src('PrgI', st.prog), src('PrvI', st.prev)); }
  // like the real one: "received" at once, and what comes of it a frame later
  function doIt(n, d) { st.got.push(n + ' ' + d.toString('hex')); if (st.idle) return; const t = setTimeout(() => act(n, Buffer.from(d)), st.lag); if (t.unref) t.unref(); }
  function act(n, d) { if (n === 'MAct' && st.onMacro) st.onMacro(d.readUInt16BE(0));
    if (n === 'CPgI' && !d[0]) { st.prog = d.readUInt16BE(2); all(src('PrgI', st.prog)); } else if (n === 'CPvI' && !d[0]) { st.prev = d.readUInt16BE(2); all(src('PrvI', st.prev)); } else if (n === 'DCut') swap();
    else if (n === 'DAut') { if (moving) return; moving = true; all(moved(true, 12, 100)); all(moved(true, 6, 5000)); later(() => { moving = false; swap(); all(moved(false, 0, 0)); }); }
    else if (n === 'FtbA') { all(ftb(true, 12)); later(() => { st.black = !st.black; all(ftb(false, 0)); }); } else if (n === 'CKOn' && !d[0]) { st.ukeys[d[1]] = d[2] === 1; all(ukeyed(d[1])); } else if (n === 'CDsL') { st.keys[d[0]] = d[1] === 1; all(keyed(d[0])); }
    else if (n === 'DDsA') { const i = st.ver >= 0x2001d ? d[1] : d[0]; all(cmd('DskS', Buffer.from([i, 1, 1, 1, 1, 12, 0, 0]))); later(() => { st.keys[i] = st.ver >= 0x2001d && d[0] ? d[2] === 1 : !st.keys[i]; all(keyed(i)); }); } }
  sock.on('message', (b, r) => { const k = r.address + ':' + r.port, f = b[0] >> 3; let c = st.clients.get(k); if ((b.readUInt16BE(0) & 0x7ff) !== b.length) { st.got.push('WRONG LENGTH'); return; }
    if (f & 2) { st.hellos++; st.hello = b.toString('hex'); if (st.deaf) return; const a = Buffer.alloc(20); a.writeUInt16BE((2 << 11) | 20, 0); b.copy(a, 2, 2, 4); a[9] = 0xd1; a[12] = st.refuse ? 4 : 2; a.writeUInt16BE(st.first || 0, 10); if (!st.refuse) { c = { address: r.address, port: r.port, sid: 0x8000 | (st.hellos + 20), id: st.first || 0, last: st.theirs || 0, fly: [], ready: false, seen: Date.now() }; st.clients.set(k, c); } try { sock.send(a, r.port, r.address); } catch (e) {} return; }
    if (!c || st.deaf) return; c.seen = Date.now(); if (!c.ready && f & 16) { dump(c); return; }
    if (f & 16) { const n = b.readUInt16BE(4); c.fly = c.fly.filter((x) => (n - x.id + ALL) % ALL >= ALL / 2); }
    if (f & 1) { const id = b.readUInt16BE(10); if (st.lose(b, null)) return; if (b.readUInt16BE(2) !== c.sid) st.got.push('WRONG SESSION'); if (id === (c.last + 1) % ALL) { c.last = id; let q = b.subarray(12); while (q.length >= 8) { const n = q.readUInt16BE(0); if (n < 8) break; doIt(q.toString('latin1', 4, 8), q.subarray(8, n)); q = q.subarray(n); } } else st.again = (st.again || 0) + 1; const a = Buffer.alloc(12); a.writeUInt16BE((16 << 11) | 12, 0); a.writeUInt16BE(c.sid, 2); a.writeUInt16BE(c.last, 4); out(c, a); } });
  // what wasn't acknowledged goes again, and there is a sign of life every half second
  const t = setInterval(() => { const now = Date.now(); st.clients.forEach((c, k) => { if (now - c.seen > 4000) { st.clients.delete(k); return; } c.fly.forEach((x) => { if (now - x.at > 40) { x.at = now; st.resent++; const y = Buffer.from(x.b); y[0] |= 4 << 3; out(c, y); } }); if (c.ready && now - (c.beat || 0) > (st.beat || 500)) { c.beat = now; push(c, Buffer.alloc(0)); } }); }, 10);
  return { state: st, all, cmd, inpr, src, macro, moved, hand: (id) => { st.prog = id; all(src('PrgI', id)); }, listen: (port) => new Promise((r) => sock.bind(port || 0, '127.0.0.1', () => r(sock.address().port))), close: () => { clearInterval(t); try { sock.close(); } catch (e) {} } }; }
module.exports = { create };
if (require.main === module) create().listen(+process.argv[2] || 9911).then((p) => console.log('stand-in ATEM on 127.0.0.1:' + p + ' (UDP)'));
