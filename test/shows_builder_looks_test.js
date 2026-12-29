// ONE SET OF DESIGNS: Builder's looks used in Shows, and Shows' designs saved as Builder looks.
//
// Checked here:
//   - a look as a theme: which of its layers a slide is drawn with, brand colors, docked and worn layers;
//   - it is chosen in every list of themes, for a presentation, for one slide, for a message;
//   - the outputs are sent each look once, and again when it changes; the relay keeps them for one that connects later;
//   - a screen with a look of its own, in place of the one on air; the choice in the Screens window; screen looks;
//   - the step that sets one screen, from a macro, and what it says where that screen isn't;
//   - Builder: which look is on Preview, that it was changed, Save, what that changes elsewhere, and taking it back;
//   - a slide's design saved as a look; a look copied as a theme; a look deleted while it is in use;
//   - a file to share brings the look along.
const fs = require('fs'), path = require('path'), http = require('http');
const { JSDOM } = require('jsdom');
const FILE = path.join(__dirname, '..', 'lt.html'), html = fs.readFileSync(FILE, 'utf8'), relay = require('../relay.js');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), errors = [], J = (x) => JSON.stringify(x);
const until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < (ms || 3000);) { if (f()) return true; await sleep(10); } return false; };
function boot(seed, url, o) {
  o = o || {}; const posts = [], es = [];
  const dom = new JSDOM(html, { url: url || 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} disconnect() {} };
      w.EventSource = class { constructor(u) { this.url = u; es.push(this); setTimeout(() => this.onopen && this.onopen(), 5); } close() { this.closed = true; } };
      w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = (m) => { (o.asked || []).push(m); return true; }; w.alert = (m) => errors.push('alert: ' + m);
      w.fetch = (u, q) => { u = String(u); let j = {}; if (/\/bin$/.test(u)) j = { files: [], dir: '/x' };
        if (/\/show$/.test(u) && q && q.method === 'POST') { const b = JSON.parse(q.body); posts.push(b); j = { ok: true }; const w2 = o.want && o.want(b); if (w2) j.want = w2; }
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(j), text: () => Promise.resolve(J(j)) }); };
      if (url) { Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { get() { return 1920; } }); Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', { get() { return 1080; } }); }
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
      w.console.error = (...a) => { const m = a.join(' ').slice(0, 300); if (!/getContext/.test(m)) errors.push(m); }; w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message));
      Object.keys(seed || {}).forEach(k => w.localStorage.setItem(k, typeof seed[k] === 'string' ? seed[k] : J(seed[k])));
    } });
  return { W: dom.window, D: dom.window.document, posts, es };
}
const lay = (id, type, o) => Object.assign({ id, type, name: id, visible: true, layer: 1, layout: { x: 100, y: 800, w: 800, h: 200 }, source: { kind: 'manual' }, content: { text: id }, box: { style: 'solid', fill1: '#101010' }, style: { text: { size: 60, color: '#FFEEAA', font: 'Georgia,serif' } }, anim: {} }, o);
const live = (id, type, o) => lay(id, type, Object.assign({ source: { kind: 'live' }, content: { text: '' } }, o));
const LOOKS = () => ({ folders: [{ id: 'f1', name: 'Sunday', items: [
  { id: 'red', name: 'Red bar', config: { theme: { accent: '#C81E3A' }, elements: [lay('rule', 'text', { box: { style: 'solid', fill1: '@accent' } }), live('words', 'text'), lay('hid', 'text', { visible: false }), live('onlypp', 'text', { source: { kind: 'live', feed: 'pp' } })] } },
  { id: 'pl', name: 'Plates', config: { elements: [live('verse', 'scripture'), live('line', 'text'), lay('chor', 'text', { ppMatch: 'G:Chorus' }), lay('tail', 'text', { vis: 'linked', visWith: 'verse' })] } }] },
  { id: 'f2', name: 'Youth', items: [{ id: 'yo', name: 'Neon', config: { elements: [live('neon', 'text', { box: { style: 'solid', fill1: '#00FFAA' } }), lay('corner', 'text', { vis: 'always', content: { text: 'YOUTH' } })] } }] }] });
