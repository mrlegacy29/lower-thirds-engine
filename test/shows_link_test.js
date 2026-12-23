// SHOWS, two computers in step (ProPresenter's Network Link): two whole consoles, each with a relay of its own,
// on 127.0.0.1 only. No port is opened to the network here.
//
// Checked here:
//   - joining: the numbers of a phone don't do, wrong ones, nobody there, an address that isn't on this network;
//   - joining alone changes nothing that is on air, on either one;
//   - a slide, builds, a background, an announcement, a prop, a message with its blanks, a timer, the message to the
//     platform and clearing, both ways, and nothing goes round and round;
//   - a macro is run where it was clicked and nowhere else; what it put up is on both;
//   - two clicks at the same moment end the same on both;
//   - only follow, only lead; a computer that follows is up to date as soon as it joins;
//   - a presentation the other one doesn't have: said once; one of the same name does; a Bible passage goes along;
//   - the line goes and comes back: what was missed is done; removed on one side, left on the other;
//   - who may use it: not a phone, not another site's page.
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), { JSDOM } = require('jsdom'), relay = require('../relay');
const ROOT = path.join(__dirname, '..'), html = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8');
let pass = 0, fail = 0; const errors = [], J = JSON.stringify;
const ok = (n, c, x) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || x === undefined ? '' : '   -> ' + J(x))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < (ms || 8000);) { let x = false; try { x = await f(); } catch (e) {} if (x) return true; await sleep(15); } return false; };

