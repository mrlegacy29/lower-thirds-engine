// The Media bin and the long lists, kept short:
//
//   A. one line or card for a design, its colors as dots; every file of every pack is still there to pick; no folder that holds only a folder;
//   B. a pack for another season is under "Other seasons" at the bottom, in every list; in its season it stands with the others;
//   C. a file of a pack that also lies in the bin is listed once, under its pack, and can be shown again; nothing is taken out of the bin;
//   D. what was used last is at the top; a file of a pack can be a favorite; the arrows change the color;
//   E. ready-made packs: one open at a time;
//   F. the files on a page of a pack can be on this computer before they are needed, without a copy of them in the bin.
const fs = require('fs'), os = require('os'), path = require('path'), { JSDOM } = require('jsdom'), relay = require('../relay');
const ROOT = path.join(__dirname, '..'), src = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8'), MARK = '  let presets=loadPresets();', html = src.replace(MARK, () => '  window.__ev=(c)=>eval(c);\n' + MARK);
let pass = 0, fail = 0; const errors = [], J = JSON.stringify, ok = (n, c, x) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || x === undefined ? '' : '   -> ' + (typeof x === 'string' ? x : J(x)).slice(0, 600))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < (ms || 20000);) { let x = false; try { x = await f(); } catch (e) {} if (x) return x; await sleep(20); } return false; };
const part = async (n, f) => { try { await f(); } catch (e) { ok(n + ' ran', false, String(e && e.stack || e).slice(0, 700)); } }, json = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
setTimeout(() => { ok('in time', false); process.exit(1); }, 170000).unref();
const PACKS = fs.readdirSync(path.join(ROOT, 'overlays')).filter(d => fs.existsSync(path.join(ROOT, 'overlays', d, 'media.json'))), MEDIA = {}; PACKS.forEach(p => { MEDIA[p] = json(path.join(ROOT, 'overlays', p, 'media.json')).items; });
const file = (m) => m.sha256 + '.' + m.ext, H = (c) => c.repeat(64), santa = MEDIA.christmas.find(m => m.id === 'frame-santa'), plate = MEDIA.christmas.find(m => m.id === 'plate-santa'), snow = MEDIA.christmas.find(m => m.id === 'snowfall-video'), mat = MEDIA.victory.find(m => m.id === 'frame-mat-navy--outline');
const own = (id, m, x) => ({ id, file: file(m), name: m.name, folder: 'fx', kind: m.kind, w: 1920, h: 1080, ...x });
const BIN = { v: 1, folders: [{ id: 'fx', name: 'From a pack' }, { id: 'fl', name: 'Logos' }], items: [own('t1', santa), own('t2', mat), own('t3', plate, { name: 'Santa plate for the kids' }), own('t4', snow, { fav: true }), { id: 'm1', file: H('1') + '.png', name: 'Church logo', folder: 'fl', kind: 'image', w: 800, h: 800 }, { id: 'm2', file: H('2') + '.png', name: 'Lobby', folder: '', kind: 'image', w: 1920, h: 1080 }] };

