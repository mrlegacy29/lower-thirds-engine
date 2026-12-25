// A Take has to land as "ON AIR", whatever order a look's settings were written in (v1.15.0).
//
// This shipped in v1.14.0: load any Christmas pack look, press TAKE, and the button stayed on
// "TAKE TO AIR" with "Preview has changes", and every layer card said "edited", for good.
// OBS had the look; the console said it didn't. The Take state compared Preview and Program
// with plain JSON.stringify, which depends on key order. A loaded look keeps its own order,
// but Program is what the relay echoes back, rebuilt as deepMerge(defaultConfig(), cfg) in the
// defaults' order. Same settings, two different strings.
//
// This drives the real path: the relay over real HTTP (its SSE echo included), the bundled
// Christmas pack it serves, and the console in jsdom loading a look from the Looks tab.
const http = require('http');
const path = require('path');
const { JSDOM } = require('jsdom');
const relay = require('../relay');
const html = require('fs').readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');

let pass = 0, fail = 0;
const ok = (n, c) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await sleep(30); } return !!f(); };

const PORT = 7915;

// An EventSource for jsdom over a real HTTP stream, so the relay's own echo reaches the page.
function makeEventSource() {
  return class {
    constructor(u) {
      const url = new URL(u, 'http://localhost:' + PORT);
      this._req = http.get({ host: '127.0.0.1', port: PORT, path: url.pathname + url.search }, (res) => {
        this.onopen && this.onopen();
        let buf = '';
        res.on('data', (d) => {
          buf += d;
          let i;
          while ((i = buf.indexOf('\n\n')) >= 0) {
            const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
            const data = chunk.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).replace(/^ /, '')).join('\n');
            if (data && this.onmessage) this.onmessage({ data });
          }
        });
      });
      this._req.on('error', () => { this.onerror && this.onerror(); });
    }
    close() { try { this._req.destroy(); } catch (e) {} }
  };
}

