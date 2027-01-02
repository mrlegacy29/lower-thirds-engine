// SHOWS, lighting consoles: a cue on a slide, sent to the console as the slide goes up; and a console that
// runs the slides.
//
// Checked here, against pretend consoles on this computer only:
//   - what each make is sent, as its own manual has it: Eos, ColorSource, grandMA2 and 3, MagicQ, QuickQ, ONYX,
//     Hog 4, Avolites, Lightkey, MIDI Show Control and any other over OSC; what can't be said is told in words;
//   - relay.js: several web addresses one after another; OSC that comes in, only while it is on;
//   - right-click a slide, Lighting cue: from no console at all to a cue on the slide; the next one with one click;
//     several slides at once; changed, tried, taken off; its number on the slide's picture;
//   - it is sent when the slide goes up, from a macro and from a button, by one computer;
//   - an older version of the app keeps what it doesn't know;
//   - over OSC: next, back, a slide, an item, a macro, a look, a prop, clear, by number and by name.
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http'), dgram = require('dgram');
const { JSDOM } = require('jsdom'), relay = require('../relay');
const ROOT = path.join(__dirname, '..'), html = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), errors = [], J = JSON.stringify;
const until = async (f, ms) => { const t = Date.now(); while (!f() && Date.now() - t < (ms || 4000)) await sleep(15); return !!f(); };
// an OSC message, as a console writes it: strings, whole numbers (i), decimals ({f})
const osc = (at, ...a) => { const pad = (s) => Buffer.concat([Buffer.from(s, 'utf8'), Buffer.alloc(4 - Buffer.byteLength(s) % 4)]), n = (v, k) => { const b = Buffer.alloc(4); k ? b.writeFloatBE(v) : b.writeInt32BE(v); return b; };
  return Buffer.concat([pad(at), pad(',' + a.map(x => typeof x === 'string' ? 's' : typeof x === 'object' ? 'f' : typeof x === 'boolean' ? (x ? 'T' : 'F') : 'i').join(''))].concat(a.filter(x => typeof x !== 'boolean').map(x => typeof x === 'string' ? pad(x) : typeof x === 'object' ? n(x.f, 1) : n(x)))); };
const bundle = (...l) => Buffer.concat([Buffer.from('#bundle\0'), Buffer.alloc(8)].concat(...l.map(b => { const n = Buffer.alloc(4); n.writeInt32BE(b.length); return [n, b]; })));

