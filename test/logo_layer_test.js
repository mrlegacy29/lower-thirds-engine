// The Logo / Slogan layer: a station ident that rides above everything and is deliberately
// OUTSIDE ProPresenter's reach. Brandon's requirement was "it stays up over everything and
// doesn't clear unless it's manually cleared inside the program", with image/video support.
//
// Two halves, and both have to hold:
//   1. ON AIR: no ProPresenter clear may take it down — not Clear Slide, not Clear All.
//   2. The operator's own button must take it down. Since 1.23.2 it does so like every
//      other edit: the click switches it in Preview and TAKE sends it ("all edits only
//      affect the preview side until I hit Take"), and the tile says it is waiting.
// Half 1 is what makes half 2 load-bearing: if the row is the only way down and the row is
// broken, a logo is stuck on air for the whole service with no way to remove it.
const { JSDOM } = require('jsdom');
const path = require('path');
const html = require('fs').readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
const { painted } = require('./_onair');

let pass = 0, fail = 0;
const ok = (n, c) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const errors = [];
let slideText = '', slideActive = true, layersObj = null, presActive = true;
const dom = new JSDOM(html, {
  url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
  beforeParse(w) {
    w.ResizeObserver = class { observe() {} };
    w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
    w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = () => {};
    w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
    w.fetch = (u) => {
      const url = String(u);
      if (/active/.test(url)) return Promise.resolve({ ok: true, json: () => Promise.resolve({ presentation: presActive ? { id: { uuid: 'x', name: 'Deck' } } : null }) });
      if (/layers/.test(url)) return Promise.resolve({ ok: true, json: () => Promise.resolve(layersObj || { slide: slideActive, media: true }) });
      if (/slide/.test(url)) return Promise.resolve({ ok: true, json: () => Promise.resolve({ current: { text: slideText } }) });
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    };
    try { w.localStorage.setItem('pplt.preview.v2',
      JSON.stringify({ conn: { host: '127.0.0.1', port: 1025, pollMs: 200 } })); } catch (e) {}
    w.console.error = (...a) => errors.push(a.join(' '));
    w.onerror = (m) => errors.push(String(m));
  }
});
const W = dom.window, D = W.document;
const click = (n) => { if (!n) throw new Error('control missing'); n.dispatchEvent(new W.MouseEvent('click', { bubbles: true })); };
const addBtn = (t) => [...D.querySelectorAll('.addmenu button')].find(b => b.textContent.trim() === '+ ' + t);
const rowByType = (ty) => [...D.querySelectorAll('.elrow')].find(r => r.querySelector('.ty') && r.querySelector('.ty').textContent === ty);
const logoBtns = () => [...D.querySelectorAll('#logoBtns button')];
const logoRowShown = () => { const r = D.getElementById('logoRow'); return !!r && r.style.display !== 'none'; };
const inputByLabel = (re) => [...D.querySelectorAll('#panels div')].map(d => {
  const l = d.querySelector(':scope > label.fld'), i = d.querySelector(':scope > input[type=text]');
  return (l && i && re.test(l.textContent)) ? i : null; }).find(Boolean);
// Painted text on a stage, so "on air" means visible rather than merely present in the DOM.
const stageText = (id) => { const root = D.getElementById(id); if (!root) return '';
  const out = []; const wk = D.createTreeWalker(root, W.NodeFilter.SHOW_TEXT, null); let n;
  while ((n = wk.nextNode())) { const t = (n.nodeValue || '').trim(); if (t && painted(n.parentElement, W, D)) out.push(t); }
  return out.join(' '); };
const setText = (inp, v) => { inp.value = v; inp.dispatchEvent(new W.Event('input', { bubbles: true }));
  inp.dispatchEvent(new W.Event('change', { bubbles: true })); };

