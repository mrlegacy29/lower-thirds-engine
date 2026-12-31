// "OBS: connected" has to mean OBS (v1.15.0).
//
// The relay used to count every output page as "OBS": a browser tab someone opened with the
// card's Open button, or the app's own SDI renderer, turned the light green while OBS itself had
// nothing. Now each output page says what is showing it (OBS puts window.obsstudio into its
// Browser sources; the SDI renderer opens /output?via=sdi; anything else is a browser), and an
// OBS source also reports when it goes in or out of the scene on air (obsSourceActiveChanged).
//
// Three parts:
//   1. the relay over real HTTP: /events records via + sid, /status sorts the outputs, and
//      POST /presence is same-site only, small, and can only flag an output that exists;
//   2. the output page (jsdom): via=obs inside OBS, via=browser outside it, ?via=sdi kept;
//      an OBS active change is POSTed with the same sid, and again after a reconnect;
//   3. the console (jsdom): the pill, alert bar, the dot on the gear and the OBS card for each state.
const http = require('http');
const { settings } = require('./_settings');
const path = require('path');
const { JSDOM } = require('jsdom');
const relay = require('../relay');
const html = require('fs').readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');

let pass = 0, fail = 0;
const ok = (n, c) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await sleep(30); } return !!f(); };

function req(port, method, p, { headers = {}, body } = {}) {
  return new Promise((res, rej) => {
    const h = Object.assign({}, headers);
    if (body != null) h['Content-Type'] = 'application/json';
    const r = http.request({ host: '127.0.0.1', port, path: p, method, headers: h }, (x) => {
      let b = ''; x.on('data', d => b += d);
      x.on('end', () => res({ status: x.statusCode, body: b }));
    });
    r.on('error', rej);
    r.end(body == null ? undefined : body);
  });
}
// an SSE subscriber held open until close()
function subscribe(port, q, headers = {}) {
  return new Promise((res, rej) => {
    const r = http.get({ host: '127.0.0.1', port, path: '/events' + q, headers }, (x) => { x.once('data', () => res({ close: () => r.destroy() })); });
    r.on('error', rej);
  });
}
const status = async (port) => JSON.parse((await req(port, 'GET', '/status')).body);

