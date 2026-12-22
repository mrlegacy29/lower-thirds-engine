// The live scripture: F1 / F2 pressed in ProPresenter take the plate down however ProPresenter
// reports it, and the previous-scriptures list shows the Bible version of each verse.
// Brandon's rig: a full-screen frame that stays up through clears dresses the scripture, the
// scripture is bound to the "Bot Lower Thirds" group, and the deck's first slide is a blank one
// outside the group. Clicking the blank slide took the plate down; F1 and F2 didn't.
//   - a layer reading shaped as objects ({slide:{active:false}}) or strings ("false") was read
//     as ON forever (slideLayerActive's !!layers.slide);
//   - three odd layer readings in a row (ProPresenter starting up) switched the layer check off
//     for the whole session ("text mode"), where ProPresenter keeping the slide's words after
//     F2 means nothing ever clears. Text mode now asks again every few seconds;
//   - in text mode, a presentation that was live and now isn't counts as a clear.
//   - with no slide up, ProPresenter can answer /v1/status/slide with an EMPTY body (or null).
//     Parsed as JSON that is an error, so after F2 every poll "failed": "no response", the last
//     slide held, the verse on air until the next one. A complete, empty answer is "no slide";
//     one cut off part-way still holds what is on air.
// The console's Program and the OBS output page both run the same poller; both are checked.
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
const { painted } = require('./_onair');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (n, c) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n); c ? pass++ : fail++; };
const errors = [];

// ---- the fake ProPresenter
const deck = { id: { uuid: 'bible' }, groups: [{ name: '', slides: [{ label: '' }] }, { name: 'Bot Lower Thirds', slides: [{ label: '' }, { label: '' }, { label: '' }] }] };
const S = { text: '', idx: 0, slide: true, pres: true, shape: 'bool', empty: null };
const VERSE = 'John 3:1 (KJ21)\r1There was a man of the Pharisees named Nicodemus, a ruler of the Jews.';
function layersBody() {
  const L = { video_input: false, media: false, slide: S.slide, announcements: false, props: false, messages: false, audio: false };
  if (S.shape === 'odd') return {};
  if (S.shape === 'obj') { const o = {}; for (const k in L) o[k] = { active: L[k] }; return o; }
  if (S.shape === 'str') { const o = {}; for (const k in L) o[k] = String(L[k]); return o; }
  return L;
}
function pp(p) {
  if (p === '/v1/status/slide') return { current: { text: S.text }, next: { text: '' } };
  if (p === '/v1/status/layers') return layersBody();
  if (p === '/v1/presentation/active') return { presentation: S.pres ? deck : null };
  if (p === '/v1/presentation/slide_index') return { presentation_index: S.pres ? { index: S.idx, presentation_id: { uuid: 'bible' } } : null };
  return undefined;
}
function boot(opts) {
  const dom = new JSDOM(html, { url: opts.url || 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      for (const k in (opts.seed || {})) w.localStorage.setItem(k, opts.seed[k]);
      w.LT_PP_HOME = null; w.LT_SIGNIN = false; w.LT_LAYERS_RETRY_MS = 600;
      w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0);
      w.confirm = () => true; w.alert = () => {}; w.open = () => null;
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.Element.prototype.scrollIntoView = function () {};
      const J = (o, st) => Promise.resolve({ ok: (st || 200) < 300, status: st || 200, headers: { get: () => null }, json: () => Promise.resolve(o), text: () => Promise.resolve(JSON.stringify(o)) });
      w.fetch = (u) => { const s = String(u); const m = /\/pp\?target=([^&]+)/.exec(s);
        if (m) { const t = decodeURIComponent(m[1]), q = /^https?:\/\/[^/]+(\/.*)$/.exec(t); if (S.empty !== null && q && q[1] === '/v1/status/slide') return Promise.resolve(new Response(S.empty === 204 ? null : S.empty, { status: S.empty === 204 ? 204 : 200 }));
          const r = pp(q ? q[1] : t); return r === undefined ? J({ error: 'nf' }, 404) : J(r); }
        return J({}); };
      w.console.error = (...a) => errors.push(a.join(' ')); w.onerror = (m) => errors.push(String(m));
    } });
  return { W: dom.window, D: dom.window.document };
}