async function wire() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ltlight')), web = http.createServer((q, a) => { web.got.push([q.url, Date.now()]); setTimeout(() => { a.statusCode = /gone/.test(q.url) ? 404 : 200; a.end('ok'); }, 40); }); web.got = []; await new Promise(r => web.listen(0, '127.0.0.1', r));
  const free = () => new Promise(r => { const s = dgram.createSocket('udp4'); s.bind(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  const server = relay.createServer(path.join(ROOT, 'lt.html'), { mediaDir: path.join(dir, 'media'), remoteFile: path.join(dir, 'remote.json'), gearWait: 500, gearEar: '127.0.0.1' }); await new Promise(r => server.listen(0, '127.0.0.1', r)); const port = server.address().port, con = { got: [] };
  await new Promise((res) => { con.req = http.get({ host: '127.0.0.1', port, path: '/events?role=console', headers: { Accept: 'text/event-stream' } }, (a) => { let t = ''; a.on('data', d => { t += d; let i; while ((i = t.indexOf('\n\n')) >= 0) { const l = t.slice(0, i).split('\n').find(x => x.startsWith('data:')); t = t.slice(i + 2); if (l) { try { const m = JSON.parse(l.slice(5)); if (m.type === 'desk') con.got.push(m); } catch (e) {} } } }); a.on('error', () => {}); res(); }); con.req.on('error', () => {}); });
  const ask = (q, head) => new Promise((res) => { const b = J(q), r = http.request({ host: '127.0.0.1', port, path: '/gear', method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(b) }, head) }, (a) => { let t = ''; a.on('data', d => t += d); a.on('end', () => { let j = {}; try { j = JSON.parse(t); } catch (e) {} res(Object.assign({ code: a.statusCode }, j)); }); }); r.end(b); });
  const W = 'http://127.0.0.1:' + web.address().port;
  let r = await ask({ do: 'http', url: W + '/cue', method: 'GET', next: [W + '/play'] }); ok('Two web addresses: the second once the first has answered', r.ok && web.got.map(x => x[0]).join() === '/cue,/play' && web.got[1][1] - web.got[0][1] >= 35, [r, web.got]);
  web.got.length = 0; r = await ask({ do: 'http', url: W + '/gone', method: 'GET', next: [W + '/play'] }); ok('The first says no: the second isn\'t asked', !r.ok && /404/.test(r.error) && web.got.length === 1, [r, web.got]);
  r = await ask({ do: 'http', url: W + '/cue', method: 'GET', next: ['file:///etc/hosts'] }); ok('Only web addresses', !r.ok, r);

  const P = await free(), d1 = dgram.createSocket('udp4'), put = (b, p) => new Promise(q => d1.send(b, p || P, '127.0.0.1', q)), heard = () => [].concat(...con.got.filter(m => m.osc).map(m => m.osc));
  await put(osc('/shows/next')); await sleep(80); ok('Nothing is listened to until it is turned on', !heard().length);
  r = await ask({ do: 'listen', proto: 'osc', uni: P }); ok('OSC in: on', r.ok && r.desk.on && r.desk.proto === 'osc' && r.desk.uni === P && r.desk.from === '', r);
  await put(osc('/shows/slide', 3)); await until(() => heard().length); ok('An address with a number, passed on to the console page', J(heard()) === J([['/shows/slide', 3]]), heard()); con.got.length = 0;
  await put(osc('/shows/macro', 'Offering \u2013 low', { f: 0.5 }, true)); await until(() => heard().length); ok('Words, decimals, yes and no', J(heard()) === J([['/shows/macro', 'Offering \u2013 low', 0.5, true]]), heard()); con.got.length = 0;
  await put(bundle(osc('/shows/clear', 2), bundle(osc('/shows/next')))); await until(() => heard().length === 2); ok('A bundle, and one inside it', J(heard()) === J([['/shows/clear', 2], ['/shows/next']]), heard()); con.got.length = 0;
  await put(Buffer.from('hello there')); await put(Buffer.from('#bundle\0' + 'x'.repeat(20))); await put(Buffer.from([47])); await put(osc('/shows/next').subarray(0, 9)); await put(Buffer.concat([Buffer.from('/a\0\0,iii\0\0\0\0'), Buffer.alloc(4)])); await put(osc('/shows/back')); await until(() => heard().some(m => m[0] === '/shows/back')); ok('What isn\'t OSC does no harm', heard().every(m => m[0][0] === '/' && m.every(x => x !== null)), heard());
  r = await ask({ do: 'listen', proto: 'osc', uni: P }); ok('Who it was is known', r.desk.from === '127.0.0.1', r);
  const P2 = await free(), taken = dgram.createSocket('udp4'); await new Promise(q => taken.bind(P2, '127.0.0.1', q)); r = await ask({ do: 'listen', proto: 'osc', uni: P2 }); ok('A port another program has: said, with what to do', !r.ok && /another one/.test(r.error), r); taken.close();
  r = await ask({ do: 'listen', proto: 'osc', uni: 80 }); const site = await ask({ do: 'listen', proto: 'osc', uni: P }, { Origin: 'https://example.com' }); ok('A port that can\'t be; and no other site\'s page can turn it on', !r.ok && /1024/.test(r.error) && site.code === 403, [r, site]);
  await ask({ do: 'listen', proto: 'osc', uni: P }); r = await ask({ do: 'listenoff' }); con.got.length = 0; await put(osc('/shows/next')); await sleep(80); ok('Off: nothing is heard', r.ok && !r.desk.on && !heard().length, r);
  d1.close(); con.req.destroy(); web.close(); web.closeAllConnections(); await new Promise(q => { server.close(q); server.closeAllConnections(); }); await sleep(30); fs.rmSync(dir, { recursive: true, force: true });
}

function boot(seed, page) {
  const sent = [], dom = new JSDOM(page || html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} disconnect() {} }; w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => { errors.push('it asked'); return true; }; w.alert = (m) => errors.push('alert: ' + m); w.TextEncoder = TextEncoder; w.answer = { ok: true, text: 'Sent' }; w.midi = [];
      w.fetch = (u, q) => { u = String(u); let j = {}; if (/\/bin$/.test(u)) j = { files: [], dir: '/x' }; if (/\/gear$/.test(u)) { const b = JSON.parse(q.body); sent.push(b); j = /^listen/.test(b.do) ? { ok: true, desk: { on: b.do === 'listen', proto: b.proto, uni: b.uni, from: '', err: '', ip: ['192.168.1.20'] } } : w.answer; } return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(j), text: () => Promise.resolve(J(j)) }); };
      const outs = new Map([['a', { id: 'a', name: 'Desk', state: 'connected', send: (b) => w.midi.push([...b]) }]]); w.navigator.requestMIDIAccess = (o) => Promise.resolve({ inputs: new Map(), outputs: outs, sysexEnabled: !!o.sysex });
      w.HTMLCanvasElement.prototype.getContext = function () { return new Proxy({ measureText: () => ({ width: 100 }), createLinearGradient: () => ({ addColorStop() {} }) }, { get: (o, k) => (k in o ? o[k] : () => {}), set: () => true }); };
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; }; w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
      w.console.error = (...a) => { const m = a.join(' ').slice(0, 300); if (!/getContext/.test(m)) errors.push(m); }; w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message));
      Object.keys(seed).forEach(k => w.localStorage.setItem(k, typeof seed[k] === 'string' ? seed[k] : J(seed[k])));
    } });
  return { W: dom.window, D: dom.window.document, sent };
}
const CUE = /^Lighting cue/;
const DOC = (o) => Object.assign({ v: 1, folders: [], themes: [{ id: 't1', name: 'Blue' }], props: [{ id: 'o1', name: 'Logo', text: 'LOGO' }], msgs: [], timers: [], audio: [], gear: [], macros: [{ id: 'm1', name: 'Walk in', steps: [{ do: 'prop', id: 'o1', on: true }] }, { id: 'm2', name: 'Offering', steps: [{ do: 'clear', what: 'props' }] }],
  playlists: [{ id: 'l1', name: 'Sunday', items: [{ id: 'h', kind: 'header', name: 'Start' }, { id: 'i1', kind: 'pres', ref: 'pa' }, { id: 'i2', kind: 'pres', ref: 'pb' }] }],
  pres: [{ id: 'pa', name: 'Song', themeId: 't1', groups: [{ id: 'ga', name: 'Verse 1', kind: 'verse', slides: [0, 1, 2, 3, 4].map(i => ({ id: 's' + i, text: 'Words ' + i })) }], arrs: [] }, { id: 'pb', name: 'Next song', themeId: 't1', groups: [{ id: 'gb', name: 'Verse 1', kind: 'verse', slides: [{ id: 'b0', text: 'Another' }] }], arrs: [] }] }, o);
