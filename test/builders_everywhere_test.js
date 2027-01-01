// The builders of every computer (1.134): each computer on the same Cloud sync says which builders it has, live or not, and any of
// them can be copied from any computer to any other, by the one it is asked on.
// Pinned here: what the others see, also of one that is off; the row on another computer's tab; the window "All builders" with Copy,
// Paste, Duplicate and Copy to; between two others, to this one, from one that is off and to one that is off; it always arrives Not
// live and nothing on air changes anywhere; what is copied stays as it was; an older version; designs that are too large to share.
const { setDone, sleep, errors, waitFor, canon, URL0, KEY, fakeSupabase, boot, connect, LSJ, ownPV, ownPG, names, tabOf, tabs, remoteOn, key, relayConfigs, hear, rounds } = require('./_computers');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + extra)); c ? pass++ : fail++; };

/* What three reviewers found in it (Dec 31, 2026). Three other computers, of which two have the same name */
async function found() {
  const S = fakeSupabase(), made = S.makeLibrary('Second'), LIB = made.id, NOW = require('../package.json').version, e0 = errors.length;
  const PC = boot(S, 'PC', {}, '', NOW), MAC = boot(S, 'Mac', {}, '', NOW), IM = boot(S, 'Mac', {}, '', NOW), ALL = [PC, MAC, IM]; await sleep(80);
  const B = (pc) => pc.W.ltBuilders, L = (pc) => B(pc).list(), ev = (pc, c) => pc.W.__ev(c), id = (pc) => pc.W.ltComp.status().dev, list = (pc) => LSJ(pc, 'pplt.builders.v1').list, $ = (pc, s) => pc.D.querySelector(s), toast = (pc) => ($(pc, '#shToast') || {}).textContent || '', R = (n) => rounds(n, ...ALL);
  const share = async (...pcs) => { for (const pc of pcs) ev(pc, 'fbStale=true; fbAt=0; fbLast=0; 1'); await rounds(2, ...pcs); }, name = (pc, i, n) => ev(pc, 'blRec(' + JSON.stringify(i) + ').name=' + JSON.stringify(n) + '; blSave(); blSig=""; blPaint(); 1');
  const until = async (p, n) => { let r = null; p.then(x => r = x, e => r = { ok: false, say: String(e) }); for (let i = 0; i < (n || 30) && !r; i++) { await R(1); await sleep(100); } return r || { ok: false, say: 'no answer' }; }, me = (pc) => ({ dev: id(pc), name: 'here', me: true });
  const pic = (pc, i, n) => ev(pc, '(()=>{ const e=blRec("' + i + '").preview.elements[0]; e.box=Object.assign({},e.box,{mediaSrc:"data:image/png;base64,' + Buffer.from(('pic' + n + '-').repeat(3000)).toString('base64') + '",mediaType:"image"}); blSave(); return 1; })()');
  ALL.forEach(pc => { Object.assign(pc.W, { DecompressionStream, Response, Blob, TextDecoder }); $(pc, '#viewSwitch [data-view="builder"]').click(); });
  const SETUP = PC.W.cloudSetupCode(URL0, KEY, made.code); await connect(PC, SETUP, 'PC'); await connect(MAC, SETUP, 'Mac'); await connect(IM, SETUP, 'Mac'); await R(2);
  const ly = B(MAC).add('main').id; name(MAC, ly, 'Lyrics'); ev(MAC, 'blRec("' + ly + '").preview.elements[0].name="FIRST"; blSave(); 1'); B(MAC).open('main'); await sleep(20); await share(MAC); await R(2);

  /* ---- two computers with the same name */
  { const r = await until(B(PC).copy(id(MAC) + '~' + ly, { dev: id(IM), name: 'Mac' })); ok('two computers called Mac: what came from one of them isn\u2019t said to be a copy of its own', r.ok && /\u201cLyrics\u201d came from Mac\./.test(toast(IM)), toast(IM)); }

  /* ---- each Paste is one of its own, at a computer that is off too */
  { S.off.add(id(IM)); S.dev(LIB, id(IM)).seen_at = S.now() - 9e6; await rounds(2, PC, MAC); const n0 = L(IM).length; await B(MAC).take('', ly); await B(MAC).paste(id(IM)); ev(MAC, 'blRec("' + ly + '").preview.elements[0].name="SECOND"; blSave(); 1'); await B(MAC).take('', ly); await B(MAC).paste(id(IM));
    ok('pasted twice at one that is off: two wait', B(MAC).mail().length === 2, B(MAC).mail().length); S.off.delete(id(IM)); await rounds(2, IM); await IM.W.ltCloud.syncNow(); await waitFor(() => L(IM).length === n0 + 2, 4000); ok('...and both arrive, each as it was when it was copied', list(IM).slice(-2).map(x => x.preview.elements[0].name).join() === 'FIRST,SECOND', list(IM).map(x => x.name + '=' + x.preview.elements[0].name).join()); await IM.W.ltCloud.syncNow(); await MAC.W.ltCloud.syncNow(); await R(2); }

  /* ---- one that is being worked on there */
  { const b = ev(IM, 'blAdd(null,"Names").id'); await share(IM); await R(2); B(IM).open(b); await sleep(30); for (let i = 0; i < 3; i++) { await ev(IM, 'addLayer("text")'); await sleep(20); } ev(IM, 'fbAt=Date.now(); fbLast=Date.now(); 1'); await rounds(1, IM, PC); const seen = B(PC).of(id(IM)).find(x => x.id === b); ok('(the PC knows that it has three layers now, and still holds the empty one)', seen.n === 3, JSON.stringify(seen));
    const n0 = L(PC).length; let r = null; B(PC).copy(id(IM) + '~' + b, me(PC)).then(x => r = x, e => r = { ok: false, say: String(e) }); await sleep(600); ok('a copy waits for the layers it is said to have', !r && L(PC).length === n0, JSON.stringify(r)); await share(IM); await waitFor(() => r, 6000); ok('...and comes with them', r && r.ok && list(PC).slice(-1)[0].preview.elements.length === 3, JSON.stringify(r) + ' ' + (list(PC).slice(-1)[0] || { preview: {} }).preview.elements.length); B(IM).open('main'); await sleep(20); await share(IM); await R(1); }

  /* ---- pictures on a slow line: what is asked from another computer doesn't wait for them */
  { const f0 = S.fetch, held = []; S.fetch = async (u, o) => { if (/lt_media_put/.test(u)) await new Promise(r => held.push(r)); return f0(u, o); }; const b = B(MAC).add('main').id; pic(MAC, b, 7); B(MAC).open('main'); await sleep(20); ev(MAC, 'fbStale=true; fbAt=0; fbLast=0; 1'); await Promise.race([rounds(1, MAC), sleep(1500)]); await waitFor(() => held.length, 1000);
    const r = await Promise.race([until(ev(PC, 'comp.send("' + id(MAC) + '","clearlist",null)'), 20), sleep(4000).then(() => null)]); ok('while a picture is being sent, a request from another computer is answered', held.length > 0 && !!r && r.ok !== false && !r.timeout, held.length + ' ' + JSON.stringify(r)); const s0 = S.dev(LIB, id(MAC)).settings.bl.id; S.fetch = f0; held.forEach(f => f()); await sleep(50); await rounds(2, MAC); await waitFor(() => S.dev(LIB, id(MAC)).settings.bl.id !== s0, 2000); ok('...and the builder follows once it is through', S.dev(LIB, id(MAC)).settings.bl.id !== s0); B(MAC).drop(b); await share(MAC); await R(1); }

  /* ---- the app is started again, with a picture that hasn't gone out yet: what the others have of its builders stays */
  { const f0 = S.fetch, held = [], was = S.dev(LIB, id(MAC)).settings.bl.id; S.fetch = async (u, o) => { if (/lt_media_put/.test(u)) await new Promise(r => held.push(r)); return f0(u, o); }; pic(MAC, ly, 21); ev(MAC, 'fbBox=null; fbStale=true; fbAt=0; fbLast=0; 1'); await Promise.race([rounds(2, MAC), sleep(1500)]); await waitFor(() => held.length, 1000); const now = S.dev(LIB, id(MAC)).settings;
    ok('started again, with a picture still on its way: its builders can still be copied from there', held.length > 0 && !!now && !!now.bl && now.bl.id === was, held.length + ' ' + JSON.stringify(now).slice(0, 120)); S.fetch = f0; held.forEach(f => f()); await sleep(50); await rounds(2, MAC); await waitFor(() => S.dev(LIB, id(MAC)).settings.bl.id !== was, 2000); ok('...and the new one takes its place once it is through', S.dev(LIB, id(MAC)).settings.bl.id !== was); await R(1); }

  /* ---- the layers are there already, and only the list here is from a moment ago */
  { await R(2); B(MAC).open(ly); await sleep(30); await ev(MAC, 'addLayer("text")'); await sleep(20); B(MAC).open('main'); await sleep(20); await share(MAC); const want = list(MAC).find(x => x.id === ly).preview.elements.length, n0 = L(PC).length, T0 = Date.now(); let r = null; B(PC).copy(id(MAC) + '~' + ly, me(PC)).then(x => r = x, e => r = { ok: false, say: String(e) }); await waitFor(() => r, 9000);
    ok('a copy doesn\u2019t wait long when only the list here is behind', r && r.ok && Date.now() - T0 < 4000 && list(PC).slice(-1)[0].preview.elements.length === want && L(PC).length === n0 + 1, (Date.now() - T0) + ' ms ' + JSON.stringify(r)); B(PC).drop(L(PC).slice(-1)[0].id); await R(1); }

  /* ---- the window: a picture follows, also when Copy was what fetched the layers */
  { const b = L(IM).find(x => x.name === 'Names').id; B(PC).all(); await sleep(50); const card = () => [...$(PC, '.blall .fa-c[data-dev="' + id(IM) + '"]').querySelectorAll('.fa-b')].find(x => x.getAttribute('data-fb') === id(IM) + '~' + b), drawn = () => card().querySelectorAll('.lt-sub *').length; await waitFor(() => !card().querySelector('.fa-p>span').textContent && drawn() > 0, 4000); const d0 = drawn();
    B(IM).open(b); await sleep(30); await ev(IM, 'addLayer("text")'); await sleep(20); ev(IM, 'fbAt=Date.now(); fbLast=Date.now(); 1'); await rounds(1, IM, PC); card().querySelector('[data-a="c"]').click(); await sleep(300); B(IM).open('main'); await sleep(20); await share(IM); await waitFor(() => drawn() > d0, 7000); ok('a picture in the window follows a change there, also when Copy fetched it', drawn() > d0 && d0 > 0, d0 + ' ' + drawn()); [...PC.D.querySelectorAll('.blall .df .btn')].find(x => x.textContent === 'Done').click(); await sleep(20); await R(1); }

  /* ---- half an emoji: the database refuses everything that comes with one */
  { const half = (x) => /(^|[^\\])(\\\\)*\\ud[89ab][0-9a-f]{2}/.test(JSON.stringify(x)), P = '\u{1F3B5}', s29 = 'Side screens in the big hall '; ok('(the emoji stands on the edge)', s29.length === 29 && half((s29 + P).slice(0, 30))); ev(MAC, 'blRec("' + ly + '").to=[shAddScreen({kind:"obs",name:' + JSON.stringify(s29 + P + ' left') + ',show:{lower:true,slides:"feed",media:false,ann:false,props:false,msgs:false}}).id]; 1'); name(MAC, ly, ('Lower thirds for the Christmas concerts ' + P).slice(0, 41).padStart(41, 'x').slice(0, 40)); ev(MAC, 'blRec("' + ly + '").name=' + JSON.stringify('x'.repeat(39) + P) + '; blSave(); 1'); await rounds(1, MAC);
    const st = S.dev(LIB, id(MAC)).status, x = st.bl.find(y => y.i === ly); ok('a name that is cut in the middle of an emoji loses the other half too', x.n === 'x'.repeat(39) && x.o[0] === s29 && !half(st), JSON.stringify(x)); name(MAC, ly, 'Lyrics'); await share(MAC); await R(1); }

  /* ---- forgotten while it runs: it comes back with everything */
  { ev(PC, 'comp.forget("' + id(MAC) + '")'); await sleep(50); await rounds(3, MAC, PC); const d = S.dev(LIB, id(MAC)); ok('a computer that was forgotten while it ran comes back with its builders and their layers', !!d && !!d.settings && !!d.settings.bl && !!d.program, d && [!!d.settings, !!d.program].join()); const r = await until(B(PC).copy(id(MAC) + '~' + ly, me(PC))); ok('...so they can be copied', r.ok, r.say); }

  /* ---- hidden while its menu is open */
  { const n0 = [L(PC).length, L(IM).length]; ev(PC, 'window.__m=fbMenu("' + id(IM) + '",fbList("' + id(IM) + '")[0]); comp.setDevice("' + id(IM) + '",null,true); 1'); await R(3); ev(PC, 'window.__m.find(x=>x.label==="Duplicate").run(); 1'); for (let i = 0; i < 20 && L(IM).length === n0[1]; i++) { await R(1); await sleep(80); } ok('Duplicate at a computer that was hidden meanwhile is made there, not here', L(PC).length === n0[0] && L(IM).length === n0[1] + 1, [n0, L(PC).length, L(IM).length].join()); ev(PC, 'comp.setDevice("' + id(IM) + '",null,false); 1'); await R(2); }

  /* ---- over this computer's Builder 1, with another tab open: the look it was goes, or Save would write the new layers over it */
  { ev(PC, 'presets.folders[0].items.push({id:"lookx1",name:"Sunday look",config:clone(preview)}); currentLookId="lookx1"; applyPreview(); 1'); await sleep(50); tabOf(PC, 'Mac').click(); await waitFor(() => remoteOn(PC)); await sleep(30); const r = await until(B(PC).copy(id(MAC) + '~main', me(PC), true)); [...PC.D.querySelectorAll('#compTabs .ctab')][0].click(); await waitFor(() => !remoteOn(PC)); await sleep(50);
    ok('Replace here while another computer\u2019s tab is open: Preview isn\u2019t taken for the old look any more', r.ok && ev(PC, 'currentLookId') === null, r.say + ' ' + ev(PC, 'currentLookId')); }

  /* ---- no connection: a duplicate here needs none, and the window says why a copy of another's failed */
  { B(PC).all(); await sleep(60); const sec = $(PC, '.blall .fa-c[data-dev="' + id(PC) + '"]'); ok('what became of a Paste stands right under its button, above the builders', [...sec.children].map(n => n.className).join() === 'fa-h,fa-w,fa-l', [...sec.children].map(n => n.className).join());
    const b = L(PC)[1].id, n0 = L(PC).length; pic(PC, b, 9); S.down = true; const r = await Promise.race([B(PC).dup('', b), sleep(3000).then(() => ({ ok: false, say: 'no answer' }))]); ok('no connection: one with a new picture is duplicated here all the same', r.ok && L(PC).length === n0 + 1 && /^data:|^\/bin\//.test(list(PC).slice(-1)[0].preview.elements[0].box.mediaSrc), r.say); ok('...and it isn\u2019t said to have come from somewhere', /is a copy of/.test(toast(PC)) && !/came from/.test(toast(PC)), toast(PC));
    const c = [...$(PC, '.blall .fa-c[data-dev="' + id(MAC) + '"]').querySelectorAll('.fa-b')].find(x => x.querySelector('.fa-t b').textContent === 'Lyrics'); ev(PC, 'fbC.clear(); 1'); c.querySelector('[data-a="c"]').click(); await waitFor(() => /^Not copied: /.test($(PC, '.fa-top').textContent), 3000); ok('a Copy that failed: the line at the top says why', /^Not copied: .+\. Copy a builder, then press Paste/.test($(PC, '.fa-top').textContent), $(PC, '.fa-top').textContent); S.down = false; await R(2);
    c.querySelector('[data-a="c"]').click(); await sleep(50); ok('...until one goes well', /is copied\. Press Paste/.test($(PC, '.fa-top').textContent), $(PC, '.fa-top').textContent); [...PC.D.querySelectorAll('.blall .df .btn')].find(x => x.textContent === 'Done').click(); await sleep(20); }

  /* ---- the window leaves nothing running */
  { const s0 = PC.W.setInterval, c0 = PC.W.clearInterval, on = new Set(); PC.W.setInterval = (...a) => { const i = s0.apply(PC.W, a); on.add(i); return i; }; PC.W.clearInterval = (i) => { on.delete(i); return c0.call(PC.W, i); }; B(PC).all(); await sleep(50); await waitFor(() => [...PC.D.querySelectorAll('.blall .fa-p>span')].every(s => !s.textContent), 3000); const open = on.size, pics = PC.D.querySelectorAll('.blall .fa-b').length; [...PC.D.querySelectorAll('.blall .df .btn')].find(x => x.textContent === 'Done').click(); await sleep(50); ok('the window leaves no timer running when it is closed', open > 3 && on.size === 0, open + ' timers for ' + pics + ' pictures, ' + on.size + ' left'); PC.W.setInterval = s0; PC.W.clearInterval = c0; }
  ok('nothing went wrong in any of that', errors.length === e0, errors.slice(e0, e0 + 4).join(' | ')); ALL.forEach(pc => { try { pc.W.close(); } catch (e) {} });
}

(async () => {
  const S = fakeSupabase(), made = S.makeLibrary('Lower thirds'), LIB = made.id, NOW = require('../package.json').version;
  const MAC = boot(S, 'Mac', {}, '', NOW), IM = boot(S, 'iMac', {}, '', NOW), PC = boot(S, 'PC', {}, '', NOW), ALL = [MAC, IM, PC]; await sleep(80);
  const B = (pc) => pc.W.ltBuilders, L = (pc) => B(pc).list(), nm = (pc) => L(pc).map(x => x.name).join(), rec = (pc, name) => LSJ(pc, 'pplt.builders.v1').list.find(x => x.name === name), $ = (pc, s) => pc.D.querySelector(s), $$ = (pc, s) => [...pc.D.querySelectorAll(s)], ev = (pc, c) => pc.W.__ev(c);
  const id = (pc) => pc.W.ltComp.status().dev, sync = async (...pcs) => { for (const pc of pcs) { await pc.W.ltCloud.syncNow(); await sleep(5); } }, menu = (pc, n) => { n.dispatchEvent(new pc.W.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 })); return $$(pc, '.ctx-menu .ctx-it'); }, shut = (pc) => $$(pc, '.ctx-menu').forEach(m => key(pc, 'Escape', { target: m }));
  const win = (pc) => $(pc, '.blall'), sec = (pc, of) => $(pc, '.blall .fa-c[data-dev="' + id(of) + '"]'), cards = (pc, of) => [...sec(pc, of).querySelectorAll('.fa-b')], card = (pc, of, name) => cards(pc, of).find(c => c.querySelector('.fa-t b').textContent === name), press = (n, a) => n.querySelector('[data-a="' + a + '"]').click(), done = (pc) => $$(pc, '.blall .df .btn').find(b => b.textContent === 'Done').click();
  // designs are sent once nothing has moved for a moment: here at once
  const share = async (...pcs) => { for (const pc of pcs) ev(pc, 'fbStale=true; fbAt=0; fbLast=0; 1'); await rounds(1, ...pcs); };
  const air = () => ALL.map(pc => [canon(ownPG(pc)), relayConfigs(pc).length, LSJ(pc, 'pplt.builders.v1') ? canon(LSJ(pc, 'pplt.builders.v1').list.filter(x => x.live).map(x => x.program)) : '[]']);
  // the Mac packs small, as a real one does; the others can't (an old engine), and both can be read by both
  ALL.forEach(pc => Object.assign(pc.W, { DecompressionStream, Response, Blob, TextDecoder })); Object.assign(MAC.W, { CompressionStream, TextEncoder });
  [MAC, IM, PC].forEach(pc => $(pc, '#viewSwitch [data-view="builder"]').click());
  const SETUP = MAC.W.cloudSetupCode(URL0, KEY, made.code); await connect(MAC, SETUP, 'Mac'); await rounds(1, MAC);
  ok('alone: no button for it', !$(MAC, '[data-comp="builders"]')); await Promise.all([connect(IM, SETUP, 'iMac'), connect(PC, SETUP, 'PC')]);

  /* ---- three on the Mac, two on the iMac, one on the PC */
  const b2 = B(MAC).add('main'), b3 = B(MAC).add('main'); ok('a builder that is a copy is named after the one it is of', nm(MAC) === 'Builder 1,Builder 2,Builder 3' || /Builder 1 2/.test(nm(MAC)), nm(MAC));
  ev(MAC, 'blRec("' + b2.id + '").name="Lyrics"; blSave(); blSig=""; blPaint(); blRec("' + b3.id + '").name="Side screens"; blSave(); blSig=""; blPaint(); 1'); await sleep(10); B(MAC).open(b2.id); await sleep(30); key(MAC, 'd', { ctrlKey: true }); await sleep(400); B(MAC).live(b2.id, true); B(MAC).open('main'); await sleep(30);
  const i2 = B(IM).add('main'); ev(IM, 'blRec("' + i2.id + '").name="Names"; blSave(); blSig=""; blPaint(); 1'); B(IM).open(i2.id); await sleep(30); key(IM, 'd', { ctrlKey: true }); await sleep(400); key(IM, 'd', { ctrlKey: true }); await sleep(400); B(IM).open('main'); await sleep(30);
  await share(...ALL); await rounds(1, ...ALL); const n1 = ownPV(MAC).elements.length, nL = rec(MAC, 'Lyrics').preview.elements.length, nN = rec(IM, 'Names').preview.elements.length;
  ok('(different ones to begin with)', nL === n1 + 1 && nN === ownPV(IM).elements.length + 2, [n1, nL, nN].join());
  const of = (pc, x) => B(pc).of(id(x)).map(b => b.name + (b.live ? '*' : '') + ':' + b.n).join();
  ok('the PC knows what the Mac has, and which of them is live', of(PC, MAC) === 'Builder 1*:' + n1 + ',Lyrics*:' + nL + ',Side screens:' + n1, of(PC, MAC));
  ok('...and what the iMac has', /,Names:/.test(of(PC, IM)) && B(PC).of(id(IM)).length === 2, of(PC, IM));
  ok('...and the iMac knows it of both', of(IM, MAC) === of(PC, MAC) && B(IM).of(id(PC)).length === 1);
  ok('the tab of a computer with several says how many are live', /2 of 3 live/.test(tabOf(PC, 'Mac').textContent) && !/live/.test(tabOf(MAC, 'PC').textContent), tabs(PC).map(t => t.textContent).join('|'));
  ok('...and its tip names them', /Its builders: Builder 1 \(live on .+\), Lyrics \(live on .+\), Side screens \(not live\)\./.test(tabOf(PC, 'Mac').title), tabOf(PC, 'Mac').title);
  { const st = S.dev(LIB, id(MAC)), s = JSON.stringify(st.status), w = JSON.stringify(st.settings); ok('it takes little room there', s.length < 3000 && w.length < 64000, s.length + ' ' + w.length); ok('the Mac sends its designs packed small, the iMac as they are', st.settings.bl.d[0] === 'z' && S.dev(LIB, id(IM)).settings.bl.d[0] === 'j' && !S.dev(LIB, id(PC)).settings.bl); }

  /* ---- live is switched there: the others see it */
  const tI = []; { new IM.W.MutationObserver(() => { const t = $(IM, '#shToast'); if (t && tI[tI.length - 1] !== t.textContent) tI.push(t.textContent); }).observe(IM.D.getElementById('console-root'), { childList: true, subtree: true }); }
  B(MAC).live(b2.id, false); await sleep(20); await rounds(1, MAC, PC); ok('switched off on the Mac: the PC shows it', /1 of 3 live/.test(tabOf(PC, 'Mac').textContent), tabOf(PC, 'Mac').textContent); B(MAC).live(b2.id, true); await sleep(20); await rounds(1, MAC, PC);

  /* ---- another computer's tab: its builders in the row */
  tabOf(PC, 'Mac').click(); await waitFor(() => remoteOn(PC)); await rounds(1, PC); await sleep(30); const row = () => $$(PC, '#blTabs .bl-t').map(t => t.querySelector('.bn').textContent + '/' + t.querySelector('.bv').textContent);
  ok('on the Mac\u2019s tab the row shows the Mac\u2019s builders, live or not', !$(PC, '#blTabs').hidden && row().join() === 'Builder 1/Live,Lyrics/Live,Side screens/Not live', row().join());
  ok('...Live is a word there and not a switch, and there is no + for it', $$(PC, '#blTabs .bv').every(x => x.tagName === 'SPAN') && !$(PC, '#blTabs .bl-add') && $(PC, '#blTabs .bl-t.on .bn').textContent === 'Builder 1');
  { const m = menu(PC, $$(PC, '#blTabs .bl-t')[1]), t = m.map(x => x.textContent); ok('...the right click has Copy, Duplicate, Copy to and the window', ['Copy', 'Duplicate', 'Copy to', 'All builders'].every(w => t.some(x => x.startsWith(w))), t.join('|')); shut(PC); }
  const air0 = canon(air());
  { const p = B(PC).copy(id(MAC) + '~' + b2.id, { dev: id(PC), name: 'PC', me: true }); const r = await p; await sleep(20); ok('a copy of the Mac\u2019s to this computer, while the Mac\u2019s tab is open', r.ok && L(PC).length === 2 && !L(PC)[1].live && L(PC)[1].name === 'Lyrics' && canon(names(rec(PC, 'Lyrics').preview)) === canon(names(rec(MAC, 'Lyrics').preview)), JSON.stringify([r, L(PC)])); ok('...the Mac stays on the monitors', remoteOn(PC) && row().length === 3); ok('...it says which computer it came from', /came from Mac/.test(($(PC, '#shToast') || {}).textContent || ''), ($(PC, '#shToast') || {}).textContent); }
  { const a = $$(PC, '#shToast button').find(b => b.textContent === 'Open it'); a.click(); await waitFor(() => !remoteOn(PC)); await sleep(30); ok('...Open it leaves the Mac\u2019s tab and opens it here', !remoteOn(PC) && B(PC).at() === L(PC)[1].id, B(PC).at()); ok('...and the row is this computer\u2019s again, with its switches', $$(PC, '#blTabs button.bv').length === 2 && !!$(PC, '#blTabs .bl-add')); B(PC).open('main'); await sleep(30); }

  /* ---- the window */
  const btnA = $(MAC, '[data-comp="builders"]'); ok('the button for it is beside the computers', !!btnA && btnA.textContent === 'All builders'); btnA.click(); await sleep(30);
  await waitFor(() => $$(MAC, '.blall .fa-p>span').every(s => !s.textContent), 3000);
  await rounds(2, PC, MAC); await waitFor(() => cards(MAC, PC).length === 2, 2500);
  ok('every computer is in the window, this one first', $$(MAC, '.blall .fa-c').length === 3 && $$(MAC, '.blall .fa-c')[0] === sec(MAC, MAC) && /This computer/.test(sec(MAC, MAC).textContent) && /On now/.test(sec(MAC, IM).textContent));
  ok('...each with its builders', cards(MAC, MAC).length === 3 && cards(MAC, IM).length === 2 && cards(MAC, PC).length === 2, $$(MAC, '.blall .fa-c').map(c => c.querySelectorAll('.fa-b').length).join());
  ok('...live or not, where, and how many layers', /Live/.test(card(MAC, MAC, 'Lyrics').textContent) && !!card(MAC, MAC, 'Lyrics').querySelector('.bv.live') && /on .+, \d+\slayers/.test(card(MAC, MAC, 'Lyrics').textContent) && !card(MAC, IM, 'Names').querySelector('.bv.live') && /Not live/.test(card(MAC, IM, 'Names').textContent), card(MAC, MAC, 'Lyrics').textContent);
  ok('...with a picture of each, of another computer\u2019s too', $$(MAC, '.blall .fa-p>span').every(s => !s.textContent), $$(MAC, '.blall .fa-p>span').map(s => s.textContent).join('|'));
  ok('nothing is copied yet: Paste can\u2019t be pressed', $$(MAC, '.blall [data-a="p"]').every(b => b.disabled));

  /* ---- between two others, asked for on the Mac */
  press(card(MAC, IM, 'Names'), 'c'); await sleep(30); ok('Copy: it says what is copied and what to do next', /\u201cNames\u201d from iMac is copied\. Press Paste/.test($(MAC, '.fa-top').textContent) && !sec(MAC, PC).querySelector('[data-a="p"]').disabled, $(MAC, '.fa-top').textContent);
  B(IM).open(i2.id); await sleep(30); key(IM, 'd', { ctrlKey: true }); await sleep(400); B(IM).open('main'); await sleep(20); await share(IM); ok('(the one on the iMac is changed after that)', rec(IM, 'Names').preview.elements.length === nN + 1);
  press(sec(MAC, PC), 'p'); await waitFor(() => /Copying/.test(sec(MAC, PC).querySelector('.fa-w').textContent), 1000); await rounds(6, PC, MAC); await waitFor(() => L(PC).length === 3);
  ok('Paste at the PC: the iMac\u2019s is there, Not live', L(PC).length === 3 && L(PC)[2].name === 'Names' && !L(PC)[2].live, nm(PC)); ok('...as it was when Copy was pressed', rec(PC, 'Names').preview.elements.length === nN, rec(PC, 'Names').preview.elements.length + ' ' + nN);
  ok('...the PC says it came from the iMac', /came from iMac/.test(($(PC, '#shToast') || {}).textContent || ''), ($(PC, '#shToast') || {}).textContent); ok('...the iMac still has its own', L(IM).length === 2);
  await waitFor(() => /there now, Not live/.test(sec(MAC, PC).querySelector('.fa-w').textContent), 2000); ok('...and the window says so at the PC', /\u201cNames\u201d is there now, Not live/.test(sec(MAC, PC).querySelector('.fa-w').textContent), sec(MAC, PC).querySelector('.fa-w').textContent);
  await rounds(1, PC, MAC); await sleep(20); await waitFor(() => cards(MAC, PC).length === 3, 2500); ok('...where it shows by itself', cards(MAC, PC).length === 3, cards(MAC, PC).length);
  press(sec(MAC, MAC), 'p'); await waitFor(() => L(MAC).length === 4); ok('Paste here: on this computer too, as often as it is pressed', L(MAC).length === 4 && L(MAC)[3].name === 'Names' && !L(MAC)[3].live, nm(MAC));

  /* ---- Duplicate */
  press(card(MAC, IM, 'Names'), 'd'); await rounds(6, IM, MAC); await waitFor(() => L(IM).length === 3); ok('Duplicate on the iMac, asked for on the Mac: one more there, Not live', L(IM).length === 3 && L(IM)[2].name === 'Names 2' && !L(IM)[2].live && rec(IM, 'Names 2').preview.elements.length === nN + 1, nm(IM));
  await waitFor(() => tI.some(t => /Names/.test(t))); ok('...the iMac says it is a copy, and who made it', tI.some(t => /\u201cNames 2\u201d is a copy of \u201cNames\u201d, made from Mac/.test(t)), tI.join('|'));
  press(card(MAC, MAC, 'Lyrics'), 'd'); await waitFor(() => L(MAC).length === 5); ok('Duplicate here', L(MAC).length === 5 && L(MAC)[4].name === 'Lyrics 2' && !L(MAC)[4].live, nm(MAC));

  /* ---- by keyboard, in the window */
  { const c = card(MAC, MAC, 'Side screens'); c.focus(); key(MAC, 'c', { ctrlKey: true, target: c }); await sleep(20); ok('Ctrl+C on one of them copies it', B(MAC).clip().name === 'Side screens', JSON.stringify(B(MAC).clip())); const n = L(MAC).length, els = ownPV(MAC).elements.length; const t = card(MAC, PC, 'Names'); key(MAC, 'v', { ctrlKey: true, target: t }); await rounds(6, PC, MAC); await waitFor(() => L(PC).length === 4); ok('Ctrl+V at the PC puts it there', L(PC)[3] && L(PC)[3].name === 'Side screens' && L(MAC).length === n, nm(PC)); ok('...and no layer was pasted or copied in Builder behind it', ownPV(MAC).elements.length === els); }

  /* ---- straight to another computer, from the menu of the card */
  { press(card(MAC, IM, 'Builder 1'), 't'); await sleep(20); const m = $$(MAC, '.ctx-menu .ctx-it'); ok('Copy to lists the other computers and this one', m.map(x => x.textContent).join('|').startsWith('This computer|PC'), m.map(x => x.textContent).join('|')); m.find(x => /^PC/.test(x.textContent)).click(); await rounds(6, PC, MAC); await waitFor(() => L(PC).length === 5); ok('...Builder 1 of the iMac is on the PC, as one more', L(PC).length === 5 && L(PC)[4].name === 'Builder 2' && canon(names(rec(PC, 'Builder 2').preview)) === canon(names(ownPV(IM))), nm(PC)); }
  done(MAC); await sleep(20); ok('the window is gone, with its pictures', !win(MAC));
  ok('nothing on air changed on any of them', canon(air()) === air0, (()=>{ const a=JSON.parse(air0), b=air(); return a.map((x,i)=>x.map((y,j)=>y===b[i][j]?'same':String(y).slice(0,150)+' => '+String(b[i][j]).slice(0,150)).join(' ; ')).join(' || '); })());

  /* ---- a computer that is off: still seen, copied from, and sent to */
  await share(...ALL); await rounds(2, ...ALL); S.off.add(id(IM)); S.dev(LIB, id(IM)).seen_at = S.now() - 2 * 86400000; await rounds(2, MAC, PC);
  ok('the iMac is off: its builders still show, with what was live', B(MAC).of(id(IM)).map(x => x.name).join() === 'Builder 1,Names,Names 2' && B(MAC).of(id(IM))[0].live, JSON.stringify(B(MAC).of(id(IM)))); B(MAC).all(); await sleep(30); ok('...the window says since when', /Off, last seen 2 days ago/.test(sec(MAC, IM).textContent), sec(MAC, IM).querySelector('.fa-h').textContent);
  await waitFor(() => $$(MAC, '.blall .fa-p>span').every(s => !s.textContent), 3000); ok('...with a picture of each', cards(MAC, IM).length === 3 && cards(MAC, IM).every(c => !c.querySelector('.fa-p>span').textContent), cards(MAC, IM).map(c => c.textContent).join('|'));
  press(card(MAC, IM, 'Names 2'), 'c'); await sleep(20); press(sec(MAC, PC), 'p'); await rounds(6, PC, MAC); await waitFor(() => L(PC).length === 6); ok('one of them is copied to the PC all the same', L(PC).length === 6 && L(PC)[5].name === 'Names 2' && rec(PC, 'Names 2').preview.elements.length === nN + 1, nm(PC));
  press(card(MAC, MAC, 'Lyrics'), 'c'); await sleep(20); press(sec(MAC, IM), 'p'); await waitFor(() => /is on its way/.test(sec(MAC, IM).querySelector('.fa-w').textContent), 3000); ok('Paste at the one that is off: it waits, and the window says how it gets there', /\u201cLyrics\u201d is on its way\. It arrives by itself when the app there is opened/.test(sec(MAC, IM).querySelector('.fa-w').textContent), sec(MAC, IM).querySelector('.fa-w').textContent);
  ok('...with Take it back', !!sec(MAC, IM).querySelector('[data-a="b"]')); await sync(MAC); S.off.delete(id(IM)); await rounds(1, IM); await sync(IM); await rounds(2, IM); await waitFor(() => L(IM).length === 4); ok('...the app there is opened: it is there, Not live', L(IM).length === 4 && L(IM)[3].name === 'Lyrics' && !L(IM)[3].live, nm(IM)); await sync(IM, MAC); await share(IM); await rounds(2, IM, MAC); done(MAC);

  /* ---- "Copy to another computer", from any of them */
  B(MAC).send('main'); await sleep(20); { const f = $$(MAC, '#bcF button'); ok('the other window asks where it comes from', f.map(b => b.textContent).join() === 'This computer,iMac,PC' && f[0].getAttribute('aria-pressed') === 'true', f.map(b => b.textContent).join()); f[1].click(); await sleep(30); }
  { const rows = (b) => $$(MAC, b + ' .bc-r').map(r => r.querySelector('b').textContent); ok('...the iMac: its builders, and this computer among those it can go to', rows('#bcB').join() === 'Builder 1,Names,Names 2,Lyrics' && rows('#bcC').join() === 'Mac,PC', rows('#bcB').join() + ' | ' + rows('#bcC').join());
    const tk = (b, n) => $$(MAC, b + ' .bc-r').find(r => r.querySelector('b').textContent === n).querySelector('input').click(); tk('#bcB', 'Builder 1'); tk('#bcB', 'Lyrics'); tk('#bcC', 'Mac'); const n0 = L(MAC).length; $$(MAC, '.blc .df .btn').find(b => b.textContent === 'Copy').click(); await waitFor(() => L(MAC).length === n0 + 1); await sleep(20); ok('...and it is here', L(MAC).length === n0 + 1 && L(MAC)[n0].name === 'Lyrics 3', nm(MAC) + ' ' + $(MAC, '.blc').textContent); const c = $$(MAC, '.blc .df .btn').find(b => /Done|Cancel|Close/.test(b.textContent)); if (c) c.click(); }

  /* ---- an older version: it says nothing of its builders */
  const OLD = boot(S, 'Lobby', {}, '', '1.120.0'); await sleep(80); await connect(OLD, SETUP, 'Lobby'); await rounds(2, OLD); { const r = S.dev(LIB, id(OLD)); delete r.status.bl; delete r.status.bm; if (r.settings) delete r.settings.bl; S.off.add(id(OLD)); } await rounds(2, MAC);
  ok('an older one: only its Builder 1 is known, and nothing is made up', B(MAC).of(id(OLD)).length === 1 && B(MAC).of(id(OLD))[0].n === null && !/live/.test(tabOf(MAC, 'Lobby').textContent)); B(MAC).all(); await sleep(40); ok('...the window says why', /Version 1\.120\.0 there shows its Builder 1 only\. The others show here once the app there is updated/.test(sec(MAC, OLD).textContent), sec(MAC, OLD).textContent);
  await waitFor(() => !card(MAC, OLD, 'Builder 1').querySelector('.fa-p>span').textContent, 3000); { const n0 = L(MAC).length; press(card(MAC, OLD, 'Builder 1'), 'c'); await sleep(20); press(sec(MAC, MAC), 'p'); await waitFor(() => L(MAC).length === n0 + 1); ok('...its Builder 1 can be copied', L(MAC).length === n0 + 1, nm(MAC)); }

  /* ---- eight, the most there can be */
  while (L(MAC).length < 8) B(MAC).add('main'); await sleep(20); press(sec(MAC, MAC), 'p'); await waitFor(() => /eight builders here/.test(sec(MAC, MAC).textContent), 2000); ok('eight here already: it says so, and adds none', L(MAC).length === 8 && /eight builders here already/.test(sec(MAC, MAC).textContent), sec(MAC, MAC).querySelector('.fa-w').textContent); done(MAC);

  /* ---- what is too large to share stays out, and never holds the rest up */
  ev(PC, 'blRec(bl.list[0].id).preview.elements[0].note2=Array.from({length:70000},(_,i)=>String.fromCharCode(33+(i*7919+i*i*31)%90)).join(""); 1'); await share(PC); await rounds(2, PC, MAC);
  { const r = S.dev(LIB, id(PC)), big = L(PC)[1], A = B(MAC).of(id(PC)); ok('one that is too large isn\u2019t sent, the others are', JSON.stringify(r.settings).length < 64000 && !!r.settings.bl && r.settings.bl.d.length > 100 && A.length === L(PC).length, JSON.stringify(r.settings).length);
    const q = await B(MAC).copy(id(PC) + '~' + big.id, { dev: id(IM), name: 'iMac' }).catch(e => ({ ok: false, msg: String(e.message || e) })); ok('...asked for it, it says plainly why not', !q.ok && /it is too large to be fetched from here\. On PC, right-click it/.test(q.msg || q.say), JSON.stringify(q)); }

  /* ---- "Copy settings to" leaves the builders out */
  { tabOf(MAC, 'iMac').click(); await waitFor(() => remoteOn(MAC)); await rounds(1, MAC); const c0 = S.cmds.length; ev(MAC, 'compCopySettings({dev:"' + id(PC) + '",name:"PC"}); 1'); await waitFor(() => S.cmds.length > c0); const a = S.cmds.slice(c0).map(c => JSON.stringify(c)); ok('Copy settings to another: no builder goes with them', a.length === 1 && !/"bl"\s*:|\\"bl\\"/.test(a[0]), (a[0] || '').slice(0, 200)); await rounds(3, PC, MAC); tabOf(MAC, 'Mac').click(); await waitFor(() => !remoteOn(MAC)); }

  ok('nothing on air changed on any of the three, to the end', canon(air()) === air0);
  ok('nothing went wrong on any of them', errors.length === 0, errors.slice(0, 4).join(' | '));
  [MAC, IM, PC, OLD].forEach(pc => { try { pc.W.close(); } catch (e) {} });
  await found(); console.log('\n' + pass + ' passed, ' + fail + ' failed'); void setDone; void ownPV; void hear;
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