(async () => {
  // 1. the comparison itself
  {
    const dom = new JSDOM(html, { url: 'http://localhost:' + PORT + '/output', runScripts: 'dangerously',
      beforeParse(w) { w.ResizeObserver = class { observe() {} disconnect() {} }; w.EventSource = class { close() {} };
        w.requestAnimationFrame = (c) => setTimeout(c, 0); w.fetch = () => new Promise(() => {}); w.console.error = () => {}; } });
    const S = typeof dom.window.stableJSON === 'function' ? dom.window.stableJSON : () => Math.random();
    ok('stableJSON: same settings in another key order give the same string',
       S({ a: 1, b: { c: 2, d: [1, { x: 1, y: 2 }] } }) === S({ b: { d: [1, { y: 2, x: 1 }], c: 2 }, a: 1 }));
    ok('stableJSON: a real difference still shows', S({ a: 1, b: { c: 2 } }) !== S({ a: 1, b: { c: 3 } }));
    ok('stableJSON: array order still counts (layer order matters)', S({ e: [1, 2] }) !== S({ e: [2, 1] }));
    ok('stableJSON: an undefined key reads like a missing one, as JSON does', S({ a: 1, b: undefined }) === S({ a: 1 }));
    dom.window.close();
  }

  // 2. the console against the real relay
  const server = relay.createServer(path.join(__dirname, '..', 'lt.html'));
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const errors = [];
  const dom = new JSDOM(html, {
    url: 'http://localhost:' + PORT + '/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.ResizeObserver = class { observe() {} disconnect() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0);
      w.confirm = () => true; w.alert = () => {}; w.prompt = () => null;
      w.Element.prototype.animate = function () { return { cancel() {}, finish() {}, finished: Promise.resolve(), onfinish: null }; };
      w.EventSource = makeEventSource();
      // same-origin fetches go to the real relay; anything else (no ProPresenter here) fails fast
      w.fetch = (u, o) => {
        const url = new URL(String(u), 'http://localhost:' + PORT);
        if (url.port !== String(PORT)) return Promise.reject(new Error('offline'));
        const opt = Object.assign({}, o || {});
        opt.headers = Object.assign({}, opt.headers || {}, { Origin: 'http://localhost:' + PORT });
        return fetch('http://127.0.0.1:' + PORT + url.pathname + url.search, opt);
      };
      w.console.error = (...a) => errors.push(a.join(' '));
    }
  });
  const W = dom.window, D = W.document;
  const click = (n) => n && n.dispatchEvent(new W.MouseEvent('click', { bubbles: true }));
  const btn = () => D.getElementById('btnTrans');
  const btnText = () => ((btn() && btn().querySelector('span')) || {}).textContent || '';

  await until(() => /ON AIR|TAKEN/.test(btnText()), 4000);
  ok('boots with Program matching Preview (TAKEN while nothing shows, 1.88.0)', /ON AIR|TAKEN/.test(btnText()) && btn().classList.contains('synced'));

  // Looks tab → Ready-made packs → the first Christmas look
  click(D.querySelector('#sideTabs .stab[data-tab="looks"]'));
  const sec = D.querySelector('details.sec[data-sec="packs"]');
  if (sec && !sec.open) { sec.open = true; sec.dispatchEvent(new W.Event('toggle')); }
  const gotLooks = await until(() => D.querySelector('details.sec[data-sec="packs"] .pk-looks .preset .pn'), 5000);
  ok('the Ready-made packs panel lists the Christmas looks from the relay', !!gotLooks);
  const pick = D.querySelector('details.sec[data-sec="packs"] .pk-looks .preset .pn');
  const lookName = pick ? pick.textContent : '';
  click(pick);
  await until(() => /TAKE TO AIR/.test(btnText()), 3000);
  ok('loading "' + lookName + '" leaves it waiting in Preview (TAKE TO AIR)', /TAKE TO AIR/.test(btnText()));

  // the look really is in a different key order from what the relay will echo back
  const pv = JSON.parse(W.localStorage.getItem('pplt.preview.v2'));
  const echoed = W.deepMerge(W.defaultConfig(), pv);
  ok('(the setup) Preview\'s key order differs from the relay echo\'s',
     JSON.stringify(Object.keys(pv)) !== JSON.stringify(Object.keys(echoed)) ||
     JSON.stringify(pv) !== JSON.stringify(echoed));

  let echoes = 0;
  const statusBefore = await (await fetch('http://127.0.0.1:' + PORT + '/config')).text();
  click(btn());
  // wait for the relay to hold the new config, then for its SSE echo to reach the console
  await until(() => false, 900);
  const statusAfter = await (await fetch('http://127.0.0.1:' + PORT + '/config')).text();
  ok('the Take reached the relay', statusAfter !== statusBefore && /"_take"/.test(statusAfter));
  ok('after the relay echoes it back, the button reads ON AIR', /ON AIR/.test(btnText()) && btn().classList.contains('synced'));
  ok('…and "Preview has changes" is gone', !D.getElementById('pgMon').classList.contains('pending-diff'));
  const editedChips = [...D.querySelectorAll('.lchip.edited, .ltile.edited')].length;
  ok('no layer is marked "edited" (' + editedChips + ')', editedChips === 0);

  // and a real edit after that still counts
  const txt = [...D.querySelectorAll('#panels textarea, #panels input[type=text]')].find(i => i.value && !i.closest('[data-sec="conn"]'));
  if (txt) { txt.value = txt.value + ' (edit)'; txt.dispatchEvent(new W.Event('input', { bubbles: true })); txt.dispatchEvent(new W.Event('change', { bubbles: true })); }
  await until(() => /TAKE TO AIR/.test(btnText()), 1500);
  ok('a real edit afterwards still flips it to TAKE TO AIR', !!txt && /TAKE TO AIR/.test(btnText()));
  click(btn());
  await until(() => false, 900);
  ok('…and taking that lands as ON AIR again', /ON AIR/.test(btnText()));

  ok('no console errors', errors.length === 0 || (console.log('   ', errors.slice(0, 3)), false));

  W.close();
  server.close();
  console.log('\nTAKE-KEYORDER RESULT  pass=' + pass + '  fail=' + fail);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
