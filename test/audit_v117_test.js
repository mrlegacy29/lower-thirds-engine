// The 1.17 bug sweep, lt.html side. Each check here failed before the fix it pins.
//
//   A. scripture parser: "Mark 6:30 PM" on an announcement is a time, not a verse; chapter or
//      verse 0 is no reference; "I John", "II Kings", "1st Peter", "Second Timothy", "1John"
//      and "2Cor" are the numbered books; a verse list ("3:16, 18", "8:28, 12:2") and a part
//      letter ("16a") stay in the reference instead of leaking into the verse text on air;
//      lower-case books come out in their proper case;
//   B. a live slide that has no words (an image or blank slide mid-deck) is a slide that does
//      not match an automation rule, not a clear: a "show when..." layer that is down stays
//      down instead of popping up on every blank slide; only a real clear releases the rules;
//   C. "Only with another layer" still needs content of its own: an empty Name linked to the
//      scripture is not put up as a bare plate;
//   D. a new config does not move layers that are already in order (moving a node cancels its
//      running CSS transitions, cutting a layer's exit short when an unrelated Take landed);
//   E. OBS's "Previously Referenced" list survives a reload of the output page (OBS refreshes
//      a browser source on a scene edit or restart), but a list older than 6 hours does not;
//   F. a Take the relay refuses says NOT SENT on the Take key, in red, and a Take that lands
//      puts it back to ON AIR;
//   G. Clear All with ProPresenter not answering says so in the Take caption and leaves the
//      Take key's icon and label alone (it used to replace the whole key with plain text);
//   H. Ctrl/Cmd+Enter typed into a naming dialog is the dialog's, not a Take;
//   I. turning the safe-area guides on or off is not a change to take to air.
//   (Add test verse staying off Program is pinned in evtest4.)
const { JSDOM } = require('jsdom');
const path = require('path');
const html = require('fs').readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
const { painted } = require('./_onair');

let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + extra)); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const errors = [];

function boot(url, opts) {
  opts = opts || {};
  const dom = new JSDOM(html, {
    url, runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.LT_PP_HOME = null;
      if (opts.seed) for (const k in opts.seed) w.localStorage.setItem(k, opts.seed[k]);
      w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { if (opts.onSse) opts.onSse(this); setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0);
      w.confirm = () => true; w.alert = () => {};
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.Element.prototype.scrollIntoView = function () {};
      w.fetch = opts.fetch || (() => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}), text: () => Promise.resolve('{}') }));
      const mon = (el) => el.id === 'pvMon' || el.id === 'pgMon';
      Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return mon(this) ? 960 : 0; } });
      Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', { configurable: true, get() { return mon(this) ? 540 : 0; } });
      w.console.error = (...a) => errors.push(a.join(' ')); w.onerror = (m) => errors.push(String(m));
    }
  });
  return { W: dom.window, D: dom.window.document };
}

