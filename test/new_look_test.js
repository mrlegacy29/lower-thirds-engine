// THE NEW LOOK (1.78): one palette, one bar, the screens in both tabs, the looks shelf, and questions in the app's own boxes.
//
// Checked here:
//   - every text color can be read on every panel it is used on; a chosen thing has dark words on it;
//   - the tools sit in the one bar at the top in Shows, and are gone from it in Builder;
//   - the row of small live screens: in Shows and in Builder, what each says, its menu, a click to its settings;
//   - Builder's shelf: one click is Preview, two are on air; its folders; which one is where;
//   - the notice about OBS can be put away, and comes back when something changes;
//   - questions and messages in the app's own box: Escape, Enter, Tab, and nothing stands still behind it.
const fs = require('fs'), path = require('path'), { JSDOM } = require('jsdom');
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
let pass = 0, fail = 0; const errors = [], J = JSON.stringify, ok = (n, c, x) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || x === undefined ? '' : '   -> ' + J(x))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < (ms || 5000);) { let x = false; try { x = await f(); } catch (e) {} if (x) return true; await sleep(10); } return false; };
const PRES = [{ id: 'pa', name: 'Song', kind: 'song', groups: [{ id: 'g1', name: 'Verse 1', slides: [{ id: 'a1', text: 'first words' }, { id: 'a2', text: 'second words' }] }] }];
const lay = (id, name) => ({ id, type: 'text', name, visible: true, layer: 1, layout: { x: 100, y: 800, w: 800, h: 200 }, source: { kind: 'manual' }, content: { text: name }, box: { style: 'solid', fill1: '#101010' }, style: { text: { size: 60, color: '#FFEEAA', font: 'Georgia,serif' } }, anim: {} });
const look = (id, name) => ({ id, name, config: { elements: [lay('x' + id, name)] } });
const LOOKS = { folders: [{ id: 'f1', name: 'Sunday', items: [look('l1', 'Red bar'), look('l2', 'Gold')] }, { id: 'f2', name: 'Youth', items: [look('l3', 'Green')] }] };

