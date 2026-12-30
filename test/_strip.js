// Shared by the suites: the strip under Builder's Preview, used the way a person does it.
//
//   const st = strip(D)
//   st.open('frames')        one of its tabs (tpl, looks, frames, media); gives the strip
//   st.pack('christmas')     in Frames: that pack, its first kind ("christmas|Refined": that kind)
//   st.sets('christmas')     the kinds it has, as the list names them
//   st.tiles()               the pictures shown now; st.name(tile), st.tile('Mat')
//   st.count()               the looks behind them: a design once, its colors as dots
//   st.more(/New folder/)    a line of the three-dot menu
//   st.menu(tile, /Delete/)  a line of a picture's right-click menu
//   st.scenes('christmas')   the window "OBS scenes" of that pack; st.shut() closes it
module.exports = (D) => {
  const W = D.defaultView, $ = (id) => D.getElementById(id), all = (q, r) => [...(r || D).querySelectorAll(q)], fire = (n, t, o) => n.dispatchEvent(new W.MouseEvent(t, Object.assign({ bubbles: true, cancelable: true }, o || {})));
  const click = (n, what) => { if (!n) throw new Error('nothing to click: ' + (what || '')); fire(n, 'click'); }, ID = { tpl: 'lkTpl', looks: 'lkLooks', frames: 'lkFr', media: 'lkMed' };
  const words = (n) => ((n.querySelector('.ctx-l') || n).textContent || '').trim(), line = (re) => { const l = all('.ctx-menu .ctx-it'), b = l.find(x => re.test(words(x))); if (!b) throw new Error('no line ' + re + ' in ' + l.map(words).join(' | ')); click(b); };
  const o = {
    open(k) { const b = $(ID[k]); if (!b) throw new Error('no tab ' + k); if (b.getAttribute('aria-selected') !== 'true' || $('lkShelf').classList.contains('shut')) click(b); return $('lkShelf'); },
    rows() { o.open('frames'); return $('lkPack') ? [...$('lkPack').options] : []; },
    sets: (id) => o.rows().filter(x => x.value.indexOf(id + '|') === 0).map(x => x.value),
    pack(v) { const x = o.rows().find(x => x.value === v || x.value.indexOf(v + '|') === 0), s = $('lkPack'); if (!x) return null; if (s.value !== x.value) { s.value = x.value; s.dispatchEvent(new W.Event('change', { bubbles: true })); } return $('lkShelf'); },
    tiles: () => all('#lkShelf .lg > button'), name: (b) => ((b.querySelector('.nm,.pn') || b).textContent || '').trim(), tile: (n) => o.tiles().find(b => o.name(b) === n),
    count: () => o.tiles().reduce((a, b) => a + Math.max(1, all('.cdots>:not([data-wheel])', b).length), 0),
    more(re) { click(all('#lkShelf .la .sh-ib').pop(), 'the three dots'); line(re); },
    menu(b, re) { fire(b, 'contextmenu', { clientX: 5, clientY: 5, button: 2 }); line(re); },
    win: () => (all('.pk-scene').pop() || { closest: () => null }).closest('.lt-ask'),
    shut() { const w = o.win(); if (w) click(all('button', w).find(b => b.textContent === 'Done'), 'Done'); },
    scenes(id) { const w = o.win(); if (w && w.dataset.pack === id) return w; o.shut(); if (!o.pack(id)) return null; o.more(/^OBS scenes/); const n = o.win(); if (n) n.dataset.pack = id; return n; },
  };
  return o;
};
