// 1.17.1: the ProPresenter address and the attached lower third's "Shows on".
//
//   A. normPPAddr cleans what a person types off ProPresenter's Network page: "192,.168.0.113"
//      (a comma slipped in, as on the operator's Mac), "192,168,0,113", spaces, a pasted
//      "http://192.168.0.113:60114/v1/..." (the port goes to the Port box), "Localhost";
//      ppAddrProblem names what is still wrong ("192.168.0", "192.168.0.300");
//   B. the console's IP box stores the cleaned address while typing, shows it on leaving the
//      box, takes a pasted :port into the Port box, says what's wrong with a bad address, and
//      Connect refuses a bad one instead of polling it into "No response" forever;
//   C. an address saved with the slip in it is cleaned on the next start;
//   D. the relay reaches a ProPresenter on THIS computer over loopback when the address typed
//      is the machine's own LAN IP (macOS asks Local Network permission for that one), and
//      "localhost" goes to 127.0.0.1 first; any other address is left as typed;
//   F. (1.18.1) the relay races this computer's loopback addresses and the address as typed,
//      connecting once (never a second request), remembers which answered, and when none does
//      says what happened at each; the console turns that into the cause and the fix: macOS
//      blocking the app (Local Network), ProPresenter not listening (its network didn't start,
//      or another port), a wrong port that answers with something else, a name that isn't found;
//   E. a frame's attached lower third has its own "Shows on" list in the attach row: set to
//      "Never show" it warns, and picking a ProPresenter group there binds the attached layer
//      itself, the same as its own card's list.
const { JSDOM } = require('jsdom');
const { settings } = require('./_settings');
const http = require('http');
const os = require('os');
const path = require('path');
const fs = require('fs');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8');

let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + extra)); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const errors = [];

function boot(opts) {
  opts = opts || {};
  const dom = new JSDOM(html, {
    url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null;
      if (opts.seed) for (const k in opts.seed) w.localStorage.setItem(k, opts.seed[k]);
      w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() {} close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0);
      w.confirm = () => true; w.alert = () => {};
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.Element.prototype.scrollIntoView = function () {};
      w.fetch = opts.fetch ? ((u, o) => opts.fetch(String(u), o)) : ((u) => { if (opts.fetches) opts.fetches.push(String(u)); return Promise.reject(new Error('offline')); });
      if (opts.platform) Object.defineProperty(w.navigator, 'platform', { configurable: true, get: () => opts.platform });
      const mon = (el) => el.id === 'pvMon' || el.id === 'pgMon';
      Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return mon(this) ? 960 : 0; } });
      Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', { configurable: true, get() { return mon(this) ? 540 : 0; } });
      w.console.error = (...a) => errors.push(a.join(' ')); w.onerror = (m) => errors.push(String(m));
    }
  });
  return { W: dom.window, D: dom.window.document };
}
const fire = (W, n, type) => n.dispatchEvent(new W.Event(type, { bubbles: true }));
const click = (W, n) => n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true }));
const tab = (W, D, name) => { const b = [...D.querySelectorAll('button, [role="tab"]')].find(x => x.textContent.trim().replace(/\s*\d+$/, '') === name); if (b) click(W, b); return !!b; };
const PV = (W) => JSON.parse(W.localStorage.getItem('pplt.preview.v2'));