(async () => {
  await sleep(700);

  /* ---- it is offered, and adding one does not immediately put a plate on air ----
     The row under the monitors is now the LAYERS row (generalised 2026-08-09 at Brandon's
     request): every layer gets the logo-style straight-to-air button, so at boot it already
     lists the stock elements — the logo-specific assertion is that no LOGO button exists
     until a logo does. */
  ok('the Logo / Slogan layer can be added', !!addBtn('Logo / Slogan'));
  ok('the Layers row lists the stock layers from boot', logoRowShown() && logoBtns().length >= 2);
  const logoBtn = () => logoBtns().find(b => /Logo/i.test(b.textContent));
  ok('...but carries no Logo button while no logo exists', !logoBtn());
  click(addBtn('Logo / Slogan'));
  await sleep(120);
  const row = rowByType('logo');
  ok('a logo element is created', !!row);
  ok('the Layers row lists it', !!logoBtn());
  ok('...as not yet taken', /press Take/i.test(logoBtn().textContent));

  /* ---- give it content, then take it ---- */
  click(row.querySelector('.nm')); await sleep(80);
  const tIn = inputByLabel(/Logo text/i), sIn = inputByLabel(/Slogan/i);
  ok('the inspector exposes a logo text field', !!tIn);
  ok('...and a slogan field', !!sIn);
  setText(tIn, 'VICTORY WORSHIP'); await sleep(60);
  setText(sIn, 'Come as you are'); await sleep(60);
  click(D.getElementById('btnTrans')); await sleep(350);

  const btn = () => logoBtns().find(b => /Logo/i.test(b.textContent));
  ok('after Take the row offers a real on/off button', !!btn() && !btn().disabled);
  // It ships visible:false, so adding one never surprises anyone on air.
  ok('a new logo starts OFF air', /off/i.test(btn().textContent));
  ok('...and is not on the Program monitor', !/VICTORY WORSHIP/.test(stageText('pg-scaler')));

  /* ---- the operator button switches it in Preview; TAKE puts it up ---- */
  const takeLabel = () => { const b = D.getElementById('btnTrans'); const s = b && b.querySelector('span'); return s ? s.textContent : ''; };
  const take = async () => { click(D.getElementById('btnTrans')); await sleep(350); };
  click(btn()); await sleep(300);
  ok('clicking it switches the logo on in Preview', /VICTORY WORSHIP/.test(stageText('pv-scaler')));
  ok('...but leaves air alone until Take', !/VICTORY WORSHIP/.test(stageText('pg-scaler')));
  ok('...the tile says it waits for Take', /on in Preview: Take to send/.test(btn().textContent) && btn().classList.contains('pend'));
  ok('...and TAKE goes pending', /TAKE TO AIR/i.test(takeLabel()));
  await take();
  ok('Take puts the logo on air', /VICTORY WORSHIP/.test(stageText('pg-scaler')));
  ok('...the slogan too', /Come as you are/.test(stageText('pg-scaler')));
  ok('...the button says ON AIR', /ON AIR/i.test(btn().textContent) && !btn().classList.contains('pend'));
  ok('...and TAKE is live again', /ON AIR/i.test(takeLabel()));

  /* ---- a ProPresenter clear takes it down WITH the screen ----
     CHANGED 2026-08-09 at Brandon's request ("F1 clears everything"). This used to assert
     the opposite — that nothing ProPresenter did could touch the logo. The layer is still
     ARMED through a clear; only its rendering is gated, so the next live slide brings it
     back with nothing to re-enable. That distinction is what the last two assertions pin,
     and it is the whole reason the clear is a transient render state rather than a write to
     .visible: an operator re-arming the logo after every F2 would be worse than the bug. */
  slideText = 'John 3:16\nFor God so loved the world.'; slideActive = true; presActive = true;
  layersObj = { slide: true, media: true }; await sleep(500);
  ok('a live verse does not disturb the logo', /VICTORY WORSHIP/.test(stageText('pg-scaler')));

  /* ---- EVERY layer gets the same button, and it waits for Take just the same ----
     The generalisation is only real if a non-logo layer behaves identically: off in
     Preview, then off air on Take, and back the same way. The scripture layer is the probe —
     a live verse is up, so its button must read ON AIR right now. Asserted on the verse
     BODY, not "John 3:16": the reference list carries the reference as a chip, so a
     reference-based check could pass on the list alone. */
  {
    const scrBtn = () => logoBtns().find(b => b.textContent.startsWith('Scripture  '));
    ok('the scripture layer has its own button, reading ON AIR', !!scrBtn() && /ON AIR/.test(scrBtn().textContent));
    click(scrBtn()); await sleep(300);
    ok('clicking it switches the verse off in Preview, not on air', /For God so loved/.test(stageText('pg-scaler')) &&
       !/For God so loved/.test(stageText('pv-scaler')) && /off in Preview: Take to send/.test(scrBtn().textContent));
    ok('...and TAKE goes pending', /TAKE TO AIR/i.test(takeLabel()));
    await take();
    ok('Take takes the verse off air', !/For God so loved/.test(stageText('pg-scaler')));
    ok('...the button says off', /off/i.test(scrBtn().textContent));
    ok('...without touching the logo', /VICTORY WORSHIP/.test(stageText('pg-scaler')));
    click(scrBtn()); await sleep(300);
    ok('a second click switches it back on in Preview', !/For God so loved/.test(stageText('pg-scaler')) && /on in Preview/.test(scrBtn().textContent));
    click(scrBtn()); await sleep(300);
    ok('...a third puts Preview back as it was, so nothing waits for Take', !/in Preview/.test(scrBtn().textContent) && /ON AIR/i.test(takeLabel()));
    click(scrBtn()); await sleep(300); await take();
    ok('...and Take puts the verse back on air', /For God so loved/.test(stageText('pg-scaler')));
    ok('...with TAKE live', /ON AIR/i.test(takeLabel()));
  }
  // F2 / Clear Slide
  slideText = ''; slideActive = false; presActive = false; layersObj = { slide: false, media: true };
  await sleep(700);
  ok('F2 (Clear Slide) takes the logo off air', !/VICTORY WORSHIP/.test(stageText('pg-scaler')));
  // ...and the row must SAY so rather than keep claiming ON AIR at an empty screen
  ok('...and the Logo row reports it as cleared, not ON AIR', /cleared by F2/i.test(btn().textContent));
  // F1 / Clear All — every visual layer off. THIS is the one Brandon cares about.
  layersObj = { slide: false, media: false, props: false, messages: false, announcements: false, audio: false, video_input: false };
  await sleep(700);
  ok('F1 (Clear All) takes the logo off air', !/VICTORY WORSHIP/.test(stageText('pg-scaler')));
  ok('...and the Logo row names F1 as what cleared it', /cleared by F1/i.test(btn().textContent));
  ok('...and the verse really did clear (so the check above means something)',
     !/John 3:16/.test(stageText('pg-scaler')));
  // put it up over the cleared screen: in Preview first, on air with Take
  click(btn()); await sleep(300);
  ok('a click on a tile held down by F1 puts it up over the clear in Preview', /up over the clear in Preview/.test(btn().textContent) &&
     /VICTORY WORSHIP/.test(stageText('pv-scaler')) && !/VICTORY WORSHIP/.test(stageText('pg-scaler')));
  ok('...and TAKE goes pending for it', /TAKE TO AIR/i.test(takeLabel()));
  await take();
  ok('...Take puts it on air over the cleared screen', /VICTORY WORSHIP/.test(stageText('pg-scaler')) && /held up/.test(btn().textContent));
  ok('...with TAKE live', /ON AIR/i.test(takeLabel()));
  // Still ARMED: no clear may have written visible=false.
  slideText = 'Psalm 23:1\nThe Lord is my shepherd.'; slideActive = true; presActive = true;
  layersObj = { slide: true, media: true }; await sleep(700);
  ok('the logo returns by itself on the next live slide', /VICTORY WORSHIP/.test(stageText('pg-scaler')));
  ok('...and the row says ON AIR again', /ON AIR/i.test(btn().textContent));

  /* ---- the operator's own button still disarms it outright, on Take ---- */
  click(btn()); await sleep(300); await take();
  ok('the operator button + Take clears the logo', !/VICTORY WORSHIP/.test(stageText('pg-scaler')));
  ok('...and says so', /off/i.test(btn().textContent));
  ok('...with TAKE live', /ON AIR/i.test(takeLabel()));
  click(btn()); await sleep(300); await take();
  ok('it comes back on a second click + Take', /VICTORY WORSHIP/.test(stageText('pg-scaler')));

  /* ---- media: a logo is usually a PNG or an MP4 with no text at all ---- */
  {
    click(rowByType('logo').querySelector('.nm')); await sleep(80);
    const t2 = inputByLabel(/Logo text/i), s2 = inputByLabel(/Slogan/i);
    setText(t2, ''); await sleep(60); setText(s2, ''); await sleep(60);
    click(D.getElementById('btnTrans')); await sleep(350);
    // An EMPTY persistent layer must not ride on air — no clear will ever take it off.
    // Measure the ELEMENT WRAPPER, not .s-title: showContent sets display:none on an empty
    // title regardless of whether the element itself is on air, so checking the text node
    // passes whether or not the guard exists. (Mutation-tested: the .s-title version
    // survived deleting the guard entirely.)
    const logoWrap = () => [...D.querySelectorAll('#pg-scaler .lt-el')].find(x => x.querySelector('.s-title'));
    ok('a logo with no text and no media leaves air', !logoWrap() || !painted(logoWrap(), W, D));
    const url = [...D.querySelectorAll('#panels input[type=text]')].find(i => /image or mp4/i.test(i.placeholder || ''));
    ok('the logo accepts an image / video', !!url);
    setText(url, 'https://example.com/church-logo.png'); await sleep(150);
    click(D.getElementById('btnTrans')); await sleep(350);
    const img = [...D.querySelectorAll('#pg-scaler .lt-media img')].find(i => /church-logo/.test(i.getAttribute('src') || ''));
    ok('an image-only logo renders on the Program monitor', !!img && painted(img, W, D));
    // ...and a Clear All takes it down like everything else — the MEDIA path has to obey the
    // clear gate too, not just the text path. Asserted on the <img> itself: an image-only
    // logo renders nothing through .s-title, so a text-based check here would pass whether
    // or not the gate reached the media. (Mutation-tested: exempting type "logo" from
    // clearGateOk fails exactly this line.)
    layersObj = { slide: false, media: false, props: false, messages: false, announcements: false, audio: false, video_input: false };
    slideText = ''; slideActive = false; presActive = false; await sleep(700);
    const img2 = [...D.querySelectorAll('#pg-scaler .lt-media img')].find(i => /church-logo/.test(i.getAttribute('src') || ''));
    ok('Clear All takes an image-only logo off air too', !img2 || !painted(img2, W, D));
    // and back on the next slide, media and all
    slideText = 'John 1:1\nIn the beginning was the Word.'; slideActive = true; presActive = true;
    layersObj = { slide: true, media: true }; await sleep(700);
    const img3 = [...D.querySelectorAll('#pg-scaler .lt-media img')].find(i => /church-logo/.test(i.getAttribute('src') || ''));
    ok('...and the image returns on the next live slide', !!img3 && painted(img3, W, D));
  }

  /* ---- deleting it retires its button (the row itself stays for the other layers) ---- */
  {
    const r = rowByType('logo');
    click(r.querySelector('.ic.danger') || [...r.querySelectorAll('.ic')].pop());
    await sleep(150);
    click(D.getElementById('btnTrans')); await sleep(350);
    ok('deleting the logo removes its button', !logoBtns().some(b => /Logo/i.test(b.textContent)));
    ok('...while the Layers row stays for the other layers', logoRowShown() && logoBtns().length >= 2);
  }

  ok('none of it raised a console error', errors.length === 0);
  console.log('\nLOGO-LAYER RESULT  pass=' + pass + '  fail=' + fail +
              '  ERRORS=' + (errors.length ? JSON.stringify(errors.slice(0, 4)) : 'NONE'));
  try { W.close(); } catch (e) {}
  process.exit(fail || errors.length ? 1 : 0);
})().catch(e => {
  console.log('**FAIL**  THREW: ' + e.message);
  console.log('\nLOGO-LAYER RESULT  pass=' + pass + '  fail=' + (fail + 1) + '  ERRORS=THREW');
  process.exit(1);
});