async function relayPart() {
  const PORT = 7913;
  const server = relay.createServer(path.join(__dirname, '..', 'lt.html'));
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

  let st = await status(PORT);
  ok('relay: /status sorts outputs into kinds, all zero at first',
     st.clients === 0 && st.kinds && ['obs', 'sdi', 'browser', 'other', 'obsLive', 'obsOff'].every(k => st.kinds[k] === 0));

  { const self = async (h) => JSON.parse((await req(PORT, 'GET', '/self?host=' + encodeURIComponent(h))).body).self, os = require('os');
    const lan = [].concat(...Object.values(os.networkInterfaces())).map(a => a.address).filter(a => /^\d/.test(a));
    ok("relay: /self knows this computer by its name and by every address it has", await self('localhost') && await self('127.0.0.1') && await self(os.hostname()) && (await Promise.all(lan.map(self))).every(Boolean), lan);
    ok('relay: ...and not another one', !(await self('203.0.113.9')) && !(await self('')) && !(await self('example.com'))); }

  const subs = [];
  subs.push(await subscribe(PORT, '?role=output&via=obs&sid=obsA1234'));
  subs.push(await subscribe(PORT, '?role=output&via=browser&sid=tab12345'));
  subs.push(await subscribe(PORT, '?role=output&via=sdi&sid=sdi12345'));
  subs.push(await subscribe(PORT, '?role=output'));                          // a page from before v1.15
  subs.push(await subscribe(PORT, '?role=output&via=vmix&sid=odd12345'));    // not a kind it knows
  subs.push(await subscribe(PORT, '?role=console&sid=con12345'));
  subs.push(await subscribe(PORT, '?role=output&via=obs&sid=evil1234', { 'Sec-Fetch-Site': 'cross-site' }));
  await sleep(50);
  st = await status(PORT);
  ok('relay: five outputs counted (the console and the cross-site page are not)', st.clients === 5 && st.consoles === 2);
  ok('relay: one OBS source, one SDI, two browser (an unknown via counts as a browser), one other',
     st.kinds.obs === 1 && st.kinds.sdi === 1 && st.kinds.browser === 2 && st.kinds.other === 1);
  ok('relay: OBS live state starts unknown', st.kinds.obsLive === 0 && st.kinds.obsOff === 0);

  const P = (b, headers) => req(PORT, 'POST', '/presence', { body: typeof b === 'string' ? b : JSON.stringify(b), headers });
  let r = await P({ sid: 'obsA1234', live: false });
  ok('relay: an OBS source can report it left the live scene', r.status === 200 && JSON.parse(r.body).found === 1);
  st = await status(PORT);
  ok('relay: ...and /status counts it as off air', st.kinds.obsOff === 1 && st.kinds.obsLive === 0);
  r = await P({ sid: 'obsA1234', live: true }); st = await status(PORT);
  ok('relay: ...and back on air', r.status === 200 && st.kinds.obsLive === 1 && st.kinds.obsOff === 0);

  r = await P({ sid: 'obsA1234', live: false }, { 'Sec-Fetch-Site': 'cross-site' });
  ok('relay: a cross-site page cannot report presence', r.status === 403);
  r = await P({ sid: 'obsA1234', live: false }, { Origin: 'https://evil.example' });
  ok('relay: nor a foreign origin', r.status === 403);
  r = await P({ sid: 'obsA1234', live: false }, { Origin: 'null' });
  ok('relay: nor a sandboxed frame (Origin: null)', r.status === 403);
  st = await status(PORT);
  ok('relay: ...so the source still reads on air', st.kinds.obsLive === 1);

  r = await P({ sid: 'obsA1234', live: 'no' });
  ok('relay: a report without a true/false is refused', r.status === 400);
  r = await P({ sid: 'x', live: false });
  ok('relay: a malformed id is refused', r.status === 400);
  r = await P('{not json');
  ok('relay: bad JSON is refused', r.status === 400);
  r = await P(JSON.stringify({ sid: 'obsA1234', live: false, pad: 'x'.repeat(2000) }));
  ok('relay: a large body is refused', r.status === 413);
  r = await P({ sid: 'nobody99', live: false });
  ok('relay: an id with no output flags nothing', r.status === 200 && JSON.parse(r.body).found === 0);
  r = await P({ sid: 'con12345', live: false });
  ok('relay: a console connection cannot be flagged', r.status === 200 && JSON.parse(r.body).found === 0);

  subs[0].close(); await sleep(80);
  st = await status(PORT);
  ok('relay: a closed OBS source leaves the count', st.kinds.obs === 0 && st.kinds.obsLive === 0 && st.clients === 4);
  subs.forEach(s => s.close());
  server.close();
}

function bootOutput(url, withObs) {
  const sse = [], posts = [];
  const dom = new JSDOM(html, {
    url, runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor(u) { this.url = String(u); sse.push(this); setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0);
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      if (withObs) w.obsstudio = { pluginVersion: '2.24.0' };
      w.fetch = (u, o) => {
        if (/\/presence/.test(String(u))) posts.push({ url: String(u), method: o && o.method, body: JSON.parse(o.body) });
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
      };
    }
  });
  return { dom, sse, posts };
}

async function outputPart() {
  const a = bootOutput('http://localhost:7777/output', true);
  await until(() => a.sse.length > 0, 1500); await sleep(30);
  const u = a.sse[0] && a.sse[0].url;
  ok('output in OBS: subscribes as role=output&via=obs with an id', /role=output&via=obs&sid=[a-z0-9]{10}$/.test(u || ''));
  const sid = (/sid=([a-z0-9]+)/.exec(u || '') || [])[1];
  ok('output in OBS: says nothing about the live scene until OBS does', a.posts.length === 0);
  a.dom.window.dispatchEvent(new a.dom.window.CustomEvent('obsSourceActiveChanged', { detail: { active: false } }));
  await sleep(20);
  ok('output in OBS: leaving the live scene is POSTed to /presence with its own id',
     a.posts.length === 1 && a.posts[0].method === 'POST' && a.posts[0].body.sid === sid && a.posts[0].body.live === false);
  a.dom.window.dispatchEvent(new a.dom.window.CustomEvent('obsSourceActiveChanged', { detail: { active: true } }));
  await sleep(20);
  ok('output in OBS: ...and coming back', a.posts.length === 2 && a.posts[1].body.live === true);
  a.sse[0].onopen(); await sleep(20);
  ok('output in OBS: a reconnect repeats the last report (the relay forgets it with the old connection)',
     a.posts.length === 3 && a.posts[2].body.live === true && a.posts[2].body.sid === sid);
  a.dom.window.close();

  const b = bootOutput('http://localhost:7777/output', false);
  await until(() => b.sse.length > 0, 1500); await sleep(30);
  ok('output in a browser tab: via=browser', /role=output&via=browser&sid=/.test(b.sse[0] && b.sse[0].url || ''));
  b.dom.window.close();

  const c = bootOutput('http://localhost:7777/output?via=sdi', false);
  await until(() => c.sse.length > 0, 1500); await sleep(30);
  ok('output in the SDI renderer (/output?via=sdi): via=sdi, and it is still the output page',
     /role=output&via=sdi&sid=/.test(c.sse[0] && c.sse[0].url || '') && c.dom.window.document.body.classList.contains('output'));
  c.dom.window.close();
}

