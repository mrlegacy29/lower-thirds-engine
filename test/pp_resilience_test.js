// On-air resilience of the ProPresenter poller + scripture parser.
// Locks in: B3 (a transient poll failure must HOLD the verse, not blank it),
// H1 (a transient /layers failure must NOT permanently disable F1 detection),
// and H2 (the parser must not eat the first verse word of a one-line slide).
const { JSDOM } = require('jsdom');
const { settings, done: setDone } = require('./_settings');
const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'lt.html'), 'utf8');
const errors = [];
let slideText = '', slideActive = true, layersObj = null, slideFail = false, layersFail = false;
const dom = new JSDOM(html, {
  url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
  beforeParse(w) {
    w.ResizeObserver = class { observe() {} };
    w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
    w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.prompt = () => 'P'; w.alert = () => {};
    w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
    w.fetch = (u) => {
      const url = String(u);
      if (/layers/.test(url)) { if (layersFail) return Promise.reject(new Error('layers blip')); return Promise.resolve({ ok: true, json: () => Promise.resolve(layersObj || { slide: slideActive, media: true }) }); }
      if (/slide/.test(url)) { if (slideFail) return Promise.reject(new Error('slide blip')); return Promise.resolve({ ok: true, json: () => Promise.resolve({ current: { text: slideText } }) }); }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    };
    w.console.error = (...a) => errors.push(a.join(' ')); w.onerror = (m) => errors.push(String(m));
  }
});
const W = dom.window, D = W.document;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const click = (n) => { if (!n) throw new Error('not found'); n.dispatchEvent(new W.MouseEvent('click', { bubbles: true })); };
const pgWrap = () => [...D.querySelectorAll('#pg-scaler .lt-el')].find(x => x.querySelector('.r-body'));
const scriptureRef = () => { const w = pgWrap(); return w ? w.querySelector('.r-ref').textContent : ''; };
const scriptureBody = () => { const w = pgWrap(); const b = w && w.querySelector('.r-body'); return b ? b.textContent : ''; };
const scriptureHidden = () => { const w = pgWrap(); const b = w && w.querySelector('.r-body'); return !b || b.style.opacity === '0' || b.style.display === 'none'; };
const pgEl = (sel) => [...D.querySelectorAll('#pg-scaler .lt-el')].find(x => x.querySelector(sel));
// PAINTED chips only, same correction clear_rule_test already carries (see test/_onair.js).
// A ProPresenter clear now hides the whole list ELEMENT (clearGateOk), and hide()
// deliberately keeps the last content in the DOM for the out-animation — raw textContent
// reports a cleared list as still populated.
const { painted } = require('./_onair');
const pgList = () => { const e = pgEl('.h-items'); return e ? [...e.querySelectorAll('.h-items .h-chip .tx')].filter(t => painted(t, W, D)).map(t => t.textContent) : []; };
let pass = 0, fail = 0; const ok = (n, c) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n); c ? pass++ : fail++; };

