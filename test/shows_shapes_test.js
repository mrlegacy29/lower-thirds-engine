// SHOWS, the slide editor's tools: shapes, blends, letters filled with something, several layers at once.
//
// Checked here:
//   - every shape: its outline as numbers, a line and a drawing that is open, what an unknown one becomes;
//   - the Shape picker, a shape's own settings, a blend of more than two colors (an older version of
//     the app still gets the first and the last), what is behind a layer, soft edges, letters filled;
//   - several picked at once: moved, lined up, spaced, made the same size, turned, flipped, grouped,
//     locked, copied, deleted (with Undo), and a setting that goes to all of them;
//   - the numbers for the place, hanging over the edge, the arrow keys;
//   - zoom, the grid, guides and rulers, kept on this computer and never on a slide;
//   - drawing a shape by hand and changing its points;
//   - all of it on the slide, on a screen, and through an Undo; the Builder is as it was.
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), errors = [];
function boot(seed, url) {
  const posts = [];
  const dom = new JSDOM(html, { url: url || 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} disconnect() {} };
      w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => { errors.push('it asked'); return true; }; w.alert = (m) => errors.push('alert: ' + m);
      w.fetch = (u, q) => { u = String(u); let j = {}; if (/\/bin$/.test(u)) j = { files: [], dir: '/x' };
        if (/\/show$/.test(u) && q && q.method === 'POST') posts.push(JSON.parse(q.body));
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(j), text: () => Promise.resolve(JSON.stringify(j)) }); };
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      const mon = (n) => n.classList && n.classList.contains('monitor'); Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return mon(this) ? 960 : 0; } }); Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', { configurable: true, get() { return mon(this) ? 540 : 0; } });
      w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
      w.console.error = (...a) => { const m = a.join(' ').slice(0, 300); if (!/getContext/.test(m)) errors.push(m); }; w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message));
      Object.keys(seed).forEach(k => w.localStorage.setItem(k, typeof seed[k] === 'string' ? seed[k] : JSON.stringify(seed[k])));
    } });
  return { W: dom.window, D: dom.window.document, posts };
}
const DOC = () => ({ v: 1, folders: [], playlists: [], themes: [], timers: [], props: [], msgs: [],
  pres: [{ id: 'pa', name: 'Song A', kind: 'song', groups: [{ id: 'g1', name: 'Verse 1', slides: [{ id: 'a1', text: 'verse one\nline two' }, { id: 'a2', text: 'verse two' }] }] }],
  screens: [{ id: 'main', show: { lower: true, slides: 'theme', media: true } }] });

