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
//   E. a frame's attached lower third has its own "Shows on" list in the attach row: set to
//      "Never show" it warns, and picking a ProPresenter group there binds the attached layer
//      itself, the same as its own card's list.
const { JSDOM } = require('jsdom');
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
      w.fetch = (u) => { if (opts.fetches) opts.fetches.push(String(u)); return Promise.reject(new Error('offline')); };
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
    tab(W, D, 'Setup'); await sleep(120);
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
    tab(W, D, 'Setup'); await sleep(100);
    ok('C: the box shows the clean address', (D.getElementById('ppHostIn') || {}).value === '192.168.0.113');
    for (let i = 0; i < 80 && !/Nothing answered/.test((D.getElementById('ppHelp') || {}).textContent || ''); i++) await sleep(100);
    const help = (D.getElementById('ppHelp') || {}).textContent || '';
    ok('C: with nothing answering, Setup says what to check', /Nothing answered at 192\.168\.0\.113:60114/.test(help) && /Enable Network/.test(help) && /Local Network/.test(help), help.slice(0, 80));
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
    ok('E: the scripture\'s own card agrees', scRow().querySelector('.lopts select.ppbind').value === 'G:Scripture', scRow().querySelector('.lopts select.ppbind').value);
    W.close();
  }

  const errs = errors.filter(e => !/offline|Could not parse CSS|Not implemented/.test(e));
  ok('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
