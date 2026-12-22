// SHOWS, the other things in the room: stage lights, a camera that turns, a projector, a recorder, MIDI,
// OSC and what listens on the network; and keys of the operator's own.
//
// Checked here, against pretend equipment on this computer only:
//   - relay.js (createGear): UDP, TCP with and without an answer, a projector with a password, a web address,
//     lights over Art-Net and sACN with a fade and kept lit, given back; what goes wrong is said in words;
//     another site's page can't use it;
//   - the messages themselves: MIDI, show control, VISCA, OSC, a relay box, typed bytes, channels and colors;
//   - the list: normalized, synced, kept from a newer version; which computer sends;
//   - a command from a slide, a macro, a button; what is said when it doesn't arrive, and how often;
//   - the window: something added, its commands made and changed, deleted, undone;
//   - keys: which one was pressed, the app's own can't be taken, set in the window, not while words are typed.
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http'), net = require('net'), dgram = require('dgram'), crypto = require('crypto');
const { JSDOM } = require('jsdom'), relay = require('../relay');
const ROOT = path.join(__dirname, '..'), html = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), errors = [];
const until = async (f, ms) => { const t = Date.now(); while (!f() && Date.now() - t < (ms || 3000)) await sleep(15); return !!f(); };
const b64 = (s) => Buffer.from(s, 'latin1').toString('base64');

