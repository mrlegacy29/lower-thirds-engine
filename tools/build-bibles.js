/* Packs free Bible texts into the files Shows reads: one gzipped JSON file per Bible, and
   looks/bibles/index.json, which says what there is, its licence, its size and its hash.

     node tools/build-bibles.js <folder of translation-*.js> <out folder>

   The texts come from ScriptureHub (its own sources are in each file: eBible.org, CrossWire,
   STEP Bible). KJV and Reina-Valera 1909 ship inside the app, in looks/bibles/. The rest are
   files of the GitHub release "bibles-2", which the app downloads when asked and checks
   against the hash in index.json. Only texts that may be copied freely are packed.

   Marks that would look wrong on a screen are taken out here: paragraph signs, footnote stars,
   the brackets round words the translators supplied (the words stay), and what a source left in
   its verses that isn't the verse (STRAY). A file of a release is never changed once it is out:
   corrected texts go in a new release (bibles-3...), whose name is also in relay.js. */
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const [, , IN, OUT] = process.argv;
if (!IN || !OUT) { console.log('node tools/build-bibles.js <in> <out>'); process.exit(1); }
const SKIP = new Set(['t4t']);                    // a translators' aid full of notes, not for reading out
// the tag shown after a reference: capitals, six at most, then digits
const TAG = { brenton: 'LXX', synodal: 'SYNOD', webster: 'WBS', tyndale: 'TNT', webbrit: 'WEBB', 'irvhin': 'IRV', jpnfree: 'JFB', tglulb: 'TGL', ukrkulish: 'UKR', blivre: 'BLIVRE' };
const LANG = { en: 'English', es: 'Spanish', pt: 'Portuguese', fr: 'French', de: 'German', it: 'Italian', ru: 'Russian', uk: 'Ukrainian', ko: 'Korean', ja: 'Japanese', 'zh-Hans': 'Chinese (simplified)', 'zh-Hant': 'Chinese (traditional)', vi: 'Vietnamese', tl: 'Tagalog', hi: 'Hindi', ar: 'Arabic', fa: 'Persian', sw: 'Swahili', he: 'Hebrew', grc: 'Greek' };
// what a source left in its verses that isn't the verse: other numberings, cross-references, headings, notes to the typesetter
const STRAY = {
  irvhin: [[/\s*\([^()]*\d+:\s?\d+[^()]*\)/g, '']],
  luther1912: [[/(^|\s)\d+:\d+\s+/g, '$1'], [/^1b\s+/, ''], [' 518heeft', '']],
  vie1934: [[/(^|\s)\d+\s?[-:]\s?\d+\s+(?=\p{Lu})/gu, '$1']],
  riveduta: [[/\s*\p{Lu}\p{L}+ Capitolo \d+$/u, '']],
  kor1910: [[/^missing verse$/, ''], [/^\uc0ac37:26$/, ''], [/\s*\((?:I+ )?[A-Z][A-Za-z ]* \d+(?::\d+)?\)/g, ''], [/\s*\(\s*\d+\s*[\uc7a5\uc808][^()]*(?:\([^()]*\))?[^()]*\)?/g, ''], [/`/g, '\u2018'], [/'/g, '\u2019']],      // "(the same as verse 18)"
  nav: [[/^\u200f?-\d+\s*/, '']],
  vbl: [[/(\d):(?=000\b)/g, '$1.']],
  ncl: [[/\s*\((?:47 Vulgate| )\)/, ''], [/ (?:\d\. Chap|Occasion du discours \(|PAROLES DES SAGES).*$/, '']],
  ostervald: [[/\u2018br wp "br1"\u2019/, '']],
  synodal: [[/ \u0441\u0442\u0438\u044524 \u0433\u043b 32$/, '']],
  dra: [[/ \d Kings \d+$/, '']],
  tglulb: [[/^18 (?=Narinig)/, ''], [/(\d), (?=\d{3}\b)/g, '$1,']],
  neno: [[/\/\//g, ' ']],
  rv1885: [['go1d', 'gold']] };
const clean = (t, id) => { let s = String(t == null ? '' : t).replace(/[\u00b6*\u2020\u2021|\\=]/g, ' ').replace(/[\[\]{}<>\u207a\u00ac\u00a7\u2e00-\u2e0d\ue000-\uf8ff]/g, '')
    .replace(/\s*\([HG]?\d+[-:]\d+\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  (STRAY[id] || []).forEach(([a, b]) => { s = s.replace(a, b); });
  s = s.replace(/\s+/g, ' ').replace(/ ([,.;:!?])/g, '$1').trim();
  if (/\d+:\s?\d|\(\s*\)|\(\s*[HG]?\d+-\d/.test(s)) throw new Error('left in ' + id + ': ' + s);
  return /\p{L}/u.test(s) ? s : ''; };                    // "...", "-": this Bible leaves the verse out
/* Where a Bible's verses stop being the KJV's verses of the same number: {"JON2": 1} from verse 1 of
   Jonah 2 on. Reina-Valera's Jonah 2:1 is the KJV's 1:17; a French psalm counts its title as a verse;
   the Greek numbering is a psalm behind. Two translations are only put on one slide where neither has
   such a mark (bibPair in lt.html). Found by how long the verses are: the cheapest way to walk both
   chapters together, a verse to a verse, two to one, or one left over. Better one too many than a
   wrong verse beside the right one. */
function lineUp(K, B) {
  const off = {}, len = (t) => t.length, books = Object.keys(K).filter(k => B[k]), pairs = []; let sa = 0, sb = 0;
  books.forEach(k => K[k].forEach((ch, c) => { const y = B[k][c]; if (y && y.length === ch.length) ch.forEach((t, v) => { if (t && y[v]) { sa += len(t); sb += len(y[v]); pairs.push([len(t), len(y[v])]); } }); }));
  const r = sb / sa, dev = pairs.map(([a, b]) => (b - r * a) ** 2 / (r * r * a)).sort((x, y) => x - y), s2 = dev[dev.length >> 1] / .455;
  const cost = (a, b) => !a || !b ? 3 : Math.min(9, (b - r * a) ** 2 / (2 * s2 * r * r * a));
  const blank = (k, c) => { const y = (B[k] || [])[c] || [], x = (K[k] || [])[c] || []; let n = 0; while (n < y.length && !y[y.length - 1 - n] && x[y.length - 1 - n]) n++; return n; };      // verses at the end it hasn't got: they are often in the chapter after
  books.forEach(k => { for (let c = 0; c < Math.max(K[k].length, B[k].length); c++) {
    const X = (K[k][c] || []).map(len), Y = (B[k][c] || []).map(len), n = X.length, m = Y.length, id = k + (c + 1); if (!n || !m) { if (m) off[id] = 1; continue; }
    const D = Array.from({ length: n + 1 }, () => Array(m + 1).fill(Infinity)), F = D.map(l => l.slice()); D[0][0] = 0;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const go = (di, dj, w) => { if (i < di || j < dj) return; const x = D[i - di][j - dj] + w(); if (x < D[i][j]) { D[i][j] = x; F[i][j] = [di, dj]; } };
      go(1, 1, () => cost(X[i - 1], Y[j - 1])); go(1, 2, () => 5 + cost(X[i - 1], Y[j - 1] + Y[j - 2])); go(2, 1, () => 5 + cost(X[i - 1] + X[i - 2], Y[j - 1])); go(1, 0, () => 8); go(0, 1, () => 8); }
    let same = n === m ? 0 : Infinity; if (n === m) X.forEach((x, i) => { same += cost(x, Y[i]); });
    const mine = blank(k, c), before = c ? blank(k, c - 1) : 0; let slid = false;
    [-mine, before].forEach(d => { if (!d || n !== m) return; let a = 0, b = 0; for (let i = 0; i < n; i++) if (Y[i + d] && X[i] && Y[i]) { a += cost(X[i], Y[i + d]); b += cost(X[i], Y[i]); } if (a < b) slid = true; });
    if (slid) { off[id] = 1; continue; }
    if (n === m && same - D[n][m] < 10) { if (mine) { const l = n - mine; off[id] = l < 1 || cost(X[l - 1], Y[l - 1]) < 2 ? l + 1 : l; } continue; }      // the last one it has may hold the missing ones as well
    let i = n, j = m, at = Math.min(n, m); while (i || j) { const [di, dj] = F[i][j]; i -= di; j -= dj; if (di !== 1 || dj !== 1) at = Math.min(at, i, j); }
    off[id] = at < 5 ? 1 : at - 1; } });
  return off; }
let T = null; const win = { SHRegisterTranslation: (x) => { T = x; } }, index = [];
fs.mkdirSync(OUT, { recursive: true });
let KJV = null; const files = fs.readdirSync(IN).filter(f => /^translation-.*\.js$/.test(f)).sort((a, b) => /-kjv\.js$/.test(b) - /-kjv\.js$/.test(a) || (a < b ? -1 : 1));      // the KJV first: the others are laid beside it
for (const f of files) {
  T = null; new Function('window', fs.readFileSync(path.join(IN, f), 'utf8'))(win);
  if (!T || SKIP.has(T.id)) continue;
  const books = {}; let verses = 0, left = 0;
  for (const [b, chs] of Object.entries(T.books)) {
    const n = Object.keys(chs).length; books[b] = [];
    for (let c = 1; c <= n; c++) { if (!Array.isArray(chs[c])) throw new Error(T.id + ' ' + b + ' ' + c);
      books[b].push(chs[c].map(t => { const s = clean(t, T.id); verses++; if (!s) left++; return s; })); }
  }
  const tag = TAG[T.id] || String(T.short).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[A-Z]{2,6}\d{0,4}$/.test(tag)) throw new Error('tag ' + T.id + ' ' + tag);
  const lang = LANG[T.language]; if (!lang) throw new Error('language ' + T.language);
  const o = { format: 1, id: T.id, short: tag, name: T.name, lang: T.language, language: lang, license: T.license || '', attribution: T.attribution || '', source: T.source || '', books };
  if (T.id === 'kjv') KJV = books; else if (!KJV) throw new Error('the KJV has to be there'); else { const off = lineUp(KJV, books); if (Object.keys(off).length) o.off = off; }
  const buf = zlib.gzipSync(Buffer.from(JSON.stringify(o)), { level: 9 });
  fs.writeFileSync(path.join(OUT, T.id + '.json.gz'), buf);
  index.push({ id: o.id, short: tag, name: o.name, lang: o.lang, language: lang, books: Object.keys(books).length, verses, left, license: o.license, attribution: o.attribution, source: o.source, size: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex') });
}
const rank = (x) => ({ kjv: 0, web: 1, bsb: 2, asv: 3, rv1909: 4 }[x.id] ?? 9);
index.sort((a, b) => rank(a) - rank(b) || (a.lang !== 'en') - (b.lang !== 'en') || a.language.localeCompare(b.language) || a.name.localeCompare(b.name));
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ format: 1, bibles: index }, null, 1) + '\n');
console.log(index.length + ' Bibles, ' + (index.reduce((n, x) => n + x.size, 0) / 1e6).toFixed(1) + ' MB');
