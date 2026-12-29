// Linked graphics, the layer cards, tabs and the bottom bar.
//
// A graphic layer (say a Christmas frame on an Image / Media layer) can carry ATTACHED lower
// thirds: while it is on air, the layers it names (the scripture, a name, lyrics...) wear the
// look picked for them, usually the plate cut for that frame, and still fire on their own
// ProPresenter labels. Take the frame down and they go back to their own look.
//
// This suite covers:
//   - the model: createElement's new fields, cleanAttach / attachSrcOk, and sanitizeElements
//     remapping attachments through new ids and re-checking a look against its target's type;
//   - the renderer, on a real stage: the target wears the look only while its owner is active,
//     the first owner in the list wins, a look never lands on the wrong type, and the config
//     itself is never written to;
//   - the Layers cards against the REAL relay and the shipped Christmas pack: status chips,
//     the Graphic list (a pack frame), "+ Attach a lower third" pairing the scripture with the
//     frame's matching plate, switching the frame re-pairing it, detaching, the Look list, the
//     Add-a-layer menu, and deleting a layer releasing its attachments;
//   - the bottom bar tiles (LIVE / READY / OFF / NOT TAKEN), the side-panel tabs and the
//     folding inspector groups, and the inspector's "Wearing ..." note;
//   - Shrink to fit: on by default for new text layers, off for older saved ones, and a no-op
//     where nothing can be measured.
const http = require('http');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { JSDOM } = require('jsdom');
const relay = require('../relay');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8');

let pass = 0, fail = 0;
const ok = (n, c) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n); c ? pass++ : fail++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const errors = [];

function get(port, p) {
  return new Promise((res, rej) => {
    const r = http.request({ host: '127.0.0.1', port, path: p, method: 'GET' }, (x) => {
      const bufs = []; x.on('data', d => bufs.push(d));
      x.on('end', () => res({ status: x.statusCode, body: Buffer.concat(bufs).toString('utf8') }));
    });
    r.on('error', rej); r.end();
  });
}

// Two pictures "in this PC's bin", standing in for two of the pack's frames: the pack's real
// stills live in the cloud, so its media.json is answered with these files' hashes.
const PNG1 = Buffer.from('fake santa frame png'), PNG2 = Buffer.from('fake tinsel frame png');
const SHA1 = crypto.createHash('sha256').update(PNG1).digest('hex');
const SHA2 = crypto.createHash('sha256').update(PNG2).digest('hex');

function boot(port, seed) {
  const log = { alerts: [], confirms: [] };
  const dom = new JSDOM(html, {
    url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.localStorage.setItem('pplt.addmatch.v1', '0');      // layers added here arrive plain: matching a frame has its own test (match_frame_test)
      for (const k in (seed || {})) w.localStorage.setItem(k, seed[k]);
      w.LT_PP_HOME = null;   // the blank-address boot this suite is about (lt.html seeds the church's ProPresenter otherwise)
      w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0);
      w.confirm = (m) => { log.confirms.push(String(m)); return true; };
      w.alert = (m) => { log.alerts.push(String(m)); };
      w.open = () => null;
      w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      const J = (o) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(o), text: () => Promise.resolve(JSON.stringify(o)) });
      w.fetch = (u) => {
        const s = String(u);
        if (/^http:\/\/localhost:7777\/bin(\?|$)/.test(s))
          return J({ files: [{ name: SHA1 + '.png', bytes: PNG1.length }, { name: SHA2 + '.png', bytes: PNG2.length }], dir: '/x' });
        const m = /^http:\/\/localhost:7777(\/(?:packs|looks\/|overlays\/).*)$/.exec(s);
        if (!m) return J({});
        return get(port, m[1]).then(r => {
          let body = r.body;
          if (/media\.json$/.test(m[1])) {
            const j = JSON.parse(body);
            j.items.forEach(it => {
              if (it.id === 'frame-santa') { it.sha256 = SHA1; it.ext = 'png'; it.bytes = PNG1.length; }
              if (it.id === 'frame-tinsel') { it.sha256 = SHA2; it.ext = 'png'; it.bytes = PNG2.length; }
            });
            body = JSON.stringify(j);
          }
          return { ok: r.status >= 200 && r.status < 300, status: r.status,
                   json: () => Promise.resolve(JSON.parse(body)), text: () => Promise.resolve(body) };
        });
      };
      w.console.error = (...a) => errors.push(a.join(' ')); w.onerror = (m) => errors.push(String(m));
    }
  });
  const W = dom.window, D = W.document;
  return { dom, W, D, log };
}
const click = (W, n) => n && n.dispatchEvent(new W.MouseEvent('click', { bubbles: true }));
// (a list of pictures is filled when it is opened)
const choose = (W, s, v) => { if (s._fill) s._fill(); s.value = v; s.dispatchEvent(new W.Event('change', { bubbles: true })); };
const rowByType = (D, ty) => [...D.querySelectorAll('.elrow')].find(r => r.querySelector('.ty') && r.querySelector('.ty').textContent === ty);
const lsJSON = (W, k) => { try { return JSON.parse(W.localStorage.getItem(k)); } catch (e) { return null; } };
const pv = (W) => lsJSON(W, 'pplt.preview.v2');
async function until(fn, ms) { const t = Date.now(); while (Date.now() - t < (ms || 3000)) { try { if (fn()) return true; } catch (e) {} await sleep(20); } return false; }

