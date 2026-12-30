// THE MENUS AT THE TOP: what the console puts in them (lt.html, mnTree) and what the app makes of it (menus.js).
//
// Checked here, without Electron:
//   - the console's message is checked: a made-up name, a role, a key or a shape that isn't allowed never gets in;
//   - copy, paste, Quit and About are always there, on both systems; keys follow each system's rule;
//   - what is on or applies changes in place, and a choice goes back as nothing but its name;
//   - every line the console sends gets through, has its own name, and does what it says;
//   - nothing runs before signing in, or behind an open window of the app, but what may;
//   - an app from before the menus, and a browser: the mark at the top left has the same list.
const fs = require('fs'), path = require('path'), { JSDOM } = require('jsdom'), MN = require('../menus');
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
let pass = 0, fail = 0; const errors = [], J = JSON.stringify, ok = (n, c, x) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || x === undefined ? '' : '   -> ' + J(x))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < (ms || 5000);) { let x = false; try { x = await f(); } catch (e) {} if (x) return true; await sleep(10); } return false; };
const flat = (l, o) => { o = o || []; l.forEach(n => { if (n && n !== '-') { o.push(n); if (n.sub) flat(n.sub, o); if (n.submenu) flat(n.submenu, o); } }); return o; };
const lines = (t) => flat(t.app).concat(...t.menus.map(m => flat(m.items)));

// just enough of Electron: a menu that can be asked for its lines by id
function electron() {
  const E = { set: 0, hear: {}, bar: null };
  E.Menu = { buildFromTemplate: (t) => ({ t, getMenuItemById: (id) => flat(t).find(x => x.id === id) || null }), setApplicationMenu: (m) => { E.set++; E.bar = m; } };
  E.ipcMain = { on: (k, f) => { E.hear[k] = f; } }; return E;
}
function shell(platform) {
  const e = electron(), sent = [], did = [], wc = { send: (...a) => sent.push(a) }; ['undo', 'redo', 'copy', 'paste', 'selectAll', 'cut', 'delete'].forEach(k => { wc[k] = () => did.push(k); });
  const win = { isDestroyed: () => false, webContents: wc }, s = { e, sent, did, wc, win, opened: 0 };
  s.api = MN.install(e, { platform, win: () => s.win, open: () => s.opened++, about: () => did.push('about'), update: () => did.push('update'), copyurl: () => did.push('copyurl'), output: () => did.push('output') });
  s.say = (t, from) => e.hear['menu:set']({ sender: from || wc }, typeof t === 'string' ? t : J(t)); s.get = (id) => e.bar.getMenuItemById(id); s.top = () => e.bar.t.map(m => m.label);
  s.roles = () => flat(e.bar.t).map(x => x.role).filter(Boolean); s.pick = (id, byKey) => { const m = s.get(id); m.click(m, win, { triggeredByAccelerator: !!byKey }); }; return s;
}
const tree = (items, more) => Object.assign({ app: [], menus: [{ name: 'file', label: 'File', items }] }, more);

