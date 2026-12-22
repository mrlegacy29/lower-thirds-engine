// A stand-in for the two services Bibles are read from over the internet (a helper, not a suite):
// the ESV's own site and API.Bible, answered the way their documentation says they do. Every word
// here is made up; none of it is from a real translation. `node test/fake_bibles.js 4480` runs it
// for a look in a browser: start the relay with { esvUrl: 'http://127.0.0.1:4480/esv/',
// apiBibleUrl: 'http://127.0.0.1:4480/api/', fumsUrl: 'http://127.0.0.1:4480/fums' }.
// For a test: fail(url) a status, slow and wait(url) milliseconds, hang(url) no answer at all,
// map(url, answer) another answer.
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const KEYS = { esv: 'demo-esv-key-0001', api: 'demo-api-key-0001' };
const KJV = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, '..', 'looks', 'bibles', 'kjv.json.gz')))).books, CODES = Object.keys(KJV);
const NAMES = 'Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|1 Samuel|2 Samuel|1 Kings|2 Kings|1 Chronicles|2 Chronicles|Ezra|Nehemiah|Esther|Job|Psalm|Proverbs|Ecclesiastes|Song of Solomon|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Matthew|Mark|Luke|John|Acts|Romans|1 Corinthians|2 Corinthians|Galatians|Ephesians|Philippians|Colossians|1 Thessalonians|2 Thessalonians|1 Timothy|2 Timothy|Titus|Philemon|Hebrews|James|1 Peter|2 Peter|1 John|2 John|3 John|Jude|Revelation'.split('|');
const ORDER = 'GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split(' ');
const BIBLES = [      // the names and numbers are how API.Bible lists them; the words are not theirs
  { id: '78a9f6124f344018-01', abbreviation: 'NIV', abbreviationLocal: 'NIV', name: 'New International Version', language: { id: 'eng' } },
  { id: 'a761ca71e0b3ddcf-01', abbreviation: 'NASB', abbreviationLocal: 'NASB', name: 'New American Standard Bible', language: { id: 'eng' } },
  { id: 'de4e12af7f28f599-01', abbreviation: 'engKJV', abbreviationLocal: 'KJV', name: 'King James (Authorised) Version', language: { id: 'eng' } },
  { id: '65eec8e0b60e656b-01', abbreviation: 'engFBV', abbreviationLocal: 'FBV', name: 'Free Bible Version', language: { id: 'eng' } },
  { id: 'c89622d31b60c444-02', abbreviation: 'engOJB', abbreviationLocal: '', name: 'The Orthodox Jewish Bible', language: { id: 'eng' } },
  { id: 'aaaa1111bbbb2222-01', abbreviation: 'NVI', abbreviationLocal: 'NVI', name: 'Nueva Versi\u00f3n Internacional', language: { id: 'spa' } },
];
const words = (tag, b, c, v) => `Stand-in ${tag} words for ${NAMES[ORDER.indexOf(b)]} ${c}, verse ${v}.`;
const count = (b, c) => (b === '3JN' ? 15 : KJV[b][c - 1].length);      // as the ESV has it: one more than the KJV
function esvText(b, c) { const n = count(b, c); let t = '';
  if (b === 'PSA') t += 'A made-up title for this psalm.\n\n';
  for (let v = 1; v <= n; v++) {
    if (b === 'PSA' && c === 119 && v % 8 === 1) t += ['Aleph', 'Beth', 'Gimel', 'Daleth', 'He', 'Waw', 'Zayin', 'Heth', 'Teth', 'Yodh', 'Kaph', 'Lamedh', 'Mem', 'Nun', 'Samekh', 'Ayin', 'Pe', 'Tsadhe', 'Qoph', 'Resh', 'Sin and Shin', 'Taw'][(v - 1) / 8] + '\n\n';
    if (b === 'SNG' && v % 4 === 2) t += '\n\nShe\n\n'; if (b === 'MRK' && c === 16 && v === 9) t += '\n\n[Some made-up note: the earliest manuscripts end here.]\n\n';
    const w = words('ESV', b, c, v); t += `[${v}] ${b === 'MRK' && c === 16 && v === 9 ? '[[' : ''}` + (b === 'PSA' ? w.replace(' words ', '\n    words ') + '\n' : w + (v % 5 === 0 ? '\n\n' : ' ')) + (b === 'MRK' && c === 16 && v === n ? ']]' : ''); }
  return t + '\n\n'; }
function apiChapter(bible, b, c) { const tag = bible.abbreviationLocal || 'OJB', n = KJV[b][c - 1].length, items = [], id = (v) => ({ verseId: `${b}.${c}.${v}`, verseOrgIds: [`${b}.${c}.${v}`] }), text = (t, v) => ({ text: t, type: 'text', attrs: id(v) });
  const para = (style, l) => ({ name: 'para', type: 'tag', attrs: { style }, items: l }), num = (v) => ({ name: 'verse', type: 'tag', attrs: { number: String(v), style: 'v', sid: `${b} ${c}:${v}` }, items: [{ text: String(v), type: 'text' }] });
  items.push(para('s1', [{ text: 'A made-up heading', type: 'text' }])); if (b === 'PSA') items.push(para('d', [{ text: 'A made-up title.', type: 'text' }]));
  for (let v = 1; v <= n; v++) { const w = words(tag, b, c, v);
    if (v === 2) { items.push(para('q1', [num(v), text(w.slice(0, 9), v)]), para('q2', [text(w.slice(9), v)])); continue; }
    if (v === 3) { items.push(para('p', [num(v), { name: 'char', type: 'tag', attrs: { style: 'wj' }, items: [text(w + ' The ', v), { name: 'char', type: 'tag', attrs: { style: 'nd' }, items: [text('Lord', v)] }, text(' said it.', v)] }, { name: 'note', type: 'tag', attrs: { style: 'f' }, items: [text('a footnote', v)] }])); continue; }
    items.push(para('p', [num(v), text(w, v)])); }
  return { data: { id: `${b}.${c}`, bibleId: bible.id, number: String(c), bookId: b, reference: `${NAMES[ORDER.indexOf(b)]} ${c}`, content: items, copyright: `${bible.name}, a made-up copyright line. All rights reserved.` }, meta: { fums: '<script></script>', fumsToken: `token-${bible.abbreviation}-${b}.${c}` } }; }