async function wire() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ltgear')), open = [];
  const udp = async () => { const s = dgram.createSocket('udp4'), got = []; s.on('message', (b) => got.push(b)); await new Promise(r => s.bind(0, '127.0.0.1', r)); open.push(() => s.close()); return { port: s.address().port, got }; };
  const tcp = async (on) => { const got = [], socks = new Set(), s = net.createServer((c) => { socks.add(c); c.on('error', () => {}); c.on('close', () => socks.delete(c)); on(c, got); }); await new Promise(r => s.listen(0, '127.0.0.1', r)); open.push(() => { socks.forEach(c => c.destroy()); s.close(); }); return { port: s.address().port, got }; };
  const art = await udp(), acn = await udp(), box = await udp();
  const server = relay.createServer(path.join(ROOT, 'lt.html'), { mediaDir: path.join(dir, 'media'), remoteFile: path.join(dir, 'remote.json'), gearPorts: { artnet: art.port, sacn: acn.port }, gearWait: 500 });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const port = server.address().port;
  const ask = (q, head) => new Promise((res) => { const b = typeof q === 'string' ? q : JSON.stringify(q), r = http.request({ host: '127.0.0.1', port, path: '/gear', method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(b) }, head) }, (a) => { let t = ''; a.on('data', d => t += d); a.on('end', () => { let j = {}; try { j = JSON.parse(t); } catch (e) {} res(Object.assign({ code: a.statusCode }, j)); }); }); r.on('error', () => res({ code: 0 })); r.end(b); });
  const H = { host: '127.0.0.1' };

  let r = await ask({ do: 'udp', port: box.port, ...H, data: [b64('one'), b64('two')] }); await until(() => box.got.length === 2);
  ok('UDP: each message is sent, in order', r.ok && box.got.map(String).join() === 'one,two', [r, box.got.map(String)]);
  const plain = await tcp((c, got) => c.on('data', d => got.push(String(d)))); r = await ask({ do: 'tcp', port: plain.port, ...H, data: [b64('GPI 05\r\n')] }); await until(() => plain.got.length);
  ok('TCP: sent, and done without an answer', r.ok && plain.got.join('') === 'GPI 05\r\n', [r, plain.got]);

  const deck = await tcp((c, got) => { c.write('500 connection info:\r\nprotocol version: 1.11\r\n\r\n'); let t = ''; c.on('data', d => { t += d; let i; while ((i = t.indexOf('\r\n')) >= 0) { const l = t.slice(0, i); t = t.slice(i + 2); got.push(l); c.write(l === 'record' && got.full ? '105 no disk\r\n' : '200 ok\r\n'); } }); });
  r = await ask({ do: 'tcp', port: deck.port, ...H, data: [b64('remote: enable: true\r\n'), b64('record\r\n')], hello: true, answer: true });
  ok('A HyperDeck: it speaks first, and each command waits for its answer', r.ok && deck.got.join() === 'remote: enable: true,record', [r, deck.got]);
  deck.got.full = true; r = await ask({ do: 'tcp', port: deck.port, ...H, data: [b64('remote: enable: true\r\n'), b64('record\r\n')], hello: true, answer: true });
  ok('What it says is wrong is passed on', !r.ok && /105 no disk/.test(r.error), r);
  const relays = await tcp((c, got) => c.on('data', d => { got.push([Date.now(), String(d)]); c.write(String(d).replace('setstate', 'state')); })); r = await ask({ do: 'tcp', port: relays.port, ...H, data: [b64('setstate,1:1,1\r'), b64('setstate,1:1,0\r')], answer: true, gap: 200 });
  ok('A relay closed for a moment: opened again after it', r.ok && relays.got.length === 2 && relays.got[1][0] - relays.got[0][0] >= 180, [r, relays.got]);

  const pj = (lock) => tcp((c, got) => { c.write(lock ? 'PJLINK 1 498e4a67\r' : 'PJLINK 0\r'); c.on('data', d => { const t = String(d); got.push(t); const h = crypto.createHash('md5').update('498e4a67' + 'secret').digest('hex'); c.write(lock && !t.startsWith(h) ? 'PJLINK ERRA\r' : /POWR 0/.test(t) ? '%1POWR=ERR3\r' : '%1POWR=OK\r'); }); });
  const p1 = await pj(false), p2 = await pj(true), on = b64('%1POWR 1\r'); r = await ask({ do: 'pj', port: p1.port, ...H, data: [on] }); ok('A projector: turned on', r.ok && p1.got[0] === '%1POWR 1\r', [r, p1.got]);
  r = await ask({ do: 'pj', port: p1.port, ...H, data: [b64('%1POWR 0\r')] }); ok('It can\'t just now: said in words', !r.ok && /warming up or cooling down/.test(r.error), r);
  r = await ask({ do: 'pj', port: p2.port, ...H, data: [on] }); const wrong = await ask({ do: 'pj', port: p2.port, ...H, data: [on], pw: 'guess' }), right = await ask({ do: 'pj', port: p2.port, ...H, data: [on], pw: 'secret' });
  ok('One with a password: asked for, refused when wrong, let in when right', !r.ok && /wants a password/.test(r.error) && !wrong.ok && /isn't right/.test(wrong.error) && right.ok && !p2.got.some(t => /secret/.test(t)), [r, wrong, right]);

  const web = http.createServer((q, a) => { let t = ''; q.on('data', d => t += d); q.on('end', () => { web.got.push([q.method, q.url, t, q.headers['content-type']]); a.statusCode = q.url === '/gone' ? 404 : 200; a.end('fine'); }); }); web.got = []; await new Promise(r => web.listen(0, '127.0.0.1', r)); const wu = 'http://127.0.0.1:' + web.address().port;
  r = await ask({ do: 'http', url: wu + '/on?x=1', method: 'GET' }); const post = await ask({ do: 'http', url: wu + '/set', method: 'POST', body: '{"a":1}' }), gone = await ask({ do: 'http', url: wu + '/gone', method: 'GET' }), file = await ask({ do: 'http', url: 'file:///etc/hosts', method: 'GET' });
  ok('A web address: opened, or given something; what it says no to is told', r.ok && post.ok && web.got[1].join() === 'POST,/set,{"a":1},application/json' && !gone.ok && /404/.test(gone.error) && !file.ok, [r, post, gone, file, web.got]);

  const dead = await tcp(() => {}), free = await new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  const quiet = await ask({ do: 'tcp', port: dead.port, ...H, data: [on], answer: true }), no = await ask({ do: 'tcp', port: free, ...H, data: [on] }), none = await ask({ do: 'tcp', host: '', port: 1, data: [on] }), odd = await ask({ do: 'udp', host: 'a b;c', port: 9, data: [on] });
  ok('No answer, nobody there, no address: each in words', /said nothing back/.test(quiet.error) && /refused/.test(no.error) && /no address/.test(none.error) && /no address/.test(odd.error), [quiet, no, none, odd]);
  const site = await ask({ do: 'udp', port: box.port, ...H, data: [b64('bad')] }, { Origin: 'https://example.com' }), host = await ask({ do: 'udp', port: box.port, ...H, data: [b64('bad')] }, { Host: 'evil.example' }), junk = await ask('nonsense'), what = await ask({ do: 'format', ...H, port: 1, data: [on] }); await sleep(60);
  ok('Another site\'s page can\'t use it, nor a name that isn\'t this computer', site.code === 403 && host.code === 403 && box.got.length === 2, [site, host, box.got.length]);
  ok('Nonsense is refused', junk.code === 400 && !what.ok, [junk, what]);

  r = await ask({ do: 'dmx', k: 'g1', proto: 'artnet', ...H, uni: 259, set: [[1, 255], [512, 10]], ms: 0 }); await until(() => art.got.length); let a = art.got[0];
  ok('Art-Net: a whole universe, with its number and the levels', r.ok && a.length === 530 && a.toString('latin1', 0, 8) === 'Art-Net\0' && a.readUInt16LE(8) === 0x5000 && a.readUInt16BE(10) === 14 && a[14] === 3 && a[15] === 1 && a.readUInt16BE(16) === 512 && a[18] === 255 && a[529] === 10 && a[19] === 0, [r, a && a.length]);
  const n0 = art.got.length; await sleep(1900); ok('It is kept lit: sent again every second or so', art.got.length - n0 >= 2 && art.got.length - n0 <= 4 && art.got[art.got.length - 1][18] === 255 && art.got[art.got.length - 1][12] !== a[12], art.got.length - n0);
  const n1 = art.got.length; await ask({ do: 'dmx', k: 'g1', proto: 'artnet', ...H, uni: 259, set: [[1, 55], [2, 200]], ms: 400 }); await sleep(560); const fade = art.got.slice(n1).map(b => b[18]), up = art.got.slice(n1).map(b => b[19]);
  ok('A change fades, from what they had, and the other channels stay', fade.length > 6 && fade[0] > 200 && fade.every((v, i) => !i || v <= fade[i - 1]) && fade[fade.length - 1] === 55 && up[up.length - 1] === 200 && up.some(v => v > 40 && v < 160) && art.got[art.got.length - 1][529] === 10, [fade, up]);
  await ask({ do: 'dmx', k: 'g1', proto: 'artnet', ...H, uni: 259, set: [[3, 9]], ms: 0, dark: true }); await until(() => art.got[art.got.length - 1][20] === 9); a = art.got[art.got.length - 1]; ok('The others out: only what it names is lit', a[18] === 0 && a[19] === 0 && a[20] === 9 && a[529] === 0, [...a.subarray(18, 24)]);
  await ask({ do: 'dmxoff', k: 'g1' }); await sleep(60); const n2 = art.got.length; await sleep(1100); ok('Given back: nothing more is sent', art.got.length === n2);
  r = await ask({ do: 'dmx', k: 'g2', proto: 'sacn', ...H, uni: 7, set: [[1, 128]], ms: 0 }); await until(() => acn.got.length); a = acn.got[0];
  ok('sACN: as the standard has it', r.ok && a.length === 638 && a.toString('latin1', 4, 13) === 'ASC-E1.17' && a.readUInt16BE(16) === 0x726e && a.readUInt32BE(18) === 4 && a.readUInt16BE(38) === 0x7258 && a.readUInt32BE(40) === 2 && a[108] === 100 && a[112] === 0 && a.readUInt16BE(113) === 7 && a.readUInt16BE(115) === 0x720b && a[117] === 2 && a[118] === 0xa1 && a.readUInt16BE(121) === 1 && a.readUInt16BE(123) === 513 && a[125] === 0 && a[126] === 128, [r, a && a.length]);
  await ask({ do: 'dmxoff', k: 'g2' }); await until(() => acn.got.filter(b => b[112] === 0x40).length === 3); ok('Given back: said three times', acn.got.slice(-3).every(b => b[112] === 0x40));
  const u0 = await ask({ do: 'dmx', k: 'g3', proto: 'sacn', ...H, uni: 0, set: [], ms: 0 }); ok('sACN has no universe 0', !u0.ok && /no such universe/.test(u0.error), u0);

  await new Promise(r => { server.close(r); server.closeAllConnections(); }); web.close(); web.closeAllConnections(); open.forEach(f => { try { f(); } catch (e) {} }); await sleep(30); fs.rmSync(dir, { recursive: true, force: true });
}