async function boot(PORT, today, away) {
  const pulls = [];
  const mem = { 'pplt.view.v1': 'builder', 'pplt.bin.v1': J(BIN) }, here = BIN.items.map(i => i.file).concat(Object.values(MEDIA).flatMap(l => l.filter(m => !(away && away(m))).map(file)));
  const dom = new JSDOM(html, { url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
    for (const k in mem) w.localStorage.setItem(k, mem[k]);
    w.ltToday = today; w.LT_PP_HOME = null; w.LT_SIGNIN = false; w.ResizeObserver = class { observe() {} disconnect() {} }; w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} }; w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => true; w.alert = () => {};
    w.Image = class { set src(v) { this._s = v; setTimeout(() => this.onload && this.onload(), 0); } get src() { return this._s; } decode() { return Promise.resolve(); } };
    w.fetch = async (u, q) => { const x = new URL(String(u), w.location.href), at = x.pathname, say = (o) => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => o, text: async () => J(o), blob: async () => new w.Blob([]) });
      if (at === '/bin/pull') { const n = JSON.parse(q.body).name; pulls.push(n); here.push(n); return say({ ok: true, name: n }); } if (at === '/bin') return say({ dir: '/bin', files: here.map(name => ({ name, bytes: 9 })) });
      if (/^\/(packs|looks\/|overlays\/)/.test(at)) { const r = await fetch('http://127.0.0.1:' + PORT + at + x.search), t = await r.text(); return { ok: r.ok, status: r.status, headers: r.headers, json: async () => JSON.parse(t), text: async () => t }; } return say({ ok: true }); };
    w.Element.prototype.animate = () => ({ cancel() {}, finished: Promise.resolve() }); w.Element.prototype.scrollIntoView = () => {}; w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
    w.console.error = (...a) => { const m = a.join(' ').slice(0, 300); if (!/getContext/.test(m)) errors.push(m); }; w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message)); } });
  const W = dom.window, D = W.document, ev = (c) => W.__ev(c);
  if (!await until(() => W.__ev && ev('packs&&packs.length'), 30000)) throw new Error('the page didn\u2019t start: ' + errors.join(' / '));
  await ev('Promise.all(packs.filter(p=>p.media).map(p=>binLoadPackMedia(p)))');
  const all = (q, r) => [...(r || D).querySelectorAll(q)], key = (k, t) => (t || D.activeElement || D.body).dispatchEvent(new W.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })), down = (e) => e.dispatchEvent(new W.MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
  // a picture layer, and its list of graphics
  const layer = () => { ev('(()=>{ const c=snapshotForPreset(); c.elements=[]; replacePreviewWithLook(c); const pk=packs.find(p=>p.id==="victory"); binUsePack(pk,binPackMedia.victory.find(m=>m.id==="frame-mat-navy--outline"),null,"image"); })()'); return until(() => all('.elrow').some(r => (r.querySelector('.ty') || {}).textContent === 'media')); };
  const graphics = () => { const r = all('.elrow').find(r => (r.querySelector('.ty') || {}).textContent === 'media'), s = r && r.querySelector('select.lsel'); s._fill(); return s; }, menu = () => D.querySelector('.hp-menu');
  const open = async () => { for (let i = 0; i < 20; i++) { down(graphics()); await until(menu, 3000); await sleep(60); if (menu()) break; } return menu(); }, tops = () => [...menu().children].filter(n => n.classList.contains('hp-fold')), name = (f) => f.querySelector('.hp-fn').textContent, inside = (f) => [...f.nextElementSibling.children].filter(n => n.classList.contains('hp-fold'));
  const media = () => ev('(preview.elements.find(e=>e.type==="media"&&!e.brand)||{box:{}}).box.mediaSrc');
  return { W, D, ev, all, pulls, key, layer, graphics, menu, open, tops, name, inside, media };
}

