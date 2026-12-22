/* Packs free Bible texts into the files Shows reads: one gzipped JSON file per Bible, and
   looks/bibles/index.json, which says what there is, its licence, its size and its hash.

     node tools/build-bibles.js <folder of translation-*.js> <out folder>

   The texts come from ScriptureHub (its own sources are in each file: eBible.org, CrossWire,
   STEP Bible). KJV and Reina-Valera 1909 ship inside the app, in looks/bibles/. The rest are
   files of the GitHub release "bibles-1", which the app downloads when asked and checks
   against the hash in index.json. Only texts that may be copied freely are packed.

   Marks that would look wrong on a screen are taken out here: paragraph signs, footnote stars,
   and the brackets round words the translators supplied (the words stay). */
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const [, , IN, OUT] = process.argv;
if (!IN || !OUT) { console.log('node tools/build-bibles.js <in> <out>'); process.exit(1); }
const SKIP = new Set(['t4t']);                    // a translators' aid full of notes, not for reading out
// the tag shown after a reference: capitals, six at most, then digits
const TAG = { brenton: 'LXX', synodal: 'SYNOD', webster: 'WBS', tyndale: 'TNT', webbrit: 'WEBB', 'irvhin': 'IRV', jpnfree: 'JFB', tglulb: 'TGL', ukrkulish: 'UKR', blivre: 'BLIVRE' };
const LANG = { en: 'English', es: 'Spanish', pt: 'Portuguese', fr: 'French', de: 'German', it: 'Italian', ru: 'Russian', uk: 'Ukrainian', ko: 'Korean', ja: 'Japanese', 'zh-Hans': 'Chinese (simplified)', 'zh-Hant': 'Chinese (traditional)', vi: 'Vietnamese', tl: 'Tagalog', hi: 'Hindi', ar: 'Arabic', fa: 'Persian', sw: 'Swahili', he: 'Hebrew', grc: 'Greek' };
const clean = (t) => String(t == null ? '' : t).replace(/[\u00b6*\u2020\u2021|\\=]/g, ' ').replace(/[\[\]{}<>]/g, '').replace(/\s+/g, ' ').replace(/ ([,.;:!?])/g, '$1').trim();
let T = null; const win = { SHRegisterTranslation: (x) => { T = x; } }, index = [];
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(IN).filter(f => /^translation-.*\.js$/.test(f)).sort()) {
  T = null; new Function('window', fs.readFileSync(path.join(IN, f), 'utf8'))(win);
  if (!T || SKIP.has(T.id)) continue;
  const books = {}; let verses = 0, left = 0;
  for (const [b, chs] of Object.entries(T.books)) {
    const n = Object.keys(chs).length; books[b] = [];
    for (let c = 1; c <= n; c++) { if (!Array.isArray(chs[c])) throw new Error(T.id + ' ' + b + ' ' + c);
      books[b].push(chs[c].map(t => { const s = clean(t); verses++; if (!s) left++; return s; })); }
  }
  const tag = TAG[T.id] || String(T.short).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[A-Z]{2,6}\d{0,4}$/.test(tag)) throw new Error('tag ' + T.id + ' ' + tag);
  const lang = LANG[T.language]; if (!lang) throw new Error('language ' + T.language);
  const o = { format: 1, id: T.id, short: tag, name: T.name, lang: T.language, language: lang, license: T.license || '', attribution: T.attribution || '', source: T.source || '', books };
  const buf = zlib.gzipSync(Buffer.from(JSON.stringify(o)), { level: 9 });
  fs.writeFileSync(path.join(OUT, T.id + '.json.gz'), buf);
  index.push({ id: o.id, short: tag, name: o.name, lang: o.lang, language: lang, books: Object.keys(books).length, verses, left, license: o.license, attribution: o.attribution, source: o.source, size: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex') });
}
const rank = (x) => ({ kjv: 0, web: 1, bsb: 2, asv: 3, rv1909: 4 }[x.id] ?? 9);
index.sort((a, b) => rank(a) - rank(b) || (a.lang !== 'en') - (b.lang !== 'en') || a.language.localeCompare(b.language) || a.name.localeCompare(b.name));
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ format: 1, bibles: index }, null, 1) + '\n');
console.log(index.length + ' Bibles, ' + (index.reduce((n, x) => n + x.size, 0) / 1e6).toFixed(1) + ' MB');
