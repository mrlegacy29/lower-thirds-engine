// A stand-in for OBS's own remote control (obs-websocket 5), for the tests: enough of it to
// link to, change scenes, show and hide sources, stream, record and add a Browser source.
// `new FakeOBS({ pass })`, then either `obs.socketClass()` (a WebSocket for a jsdom page) or
// `obs.listen(port)` (a real one, for a browser).
const crypto = require('crypto'), http = require('http');
const sha = (t) => crypto.createHash('sha256').update(t).digest('base64');
class FakeOBS {
  constructor(o) { o = o || {}; this.pass = o.pass || ''; this.up = true; this.conns = new Set(); this.log = []; this.salt = 'c2FsdA=='; this.challenge = 'Y2hhbGxlbmdl'; this.next = 10; this.studio = !!o.studio; this.refreshed = 0; this.video = o.video || { baseWidth: 1920, baseHeight: 1080 };
    this.scenes = o.scenes || ['Camera', 'Slides full', 'Welcome'];      // as OBS lists them, top first
    this.cur = this.scenes[0]; this.pv = this.scenes[1]; this.stream = null; this.rec = null; this.back = false; this.sent = { f: 0, k: 0 };
    this.inputs = Object.assign({ Pulpit: { kind: 'dshow_input', set: {} }, Logo: { kind: 'image_source', set: {} } }, o.inputs);
    this.items = o.items || { Camera: [{ id: 1, name: 'Logo', on: false }, { id: 2, name: 'Pulpit', on: true }], 'Slides full': [], Welcome: [{ id: 3, name: 'Logo', on: true }] }; }
  say(t, d) { this.conns.forEach(c => c.id && c.push({ op: 5, d: { eventType: t, eventIntent: 1, eventData: d || {} } })); }
  go(name) { this.cur = name; this.say('CurrentProgramSceneChanged', { sceneName: name }); }
  open(push, shut) { const c = { push, shut, id: false }; this.conns.add(c); const h = { obsWebSocketVersion: '5.6.0', rpcVersion: 1 }; if (this.pass) h.authentication = { challenge: this.challenge, salt: this.salt }; push({ op: 0, d: h }); return c; }
  close(c) { this.conns.delete(c); }
  quit() { this.up = false; [...this.conns].forEach(c => { this.conns.delete(c); c.shut(1001); }); }
  hear(c, m) {
    if (m.op === 1) { if (this.pass && m.d.authentication !== sha(sha(this.pass + this.salt) + this.challenge)) { this.conns.delete(c); return c.shut(4009); } c.id = true; return c.push({ op: 2, d: { negotiatedRpcVersion: 1 } }); }
    if (m.op !== 6) return; const { requestType: t, requestId, requestData: d } = m.d; this.log.push([t, d]); let r, bad = null;
    try { r = this['r' + t] ? this['r' + t](d || {}) : (() => { throw new Error('unknown request ' + t); })(); } catch (e) { bad = e.message; }
    c.push({ op: 7, d: { requestType: t, requestId, requestStatus: bad ? { result: false, code: 600, comment: bad } : { result: true, code: 100 }, responseData: r || undefined } }); }
  need(sc) { if (!this.items[sc]) throw new Error('No source was found by the name of `' + sc + '`.'); return this.items[sc]; }
  rGetVersion() { return { obsVersion: '33.0.3', rpcVersion: 1 }; }
  rGetSceneList() { return { currentProgramSceneName: this.cur, currentPreviewSceneName: this.studio ? this.pv : null, scenes: this.scenes.slice().reverse().map((n, i) => ({ sceneIndex: i, sceneName: n })) }; }
  rGetStudioModeEnabled() { return { studioModeEnabled: this.studio }; }
  rGetStreamStatus() { const s = this.stream; return { outputActive: !!s, outputReconnecting: this.back, outputDuration: s ? Date.now() - s : 0, outputSkippedFrames: this.sent.k, outputTotalFrames: this.sent.f }; }
  rGetRecordStatus() { const s = this.rec; return { outputActive: !!s, outputPaused: false, outputDuration: s ? Date.now() - s : 0 }; }
  rGetInputList(d) { return { inputs: Object.keys(this.inputs).filter(k => !d.inputKind || this.inputs[k].kind === d.inputKind).map(k => ({ inputName: k, inputKind: this.inputs[k].kind })) }; }
  rGetInputSettings(d) { return { inputSettings: this.inputs[d.inputName].set, inputKind: this.inputs[d.inputName].kind }; }
  rGetSceneItemList(d) { const l = this.need(d.sceneName); return { sceneItems: l.slice().reverse().map((x, i) => ({ sceneItemId: x.id, sceneItemIndex: i, sourceName: x.name, sceneItemEnabled: x.on, inputKind: (this.inputs[x.name] || {}).kind })) }; }
  rSetCurrentProgramScene(d) { this.need(d.sceneName); setTimeout(() => this.go(d.sceneName), 5); }
  rSetSceneItemEnabled(d) { const x = this.need(d.sceneName).find(i => i.id === d.sceneItemId); x.on = d.sceneItemEnabled; this.say('SceneItemEnableStateChanged', { sceneName: d.sceneName, sceneItemId: x.id, sceneItemEnabled: x.on }); }
  rStartStream() { this.stream = Date.now(); this.say('StreamStateChanged', { outputActive: true, outputState: 'OBS_WEBSOCKET_OUTPUT_STARTED' }); }
  rStopStream() { this.stream = null; this.say('StreamStateChanged', { outputActive: false, outputState: 'OBS_WEBSOCKET_OUTPUT_STOPPED' }); }
  rStartRecord() { this.rec = Date.now(); this.say('RecordStateChanged', { outputActive: true, outputState: 'OBS_WEBSOCKET_OUTPUT_STARTED' }); }
  rStopRecord() { this.rec = null; this.say('RecordStateChanged', { outputActive: false, outputState: 'OBS_WEBSOCKET_OUTPUT_STOPPED' }); return { outputPath: '/x.mkv' }; }
  rCreateInput(d) { const l = this.need(d.sceneName); if (this.inputs[d.inputName]) throw new Error('A source already exists by that input name.'); this.inputs[d.inputName] = { kind: d.inputKind, set: d.inputSettings }; const id = ++this.next; l.unshift({ id, name: d.inputName, on: true }); this.say('InputCreated', { inputName: d.inputName }); this.say('SceneItemCreated', { sceneName: d.sceneName, sceneItemId: id }); return { sceneItemId: id }; }
  rCreateSceneItem(d) { const l = this.need(d.sceneName), id = ++this.next; l.unshift({ id, name: d.sourceName, on: true }); this.say('SceneItemCreated', { sceneName: d.sceneName, sceneItemId: id }); return { sceneItemId: id }; }
  rGetVideoSettings() { return this.video; }
  rSetSceneItemTransform(d) { this.placed = d.sceneItemTransform; }
  rPressInputPropertiesButton(d) { if (d.propertyName !== 'refreshnocache') throw new Error('no such button'); this.refreshed++; }
  socketClass() { const obs = this; return class { constructor(url) { this.url = url; this.readyState = 0; obs.asked = url; setTimeout(() => { if (this.readyState === 3) return; if (!obs.up) { this.readyState = 3; if (this.onclose) this.onclose({ code: 1006 }); return; }
      this.readyState = 1; this.c = obs.open((m) => setTimeout(() => this.onmessage && this.onmessage({ data: JSON.stringify(m) }), 1), (code) => { this.readyState = 3; if (this.onclose) this.onclose({ code }); }); }, 2); }
    send(t) { obs.hear(this.c, JSON.parse(t)); } close() { this.readyState = 3; if (this.c) obs.close(this.c); } }; }
  listen(port) { const srv = http.createServer((q, r) => { r.statusCode = 404; r.end(); });
    srv.on('upgrade', (q, s) => { if (!this.up) return s.destroy(); s.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + crypto.createHash('sha1').update(q.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n');
      const frame = (op, b) => { const h = b.length < 126 ? Buffer.from([0x80 | op, b.length]) : b.length < 65536 ? Buffer.from([0x80 | op, 126, b.length >> 8, b.length & 255]) : null; s.write(Buffer.concat([h, b])); };
      const c = this.open((m) => frame(1, Buffer.from(JSON.stringify(m))), (code) => { frame(8, Buffer.from([code >> 8, code & 255])); s.end(); }); let buf = Buffer.alloc(0); s.on('close', () => this.close(c)); s.on('error', () => {});
      s.on('data', (d) => { buf = Buffer.concat([buf, d]); for (;;) { if (buf.length < 6) return; let n = buf[1] & 127, o = 2; if (n === 126) { n = buf.readUInt16BE(2); o = 4; } if (buf.length < o + 4 + n) return; const k = buf.slice(o, o + 4), b = Buffer.from(buf.slice(o + 4, o + 4 + n)); for (let i = 0; i < n; i++) b[i] ^= k[i & 3]; const op = buf[0] & 15; buf = buf.slice(o + 4 + n); if (op === 8) { s.end(); return; } if (op === 1) this.hear(c, JSON.parse(b.toString())); } }); });
    return new Promise(r => srv.listen(port || 0, '127.0.0.1', () => { this.port = srv.address().port; this.stop = () => { srv.close(); if (srv.closeAllConnections) srv.closeAllConnections(); }; r(this); })); }
}
module.exports = { FakeOBS };
if (require.main === module) new FakeOBS({ pass: process.env.OBS_PASS || '' }).listen(+process.argv[2] || 4466).then(o => console.log('fake OBS on ' + o.port));
