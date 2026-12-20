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
   the app unlocks. */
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

module.exports = { word, seal, open, ROUNDS };

if (require.main === module) {
  (async () => {
    const w = process.env.LT_WORD, setup = process.env.LT_SETUP;
    if (!w || !setup) {
      console.error("usage: LT_WORD='<short code>' LT_SETUP='lt-sync:...' node tools/cloud-code.js");
      process.exit(2);
    }
    const entry = await seal(w, setup);
    if ((await open(w, entry)) !== setup.replace(/\s+/g, '')) throw new Error('round trip failed');
    console.log(JSON.stringify(entry));
  })().catch((e) => { console.error(e.message || e); process.exit(1); });
}