function boot(seed, before) {
  const sent = [], posts = [], dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} disconnect() {} }; w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => { errors.push('it asked'); return true; }; w.alert = (m) => errors.push('alert: ' + m); w.TextEncoder = TextEncoder;
      w.answer = { ok: true, text: 'Sent' }; w.midi = [];
      w.fetch = (u, q) => { u = String(u); let j = {}; if (/\/bin$/.test(u)) j = { files: [], dir: '/x' }; if (/\/gear$/.test(u)) { sent.push(JSON.parse(q.body)); j = w.answer; } if (/\/show$/.test(u) && q && q.method === 'POST') posts.push(JSON.parse(q.body)); return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(j), text: () => Promise.resolve(JSON.stringify(j)) }); };
      const outs = new Map([['a', { id: 'a', name: 'Desk', state: 'connected', send: (b) => w.midi.push(['Desk', ...b]) }], ['b', { id: 'b', name: 'Loop', state: 'connected', send: (b) => w.midi.push(['Loop', ...b]) }]]);
      w.navigator.requestMIDIAccess = (o) => Promise.resolve({ inputs: new Map(), outputs: outs, sysexEnabled: !!o.sysex });
      w.HTMLCanvasElement.prototype.getContext = function () { return new Proxy({ measureText: () => ({ width: 100 }), createLinearGradient: () => ({ addColorStop() {} }) }, { get: (o, k) => (k in o ? o[k] : () => {}), set: () => true }); };
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; }; w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
      w.console.error = (...a) => { const m = a.join(' ').slice(0, 300); if (!/getContext/.test(m)) errors.push(m); }; w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message));
      Object.keys(seed || {}).forEach(k => w.localStorage.setItem(k, typeof seed[k] === 'string' ? seed[k] : JSON.stringify(seed[k]))); if (before) before(w);
    } });
  return { W: dom.window, D: dom.window.document, sent, posts };
}
const GEAR = [{ id: 'gl', kind: 'lights', name: 'Lights', host: '10.0.0.5', uni: 2, cmds: [{ id: 'c1', name: 'Blue', ms: 1500, set: [{ c: '1-3, 8', v: 200 }, { c: '20, 30', rgb: '#1020ff' }] }, { id: 'c2', name: 'Empty', set: [] }] },
  { id: 'gm', kind: 'midi', name: 'Desk', out: 'loop', cmds: [{ id: 'c1', name: 'Go', t: 'msc', w: 'go', cue: '12.5', lst: '1' }, { id: 'c2', name: 'Pad', t: 'on', ch: 3, n: 64, v: 90 }, { id: 'c3', t: 'mmc', w: 'rec' }] },
  { id: 'gp', kind: 'ptz', name: 'Camera 1', host: '10.0.0.6', cmds: [{ id: 'c1', name: 'Pulpit', n: 3 }] }, { id: 'gx', kind: 'hologram', name: 'Later', beam: 9, cmds: [{ id: 'c1', name: 'Shine' }] }];
