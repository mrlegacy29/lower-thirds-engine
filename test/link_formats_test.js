// Linking lower thirds, fully, and ProPresenter's lists kept current.
//
// A frame (a graphic layer) can link any lower third, and the operator decides how it looks:
//   - WHICH DESIGN: its own kind's from the frame's look, or another kind's (the pastor's Name
//     on the Scripture plate made for that frame), or the design of another layer in Preview;
//   - a FORMAT on top (Large name, Large centred, Centred, Left-aligned, Compact);
//   - FINE-TUNING: while the frame is up in Preview, dragging the lower third, the arrow keys
//     and the inspector edit the look it wears, not its own (a switch hands it back);
//   - RESET puts the worn look back exactly as picked;
//   - ON EVERY FRAME links it on every frame layer, each with that frame's own matching design,
//     and a frame added later picks the link up.
// And ProPresenter: the Groups library is read again on its own (a group made during the week
// shows up without reconnecting), the decks in the service playlist are read in turn (a label
// on any of their slides shows up), and a name ProPresenter no longer has is listed apart,
// under "Older", instead of being mixed in with the current ones.
const http = require('http');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { JSDOM } = require('jsdom');
const relay = require('../relay');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8');

let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + extra)); c ? pass++ : fail++; };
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

// Two pictures "in this PC's bin" stand in for two of the pack's frames (the real stills live
// in the cloud), so its media.json is answered with these files' hashes.
const PNG1 = Buffer.from('fake santa frame png'), PNG2 = Buffer.from('fake tinsel frame png');
const SHA1 = crypto.createHash('sha256').update(PNG1).digest('hex');
const SHA2 = crypto.createHash('sha256').update(PNG2).digest('hex');

function boot(port, opts) {
  opts = opts || {};
  const dom = new JSDOM(html, {
    url: 'http://localhost:7777/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      w.localStorage.setItem('pplt.addmatch.v1', '0');      // layers added here arrive plain: matching a frame has its own test (match_frame_test)
      for (const k in (opts.seed || {})) w.localStorage.setItem(k, opts.seed[k]);
      w.LT_PP_HOME = null;
      w.ResizeObserver = class { observe() {} };
      w.EventSource = class { constructor() { setTimeout(() => this.onopen && this.onopen(), 5); } close() {} };
      w.requestAnimationFrame = (c) => setTimeout(c, 0);
      w.confirm = () => true; w.alert = (m) => errors.push('alert: ' + m); w.open = () => null;
      w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
      w.Element.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
      w.Element.prototype.scrollIntoView = function () {};
      // Preview shows the 1920x1080 frame at half size: 1 screen pixel = 2 stage pixels
      const mon = (el) => el.id === 'pvMon' || el.id === 'pgMon';
      Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return mon(this) ? 960 : 0; } });
      Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', { configurable: true, get() { return mon(this) ? 540 : 0; } });
      const J = (o, st) => Promise.resolve({ ok: (st || 200) < 300, status: st || 200, headers: { get: () => null },
        json: () => Promise.resolve(o), text: () => Promise.resolve(JSON.stringify(o)) });
      w.fetch = (u) => {
        const s = String(u);
        const pp = /\/pp\?target=([^&]+)/.exec(s);
        if (pp) {
          if (!opts.pp) return Promise.reject(new Error('offline'));
          const t = decodeURIComponent(pp[1]), m = /^https?:\/\/[^/]+(\/.*)$/.exec(t);
          const r = opts.pp(m ? m[1] : t);
          return r === undefined ? J({ error: 'not found' }, 404) : J(r);
        }
        if (/^http:\/\/localhost:7777\/bin(\?|$)/.test(s))
          return J({ files: [{ name: SHA1 + '.png', bytes: PNG1.length }, { name: SHA2 + '.png', bytes: PNG2.length }], dir: '/x' });
        const m = /^http:\/\/localhost:7777(\/(?:packs|looks\/|overlays\/).*)$/.exec(s);
        if (!m || !port) return J({});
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
        }).then(r => opts.slow && /media\.json$/.test(m[1]) ? sleep(opts.slow).then(() => r) : r);
      };
      w.console.error = (...a) => errors.push(a.join(' ')); w.onerror = (m) => errors.push(String(m));
    }
  });
  return { W: dom.window, D: dom.window.document };
}
const click = (W, n) => n && n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true }));
// (a list of pictures is filled when it is opened)
const choose = (W, s, v) => { if (s._fill) s._fill(); s.value = v; s.dispatchEvent(new W.Event('change', { bubbles: true })); };
const lsJSON = (W, k) => { try { return JSON.parse(W.localStorage.getItem(k)); } catch (e) { return null; } };
const pv = (W) => lsJSON(W, 'pplt.preview.v2');
async function until(fn, ms) { const t = Date.now(); while (Date.now() - t < (ms || 3000)) { try { if (fn()) return true; } catch (e) {} await sleep(20); } return false; }
const look = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'looks/christmas/' + f), 'utf8')).config.elements;