(async () => {
  // ---- unit: every shape of a layer reading
  const u = boot({}); await sleep(150);
  const sla = u.W.slideLayerActive, lo = u.W.layerOn, alc = u.W.allLayersClear;
  ok('booleans: slide true / false', sla({ slide: true }) === true && sla({ slide: false }) === false);
  ok('objects: {slide:{active:false}} reads OFF (was ON forever)', sla({ slide: { active: false } }) === false && sla({ slide: { active: true } }) === true);
  ok('objects: {status:"off"} / {state:false} read OFF', sla({ slide: { status: 'off' } }) === false && sla({ slide: { state: false } }) === false);
  ok('strings: "false" reads OFF, "true" ON (a string "false" was ON)', sla({ slide: 'false' }) === false && sla({ slide: 'true' }) === true);
  ok('numbers: 0 OFF, 1 ON', sla({ slide: 0 }) === false && sla({ slide: 1 }) === true);
  ok('arrays and a data envelope', sla([{ name: 'Slide', active: false }]) === false && sla({ data: { slide: true } }) === true);
  ok('an unreadable reading is "can\'t tell", not ON', sla({}) === null && sla({ slide: { foo: 1 } }) === null && lo('maybe') === null);
  ok('Clear All from object-shaped layers', alc({ slide: { active: false }, media: { active: false }, audio: { active: true } }) === true
    && alc({ slide: { active: false }, media: { active: true } }) === false);

  // ---- the rig (layers made by the page's own createElement; this window stays open, idle)
  const C = (t) => JSON.parse(JSON.stringify(u.W.createElement(t)));
  const sc = C('scripture'); sc.id = 'sc1'; sc.name = 'Scripture'; sc.ppMatch = 'G:Bot Lower Thirds';
  const hist = C('history'); hist.id = 'h1';
  const frame = C('media'); frame.id = 'fr1'; frame.name = 'Ornaments frame'; frame.layout = { x: 0, y: 0, w: 1920, h: 1080 }; frame.clearImmune = true;
  const look = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'looks/christmas/frame-ornaments.json'), 'utf8')).config.elements.find(e => e.type === 'scripture');
  frame.attach = [{ to: 'sc1', look: { layout: look.layout, box: look.box, style: look.style, ttype: 'scripture' } }];
  const cfg = { conn: { host: '127.0.0.1', port: 1025, pollMs: 40 }, elements: [frame, hist, sc] };
  const seed = { 'pplt.preview.v2': JSON.stringify(cfg), 'pplt.program.v2': JSON.stringify(cfg) };
  const con = boot({ seed }), out = boot({ seed, url: 'http://localhost:7777/output' });
  const plate = (X, sel) => { const e = [...X.D.querySelectorAll(sel + ' .lt-el')].find(n => n.querySelector('.r-body')); return !!e && painted(e, X.W, X.D) && /Nicodemus/.test(e.textContent); };
  const up = () => plate(con, '#pg-scaler') && plate(out, '#out-scaler');
  const down = () => !plate(con, '#pg-scaler') && !plate(out, '#out-scaler');
  const until = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (fn()) return true; await sleep(25); } return fn(); };
  await sleep(500);

  const live = async () => { S.text = VERSE; S.idx = 1; S.slide = true; S.pres = true; return until(up, 1500); };
  const F2 = () => { S.slide = false; };                 // ProPresenter keeps the slide's words
  const F1 = () => { S.slide = false; S.pres = false; };

  S.shape = 'bool';
  ok('a verse in the group goes up on Program and on the OBS output', await live());
  F2(); ok('F2 (slide layer off, words kept) takes the plate down on both', await until(down, 1500));
  ok('the verse again: back up', await live());
  F1(); ok('F1 takes it down on both', await until(down, 1500));

  S.shape = 'obj';
  ok('object-shaped layers: a verse goes up', await live());
  F2(); ok('object-shaped layers: F2 takes it down (it stayed up)', await until(down, 1500));
  S.shape = 'str';
  ok('string layers: a verse goes up', await live());
  F2(); ok('string layers: F2 takes it down', await until(down, 1500));

  // ---- text mode is never for good
  S.shape = 'bool'; await live();
  S.shape = 'odd'; await sleep(600);                    // ProPresenter starting up: {} for a while
  const compStatus = () => { try { return con.W.ltCompStatus(); } catch (e) { return {}; } };
  ok('odd readings put both pages in text mode, the verse stays up', up() && /text mode/.test(JSON.stringify(compStatus())));
  S.shape = 'bool';
  ok('the next reading it understands puts the layer check back (console + output)', await until(() => { F2(); return down(); }, 4000));
  ok('...and F2 works again from then on', (await live()) && (F2(), await until(down, 1500)));

  // ---- text mode with a presentation that goes away
  S.shape = 'odd'; await live(); await sleep(400);
  F1(); ok('text mode: F1 (the presentation goes away, words kept) takes it down', await until(down, 1500));
  S.pres = true; ok('text mode: the verse again comes back', await until(up, 1500));
  // a rig that puts slides up with no presentation (the Bible panel): new words, no presentation
  S.pres = false; S.text = 'John 3:2 (KJ21)\r2The same came to Jesus by night, Nicodemus answered.';
  await sleep(500);
  const anyPlate = (X, sel) => { const e = [...X.D.querySelectorAll(sel + ' .lt-el')].find(n => n.querySelector('.r-body')); return !!e && painted(e, X.W, X.D) && /by night/.test(e.textContent); };
  ok('text mode: new words with no presentation are NOT read as a clear (sc unbound shows them)', (() => {
    // the group binding hides it with no deck, so check the reading itself: the console says the slide is live
    const t = (con.D.getElementById('opSlideTxt') || {}).textContent || ''; return /John 3:2/.test(t);
  })());

  // ---- the list shows each verse's Bible version (it can change verse to verse)
  const chips = (X, sel) => { const e = [...X.D.querySelectorAll(sel + ' .lt-el')].find(n => n.querySelector('.h-items')); return e ? [...e.querySelectorAll('.h-chip .tx')].map(t => t.textContent.replace(/\s+/g, ' ').trim()) : []; };
  S.shape = 'bool'; S.pres = true; S.idx = 1; S.slide = true;
  S.text = 'John 3:3 (KJ21)\r3Jesus answered and said unto him, Nicodemus, verily.'; await sleep(500);
  S.text = 'John 3:16 (NIV)\r16For God so loved the world that he gave his one and only Son.'; await sleep(500);
  const pgc = chips(con, '#pg-scaler'), otc = chips(out, '#out-scaler');
  ok('Program list: each verse with its version (John 3:16 NIV, John 3:3 KJ21)', pgc.includes('John 3:16 NIV') && pgc.includes('John 3:3 KJ21'));
  ok('OBS output list: the same', otc.includes('John 3:16 NIV') && otc.includes('John 3:3 KJ21'));
  const tag = (() => { const e = [...out.D.querySelectorAll('#out-scaler .h-chip .h-tr')]; return e.length ? e[0] : null; })();
  ok('the version is its own smaller tag beside the reference', !!tag && /NIV|KJ21/.test(tag.textContent));
  const saved = JSON.parse(out.W.localStorage.getItem('pplt.output.history.v1') || '{}');
  ok('the output keeps the versions across a reload of the OBS page', JSON.stringify(saved.list || []).includes('"t":"NIV"'));
  // the same reference read again in another version is a new entry
  S.text = 'John 3:16 (KJV)\r16For God so loved the world, that he gave his only begotten Son.'; await sleep(500);
  ok('the same verse in another version is listed again', chips(con, '#pg-scaler').includes('John 3:16 KJV'));

  // ---- "nothing" is an answer: no slide up, and ProPresenter replies with an empty body
  {
    const why = () => con.W.ltCompStatus(), up = async (t) => { S.empty = null; S.slide = true; S.pres = true; S.idx = 1; S.text = t; await sleep(500); };
    const shows = (X, sel, re) => { const e = [...X.D.querySelectorAll(sel + ' .lt-el')].find(n => n.querySelector('.r-body')); return !!e && painted(e, X.W, X.D) && re.test(e.textContent); };
    for (const [name, body] of [['an empty body', ''], ['null', 'null'], ['204 No Content', 204]]) {
      await up('John 3:5 (KJ21)\r5Jesus answered, Verily, verily.');
      const was = shows(out, '#out-scaler', /Verily/);
      S.empty = body; S.slide = false; await sleep(700);       // F2, or its Clear button, in ProPresenter
      ok('cleared in ProPresenter, which then answers ' + name + ': the verse comes down on Program and in OBS', was && !shows(con, '#pg-scaler', /Verily/) && !shows(out, '#out-scaler', /Verily/));
      ok('...ProPresenter still reads as connected, and the list stays', /connected/.test(why().pp) && why().why === '' && chips(out, '#out-scaler').length > 0);
    }
    // Setup's "Layers on": names, never ProPresenter's raw answer (it was one long word that
    // pushed the whole panel sideways). The answer itself is in the row's tooltip.
    {
      const row = () => { const b = con.D.getElementById('stLayRaw'); return b ? b.textContent : null; };
      const tab = [...con.D.querySelectorAll('.stab')].find(t => /Setup/.test(t.textContent)); if (tab) tab.click(); await sleep(150);
      const off = row(); await up('John 3:5 (KJ21)\r5Jesus answered, Verily, verily.');
      const tip = con.D.getElementById('stLayRaw').parentNode; const say = tip.title + ' ' + JSON.stringify(Object.assign({}, tip.dataset));
      ok('Setup names the layers that are on: None after a clear, Slide with a verse up', off === 'None' && row() === 'Slide');
      ok('...the full answer is in its tooltip, spaced so it wraps', /slide: true, announcements: false/.test(say) && !/[{}]"?video/.test(say));
    }
    // contradicted by the slide layer (still ON): one odd answer never takes a verse down, a lasting one does
    await up('John 3:6 (KJ21)\r6That which is born of the flesh is flesh.');
    S.empty = ''; await sleep(45); const held = shows(out, '#out-scaler', /born of the flesh/); S.empty = null; await sleep(400);
    ok('one empty answer with the slide layer still on: the verse stays', held && shows(out, '#out-scaler', /born of the flesh/));
    S.empty = ''; await sleep(1300);
    ok('...answer after answer: there is no slide, and it comes down', !shows(out, '#out-scaler', /born of the flesh/));
    // an answer cut off part-way is not "nothing"
    await up('John 3:7 (KJ21)\r7Marvel not that I said unto thee.');
    S.empty = '{"current":{"text":"John 3:7'; await sleep(900);
    ok('an answer cut off part-way: the verse stays, and the cause is named', shows(out, '#out-scaler', /Marvel not/) && /Unreadable answer/.test(why().why) && !/John/.test(why().why));
    await up('John 3:8 (KJ21)\r8The wind bloweth where it listeth.');
    ok('the next slide goes up as usual', shows(out, '#out-scaler', /wind bloweth/) && /connected/.test(why().pp));
  }

  ok('no script errors', errors.filter(e => !/Not implemented|ResizeObserver/.test(e)).length === 0);
  if (errors.length) console.log(errors.slice(0, 5).join('\n'));
  con.W.close(); out.W.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