const DOC = () => ({ v: 1, folders: [], playlists: [], themes: [{ id: 'th', name: 'White', color: '#FFFFFF' }], props: [], timers: [], audio: [], msgs: [{ id: 'ms', text: 'Blue Honda' }],
  pres: [{ id: 'pa', name: 'Song', kind: 'song', theme: '', groups: [{ id: 'g1', name: 'Verse 1', slides: [{ id: 'a1', text: 'one two' }, { id: 'a2', text: 'three' }] }, { id: 'g2', name: 'Chorus', slides: [{ id: 'a3', text: 'sing' }, { id: 'a4', text: 'own', layers: [live('mine', 'text'), lay('star', 'text')] }] }] },
    { id: 'pb', name: 'John 3', kind: 'scripture', theme: '', groups: [{ id: 'g3', name: '', slides: [{ id: 'b1', text: 'For God so loved the world\nJohn 3:16 KJV' }] }] }],
  macros: [{ id: 'm1', name: 'Youth night', steps: [{ do: 'sd', scr: 'proj', sn: 'Projector', d: 'l:yo', name: 'Neon' }] }, { id: 'm2', name: 'Far', steps: [{ do: 'sd', scr: 'x9', sn: 'Balcony', d: 'air' }] }, { id: 'm3', name: 'By name', steps: [{ do: 'sd', scr: 'zz', sn: 'lobby', d: 't:th' }] }, { id: 'm4', name: 'Stream', steps: [{ do: 'sd', scr: 'main', sn: 'OBS (main)', d: 'l:yo' }] }],
  screens: [{ id: 'main' }, { id: 'proj', name: 'Projector', kind: 'display', show: { lower: false, slides: 'theme', media: true, ann: true, props: true, msgs: true } }, { id: 'lob', name: 'Lobby', kind: 'display', show: { lower: false, slides: 'theme', media: true, ann: true, props: true, msgs: true } }, { id: 'stg', name: 'Stage', kind: 'display', role: 'stage' }] });
const page = (ui, o) => boot({ 'pplt.shows.v1': Object.assign(DOC(), o && o.doc && o.doc(DOC())), 'pplt.presets.v2': LOOKS(), 'pplt.view.v1': '"shows"', 'pplt.showsui.v1': Object.assign({ tab: 'library', pres: 'pa', sel: 'a1' }, ui) }, null, o);

const RED = (d) => { d.pres[0].theme = 'look:red'; return d; };