const DOC = (o) => Object.assign({ v: 1, folders: [], themes: [{ id: 't1', name: 'Blue' }], playlists: [], props: [], msgs: [], timers: [], audio: [], gear: GEAR, macros: [{ id: 'm1', name: 'Walk in', steps: [{ do: 'gear', id: 'gl', cmd: 'c1' }, { do: 'gear', id: 'gp', cmd: 'c1' }] }],
  pres: [{ id: 'pa', name: 'Song', themeId: 't1', groups: [{ id: 'ga', name: 'Verse 1', kind: 'verse', slides: [{ id: 's0', text: 'First' }, { id: 's1', text: 'Second', acts: [{ do: 'gear', id: 'gp', cmd: 'c1' }] }, { id: 's2', text: 'Third', acts: [{ do: 'gear', id: 'gp', cmd: 'c1' }] }] }], arrs: [] }] }, o);
const SEED = (doc, ui) => ({ 'pplt.shows.v1': doc || DOC(), 'pplt.view.v1': '"shows"', 'pplt.showsui.v1': Object.assign({ pres: 'pa', sel: 's0', gear: true }, ui) });

(async () => {
  await wire();
  const { W, D, sent } = boot(SEED()), $ = (id) => D.getElementById(id); await until(() => W.ltShows && D.querySelector('[data-sid="s1"], .sh-tile')); await sleep(150); const T = W.ltShows, E = (s) => W.eval(s), J = (x) => JSON.stringify(x);
  const btn = (r, t) => [...r.querySelectorAll('button')].find(b => b.textContent.trim() === t), click = (n) => n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true })), type = (n, v) => { n.value = v; n.dispatchEvent(new W.Event('input', { bubbles: true })); n.dispatchEvent(new W.Event('change', { bubbles: true })); };
  const toast = () => [...D.querySelectorAll('.sh-toast, #shToast, .toast')].map(n => n.textContent).join(' | '), items = () => [...D.querySelectorAll('.ctx-menu button.ctx-it')], item = (t) => items().find(b => (b.querySelector('.ctx-l') || b).textContent.trim() === t);

  ok('The list is kept, and one of a kind from a newer version whole', J(T.doc().gear.map(g => g.kind)) === J(['lights', 'midi', 'ptz', 'hologram']) && T.doc().gear[3].beam === 9 && T.doc().gear[3].cmds[0].name === 'Shine' && T.doc().gear[2].port === 1259, T.doc().gear);
  ok('Nonsense isn\'t', E('normGear')(null) === null && E('normGear')({ kind: '<b>' }) === null && E('normGear')({ kind: 'lights', uni: 99999, p: 'x' }).uni === 32767 && E('normGearCmd')({ t: 'on', n: 400, v: -3, ch: 99 }, 'midi').n === 127);
  const msg = (g, c) => E('gearMsg')(E('normGear')(g), E('normGearCmd')(c, g.kind)), bytes = (q) => [...Buffer.from(q.data[q.data.length - 1], 'base64')], str = (q, i) => Buffer.from(q.data[i == null ? q.data.length - 1 : i], 'base64').toString('latin1');
  ok('Channels and colors: ranges, lists, red green and blue on three', J(E('lightSet')(E('normGearCmd')({ set: [{ c: '1 - 3, 8', v: 200 }, { c: '20, 511', rgb: '#1020ff' }] }, 'lights'))) === J([[1, 200], [2, 200], [3, 200], [8, 200], [20, 16], [21, 32], [22, 255], [511, 16], [512, 32]]), E('lightSet')(E('normGearCmd')({ set: [{ c: '1 - 3, 8', v: 200 }, { c: '20, 511', rgb: '#1020ff' }] }, 'lights')));
  ok('MIDI: a note, a control, a program', J(msg({ kind: 'midi' }, { t: 'on', ch: 2, n: 60, v: 100 }).midi) === '[145,60,100]' && J(msg({ kind: 'midi' }, { t: 'cc', ch: 16, n: 7, v: 1 }).midi) === '[191,7,1]' && J(msg({ kind: 'midi' }, { t: 'pc', ch: 1, n: 5 }).midi) === '[192,5]');
  ok('Machine control and show control', J(msg({ kind: 'midi' }, { t: 'mmc', w: 'rec' }).midi) === '[240,127,127,6,6,247]' && J(msg({ kind: 'midi' }, { t: 'msc', w: 'go', cue: '1.5', lst: '2', dev: 4 }).midi) === '[240,127,4,2,127,1,49,46,53,0,50,247]' && J(msg({ kind: 'midi' }, { t: 'msc', w: 'off', cue: '3' }).midi) === '[240,127,127,2,127,8,247]');
  const H = { host: '10.0.0.6' }; ok('A camera\'s position, and Sony\'s own way of it', J(bytes(msg({ kind: 'ptz', ...H }, { n: 3 }))) === '[129,1,4,63,2,3,255]' && msg({ kind: 'ptz', ...H }, { n: 3 }).port === 1259 && J(bytes(msg({ kind: 'ptz', p: 'sony', ...H }, { n: 3 }))) === '[1,0,0,7,0,0,0,1,129,1,4,63,2,2,255]' && msg({ kind: 'ptz', p: 'sony', ...H }, { n: 3 }).port === 52381);
  ok('OSC: whole numbers, decimals, words', str(msg({ kind: 'osc', ...H }, { at: '/cue/1', args: '7 0.5 "two words" true' })) === '/cue/1\0\0,ifsT\0\0\0' + '\0\0\0\x07' + '\x3f\0\0\0' + 'two words\0\0\0', str(msg({ kind: 'osc', ...H }, { at: '/cue/1', args: '7 0.5 "two words" true' })));
  ok('OSC without a / is said before it is sent', /begin with/.test(msg({ kind: 'osc', ...H }, { at: 'cue' }).err));
  ok('A Ross switcher, a relay box, typed bytes', str(msg({ kind: 'ross', ...H }, { t: 'cc', b: 2, n: 5 })) === 'CC 2:05\r\n' && str(msg({ kind: 'relay', ...H }, { at: '1:2', w: 'pulse' }), 0) === 'setstate,1:2,1\r' && msg({ kind: 'relay', ...H }, { at: '1:2', w: 'pulse' }).data.length === 2 && J([...Buffer.from(msg({ kind: 'tcp', port: 9, ...H }, { text: 'a\\x1b\\r\\\\é', end: 'lf' }).data[0], 'base64')]) === J([97, 27, 13, 92, 195, 169, 10]));
  ok('Without an address it is said, not sent', /no address/.test(msg({ kind: 'hyper' }, {}).err || E('gearMsg')(E('normGear')({ kind: 'hyper' }), { id: '_rec' }).err));

  // from a slide, a macro, a button
  T.go('pa', 1); await until(() => sent.length); ok('A slide\'s own: the camera turns when it goes up', sent.length === 1 && sent[0].do === 'udp' && sent[0].host === '10.0.0.6' && T.live().slide === 's1', [sent, T.live()]);
  sent.length = 0; T.macro('m1'); await until(() => sent.length === 2); ok('A macro: the lights and the camera', sent.length === 2 && sent[0].do === 'dmx' && sent[0].k === 'gl' && sent[0].ms === 1500 && sent[0].set.length === 10, sent);
  ok('Its steps in words', T.steps('m1') === undefined || /Lights: Blue/.test(J(T.steps('m1'))), T.steps('m1'));
  ok('In the list a button, a pad or a key can do', T.btn.list().some(g => g.name === 'Equipment' && g.items.some(i => i.a === 'gear/gp:c1' && i.name === 'Camera 1: Pulpit') && g.items.some(i => i.a === 'gear/gp:_home')));
  sent.length = 0; let r = T.btn.run('gear/gp:_home'); await until(() => sent.length); ok('From a button', !r.err && J([...Buffer.from(sent[0].data[0], 'base64')]) === '[129,1,6,4,255]', [r, sent]);
  r = T.btn.run('gear/gone:c1'); ok('One that was deleted', !!r.err, r); r = T.btn.run('gear/gl:c2'); ok('One without channels says so', /no channels yet/.test(r.err || ''), r);
  T.btn.run('gear/gm:c2'); await until(() => W.midi.length); ok('MIDI goes to the output with that name', J(W.midi) === J([['Loop', 146, 64, 90]]), W.midi);
  W.midi.length = 0; T.btn.run('gear/gm:c1'); await until(() => W.midi.length); ok('Show control too', W.midi[0] && W.midi[0][1] === 240 && W.midi[0].length === 14, W.midi);
  W.answer = { ok: false, error: 'It didn\'t answer.' }; D.querySelectorAll('.sh-toast, .toast').forEach(n => n.remove()); T.go('pa', 2); await sleep(120); const t1 = D.body.textContent.includes('Camera 1: Pulpit\u201d wasn\u2019t done: it didn\'t answer'); ok('A slide whose command didn\'t arrive: said', t1);
  const st = T.gear.st(); ok('And the list knows', st.gp && !st.gp.ok && /didn't answer/.test(st.gp.why), st); T.go('pa', 1); await sleep(80); ok('Not said again at every slide', !T.gear.st().gp.first); W.answer = { ok: true, text: '' };
  T.go('pa', 2); await sleep(80); ok('Fine again', T.gear.st().gp.ok);

  // its place in the menus
  const groups = T.actGroups(); ok('In the Actions tab', groups.some(g => g.name === 'Equipment' && g.items.some(i => i.t === 'Lights: Blue' && i.step.cmd === 'c1')), groups.map(g => g.name));
  const menu = T.stepMenu('m1'), eq = menu.find(i => i && i.label === 'Equipment'); eq.sub.find(i => i.label === 'Camera 1').sub.find(i => i.label === 'Home position').run(); let given = T.doc().macros[0].steps[2]; ok('In the menu of a macro or a slide', J(given) === J({ do: 'gear', id: 'gp', cmd: '_home' }), given); T.undo();

  // the window
  T.gear.open('gl'); await until(() => $('shGear')); ok('The window: all of them, the one asked for open', D.querySelectorAll('.sh-gear .gi:not([data-g^="~"])').length === 4 && D.querySelectorAll('.sh-gear .gi[data-g^="~"]').length === 2 && $('shGearName').value === 'Lights' && D.querySelectorAll('#shGearCmds .gb').length === 4, D.querySelectorAll('#shGearCmds .gb').length);
  ok('A dot for how the last one went', D.querySelector('.gi[data-g="gp"] i').className === 'ok' && D.querySelector('.gi[data-g="gx"] i').className === '');
  click(D.querySelector('[data-c="c1"] button.nm')); await until(() => $('shGearLv0')); type($('shGearLv0'), '51'); type($('shGearCh0'), '1-4'); type($('shGearMs'), '2.5'); type($('shGearCn'), 'Deep blue'); let c = T.doc().gear[0].cmds[0]; ok('A scene changed: its level, channels, time and name', c.set[0].v === 51 && c.set[0].c === '1-4' && c.ms === 2500 && c.name === 'Deep blue' && /20%/.test(D.querySelector('.sh-gear .lr output').textContent), c);
  click($('shGearRgbAdd')); await until(() => $('shGearRgb2')); type($('shGearCh2'), '40'); click($('shGearRest')); c = T.doc().gear[0].cmds[0]; ok('A color added, and the others out', c.set.length === 3 && c.set[2].rgb && c.set[2].c === '40' && c.rest === true, c);
  sent.length = 0; click(btn(D.querySelector('[data-c="c1"]'), 'Try it')); await until(() => sent.length && $('shGearSay').textContent); ok('Try it sends it, and says how it went', sent[0].do === 'dmx' && sent[0].dark === true && /was sent/.test($('shGearSay').textContent), [sent, $('shGearSay').textContent]);
  click($('shGearCmd')); await until(() => T.doc().gear[0].cmds.length === 3); ok('A new scene, open and ready for its name', D.activeElement === $('shGearCn') && D.querySelectorAll('.gb.open').length === 1);
  type($('shGearP'), 'sacn'); await sleep(20); ok('sACN', T.doc().gear[0].p === 'sacn'); type($('shGearP'), 'artnet');
  click(D.querySelector('.gi[data-g="gm"]')); await until(() => $('shGearOut') && $('shGearOut').options.length > 2); ok('MIDI: the outputs there are, and one that isn\'t here now', [...$('shGearOut').options].map(o => o.value).join() === ',Desk,Loop,loop', [...$('shGearOut').options].map(o => o.value));
  click(D.querySelector('[data-c="c2"] button.nm')); await until(() => $('shGearT')); type($('shGearT'), 'msc'); await until(() => $('shGearCue')); type($('shGearCue'), '7a'); c = T.doc().gear[1].cmds[1]; ok('What it sends, changed', c.t === 'msc' && c.cue === '7' && c.n === undefined && c.name === 'Pad', c);
  click(D.querySelector('.gi[data-g="gx"]')); ok('One from a newer version: left alone', /newer version/.test(D.querySelector('.sh-gear .gr').textContent) && !$('shGearName'));
  click($('shGearAdd')); await until(() => item('Projector or TV')); click(item('Projector or TV')); await until(() => T.doc().gear.length === 5); type($('shGearHost'), ' 10.0.0.9 '); type($('shGearPw'), 'secret'); const g = T.doc().gear[4];
  ok('It has an id of its own, and so has a command without one', /^[A-Za-z0-9]{4,40}$/.test(g.id || '') && new Set(T.doc().gear.map(x => x.id)).size === 5 && /^[A-Za-z0-9]{4,40}$/.test(E('normGearCmd')({ name: 'x' }, 'ptz').id || '') && E('normGear')({ kind: 'ptz' }).id !== E('normGear')({ kind: 'ptz' }).id, T.doc().gear.map(x => x.id));
  ok('A projector added: its address, and what it can always do', g.kind === 'pj' && g.host === '10.0.0.9' && g.port === 4352 && !!D.querySelector('[data-c="_blank"]') && !$('shGearCmd'), g);
  ok('Its password stays on this computer', !/secret/.test(J(T.doc())) && /secret/.test(W.localStorage.getItem('pplt.gear.v1')));
  sent.length = 0; click(btn(D.querySelector('[data-c="_on"]'), 'Try it')); await until(() => sent.length); ok('And goes with what is sent', sent[0].do === 'pj' && sent[0].pw === 'secret' && str(sent[0]) === '%1POWR 1\r', sent);
  click(D.querySelector('.sh-gear .tp .sh-ib')); await until(() => item('Delete')); click(item('Delete')); await sleep(30); ok('Deleted', T.doc().gear.length === 4); T.undo(); ok('And back with Undo', T.doc().gear.length === 5);
  click($('shGearOn')); await sleep(20); ok('This computer doesn\'t control it any more', T.ui().gear === false); click(btn(D, 'Done')); await until(() => !$('shGear'));
  sent.length = 0; T.go('pa', 1); await sleep(80); ok('Then a slide sends nothing, without a word', sent.length === 0 && T.live().slide === 's1'); r = T.btn.run('gear/gp:c1'); ok('A press says why', /isn\u2019t the one/.test(r.err || ''), r);

  // keys
  const KD = (key, code, o) => { const e = new W.KeyboardEvent('keydown', Object.assign({ key, code, bubbles: true, cancelable: true }, o)); (D.activeElement || D.body).dispatchEvent(e); return e; };
  ok('The app\'s own keys can\'t be taken', T.keys.no('F1') && T.keys.no('F3') && T.keys.no('Ctrl+C') && T.keys.no('Shift+/') && !T.keys.no('F9') && !T.keys.no('K') && !T.keys.no('Ctrl+Alt+C'), ['F1', 'F3', 'Ctrl+C', 'Shift+/', 'F9', 'K', 'Ctrl+Alt+C'].map(k => T.keys.no(k)));
  T.keys.box({ find: 'Walk in' }); await until(() => $('shKeyBox')); const row = (a) => D.querySelector('#shKeyBox .br[data-a="' + a + '"]'); ok('The window finds what is asked for', !!row('macro/m1') && !row('next'));
  click(btn(row('macro/m1'), 'Set a key')); KD('F1', 'F1'); await sleep(20); ok('F1 is refused, with why', /clears everything/.test(D.querySelector('#shKeyBox .kh').textContent) && !Object.keys(T.keys.map()).length, D.querySelector('#shKeyBox .kh').textContent);
  KD('Control', 'ControlLeft', { ctrlKey: true }); KD('\u02da', 'KeyK', { altKey: true, ctrlKey: true }); await sleep(20); ok('Ctrl and Alt with a letter, whatever it types', T.keys.map()['Ctrl+Alt+K'] === 'macro/m1', T.keys.map());
  type($('shKeyFind'), 'Clear the props'); click(btn(row('clear/props'), 'Set a key')); KD('k', 'KeyK'); await sleep(20); type($('shKeyFind'), 'Next slide'); click(btn(row('next'), 'Set a key')); KD('Escape', 'Escape'); await sleep(20); ok('Esc leaves it, and the window stays', !!$('shKeyBox') && Object.keys(T.keys.map()).length === 2, T.keys.map());
  click(btn(row('next'), 'Set a key')); KD('5', 'Numpad5'); await sleep(20); ok('A key of the number pad is its own', T.keys.map()['Num 5'] === 'next', T.keys.map()); type($('shKeyFind'), ''); ok('Yours are on top', $('shKeyBox').querySelector('h4').textContent === 'Your keys' && $('shKeyBox').querySelectorAll('.mk').length === 3);
  click(btn(D, 'Done')); await until(() => !$('shKeyBox')); if (D.activeElement) D.activeElement.blur(); T.go('pa', 0); KD('5', 'Numpad5'); await sleep(30); ok('Pressed: the next slide', T.live().slide === 's1', T.live().slide);
  click(D.getElementById('shGearOn') || D.body); W.eval('0'); T.gear.open(); await until(() => $('shGearOn')); click($('shGearOn')); click(btn(D, 'Done')); await until(() => !$('shGear')); sent.length = 0; KD('\u02da', 'KeyK', { altKey: true, ctrlKey: true }); await until(() => sent.length === 2); ok('A macro from the keyboard', sent.length === 2, sent);
  const q = $('shSearch'); if (q) { q.focus(); const before = T.live().slide; KD('5', 'Numpad5'); await sleep(30); ok('Not while words are typed', T.live().slide === before); q.blur(); } else ok('Not while words are typed', false, 'no search box');
  ok('Kept on this computer', J(JSON.parse(W.localStorage.getItem('pplt.keys.v1')).map) === J(T.keys.map()) && !/Num 5/.test(J(T.doc())));
  W.eval('0'); KD('?', 'Slash', { shiftKey: true }); await until(() => D.querySelector('.lt-ask')); ok('In the list of shortcuts', /Your own keys/.test(D.body.textContent) && /Num 5/.test(D.querySelector('.lt-ask').textContent)); 
  ok('No errors', !errors.length, errors); W.close();
  console.log('\nSHOWS EQUIPMENT RESULT  pass=' + pass + '  fail=' + fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  ' + (e && e.stack || e)); process.exit(1); });