const SEED = (doc, ui) => ({ 'pplt.shows.v1': doc || DOC(), 'pplt.view.v1': '"shows"', 'pplt.showsui.v1': Object.assign({ pres: 'pa', sel: 's0', list: 'l1' }, ui) });
const kit = (W, D) => { const k = { $: (id) => D.getElementById(id), click: (n) => n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true })), type: (n, v) => { n.value = v; n.dispatchEvent(new W.Event('input', { bubbles: true })); n.dispatchEvent(new W.Event('change', { bubbles: true })); },
  btn: (t) => [...D.querySelectorAll('.lt-ask button')].reverse().find(b => b.textContent.trim() === t), items: () => [...D.querySelectorAll('.ctx-menu button.ctx-it')], lab: (b) => (b.querySelector('.ctx-l') || b).textContent.trim(), item: (t) => k.items().reverse().find(b => typeof t === 'string' ? k.lab(b) === t : t.test(k.lab(b))),
  tile: (id) => D.querySelector('.sh-tile[data-sid="' + id + '"]') || [...D.querySelectorAll('.sh-tile')][+id.slice(1)], toast: () => [...D.querySelectorAll('.sh-toast, #shToast, .toast')].map(n => n.textContent).join(' | '),
  // right-click a slide, and down the menu
  go: async (id, ...p) => { k.tile(id).dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 50, clientY: 50 })); for (const t of p) { if (!await until(() => k.item(t))) return false; k.click(k.item(t)); await sleep(15); } return true; } }; return k; };

