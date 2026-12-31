// The console's OBS story and the second polish pass (v1.14.0).
//
// "Why is OBS blank?" used to be answered in three places that disagreed: a header pill that
// said "OBS auto-sync: on" whenever the app's own server was up (OBS or no OBS), a footer that
// still told you to run `node relay.js`, and a status card three clicks deep. The relay COUNTS
// the outputs subscribed to it, so the console can say for certain whether OBS is listening.
// This suite drives /status through its states and checks every surface agrees:
//   - the header pill, the alert bar under the monitors, the dot on the gear of Settings, the OBS card;
//   - clicking the pill opens Settings at the OBS card;
// and the rest of the pass:
//   - the layer inspector's tabs (Content / Style / Layout / Motion / All), remembered;
//   - Ctrl+Enter (Cmd+Enter on a Mac) presses TAKE, but not while a dialog is open;
//   - the row with the two kinds of link names them plainly and no longer mentions node relay.js;
//   - the header's ProPresenter cell says "not set up" with no address, and opens its settings;
//   - a fresh install starts at the church's ProPresenter address, once (a typed or cleared one is kept).
const { JSDOM } = require('jsdom');
const { settings, done: setDone } = require('./_settings');
const path = require('path');
const html = require('fs').readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');

let pass = 0, fail = 0;
const ok = (n, c) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await sleep(50); } return !!f(); };

// what the relay's /status answers; null = the request fails (server down)
let status = { ok: true, clients: 0, hasProgram: false };
let posts = 0;
const errors = [];
const dom = new JSDOM(html, {
  url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
  beforeParse(w) {
    w.LT_PP_HOME = null;   // the blank-address boot (lt.html seeds the church's ProPresenter otherwise; pinned at the end)
    w.ResizeObserver = class { observe() {} };
    w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
    w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = () => {};
    w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
    w.Element.prototype.scrollIntoView = function () {};
    w.fetch = (u, o) => {
      const url = String(u);
      if (/\/status/.test(url)) {
        if (!status) return Promise.reject(new Error('ECONNREFUSED'));
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(status) });
      }
      if (/\/config/.test(url) && o && o.method === 'POST') posts++;
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
    };
    w.console.error = (...a) => errors.push(a.join(' '));
    w.onerror = (m) => errors.push(String(m));
  }
});
const W = dom.window, D = W.document;
const $ = (id) => D.getElementById(id);
const click = (n) => n && n.dispatchEvent(new W.MouseEvent('click', { bubbles: true }));
const shown = (n) => { for (let a = n; a && a !== D.body; a = a.parentElement) { const cs = W.getComputedStyle(a); if (cs.display === 'none') return false; } return !!n; };
const gear = () => $('btnSet'), page = () => (D.querySelector('#pfNav button.on') || { dataset: {} }).dataset.page;