(async () => {
  await sleep(300);

  // ---- H2: parser unit checks (parseScripture is a top-level fn => global) ----
  if (typeof W.parseScripture === 'function') {
    const ps = W.parseScripture;
    const a = ps('John 3:16 For God so loved the world.');
    ok('H2: one-line ref parses cleanly', !!a && a.ref === 'John 3:16');
    ok('H2: body keeps its first word "For"', !!a && /^For God so loved/.test(a.body));
    ok('H2: no bogus translation tag', !!a && a.translation === '');
    const b = ps('Romans 8:28 And we know that in all things');
    ok('H2: "And" not eaten as a translation', !!b && /^And we know/.test(b.body) && b.translation === '');
    const c = ps('John 3:16 NIV For God so loved');
    ok('H2: real UPPERCASE translation still parsed', !!c && c.translation === 'NIV' && /^For God so loved/.test(c.body));
    const d = ps('John 3:16\nFor God so loved the world.');
    ok('H2: multi-line verse still parses', !!d && d.ref === 'John 3:16' && /^For God so loved/.test(d.body));
  } else {
    console.log('NOTE  parseScripture not global — covered via live-render checks below instead');
  }

  // ---- connect the live poller ----
  settings(W, 'pp'); const ip = D.querySelector('input[placeholder="192.168.1.100"]'); ip.value = '127.0.0.1'; ip.dispatchEvent(new W.Event('input', { bubbles: true }));
  click([...D.querySelectorAll('.secbody button')].find(b => /Connect/.test(b.textContent))); setDone(W);

  // one-line slide through the LIVE path: ref clean, first word retained on air
  slideText = 'John 3:16 For God so loved the world.'; slideActive = true; layersObj = { slide: true, media: true }; await sleep(400);
  ok('H2 (live): reference renders clean (no eaten word)', /John 3:16/.test(scriptureRef()) && !/For/.test(scriptureRef()));
  ok('H2 (live): verse body keeps "For God"', /^For God so loved/.test(scriptureBody()));

  slideText = 'Psalm 23:1\nThe Lord is my shepherd.'; await sleep(400);
  ok('verse is live on program', /Psalm 23:1/.test(scriptureRef()) && !scriptureHidden());

  // ---- B3: transient slide-poll failures must HOLD the verse, not blank it ----
  slideFail = true; await sleep(500);
  ok('B3: verse HELD during poll failures (not blanked)', /Psalm 23:1/.test(scriptureRef()) && !scriptureHidden());
  slideFail = false; await sleep(400);
  ok('B3: verse still live after polling recovers', /Psalm 23:1/.test(scriptureRef()) && !scriptureHidden());

  // ---- H1: a transient /layers failure must NOT permanently disable F1 ----
  layersFail = true; await sleep(500); layersFail = false; await sleep(300);
  slideText = 'Isaiah 40:31\nThey shall mount up.'; slideActive = true; layersObj = { slide: true, media: true }; await sleep(400);
  ok('H1 setup: ref list populated', pgList().length > 0);
  slideText = ''; slideActive = false; layersObj = { slide: false, media: false }; await sleep(700);
  ok('H1: F1 Clear-All still wipes the list after a layers blip', pgList().length === 0);

    /* ---- flattenGroups: the join between a live slide index and its group/label ----
     ProPresenter nests slides inside named groups, but /v1/presentation/slide_index is a
     FLAT index across the whole deck, and slides expose no uuid — so the index is the only
     join. Shape verified against PP 21.2 with Brandon's real labelled deck. */
  {
    const F = W.flattenGroups;
    ok('flattenGroups is reachable', typeof F === 'function');
    const pres = { groups: [
      { name: 'Verse', slides: [ { label: 'Bot Lower 3rds' }, { label: 'Left Lower 3rds' } ] },
      { name: 'Chorus', slides: [ { label: 'Right Lower 3rds' }, { label: '' }, { label: 'Top Lower 3rds' } ] }
    ]};
    const flat = F(pres);
    ok('flattenGroups: flattens every slide across groups', flat.length === 5);
    ok('flattenGroups: index 0 resolves to the first group',
       flat[0].group === 'Verse' && flat[0].label === 'Bot Lower 3rds');
    ok('flattenGroups: an index INSIDE the second group resolves correctly',
       flat[2].group === 'Chorus' && flat[2].label === 'Right Lower 3rds');
    ok('flattenGroups: the last slide resolves',
       flat[4].group === 'Chorus' && flat[4].label === 'Top Lower 3rds');
    ok('flattenGroups: an unlabelled slide yields an empty label, not undefined', flat[3].label === '');
    ok('flattenGroups: a deck with no groups is empty, not a throw', F({}).length === 0);
    ok('flattenGroups: null is survivable', F(null).length === 0);
    ok('flattenGroups: junk slides do not throw',
       F({ groups: [ { name: 'X', slides: [ null, {} ] } ] }).length === 2);

    /* ---- deckLib: what fills the per-element binding dropdown ----
       Measured on PP 21.2: there is NO endpoint exposing the Slide-Labels library
       (/v1/labels, /v1/slide_labels, /v1/status/labels all 404), so the live deck IS the
       source and this is how the operator avoids retyping labels into the app. */
    const L = W.deckLib;
    ok('deckLib is reachable', typeof L === 'function');
    const lib = L(flat);
    ok('deckLib: every distinct label, in deck order',
       lib.labels.join('|') === 'Bot Lower 3rds|Left Lower 3rds|Right Lower 3rds|Top Lower 3rds');
    ok('deckLib: unlabelled slides contribute nothing', lib.labels.indexOf('') < 0);
    ok('deckLib: group names come through de-duplicated',
       lib.groups.join('|') === 'Verse|Chorus');
    ok('deckLib: a repeated label appears once',
       L([{group:'A',label:'Top'},{group:'A',label:'Top'}]).labels.length === 1);
    ok('deckLib: junk in, empty out (no throw)',
       L(null).labels.length === 0 && L(undefined).groups.length === 0);

    /* ---- ppMatches: the gate itself ---- */
    const M = W.ppMatches;
    ok('ppMatches is reachable', typeof M === 'function');
    ok('ppMatches: an unbound element matches every slide',
       M('', {label:'Top Lower 3rds', group:'John 1'}) === true && M(null, {}) === true);
    ok('ppMatches: L: matches the slide LABEL',
       M('L:Top Lower 3rds', {label:'Top Lower 3rds', group:'X'}) === true);
    ok('ppMatches: L: rejects a different label',
       M('L:Top Lower 3rds', {label:'Bot Lower 3rds', group:'X'}) === false);
    ok('ppMatches: L: does NOT read the group',
       M('L:John 1', {label:'', group:'John 1'}) === false);
    ok('ppMatches: G: matches the GROUP',
       M('G:John 1:1-3', {label:'Top', group:'John 1:1-3'}) === true);
    ok('ppMatches: G: does NOT read the label',
       M('G:Top', {label:'Top', group:'John 1'}) === false);
    // A label retyped in ProPresenter rarely comes back byte-identical.
    ok('ppMatches: case and surrounding whitespace are forgiven',
       M('L: top LOWER 3rds ', {label:'Top Lower 3rds'}) === true);
    ok('ppMatches: a cleared slide (no meta) fails a binding',
       M('L:Top Lower 3rds', {label:'', group:''}) === false && M('L:Top', null) === false);
    // Forward-compatibility: a look saved by a newer build must not lose elements here.
    ok('ppMatches: an unknown prefix is treated as unbound, not as "never"',
       M('Z:whatever', {label:'x'}) === true);
  }

  // ---- a click between two questions: the slide's number is new, its words are still the last slide's ----
  if (typeof W.createPP === 'function') {
    const was = W.fetch, deck = { presentation: { id: { uuid: 'deck-1', name: 'Service' }, presentation_path: '/x/Libraries/Service.pro', groups: [{ name: 'Verses', slides: [{ label: 'Verse' }] }, { name: 'Images/Videos', slides: [{ label: '01_Film' }, { label: '02_Film' }] }] } };
    const words = ['John 3:16 For God so loved the world', '', '']; let at = 0, jump = -1, seen = [];
    W.fetch = (u) => { const t = decodeURIComponent(String(u)); let j = {};
      if (/status\/layers/.test(t)) j = { slide: true, media: true }; else if (/status\/slide/.test(t)) { j = { current: { text: words[at] } }; if (jump >= 0) { at = jump; jump = -1; } }   // the click comes right after the words were read
      else if (/presentation\/active/.test(t)) j = deck; else if (/slide_index/.test(t)) j = { presentation_index: { index: at, presentation_id: { uuid: 'deck-1' } } };
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(j), text: () => Promise.resolve(JSON.stringify(j)) }); };
    const p = W.createPP({ onUpdate: (text, active, all, s) => seen.push({ text, i: s && s.pic ? s.pic.i : -1, words: s && s.pic ? s.pic.text : '' }) }); p.connect('127.0.0.1', 50001, 30); await sleep(250);
    ok('Mixed reading: the verse is up first', seen.length > 0 && seen[seen.length - 1].i === 0 && /John 3:16/.test(seen[seen.length - 1].text));
    seen = []; jump = 1; await sleep(400); ok('Mixed reading: a film slide never gets the words of the verse before it', seen.length > 0 && !seen.some(x => x.i === 1 && x.words)); ok('Mixed reading: ...and it arrives a moment later, as a film slide', seen.length > 0 && seen[seen.length - 1].i === 1 && seen[seen.length - 1].words === '');
    seen = []; at = 0; await sleep(250); words[1] = words[0]; seen = []; at = 1; await sleep(300); ok('Mixed reading: a slide that really has the same words still comes', seen.length > 0 && seen[seen.length - 1].i === 1 && /John 3:16/.test(seen[seen.length - 1].words)); p.stop(); W.fetch = was;
  } else ok('createPP can be reached', false);

  console.log('PP-RESILIENCE RESULT  pass=' + pass + '  fail=' + fail + '  ERRORS=' + (errors.length ? JSON.stringify(errors.slice(0, 6)) : 'NONE'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL** THREW: ' + e.message); console.log('PP-RESILIENCE RESULT  pass=' + pass + '  fail=' + (fail + 1) + '  ERRORS=THREW'); process.exit(1); });