(async () => {
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-org-')), server = relay.createServer(path.join(ROOT, 'lt.html'), { mediaDir: T, remoteFile: path.join(T, 'r.json'), packFrom: 'http://127.0.0.1:9/' }), PORT = await new Promise(r => server.listen(0, '127.0.0.1', () => r(server.address().port)));
  const [X, Y] = await Promise.all([boot(PORT, '12-20'), boot(PORT, '07-04', (m) => /^frame-.*--outline$/.test(m.id))]);

  await part('A', async () => {
    const { ev, all, layer, open, tops, name, inside, menu } = X; ok('A picture layer to work with', !!await layer());
    await open(); const lines = all('.hp-it', menu()), values = new Set(lines.map(b => b._v).concat(all('.hp-dot', menu()).map(d => d._o.value)));
    PACKS.forEach(p => { const lost = MEDIA[p].filter(m => !m.ver || /^(blank|name|(m-)?outline)$/.test(m.ver)).filter(m => !values.has('pk:' + p + ':' + m.id)).map(m => m.id); ok('Every file of ' + p + ' is there to pick, on ' + lines.filter(b => new RegExp('^pk:' + p + ':').test(b._v || '')).length + ' lines for ' + MEDIA[p].length + (p === 'victory' ? ' (its medallion in the metal that is chosen)' : ''), !lost.length, lost); });
    // (New Year's Set 2 and 3 have each design in one color: there every file is a line of its own)
    const COLORS = ['everyday', 'victory'], files = COLORS.reduce((n, p) => n + MEDIA[p].length, 0), own = lines.filter(b => COLORS.some(p => String(b._v || '').startsWith('pk:' + p + ':'))).length; ok('...one line for a design with all its colors, not one for a file', own > 0 && own < files / 3, [own, files]);
    const twice = lines.filter(b => b._v && !b._dup).map(b => b._v).filter((v, i, a) => a.indexOf(v) !== i); ok('...none of them twice', !twice.length, twice.slice(0, 5));
    ok('Your own comes first, then the packs by their names, the church\u2019s first', J(tops().map(name).slice(0, 2)) === J(['Your media', 'Victory World Outreach']), tops().map(name));
    const CATS = ev('PACK_CATS'), odd = tops().slice(1).filter(f => name(f) !== 'Motion overlays').flatMap(f => inside(f).map(name).filter(n => !CATS.includes(n) && !['Earlier frames', 'Christmas Eve'].includes(n)).map(n => name(f) + ': ' + n)); ok('Every pack has the same kinds inside', !odd.length, odd);
    const lone = all('.hp-fold', menu()).filter(f => f.nextElementSibling.children.length === 2 && inside(f).length === 1).map(name); ok('No folder holds just one folder', !lone.length, lone);
    X.key('Escape'); await sleep(20);
    // and in the window: every file is behind the choices above the cards
    const lost = ev(`(()=>{ const keep=JSON.stringify(binUI), out=[]; packs.filter(p=>p.media).forEach(pk=>{ const l=binPackMedia[pk.id], got=new Set(); const cats=[...new Set(l.map(m=>packPath(m)[0]))]; [...FV.map(x=>x[0]),"all"].forEach(fw=>FM.forEach(([fm])=>PLATES.forEach((fp,i)=>["","Refined"].forEach(ft=>{ Object.assign(binUI,{fw,fm,fp,fs:SHAPES[i%3][0],ft}); cats.forEach(c=>["image","video"].forEach(k=>packCards(pk,packOnly(l.filter(m=>m.kind===k&&packPath(m)[0]===c),c)).forEach(x=>x.all.forEach(m=>got.add(m.id))))); })))); l.forEach(m=>{ if(!got.has(m.id)) out.push(pk.id+":"+m.id); }); }); Object.assign(binUI,JSON.parse(keep)); return out; })()`);
    ok('In the window every file is on a card or a dot of one, whatever is chosen above', !lost.length, lost.slice(0, 8));
  });

  await part('B', async () => {
    const { ev, all, layer, open, tops, name, inside, menu, key, D } = Y, OFF = ['Bake Off', 'Christmas', 'New Year\'s 2027', 'New Year\'s 2027, Set 2', 'New Year\'s 2027, Set 3', 'New Year\'s Eve', 'New Year Revival'];
    const seasons = PACKS.filter(p => json(path.join(ROOT, 'overlays', p, 'pack.json')).season); ok('Seven packs belong to a season', J(seasons.sort()) === J(['bake-off', 'christmas', 'new-year-2027', 'new-year-2027-b', 'new-year-2027-c', 'newyear', 'revival-2027']), seasons);
    const at = (d, id) => { Y.W.ltToday = d; const r = ev(`packOff(packs.find(p=>p.id==="${id}"))`); Y.W.ltToday = '07-04'; return r; }; ok('Christmas: November into January', [['10-31', true], ['11-01', false], ['12-25', false], ['01-06', false], ['01-07', true]].every(([d, v]) => at(d, 'christmas') === v)); ok('...New Year\u2019s: December to the middle of January; the church\u2019s own always', !at('12-31', 'newyear') && at('01-16', 'newyear') && !at('07-04', 'victory') && !at('07-04', 'everyday'));
    await layer(); await open(); const t = tops().map(name), last = tops().find(f => name(f) === 'Other seasons'); ok('In July they are in one folder at the bottom of the list', t[t.length - 1] === 'Other seasons' && !t.some(n => OFF.includes(n)) && !!last && J(inside(last).map(name).sort()) === J(OFF.slice().sort()), [t, last && inside(last).map(name)]); key('Escape');
    await X.open(); ok('In December they stand with the others', X.tops().map(name).filter(n => OFF.includes(n)).length === OFF.length && !X.tops().some(f => name(f) === 'Other seasons'), X.tops().map(name)); X.key('Escape');
    ev('openMediaBin({view:"all"})'); const side = await until(() => D.querySelector('.mb-side')), nav = () => all('.mb-nav', side).map(b => (b.querySelector('.t') || b).textContent.trim()); ok('In the window: a heading that opens them', all('*', side).some(n => n.textContent === 'Other seasons') || /Other seasons/.test(side.textContent), nav());
    const fold = all('button', side).find(b => /^\W*Other seasons/.test(b.textContent)); if (fold && !nav().includes('Christmas')) { fold.click(); await until(() => /Christmas/.test(D.querySelector('.mb-side').textContent)); } ok('...and Christmas is a click away', /Christmas/.test(D.querySelector('.mb-side').textContent)); ev('binWin.close()');
    const strip = require('./_strip')(D), rows = strip.rows(), off = [...D.querySelectorAll('#lkPack optgroup')].pop(), nm = (o) => o.textContent.split(':')[0]; ok('In Frames, in the strip, too', !!off && off.label === 'Other seasons' && J([...new Set([...off.children].map(nm))].sort()) === J(OFF.slice().sort()) && rows[0].value.indexOf('victory|') === 0, rows.map(o => o.textContent));
  });

  await part('C', async () => {
    const { ev, all, D, open, menu, tops, name, key } = X, bin = () => ev('binIdx.items.map(i=>i.id)'), lib = J(bin());
    ok('A copy of a pack\u2019s file is known by its file and its name', J(ev('binTwins().map(i=>i.id)')) === J(['t1', 't2']) && J(ev('binMine().map(i=>i.id)')) === J(['t3', 't4', 'm1', 'm2']), ev('binTwins().map(i=>i.id)'));
    ev('openMediaBin({view:"all"})'); await until(() => D.querySelector('.mb-win .mb-card')); const cards = () => all('.mb-win .mb-card').map(c => c.querySelector('.mb-name').textContent), more = () => D.querySelector('.mb-win .mb-tws');
    ok('The window leaves the copies out, and says so; one that was renamed or is a favorite stays', cards().length === 4 && !cards().includes('Santa frame') && cards().includes('Santa plate for the kids') && /2 copies of pack files put away\. Show/.test(more().textContent), [cards(), more() && more().textContent]);
    more().click(); await until(() => cards().length === 6); ok('A click shows them', cards().length === 6 && /Hide 2 copies/.test(more().textContent), [cards(), more().textContent]); more().click(); await until(() => cards().length === 4); ev('binWin.close()');
    await open(); const yours = tops().find(f => name(f) === 'Your media'); ok('The lists leave them out too', [...all('.hp-it', yours.nextElementSibling)].length === 4, all('.hp-it', yours.nextElementSibling).map(b => b.textContent)); key('Escape'); ok('Nothing was taken out of the bin', J(bin()) === lib, bin());
  });

  await part('D', async () => {
    const { W, D, ev, all, open, menu, key, media, name } = X, vic = (id) => '/bin/' + file(MEDIA.victory.find(m => m.id === id));
    await open(); const line = all('.hp-it', menu()).find(b => b._all && b._v === 'pk:victory:frame-mat-navy--outline') || all('.hp-it', menu()).find(b => b._all && b._all.some(o => o.value === 'pk:victory:frame-mat-navy--outline')), cols = line._all.map(o => o.value);
    ok('A design in three colors has three dots', cols.length === 3 && all('.hp-dot', line).length === 3, cols);
    const find = menu().querySelector('.hp-find'); find.value = 'mat navy frame'; find.dispatchEvent(new W.Event('input', { bubbles: true })); await sleep(30); const seen = () => all('.hp-it', menu()).filter(b => !b.hidden && !b.closest('.hp-sub[hidden]')); ok('Looking for a design and a color finds the design it comes in', seen().length >= 1 && seen().every(b => (b._all ? b._all.map(o => o.value) : [b._v]).some(v => /mat-navy/.test(v) || /Mat, Navy/.test(b.textContent))), seen().map(b => b.textContent)); find.value = ''; find.dispatchEvent(new W.Event('input', { bubbles: true })); await sleep(20);
    line.dispatchEvent(new W.MouseEvent('mouseenter', { bubbles: true })); line.dispatchEvent(new W.MouseEvent('mousemove', { bubbles: true })); await sleep(20); const at = cols.indexOf(line._v), k = at < 2 ? 'ArrowRight' : 'ArrowLeft', to = cols[at + (at < 2 ? 1 : -1)]; if (menu().querySelector('.hot') === line) { key(k, D.body); await sleep(20); ok('The arrows go through its colors', line._v === to, [line._v, to]); key('Enter', D.body); } else ok('The arrows go through its colors', false, 'the line is not the one the keyboard is on');
    await until(() => media() === vic(to.split(':')[2])); ok('Enter uses that color', !menu() && media() === vic(to.split(':')[2]), media());
    ok('What was used is remembered, the last first', ev('recents.media[0]') === to && J(JSON.parse(W.localStorage.getItem('pplt.recent.v1')).media[0]) === J(to), ev('recents.media'));
    await open(); const g = all('.hp-gh', menu()).find(h => h.textContent === 'Recently used'); ok('...and stands at the top of the list', !!g && g.nextElementSibling.classList.contains('hp-it') && g.nextElementSibling._v === to, g && g.nextElementSibling.textContent); key('Escape'); await sleep(20);
    ev('openMediaBin({view:"pack:victory"})'); await until(() => all('.mb-win .mb-card').length > 40); const nm = () => all('.mb-win .mb-card')[0].querySelector('.mb-star'); nm().click(); await sleep(20); const f0 = ev('binUI.pf[0]'); ok('A star keeps a file of a pack among the favorites', ev('binUI.pf.length') === 1 && nm().classList.contains('on') && /^pk:victory:frame-/.test(f0), [f0]);
    all('.mb-win .mb-nav').find(b => /Favorites/.test(b.textContent)).click(); await sleep(30); const fav = () => all('.mb-win .mb-card').map(c => c.querySelector('.mb-name').textContent); ok('...with your own, in one place', fav().length === 2 && fav().includes(snow.name), fav());
    all('.mb-win .mb-nav').find(b => /Recently used/.test(b.textContent)).click(); await sleep(30); ok('Recently used is a place of its own in the window', all('.mb-win .mb-card').length >= 1 && /Mat/.test(fav()[0]), fav()); ev('binWin.close()');
  });

  await part('E', async () => {
    const { W } = X, st = require('./_strip')(W.document), rows = st.rows(), now = () => W.document.getElementById('lkPack').value; ok('Frames begins with the church\u2019s own', /^victory\|/.test(now()) && st.tiles().length > 0, [now(), st.tiles().length]);
    ok('...the others are one list away, those out of season last', ['christmas', 'everyday', 'new-year-2027'].every(p => st.sets(p).length), rows.map(r => r.textContent)); st.pack('everyday'); await sleep(30); ok('Another one takes its place: one at a time', /^everyday\|/.test(now()) && st.tiles().every(b => b.dataset.file) && st.tiles().length > 0, [now(), st.tiles().length]);
  });

  await part('F', async () => {
    const { W, D, ev, all, pulls } = Y, n0 = ev('binIdx.items.length'), want = MEDIA.victory.filter(m => /^frame-.*--outline$/.test(m.id) && m.id !== 'frame-mat-navy--outline'), foot = () => (D.querySelector('.mb-win .mb-foot') || {}).textContent || '', dl = () => { all('.mb-win .mb-bar button').find(b => /^Download these/.test(b.textContent)).click(); return all('.mb-menu button').map(b => b.textContent); };
    ev('openMediaBin({view:"pack:victory"})'); await until(() => all('.mb-win .mb-card').length > 40); all('.mb-win .mb-seg button').find(b => b.textContent === 'Stills').click(); await sleep(30); pulls.length = 0; const rows = dl(); ok('A page of a pack can be made ready before the service', rows[0] === 'Have them ready on this computer' && rows.some(t => /^Download 129 files/.test(t)) && rows.some(t => /^Keep copies in your media/.test(t)), rows);
    all('.mb-menu button').find(b => /^Have them ready/.test(b.textContent)).click(); await until(() => pulls.length === want.length && /Ready on this computer: 128 files/.test(foot())); ok('...every file on it comes down, in each color, and it says so', J(pulls.slice().sort()) === J(want.map(file).sort()) && /Ready on this computer: 128 files/.test(foot()), [pulls.length, want.length, foot()]); ok('...with nothing added to the bin', ev('binIdx.items.length') === n0);
    await ev('binRefreshLocal()'); D.body.dispatchEvent(new W.MouseEvent('mousedown', { bubbles: true })); await sleep(20); const again = dl(); ok('The second time it says they are here', again[0] === 'All of these are on this computer already', again); ev('binWin.close()');
  });

  ok('No page errors', !errors.length, errors.slice(0, 4)); console.log('\nORGANIZE RESULT  pass=' + pass + '  fail=' + fail); server.close(); try { fs.rmSync(T, { recursive: true, force: true }); } catch (e) {} process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
