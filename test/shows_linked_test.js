// SHOWS, linked text and "Shown only when": words that say what is going on, layers that come and go by themselves.
//
// Checked here:
//   - every link as words: the slide, the next one, the presentation, the playlist, a video, the music,
//     the date, a file, a feed; what an unknown one says; a message's blanks are left alone;
//   - only what something asks for is sent, a running video is sent once, and a change with nothing
//     going up is told;
//   - a layer with nothing to say isn't up; the slide editor shows an example instead;
//   - every condition, all / any / none of them, and an older or broken one;
//   - the menus, the window for a file and for a feed, a new name everywhere, Undo;
//   - text files: which ones are read, how they are written, what is never read.
const fs = require('fs'), path = require('path'), os = require('os');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), errors = [];
const RSS = '<?xml version="1.0"?><rss><channel><title>Church news</title><item><title>Potluck &amp;amp; games on Friday</title></item><item><title><![CDATA[Youth <b>camp</b>]]></title></item></channel></rss>';
const NET = { file: 'Welcome to church', fileErr: '', feed: RSS };
function boot(seed, url) {
  const posts = [], dom = new JSDOM(html, { url: url || 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null; w.ResizeObserver = class { observe() {} disconnect() {} };
      w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0); w.confirm = () => { errors.push('it asked'); return true; }; w.alert = (m) => errors.push('alert: ' + m);
      w.fetch = (u, q) => { u = String(u); let j = {}, good = true, t = null; if (/\/bin$/.test(u)) j = { files: [], dir: '/x' };
        if (/\/show$/.test(u) && q && q.method === 'POST') posts.push(JSON.parse(q.body));
        if (/\/bin\/text\?/.test(u)) { j = NET.fileErr ? { ok: false, error: NET.fileErr } : { ok: true, text: NET.file }; good = !NET.fileErr; }
        if (/\/bin\/dirs/.test(u)) j = /at=/.test(u) ? { ok: true, places: [{ name: 'Documents', path: '/d' }], at: '/d', name: 'd', up: '/', dirs: [{ name: 'More', path: '/d/More' }], texts: [{ name: 'Host.txt', path: '/d/Host.txt' }] } : { ok: true, places: [{ name: 'Documents', path: '/d' }], at: '', dirs: [] };
        if (/\/fetch\?/.test(u)) t = NET.feed;
        return Promise.resolve({ ok: good, status: good ? 200 : 400, json: () => Promise.resolve(j), text: () => Promise.resolve(t == null ? JSON.stringify(j) : t) }); };
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.pause = () => {}; w.HTMLMediaElement.prototype.load = () => {};
      w.console.error = (...a) => { const m = a.join(' ').slice(0, 300); if (!/getContext/.test(m)) errors.push(m); }; w.addEventListener('error', (e) => errors.push('uncaught: ' + e.message));
      Object.keys(seed).forEach(k => w.localStorage.setItem(k, typeof seed[k] === 'string' ? seed[k] : JSON.stringify(seed[k])));
    } });
  return { W: dom.window, D: dom.window.document, posts };
}
const lay = (id, text, o) => Object.assign({ id, type: 'text', name: id, visible: true, layer: 5, layout: { x: 100, y: 100, w: 800, h: 200 }, source: { kind: 'manual' }, content: { text }, box: { style: 'minimal' }, style: { text: { size: 60 } }, anim: {} }, o);
const DOC = () => ({ v: 1, folders: [], themes: [], props: [{ id: 'pr1', name: 'Board', layers: [lay('b1', 'Up next: {playlist: next}')] }], msgs: [], timers: [{ id: 't1', name: 'Doors', kind: 'down', secs: 300 }],
  pres: [{ id: 'pa', name: 'Amazing Grace', kind: 'song', copyright: 'John Newton\nPublic domain', groups: [{ id: 'g1', name: 'Verse 1', slides: [{ id: 'a1', text: 'verse one', notes: 'softly', layers: [lay('w', '', { source: { kind: 'live' } }), lay('n', '{next: words}'), lay('m', 'Next: {next: group}')] }, { id: 'a2', text: 'verse two', label: 'Loud', off: false }] }, { id: 'g2', name: 'Chorus', slides: [{ id: 'a3', text: 'my chains are gone' }, { id: 'a4', text: 'last one', layers: [lay('n2', '{next: words}')] }] }] },
    { id: 'pb', name: 'Sermon', kind: 'pres', groups: [{ id: 'g3', name: '', slides: [{ id: 'b1', text: 'point one' }] }] }],
  playlists: [{ id: 'l1', name: 'Sunday', items: [{ id: 'h1', kind: 'header', name: 'Worship' }, { id: 'i1', kind: 'pres', ref: 'pa' }, { id: 'h2', kind: 'header', name: 'Message' }, { id: 'i2', kind: 'pres', ref: 'pb' }] }],
  screens: [{ id: 'main', show: { lower: true, slides: 'full', media: true } }] });

