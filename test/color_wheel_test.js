// ANY COLOR THERE IS (1.113.0): wherever a color is chosen, a few that are often wanted come first and the wheel is at their end.
//
// Checked here:
//   - a color in Builder: its dots, then the wheel, then the number; a dot is on Preview at once and marked; the number still works;
//   - the wheel: opens at any color box there is, its presets first; what is chosen lands in the box; Esc closes it;
//   - every menu of colors ends in "Color wheel..."; what is dragged there is one step for Undo, and a color that is none of the list is ticked there;
//   - a theme, a message, the copyright line, a transition: dots and wheel;
//   - a frame: its colors, then the wheel; behind a screen, behind the output and behind the small camera: any color, kept as it was saved.
const fs = require('fs'), path = require('path'), { JSDOM } = require('jsdom'), ROOT = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8'), MARK = '  let presets=loadPresets();', html = src.replace(MARK, () => '  window.__ev=(c)=>eval(c);\n' + MARK);
let pass = 0, fail = 0; const errors = [], J = JSON.stringify, ok = (n, c, x) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || x === undefined ? '' : '   -> ' + (typeof x === 'string' ? x : J(x)).slice(0, 600))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < (ms || 5000);) { let x = false; try { x = await f(); } catch (e) {} if (x) return x; await sleep(20); } return false; };
const open = async (o) => { o = o || {}; const posts = [], dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
  Object.entries(o.st || {}).forEach(([k, v]) => w.localStorage.setItem(k, typeof v === 'string' ? v : J(v))); if (o.app) w.ltDesktop = { platform: 'darwin', onUpdate() {}, checkForUpdates() {} };
  w.LT_PP_HOME = null; w.LT_SIGNIN = false; w.ResizeObserver = class { observe() {} disconnect() {} }; w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} }; w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = () => {};
  w.fetch = async (u, q) => { u = String(u); if (q && q.method === 'POST' && /broadcast|config|publish/.test(u)) posts.push(String(q.body || '')); return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({ ok: true }), text: async () => '', blob: async () => new w.Blob([]) }; };
  w.Element.prototype.animate = () => ({ cancel() {}, finished: Promise.resolve() }); w.Element.prototype.scrollIntoView = () => {}; w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
  w.console.error = (...a) => { const m = a.join(' ').slice(0, 300); if (!/getContext/.test(m)) errors.push(m); }; w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message)); } });
  const W = dom.window, D = W.document, B = { W, D, posts, ev: (c) => W.__ev(c), at: (s) => D.querySelector(s), all: (s) => [...D.querySelectorAll(s)], click: (n) => { if (!n) throw new Error('nothing to click'); n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true })); }, btn: (t, r) => [...(r || D).querySelectorAll('button')].find(b => b.textContent.trim() === t) };
  if (!await until(() => W.ltShows && W.__ev, 20000)) throw new Error('the page didn’t start: ' + errors.join(' / ')); await sleep(250); return B; };
const part = async (n, f) => { try { await f(); } catch (e) { ok(n + ' ran', false, String(e && e.stack || e).slice(0, 500)); } };
setTimeout(() => { ok('in time', false); process.exit(1); }, 80000).unref();


const DOC = { v: 1, folders: [], themes: [{ id: 't1', name: 'Plain' }], props: [], msgs: [{ id: 'm1', text: 'Hello', color: '#B3261E', ink: '#FFFFFF' }], timers: [], macros: [], playlists: [{ id: 'l1', name: 'Sunday', items: [{ id: 'h1', head: true, name: 'Songs' }] }], pres: [{ id: 'p1', name: 'Eve', kind: 'song', groups: [{ id: 'g1', name: 'Verse 1', color: '#2E7CF6', slides: [{ id: 's0', text: 'One' }, { id: 's1', text: 'Two' }] }] }] };

