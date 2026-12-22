// A stand-in for wins.js (a helper, not a suite): the windows that are open on a computer that
// doesn't exist, and "pages" that look at them and send a picture whenever one changes, over real
// HTTP, as the hidden window does. Nothing of this computer is ever looked at.
const http = require('http');
const JPG = (t) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from(t), Buffer.from([0xff, 0xd9])]);
function create() {
  const st = { wins: [], platform: 'win32', access: 'granted', opened: [], closed: [], live: new Map(), lists: 0, asked: 0, fail: false, dumb: false, trims: [], looks: 0 };
  const win = (n, name, app) => { const w = { id: 'window:' + n + ':0', name, app: app || 'a'.repeat(16), n: 0, min: false }; st.wins.push(w); return w; };
  const send = (g, more, body) => new Promise((res) => { const r = http.request({ host: '127.0.0.1', port: g.port, path: '/grab/' + g.id + '?k=' + g.k + (more || ''), method: 'POST', headers: { 'Content-Type': body ? 'image/jpeg' : 'text/plain', 'Content-Length': body ? body.length : 0 } }, (x) => { const c = []; x.on('data', (d) => c.push(d)); x.on('end', () => { let j = {}; try { j = JSON.parse(Buffer.concat(c)); } catch (e) {} if (!j.ok) st.live.delete(g.id); else { if (String(j.trim) !== String(g.trim)) { g.trim = j.trim; st.trims.push(j.trim.join()); if (g.last) send(g, '', JPG(g.last + ' trim ' + j.trim.join())); } } res(j); }); }); r.on('error', () => res({})); r.end(body || undefined); });
  // the window shows something else now
  const draw = (w, t) => Promise.all([...st.live.values()].filter((g) => g.src === w.id && !w.min).map((g) => { g.last = t; return send(g, '', JPG(t)); }));
  const desk = { platform: st.platform, access: () => { st.asked++; return st.access; }, settings: () => { st.settings = (st.settings || 0) + 1; }, count: () => st.live.size,
    list: async (o) => { st.lists++; if (o && o.thumbs) st.looks++; if (st.fail) throw new Error('no'); return st.wins.filter((w) => !w.min).map((w) => ({ id: w.id, name: w.name, app: o && o.ids ? '' : w.app, thumb: o && o.thumbs ? 'data:image/jpeg;base64,/9j/' : '', icon: o && o.thumbs ? 'data:image/png;base64,iVBO' : '' })); },
    open: (id, url) => { const u = new URL(url), g = { id, k: u.searchParams.get('k'), src: u.searchParams.get('src'), port: +u.port, trim: '0,0,0,0', last: '' }; st.opened.push(g.src); st.live.set(id, g); const w = st.wins.find((x) => x.id === g.src); if (w && !w.min && !st.dumb) { g.last = w.name + ' 0'; send(g, '', JPG(g.last)); } g.beat = setInterval(() => { if (st.live.get(id) !== g) return clearInterval(g.beat); if (!st.dumb) send(g, '&beat=1'); }, 100); g.beat.unref(); return true; },
    close: (id) => { st.closed.push(id); st.live.delete(id); }, closeAll: () => { st.live.clear(); } };
  return { st, desk, win, draw, send, JPG, shut: (w) => { st.wins.splice(st.wins.indexOf(w), 1); st.live.forEach((g) => { if (g.src === w.id) send(g, '&end=1'); }); } };
}
module.exports = { create };