(async () => {
  const { W, D, posts } = boot({ 'pplt.shows.v1': DOC(), 'pplt.view.v1': '"shows"', 'pplt.showsui.v1': { tab: 'library', pres: 'pa', sel: 'a1' } }), T = W.ltShows; await sleep(450);
  const $ = (id) => D.getElementById(id), all = (s, r) => [...(r || D).querySelectorAll(s)], click = (n, o) => n.dispatchEvent(new W.MouseEvent('click', Object.assign({ bubbles: true, detail: 1 }, o)));
  const key = (k, o, t) => { const e = new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o || {})); (t || D.body).dispatchEvent(e); return e; };
  const cmd = (k, o) => key(k, Object.assign({ metaKey: true, ctrlKey: true }, o));
  const slide = (id) => [].concat(...T.doc().pres[0].groups.map(g => g.slides)).find(s => s.id === id), layers = async (id) => { await sleep(330); return slide(id || 'a1').layers || []; };
  const lay = async (n, id) => (await layers(id)).find(l => l.name === n), toast = () => ($('shToast') || {}).textContent || '';
  const item = (t) => all('.ctx-it').find(b => { const l = b.querySelector('.lb,.lbl,.t') || b; return l.textContent.replace(/^[\u2713\s]+/, '').startsWith(t); });
  const num = (k, v) => { const i = D.querySelector('[data-lay="' + k + '"]'); i.value = v; i.dispatchEvent(new W.Event('change')); };
  const row = (t) => { const l = all('.side label.fld').find(x => x.textContent.trim() === t); return l && l.parentElement; };
  const range = (t, v) => { const i = row(t).querySelector('input'); i.value = v; i.dispatchEvent(new W.Event('input')); }, choose = (t, v) => { const s = row(t).querySelector('select'); s.value = v; s.dispatchEvent(new W.Event('change')); };
  const toggle = (t) => { const i = all('.side label.sw').find(l => l.textContent.includes(t)).querySelector('input'); i.checked = !i.checked; i.dispatchEvent(new W.Event('change')); };
  const name = (n, o) => click(all('.elrow .nm').find(x => x.textContent.startsWith(n)), o), row2 = (n) => all('.elrow').find(r => r.querySelector('.nm').textContent.startsWith(n));
  const add = async (k) => { click($('shEdShape')); click(D.querySelector('.ed-shp [data-shape="' + k + '"]')); await sleep(10); };
  const arrange = (...p) => { click($('shEdArr')); let it; p.forEach((t, i) => { it = item(t); if (i < p.length - 1) { it.dispatchEvent(new W.MouseEvent('mouseenter', { bubbles: true })); click(it); } }); if (!it) return false; const off = it.disabled || it.classList.contains('off') || it.getAttribute('aria-disabled') === 'true'; click(it); if (D.querySelector('.ctx-it')) key('Escape'); return !off; };
  const sc = $('pv-scaler'), box = { left: 0, top: 0, width: 960, height: 540, right: 960, bottom: 540, x: 0, y: 0 }; sc.getBoundingClientRect = () => box;
  const P = (n, t, x, y, o) => n.dispatchEvent(new W.PointerEvent(t, Object.assign({ bubbles: true, cancelable: true, pointerId: 1, button: 0, buttons: 1, clientX: x / 2, clientY: y / 2 }, o)));
  const drag = (x, y, x2, y2, o) => { const on = all('#pv-scaler .lt-el').filter(e => { const [l, t, w, h] = ['left', 'top', 'width', 'height'].map(k => parseFloat(e.style[k]) || 0); return x >= l && x <= l + w && y >= t && y <= t + h; }).pop(); P(on || sc, 'pointerdown', x, y, o); P(D, 'pointermove', (x + x2) / 2, (y + y2) / 2, o); P(D, 'pointermove', x2, y2, o); P(D, 'pointerup', x2, y2, o); };

  /* ---- the outlines ---- */
  const cut = (b, w, h) => W.shapeCut(b, w || 100, h || 100);
  ok('a triangle, a diamond and a right triangle are three and four corners', cut({ shape: 'triangle' }) === 'polygon(50% 0%, 100% 100%, 0% 100%)' && cut({ shape: 'rhombus' }).split(',').length === 4 && cut({ shape: 'rtriangle' }).split(',').length === 3, cut({ shape: 'triangle' }));
  ok('a circle, and a rectangle that needs no cutting', /^ellipse\(/.test(cut({ shape: 'ellipse' })) && cut({ shape: 'rect' }) === '' && cut({ shape: 'pill' }) === '' && cut({}) === '');
  ok('a polygon has its sides, a star twice its points', cut({ shape: 'polygon', sh: { n: 8 } }).split(',').length === 8 && cut({ shape: 'star', sh: { n: 7 } }).split(',').length === 14);
  ok('...and stays within what is allowed', cut({ shape: 'polygon', sh: W.normSh({ n: 900 }) }).split(',').length === 24 && cut({ shape: 'star', sh: W.normSh({ n: -3 }) }).split(',').length >= 6);
  ok('an arrow has seven corners, a double one ten', cut({ shape: 'arrow' }).split(',').length === 7 && cut({ shape: 'arrow2' }).split(',').length === 10);
  ok('a line has nothing to fill', cut({ shape: 'line' }) === 'none' && cut({ shape: 'free', sh: { pts: [[0, 0], [1, 1], [1, 0]], open: true } }) === 'none');
  { const g = W.shapeLine({ shape: 'line', borderW: 6, borderColor: '#fff', dash: 'dash', sh: { pts: [[0, 0], [1, 1]], z: 'arrow', a: 'dot' } }, 300, 200, '#fff');
    ok('...it is drawn, dashed, with its ends', !!g && g.querySelectorAll('path,ellipse,circle,polygon').length >= 3 && /stroke-dasharray/.test(g.outerHTML), g && g.outerHTML); }
  { const c = W.curvePts([[0, 0], [.5, 1, 1], [1, 0]], false); ok('a round point is a curve through it', c.length > 6 && c.some(p => Math.abs(p[0] - .5) < .02 && Math.abs(p[1] - 1) < .05), c.length); }
  ok('a mask has the same corners', /M50 0L100 100L0 100Z/.test(decodeURIComponent(W.clipMask(cut({ shape: 'triangle' }), 100, 100))) && W.clipMask('none', 9, 9) === '' && /radial/.test(W.clipMask(cut({ shape: 'ellipse' }), 9, 9)));
  ok('...of the older shapes too', /M14 0L200 0L200 86L186 100L0 100L0 14Z/.test(decodeURIComponent(W.clipMask('polygon(14px 0, 100% 0, 100% calc(100% - 14px), calc(100% - 14px) 100%, 0 100%, 0 14px)', 200, 100))), decodeURIComponent(W.clipMask('polygon(14px 0, 100% 0, 100% calc(100% - 14px), calc(100% - 14px) 100%, 0 100%, 0 14px)', 200, 100)));
  { const e = { layout: { x: 0, y: 0, w: 9, h: 9 }, rot: 725, flip: 'vhx', grp: 'a"b', lock: 1, box: { shape: 'bogus', sh: { n: 'x', pts: 'no' }, dash: 'wavy', behind: 'url(x)', behindN: 1e9, feather: -4, grad: { k: 'lin', st: [[0, 'javascript:1'], [50, '#fff']] } }, style: { text: { fill: { k: 'media', src: 'javascript:alert(1)' } } } };
    W.shapeClean(e); ok('nonsense from a file is taken out', e.rot === 5 && !/x/.test(e.flip || '') && !e.box.dash && !e.box.behind && !e.box.feather && !(e.box.grad && /javascript/.test(JSON.stringify(e.box.grad))) && !/javascript/.test(JSON.stringify(e.style)), e); }

  /* ---- a shape from the picker ---- */
  click($('shEditBtn')); await sleep(80);
  click($('shEdShape')); ok('Shape opens a picker with every shape drawn', all('.ed-shp [data-shape]').length === 12 && all('.ed-shp svg').length === 12);
  await sleep(5); key('Escape'); ok('...Esc closes it, and the editor stays', !D.querySelector('.ed-shp') && $('console-root').classList.contains('sh-ed'));
  await add('star'); let s = await lay('Star');
  ok('a star goes onto the slide', !!s && s.box.shape === 'star' && s.box.fill1 && !D.querySelector('.ed-shp'), s && s.box);
  ok('...its look is what is open, with its own settings', !!row('Points') && !!row('How deep') && !row('Sides'));
  range('Points', 8); s = await lay('Star'); ok('...eight points', s.box.sh.n === 8, s.box.sh);
  { const b = all('#pv-scaler .lt-el').map(e => e.querySelector('.lt-box').style.clipPath).find(c => /polygon/.test(c)); ok('...and Preview draws them', !!b && b.split(',').length === 16, b); }
  num('x', 1700); num('y', -100); num('w', 400); num('h', 300); num('rot', 30); s = await lay('Star');
  ok('its place, size and turn by number, hanging over the edge', s.layout.x === 1700 && s.layout.y === -100 && s.layout.w === 400 && s.layout.h === 300 && s.rot === 30, [s.layout, s.rot]);
  num('x', 99999); s = await lay('Star'); ok('...but a bit of it always stays in sight', s.layout.x === 1920 - 24, s.layout.x);
  num('rot', 200); s = await lay('Star'); ok('...200 degrees is 160 the other way', s.rot === -160, s.rot);
  choose('Shape', 'ellipse'); s = await lay('Star'); ok('another shape in its place, without the star\u2019s points', s.box.shape === 'ellipse' && !s.box.sh, s.box);
  key('z', { metaKey: true, ctrlKey: true }); s = await lay('Star'); ok('...one Undo gives the star back', s.box.shape === 'star' && s.box.sh.n === 8, s.box);

  /* ---- blends, what is behind it, soft edges, borders ---- */
  toggle('Gradient fill'); await sleep(10); ok('a blend opens with two colors', all('.ed-blend input[type=color]').length === 2);
  click(all('.ed-blend .btn').find(b => b.textContent === 'Add a color')); s = await lay('Star');
  ok('...a third goes in between', s.box.useGrad && s.box.grad.st.length === 3 && s.box.grad.st[1][0] === 50, s.box.grad);
  { const c = all('.ed-blend input[type=color]')[2]; c.value = '#ff0000'; c.dispatchEvent(new W.Event('input')); s = await lay('Star'); ok('...and an older app has the first and the last', s.box.fill2.toLowerCase() === '#ff0000' && s.box.fill1 === s.box.grad.st[0][1], [s.box.fill1, s.box.fill2]); }
  click(all('.ed-blend .seg button').find(b => b.textContent === 'From a point')); s = await lay('Star'); ok('...from a point', s.box.grad.k === 'rad' && /radial-gradient/.test(all('#pv-scaler .lt-box').map(b => b.style.backgroundImage).join()), s.box.grad);
  choose('What is behind it', 'blur'); await sleep(10); s = await lay('Star'); ok('what is behind it, blurred: its own color steps back so that it shows', s.box.behind === 'blur' && s.box.opacity < .5 && !!row('How much'), s.box);
  { const e = all('#pv-scaler .lt-el').find(x => x.classList.contains('behind')), b = e && e.querySelector('.lt-box'); ok('...Preview does it, inside the shape', !!b && /blur/.test(b.style.backdropFilter || b.style.webkitBackdropFilter || '') && /svg/.test(b.style.maskImage || b.style.webkitMaskImage || 'svg'), b && b.getAttribute('style')); }
  choose('What is behind it', ''); range('Soft edges', 40); s = await lay('Star'); ok('...off again; soft edges', !s.box.behind && !('behindN' in s.box) && s.box.feather === 40, s.box);
  range('Soft edges', 0); choose('Border style', 'dash'); s = await lay('Star'); ok('a dashed border', !s.box.feather && s.box.dash === 'dash');

  /* ---- a line ---- */
  await add('line'); let l = await lay('Line');
  ok('a line: its own thickness and color, no fill to choose', l.box.shape === 'line' && l.box.borderW === 8 && !!row('Thickness') && !!row('Ends with') && !row('Fill') && !row('Pad X'));
  choose('Ends with', 'arrow'); range('Thickness', 14); l = await lay('Line'); ok('...with an arrow on its end', l.box.sh.z === 'arrow' && l.box.borderW === 14, l.box);

  /* ---- several at once ---- */
  for (const k of ['triangle', 'ellipse', 'rect']) await add(k);
  const at = async (n) => (await lay(n)).layout;
  name('Triangle'); num('x', 100); num('y', 100); num('w', 200); num('h', 200); name('Circle'); num('x', 500); num('y', 300); num('w', 100); num('h', 100); name('Shape'); num('x', 1500); num('y', 700); num('w', 300); num('h', 150);
  name('Triangle'); name('Circle', { shiftKey: true }); name('Shape', { shiftKey: true });
  ok('Shift+click in the list picks several', row2('Triangle').classList.contains('sel2') && row2('Circle').classList.contains('sel2') && /3 layers picked/.test(($('edManyHint') || {}).textContent || ''), ($('edManyHint') || {}).textContent);
  arrange('Left edges'); ok('lined up on the left', (await at('Triangle')).x === 100 && (await at('Circle')).x === 100 && (await at('Shape')).x === 100);
  key('z', { metaKey: true, ctrlKey: true }); ok('...one Undo for all three', (await at('Circle')).x === 500 && (await at('Shape')).x === 1500);
  name('Triangle'); name('Circle', { shiftKey: true }); name('Shape', { shiftKey: true });
  arrange('Middles'); { const a = await at('Triangle'), b = await at('Circle'), c = await at('Shape'), m = (q) => q.y + q.h / 2; ok('...their middles', Math.abs(m(a) - m(b)) <= 1 && Math.abs(m(b) - m(c)) <= 1, [a, b, c]); }
  arrange('Space evenly across'); { const a = await at('Triangle'), b = await at('Circle'), c = await at('Shape'); ok('...the same gap between each', a.x === 100 && c.x === 1500 && Math.abs((b.x - a.x - a.w) - (c.x - b.x - b.w)) <= 1, [a, b, c]); }
  arrange('Make the same size', 'Same width'); { const a = await at('Triangle'), b = await at('Circle'), c = await at('Shape'); ok('...as wide as the last one picked', a.w === 300 && b.w === 300 && c.w === 300 && b.h === 100, [a, b, c]); }
  choose('Border style', 'dot'); { const L = await layers(); ok('a setting goes to all of them, and to nothing else', ['Triangle', 'Circle', 'Shape'].every(n => L.find(x => x.name === n).box.dash === 'dot') && L.find(x => x.name === 'Star').box.dash === 'dash' && L.find(x => x.name === 'Triangle').box.shape === 'triangle', L.map(x => [x.name, x.box.dash, x.box.shape])); }
  { const a = await at('Triangle'), b = await at('Circle'); key('ArrowRight', { shiftKey: true }); key('ArrowDown'); const c = await at('Triangle'), e = await at('Circle'); ok('the arrow keys move them all', c.x > a.x && c.x - a.x === e.x - b.x && c.y > a.y, [a, c]); }
  arrange('Rotate and flip', 'Turn right'); ok('turned together', (await lay('Triangle')).rot === 90 && (await lay('Shape')).rot === 90); arrange('Rotate and flip', 'Straighten'); ok('...and straight again', !(await lay('Triangle')).rot);
  cmd('g'); { const L = await layers(), g = (n) => L.find(x => x.name === n).grp; ok('grouped', !!g('Triangle') && g('Triangle') === g('Circle') && g('Circle') === g('Shape') && !g('Star')); }
  cmd('g', { shiftKey: true }); ok('...and not', !(await lay('Triangle')).grp); cmd('g');

  /* ---- on the slide itself ---- */
  name('Star'); for (const [n, x, y] of [['Triangle', 300, 200], ['Circle', 700, 300], ['Shape', 1100, 400]]) { name(n, { altKey: true }); num('x', x); num('y', y); }
  { const t = await at('Triangle'), c = await at('Circle'), x = t.x + t.w / 2, y = t.y + t.h / 2; name('Star'); drag(x, y, x + 100, y + 60, { altKey: true }); const t2 = await at('Triangle'), c2 = await at('Circle'); ok('a group moves as one, by dragging any of it', t2.x - t.x === 100 && t2.y - t.y === 60 && c2.x - c.x === 100 && c2.y - c.y === 60, [t, t2, c, c2]); }
  arrange('Lock'); ok('locked', (await lay('Triangle')).lock === true && /Locked/.test(toast()));
  { const t = await at('Triangle'); drag(t.x + 150, t.y + 100, t.x + 400, t.y + 100, { altKey: true }); const t2 = await at('Triangle'); ok('...it stays where it is', t2.x === t.x && t2.y === t.y); }
  click(row2('Triangle').querySelector('.lk')); ok('...unlocked in the list', !(await lay('Triangle')).lock); ['Circle', 'Shape'].forEach(n => click(row2(n).querySelector('.lk'))); await sleep(10);
  name('Triangle'); name('Circle', { shiftKey: true }); cmd('g', { shiftKey: true });
  { const n = (await layers()).length; cmd('d'); const L = await layers(), c = L.filter(x => / copy$/.test(x.name)); ok('Duplicate copies all that are picked, a little to the side', L.length === n + 2 && c.length === 2 && new Set(L.map(x => x.id)).size === L.length, L.map(x => x.name));
    key('Delete'); const M = await layers(); ok('Delete takes them out without asking', M.length === n && /deleted/.test(toast()), M.map(x => x.name)); click(all('#shToast button').find(b => b.textContent === 'Undo')); ok('...Undo in the note puts them back', (await layers()).length === n + 2);
    name('Triangle copy'); name('Circle copy', { shiftKey: true }); cmd('c'); key('PageDown'); await sleep(40); cmd('v'); const o = await layers('a2'); ok('Copy and Paste onto another slide, in the same place', o.filter(x => / copy$/.test(x.name)).length === 2, o.map(x => x.name)); key('PageUp'); await sleep(40); }
  cmd('a'); ok('everything at once', /layers picked/.test(($('edManyHint') || {}).textContent || '')); key('Escape'); ok('...Esc: one again', !$('edManyHint') && $('console-root').classList.contains('sh-ed'));

  /* ---- letters filled ---- */
  name('Slide words'); await sleep(10); click(all('.side .insp-tabs button,.side button').find(b => b.textContent.trim() === 'Style')); await sleep(10); choose('Letters filled with', 'grad'); await sleep(10); let w = await lay('Slide words');
  ok('letters filled with a blend', w.style.text.fill.k === 'grad' && w.style.text.fill.g.st.length === 2 && !!D.querySelector('#pv-scaler .tw-fill'), w.style.text.fill);
  choose('Letters filled with', 'cut'); await sleep(10); w = await lay('Slide words'); ok('...cut out of a box, which it gets', w.style.text.fill.k === 'cut' && w.box.style === 'solid' && !!D.querySelector('#pv-scaler .lt-hole'));
  choose('Letters filled with', ''); await sleep(10); w = await lay('Slide words'); ok('...one color again', !w.style.text.fill && !D.querySelector('#pv-scaler .lt-hole,#pv-scaler .lt-hid'));

  /* ---- how it is looked at ---- */
  const view = (...p) => { click($('shEdView')); let it; p.forEach(t => { it = item(t); it.dispatchEvent(new W.MouseEvent('mouseenter', { bubbles: true })); click(it); }); if (D.querySelector('.ctx-it')) key('Escape'); }, kept = () => JSON.parse(W.localStorage.getItem('pplt.edview.v1') || '{}');
  const was = JSON.stringify(slide('a1')); view('Rulers'); ok('rulers', !!$('edRulh') && !!$('edRulv') && kept().rulers === true); view('Add a guide', 'Up and down'); ok('a guide in the middle', kept().v[0] === 960); view('Remove the guides'); ok('...taken away', !kept().v.length);
  view('Larger'); ok('larger', $('shEdView').textContent.trim() === '150%' && $('pvMon').classList.contains('zoomed')); cmd('0'); ok('...and fitted again', $('shEdView').textContent.trim() === 'View'); view('Rulers');
  ok('none of that is on the slide', JSON.stringify(slide('a1')) === was);

  /* ---- by hand ---- */
  click($('shEdShape')); click(D.querySelector('.ed-shp [data-shape="free"]')); await sleep(10); ok('drawing says what to do', /Click for each corner/.test(($('edPenBar') || {}).textContent || ''));
  { const pt = (x, y) => { P(sc.querySelector('.lt-pen') || sc, 'pointerdown', x, y, { altKey: true }); P(D, 'pointerup', x, y); }; pt(200, 200); pt(600, 200); pt(600, 500); pt(200, 200); const f = await lay('Drawing');
    ok('three corners and back to the first: a shape of its own', !!f && f.box.shape === 'free' && f.box.sh.pts.length === 3 && !f.box.sh.open && f.layout.x === 200 && f.layout.y === 200 && f.layout.w === 400 && f.layout.h === 300 && !$('edPenBar'), f && [f.layout, f.box.sh]); }
  click($('edPts')); ok('its points can be changed', /Drag its points/.test(($('edPenBar') || {}).textContent || '')); P(sc.querySelector('.lt-pen'), 'pointerdown', 600, 500, { altKey: true }); P(D, 'pointermove', 700, 600, { altKey: true }); P(D, 'pointerup', 700, 600); { const f = await lay('Drawing'); ok('...one is dragged, and its box goes with it', f.layout.w === 500 && f.layout.h === 400, f.layout); }
  key('Escape'); ok('...Esc: done with them, not with the editor', !$('edPenBar') && $('console-root').classList.contains('sh-ed'));

  /* ---- out of the editor ---- */
  click($('shEdDone')); await sleep(60); T.go('pa', 0); await sleep(150);
  { const p = posts[posts.length - 1], L = p && p.slide && p.slide.layers || [], st = L.find(x => x.name === 'Star'); ok('the screens get all of it', L.length > 5 && st && st.box.shape === 'star' && st.box.grad.st.length === 3 && L.find(x => x.name === 'Drawing').box.sh.pts.length === 3); }
  { const t = D.querySelector('#showsRoot [data-slide="a1"]'); ok('the little picture has the shapes', all('svg.lt-outline', t).length > 0 || /polygon\(/.test(t.innerHTML)); }
  { const D2 = T.doc(); T.set(JSON.parse(JSON.stringify(D2))); const a = JSON.stringify(D2.pres[0].groups[0].slides[0].layers), b = JSON.stringify(slide('a1').layers); ok('...and it is the same after a restart', a === b); }
  click(D.querySelector('#viewSwitch button[data-view="builder"]')); await sleep(80); ok('the Builder is as it was: no group buttons, no locks, its own numbers', !D.querySelector('.ed-place,.elrow .lk') && !$('edRulh') && !D.querySelector('#pvMon.zoomed'));
  ok('nothing went wrong on the way', !errors.length, errors.slice(0, 4));
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  crashed: ' + (e.stack || e)); process.exit(1); });