(async () => {
  await wire();
  const { W, D, sent } = boot(SEED()), K = kit(W, D), $ = K.$; await until(() => W.ltShows && D.querySelector('.sh-tile')); await sleep(150); const T = W.ltShows, E = (s) => W.eval(s);

  // what each make is sent
  const text = (b) => Buffer.from(b, 'base64').toString('latin1'), num = (s) => { const b = Buffer.from(s, 'latin1'); return b; };
  const out = (p, c, g, pw) => { const G = E('normGear')(Object.assign({ kind: 'desk', p, host: '10.0.0.8', l: '2' }, g)), q = E('deskMsg')(G, E('normDeskCmd')(c), pw); if (q.err) return 'no: ' + q.err; if (q.midi) return 'midi ' + q.midi.map(b => b.toString(16).padStart(2, '0')).join(' '); if (q.do === 'http') return [q.url].concat(q.next || []).join(' > '); if (E('DESKS')[p].by !== 'osc') return q.do + ' ' + q.port + ' ' + q.data.map(text).join('');
    const s = text(q.data[0]), at = s.slice(0, s.indexOf('\0')), t = s.slice(s.indexOf(',')), tags = t.slice(1, t.indexOf('\0')), rest = num(t.slice((t.indexOf('\0') + 4) & ~3)); return q.do + ' ' + q.port + ' ' + at + (tags ? ' ' + (tags === 's' ? rest.toString('latin1').replace(/\0+$/, '') : tags === 'f' ? 'f' + +rest.readFloatBE(0).toFixed(3) : 'i' + rest.readInt32BE(0)) : ''); };
  const same = (n, l) => { const bad = l.filter(([a, b]) => a !== b); ok(n, !bad.length, bad); };
  same('Eos: cue, go, macro, submaster', [[out('eos', { w: 'cue', q: '5.5' }), 'udp 8000 /eos/cue/2/5.5/fire'], [out('eos', { w: 'cue', q: '5', l: '7' }), 'udp 8000 /eos/cue/7/5/fire'], [out('eos', { w: 'cue', q: '5' }, { l: '' }), 'udp 8000 /eos/cue/5/fire'], [out('eos', { w: 'go' }), 'udp 8000 /eos/key/go_0'], [out('eos', { w: 'mac', n: '12' }), 'udp 8000 /eos/macro/12/fire'], [out('eos', { w: 'lev', l: '4', v: 50 }), 'udp 8000 /eos/sub/4 f0.5'], [out('eos', { w: 'lev', l: '4', v: 100 }), 'udp 8000 /eos/sub/4 f1']]);
  same('ColorSource', [[out('cs', { w: 'cue', q: '12' }), 'udp 8000 /cs/playback/gotocue/12'], [out('cs', { w: 'back' }), 'udp 8000 /cs/playback/goback'], [out('cs', { w: 'stop' }), 'udp 8000 /cs/playback/pause'], [out('cs', { w: 'lev', l: '3', v: 25 }), 'udp 8000 /cs/playback/3/level f0.25']]);
  same('grandMA3: what would be typed, as one piece of text', [[out('ma3', { w: 'cue', q: '5' }), 'udp 8000 /cmd Goto Cue 5 Sequence 2'], [out('ma3', { w: 'go' }, { pre: '/show ' }), 'udp 8000 /show/cmd Go+ Sequence 2'], [out('ma3', { w: 'off' }), 'udp 8000 /cmd Off Sequence 2'], [out('ma3', { w: 'raw', t: 'Label Cue 1 "Blue wash"' }), 'udp 8000 /cmd Label Cue 1 "Blue wash"']]);
  same('grandMA2: signs in, then says it', [[out('ma2', { w: 'cue', q: '5' }, { user: 'slides' }, 'pw 1'), 'tcp 30000 Login "slides" "pw 1"\r\nGoto Cue 5 Executor 2\r\n'], [out('ma2', { w: 'go' }, { user: 'slides', l: '' }), 'tcp 30000 Login "slides" ""\r\nGo\r\n'], [out('ma2', { w: 'go' }, { user: 'a"\r\nDelete' }, 'x"\r\ny'), 'tcp 30000 Login "aDelete" "xy"\r\nGo Executor 2\r\n'], [out('ma2', { w: 'go' }), 'no: it has no user name yet']]);
  same('MagicQ', [[out('mq', { w: 'cue', q: '5.5' }), 'udp 8000 /pb/2/5.5'], [out('mq', { w: 'go' }), 'udp 8000 /pb/2/go'], [out('mq', { w: 'off' }), 'udp 8000 /pb/2/release'], [out('mq', { w: 'lev', l: '1', v: 30 }), 'udp 8000 /pb/1 f0.3'], [out('mq', { w: 'mac', n: '1/3' }), 'udp 8000 /exec/1/3']]);
  same('QuickQ: a point in a cue is a number of its own', [[out('qq', { w: 'cue', q: '2.5' }, { l: '8' }), 'udp 6553 8,2,50J'], [out('qq', { w: 'cue', q: '2.05' }), 'udp 6553 2,2,5J'], [out('qq', { w: 'cue', q: '3' }), 'udp 6553 2,3,0J'], [out('qq', { w: 'go' }), 'udp 6553 2G'], [out('qq', { w: 'lev', l: '4', v: 50 }), 'udp 6553 4,50L']]);
  same('ONYX', [[out('onyx', { w: 'cue', q: '5' }), 'tcp 2323 GTQ 2,5\r\n'], [out('onyx', { w: 'go' }), 'tcp 2323 GQL 2\r\n'], [out('onyx', { w: 'off', l: '9' }), 'tcp 2323 RQL 9\r\n'], [out('onyx', { w: 'lev', l: '4', v: 100 }), 'tcp 2323 SQL 4,255\r\n']]);
  same('Hog 4: list and cue as text, so 2.10 isn\'t 2.1', [[out('hog', { w: 'cue', q: '10' }), 'udp 7001 /hog/playback/go/0 2.10'], [out('hog', { w: 'go' }), 'udp 7001 /hog/playback/go/0 i2'], [out('hog', { w: 'res' }), 'udp 7001 /hog/playback/resume/0 i2'], [out('hog', { w: 'mac', n: '3' }), 'udp 7001 /hog/playback/go/2 i3']]);
  same('Avolites: which cue, then play', [[out('titan', { w: 'cue', q: '3' }), 'http://10.0.0.8:4430/titan/script/2/CueLists/SetNextCue?handle_userNumber=2&stepNumber=3.0 > http://10.0.0.8:4430/titan/script/2/CueLists/Play?handle_userNumber=2'], [out('titan', { w: 'go' }), 'http://10.0.0.8:4430/titan/script/2/CueLists/Play?handle_userNumber=2'], [out('titan', { w: 'raw', t: '/titan/script/Playbacks/KillAllPlaybacks' }), 'http://10.0.0.8:4430/titan/script/Playbacks/KillAllPlaybacks']]);
  same('Lightkey: the address it gives', [[out('key', { w: 'raw', t: ' /live/Songs/cue/Blue/activate ' }), 'udp 21600 /live/Songs/cue/Blue/activate'], [out('key', { w: 'raw', t: 'Blue' }), 'no: its address has to begin with /'], [out('key', { w: 'cue', q: '1' }).slice(0, 25), 'no: Lightkey doesn\u2019t have']]);
  same('MIDI Show Control', [[out('msc', { w: 'cue', q: '5.5' }, { dev: 3 }), 'midi f0 7f 03 02 01 01 35 2e 35 00 32 f7'], [out('msc', { w: 'go' }), 'midi f0 7f 7f 02 01 01 f7'], [out('msc', { w: 'mac', n: '7' }), 'midi f0 7f 7f 02 01 07 07 f7'], [out('msc', { w: 'off' }), 'midi f0 7f 7f 02 01 08 f7']]);
  same('Any other, by its own addresses', [[out('osc', { w: 'cue', q: '5' }), 'udp 8000 /cue/2/5'], [out('osc', { w: 'cue', q: '5' }, { pat: '/LS/List/{list} {cue}', port: 7700 }), 'udp 7700 /LS/List/2 i5']]);
  same('What is missing is said', [[out('eos', { w: 'cue' }), 'no: it has no cue number yet'], [out('eos', { w: 'cue', q: '1' }, { host: '' }), 'no: it has no address yet'], [out('mq', { w: 'lev', v: 5 }), 'no: it doesn\u2019t say which playback'], [out('eos', { w: 'raw' }), 'no: it has nothing to send yet']]);
  ok('Nonsense is made harmless', J(E('normDeskCmd')({ w: 'x', q: 'a5.b5.', l: '<1>', v: 9 })) === J({ w: 'cue', l: '1', q: '5.5' }) && E('normDeskCmd')(null) === null && E('normStep')({ do: 'lx', c: { w: 'go' } }) === null && E('normStep')({ do: 'lx', id: 'g' }) === null, E('normDeskCmd')({ w: 'x', q: 'a5.b5.', l: '<1>', v: 9 }));
  const odd = E('normGear')({ kind: 'desk', p: 'future9', host: '10.0.0.1', cmds: [{ id: 'c', w: 'go' }] }); ok('A make from a newer version is kept, and says so', odd.p === 'future9' && odd.cmds.length === 1 && /newer version/.test(E('gearMsg')(odd, odd.cmds[0]).err), odd);

  // from nothing to a cue on a slide
  const acts = (i) => T.doc().pres[0].groups[0].slides[i].acts || [];
  ok('Right-click a slide, Lighting cue: which console is it?', await K.go('s1', CUE) && /Which console/.test(D.querySelector('.ctx-menu:last-of-type, .ctx-menu').parentNode.textContent) && ['Consoles', 'Programs on a computer', 'Buildings and architecture', 'Any other one'].every(t => K.item(t)), K.items().map(K.lab));
  await K.go('s1', CUE, 'Any other one'); ok('Whatever isn\'t in the list has its own', K.item('Any other console or program') && K.item('Another one, by MIDI Show Control'), K.items().map(K.lab)); await K.go('s1', CUE, 'Consoles'); ok('The consoles, by name', ['grandMA3', 'ChamSys MagicQ', /^Hog 4/, 'MA dot2'].every(t => K.item(t)), K.items().map(K.lab));
  K.click(K.item(/^ETC Eos/)); await until(() => $('shGear')); ok('Picked: added, its address is asked for, and how to turn it on', T.doc().gear.length === 1 && T.doc().gear[0].kind === 'desk' && T.doc().gear[0].name === 'ETC Eos' && T.doc().gear[0].port === 8000 && D.activeElement === $('shGearHost') && /Show Control/.test($('shGearHow').textContent) && T.ui().gear === true, T.doc().gear);
  K.type($('shGearHost'), ' 10.0.0.8 '); K.click(K.btn('Next: the cue')); await until(() => $('shLxQ')); ok('Then the cue itself, ready to be typed', T.doc().gear[0].host === '10.0.0.8' && D.activeElement === $('shLxQ') && K.btn('Add').disabled && /no cue number/.test($('shLxOut').textContent), $('shLxOut') && $('shLxOut').textContent);
  K.type($('shLxQ'), '12a'); ok('What will be sent, in full', /\/eos\/cue\/1\/12\/fire/.test($('shLxOut').textContent) && /10\.0\.0\.8/.test($('shLxOut').textContent) && !K.btn('Add').disabled, $('shLxOut').textContent);
  sent.length = 0; K.click(K.btn('Try it')); await until(() => sent.length && /was sent/.test($('shLxOut').textContent)); ok('Tried from there', sent[0].do === 'udp' && sent[0].host === '10.0.0.8' && sent[0].port === 8000 && text(sent[0].data[0]).startsWith('/eos/cue/1/12/fire\0') && !acts(1).length, [sent, $('shLxOut').textContent]);
  K.type($('shLxName'), 'Blue wash'); $('shLxQ').dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await until(() => !$('shLx')); ok('Enter puts it on the slide', J(acts(1)) === J([{ do: 'lx', id: T.doc().gear[0].id, c: { w: 'cue', l: '', q: '12', name: 'Blue wash' } }]) && /Cue 12 added to that slide/.test(K.toast()), [acts(1), K.toast()]);
  ok('Its number is on the slide\'s picture', (K.tile('s1').querySelector('.mk.q') || {}).textContent === '12' && /Blue wash/.test(K.tile('s1').title), [K.tile('s1').title]);
  T.undo(); ok('Undo takes it off', !acts(1).length && !K.tile('s1').querySelector('.mk.q')); T.redo(); await sleep(30); ok('And back', acts(1).length === 1);

  // sent as the slide goes up
  sent.length = 0; T.go('pa', 1); await until(() => sent.length); ok('The slide goes up: the console is told', T.live().slide === 's1' && sent.length === 1 && text(sent[0].data[0]).startsWith('/eos/cue/1/12/fire\0'), [sent, T.live()]);
  sent.length = 0; T.go('pa', 0); await sleep(80); ok('A slide without one sends nothing', !sent.length);

  // the next one with one click
  ok('On a later slide the next number is offered', await K.go('s2', CUE) && !!K.item('Cue 13'), K.items().map(K.lab)); K.click(K.item('Cue 13')); await sleep(30); ok('One click', J(acts(2).map(a => a.c.q)) === '["13"]', acts(2));
  await K.go('s2', CUE, 'Go: the next cue'); await sleep(30); ok('Another for the same list takes its place', acts(2).length === 1 && acts(2)[0].c.w === 'go', acts(2));
  await K.go('s2', CUE, 'Something else', 'Set a submaster\u2019s level\u2026'); await until(() => $('shLxV')); K.type($('shLxL'), '4'); K.type($('shLxV'), '50'); K.click(K.btn('Add')); await sleep(30); ok('A level beside it: both stay', acts(2).length === 2 && J(acts(2)[1].c) === J({ w: 'lev', l: '4', v: 50 }), acts(2));
  await K.go('s2', CUE); ok('What is on it is on top of the menu', K.items().some(b => /^Lights: Next cue$/.test(K.lab(b))) && K.items().some(b => /Submaster 4 at 50%/.test(K.lab(b))), K.items().map(K.lab));
  K.click(K.item('Lights: Next cue')); await until(() => K.item('Take it off')); K.click(K.item('Take it off')); await sleep(30); ok('Taken off', acts(2).length === 1 && acts(2)[0].c.w === 'lev', acts(2));
  sent.length = 0; await K.go('s1', CUE, /Cue 12/, 'Send it now'); await until(() => sent.length); ok('Sent now, without the slide', /cue\/1\/12\/fire/.test(text(sent[0].data[0])) && T.live().slide !== 's1', sent);
  await K.go('s1', CUE, /Cue 12/, 'Change\u2026'); await until(() => $('shLxQ')); ok('Changed: it opens as it is', $('shLxQ').value === '12' && $('shLxName').value === 'Blue wash'); K.type($('shLxL'), '3'); K.type($('shLxQ'), '7.5'); K.click(K.btn('Done')); await sleep(30); ok('', J(acts(1)[0].c) === J({ w: 'cue', l: '3', q: '7.5', name: 'Blue wash' }), acts(1));
  const seq = acts(1); ok('In words: the list is said when it isn\'t the usual one', T.lx.say(seq[0]) === 'Lights: Cue 7.5, cue list 3, \u201cBlue wash\u201d', T.lx.say(seq[0]));

  // several slides
  const pick = (id, o) => { const t = K.tile(id); ['mousedown', 'mouseup', 'click'].forEach(k => t.dispatchEvent(new W.MouseEvent(k, Object.assign({ bubbles: true, cancelable: true }, o)))); }; pick('s3', { ctrlKey: true, metaKey: true }); pick('s4', { shiftKey: true }); await sleep(50); const N = T.picks().length;
  await K.go('s4', CUE, 'Go to a cue\u2026'); await until(() => $('shLxQ')); ok('Several slides: a switch for a cue further on each', N === 2 && !!$('shLxEach') && $('shLxQ').value === '8' && $('shLxL').value === '3', [N, $('shLxQ') && $('shLxQ').value]); K.type($('shLxQ'), '20.5'); ok('It says which', /20\.5, 21\.5$/.test($('shLxEach').parentNode.textContent), $('shLxEach').parentNode.textContent);
  K.click($('shLxEach')); K.click(K.btn('Add')); await sleep(40); ok('Each its own', acts(3)[0].c.q === '20.5' && acts(4)[0].c.q === '21.5' && /2 slides/.test(K.toast()), [acts(3), acts(4), K.toast()]); T.undo(); ok('One Undo for all of them', !acts(3).length && !acts(4).length);

  // the window: a cue with a name, another make
  const id = T.doc().gear[0].id; T.gear.open(id); await until(() => $('shGearCmd')); K.click($('shGearCmd')); await until(() => $('shLxQ')); K.type($('shGearCn'), 'House up'); K.type($('shLxQ'), '99'); let c = T.doc().gear[0].cmds[0]; ok('A cue with a name, for buttons and macros', c.name === 'House up' && c.q === '99' && c.w === 'cue', c);
  K.type($('shLxW'), 'mac'); await until(() => $('shLxN')); K.type($('shLxN'), '8'); c = T.doc().gear[0].cmds[0]; ok('Made a macro instead', c.w === 'mac' && c.n === '8' && c.q === undefined && c.name === 'House up' && /Macro 8/.test(D.querySelector('[data-c="' + c.id + '"] .sy').textContent), c);
  K.type($('shGearP'), 'ma2'); await until(() => $('shGearUser')); let g = T.doc().gear[0]; ok('Another make: its port and name follow, its address stays', g.p === 'ma2' && g.port === 30000 && g.name === 'grandMA2' && g.host === '10.0.0.8' && g.id === id && g.cmds.length === 1, g);
  K.type($('shGearUser'), 'slides'); K.type($('shGearPw'), 'hush'); ok('Its password stays on this computer', T.doc().gear[0].user === 'slides' && !/hush/.test(J(T.doc())) && /hush/.test(W.localStorage.getItem('pplt.gear.v1')));
  K.type($('shGearName'), 'Balcony desk'); K.type($('shGearPort'), '30009'); K.type($('shGearP'), 'msc'); await until(() => $('shGearOut')); g = T.doc().gear[0]; ok('By MIDI: an output instead of an address; a name of one\'s own stays', g.name === 'Balcony desk' && g.host === undefined && g.dev === 127 && !$('shGearHost'), g);
  K.type($('shGearP'), 'ma2'); await until(() => $('shGearHost')); K.type($('shGearHost'), '10.0.0.8'); K.click(K.btn('Done')); await until(() => !$('shGear'));
  sent.length = 0; T.go('pa', 1); await until(() => sent.length); ok('The cues on the slides go to it in its own words', sent[0].do === 'tcp' && sent[0].port === 30000 && sent[0].gap > 0 && sent[0].data.map(text).join('') === 'Login "slides" "hush"\r\nGoto Cue 7.5 Executor 3\r\n', sent.map(s => s.data.map(text)));

  // from a macro, a button; what goes wrong; the one that controls
  T.stepMenu('m2').find(i => i.label === 'Lighting cue').sub.find(i => i.label === 'Go: the next cue').run(); const st = T.doc().macros[1].steps; ok('In a macro\'s menu', st.length === 2 && st[1].do === 'lx' && st[1].c.w === 'go', st); sent.length = 0; T.macro('m2'); await until(() => sent.length); ok('And run by it', /Go Executor 1\r\n/.test(text(sent[0].data[1])), sent);
  const B = T.btn.list().find(x => x.name === 'Equipment').items.map(i => i.name); ok('For a button or a key: the named ones and the next cue', B.includes('Balcony desk: House up') && B.includes('Balcony desk: Next cue') && !B.includes('Balcony desk: Stop'), B);
  ok('In the Actions tab', T.actGroups().some(x => x.name === 'Lighting' && x.items[0].t === 'Go to a cue\u2026'), T.actGroups().map(x => x.name));
  W.answer = { ok: false, error: 'It didn\'t answer.' }; T.go('pa', 0); T.go('pa', 1); await until(() => /didn't answer/.test(K.toast())); ok('It didn\'t arrive: said, with what it was', /Cue 7\.5/.test(K.toast()) && /didn't answer/.test(K.toast()), K.toast()); { const b = [...D.querySelectorAll('#shToast button')].find(x => x.textContent === 'Equipment\u2026'); ok('With a button that opens it', !!b); K.click(b); ok('', !!$('shGear') && $('shGearName').value === 'Balcony desk'); K.click(K.btn('Done')); } W.answer = { ok: true };
  T.gear.open(id); await until(() => $('shGearOn')); K.click($('shGearOn')); K.click(K.btn('Done')); await until(() => !$('shGear')); sent.length = 0; T.go('pa', 0); T.go('pa', 1); await sleep(80); ok('A computer that doesn\'t control the equipment sends nothing', !sent.length && T.live().slide === 's1'); await K.go('s0', CUE, 'Go to a cue\u2026'); await until(() => $('shLxOn')); ok('And the window has the switch for it', !$('shLxOn').checked); K.click($('shLxOn')); ok('', T.ui().gear === true); K.click(K.btn('Cancel')); await sleep(20);
  { const d = T.doc(); d.gear = []; T.set(d); ok('The console deleted: the slide says so, and still goes up', T.lx.say(acts(1)[0]) === 'A lighting cue (its console was deleted)'); T.go('pa', 0); T.go('pa', 1); await sleep(50); ok('', T.live().slide === 's1'); T.set(Object.assign(T.doc(), { gear: [g] })); }
  ok('No errors', !errors.length, errors);

  // a console that runs the slides
  T.clear('all'); T.desk.set({ on: true, p: 'osc', port: 7010 }); await until(() => sent.some(s => s.do === 'listen')); ok('OSC in: asks for its port', J(sent.find(s => s.do === 'listen')) === J({ do: 'listen', proto: 'osc', uni: 7010 }), sent.filter(s => s.do === 'listen'));
  const say = (...m) => T.desk.got({ s: Object.assign({}, T.desk.st(), { from: '10.0.0.8' }), osc: [m] }), up = () => T.live().slide || '';
  say('/shows/slide', 3); ok('A slide by its number', up() === 's2', up()); say('/shows/next'); ok('Next', up() === 's3', up()); say('/shows/next', 0); ok('A button let go does nothing', up() === 's3'); say('/shows/back', 1); ok('Back', up() === 's2', up()); say('/Shows/Slide/1'); ok('The number in the address, big letters or small', up() === 's0', up()); say('/shows/slide/4', 0); ok('Let go there too', up() === 's0');
  say('/shows/macro', 'walk IN'); await sleep(30); ok('A macro by its name', T.live().props.includes('o1'), T.live().props); say('/shows/macro/Offering', 1); await sleep(30); ok('Or in the address', !T.live().props.includes('o1')); say('/shows/prop', 1); ok('A prop', T.live().props.includes('o1')); say('/shows/prop', 0); ok('And down again', !T.live().props.includes('o1'), T.live().props);
  say('/shows/clear', 2); await sleep(30); ok('The slide cleared', !up(), up()); say('/shows/slide', 1); say('/shows/clear'); await sleep(30); ok('Everything cleared', !up());
  say('/shows/item', 2); ok('The second item of the playlist', up() === 'b0', up()); say('/shows/slide', 99); ok('One that isn\'t there: said', /no slide 99/.test(K.toast()), K.toast()); say('/shows/macro', 'Nothing'); ok('A name that isn\'t there', /called \u201cNothing\u201d/.test(K.toast()), K.toast());
  { const was = up(); say('/other/thing', 3); say('/shows'); say('/shows/format', 1); say('/shows/slide'); say('/shows/slide', 'x'); say('/shows/macro/%E0%A4%A'); ok('Anything else does nothing', up() === was, up()); }
  T.gear.open('~desk'); await until(() => $('shDeskPort')); say('/other/thing', 3); ok('Its page: the port, what it can say, and what was heard', $('shDeskPort').value === '7010' && /\/shows\/next/.test($('shDeskOsc').textContent) && /isn\u2019t one of these: \/other\/thing 3/.test($('shInSay').textContent) && !$('shDeskNums') && /192\.168\.1\.20/.test(D.querySelector('.sh-gear .gr').textContent), $('shInSay') && $('shInSay').textContent);
  sent.length = 0; K.type($('shDeskPort'), '7011'); await until(() => sent.some(s => s.uni === 7011)); ok('Another port', T.ui().desk.port === 7011, sent); K.type($('shDeskP'), 'artnet'); await until(() => $('shDeskUni')); say('/shows/slide', 1); ok('Over Art-Net again: OSC isn\'t listened to', up() === 'b0' && !!$('shDeskNums'), up()); K.click(K.btn('Done')); T.desk.set({ on: false });
  const kept = T.doc(); W.close();

  // an older version of the app, which knows neither
  const less = (s, a, b) => { if (s.split(a).length !== 2) throw new Error('older version: ' + a.slice(0, 40)); return s.replace(a, () => b); }, OLD = less(less(html, 'stm|stl|gear|lx|cast|bld)$/', 'stm|stl|gear|cast|bld)$/'), 'const SH_GEARS={desk:[', 'const SH_GEARS={deskx:[').replace('if(k==="desk"){ const p=', 'if(k==="deskx"){ const p=');
  const o = boot(SEED(kept), OLD); await until(() => o.W.ltShows && o.D.querySelector('.sh-tile')); await sleep(100); const od = o.W.ltShows.doc(); ok('An older version keeps the console and the cues', J(od.gear) === J(kept.gear) && J(od.pres[0].groups[0].slides.map(s => s.acts)) === J(kept.pres[0].groups[0].slides.map(s => s.acts)), [od.gear, od.pres[0].groups[0].slides.map(s => s.acts)]);
  o.W.ltShows.go('pa', 1); await sleep(60); ok('And its slides go up', o.W.ltShows.live().slide === 's1' && !errors.length, errors); o.W.close();
  console.log('\nSHOWS LIGHTING RESULT  pass=' + pass + '  fail=' + fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  ' + (e && e.stack || e)); process.exit(1); });