(async () => {
  /* ======================================================= A. the parser */
  {
    const { W } = boot('http://localhost:7777/output');
    await sleep(200);
    const ps = W.parseScripture;
    const P = (t) => { const r = ps(t); return r ? { ref: r.ref, tr: r.translation, body: r.body } : null; };
    ok('A: "Mark 6:30 PM" on an announcement is a time, not a verse', P('Mark 6:30 PM \u2014 youth night') === null, JSON.stringify(P('Mark 6:30 PM \u2014 youth night')));
    ok('A: ... nor "Mark 6:30 p.m."', P('Join us Mark 6:30 p.m. in the hall') === null);
    ok('A: ... nor a line "Mark 6:30 PM" with the verse on the next slide line', (P('Mark 6:30 PM\nJohn 3:16 For God') || {}).ref === 'John 3:16');
    ok('A: verse 0 is no reference ("Acts 2:00")', P('Acts 2:00') === null);
    ok('A: chapter 0 is no reference', P('Psalm 0:1 hello') === null);
    const cases = [
      ['I John 1:9 If we confess our sins', '1 John 1:9', 'If we confess our sins'],
      ['II Kings 2:11 And it came to pass', '2 Kings 2:11', 'And it came to pass'],
      ['III John 1:2 Beloved', '3 John 1:2', 'Beloved'],
      ['1st Peter 5:7 Casting all your care', '1 Peter 5:7', 'Casting all your care'],
      ['Second Timothy 1:7 For God hath not given', '2 Timothy 1:7', 'For God hath not given'],
      ['1John 4:8 He that loveth not', '1 John 4:8', 'He that loveth not'],
      ['2Cor 5:17 Therefore if any man', '2 Cor 5:17', 'Therefore if any man'],
      ['John 3:16,18 For God', 'John 3:16, 18', 'For God'],
      ['Psalm 23:1, 4 The LORD', 'Psalm 23:1, 4', 'The LORD'],
      ['John 3:16a For God so loved', 'John 3:16a', 'For God so loved'],
      ['john 3:16 for god', 'John 3:16', 'for god'],
      ['John 3:16, For God so loved', 'John 3:16', 'For God so loved'],
    ];
    for (const [t, ref, body] of cases) {
      const r = P(t);
      ok('A: "' + t + '" -> ' + ref + ' / "' + body + '"', !!r && r.ref === ref && r.body === body, JSON.stringify(r));
    }
    const k = P('Romans 8:28, 12:2 KJV And we know');
    ok('A: a cross-chapter list keeps its translation tag', !!k && k.ref === 'Romans 8:28, 12:2' && k.tr === 'KJV' && k.body === 'And we know', JSON.stringify(k));
    // what worked before still does
    const old = [['John 3:16 For God so loved the world.', 'John 3:16', ''], ['John 3:16 NIV For God so loved', 'John 3:16', 'NIV'],
                 ['Genesis 1:1-2:3 In the beginning', 'Genesis 1:1-2:3', ''], ['Psalm 23:1 NASB95 The LORD is my shepherd', 'Psalm 23:1', 'NASB95'],
                 ['Isaiah 40:31 But they that wait', 'Isaiah 40:31', '']];
    for (const [t, ref, tr] of old) { const r = P(t); ok('A: still "' + t + '" -> ' + ref + (tr ? ' ' + tr : ''), !!r && r.ref === ref && r.tr === tr, JSON.stringify(r)); }
    ok('A: plain text is still not scripture', P('Welcome home') === null && P('I will mark it') === null);

    /* ======================================================= B, C, D on a real stage */
    const D = W.document;
    const host = D.createElement('div'); D.body.appendChild(host);
    const st = W.createStage(host, { interactive: false });
    const logo = W.createElement('media'); logo.name = 'Prayer logo'; logo.layout = { x: 0, y: 0, w: 400, h: 200 };
    logo.box.mediaSrc = 'data:image/png;base64,iVBORw0KGgo='; logo.box.mediaType = 'image';
    const cfg = W.defaultConfig();
    cfg.elements = [logo];
    cfg.rules = [{ id: 'r1', enabled: true, on: 'text', match: 'contains', pattern: 'pray', act: 'show', target: logo.id }];
    st.setConfig(cfg); await sleep(60);
    const logoOn = () => { const n = [...host.querySelectorAll('.lt-el')].find(x => x.querySelector('.lt-media')); return !!n && painted(n, W, D); };
    st.setLive({ ref: '', body: 'Let us pray', translation: '', rawText: 'Let us pray' }); await sleep(60);
    ok('B: the rule puts its layer up on a matching slide', logoOn());
    st.setLive({ ref: '', body: 'Announcements', translation: '', rawText: 'Announcements' }); await sleep(60);
    ok('B: a slide that does not match takes it down', !logoOn());
    st.setLive(null, true); await sleep(60);
    ok('B: a live slide with no words does not pop it back up', !logoOn());
    st.setLive({ ref: '', body: 'We pray', translation: '', rawText: 'We pray' }); await sleep(60);
    ok('B: (up again on the next matching slide)', logoOn());
    st.setLive(null, true); await sleep(60);
    ok('B: ... and a blank slide after it takes it down, as any other slide would', !logoOn());
    st.setLive(null); await sleep(60);
    ok('B: a real clear (no slide at all) still releases the rule: the layer is back to its own setting', logoOn());

    // C: linked to another layer, but nothing of its own to show
    const verse = W.createElement('scripture');
    verse.source = { kind: 'manual' }; verse.content = Object.assign({}, verse.content, { ref: 'John 1:1', body: 'In the beginning was the Word.' });
    verse.layout = { x: 100, y: 600, w: 1200, h: 200 };
    const who = W.createElement('name'); who.source = { kind: 'live' }; who.layout = { x: 100, y: 820, w: 600, h: 120 };
    who.vis = 'linked'; who.visWith = verse.id;
    const cfg2 = W.defaultConfig(); cfg2.elements = [verse, who];
    st.setLive(null); st.setConfig(cfg2); await sleep(80);
    const rootOf = (id) => [...host.querySelectorAll('.lt-el')][cfg2.elements.findIndex(e => e.id === id)];
    ok('C: the scripture it follows is on', painted(rootOf(verse.id), W, D));
    ok('C: an empty Name linked to it is not put up as a bare plate', !painted(rootOf(who.id), W, D));
    const cfg3 = JSON.parse(JSON.stringify(cfg2));
    cfg3.elements[1].source = { kind: 'manual' }; cfg3.elements[1].content = Object.assign({}, cfg3.elements[1].content, { name: 'Pastor Sam', title: 'Lead Pastor' });
    st.setConfig(cfg3); await sleep(80);
    ok('C: with a name of its own it follows the scripture up', painted(rootOf(who.id), W, D));

    // D: no restacking when the order has not changed
    const roots = [...host.querySelectorAll('.lt-el')];
    const vRoot = rootOf(verse.id), wRoot = rootOf(who.id);
    let moves = 0; const scaler = roots[0].parentNode, realAppend = scaler.appendChild.bind(scaler), realInsert = scaler.insertBefore.bind(scaler);
    scaler.appendChild = (n) => { moves++; return realAppend(n); };
    scaler.insertBefore = (n, r) => { moves++; return realInsert(n, r); };
    st.setConfig(JSON.parse(JSON.stringify(cfg3))); await sleep(40);
    ok('D: a config with the same order moves no layer', moves === 0, moves + ' moves');
    const swapped = JSON.parse(JSON.stringify(cfg3)); swapped.elements.reverse();
    st.setConfig(swapped); await sleep(40);
    const order = [...scaler.querySelectorAll(':scope > .lt-el')];
    ok('D: a new order still restacks them', moves > 0 && order.indexOf(wRoot) >= 0 && order.indexOf(wRoot) < order.indexOf(vRoot), moves + ' moves');
    W.close();
  }

  /* ======================================================= E. the output's list survives a reload */
  {
    const hist = { type: 'history' };
    let sse = null;
    const o1 = boot('http://localhost:7777/output', { onSse: (s) => { sse = s; } });
    await sleep(250);
    const W = o1.W;
    const cfg = W.defaultConfig();
    const h = W.createElement('history'); cfg.elements = [h];
    // drive the real output page: its poller reads the live slide through /pp
    let slide = 'John 3:16\nFor God so loved the world.';
    W.fetch = (u) => {
      const s = decodeURIComponent(String(u));
      if (/presentation\/active/.test(s)) return Promise.resolve({ ok: true, json: () => Promise.resolve({ presentation: { id: { uuid: 'x', name: 'Deck', index: 0 } } }) });
      if (/status\/layers/.test(s)) return Promise.resolve({ ok: true, json: () => Promise.resolve({ slide: true, media: true }) });
      if (/slide/.test(s)) return Promise.resolve({ ok: true, json: () => Promise.resolve({ current: { text: slide } }) });
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    };
    cfg.conn.host = '127.0.0.1'; cfg.conn.pollMs = 100; cfg._take = 5;
    if (sse && sse.onmessage) sse.onmessage({ data: JSON.stringify({ type: 'program', cfg }) });
    await sleep(500);
    slide = 'Romans 8:28\nAnd we know that in all things.'; await sleep(500);
    const saved = JSON.parse(W.localStorage.getItem('pplt.output.history.v1') || 'null');
    ok('E: the output keeps its list in its own storage', !!saved && Array.isArray(saved.list) && saved.list.join('|') === 'John 3:16|Romans 8:28', JSON.stringify(saved));
    const seedCfg = W.localStorage.getItem('pplt.program.v2');
    const chips1 = [...o1.D.querySelectorAll('#out-scaler .h-items .h-chip .tx')].filter(t => painted(t, W, o1.D)).map(t => t.textContent);
    ok('E: (both on air before the reload)', chips1.length === 2, chips1.join('|'));
    W.close();
    const seed = { 'pplt.output.history.v1': JSON.stringify(saved) };
    if (seedCfg) seed['pplt.program.v2'] = seedCfg;
    const o2 = boot('http://localhost:7777/output', { seed });
    await sleep(300);
    const chips = [...o2.D.querySelectorAll('#out-scaler .h-items .h-chip .tx')].filter(t => painted(t, o2.W, o2.D)).map(t => t.textContent);
    ok('E: after a reload (OBS refreshing the source) the list is back on air, in the same order', chips.length === 2 && chips.join('|') === chips1.join('|'), chips.join('|') + ' vs ' + chips1.join('|'));
    o2.W.close();
    const stale = { t: Date.now() - 7 * 3600e3, list: ['John 3:16', 'Romans 8:28'] };
    const o3 = boot('http://localhost:7777/output', { seed: Object.assign({}, seed, { 'pplt.output.history.v1': JSON.stringify(stale) }) });
    await sleep(300);
    const chips3 = [...o3.D.querySelectorAll('#out-scaler .h-items .h-chip .tx')].filter(t => painted(t, o3.W, o3.D)).map(t => t.textContent);
    ok('E: a list from more than 6 hours ago is not brought back', chips3.length === 0, chips3.join('|'));
    o3.W.close();
  }

  /* ======================================================= F-I. the console */
  {
    let refuse = false, posts = 0;
    const { W, D } = boot('http://localhost:7777/', {
      fetch: (u, o) => {
        const s = String(u);
        if (/\/config$/.test(s) && o && o.method === 'POST') {
          posts++;
          if (refuse) return Promise.resolve({ ok: false, status: 413, json: () => Promise.resolve({ ok: false, error: 'too large' }), text: () => Promise.resolve('{"ok":false}') });
        }
        if (/\/pp\b|\/pp\?/.test(s)) return Promise.reject(new TypeError('Failed to fetch'));
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ ok: true }), text: () => Promise.resolve('{"ok":true}') });
      }
    });
    await sleep(400);
    const $ = (id) => D.getElementById(id);
    const take = $('btnTrans'), cap = D.querySelector('.tb-cap');
    const label = () => (take.querySelector('span') || {}).textContent;
    const PV = () => JSON.parse(W.localStorage.getItem('pplt.preview.v2'));
    const key = (k, o) => { const t = (o && o.target) || D.body; t.dispatchEvent(new W.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o || {}))); };
    const ev = (n, type, o) => n.dispatchEvent(new W.MouseEvent(type, Object.assign({ bubbles: true, cancelable: true, button: 0 }, o || {})));
    // Preview and Program match: ON AIR, or TAKEN while nothing shows on Program, as here (1.88.0)
    const inStep = () => take.classList.contains('synced') && /^(ON AIR|TAKEN)$/.test(label());
    // a real change: select the first layer on Preview and nudge it
    const first = D.querySelector('#pv-scaler .lt-el');
    ev(first, 'pointerdown', { clientX: 300, clientY: 300 }); ev(D, 'pointerup', { clientX: 300, clientY: 300 }); await sleep(20);
    key('ArrowRight', { target: D.body }); await sleep(30);
    ok('F: an edit makes the Take key ready', label() === 'TAKE TO AIR', label());

    refuse = true;
    take.click(); await sleep(80);
    ok('F: a Take the relay refuses reads NOT SENT', label() === 'NOT SENT' && take.classList.contains('notsent'), label() + ' ' + take.className);
    ok('F: ... the caption says OBS did not get it', /didn't get the last Take/.test(cap.textContent), cap.textContent);
    refuse = false;
    take.click(); await sleep(80);
    ok('F: pressing it again, and landing, reads ON AIR, or TAKEN', inStep() && !take.classList.contains('notsent'), label());

    // G: Clear All with ProPresenter not answering
    const kids = take.children.length;
    W.ltClearAll(); await sleep(120);
    ok('G: Clear All leaves the Take key as it was (icon + label)', take.children.length === kids && !!take.querySelector('svg') && inStep(), take.innerHTML.slice(0, 80));
    ok('G: ... and says ProPresenter did not answer in the caption', /ProPresenter did not answer/.test(cap.textContent), cap.textContent);

    // H: Ctrl+Enter inside a naming dialog
    key('ArrowRight', { target: D.body }); await sleep(30);
    ok('H: (another edit waiting)', label() === 'TAKE TO AIR', label());
    const before = posts;
    const asked = W.askText('Name this look', 'Sunday', 'Save');
    await sleep(20);
    const inp = D.querySelector('.lt-ask input');
    key('Enter', { target: inp, ctrlKey: true }); await sleep(60);
    ok('H: Ctrl+Enter in the dialog does not take the edit to air', posts === before && label() === 'TAKE TO AIR', 'posts ' + (posts - before) + ', ' + label());
    await asked;
    take.click(); await sleep(80);

    // I: the safe-area guides
    ok('I: (on air and in step)', inStep(), label());
    // flip them the way an operator does: right-click empty Preview > Safe-area guides
    const safe0 = !!PV().out.safe;
    $('pv-scaler').getBoundingClientRect = () => ({ left: 0, top: 0, width: 960, height: 540, right: 960, bottom: 540, x: 0, y: 0 });
    const safeItem = async () => { ev($('pvMon'), 'contextmenu', { button: 2, clientX: 10, clientY: 10 }); await sleep(60);
      return D.querySelector('.ctx-menu .ctx-it[data-ctx="safe"]'); };
    let it = await safeItem();
    if (it) { ev(it, 'click'); await sleep(60); }
    ok('I: (the guides changed)', !!it && !!PV().out.safe === !safe0);
    ok('I: turning the safe-area guides on is not a change waiting for Take', inStep(), label());
    it = await safeItem();
    if (it) { ev(it, 'click'); await sleep(60); }
    ok('I: ... nor is turning them off', !!it && !!PV().out.safe === safe0 && inStep(), label());

    W.close();
  }

  const real = errors.filter(e => !/Not implemented|navigation/i.test(e));
  ok('no console errors', real.length === 0, real.slice(0, 3).join(' | '));
  console.log('\nAUDIT 1.17 RESULT  pass=' + pass + '  fail=' + fail);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
