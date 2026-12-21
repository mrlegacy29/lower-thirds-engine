// Text and scripture styling, text position, and Undo for the whole session.
//
//  - TEXT EFFECTS on every text style: outline, drop shadow, glow, opacity, word spacing,
//    letter case (UPPERCASE, lowercase, Title Case, Small caps), space above; Clear effects.
//    A look made before them renders exactly as it did (no inline effect styles at all).
//  - SCRIPTURE OPTIONS: where the reference goes (above, below, at the end of the verse,
//    hidden), quotation marks, the translation tag's look, verse numbers (as sent, styled
//    raised / in line / lowered / in the margin, hidden, each verse on its own line, the
//    first one added) with their own full text style, and red letter (the words of Jesus,
//    from the RED_LETTER index built out of the World English Bible's \wj markers).
//  - The verse-number and red-letter readers on their own (refVerses, verseMarks,
//    quoteRuns, redFor, scriptureMarks): whole verses, quoted parts in any translation, the
//    KJV's "said unto them," and every case where they must leave the words white.
//  - MOVE TEXT: a box's words move inside the graphic without touching its padding.
//  - UNDO keeps every step of the session (no count), and a picture embedded in a look is
//    kept once, not once per step.
//  - Everything stays on Preview until Take.
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8');

let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + extra)); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const errors = [];