(async () => {
  const { W, D, posts } = boot({ 'pplt.shows.v1': DOC(), 'pplt.view.v1': '"shows"', 'pplt.showsui.v1': { tab: 'library', pres: 'pa', sel: 'a1' } }), T = W.ltShows; await sleep(450);
  const E = (s) => W.eval(s), $ = (id) => D.getElementById(id), all = (s, r) => [...(r || D).querySelectorAll(s)], click = (n, o) => n.dispatchEvent(new W.MouseEvent('click', Object.assign({ bubbles: true, detail: 1 }, o)));
  const last = () => posts[posts.length - 1], lbl = (b) => (b.querySelector('.lb,.lbl,.t') || b).textContent.replace(/^[\u2713\s]+/, '');
  const item = (t) => all('.ctx-it').find(b => lbl(b).startsWith(t)), slide = (id) => [].concat(...T.doc().pres[0].groups.map(g => g.slides)).find(s => s.id === id);

  // ---------- every link, as words ----------
  const now = new Date(2026, 11, 24, 17, 0, 0).getTime();
  W._ln = { slide: { words: 'one', notes: 'soft', number: 2, count: 9, left: 7, auto: now + 7600 }, next: { words: 'two' }, playlist: { name: 'Sunday', item: 'Song', next: '', 'next header': 'Message' },
    video: { n: 'Welcome', d: 120, t: 30, s: now - 6000, on: true, m: [[10, 'early'], [48, 'Song starts']] }, audio: { n: 'Bed', d: 60, t: 50, s: now - 20000, on: true, lp: 1 }, file: { host: 'Pat and Sam' }, stage: { message: 'Wrap up' } }; W._now = now;
  const say = (t, ex) => E('showTokens(' + JSON.stringify(t) + ',[{id:"t1",name:"Doors",kind:"down",secs:300}],_now,_ln,' + !!ex + ')');
  ok('The slide and the next one', say('{slide: words}|{slide:notes}|{ Slide : Number } of {slide: count}|{next: words}') === 'one|soft|2 of 9|two', say('{slide: words}|{slide:notes}|{ Slide : Number } of {slide: count}|{next: words}'));
  ok('Time until it goes on by itself', say('{slide: auto}') === '0:08', say('{slide: auto}'));
  ok('The playlist, two words in a name, and nothing where there is nothing', say('{playlist: item}>{playlist: next header}>{playlist: next}<') === 'Song>Message><');
  ok('A video counts by itself from when it was told', say('{video: left} {video: gone} {video: length} {video: name}') === '1:24 0:36 2:00 Welcome', say('{video: left} {video: gone} {video: length} {video: name}'));
  ok('The next marker of it, not one gone by', say('{video: marker} in {video: marker left}') === 'Song starts in 0:12', say('{video: marker} in {video: marker left}'));
  ok('Music that goes round for good has no time left, and starts again', say('[{audio: left}] {audio: gone}') === '[] 0:10', say('[{audio: left}] {audio: gone}'));
  ok('A file by its name, whatever the capitals', say('{file: HOST}') === 'Pat and Sam');
  ok('The date', say('{date: long}|{date: short}|{date: day}') === 'Thursday, December 24|12/24|Thursday', say('{date: long}|{date: short}|{date: day}'));
  ok('Timers and the clock as before', /^5:00 5:00( PM)?$/.test(say('{timer: Doors} {time}')), say('{timer: Doors} {time}'));
  ok('Something it doesn\u2019t know says nothing', say('[{video: colour}{playlist: }{file: Other}]') === '[]');
  ok('Where there is nothing to say, the editor shows an example', E('showTokens("{video: left} {show: name} {file: Other}",[],_now,{},true)').startsWith('1:24 Amazing Grace The words of'));
  ok('A message\u2019s blanks stay blanks', E('hasShowTok("{name} {next} {slide} {video}")') === false && E('hasShowTok("{next: words}")') === true);
  ok('Every link has a name and an example', E('LINKS.every(g=>g[2].every(x=>linkName(g[0],x[0])&&linkEx(g[0],x[0])))'));
  ok('Words that are only links, or not', E('linkBare("{next: words}")&&linkBare("{next: group} - {next: words}")&&!linkBare("Next: {next: words}")&&!linkBare("{timer: a} {next: words}")&&!linkBare("hello")'));

  // ---------- what is sent ----------
  T.go('pa', 2); await sleep(120);
  ok('A slide that asks for nothing: nothing is sent', last().slide.id === 'a3' && !('ln' in last()));
  T.go('pa', 0); await sleep(120); let L = last().ln;
  ok('Only the kind it asks for', L && Object.keys(L).join() === 'next' && L.next.words === 'verse two' && L.next.label === 'Loud' && L.next.group === 'Verse 1', L);
  const st = () => E('showLayersFor(' + JSON.stringify(last()) + ',{id:"main",show:{lower:true,slides:"full",media:true}},"shows",{elements:[]})');
  { let n = posts.length; T.set(Object.assign(T.doc(), { pres: T.doc().pres.map(p => { if (p.id === 'pa') p.groups[0].slides[1].text = 'changed'; return p; }) })); await sleep(1700);
    ok('The next slide is another one now: told, with nothing going up', posts.length > n && last().ln.next.words === 'changed' && last().slide.id === 'a1', last().ln);
    n = posts.length; await sleep(1500); ok('Nothing changed: nothing is sent', posts.length === n, posts.length - n); }
  ok('The slides on a screen carry their own layers', st().some(e => /:n$/.test(e.id)));

  // ---------- on the Program monitor, which draws what the screens draw ----------
  const pgText = () => all('#pg-scaler .lt-el').filter(e => e.style.opacity !== '0' && e.style.display !== 'none').map(e => e.textContent.trim()).filter(Boolean);
  ok('Its words are the next slide\u2019s', pgText().some(t => t.startsWith('changed')) && pgText().includes('Next: Verse 1'), pgText());
  T.go('pa', 3); await sleep(150); ok('Nothing comes next: the layer isn\u2019t up', !pgText().some(t => /next|chains/i.test(t)) && !((last().ln || {}).next || {}).words, pgText());
  { click(D.querySelector('[data-list="l1"]') || D.body); T.openList ? T.openList('l1') : 0; const d = T.doc(); d.pres[0].groups[0].slides[0].layers = [lay('p', '{playlist: name}: {playlist: item}, then {playlist: next}'), lay('s', '{show: copyright}'), lay('q', '{slide: number}/{slide: count}'), lay('v', 'a video', { when: { m: 'all', c: [{ k: 'video', is: 'on' }] } }), lay('nv', 'no video', { when: { m: 'all', c: [{ k: 'video', is: 'off' }] } }), lay('o', 'only with the copyright', { when: { m: 'all', c: [{ k: 'text', of: 's', is: 'has' }] } })]; T.set(d);
    T.go('pa', 0); await sleep(200); const t = pgText(); ok('The copyright lines, and which slide of how many', t.includes('John Newton\nPublic domain') || t.some(x => /John Newton/.test(x)) && t.includes('1/4'), t);
    ok('No video is playing: one layer is up, the other isn\u2019t', t.includes('no video') && !t.includes('a video'), t); ok('A layer that goes by another layer\u2019s words', t.includes('only with the copyright'), t);
    ok('The playlist it was put up from', t.includes('Sunday: Amazing Grace, then Sermon'), t); }

  // ---------- conditions ----------
  W._x = { timers: [{ id: 't1', name: 'Doors', kind: 'down', secs: 300, r: now - 10000, left: 300 }], now, ln: W._ln, slide: true, text: (id) => id === 'full' ? 'words' : '' };
  const when = (c, m) => E('whenOk(normWhen(' + JSON.stringify({ m: m || 'all', c }) + '),_x)');
  ok('The video: playing, not nearly over, does not loop', when([{ k: 'video', is: 'on' }]) && !when([{ k: 'video', is: 'off' }]) && !when([{ k: 'video', is: 'soon', s: 10 }]) && when([{ k: 'video', is: 'soon', s: 90 }]) && when([{ k: 'video', is: 'once' }]) && !when([{ k: 'video', is: 'loop' }]));
  ok('Words: this layer\u2019s own, another layer\u2019s, a link\u2019s', when([{ k: 'text', of: 'full', is: 'has' }]) && when([{ k: 'text', of: 'none', is: 'none' }]) && when([{ k: 'text', ln: 'next: words', is: 'has' }]) && when([{ k: 'text', ln: 'playlist: next', is: 'none' }]));
  ok('A slide is up; an input is up', when([{ k: 'slide', is: 'up' }]) && !when([{ k: 'input', is: 'on' }]) && when([{ k: 'input', is: 'off' }]));
  W._ln.input = ['input:abc', 'Camera 1']; ok('Which input: by its address, or by its name on another computer', when([{ k: 'input', id: 'input:abc', is: 'on' }]) && when([{ k: 'input', id: 'input:zzz', n: 'Camera 1', is: 'on' }]) && !when([{ k: 'input', id: 'input:zzz', n: 'Camera 2', is: 'on' }]));
  ok('All, any, none', !when([{ k: 'video', is: 'on' }, { k: 'slide', is: 'none' }]) && when([{ k: 'video', is: 'on' }, { k: 'slide', is: 'none' }], 'any') && when([{ k: 'video', is: 'off' }, { k: 'slide', is: 'none' }], 'none'));
  ok('A timer that is gone: not so', !when([{ k: 'timer', id: 'zz', is: 'stop' }]));
  ok('What it doesn\u2019t know is left out, and nothing left is nothing', E('normWhen({c:[{k:"moon"}]})') === null && E('normWhen("x")') === null && E('JSON.stringify(normWhen({m:"odd",c:[{k:"video",is:"odd"},{k:"moon"}]}))') === '{"m":"all","c":[{"k":"video","is":"on"}]}');
  ok('A slide keeps it; a broken one goes', E('normSlide({layers:[{type:"text",when:{c:[{k:"slide",is:"up"}]}}]}).layers[0].when.c.length') === 1 && !E('"when" in normSlide({layers:[{type:"text",when:{c:[]}}]}).layers[0]'));

  // ---------- the slide editor ----------
  T.clear('all'); await sleep(120); T.set(DOC()); T.open('pa'); T.ui().sel = 'a1'; await sleep(60); click($('shEditBtn')); await sleep(120);
  const pv = () => all('#pv-scaler .lt-el').map(e => e.textContent.trim()).filter(Boolean);
  ok('On the canvas: the slide that really follows this one', pv().includes('verse two') && pv().includes('Next: Verse 1'), pv());
  click($('shEdLink')); await sleep(30); ok('The Linked button: everything there is', ['The next slide', 'The slide that is up', 'The presentation', 'The playlist', 'The video that is playing', 'The music that is playing', 'A timer, or the time', 'The date', 'The stage message', 'A text file', 'A news feed'].every(item), all('.ctx-it').map(lbl));
  const sub = async (a, b) => { const m = item(a); m.dispatchEvent(new W.MouseEvent('mouseenter')); click(m); await sleep(40); click(item(b)); await sleep(60); };
  await sub('The video that is playing', 'Time left'); await sleep(330); let ls = slide('a1').layers, v = ls[ls.length - 1];
  ok('Time left is a layer of its own, named for what it says', v.content.text === '{video: left}' && /time left/i.test(v.name), [v.name, v.content.text]); ok('...with an example on the canvas, as nothing is playing', pv().includes('1:24'), pv());
  { const ta = all('.side textarea').find(x => x.value === '{video: left}'); ok('The words box shows it', !!ta); ta.selectionStart = ta.selectionEnd = 0; const b = ta.closest('.f,.fldw,div').parentElement.querySelector('.wb-l') || D.querySelector('.side .wb-l'); click(b); await sleep(30); await sub('The presentation', 'Its name'); await sleep(330); v = slide('a1').layers.slice(-1)[0]; ok('Put in from the words box, where the cursor is', v.content.text === '{show: name}{video: left}', v.content.text); }
  { const add = () => $('whAdd'); ok('Every layer of a slide can have conditions', !!add()); click(add()); await sleep(30); click(item('The video')); await sleep(330); v = slide('a1').layers.slice(-1)[0]; ok('A condition is kept with the layer', JSON.stringify(v.when) === '{"m":"all","c":[{"k":"video","is":"on"}]}', v.when);
    click(add()); await sleep(30); click(item('A timer')); await sleep(330); v = slide('a1').layers.slice(-1)[0]; ok('...and another: the first timer', v.when.c.length === 2 && v.when.c[1].id === 't1' && v.when.c[1].n === 'Doors', v.when);
    const any = all('.side button').find(b => b.textContent === 'Any is so'); click(any); await sleep(330); ok('Any of them', slide('a1').layers.slice(-1)[0].when.m === 'any');
    ok('The layer stays on the canvas, to be worked on', pv().some(t => /1:24/.test(t)), pv());
    all('.wh .sh-ib, .wh button').slice(0, 1).forEach(b => click(b)); await sleep(330); ok('One taken away', slide('a1').layers.slice(-1)[0].when.c.length === 1); all('.wh button').slice(0, 1).forEach(b => click(b)); await sleep(330); ok('The last one taken away: no conditions at all', !('when' in slide('a1').layers.slice(-1)[0])); }
  { const n = slide('a1').layers.length; click($('shEdLink')); await sleep(30); await sub('The slide that is up', 'Its notes'); await sleep(330); ok('A new layer says the real thing at once', slide('a1').layers.length === n + 1 && pv().includes('softly'), pv()); const t = D.querySelector('#shEdStrip [data-slide="a1"]'); ok('...and so does the little picture of the slide', /softly/.test(t.textContent) && /verse two/.test(t.textContent), t.textContent); }

  // ---------- a file and a feed ----------
  const dlg = () => all('.lt-ask').pop(), foot = (t) => all('button', dlg()).find(b => b.textContent === t);
  click($('shEdLink')); await sleep(30); await sub('A text file', 'Choose a file'); ok('Choosing a file starts at the places', !!dlg() && /Documents/.test(dlg().textContent) && foot('Use this file').disabled, dlg() && dlg().textContent.slice(0, 200));
  click(all('.sh-fp .sh-row', dlg())[0]); await sleep(40); click(all('.sh-fl .sh-row', dlg()).find(b => /Host/.test(b.textContent))); await sleep(60); ok('What it says now is shown', /Welcome to church/.test($('shTxtSays').textContent) && !foot('Use this file').disabled);
  click(foot('Use this file')); await sleep(400); let d = T.doc(); v = slide('a1').layers.slice(-1)[0]; ok('It is kept, called after the file, and on the slide', d.txts.length === 1 && d.txts[0].name === 'Host' && d.txts[0].at === '/d/Host.txt' && v.content.text === '{file: Host}', [d.txts, v.content.text]); await sleep(150); ok('...the canvas says its words', pv().includes('Welcome to church'), pv());
  click($('shEdLink')); await sleep(30); await sub('A news feed', 'Add a feed'); { const i = $('shTxtAt'); i.value = 'news'; i.dispatchEvent(new W.Event('input')); ok('Not an address: said, and it can\u2019t be added', /isn.t a web address/.test(dlg().textContent) && foot('Add it').disabled); i.value = 'https://church.example/feed'; i.dispatchEvent(new W.Event('input')); await sleep(750); }
  ok('The headlines, clean and in one line', $('shTxtSays').textContent === 'Potluck & games on Friday   \u2022   Youth camp', $('shTxtSays').textContent); $('shTxtName').value = 'Host'; $('shTxtName').dispatchEvent(new W.Event('input')); click(foot('Add it')); await sleep(400); d = T.doc(); ok('A feed can have a file\u2019s name', d.txts.length === 2 && d.txts[1].k === 'feed' && d.txts[1].name === 'Host', d.txts);
  click($('shEdLink')); await sleep(30); { const m = item('A text file'); m.dispatchEvent(new W.MouseEvent('mouseenter')); click(m); await sleep(40); const c = item('Change or remove'); c.dispatchEvent(new W.MouseEvent('mouseenter')); click(c); await sleep(40); click(all('.ctx-it').filter(b => lbl(b) === 'Host').pop()); await sleep(80); }
  ok('Change or remove', !!dlg() && !!foot('Remove') && $('shTxtName').value === 'Host', dlg() && dlg().textContent.slice(0, 120)); $('shTxtName').value = 'Hosts {today}'; $('shTxtName').dispatchEvent(new W.Event('input')); click(foot('Save')); await sleep(400); d = T.doc();
  ok('Another name: what says it follows, the feed of that name doesn\u2019t', d.txts[0].name === 'Hosts today' && slide('a1').layers.some(l => l.content.text === '{file: Hosts today}') && slide('a1').layers.some(l => l.content.text === '{feed: Host}'), slide('a1').layers.map(l => l.content && l.content.text));
  click($('shEdDone')); await sleep(80); T.go('pa', 0); await sleep(250); ok('Up: only the file and the feed that are asked for, by their names', last().ln.file['hosts today'] === 'Welcome to church' && /Potluck/.test(last().ln.feed.host), last().ln);
  NET.file = 'New words'; await sleep(4200); ok('The file is saved again: the screens follow', last().ln.file['hosts today'] === 'New words', last().ln.file); NET.fileErr = 'That file isn\u2019t there any more.'; await sleep(3700); ok('It can\u2019t be read just now: the last words stay', last().ln.file['hosts today'] === 'New words'); NET.fileErr = '';
  { const L = E('showsForCloud(' + JSON.stringify(T.doc()) + ')'); ok('They are part of the library that syncs', L.txts.length === 2); ok('One without an address isn\u2019t kept', E('normShows({txts:[{k:"feed",at:"file:///etc"},{k:"file"},{k:"file",at:"/a.txt",name:"{x}"}]}).txts.length') === 1); }

  // ---------- reading a text file ----------
  { const { createMediaBin } = require('../mediabin.js'), http = require('http'), R = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-words-')), H = path.join(R, 'home'), Dd = path.join(H, 'Documents'); fs.mkdirSync(path.join(H, '.secret'), { recursive: true }); fs.mkdirSync(path.join(Dd, 'Sub'), { recursive: true });
    const w = (n, b) => { const f = path.join(Dd, n); fs.writeFileSync(f, b); return f; }, a = w('a.txt', 'Hello\nworld \u2013 ok'), u = w('u.txt', Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('Notepad', 'utf16le')])), l = w('l.csv', Buffer.from([0x63, 0x61, 0x66, 0xe9])), key = w('key.pem', 'private'), big = w('big.txt', '\u00e9'.repeat(40000)), hid = path.join(H, '.secret', 'x.txt'); fs.writeFileSync(hid, 'no'); w('.hidden.txt', 'no'); w('pic.png', 'x');
    let link = null; try { link = path.join(Dd, 'link.txt'); fs.symlinkSync(key, link); } catch (e) { link = null; }
    const gate = { cors() {}, deny: (res, t) => { res.writeHead(403); res.end(t); }, read: () => true, write: (q) => q.headers['x-from'] !== 'elsewhere' }, bin = createMediaBin({ dir: path.join(R, 'bin'), home: H }), srv = http.createServer((q, r) => { const x = new URL(q.url, 'http://x'); if (!bin.handle(q, r, { pathname: x.pathname, query: Object.fromEntries(x.searchParams) }, gate)) { r.writeHead(404); r.end(); } });
    await new Promise(r => srv.listen(0, '127.0.0.1', r)); const ask = (p, h) => new Promise(res => http.get({ host: '127.0.0.1', port: srv.address().port, path: p, headers: h || {} }, (r) => { const c = []; r.on('data', x => c.push(x)); r.on('end', () => { let j = null; try { j = JSON.parse(Buffer.concat(c).toString()); } catch (e) {} res({ code: r.statusCode, j }); }); })), get = (f, h) => ask('/bin/text?at=' + encodeURIComponent(f), h);
    ok('A text file\u2019s words', (await get(a)).j.text === 'Hello\nworld \u2013 ok'); ok('...as Notepad and Excel save them', (await get(u)).j.text === 'Notepad' && (await get(l)).j.text === 'caf\u00e9', [(await get(u)).j, (await get(l)).j]);
    { const j = (await get(big)).j; ok('A very long one: its beginning, no broken letter', j.more === true && /^\u00e9+$/.test(j.text) && j.text.length >= 32767, j.text.length); }
    const no = []; for (const f of [key, hid, path.join(Dd, '.hidden.txt'), 'a.txt', path.join(Dd, 'Sub'), path.join(Dd, 'none.txt'), '\\\\server\\share\\a.txt'].concat(link ? [link] : [])) { const r = await get(f); no.push(r.code + (r.j && r.j.text ? ' ' + r.j.text : '')); } ok('Anything else is refused: another kind, hidden, not a full address, a folder, gone, another computer\u2019s, a link to another kind', no.every(x => x === '400'), no);
    ok('A page from elsewhere can\u2019t ask', (await get(a, { 'x-from': 'elsewhere' })).code === 403);
    { const j = (await ask('/bin/dirs?texts=1&at=' + encodeURIComponent(Dd))).j; ok('The window that chooses one lists the text files only', j.texts.map(x => x.name).join() === ['a.txt', 'big.txt', 'l.csv'].concat(link ? ['link.txt'] : [], ['u.txt']).join() && j.dirs.map(x => x.name).join() === 'Sub', j.texts); }
    srv.close(); if (bin.close) bin.close(); fs.rmSync(R, { recursive: true, force: true }); }
  console.log('---- ' + pass + ' passed, ' + fail + ' failed');
  if (errors.length) console.log(errors.slice(0, 5)); process.exit(fail || errors.length ? 1 : 0);
})().catch(e => { console.log('**FAIL** ' + (e && e.stack || e)); process.exit(1); });