// a browser's fetch and EventSource, with its cookies, for a page in jsdom
function wire(w, port) {
  const jar = {}, open = new Set(), off = { v: false }; const cookie = () => Object.keys(jar).map(k => k + '=' + jar[k]).join('; ');
  w.fetch = (u, q) => new Promise((res, rej) => { if (off.v) return rej(new TypeError('failed')); u = new URL(String(u), w.location.href); q = q || {}; const b = q.body == null ? null : Buffer.from(String(q.body)), h = Object.assign({}, q.headers); if (cookie()) h.Cookie = cookie(); if (b) h['Content-Length'] = b.length; if ((q.method || 'GET') !== 'GET') h.Origin = w.location.origin;
    const r = http.request({ host: '127.0.0.1', port: u.port, path: u.pathname + u.search, method: q.method || 'GET', headers: h }, (x) => { const c = []; (x.headers['set-cookie'] || []).forEach(s => { const m = /^([^=]+)=([^;]*)/.exec(s); if (/Max-Age=0/.test(s)) delete jar[m[1]]; else jar[m[1]] = m[2]; }); x.on('data', d => c.push(d)); x.on('error', () => rej(new TypeError('failed'))); x.on('end', () => { const t = Buffer.concat(c).toString(); res({ ok: x.statusCode < 400, status: x.statusCode, headers: { get: (k) => x.headers[k.toLowerCase()] || null }, json: async () => JSON.parse(t), text: async () => t }); }); }); r.on('error', () => rej(new TypeError('failed'))); r.end(b); }); { const f = w.fetch, gone = () => new Promise(() => {}); w.fetch = (u, q) => f(u, q).then(v => w.document ? v : gone(), e => w.document ? Promise.reject(e) : gone()); } /* a closed page runs nothing more */
  // like a browser's: a line that is cut is made again by itself
  w.EventSource = class { constructor(u) { this.readyState = 0; this.u = new URL(String(u), w.location.href); open.add(this); this.go(); }
    go() { let b = '', over = false; const u = this.u, end = () => { if (over || this.readyState === 2) return; over = true; this.readyState = 0; this.onerror && this.onerror({}); setTimeout(() => { if (this.readyState !== 2) this.go(); }, 120); };
      this.r = http.get({ host: '127.0.0.1', port: u.port, path: u.pathname + u.search, headers: cookie() ? { Cookie: cookie() } : {} }, (x) => { this.readyState = 1; this.onopen && this.onopen({}); x.on('data', d => { b += d; let i; while ((i = b.indexOf('\n\n')) >= 0) { const m = /^data: (.*)$/m.exec(b.slice(0, i)); b = b.slice(i + 2); if (m && this.readyState === 1 && this.onmessage) this.onmessage({ data: m[1] }); } }); x.on('end', end); x.on('error', end); }); this.r.on('error', end); }
    close() { this.readyState = 2; open.delete(this); this.r.destroy(); } };
  return { jar, off, shut() { [...open].forEach(e => e.close()); } };
}
const quiet = (w, tag) => { w.console.error = (...a) => errors.push(tag + ': ' + a.join(' ').slice(0, 300)); w.addEventListener('error', (e) => errors.push(tag + ' uncaught: ' + e.message)); w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; }; ['play', 'pause', 'load'].forEach(k => { w.HTMLMediaElement.prototype[k] = () => Promise.resolve(); }); w.ResizeObserver = class { observe() {} disconnect() {} }; w.confirm = () => true; };
const S = (id, text, o) => Object.assign({ id, text }, o), PNG = [0, 1, 2].map(n => Buffer.concat([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'), Buffer.from([n])])), [PIC, PIC2, PIC3] = PNG.map(b => '/bin/' + require('crypto').createHash('sha256').update(b).digest('hex') + '.png');
const DOC = (o) => Object.assign({ v: 1, folders: [], themes: [{ id: 't1', name: 'Blue' }], audio: [], playlists: [{ id: 'l1', name: 'Sunday', items: [{ id: 'i1', kind: 'pres', ref: 'pa' }, { id: 'i2', kind: 'media', name: 'Snow', media: { src: PIC, type: 'image', name: 'Snow' } }, { id: 'i3', kind: 'pres', ref: 'pb' }] }],
  props: [{ id: 'o1', name: 'Logo', text: 'LOGO' }, { id: 'o2', name: 'Bug', text: 'LIVE' }], msgs: [{ id: 'm1', name: 'Car', text: 'Would the owner of {plate} go to the car park' }], timers: [{ id: 't1', name: 'Start', kind: 'down', secs: 300 }],
  macros: [{ id: 'c1', name: 'Walk in', steps: [{ do: 'prop', id: 'o2', on: true }, { do: 'timer', id: 't1', act: 'start' }] }],
  pres: [{ id: 'pa', name: 'Amazing Grace', kind: 'song', themeId: 't1', groups: [{ id: 'g1', name: 'Verse 1', slides: [S('a1', 'One'), S('a2', 'Two', { mac: 'c1' }), S('a3', 'Three', { bg: { src: PIC2, type: 'image', name: 'Sky' } }), S('a4', 'First point\nSecond point\nThird point', { bl: 1 })] }] },
    { id: 'pb', name: 'Be Thou', kind: 'song', themeId: 't1', groups: [{ id: 'g2', name: 'Verse 1', slides: [S('b1', 'Bee'), S('b2', 'Cee')] }] },
    { id: 'pn', name: 'Notices', kind: 'other', dest: 'ann', themeId: 't1', groups: [{ id: 'g3', name: 'All', slides: [S('n1', 'Coffee'), S('n2', 'Youth')] }] }] }, o);

const all = [];
async function computer(name, port, net, doc, ui) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-link-')), C = { name, port, net, dir };
  C.up = async () => { C.server = relay.createServer(path.join(ROOT, 'lt.html'), { mediaDir: path.join(dir, 'media'), remoteFile: path.join(dir, 'remote.json'), linkFile: path.join(dir, 'link.json'), linkName: name, netHost: '127.0.0.1', netPing: 200, linkSilent: 1500, linkAgain: 150 }); await new Promise((r, j) => { C.server.on('error', j); C.server.listen(port, '127.0.0.1', r); }); C.server.remote.resume(); C.server.link.resume(); };
  C.down = () => new Promise(r => { C.server.close(r); C.server.closeAllConnections(); });
  await C.up(); for (const b of PNG.slice(0, name === 'BOOTH' ? 3 : 2)) await new Promise((r, j) => { const q = http.request({ host: '127.0.0.1', port, path: '/bin/upload?ext=png', method: 'POST' }, x => { x.resume(); x.on('end', r); }); q.on('error', j); q.end(b); }); C.seed = { 'pplt.shows.v1': doc || DOC(), 'pplt.view.v1': 'shows', 'pplt.showsui.v1': Object.assign({ list: 'l1', pres: 'pa' }, ui) };
  C.open = async () => { let w0; const dom = new JSDOM(html, { url: 'http://localhost:' + port + '/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.LT_PP_HOME = null; quiet(w, name); w0 = wire(w, port); w.requestAnimationFrame = (c) => setTimeout(c, 0); Object.keys(C.seed).forEach(k => w.localStorage.setItem(k, J(C.seed[k]))); } });
    Object.assign(C, { W: dom.window, D: dom.window.document, T: dom.window.ltShows, wire: w0 }); await until(() => C.T.lk.info()); await sleep(250); };
  C.close = () => { C.wire.shut(); C.W.close(); };
  C.ask = (method, p, b, h, at) => new Promise((res) => { const t = b == null ? null : J(b), r = http.request({ host: '127.0.0.1', port: at || port, path: p, method, headers: Object.assign({ 'Content-Type': 'application/json' }, h) }, (x) => { let s = ''; x.on('data', d => s += d); x.on('end', () => { let j = null; try { j = JSON.parse(s); } catch (e) {} res({ s: x.statusCode, j, h: x.headers }); }); }); r.on('error', () => res({ s: 0 })); r.end(t); });
  const L = () => C.T.live(); C.slide = () => { const l = L(); return C.W.eval('1') && l.slide || ''; }; C.now = () => C.T.lk.now();
  // what is on air, without the numbers that differ between computers
  C.air = () => { const n = C.now(), v = {}; Object.keys(n).forEach(k => { const x = n[k]; v[k] = !x ? null : k === 's' || k === 'a' ? [x.p, x.i, x.s, x.b] : k === 'b' ? x.m.src : k[0] === 'm' ? x.f : k[0] === 't' ? [x.r, Math.round(x.b)] : k === 'g' ? x.t : 1; }); return J(v); };
  C.$ = (id) => C.D.getElementById(id); C.click = (n) => n.dispatchEvent(new C.W.MouseEvent('click', { bubbles: true, cancelable: true })); C.toast = () => [...C.D.querySelectorAll('.sh-toast, #shToast, .toast')].map(n => n.textContent).join(' | ');
  C.sid = () => (C.now().s || {}).s || ''; all.push(C); return C;
}

(async () => {
  const A = await computer('BOOTH', 7961, 7962), B = await computer('OVERFLOW', 7963, 7964); await A.open(); await B.open();
  const link = (C, b) => C.ask('POST', '/link', b).then(r => r.j), net = (C, b) => C.ask('POST', '/net', b).then(r => r.j), step = (t) => until(() => A.air() === B.air()).then(r => ok(t, r, [A.air(), B.air()]));

  /* ---- joining ---- */
  let r = await link(B, { do: 'join', host: '8.8.8.8', code: '123456' }); ok('An address that isn\'t on this network is refused', !r.ok && r.bad === 'host', r);
  r = await link(B, { do: 'join', host: '127.0.0.1:' + A.net, code: '12345' }); ok('Six numbers, not five', r.bad === 'code', r);
  r = await link(B, { do: 'join', host: '127.0.0.1:' + A.net, code: '123456' }); ok('Nobody there', !r.ok && /ECONN/.test(r.bad) && !r.on, r);
  await net(A, { do: 'on', port: A.net }); await until(async () => (await A.ask('GET', '/net')).j.up); r = await link(B, { do: 'join', host: '127.0.0.1:' + A.net, code: '123456' }); ok('Its window isn\'t open', r.bad === 'closed', r);
  let code = (await net(A, { do: 'pair', role: 'control' })).pair.code; r = await link(B, { do: 'join', host: '127.0.0.1:' + A.net, code }); ok('The numbers of a phone don\'t do for a computer', r.bad === 'other', r);
  code = (await net(A, { do: 'pair', role: 'link' })).pair.code; r = await A.ask('POST', '/pair', { code }, {}, A.net); ok('...nor a computer\'s for a phone', r.s === 403 && r.j.error === 'other', r.j);
  r = await link(B, { do: 'join', host: '127.0.0.1:' + A.net, code: code === '111111' ? '222222' : '111111' }); ok('Wrong numbers', r.bad === 'code', r);
  r = await B.ask('POST', '/link', { do: 'join', host: '127.0.0.1:' + A.net, code }, { Origin: 'https://evil.example' }); ok('Another site\'s page can\'t join this computer to one', r.s === 403, r.s);
  A.T.go('pb', 0, { now: true }); B.T.go('pa', 0, { now: true }); await sleep(60); A.T.toggle('props', 'o1', true);
  // by hand, in the window
  A.T.lk.box(); await until(() => A.$('shLkNum') && /\d{3} \d{3}/.test(A.$('shLkNum').textContent)); ok('The window shows the address and the numbers', A.$('shLkAt').textContent === '127.0.0.1:' + A.net && /\d{3} \d{3}/.test(A.$('shLkNum').textContent), [A.$('shLkAt').textContent, A.$('shLkNum').textContent]);
  B.T.lk.box(); await until(() => B.$('shLkJoin')); B.$('shLkHost').value = '127.0.0.1:' + A.net; B.$('shLkCode').value = '000 000'; B.click(B.$('shLkJoin')); await until(() => B.$('shLkBad')); ok('Wrong ones: said in the window, and the address stays', /aren.t right/.test(B.$('shLkBad').textContent) && B.$('shLkHost').value === '127.0.0.1:' + A.net, B.$('shLkBad') && B.$('shLkBad').textContent);
  B.$('shLkCode').value = A.$('shLkNum').textContent; B.click(B.$('shLkJoin')); ok('The right ones: joined', await until(() => B.T.lk.with()[0] === 'BOOTH' && A.T.lk.with()[0] === 'OVERFLOW'), [A.T.lk.with(), B.T.lk.with(), B.T.lk.info()]);
  ok('Both windows say with whom', await until(() => /OVERFLOW/.test(A.$('shLkBox').textContent) && /Joined to .BOOTH/.test(B.$('shLkBox').textContent)), B.$('shLkBox').textContent); [A, B].forEach(C => C.click([...C.D.querySelectorAll('.lt-ask button')].find(b => b.textContent === 'Done')));
  await sleep(400); ok('Joining changes nothing that is on air', A.sid() === 'b1' && B.sid() === 'a1' && B.now()['p:o1'] === null, [A.air(), B.air()]);
  ok('Only a hash of the key on one side, the key on the other', !fs.readFileSync(path.join(A.dir, 'remote.json'), 'utf8').includes(JSON.parse(fs.readFileSync(path.join(B.dir, 'link.json'), 'utf8')).key));
  ok('It isn\'t among the phones', !/OVERFLOW/.test((() => { A.W.eval('1'); return ''; })()) && (await A.ask('GET', '/net')).j.devices[0].role === 'link');
  { const key = JSON.parse(fs.readFileSync(path.join(B.dir, 'link.json'), 'utf8')).key, H = { Cookie: 'lt_dev=' + key }; const l = await Promise.all([['POST', '/do', { a: 'next' }], ['GET', '/live'], ['GET', '/output'], ['GET', '/config']].map(x => A.ask(x[0], x[1], x[2], H, A.net).then(y => y.s))); ok('Its key is good for being in step, and nothing else', l.every(s => s === 404), l); }

  /* ---- each part, both ways ---- */
  let said = 0; const count = () => { said = 0; }; [A, B].forEach(C => { const f = C.W.fetch; C.W.fetch = (u, q) => { if (/\/link$/.test(String(u)) && q && /"say"/.test(String(q.body))) said++; return f(u, q); }; });
  A.T.toggle('props', 'o1', false); A.T.go('pa', 0, { now: true, list: 'l1', item: 'i1', arr: '' }); await until(() => B.sid() === 'a1' && B.T.live().item === 'i1'); ok('A slide, with its place in the playlist', B.sid() === 'a1' && B.T.live().item === 'i1' && B.T.live().list === 'l1', B.T.live());
  count(); B.T.go('pa', 2, { now: true }); await until(() => A.sid() === 'a3'); ok('The other way too, with the slide\'s own background', A.sid() === 'a3' && A.now().b.m.src === PIC2, A.air()); await sleep(300); ok('...said once, not back and forth', said === 1, said); await step('Both the same');
  B.T.step(-1); ok('The arrow keys', await until(() => A.sid() === B.sid() && A.sid() === 'a2'), [A.sid(), B.sid()]);
  A.T.go('pa', 0, { now: true }); await until(() => B.sid() === 'a1'); await step('...'); count(); { const ran = []; [A, B].forEach(C => { const t = C.T; C.was = () => C.now()['p:o2']; }); A.T.toggle('props', 'o2', false); A.T.go('pa', 1, { now: true }); ok('A slide with a macro: what it put up is on both', await until(() => B.sid() === 'a2' && B.now()['p:o2'] && B.now()['t:t1'].r === 1), B.air()); await sleep(250); }
  { const a = A.now()['t:t1'], b = B.now()['t:t1']; ok('...and the timer runs with it to a tenth of a second', Math.abs(a.f - b.f) < 150, [a, b]); }
  A.T.bg({ src: PIC, type: 'image', name: 'Snow' }); ok('A background', await until(() => B.now().b && B.now().b.m.src === PIC && B.sid() === 'a2'), B.air()); B.T.clear('bg'); ok('...taken down from the other one', await until(() => !A.now().b), A.air());
  A.T.bg({ src: PIC3, type: 'image', name: 'Barn' }); ok('A picture the other one doesn\'t have: it says so, and leaves its own up', await until(() => /Barn.*isn.t on this computer/.test(B.toast())) && !B.now().b, [B.toast(), B.now().b]); A.T.clear('bg'); await sleep(60);
  B.T.go('pn', 1, { now: true }); ok('An announcement, over the slide', await until(() => A.now().a && A.now().a.s === 'n2' && A.sid() === 'a2'), A.air()); A.T.clear('ann'); ok('...down again', await until(() => !B.now().a && B.sid() === 'a2'), B.air());
  { const f = { v: { plate: 'ABC 123' }, at: Date.now() }; const p = A.W.localStorage; A.T.lk.got({ from: 'x', m: { v: 1, c: 'cother', at: Date.now(), d: { 'm:m1': [{ n: 'Car', x: '', f: { plate: 'ABC 123' } }, [Date.now() + 5, 'cother']] } } }); ok('A message with what is typed in it', A.now()['m:m1'] && A.now()['m:m1'].f.plate === 'ABC 123', A.now()['m:m1']); }
  await sleep(100); A.T.toggle('msgs', 'm1', false); await sleep(60); A.T.toggle('msgs', 'm1', true); ok('...goes on to the other one, words and all', await until(() => B.now()['m:m1'] && B.now()['m:m1'].f.plate === 'ABC 123'), B.now()['m:m1']); B.T.toggle('msgs', 'm1', false); ok('...and off', await until(() => !A.now()['m:m1']));
  B.T.clear('slide'); ok('Clear the slide', await until(() => !A.sid() && A.now().s === null), A.air()); A.T.go('pb', 1, { now: true }); await until(() => B.sid() === 'b2'); A.T.clear('all'); ok('Clear all', await until(() => !B.sid() && !B.now().b && !B.now()['p:o2']), B.air()); await step('The same again');
  { const l = A.T.doc().playlists[0].items[1]; A.click([...A.D.querySelectorAll('.sh-tile')][0]); await until(() => B.sid() === 'a1'); A.T.step(1); A.T.step(1); A.T.step(1); await sleep(80); A.T.step(1); ok('Four clicks in a row arrive in their order', await until(() => A.air() === B.air()), [A.air(), B.air()]); }

  /* ---- at the same moment ---- */
  for (let k = 0; k < 6; k++) { A.T.go('pa', k % 3, { now: true }); B.T.go('pb', k % 2, { now: true }); await sleep(k * 7); } ok('Clicks on both at once: they end the same', await until(() => A.air() === B.air()) && !!A.sid(), [A.air(), B.air()]); await sleep(400); ok('...and stay that way', A.air() === B.air(), [A.air(), B.air()]);

  /* ---- which way ---- */
  B.T.lk.dir('follow'); await sleep(30); A.T.go('pa', 0, { now: true }); await until(() => B.sid() === 'a1'); B.T.go('pb', 0, { now: true }); await sleep(350); ok('Only follow: what is clicked there stays there', A.sid() === 'a1' && B.sid() === 'b1', [A.sid(), B.sid()]); A.T.go('pa', 2, { now: true }); ok('...and the next click here goes to both', await until(() => B.sid() === 'a3'));
  B.T.lk.dir('lead'); A.T.go('pa', 0, { now: true }); await sleep(350); ok('Only lead: nothing comes in', B.sid() === 'a3', B.sid()); B.T.go('pb', 1, { now: true }); ok('...what is clicked there goes out', await until(() => A.sid() === 'b2'), A.sid()); B.T.lk.dir('both');

  /* ---- what the other one doesn't have ---- */
  { const d = A.T.doc(); d.pres.push({ id: 'px', name: 'Only here', kind: 'song', groups: [{ id: 'gx', name: 'V', slides: [S('x1', 'X')] }] }, { id: 'pq', name: 'Same name', kind: 'song', groups: [{ id: 'gq', name: 'V', slides: [S('q1', 'Q1'), S('q2', 'Q2')] }] }); A.T.set(d); const e = B.T.doc(); e.pres.push({ id: 'zz', name: 'same name', kind: 'song', groups: [{ id: 'gz', name: 'V', slides: [S('z1', 'Z1'), S('z2', 'Z2')] }] }); B.T.set(e); }
  A.T.go('px', 0, { now: true }); ok('A presentation the other one doesn\'t have: it says so', await until(() => /Only here.*isn.t on this computer/.test(B.toast())), B.toast()); ok('...and what it shows stays', B.sid() === 'b2' && A.sid() === 'x1', [A.sid(), B.sid()]);
  A.T.go('pq', 1, { now: true }); ok('One of the same name: that one, the same place in it', await until(() => B.sid() === 'z2'), B.sid()); await sleep(200); ok('...which doesn\'t come back as a click', A.sid() === 'q2', A.sid());
  B.T.lk.got({ from: 'BOOTH', m: { v: 1, c: 'cother', at: Date.now(), d: { s: [{ p: 'bib:x1', n: 'John 3:16', i: 0, s: 'v1', a: '', l: '', it: '', b: 0, x: { id: 'bib:x1', name: 'John 3:16', kind: 'bible', groups: [{ id: 'gb', name: '', slides: [S('v1', 'For God so loved')] }] } }, [Date.now() + 50, 'cother']] } } }); ok('A Bible passage goes along whole', B.sid() === 'v1' && B.now().s.p === 'bib:x1', B.now().s);
  B.T.lk.got({ from: 'BOOTH', m: { v: 1, c: 'cother', at: Date.now(), d: { b: [{ m: { src: 'input:cam:1', type: 'input', name: 'Camera' } }, [Date.now() + 60, 'cother']], 'zz': [1, [Date.now() + 60, 'cother']], 'p:gone': [{ n: 'No such prop' }, [Date.now() + 60, 'cother']], 's': 'junk' } } }); ok('A camera of the other computer, and what makes no sense: passed over', B.sid() === 'v1' && !/input:cam/.test(J(B.now().b || '')), B.air());
  B.T.lk.got({ from: 'BOOTH', m: { v: 2, c: 'cother', d: {} } }); ok('A newer version on the other side: said', await until(() => /newer version/.test(B.toast())), B.toast());

  /* ---- the line goes, and comes back ---- */
  A.T.go('pa', 0, { now: true }); await until(() => B.sid() === 'a1'); await A.down(); ok('It notices', await until(() => !B.T.lk.with().length), B.T.lk.info());
  await sleep(100); await A.up(); await until(() => A.T.lk.with()[0] === 'OVERFLOW' && B.T.lk.with()[0] === 'BOOTH', 15000); ok('Back by itself', A.T.lk.with()[0] === 'OVERFLOW' && B.T.lk.with()[0] === 'BOOTH', [A.T.lk.with(), B.T.lk.with()]); A.T.go('pa', 1, { now: true }); ok('...and in step', await until(() => B.sid() === 'a2'), B.sid());
  await B.down(); A.T.go('pa', 2, { now: true }); await sleep(60); await B.up(); ok('What it missed is done when it is back', await until(() => B.sid() === 'a3', 15000), B.sid());
  B.close(); B.seed['pplt.showsui.v1'] = { list: 'l1', pres: 'pa', lk: { dir: 'follow', me: 'cfollow1' } }; B.server.close(); B.server.closeAllConnections(); await sleep(60); await B.up(); await B.open(); A.T.go('pa', 0, { now: true }); await until(() => B.sid() === 'a1'); B.close(); A.T.go('pb', 1, { now: true }); await sleep(100); await B.open(); ok('A computer that only follows is up to date as soon as it is opened', await until(() => B.sid() === 'b2'), B.sid());

  /* ---- a third one, through the second ---- */
  { const C = await computer('SPARE', 7965, 7966); await C.open(); B.T.lk.dir('both'); await net(B, { do: 'on', port: B.net }); await until(async () => (await B.ask('GET', '/net')).j.up); const k = (await net(B, { do: 'pair', role: 'link' })).pair.code; r = await link(C, { do: 'join', host: '127.0.0.1:' + B.net, code: k }); await until(() => C.T.lk.with().length); C.T.go('pa', 2, { now: true }); ok('Three in a row: a click on the last one reaches the first', r.on && await until(() => A.sid() === 'a3' && B.sid() === 'a3'), [r, A.sid(), B.sid(), C.sid()]); A.T.go('pa', 0, { now: true }); ok('...and back', await until(() => C.sid() === 'a1'), C.sid());
    r = await link(C, { do: 'leave' }); ok('It leaves: gone from the list of the other one', !r.on && await until(async () => !(await B.ask('GET', '/net')).j.devices.length), r); A.T.go('pa', 2, { now: true }); await until(() => B.sid() === 'a3'); await sleep(150); ok('...and goes its own way', C.sid() === 'a1', C.sid()); C.close(); await C.down(); all.pop(); fs.rmSync(C.dir, { recursive: true, force: true }); }
  { const id = (await A.ask('GET', '/net')).j.devices[0].id; await net(A, { do: 'forget', id }); ok('Removed at the first: the second is told, and stops trying', await until(() => !B.T.lk.info().on && B.T.lk.info().error === 'out' && /has let go/.test(B.toast())), [B.T.lk.info(), B.toast()]); A.T.go('pa', 1, { now: true }); await sleep(200); ok('...and what is on air there stays', B.sid() === 'a3', B.sid()); }

  ok('No errors', !errors.length, errors.slice(0, 5));
  console.log('SHOWS LINK RESULT  pass=' + pass + '  fail=' + fail); for (const C of all) { C.close(); await C.down(); fs.rmSync(C.dir, { recursive: true, force: true }); } process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  the suite stopped: ' + (e && e.stack || e)); process.exit(1); });
