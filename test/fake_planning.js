// A stand-in for Planning Center Services (a helper, not a suite): the few addresses createPlanning
// in relay.js asks, answered the way Planning Center's own documentation says it does. Nothing here
// is anyone's real plan. `node test/fake_planning.js 4470` runs it for a look in a browser:
// start the relay with { planningUrl: 'http://127.0.0.1:4470/services/v2/' }.
const http = require('http');
const KEY = { id: 'demo-client-id-0001', secret: 'demo-secret-0001' };
const song = (id, title, author, ccli, lyrics, seq, copyright) => ({ id: String(id), title, author, ccli, lyrics, seq, copyright: copyright || 'Public Domain' });
const SONGS = [
  song(501, 'Joy to the World', 'Isaac Watts', 24016, 'VERSE 1\nJoy to the world, the Lord is come\nLet earth receive her King\n\nCHORUS\nAnd heaven and nature sing\n\nCOLUMN_BREAK\nVERSE 2\nJoy to the earth, the Savior reigns\nLet men their songs employ', ['Intro', 'Verse 1', 'Chorus 1', 'Verse 2', 'Chorus 1', 'Chorus 1']),
  song(502, 'Silent Night', 'Joseph Mohr', 27862, 'Verse 1\nSilent night, holy night\n\nVerse 2\n<b>Shepherds quake</b> at the sight', ['Verse 1', 'Verse 2']),
  song(503, 'Special: O Holy Night', 'Adolphe Adam', '', '', []),
];
Object.assign(SONGS[1], { key: 'Bb', chart: 'VERSE 1\nBb           Bb/D\nSilent night, holy night\n\nVERSE 2\nF         F7   Bb\nShepherds quake at the sight' });
const item = (id, item_type, title, o) => Object.assign({ id: String(id), item_type, title }, o);
const PLANS = [
  { id: '9001', type: '11', dates: 'December 24, 2026', sort: '2026-12-25T00:00:00Z', title: 'Christmas Eve', series: 'Come Let Us Adore', items: [
    item(1, 'item', 'Countdown', { pos: 'pre', length: 300 }), item(2, 'header', 'Worship'), item(3, 'song', 'Joy to the World', { song: '501' }), item(4, 'song', 'Silent Night', { song: '502', own: ['Verse 2', 'Verse 1'], key: 'G' }),
    item(5, 'header', 'Word'), item(6, 'item', 'Scripture Reading: Luke 2:10-11'), item(7, 'item', 'Reading', { description: 'John 3:16 (KJV)\nread by a family' }), item(8, 'item', 'Message'), item(9, 'song', 'Special: O Holy Night', { song: '503' }), item(10, 'media', 'Closing video') ] },
  { id: '9002', type: '11', dates: 'January 3, 2027', sort: '2027-01-03T16:00:00Z', title: '', series: '', items: [] },
  { id: '8001', type: '11', dates: 'December 20, 2026', sort: '2026-12-20T16:00:00Z', title: 'Fourth Sunday', series: '', items: [item(21, 'song', 'Silent Night', { song: '502' })], past: true },
];
const TYPES = [{ id: '11', name: 'Sunday Services', sequence: 0 }, { id: '12', name: 'Youth', sequence: 1 }, { id: '13', name: 'Old', sequence: 2, archived_at: '2020-01-01T00:00:00Z' }];
function create(o) { o = Object.assign({ log: [], page: 100, fail: null }, o);
  const arr = (s) => ({ type: 'Arrangement', id: 'a' + s.id, attributes: { name: 'Default Arrangement', lyrics: s.lyrics, chord_chart: s.chart || '', chord_chart_key: s.key || null, sequence: s.seq, bpm: 80 } });
  // Live: who is in control (o.by), which item is on (o.on: its place among those that aren't headers; one past the last is the end), since when
  const who = { me: { id: '7001', full_name: 'Dana Demo' }, ann: { id: '7002', first_name: 'Ann', last_name: 'Example' } }; Object.assign(o, { by: o.by || '', on: -1, since: 0 });
  function live(m, send) { const x = PLANS.find(y => y.id === m[2] && y.type === m[1]); if (!x) return send(404, { errors: [] }); const its = x.items.filter(i => i.item_type !== 'header'), act = m[3];
    if (act === 'toggle_control') { if (o.mayNot) return send(403, { errors: [{ title: 'Forbidden' }] }); o.by = o.by && !(o.steal && o.by !== 'me') ? '' : 'me'; } else if (act) { if (o.by !== 'me') return send(422, { errors: [{ title: 'Not in control' }] }); const n = Math.max(-1, Math.min(its.length, o.on + (act === 'go_to_next_item' ? 1 : -1))); if (n !== o.on) { o.on = n; o.since = Date.now(); } }
    const c = who[o.by], it = o.on >= 0 ? { type: 'ItemTime', id: '55' + o.on, attributes: { live_start_at: new Date(o.since).toISOString(), length: 0 }, relationships: { item: { data: its[o.on] ? { type: 'Item', id: its[o.on].id } : null }, plan_time: { data: { type: 'PlanTime', id: '2' } } } } : null, ref = (y) => y ? { data: { type: y.type, id: y.id } } : { data: null }, p = c ? { type: 'Person', id: c.id, attributes: c } : null;
    send(200, { data: { type: 'Live', id: x.id, attributes: { title: x.title || null, series_title: x.series || null, dates: x.dates, can_control: true, can_take_control: !o.mayNot }, relationships: Object.assign({ current_item_time: ref(it) }, o.bare ? null : { controller: ref(p) }), links: { controller: p ? 'http://127.0.0.1/services/v2/people/' + p.id : null } }, included: [o.bare ? null : p, it].filter(Boolean) }); }
  const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), send = (c, b, h) => { r.writeHead(c, Object.assign({ 'Content-Type': 'application/json' }, h)); r.end(JSON.stringify(b)); }, per = +(u.searchParams.get('per_page') || 25), off = +(u.searchParams.get('offset') || 0), cut = (l) => l.slice(off, off + per);
    o.log.push({ method: q.method, at: u.pathname + u.search, agent: q.headers['user-agent'], auth: q.headers.authorization }); if (o.fail) { const f = o.fail(u, o.log.length); if (f) return send(f.code, f.body || { errors: [] }, f.headers); }
    if (q.headers.authorization !== 'Basic ' + Buffer.from(KEY.id + ':' + KEY.secret).toString('base64')) return send(401, { errors: [{ title: 'Unauthorized' }] });
    const p = u.pathname.replace('/services/v2/', ''); let m = /^service_types\/(\d+)\/plans\/(\d+)\/live(?:\/(toggle_control|go_to_next_item|go_to_previous_item))?$/.exec(p);
    if (m && (q.method === 'POST') === !!m[3]) return live(m, send);
    if (q.method !== 'GET') return send(500, { errors: [{ title: 'only reads are expected' }] });
    if ((m = /^service_types\/(\d+)\/plans\/(\d+)\/plan_times$/.exec(p))) { const x = PLANS.find(y => y.id === m[2]), at = (o.starts || Date.parse(x.sort)), t = (id, kind, from, to) => ({ type: 'PlanTime', id, attributes: { time_type: kind, starts_at: new Date(from).toISOString(), ends_at: new Date(to).toISOString() } }); return send(200, { data: [t('1', 'rehearsal', at - 7200e3, at - 3600e3), t('2', 'service', at, at + (o.lasts || 3600e3))] }); }
    if (p === '') return send(200, { data: { type: 'Organization', id: '1', attributes: { name: 'Demo Church' } } });
    if (p === 'service_types') return send(200, { data: cut(TYPES).map(t => ({ type: 'ServiceType', id: t.id, attributes: t })) });
    if ((m = /^service_types\/(\d+)\/plans$/.exec(p))) { const past = u.searchParams.get('filter') === 'past'; return send(200, { data: cut(PLANS.filter(x => x.type === m[1] && !!x.past === past)).map(x => ({ type: 'Plan', id: x.id, attributes: { dates: x.dates, sort_date: x.sort, title: x.title || null, series_title: x.series || null, items_count: x.items.length } })) }); }
    if ((m = /^service_types\/(\d+)\/plans\/(\d+)(\/items)?$/.exec(p))) { const x = PLANS.find(y => y.id === m[2] && y.type === m[1]); if (!x) return send(404, { errors: [] }); if (!m[3]) return send(200, { data: { type: 'Plan', id: x.id, attributes: { dates: x.dates, sort_date: x.sort, title: x.title || null, series_title: x.series || null } } });
      const l = cut(x.items), used = [...new Set(l.map(i => i.song).filter(Boolean))].map(id => SONGS.find(s => s.id === id));
      return send(200, { data: l.map(i => ({ type: 'Item', id: i.id, attributes: { title: i.title, item_type: i.item_type, sequence: x.items.indexOf(i) + 1, length: i.length || 0, service_position: i.pos || 'during', key_name: i.key || null, description: i.description || null, custom_arrangement_sequence: i.own || [] }, relationships: { song: { data: i.song ? { type: 'Song', id: i.song } : null }, arrangement: { data: i.song ? { type: 'Arrangement', id: 'a' + i.song } : null } } })),
        included: used.map(s => ({ type: 'Song', id: s.id, attributes: { title: s.title, author: s.author, ccli_number: s.ccli || null, copyright: s.copyright } })).concat(used.map(arr)), meta: { total_count: x.items.length } }); }
    send(404, { errors: [] }); });
  srv.state = o; return srv; }
module.exports = { create, KEY, PLANS, SONGS, TYPES };
if (require.main === module) create().listen(+process.argv[2] || 4470, '127.0.0.1', () => console.log('stand-in Planning Center on 127.0.0.1:' + (process.argv[2] || 4470) + ', id ' + KEY.id + ', secret ' + KEY.secret));