(async () => {
  await sleep(900);

  /* ---- OBS not listening ---- */
  await until(() => /not connected/.test($('relayTxt').textContent), 3500);
  ok('pill: "OBS: not connected" when no output is subscribed', $('relayTxt').textContent === 'OBS: not connected');
  ok('...amber, not the old "auto-sync: on"', $('relayPill').className === 'relaypill warn');
  ok('...its tooltip says what to do', /Click for the setup steps/.test($('relayPill').title));
  const bar = $('obsAlert');
  ok('the alert bar shows, red', shown(bar) && /\berr\b/.test(bar.className));
  ok('...in sentence case, naming the address OBS needs', /OBS isn't connected\./.test(bar.textContent) && /localhost:7777\/output/.test(bar.textContent) && !/NOTHING IS LISTENING/.test(bar.textContent));
  ok('...with a Copy OBS address button, a How to set up OBS button, and one for a computer without OBS', [...bar.querySelectorAll('button:not(.oa-x)')].map(b => b.textContent).join('|') === 'Copy OBS address|How to set up OBS|Not used here');
  ok('the gear of Settings carries an attention dot', gear().classList.contains('attn'));
  ok('nothing of it is in Builder', !$('obsGrp') && !$('setBox') && !shown($('urlMode')));
  click($('relayPill')); await sleep(80);
  ok('clicking the pill opens Settings at OBS and output, with Builder still behind it', page() === 'obs' && !!$('setBox') && D.querySelector('#viewSwitch .on').textContent === 'Builder');
  ok('...whose name in the list has the dot too', !!D.querySelector('#pfNav [data-has~="obs"] .at'));
  const card = $('obsStat');
  ok('the OBS card says so too', !!card && /\berr\b/.test(card.className) && /OBS isn't connected yet/.test(card.textContent));
  const grp = $('obsGrp');
  ok('the OBS card has the address to paste', !!grp && grp.querySelector('.obsaddr input').value === 'http://localhost:7777/output');
  ok('...and six numbered setup steps', !!grp && grp.querySelectorAll('ol.obssteps li').length === 6 && /1920/.test(grp.textContent) && /Shutdown source when not visible/.test(grp.textContent));
  ok('the page is called "OBS and output" and starts with the OBS card',
     $('pfPage').querySelector('h2').textContent === 'Screens and OBS' && D.querySelector('#pfTabs .on').textContent === 'OBS' && $('pfPage').querySelector('.sec[data-sec="output"] .secbody').firstElementChild === grp);

  // the alert is rebuilt only when it changes, so its buttons survive the 2-second poll
  const b0 = bar.querySelector('button'); await sleep(2300);
  ok('the alert keeps the same buttons across polls (no flicker)', bar.querySelector('button') === b0);

  // the button in the alert goes there as well, from another page of it too
  settings(W, 'general'); click([...bar.querySelectorAll('button')].find(b => /How to set up OBS/.test(b.textContent))); await sleep(80);
  ok('How to set up OBS opens the same page', page() === 'obs' && !!$('obsGrp'));

  /* ---- OBS connected, no look yet ---- */
  status = { ok: true, clients: 1, hasProgram: false };
  await until(() => $('relayTxt').textContent === 'OBS: connected', 3500);
  ok('pill: "OBS: connected" once an output subscribes', $('relayTxt').textContent === 'OBS: connected' && $('relayPill').className === 'relaypill on');
  ok('...the alert turns amber: connected but no look yet', shown(bar) && /\bwarn\b/.test(bar.className) && /has no look yet/.test(bar.textContent));
  ok('the dot goes away, on the gear and in the list', !gear().classList.contains('attn') && !D.querySelector('#pfNav .at'));

  /* ---- connected with a look ---- */
  status = { ok: true, clients: 2, hasProgram: true };
  await until(() => !shown(bar), 3500);
  ok('the alert hides when all is well', !shown(bar));
  ok('the OBS card goes green and counts the outputs', /\bok\b/.test($('obsStat').className) && /2 outputs listening/.test($('obsStat').textContent));
  ok('the pill tooltip counts them too', /2 outputs listening/.test($('relayPill').title));

  /* ---- the app's own server stops answering ---- */
  status = null;
  await until(() => /server down/.test($('relayTxt').textContent), 3500);
  ok('pill: "OBS: app server down", red', $('relayTxt').textContent === 'OBS: app server down' && $('relayPill').className === 'relaypill err');
  ok('the alert says to restart the app', shown(bar) && /isn't answering/.test(bar.textContent) && /open it again/.test(bar.textContent));
  status = { ok: true, clients: 1, hasProgram: true };
  await until(() => $('relayTxt').textContent === 'OBS: connected', 3500);

  /* ---- ProPresenter's header cell ---- */
  ok('with no ProPresenter address the header says "not set up", not "Connecting…" forever', $('opConnTxt').textContent === 'ProPresenter: not set up');
  setDone(W); click($('opConn')); await sleep(80);
  ok('...and clicking it opens Settings at ProPresenter', page() === 'pp' && !!$('ppHostIn'));

  /* ---- the two kinds of link: a row of the OBS page, out of sight anywhere else ---- */
  settings(W, 'obs'); ok('the row with the link is on the OBS page', !!D.querySelector('#pfPage .topbar #urlMode'));
  const modes = [...D.querySelectorAll('#urlMode button')].map(b => b.textContent.trim());
  ok('it calls its modes Auto-sync and Standalone link', modes[0] === 'Auto-sync' && modes[1] === 'Standalone link');
  ok('...Auto-sync is the one selected when served', D.querySelector('#urlMode button.on').getAttribute('data-m') === 'relay');
  ok('...and its hint no longer says to run node relay.js, and stays out of the way (the address\'s tooltip says it)', !/relay\.js/.test($('urlHint').textContent) && !$('urlHint').textContent.trim() && /Take/.test($('outUrl').title));

  setDone(W); ok('Settings closed: the row is put away, still in the page for the next time', !$('setBox') && !!$('urlMode') && !shown($('urlMode')));

  /* ---- the layer inspector's tabs ---- */
  click(D.querySelector('.elrow .nm')); await sleep(150);
  const sec = () => D.querySelector('details.sec[data-sec="element"]');
  const tabs = () => [...sec().querySelectorAll('.itabs button')];
  ok('the inspector has Content / Style / Layout / Motion / All tabs', tabs().map(b => b.textContent).join(',') === 'Content,Style,Layout,Motion,All');
  ok('...Content is the default', sec().getAttribute('data-itab') === 'content' && tabs()[0].classList.contains('on'));
  const g = (re) => [...sec().querySelectorAll('.secbody>.grp')].find(x => re.test(x.querySelector('.gh').textContent));
  ok('groups are sorted into tabs by their heading',
     g(/^Position/).getAttribute('data-cat') === 'layout' && g(/^Coming in/).getAttribute('data-cat') === 'motion' &&
     g(/^Background shape/).getAttribute('data-cat') === 'style' && g(/^Content/).getAttribute('data-cat') === 'content style');
  ok('in Content, Position and size is hidden and the Content group shows', !shown(g(/^Position/)) && shown(g(/^Content/)));
  ok('...with the text-style wells left for the Style tab', !shown(g(/^Content/).querySelector('.tgrp')));
  click(tabs().find(b => b.textContent === 'Layout')); await sleep(30);
  ok('Layout shows Position and size and hides Content', shown(g(/^Position/)) && !shown(g(/^Content/)));
  ok('...and is remembered', W.localStorage.getItem('pplt.itab.v1') === 'layout');
  click(tabs().find(b => b.textContent === 'Style')); await sleep(30);
  ok('Style shows the text wells and the background, not the source controls',
     shown(g(/^Content/).querySelector('.tgrp')) && shown(g(/^Background shape/)) && !shown(g(/^Content/).querySelector('.seg')));
  click(tabs().find(b => b.textContent === 'All')); await sleep(30);
  ok('All shows everything', ['Position', 'Coming in', 'Background shape', 'Content'].every(t => shown(g(new RegExp('^' + t)))));
  click(tabs().find(b => b.textContent === 'Motion')); await sleep(30);
  click(D.querySelectorAll('.elrow .nm')[1]); await sleep(150);
  ok('the tab chosen sticks when another layer is selected', sec().getAttribute('data-itab') === 'motion');
  ok('...and Coming in and going out is open in it, not folded', !g(/^Coming in/).classList.contains('shut'));
  click(tabs()[0]); await sleep(30);

  /* ---- Ctrl+Enter takes ---- */
  const nm = sec().querySelector('input[type=text]');
  nm.value = 'Renamed for the take test'; nm.dispatchEvent(new W.Event('input', { bubbles: true })); await sleep(120);
  ok('an edit leaves TAKE pending', /pending/.test($('btnTrans').className));
  const key = (opts) => D.dispatchEvent(new W.KeyboardEvent('keydown', Object.assign({ key: 'Enter', bubbles: true, cancelable: true }, opts)));
  key({}); await sleep(150);
  ok('plain Enter does not take', /pending/.test($('btnTrans').className));
  // a dialog swallows it
  const ask = D.createElement('div'); ask.className = 'lt-ask'; D.body.appendChild(ask);
  key({ ctrlKey: true }); await sleep(150);
  ok('Ctrl+Enter does nothing while a dialog is open', /pending/.test($('btnTrans').className));
  ask.remove();
  const p0 = posts;
  key({ ctrlKey: true }); await sleep(400);
  ok('Ctrl+Enter takes', /synced/.test($('btnTrans').className) && posts > p0);
  nm.value = 'Renamed again'; nm.dispatchEvent(new W.Event('input', { bubbles: true })); await sleep(120);
  key({ metaKey: true }); await sleep(400);
  ok('Cmd+Enter takes too (Mac)', /synced/.test($('btnTrans').className));
  ok('the Take key shows the shortcut', /Enter/.test($('tbKbd').textContent) && /Enter/.test($('btnTrans').title));

  /* ---- Shows keeps the OBS light, and the warnings Builder shows above its monitors ---- */
  const home = bar.parentNode.parentNode;
  click([...D.querySelectorAll('#viewSwitch button')].find(b => b.dataset.view === 'shows')); await sleep(150);
  ok('Shows has the OBS pill in its header', shown($('relayPill')));
  status = { ok: true, clients: 0, hasProgram: true };
  await until(() => shown(bar) && /isn't connected/.test(bar.textContent), 3500);
  ok('in Shows the alert still shows, where it can be seen', shown(bar) && !!bar.closest('#shMsgs') && shown(bar.querySelector('button')));
  click(bar.querySelector('.oa-help')); await sleep(150);
  ok('...and its setup button opens Settings there, over Shows', page() === 'obs' && !!$('obsGrp') && $('console-root').classList.contains('shows-v'));
  setDone(W); click([...D.querySelectorAll('#viewSwitch button')].find(b => b.dataset.view === 'builder')); await sleep(150);
  ok('back in Builder the alert is back in its place there', !$('console-root').classList.contains('shows-v') && !bar.closest('#shMsgs') && bar.parentNode.parentNode === home);
  click([...D.querySelectorAll('#viewSwitch button')].find(b => b.dataset.view === 'builder')); await sleep(150);

  /* ---- the ProPresenter page is tidy ---- */
  settings(W, 'pp');
  const conn = D.querySelector('#pfPage .sec[data-sec="conn"]'), heads = [...conn.querySelectorAll('.secbody>.grp>.gh:first-child')].map(x => x.textContent);
  ok('the ProPresenter page: where it is, how it stands, and the tuning of the clear keys', heads.join() === 'Where ProPresenter is,Right now,Clear keys pressed in ProPresenter');
  const ck = [...conn.querySelectorAll('.secbody>.grp')][2];
  ok('...the tuning starts folded', !!ck && ck.classList.contains('shut'));
  ok('...with every control still inside it (sub-headings hide with it)', !!ck && ck.querySelectorAll('.gsub').length >= 2 && !!ck.querySelector('select, .seg') && !shown(ck.querySelector('.gsub')));
  settings(W, 'keys');
  ok('the keys the app takes for itself are on a page of their own', [...D.querySelectorAll('#pfPage .grp>.gh')].map(x => x.textContent).join() === 'Clear everything (F1),Clear slide (F2),Clear scripture list (F5)');
  setDone(W);

  ok('no console errors', errors.length === 0);
  if (errors.length) console.log(errors.slice(0, 5).join('\n'));

  /* ---- the church's ProPresenter is the starting address ----
     A new install (or a PC never set up) starts pointed at the ProPresenter measured on the
     real rig instead of "not set up". Once only: an address the operator typed is kept, and
     one they cleared stays clear. */
  {
    const boot = (seed) => {
      const d = new JSDOM(html, {
        url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
        beforeParse(w) {
          for (const k in (seed || {})) w.localStorage.setItem(k, seed[k]);
          w.ResizeObserver = class { observe() {} };
          w.EventSource = class { constructor() {} close() {} };
          w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = () => {};
          w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
          w.fetch = () => Promise.reject(new Error('offline'));
        }
      });
      return d.window;
    };
    const stored = (w) => JSON.parse(w.localStorage.getItem('pplt.preview.v2')).conn;
    const ipField = (w) => (settings(w, 'pp'), w.document.querySelector('input[placeholder="192.168.1.100"]'));
    const portField = (w) => w.document.querySelector('input[placeholder="1025"]');
    const w1 = boot(); await sleep(500);
    ok('a fresh install starts at the church setup: ProPresenter on this computer, 127.0.0.1', ipField(w1).value === '127.0.0.1' && stored(w1).host === '127.0.0.1');
    ok('...on port 51242', portField(w1).value === '51242' && stored(w1).port === 51242);
    ok('...so the header does not say "not set up"', w1.document.getElementById('opConnTxt').textContent !== 'ProPresenter: not set up');
    ok('...and it is marked as seeded, once', stored(w1)._ppSeed === true);
    w1.close();
    const w2 = boot({ 'pplt.preview.v2': JSON.stringify({ conn: { host: '10.0.0.5', port: 50001 } }) }); await sleep(500);
    ok('an address the operator typed is kept', ipField(w2).value === '10.0.0.5' && stored(w2).port === 50001);
    w2.close();
    const w3 = boot({ 'pplt.preview.v2': JSON.stringify({ conn: { host: '', port: 1025, _ppSeed: true } }) }); await sleep(500);
    ok('one the operator cleared after the seed stays clear', ipField(w3).value === '' && stored(w3).host === '');
    w3.close();
  }
  console.log('\nOBS-SETUP RESULT  pass=' + pass + '  fail=' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => {
  console.log('**FAIL**  THREW: ' + e.stack);
  console.log('\nOBS-SETUP RESULT  pass=' + pass + '  fail=' + (fail + 1));
  process.exit(1);
});