(async () => {
  const srv = relay.createServer(path.join(ROOT, 'lt.html'));
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;

  let ppSeedEls = [];
  /* ============================== the model ============================== */
  {
    const { W } = boot(0);
    await sleep(250);
    ppSeedEls = JSON.parse(JSON.stringify([W.createElement('scripture'), W.createElement('name')]));
    const part = { layout: { x: 216, y: 812, w: 1488, h: 268 }, box: { padX: 120, align: 'left', mediaSrc: 'data:image/png;base64,UExBVEU=' },
                   style: { body: { size: 50, color: '#abcdef', font: 'Georgia' }, ref: { size: 30, color: '#123456' } } };
    const toName = W.convertDesign(JSON.parse(JSON.stringify(part)), 'scripture', 'name');
    ok('convertDesign: the verse line becomes the name, the reference the title',
       toName.style.name.size === 50 && toName.style.name.color === '#abcdef' && toName.style.name.font === 'Georgia' &&
       toName.style.title.size === 30 && toName.style.title.color === '#123456', JSON.stringify(toName.style));
    ok('...the position and the plate come along as they are', toName.layout.x === 216 && toName.layout.w === 1488 && /UExBVEU=/.test(toName.box.mediaSrc));
    ok('...and the result has no scripture lines left over', !('body' in toName.style) && !('ref' in toName.style));
    const fromName = W.convertDesign({ layout: part.layout, box: part.box, style: { name: { size: 64 }, title: { size: 28 } } }, 'name', 'sermonTitle');
    ok('convertDesign: a Name design on a Sermon title (name -> title, title -> sub)', fromName.style.title.size === 64 && fromName.style.sub.size === 28);
    const fromText = W.convertDesign({ layout: part.layout, box: part.box, style: { text: { size: 60, color: '#fff' } } }, 'text', 'name');
    ok('convertDesign: a one-line design makes the small line from the main one, smaller and one line',
       fromText.style.name.size === 60 && fromText.style.title.size === 33 && fromText.style.title.maxLines === 1);
    ok('convertDesign: the same type is left alone', W.convertDesign(part, 'scripture', 'scripture') === part);

    const fmt = (f) => W.applyLookFormat(JSON.parse(JSON.stringify(toName)), 'name', f);
    ok('format "Large name": the main line 1.5x, the title as it was', fmt('big').style.name.size === 75 && fmt('big').style.title.size === 30);
    ok('format "Large name, centred": larger and centred', fmt('bigc').style.name.size === 75 && fmt('bigc').box.align === 'center');
    ok('format "Centred" / "Left-aligned" set the alignment only', fmt('center').box.align === 'center' && fmt('center').style.name.size === 50 && fmt('left').box.align === 'left');
    const c = fmt('compact');
    ok('format "Compact": smaller lines, tighter padding', c.style.name.size === 43 && c.style.title.size === 27 && c.box.padX === 72);
    ok('no format leaves the design as it is', JSON.stringify(fmt('')) === JSON.stringify(toName));

    const cl = W.cleanAttach([
      { to: 'a', look: Object.assign({ ttype: 'name' }, toName), dt: 'scripture', fmt: 'big', every: true, from: 'auto:christmas:frame-santa.json' },
      { to: 'b', src: '/bin/' + SHA1 + '.png', dt: 'bogus', fmt: 'huge', every: 'yes' },
    ]);
    ok('cleanAttach keeps the design kind, the format and "on every frame"', cl[0].dt === 'scripture' && cl[0].fmt === 'big' && cl[0].every === true && cl[0].look.ttype === 'name');
    ok('...and drops an unknown kind, an unknown format and a non-true "every"', !('dt' in cl[1]) && !('fmt' in cl[1]) && !('every' in cl[1]));

    // fine-tuning edits a worn look IN PLACE; the renderer must see the new numbers
    const host = W.document.createElement('div'); W.document.body.appendChild(host);
    const st = W.createStage(host, { interactive: false });
    const nm = W.createElement('name'); nm.layout = { x: 100, y: 100, w: 800, h: 200 };
    const fr = W.createElement('media'); fr.layout = { x: 0, y: 0, w: 1920, h: 1080 };
    fr.box.mediaSrc = 'data:image/png;base64,iVBORw0KGgo='; fr.box.mediaType = 'image';
    fr.attach = [{ to: nm.id, name: 'Santa (Scripture design)', dt: 'scripture', look: Object.assign({ ttype: 'name' }, toName) }];
    const cfg = W.defaultConfig(); cfg.elements = [nm, fr];
    st.setConfig(cfg); await sleep(60);
    const nmRoot = () => [...host.querySelectorAll('.lt-el')][0];
    ok('a Name wearing the Scripture design sits on the plate', nmRoot().style.left === '216px' && nmRoot().style.width === '1488px', nmRoot().style.left);
    fr.attach[0].look.layout.x = 300;
    st.setConfig(cfg); await sleep(60);
    ok('a worn look changed in place is drawn with its new position', nmRoot().style.left === '300px', nmRoot().style.left);
    W.close();
  }

  /* ============================== the console ============================== */
  {
    const { W, D } = boot(port);
    await until(() => D.querySelector('.elrow'), 4000);
    await sleep(600);   // /packs, then each pack's media list
    const addBtn = (t) => [...D.querySelectorAll('.addmenu button')].find(b => b.textContent.trim() === '+ ' + t);
    const gfxRows = () => [...D.querySelectorAll('.elrow.gfx')];
    const frames = () => pv(W).elements.filter(e => e.type === 'media');
    const nameEl = () => pv(W).elements.filter(e => e.type === 'name').pop();
    const sc0 = pv(W).elements.find(e => e.type === 'scripture');

    click(W, D.querySelector('.addtog'));
    click(W, addBtn('Image / Media')); await sleep(50);
    const f1Row = () => gfxRows()[gfxRows().length - 1];
    await until(() => { const l = f1Row().querySelector('.lopts select.lsel'); l._fill(); return [...l.options].some(o => o.value === 'pk:christmas:frame-santa'); }, 8000);
    choose(W, f1Row().querySelector('.lopts select.lsel'), 'pk:christmas:frame-santa');
    await until(() => frames().some(e => e.box.mediaSrc === '/bin/' + SHA1 + '.png'), 3000);
    const f1 = frames().find(e => e.box.mediaSrc === '/bin/' + SHA1 + '.png');
    const F1 = () => pv(W).elements.find(e => e.id === f1.id);
    const F1row = () => [...D.querySelectorAll('.elrow')].find(r => r.getAttribute('data-id') === f1.id) || gfxRows().find(r => /Santa/.test(r.textContent));
    click(W, D.querySelector('.addtog'));
    click(W, addBtn('Name/title')); await sleep(50);
    const nm = nameEl();
    ok('set up: a Santa frame and a Name layer', !!f1 && !!nm);

    // link the Name: "+ Attach" takes the scripture, the target list moves it to the Name
    click(W, F1row().querySelector('.addatt'));
    await until(() => (F1().attach || []).length === 1, 4000);
    const row0 = () => F1row().querySelector('.attrow');
    choose(W, row0().querySelector('select.atgt'), nm.id);
    await until(() => ((F1().attach || [])[0] || {}).to === nm.id, 3000);
    const A = () => (F1().attach || [])[0] || {};
    const santa = look('frame-santa.json'), sS = santa.find(e => e.type === 'scripture'), sN = santa.find(e => e.type === 'name');
    ok('the Name is linked, wearing the frame\'s own Name design', A().to === nm.id && A().look.ttype === 'name' && A().look.layout.x === sN.layout.x && !A().dt, JSON.stringify(A().look && A().look.layout));
    const ds = () => row0().querySelector('select.adesign');
    ok('the row has a "design" list: its own, or another kind\'s', !!ds() && ds().value === '' && [...ds().options].some(o => o.value === 'scripture' && /Scripture/.test(o.textContent)));

    // the pastor's name on the Scripture plate
    choose(W, ds(), 'scripture');
    await until(() => A().dt === 'scripture', 3000);
    ok('picking "Scripture design" puts the Name on the Scripture plate', A().dt === 'scripture' && A().look.ttype === 'name' &&
       A().look.layout.x === sS.layout.x && A().look.layout.y === sS.layout.y && A().look.layout.w === sS.layout.w, JSON.stringify(A().look.layout));
    ok('...with the plate and the verse line\'s style on the name', A().look.box.mediaSrc === sS.box.mediaSrc && A().look.box.padX === sS.box.padX &&
       A().look.style.name.size === sS.style.body.size && A().look.style.name.color === sS.style.body.color && A().look.style.title.size === sS.style.ref.size);
    ok('...and the Name\'s own design is untouched', JSON.stringify(nameEl().layout) === JSON.stringify(nm.layout) && JSON.stringify(nameEl().style) === JSON.stringify(nm.style));
    ok('the list says so after a redraw', ds().value === 'scripture');

    // a format on top
    const fsel = () => row0().querySelector('select.afmt');
    ok('the "format" list names the target\'s main line', !!fsel() && [...fsel().options].map(o => o.textContent).join('|') === 'Like the design|Large name|Large name, centered|Centered|Left-aligned|Compact');
    choose(W, fsel(), 'bigc');
    await until(() => A().fmt === 'bigc', 3000);
    ok('"Large name, centred": the name 1.5x and centred, still the Scripture plate', A().fmt === 'bigc' && A().dt === 'scripture' &&
       A().look.style.name.size === Math.min(220, Math.round(sS.style.body.size * 1.5)) && A().look.box.align === 'center' && A().look.box.mediaSrc === sS.box.mediaSrc);

    // fine-tuning: the frame is up in Preview, so the Name wears the look; editing edits it
    const nmRow = () => [...D.querySelectorAll('.elrow')].filter(r => r.querySelector('.ty') && r.querySelector('.ty').textContent === 'name').pop();
    ok('the linked Name has no card of its own: it lives in the frame\'s card', !nmRow() && !!F1row().querySelector('.attrow.lnk[data-link-el="' + nm.id + '"]'));
    click(W, F1row().querySelector('.attrow.lnk[data-link-el="' + nm.id + '"] .ic.aedit')); await sleep(80);
    const sw = () => [...D.querySelectorAll('.wearnote .wearedit button')];
    ok('the Name\'s inspector offers "Edit the look it wears" / "Edit its own look"', sw().length === 2 && sw()[0].getAttribute('aria-pressed') === 'true' && /look it wears/.test(sw()[0].textContent));
    const xIn = () => D.querySelector('[data-lay="x"]');
    ok('...and its position boxes show the worn look\'s numbers', !!xIn() && Number(xIn().value) === A().look.layout.x, xIn() && xIn().value);
    xIn().value = '200'; xIn().dispatchEvent(new W.Event('input', { bubbles: true })); xIn().dispatchEvent(new W.Event('change', { bubbles: true }));
    await until(() => A().look.layout.x === 200, 2000);
    ok('changing X there moves the worn look, not the Name\'s own design', A().look.layout.x === 200 && nameEl().layout.x === nm.layout.x, A().look.layout.x + ' / ' + nameEl().layout.x);
    const maxX = 1920 - A().look.layout.w, dragX = Math.min(maxX, 300);
    const root = () => [...D.querySelectorAll('#pv-scaler .lt-el')][pv(W).elements.findIndex(e => e.id === nm.id)];
    const ev = (n, type, o) => n.dispatchEvent(new W.MouseEvent(type, Object.assign({ bubbles: true, cancelable: true, button: 0, altKey: true }, o || {})));
    ev(root(), 'pointerdown', { clientX: 300, clientY: 300 });
    ev(root(), 'pointermove', { clientX: 330, clientY: 300 });
    ev(root(), 'pointermove', { clientX: 350, clientY: 310 });
    ev(root(), 'pointerup', { clientX: 350, clientY: 310 });
    await sleep(60);
    ok('dragging it on Preview moves the worn look (+100, +20)', A().look.layout.x === dragX && A().look.layout.y === sS.layout.y + 20 && nameEl().layout.x === nm.layout.x,
       A().look.layout.x + ',' + A().look.layout.y + ' own ' + nameEl().layout.x);
    D.getElementById('pvMon').dispatchEvent(new W.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
    await sleep(40);
    ok('the arrow keys nudge the worn look too', A().look.layout.x === dragX - 1 && nameEl().layout.x === nm.layout.x, A().look.layout.x);
    click(W, sw()[1]); await sleep(60);
    ok('"Edit its own look" hands the inspector back to the Name\'s own design', sw()[1].getAttribute('aria-pressed') === 'true' && Number(xIn().value) === nm.layout.x);
    xIn().value = '150'; xIn().dispatchEvent(new W.Event('input', { bubbles: true })); xIn().dispatchEvent(new W.Event('change', { bubbles: true }));
    await until(() => nameEl().layout.x === 150, 2000);
    ok('...and an edit then changes its own position, leaving the worn look', nameEl().layout.x === 150 && A().look.layout.x === dragX - 1);
    click(W, sw()[0]); await sleep(40);

    // reset
    const rs = () => row0().querySelector('.areset');
    ok('the row has "Reset look"', !!rs());
    click(W, rs());
    await until(() => A().look.layout.x === sS.layout.x, 3000);
    ok('Reset puts the worn look back exactly (design and format kept)', A().look.layout.x === sS.layout.x && A().look.layout.y === sS.layout.y &&
       A().dt === 'scripture' && A().fmt === 'bigc' && A().look.style.name.size === Math.min(220, Math.round(sS.style.body.size * 1.5)));

    // on every frame
    click(W, D.querySelector('.addtog'));
    click(W, addBtn('Image / Media')); await sleep(50);
    choose(W, gfxRows()[gfxRows().length - 1].querySelector('.lopts select.lsel'), 'pk:christmas:frame-tinsel');
    await until(() => frames().some(e => e.box.mediaSrc === '/bin/' + SHA2 + '.png'), 3000);
    const f2 = frames().find(e => e.box.mediaSrc === '/bin/' + SHA2 + '.png');
    const F2 = () => pv(W).elements.find(e => e.id === f2.id);
    ok('a second frame starts with no links', !(F2().attach || []).length);
    const every = () => row0().querySelector('.aevery input[type="checkbox"]');
    ok('the row has "On every frame"', !!every() && !every().checked);
    every().checked = true; every().dispatchEvent(new W.Event('change', { bubbles: true }));
    await until(() => (F2().attach || []).length === 1, 4000);
    const B = () => (F2().attach || [])[0] || {};
    const tS = look('frame-tinsel.json').find(e => e.type === 'scripture');
    ok('ticking it links the Name on the other frame too, with THAT frame\'s matching design', B().to === nm.id && B().every === true &&
       B().from === 'auto:christmas:frame-tinsel.json' && B().dt === 'scripture' && B().fmt === 'bigc' && B().look.ttype === 'name' &&
       B().look.box.mediaSrc === tS.box.mediaSrc, JSON.stringify({ from: B().from, dt: B().dt, fmt: B().fmt }));
    ok('...and the first frame\'s link is marked too', A().every === true);
    // a frame added later picks it up
    click(W, D.querySelector('.addtog'));
    click(W, addBtn('Image / Media')); await sleep(50);
    const f3row = gfxRows()[gfxRows().length - 1];
    const before3 = new Set(frames().map(e => e.id));
    choose(W, f3row.querySelector('.lopts select.lsel'), 'pk:christmas:frame-santa');
    await until(() => frames().some(e => !before3.has(e.id) || (e.id !== f1.id && e.box.mediaSrc === '/bin/' + SHA1 + '.png' && (e.attach || []).length)), 4000);
    const f3 = frames().filter(e => e.id !== f1.id && e.id !== f2.id).pop();
    await until(() => ((pv(W).elements.find(e => e.id === f3.id).attach) || []).length === 1, 4000);
    const C = (pv(W).elements.find(e => e.id === f3.id).attach || [])[0] || {};
    ok('a frame added afterwards gets the link by itself', C.to === nm.id && C.every === true && C.from === 'auto:christmas:frame-santa.json' && C.dt === 'scripture');
    every().checked = false; every().dispatchEvent(new W.Event('change', { bubbles: true }));
    await until(() => !(F2().attach || []).length, 3000);
    ok('unticking it takes the link off the other frames, and keeps this one', !(F2().attach || []).length &&
       !((pv(W).elements.find(e => e.id === f3.id).attach) || []).length && A().to === nm.id && !A().every);

    // "Same as a layer in Preview": the scripture layer's own design, on the Name
    const alook = () => row0().querySelector('select.alook');
    const elOpt = [...alook().querySelectorAll('optgroup')].find(g => /Same as a layer/.test(g.label));
    ok('the look list offers "Same as a layer in Preview"', !!elOpt && [...elOpt.querySelectorAll('option')].some(o => o.value === 'el:' + sc0.id));
    choose(W, alook(), 'el:' + sc0.id);
    await until(() => A().from === 'el:' + sc0.id, 3000);
    const scNow = pv(W).elements.find(e => e.id === sc0.id);
    ok('picking the scripture layer gives the Name its design, converted (the format still on top)', A().look.ttype === 'name' && A().look.layout.x === scNow.layout.x &&
       A().look.style.name.size === (A().fmt === 'bigc' ? Math.min(220, Math.round(scNow.style.body.size * 1.5)) : scNow.style.body.size) && /Same as/.test(A().name || ''), JSON.stringify({ n: A().name, t: A().look.ttype, s: A().look.style.name && A().look.style.name.size, b: scNow.style.body && scNow.style.body.size, x: A().look.layout.x, sx: scNow.layout.x }));
    ok('...and the design list hides (it IS a layer\'s design)', !ds());
    W.close();
  }

  /* ============ fine-tuning survives, and everything edits what Preview shows ============ */
  {
    // a Santa frame, a Name in front of it, and a rule that takes the frame down on a Romans
    // verse (so the frame comes and goes with the slide, as it does with ProPresenter)
    const mk = boot(0); await sleep(200);
    const frE = JSON.parse(JSON.stringify(mk.W.createElement('media'))), nmE = JSON.parse(JSON.stringify(mk.W.createElement('name')));
    mk.W.close();
    frE.name = 'Santa frame'; frE.layout = { x: 0, y: 0, w: 1920, h: 1080 };
    frE.box.mediaSrc = '/bin/' + SHA1 + '.png'; frE.box.mediaType = 'image'; frE.box.radius = 0;
    nmE.layout = { x: 120, y: 820, w: 900, h: 170 };
    const seedCfg = { elements: [frE, nmE], rules: [{ id: 'r1', enabled: true, target: frE.id, on: 'ref', match: 'contains', pattern: 'Romans', act: 'hide' }] };
    // the lists of the packs come in late (a slow start): the button waits for them, and links it once however often it is pressed
    {
      const x = boot(port, { slow: 2500, seed: { 'pplt.preview.v2': JSON.stringify(seedCfg) } }), at = () => pv(x.W).elements.find(e => e.id === frE.id).attach || [];
      const btn = () => x.D.querySelector('.elrow.gfx .addatt');
      await until(btn, 15000); click(x.W, btn()); await sleep(300); const early = at().length, pick = !!x.D.querySelector('.elrow.gfx .attrow'); click(x.W, btn());
      await until(() => at().length, 20000); await sleep(500);
      ok('pressed before the frames are known: it waits, then the Name wears the Santa frame\u2019s design', early === 0 && !pick && at().length === 1 && at()[0].from === 'auto:christmas:frame-santa.json' && !!at()[0].look, JSON.stringify([early, pick, at().map(a => a.from)]));
      x.W.close();
    }
    const { W, D } = boot(port, { seed: { 'pplt.preview.v2': JSON.stringify(seedCfg) } });
    await until(() => D.querySelector('.elrow.gfx .addatt'), 15000);
    await sleep(600);
    const F = () => pv(W).elements.find(e => e.id === frE.id);
    const nameEl = () => pv(W).elements.find(e => e.id === nmE.id);
    const A = () => (F().attach || [])[0] || {};
    const frRow = () => [...D.querySelectorAll('.elrow.gfx')].find(r => r.querySelector('.attrow')) || D.querySelector('.elrow.gfx');
    click(W, D.getElementById('simV1')); await sleep(60);
    click(W, frRow().querySelector('.addatt'));
    await until(() => A().to === nmE.id && A().look, 20000);      // (a busy computer takes longer than 4 seconds over it)
    ok('set up: the Name is linked to the Santa frame, wearing its Name design', A().to === nmE.id && A().look && A().look.ttype === 'name' && A().from === 'auto:christmas:frame-santa.json');
    const nmRow = () => [...D.querySelectorAll('.elrow')].find(r => r.querySelector('.ty') && r.querySelector('.ty').textContent === 'name');
    click(W, nmRow() ? nmRow().querySelector('.nm') : D.querySelector('.attrow.lnk[data-link-el="' + nmE.id + '"] .ic.aedit')); await sleep(80);
    const xIn = () => D.querySelector('[data-lay="x"]');
    const sw = () => [...D.querySelectorAll('.wearnote .wearedit button')];
    const setX = async (v) => { xIn().value = String(v); xIn().dispatchEvent(new W.Event('input', { bubbles: true })); xIn().dispatchEvent(new W.Event('change', { bubbles: true })); await sleep(60); };
    await setX(200);
    ok('fine-tuned: the worn look is at x 200', A().look.layout.x === 200 && nameEl().layout.x === 120, A().look.layout.x);

    // the hover lists: clicking (or Entering) the choice that is already ticked changes nothing
    const row = () => frRow().querySelector('.attrow');
    const hpTicked = () => D.querySelector('.hp-menu .hp-it[aria-selected="true"]');
    for (const cls of ['afmt', 'adesign']) {
      const s = row().querySelector('select.' + cls);
      s._hpOpen(false); await sleep(20);
      click(W, hpTicked()); await sleep(200);
      ok('re-picking the ticked "' + (cls === 'afmt' ? 'format' : 'design') + '" keeps the fine-tuning (a plain list fires no change for it)', A().look.layout.x === 200 && !D.querySelector('.hp-menu'), A().look.layout.x);
    }
    { const s = row().querySelector('select.afmt'); s.focus();
      s.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await sleep(20);
      D.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await sleep(200);
      ok('...and so does opening it and pressing Enter on the ticked one', A().look.layout.x === 200 && !D.querySelector('.hp-menu'), A().look.layout.x); }

    // closing a hover list leaves the side panel alone: the next press lands, the focus stays
    const findSel = (lab) => [...D.querySelectorAll('#panels select')].find(s => s.previousSibling && s.previousSibling.textContent === lab);
    const ev = (n, type, o) => n.dispatchEvent(new W.MouseEvent(type, Object.assign({ bubbles: true, cancelable: true, button: 0 }, o || {})));
    { const st = findSel('Style'), style0 = A().look.box.style; ev(st, 'mousedown'); await sleep(10);
      const other = [...D.querySelectorAll('.hp-menu .hp-it')].find(b => b._v !== st.value);
      ev(other, 'mouseenter'); await sleep(150);
      const shape = findSel('Shape'); ev(shape, 'mousedown'); await sleep(20);
      ok('a hovered choice, then a press on the next list: that list is still in the page, and its list opens', shape.isConnected && !!D.querySelector('.hp-menu') && st.isConnected);
      D.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await sleep(20);
      ok('...and the hovered choice was never kept', A().look.box.style === style0 && findSel('Style').value === style0, A().look.box.style);
      const st2 = findSel('Style'); st2.focus();
      st2.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await sleep(20);
      D.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })); await sleep(120);
      D.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await sleep(20);
      ok('Escape out of a list puts the focus back on it (not on the page, where an arrow key would move the layer)', D.activeElement === st2, D.activeElement && D.activeElement.tagName);
      const y0 = A().look.layout.y;
      D.activeElement.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })); await sleep(40);
      ok('...so the next arrow key does not move the layer', A().look.layout.y === y0); }

    // the right-click menu edits the look Preview shows (the worn one), like Transform does
    const idx = () => pv(W).elements.findIndex(e => e.id === nmE.id);
    const root = () => [...D.querySelectorAll('#pv-scaler .lt-el')][idx()];
    const openMenu = async () => { root().dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 300 })); await sleep(30); };
    const ctx = (id) => D.querySelector('.ctx-menu .ctx-it[data-ctx="' + id + '"]');
    const ctxItem = (re) => [...D.querySelectorAll('.ctx-menu .ctx-it')].filter(b => re.test(b.textContent)).pop();
    { const own0 = JSON.stringify(nameEl().box), want = A().look.box.style === 'solid' ? 'Flat bar' : 'Solid';
      await openMenu(); click(W, ctx('bg')); await sleep(20); click(W, ctx('bg-style')); await sleep(20);
      click(W, ctxItem(new RegExp('^.?' + want))); await sleep(60);
      ok('right-click > Background > Style changes the worn look, not the Name\'s own', A().look.box.style === (want === 'Solid' ? 'solid' : 'bar') && JSON.stringify(nameEl().box) === own0, A().look.box.style);
      const ownL = JSON.stringify(nameEl().layout), wornL = JSON.stringify(A().look.layout);
      await openMenu(); click(W, ctx('transform')); await sleep(20); click(W, ctx('place')); await sleep(20); click(W, ctx('to-bl')); await sleep(60);
      ok('...Move to > Bottom left moves the worn look', JSON.stringify(A().look.layout) !== wornL && A().look.layout.x === 120 && JSON.stringify(nameEl().layout) === ownL, JSON.stringify(A().look.layout));
      const wSz = A().look.style.name.size, oSz = nameEl().style.name.size;
      await openMenu(); click(W, ctx('text')); await sleep(20); click(W, ctx('text-bigger')); await sleep(60);
      ok('...Text > Bigger makes the worn look\'s text bigger', A().look.style.name.size > wSz && nameEl().style.name.size === oSz, wSz + ' -> ' + A().look.style.name.size);
      click(W, sw()[1]); await sleep(60);
      await openMenu(); click(W, ctx('text')); await sleep(20); click(W, ctx('text-bigger')); await sleep(60);
      ok('...and with "Edit its own look" on, the menu edits the Name\'s own design', nameEl().style.name.size > oSz && A().look.style.name.size > wSz, oSz + ' -> ' + nameEl().style.name.size);
      click(W, sw()[0]); await sleep(60);
      await setX(200); }

    // the inspector follows the frame as it comes and goes (here a rule; in a service, ProPresenter)
    ok('the inspector edits the worn look while the frame is up', sw().length === 2 && Number(xIn().value) === 200);
    click(W, D.getElementById('simV2')); await until(() => !sw().length, 2000);
    ok('a Romans verse takes the frame down: the inspector switches to the Name\'s own look by itself', !sw().length && Number(xIn().value) === nameEl().layout.x, xIn().value);
    click(W, D.getElementById('simV1')); await until(() => sw().length === 2, 2000);
    ok('...and back to the worn look when the frame comes up again', sw().length === 2 && Number(xIn().value) === 200, xIn().value);
    xIn().focus(); const xNode = xIn();
    click(W, D.getElementById('simV2')); await sleep(400);
    ok('...never under a field being typed in', xNode.isConnected && D.activeElement === xNode);
    xNode.blur(); await until(() => !sw().length, 2000);
    ok('...it waits until the field is left', !sw().length);
    click(W, D.getElementById('simV1')); await until(() => sw().length === 2, 2000);

    // "On every frame": Reset on one frame leaves the other frames' fine-tuning alone
    const addBtn = (t) => [...D.querySelectorAll('.addmenu button')].find(b => b.textContent.trim() === '+ ' + t);
    click(W, D.querySelector('.addtog')); click(W, addBtn('Image / Media')); await sleep(50);
    const gfxRows = () => [...D.querySelectorAll('.elrow.gfx')];
    choose(W, gfxRows()[gfxRows().length - 1].querySelector('.lopts select.lsel'), 'pk:christmas:frame-tinsel');
    await until(() => pv(W).elements.some(e => e.type === 'media' && e.box.mediaSrc === '/bin/' + SHA2 + '.png'), 3000);
    const f2 = pv(W).elements.find(e => e.type === 'media' && e.box.mediaSrc === '/bin/' + SHA2 + '.png');
    const F2 = () => pv(W).elements.find(e => e.id === f2.id), B = () => (F2().attach || [])[0] || {};
    const rowOfFrame = (id) => [...D.querySelectorAll('.elrow.gfx')].find(r => { const s = r.querySelector('.lopts select.lsel'); return s && s.options[0] && (id === frE.id ? /Santa/i : /Tinsel/i).test(s.options[0].textContent); });
    const every = rowOfFrame(frE.id).querySelector('.attrow .aevery input');
    every.checked = true; every.dispatchEvent(new W.Event('change', { bubbles: true }));
    await until(() => B().to === nmE.id, 4000);
    ok('set up: "On every frame" links the Name on the Tinsel frame too', B().to === nmE.id && B().every === true && A().every === true);
    const x1 = A().look.layout.x, x2 = B().look.layout.x;
    ok('...the Santa frame keeps its fine-tuning through that', x1 === 200, x1);
    click(W, rowOfFrame(f2.id).querySelector('.attrow .areset')); await sleep(600);
    ok('Reset on the Tinsel frame leaves the Santa frame\'s fine-tuning alone', A().look.layout.x === 200 && B().look.layout.x === x2, A().look.layout.x + ' / ' + B().look.layout.x);
    // fine-tune the Tinsel frame's own copy: take the Santa frame down so the Tinsel one paints
    const eye = rowOfFrame(frE.id).querySelector('.lhead > .eye, .lhead > .lgrip + .lfoldb + *');
    click(W, eye); await sleep(80);
    click(W, nmRow() ? nmRow().querySelector('.nm') : D.querySelector('.attrow.lnk[data-link-el="' + nmE.id + '"] .ic.aedit')); await sleep(80);
    await setX(345);
    ok('with the Santa frame down, the inspector fine-tunes the Tinsel frame\'s copy', B().look.layout.x === 345 && A().look.layout.x === 200, B().look.layout.x);
    click(W, rowOfFrame(frE.id).querySelector('.lhead > .eye, .lhead > .lgrip + .lfoldb + *')); await sleep(80);
    click(W, rowOfFrame(frE.id).querySelector('.attrow .areset')); await sleep(600);
    ok('Reset on the Santa frame puts that one back, and leaves the Tinsel frame\'s fine-tuning', A().look.layout.x !== 200 && B().look.layout.x === 345, A().look.layout.x + ' / ' + B().look.layout.x);
    const fs2 = rowOfFrame(frE.id).querySelector('.attrow select.afmt');
    choose(W, fs2, 'compact'); await until(() => B().fmt === 'compact', 3000);
    ok('a format picked on one frame still goes to every frame (a real change)', A().fmt === 'compact' && B().fmt === 'compact');

    // a Text layer wears the look's own Text design (the Christmas looks' Song lyric)...
    click(W, D.querySelector('.addtog')); click(W, addBtn('Text')); await sleep(50);
    const tx = pv(W).elements.filter(e => e.type === 'text').pop();
    click(W, rowOfFrame(frE.id).querySelector('.addatt'));
    const T = () => (F().attach || []).find(a => a.to === tx.id) || {};
    await until(() => T().look, 4000);
    ok('"+ Attach" with a Text layer gives it the Santa look\'s own Text design (its Song lyric)', T().look && !T().dt && T().look.ttype === 'text', JSON.stringify({ dt: T().dt }));
    // ...and a lower third whose kind the frame's look has no design for wears its Scripture design
    click(W, D.querySelector('.addtog')); click(W, addBtn('Bullet list')); await sleep(50);
    const bl = pv(W).elements.filter(e => e.type === 'bulletList').pop();
    click(W, rowOfFrame(frE.id).querySelector('.addatt'));
    const BL = () => (F().attach || []).find(a => a.to === (bl && bl.id)) || {};
    await until(() => BL().look, 4000);
    ok('"+ Attach" with a Bullet list (the Santa look has no Bullet list design) gives it the Scripture design, not an empty row', !!bl && BL().look && BL().dt === 'scripture' && BL().look.ttype === 'bulletList', JSON.stringify({ bl: !!bl, dt: BL().dt }));
    W.close();
  }

  /* ======================= ProPresenter's lists stay current ======================= */
  {
    const lib = { groups: ['Scripture', 'Worship'] };
    const decks = {
      live: { name: 'Verse', labels: ['Live Label'] },
      d1: { name: 'Pastor', labels: ['Pastor Name'] },
      d2: { name: 'Announcements', labels: ['Guest Speaker'] },
      d3: { name: 'Baptism', labels: ['Baptism Names'] },
    };
    const plItems = [
      { type: 'presentation', presentation_info: { presentation_uuid: 'd1' } },
      { type: 'header', id: { name: 'Worship' } },
      { type: 'presentation', presentation_info: { presentation_uuid: 'd2' } }];
    const deck = (u) => ({ presentation: { id: { uuid: u }, groups: [{ name: decks[u].name, slides: decks[u].labels.map(l => ({ label: l })) }] } });
    let hits = { groups: 0, playlist: 0 };
    const pp = (p) => {
      if (p === '/v1/status/slide') return { current: { text: '' }, next: { text: '' } };
      if (p === '/v1/presentation/active') return deck('live');
      if (p === '/v1/presentation/focused') return { uuid: 'live' };
      if (p === '/v1/groups') { hits.groups++; return lib.groups.map(n => ({ id: { name: n, uuid: n } })); }
      if (p === '/v1/playlist/active') return { presentation: { playlist: { uuid: 'pl1', name: 'Sunday' } } };
      if (p === '/v1/playlist/focused') return { uuid: 'pl1' };
      if (p === '/v1/playlist/pl1') { hits.playlist++; return { id: { uuid: 'pl1' }, items: plItems.slice() }; }
      const m = /^\/v1\/presentation\/(\w+)$/.exec(p);
      if (m && decks[m[1]]) return deck(m[1]);
      return undefined;
    };
    const seedCfg = { conn: { host: '127.0.0.1', port: 1025, pollMs: 80 }, elements: ppSeedEls };
    const { W, D } = boot(0, { pp, seed: {
      'pplt.preview.v2': JSON.stringify(seedCfg),
      'pplt.pplib.v1': JSON.stringify({ labels: ['Old Label', 'Pastor Name'], groups: ['Retired Group'] }) } });
    await until(() => D.querySelector('select.ppbind'), 4000);
    const sel = () => D.querySelector('select.ppbind');
    const grp = (re) => [...sel().querySelectorAll('optgroup')].find(g => re.test(g.label));
    const vals = (g) => g ? [...g.querySelectorAll('option')].map(o => o.value) : [];
    const cur = () => [...sel().querySelectorAll('optgroup')].filter(g => /^(Slide labels|Groups)/.test(g.label)).reduce((o, g) => o.concat(vals(g)), []);
    const old = () => [...sel().querySelectorAll('optgroup')].filter(g => /^Older/.test(g.label)).reduce((o, g) => o.concat(vals(g)), []);
    const oldL = () => vals(grp(/^Older labels — not on the open or playlist decks/)), oldG = () => vals(grp(/^Older groups — not in ProPresenter now/));
    ok('before ProPresenter has been read, nothing is called old', !grp(/^Older/));
    await until(() => cur().indexOf('L:Guest Speaker') >= 0 && cur().indexOf('L:Pastor Name') >= 0, 5000);
    ok('labels on the playlist\'s decks are offered without opening them', cur().indexOf('L:Pastor Name') >= 0 && cur().indexOf('L:Guest Speaker') >= 0, cur().join('|'));
    ok('...with the live deck\'s labels and ProPresenter\'s Groups library', cur().indexOf('L:Live Label') >= 0 && cur().indexOf('G:Scripture') >= 0 && cur().indexOf('G:Worship') >= 0);
    ok('...and the playlist decks\' groups', cur().indexOf('G:Announcements') >= 0 && cur().indexOf('G:Pastor') >= 0);
    await until(() => old().length === 2, 3000);
    ok('a saved name ProPresenter no longer has is listed apart, under "Older"', old().indexOf('L:Old Label') >= 0 && old().indexOf('G:Retired Group') >= 0 && cur().indexOf('L:Old Label') < 0, old().join('|'));
    ok('...and nothing current is called old', old().indexOf('L:Pastor Name') < 0);
    ok('a label is only said to be off the decks read (ProPresenter has no list of labels), a group to be gone', oldL().indexOf('L:Old Label') >= 0 && oldG().indexOf('G:Retired Group') >= 0 && oldL().indexOf('G:Retired Group') < 0, oldL().join('|') + ' / ' + oldG().join('|'));
    ok('a deck not in the playlist is not read', cur().indexOf('L:Baptism Names') < 0);

    // during the week: a group made in Settings -> Groups, a label put on a playlist deck's slide,
    // and one taken off
    lib.groups.push('Youth');
    decks.d2.labels = ['Youth Night'];
    plItems.push({ type: 'presentation', presentation_info: { presentation_uuid: 'd3' } });
    const g0 = hits.groups;
    await until(() => cur().indexOf('G:Youth') >= 0, 8000);
    ok('a group added in ProPresenter shows up without reconnecting', cur().indexOf('G:Youth') >= 0 && hits.groups > g0, 'groups read ' + (hits.groups - g0) + 'x');
    await until(() => cur().indexOf('L:Youth Night') >= 0 && old().indexOf('L:Guest Speaker') >= 0, 6000);
    ok('a label added to a playlist deck shows up', cur().indexOf('L:Youth Night') >= 0);
    ok('...and the one taken off moves to "Older" (kept, so a layer bound to it still says so)', old().indexOf('L:Guest Speaker') >= 0 && cur().indexOf('L:Guest Speaker') < 0, old().join('|'));
    await until(() => cur().indexOf('L:Baptism Names') >= 0, 12000);
    ok('a deck added to the playlist is read too (the playlist is re-read every ~15 s)', cur().indexOf('L:Baptism Names') >= 0 && hits.playlist >= 2, String(hits.playlist));
    W.close();
  }

  srv.close();
  ok('nothing threw', errors.length === 0, errors.slice(0, 4).join(' | '));
  console.log('\nLINK-FORMATS RESULT  pass=' + pass + '  fail=' + fail + '  ERRORS=' + (errors.length ? errors.slice(0, 3).join(' | ') : 'NONE'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('**FAIL**  threw: ' + (e && e.stack || e)); console.log('\nLINK-FORMATS RESULT  pass=' + pass + '  fail=' + (fail + 1) + '  ERRORS=THREW'); process.exit(1); });