(async () => {
  /* ======================================================= A. the clean-up */
  {
    const { W } = boot();
    await sleep(150);
    const N = (v) => W.normPPAddr(v);
    const cases = [
      ['192,.168.0.113', '192.168.0.113', null],
      ['192,168,0,113', '192.168.0.113', null],
      ['  192.168.0.113 ', '192.168.0.113', null],
      ['192 .168. 0.113', '192.168.0.113', null],
      ['192..168.0.113.', '192.168.0.113', null],
      ['http://192.168.0.113:60114/v1/status/slide', '192.168.0.113', 60114],
      ['192.168.0.113:60114', '192.168.0.113', 60114],
      ['Localhost', 'localhost', null],
      ['Brittneys-MacBook-Pro.local', 'brittneys-macbook-pro.local', null],
    ];
    cases.forEach(([inp, h, p]) => { const r = N(inp); ok('A: "' + inp + '" -> ' + h + (p ? ' port ' + p : ''), r.host === h && r.port === p, JSON.stringify(r)); });
    ok('A: a clean address has no problem', W.ppAddrProblem('192.168.0.113') === '' && W.ppAddrProblem('localhost') === '');
    ok('A: three numbers is not an IP, and it says so', /four numbers/.test(W.ppAddrProblem('192.168.0')));
    ok('A: a number over 255 is named', /0 to 255/.test(W.ppAddrProblem('192.168.0.300')));
    ok('A: a stray character is named', /character/.test(W.ppAddrProblem('192.168.0.113!')));
    W.close();
  }

  /* ======================================================= B. the IP box */
  {
    const { W, D } = boot();
    await sleep(300);
    settings(W, 'pp'); await sleep(120);
    const hi = D.getElementById('ppHostIn'), pi = D.getElementById('ppPortIn');
    ok('B: the IP and Port boxes are there', !!hi && !!pi);
    hi.value = '192,.168.0.113'; fire(W, hi, 'input');
    ok('B: the slip is stored cleaned while typing', PV(W).conn.host === '192.168.0.113', PV(W).conn.host);
    fire(W, hi, 'change');
    ok('B: leaving the box shows the address the app will use', hi.value === '192.168.0.113', hi.value);
    hi.value = 'http://192.168.0.113:60114/'; fire(W, hi, 'input');
    ok('B: a pasted address with a port fills the Port box', PV(W).conn.host === '192.168.0.113' && PV(W).conn.port === 60114 && pi.value === '60114', JSON.stringify(PV(W).conn) + ' ' + pi.value);
    pi.value = ' 1025 '; fire(W, pi, 'input');
    ok('B: the port box takes just the number', PV(W).conn.port === 1025);
    hi.value = '192.168.0'; fire(W, hi, 'input'); fire(W, hi, 'change');
    const note = D.getElementById('ppAddrNote');
    ok('B: a bad address says what is wrong under the box', !!note && note.style.display !== 'none' && /four numbers/.test(note.textContent), note && note.textContent);
    const conn = [...D.querySelectorAll('button')].find(b => /Connect \/ reconnect/.test(b.textContent));
    click(W, conn); await sleep(60);
    ok('B: Connect refuses it and the status says check the IP', /Check the IP/.test((D.getElementById('stStatus') || {}).textContent || ''), (D.getElementById('stStatus') || {}).textContent);
    hi.value = '192.168.0.113'; fire(W, hi, 'input'); fire(W, hi, 'change');
    ok('B: a good address clears the note', note.style.display === 'none');
    W.close();
  }

  /* ======================================================= C. a saved slip */
  {
    const { W: W0 } = boot(); await sleep(150);
    const cfg = PV(W0); W0.close();
    cfg.conn.host = '192,.168.0.113'; cfg.conn.port = 60114; cfg.conn._ppSeed = true;
    const fetches = [];
    const { W, D } = boot({ seed: { 'pplt.preview.v2': JSON.stringify(cfg), 'pplt.program.v2': JSON.stringify(cfg) }, fetches });
    await sleep(500);
    ok('C: the saved address is cleaned on start', PV(W).conn.host === '192.168.0.113', PV(W).conn.host);
    ok('C: ...and Program\'s too', JSON.parse(W.localStorage.getItem('pplt.program.v2') || '{}').conn.host === '192.168.0.113' || JSON.stringify(JSON.parse(W.localStorage.getItem('pplt.program.v2') || '{}').conn || {}).indexOf(',') < 0);
    const pp = fetches.filter(u => /\/pp\?target=/.test(u)).map(u => decodeURIComponent(u.split('target=')[1]));
    ok('C: ProPresenter is polled at the clean address', pp.length > 0 && pp.every(t => t.indexOf('http://192.168.0.113:60114/') === 0), pp.slice(0, 2).join(' '));
    settings(W, 'pp'); await sleep(100);
    ok('C: the box shows the clean address', (D.getElementById('ppHostIn') || {}).value === '192.168.0.113');
    for (let i = 0; i < 80 && !/Nothing answered/.test((D.getElementById('ppHelp') || {}).textContent || ''); i++) await sleep(100);
    const help = (D.getElementById('ppHelp') || {}).textContent || '';
    // (not a Mac here, so no Local Network line: section F covers the Mac's words)
    ok('C: with nothing answering, Settings says what to check', /Nothing answered at 192\.168\.0\.113:60114/.test(help) && /Enable Network/.test(help) && !/Local Network/.test(help), help.slice(0, 80));
    W.close();
  }

  /* ======================================================= D. the relay */
  {
    const relay = require('../relay');
    const own = [];
    const ifs = os.networkInterfaces();
    Object.keys(ifs).forEach(k => (ifs[k] || []).forEach(a => { if (a && a.family === 'IPv4' || a && a.family === 4) { if (!a.internal) own.push(a.address); } }));
    // a "ProPresenter" that answers on loopback only
    const hits = [];
    const fake = http.createServer((q, r) => { hits.push(q.url); r.writeHead(200, { 'Content-Type': 'application/json' }); r.end('{"ok":true}'); });
    await new Promise(r => fake.listen(0, '127.0.0.1', r));
    const fport = fake.address().port;
    const srv = relay.createServer(path.join(ROOT, 'lt.html'), { mediaDir: fs.mkdtempSync(path.join(os.tmpdir(), 'ltpp-')) });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const rport = srv.address().port;
    const get = (target) => new Promise((res) => {
      const q = http.get({ host: '127.0.0.1', port: rport, path: '/pp?target=' + encodeURIComponent(target), headers: { host: 'localhost:' + rport } }, (r) => {
        let b = ''; r.on('data', d => b += d); r.on('end', () => res({ code: r.statusCode, body: b }));
      });
      q.on('error', (e) => res({ code: 0, body: String(e.message) }));
    });
    let r = await get('http://localhost:' + fport + '/v1/status/slide');
    ok('D: "localhost" reaches a ProPresenter listening on 127.0.0.1', r.code === 200 && /ok/.test(r.body), r.code + ' ' + r.body);
    if (own.length) {
      r = await get('http://' + own[0] + ':' + fport + '/v1/status/slide');
      ok('D: this computer\'s own LAN IP (' + own[0] + ') reaches it over loopback', r.code === 200 && /ok/.test(r.body), r.code + ' ' + r.body);
    } else console.log('SKIP  D: no non-loopback IPv4 address here');
    // an address that is not this computer stays as typed: nothing listens there, so 502
    r = await get('http://127.0.0.2:' + fport + '/v1/status/slide');
    ok('D: any other address is left alone (a loopback-only server is not found at it)', r.code === 502, r.code + ' ' + r.body);
    r = await get('http://192,.168.0.113:' + fport + '/v1/status/slide');
    ok('D: an address no URL can hold is a 400, not a crash', r.code === 400, r.code);
    srv.close(); fake.close();
  }

  /* ======================================================= F. why it doesn't connect */
  {
    const relay = require('../relay');
    const net = require('net');
    const own = [];
    Object.values(os.networkInterfaces()).forEach(l => (l || []).forEach(a => { if (a && (a.family === 'IPv4' || a.family === 4) && !a.internal) own.push(a.address); }));
    const srv = relay.createServer(path.join(ROOT, 'lt.html'), { mediaDir: fs.mkdtempSync(path.join(os.tmpdir(), 'ltpp-')) });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const rport = srv.address().port;
    const get = (target) => new Promise((res) => {
      const q = http.get({ host: '127.0.0.1', port: rport, path: '/pp?target=' + encodeURIComponent(target), headers: { host: 'localhost:' + rport } }, (r) => {
        let b = ''; r.on('data', d => b += d); r.on('end', () => { let j = null; try { j = JSON.parse(b); } catch (e) {} res({ code: r.statusCode, via: r.headers['x-lt-pp'], body: b, j }); });
      });
      q.on('error', (e) => res({ code: 0, body: String(e.message) }));
    });
    // every address the relay dials
    const dialed = []; const realConnect = net.connect;
    net.connect = function (o) { dialed.push(o && o.host); return realConnect.apply(this, arguments); };
    if (own.length) {
      // a ProPresenter that listens on the LAN address only (not on loopback)
      let conns = 0, reqs = 0;
      const lanOnly = http.createServer((q, r) => { reqs++; r.writeHead(200, { 'Content-Type': 'application/json' }); r.end('{"ok":true}'); });
      lanOnly.on('connection', () => conns++);
      await new Promise(r => lanOnly.listen(0, own[0], r));
      const lp = lanOnly.address().port;
      dialed.length = 0;
      let r = await get('http://' + own[0] + ':' + lp + '/v1/status/slide');
      ok('F: ProPresenter on this computer\'s LAN address only is still reached (loopback refused, then the address)', r.code === 200 && r.via === own[0], r.code + ' ' + r.body);
      ok('F: ...trying loopback first', dialed[0] === '127.0.0.1' && dialed[dialed.length - 1] === own[0], dialed.join(','));
      ok('F: ...over one connection, with one request (a GET that clears a layer is never sent twice)', conns === 1 && reqs === 1, conns + '/' + reqs);
      dialed.length = 0;
      r = await get('http://' + own[0] + ':' + lp + '/v1/status/layers');
      ok('F: the next poll goes straight to the address that answered', r.code === 200 && dialed.length === 1 && dialed[0] === own[0], dialed.join(','));
      lanOnly.close();
      // nothing listening anywhere on this computer
      const dead = await new Promise(res => { const t = net.createServer(); t.listen(0, '127.0.0.1', () => { const p = t.address().port; t.close(() => res(p)); }); });
      r = await get('http://' + own[0] + ':' + dead + '/v1/status/slide');
      const codes = (r.j && r.j.tried || []).map(t => t.host + '=' + t.code + (t.loopback ? '(lo)' : ''));
      ok('F: nothing listening: 502 naming each address tried and what it said', r.code === 502 && r.j.error === 'pp unreachable' &&
         r.j.tried.some(t => t.host === '127.0.0.1' && t.loopback && t.code === 'ECONNREFUSED') &&
         r.j.tried.some(t => t.host === own[0] && !t.loopback && t.code === 'ECONNREFUSED'), codes.join(' '));
    } else console.log('SKIP  F: no non-loopback IPv4 address here');
    net.connect = realConnect;
    // something answers, but it isn't ProPresenter's API
    const other = http.createServer((q, r) => { r.writeHead(404); r.end('not here'); });
    await new Promise(r => other.listen(0, '127.0.0.1', r));
    let r = await get('http://127.0.0.1:' + other.address().port + '/v1/status/slide');
    ok('F: a server that answers 404 is passed through, marked as answered (X-LT-PP)', r.code === 404 && r.via === '127.0.0.1', r.code + ' ' + r.via);
    other.close();
    r = await get('http://no-such-host.invalid:1025/v1/status/slide');
    ok('F: a name that does not resolve: ENOTFOUND', r.code === 502 && r.j.tried.length === 1 && /ENOTFOUND|EAI_AGAIN/.test(r.j.tried[0].code), r.body);
    srv.close();

    // the race itself, with a stand-in for the network: an address that never answers
    // doesn't hold up one that does, and when none answers it ends at the deadline
    const fakeSock = (behave) => { const s = new (require('events'))(); s.destroy = () => { s.destroyed = true; }; s.removeAllListeners = require('events').prototype.removeAllListeners;
      if (behave.connectAfter != null) setTimeout(() => s.emit('connect'), behave.connectAfter);
      if (behave.errAfter != null) setTimeout(() => s.emit('error', Object.assign(new Error('x'), { code: behave.code })), behave.errAfter);
      return s; };
    const plan = {}; const started = {};
    net.connect = function (o) { started[o.host] = Date.now(); return fakeSock(plan[o.host] || {}); };
    const race = (hosts) => new Promise(res => { const t0 = Date.now(); relay.ppConnect(hosts, 1025, (err, sock, host, tried) => res({ err, host, tried, ms: Date.now() - t0, t0 })); });
    plan.a = {}; plan.b = { connectAfter: 30 };
    let x = await race(['a', 'b']);
    ok('F: a hanging first address: the next one starts 150 ms later and wins', !x.err && x.host === 'b' && started.b - x.t0 >= 120 && x.ms < 600, JSON.stringify({ host: x.host, ms: x.ms }));
    plan.a = { errAfter: 5, code: 'ECONNREFUSED' }; plan.b = { connectAfter: 5 };
    x = await race(['a', 'b']);
    ok('F: a refused first address: the next one starts at once', !x.err && x.host === 'b' && x.ms < 150, x.ms + ' ms');
    plan.a = {}; plan.b = {};
    x = await race(['a', 'b']);
    ok('F: nothing answers: gives up at 3 s with ETIMEDOUT for each', !!x.err && x.ms >= 2900 && x.ms < 3800 && x.tried.every(t => t.code === 'ETIMEDOUT'), x.ms + ' ' + JSON.stringify(x.tried));
    plan.a = { errAfter: 5, code: 'EHOSTUNREACH' };
    x = await race(['a']);
    ok('F: a blocked address fails fast with its code', !!x.err && x.ms < 300 && x.tried[0].code === 'EHOSTUNREACH', JSON.stringify(x.tried));
    net.connect = realConnect;
    ok('F: localhost tries both loopbacks; this computer\'s address tries loopback, then itself; others only themselves',
       JSON.stringify(relay.ppHostsFor('localhost')) === '["127.0.0.1","::1"]' &&
       (!own.length || JSON.stringify(relay.ppHostsFor(own[0])) === JSON.stringify(['127.0.0.1', '::1', own[0]])) &&
       JSON.stringify(relay.ppHostsFor('192.168.1.95')) === '["192.168.1.95"]', JSON.stringify(relay.ppHostsFor('localhost')));

    // the console's words for each cause
    const { W } = boot(); await sleep(150);
    const H = (info, mac) => W.ppReachHelp(info, '192.168.0.113', 60114, mac);
    const lo = (code) => ({ host: '127.0.0.1', code, loopback: true }), lo6 = (code) => ({ host: '::1', code, loopback: true }), lan = (code) => ({ host: '192.168.0.113', code, loopback: false });
    let h = H({ tried: [lo('ECONNREFUSED'), lo6('ECONNREFUSED'), lan('EHOSTUNREACH')] }, true);
    ok('F: Mac, the address blocked: says macOS is blocking it and where to turn it on', h.status === 'Blocked by macOS' && /Privacy & Security \u2192 Local Network/.test(h.fix) && /quit and reopen/.test(h.fix), JSON.stringify(h));
    ok('F: ...and lists what each address said', /127\.0\.0\.1 \(refused\)/.test(h.tried) && /\[::1\] \(refused\)/.test(h.tried) && /192\.168\.0\.113 \(blocked by macOS\)/.test(h.tried), h.tried);
    h = H({ tried: [lo('ECONNREFUSED'), lo6('ECONNREFUSED'), lan('ETIMEDOUT')] }, true);
    ok('F: Mac, this computer\'s own address just hangs: also Local Network', h.status === 'Blocked by macOS', h.status);
    h = H({ tried: [lo('ECONNREFUSED'), lo6('EAFNOSUPPORT'), lan('ECONNREFUSED')] }, true);
    ok('F: refused everywhere: ProPresenter is not listening; check the Port, turn Enable Network off and on', h.status === 'Not listening' && /this computer/.test(h.lead) && /60114/.test(h.fix) && /off and on again/.test(h.fix), JSON.stringify(h));
    ok('F: ...a computer without IPv6 doesn\'t show [::1] as a cause', !/::1/.test(h.tried), h.tried);
    h = W.ppReachHelp({ tried: [{ host: '192.168.1.95', code: 'ECONNREFUSED', loopback: false }] }, '192.168.1.95', 1025, false);
    ok('F: another computer refused: it is there, nothing listens on the port', h.status === 'Not listening' && /192\.168\.1\.95 is there/.test(h.lead), h.lead);
    h = W.ppReachHelp({ tried: [{ host: '192.168.1.95', code: 'ETIMEDOUT', loopback: false }] }, '192.168.1.95', 1025, false);
    ok('F: another computer timed out: check the IP, or a firewall', h.status === 'No answer' && /firewall/.test(h.fix), JSON.stringify(h));
    h = W.ppReachHelp({ tried: [{ host: '192.168.1.95', code: 'EHOSTUNREACH', loopback: false }] }, '192.168.1.95', 1025, false);
    ok('F: Windows, no route: same network?', h.status === 'No route' && /same network/.test(h.fix) && !/macOS/.test(h.lead + h.fix), JSON.stringify(h));
    h = H({ status: 404, via: '127.0.0.1' }, true);
    ok('F: something else answered: wrong port, or an old ProPresenter', h.status === 'Not ProPresenter' && /HTTP 404/.test(h.lead) && /7\.9/.test(h.fix), JSON.stringify(h));
    h = W.ppReachHelp({ tried: [{ host: 'propresenter.local', code: 'ENOTFOUND', loopback: false }] }, 'propresenter.local', 1025, false);
    ok('F: a name nobody answers to: type the IP instead', h.status === 'Name not found' && /IP address/.test(h.fix), JSON.stringify(h));
    h = H({ timeout: true }, true);
    ok('F: the console gave up waiting: says so', h.status === 'No answer' && /in time/.test(h.lead), JSON.stringify(h));
    W.close();

    // end to end in the console: what the relay says lands in Settings and the header
    let mode = 'blocked', polls = 0;
    const fetchStub = (u) => {
      if (!/\/pp\?target=/.test(u)) return Promise.reject(new Error('offline'));
      polls++;
      const hdr = (o) => ({ get: (k) => o[String(k).toLowerCase()] || null });
      if (mode === 'hang') return new Promise(() => {});
      if (mode === 'ok') return Promise.resolve({ ok: true, status: 200, headers: hdr({ 'x-lt-pp': '127.0.0.1' }), json: () => Promise.resolve({ current: { text: '' } }) });
      return Promise.resolve({ ok: false, status: 502, headers: hdr({}), json: () => Promise.resolve({ error: 'pp unreachable', port: 60114,
        tried: [lo('ECONNREFUSED'), lo6('ECONNREFUSED'), lan('EHOSTUNREACH')] }) });
    };
    const seedCfg = { conn: { host: '192.168.0.113', port: 60114, pollMs: 100, _ppSeed: true }, elements: [] };
    const B = boot({ fetch: fetchStub, platform: 'MacIntel', seed: { 'pplt.preview.v2': JSON.stringify(seedCfg) } });
    await sleep(900);
    settings(B.W, 'pp'); await sleep(400);
    const st = () => (B.D.getElementById('stStatus') || {}).textContent;
    const help = () => B.D.getElementById('ppHelp');
    ok('F: its status in Settings says "Blocked by macOS"', st() === 'Blocked by macOS', st() + ' after ' + polls + ' polls');
    ok('F: ...and its help names the fix and what was tried', help() && help().style.display !== 'none' && /Local Network/.test(help().textContent) && /blocked by macOS/.test(help().textContent), help() && help().textContent);
    const opTxt = (B.D.getElementById('opConnTxt') || {}).textContent;
    ok('F: the header pill says it too', opTxt === undefined || opTxt === 'ProPresenter: blocked by macOS', opTxt);
    const node1 = help() && help().firstChild; const p0 = polls;
    await sleep(500);
    ok('F: the same answer poll after poll doesn\'t rebuild the help (' + (polls - p0) + ' polls)', polls - p0 >= 2 && help().firstChild === node1);
    mode = 'ok'; await sleep(700);
    ok('F: once ProPresenter answers: Connected, help hidden', st() === 'Connected' && help().style.display === 'none', st());
    // Settings opened again while no answer comes in: what was said last is there at once
    mode = 'hang'; await sleep(250); settings(B.W, 'general'); await sleep(30); settings(B.W, 'pp'); await sleep(60);
    ok('F: opened again: Connected at once, not at the next answer', st() === 'Connected' && (B.D.getElementById('stSlide') || {}).textContent === '(clear)', [st(), (B.D.getElementById('stSlide') || {}).textContent]);
    B.W.close();
  }

  /* ======================================================= E. Shows on, in the attach row */
  {
    const { W: W0 } = boot(); await sleep(150);
    const cfg = PV(W0);
    cfg.elements.unshift(JSON.parse(JSON.stringify(W0.createElement('media'))));
    W0.close();
    const frame = cfg.elements.find(e => e.type === 'media');
    const sc = cfg.elements.find(e => e.type === 'scripture');
    ok('E: the default layers include an Image and a Scripture', !!frame && !!sc);
    frame.name = 'Tinsel frame'; frame.visible = true; frame.clearImmune = true;
    frame.attach = [{ to: sc.id, name: 'Test plate', src: '/bin/' + 'a'.repeat(64) + '.png', type: 'image' }];
    sc.visible = false;
    const { W, D } = boot({ seed: { 'pplt.preview.v2': JSON.stringify(cfg), 'pplt.pplib.v1': JSON.stringify({ labels: ['Lower Third'], groups: ['Scripture'] }) } });
    await sleep(500);
    tab(W, D, 'Layers'); await sleep(120);
    const frameRow = () => [...D.querySelectorAll('.elrow[data-el]')].find(r => r.getAttribute('data-el') === frame.id);
    const scRow = () => [...D.querySelectorAll('.elrow[data-el]')].find(r => r.getAttribute('data-el') === sc.id);
    let ar = frameRow() && frameRow().querySelector('.attrow');
    const shows = () => frameRow().querySelector('.attrow select.ashows');
    ok('E: the attach row has a "shows on" list', !!ar && !!shows(), ar && ar.textContent.slice(0, 120));
    ok('E: ...for the attached layer, showing it is set to Never show', shows().getAttribute('data-att-to') === sc.id && shows().value === ' neverShow', shows() && shows().value);
    ok('E: ...and the row warns that it won\'t pop up', /won't pop up/.test(ar.querySelector('.ahint').textContent) && ar.querySelector('.ahint').classList.contains('warn'));
    const opts = [...shows().querySelectorAll('option')].map(o => o.value);
    ok('E: the list offers ProPresenter\'s groups and labels', opts.indexOf('G:Scripture') >= 0 && opts.indexOf('L:Lower Third') >= 0, opts.join('|'));
    shows().value = 'G:Scripture'; fire(W, shows(), 'change'); await sleep(80);
    const scNow = PV(W).elements.find(e => e.id === sc.id);
    ok('E: picking a group binds the attached layer itself', scNow.ppMatch === 'G:Scripture' && scNow.visible === true && !scNow.clearImmune, JSON.stringify({ m: scNow.ppMatch, v: scNow.visible, c: scNow.clearImmune }));
    ok('E: the frame keeps showing always (only the lower third is bound)', PV(W).elements.find(e => e.id === frame.id).clearImmune === true && !PV(W).elements.find(e => e.id === frame.id).ppMatch);
    ar = frameRow().querySelector('.attrow');
    ok('E: the row now says when it pops up', /Pops up on G·Scripture/.test(ar.querySelector('.ahint').textContent) && !ar.querySelector('.ahint').classList.contains('warn'), ar.querySelector('.ahint').textContent);
    ok('E: the attach row\'s list shows the new rule', shows().value === 'G:Scripture');
    ok('E: the scripture has no second card to disagree: it lives in the frame\'s card', !scRow() && !!frameRow().querySelector('.attrow.lnk[data-link-el="' + sc.id + '"]'));
    ok('E: ...and its eye there shows it is on again', !!frameRow().querySelector('.attrow.lnk[data-link-el="' + sc.id + '"] .ic.aeye.on'));
    W.close();
  }

  const errs = errors.filter(e => !/offline|Could not parse CSS|Not implemented/.test(e));
  ok('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