/* ============================== the readers, on their own ============================== */
const a = html.indexOf('/* ============================================================= SCRIPTURE PARSER');
const b = html.indexOf('/* ============================================================= PERSISTENCE');
const M = { exports: {} };
new Function('module', html.slice(a, b) + ';module.exports={parseScripture,refVerses,verseMarks,quoteRuns,redFor,redEntry,scriptureMarks,RED_LETTER};')(M);
const S = M.exports;
// the words with [red] marked, and the verse each part was read as
const marked = (body, ref, opt) => {
  const r = S.scriptureMarks(body, ref, opt || { red: true }); let o = '';
  for (let i = 0; i < r.text.length; i++) o += (r.red[i] && !r.red[i - 1] ? '[' : '') + r.text[i] + (r.red[i] && !r.red[i + 1] ? ']' : '');
  return o;
};
{
  ok('refVerses: one verse', JSON.stringify(S.refVerses('John 3:16')) === JSON.stringify({ book: 'John', list: [{ c: 3, v: 16 }], open: false }));
  ok('refVerses: a range and a list after a comma', S.refVerses('Matthew 5:3-4, 6').list.map(x => x.v).join() === '3,4,6');
  ok('refVerses: a list naming another chapter', S.refVerses('Romans 8:28, 12:2').list.map(x => x.c + ':' + x.v).join() === '8:28,12:2');
  ok('refVerses: across chapters is open', S.refVerses('John 3:16-4:2').open === true);
  ok('refVerses: not a reference', S.refVerses('Welcome') === null && S.refVerses('') === null);

  const vm = S.verseMarks('16 For God so loved the world. 17 For God sent not his Son', S.refVerses('John 3:16-17'));
  ok('verseMarks finds the verse numbers of the range', vm.map(m => m.n).join() === '16,17' && vm[0].i === 0 && vm[0].len === 3);
  ok('...and leaves other numbers alone (5,000 men, 12 tribes)', S.verseMarks('28 And we know, 5,000 men and 12 tribes', S.refVerses('Romans 8:28')).map(m => m.n).join() === '28');
  ok('...and numbers in the range that go backwards', S.verseMarks('16 For God 18 and 17 more', S.refVerses('John 3:16-18')).map(m => m.n).join() === '16,18');
  ok('...superscript digits always count', S.verseMarks('\u00b9\u2076For God \u00b9\u2077For God', S.refVerses('John 3:16-17')).map(m => m.n).join() === '16,17');
  ok('...glued to the word (16For) too', S.verseMarks('16For God so loved', S.refVerses('John 3:16')).length === 1);
  ok('...with no reference, only a number that starts the verse', S.verseMarks('3 For God and 4 more', null).map(m => m.n).join() === '3');

  ok('quoteRuns: curly quotes', JSON.stringify(S.quoteRuns('He said, \u201cGo.\u201d Then \u201cStay.\u201d')) === JSON.stringify([[9, 14], [20, 27]]));
  ok('quoteRuns: a verse that starts inside a quote', S.quoteRuns('go home.\u201d He left.')[0][0] === 0);
  ok('quoteRuns: straight quotes', S.quoteRuns('He said, "Go." Then "Stay."').length === 2);

  ok('RED_LETTER covers the Gospels, Acts, Revelation and the epistles that quote Him',
     ['Matthew', 'Mark', 'Luke', 'John', 'Acts', 'Revelation', '1 Corinthians'].every(k => S.RED_LETTER[k]) && !S.RED_LETTER.Genesis);
  ok('...John 3:16 and the Beatitudes are whole verses', S.redEntry('John', 3, 16).k === 'w' && S.redEntry('Matthew', 5, 3).k === 'w' && S.redEntry('Mt', 5, 9).k === 'w');
  ok('...Mark 8:29 is mixed: His question red, Peter\'s answer not', S.redEntry('Mark', 8, 29).k === 'm' && S.redEntry('Mark', 8, 29).q === '10');
  ok('...a verse nobody speaks in has no entry', S.redEntry('John', 1, 1) === null && S.redEntry('Psalm', 23, 1) === null);

  ok('red: a whole verse', marked('For God so loved the world, that he gave his only begotten Son.', 'John 3:16') === '[For God so loved the world, that he gave his only begotten Son.]');
  ok('red: a modern translation\'s quotation marks', marked('Jesus replied, \u201cVery truly I tell you, no one can see the kingdom.\u201d', 'John 3:3') ===
     'Jesus replied, [\u201cVery truly I tell you, no one can see the kingdom.\u201d]');
  ok('red: the KJV, after "said unto him,"', marked('Jesus answered and said unto him, Verily, verily, I say unto thee.', 'John 3:3') ===
     'Jesus answered and said unto him, [Verily, verily, I say unto thee.]');
  ok('red: only His run when someone else speaks too', marked('He said to them, \u201cBut who do you say that I am?\u201d Peter answered, \u201cYou are the Christ.\u201d', 'Mark 8:29') ===
     'He said to them, [\u201cBut who do you say that I am?\u201d] Peter answered, \u201cYou are the Christ.\u201d');
  ok('red: nothing when the KJV can\'t tell His words from Peter\'s', !/\[/.test(marked('And he saith unto them, But whom say ye that I am? And Peter answereth, Thou art the Christ.', 'Mark 8:29')));
  ok('red: nothing for a verse He doesn\'t speak', !/\[/.test(marked('The Lord is my shepherd; I shall not want.', 'Psalm 23:1')));
  ok('red: verse by verse, by the verse numbers', marked('16 For God so loved the world. 17 For God sent not his Son.', 'John 3:16-17') ===
     '16 [For God so loved the world.] 17 [For God sent not his Son.]');
  ok('red: several verses with no numbers, all His: all red', marked('Blessed are the poor in spirit. Blessed are they that mourn.', 'Matthew 5:3-4') ===
     '[Blessed are the poor in spirit. Blessed are they that mourn.]');
  ok('red: several verses with no numbers, not all His: nothing', !/\[/.test(marked('In the beginning was the Word. The same was in the beginning with God.', 'John 1:1-2')) &&
     !/\[/.test(marked('Jesus said, \u201cFill the jars.\u201d So they filled them. He said, \u201cNow draw some out.\u201d', 'John 2:6-8')));
  ok('red: {braces} by hand, braces taken out', marked('The {words in braces} are red', '') === 'The [words in braces] are red');
  ok('red: off, nothing is red (braces still taken out)', marked('The {words} here', 'John 3:16', { red: false }) === 'The words here');
  const sm = S.scriptureMarks('16 For God so loved. 17 For God sent', 'John 3:16-17', {});
  ok('scriptureMarks cuts the words into verses', sm.segs.length === 2 && sm.segs[0].v === 16 && sm.segs[1].v === 17 && sm.text.slice(sm.segs[1].start, sm.segs[1].end) === 'For God sent');
  ok('...across chapters a smaller number starts the next chapter', S.scriptureMarks('36 He that believeth. 1 When therefore the Lord', 'John 3:36-4:1', {}).segs.map(s => s.c + ':' + s.v).join() === '3:36,4:1');

  const usfm = process.env.LT_WEB_USFM;
  if (usfm && fs.existsSync(usfm)) {
    const r = require('child_process').spawnSync(process.execPath, [path.join(ROOT, 'tools/build-red-letter.js'), usfm, '--check'], { encoding: 'utf8' });
    ok('RED_LETTER matches the World English Bible (tools/build-red-letter.js --check)', r.status === 0, r.stderr || r.stdout);
  }
}

/* ============================== the console ============================== */
function boot() {
  const dom = new JSDOM(html, {
    url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null;
      w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0);
      w.confirm = () => true; w.alert = (m) => errors.push('alert: ' + m); w.open = () => null;
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.Element.prototype.scrollIntoView = function () {};
      const mon = (el) => el.id === 'pvMon' || el.id === 'pgMon';
      Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return mon(this) ? 960 : 0; } });
      Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', { configurable: true, get() { return mon(this) ? 540 : 0; } });
      const J = (o, st) => Promise.resolve({ ok: (st || 200) < 300, status: st || 200, headers: { get: () => null },
        json: () => Promise.resolve(o), text: () => Promise.resolve(JSON.stringify(o)) });
      w.fetch = (u) => /\/pp\?/.test(String(u)) ? Promise.reject(new Error('offline')) : J({});
      w.console.error = (...x) => errors.push(x.join(' ')); w.onerror = (m) => errors.push(String(m));
    }
  });
  return { W: dom.window, D: dom.window.document };
}
const click = (W, n) => n && n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true }));
const lsRaw = (W, k) => W.localStorage.getItem(k);
const pv = (W) => JSON.parse(lsRaw(W, 'pplt.preview.v2'));
async function until(fn, ms) { const t = Date.now(); while (Date.now() - t < (ms || 3000)) { try { if (fn()) return true; } catch (e) {} await sleep(20); } return false; }