(async () => {
  if (src.split(MARK).length !== 2) throw new Error('the place for the test\u2019s own line moved');
  const B = await open({ app: true, st: { 'pplt.shows.v1': DOC, 'pplt.showsui.v1': { tab: 'library', pres: 'p1', sel: 's0', insp: 'pres' } } }), { W, D, ev, at, all, click } = B;
  const pop = () => at('.cwpop'), esc = () => W.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })), put = (n, v) => { n.value = v; n.dispatchEvent(new W.Event('input', { bubbles: true })); };

  await part('A color in Builder', async () => {
    ev('setView("builder")'); ev('(()=>{ const d=createElement("customText"); d.id="ct"; preview.elements=[d]; selectedId="ct"; secState.element="style"; applyPreview(); renderPanels(); })()'); await sleep(60);
    const rows = all('#panels .rcol'); ok('The colors of a layer are there', rows.length > 2, rows.length);
    ok('Each: a few dots, then the wheel, then its number', rows.every(r => { const k = [...r.querySelector('.colr').children]; return k.length >= 4 && k.slice(0, -1).every(b => b.matches('button[data-c]')) && k[k.length - 1].matches('input[type=color]') && r.querySelector('.cw > input[type=text]'); }), rows.length && rows[0].innerHTML);
    ok('No two dots look the same', rows.every(r => { const l = [...r.querySelectorAll('[data-c]')].map(b => b.dataset.c); return new Set(l).size === l.length; }));
    const r = rows.find(x => /^Color$/.test(x.querySelector('label').textContent)) || rows[0], w = r.querySelector('input[type=color]'), num = r.querySelector('input[type=text]'), dot = [...r.querySelectorAll('[data-c]')].pop(), was = ev('JSON.stringify(preview.elements)');
    click(dot); ok('A dot: the color is on Preview', ev('JSON.stringify(preview.elements)') !== was && ev('JSON.stringify(preview.elements)').toLowerCase().includes(dot.dataset.c)); ok('...in its number too, and marked', num.value.toLowerCase() === dot.dataset.c && dot.classList.contains('on') && dot.getAttribute('aria-pressed') === 'true' && r.querySelectorAll('.on').length === 1, [num.value, dot.outerHTML]);
    num.value = '#12ab34'; num.dispatchEvent(new W.Event('change', { bubbles: true })); num.dispatchEvent(new W.Event('input', { bubbles: true })); ok('A number that is typed: the wheel has it, no dot is marked', w.value === '#12ab34' && !r.querySelector('.on'), [w.value]);
    click(w); ok('The wheel opens', !!pop() && !!pop().querySelector('.cw[role=slider]')); const k = [...pop().querySelector('.cwh').children]; ok('...its presets first', k[0].classList.contains('cs') && k[0].children.length >= 12, k.map(x => x.className));
    const c = pop().querySelectorAll('.cs button')[7]; click(c); ok('...one of them: in the box, and on Preview', ev('JSON.stringify(preview.elements)').toLowerCase().includes(w.value) && w.value !== '#12ab34', w.value);
    esc(); ok('Esc closes it', !pop()); const used = w.value; click(w); ok('What was used lately is there the next time', /Used lately/.test(pop().textContent) || [...pop().querySelectorAll('.cs button')].some(b => b.title.includes(used)), pop().textContent); esc();
  });

  await part('Menus of colors', async () => {
    ev('setView("shows")'); await sleep(60); ev('window.__got=[]; openCtx(100,100,shColorMenu("#123456",(c)=>__got.push(c)))'); const its = all('.ctx-it'), last = its[its.length - 1];
    ok('The wheel is the last line, after the presets', its.length === 11 && last.dataset.ctx === 'colwheel' && /Color wheel/.test(last.textContent), its.map(x => x.textContent)); ok('...ticked for a color that is none of them', last.getAttribute('aria-checked') === 'true' && its.slice(0, -1).every(x => x.getAttribute('aria-checked') === 'false'));
    click(last); await sleep(30); ok('...it opens there, on that color', !!pop() && pop().querySelector('input[type=text]').value === '#123456', pop() && pop().innerHTML.slice(0, 300)); esc(); ok('Closed again without a choice: nothing is set', J(ev('__got')) === '[]', ev('__got'));
    const g = () => ev('shPres("p1").groups[0].color'), n = () => ev('shHist.back.length'), n0 = n();
    ev('openCtx(100,100,shColorMenu(shPres("p1").groups[0].color,(c)=>shEdit(()=>{ shPres("p1").groups[0].color=c; })))'); click(at('[data-ctx=colwheel]')); await sleep(30);
    const sw = () => pop().querySelectorAll('.cs:not(.lt) button'); click(sw()[3]); await sleep(130); const a = g(); click(sw()[8]); await sleep(130); const b = g(); esc(); await sleep(20);
    ok('What is tried shows at once', a !== '#2E7CF6' && b !== a, [a, b]); ok('...and is one step for Undo', n() === n0 + 1, [n0, n()]); ev('shUndo()'); ok('...which brings the first color back', g() === '#2E7CF6', g());
    ok('Every menu of colors is this one', src.split('SH_COLORS.map(').length === 2); ok('...the words\u2019 toolbar has no other of its own', !/Another color\\u2026/.test(src));
  });

  await part('Everywhere else', async () => {
    const both = (r) => !!r && !!r.querySelector('.colr') && r.querySelectorAll('.colr').length > 0 && [...r.querySelectorAll('.colr')].every(c => c.children.length >= 4 && c.lastElementChild.matches('input[type=color]'));
    ev('shUI.insp="msgs"; shUI.msg="m1"; shRenderRight()'); await sleep(30); ok('A message: its bar and its words', both(at('#shInsp')) && all('#shInsp .colr').length === 2, all('#shInsp .colr').length); click(all('#shInsp .colr')[0].querySelector('[data-c]')); ok('...a dot sets it', ev('shDoc.msgs[0].color') === all('#shInsp .colr')[0].querySelector('[data-c]').dataset.c, ev('shDoc.msgs[0].color'));
    ev('shThemesDialog("t1")'); await sleep(60); const dlg = all('.colr').filter(c => !c.closest('#shInsp') && !c.closest('#panels')); ok('A theme: every color of it', dlg.length >= 3 && dlg.every(c => c.lastElementChild.matches('input[type=color]')), dlg.length); ev('(()=>{ const b=[...document.querySelectorAll("button")].filter(b=>b.textContent.trim()==="Done").pop(); if(b) b.click(); })()');
    const loose = src.split('\n').filter(l => /shColorBox\(|type:"color"/.test(l) && !/const shColorBox/.test(l)); ok('A color box is always the wheel (one look for all of them)', loose.length > 5 && /input\[type=color\]\{-webkit-appearance:none/.test(src));
  });

  await part('A frame', async () => {
    const all3 = '[{id:"frame-a-navy",name:"A (Navy)"},{id:"frame-a-gold",name:"A (Gold)"}]'; ev('window.__w=0; window.__box=colDots(' + all3 + ',' + all3 + '[0],()=>{},true,[()=>{ __w++; },"opens its colors"])'); const box = W.__box, k = [...box.children];
    ok('Its colors, then the wheel', k.length === 3 && k[2].dataset.wheel === '1' && !k[0].dataset.wheel, box.outerHTML); click(k[2]); ok('...which opens them', W.__w === 1);
    ev('window.__one=colDots([{id:"frame-b-navy",name:"B (Navy)"}],{id:"frame-b-navy",name:"B (Navy)"},()=>{},true,[()=>{},"x"])'); ok('One that has a single color: the wheel alone', W.__one.children.length === 1 && W.__one.firstChild.dataset.wheel === '1'); ok('Without a wheel it is as it was', ev('colDots([{id:"a",name:"B (Navy)"}],{id:"a",name:"B (Navy)"},()=>{},true)') === null);
  });

  await part('Behind it all', async () => {
    ok('A screen keeps a color of its own', ev('normScreen({id:"x",name:"Side",kind:"display",bg:"#224466"}).bg') === '#224466' && ev('normScreen({id:"x",name:"Side",kind:"display",bg:"green"}).bg') === 'green' && ev('normScreen({id:"x",name:"Side",kind:"display",bg:"red;x"}).bg') === undefined, ev('normScreen({id:"x",name:"Side",kind:"display",bg:"#224466"}).bg'));
    ev('preview.out.bg="#224466"; applyPreview()'); const m = at('#pvMon'); ok('The output: any color, on Preview too', m.classList.contains('bg-own') && m.style.getPropertyValue('--bgc') === '#224466', m.className); ev('preview.out.bg="transparent"; applyPreview()'); ok('...and see-through again', !m.classList.contains('bg-own') && !m.style.getPropertyValue('--bgc'));
  });

  ok('No errors on the page', !errors.length, errors.slice(0, 4)); console.log('COLOR WHEEL RESULT  pass=' + pass + '  fail=' + fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  ' + (e && e.stack || e)); process.exit(1); });
