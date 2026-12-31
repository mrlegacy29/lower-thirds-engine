// Copy to another computer (1.127): a builder, or several, from this computer to one or several others on the same Cloud sync.
// Pinned here: the button is there whichever number of other computers there is, and in the right-click menu; the window (which
// builders, which computers, Keep both or Replace its layers, how it went); a computer that is open gets it at once, one that is
// closed or too old gets it with the library when its app is opened, once; it always arrives Not live and nothing on air there
// changes; Replace goes over the Preview only, with Undo; an output of the same name is found; eight builders; taking it back.
const { setDone, sleep, errors, waitFor, canon, URL0, KEY, fakeSupabase, boot, connect, LSJ, ownPV, ownPG, names, tabOf, remoteOn, key, relayConfigs, hear, rounds } = require('./_computers');
let pass = 0, fail = 0;
const ok = (n, c, extra) => { console.log((c ? 'PASS' : '**FAIL**') + '  ' + n + (c || extra === undefined ? '' : '   -> ' + extra)); c ? pass++ : fail++; };

(async () => {
  const S = fakeSupabase(), made = S.makeLibrary('Lower thirds'), LIB = made.id;
  const NOW = require('../package.json').version, MAC = boot(S, 'Mac', {}, '', NOW), IM = boot(S, 'iMac', {}, '', NOW), PC = boot(S, 'PC', {}, '', NOW);
  await sleep(80); ok('the version that is said to know a waiting copy is no newer than this one', MAC.W.__ev('verGe("' + NOW + '",BL_MAILS)') === true && MAC.W.__ev('verGe("1.126.0",BL_MAILS)') === false);
  const B = (pc) => pc.W.ltBuilders, L = (pc) => B(pc).list(), nm = (pc) => L(pc).map(x => x.name).join(), rec = (pc, name) => LSJ(pc, 'pplt.builders.v1').list.find(x => x.name === name), $ = (pc, s) => pc.D.querySelector(s), $$ = (pc, s) => [...pc.D.querySelectorAll(s)];
  const win = (pc) => $(pc, '.blc'), btn = (pc, t) => $$(pc, '.blc .df .btn').find(b => b.textContent === t), tick = (pc, box, name) => { const r = $$(pc, box + ' .bc-r').find(x => x.querySelector('b').textContent === name); r.querySelector('input').click(); return r; }, said = (pc, name) => { const r = $$(pc, '#bcC .bc-r').find(x => x.querySelector('b').textContent === name); return r ? r.querySelector('.bc-t span').textContent : ''; };
  const sync = async (...pcs) => { for (const pc of pcs) { await pc.W.ltCloud.syncNow(); await sleep(5); } }, bg = (pc) => $(pc, '#shToast') ? $(pc, '#shToast').textContent : '';
  const waits = () => (((S.lib.get(LIB).data || {}).shows || {}).opts || []).filter(o => /^blm/.test(o.id)), toasts = (pc) => { const l = []; new pc.W.MutationObserver(() => { const t = bg(pc); if (t && l[l.length - 1] !== t) l.push(t); }).observe(pc.D.getElementById('console-root'), { childList: true, subtree: true }); return l; };
  const view = (pc) => $(pc, '#viewSwitch [data-view="builder"]').click();
  [MAC, IM, PC].forEach(view);

  /* ---- not signed in, and alone */
  B(MAC).send('main'); await sleep(20);
  ok('not signed in: the window says what is needed, with the way there', /isn.t signed in/.test(win(MAC).textContent) && !!btn(MAC, 'Cloud sync\u2026'), win(MAC).textContent);
  btn(MAC, 'Close').click();
  const SETUP = MAC.W.cloudSetupCode(URL0, KEY, made.code);
  await connect(MAC, SETUP, 'Mac'); await rounds(1, MAC);
  B(MAC).send('main'); await sleep(20);
  ok('no other computer yet: it says so', /No other computer/.test(win(MAC).textContent), win(MAC).textContent); btn(MAC, 'Close').click();
  await Promise.all([connect(IM, SETUP, 'iMac'), connect(PC, SETUP, 'PC')]);
  await rounds(2, MAC, IM, PC);
  const id = (pc) => pc.W.ltComp.status().dev, ev = (pc, c) => pc.W.__ev(c), T = (pc) => ({ dev: id(pc), name: pc.name }), mine = (pc) => B(pc).mail().filter(x => x.to === id(pc)), hM = hear(MAC), tI = toasts(IM), tP = toasts(PC);
  ok('three computers', S.devsOf(LIB).length === 3);
  const OLD = boot(S, 'Lobby', {}, '', '1.120.0'); await sleep(80); await connect(OLD, SETUP, 'Lobby'); await rounds(2, OLD, MAC); S.off.add(id(OLD)); const late = B(MAC).copy('main', T(OLD)); await rounds(1, MAC);

  /* ---- where it is */
  const X = B(MAC).add('main'); B(MAC).add('main'); await sleep(20);
  const cp = $$(MAC, '#blActs .btn').find(b => /^Copy to another computer/.test(b.textContent));
  ok('the button is there with two other computers', !!cp, $$(MAC, '#blActs .btn').map(b => b.textContent).join('|'));
  { const t = $(MAC, '#blTabs .bl-t[data-bl="main"]'); t.dispatchEvent(new MAC.W.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 }));
    const it = $$(MAC, '.ctx-menu .ctx-it').find(x => /^Copy to another computer/.test(x.textContent)); ok('...and in the right-click menu of a builder', !!it); it.click(); await sleep(20);
    ok('...which opens it with that builder ticked', $$(MAC, '#bcB .bc-r').map(r => r.querySelector('input').checked).join() === 'true,false,false' && btn(MAC, 'Copy').disabled, $$(MAC, '#bcB .bc-r').map(r => r.querySelector('input').checked).join()); btn(MAC, 'Cancel').click(); }

  /* ---- two builders to a computer that is open */
  const pvI = canon(ownPV(IM)), pgI = canon(ownPG(IM)), posts = relayConfigs(IM).length;
  cp.click(); await sleep(20);
  ok('the button ticks the one that is open', $$(MAC, '#bcB .bc-r input:checked').length === 1 && $$(MAC, '#bcB .bc-r')[2].querySelector('input').checked);
  ok('both computers are open now', /Open now/.test(said(MAC, 'iMac')) && /Open now/.test(said(MAC, 'PC')), said(MAC, 'iMac'));
  tick(MAC, '#bcB', X.name); tick(MAC, '#bcC', 'iMac'); ok('Copy can be pressed now', !btn(MAC, 'Copy').disabled); btn(MAC, 'Copy').click();
  await waitFor(() => /Copying/.test(said(MAC, 'iMac')), 1000); await rounds(1, IM, MAC); await rounds(6, IM, MAC); await waitFor(() => btn(MAC, 'Done'));
  ok('two builders are on the iMac, Not live, in their order', L(IM).length === 3 && nm(IM) === 'Builder 1,Builder 2,Builder 3' && L(IM).slice(1).every(x => !x.live), JSON.stringify(L(IM)));
  ok('...with their layers, and nothing taken', canon(names(rec(IM, 'Builder 2').preview)) === canon(names(rec(MAC, 'Builder 2').preview)) && !rec(IM, 'Builder 2').program.elements.length);
  ok('...the window says so', /2 builders are there now, Not live/.test(said(MAC, 'iMac')), said(MAC, 'iMac'));
  ok('...the iMac says who sent it', tI.some(t => /came from Mac/.test(t) && /Not live/.test(t)), tI.join('|'));
  ok('...nothing of its own changed and nothing was sent out there', canon(ownPV(IM)) === pvI && canon(ownPG(IM)) === pgI && relayConfigs(IM).length === posts && B(IM).at() === 'main');
  ok('...and the PC got nothing', L(PC).length === 1 && !waits().length);
  btn(MAC, 'Done').click();

  /* ---- Replace its layers */
  B(MAC).open(X.id); await sleep(30); key(MAC, 'd', { ctrlKey: true }); await sleep(400); B(MAC).open('main'); await sleep(20);
  const oldIds = rec(IM, 'Builder 2').preview.elements.map(e => e.id), n0 = oldIds.length; ok('(one layer more here)', rec(MAC, 'Builder 2').preview.elements.length === n0 + 1);
  B(IM).live(L(IM)[1].id, true); await sleep(30); const pgB = canon(names(rec(IM, 'Builder 2').program)), sent1 = relayConfigs(IM).length;
  { const p = B(MAC).copy(X.id, T(IM), true); await rounds(6, IM, MAC); const r = await p;
    ok('Replace: the one of that name has the new layers, and there is none more', r.did === 1 && L(IM).length === 3 && rec(IM, 'Builder 2').preview.elements.length === n0 + 1, JSON.stringify([r, nm(IM)])); }
  ok('...what is on air there stays, and it is still Live', canon(names(rec(IM, 'Builder 2').program)) === pgB && L(IM)[1].live && relayConfigs(IM).length === sent1);
  ok('...the layers that were there keep their ids: a Take changes only what is different', oldIds.every(i => rec(IM, 'Builder 2').preview.elements.some(e => e.id === i)), oldIds.join());
  ok('...it says that Take puts it on air', tI.some(t => /has the layers Mac sent/.test(t)), tI.join('|'));
  B(IM).open(L(IM)[1].id); await sleep(30); key(IM, 'z', { ctrlKey: true }); await sleep(400);
  ok('...Undo there brings the old layers back', rec(IM, 'Builder 2').preview.elements.length === n0, rec(IM, 'Builder 2').preview.elements.length);
  { IM.D.dispatchEvent(new IM.W.Event('input')); const p = B(MAC).copy(X.id, T(IM), true); await rounds(6, IM, MAC); const r = await p;
    ok('...somebody was typing in it there a moment ago: it waits, and isn\u2019t refused', r.ok && r.wait.length === 1 && /as soon as nobody is typing/.test(r.say) && (IM.W.ltComp.shown().preview.elements.length === n0 || !mine(IM).length), JSON.stringify(r)); await sync(MAC); await sleep(2600); await sync(IM); await rounds(2, IM); await waitFor(() => !mine(IM).length); await sync(IM, MAC);
    ok('...and goes in by itself, also while that builder is open there', IM.W.ltComp.shown().preview.elements.length === n0 + 1 && rec(IM, 'Builder 2').preview.elements.length === n0 + 1, JSON.stringify([IM.W.ltComp.shown().preview.elements.length, rec(IM, 'Builder 2').preview.elements.length, n0, mine(IM).length, tI.slice(-2)])); key(IM, 'z', { ctrlKey: true }); await sleep(400); ok('......with Undo', IM.W.ltComp.shown().preview.elements.length === n0); }
  { const pv = ownPV(IM).elements.length, p = B(MAC).copy('main', T(IM), true); await rounds(6, IM, MAC); const r = await p; await sleep(30);
    ok('Builder 1 over Builder 1, while another is open there: its Preview only', r.did === 1 && canon(names(ownPV(IM))) === canon(names(ownPV(MAC))) && canon(ownPG(IM).elements) === canon(JSON.parse(pgI).elements) && B(IM).at() !== 'main' && pv > 0, JSON.stringify(r)); }
  { const c = ownPV(IM); ok('...its ProPresenter address and background stay its own', canon(c.conn) === canon(JSON.parse(pvI).conn) && canon(c.out) === canon(JSON.parse(pvI).out)); }

  /* ---- a computer that is closed: it waits, and arrives when the app there is opened */
  S.off.add(id(PC)); S.dev(LIB, id(PC)).seen_at = S.now() - 3 * 86400000; await rounds(1, MAC);
  B(MAC).send('main', id(PC)); await sleep(20);
  ok('closed: the window says since when, and that it arrives later', /Closed, last seen 3 days ago/.test(said(MAC, 'PC')) && /arrives by itself when the app there is opened/.test(said(MAC, 'PC')), said(MAC, 'PC'));
  { const row = $$(MAC, '#bcC .bc-r').find(r => /PC/.test(r.textContent)); ok('...it is ticked already when asked from its tab', row.querySelector('input').checked); }
  // somebody else changes the library meanwhile: a window like this doesn't hold it up
  IM.W.ltShows.set(Object.assign(IM.W.ltShows.doc(), { pres: [{ id: 'pz', name: 'From the iMac', kind: 'song', groups: [{ id: 'g', name: '', slides: [{ id: 's', text: 'hello' }] }] }] })); await sync(IM);
  btn(MAC, 'Copy').click(); await waitFor(() => btn(MAC, 'Done'), 8000);
  ok('it waits in the library', waits().length === 1 && waits()[0].to === id(PC) && waits()[0].name === 'Builder 1' && MAC.W.ltShows.doc().pres.some(p => p.id === 'pz'), JSON.stringify(waits().map(x => [x.to, x.name])));
  ok('...the window says so and lists it', /waits\. It arrives by itself when the app there is opened/.test(said(MAC, 'PC')) && /Builder 1 to PC/.test($(MAC, '#bcW').textContent), said(MAC, 'PC'));
  btn(MAC, 'Done').click();
  { const r = await B(MAC).copy('main', T(PC)); await sync(MAC); ok('the same builder once more takes the place of the one that waits', r.wait.length === 1 && waits().length === 1, waits().length); }
  ok('it is nobody\u2019s but the PC\u2019s', L(IM).length === 3 && (await sync(IM), await rounds(1, IM), L(IM).length === 3));
  const pP = relayConfigs(PC).length, gP = canon(ownPG(PC));
  S.off.delete(id(PC)); await rounds(1, PC); await sync(PC); await rounds(2, PC); await waitFor(() => L(PC).length === 2);
  ok('the app there is opened: it arrives, Not live', L(PC).length === 2 && !L(PC)[1].live && canon(names(rec(PC, 'Builder 2').preview)) === canon(names(ownPV(MAC))), JSON.stringify(L(PC)));
  ok('...it says who it is from', tP.some(t => /came from Mac/.test(t)), tP.join('|'));
  ok('...nothing on air changed there', relayConfigs(PC).length === pP && canon(ownPG(PC)) === gP);
  await sync(PC, MAC, IM, PC); await rounds(2, PC, MAC, IM);
  ok('...and it is gone from the library, everywhere, and came once', !waits().length && !B(MAC).mail().length && !B(IM).mail().length && L(PC).length === 2);

  /* ---- over the library a second time (a list that came back): it isn't taken twice */
  { S.off.add(id(PC)); S.dev(LIB, id(PC)).seen_at = S.now() - 86400000; await rounds(1, MAC); await B(MAC).copy(X.id, T(PC)); await sync(MAC); const kept = JSON.parse(JSON.stringify(waits())); S.off.delete(id(PC)); await rounds(1, PC); await sync(PC); await rounds(2, PC); await waitFor(() => L(PC).length === 3); await sync(PC, MAC);
    const r = S.lib.get(LIB); r.data.shows.opts.push(...kept); delete r.data.shows.gone; r.rev++; await sync(PC); await rounds(2, PC); await sleep(60); await sync(PC);
    ok('one that comes back after it was taken is cleared away, not added again', L(PC).length === 3 && !mine(PC).length, JSON.stringify([nm(PC), B(PC).mail()])); }

  /* ---- taking it back */
  S.off.add(id(PC)); S.dev(LIB, id(PC)).seen_at = S.now() - 86400000; await rounds(1, MAC); await B(MAC).copy('main', T(PC)); B(MAC).send('main'); await sleep(20);
  $(MAC, '#bcW .btn').click(); await sleep(20); await sync(MAC); ok('Take it back: it doesn\u2019t go', !waits().length && !$(MAC, '#bcW')); btn(MAC, 'Cancel').click();

  /* ---- an older version there */
  S.off.delete(id(PC)); S.ver = { [id(PC)]: '1.99.0' }; await rounds(1, PC, MAC); const c0 = S.cmds.length;
  B(MAC).send('main'); await sleep(20); ok('open, but older than builders: it says it arrives once that is updated', /Open now\. It has version 1\.99\.0: it arrives by itself once the app there is updated/.test(said(MAC, 'PC')), said(MAC, 'PC')); btn(MAC, 'Cancel').click();
  { const r = await B(MAC).copy(X.id, T(PC)); ok('...no request goes there, it waits', S.cmds.length === c0 && r.wait.length === 1 && /updated and open/.test(r.say), JSON.stringify(r)); await rounds(2, PC, MAC); }
  S.ver = { [id(IM)]: '1.113.0' }; await rounds(1, IM, MAC); B(MAC).send('main'); await sleep(20); $$(MAC, '#bcR button')[1].click(); ok('one that has builders but can\u2019t replace: said before', /can.t replace yet, so it is added as a new one/.test(said(MAC, 'iMac')), said(MAC, 'iMac')); btn(MAC, 'Cancel').click(); S.ver = null;
  B(MAC).send('main'); await sleep(20); ok('the choice is remembered for the next time', $$(MAC, '#bcR button')[1].classList.contains('on')); $$(MAC, '#bcR button')[0].click(); btn(MAC, 'Cancel').click();
  await sync(PC); await rounds(2, PC); await waitFor(() => !mine(PC).length); await sync(PC, MAC); await rounds(1, MAC);

  /* ---- the output of the same name */
  { const scr = (pc, l) => { const d = pc.W.ltShows.doc(); d.screens = [d.screens.find(s => s.id === 'main')].concat(l.map(([i, n]) => ({ id: i, kind: 'obs', name: n, show: { lower: true, slides: 'feed', media: false } }))); pc.W.ltShows.set(d); };
    scr(MAC, [['ma', 'Lyrics out'], ['mb', 'Only here']]); scr(IM, [['ia', 'LYRICS OUT']]); B(MAC).to(X.id, 'main', false); B(MAC).to(X.id, 'ma', true); await sleep(20);
    const p = B(MAC).copy(X.id, T(IM)); await rounds(6, IM, MAC); const r = await p, x = L(IM)[L(IM).length - 1];
    ok('it goes to the output of the same name there', x.to.join() === 'ia' && /as .Builder 4./.test(r.say), JSON.stringify([x, r.say]));
    B(MAC).to(X.id, 'ma', false); B(MAC).to(X.id, 'mb', true); tI.length = 0; const q = B(MAC).copy(X.id, T(IM)); await rounds(6, IM, MAC); await q; const y = L(IM)[L(IM).length - 1];
    ok('...without one it goes to the main output, and it says which is missing', y.to.join() === 'main' && tI.some(t => /Only here.*isn.t an output of this computer/.test(t)), JSON.stringify([y, tI])); }

  /* ---- eight there already */
  while (L(IM).length < 8) B(IM).add('main'); await sleep(20);
  { const p = B(MAC).copy(X.id, T(IM)); await rounds(4, IM, MAC); const r = await p; ok('eight there already: refused, and said', !r.ok && /eight builders already/.test(r.say) && L(IM).length === 8 && !B(MAC).mail().length, JSON.stringify(r)); }
  { const p = B(MAC).copy(X.id, T(IM), true); await rounds(6, IM, MAC); const r = await p; ok('...over one of that name still goes', r.ok && r.did === 1, JSON.stringify(r)); }
  S.off.add(id(IM)); S.dev(LIB, id(IM)).seen_at = S.now() - 86400000; await rounds(1, MAC); tI.length = 0; await B(MAC).copy(X.id, T(IM)); await sync(MAC); S.off.delete(id(IM)); await rounds(1, IM); await sync(IM); await rounds(2, IM); await sleep(40);
  ok('...one that waited goes on waiting, and is said once', L(IM).length === 8 && mine(IM).length === 1 && tI.filter(t => /eight builders here/.test(t)).length === 1, JSON.stringify([L(IM).length, mine(IM).length, tI]));
  B(IM).drop(L(IM)[7].id); await rounds(2, IM); await waitFor(() => !mine(IM).length); ok('...and comes in when one is deleted', L(IM).length === 8 && !mine(IM).length, JSON.stringify([L(IM).length, B(IM).mail()])); await sync(IM, MAC);

  /* ---- what is damaged, what stands still, what doesn't come along */
  { const d = PC.W.ltShows.doc(), was = L(PC).length; d.opts.push({ id: 'blmabcdefgha', k: 'abcdefgh', i: 0, n: 1, to: id(PC), by: 'x', bn: 'Mac', name: 'Broken', slides: true, o: [], rep: false, at: 1, s: '{"elem' }); PC.W.ltShows.set(d); await rounds(2, PC); await sleep(40); ok('a damaged one is cleared away, and nothing is added', L(PC).length === was && !mine(PC).length, JSON.stringify([mine(PC), nm(PC), was, PC.st.getItem('pplt.blgot.v1')])); }
  { tabOf(PC, 'Mac').click(); await waitFor(() => remoteOn(PC)); const was = L(PC).length; S.off.add(id(PC)); S.dev(LIB, id(PC)).seen_at = S.now() - 86400000; await rounds(1, MAC); await B(MAC).copy(X.id, T(PC)); await sync(MAC); S.off.delete(id(PC)); await rounds(1, PC); await sync(PC); await rounds(2, PC); await sleep(40);
    const held = L(PC).length === was && mine(PC).length === 1; tabOf(PC, 'PC').click(); await sleep(30); await rounds(2, PC); await waitFor(() => L(PC).length === was + 1); ok('while another computer\u2019s tab is open there it waits, and comes in after', held && L(PC).length === was + 1 && !mine(PC).length, JSON.stringify([held, L(PC).length, was])); }
  { const v = ownPV(MAC), id2 = B(MAC).add().id; await sleep(20); B(MAC).open('main'); const r = LSJ(MAC, 'pplt.builders.v1').list.find(x => x.id === id2); B(MAC).send(id2); await sleep(20); const row = $$(MAC, '#bcB .bc-r').find(x => x.querySelector('b').textContent === r.name);
    ok('an empty builder can\u2019t be ticked', row.querySelector('input').disabled && /No layers yet/.test(row.textContent) && v.elements.length > 0, row.textContent); btn(MAC, 'Cancel').click(); }

  /* ---- a big design: in pieces, both ways */
  { const big = B(MAC), d = ownPV(MAC), e0 = JSON.stringify(d.elements[0]); d.elements = Array.from({ length: 45 }, (_, i) => Object.assign(JSON.parse(e0), { id: 'big' + i, name: 'Layer ' + i })); delete d.conn;
    await big.got({ k: 'bigone', i: 0, n: 1, name: 'Big one', s: JSON.stringify(d) }, 'the test'); const x = L(MAC).find(y => y.name === 'Big one'), n = 45; await rounds(1, PC, MAC); const m0 = S.cmds.length, was = L(PC).length;
    if (was >= 8) B(PC).drop(L(PC)[7].id); const w1 = L(PC).length, p = big.copy(x.id, T(PC)); await rounds(14, PC, MAC); await p; const cm = S.cmds.slice(m0).filter(c => c.arg && c.arg.builder);
    ok('forty-five layers: in pieces no request is too big for', cm.length > 1 && cm.every(c => JSON.stringify(c.arg).length < 64000) && L(PC).length === w1 + 1, JSON.stringify([n, cm.length, L(PC).length, w1]));
    S.off.add(id(PC)); S.dev(LIB, id(PC)).seen_at = S.now() - 86400000; await rounds(1, MAC); if (L(PC).length >= 8) B(PC).drop(L(PC)[7].id); const w2 = L(PC).length; await big.copy(x.id, T(PC)); await sync(MAC);
    ok('...and in the library, each small enough to be kept', waits().length > 1 && waits().every(o => JSON.stringify(o).length < 60000), waits().map(o => JSON.stringify(o).length).join()); S.off.delete(id(PC)); await rounds(1, PC); await sync(PC); await rounds(2, PC); await waitFor(() => L(PC).length === w2 + 1);
    ok('...it arrives whole', L(PC).length === w2 + 1 && LSJ(PC, 'pplt.builders.v1').list.slice(-1)[0].preview.elements.length === n, JSON.stringify([L(PC).length, w2])); await sync(PC, MAC); ok('...and all its pieces are gone', !waits().length, waits().length); }

  /* ---- two computers that are both switched off: each gets its own */
  while (L(PC).length > 3) B(PC).drop(L(PC)[3].id); while (L(IM).length > 3) B(IM).drop(L(IM)[3].id); const away = async (...l) => { l.forEach(pc => { S.off.add(id(pc)); S.dev(LIB, id(pc)).seen_at = S.now() - 86400000; }); await rounds(1, MAC); }, back = async (pc) => { S.off.delete(id(pc)); await rounds(1, pc); await sync(pc); await rounds(2, pc); await sleep(60); };
  await away(IM, PC); const nI = L(IM).length, nP = L(PC).length; B(MAC).send(X.id); await sleep(20); tick(MAC, '#bcC', 'iMac'); tick(MAC, '#bcC', 'PC'); btn(MAC, 'Copy').click(); await waitFor(() => btn(MAC, 'Done'), 8000);
  ok('two that are switched off, at once: both are on the list, by name', $$(MAC, '#bcW .bc-r').length === 2 && /to iMac/.test($(MAC, '#bcW').textContent) && /to PC/.test($(MAC, '#bcW').textContent), $(MAC, '#bcW') && $(MAC, '#bcW').textContent);
  ok('...it can\u2019t go to the same one twice while the window is open', btn(MAC, 'Copy').disabled); btn(MAC, 'Done').click(); await sync(MAC); ok('...each is its own in the library', new Set(waits().map(o => o.id)).size === 2 && waits().every(o => /^blm[a-z]+$/.test(o.id)), waits().map(o => o.id).join());
  await back(IM); await sync(IM, MAC); ok('...the first one opened gets its copy, and the other\u2019s goes on waiting', L(IM).length === nI + 1 && waits().length === 1 && waits()[0].to === id(PC), JSON.stringify([L(IM).length, nI, waits().map(o => o.to)]));
  await back(PC); await sync(PC, MAC); ok('...and so does the second', L(PC).length === nP + 1 && !waits().length, JSON.stringify([L(PC).length, nP]));
  await away(IM, PC); await B(MAC).copy(X.id, T(IM)); await B(MAC).copy(X.id, T(PC)); B(MAC).send(X.id); await sleep(20); $$(MAC, '#bcW .bc-r').find(r => /to iMac/.test(r.textContent)).querySelector('.btn').click(); await sleep(20); ok('...one is taken back without the other', B(MAC).mail().length === 1 && B(MAC).mail()[0].to === id(PC), JSON.stringify(B(MAC).mail())); $$(MAC, '#bcW .btn')[0].click(); btn(MAC, 'Cancel').click(); await sync(MAC); await back(IM); await back(PC); await rounds(1, MAC);

  /* ---- one more computer in the same window: the first doesn't get it again. And what the tips say */
  { const a = L(IM).length, b = L(PC).length; B(MAC).send(X.id); await sleep(20); ev(MAC, 'tipSweep()'); const tips = $$(MAC, '.blc [title]').map(n => n.title).join('|');
    ok('the tips speak of copying, not of switching something on or off', /Copy to iMac/.test(tips) && btn(MAC, 'Copy').title === 'Copy the ticked builders to the ticked computers' && /without copying/.test(btn(MAC, 'Cancel').title) && !/on or off|OBS/.test(tips), tips);
    tick(MAC, '#bcC', 'iMac'); btn(MAC, 'Copy').click(); await rounds(6, IM, MAC); await waitFor(() => btn(MAC, 'Done')); tick(MAC, '#bcC', 'PC'); btn(MAC, 'Copy').click(); await rounds(6, PC, IM, MAC); await waitFor(() => btn(MAC, 'Done'));
    ok('ticking one more computer after a copy: only that one gets it', L(IM).length === a + 1 && L(PC).length === b + 1 && /is there now/.test(said(MAC, 'iMac')) && /is there now/.test(said(MAC, 'PC')), JSON.stringify([L(IM).length - a, L(PC).length - b, said(MAC, 'iMac'), said(MAC, 'PC')])); btn(MAC, 'Done').click(); }

  /* ---- Stop */
  { while (L(PC).length > 2) B(PC).drop(L(PC)[2].id); B(MAC).send('main'); await sleep(20); $$(MAC, '#bcB input').slice(1, 3).forEach(i => { if (!i.checked && !i.disabled) i.click(); }); const many = $$(MAC, '#bcB input:checked').length; tick(MAC, '#bcC', 'PC'); btn(MAC, 'Copy').click(); await waitFor(() => btn(MAC, 'Stop')); btn(MAC, 'Stop').click(); ok('Stop while it copies: it says that it stops', !!btn(MAC, 'Stopping\u2026')); await rounds(6, PC, MAC); await waitFor(() => btn(MAC, 'Done')); await rounds(4, PC, MAC);
    ok('...no more than the one that was on its way arrives', many >= 2 && L(PC).length <= 3 && /Stopped/.test(said(MAC, 'PC')) && !B(MAC).mail().length, JSON.stringify([many, L(PC).length, said(MAC, 'PC')])); btn(MAC, 'Done').click(); }

  /* ---- one replaced and one added: said apart */
  { const only = B(MAC).add('main'); await sleep(20); ev(MAC, `blRec(${JSON.stringify(only.id)}).name="Lobby screen"; blSave()`); const p = MAC.W.__ev(`blDeliver([{t:${JSON.stringify(T(IM))},ids:["main",${JSON.stringify(only.id)}]}],true)`); await rounds(8, IM, MAC); const r = (await p)[0]; ok('one replaced, one added: Take is spoken of only for the first', r.did === 1 && r.there.length === 2 && /.Builder 1. has the new layers there\. What is on air stays until Take\. .[^.]*. is there now[^.]*, Not live/.test(r.say), r.say); B(MAC).drop(only.id); B(IM).drop(L(IM)[L(IM).length - 1].id); }

  /* ---- a newer copy that went straight there, while an older one still waits */
  { B(PC).open('main'); await sleep(20); PC.D.dispatchEvent(new PC.W.Event('input')); while (L(PC).length > 1) B(PC).drop(L(PC)[1].id); const x2 = L(MAC).find(x => x.id === X.id); { const p = B(MAC).copy(X.id, T(PC)); await rounds(6, PC, MAC); await p; } B(PC).open(L(PC)[1].id); await sleep(20); PC.D.dispatchEvent(new PC.W.Event('input')); let p = B(MAC).copy(X.id, T(PC), true); await rounds(6, PC, MAC); let r = await p; await sync(MAC); const old = waits().slice();
    ok('(the older one waits)', r.wait.length === 1 && old.length === 1, JSON.stringify(r)); const n1 = rec(MAC, x2.name).preview.elements.length; B(MAC).open(X.id); await sleep(20); key(MAC, 'd', { ctrlKey: true }); await sleep(400); B(MAC).open('main'); await sleep(2300); p = B(MAC).copy(X.id, T(PC), true); await rounds(6, PC, MAC); r = await p;
    ok('a newer copy that goes straight there clears the older one that waited', r.did === 1 && !B(MAC).mail().length, JSON.stringify([r.say, B(MAC).mail()])); { const d = PC.W.ltShows.doc(); d.opts.push(...old); PC.W.ltShows.set(d); } await rounds(3, PC); await waitFor(() => !mine(PC).length);
    ok('...and one that still comes in after it doesn\u2019t bring the old layers back', rec(PC, x2.name).preview.elements.length === n1 + 1 && L(PC).length === 2 && !mine(PC).length, JSON.stringify([rec(PC, x2.name).preview.elements.length, n1, nm(PC)])); await sync(PC, MAC); }

  /* ---- two of the same name, to one that is switched off */
  { const y = B(MAC).add('main'); await sleep(10); ev(MAC, `blRec(${JSON.stringify(y.id)}).name=blName(${JSON.stringify(X.id)}); blSave()`); await away(PC); const r = (await ev(MAC, `blDeliver([{t:${JSON.stringify(T(PC))},ids:[${JSON.stringify(X.id)},${JSON.stringify(y.id)}]}],false)`))[0]; const b = L(PC).length; await sync(MAC); await back(PC); await waitFor(() => L(PC).length === b + 2);
    ok('two builders of the same name: both wait, and both arrive', r.wait.length === 2 && L(PC).length === b + 2 && !mine(PC).length, JSON.stringify([r.say, nm(PC)])); B(MAC).drop(y.id); await sync(PC, MAC); }

  /* ---- this computer has no connection */
  { await rounds(1, PC, MAC); const b = L(PC).length; S.down = true; const r = await B(MAC).copy(X.id, T(PC)); ok('no connection here, the other was open a moment ago: it waits here instead of being refused', r.ok && r.wait.length === 1 && /waits here: no connection\. It goes out by itself when it is back/.test(r.say), JSON.stringify(r)); S.down = false; await sync(MAC); await sync(MAC); await rounds(1, PC); await sync(PC); await rounds(2, PC); await waitFor(() => L(PC).length === b + 1); ok('...and arrives when the connection is back', L(PC).length === b + 1, JSON.stringify([L(PC).length, b])); await sync(PC, MAC); }

  /* ---- the same copy at the same moment as a request and with the library; no room to save it */
  { while (L(PC).length > 2) B(PC).drop(L(PC)[2].id); const b = L(PC).length, o = { k: 'samesamesame', f: 'zz', by: 'sender000', at: 5, i: 0, n: 1, name: 'Twin', slides: true, o: [], rep: false, s: JSON.stringify(rec(MAC, L(MAC)[1].name).preview) }, d = PC.W.ltShows.doc(); d.opts.push(Object.assign({ id: 'blm' + o.k + 'a', to: id(PC), bn: 'Mac', tn: 'PC' }, o)); ev(PC, 'window.__up=cloud.unpack; cloud.unpack=(v)=>new Promise(r=>setTimeout(r,120)).then(()=>window.__up(v))'); PC.W.ltShows.set(d); ev(PC, 'blMailIn()'); const r = await B(PC).got(o, 'Mac'); await sleep(200); ev(PC, 'cloud.unpack=window.__up'); await rounds(1, PC);
    ok('as a request and with the library at the same moment: there is one', r.ok && L(PC).length === b + 1 && !mine(PC).length, JSON.stringify([nm(PC), mine(PC).length])); await sync(PC, MAC);
    await away(PC); await B(MAC).copy(X.id, T(PC)); await sync(MAC); const set = PC.st.setItem; let full = true; PC.st.setItem = (k, v) => { if (full && /blroom/.test(k)) throw new Error('QuotaExceededError'); return set(k, v); }; tP.length = 0; await back(PC); await rounds(2, PC); ok('the storage there is full: it goes on waiting, and that is said once', L(PC).length === b + 1 && mine(PC).length === 1 && tP.filter(t => /storage on this computer is full/.test(t)).length === 1, JSON.stringify([nm(PC), tP])); full = false; ev(PC, 'blMailLater.clear()'); await rounds(2, PC); await waitFor(() => !mine(PC).length); ok('...and comes in when there is room', L(PC).length === b + 2 && !mine(PC).length, nm(PC)); PC.st.setItem = set; await sync(PC, MAC); }

  /* ---- Builder 1 replaced: it lets go of the saved look it came from, also with another builder or a template open; Open it gets there */
  { const look = (pc) => ev(pc, '(()=>{ const f=presets.folders[0]||(presets.folders.push({id:"f1",name:"Mine",items:[]}),presets.folders[0]); if(!f.items.some(x=>x.id==="lkA")) f.items.push({id:"lkA",name:"Sunday look",config:clone(preview)}); currentLookId="lkA"; return 1; })()'), design = JSON.stringify(ownPV(MAC)), put = (k) => B(IM).got({ k, f: 'main', by: 'sender000', at: Date.now(), i: 0, n: 1, name: 'Builder 1', slides: true, o: [''], rep: true, s: design }, 'Mac'), openIt = () => $$(IM, '#shToast button').find(b => /Open it/.test(b.textContent)).click();
    B(IM).open('main'); await sleep(20); look(IM); const other = L(IM)[1].id; B(IM).open(other); await sleep(20); let r = await put('lookaaaaaaaa'); ok('(replaced while another builder is open)', r.ok && r.rep, JSON.stringify(r)); openIt(); await sleep(30); ok('Builder 1 replaced while another is open: Save doesn\u2019t write over the look it came from', B(IM).at() === 'main' && ev(IM, 'currentLookId') === null, JSON.stringify([B(IM).at(), ev(IM, 'currentLookId')]));
    look(IM); const made = ev(IM, 'tplMake("scripture")'); await sleep(50); if (ev(IM, '!!tplE')) { r = await put('lookbbbbbbbb'); ok('...the same with a template open', r.ok && r.rep && ev(IM, 'currentLookId') === null, JSON.stringify(r)); openIt(); await sleep(50); ok('...and Open it closes the template and shows the builder', !ev(IM, '!!tplE') && canon(names(ownPV(IM))) === canon(names(ownPV(MAC)))); } else ok('(a template can be opened here)', false, String(made)); }

  /* ---- a file of the Media bin that only a waiting copy needs */
  { const f = 'ab'.repeat(32) + '.png'; await away(PC); ev(MAC, `(()=>{ const c=clone(preview); c.elements=[Object.assign(clone(c.elements[0]),{id:"zz1",name:"Bin picture ${'x'.repeat(200)}"})]; c.elements[0].box=Object.assign({},c.elements[0].box,{image:"/bin/${f}"}); const w={k:blKey(),f:"gone1",at:1,name:"From the bin",slides:true,o:[],s:JSON.stringify(c)}; blPost(w,${JSON.stringify(T(PC))},false); return 1; })()`);
    ok('a file that only a waiting copy needs counts as used', ev(MAC, `binUsedFiles().has("${f}")`) && ev(MAC, `binLooksUsing("${f}")`) === 1); ev(MAC, 'blOpts(l=>l.filter(x=>!blIsMail(x)))'); ok('...and no longer when it was taken back', !ev(MAC, `binUsedFiles().has("${f}")`)); await sync(MAC); await back(PC); }

  /* ---- the clock here was an hour ahead, and is put right */
  { while (L(PC).length > 1) B(PC).drop(L(PC)[1].id); await sync(PC); await rounds(2, PC, MAC); ev(MAC, 'window.__dn=Date.now; Date.now=()=>window.__dn()+3600000'); let p = B(MAC).copy(X.id, T(PC)); await rounds(6, PC, MAC); await p; ev(MAC, 'Date.now=window.__dn'); await rounds(1, PC, MAC); p = B(MAC).copy(X.id, T(PC)); await rounds(6, PC, MAC); const r = await p;
    ok('a clock that was ahead and is put right: the next copy still arrives', L(PC).length === 3 && r.there.length === 1, JSON.stringify([r.say, nm(PC)])); await away(PC); await B(MAC).copy(X.id, T(PC)); await sync(MAC); await back(PC); await waitFor(() => L(PC).length === 4); ok('...also one that waited', L(PC).length === 4 && !mine(PC).length, nm(PC)); await sync(PC, MAC); }

  /* ---- a request that hangs: Stop, a closed window, a newer copy in the meantime, a newer one there */
  { const hang = () => ev(MAC, 'window.__cs=window.__cs||comp.send; comp.send=()=>new Promise(r=>{ window.__no=()=>r({ok:false,timeout:true}); })'), real = () => ev(MAC, 'comp.send=window.__cs'), open = async () => { B(MAC).send(X.id); await sleep(20); tick(MAC, '#bcC', 'PC'); }, tM = toasts(MAC);
    await rounds(1, PC, MAC); hang(); await open(); btn(MAC, 'Copy').click(); await waitFor(() => btn(MAC, 'Stop') && ev(MAC, '!!window.__no')); btn(MAC, 'Stop').click(); ev(MAC, '__no()'); await waitFor(() => btn(MAC, 'Done')); ok('Stop while a request hangs: it isn\u2019t put in the library afterwards', !B(MAC).mail().length && /Stopped\. The one that was on its way may still arrive/.test(said(MAC, 'PC')), said(MAC, 'PC')); btn(MAC, 'Done').click();
    ev(MAC, 'window.__no=null'); await open(); btn(MAC, 'Copy').click(); await waitFor(() => ev(MAC, '!!window.__no')); tM.length = 0; key(MAC, 'Escape'); await sleep(30); const shut = !$(MAC, '.blc'); ev(MAC, '__no()'); await waitFor(() => tM.some(x => /waits/.test(x))); ok('the window closed while it copies: it goes on, and says what became of it', shut && B(MAC).mail().length === 1 && tM.some(x => /PC: .* waits\. It arrives by itself when the app there answers/.test(x)), JSON.stringify([shut, tM, B(MAC).mail().length])); ev(MAC, 'blOpts(l=>l.filter(x=>!blIsMail(x)))');
    ev(MAC, 'window.__no=null'); const slow = B(MAC).copy(X.id, T(PC)); await waitFor(() => ev(MAC, '!!window.__no')); const no = ev(MAC, 'window.__no'); await away(PC); await B(MAC).copy(X.id, T(PC)); const k = B(MAC).mail()[0].k; no(); const r = await slow; ok('an older copy that fails late doesn\u2019t push out the newer one that waits', B(MAC).mail().length === 1 && B(MAC).mail()[0].k === k && !r.wait.length && /a newer copy went there already/.test(r.say), JSON.stringify([r.say, B(MAC).mail().length]));
    real(); ev(MAC, 'blOpts(l=>l.filter(x=>!blIsMail(x)))'); await sync(MAC); await back(PC); while (L(PC).length > 1) B(PC).drop(L(PC)[1].id); const V = JSON.stringify(ownPV(MAC)), g = (k2, q) => B(PC).got({ k: k2, f: 'ord', by: 'sender000', at: 1, q, i: 0, n: 1, name: 'Order', slides: true, o: [''], rep: false, s: V }, 'Mac'); await g('orderaaaaaaa', 9); const o = await g('orderbbbbbbb', 8); ok('one that is older than what is there is said to be that, not \u201cis there now\u201d', o.older === true && L(PC).length === 2, JSON.stringify([o, nm(PC)])); }

  /* ---- Replace where the storage is nearly full: only what it grows by needs room */
  { const set = PC.st.setItem; PC.st.setItem = (k, v) => { if (/blroom/.test(k) && v.length > 1500) throw new Error('QuotaExceededError'); return set(k, v); }; const g = (k2, rep) => B(PC).got({ k: k2, f: 'big', by: 'sender000', at: 1, q: Date.now(), i: 0, n: 1, name: 'Order', slides: true, o: [''], rep, s: JSON.stringify(ownPV(MAC)) }, 'Mac'); const a = await g('roomaaaaaaaa', true), b = await g('roombbbbbbbb', false); PC.st.setItem = set; ok('nearly full: Replace with as much as was there goes, a new builder doesn\u2019t', a.ok && a.rep && !b.ok && b.room, JSON.stringify([a, b])); }

  /* ---- two of the same name, one after the other from the same window, with Replace */
  { const y = B(MAC).add('main'); await sleep(10); ev(MAC, `blRec(${JSON.stringify(y.id)}).name=blName(${JSON.stringify(X.id)}); blSave()`); while (L(PC).length > 1) B(PC).drop(L(PC)[1].id); await rounds(1, PC, MAC); B(MAC).send(X.id); await sleep(20); $$(MAC, '#bcR button')[1].click(); tick(MAC, '#bcC', 'PC'); btn(MAC, 'Copy').click(); await rounds(6, PC, MAC); await waitFor(() => btn(MAC, 'Done')); $$(MAC, '#bcB input')[B(MAC).list().findIndex(x => x.id === y.id)].click(); btn(MAC, 'Copy').click(); await rounds(6, PC, MAC); await waitFor(() => btn(MAC, 'Done'));
    ok('a second builder of the same name from the same window: added, not over the first', L(PC).length === 3 && /is there now as/.test(said(MAC, 'PC')), JSON.stringify([nm(PC), said(MAC, 'PC')])); $$(MAC, '#bcR button')[0].click(); btn(MAC, 'Cancel').click(); B(MAC).drop(y.id); await sync(PC, MAC); }

  /* ---- one that has builders but doesn't know a copy that comes both ways: a late answer is no reason to send it once more */
  { const r = await late; ok('1.120 that doesn\u2019t answer: it is said, and nothing waits that would come a second time', !r.ok && !r.wait.length && /didn\u2019t answer/.test(r.say) && !B(MAC).mail().length, JSON.stringify(r));
    S.off.delete(id(OLD)); await rounds(2, OLD, MAC); const n = L(OLD).length, f = S.fetch; let once = true; S.fetch = async (u, o) => { const a = await f(u, o); if (once && /lt_dev_cmd/.test(u)) { once = false; throw new TypeError('Failed to fetch'); } return a; }; const p = B(MAC).copy('main', T(OLD)); await rounds(5, OLD, MAC); const q = await p; S.fetch = f;
    ok('...the same when the connection drops right after the request', !once && L(OLD).length === n + 1 && !q.wait.length && !B(MAC).mail().length && /connection dropped\. Look there/.test(q.say), JSON.stringify([q.say, L(OLD).length - n])); }
  { B(MAC).send('main'); await sleep(20); const o = $$(MAC, '#bcC .bc-r').length; ok('(four computers)', o === 3, o); btn(MAC, 'Cancel').click(); }

  /* ---- Undo after Replace, in a builder that wasn't opened since the start: the layers and the look they belong to */
  { B(IM).open('main'); await sleep(20); const x = ev(IM, '(()=>{ const f=presets.folders[0]; if(!f.items.some(p=>p.id==="lkB")) f.items.push({id:"lkB",name:"Sunday two",config:clone(preview)}); const x=blAdd(preview,"With a look",{look:"lkB"}); blHeld.delete(x.id); return JSON.stringify([x.id,x.look]); })()'), xi = JSON.parse(x)[0], n0 = rec(IM, 'With a look').preview.elements.length, V = ownPV(MAC); V.elements = V.elements.concat(JSON.parse(JSON.stringify(V.elements[0]).split(V.elements[0].id).join('zz9')));
    const q = await B(IM).got({ k: 'looklooklook', f: 'lk', by: 'sender000', at: 1, q: 5, i: 0, n: 1, name: 'With a look', slides: true, o: [''], rep: true, s: JSON.stringify(V) }, 'Mac'); B(IM).open(xi); await sleep(400); const a = ev(IM, 'JSON.stringify([preview.elements.length,currentLookId])'); IM.D.activeElement && IM.D.activeElement.blur(); key(IM, 'z', { ctrlKey: true }); await sleep(100); const b = ev(IM, 'JSON.stringify([preview.elements.length,currentLookId])');
    ok('Undo after Replace, in a builder not opened yet: the old layers and their look', JSON.parse(x)[1] === 'lkB' && q.rep && a === JSON.stringify([V.elements.length, null]) && b === JSON.stringify([n0, 'lkB']), JSON.stringify([x, q, a, b, n0, V.elements.length])); B(IM).open('main'); await sleep(20); }

  /* ---- another computer's tab that opens under the window: Builder 1 stays the one of this computer */
  { const mine1 = canon(names(ownPV(MAC))); ev(IM, 'preview.elements.length=1; preview.elements[0].name="Only on the iMac"; applyPreview(); renderPanels()'); await rounds(3, IM, MAC); MAC.W.ltComp.open(id(IM)); await rounds(2, MAC); await waitFor(() => MAC.W.ltComp.remote()); const own = canon(ev(MAC, 'blPv("main").elements.map(e=>e.name)'));
    ok('with the iMac\u2019s tab open, Builder 1 is still the one of this computer', !!MAC.W.ltComp.remote() && own === mine1 && !/Only on/.test(own), JSON.stringify([own, mine1])); }

  /* ---- the app starts with the library of the last time, in which a copy waits that was taken back since. Two computers and a library of
     their own: with what the steps above leave behind, this passed without its fix too */
  { const S2 = fakeSupabase(), lib = S2.makeLibrary('Own'), A = boot(S2, 'iMac', {}, '', NOW), P1 = boot(S2, 'PC', {}, '', NOW); await sleep(80); const code = A.W.cloudSetupCode(URL0, KEY, lib.code); await connect(A, code, 'iMac'); await rounds(1, A); await connect(P1, code, 'PC'); await rounds(2, P1, A); await sync(P1, A);
    const pid = id(P1); S2.off.add(pid); S2.dev(lib.id, pid).seen_at = S2.now() - 86400000; await rounds(1, A); const r = await B(A).copy('main', { dev: pid, name: 'PC' }); await sync(A); ev(P1, 'blMailBusy=true'); S2.off.delete(pid); await rounds(1, P1); await sync(P1); await waitFor(() => /blm[a-z]{6}/.test(P1.st._mem['pplt.shows.v1'] || '')); const had = mine(P1).length, seed = JSON.parse(JSON.stringify(P1.st._mem)); P1.W.close();
    ev(A, 'blOpts(l=>l.filter(x=>!blIsMail(x)))'); await sync(A); const f = S2.fetch; S2.fetch = async (u, o) => { await sleep(/lt_sync_get/.test(u) ? 700 : 20); return f(u, o); }; const P2 = boot(S2, 'PC', seed, '', NOW); await waitFor(() => P2.W.ltCloud && P2.W.ltCloud.status().state === 'ok', 15000); S2.fetch = f; await rounds(2, P2); await sleep(100);
    ok('taken back while the app there was closed: it doesn\u2019t come in from the old library at the start', r.wait.length === 1 && had === 1 && L(P2).length === 1 && !mine(P2).length, JSON.stringify([r.say, had, nm(P2), mine(P2).length]));
    await B(A).copy('main', { dev: pid, name: 'PC' }); await rounds(4, P2, A); await sync(A, P2); await rounds(2, P2); await waitFor(() => L(P2).length === 2); ok('...and the next one does', L(P2).length === 2, nm(P2)); [A, P2].forEach(pc => { try { pc.W.close(); } catch (e) {} }); }

  ok('nothing went wrong on any of them', errors.length === 0, errors.slice(0, 4).join(' | '));
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); void hM; void setDone;
  [MAC, IM, PC, OLD].forEach(pc => { try { pc.W.close(); } catch (e) {} });
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