async function consolePart() {
  let st = { ok: true, clients: 0, hasProgram: true, kinds: { obs: 0, sdi: 0, browser: 0, other: 0, obsLive: 0, obsOff: 0 } };
  const K = (k, extra) => Object.assign({ ok: true, hasProgram: true }, extra || {}, {
    kinds: Object.assign({ obs: 0, sdi: 0, browser: 0, other: 0, obsLive: 0, obsOff: 0 }, k),
    clients: (k.obs || 0) + (k.sdi || 0) + (k.browser || 0) + (k.other || 0) });
  const errors = [];
  const opts = {
    url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = () => {};
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.Element.prototype.scrollIntoView = function () {};
      w.fetch = (u) => /\/status/.test(String(u))
        ? Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(st) })
        : Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
      w.console.error = (...a) => errors.push(a.join(' '));
      w.onerror = (m) => errors.push(String(m));
    }
  }, dom = new JSDOM(html, opts);
  const W = dom.window, D = W.document, $ = (id) => D.getElementById(id);
  const shown = (n) => { for (let x = n; x && x !== D.body; x = x.parentElement) if (W.getComputedStyle(x).display === 'none') return false; return !!n; };
  const pill = () => $('relayTxt').textContent, pk = () => $('relayPill').className;
  const bar = () => $('obsAlert'), card = () => $('obsStat');
  const dot = () => $('btnSet').classList.contains('attn');
  // the pill can already read `want` from the step before, so also wait for the card to change
  const go = async (s, want) => { const k0 = card()._key; st = s; await until(() => pill() === want && card()._key !== k0, 3500); };
  await sleep(800); settings(W, 'obs');

  await go(K({ browser: 1 }), 'OBS: not detected');
  ok('console, only a browser tab open: the pill says "OBS: not detected", amber', pill() === 'OBS: not detected' && pk() === 'relaypill warn');
  ok('...its tooltip names the browser tab', /open in 1 browser tab/.test($('relayPill').title));
  ok('...the alert bar explains it (amber) with the Copy and setup buttons',
     shown(bar()) && /\bwarn\b/.test(bar().className) && /Only a browser tab is showing the output\./.test(bar().textContent)
     && [...bar().querySelectorAll('button:not(.oa-x)')].map(b => b.textContent).join('|') === 'Copy OBS address|How to set up OBS|Not used here');
  ok('...the gear of Settings carries the attention dot, and so does its OBS page', dot() && !!D.querySelector('#pfNav [data-has~="obs"] .at'));
  ok('...and the OBS card says only a browser tab is listening', /\bwarn\b/.test(card().className) && /Only a browser tab is listening/.test(card().textContent));
  const how = () => D.querySelector('#obsGrp .obshow');
  ok('...with its setup steps open', !!how() && how().open && how().querySelectorAll('ol.obssteps li').length === 6);

  await go(K({ obs: 1, browser: 1 }), 'OBS: connected');
  ok('console, OBS plus a tab: "OBS: connected", green', pk() === 'relaypill on');
  ok('...no alert, no dot on the gear', !shown(bar()) && !dot() && !D.querySelector('#pfNav .at'));
  ok('...the card lists both', /\bok\b/.test(card().className) && /1 OBS source and 1 browser tab listening/.test(card().textContent));
  ok('...and the setup steps fold away once OBS is connected', !how().open);
  how().open = true; await sleep(2300);
  ok('...but stay open across polls when the operator opens them', how().open);

  // A page with no via is from before 1.15: OBS, on an older build. Since 1.31 the console
  // says so, with the way to fix it (obs_update_test covers the rest).
  await go(K({ other: 2 }), 'OBS: older version');
  ok('console, pages from before the update (no via): counted as OBS, and called an older version to refresh',
    pk() === 'relaypill warn' && /older version/.test(card().textContent) && /Refresh/.test(card().textContent));

  await go(K({ obs: 1, obsOff: 1 }), 'OBS: not in live scene');
  ok('console, the OBS source left the live scene: amber "OBS: not in live scene"', pk() === 'relaypill warn');
  ok('...the card says why and how to fix it', /\bwarn\b/.test(card().className) && /isn't on air/.test(card().textContent) && /Add Existing/.test(card().textContent));
  ok('...but no alert bar or dot on the gear (a pre-service scene without graphics is normal)', !shown(bar()) && !dot());

  await go(K({ obs: 2, obsOff: 1, obsLive: 1 }), 'OBS: connected');
  ok('console, two OBS sources and one is live: connected', pk() === 'relaypill on');
  await go(K({ obs: 1, obsOff: 1 }), 'OBS: not in live scene');
  await go(K({ obs: 1, other: 1, obsOff: 1 }), 'OBS: older version');
  ok('console, an unreported older page alongside: no "not in live scene" claim', !/not in live scene/.test(pill()));

  await go(K({ sdi: 1 }), 'Output: SDI');
  ok('console, only the SDI output: "Output: SDI", green, no alert or dot', pk() === 'relaypill on' && !shown(bar()) && !dot());
  ok('...the card says OBS isn\'t connected but SDI is running', /\bwarn\b/.test(card().className) && /The SDI output is running/.test(card().textContent));

  await go(K({ obs: 1 }, { hasProgram: false }), 'OBS: connected');
  ok('console, OBS connected with no look yet: the amber "no look yet" alert as before', shown(bar()) && /has no look yet/.test(bar().textContent));

  await go(K({}), 'OBS: not connected');
  ok('console, nothing listening: red alert and the dot, as before', shown(bar()) && /\berr\b/.test(bar().className) && dot());

  // a computer that has nothing to do with OBS (since 1.123.0): one press, and it isn't reminded any more
  const key = 'pplt.noobs.v1', sw = () => D.querySelector('[data-set="useobs"] input');
  ok('Settings, OBS: "Works with OBS" is on until it is said otherwise', !!sw() && sw().checked && W.localStorage.getItem(key) === null);
  bar().querySelector('.oa-none').click();
  ok('"Not used here" on the bar: no bar, no amber dot, a quiet lamp', !shown(bar()) && !dot() && pill() === 'OBS: not used here' && pk() === 'relaypill');
  ok('...the card says so, with its steps folded, and the switch is off', /isn\u2019t used on this computer/.test(card().textContent) && !how().open && sw() && !sw().checked && W.localStorage.getItem(key) === '1');
  ok('...the list of Settings has no warning either', !D.querySelector('#pfNav .at') && /OBS not used here/.test(D.querySelector('#pfNav button[data-at="Screens and OBS"] small').textContent));
  await sleep(2300); ok('...and it stays so as the seconds go by', !shown(bar()) && pill() === 'OBS: not used here');
  sw().click(); ok('...the switch brings it all back', shown(bar()) && dot() && pill() === 'OBS: not connected' && W.localStorage.getItem(key) === null);
  sw().click(); ok('...and puts it away again', !shown(bar()) && pill() === 'OBS: not used here');
  st = null; await until(() => shown(bar()), 3500); ok("...an app whose own server doesn't answer is still told", /server isn't answering/.test(bar().textContent) && dot());
  await go(K({}), 'OBS: not used here'); ok('...and once it answers, quiet again', !shown(bar()));
  await go(K({ obs: 1, obsLive: 1 }), 'OBS: connected');
  ok('OBS picks the picture up after all: it counts again by itself', pk() === 'relaypill on' && W.localStorage.getItem(key) === null);
  await go(K({}), 'OBS: not connected'); ok('...so when it goes away, that is said', shown(bar()) && dot());

  st = K({}); const next = new JSDOM(html, Object.assign({}, opts, { beforeParse(w) { w.localStorage.setItem(key, '1'); opts.beforeParse(w); } })), ND = next.window.document, np = () => ND.getElementById('relayTxt').textContent;
  await until(() => np() === 'OBS: not used here', 6000); ok('...and the app started again: still not used here', np() === 'OBS: not used here' && next.window.localStorage.getItem(key) === '1', np()); await sleep(100); next.window.close();

  ok('console: no errors', errors.length === 0);
  if (errors.length) console.log(errors.slice(0, 5).join('\n'));
  W.close();
}

(async () => {
  await relayPart();
  await outputPart();
  await consolePart();
  console.log('\nOBS-DETECT RESULT  pass=' + pass + '  fail=' + fail);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