(async () => {
  const asked = [], { W, D, posts } = page({}, { asked }), T = W.ltShows; await sleep(450);
  const E = (s) => W.eval(s), $ = (id) => D.getElementById(id), all = (s, r) => [...(r || D).querySelectorAll(s)], click = (n, o) => n.dispatchEvent(new W.MouseEvent('click', Object.assign({ bubbles: true, detail: 1 }, o))), last = () => posts[posts.length - 1];
  const lbl = (b) => (b.querySelector('.lb,.lbl,.t') || b).textContent.replace(/^[\u2713\s]+/, ''), item = (t) => all('.ctx-it').filter(b => lbl(b) === t || lbl(b).startsWith(t)).pop(), pick = (n, v) => { n.value = v; n.dispatchEvent(new W.Event('change', { bubbles: true })); };
  const type = async (v) => { await until(() => D.querySelector('.lt-ask input')); const i = all('.lt-ask input').pop(); i.value = v; click(all('.lt-ask button.primary').pop()); await sleep(20); }, scr = (id) => T.doc().screens.find(s => s.id === id), pres = (id) => T.doc().pres.find(p => p.id === id), looks = () => JSON.parse(W.localStorage.getItem('pplt.presets.v2'));
  const names = (id, sl) => { W._i = id; W._s = sl; return E('lookDrawn(lookTheme(_i).slides[0].layers,_s).map(d=>d.id)').join(); };

  /* ---- a look, as a theme ---- */
  const red = E('lookTheme("look:red")');
  ok('A look is a theme with one design', red.id === 'look:red' && red.name === 'Red bar' && red.slides.length === 1 && red.lk === true); ok('...without what is hidden, or only ProPresenter\u2019s', red.slides[0].layers.map(d => d.id).join() === 'rule,words', red.slides[0].layers.map(d => d.id));
  ok('...its brand colors filled in, its words\u2019 font and color as the theme\u2019s', red.slides[0].layers[0].box.fill1 === '#C81E3A' && red.color === '#FFEEAA' && /Georgia/.test(red.font), [red.slides[0].layers[0].box.fill1, red.color, red.font]);
  ok('It is worked out once', E('lookTheme("look:red")===lookTheme("look:red")')); ok('One that isn\u2019t there is no theme', E('lookTheme("look:nope")') === null && E('lookTheme("look:")') === null && E('lookIdOf("th")') === '');
  ok('A line of a song is not drawn on the plate for verses, nor what goes with that', names('look:pl', { text: 'one two', group: 'Verse 1' }) === 'line', names('look:pl', { text: 'one two', group: 'Verse 1' })); ok('A verse is, with what goes with it', names('look:pl', { text: 'For God so loved the world\nJohn 3:16 KJV' }) === 'verse,line,tail', names('look:pl', { text: 'For God so loved the world\nJohn 3:16 KJV' })); ok('A layer for the chorus is on the chorus', /chor/.test(names('look:pl', { text: 'sing', group: 'Chorus' })));
  { W._l = [lay('card', 'name'), lay('dk', 'text', { dock: { on: true, to: 'card', x: 5, y: 6, w: 70, h: 80 } }), lay('pic', 'media', { attach: [{ to: 'card', src: 'bin:x.png', type: 'image' }] }), lay('dk2', 'text', { dock: { on: true, to: 'gone', x: 1, y: 1, w: 9, h: 9 } })]; const l = E('lookDrawn(_l,{text:"Ann"})'); ok('Docked to a layer that is there: beside it; to one that isn\u2019t: where it was', l[1].layout.x === 5 && l[1].layout.h === 80 && l[3].layout.x === 100, l.map(d => d.layout)); }

  /* ---- chosen like any theme; sent once ---- */
  T.go('pa', 0); await sleep(40); ok('With no look in use nothing is said of them', !('lks' in last()) && !('lkc' in last()), Object.keys(last()));
  click($('shTheme') || all('.sh-tb').find(b => /Theme/.test(b.textContent))); await sleep(20); ok('The Theme pop-up shows them as pictures', all('#shThLooks [data-theme]').map(b => b.dataset.theme).join() === 'look:red,look:pl,look:yo', all('.sh-pop [data-theme]').map(b => b.dataset.theme));
  click(D.querySelector('#shThLooks [data-theme="look:red"]')); await sleep(60); let p = last(); ok('Chosen for the presentation: what is up is drawn with it', pres('pa').theme === 'look:red' && p.slide.theme === 'look:red' && J(p.themes['look:red']) === J({ id: 'look:red', lk: 1 }), p.themes);
  ok('The outputs are sent the look with it, once', p.lkc && p.lkc.red && p.lkc.red.name === 'Red bar' && p.lks.red === p.lkc.red.h && p.lkc.red.cfg.elements.length === 4, Object.keys(p)); T.go('pa', 1); await sleep(40); p = last(); ok('...and only named after that', p.lks.red && !p.lkc, Object.keys(p));
  click(all('.sh-tb').find(b => /Theme/.test(b.textContent))); await sleep(20); click(all('#shThFor button')[1]); click(D.querySelector('#shThLooks [data-theme="look:yo"]')); await sleep(40); { const s = pres('pa').groups[0].slides; ok('For one slide only', s.filter(x => x.th === 'look:yo').length === 1 && pres('pa').theme === 'look:red', s.map(x => x.th)); }
  { const f = E('[].concat(...document.querySelectorAll(".sh-tile"))').length; ok('The slides are drawn', f > 0); }
  { const s = all('#shProps select, .sh-side select, select').find(x => [...x.options].some(o => o.value === 'look:pl')); ok('They are in the presentation\u2019s own list, by folder', !s || all('optgroup', s).map(g => g.label).join() === 'Builder looks: Sunday,Builder looks: Youth', s && all('optgroup', s).map(g => g.label)); }

  /* ---- a message drawn with one ---- */
  { const drawn = E('(()=>{ const o=[]; msgLayers(o,[{id:"q",text:"Hello",th:"look:yo",pos:"top"}]); return o; })')(); ok('A message is drawn with its layers', drawn.length === 2 && drawn.some(d => d.content.text === 'Hello') && drawn.some(d => d.content.text === 'YOUTH'), drawn.map(d => [d.id, d.content.text])); }

  /* ---- a screen with a look of its own ---- */
  click($('shScrBtn')); await sleep(60); const pic = (id) => click(D.querySelector('.sh-pic[data-scr="' + id + '"]')), sel = () => $('shScrShow'); pic('proj'); await sleep(20);
  ok('What a screen shows is one choice', sel().value === 'song' && [...sel().options].map(o => o.value).join() === 'air,song,lyrics,off,t:th,l:red,l:pl,l:yo', [...sel().options].map(o => o.value)); pick(sel(), 'l:red'); await sleep(40);
  ok('One of Builder\u2019s looks, for this screen only', scr('proj').look === 'red' && scr('proj').show.lower === true && scr('proj').show.slides === 'auto' && !scr('lob').look && sel().value === 'l:red', scr('proj')); ok('...and it says so to the outputs', last().lks.red && last().screens.find(s => s.id === 'proj').look === 'red'); ok('There is a way to change it', $('shScrEdit').textContent === 'Edit in Builder');
  pick(sel(), 't:th'); await sleep(20); ok('Slides full screen in a theme', scr('proj').show.slides === 'theme' && scr('proj').theme === 'th' && scr('proj').show.lower === false && !('look' in scr('proj')), scr('proj')); pick(sel(), 'off'); await sleep(20); ok('No slides', scr('proj').show.slides === 'off' && sel().value === 'off'); pick(sel(), 'air'); await sleep(20); ok('The look on air', scr('proj').show.lower === true && scr('proj').show.slides === 'auto' && sel().value === 'air');
  pic('main'); await sleep(20); ok('The stream shows the look you take: it has no other', ![...sel().options].some(o => /^l:/.test(o.value))); W._n = { id: 'main', look: 'red' }; ok('...not even from a file', !('look' in E('normScreen(_n)'))); pic('stg'); await sleep(20); ok('A stage screen has its own choices', !sel());
  // screen looks remember it
  pic('proj'); await sleep(20); pick(sel(), 'l:yo'); await sleep(20); const setNow = E('0') || JSON.parse(J(scr('proj'))); click($('shSlkAdd')); await sleep(20); { const i = $('shAskT'); i.value = 'Youth'; click(all('.lt-ask button.primary').pop()); await sleep(30); }
  const slk = T.doc().slooks[0]; ok('A saved screen look keeps it', slk && slk.set.proj.look === 'yo' && !('look' in slk.set.main), slk); click(D.querySelector('[data-slk="r:full"]')); await sleep(30); ok('A ready-made one takes it off', !scr('proj').look && scr('proj').show.slides === 'theme'); click(D.querySelector('[data-slk="' + slk.id + '"]')); await sleep(30); ok('...and yours puts it back', scr('proj').look === 'yo' && D.querySelector('[data-slk="' + slk.id + '"]').classList.contains('on'), setNow.look);
  click(D.querySelector('[data-slk="r:full"]')); await sleep(20); click(all('.lt-ask .df button, .sh-dlg button').filter(b => b.textContent === 'Done').pop()); await sleep(20);

  /* ---- one screen, from a macro ---- */
  const run = async (id) => { T.macro ? T.macro(id) : E('0'); await sleep(60); }, toast = () => ($('shToast') || {}).textContent || '';
  if (T.macro) { await run('m1'); ok('A macro sets one screen', scr('proj').look === 'yo' && !scr('lob').look, scr('proj')); await run('m3'); ok('...found by its name', scr('lob').theme === 'th' && scr('lob').show.slides === 'theme'); await run('m2'); ok('A screen that isn\u2019t here is named', /no screen called .Balcony/.test(toast()), toast()); await run('m4'); ok('...and the stream isn\u2019t given one', /stream shows the look you take/.test(toast()) && !scr('main').look, toast()); }
  else ok('A macro can be run from here', false, Object.keys(T).join());
  { W._d = { do: 'sd', scr: 'proj', sn: 'Projector', d: 'x' }; ok('A step with nonsense in it is left out', E('normStep(_d)') === null); }

  /* ---- Builder: the look on Preview ---- */
  E('0'); click(all('#viewSwitch button')[0]); await sleep(30); click(all('.stab').find(b => /Looks/.test(b.textContent))); await sleep(30); click(all('.preset .pn').find(n => n.textContent === 'Neon')); await sleep(260);
  ok('Builder says which look is on Preview', !$('pvLook').hidden && $('pvLookName').textContent.trim() === 'Neon' && !$('pvLookSave'), $('pvLook').textContent); click(all('.stab').find(b => /Layers/.test(b.textContent))); await sleep(20);
  const nm = all('#panels input[type=text]').find(i => i.value === 'neon'); nm.value = 'Glow'; nm.dispatchEvent(new W.Event('input', { bubbles: true })); nm.dispatchEvent(new W.Event('change', { bubbles: true })); await sleep(260); ok('...and that it was changed', /Changed/.test($('pvLook').textContent) && !!$('pvLookSave'), $('pvLook').textContent);
  const n0 = posts.length, h0 = last().lks.yo; click($('pvLookSave')); await sleep(200); ok('Save keeps it, under the same name', looks().folders[1].items[0].id === 'yo' && looks().folders[1].items[0].config.elements[0].name === 'Glow' && !$('pvLookSave')); p = last(); ok('...and the screen that has it gets the new one', posts.length > n0 && p.lks.yo !== h0 && p.lkc && p.lkc.yo && p.lkc.yo.cfg.elements[0].name === 'Glow', [h0, p.lks]);
  ok('It says where else it changed', /1 screen/.test(D.querySelector('.tb-cap').textContent), D.querySelector('.tb-cap').textContent); click($('pvLookName')); await sleep(20); ok('The name opens what can be done with it', !!item('Save as a new look') && !!item('Undo the last save') && !!item('Show it on')); click(item('Undo the last save')); await sleep(200); ok('A save can be taken back', looks().folders[1].items[0].config.elements[0].name === 'neon' && !!$('pvLookSave'));
  click($('pvLookName')); await sleep(20); click(item('Save as a new look')); await type('Neon two'); await sleep(240); { const f = looks().folders[1].items; ok('Saved as a new one, that one is on Preview', f.length === 2 && f[1].name === 'Neon two' && f[1].id !== 'yo' && $('pvLookName').textContent.trim() === 'Neon two', f.map(x => x.name)); }

  /* ---- the other way: Shows' designs as looks ---- */
  click(all('#viewSwitch button')[1]); await sleep(40); const tile = D.querySelector('.sh-tile[data-slide="a4"]') || D.querySelector('[data-slide="a4"]'); tile.dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, clientX: 5, clientY: 5 })); await sleep(20); { const kp = item('Use it in Builder, or keep it'); kp.dispatchEvent(new W.MouseEvent('mouseenter', { bubbles: false })); await sleep(160); } click(item('Save as a Builder look')); await type('From the chorus'); await sleep(80);
  { const f = looks().folders.find(x => x.name === 'From Shows'), c = f && f.items[0]; ok('A slide\u2019s design is saved among Builder\u2019s looks', c && c.name === 'From the chorus' && c.config.elements.map(d => d.name).join() === 'mine,star' && !c.config.conn, f); }
  T.themes ? T.themes('look:yo') : click(all('.sh-tb').find(b => /Theme/.test(b.textContent))); await sleep(20); if (!T.themes) { click($('shThEdit')); await sleep(30); } click(all('.sh-dlg [data-look="yo"]')[0]); await sleep(20); ok('The Themes window has them too, and says who uses one', /Used by/.test(D.querySelector('.lkf').textContent) && !!$('shThLkEdit'), D.querySelector('.lkf') && D.querySelector('.lkf').textContent);
  click($('shThLkCopy')); await sleep(30); { const t = T.doc().themes.slice(-1)[0]; ok('Copied as a theme of its own', t.name === 'Neon' && !/^look:/.test(t.id) && t.slides[0].layers.length === 2 && !t.lk, t && t.name); } click(all('.sh-dlg button').filter(b => b.textContent === 'Done').pop()); await sleep(20);

  /* ---- deleted while in use ---- */
  await run('m1'); click(all('#viewSwitch button')[0]); await sleep(20); click(all('.stab').find(b => /Looks/.test(b.textContent))); await sleep(30); const row = all('.preset').find(r => r.querySelector('.pn').textContent === 'Neon'); asked.length = 0; click(all('button', row).pop()); await sleep(200);
  ok('Deleting one says where it is used', /used by 1 screen/i.test(asked[0] || ''), asked[0]); ok('...and the screens stop asking for it', !(last().lks || {}).yo, last().lks); click(all('#viewSwitch button')[1]); await sleep(30); click($('shScrBtn')); await sleep(40); pic('proj'); await sleep(20); ok('The screen says it was deleted', /deleted/.test(sel().selectedOptions[0].textContent)); click(all('.sh-dlg button').filter(b => b.textContent === 'Done').pop());

  /* ---- an output page ---- */
  const cfg = (els, o) => Object.assign({ elements: els, conn: { host: '', port: 0 }, theme: {}, out: {} }, o), SCR = DOC().screens, st = (o) => Object.assign({ v: 1, seq: 5, at: 1, src: 'shows', tx: null, bg: null, ann: null, props: [], msgs: [], timers: [], themes: {}, slide: { id: 'a1', text: 'Hello there', group: 'Verse 1', label: '', theme: '' }, screens: SCR.map(s => s.id === 'proj' ? Object.assign({}, s, { look: 'yo', show: Object.assign({}, s.show, { lower: true, slides: 'auto' }) }) : s) }, o);
  const CON = LOOKS(), one = (id) => [].concat(...CON.folders.map(f => f.items)).find(x => x.id === id), full = (id, h) => ({ [id]: { h, name: one(id).name, cfg: one(id).config } }), PROG = cfg([lay('prog', 'text', { vis: 'always', content: { text: 'PROGRAM' } })]);
  const out = async (q, s, prog) => { const o = boot({}, 'http://localhost:7777/output' + q); await sleep(120); o.say = async (m) => { o.es[o.es.length - 1].onmessage({ data: J(m) }); await sleep(110); }; o.txt = () => o.D.getElementById('output-root').textContent.replace(/\s+/g, ' '); await o.say({ type: 'program', cfg: prog || PROG }); if (s) await o.say({ type: 'show', state: s }); return o; };
  { const o = await out('?screen=proj', st({ lks: { yo: 'h1' }, lkc: full('yo', 'h1') })); ok('That screen shows its own look, not the one on air', /YOUTH/.test(o.txt()) && /Hello there/.test(o.txt()) && !/PROGRAM/.test(o.txt()), o.txt()); const m = await out('', st({ lks: { yo: 'h1' }, lkc: full('yo', 'h1') })); ok('...and the stream the one on air', /PROGRAM/.test(m.txt()) && !/YOUTH/.test(m.txt()), m.txt());
    await o.say({ type: 'show', state: st({ seq: 6, lks: { yo: 'h1' }, slide: { id: 'a2', text: 'Second', group: '', label: '', theme: '' } }) }); ok('The next slide needs only its name', /Second/.test(o.txt()) && /YOUTH/.test(o.txt()), o.txt());
    const c2 = full('yo', 'h2'); c2.yo.cfg.elements[1].content.text = 'TEENS'; await o.say({ type: 'show', state: st({ seq: 7, lks: { yo: 'h2' }, lkc: c2 }) }); ok('Changed, it changes there', /TEENS/.test(o.txt()) && !/YOUTH/.test(o.txt()), o.txt());
    await o.say({ type: 'program', cfg: Object.assign({}, PROG, { _take: 9 }) }); ok('A Take leaves it alone', /TEENS/.test(o.txt()) && !/PROGRAM/.test(o.txt()), o.txt()); await o.say({ type: 'show', state: st({ seq: 8 }) }); ok('Deleted, the look on air is there again', /PROGRAM/.test(o.txt()) && !/TEENS/.test(o.txt()), o.txt()); }
  { const sl = { id: 'a1', text: 'Hello there', group: 'Verse 1', label: '', theme: 'look:red' }, o = await out('?screen=lob', st({ slide: sl, themes: { 'look:red': { id: 'look:red', lk: 1 } }, lks: { red: 'r1' } })); ok('A look that hasn\u2019t come yet: the slide is up all the same', /Hello there/.test(o.txt()), o.txt());
    await o.say({ type: 'show', state: st({ slide: sl, themes: { 'look:red': { id: 'look:red', lk: 1 } }, lks: { red: 'r1' }, lkc: full('red', 'r1') }) }); ok('...and drawn with it as soon as it has', /rule/.test(o.txt()) && /Hello there/.test(o.txt()), o.txt()); }

  /* ---- the relay ---- */
  const srv = relay.createServer(FILE, {}); await new Promise(r => srv.listen(0, '127.0.0.1', r)); const port = srv.address().port;
  const post = (b) => new Promise(r => { const q = http.request({ host: '127.0.0.1', port, path: '/show', method: 'POST', headers: { 'content-type': 'application/json' } }, (x) => { let t = ''; x.on('data', d => { t += d; }); x.on('end', () => r(JSON.parse(t))); }); q.end(J(b)); });
  const hear = () => new Promise(r => { const got = [], q = http.get({ host: '127.0.0.1', port, path: '/events?role=output' }, (x) => { let t = ''; x.on('data', d => { t += d; for (let i; (i = t.indexOf('\n\n')) >= 0; t = t.slice(i + 2)) if (/^data: /.test(t)) got.push(JSON.parse(t.slice(6, i))); }); }); q.on('error', () => {}); setTimeout(() => r({ got, stop: () => q.destroy() }), 150); });
  let a = await post({ v: 1, seq: 1, lks: { yo: 'h1' } }); ok('A look it hasn\u2019t got is asked for', a.ok && J(a.want) === '["yo"]', a); a = await post({ v: 1, seq: 2, lks: { yo: 'h1' }, lkc: full('yo', 'h1') }); ok('...once', a.ok && !a.want, a); a = await post({ v: 1, seq: 3, lks: { yo: 'h1' } }); ok('It keeps it', a.ok && !a.want);
  let h = await hear(), s = h.got.find(m => m.type === 'show'); ok('A screen that connects later is given it with the slide', s && s.state.seq === 3 && s.state.lkc && s.state.lkc.yo.h === 'h1' && s.state.lkc.yo.cfg.elements.length === 2, s && Object.keys(s.state)); await post({ v: 1, seq: 4, lks: { yo: 'h1' } }); await sleep(60); s = h.got.filter(m => m.type === 'show').pop(); ok('...and after that only its name', s.state.seq === 4 && !s.state.lkc); a = await post({ v: 1, seq: 5, lks: { yo: 'h2' } }); ok('A newer one is asked for', J(a.want) === '["yo"]'); h.stop();
  for (let i = 0; i < 60; i++) await post({ v: 1, seq: 10 + i, lks: { ['k' + i]: 'h' }, lkc: { ['k' + i]: { h: 'h', name: '', cfg: { elements: [] } } } }); a = await post({ v: 1, seq: 99, lks: { k0: 'h', k59: 'h' } }); ok('It doesn\u2019t keep them for ever', J(a.want) === '["k0"]', a); if (srv.closeAllConnections) srv.closeAllConnections(); srv.close();
  { let n = 0; const c = page({}, { doc: RED, want: (b) => (b.lks && !b.lkc && !n++ ? Object.keys(b.lks) : null) }); await sleep(450); c.W.ltShows.go('pa', 0); await sleep(60); const k = c.posts.length; c.W.ltShows.go('pa', 1); await sleep(80); ok('A relay that has started again is sent it again', c.posts.length === k + 2 && !c.posts[k].lkc && !!c.posts[k + 1].lkc && c.posts[k + 1].seq === c.posts[k].seq, c.posts.slice(k).map(x => [x.seq, !!x.lkc])); }

  /* ---- a file to share ---- */
  { const A = page({}, { doc: RED }); await sleep(450); const d = JSON.parse(J(A.W.ltShows.share.of(['pa']).doc)); ok('A file to share has the look a song is drawn with, and no other', d.looks && d.looks.map(x => x.id).join() === 'red' && d.looks[0].name === 'Red bar', d.looks); const e = JSON.parse(J(A.W.ltShows.share.of(['pb']).doc)); ok('...and none when none is used', !('looks' in e)); }

  ok('No errors', !errors.length, errors.slice(0, 5)); console.log('SHOWS BUILDER LOOKS RESULT  pass=' + pass + '  fail=' + fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL** it stopped: ' + (e && e.stack || e)); process.exit(1); });