(async () => {
  const { W, D } = boot();
  await until(() => D.querySelector('.elrow'), 4000);
  await sleep(500);
  const sc = pv(W).elements.find(e => e.type === 'scripture');
  const el = () => pv(W).elements.find(e => e.id === sc.id);
  const idx = () => pv(W).elements.findIndex(e => e.id === sc.id);
  const root = (sel) => [...D.querySelectorAll((sel || '#pv-scaler') + ' .lt-el')][idx()];
  const body = (sel) => root(sel).querySelector('.r-body');
  const ref = (sel) => root(sel).querySelector('.r-ref');
  const scRow = () => [...D.querySelectorAll('.elrow')].find(r => r.querySelector('.ty') && r.querySelector('.ty').textContent === 'scripture');
  const prog0 = lsRaw(W, 'pplt.program.v2');

  ok('a scripture layer that uses none of it renders its verse as plain words, as before',
     body().children.length === 0 && !body().style.textShadow && !body().style.opacity && !body().style.wordSpacing && !body().style.fontVariant);
  ok('...and its reference as before', ref().querySelectorAll('span').length <= 1 && ref().style.display === 'block');

  click(W, scRow().querySelector('.nm')); await sleep(60);
  const grp = (title) => [...D.querySelectorAll('#panels .grp')].find(g => g.querySelector('.gh') && g.querySelector('.gh').textContent === title);
  const fieldIn = (g, label) => { const l = [...g.querySelectorAll('label.fld')].find(x => x.textContent === label); return l && l.nextElementSibling; };
  const selectIn = (g, label) => { const f = fieldIn(g, label); return f && (f.tagName === 'SELECT' ? f : f.querySelector('select')); };
  const rangeIn = (g, label) => { const f = fieldIn(g, label); return f && f.querySelector('input[type=range]'); };
  const colorIn = (g, label) => { const f = fieldIn(g, label); return f && f.querySelector('input[type=text]'); };
  const toggleIn = (g, label) => { const l = [...g.querySelectorAll('label.sw')].find(x => x.textContent.trim() === label); return l && l.querySelector('input'); };
  const setSel = async (s, v) => { s.value = v; s.dispatchEvent(new W.Event('change', { bubbles: true })); await sleep(40); };
  const setRange = async (r, v) => { r.value = String(v); r.dispatchEvent(new W.Event('input', { bubbles: true })); await sleep(40); };
  const setTog = async (t, v) => { t.checked = v; t.dispatchEvent(new W.Event('change', { bubbles: true })); await sleep(40); };
  const setText = async (t, v) => { t.value = v; t.dispatchEvent(new W.Event('input', { bubbles: true })); await sleep(40); };

  /* ---------- text effects on the verse body ---------- */
  ok('the inspector has a Scripture options group', !!grp('Scripture options'));
  const vb = () => grp('Verse body style');
  ok('every text style has the new controls', ['Letter case', 'Word space', 'Text opacity', 'Space above (0 = as designed)', 'Outline'].every(l => fieldIn(vb(), l)) &&
     !!toggleIn(vb(), 'Text shadow') && !!toggleIn(vb(), 'Text glow') && ['Letter case', 'Outline'].every(l => fieldIn(grp('Reference style'), l)));
  ok('...their outline, shadow and glow settings stay folded until switched on',
     !fieldIn(vb(), 'Outline color') || fieldIn(vb(), 'Outline color').closest('.tfx-sub').style.display === 'none');
  await setRange(rangeIn(vb(), 'Outline'), 2);
  ok('Outline: a ring of hard shadows round the letters', (body().style.textShadow.match(/rgba\(/g) || []).length === 16 &&
     el().style.body.stroke === 2, body().style.textShadow.slice(0, 80));
  await setTog(toggleIn(vb(), 'Text shadow'), true);
  ok('Drop shadow: added under the outline', /rgba\(0, ?0, ?0, ?0\.6\)/.test(body().style.textShadow) && el().style.body.shadow === true, body().style.textShadow.slice(-60));
  await setTog(toggleIn(vb(), 'Text glow'), true);
  await setText(colorIn(vb(), 'Text glow color'), '#ffcc00');
  ok('Glow: in its own colour', /rgba\(255, ?204, ?0/.test(body().style.textShadow), body().style.textShadow.slice(-120));
  const clear = [...vb().querySelectorAll('button')].find(x => /Clear effects/.test(x.textContent));
  ok('Clear effects is on while there are effects', !!clear && !clear.disabled);
  click(W, clear); await sleep(60);
  ok('...and takes them all off', !body().style.textShadow && el().style.body.stroke === undefined && el().style.body.shadow === undefined && el().style.body.glow === undefined);
  await setSel(selectIn(vb(), 'Letter case'), 'title');
  ok('Letter case: Title Case', body().style.textTransform === 'capitalize' && el().style.body.case === 'title' && el().style.body.upper === false);
  await setSel(selectIn(vb(), 'Letter case'), 'smallcaps');
  ok('Letter case: Small caps', body().style.fontVariant === 'small-caps' && body().style.textTransform === 'none');
  await setSel(selectIn(vb(), 'Letter case'), 'upper');
  ok('Letter case: UPPERCASE is the old Uppercase switch', body().style.textTransform === 'uppercase' && el().style.body.upper === true && el().style.body.case === undefined);
  await setSel(selectIn(vb(), 'Letter case'), '');
  ok('Letter case: As typed', body().style.textTransform === 'none' && !body().style.fontVariant && el().style.body.upper === false);
  await setRange(rangeIn(vb(), 'Text opacity'), 0.5);
  await setRange(rangeIn(vb(), 'Word space'), 4);
  ok('Opacity and word spacing', body().style.opacity === '0.5' && body().style.wordSpacing === '4px');
  await setRange(rangeIn(vb(), 'Text opacity'), 1);
  ok('...full opacity is no setting at all', !body().style.opacity && el().style.body.opacity === undefined);
  const mt0 = body().style.marginTop;
  await setRange(rangeIn(vb(), 'Space above (0 = as designed)'), 24);
  ok('Space above', body().style.marginTop === '24px');
  await setRange(rangeIn(vb(), 'Space above (0 = as designed)'), 0);
  ok('...and 0 puts the design\'s own gap back', body().style.marginTop === mt0 && el().style.body.space === undefined);
  await setRange(rangeIn(vb(), 'Word space'), 0);

  /* ---------- scripture options ---------- */
  const so = () => grp('Scripture options');
  // manual words, so the test controls them
  const srcSeg = [...D.querySelectorAll('#panels .seg')].find(s => s.previousSibling && s.previousSibling.textContent === 'Source');
  click(W, [...srcSeg.querySelectorAll('button')].find(x => /Manual/.test(x.textContent))); await sleep(80);
  const content = () => [...D.querySelectorAll('#panels .grp')].find(g => g.querySelector('.gh') && g.querySelector('.gh').textContent === 'Content');
  await setText(fieldIn(content(), 'Reference'), 'John 3:16-17');
  await setText(fieldIn(content(), 'Translation'), 'KJV');
  const bodyArea = fieldIn(content(), 'Verse body');
  bodyArea.value = '16 For God so loved the world, that he gave his only begotten Son. 17 For God sent not his Son into the world to condemn the world.';
  bodyArea.dispatchEvent(new W.Event('input', { bubbles: true })); await sleep(60);
  ok('manual verse with ProPresenter-style verse numbers shows them as sent', /^16 For God/.test(body().textContent) && body().children.length === 0);

  ok('no Verse number style until verse numbers are Styled', !grp('Verse number style'));
  await setSel(selectIn(so(), 'Verse numbers'), 'style'); await sleep(60);
  const vns = () => [...body().querySelectorAll('.vn')];
  ok('Verse numbers: Styled finds them and raises them', vns().map(x => x.textContent).join() === '16,17' &&
     vns()[0].style.position === 'relative' && parseFloat(vns()[0].style.top) < 0 && vns()[0].style.fontSize === '0.6em', vns().map(x => x.style.cssText).join(' | '));
  ok('...the words keep no number of their own', !/16 For|17 For/.test(body().textContent.replace(/16For|17For/g, '')) && /16For God/.test(body().textContent));
  ok('...and Verse number style appears, with the full text controls', !!grp('Verse number style') &&
     ['Verse number font', 'Size (% of verse)', 'Weight', 'Verse number color', 'Raise', 'Space after', 'Outline'].every(l => fieldIn(grp('Verse number style'), l)));
  await setText(colorIn(grp('Verse number style'), 'Verse number color'), '#c9a24b');
  await setRange(rangeIn(grp('Verse number style'), 'Size (% of verse)'), 80);
  await setRange(rangeIn(grp('Verse number style'), 'Outline'), 1);
  ok('...its colour, size and outline reach the numbers', vns()[0].style.color === 'rgb(201, 162, 75)' && vns()[0].style.fontSize === '0.8em' && !!vns()[0].style.textShadow,
     vns()[0].style.cssText);
  const place = selectIn(so(), 'Verse number place');
  await setSel(place, 'inline');
  ok('Verse number place: in line', vns()[0].style.position === '' && vns()[0].style.top === '');
  await setSel(selectIn(so(), 'Verse number place'), 'margin');
  const vs = () => [...body().querySelectorAll('.vs')];
  ok('Verse number place: in the left margin, each verse on its own line', vs().length === 2 && parseFloat(vs()[0].style.paddingLeft) > 0 &&
     vns()[0].style.display === 'inline-block' && vs()[0].style.textIndent === '-' + vs()[0].style.paddingLeft &&
     vs()[1].textContent.indexOf('17') === 0);
  await setSel(selectIn(so(), 'Verse number place'), 'super');
  await setTog(toggleIn(so(), 'Each verse on its own line'), true);
  ok('Each verse on its own line', vs().length === 2 && vs()[0].style.display === 'block');
  await setTog(toggleIn(so(), 'Each verse on its own line'), false);
  await setSel(selectIn(so(), 'Verse numbers'), 'hide');
  ok('Verse numbers: Hidden takes them out', vns().length === 0 && !/\b1[67]\b/.test(body().textContent) && /Son\. For God sent/.test(body().textContent), body().textContent);
  ok('...and Verse number style goes away again', !grp('Verse number style'));

  await setTog(toggleIn(so(), 'Words of Jesus in red'), true);
  const rl = () => [...body().querySelectorAll('.rl')];
  ok('Red letter: the words of Jesus in red', rl().length >= 1 && rl()[0].style.color === 'rgb(224, 69, 58)' && /For God so loved/.test(rl()[0].textContent));
  await setText(colorIn(so(), 'Red letter color'), '#ff0000');
  ok('...in the red chosen', rl()[0].style.color === 'rgb(255, 0, 0)');
  await setText(fieldIn(content(), 'Reference'), 'Psalm 23:1');
  ok('...and nothing red for a verse He doesn\'t speak', rl().length === 0);
  bodyArea.value = 'The {Lord} is my shepherd'; bodyArea.dispatchEvent(new W.Event('input', { bubbles: true })); await sleep(60);
  ok('...{braces} make words red by hand', rl().length === 1 && rl()[0].textContent === 'Lord' && body().textContent === 'The Lord is my shepherd');
  await setText(fieldIn(content(), 'Reference'), 'John 3:16-17');
  bodyArea.value = '16 For God so loved the world. 17 For God sent not his Son.'; bodyArea.dispatchEvent(new W.Event('input', { bubbles: true })); await sleep(60);

  await setTog(toggleIn(so(), 'Quotation marks round the verse'), true);
  ok('Quotation marks round the verse', /^\u201c/.test(body().textContent) && /\u201d$/.test(body().textContent), body().textContent);
  await setTog(toggleIn(so(), 'Quotation marks round the verse'), false);

  const kids = () => [...root().querySelector('.lt-content').children].filter(n => n.classList.contains('node')).map(n => n.classList.contains('r-ref') ? 'r-ref' : 'r-body');
  ok('Reference goes: above the verse by default', kids().join() === 'r-ref,r-body', kids().join());
  await setSel(selectIn(so(), 'Reference goes'), 'below');
  ok('Reference goes: below the verse', kids().join() === 'r-body,r-ref' && root().querySelector('.lt-content').classList.contains('ref-below') && ref().style.display === 'block');
  await setSel(selectIn(so(), 'Reference goes'), 'after');
  const inl = () => body().querySelector('.r-inl');
  ok('Reference goes: at the end of the verse, in the reference\'s own style', ref().style.display === 'none' && !!inl() &&
     /\u2014 John 3:16-17/.test(inl().textContent) && inl().style.fontSize === ref().style.fontSize && /KJV/.test(inl().textContent));
  await setSel(selectIn(so(), 'Reference goes'), 'hide');
  ok('Reference goes: hidden', ref().style.display === 'none' && !inl());
  await setSel(selectIn(so(), 'Reference goes'), '');
  ok('...and back above', kids().join() === 'r-ref,r-body' && ref().style.display === 'block');

  const tr = () => ref().querySelector('.tr');
  await setSel(selectIn(so(), 'Tag shows as'), 'paren');
  await setRange(rangeIn(so(), 'Tag size (% of reference)'), 80);
  await setSel(selectIn(so(), 'Tag goes'), 'below');
  ok('Translation tag: (KJV), its size, under the reference', tr().textContent === '(KJV)' && tr().style.fontSize === '0.8em' && tr().style.display === 'block');

  ok('none of it has reached Program', lsRaw(W, 'pplt.program.v2') === prog0 && D.getElementById('btnTrans').classList.contains('pending'));
  click(W, D.getElementById('btnTrans')); await sleep(400);
  ok('Take sends it: Program shows the red letter and the tag', body('#pg-scaler').querySelectorAll('.rl').length >= 1 &&
     root('#pg-scaler').querySelector('.r-ref .tr').textContent === '(KJV)');

  /* ---------- Copy look / Paste look carries the scripture options ---------- */
  const ctx = (n, x, y) => n.dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: x || 200, clientY: y || 150 }));
  const menu = () => D.querySelector('.ctx-menu');
  const ctxItem = (id) => D.querySelector('.ctx-it[data-ctx="' + id + '"]');
  const srcScr = JSON.stringify(el().scr), srcVn = JSON.stringify(el().style.vnum || null);
  D.getElementById('pv-scaler').getBoundingClientRect = () => ({ left: 0, top: 0, width: 960, height: 540, right: 960, bottom: 540, x: 0, y: 0 });
  ctx(D.getElementById('pvMon'), 480, 60); await sleep(60);
  const addIt = ctxItem('add'); addIt.dispatchEvent(new W.MouseEvent('mouseover', { bubbles: true })); addIt.dispatchEvent(new W.MouseEvent('mouseenter')); await sleep(140);
  const menus = [...D.querySelectorAll('.ctx-menu')];
  const scrAdd = [...menus[menus.length - 1].querySelectorAll('.ctx-it')].find(b => b.querySelector('.ctx-l').textContent === 'Scripture');
  click(W, scrAdd); await sleep(80);
  const n2 = pv(W).elements[pv(W).elements.length - 1];
  ok('a second scripture layer starts with none of the options', n2.type === 'scripture' && !n2.scr && !(n2.style && n2.style.vnum));
  const pickRow = async (id) => { click(W, D.querySelector('.elrow[data-el="' + id + '"] .nm')); await sleep(60); };
  await pickRow(sc.id);
  ctx(root()); await sleep(60); click(W, ctxItem('copylook')); await sleep(60);
  const r2 = [...D.querySelectorAll('#pv-scaler .lt-el')][pv(W).elements.findIndex(e => e.id === n2.id)];
  // pick the new layer in the list first: a right-click goes to the selected layer under the pointer
  await pickRow(n2.id);
  ctx(r2); await sleep(60); click(W, ctxItem('pastelook')); await sleep(80);
  const n2b = pv(W).elements.find(e => e.id === n2.id);
  ok('Paste look carries the reference place, tag, verse numbers and red letter', JSON.stringify(n2b.scr) === srcScr, JSON.stringify(n2b.scr));
  ok('...and the verse numbers\' own style', JSON.stringify((n2b.style && n2b.style.vnum) || null) === srcVn);
  if (menu()) D.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await pickRow(sc.id);

  /* ---------- move text ---------- */
  const lay = () => [...D.querySelectorAll('#panels .grp')].find(g => fieldIn(g, 'Move text \u2194'));
  ok('Move text sliders are in the inspector', !!lay() && !!rangeIn(lay(), 'Move text \u2195'));
  const pad0 = JSON.stringify([el().box.padX, el().box.padY]);
  await setRange(rangeIn(lay(), 'Move text \u2194'), 40);
  await setRange(rangeIn(lay(), 'Move text \u2195'), -12);
  const cnt = () => root().querySelector('.lt-content');
  ok('...move the words inside the graphic, padding untouched', cnt().style.left === '40px' && cnt().style.top === '-12px' &&
     JSON.stringify([el().box.padX, el().box.padY]) === pad0 && el().box.textX === 40 && el().box.textY === -12);
  const center = [...lay().querySelectorAll('button')].find(x => /Center text/.test(x.textContent));
  ok('...Center text is on once they have moved', !!center && !center.disabled);
  click(W, center); await sleep(60);
  ok('...and puts them back', !cnt().style.left && !cnt().style.top && el().box.textX === undefined);

  /* ---------- undo: the whole session ---------- */
  const info = () => W.ltUndoInfo();
  // 300 KB of words in the layer, as big as a framed look's embedded plate picture
  bodyArea.value = 'Selah '.repeat(50000); bodyArea.dispatchEvent(new W.Event('input', { bubbles: true })); await sleep(60);
  let t = Date.now(); const realNow = W.Date.now; W.Date.now = () => (t += 1000);
  await setRange(rangeIn(lay(), 'Move text \u2194'), 1);
  const steps0 = info().steps;
  for (let i = 0; i < 150; i++) {
    const r = rangeIn(lay(), 'Move text \u2194'); r.value = String((i % 2) ? 5 : 6 + (i % 7)); r.dispatchEvent(new W.Event('input', { bubbles: true }));
  }
  await sleep(100);
  ok('Undo keeps every step: 150 more edits are 150 more steps (no limit of 100)', info().steps - steps0 >= 150, JSON.stringify(info()));
  ok('...and they are small: the 300 KB is kept once, not in every step', info().chars / info().steps < 100000 && info().pictures >= 1, JSON.stringify(info()));
  let n = 0; while (info().steps > 0 && n < 400) { W.ltUndoInfo && D.getElementById('btnUndo').click(); n++; }
  await sleep(50);
  ok('...and Undo walks all the way back to the start of the session', info().steps === 0 && n >= 150, n + ' / ' + JSON.stringify(info()));
  W.Date.now = realNow;

  const errs = errors.filter(e => !/Not implemented|Could not parse CSS/.test(e));
  ok('no errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  W.close();
  console.log('\nSCRIPTURE-TEXT RESULT  pass=' + pass + '  fail=' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