function create(o) { o = Object.assign({ log: [], told: [], fail: null, slow: 0 }, o);
  const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), p = u.pathname, send = (c, b, h) => { if (o.hang && o.hang(u)) return; setTimeout(() => { r.writeHead(c, Object.assign({ 'Content-Type': 'application/json' }, h)); r.end(JSON.stringify((c === 200 && o.map && o.map(u, b)) || b)); }, (o.wait && o.wait(u)) || o.slow); };
    if (p === '/fums') { o.told.push(Object.fromEntries(u.searchParams)); return send(200, {}); }
    o.log.push({ method: q.method, at: p + u.search, agent: q.headers['user-agent'], auth: q.headers.authorization || '', key: q.headers['api-key'] || '' }); if (o.fail) { const f = o.fail(u); if (f) return send(f, {}); }
    if (q.method !== 'GET') return send(500, { error: 'only reads are expected' });
    if (p.indexOf('/esv/') === 0) { if (q.headers.authorization !== 'Token ' + KEYS.esv) return send(401, { detail: 'Invalid token.' }); const s = u.searchParams.get('q') || '';
      if (p === '/esv/text/') { const m = /^((?:[1-3] )?[A-Za-z ]+?)(?: (\d+)(?::(\d+))?)?$/.exec(s), b = m && ORDER[NAMES.indexOf(m[1])]; if (!b) return send(200, { query: s, canonical: '', parsed: [], passages: [] }); const c = +m[2] || 1, one = ['OBA', 'PHM', '2JN', '3JN', 'JUD'].includes(b) && m[2] && !m[3];
        const base = (ORDER.indexOf(b) + 1) * 1e6 + c * 1e3; return send(200, one ? { query: s, canonical: m[1] + ' ' + c, parsed: [[base + c, base + c]], passages: ['[1] just one verse'] } : { query: s, canonical: `${m[1]} ${c}`, parsed: [[base + 1, base + count(b, c)]], passages: [esvText(b, c)] }); }
      if (p === '/esv/search/') { const all = []; ORDER.forEach((b) => KJV[b].forEach((ch, c) => { if (c < 2) all.push({ reference: `${NAMES[ORDER.indexOf(b)]} ${c + 1}:1`, content: words('ESV', b, c + 1, 1) }); })); const hit = all.filter(x => s.toLowerCase().split(/\s+/).every(w => x.content.toLowerCase().includes(w))), size = +u.searchParams.get('page-size') || 20, page = +u.searchParams.get('page') || 1;
        return send(200, { page, total_results: hit.length, total_pages: Math.max(1, Math.ceil(hit.length / size)), results: hit.slice((page - 1) * size, page * size) }); }
      return send(404, {}); }
    if (p.indexOf('/api/') === 0) { if (q.headers['api-key'] !== KEYS.api) return send(401, { statusCode: 401, error: 'Unauthorized' }); let m;
      if (p === '/api/bibles') return send(200, { data: BIBLES.filter(b => b.language.id === u.searchParams.get('language')) });
      if ((m = /^\/api\/bibles\/([^/]+)\/(chapters\/([1-3A-Z][A-Z]{2})\.(\d+)|search)$/.exec(p))) { const bible = BIBLES.find(b => b.id === m[1]); if (!bible) return send(403, {}); if (bible.abbreviation === 'NASB' && o.shut) return send(403, {});
        if (m[3]) return KJV[m[3]] && KJV[m[3]][m[4] - 1] ? send(200, apiChapter(bible, m[3], +m[4])) : send(404, {});
        const s = (u.searchParams.get('query') || '').toLowerCase().split(/\s+/), range = u.searchParams.get('range') || '', of = (b) => !range || (range === 'GEN-MAL' ? ORDER.indexOf(b) < 39 : range === 'MAT-REV' ? ORDER.indexOf(b) >= 39 : range === b), hit = []; ORDER.filter(of).forEach((b) => [1, 2].forEach((v) => { const w = words(bible.abbreviationLocal || 'OJB', b, 1, v); if (s.every(x => w.toLowerCase().includes(x))) hit.push({ id: `${b}.1.${v}`, text: w, reference: `${NAMES[ORDER.indexOf(b)]} 1:${v}` }); }));
        return send(200, { data: { query: '', limit: 100, offset: 0, total: hit.length, verseCount: hit.length, verses: hit.slice(0, +u.searchParams.get('limit') || 10) }, meta: { fumsToken: 'token-search' } }); }
      return send(404, {}); }
    send(404, {}); });
  srv.state = o; return srv; }
module.exports = { create, KEYS, BIBLES, words, esvText, count };
if (require.main === module) create().listen(+process.argv[2] || 4480, '127.0.0.1', () => console.log('stand-in Bible services on 127.0.0.1:' + (process.argv[2] || 4480) + ', keys ' + KEYS.esv + ' and ' + KEYS.api));
