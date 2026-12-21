#!/usr/bin/env node
/* Makes an entry for lt.html's CLOUD_CODES: a SHORT sync code (a word or two the operator can
   type) that unlocks a library's full setup code ("lt-sync:...").

   The setup code is encrypted with AES-GCM under a key made from the short code by
   PBKDF2-SHA256 (600,000 rounds, a random salt). Typing the short code in Cloud sync unlocks it
   on that PC; nothing about the short code is sent anywhere. Case and extra spaces don't
   matter ("Front Desk" = "front desk").

   The short code is the only thing protecting the setup code in the entry, and lt.html is
   public: pick one that can't be guessed (three or four unrelated words) - a common word can
   be found by anyone who tries it. NEVER write the short code or the setup code in the repo;
   commit only the entry this prints.

     LT_WORD='<short code>' LT_SETUP='lt-sync:...' node tools/cloud-code.js

   prints the entry. Paste it into CLOUD_CODES in lt.html (the list can hold several; the first
   that unlocks wins), then run npm test. A new short code means a new entry and a release.

   The same functions are used by test/cloud_sync_test.js, so what this makes is exactly what
   the app unlocks.

   PERSON CODES (lt.html's CLOUD_PEOPLE). The codes the owner gives people in Cloud sync ->
   People end in 8 characters that are the same for everyone; they unlock the database's address
   and public key (not the library's code), which lt.html carries encrypted with them. Those 8
   are made from the library's code, so make the entry from the library's setup code:

     LT_SETUP='lt-sync:...' node tools/cloud-code.js --people

   prints the entry for CLOUD_PEOPLE. It changes only when the library's code is replaced
   (lt_library_key), which also removes every person code. */
const { webcrypto } = require('crypto');
const subtle = webcrypto.subtle;
const ROUNDS = 600000;

// the same as lt.html's cloudWord()
function word(s) { return String(s || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase(); }
const b64 = (u8) => Buffer.from(u8).toString('base64');

async function keyFor(w, salt, rounds, use) {
  const base = await subtle.importKey('raw', new TextEncoder().encode(word(w)), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, base,
    { name: 'AES-GCM', length: 256 }, false, [use]);
}

async function seal(w, setup, opt) {
  opt = opt || {};
  if (!word(w)) throw new Error('no short code');
  if (!/^lt-sync:[A-Za-z0-9+/=]+$/.test(String(setup || '').replace(/\s+/g, ''))) throw new Error('that is not a setup code (lt-sync:...)');
  const rounds = opt.rounds || ROUNDS;
  const salt = webcrypto.getRandomValues(new Uint8Array(16)), iv = webcrypto.getRandomValues(new Uint8Array(12));
  const key = await keyFor(w, salt, rounds, 'encrypt');
  const d = await subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(String(setup).replace(/\s+/g, '')));
  return { n: rounds, s: b64(salt), i: b64(iv), d: b64(new Uint8Array(d)) };
}

async function open(w, entry) {
  try {
    const key = await keyFor(w, Buffer.from(entry.s, 'base64'), entry.n, 'decrypt');
    const pt = await subtle.decrypt({ name: 'AES-GCM', iv: Buffer.from(entry.i, 'base64') }, key, Buffer.from(entry.d, 'base64'));
    return new TextDecoder().decode(pt);
  } catch (e) { return null; }
}

// the same as lt.html's cloudSha / cloudCrock / cloudPeopleKey
const sha = (s) => require('crypto').createHash('sha256').update(String(s), 'utf8').digest('hex');
const CROCK = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
function crock(hex, n) {
  let bits = ''; for (let i = 0; i < Math.ceil(n * 5 / 4); i++) bits += parseInt(hex[i], 16).toString(2).padStart(4, '0');
  let out = ''; for (let i = 0; i < n; i++) out += CROCK[parseInt(bits.slice(i * 5, i * 5 + 5), 2)];
  return out;
}
function peopleKey(code) { return crock(sha('lt-people:' + code), 8); }
function personOwn(code, id) { return crock(sha('lt-person:' + code + ':' + id), 8); }
function parseSetup(setup) {
  const t = String(setup || '').replace(/\s+/g, '');
  if (t.slice(0, 8) !== 'lt-sync:') throw new Error('that is not a setup code (lt-sync:...)');
  const j = JSON.parse(Buffer.from(t.slice(8), 'base64').toString('utf8'));
  if (!j || typeof j.u !== 'string' || typeof j.k !== 'string' || !/^lt_[0-9a-f]{64}$/.test(j.c)) throw new Error('that setup code is not whole');
  return { url: j.u.trim().replace(/\/+$/, ''), key: j.k.trim(), code: j.c };
}
// the CLOUD_PEOPLE entry for a library: its address + key, sealed with the shared 8 characters
async function sealPeople(setup, opt) {
  const c = parseSetup(setup);
  const addr = 'lt-addr:' + Buffer.from(JSON.stringify({ u: c.url, k: c.key })).toString('base64');
  return sealText(peopleKey(c.code), addr, opt);
}
async function sealText(w, text, opt) {
  opt = opt || {};
  const rounds = opt.rounds || ROUNDS;
  const salt = webcrypto.getRandomValues(new Uint8Array(16)), iv = webcrypto.getRandomValues(new Uint8Array(12));
  const key = await keyFor(w, salt, rounds, 'encrypt');
  const d = await subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text));
  return { n: rounds, s: b64(salt), i: b64(iv), d: b64(new Uint8Array(d)) };
}

module.exports = { word, seal, open, ROUNDS, peopleKey, personOwn, sealPeople, sealText, parseSetup };

if (require.main === module) {
  (async () => {
    const w = process.env.LT_WORD, setup = process.env.LT_SETUP;
    if (process.argv.includes('--people')) {
      if (!setup) { console.error("usage: LT_SETUP='lt-sync:...' node tools/cloud-code.js --people"); process.exit(2); }
      const entry = await sealPeople(setup);
      const c = parseSetup(setup), back = await open(peopleKey(c.code), entry);
      if (back !== 'lt-addr:' + Buffer.from(JSON.stringify({ u: c.url, k: c.key })).toString('base64')) throw new Error('round trip failed');
      console.log(JSON.stringify(entry));
      return;
    }
    if (!w || !setup) {
      console.error("usage: LT_WORD='<short code>' LT_SETUP='lt-sync:...' node tools/cloud-code.js");
      process.exit(2);
    }
    const entry = await seal(w, setup);
    if ((await open(w, entry)) !== setup.replace(/\s+/g, '')) throw new Error('round trip failed');
    console.log(JSON.stringify(entry));
  })().catch((e) => { console.error(e.message || e); process.exit(1); });
}