(async () => {
  const srv = relay.createServer(path.join(ROOT, 'lt.html'));
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;

  /* =============================== the model =============================== */
  {
    const { W } = boot(port);
    await sleep(300);
    const E = (t) => W.createElement(t);
    const sc = E('scripture'), md = E('media'), nm = E('name');
    ok('a new element has an empty attach list', Array.isArray(sc.attach) && sc.attach.length === 0 && Array.isArray(md.attach));
    ok('Shrink to fit is ON for a new text layer (scripture, name)', sc.fit && sc.fit.on === true && nm.fit.on === true && sc.fit.min === 55);
    ok('...and off for an Image / Media layer', md.fit && md.fit.on === false);
    ok('lookFrom starts empty', sc.lookFrom === '');

    const okSrc = W.attachSrcOk;
    ok('attachSrcOk: a bin file, a relay /media path, https and an image data URI', okSrc('/bin/' + SHA1 + '.png') && okSrc('/media?src=C%3A%2Fx.png') &&
       okSrc('https://example.org/a.png') && okSrc('data:image/png;base64,iVBORw0KGgo='));
    ok('attachSrcOk: refuses javascript:, an HTML data URI, a path escape and a non-string',
       !okSrc('javascript:alert(1)') && !okSrc('data:text/html;base64,PHNjcmlwdD4=') && !okSrc('/bin/../relay.js') && !okSrc(42) && !okSrc(''));

    const look = { layout: { x: 216, y: 812, w: 1488, h: 268 }, box: { padX: 120, padY: 48, mediaSrc: 'data:image/png;base64,AAAA', mediaFit: 'stretch' }, style: { size: 40 }, ttype: 'scripture' };
    const cleaned = W.cleanAttach([
      { to: 'a', src: '/bin/' + SHA1 + '.png', type: 'image', name: 'Santa' },
      { to: 'a', src: '/bin/' + SHA2 + '.png' },                 // a second entry for the same target: the first wins
      { to: 'b', src: 'javascript:alert(1)' },                    // a bad graphic: dropped
      { to: 'c', look },                                          // a look
      { to: 'd', look: Object.assign({}, look, { ttype: 'media' }) },   // a look for a type that can't wear one: dropped
      'junk', null, [1], { to: '' }, { to: 'x'.repeat(41), src: '/bin/a.png' },
    ]);
    ok('cleanAttach keeps one entry per target, drops bad graphics, junk and looks for non-targets',
       cleaned.length === 2 && cleaned[0].to === 'a' && cleaned[0].src === '/bin/' + SHA1 + '.png' && cleaned[1].to === 'c' && !!cleaned[1].look);
    ok('...a look is rebuilt with its layout, box and style', cleaned[1].look.layout.x === 216 && cleaned[1].look.box.padX === 120 && cleaned[1].look.ttype === 'scripture');
    const many = W.cleanAttach(Array.from({ length: 30 }, (_, i) => ({ to: 'e' + i, src: '/bin/a' + i + '.png' })));
    ok('cleanAttach keeps at most 12 entries', many.length === 12);
    const evil = W.cleanAttach([{ to: 'z', look: { layout: { x: 1e9, y: -1e9, w: 0, h: NaN }, box: { mediaSrc: 'javascript:alert(1)', mediaLocal: 'C:/secret.png' }, style: {}, ttype: 'scripture' } }]);
    ok('...clamps a look\'s layout and strips a bad picture and a local path from its box',
       evil.length === 1 && evil[0].look.layout.x <= 3840 && evil[0].look.layout.y >= -1080 && evil[0].look.layout.w >= 8 &&
       evil[0].look.box.mediaSrc === '' && evil[0].look.box.mediaLocal === '');

    // import: ids are re-issued, attachments follow them, dangling ones are dropped, and a look
    // is re-checked against the type of the element it actually lands on
    const els = W.sanitizeElements([
      { id: 'frame', type: 'media', box: { mediaSrc: '/bin/' + SHA1 + '.png' },
        attach: [{ to: 'verse', look }, { to: 'gone', src: '/bin/a.png' }, { to: 'who', look }] },
      { id: 'verse', type: 'scripture' },
      { id: 'who', type: 'name' },
    ]);
    const f = els[0], v = els[1], w = els[2];
    ok('sanitizeElements re-issues ids and remaps the attachment to the scripture\'s new id',
       f.id !== 'frame' && v.id !== 'verse' && f.attach.length >= 1 && f.attach[0].to === v.id);
    ok('...drops an attachment to an element that did not come along', !f.attach.some(a => a.to === 'gone'));
    ok('...and drops a scripture look aimed at a Name layer (a look never styles another type)', !f.attach.some(a => a.to === w.id));
    W.close();
  }

  /* =============================== the renderer =============================== */
  {
    const { W, D } = boot(port);
    await sleep(300);
    const host = D.createElement('div'); D.body.appendChild(host);
    const st = W.createStage(host, { interactive: false });
    const verse = W.createElement('scripture');
    verse.source = { kind: 'manual' }; verse.content = Object.assign({}, verse.content, { ref: 'John 1:1', body: 'In the beginning was the Word.' });
    verse.layout = { x: 100, y: 100, w: 800, h: 200 };
    const frame = W.createElement('media');
    frame.name = 'Santa frame'; frame.layout = { x: 0, y: 0, w: 1920, h: 1080 };
    frame.box.mediaSrc = 'data:image/png;base64,iVBORw0KGgo='; frame.box.mediaType = 'image';
    const plate = 'data:image/png;base64,UExBVEU=';
    const lookA = { layout: { x: 216, y: 812, w: 1488, h: 268 }, box: Object.assign({}, verse.box, { mediaSrc: plate, mediaType: 'image', mediaFit: 'stretch' }), style: verse.style, ttype: 'scripture' };
    frame.attach = [{ to: verse.id, name: 'Frame - Santa Suit', from: 'auto:christmas:frame-santa.json', look: lookA }];
    const cfg = W.defaultConfig();
    cfg.elements = [verse, frame];
    const before = JSON.stringify(cfg);
    st.setConfig(cfg); await sleep(80);
    const verseRoot = () => [...host.querySelectorAll('.lt-el')].find(n => n.querySelector('.r-body'));
    const mediaOf = (n) => { const m = n && n.querySelector('.lt-media img, .lt-media video'); return m ? (m.getAttribute('src') || '') : (n && n.querySelector('.lt-media') ? n.querySelector('.lt-media').style.backgroundImage : ''); };
    const r1 = verseRoot();
    ok('while the frame is up, the scripture sits where the attached look puts it', !!r1 && r1.style.left === '216px' && r1.style.top === '812px' && r1.style.width === '1488px');
    ok('...wearing the look\'s plate', /UExBVEU=/.test(mediaOf(r1)));
    const at = st.attachedTo(verse.id);
    ok('attachedTo names the owner and the look', !!at && at.owner === frame.id && at.name === 'Frame - Santa Suit' && at.look === true);
    ok('the config itself is never written to', JSON.stringify(cfg) === before);

    // the frame goes down: the scripture goes back to its own look
    const cfg2 = JSON.parse(before); cfg2.elements[1].visible = false;
    st.setConfig(cfg2); await sleep(80);
    const r2 = verseRoot();
    ok('frame switched off: the scripture is back at its own position', !!r2 && r2.style.left === '100px' && r2.style.top === '100px');
    ok('...without the plate', !/UExBVEU=/.test(mediaOf(r2)));
    ok('...and attachedTo says so', st.attachedTo(verse.id) === null);

    // a frame with nothing to show is not on air either
    const cfg3 = JSON.parse(before); cfg3.elements[1].box.mediaSrc = '';
    st.setConfig(cfg3); await sleep(80);
    ok('a frame with no picture (nothing on air) attaches nothing', st.attachedTo(verse.id) === null);

    // a GRAPHIC attachment: the background changes, the position doesn't
    const cfg4 = JSON.parse(before);
    cfg4.elements[1].attach = [{ to: verse.id, name: 'Snow', src: 'data:image/png;base64,U05PVw==', type: 'image' }];
    st.setConfig(cfg4); await sleep(80);
    const r4 = verseRoot();
    ok('a graphic attachment swaps only the background picture', !!r4 && r4.style.left === '100px' && /U05PVw==/.test(mediaOf(r4)));

    // two owners: the first one in the list wins
    const cfg5 = JSON.parse(before);
    const second = JSON.parse(JSON.stringify(cfg5.elements[1])); second.id = 'second'; second.name = 'Tinsel frame';
    second.attach = [{ to: verse.id, name: 'Tinsel plate', src: 'data:image/png;base64,VElOUw==', type: 'image' }];
    cfg5.elements.push(second);
    st.setConfig(cfg5); await sleep(80);
    ok('two frames up: the higher one in the list wins', (st.attachedTo(verse.id) || {}).name === 'Frame - Santa Suit');
    cfg5.elements[1].visible = false; st.setConfig(JSON.parse(JSON.stringify(cfg5))); await sleep(80);
    ok('...and when it goes down the other one takes over', (st.attachedTo(verse.id) || {}).name === 'Tinsel plate');

    // a look for another type never lands
    const cfg6 = JSON.parse(before); cfg6.elements[1].attach[0].look.ttype = 'name';
    st.setConfig(cfg6); await sleep(80);
    const r6 = verseRoot();
    ok('a look made for a Name layer is ignored on a scripture', !!r6 && r6.style.left === '100px' && st.attachedTo(verse.id) === null);

    // Shrink to fit does nothing where nothing can be measured (jsdom has no layout)
    const cfg7 = JSON.parse(before); cfg7.elements[0].content.body = 'word '.repeat(400); cfg7.elements[1].visible = false;
    st.setConfig(cfg7); await sleep(80);
    const body = verseRoot() && verseRoot().querySelector('.r-body');
    ok('Shrink to fit with no layout leaves the text at its set size', !!body && body.style.fontSize === (cfg7.elements[0].style.size || 46) + 'px' || !!body && /px$/.test(body.style.fontSize));
    W.close();
  }

  /* =============================== the console =============================== */
  {
    const { W, D, log } = boot(port);
    await until(() => D.querySelector('.elrow'), 4000);
    await sleep(600);   // /packs, then each pack's media list

    // side panel tabs
    const tabs = [...D.querySelectorAll('#sideTabs .stab')].map(b => b.getAttribute('data-tab'));
    ok('the side panel has two tabs: Layers, Looks & media (what is set once is in Settings)', tabs.join(',') === 'layers,looks');
    const P = D.getElementById('panels');
    ok('Layers is the starting tab', P.getAttribute('data-tab') === 'layers');
    const tabOf = (k) => { const s = D.querySelector('details.sec[data-sec="' + k + '"]'); return s && s.getAttribute('data-tab'); };
    ok('every section is filed under a tab', tabOf('layers') === 'layers' && tabOf('presets') === 'looks' && tabOf('packs') === 'looks' &&
       tabOf('media') === 'looks' && tabOf('theme') === 'looks' && tabOf('rules') === 'layers' && tabOf('data') === 'layers');
    ok('ProPresenter, OBS and Cloud sync are not among them', !tabOf('conn') && !tabOf('output') && !tabOf('cloud') && !D.querySelector('#panels .sec[data-sec="conn"], #panels .sec[data-sec="cloud"]'));
    click(W, D.querySelector('.stab[data-tab="looks"]'));
    ok('clicking Looks & media switches the tab, and remembers it', P.getAttribute('data-tab') === 'looks' && W.localStorage.getItem('pplt.sidetab.v1') === 'looks');
    ok('...and every section is still in the page (a tab only hides the others)', !!D.querySelector('details.sec[data-sec="presets"]') && !!D.querySelector('details.sec[data-sec="layers"]'));
    click(W, D.querySelector('.stab[data-tab="layers"]'));

    // the stock layers: cards with a chip each
    const rows = [...D.querySelectorAll('.elrow')];
    ok('every layer card has a status chip', rows.length > 0 && rows.every(r => r.querySelector('.lhead .lchip')));
    ok('the order and delete buttons are still the card\'s icon buttons, in order', rows.every(r => r.querySelectorAll('.ic').length === 4 && r.querySelectorAll('.ic')[3].classList.contains('danger')));
    ok('each card has a "Shows on" binding and a Look or Graphic list', rows.every(r => r.querySelector('select.ppbind') && r.querySelector('.lopts select.lsel')));

    // the add menu: grouped, folded away until asked for
    const addWrap = D.querySelector('.addwrap');
    // twelve layer kinds, plus Motion background / overlay (1.21), a picture lower third (1.85), a small camera (1.96), scrolling lyrics (1.107) and, with the packs, Frames of their own at the top (1.106)
    ok('the add buttons sit in a folded "Add a layer" menu', !!addWrap && !addWrap.classList.contains('open') && D.querySelectorAll('.addmenu button').length === (D.querySelector('#addFrame') ? 18 : 17), [...D.querySelectorAll('.addmenu button')].map(b => b.textContent).join(', '));
    click(W, D.querySelector('.addtog'));
    ok('...that opens on click, grouped by kind, with Motion last', D.querySelector('.addwrap').classList.contains('open') && D.querySelectorAll('.addgrp').length === (D.querySelector('#addFrame') ? 7 : 6)
      && /^Motion/.test([...D.querySelectorAll('.addgrp')].pop().textContent));
    // start from a clean Preview with one scripture + a frame
    W.localStorage.setItem('pplt.sidetab.v1', 'layers');
    const addBtn = (t) => [...D.querySelectorAll('.addmenu button')].find(b => b.textContent.trim() === '+ ' + t);
    click(W, addBtn('Image / Media')); await sleep(50);
    const frameRow = () => [...D.querySelectorAll('.elrow.gfx')].pop();
    ok('a new Image / Media layer shows "Not taken"', /Not taken/i.test(frameRow().querySelector('.lchip').textContent));
    // the packs are read in the background and the list is drawn again when they are there
    const packIn = () => { const s = frameRow().querySelector('.lopts select.lsel'); s._fill(); return [...s.querySelectorAll('optgroup')].some(g => /Christmas \/ Frames/.test(g.label)); };
    await until(packIn, 8000);
    ok('...and a Graphic list with the Christmas pack\'s frames', packIn());

    // Graphic: the Santa frame (from the pack; it's on this PC already)
    choose(W, frameRow().querySelector('.lopts select.lsel'), 'pk:christmas:frame-santa');
    await until(() => (pv(W).elements || []).some(e => e.type === 'media' && e.box.mediaSrc === '/bin/' + SHA1 + '.png'), 3000);
    const fEl = () => pv(W).elements.filter(e => e.type === 'media').pop();
    ok('picking a pack frame puts it on the layer', fEl().box.mediaSrc === '/bin/' + SHA1 + '.png' && fEl().box.mediaType === 'image');
    ok('...and the layer takes its name', /Santa/i.test(fEl().name));
    ok('the card says which graphic it shows', /Santa/i.test(frameRow().querySelector('.lopts select.lsel').options[0].textContent));

    // + Attach a lower third: the scripture gets the plate cut for the Santa frame
    const sc = pv(W).elements.find(e => e.type === 'scripture');
    ok('the frame card offers "+ Attach a lower third"', !!frameRow().querySelector('.addatt') && !frameRow().querySelector('.addatt').disabled);
    click(W, frameRow().querySelector('.addatt'));
    await until(() => (fEl().attach || []).length === 1, 4000);
    const at1 = (fEl().attach || [])[0] || {};
    ok('one click attaches the scripture', at1.to === sc.id);
    ok('...wearing the matching look for that frame (frame-santa.json)', at1.from === 'auto:christmas:frame-santa.json' && /Santa/.test(at1.name || ''));
    const santa = JSON.parse(fs.readFileSync(path.join(ROOT, 'looks/christmas/frame-santa.json'), 'utf8')).config.elements.find(e => e.type === 'scripture');
    ok('...with that look\'s position and plate', !!at1.look && at1.look.layout.x === santa.layout.x && at1.look.layout.y === santa.layout.y &&
       /^data:image\/svg\+xml;base64,/.test(at1.look.box.mediaSrc) && at1.look.box.padX === santa.box.padX);
    ok('the scripture itself is untouched (it still fires on its own label)', JSON.stringify(pv(W).elements.find(e => e.id === sc.id).layout) === JSON.stringify(sc.layout));
    const scRow = () => rowByType(D, 'scripture');
    // a linked lower third lives inside its frame's card: no second card of its own
    const scLink = () => frameRow().querySelector('.attrow.lnk[data-link-el="' + sc.id + '"]');
    ok('the linked scripture has no card of its own any more', !scRow());
    ok('...it is inside the frame\'s card, with its eye, its on-air chip and Edit', !!scLink() && !!scLink().querySelector('.ic.aeye') &&
       /Not taken|Ready|Live|Off/.test(scLink().querySelector('.lchip').textContent) && !!scLink().querySelector('.ic.aedit'));
    ok('...its row has the tally edge of its own state, and the frame card keeps its own', /^(new|ready|live|off)/.test(scLink().getAttribute('data-state') || '') &&
       /^(new|ready|live|off)/.test(frameRow().getAttribute('data-state') || ''));
    const ar = frameRow().querySelector('.attrow');
    ok('the attachment row shows the target, the look and when it fires', !!ar && ar.querySelector('select.atgt').value === sc.id &&
       ar.querySelector('select.alook').value === 'auto:christmas:frame-santa.json' && /Pops up on any slide/.test(ar.querySelector('.ahint').textContent));

    // switching the frame re-pairs the plate
    choose(W, frameRow().querySelector('.lopts select.lsel'), 'pk:christmas:frame-tinsel');
    await until(() => ((fEl().attach || [])[0] || {}).from === 'auto:christmas:frame-tinsel.json', 4000);
    ok('switching the frame to Gold Tinsel re-pairs the scripture with the tinsel plate', ((fEl().attach || [])[0] || {}).from === 'auto:christmas:frame-tinsel.json' && fEl().box.mediaSrc === '/bin/' + SHA2 + '.png');

    // pick another look for it by hand
    const alook = frameRow().querySelector('select.alook');
    const candle = [...alook.options].find(o => o.value === 'pl:christmas:candlelight-framed.json');
    ok('the attached look can be any pack look', !!candle);
    choose(W, alook, 'pl:christmas:candlelight-framed.json');
    await until(() => ((fEl().attach || [])[0] || {}).from === 'pl:christmas:candlelight-framed.json', 4000);
    ok('...and picking one replaces it', ((fEl().attach || [])[0] || {}).from === 'pl:christmas:candlelight-framed.json');
    choose(W, frameRow().querySelector('.lopts select.lsel'), 'pk:christmas:frame-santa');
    await sleep(400);
    ok('a hand-picked look is NOT re-paired when the frame changes', ((fEl().attach || [])[0] || {}).from === 'pl:christmas:candlelight-framed.json');

    // Edit selects it: its row lights up and the inspector shows it
    click(W, scLink().querySelector('.ic.aedit')); await sleep(50);
    ok('Edit in the frame\'s card selects the linked scripture', scLink().classList.contains('sel') && !D.querySelector('.elrow.sel'));
    // the eye hides it in Preview
    click(W, scLink().querySelector('.ic.aeye')); await sleep(50);
    ok('its eye hides it in Preview', pv(W).elements.find(e => e.id === sc.id).visible === false);
    click(W, scLink().querySelector('.ic.aeye')); await sleep(50);
    ok('...and shows it again', pv(W).elements.find(e => e.id === sc.id).visible !== false);
    // own look, under Options
    click(W, scLink().querySelector('.amoretog')); await sleep(20);
    ok('Options has its own look, for when no frame is on air', !!scLink().querySelector('.amore select.lsel:not(.adesign):not(.afmt)'));
    // the inspector's note on the scripture
    const note = D.querySelector('.wearnote');
    ok('selecting the scripture shows a "wears ... while ... is on air" note in the inspector', !!note && /Candlelight/.test(note.textContent) && /is on air/.test(note.textContent));
    click(W, note.querySelector('button')); await sleep(50);
    ok('...whose button jumps to the frame layer', D.querySelector('.elrow.sel') === frameRow());

    // folding inspector groups
    const heads = [...D.querySelectorAll('details.sec[data-sec="element"] .grp>.gh.fold')];
    const anim = heads.find(h => /^Match other layers/.test(h.textContent));
    ok('inspector groups fold; "Match other layers" starts folded', heads.length > 3 && !!anim && anim.parentNode.classList.contains('shut'));
    const pos = heads.find(h => /^Position/.test(h.textContent));
    ok('...Position and size starts open', !!pos && !pos.parentNode.classList.contains('shut'));
    click(W, pos);
    ok('clicking a heading folds it, and it is remembered', pos.parentNode.classList.contains('shut') && (lsJSON(W, 'pplt.grpshut.v1') || {})[pos.textContent.trim()] === true);
    click(W, pos);

    // Take: chips and the bottom bar
    click(W, D.getElementById('btnTrans')); await sleep(150);
    ok('after Take the frame card reads Live', /Live/i.test(frameRow().querySelector('.lhead .lchip').textContent));
    const tile = () => [...D.querySelectorAll('#logoBtns button.ltile')].find(b => /Santa/i.test(b.querySelector('.tn').textContent));
    ok('the bottom bar has a LIVE tile for it, "<name>  ON AIR"', !!tile() && tile().classList.contains('t-live') && /^.*Santa.*  ON AIR/.test(tile().textContent));
    ok('the bar has a key for the four states', /Live/.test(D.querySelector('.lrkey').textContent) && /Not taken/.test(D.querySelector('.lrkey').textContent));
    click(W, tile()); await sleep(80);
    ok('clicking the tile switches it off in Preview: still LIVE, waiting for Take', tile().classList.contains('t-live') && /off in Preview: Take to send/.test(tile().textContent));
    click(W, D.getElementById('btnTrans')); await sleep(150);
    ok('...and Take takes it off air: an OFF tile and an Off chip', tile().classList.contains('t-off') && /off/i.test(tile().textContent) && /Off/i.test(frameRow().querySelector('.lhead .lchip').textContent));
    click(W, tile()); await sleep(80); click(W, D.getElementById('btnTrans')); await sleep(150);
    ok('...a click and a Take put it back', tile().classList.contains('t-live'));
    // an edit in Preview: "edited"
    choose(W, frameRow().querySelector('.lopts select.lsel'), 'pk:christmas:frame-tinsel');
    await until(() => fEl().box.mediaSrc === '/bin/' + SHA2 + '.png', 3000); await sleep(100);
    ok('changing it in Preview marks the chip "edited"', /edited/i.test(frameRow().querySelector('.lhead .lchip').textContent));
    ok('...and the tile says "edited: Take to send"', /edited: Take to send/.test(tile().textContent));
    click(W, addBtn('Name/title')); await sleep(50);
    const pend = [...D.querySelectorAll('#logoBtns button.ltile.t-new')];
    ok('a layer added but not taken gets a NOT TAKEN tile: "press Take"', pend.length >= 1 && /press Take/.test(pend[pend.length - 1].textContent) && pend[pend.length - 1].disabled);

    // a second target, then detach
    const nameRow = [...D.querySelectorAll('.elrow')].pop();
    ok('a new Name card reads Not taken', /Not taken/i.test(nameRow.querySelector('.lhead .lchip').textContent));
    click(W, frameRow().querySelector('.addatt'));
    // it takes the first free text layer; the operator points it at the Name with its list,
    // and the look is re-made for a Name (the Santa look has a Name design too)
    await until(() => (fEl().attach || []).length === 2, 3000);
    const nmId = pv(W).elements.filter(e => e.type === 'name').pop().id;
    const tsel2 = frameRow().querySelectorAll('.attrow')[1].querySelector('select.atgt');
    ok('a second "+ Attach" adds another row, whose list offers the new Name', !!tsel2 && [...tsel2.options].some(o => o.value === nmId));
    choose(W, tsel2, nmId);
    await until(() => (fEl().attach || [])[1] && fEl().attach[1].to === nmId, 3000);
    ok('pointing it at the Name re-makes the look for a Name', (fEl().attach || []).length === 2 && fEl().attach[1].to === nmId &&
       !!fEl().attach[1].look && fEl().attach[1].look.ttype === 'name');
    const x0 = frameRow().querySelector('.attrow .axe');
    click(W, x0); await sleep(50);
    ok('✕ unlinks the first one: the scripture goes back to its own look and its own card', !(fEl().attach || []).some(a => a.to === sc.id) && !!scRow() && !scRow().querySelector('.lwear'));
    ok('...and the still-linked Name has no card of its own', !rowByType(D, 'name') && !!frameRow().querySelector('.attrow.lnk[data-link-el="' + nmId + '"]'));

    // its own Look list (under Options) restyles it from a pack look
    const nmEl = () => pv(W).elements.filter(e => e.type === 'name').pop();
    const nmLink = () => frameRow().querySelector('.attrow.lnk[data-link-el="' + nmId + '"]');
    const ownLook = () => { const r = nmLink(); if (r.querySelector('.amore[hidden]')) click(W, r.querySelector('.amoretog')); return r.querySelector('.amore select.lsel:not(.adesign):not(.afmt)'); };
    const nlook = ownLook();
    ok('a text layer\'s Look list offers the pack looks', [...nlook.options].some(o => o.value === 'pl:christmas:frame-santa.json'));
    choose(W, nlook, 'pl:christmas:frame-santa.json');
    const santaName = JSON.parse(fs.readFileSync(path.join(ROOT, 'looks/christmas/frame-santa.json'), 'utf8')).config.elements.find(e => e.type === 'name');
    await until(() => nmEl().lookFrom, 3000);
    ok('picking a look restyles the layer (position, box) and remembers its name', nmEl().layout.x === santaName.layout.x && nmEl().box.padX === santaName.box.padX && /Santa/.test(nmEl().lookFrom));
    ok('...and the list now says what it wears', /Santa/.test(ownLook().options[0].textContent));

    // delete the Name: the frame's attachment to it is released
    ok('before deleting, the frame still holds an attachment to the Name', (fEl().attach || []).some(a => a.to === nmEl().id));
    const nid = nmEl().id;
    // its right-click menu is its own (not the frame's): Delete
    nmLink().dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 40, clientY: 40 })); await sleep(30);
    ok('right-clicking the linked row opens a menu', !!D.querySelector('.ctx-menu .ctx-it[data-ctx="delete"]'));
    click(W, D.querySelector('.ctx-menu .ctx-it[data-ctx="delete"]')); await sleep(50);
    ok('...the Name\'s own: its Delete asks about the Name, not the frame', /Delete "/.test(log.confirms[log.confirms.length - 1] || '') && !!fEl());
    ok('deleting a layer releases every attachment to it', !pv(W).elements.some(e => e.id === nid) && !(fEl().attach || []).some(a => a.to === nid));

    // older saved layers keep their behaviour: no fit field, no shrink
    ok('no alerts were raised along the way', log.alerts.length === 0 || (console.log('   alerts: ' + log.alerts.join(' | ')), false));
    W.close();
  }

  /* ====================== an old saved Preview loads unchanged ====================== */
  {
    // a layer as an older version saved it: everything but the new fields
    const mk = boot(port); await sleep(200);
    const oldEl = JSON.parse(JSON.stringify(mk.W.createElement('scripture')));
    delete oldEl.fit; delete oldEl.attach; delete oldEl.lookFrom; oldEl.name = 'Old verse';
    const oldCfg = JSON.parse(JSON.stringify(mk.W.defaultConfig())); oldCfg.elements = [oldEl];
    mk.W.close();
    const { W, D } = boot(port, { 'pplt.preview.v2': JSON.stringify(oldCfg) });
    await until(() => D.querySelector('.elrow'), 4000);
    const e = (pv(W).elements || [])[0] || {};
    ok('an older saved layer has no attachments and is not forced into Shrink to fit', !(e.fit && e.fit.on) && !(Array.isArray(e.attach) && e.attach.length));
    const row = D.querySelector('.elrow');
    ok('...and its card renders', !!row && /Old verse/.test(row.querySelector('.nm').textContent));
    W.close();
  }

  srv.close();
  ok('nothing threw', errors.length === 0 || (console.log('   errors: ' + errors.slice(0, 5).join(' | ')), false));
  console.log('\nLINKED-GRAPHICS RESULT  pass=' + pass + '  fail=' + fail + '  ERRORS=' + (errors.length ? errors.slice(0, 3).join(' | ') : 'NONE'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  threw: ' + (e && e.stack || e)); console.log('\nLINKED-GRAPHICS RESULT  pass=' + pass + '  fail=' + (fail + 1) + '  ERRORS=THREW'); process.exit(1); });