(async () => {
  const C = { status: { screens: {}, outputs: 0 }, asked: 0 };
  const dom = new JSDOM(html.replace('  let presets=loadPresets();', (m) => '  window.__ev=(c)=>eval(c);\n' + m), { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
    w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} disconnect() {} }; w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
    // what a real window has: the computer's own boxes
    w.confirm = function () { C.asked++; return true; }.bind(null); w.alert = function () { C.asked++; }.bind(null); w.requestAnimationFrame = (c) => setTimeout(c, 0);
    w.ltDesktop = { isDesktop: true, displays: { list: () => Promise.resolve([{ id: 1, label: 'Mac', width: 1512, height: 982, primary: true }, { id: 2, label: 'Hall', width: 1920, height: 1080 }]), open: () => Promise.resolve({ ok: true }), close: () => Promise.resolve({ ok: true }), onChange() {}, on() {} } };
    w.fetch = async (u) => { u = String(u); let j = {}; if (/\/bin$/.test(u)) j = { files: [], dir: '/x' }; if (/\/status$/.test(u)) j = C.status; return { ok: true, status: 200, json: () => Promise.resolve(JSON.parse(J(j))), text: () => Promise.resolve(J(j)) }; };
    w.HTMLCanvasElement.prototype.getContext = function () { return new Proxy({ measureText: () => ({ width: 100 }), createLinearGradient: () => ({ addColorStop() {} }) }, { get: (q, k) => (k in q ? q[k] : () => {}), set: () => true }); };
    w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; }; ['play', 'pause', 'load'].forEach(k => { w.HTMLMediaElement.prototype[k] = () => Promise.resolve(); });
    w.console.error = (...a) => { const m = a.join(' ').slice(0, 300); if (!/getContext/.test(m)) errors.push(m); }; w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message));
    const seed = { 'pplt.shows.v1': { v: 1, folders: [], themes: [], props: [], msgs: [], timers: [], macros: [], playlists: [], pres: PRES, screens: [{ id: 'main', name: 'Stream' }, { id: 'hall', name: 'Hall', kind: 'display', dest: { display: '2' }, show: { slides: true, media: true } }] }, 'pplt.view.v1': '"shows"', 'pplt.presets.v2': LOOKS }; Object.keys(seed).forEach(k => w.localStorage.setItem(k, typeof seed[k] === 'string' ? seed[k] : J(seed[k])));
  } });
  const W = dom.window, D = W.document, $ = (i) => D.getElementById(i), all = (s) => [...D.querySelectorAll(s)], T = () => W.ltShows, E = (s) => W.eval(s);
  const click = (n, x) => { if (!n) throw new Error('nothing to click'); n.dispatchEvent(new W.MouseEvent('click', Object.assign({ bubbles: true, cancelable: true, detail: 1 }, x))); }, key = (k, o) => (D.activeElement || D.body).dispatchEvent(new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o)));
  await until(() => T() && T().doc()); await sleep(450);

  /* ---- colors ---- */
  { const tok = {}; html.match(/:root\s*\{[^}]*\}/)[0].replace(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})/g, (m, k, v) => { tok[k] = v; }); const lum = (h) => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4)); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }, ct = (a, b) => { const x = [lum(tok[a]), lum(tok[b])].sort((p, q) => q - p); return +((x[0] + .05) / (x[1] + .05)).toFixed(2); };
    const low = []; ['bg', 'panel', 'panel2', 'field', 'selbg'].forEach(b => [['ink', 7], ['muted', 4.5]].forEach(([f, n]) => { if (ct(f, b) < n) low.push(f + ' on ' + b + ' ' + ct(f, b)); })); ['bg', 'panel', 'field'].forEach(b => { if (ct('faint', b) < 4.5) low.push('faint on ' + b + ' ' + ct('faint', b)); }); ok('Words can be read on every panel', low.length === 0, low); ok('...and on a chosen thing', ct('on-accent', 'lamp') > 10, ct('on-accent', 'lamp')); }

  /* ---- one bar ---- */
  ok('In Shows the tools are in the one bar at the top', $('shTop').parentNode.classList.contains('apphead'), $('shTop').parentNode.className);
  ok('...the name and the switch still come first', D.querySelector('.apphead').children[0].classList.contains('brand') && D.querySelector('.apphead').children[1].id === 'viewSwitch');

  /* ---- the screens ---- */
  await until(() => all('#shOuts .sh-out').length); const outs = () => all('#shOuts .sh-out'); ok('Every screen that is not the stream has a small picture', J(outs().map(x => x.querySelector('.pn span').textContent)) === '["Hall"]', outs().map(x => x.textContent)); ok('...it says what it is and how it is doing', /Hall/.test(outs()[0].title || outs()[0].getAttribute('aria-label') || ''), outs()[0].title);
  ok('It sits under Program, over the clear keys', $('shOuts').nextElementSibling === $('shClr'));
  outs()[0].dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 })); { const l = all('.ctx-it').map(x => x.textContent); ok('Its menu: dark, large, change it', l.some(x => /Black/.test(x)) && l.some(x => /large/.test(x)) && l.some(x => /Change this screen/.test(x)), l); } key('Escape'); await sleep(20);
  click(outs()[0]); await until(() => D.querySelector('.sh-dlg')); ok('A click opens Screens, at that one', !!D.querySelector('.sh-dlg .sh-pic[data-scr="hall"]') && (D.querySelector('.sh-pic.on,.sh-pic.sel,.sh-pic[aria-pressed="true"]') || { dataset: {} }).dataset.scr === 'hall', all('.sh-pic').map(x => x.className + ' ' + x.dataset.scr)); key('Escape'); await until(() => !D.querySelector('.sh-dlg'));

  /* ---- Program small ---- */
  { const b = $('shPgSm'), r = D.querySelector('.sh-right'); ok('Program can be made small, for more room below', !!b && !r.classList.contains('sm')); click(b); await sleep(20); ok('...and it stays that way', r.classList.contains('sm') && T().ui().pgsm === true && b.getAttribute('aria-expanded') !== 'true', [r.className, b.outerHTML]); ok('...the clear keys are all still there', all('#shClr .sh-cl').length >= 7 && !!$('shClrAll')); click(b); await sleep(20); ok('...and back', !r.classList.contains('sm') && !T().ui().pgsm); }

  /* ---- the small pictures do not load again ---- */
  { const box = $('shOuts'), pic = box.querySelector('iframe'); let moved = 0; const mo = new W.MutationObserver((l) => { l.forEach(m => m.addedNodes.forEach(n => { if (n === box) moved++; })); }); mo.observe(D.body, { childList: true, subtree: true }); click(all('#viewSwitch button')[1]); await sleep(60); ok('Shows again, while in Shows: the row stays where it is', moved === 0 && box.querySelector('iframe') === pic, moved);
    const P = W.Element.prototype; let kept = 0; P.moveBefore = function (n, at) { kept++; this.insertBefore(n, at); }; click(all('#viewSwitch button')[0]); await sleep(60); click(all('#viewSwitch button')[1]); await sleep(60); delete P.moveBefore; mo.disconnect(); ok('To Builder and back: moved without being taken out of the page', kept === 2 && $('shOuts') === box && box.querySelector('iframe') === pic && box.nextElementSibling === $('shClr'), [kept, moved]); }

  /* ---- Builder ---- */
  click(all('#viewSwitch button')[0]); await sleep(60); ok('In Builder the tools have left the bar', !$('shTop').closest('.apphead')); ok('...and the screens are there too', !!$('shOuts').closest('.main') && outs().length === 1);
  const shelf = () => all('#lkShelf .sh-look'), names = () => shelf().map(x => (x.querySelector('.nm') || x).textContent.trim()); ok('The shelf has every saved look', J(names()) === '["Red bar","Gold","Green"]', names()); const fb = () => all('#lkShelf .fb'); ok('...with its folders', J(fb().map(x => x.textContent)) === '["All","Sunday","Youth"]', fb().map(x => x.textContent)); click(fb()[2]); ok('...one folder at a time', J(names()) === '["Green"]', names()); click(fb()[0]);
  const text = (k) => ((JSON.parse(W.localStorage.getItem(k) || '{}').elements || [])[0] || {}).name; click(shelf()[1], { clientX: 300 }); await sleep(400); ok('One click: it is on Preview', /Gold/.test($('pvLookName').textContent) && /On Preview/i.test(shelf()[1].textContent), [$('pvLookName').textContent, shelf()[1].textContent]); ok('...not on air', text('pplt.program.v2') !== 'Gold', text('pplt.program.v2'));
  const red = shelf()[0]; click(red, { clientX: 100 }); await sleep(30); ok('(another picture clicked soon after: only on Preview)', text('pplt.program.v2') !== 'Red bar' && text('pplt.preview.v2') === 'Red bar', [text('pplt.preview.v2'), text('pplt.program.v2')]); click(red, { clientX: 101 }); ok('(the picture is still the same one after a click, so the second click lands on it)', red.isConnected && shelf()[0] === red); red.dispatchEvent(new W.MouseEvent('dblclick', { bubbles: true, cancelable: true })); await until(() => text('pplt.program.v2') === 'Red bar', 3000); ok('Two clicks: it is on air', text('pplt.program.v2') === 'Red bar', text('pplt.program.v2'));

  { const e = D.querySelector('#pvMon .pvempty'); ok('An empty Preview says what fills it', !!e && /Press Samples below/.test(e.textContent) && /Add a layer/.test(e.textContent) && !e.querySelector('button,input'));
    const b = $('simMore'), row = b.parentNode; ok('Samples shows its four buttons, and puts them away', !row.classList.contains('smps') && b.getAttribute('aria-expanded') === 'false'); click(b); ok('...with Verse 1 and Name among them', row.classList.contains('smps') && b.getAttribute('aria-expanded') === 'true' && ['Verse 1', 'Verse 2', 'Name', 'Clear'].every(t => [...row.querySelectorAll('.smp')].some(x => x.textContent === t))); click(b);
    ok('...only in Builder, and it never takes a click', /#console-root:not\(\.sh-ed\):not\(\.remote\) #pvMon:not\(:has\(/.test(html) && /\.pvempty\{display:none;[^}]*pointer-events:none/.test(html)); }
  click(all('.elrow')[0]); await sleep(40); { const g = all('#panels .grp[data-cat]'), cats = ['content', 'style', 'layout', 'motion']; const heads = g.map(x => (x.querySelector('.gh') || x).textContent.trim().slice(0, 24)); const by = (re) => g.filter(x => re.test((x.querySelector('.gh') || x).textContent)).map(x => x.getAttribute('data-cat')).join();
    ok('A layer\u2019s groups are each under a tab: its place under Layout, how it moves under Motion', g.length > 3 && g.every(x => (x.getAttribute('data-cat') || '').split(' ').some(c => cats.includes(c))) && by(/^Position/) === 'layout' && by(/^Coming in/) === 'motion' && by(/^Motion while/) === 'motion', heads.join(' | ')); }
  ok('On a laptop every name has room: tabs, clear keys, looks', /@media\(max-width:1400px\)\{ #shInsp>\.seg/.test(html) && /@media\(max-height:880px\) and \(min-width:1001px\)\{ \.lkshelf/.test(html) && /\.sh-tp \.sh-th\{container-type:inline-size/.test(html));

  /* ---- the notice ---- */
  { const bar = $('obsAlert'); await until(() => bar.classList.contains('show') || bar.textContent, 4000); const x = bar.querySelector('.oa-x'); ok('The notice about OBS can be put away', !!x); if (x) { click(x); await sleep(20); ok('...and stays away', bar.classList.contains('put'), bar.className); const kept = JSON.parse(W.localStorage.getItem('pplt.obsput.v1') || 'null'); ok('...for today, also when the app is opened again', !!kept && kept.day === new Date().toDateString() && /OBS|server/.test(kept.k), kept);
    W.localStorage.setItem('pplt.obsput.v1', J({ k: "errOBS isn't connected.", day: kept.day })); W.__ev('paintObsAlert.put=undefined;$("obsAlert")._key="";paintObsAlert({clients:0})'); ok('(opened again: put away)', bar.classList.contains('put') && /isn\u2019t connected|isn't connected/.test(bar.textContent), [bar.className, bar.textContent.slice(0, 60)]); W.localStorage.setItem('pplt.obsput.v1', J({ k: "errOBS isn't connected.", day: 'Mon Jan 01 2024' })); W.__ev('paintObsAlert.put=undefined;$("obsAlert")._key="";paintObsAlert({clients:0})'); ok('...the next day it is said again', !bar.classList.contains('put'), bar.className); } }

  /* ---- calmer: what is off is small, what a row can do comes up when it is pointed at, a slide's menu in groups ---- */
  { const box = $('logoBtns'), off = [...box.querySelectorAll('.lofs .ltile')], big = [...box.children].filter(x => x.classList.contains('ltile')); ok('Layers on air: what is off or not taken is a chip, under its word', off.every(x => /t-off|t-new/.test(x.className)) && big.every(x => !/t-new/.test(x.className) && x.className !== 'simbtn ltile t-off') && [...box.querySelectorAll('.lofs')].every(x => /^(Off|Not taken)$/.test(x.querySelector('.lofh').textContent)), [off.length, big.map(x => x.className)]);
    ok('...and still says all of it when pointed at', off.every(x => x.title.length > 20 && x.querySelector('.tn').textContent)); ok('The pencil, the cross and the arrows are hidden only where there is a mouse to point with', /@media\(hover:hover\)\{ \.elrow \.ic\.q/.test(html) && !/\n  \.elrow:not\(:hover\)/.test(html)); }

  /* ---- the app's own boxes ---- */
  const box = () => D.querySelector('.lt-ask .ask-say'), btns = () => [...box().querySelectorAll('button')], layers = () => all('#panels .elrow').length; const n0 = layers(), bin = () => D.querySelector('#panels .elrow .danger'); ok('(a layer to delete)', n0 >= 1, n0);
  let ticks = 0; const iv = W.setInterval(() => ticks++, 10); click(bin()); await until(box); ok('Delete asks in the app\u2019s own box, not the computer\u2019s', !!box() && C.asked === 0, C.asked); ok('...with what it is about, and two answers', /Delete/.test(box().textContent) && J(btns().map(b => b.textContent)) === '["Cancel","Delete"]', btns().map(b => b.textContent)); await sleep(80); ok('...and nothing stands still behind it', ticks > 2, ticks); W.clearInterval(iv);
  ok('The answer is under the finger', D.activeElement === btns()[1], (D.activeElement || {}).textContent); key('Tab'); ok('Tab goes round inside it', D.activeElement === btns()[0]); key('Enter'); await sleep(20); ok('Enter presses the one that is lit: Cancel here', !box() && layers() === n0, layers());
  click(bin()); await until(box); await sleep(10); key('Escape'); await sleep(20); ok('Escape: nothing happened', !box() && layers() === n0); click(bin()); await until(box); await sleep(10); key('Enter'); await sleep(40); ok('Enter on Delete deletes it', !box() && layers() === n0 - 1, layers());
  E('tell("Couldn\'t do that.\\n\\nThe reason.\\nAnd more.")'); await until(box); ok('A message: what, why, and OK', box().querySelector('.ask-h').textContent === 'Couldn\'t do that.' && box().querySelector('.ask-p').textContent === 'The reason.\nAnd more.' && btns().length === 1); ok('...a screen reader says it', D.querySelector('.lt-ask').getAttribute('role') === 'alertdialog' && D.querySelector('.lt-ask').getAttribute('aria-label') === 'Couldn\'t do that.'); click(btns()[0]); await sleep(10); ok('...and it is gone', !box());
  E('tell("<img src=x onerror=1>")'); await until(box); ok('Words are only words', !box().querySelector('img') && /<img/.test(box().textContent)); key('Escape'); await sleep(10); ok('The computer\u2019s own boxes were never used', C.asked === 0, C.asked);
  ok('Every control says what it does', !(W.__tipMiss && [...W.__tipMiss].length), W.__tipMiss && [...W.__tipMiss]);

  console.log('NEW-LOOK RESULT  pass=' + pass + '  fail=' + fail + '  ERRORS=' + (errors.length ? J(errors.slice(0, 5)) : 'NONE')); process.exit(fail || errors.length ? 1 : 0);
})().catch(e => { console.log('**FAIL**  it ran to its end   -> ' + (e && e.stack || e)); process.exit(1); });