(async () => {
  /* ---- the message is checked ---- */
  ok('Not a message: nothing', [null, 5, 'x', '{', '[]', {}, { menus: [] }, { menus: [{ name: 'evil', label: 'x', items: [] }] }].every(x => MN.clean(x) === null));
  ok('...and one that is far too long', MN.clean(' '.repeat(700000)) === null);
  { const c = MN.clean(tree([{ name: 'a.b', label: 'One' }, { name: 'a.b', label: 'Again' }, { name: 'A B', label: 'Bad name' }, { name: '__proto__', label: 'Bad' }, { label: 'No name' }, { name: 'c', label: '' }, { name: 'app:quit', label: 'Not one of the app\'s' }, { name: 'app:update', label: 'Fine' }, { role: 'quit' }, { role: 'services' }, { role: 'reload' }, 7, null]));
    ok('Only lines with a proper name of their own, and roles that are allowed', J(c.menus[0].items) === J([{ name: 'a.b', label: 'One' }, { name: 'app:update', label: 'Fine' }, { role: 'reload' }]), c.menus[0].items); }
  { const c = MN.clean(tree(['-', '-', { name: 'a', label: 'A\n\u0007B', key: 'CmdOrCtrl+Shift+N', on: true, kind: 'check' }, '-', '-', { name: 'b', label: 'B', key: 'javascript:1', kind: 'evil', alt: 'reload', click: 'x', accelerator: 'F1' }, '-']));
    ok('Keys, ticks and words are tidied; anything else is dropped', J(c.menus[0].items) === J([{ name: 'a', label: 'A  B', key: 'CmdOrCtrl+Shift+N', kind: 'check', on: true }, '-', { name: 'b', label: 'B' }]), c.menus[0].items); }
  { let deep = { name: 'z', label: 'z' }; for (let i = 0; i < 12; i++) deep = { name: 'd' + i, label: 'd', sub: [deep] }; ok('Not deeper than a menu can be used', flat(MN.clean(tree([deep])).menus[0].items).length <= 5);
    ok('Not longer than it can be either', flat(MN.clean(tree(Array.from({ length: 5000 }, (_, i) => ({ name: 'n' + i, label: 'n' })))).menus[0].items).length <= 1600); }

  /* ---- what the app itself adds ---- */
  const mac = shell('darwin'), pc = shell('win32');
  ok('Before the console speaks there is a menu bar already (Mac)', J(mac.top()) === J(['Lower Thirds Engine', 'File', 'Edit', 'View', 'Window', 'Help']), mac.top());
  ok('...and on Windows, where Quit is in File', J(pc.top()) === J(['File', 'Edit', 'View', 'Window', 'Help']) && pc.e.bar.t[0].submenu.some(x => x.role === 'quit' && x.label === 'Exit'), pc.top());
  const must = ['cut', 'copy', 'paste', 'selectAll', 'undo', 'redo', 'quit', 'minimize']; ok('Copy, paste, undo and Quit are there on both', [mac, pc].every(s => must.every(r => s.roles().includes(r))), [mac.roles(), pc.roles()]);
  [mac, pc].forEach(s => s.say(tree([{ name: 'f.new', label: 'New' }]))); ok('...whatever the console leaves out', [mac, pc].every(s => must.every(r => s.roles().includes(r)) && s.get('app:about') && s.get('app:update') && s.get('f.new')));
  ok('macOS: Services, Hide, Hide Others and Show All as in every app', ['services', 'hide', 'hideOthers', 'unhide'].every(r => mac.roles().includes(r)) && !pc.roles().includes('services'));

  /* ---- keys ---- */
  { const t = tree([{ name: 'k.n', label: 'New', key: 'CmdOrCtrl+N' }, { name: 'k.f1', label: 'Clear & Go', key: 'F1' }]); [mac, pc].forEach(s => s.say(t));
    ok('macOS: a key with Command is the menu\'s; F1 stays the console\'s, and is only named', mac.get('k.n').accelerator === 'CmdOrCtrl+N' && mac.get('k.n').registerAccelerator === undefined && !mac.get('k.f1').accelerator && mac.get('k.f1').label === 'Clear && Go  (F1)', mac.get('k.f1'));
    ok('Windows: every key is shown, none is taken from the console', ['k.n', 'k.f1'].every(k => pc.get(k).accelerator && pc.get(k).registerAccelerator === false)); }

  /* ---- a choice goes back by name; ticks change in place ---- */
  { const t = (on, off) => tree([{ name: 'v.bin', label: 'Media Drawer', kind: 'check', on }, { name: 'v.go', label: 'Go', off }, { name: 'e.copy', label: 'Copy Slide', key: 'CmdOrCtrl+C', alt: 'copy' }]); mac.say(t(false, true)); const n = mac.e.set;
    ok('What is off cannot be chosen', mac.get('v.go').enabled === false && mac.get('v.bin').checked === false); mac.say(t(true, false)); ok('Only what is on or applies changed: the bar is not built again', mac.e.set === n && mac.get('v.bin').checked === true && mac.get('v.go').enabled === true);
    const m = mac.get('v.bin'); m.checked = false; mac.pick('v.bin'); ok('A click sends the name, and the tick waits for the console', J(mac.sent.pop()) === J(['menu:run', 'v.bin', false]) && m.checked === true);
    mac.pick('e.copy', true); ok('\u2318C the console left alone: copies the text that is picked', mac.did.pop() === 'copy' && !mac.sent.length); mac.pick('e.copy'); ok('...from the menu it is the slide', mac.sent.pop()[1] === 'e.copy');
    mac.say(tree([{ name: 'evil', label: 'Evil' }]), { other: 1 }); ok('Only the console\'s own window is listened to', !mac.get('evil')); mac.say('{"menus":7}'); ok('...and only when it makes sense', !!mac.get('v.bin'));
    ['app:about', 'app:update'].forEach(k => mac.pick(k)); ok('About and updates are the app\'s own', J(mac.did.splice(0)) === J(['about', 'update']) && !mac.sent.length); mac.win = null; mac.pick('v.go'); ok('With the window closed (Mac) a choice opens it', mac.opened === 1 && !mac.sent.length); }

  /* ---- the console's own lines ---- */
  const PRES = [{ id: 'pa', name: 'Song & Dance', kind: 'song', groups: [{ id: 'g1', name: 'Verse 1', slides: [{ id: 'a1', text: 'first words' }, { id: 'a2', text: 'second words' }] }] }, { id: 'pb', name: 'Other', kind: 'song', groups: [{ id: 'g2', name: 'Verse 1', slides: [{ id: 'b1', text: 'more' }] }] }];
  const boot = async (o) => {
    const S = { trees: [], run: null, copied: [] }, dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
      w.LT_PP_HOME = null; w.LT_SIGNIN = false; w.ResizeObserver = class { observe() {} disconnect() {} }; w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      if (o.pc) Object.defineProperty(w.navigator, 'platform', { value: 'Win32' }); else Object.defineProperty(w.navigator, 'platform', { value: 'MacIntel' });
      w.confirm = () => false; w.alert = () => {}; w.requestAnimationFrame = (c) => setTimeout(c, 0); w.ltDesktop = { isDesktop: true, platform: o.pc ? 'win32' : 'darwin', displays: { list: () => Promise.resolve([{ id: 1, label: 'Mac', width: 1512, height: 982, primary: true }, { id: 2, label: 'Hall', width: 1920, height: 1080 }]), open: () => Promise.resolve({ ok: true }), close: () => Promise.resolve({ ok: true }), onChange: () => {} } }; if (o.menu) w.ltDesktop.menu = { set: (t) => S.trees.push(t), onRun: (f) => { S.run = f; } };
      Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: (t) => { S.copied.push(t); return Promise.resolve(); }, readText: () => Promise.resolve('') }, configurable: true });
      w.fetch = async (u) => { u = String(u); let j = {}; if (/\/bin$/.test(u)) j = { files: [], dir: '/x' }; if (/\/status$/.test(u)) j = { screens: {}, outputs: 0 }; return { ok: true, status: 200, json: () => Promise.resolve(j), text: () => Promise.resolve(J(j)) }; };
      w.HTMLCanvasElement.prototype.getContext = function () { return new Proxy({ measureText: () => ({ width: 100 }), createLinearGradient: () => ({ addColorStop() {} }) }, { get: (q, k) => (k in q ? q[k] : () => {}), set: () => true }); };
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; }; ['play', 'pause', 'load'].forEach(k => { w.HTMLMediaElement.prototype[k] = () => Promise.resolve(); });
      w.console.error = (...a) => { const m = a.join(' ').slice(0, 300); if (!/getContext/.test(m)) errors.push(m); }; w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message));
      const seed = { 'pplt.view.v1': 'shows', 'pplt.shows.v1': J({ v: 1, folders: [], themes: [], props: [], msgs: [], timers: [], macros: [], playlists: [{ id: 'l1', name: 'Sunday', items: [{ id: 'i1', pres: 'pa' }] }], pres: PRES, screens: [{ id: 'main', name: 'Stream' }, { id: 'hall', name: 'Hall', kind: 'display', dest: { display: '2' } }] }) };
      Object.keys(seed).forEach(k => w.localStorage.setItem(k, seed[k]));
    } }), W = dom.window, D = W.document; W.document.hasFocus = () => !S.away; await until(() => W.ltShows && W.ltShows.doc()); await sleep(450);
    return Object.assign(S, { dom, W, D, $: (i) => D.getElementById(i), E: (s) => W.eval(s), last: () => JSON.parse(S.trees[S.trees.length - 1]), press: (k, x) => (D.activeElement || D.body).dispatchEvent(new W.KeyboardEvent('keydown', Object.assign({ key: k, code: /^[a-z]$/i.test(k) ? 'Key' + k.toUpperCase() : /^\d$/.test(k) ? 'Digit' + k : '', bubbles: true, cancelable: true }, x))) });
  };
  const A = await boot({ menu: true }), T = () => A.W.ltShows, fresh = async () => { A.W.dispatchEvent(new A.W.Event('focus')); await sleep(90); return A.last(); }, find = (t, name) => lines(t).find(x => x.name === name);
  await until(() => A.trees.length); let t = await fresh(); ok('The console says what is in the menus', J(t.menus.map(m => m.label)) === J(['File', 'Edit', 'Presentation', 'Screens', 'View', 'Window', 'Help']), t.menus.map(m => m.label));
  { const raw = lines(t), c = MN.clean(J(t)), got = lines(c), miss = raw.filter(x => x.name && !got.some(y => y.name === x.name)); ok('Every line gets through the check (' + raw.length + ')', raw.length > 90 && got.length === raw.length && !miss.length, miss.slice(0, 5));
    const keys = raw.filter(x => x.key), lost = keys.filter(x => !got.find(y => y.name === x.name).key); ok('...with its key (' + keys.length + '), and no key is on two lines', !lost.length && new Set(keys.map(x => x.key)).size === keys.length, [lost, keys.map(x => x.key)]);
    ok('...and every line has words that fit', raw.every(x => x.role || x.label.length <= 90 && /\S/.test(x.label))); const set = find(t, 'set').sub.filter(x => x.name && x.name !== 'set.open'), all = [].concat(...set.map(x => x.sub || [x])); ok('Settings has all its pages, no more than thirteen lines at once', all.length >= 18 && all.every(x => /^set\./.test(x.name)) && set.length <= 13, [set.length, all.length]); }
  mac.win = { isDestroyed: () => false, webContents: mac.wc }; mac.say(t); pc.say(t); ok('The Mac\'s bar, as in every app: its own menu first', J(mac.top()) === J(['Lower Thirds Engine', 'File', 'Edit', 'Presentation', 'Screens', 'View', 'Window', 'Help']), mac.top());
  ok('Windows: the same menus; Settings is in File', J(pc.top()) === J(['File', 'Edit', 'Presentation', 'Screens', 'View', 'Window', 'Help']) && flat(pc.e.bar.t[0].submenu).some(x => x.id === 'set.open'), pc.top());
  ok('F1 is named beside Clear All, not taken', mac.get('clear.all').label === 'Clear Everything  (F1)' && !mac.get('clear.all').accelerator, mac.get('clear.all'));

  const doc = () => T().doc(), run = async (n) => { A.run(n, false); await sleep(60); return fresh(); };
  ok('What is on has a tick', find(t, 'view.shows').on === true && find(t, 'view.builder').on === false); t = await run('view.builder'); ok('View, Builder: goes there, and the tick with it', A.D.querySelector('#viewSwitch button.on, #viewSwitch button[aria-pressed="true"]').textContent.trim() === 'Builder' && find(t, 'view.builder').on === true);
  { const top = t.menus.map(m => [m.label, m.items.filter(x => x !== '-').length]); ok('No menu is longer than fifteen lines', top.every(x => x[1] <= 15), top); }
  t = await run('view.tab.timers'); ok('A tab at the right, from Builder: Shows opens at it', find(t, 'view.shows').on && find(t, 'view.tab.timers').on, [find(t, 'view.shows'), find(t, 'view.tab.timers')]);
  { const was = find(t, 'view.bin').on; t = await run('view.bin'); ok('Media Drawer opens and closes', find(t, 'view.bin').on === !was); await run('view.bin'); }
  t = await run('view.slides.table'); ok('Slides as a table', T().ui().view === 'table' && find(t, 'view.slides.table').on); await run('view.slides.grid');
  { const n = doc().pres.length; await run('file.pres'); ok('New Presentation makes one', doc().pres.length === n + 1, doc().pres.length); [...A.D.querySelectorAll('.lt-ask button')].filter(b => /^Create$/.test(b.textContent.trim())).forEach(b => b.click()); await sleep(30); if (A.D.activeElement !== A.D.body) { A.press('Escape'); A.D.activeElement.blur(); await sleep(30); } }
  { const c = find(await fresh(), 'edit.undo'); ok('Then Undo applies', c && !c.off, c); await run('edit.undo'); ok('...and takes it back', doc().pres.length === 2, doc().pres.map(p => p.name)); t = await fresh(); ok('...and Redo applies', !find(t, 'edit.redo').off); }
  { const s = () => doc().screens.find(x => x.id === 'hall').on, was = !!s(); t = await run('scr.room'); ok('Room Screens turns them on and off', !!s() !== was && find(t, 'scr.room').on === !was, [was, s()]); await run('scr.room'); }
  t = await run('set.keys'); ok('Settings, Keys: that page', !!A.$('setBox') && A.D.querySelector('#pfNav [aria-current],#pfNav .on').dataset.page === 'keys'); ok('While a window is open, what is behind it cannot be chosen', find(t, 'file.pres').off && find(t, 'scr.room').off && find(t, 'edit.find').off);
  ok('...clearing, copy and Settings still can', !find(t, 'clear.all').off && !find(t, 'clear.slide').off && !find(t, 'set.obs').off && lines(t).some(x => x.role === 'copy')); { const n = doc().pres.length; await run('file.pres'); ok('...and a name sent all the same does nothing', doc().pres.length === n); }
  await run('set.obs'); ok('Another page from the menu: the same window', A.D.querySelector('#pfNav [aria-current],#pfNav .on').dataset.page === 'obs' && A.D.querySelectorAll('#setBox').length === 1); A.press('Escape'); await sleep(40); ok('Escape closes it', !A.$('setBox'));
  { const u = J(T().ui()), d = J(doc()); ['', 'nope', '__proto__', 'constructor', 'toString', 'clear', 'set', 5, null, { a: 1 }, 'x'.repeat(500)].forEach(x => A.run(x, false)); await sleep(60); ok('A name that isn\'t in the list does nothing', J(T().ui()) === u && J(doc()) === d); }

  /* ---- keys the page has ---- */
  { A.run('file.pres', true); await sleep(40); ok('A key the page has seen is not run again by the menu', doc().pres.length === 2); A.away = true; A.run('view.names', true); await sleep(40); A.away = false; t = await fresh(); ok('...unless the page did not have it', find(t, 'view.names').on === false); await run('view.names'); }
  { A.press('1', { metaKey: true }); await sleep(40); const on = !!doc().screens.find(x => x.id === 'hall').on; A.press('1', { metaKey: true }); await sleep(40); ok('\u23181 is the room screens', on !== !!doc().screens.find(x => x.id === 'hall').on); }
  { A.press('1', { metaKey: true, altKey: true }); await sleep(60); ok('\u2325\u23181 opens Screens', !!A.D.querySelector('.sh-dlg .sh-pic')); const n = doc().pres.length; A.press('n', { metaKey: true }); await sleep(40); ok('...and behind it \u2318N does nothing', doc().pres.length === n); [...A.D.querySelectorAll('.lt-ask .df button')].filter(b => /Cancel|Done|Close/.test(b.textContent)).forEach(b => b.click()); await sleep(40); }
  { const i = A.D.createElement('input'); i.value = 'abc'; A.D.body.append(i); i.focus(); t = await fresh(); const e = t.menus.find(m => m.name === 'edit').items; ok('Typing: copy, paste and select all are the text\'s', ['cut', 'copy', 'paste', 'selectAll'].every(r => e.some(x => x.role === r)) && !e.some(x => x.name === 'edit.copy'), e.map(x => x.role || x.name)); i.remove(); }
  await sleep(1200); const n = A.trees.length; await sleep(2300); ok('Nothing changed: nothing is sent', A.trees.length === n, A.trees.length - n);
  ok('The mark at the top left is only a mark here', !A.D.querySelector('.brand.mn')); A.dom.window.close();

  /* ---- an app from before the menus, and a browser ---- */
  const B = await boot({ pc: true }), items = () => [...B.D.querySelectorAll('.ctx-it')].map(x => x.textContent.trim()), mark = B.D.querySelector('.apphead .brand');
  ok('Without the app\'s menus the mark opens the list', mark.classList.contains('mn') && mark.getAttribute('role') === 'button' && mark.tabIndex === 0); mark.focus(); mark.dispatchEvent(new B.W.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await sleep(30);
  ok('...with the same menus, by keyboard too', ['File', 'Edit', 'Presentation', 'Screens', 'View', 'Window', 'Help', 'Settings'].every(x => items().some(y => y.startsWith(x))), items());
  { const f = [...B.D.querySelectorAll('.ctx-it')].find(x => /^File/.test(x.textContent)); f.dispatchEvent(new B.W.MouseEvent('click', { bubbles: true, cancelable: true })); await sleep(260); ok('...keys in this system\'s words', items().some(x => /New Presentation.*Ctrl\+N/.test(x)), items()); }
  B.D.body.dispatchEvent(new B.W.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); B.D.body.dispatchEvent(new B.W.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await sleep(30);
  { const c = B.W.ltShows.doc().pres.length; B.press('n', { ctrlKey: true }); await sleep(60); ok('Ctrl+N works without them', B.W.ltShows.doc().pres.length === c + 1); } B.dom.window.close();

  /* ---- the shell's files ---- */
  { const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8'), pre = fs.readFileSync(path.join(__dirname, '..', 'preload.js'), 'utf8'); ok('Without menus.js the app still starts, with the system\'s own menus', /let menus = null;\s*try \{ menus = require\("\.\/menus"\); \} catch/.test(main) && /if \(!menus\) \{[\s\S]{0,300}role: "editMenu"/.test(main));
    ok('The page is given one way in and one way out', /set:\s*\(lines\) => ipcRenderer\.send\("menu:set", String\(lines\)\)/.test(pre) && /onRun:/.test(pre)); }
  ok('No errors on the page', !errors.length, errors.slice(0, 4));
  console.log('MENUS RESULT  pass=' + pass + '  fail=' + fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  the suite stopped: ' + (e && e.stack || e)); process.exit(1); });
