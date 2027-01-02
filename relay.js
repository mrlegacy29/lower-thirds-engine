#!/usr/bin/env node
/* ============================================================================
   Lower Thirds Engine — local relay
   ----------------------------------------------------------------------------
   Sits between the operator console and the OBS Browser Source so the OBS URL
   never changes: the console POSTs config here on "Take", outputs subscribe via
   SSE. Also proxies ProPresenter so the browser never hits a CORS wall.

   Two ways to run:
     1) Standalone (no Electron):   node relay.js
            console:  http://localhost:7777
            OBS:      http://localhost:7777/output
     2) Embedded in the desktop app (Electron main calls start()):
            const relay = require('./relay');
            relay.start({ port: 7777, htmlFile: '/abs/path/to/lt.html' });

   Behaviour is identical in both modes.
   ========================================================================== */

const http = require("http");
const net  = require("net");
const fs   = require("fs");
const path = require("path");
const os   = require("os");
const url  = require("url");
const { createMediaBin, findFfmpeg, pourFile, readJson } = require("./mediabin");
const { createCast } = require("./cast");
const { createNdi, createNdiIn, createSyphon } = require("./ndi");

/* ----- Bibles for Shows -------------------------------------------------------
   Whole Bibles, one gzipped JSON file each (tools/build-bibles.js makes them). The list,
   looks/bibles/index.json, ships with the app, and so do KJV and Reina-Valera 1909. The rest
   are files of the GitHub release "bibles-2": one is downloaded when it is asked for, checked
   against the size and hash in the list, and kept beside the Media bin, so it works with no
   internet from then on. Nothing else is ever fetched, and no address comes from the page.
     GET    /bibles        what there is, and which are here ("app", "here" or "")
     GET    /bibles/<id>   that Bible
     POST   /bibles/<id>   download it
     DELETE /bibles/<id>   take a downloaded one off this computer                        */
const BIBLES_URL = "https://github.com/mrlegacy29/lower-thirds-engine/releases/download/bibles-2/";
const BIBLE_ID = /^[a-z0-9][a-z0-9-]{1,23}$/, BIBLE_MAX = 8 * 1024 * 1024;
function createBibles(o) {
  const base = o.url || BIBLES_URL, local = /^http:\/\/127\.0\.0\.1:\d+\//.test(base);   // (the tests' own server)
  const shipped = (id) => path.join(o.packRoot, "looks", "bibles", id + ".json.gz");
  const own = (id) => path.join(o.dir, id + ".json.gz");
  const isFile = (f) => { try { return fs.statSync(f).isFile(); } catch (e) { return false; } };
  const busy = new Map();            // id -> the download under way: asked for twice, it is fetched once
  function index() {
    try { const j = JSON.parse(fs.readFileSync(path.join(o.packRoot, "looks", "bibles", "index.json"), "utf8")); return Array.isArray(j.bibles) ? j.bibles.filter(b => b && BIBLE_ID.test(b.id)) : []; }
    catch (e) { return []; }
  }
  const where = (id) => isFile(shipped(id)) ? "app" : isFile(own(id)) ? "here" : "";
  const list = () => index().map(b => ({ id: b.id, short: b.short, name: b.name, lang: b.lang, language: b.language, books: b.books, license: b.license, attribution: b.attribution, source: b.source, size: b.size, have: where(b.id), busy: busy.has(b.id) }));
  // GitHub answers with a redirect to its file store, so redirects are followed, over https only
  function fetchFile(addr, max, hops) {
    return new Promise((resolve, reject) => {
      let t; try { t = new url.URL(addr); } catch (e) { return reject(new Error("bad address")); }
      if (t.protocol !== "https:" && !(local && t.hostname === "127.0.0.1")) return reject(new Error("bad address"));
      const mod = t.protocol === "https:" ? require("https") : http;
      const rq = mod.get(t, { headers: { "User-Agent": "LowerThirdsEngine" }, timeout: 30000 }, (r) => {
        if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) {
          r.resume(); if (hops <= 0) return reject(new Error("too many redirects"));
          return fetchFile(new url.URL(r.headers.location, t).href, max, hops - 1).then(resolve, reject);
        }
        if (r.statusCode !== 200) { r.resume(); return reject(new Error("the download page answered " + r.statusCode)); }
        const parts = []; let n = 0;
        r.on("data", (c) => { n += c.length; if (n > max) { rq.destroy(); return reject(new Error("the file is bigger than it should be")); } parts.push(c); });
        r.on("end", () => r.complete ? resolve(Buffer.concat(parts)) : reject(new Error("the download was cut off")));
        r.on("aborted", () => reject(new Error("the download was cut off"))); r.on("error", reject);
      });
      rq.on("timeout", () => rq.destroy(new Error("the download stopped answering")));
      rq.on("error", (e) => reject(/ENOTFOUND|EAI_AGAIN|ENETUNREACH|ENETDOWN|EHOSTUNREACH/.test(e.code || "") ? new Error("no internet connection") : e));
    });
  }
  function get(id) {
    if (busy.has(id)) return busy.get(id);
    const b = index().find(x => x.id === id);
    if (!b) return Promise.reject(Object.assign(new Error("no such Bible"), { status: 404 }));
    if (where(id)) return Promise.resolve({ ok: true, id, had: true });
    const job = (async () => {
      const buf = await fetchFile(base + id + ".json.gz", Math.min(BIBLE_MAX, b.size + 1), 5);
      if (buf.length !== b.size || require("crypto").createHash("sha256").update(buf).digest("hex") !== b.sha256) throw new Error("the file that came isn't the right one");
      await fs.promises.mkdir(o.dir, { recursive: true });
      const tmp = path.join(o.dir, ".tmp-" + id + "-" + process.pid + "-" + Date.now());
      try { await fs.promises.writeFile(tmp, buf); await takePlace(tmp, own(id)); }
      catch (e) { await fs.promises.unlink(tmp).catch(() => {}); throw e.code === "ENOSPC" ? new Error("this computer's disk is full") : e; }
      return { ok: true, id };
    })();
    busy.set(id, job); const done = () => busy.delete(id); job.then(done, done);
    return job;
  }
  function handle(req, res, p, gate) {
    if (p !== "/bibles" && p.indexOf("/bibles/") !== 0) return false;
    const json = (code, obj) => { gate.cors(res, req); res.writeHead(code, { "Content-Type": "application/json", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" }); res.end(JSON.stringify(obj)); return true; };
    if (!gate.allowed(req)) { gate.deny(res, "cross-origin use of the Bibles"); return true; }
    if (p === "/bibles") return req.method === "GET" ? json(200, { ok: true, bibles: list().concat(o.more ? o.more() : []) }) : json(405, { ok: false, error: "GET only" });
    const id = p.slice(8);
    if (!BIBLE_ID.test(id)) return json(404, { ok: false, error: "no such Bible" });
    if (req.method === "GET") {
      const at = where(id); if (!at) return json(404, { ok: false, error: "not on this computer" });
      fs.readFile(at === "app" ? shipped(id) : own(id), (err, buf) => {
        if (err) return json(500, { ok: false, error: "couldn't read it: " + err.code });
        gate.cors(res, req);
        res.writeHead(200, { "Content-Type": "application/json", "Content-Encoding": "gzip", "Content-Length": buf.length, "X-Content-Type-Options": "nosniff", "Cache-Control": "no-cache" });
        res.end(buf);
      });
      return true;
    }
    if (req.method === "POST") { req.resume(); get(id).then(r => json(200, r), e => json(e.status || 502, { ok: false, error: String(e && e.message || e) })); return true; }
    if (req.method === "DELETE") {
      if (where(id) === "app") return json(409, { ok: false, error: "it is part of the app" });
      fs.unlink(own(id), (e) => e && e.code !== "ENOENT" ? json(500, { ok: false, error: e.code }) : json(200, { ok: true, id }));
      return true;
    }
    return json(405, { ok: false, error: "GET, POST or DELETE" });
  }
  return { handle, list, get, dir: o.dir };
}

/* ----- Bibles that stay with their publishers: the ESV, and what API.Bible has -----
   The NIV, NLT, ESV and others may not be handed out as files. Two services give their words a
   chapter at a time to someone with a key of their own (free for a church): the ESV's own site,
   and API.Bible for the rest. The person makes the key there and types it here. It is tried
   once, then kept in bible-keys.json in the app's data folder on this computer: never given back
   to a page, never synced, and sent nowhere but to the service it is for (no redirect is followed).
   The words are not kept: each chapter is read when it is looked up and passed on to the page,
   which holds no more than the publisher allows (shBibNeed in lt.html).
     GET    /bibles/online             which services have a key, and the Bibles picked
     POST   /bibles/online/<service>   { key }: try it and keep it        (service: esv or api)
     DELETE /bibles/online/<service>   forget it
     GET    /bibles/online/api         the Bibles that key may read
     POST   /bibles/online/pick        { ids }: which of them to list in Shows
     GET    /bibles/online/words       ?id=niv&b=JHN&c=3
     GET    /bibles/online/search      ?id=niv&q=words&in=ot|nt|JHN|          */
const ESV_URL = "https://api.esv.org/v3/passage/", APIBIBLE_URL = "https://rest.api.bible/v1/", FUMS_URL = "https://fums.api.bible/f3";
const BIBLE_KEY = /^[\x21-\x7e]{8,200}$/, BIBLE_FAR = /^[A-Za-z0-9-]{8,60}$/, BIBLE_TAG = /^[A-Z]{2,6}\d{0,4}$/;
const BIBLE_BOOKS = { GEN: "Genesis", EXO: "Exodus", LEV: "Leviticus", NUM: "Numbers", DEU: "Deuteronomy", JOS: "Joshua", JDG: "Judges", RUT: "Ruth", "1SA": "1 Samuel", "2SA": "2 Samuel", "1KI": "1 Kings", "2KI": "2 Kings", "1CH": "1 Chronicles", "2CH": "2 Chronicles", EZR: "Ezra", NEH: "Nehemiah", EST: "Esther", JOB: "Job", PSA: "Psalm", PRO: "Proverbs", ECC: "Ecclesiastes", SNG: "Song of Solomon", ISA: "Isaiah", JER: "Jeremiah", LAM: "Lamentations", EZK: "Ezekiel", DAN: "Daniel", HOS: "Hosea", JOL: "Joel", AMO: "Amos", OBA: "Obadiah", JON: "Jonah", MIC: "Micah", NAM: "Nahum", HAB: "Habakkuk", ZEP: "Zephaniah", HAG: "Haggai", ZEC: "Zechariah", MAL: "Malachi",
  MAT: "Matthew", MRK: "Mark", LUK: "Luke", JHN: "John", ACT: "Acts", ROM: "Romans", "1CO": "1 Corinthians", "2CO": "2 Corinthians", GAL: "Galatians", EPH: "Ephesians", PHP: "Philippians", COL: "Colossians", "1TH": "1 Thessalonians", "2TH": "2 Thessalonians", "1TI": "1 Timothy", "2TI": "2 Timothy", TIT: "Titus", PHM: "Philemon", HEB: "Hebrews", JAS: "James", "1PE": "1 Peter", "2PE": "2 Peter", "1JN": "1 John", "2JN": "2 John", "3JN": "3 John", JUD: "Jude", REV: "Revelation" };
const BIBLE_SHORT = new Set(["OBA", "PHM", "2JN", "3JN", "JUD"]);      // one chapter: "Jude 1" would be its first verse
const ESV_NOTE = "Scripture quotations are from the ESV\u00ae Bible (The Holy Bible, English Standard Version\u00ae), \u00a9 2001 by Crossway, a publishing ministry of Good News Publishers. Used by permission. All rights reserved.";
// the names people know come first in the list, and are ticked to begin with
const BIBLE_KNOWN = "NIV NLT NKJV CSB NASB AMP MSG KJ21 NVI NTV RVR1960 RVR60 LBLA NBLA NIRV GNT CEV NCV NRSV HCSB".split(" ");
/* The ESV's plain words, a verse at a time. [16] stands before verse 16. What stands before the
   first one is a psalm's title; a note about the manuscripts, the names of the speakers in the Song
   of Solomon and the Hebrew letters in Psalm 119 are lines of their own, and not the verses'. */
function esvVerses(text, b) {
  let t = String(text || "").replace(/\r\n?/g, "\n").replace(/\s*\(ESV\)\s*$/, "").replace(/\[\[|\]\]/g, "");
  t = t.split("\n").filter((l) => { const x = l.trim(); return !(/^\[[^\]\d][^\]]*manuscripts[^\]]*\]$/i.test(x) || (b === "SNG" && /^(She|He|Others|Both|They)$/.test(x)) || (b === "PSA" && /^(Aleph|Beth|Gimel|Daleth|He|Waw|Zayin|Heth|Teth|Yodh|Kaph|Lamedh|Mem|Nun|Samekh|Ayin|Pe|Tsadhe|Qoph|Resh|Sin and Shin|Shin|Taw)$/i.test(x))); }).join("\n");
  const out = [], re = /\[(?:\d{1,3}:)?(\d{1,3})\]/g; let m, last = 0, at = -1;
  const put = (z) => { if (last) out[last - 1] = t.slice(at, z).replace(/\s+/g, " ").trim(); };
  while ((m = re.exec(t))) { const n = +m[1]; if (n <= last || n > 200) continue; put(m.index); last = n; at = re.lastIndex; }
  put(t.length); for (let i = 0; i < out.length; i++) if (!out[i]) out[i] = "";
  return out;
}
/* API.Bible's chapter: paragraphs, with each piece of text marked with the verse it is of. Small
   capitals are how the name of God is printed: LORD, as every other Bible here has it.
   Some Bibles print a few verses as one ("16-18"): the words stand at the first of them, and
   joins says up to which verse they go. */
function apiVerses(content) {
  const got = new Map(), joins = new Map(); let cur = 0;
  const span = (a, z) => { if (a >= 1 && z > a && z <= 200 && z - a < 30 && !(joins.get(a) >= z)) joins.set(a, z); };
  const num = (id) => { const m = /^[1-3A-Z][A-Z]{2}\.\d+\.(\d+)/.exec(String(id || "")); if (!m) return 0; const z = /-(?:[1-3A-Z][A-Z]{2}\.\d+\.)?(\d+)$/.exec(String(id)); if (z) span(+m[1], +z[1]); return +m[1]; };
  const walk = (x, up, caps, deep) => {
    if (!x || deep > 40) return; if (Array.isArray(x)) { x.forEach((y) => walk(y, up, caps, deep + 1)); return; }
    const a = x.attrs || {}, style = String(a.style || ""), v = num(a.verseId) || num(a.vid) || up;
    if (x.type === "text" || typeof x.text === "string") { const n = v || cur; if (n && n <= 200) got.set(n, (got.get(n) || "") + (caps ? String(x.text).toUpperCase() : String(x.text))); return; }
    if (x.name === "verse") { const n = parseInt(a.number, 10), z = /^\d+\D+(\d+)$/.exec(String(a.number || "").trim()); if (n) cur = n; if (n && z) span(n, +z[1]); return; }
    if (x.name === "note" || x.name === "figure" || x.name === "chapter") return;
    if (/^(para|row|cell)$/.test(x.name)) { if (x.name === "para" && /^(s\d?|ms\d?|mr|r|d|sp|sr|cl|cp|cd|qa|h\d?|toc\d?|mt\d?|rem|iex|ip|b)$/.test(style) && !(style === "d" && cur)) return; got.forEach((t, n) => { if (t && !/\s$/.test(t)) got.set(n, t + " "); }); }
    walk(x.items, x.name === "para" ? 0 : v, caps || /^(nd|sc)$/.test(style), deep + 1);
  };
  walk(content, 0, false, 0);
  const out = []; got.forEach((t, n) => { out[n - 1] = t.replace(/\u00b6/g, "").replace(/\s+/g, " ").trim(); }); for (let i = 0; i < out.length; i++) if (!out[i]) out[i] = "";
  joins.forEach((z, a) => { if (!out[a - 1]) joins.delete(a); else for (let v = a + 1; v <= z; v++) if (out[v - 1]) { joins.set(a, v - 1); break; } });      // (its number says one thing and the words another: the words are right)
  joins.forEach((z, a) => { while (z > a && out.length < z) out.push(""); });
  return { verses: out, joins: [...joins].filter(([a, z]) => z > a) };
}
function createOnline(o) {
  const test = (u, real) => u && /^http:\/\/127\.0\.0\.1:\d+\//.test(u) ? u : real;      // (the tests' own server)
  const ESV = test(o.esvUrl, ESV_URL), API = test(o.apiUrl, APIBIBLE_URL), FUMS = test(o.fumsUrl, FUMS_URL), run = require("crypto").randomUUID();
  const say = (m, status, more) => Object.assign(new Error(m), { status }, more), str = (v, n) => (typeof v === "string" ? v : "").replace(/\s+/g, " ").trim().slice(0, n || 200);
  let st = null, offer = null;             // st: {esv:{key}, api:{key, bibles, device}}
  function load() {
    if (st) return st; st = { esv: null, api: null };
    try {
      const j = JSON.parse(fs.readFileSync(o.file, "utf8")); if (j.esv && BIBLE_KEY.test(j.esv.key)) st.esv = { key: j.esv.key };
      if (j.api && BIBLE_KEY.test(j.api.key)) st.api = { key: j.api.key, device: /^[0-9a-f-]{36}$/.test(j.api.device) ? j.api.device : require("crypto").randomUUID(),
        bibles: (Array.isArray(j.api.bibles) ? j.api.bibles : []).filter((b) => b && BIBLE_FAR.test(b.far) && BIBLE_ID.test(b.id) && BIBLE_TAG.test(b.short)).slice(0, 40).map((b) => ({ id: b.id, far: b.far, short: b.short, name: str(b.name), note: str(b.note, 1500), lang: /^[a-z]{2,3}$/.test(b.lang) ? b.lang : "en", language: str(b.language, 60) || "English" })) };
    } catch (e) {}
    return st;
  }
  /* One change at a time, each made from what the one before it left. */
  let line = Promise.resolve(), nth = 0;
  const change = (fn) => { const job = line.then(() => { load(); return keep(fn(st)); }); line = job.catch(() => {}); return job; };
  async function keep(next) {
    try {
      if (!next.esv && !next.api) await fs.promises.unlink(o.file).catch((e) => { if (e.code !== "ENOENT") throw e; });
      else { await fs.promises.mkdir(path.dirname(o.file), { recursive: true }); const tmp = o.file + ".tmp-" + process.pid + "-" + (++nth); try { await fs.promises.writeFile(tmp, JSON.stringify(Object.assign({ v: 1 }, next)), { mode: 0o600 }); await takePlace(tmp, o.file); } catch (e) { await fs.promises.unlink(tmp).catch(() => {}); throw e; } }
    } catch (e) { throw say(e.code === "ENOSPC" ? "this computer's disk is full" : "it couldn't be kept on this computer", 500); }
    st = next;
  }
  // one question to a service. who: how its name reads in a sentence
  const QUIET = o.quiet || 10000, WHOLE = o.whole || 20000;      // ms: without a sound, and for all of it
  const ask = (addr, headers, who) => new Promise((yes, no) => {
    const t = new url.URL(addr), mod = t.protocol === "https:" ? require("https") : http, end = (f) => (x) => { clearTimeout(late); f(x); }, resolve = end(yes), reject = end(no), late = setTimeout(() => { const e = say(who + " is too slow to answer now", 504); no(e); if (rq) rq.destroy(e); }, WHOLE);
    let rq = null; rq = mod.get(t, { headers: Object.assign({ "User-Agent": "LowerThirdsEngine", Accept: "application/json" }, headers), timeout: QUIET }, (r) => {
      const parts = []; let n = 0;
      r.on("data", (c) => { n += c.length; if (n > 8e6) { rq.destroy(); return reject(say(who + " sent more than this can read", 502)); } parts.push(c); });
      r.on("aborted", () => reject(rq.errored && rq.errored.status ? rq.errored : say("the answer was cut off", 502))); r.on("error", (e) => reject(e.status ? e : say("the answer was cut off", 502)));
      r.on("end", () => {
        const c = r.statusCode;
        if (c === 401) return reject(say(who + " doesn't know that key", 401, { key: true }));
        if (c === 403) return reject(say("that key isn't allowed to read it", 403));
        if (c === 404) return reject(say(who + " doesn't have it", 404));
        if (c === 429) return reject(say(who + " asked for a short wait. Try again in a minute", 429));
        if (c !== 200) return reject(say(who + " answered " + c + ". Try again in a minute", 502));
        try { resolve(JSON.parse(Buffer.concat(parts).toString("utf8")) || {}); } catch (e) { reject(say(who + "'s answer couldn't be read", 502)); }
      });
    });
    rq.on("timeout", () => rq.destroy(say(who + " stopped answering", 504)));
    rq.on("error", (e) => reject(e.status ? e : say(/ENOTFOUND|EAI_AGAIN|ENETUNREACH|ENETDOWN|EHOSTUNREACH/.test(e.code || "") ? "there is no internet connection" : who + " couldn't be reached", 502)));
  });
  const askEsv = (at, key) => ask(ESV + at, { Authorization: "Token " + key }, "the ESV's site"), askApi = (at, key) => ask(API + at, { "api-key": key }, "API.Bible");
  /* API.Bible has to be told that words were shown, so that it can tell the publishers how much
     their Bible is read: its own token for the chapter, a random number for this computer and one
     for this run of the app. Nothing about who or where. */
  function told(j) { const t = j && j.meta && j.meta.fumsToken; if (typeof t !== "string" || !t || t.length > 4000 || !st.api) return; ask(FUMS + "?t=" + encodeURIComponent(t) + "&dId=" + st.api.device + "&sId=" + run, {}, "API.Bible").catch(() => {}); }
  const list = () => { load(); const no = new Set(o.taken()), out = [];
    if (st.esv && !no.has("esv")) out.push({ id: "esv", short: "ESV", name: "English Standard Version", lang: "en", language: "English", books: 66, license: "", attribution: ESV_NOTE, source: "https://www.esv.org", site: "www.esv.org", rule: "half", size: 0, have: "online", busy: false });
    if (st.api) st.api.bibles.forEach((b) => { if (!no.has(b.id) && !out.some((x) => x.id === b.id)) out.push({ id: b.id, short: b.short, name: b.name, lang: b.lang, language: b.language, books: 66, license: "", attribution: b.note || "", source: "https://api.bible", site: "api.bible", rule: "", size: 0, have: "online", busy: false }); });
    return out; };
  const known = (x) => { const i = BIBLE_KNOWN.indexOf(x); return i < 0 ? BIBLE_KNOWN.indexOf(x.replace(/\d+$/, "")) : i; };
  // the name of a Bible as it stands after a reference: NIV, NASB1995
  function tagOf(b) { const raw = [b.abbreviationLocal, b.abbreviation].map((x) => String(x || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/NIV11$/, "NIV")), all = raw.map((x) => x.replace(/^(ENG|SPA)(?=[A-Z][A-Z0-9])/, "")).concat(raw, String(b.name || "").split(/[^\p{L}\d]+/u).filter((w) => /^[A-Z]/.test(w)).map((w) => w[0]).join("")); return all.slice().reverse().sort((x, y) => (known(y) >= 0) - (known(x) >= 0) || all.indexOf(x) - all.indexOf(y)).find((x) => BIBLE_TAG.test(x)) || ""; }
  async function offers(key) {
    const two = await Promise.all([["eng", "en", "English"], ["spa", "es", "Spanish"]].map(([code, lang, language]) => askApi("bibles?language=" + code, key).then((j) => (Array.isArray(j.data) ? j.data : []).map((b) => ({ b, lang, language })), (e) => { if (e.status === 404 || e.status === 400) return []; throw e; })));
    const no = new Set(o.taken().concat("esv", "online")), out = [], seen = new Set(), rank = (x) => { const i = known(x.short); return i < 0 ? 99 : i; };
    for (const { b, lang, language } of two[0].concat(two[1])) {
      if (!b || !BIBLE_FAR.test(b.id) || seen.has(b.id)) continue; seen.add(b.id); const short = tagOf(b), name = str(b.nameLocal || b.name); if (!short || !name || no.has(short.toLowerCase())) continue;
      out.push({ far: b.id, short, name, about: str(b.descriptionLocal || b.description), lang, language });
    }
    out.sort((x, y) => rank(x) - rank(y) || (x.language === "English" ? 0 : 1) - (y.language === "English" ? 0 : 1) || x.name.localeCompare(y.name));
    out.forEach((x) => { let id = x.short.toLowerCase(), i = 1; while (out.some((y) => y !== x && y.id === id)) { id = x.short.toLowerCase().replace(/\d+$/, "") + (++i); } x.id = id; if (i > 1) x.short = id.toUpperCase(); });
    return out.filter((x) => BIBLE_TAG.test(x.short) && BIBLE_ID.test(x.id));
  }
  const shown = (l) => l.map((x) => ({ id: x.far, short: x.short, name: x.name, about: x.about, language: x.language, known: known(x.short) >= 0, on: !!(st.api && st.api.bibles.some((b) => b.far === x.far)) }));
  const slim = (x) => ({ id: x.id, far: x.far, short: x.short, name: x.name, lang: x.lang, language: x.language, note: ((st.api && st.api.bibles.find((b) => b.far === x.far)) || {}).note || "" });
  async function connect(service, key) {
    if (!BIBLE_KEY.test(key)) throw say("that isn't a whole key", 400);
    if (service === "esv") { await askEsv("text/?q=" + encodeURIComponent("John 1:1"), key); await change((now) => ({ esv: { key }, api: now.api })); return { ok: true }; }
    const l = await offers(key), was = load().api; offer = l;
    const keepOn = was ? l.filter((x) => was.bibles.some((b) => b.far === x.far)) : [], first = keepOn.length ? keepOn : l.filter((x) => known(x.short) >= 0).slice(0, 12);
    await change((now) => ({ esv: now.esv, api: { key, device: was ? was.device : require("crypto").randomUUID(), bibles: first.map(slim) } }));
    return { ok: true, bibles: shown(l) };
  }
  const far = (id) => { load(); const b = st.api && st.api.bibles.find((x) => x.id === id); if (id === "esv" && st.esv) return { esv: true }; if (b) return b; throw say("it isn't set up on this computer", 404); };
  async function words(id, b, c) {
    const w = far(id); let verses, note = "", joins = [];
    if (w.esv) {
      const j = await askEsv("text/?q=" + encodeURIComponent(BIBLE_BOOKS[b] + (BIBLE_SHORT.has(b) ? "" : " " + c)) + "&include-passage-references=false&include-verse-numbers=true&include-first-verse-numbers=true&include-footnotes=false&include-footnote-body=false&include-headings=false&include-short-copyright=false&include-copyright=false&include-passage-horizontal-lines=false&include-heading-horizontal-lines=false&indent-paragraphs=0&indent-poetry=false&indent-declares=0&indent-psalm-doxology=0&line-length=0", st.esv.key);
      const want = (Object.keys(BIBLE_BOOKS).indexOf(b) + 1) * 1000 + c, at = Array.isArray(j.parsed) && Array.isArray(j.parsed[0]) ? Math.floor(+j.parsed[0][0] / 1000) : want;
      if (at !== want) throw say("the ESV's site sent another chapter", 502); verses = esvVerses((Array.isArray(j.passages) ? j.passages : []).join("\n"), b); note = ESV_NOTE;
    } else {
      const j = await askApi("bibles/" + w.far + "/chapters/" + b + "." + c + "?content-type=json&include-notes=false&include-titles=false&include-chapter-numbers=false&include-verse-numbers=true&include-verse-spans=true", st.api.key), d = j.data || {};
      ({ verses, joins } = apiVerses(d.content)); note = str(d.copyright, 1500);
      if (note && note !== w.note) { w.note = note; change((now) => now).catch(() => {}); } if (verses.some(Boolean)) told(j);
    }
    if (!verses.some(Boolean)) throw say("no words came for that chapter", 502);
    return { ok: true, id, b, c, verses, joins, note };
  }
  async function search(id, q, part) {
    const w = far(id), plain = (t) => String(t || "").replace(/<[^>]*>/g, "").replace(/\[\d+\]/g, "").replace(/\s+/g, " ").trim();
    if (w.esv) {       // it can't be asked for one part of the Bible: more is read, and the page keeps that part
      const hits = []; let n = 0, all = !part;
      for (let i = 1; i <= (part ? 5 : 1); i++) { const j = await askEsv("search/?q=" + encodeURIComponent(q) + "&page-size=100&page=" + i, st.esv.key); n = +j.total_results || 0; (Array.isArray(j.results) ? j.results : []).forEach((x) => { const t = plain(x && x.content); if (t) hits.push({ ref: str(x.reference, 60), t }); }); if (i >= (+j.total_pages || 1)) { all = true; break; } }
      return { ok: true, id, n, hits, all, part: !!part };
    }
    const j = await askApi("bibles/" + w.far + "/search?query=" + encodeURIComponent(q) + "&limit=100&offset=0&sort=relevance" + (part ? "&range=" + (part === "ot" ? "GEN-MAL" : part === "nt" ? "MAT-REV" : part) : ""), st.api.key), d = j.data || {};
    const hits = (Array.isArray(d.verses) ? d.verses : []).map((x) => { const m = /^([1-3A-Z][A-Z]{2})\.(\d+)\.(\d+)/.exec(String((x && x.id) || "")); return m && BIBLE_BOOKS[m[1]] ? { b: m[1], c: +m[2], v: +m[3], t: plain(x.text) } : null; }).filter((x) => x && x.t);
    if (hits.length) told(j); return { ok: true, id, n: Math.max(hits.length, +d.total || 0), hits, all: true };
  }
  function handle(req, res, p, query, gate) {
    if (p !== "/bibles/online" && p.indexOf("/bibles/online/") !== 0) return false;
    const json = (code, obj) => { if (res.writableEnded) return true; gate.cors(res, req); res.writeHead(code, { "Content-Type": "application/json", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" }); res.end(JSON.stringify(obj)); return true; };
    if (!gate.allowed(req)) { gate.deny(res, "cross-origin use of the Bibles"); return true; }
    const what = p.slice(15), m = req.method, fail = (e) => json(e.status === 401 && m === "GET" ? 502 : e.status || 500, { ok: false, key: !!e.key, error: e.status ? e.message : "something went wrong" }), one = (v) => String(Array.isArray(v) ? v[0] : v || "");
    const body = (fn) => { const parts = []; let n = 0; req.on("data", (c) => { n += c.length; if (n <= 8192) parts.push(c); }); req.on("end", () => { if (n > 8192) return json(413, { ok: false, error: "too long" }); let b; try { b = JSON.parse(Buffer.concat(parts).toString("utf8")) || {}; } catch (e) { return json(400, { ok: false, error: "bad request" }); } Promise.resolve().then(() => fn(b)).then((r) => json(200, r)).catch(fail); }); return true; };
    if (!what && m === "GET") { load(); return json(200, { ok: true, esv: !!st.esv, api: !!st.api, picked: st.api ? st.api.bibles.map((b) => b.short) : [] }); }
    if (what === "esv" || what === "api") {
      if (m === "POST") return body((b) => connect(what, String(b.key || "").trim()));
      if (m === "DELETE") { load(); if (what === "api") offer = null; change((now) => Object.assign({}, now, { [what]: null })).then(() => json(200, { ok: true })).catch(fail); return true; }
      if (m === "GET" && what === "api") { load(); if (!st.api) return json(404, { ok: false, error: "there is no key for API.Bible on this computer" }); offers(st.api.key).catch((e) => { if (offer && offer.length && !e.key) return offer; throw e; }).then((l) => { offer = l; json(200, { ok: true, bibles: shown(l) }); }).catch(fail); return true; }
    }
    if (what === "pick" && m === "POST") return body(async (b) => { load(); if (!st.api) throw say("there is no key for API.Bible on this computer", 404); if (!offer) offer = await offers(st.api.key); const ids = new Set((Array.isArray(b.ids) ? b.ids : []).map(String)); await change((now) => { if (!now.api) throw say("there is no key for API.Bible on this computer", 404); return { esv: now.esv, api: Object.assign({}, now.api, { bibles: offer.filter((x) => ids.has(x.far)).slice(0, 40).map(slim) }) }; }); return { ok: true, bibles: shown(offer) }; });
    if (what === "words" && m === "GET") { const b = one(query.b), c = +one(query.c); if (!BIBLE_BOOKS[b] || !(c >= 1 && c <= 150 && c === Math.floor(c))) return json(400, { ok: false, error: "bad request" }); Promise.resolve().then(() => words(one(query.id), b, c)).then((r) => json(200, r)).catch(fail); return true; }
    if (what === "search" && m === "GET") { const q = one(query.q).trim().slice(0, 200), part = one(query.in); if (!q || (part && part !== "ot" && part !== "nt" && !BIBLE_BOOKS[part])) return json(400, { ok: false, error: "bad request" }); Promise.resolve().then(() => search(one(query.id), q, part)).then((r) => json(200, r)).catch(fail); return true; }
    return json(what === "words" || what === "search" || what === "pick" || what === "esv" || what === "api" || !what ? 405 : 404, { ok: false, error: "no such thing" });
  }
  return { handle, list };
}

/* Ceiling on a /config POST.
   This was 5,000,000 bytes and it was WRONG — not as a safety valve, but as a product
   decision. A look with a church logo and a background loop embedded as base64 goes past
   5 MB easily, and every Take then answered 413: nothing reached OBS, the output sat blank,
   and the only clue was a red line in the corner of the console. Brandon hit exactly that
   mid-service. There is no reason for a tight cap here — the relay listens on 127.0.0.1
   only, the client is the operator's own app on the same machine, and the body is written
   straight into one in-memory object.
   It is not UNLIMITED: an unbounded POST is a way to OOM the process that is holding the
   OBS output up, which is the one thing that must never die mid-service. 512 MB is far
   above any real look and far below the point where a modern PC is in trouble.
   Env override for anyone who genuinely needs more. */
const CONFIG_MAX = Math.max(5e6, parseInt(process.env.LT_CONFIG_MAX || "", 10) || 512 * 1024 * 1024);
// A Shows state is a slide, its background and the screens: small. A custom slide can carry
// an embedded picture, so there is room for that, and no more.
const SHOW_MAX = 64 * 1024 * 1024;
// What the phones are shown: the names in the playlists and the words of one song.
const NET_MAX = 16 * 1024 * 1024;

// Headers for the route that serves the console (/). frame-ancestors
// 'none' + X-Frame-Options DENY stop any other page on the machine from framing the
// operator console, which carries a one-click TAKE.
const HTML_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy": "frame-ancestors 'none'"
};
// The console's Screens window shows a small live picture of each screen: /output in a frame.
// That page has nothing to press, and only this app's own page may do it.
const OUTPUT_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "X-Frame-Options": "SAMEORIGIN",
  "Content-Security-Policy": "frame-ancestors 'self'"
};

// Pick the app HTML file. In the desktop app, main.js passes an absolute path.
// Standalone, prefer lt.html, fall back to the deploy-bundle filename.
function defaultHtmlFile() {
  const candidates = [
    path.join(__dirname, "lt.html"),
    path.join(__dirname, "propresenter-lower-thirds.html"),
  ];
  for (const c of candidates) { try { if (fs.existsSync(c)) return c; } catch (e) {} }
  return candidates[0];
}

// Packs live next to the app HTML (looks/<pack>/, overlays/<pack>/), so they ride
// along in the installer and in every update.
const PACK_ID = /^[a-z0-9][a-z0-9-]{0,40}$/;
const OVERLAY_TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2",
  ".mjs": "text/javascript; charset=utf-8", ".wasm": "application/wasm", ".pfb": "application/octet-stream",      // what reads a PDF (overlays/pdf)
  ".mp4": "video/mp4", ".mp3": "audio/mpeg", ".txt": "text/plain; charset=utf-8",      // the sample library's films, sounds and news
};

/* This computer's own addresses, so a ProPresenter address that is really "here" can be
   reached over loopback (see proxyPP). Re-read at most every 30 s: a laptop changes
   networks, and DHCP hands out a new address. */
let _ownAt = 0, _own = new Set();
function ownAddresses() {
  const now = Date.now();
  if (now - _ownAt > 30000) {
    _ownAt = now; _own = new Set();
    try {
      const ifs = os.networkInterfaces();
      Object.keys(ifs).forEach((k) => (ifs[k] || []).forEach((a) => { if (a && a.address) _own.add(String(a.address).toLowerCase()); }));
    } catch (e) {}
  }
  return _own;
}
function ppHostsFor(hostname) {
  const h = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost") return ["127.0.0.1", "::1"];
  if (h === "127.0.0.1" || h === "::1") return [h];
  // ProPresenter on this computer: loopback both ways (IPv4 first; some builds listen on one
  // family only), then the address as typed, which macOS may block (Local Network).
  if (ownAddresses().has(h)) return ["127.0.0.1", "::1", h];
  return [h];
}
const isLoopback = (h) => h === "127.0.0.1" || h === "::1" || h === "localhost";

/* Open a TCP connection to the first of `hosts` that takes one ("happy eyeballs"): start the
   first, start the next one STAGGER ms later or as soon as the one before fails, and keep the
   first that connects. Only the connection is raced, never the request: ProPresenter's API
   has GETs that DO things (/v1/clear/layer/...), and a race of requests would send them twice.
   cb(err, socket, host, tried) - tried lists what happened at each address tried, by its
   error code ("ECONNREFUSED", "EHOSTUNREACH", "ETIMEDOUT", ...; "OK" for the winner).
   CONNECT_MS is long enough for Windows, which retries a refused connect for about 2 s
   before it says ECONNREFUSED; the console's own wait (createPP's watchdog) is longer still,
   so the 502 that says what each address did reaches it. */
const PP_CONNECT_MS = 3000, PP_STAGGER_MS = 150;
function ppConnect(hosts, port, cb) {
  const tried = [], socks = [];
  let done = false, next = 0, live = 0, stagger = null;
  const finish = (err, sock, host) => {
    if (done) return; done = true;
    clearTimeout(stagger); clearTimeout(overall);
    socks.forEach((s) => { if (s !== sock) { try { s.destroy(); } catch (e) {} } });
    tried.forEach((t) => { if (!t.code) t.code = "ETIMEDOUT"; });
    cb(err, sock, host, tried);
  };
  const start = () => {
    if (done || next >= hosts.length) return;
    const host = hosts[next++], rec = { host, code: "" };
    tried.push(rec); live++;
    let s;
    try { s = net.connect({ host, port }); } catch (e) { rec.code = (e && e.code) || "EINVAL"; live--; return failed(); }
    socks.push(s);
    s.once("connect", () => { rec.code = "OK"; s.removeAllListeners("error"); s.on("error", () => {}); finish(null, s, host); });
    s.once("error", (e) => { rec.code = (e && e.code) || "ERROR"; live--; failed(); });
    clearTimeout(stagger);
    if (next < hosts.length) stagger = setTimeout(start, PP_STAGGER_MS);
  };
  function failed() {
    if (done) return;
    if (next < hosts.length) { clearTimeout(stagger); start(); }
    else if (live <= 0) finish(new Error("unreachable"));
  }
  const overall = setTimeout(() => finish(new Error("timeout")), PP_CONNECT_MS);
  start();
}
// Which address answered for a typed ProPresenter address ("192.168.0.113:60114" -> "127.0.0.1"),
// so every later poll goes straight to it instead of racing again.
const _ppWinner = new Map();

/* ===== PROPRESENTER TELLS, INSTEAD OF BEING ASKED ===========================================
   Every page (the console, OBS, each projector) used to ask ProPresenter by itself: the words, the
   layers, the whole presentation, which slide it is, one after another, then wait and start again.
   A slide was seen only when the last answer was in, and the more often it was asked, the longer
   ProPresenter took to answer. Now this computer listens once, for all of them:
   - ProPresenter's API sends a change the moment it happens (GET ...?chunked=true: the connection
     stays open and every change is a new answer on it). Those five are kept open here (FEED_AT).
   - What came is put together into one whole slide (its words, its number, its presentation: they
     arrive apart) and goes at once to every page that asked for it, on the line it already listens
     to (/events). Nothing waits for a next round.
   - It is asked as well, once a second, in case something was missed. A ProPresenter that doesn't
     send changes, or missed one, is asked at the rate of the setting instead: three small questions
     side by side for everybody together, and the whole presentation only when it is another one.
   Only reads, and only these paths. A page asks for it with GET /pp/watch?at=&ms=&sid=[&timers=1]. */
const FEED_AT = { slide: "/v1/status/slide", layers: "/v1/status/layers", index: "/v1/presentation/slide_index", deck: "/v1/presentation/active", timers: "/v1/timers/current" };
const FEED_PAIR_MS = 25, FEED_LONGEST_MS = 500, FEED_CHECK_MS = 1000, FEED_BEAT_MS = 2000, FEED_AGAIN_MS = 60000, FEED_LEAVE_MS = 10000;
function createPPFeed(o) {
  const feeds = new Map(), { StringDecoder } = require("string_decoder");
  // the same answer, whatever order its fields came in
  const flat = (v) => v && typeof v === "object" ? (Array.isArray(v) ? "[" + v.map(flat).join() + "]" : "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + flat(v[k])).join() + "}") : JSON.stringify(v === undefined ? null : v);
  const on1 = (v) => typeof v === "boolean" ? v : typeof v === "number" ? v !== 0 : typeof v === "string" ? /^(true|on|yes|active|enabled|1)$/i.test(v.trim()) || (/^(false|off|no|inactive|disabled|cleared|0)$/i.test(v.trim()) ? false : null) : v && typeof v === "object" ? on1([v.status, v.active, v.value, v.on, v.enabled, v.state].find((x) => x !== undefined && x !== null)) : null;
  // the slide layer: on, off, or null when this answer doesn't say
  const slideOn = (v) => { if (v && v.data !== undefined) v = v.data; if (Array.isArray(v)) { const x = v.find((y) => /^slides?$/i.test(String((y && (y.name || y.id || y.layer)) || ""))); return x ? on1(x) : null; } if (!v || typeof v !== "object") return null; const k = ["slide", "Slide", "slides"].find((y) => y in v); return k ? on1(v[k]) : null; };
  const inner = (v) => (v && v.data !== undefined && v.data !== null ? v.data : v) || {};
  const indexUid = (v) => { const p = inner(v).presentation_index; return String((p && p.presentation_id && p.presentation_id.uuid) || ""); };
  const deckUid = (v) => { const p = inner(v).presentation; return String((p && p.id && p.id.uuid) || ""); };

  function open(t) {
    const port = Number(t.port || 80), at = "http://" + t.hostname.toLowerCase() + ":" + port, key = t.hostname.toLowerCase() + ":" + port;
    const F = { at, who: new Set(), ms: 200, host: "", val: {}, dv: 0, seq: 0, neu: new Set(), sure: new Set(), busy: new Set(), first: 0, round: 0, apart: new Set(), str: {}, owe: {}, push: false, proven: false, no: 0, deckT: 0, took: 0, up: null, shut: false, asked: 0 };
    const agent = new http.Agent({ keepAlive: true, maxSockets: 6, maxFreeSockets: 4 });
    feeds.set(at, F);

    /* ---- asking ---- */
    // one question, on a connection that stays open for the next. Never throws: {code: 0, tried} when nobody answered
    const get = (p, wait) => new Promise((ok) => {
      const done = (a) => { if (ok) { const f = ok; ok = null; f(a); } }, t0 = Date.now();
      const go = (host, sock, again) => {
        const q = http.request(Object.assign({ host, port, path: p, headers: { Host: t.host }, timeout: wait }, sock ? { createConnection: () => sock } : { agent }), (r) => {
          const b = []; let n = 0; r.on("data", (d) => { n += d.length; if (n > 48e6) q.destroy(); else b.push(d); });
          // (204: nothing is up. An answer like any other, with nothing in it; ProPresenter hasn't gone)
          r.on("end", () => done({ code: r.statusCode === 204 ? 200 : r.statusCode || 502, body: Buffer.concat(b).toString("utf8"), via: host, ms: Date.now() - t0 })); r.on("error", () => {}); r.on("close", () => done({ code: 0, tried: [{ host, code: "ECONNRESET" }] })); });
        q.on("timeout", () => q.destroy(Object.assign(new Error("timeout"), { code: "ETIMEDOUT" })));
        q.on("error", (e) => { const c = (e && e.code) || "ERROR"; if (q.reusedSocket && !again && c !== "ETIMEDOUT") return go(host, null, true); F.host = ""; done({ code: 0, tried: [{ host, code: c }] }); }); q.end(); };
      if (F.host) return go(F.host);
      let hosts = ppHostsFor(t.hostname); const best = _ppWinner.get(key); if (best && hosts.indexOf(best) > 0) hosts = [best].concat(hosts.filter((h) => h !== best));
      ppConnect(hosts, port, (err, sock, host, tried) => { if (err) { _ppWinner.delete(key); return done({ code: 0, tried }); } _ppWinner.set(key, host); F.host = host; go(host, sock); });
    });
    const flying = {}, ask = (k) => flying[k] || (F.asked++, flying[k] = (() => { const t0 = Date.now(); return get(FEED_AT[k], k === "deck" ? 6000 : 3500).then((a) => { delete flying[k]; a.t0 = t0; return a; }); })());
    // one that began before the change may still have the old answer: that one first, then a new one
    const askNew = (k) => flying[k] ? flying[k].then(() => ask(k)) : ask(k);

    /* ---- what is known ---- */
    // true: this is news
    function put(k, a, told) {
      const was = F.val[k]; if (!told && was && was.t > a.t0) return false;                 // told something newer while this was on its way
      let v = null; if (a.code === 200) { const s = String(a.body || "").trim(); if (was && was.code === 200 && was.raw === s) { if (told) was.t = Date.now() + .5; return false; } if (s) { try { v = JSON.parse(s); } catch (e) { return false; } } a.raw = s; }
      const f = a.code === 200 ? flat(v) : ""; if (was && was.code === a.code && was.flat === f) { was.raw = a.raw; if (told) was.t = Date.now() + .5; return false; }
      F.val[k] = { code: a.code, v, raw: a.raw, flat: f, t: told ? Date.now() + .5 : a.t0, via: a.via }; if (k === "deck") { F.dv++; F.apart.clear(); } return true;
    }
    const val = (k) => (F.val[k] && F.val[k].code === 200 ? F.val[k].v : null);
    /* The words, the number and the presentation of one click arrive apart. What is still missing before this is one whole
       slide: the words of one with the number of another would go to the wrong lower third for a moment.
       The presentation has the words of all its slides, so mostly it can be seen at once: these words are number so-and-so
       (hits). Otherwise the other one is waited for, a moment, and then asked for. */
    const plain = (x) => String(x === undefined || x === null ? "" : x).replace(/\s+/g, " ").trim();
    // ProPresenter counts slides in the arrangement that is on, and lists the groups without it: here in the order they are sung
    const groupsOf = (p) => { const gs = (p && Array.isArray(p.groups) && p.groups) || [], id = (x) => String((x && typeof x === "object" && (x.uuid || (x.id && x.id.uuid))) || x || ""), cur = p && id(p.current_arrangement); if (!cur) return gs;
      const a = (Array.isArray(p.arrangements) ? p.arrangements : []).find((x) => id(x) === cur), l = a && Array.isArray(a.groups) ? a.groups.map(id) : [], by = new Map(gs.filter((g) => g && g.uuid).map((g) => [String(g.uuid), g])); return l.length && l.every((u) => by.has(u)) ? l.map((u) => by.get(u)) : gs; };
    let wordsOf = [], wordsV = -1;
    const texts = () => { if (wordsV !== F.dv) { wordsV = F.dv; const p = inner(val("deck")).presentation; wordsOf = []; groupsOf(p).forEach((g) => ((g && g.slides) || []).forEach((x) => wordsOf.push(plain(x && x.text)))); } return wordsOf; };
    const nowWords = () => { const d = inner(val("slide")), c = d.current; return plain(c && c.text); };
    const nowIndex = () => { const p = inner(val("index")).presentation_index; return p && typeof p.index === "number" ? p.index : -1; };
    const same = (a, b) => a.toLowerCase() === b.toLowerCase();
    // the number of the slide with these words: the one it is said to be, or the only one that has them. -1: can't be told
    function hits() { const w = nowWords(), l = texts(), i = nowIndex(), iu = indexUid(val("index")), du = deckUid(val("deck")); if (!w || !l.length || !du) return -1;
      if (l[i] === w && same(iu, du)) return i; const j = l.indexOf(w); return j >= 0 && l.indexOf(w, j + 1) < 0 && same(iu, du) ? j : -1; }
    const apart = () => { const iu = indexUid(val("index")), du = deckUid(val("deck")); return iu && !same(iu, du) && (du || slideOn(val("layers")) !== false) && !F.apart.has(iu + "|" + du) ? iu + "|" + du : ""; };
    function lacks() {
      const n = F.neu, l = new Set(), on = slideOn(val("layers")), i = nowIndex(), ap = apart();
      if (hits() < 0) { if (n.has("slide") !== n.has("index")) l.add(n.has("slide") ? "index" : "slide");
        // both came, but these words are another slide's in this presentation: the number, or the words, of an earlier click
        else if (n.has("slide") && !ap && nowWords() && texts()[i] !== undefined && texts().indexOf(nowWords()) >= 0) l.add("index"); }
      if (n.has("layers")) { if (on === false) { if (!n.has("deck")) l.add("deck"); l.delete("slide"); l.delete("index"); } else if (!n.has("slide")) l.add("slide"); }
      F.sure.forEach((k) => l.delete(k)); if (ap || i < 0 && n.has("index") && deckUid(val("deck")) && !n.has("deck") && !F.sure.has("deck")) l.add("deck");
      return [...l];
    }
    function news() { if (!F.first) F.first = Date.now(); step(); }
    function step() {
      clearTimeout(F.stepT); if (F.shut || !F.first) return; const l = lacks(), gone = Date.now() - F.first;
      if (!l.length || gone >= FEED_LONGEST_MS) { const ap = apart(); if (ap) F.apart.add(ap); return say(!l.length); }        // (one that never comes together isn't waited for again)
      if (F.push && gone < FEED_PAIR_MS) { F.stepT = setTimeout(step, FEED_PAIR_MS - gone); return; }        // it is on its way
      l.filter((k) => !F.busy.has(k)).forEach((k) => { F.busy.add(k); const mine = F.round;
        // not there yet: ProPresenter changes one after the other. Once more, or until the presentation is the one of this slide
        const go = (n) => askNew(k).then((a) => { if (F.shut) return; if (a.code && put(k, a)) { F.neu.add(k); if (!F.first) F.first = Date.now(); } else if (F.first && lacks().includes(k) && (n < 1 && !F.neu.has("layers") || k === "deck" && apart())) return setTimeout(() => go(n + 1), 40);
          F.busy.delete(k); if (mine === F.round) F.sure.add(k); step(); }); go(0); });
      F.stepT = setTimeout(step, FEED_LONGEST_MS - gone);
    }

    /* ---- telling the pages ---- */
    const pack = (k) => { const x = F.val[k]; return x ? [x.code, x.v] : [0, null]; };
    const told = () => { const x = pack("index"), j = hits(); return j < 0 || j === nowIndex() ? x : [200, { presentation_index: { index: j, presentation_id: { uuid: deckUid(val("deck")) } } }]; };
    const odd = () => { const L = F.val.layers, on = slideOn(val("layers")); return !L || L.code !== 200 || on === null || (val("slide") === null && on === true); };
    const line = (m) => "data: " + JSON.stringify(m) + "\n\n", put1 = (w, s) => { try { w.res.write(s); } catch (e) {} };
    const state = (sure) => ({ type: "pp", at, seq: F.seq, via: F.host || (F.val.slide && F.val.slide.via) || "", push: F.push, ask: F.took, sure, slide: pack("slide"), layers: pack("layers"), index: told(), dv: F.dv });
    function say(sure) {
      clearTimeout(F.stepT); if (!F.val.slide) { F.first = 0; return; } F.seq++; const m = state(sure !== false); F.first = 0; F.round++; F.neu.clear(); F.sure.clear(); let a = "", b = "";
      F.unsure = sure === false; F.who.forEach((w) => { if (w.dv === F.dv) put1(w, a || (a = line(m))); else { w.dv = F.dv; put1(w, b || (b = line(Object.assign({}, m, { deck: pack("deck") })))); } });
    }
    const down = (a) => { F.up = false; const s = line({ type: "pp", at, down: { status: a.code || 502, via: a.via || "", tried: (a.tried || []).map((x) => ({ host: x.host, code: x.code, loopback: isLoopback(x.host) })) } }); F.who.forEach((w) => put1(w, s)); };
    function clocks() { const s = line({ type: "pp", at, timers: pack("timers") }); F.who.forEach((w) => { if (w.timers) put1(w, s); }); }
    const wants = () => [...F.who].some((w) => w.timers);

    /* ---- being told: one connection for each, that stays open ---- */
    function listen(k) {
      if (F.shut || F.str[k] || !F.host || Date.now() < F.no || (k === "timers" && !wants())) return;
      const my = F.str[k] = { got: 0, t: Date.now(), buf: "", i: 0, from: -1, deep: 0, str: false, esc: false }, dec = new StringDecoder("utf8");
      const over = () => { if (F.str[k] !== my) return; delete F.str[k]; if (F.shut) return; try { my.q.destroy(); } catch (e) {}
        if (my.got <= 1 && Date.now() - my.t < 3000 && F.up) hush();                                         // one answer and goodbye: this ProPresenter doesn't send changes
        else { F.push = false; clearTimeout(F.listenT); F.listenT = setTimeout(listenAll, 400); soon(0); } };
      my.q = http.request({ host: F.host, port, path: FEED_AT[k] + "?chunked=true", headers: { Host: t.host }, agent: false }, (r) => {
        if (r.statusCode !== 200) { r.resume(); const none = r.statusCode === 204; if (k !== "timers" && !none) return over(); const w = setTimeout(() => { if (F.str[k] === my) delete F.str[k]; }, none ? FEED_CHECK_MS : FEED_AGAIN_MS); if (w.unref) w.unref(); return; }
        my.open = true; pushes();
        r.on("data", (d) => { my.buf += dec.write(d); if (my.buf.length > 64e6) return over(); parts(my, (s) => heard(k, my, s)); }); r.on("end", over); r.on("close", over); r.on("error", over); });
      my.q.on("socket", (s) => { s.setNoDelay(true); s.setKeepAlive(true, 10000); }); my.q.on("error", over); my.q.end();
    }
    // it sends its changes: each line is open and has said something. With no slide up there is nothing to say on the slide's
    const hollow = () => !!F.val.slide && F.val.slide.code === 200 && F.val.slide.v === null;
    const pushes = () => { if (!F.push && ["slide", "layers", "index", "deck"].every((x) => F.str[x] && (F.str[x].got || x === "slide" && F.str[x].open && hollow()))) F.push = true; };
    function listenAll() { ["slide", "index", "layers", "deck", "timers"].forEach(listen); }
    function hush(ms) { F.push = F.proven = false; F.no = Date.now() + (ms || FEED_AGAIN_MS); F.owe = {}; Object.keys(F.str).forEach((k) => { const s = F.str[k]; delete F.str[k]; try { s.q.destroy(); } catch (e) {} }); soon(0); }
    // one whole answer after another, however they are cut up and whatever is between them
    function parts(my, f) { const b = my.buf; let i = my.i, cut = 0;
      for (; i < b.length; i++) { const c = b.charCodeAt(i);
        if (my.str) { if (my.esc) my.esc = false; else if (c === 92) my.esc = true; else if (c === 34) my.str = false; continue; }
        if (c === 34) { if (my.deep) my.str = true; } else if (c === 123 || c === 91) { if (!my.deep++) my.from = i; }
        else if ((c === 125 || c === 93) && my.deep) { if (!--my.deep) { f(b.slice(my.from, i + 1)); my.from = -1; cut = i + 1; } }
        else if (!my.deep && c === 110) { if (b.length - i < 4) break; if (b.substr(i, 4) === "null") { f("null"); i += 3; cut = i + 1; } } else if (!my.deep) cut = i + 1; }
      if (my.from >= 0) cut = my.from; my.buf = b.slice(cut); my.i = i - cut; if (my.from >= 0) my.from = 0; }
    function heard(k, my, s) {
      if (F.shut || F.str[k] !== my) return; my.got++; delete F.owe[k]; const first = k === "slide" && hollow(), is = put(k, { code: 200, body: s, via: F.host }, true);
      pushes();
      if (k === "timers") { if (is) clocks(); return; } if (!is) return; if (k === "slide" && (my.got > 1 || first)) F.proven = true; F.neu.add(k); news();
    }

    /* ---- and asked all the same ---- */
    const soon = (ms) => { if (F.shut) return; clearTimeout(F.roundT); if (F.on) { F.hurry = true; return; } F.roundT = setTimeout(round, ms); };
    async function round() {
      if (F.shut || F.on) return; F.on = true; F.hurry = false; const t0 = Date.now(), ks = ["slide", "layers", "index"].concat(wants() ? ["timers"] : []), as = await Promise.all(ks.map(ask)); if (F.shut) return;
      const s = as[0]; let is = false;
      if (s.code !== 200) { down(s); if (!s.code) { F.push = false; } }
      else {
        const back = F.up !== true; F.up = true; F.took = Math.round(F.took ? F.took * .8 + s.ms * .2 : s.ms); if (back) { F.no = 0; F.beatT = Date.now(); }
        // the change that was found by asking last time, and still hasn't been told: it isn't being told
        if (F.push && Object.keys(F.owe).some((k) => Date.now() - F.owe[k] > 600)) hush();
        ks.forEach((k, i) => { const a = as[i]; if (k === "timers") { if (put(k, a)) clocks(); return; } if (put(k, a)) { if (F.push && !(k === "slide" && hollow())) F.owe[k] = Date.now(); F.neu.add(k); is = true; } });
        if (!F.val.deck) { const d = await ask("deck"); if (F.shut) return; F.deckT = Date.now(); if (put("deck", d)) F.neu.add("deck"); is = true; }
        if (is) news(); else if (back || F.unsure || odd()) { if (!F.first) say(); }
        if (F.host) listenAll();
        // labels and groups that were changed while it is on, and a ProPresenter that has no layers to tell a clear by
        if (Date.now() - F.deckT > (F.push ? 5000 : odd() ? 0 : 2000)) { F.deckT = Date.now(); ask("deck").then((d) => { if (!F.shut && put("deck", d)) { F.neu.add("deck"); news(); } }); }
      }
      F.on = false; const ms = Math.max(80, F.ms), used = Date.now() - t0; soon(F.hurry ? 0 : F.up === false ? 500 : F.push && !odd() ? (F.proven ? FEED_CHECK_MS : Math.max(200, ms)) : Math.max(ms / 2, ms - used));
    }
    F.beat = setInterval(() => { if (F.up) { const s = line({ type: "pp", at, beat: 1, push: F.push, ask: F.took }); F.who.forEach((w) => put1(w, s)); } if (!F.who.size && Date.now() - F.left > FEED_LEAVE_MS) F.close(); }, FEED_BEAT_MS); if (F.beat.unref) F.beat.unref();
    F.close = () => { if (F.shut) return; F.shut = true; feeds.delete(at); clearInterval(F.beat); clearTimeout(F.roundT); clearTimeout(F.stepT); clearTimeout(F.listenT); Object.keys(F.str).forEach((k) => { try { F.str[k].q.destroy(); } catch (e) {} }); agent.destroy(); };
    F.join = (res, ms, timers) => { const w = { res, ms, timers, dv: -1 }; F.who.add(w); F.ms = Math.min(...[...F.who].map((x) => x.ms)); if (F.val.slide && F.up) { w.dv = F.dv; put1(w, line(Object.assign(state(true), { deck: pack("deck") }))); if (timers && F.val.timers) put1(w, line({ type: "pp", at, timers: pack("timers") })); } if (timers) listen("timers"); return w; };
    F.leave = (w) => { F.who.delete(w); F.left = Date.now(); if (F.who.size) F.ms = Math.min(...[...F.who].map((x) => x.ms)); };
    F.left = Date.now(); soon(0); return F;
  }
  const off = (res) => { const w = res._pp; if (!w) return; res._pp = null; w.F.leave(w.w); };
  return {
    // a page wants to hear about the ProPresenter at this address (none: it doesn't any more)
    watch(q) {
      const n = Number(q.n) || 0, l = o.clients().filter((c) => c._sid && c._sid === q.sid && !(n && c._ppn > n)); if (!l.length) return { ok: false, later: true };        // (n: a page's questions can overtake each other, the last one it asked counts)
      if (n) l.forEach((c) => { c._ppn = n; });
      if (!q.at) { l.forEach(off); return { ok: true }; }
      let t; try { t = new url.URL(String(q.at)); } catch (e) { return { ok: false }; } if (t.protocol !== "http:" || !t.hostname) return { ok: false };
      const at = "http://" + t.hostname.toLowerCase() + ":" + Number(t.port || 80), ms = Math.max(80, Math.min(1000, Number(q.ms) || 200)), timers = q.timers === "1";
      if (!feeds.has(at) && feeds.size >= 4) { const idle = [...feeds.values()].find((f) => !f.who.size); if (!idle) return { ok: false }; idle.close(); }
      const F = feeds.get(at) || open(t); l.forEach((res) => { const w = F.join(res, ms, timers); off(res); res._pp = { F, w }; }); return { ok: true, at, push: F.push };
    },
    off, close() { [...feeds.values()].forEach((f) => f.close()); }, info: () => [...feeds.values()].map((f) => ({ at: f.at, push: f.push, proven: f.proven, who: f.who.size, ask: f.took, seq: f.seq, asked: f.asked, up: f.up }))
  };
}

/* ===== PHONES, TABLETS AND WI-FI SCREENS =====================================================
   The relay only ever listens on this computer (see start()), and that stays so. When the
   operator switches it on (Shows, Remote), a SECOND and much smaller server listens on the
   network, so a phone or an iPad can run Shows and a TV or a tablet can show one of its screens.

   What it will do is the short list in route() below, and nothing else: not the console, not
   /config, /show, /fetch or /pp as this computer's own pages use them, not the Media bin's list.
   - Off until it is switched on. The switch and the devices are kept in remote.json, in the
     app's data folder: this computer's own, never in Shows' data nor in Cloud sync.
   - A device has to be let in first: a six-digit code (or its QR), shown on the computer and
     good only while that box is open there, once. Wrong tries are few, then have to wait.
   - It then has a key of its own (an HttpOnly cookie; only its hash is kept here), for one of
     two things: "control" (what the phone's page can ask, NET_DO in lt.html) or "screen" (look
     at a screen). Removing a device shuts its connections at once.
   - Requests from outside the local network are refused, and so is a name that isn't this
     computer's (DNS rebinding), and a POST from another site's page.
   It is plain http: a browser takes no certificate for an address like 192.168.1.20. Someone
   who can listen in on the same network could copy a key, so it is for the church's own network.

   Actions are not done here. They go to the console (the page that has the shows), as an event
   on the stream it already listens to, and its answer goes back to the phone. One console only:
   the one used last, when there are more. */
const NET_PORT = 7778;
const NET_LOCAL = /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/;
// network cards that aren't the network anyone else is on: VPNs, virtual machines, AirDrop's
const NET_SKIP = /^(utun|awdl|llw|bridge|vmnet|vmenet|vboxnet|docker|br-|veth|tun|tap|wg|zt|ham)|vEthernet|VirtualBox|VMware|Hyper-V|Loopback|Tailscale|ZeroTier|Hamachi/i;
function netAddresses() {
  const out = [];
  try {
    const ifs = os.networkInterfaces();
    Object.keys(ifs).forEach((name) => (ifs[name] || []).forEach((a) => {
      if (!a || a.internal || (a.family !== "IPv4" && a.family !== 4) || /^169\.254\./.test(a.address) || NET_SKIP.test(name)) return;
      const ip = a.address, rank = (/^192\.168\./.test(ip) ? 0 : /^10\./.test(ip) ? 1 : NET_LOCAL.test(ip) ? 2 : 3) * 10 + (/^(en0|wi-?fi|wlan|ethernet)/i.test(name) ? 0 : 1);
      out.push({ ip, name, rank });
    }));
  } catch (e) {}
  return out.sort((a, b) => a.rank - b.rank).map((a) => ({ ip: a.ip, name: a.name }));
}
// what to call a device that has just been let in, by what its browser says it is
function netKind(ua, touch) {
  ua = String(ua || "");
  if (/iPhone|iPod/.test(ua)) return ["phone", "iPhone"];
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touch)) return ["tablet", "iPad"];
  if (/Tizen|Web0S|webOS|SMART-?TV|SmartTV|BRAVIA|\bAFT[A-Z0-9]|GoogleTV|Google TV|Android TV|CrKey|Roku|AppleTV|HbbTV|VIDAA/i.test(ua)) return ["tv", "TV"];
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? ["phone", "Android phone"] : ["tablet", "Android tablet"];
  if (/CrOS/.test(ua)) return ["computer", "Chromebook"];
  if (/Windows/.test(ua)) return ["computer", "Windows computer"];
  if (/Macintosh/.test(ua)) return ["computer", "Mac"];
  return ["computer", "Device"];
}
const NET_LATE = 4000;                             // ms: a tap older than this isn't done any more
const NET_PP = /^\/v1\/(status\/(slide|layers)|presentation\/(active|slide_index)|timers\/current)$/;   // all an output page asks ProPresenter; every one only reads
const NET_CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/* ----- Planning Center: this church's service plans, read only -----------------
   Planning Center gives each account a token of its own: a Client ID (or Application ID) and a Secret, made on
   its site by the person who types them here. They are tried once, then kept in planning.json in
   the app's data folder on this computer. They are never given back to a page, never synced, and
   never sent anywhere but Planning Center's own address (no redirect is followed).
   A page can ask four things: is there a token, the kinds of service, one kind's plans, one plan.
   Every one of them is a GET there: nothing in Planning Center is changed. The fifth is Live: where
   one service is, and the four buttons of its Live page (take control, let go, next item, previous
   item). Those are the only things ever sent that change something, and only when they are pressed. */
const PLAN_URL = "https://api.planningcenteronline.com/services/v2/", PLAN_ID = /^\d{1,20}$/, PLAN_KEY = /^[\x21-\x7e]{8,200}$/;
function createPlanning(o) {
  const base = o.url && /^http:\/\/127\.0\.0\.1:\d+\//.test(o.url) ? o.url : PLAN_URL;      // (the tests' own server)
  const say = (m, status, more) => Object.assign(new Error(m), { status }, more);
  let key;                                 // {id, secret, org, me}, or null: read once. me: who the token is, known once it has taken control
  function saved() {
    if (key !== undefined) return key;
    try { const j = JSON.parse(fs.readFileSync(o.file, "utf8")); key = j && PLAN_KEY.test(j.id) && PLAN_KEY.test(j.secret) ? { id: j.id, secret: j.secret, org: String(j.org || "").slice(0, 200), me: String(j.me || "").slice(0, 200) } : null; }
    catch (e) { key = null; }
    return key;
  }
  async function keep(k) {
    await fs.promises.mkdir(path.dirname(o.file), { recursive: true });
    const tmp = o.file + ".tmp-" + process.pid + "-" + Date.now();
    try { await fs.promises.writeFile(tmp, JSON.stringify(k), { mode: 0o600 }); await takePlace(tmp, o.file); }
    catch (e) { await fs.promises.unlink(tmp).catch(() => {}); throw say(e.code === "ENOSPC" ? "this computer's disk is full" : "it couldn't be kept on this computer", 500); }
    key = k;
  }
  const send = (method, at, k) => new Promise((resolve, reject) => {
    const t = new url.URL(base + at), mod = t.protocol === "https:" ? require("https") : http;
    const rq = mod.request(t, { method, headers: Object.assign({ "User-Agent": "LowerThirdsEngine", Accept: "application/json", Authorization: "Basic " + Buffer.from(k.id + ":" + k.secret).toString("base64") }, method === "POST" ? { "Content-Type": "application/json", "Content-Length": 2 } : null), timeout: 20000 }, (r) => {
      const parts = []; let n = 0;
      r.on("data", (c) => { n += c.length; if (n > 12e6) { rq.destroy(); return reject(say("that plan is bigger than this can read", 502)); } parts.push(c); });
      r.on("aborted", () => reject(say("the answer was cut off", 502))); r.on("error", reject);
      r.on("end", () => {
        const c = r.statusCode;
        if (c === 401) return reject(say("Planning Center doesn't know that Client ID and Secret", 401, { key: true }));
        if (method === "POST" && (c === 403 || c === 409 || c === 422)) return reject(say("Planning Center didn't allow that. Somebody else may have taken control, or this account may not control services", 409));
        if (c === 403) return reject(say("that Planning Center account isn't allowed to see Services", 403));
        if (c === 404) return reject(say("that isn't in Planning Center any more", 404));
        if (c === 429) return reject(say("Planning Center asked for a short wait. Try again in a minute", 429, { wait: Math.min(20, Math.max(1, +r.headers["retry-after"] || 5)) }));
        if (method === "POST" && c > 199 && c < 205) return resolve({});       // what came of it is asked after
        if (c !== 200) return reject(say("Planning Center answered " + c + ". Try again in a minute", 502));
        try { const j = JSON.parse(Buffer.concat(parts).toString("utf8")) || {}; Object.defineProperty(j, "clock", { value: Date.parse(r.headers.date || "") || Date.now() }); resolve(j); } catch (e) { reject(say("Planning Center's answer couldn't be read", 502)); }
      });
    });
    rq.on("timeout", () => rq.destroy(say("Planning Center stopped answering", 504)));
    rq.on("error", (e) => reject(e.status ? e : say(/ENOTFOUND|EAI_AGAIN|ENETUNREACH|ENETDOWN|EHOSTUNREACH/.test(e.code || "") ? "there is no internet connection" : "Planning Center couldn't be reached", 502)));
    rq.end(method === "POST" ? "{}" : undefined);
  });
  // asked to wait, it waits once
  const ask = (at, k, method) => send(method || "GET", at, k).catch((e) => e.wait ? new Promise((r) => setTimeout(r, e.wait * (o.second || 1000))).then(() => send(method || "GET", at, k)) : Promise.reject(e));
  async function all(at, k, most) {        // a list longer than one page
    const data = [], included = [];
    for (let i = 0; i < most; i += 100) {
      const j = await ask(at + (at.includes("?") ? "&" : "?") + "per_page=100&offset=" + i, k), d = Array.isArray(j.data) ? j.data : [];
      data.push(...d); if (Array.isArray(j.included)) included.push(...j.included);
      if (d.length < 100) break;
    }
    return { data, included };
  }
  const str = (v, n) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "").slice(0, n || 300), at = (x) => (x && x.attributes) || {};
  const seq = (v) => (Array.isArray(v) ? v : []).map((x) => str(x, 60).trim()).filter(Boolean).slice(0, 200);
  async function types(k) { const r = await all("service_types?order=sequence", k, 300); return r.data.filter((x) => PLAN_ID.test(x.id) && !at(x).archived_at && !at(x).deleted_at).map((x) => ({ id: String(x.id), name: str(at(x).name) || "Services" })); }
  async function plans(k, type, past) {
    const j = await ask("service_types/" + type + "/plans?per_page=" + (past ? 25 : 50) + "&filter=" + (past ? "past&order=-sort_date" : "future&order=sort_date"), k);
    return (Array.isArray(j.data) ? j.data : []).filter((x) => PLAN_ID.test(x.id)).map((x) => ({ id: String(x.id), dates: str(at(x).dates), at: str(at(x).sort_date, 40), title: str(at(x).title), series: str(at(x).series_title), items: +at(x).items_count || 0 }));
  }
  async function plan(k, type, id) {
    const where = "service_types/" + type + "/plans/" + id, [head, r] = await Promise.all([ask(where, k), all(where + "/items?include=song,arrangement", k, 500)]);
    const has = new Map(r.included.map((x) => [x.type + ":" + x.id, x])), of = (x, rel, kind) => { const d = x.relationships && x.relationships[rel] && x.relationships[rel].data; return d ? has.get(kind + ":" + d.id) : null; };
    const h = at(head.data);
    return { id, type, dates: str(h.dates), at: str(h.sort_date, 40), title: str(h.title), series: str(h.series_title), items: r.data.filter((x) => PLAN_ID.test(x.id)).sort((a, b) => (+at(a).sequence || 0) - (+at(b).sequence || 0)).map((x) => {
      const a = at(x), s = of(x, "song", "Song"), v = of(x, "arrangement", "Arrangement"), own = seq(a.custom_arrangement_sequence);
      return { id: String(x.id), kind: /^(song|header|media|item)$/.test(a.item_type) ? a.item_type : "item", title: str(a.title), when: /^(pre|post)$/.test(a.service_position) ? a.service_position : "", secs: Math.max(0, +a.length || 0), about: str(a.description, 2000),
        song: s ? { id: String(s.id), title: str(at(s).title), author: str(at(s).author, 1000), ccli: str(at(s).ccli_number, 20).replace(/\D/g, ""), copyright: str(at(s).copyright, 1000) } : null,
        words: v ? { id: String(v.id), name: str(at(v).name), lyrics: str(at(v).lyrics, 60000), chart: str(at(v).chord_chart, 60000), key: str(at(v).chord_chart_key, 12), play: str(a.key_name, 12), order: own.length ? own : seq(at(v).sequence) } : null }; }) };
  }
  /* Live: which item the service is on, since when, and who moves it along. A plan's items and times
     are kept half a minute; where it is, is asked every time. */
  const held = new Map(), name = (x) => str(at(x).full_name) || [str(at(x).first_name, 60), str(at(x).last_name, 60)].filter(Boolean).join(" ");
  function parts(k, where) {
    const h = held.get(where); if (h && Date.now() - h.at < 30 * (o.second || 1000)) return h.got;
    const got = Promise.all([all(where + "/items", k, 500), ask(where + "/plan_times?per_page=100", k)]); held.clear(); held.set(where, { at: Date.now(), got }); got.catch(() => held.delete(where)); return got;
  }
  let turn = Promise.resolve(), was = null;               // presses go one after another; was: {of, mine, at} as last seen
  async function where(k, type, id) {
    const pl = "service_types/" + type + "/plans/" + id, [j, [l, times]] = await Promise.all([ask(pl + "/live?include=controller,current_item_time", k), parts(k, pl)]);
    const inc = Array.isArray(j.included) ? j.included : [], rel = (n) => { const r = j.data && j.data.relationships && j.data.relationships[n]; return r && r.data ? String(r.data.id) : ""; };
    const one = (n, kind) => { const i = rel(n), all = inc.filter((x) => x.type === kind); return (i ? all.find((x) => String(x.id) === i) : all[0]) || null; };
    const c = one("controller", "Person"), link = str(j.data && j.data.links && j.data.links.controller, 200), by = c ? String(c.id) : rel("controller") || (/\/people\/(\d+)/.exec(link) || [])[1] || link, it = one("current_item_time", "ItemTime"), a = at(j.data), off = Date.now() - j.clock, when = (v) => { const t = Date.parse(v || ""); return t ? t + off : 0; };
    const items = l.data.filter((x) => PLAN_ID.test(x.id)).sort((x, y) => (+at(x).sequence || 0) - (+at(y).sequence || 0)).map((x) => ({ id: String(x.id), kind: /^(song|header|media|item)$/.test(at(x).item_type) ? at(x).item_type : "item", title: str(at(x).title), secs: Math.max(0, +at(x).length || 0), when: /^(pre|post)$/.test(at(x).service_position) ? at(x).service_position : "", key: str(at(x).key_name, 12) }));
    const on = it && it.relationships && it.relationships.item && it.relationships.item.data ? String(it.relationships.item.data.id) : "", cur = items.findIndex((x) => x.id === on), n = items[cur] || null;
    // when it is meant to be done, by the service's own times: this item, and this item if the service is to end on time
    const st = (Array.isArray(times.data) ? times.data : []).filter((x) => at(x).starts_at && (!at(x).time_type || at(x).time_type === "service")), pt = it && it.relationships && it.relationships.plan_time && it.relationships.plan_time.data ? String(it.relationships.plan_time.data.id) : "";
    const T = st.find((x) => String(x.id) === pt) || st.slice().sort((x, y) => Math.abs(Date.parse(at(x).starts_at) - j.clock) - Math.abs(Date.parse(at(y).starts_at) - j.clock))[0], go = T ? when(at(T).starts_at) : 0, sum = (f) => items.reduce((s, x, i) => s + (x.kind !== "header" && f(x, i) ? x.secs * 1000 : 0), 0), end = T ? when(at(T).ends_at) || go + sum((x) => !x.when) : 0;
    const due = !n || !go ? 0 : n.when === "pre" ? go - sum((x, i) => x.when === "pre" && i > cur) : n.when === "post" ? end + sum((x, i) => x.when === "post" && i <= cur) : go + sum((x, i) => !x.when && i <= cur), last = !n || !go ? 0 : n.when ? due : end - sum((x, i) => !x.when && i > cur);
    // Planning Center doesn't say what its can_control means, so it isn't gone by: it is us when it is who control went to when we took it
    const mine = !!by && by === k.me; was = { of: pl, mine, at: Date.now() };
    return { title: str(a.title), series: str(a.series_title), dates: str(a.dates), can: a.can_take_control !== false || mine, mine, by, who: c ? name(c) : "", at: n ? n.id : "", end: !!it && !n, since: n && it ? when(at(it).live_start_at) : 0, starts: go, due, last, items };
  }
  async function press(k, type, id, act) {
    const of = "service_types/" + type + "/plans/" + id, L = of + "/live/", flip = () => ask(L + "toggle_control", k, "POST").then(() => where(k, type, id));
    if (act === "next" || act === "prev") { if (!was || was.of !== of || Date.now() - was.at > 8000) await where(k, type, id); if (!was.mine) throw say("take control first", 409); await ask(L + (act === "next" ? "go_to_next_item" : "go_to_previous_item"), k, "POST"); return where(k, type, id); }
    let v = await where(k, type, id); if (act === "release") return v.mine ? flip() : v; if (v.mine) return v;
    // there is one switch: pressed while somebody else has it, it may only let theirs go, so then it is pressed once more
    const other = v.by; let free = !other; for (let i = 0; i < 2; i++) { v = await flip(); if (v.by) break; free = true; }
    if (!v.by || (v.by === other && !free)) throw say("Planning Center didn't give control", 409);
    if (k.me !== v.by) { k.me = v.by; if (key === k) await keep(k).catch(() => {}); }
    v.mine = true; was = { of, mine: true, at: Date.now() }; return v;
  }
  function handle(req, res, p, gate) {
    if (p !== "/planning" && p.indexOf("/planning/") !== 0) return false;
    const json = (code, obj) => { gate.cors(res, req); res.writeHead(code, { "Content-Type": "application/json", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" }); res.end(JSON.stringify(obj)); return true; };
    if (!gate.allowed(req)) { gate.deny(res, "cross-origin use of Planning Center"); return true; }
    const fail = (e) => { if (e.key && p !== "/planning") return json(401, { ok: false, key: true, error: e.message }); json(e.status || 500, { ok: false, error: e.status ? e.message : "something went wrong" }); };
    if (p === "/planning" && req.method === "GET") { const k = saved(); return json(200, { ok: true, on: !!k, org: k ? k.org : "" }); }
    if (p === "/planning" && req.method === "DELETE") { fs.promises.unlink(o.file).catch((e) => { if (e.code !== "ENOENT") throw say("it couldn't be taken off this computer", 500); }).then(() => { key = null; was = null; held.clear(); json(200, { ok: true }); }).catch(fail); return true; }
    const read = (then) => { const parts = []; let n = 0, over = false;
      req.on("data", (c) => { n += c.length; if (n > 4096) { if (!over) { over = true; parts.length = 0; json(413, { ok: false, error: "too long" }); } return; } parts.push(c); });
      req.on("end", () => { if (over) return; let b; try { b = JSON.parse(Buffer.concat(parts).toString("utf8")); } catch (e) { b = null; } if (!b || typeof b !== "object") return json(400, { ok: false, error: "bad request" }); then(b); }); return true; };
    if (p === "/planning/live" && req.method === "POST") return read((b) => { const k = saved(), type = String(b.type || ""), id = String(b.id || ""), act = String(b.do || "");
      if (!k) return json(401, { ok: false, key: true, error: "Planning Center isn't connected on this computer" }); if (!PLAN_ID.test(type) || !PLAN_ID.test(id) || !/^(take|release|next|prev)$/.test(act)) return json(400, { ok: false, error: "bad request" });
      const did = turn.then(() => press(k, type, id, act)); turn = did.catch(() => {}); did.then((x) => json(200, { ok: true, live: x })).catch(fail); });
    if (p === "/planning" && req.method === "POST") {
      return read((b) => {
        const k = { id: String((b && b.id) || "").trim(), secret: String((b && b.secret) || "").trim(), org: "", me: "" };
        if (!PLAN_KEY.test(k.id) || !PLAN_KEY.test(k.secret)) return json(400, { ok: false, error: "that doesn't look like a Client ID and a Secret. Copy each one whole" });
        ask("", k).then((j) => { k.org = str(at(j.data).name); return keep(k); }).then(() => { was = null; held.clear(); json(200, { ok: true, on: true, org: k.org }); }).catch(fail);
      });
    }
    const m = /^\/planning\/(types|plans|plan|live)$/.exec(p); if (!m) return json(404, { ok: false, error: "not found" });
    if (req.method !== "GET") return json(405, { ok: false, error: "GET only" });
    const k = saved(), q = url.parse(req.url, true).query, type = String(q.type || ""), id = String(q.id || "");
    if (!k) return json(401, { ok: false, key: true, error: "Planning Center isn't connected on this computer" });
    if ((m[1] !== "types" && !PLAN_ID.test(type)) || (/^(plan|live)$/.test(m[1]) && !PLAN_ID.test(id))) return json(400, { ok: false, error: "bad request" });
    (m[1] === "live" ? turn.then(() => where(k, type, id)).then((x) => ({ live: x })) : m[1] === "types" ? types(k).then((l) => ({ types: l })) : m[1] === "plans" ? plans(k, type, q.past === "1").then((l) => ({ plans: l })) : plan(k, type, id).then((x) => ({ plan: x }))).then((x) => json(200, Object.assign({ ok: true }, x))).catch(fail);
    return true;
  }
  return { handle };
}

/* o: file (remote.json), page (the phone's page), host (what to listen on), route (the relay's own
   answers, for the few things a screen loads), readHtml, buildId, port() of the relay, program(),
   show(), consoles() (their open event streams) */
function createNet(o) {
  const cr = require("crypto"), zlib = require("zlib");
  const st = { on: false, port: NET_PORT, devices: [] };
  let srv = null, err = "", tries = 0, again = null, shut = false, loaded = false, pair = null;
  let doc = null, live = null, askN = 0, tellT = null, saveT = null;
  const socks = new Set(), open = new Set();       // open: {d, res, phone} - a page of a device that is listening
  const asks = new Map(), bad = new Map(); let badAll = [];
  const hash = (s) => cr.createHash("sha256").update(String(s)).digest("hex");
  const str = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
  const okPort = (p) => { p = Number(p); return p === Math.floor(p) && p >= 1024 && p <= 65535 && p !== o.port() ? p : 0; };

  function load() {
    if (loaded) return; loaded = true;
    try {
      const j = JSON.parse(fs.readFileSync(o.file, "utf8"));
      st.on = j.on === true; st.port = okPort(j.port) || NET_PORT;
      st.devices = (Array.isArray(j.devices) ? j.devices : []).filter((d) => d && /^[0-9a-f]{64}$/.test(d.hash) && /^[0-9a-f]{12}$/.test(d.id)).slice(0, 60)
        .map((d) => ({ id: d.id, hash: d.hash, name: str(d.name, 40) || "Device", kind: str(d.kind, 12), role: /^(screen|link)$/.test(d.role) ? d.role : "control", screen: str(d.screen, 40), at: +d.at || 0, seen: +d.seen || 0 }));
    } catch (e) {}
  }
  function save() {
    clearTimeout(saveT); saveT = null;
    try {
      fs.mkdirSync(path.dirname(o.file), { recursive: true });
      const tmp = o.file + ".tmp"; fs.writeFileSync(tmp, JSON.stringify(Object.assign({ v: 1 }, st)), { mode: 0o600 }); fs.renameSync(tmp, o.file);
    } catch (e) { console.error("[remote] can't be saved: " + ((e && e.message) || e)); }
  }
  const saveSoon = () => { if (!saveT) { saveT = setTimeout(save, 30000); if (saveT.unref) saveT.unref(); } };       // only when it was last here

  /* ---- what the console is told ---- */
  function info() {
    load();
    if (pair && Date.now() > pair.till) pair = null;
    const here = o.host && o.host !== "0.0.0.0" ? [{ ip: o.host, name: "" }] : netAddresses();
    return { ok: true, on: st.on, up: !!(srv && srv.listening), port: st.port, error: err, addresses: here, name: os.hostname().replace(/\.local$/i, ""),
      devices: st.devices.map((d) => ({ id: d.id, name: d.name, kind: d.kind, role: d.role, screen: d.screen, at: d.at, seen: d.seen, on: [...open].some((c) => c.d === d) })),
      pair: pair ? { code: pair.code, role: pair.role, screen: pair.screen } : null };
  }
  const me = () => o.name || os.hostname().replace(/\.local$/i, "") || "Computer";
  const toConsole = (c, m) => { try { c.write("data: " + JSON.stringify(m) + "\n\n"); } catch (e) {} };
  function tell() { if (tellT || shut) return; tellT = setTimeout(() => { tellT = null; const m = { type: "netinfo", info: info() }; o.consoles().forEach((c) => toConsole(c, m)); }, 30); }

  /* ---- listening ---- */
  function start() {
    clearTimeout(again); again = null; if (srv || shut || !st.on) return;
    const s = srv = http.createServer({ connectionsCheckingInterval: 4000 }, (req, res) => {
      try { route(req, res); }
      catch (e) { console.error("[remote] " + req.method + " " + String(req.url).slice(0, 120) + ":", (e && e.message) || e); try { if (!res.headersSent) json(res, 500, { ok: false, error: "error" }); else res.end(); } catch (x) {} }
    });
    s.maxConnections = 600; s.headersTimeout = 10000; s.requestTimeout = 20000;
    s.on("connection", (c) => { c._ip = String(c.remoteAddress || ""); socks.add(c); c.on("close", () => socks.delete(c)); c.on("error", () => {}); room(c._ip); });
    s.on("clientError", (e, c) => { try { c.destroy(); } catch (x) {} });
    s.on("error", (e) => { if (srv !== s) return; srv = null; err = (e && e.code) || "ERROR";
      if (err === "EADDRINUSE" && tries++ < 3) { again = setTimeout(start, 1500); if (again.unref) again.unref(); }       // the app that is closing still has it
      tell(); });
    s.listen(st.port, o.host || "0.0.0.0", () => { err = ""; tries = 0; tell(); });
  }
  // Whoever only holds lines open doesn't keep the others out: past 40 from one address, or 240 in
  // all, the oldest line that isn't a let-in device's (c._ok, set in route) makes room.
  function room(ip) {
    const idle = (l) => l.filter((c) => !c._ok).slice(0, 1).forEach((c) => { socks.delete(c); try { c.destroy(); } catch (e) {} });
    const same = [...socks].filter((c) => c._ip === ip); if (same.length > 40) idle(same); if (socks.size > 240) idle([...socks]);
  }
  function stop() {
    clearTimeout(again); again = null; err = ""; tries = 0; pair = null; const s = srv; srv = null;
    [...open].forEach((c) => bye(c, c.link)); if (!s) return;       // (a computer in step isn't removed: it comes back when this is on again)
    const mine = [...socks]; try { s.close(); } catch (e) {}
    setTimeout(() => mine.forEach((c) => { try { c.destroy(); } catch (e) {} }), 150);
  }
  // a page is told it is shown the door: a screen goes black instead of standing still on its last picture
  function bye(c, again) { open.delete(c); try { if (!again) c.res.write("data: " + JSON.stringify({ type: "gone" }) + "\n\n"); c.res.end(); } catch (e) {} }
  // to the computers in step with this one; not: the one it came from
  const toLinks = (m, from, not) => { const s = "data: " + JSON.stringify({ type: "link", from, m }) + "\n\n"; open.forEach((c) => { if (c.link && c.d !== not) try { c.res.write(s); } catch (e) {} }); };

  /* ---- pairing ---- */
  const newPair = (role, screen) => ({ code: String(cr.randomInt(0, 1000000)).padStart(6, "0"), role, screen, wrong: 0, made: Date.now(), till: Date.now() + 75000 });
  function askPair(role, screen) {
    role = /^(screen|link)$/.test(role) ? role : "control"; screen = role === "screen" ? str(screen, 40).replace(/[^a-z0-9_-]/gi, "") || "main" : "";
    if (!pair || pair.role !== role || pair.screen !== screen || Date.now() > pair.till || Date.now() - pair.made > 600000) pair = newPair(role, screen);
    else pair.till = Date.now() + 75000;
  }
  function letIn(b, req, res) {
    const ip = plain(req), now = Date.now(), f = bad.get(ip);
    badAll = badAll.filter((t) => now - t < 60000); if (f && now - f.t > 60000) bad.delete(ip);
    if ((bad.get(ip) || { n: 0 }).n >= 5 || badAll.length >= 40) return json(res, 429, { ok: false, error: "wait" });
    if (!pair || now > pair.till) { pair = null; return json(res, 403, { ok: false, error: "closed" }); }
    const code = /^(string|number)$/.test(typeof b.code) ? String(b.code).replace(/\D/g, "") : "";
    if (code === pair.code && (b.link === true) !== (pair.role === "link")) return json(res, 403, { ok: false, error: "other" });       // a computer's numbers in a phone, or the other way round
    if (code !== pair.code) {
      const w = bad.get(ip) || { n: 0, t: 0 }; w.n++; w.t = now; bad.set(ip, w); badAll.push(now);
      if (++pair.wrong >= 10) { pair = newPair(pair.role, pair.screen); tell(); }
      return json(res, 403, { ok: false, error: "code" });
    }
    bad.delete(ip);
    const key = cr.randomBytes(32).toString("base64url"), [kind, base] = pair.role === "link" ? ["computer", str(b.name, 40) || "Computer"] : netKind(req.headers["user-agent"], !!(b && b.touch)), was = device(req);
    if (was) forget(was);                       // the same browser again, for something else
    if (pair.role === "link") st.devices.filter((d) => d.role === "link" && d.name === base).forEach(forget);       // the same computer, joined again
    let name = base, i = 2; while (st.devices.some((d) => d.name === name)) name = base + " " + i++;
    const d = { id: cr.randomBytes(6).toString("hex"), hash: hash(key), name, kind, role: pair.role, screen: pair.screen, at: now, seen: now };
    st.devices.push(d);
    while (st.devices.length > 60) forget(st.devices.filter((x) => x !== d && ![...open].some((c) => c.d === x)).sort((a, b2) => a.seen - b2.seen)[0] || st.devices[0]);       // the one that was here longest ago, not one that is here now
    pair = newPair(pair.role, pair.screen);     // one code, one device: the next one is on the computer already
    save(); tell();
    res.setHeader("Set-Cookie", "lt_dev=" + key + "; Path=/; HttpOnly; SameSite=Strict; Max-Age=34560000");
    json(res, 200, { ok: true, role: d.role, screen: d.screen, name: d.name, ...(d.role === "link" ? { host: me() } : {}) });
  }
  function forget(d) { st.devices = st.devices.filter((x) => x !== d); [...open].filter((c) => c.d === d).forEach((c) => bye(c)); }
  function device(req) {
    const m = /(?:^|;\s*)lt_dev=([A-Za-z0-9_-]{43})(?:;|$)/.exec(String(req.headers.cookie || "")); if (!m) return null;
    const h = hash(m[1]); return st.devices.find((d) => d.hash === h) || null;
  }

  /* ---- answers ---- */
  function json(res, code, obj) { if (res.writableEnded || res.destroyed) return; res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(obj)); }
  const plain = (req) => String((req.socket && req.socket.remoteAddress) || "").replace(/^::ffff:/i, "");
  function hostOk(req) {
    const h = String(req.headers.host || "").toLowerCase().replace(/:\d+$/, ""), me = os.hostname().toLowerCase();
    return h === "localhost" || h === "127.0.0.1" || h === me || h === me.replace(/\.local$/, "") + ".local" || ownAddresses().has(h) || netAddresses().some((a) => a.ip === h);
  }
  function sameSite(req) {
    const og = String(req.headers.origin || ""), s = req.headers["sec-fetch-site"] || "";
    if (og) { try { return new url.URL(og).host === String(req.headers.host || "").toLowerCase(); } catch (e) { return false; } }
    return !s || s === "same-origin";
  }
  function body(req, res, max, cb) {
    if (!/^application\/json\b/i.test(String(req.headers["content-type"] || ""))) { req.resume(); return json(res, 415, { ok: false, error: "json only" }); }
    const chunks = []; let len = 0, big = false;
    req.on("data", (c) => { len += c.length; if (len > max) { big = true; chunks.length = 0; } else chunks.push(c); });
    req.on("aborted", () => {});
    req.on("end", () => { if (big) return json(res, 413, { ok: false, error: "too large" }); let b = null; try { b = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch (e) {}
      if (!b || typeof b !== "object" || Array.isArray(b)) return json(res, 400, { ok: false, error: "bad json" });
      try { cb(b); } catch (e) { console.error("[remote] " + req.url + ":", (e && e.message) || e); json(res, 500, { ok: false, error: "error" }); } });
  }
  // handed on to the relay as if this computer had asked: only for what route() lets through
  function own(req, res, to) { req.headers.host = "127.0.0.1"; delete req.headers.origin; delete req.headers["sec-fetch-site"]; if (to) req.url = to; return o.route(req, res); }

  let _page = null, _pageAt = 0, _gz = { id: "", buf: null };
  function sendOutput(req, res) {
    const h = Object.assign({}, OUTPUT_HEADERS), html = o.readHtml();
    if (!/\bgzip\b/.test(String(req.headers["accept-encoding"] || ""))) { res.writeHead(200, h); return res.end(html); }
    const id = o.buildId(); if (_gz.id !== id || !_gz.buf) _gz = { id, buf: zlib.gzipSync(html) };       // a quarter of the size, over Wi-Fi
    res.writeHead(200, Object.assign(h, { "Content-Encoding": "gzip", "Vary": "Accept-Encoding" })); res.end(_gz.buf);
  }
  /* The files on this computer that the look or the show on air has as a picture or a video
     (mediaSrc, src), and no others. Not by a path among the words: a phone can type those. */
  const named = new WeakMap(), onAir = () => [o.program(), o.show()].concat(o.looks ? o.looks() : []);      // looks: Builder's, that a screen or a slide is drawn with
  function usesMedia(src) {
    return onAir().some((x) => { if (!x) return false; let s = named.get(x);
      if (!s) { s = new Set(); JSON.stringify(x, (k, v) => { const m = typeof v === "string" && /^(mediaSrc|src)$/.test(k) && /^\/media\?src=([^&#]+)$/.exec(v); if (m) try { s.add(decodeURIComponent(m[1])); } catch (e) {} return v; }); named.set(x, s); }
      return s.has(src); });
  }
  const wins = new WeakMap();
  function usesWin(id) { return onAir().some((x) => { if (!x) return false; let s = wins.get(x); if (!s) { s = new Set(JSON.stringify(x, (k, v) => (k === "themes" && !x.slide && !x.ann ? null : v)).match(/input:win:[a-z0-9]{6,20}/g) || []); wins.set(x, s); } return s.has("input:win:" + id); }); }
  const webs = new WeakMap();
  function usesWeb(id) { return onAir().some((x) => { if (!x) return false; let s = webs.get(x); if (!s) { s = new Set(JSON.stringify(x, (k, v) => (k === "themes" && !x.slide && !x.ann ? null : v)).match(/input:web:[a-z0-9]{4,40}/gi) || []); webs.set(x, s); } return s.has("input:web:" + id); }); }
  /* ProPresenter, for a screen: each asks five times a second, as every output page does. The same
     question from several screens is asked once, and its answer is good for 150 ms. */
  const pps = new Map();
  const ppOurs = (at) => { const c = (o.program() || {}).conn || {}; let t; try { t = new url.URL(String(at)); } catch (e) { return false; } return t.protocol === "http:" && !!c.host && t.hostname.toLowerCase() === String(c.host).trim().toLowerCase() && Number(t.port || 80) === Number(c.port || 80); };
  function askPP(target, res) {
    const c = (o.program() || {}).conn || {}; let t; try { t = new url.URL(String(target || "")); } catch (e) { return json(res, 400, { error: "bad target" }); }
    if (t.protocol !== "http:" || !c.host || t.hostname.toLowerCase() !== String(c.host).trim().toLowerCase() || Number(t.port || 80) !== Number(c.port || 80) || !NET_PP.test(t.pathname) || t.search) return json(res, 403, { error: "forbidden" });
    let e = pps.get(t.href); const put = (r) => { if (r.destroyed || r.writableEnded) return; const h = { "Content-Type": "application/json", "Cache-Control": "no-store" }; if (e.who) h["X-LT-PP"] = e.who; r.writeHead(e.code, h); r.end(e.body); };
    if (e && e.wait) { e.wait.push(res); return; }
    if (e && Date.now() - e.t < 150) return put(res);
    e = { wait: [res], t: 0, code: 502, body: JSON.stringify({ error: "pp unreachable", tried: [] }), who: "" }; pps.set(t.href, e);
    const done = () => { if (!e.wait) return; const w = e.wait; e.wait = null; e.t = Date.now(); w.forEach(put); if (pps.size > 20) pps.delete(pps.keys().next().value); };
    const q = http.get({ host: "127.0.0.1", port: o.port(), path: "/pp?target=" + encodeURIComponent(t.href), timeout: 7000 }, (x) => {
      const b = []; let n = 0; x.on("data", (d) => { n += d.length; if (n > 8e6) { q.destroy(); done(); } else b.push(d); }); x.on("error", done);
      x.on("end", () => { e.code = x.statusCode || 502; e.body = Buffer.concat(b); e.who = x.headers["x-lt-pp"] || ""; done(); }); });
    q.on("timeout", () => { q.destroy(); done(); }); q.on("error", done);
  }

  /* ---- the console that has the shows ---- */
  const hostOf = () => o.consoles().filter((c) => c._netAt).sort((a, b) => b._netAt - a._netAt)[0] || null;
  let hostWas = null;
  const toPhones = (m) => { const s = "data: " + JSON.stringify(m) + "\n\n"; open.forEach((c) => { if (c.phone) try { c.res.write(s); } catch (e) {} }); };
  function state(b) {
    const c = o.consoles().find((x) => x._sid && x._sid === b.sid); if (!c) return { ok: false, host: false };
    // used: when somebody last worked in that window (it keeps that over a reload). One that only opened doesn't take over from the one in use
    if (b.used > 0) c._netAt = Math.max(c._netAt || 0, Math.min(Date.now(), +b.used)); else if (b.claim) c._netAt = Date.now(); else if (!c._netAt) c._netAt = hostOf() ? 1 : Date.now();
    if (hostOf() !== c) return { ok: true, host: false };
    if (hostWas !== c) { hostWas = c; doc = live = null; }
    if (b.doc) { doc = b.doc; toPhones({ type: "doc", doc }); } if (b.live) { live = b.live; toPhones({ type: "live", live: Object.assign({}, live, { now: Date.now() }) }); }
    return { ok: true, host: true, need: !doc || !live };
  }
  // a console went: another one takes over, or the phones say so
  function left(c) { if (c !== hostWas) return; hostWas = doc = live = null; toPhones({ type: "host", on: false }); o.consoles().forEach((x) => toConsole(x, { type: "netneed" })); }
  function done(b) { const a = asks.get(Number(b.id)); if (!a) return; asks.delete(Number(b.id)); clearTimeout(a.t); json(a.res, 200, { ok: !b.err, error: b.err ? str(b.err, 300) : "", data: b.data === undefined ? null : b.data }); }
  function ask(d, b, res) {
    const now = Date.now(); d.asked = (d.asked || []).filter((t) => now - t < 1000); if (d.asked.length >= 30) return json(res, 429, { ok: false, error: "wait" }); d.asked.push(now);
    const c = hostOf(); if (!c || !doc) return json(res, 503, { ok: false, error: "nohost" });
    // tapped a while ago (the Wi-Fi stood still, or the console did): by now it could be the wrong slide. The console asks the same (shNetGot)
    if (typeof b.t === "number" && now - b.t > NET_LATE) return json(res, 409, { ok: false, error: "late" });
    const id = ++askN; asks.set(id, { res, t: setTimeout(() => { asks.delete(id); json(res, 504, { ok: false, error: "slow" }); }, NET_LATE + 500) });
    toConsole(c, { type: "net", id, from: d.name, cmd: b });
  }
  function listen(d, req, res, phone, link) {
    const c = { d, res, phone, link }; open.add(c); tell();
    const ping = setInterval(() => { try { res.write("data: " + JSON.stringify({ type: "ping", now: Date.now() }) + "\n\n"); } catch (e) {} }, o.ping || 8000);       // one that hears nothing for 20 s knows its line is dead
    req.on("close", () => { clearInterval(ping); if (open.delete(c)) { d.seen = Date.now(); saveSoon(); } tell(); });
  }

  /* ---- THE WHOLE LIST of what a device on the network can ask for ---- */
  function route(req, res) {
    const ip = plain(req), get = req.method === "GET", post = req.method === "POST";
    res.setHeader("X-Content-Type-Options", "nosniff"); res.setHeader("Referrer-Policy", "no-referrer");
    if (!NET_LOCAL.test(ip) && !ownAddresses().has(ip)) return json(res, 403, { ok: false, error: "forbidden" });
    if (!hostOk(req)) return json(res, 403, { ok: false, error: "forbidden" });
    if (!get && !post && req.method !== "HEAD") return json(res, 405, { ok: false, error: "not allowed" });
    if (post && !sameSite(req)) { req.resume(); return json(res, 403, { ok: false, error: "forbidden" }); }
    let u; try { u = url.parse(req.url, true); } catch (e) { return json(res, 400, { ok: false, error: "bad request" }); }
    const p = u.pathname;
    // for anyone: the page that asks for the code, and the code
    if (get && p === "/") {
      if (!_page || Date.now() - _pageAt > 2000) { try { _page = fs.readFileSync(o.page); _pageAt = Date.now(); } catch (e) { return json(res, 500, { ok: false, error: "the page is missing" }); } }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": NET_CSP, "X-Frame-Options": "DENY" }); return res.end(_page);
    }
    if (post && p === "/pair") return body(req, res, 1024, (b) => letIn(b, req, res));
    const d = device(req);
    if (!d && get && /^\/output\/?$/.test(p)) { res.writeHead(302, { Location: "/", "Cache-Control": "no-store" }); return res.end(); }       // a bookmark of a screen that was removed: to the numbers
    if (!d) { req.resume(); return json(res, 401, { ok: false, error: "pair" }); }
    req.socket._ok = true;
    if (get && p === "/me") return json(res, 200, { ok: true, role: d.role, screen: d.screen, name: d.name });
    if (post && p === "/leave") { req.resume(); forget(d); save(); tell(); res.setHeader("Set-Cookie", "lt_dev=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0"); return json(res, 200, { ok: true }); }
    // one that runs Shows
    if (d.role === "control") {
      if (post && p === "/do") return body(req, res, 8192, (b) => ask(d, b, res));
      if (get && p === "/live") {
        res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "Connection": "keep-alive" });
        const say = (m) => res.write("data: " + JSON.stringify(m) + "\n\n"); res.write("retry: 1500\n\n"); say({ type: "hello", name: d.name, build: o.buildId(), now: Date.now() });
        if (doc && live) { say({ type: "doc", doc }); say({ type: "live", live: Object.assign({}, live, { now: Date.now() }) }); } else say({ type: "host", on: false });
        listen(d, req, res, true); if (!doc) o.consoles().forEach((x) => toConsole(x, { type: "netneed" })); return;
      }
    }
    // another computer that runs Shows too, in step with this one (createLink): it hears what is done here, and says what is done there. Nothing else
    if (d.role === "link") {
      if (post && p === "/link") return body(req, res, LINK_MAX, (b) => { json(res, 200, { ok: true }); o.linked(b.m, d.name, d); });
      if (get && p === "/link") { [...open].filter((c) => c.d === d).forEach((c) => bye(c, true)); res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "Connection": "keep-alive" });
        res.write("data: " + JSON.stringify({ type: "hello", name: me() }) + "\n\n"); listen(d, req, res, false, true); return o.linkup(d.name); }
      req.resume(); return json(res, 404, { ok: false, error: "not found" });
    }
    // a screen, and what it loads
    if (get && (p === "/output" || p === "/output/")) return sendOutput(req, res);
    if (get && p === "/events") { const sid = /^[A-Za-z0-9]{4,32}$/.test(String(u.query.sid || "")) ? u.query.sid : ""; listen(d, req, res, false); own(req, res, "/events?role=output&via=net&sid=" + sid + (/^[a-z0-9_-]{1,40}$/i.test(String(d.screen || "")) && d.role === "screen" ? "&screen=" + d.screen : ""));
      if (d.role === "screen") res.write("data: " + JSON.stringify({ type: "screen", screen: d.screen }) + "\n\n"); return; }       // it may have been given another one while it was away
    if (post && p === "/presence") return own(req, res, "/presence");
    if (get && p === "/pp") return askPP(u.query.target, res);
    if (get && p === "/pp/watch") { if (u.query.at && !ppOurs(u.query.at)) return json(res, 403, { error: "forbidden" }); return own(req, res); }
    if (get && p === "/fetch") { const f = String(u.query.target || ""); return [o.program()].concat(o.looks ? o.looks() : []).some((c) => { const l = (((c || {}).data) || {}).sources; return Array.isArray(l) && l.some((x) => x && x.url === f); }) ? own(req, res) : json(res, 403, { ok: false, error: "forbidden" }); }
    if (get && (p === "/pp/find" || p === "/pp/thumb")) { const c = (o.program() || {}).conn || {}; let t = null; try { t = p === "/pp/thumb" ? new url.URL(String(u.query.at || "")) : null; } catch (e) {}
      if (!c.host || (p === "/pp/thumb" && (!t || t.hostname.toLowerCase() !== String(c.host).trim().toLowerCase() || Number(t.port || 80) !== Number(c.port || 80)))) return json(res, 403, { error: "forbidden" }); return own(req, res); }
    if (get && p === "/media") return typeof u.query.src === "string" && (usesMedia(u.query.src) || (o.ppHas && o.ppHas(u.query.src))) ? own(req, res) : json(res, 403, { ok: false, error: "forbidden" });
    if (!post && /^\/bin\/[0-9a-f]{64}\.[a-z0-9]{2,5}$/.test(p)) return own(req, res);
    if (get && /^\/win\/[a-z0-9]{6,20}$/.test(p) && usesWin(p.slice(5))) { req.ltMay = () => usesWin(p.slice(5)); return own(req, res); }      // it waits for the next picture, and may be off air by then
    if (get && /^\/ndi\/in\/[A-Za-z0-9_-]{2,400}$/.test(p) && o.usesNdi(p.slice(8))) { req.ltMay = () => o.usesNdi(p.slice(8)); return own(req, res); }
    if (get && /^\/bin\/stream\/[a-z0-9]{4,40}(\/at)?$/i.test(p) && usesWeb(p.split("/")[3])) return own(req, res);      // a video from the web
    if (get && /^\/(?:(?:looks|overlays)\/[a-z0-9-]+\/[a-z0-9._\/-]+|fonts\/[a-z0-9.-]+)$/i.test(p)) return own(req, res);
    req.resume(); return json(res, 404, { ok: false, error: "not found" });
  }

  /* ---- what the console asks for (POST /net) ---- */
  function control(b) {
    load(); const d = b.id && st.devices.find((x) => x.id === b.id);
    if (b.do === "on") { const p = b.port == null ? st.port : okPort(b.port); if (!p) return Object.assign(info(), { ok: false, bad: "port" }); if (p !== st.port || !srv) { stop(); st.port = p; } st.on = true; save(); start(); }
    else if (b.do === "off") { st.on = false; save(); stop(); }
    else if (b.do === "pair") { if (st.on) askPair(b.role, b.screen); }
    else if (b.do === "unpair") pair = null;
    else if (b.do === "forget" && d) { forget(d); save(); }
    else if (b.do === "name" && d) { d.name = str(b.name, 40) || d.name; save(); }
    else if (b.do === "screen" && d && d.role === "screen") { d.screen = str(b.screen, 40).replace(/[^a-z0-9_-]/gi, "") || "main"; save(); [...open].filter((c) => c.d === d).forEach((c) => { try { c.res.write("data: " + JSON.stringify({ type: "screen", screen: d.screen }) + "\n\n"); } catch (e) {} }); }
    tell(); return info();
  }
  return { info, control, state, done, left, toLinks, me, host: () => hostOf() || o.consoles().slice(-1)[0] || null, resume() { load(); start(); },
    close() { shut = true; clearTimeout(tellT); if (saveT) save(); stop(); asks.forEach((a) => clearTimeout(a.t)); asks.clear(); },
    address: () => (srv && srv.listening ? srv.address() : null) };
}

/* COMPUTERS IN STEP: this computer joined to another one that runs Shows. There it was let in with
   six numbers, as a phone is (createNet, a device of the kind "link"); here is the other end: the
   address, and the key it got, in link.json. It holds one line open to hear what is done there, and
   posts what is done here. What a message says is the console's business (shLk in lt.html).
   Whoever is joined to this computer hears it too, and the other way round: a message has a name of
   its own (u), so that none goes round twice.
   Only to a computer on this network, whatever its name says it is (NET_LOCAL on what it resolves to).
   o: file, me(), got(m, from), up(name), consoles() */
const LINK_MAX = 2 * 1024 * 1024;
function createLink(o) {
  const st = { on: false, host: "", port: NET_PORT, key: "", name: "" }; let loaded = false, shut = false, up = false, err = "", req = null, tAgain = null, tDead = null, tTell = null, wait = 0, joining = false, q = [], busy = false;
  const SILENT = o.silent || 20000, str = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
  const lookup = (h, opt, cb) => { if (typeof opt === "function") { cb = opt; opt = {}; } require("dns").lookup(h, { family: 4 }, (e, ip) => { if (!e && !NET_LOCAL.test(ip)) e = Object.assign(new Error("not on this network"), { code: "EFAR" }); if (e) return cb(e); if (opt && opt.all) cb(null, [{ address: ip, family: 4 }]); else cb(null, ip, 4); }); };
  function where(s) { const m = /^(?:https?:\/\/)?([a-z0-9][a-z0-9.-]{0,120})(?::(\d{2,5}))?(?:\/.*)?$/i.exec(str(s, 160)); if (!m) return null; const port = m[2] ? +m[2] : NET_PORT, ip = /^[\d.]+$/.test(m[1]); if (port < 1024 || port > 65535 || (ip && !NET_LOCAL.test(m[1])) || (ip && m[1].split(".").length !== 4)) return null; return { host: m[1].toLowerCase(), port }; }
  function load() { if (loaded) return; loaded = true; try { const j = JSON.parse(fs.readFileSync(o.file, "utf8")), w = where(j.host + ":" + j.port); if (w && /^[A-Za-z0-9_-]{43}$/.test(j.key)) Object.assign(st, w, { on: j.on === true, key: j.key, name: str(j.name, 60) }); } catch (e) {} }
  function save() { try { fs.mkdirSync(path.dirname(o.file), { recursive: true }); const tmp = o.file + ".tmp"; fs.writeFileSync(tmp, JSON.stringify(Object.assign({ v: 1 }, st)), { mode: 0o600 }); fs.renameSync(tmp, o.file); } catch (e) { console.error("[link] can't be saved: " + ((e && e.message) || e)); } }
  const info = () => { load(); return { ok: true, on: st.on, host: st.on ? st.host + (st.port === NET_PORT ? "" : ":" + st.port) : "", name: st.on ? st.name : "", up, error: err, me: o.me() }; };
  function tell() { if (tTell || shut) return; tTell = setTimeout(() => { tTell = null; const s = "data: " + JSON.stringify({ type: "linkinfo", info: info() }) + "\n\n"; o.consoles().forEach((c) => { try { c.write(s); } catch (e) {} }); }, 30); }
  function ask(method, p, body, cb) {
    const b = body ? Buffer.from(JSON.stringify(body)) : null, h = { Cookie: "lt_dev=" + st.key }; if (b) { h["Content-Type"] = "application/json"; h["Content-Length"] = b.length; }
    let over = false; const end = (e, r, t) => { if (over) return; over = true; cb(e, r, t); };
    const r = http.request({ host: st.host, port: st.port, method, path: p, headers: h, lookup, timeout: 6000, agent: false }, (x) => { let t = ""; x.setEncoding("utf8"); x.on("data", (d) => { if (t.length < 65536) t += d; }); x.on("end", () => end(null, x, t)); x.on("error", (e) => end(e)); });
    r.on("timeout", () => r.destroy(Object.assign(new Error("slow"), { code: "ETIMEDOUT" }))); r.on("error", (e) => end(e)); r.end(b || undefined);
  }
  function drop() { clearTimeout(tAgain); clearTimeout(tDead); tAgain = tDead = null; const r = req; req = null; if (r) r.destroy(); q = []; const was = up; up = false; return was; }
  function later() { if (shut || !st.on) return; drop(); wait = Math.min(5000, wait ? wait * 2 : 500); tAgain = setTimeout(start, o.again || wait); if (tAgain.unref) tAgain.unref(); tell(); }
  const alive = () => { clearTimeout(tDead); tDead = setTimeout(() => { err = "ETIMEDOUT"; later(); }, SILENT); if (tDead.unref) tDead.unref(); };
  function start() {
    load(); if (shut || !st.on || req) return; clearTimeout(tAgain); tAgain = null; alive();
    const r = req = http.request({ host: st.host, port: st.port, method: "GET", path: "/link", headers: { Cookie: "lt_dev=" + st.key, Accept: "text/event-stream" }, lookup, agent: false }, (x) => {
      if (req !== r) return x.destroy();
      if (x.statusCode === 401 || x.statusCode === 404) { x.resume(); drop(); st.on = false; st.key = ""; err = "out"; save(); return tell(); }       // it was removed there
      if (x.statusCode !== 200) { x.resume(); err = "HTTP " + x.statusCode; return later(); }
      let buf = ""; x.setEncoding("utf8");
      x.on("data", (d) => { if (req !== r) return; alive(); buf += d; if (buf.length > LINK_MAX * 2) { err = "junk"; return later(); }
        for (let i; (i = buf.indexOf("\n\n")) >= 0;) { const line = buf.slice(0, i); buf = buf.slice(i + 2); if (!/^data: /.test(line)) continue; let m = null; try { m = JSON.parse(line.slice(6)); } catch (e) {} if (m) heard(m); if (req !== r) return; } });
      x.on("end", () => { if (req === r) { err = err || "closed"; later(); } }); x.on("error", (e) => { if (req === r) { err = (e && e.code) || "closed"; later(); } });
    });
    r.on("error", (e) => { if (req !== r) return; err = (e && e.code) || "ERROR"; later(); }); r.end();
  }
  function heard(m) {
    if (m.type === "hello") { up = true; err = ""; wait = 0; const n = str(m.name, 60); if (n && n !== st.name) { st.name = n; save(); } tell(); o.up(st.name); }
    else if (m.type === "link") o.got(m.m, str(m.from, 60) || st.name);
    else if (m.type === "gone") { drop(); st.on = false; st.key = ""; err = "out"; save(); tell(); }
  }
  // one at a time, so that they arrive in the order they were done. One that doesn't arrive isn't sent again: when the line is back both sides say how they stand
  function say(m) { if (!up) return; q.push(m); if (q.length > 50) q.shift(); next(); }
  function next() { if (busy || !q.length || !up) return; busy = true; ask("POST", "/link", { m: q.shift() }, (e) => { busy = false; if (e && up) { err = e.code || "ERROR"; later(); } else next(); }); }
  function control(b, cb) {
    load();
    if (b.do === "leave") { const had = st.on && st.key; if (had) ask("POST", "/leave", null, () => {}); drop(); Object.assign(st, { on: false, key: "" }); err = ""; save(); tell(); return cb(info()); }
    if (b.do !== "join") return cb(info());
    const w = where(b.host), code = str(b.code, 20).replace(/\D/g, ""); if (!w) return cb(Object.assign(info(), { ok: false, bad: "host" })); if (code.length !== 6) return cb(Object.assign(info(), { ok: false, bad: "code" }));
    if (joining) return cb(Object.assign(info(), { ok: false, bad: "busy" })); joining = true; const was = Object.assign({}, st); drop(); Object.assign(st, w, { on: false, key: "" });
    ask("POST", "/pair", { code, link: true, name: o.me() }, (e, r, t) => { joining = false; let j = null; try { j = JSON.parse(t); } catch (x) {}
      const key = r && /(?:^|;\s*)lt_dev=([A-Za-z0-9_-]{43})(?:;|$)/.exec(String((r.headers["set-cookie"] || [""])[0]));
      if (e || !r || r.statusCode !== 200 || !j || !j.ok || !key) { const bad = e ? e.code || "ERROR" : (j && /^(code|closed|wait|other)$/.test(j.error)) ? j.error : "HTTP " + (r && r.statusCode); Object.assign(st, was); if (st.on) start(); tell(); return cb(Object.assign(info(), { ok: false, bad })); }
      Object.assign(st, { on: true, key: key[1], name: str(j.host, 60) || st.host }); err = ""; wait = 0; save(); start(); tell(); cb(info()); });
  }
  return { info, control, say, resume() { load(); start(); }, close() { shut = true; clearTimeout(tTell); drop(); } };
}

/* BUTTONS: an address for each thing a button can do, for a Stream Deck (its Website button) or
   any program on this computer that can open a web address: /do/<key>/<action>. The key is random,
   made here when it is switched on, and kept in buttons.json; without it nothing is done. It only
   exists on this computer's own address, never on the network (createNet hands none of it on).
   The console says what an action is (SH_BTNS in lt.html); this only passes it on and answers.
   o: file, host() the console in use, port() */
function createButtons(o) {
  const cr = require("crypto"), st = { on: false, key: "" }, asks = new Map(), pages = new Map(); let loaded = false, n = 0, last = null;
  const WAIT = 3000, TWICE = 150;      // (the same constant is in lt.html: shBtnGot)
  const newKey = () => cr.randomBytes(15).toString("base64url");
  function load() { if (loaded) return; loaded = true; try { const j = JSON.parse(fs.readFileSync(o.file, "utf8")); if (/^[A-Za-z0-9_-]{20}$/.test(j.key)) { st.key = j.key; st.on = j.on === true; } } catch (e) {} }
  function save() { try { fs.mkdirSync(path.dirname(o.file), { recursive: true }); const tmp = o.file + ".tmp"; fs.writeFileSync(tmp, JSON.stringify(Object.assign({ v: 1 }, st)), { mode: 0o600 }); fs.renameSync(tmp, o.file); return true; } catch (e) { console.error("[buttons] can't be saved: " + ((e && e.message) || e)); return false; } }
  const info = () => { load(); return { ok: true, on: st.on, key: st.on ? st.key : "", port: o.port() }; };
  function control(b) { load(); if (b.do === "on") { st.on = true; if (!st.key) st.key = newKey(); } else if (b.do === "off") st.on = false; else if (b.do === "new") st.key = newKey(); else return info(); const kept = save(); return Object.assign(info(), kept ? {} : { ok: false, error: "disk" }); }
  const right = (k) => { const a = Buffer.from(String(k)), b = Buffer.from(st.key); return st.on && b.length > 0 && a.length === b.length && cr.timingSafeEqual(a, b); };
  // a browser opened it (the button isn't set to do it in the background): a small page that says so
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
  const isPage = (req) => /\btext\/html\b/.test(String(req.headers.accept || ""));
  // was a press: a page then goes on to an address that only tells what happened, so loading it again (or a browser that opens its old tabs) isn't another press
  function say(req, res, code, text, press) {
    if (res.writableEnded || res.destroyed) return; const page = isPage(req), h = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Content-Type": (page ? "text/html" : "text/plain") + "; charset=utf-8" };
    if (page && press) { const id = cr.randomBytes(9).toString("base64url"); pages.set(id, { code, text }); if (pages.size > 50) pages.delete(pages.keys().next().value); h.Location = "/did/" + id; res.writeHead(303, h); return res.end(text); }
    if (page) h["Content-Security-Policy"] = "default-src 'none'; style-src 'unsafe-inline'"; res.writeHead(code, h);
    res.end(!page ? text : '<!doctype html><meta charset="utf-8"><title>Lower Thirds Engine</title><body style="margin:0;min-height:100vh;display:grid;place-content:center;gap:14px;padding:24px;box-sizing:border-box;background:#17171A;color:#F2F2F4;font:16px/1.5 system-ui,sans-serif;text-align:center"><b style="font-size:24px">' + esc(text) + '</b><span style="color:#A9ABB3;max-width:460px">' + (code === 200 ? "You can close this page. In the Stream Deck app, tick \u201cGET request in background\u201d for this button, and no page opens." : "You can close this page.") + "</span></body>");
  }
  function did(req, res, id) { const p = pages.get(id); say(req, res, p ? p.code : 200, p ? p.text : "This page doesn't do anything."); }
  function run(req, res, key, a) {
    if (/prefetch|prerender|preview/i.test([req.headers["sec-purpose"], req.headers.purpose, req.headers["x-moz"]].join(" "))) return say(req, res, 503, "Not done: the browser only looked ahead.");
    load(); if (!right(key)) return say(req, res, 403, st.on ? "That is an old address, or another computer's. Copy it again: Shows, Remote, Stream Deck and MIDI." : "Buttons are switched off: Shows, Remote, Stream Deck and MIDI.");
    if (!/^[a-z-]{2,20}(\/[A-Za-z0-9_.:-]{1,80})?$/.test(a)) return say(req, res, 404, "There is no such button.");
    const now = Date.now(); if (last && last.a === a && now - last.at < TWICE) { if (last.end) say(req, res, last.end[0], last.end[1], true); else last.who.push([req, res]); return; }      // some send one press twice: both hear how it went
    const c = o.host(); if (!c) return say(req, res, 503, "Lower Thirds Engine isn't open.", true);
    const id = ++n, q = last = { a, at: now, who: [[req, res]], end: null, t: setTimeout(() => over(id, 504, "Lower Thirds Engine didn't answer, so it wasn't done."), WAIT + 500) }; asks.set(id, q);
    try { c.write("data: " + JSON.stringify({ type: "btn", id, a, t: now }) + "\n\n"); } catch (e) {}
  }
  function over(id, code, text) { const q = asks.get(id); if (!q) return; asks.delete(id); clearTimeout(q.t); q.end = [code, text]; q.who.forEach(([a, b]) => say(a, b, code, text, true)); }
  const done = (b) => over(Number(b.id), b.err ? 409 : 200, String(b.err || b.name || "Done").slice(0, 300));
  return { info, control, run, did, done, close() { asks.forEach((q) => clearTimeout(q.t)); asks.clear(); } };
}

/* THE ATEM: a link to a Blackmagic ATEM switcher on the network, the way its own control panel has
   one: over UDP, to the address typed in Shows (and nowhere else: the socket is tied to it, so
   nothing else is heard either). The switcher sends all it has when the link opens, and after that
   every change; a browser can't speak UDP, so that is done here and the console gets it as
   {type:"atem"}. Blackmagic doesn't publish how it works; this follows what two open projects found
   out (OpenSwitcher's notes, and Sofie's atem-connection, MIT).
   A packet: 5 flags and an 11-bit length, the session, the packet this one acknowledges, the one it
   wants again, two bytes nobody knows, its own number (15 bits, then from 0 again). Then commands: a length, two empty
   bytes, a name of four letters, its data. What isn't acknowledged is sent again.
   o: file, port, consoles(), host() the console in use */
const ATEM_HELLO = Buffer.from("101453ab00000000003a00000100000000000000", "hex");
const atemIp = (h) => { const n = String(h || "").split("."); return n.length === 4 && n.every((x) => /^\d{1,3}$/.test(x) && String(+x) === x && +x < 256) && +n[0] > 0 && +n[0] < 224; };
function createAtem(o) {
  const ALL = 32768, F_ACKME = 1, F_HELLO = 2, F_AGAIN = 8, F_ACK = 16, AGAIN = 60, TRIES = 10, SILENT = o.silent || 5000, far = (a, b) => (a - b + ALL) % ALL;
  let set = { on: false, host: "" }, loaded = false, sock = null, st = "off", why = "", sid = 0, heard = 0, last = 0, next = 1, flight = [], ahead = new Map(), tries = 0, owed = 0, tAck = null, tFly = null, tLook = null, tAgain = null, tTell = null, tAir = null, shut = false, gap = 0, netAt = 0, seq = 0, S = fresh(), C = calm();
  // what was asked and hasn't shown yet: inputs a macro asked for, a macro of the ATEM's own that one of ours started, a mix, a cut
  function calm() { return { mine: [], mac: null, autoAt: 0, autoTo: null, progAt: 0, cutAt: 0, held: null }; }
  function fresh() { return { ver: 0, model: "", prog: 0, prev: 0, moving: false, bkgd: true, black: false, blacking: false, inputs: new Map(), keys: [], ukeys: [], macros: new Map() }; }
  function load() { if (loaded) return; loaded = true; try { const j = JSON.parse(fs.readFileSync(o.file, "utf8")); if (atemIp(j.host)) set = { on: j.on === true, host: j.host }; } catch (e) {} }
  function save() { try { fs.mkdirSync(path.dirname(o.file), { recursive: true }); const tmp = o.file + ".tmp"; fs.writeFileSync(tmp, JSON.stringify(Object.assign({ v: 1 }, set))); fs.renameSync(tmp, o.file); } catch (e) { console.error("[atem] can't be saved: " + ((e && e.message) || e)); } }
  // what the console is told: the inputs the first mix effect can take, not outputs and key signals
  const info = () => { load(); return { v: seq = Math.max(seq + 1, Date.now()), on: set.on, host: set.host, st, why, model: S.model, prog: S.prog, prev: S.prev, moving: S.moving, keyOnly: !S.bkgd, black: S.black, blacking: S.blacking, keys: S.keys.map((k) => ({ on: !!k.on, moving: !!k.moving })), ukeys: S.ukeys.map((k) => ({ on: !!k.on })),
    inputs: [...S.inputs.values()].filter((i) => i.type <= 128 && i.type !== 5 && i.me).sort((a, b) => (a.type ? 1 : 0) - (b.type ? 1 : 0) || a.id - b.id).map((i) => ({ id: i.id, name: i.name, short: i.short, type: i.type })), macros: [...S.macros].sort((a, b) => a[0] - b[0]).map(([i, name]) => ({ i, name })) }; };
  function tell(now) { if (shut) return; const go = () => { tTell = null; const m = "data: " + JSON.stringify({ type: "atem", s: info() }) + "\n\n"; o.consoles().forEach((c) => { try { c.write(m); } catch (e) {} }); }; if (now) { clearTimeout(tTell); go(); } else if (!tTell) tTell = setTimeout(go, 25); }
  const put = (b) => { const k = sock; if (k) try { k.send(b, (e) => { if (e) wrong(k, e); }); } catch (e) {} };
  // the network said no. While linked that may be over in a moment: silence decides then
  function wrong(k, e) { if (sock !== k) return; const net = /HOSTUNREACH|HOSTDOWN|NETUNREACH|EACCES|EPERM|NETDOWN|ADDRNOTAVAIL/.test(e.code || ""); if (net) netAt = Date.now(); if (st !== "ok" && st !== "dump") lost(net ? "net" : "none"); }
  const ack = () => { clearTimeout(tAck); tAck = null; owed = 0; const b = Buffer.alloc(12); b.writeUInt16BE((F_ACK << 11) | 12, 0); b.writeUInt16BE(sid, 2); b.writeUInt16BE(last, 4); put(b); };
  const ackSoon = () => { if (++owed >= 16) ack(); else if (!tAck) tAck = setTimeout(ack, 5); };
  function drop() { const k = sock; sock = null; [tAck, tLook, tAgain].forEach(clearTimeout); clearInterval(tFly); tAck = tFly = tLook = tAgain = null; owed = gap = 0; ahead.clear(); clearTimeout(tAir); C = calm(); const f = flight; flight = []; if (k) { k.removeAllListeners(); k.on("error", () => {}); try { k.close(); } catch (e) {} } f.forEach((x) => x.over(false)); }
  function open() {
    drop(); if (!set.on || shut) return; if (st !== "lost" && st !== "refused") st = "opening"; heard = Date.now(); let mine;
    try { mine = sock = require("dgram").createSocket({ type: "udp4", recvBufferSize: 1 << 20 }); } catch (e) { return lost("net"); }
    mine.on("error", (e) => wrong(mine, e));
    mine.on("message", (b) => { if (sock === mine) try { hear(b); } catch (e) { console.error("[atem] " + ((e && e.message) || e)); } });
    mine.connect(o.port || 9910, set.host, (e) => { if (e) wrong(mine, e); else if (sock === mine) put(ATEM_HELLO); });
    const look = () => { if (sock !== mine) return; const t = Date.now(); if (t - heard >= SILENT || (gap && t - gap >= SILENT)) return lost(t - netAt < SILENT ? "net" : "none"); if (st !== "ok" && st !== "dump") put(ATEM_HELLO); tLook = setTimeout(look, Math.min(1000, SILENT / 5)); }; tLook = setTimeout(look, Math.min(1000, SILENT / 5));
  }
  // not there, or gone: said once, and tried again by itself, a little later each time
  function lost(w) { const was = st + why, refused = w === "refused"; drop(); st = refused ? w : "lost"; why = refused ? "" : w; S.moving = S.blacking = false; tAgain = setTimeout(open, Math.min(o.again || 10000, (o.again ? 50 : 1000) * 2 ** Math.min(tries++, 5))); if (was !== st + why) tell(true); }
  function hear(b) {
    if (b.length < 12 || (b.readUInt16BE(0) & 0x7ff) !== b.length) return; const f = b[0] >> 3, id = b.readUInt16BE(10); if (st === "ok" || st === "dump") heard = Date.now();
    if (f & F_HELLO) { if (st === "ok" || st === "dump") { if (st === "dump" && id === last) ack(); return; } if (b.length < 20 || b[12] === 1) return; if (b[12] !== 2) return lost("refused"); heard = Date.now();      // (1 is our own hello, sent back by something that isn't an ATEM)
      sid = b.readUInt16BE(2); last = id; next = o.first || 1; st = "dump"; S = fresh(); ack(); return; }
    if (st !== "ok" && st !== "dump") return; sid = b.readUInt16BE(2);
    if (f & F_ACK) { const n = b.readUInt16BE(4); flight = flight.filter((x) => { if (far(n, x.id) < ALL / 2) { x.over(true); return false; } return true; }); if (!flight.length) { clearInterval(tFly); tFly = null; } }
    if (f & F_AGAIN) { const from = b.readUInt16BE(6) % ALL, i = flight.findIndex((x) => x.id === from); if (i >= 0) flight.slice(i).forEach((x) => { x.at = Date.now(); put(x.b); }); else if (flight.length) return lost("none"); }
    if (!(f & F_ACKME) || id >= ALL) return; const d = far(id, last);
    if (d === 1) { last = id; read(b.subarray(12)); let had = false; for (let n = (last + 1) % ALL; ahead.has(n); n = (last + 1) % ALL) { const x = ahead.get(n); ahead.delete(n); last = n; had = true; read(x); } gap = ahead.size ? gap || Date.now() : 0; if (had) ack(); else ackSoon(); }
    else if (d > 1 && d < ALL / 2) { gap = gap || Date.now(); if (d <= 256 && !ahead.has(id)) ahead.set(id, Buffer.from(b.subarray(12))); }      // one before it is missing: the switcher sends that again
    else ackSoon();
  }
  const text = (b) => { const z = b.indexOf(0); return b.toString("utf8", 0, z < 0 ? b.length : z).replace(/[\u0000-\u001f\u007f]/g, "").trim(); };
  function read(b) { let n = false; while (b.length >= 8) { const len = b.readUInt16BE(0); if (len < 8 || len > b.length) break; const d = b.subarray(8, len), was = st; try { n = take(b.toString("latin1", 4, 8), d) || n; } catch (e) {} if (was !== st) tell(true); b = b.subarray(len); } if (n && st === "ok") tell(); }
  // (one that is shorter than expected throws, and is left)
  function take(name, d) { const need = (n) => { if (d.length < n) throw new Error("short"); };
    switch (name) {
      case "_ver": need(4); S.ver = d.readUInt32BE(0); return false;
      case "_pin": S.model = text(d.subarray(0, 40)); return true;
      case "_top": need(3); while (S.keys.length < Math.min(d[2], 4)) S.keys.push({}); return true;
      case "InPr": { need(33); const id = d.readUInt16BE(0), short = text(d.subarray(22, 26)); S.inputs.set(id, { id, name: text(d.subarray(2, 22)) || short || String(id), short, type: d[32], me: d.length < 36 || !!(d[35] & 1) }); return true; }
      case "PrgI": { need(4); if (d[0]) return false; const id = d.readUInt16BE(2), was = S.prog; S.prog = id; if (st === "ok" && id !== was) aired(id); return true; }
      case "PrvI": need(4); if (d[0]) return false; S.prev = d.readUInt16BE(2); return true;
      case "TrPs": { need(2); if (d[0]) return false; const m = d[1] === 1, was = S.moving; S.moving = m; if (m || was) C.autoAt = 0; if (!m && was) { const t = Date.now(); C.autoTo = null; C.mine.forEach((x) => { if (x.auto) x.till = t + 500; }); if (C.held !== null) airs(); } return was !== m; }
      case "TrSS": { need(5); if (d[0]) return false; const was = S.bkgd; S.bkgd = !!(d[4] & 1); return was !== S.bkgd; }      // what the next transition moves: the picture, or only keys
      case "MRPr": { need(4); if (!C.mac) return false; if ((d[0] & 3) === 1 && d.readUInt16BE(2) === C.mac.i) C.mac.till = Infinity; else if (C.mac.till === Infinity) C.mac.till = Date.now() + 500; return false; }
      case "FtbS": { need(3); if (d[0]) return false; const x = [S.black, S.blacking].join(); S.black = d[1] === 1; S.blacking = d[2] === 1; return x !== [S.black, S.blacking].join(); }
      case "DskS": { need(3); if (d[0] > 3) return false; while (S.keys.length <= d[0]) S.keys.push({}); const k = S.keys[d[0]], x = [k.on, k.moving].join(); k.on = d[1] === 1; k.moving = d[2] === 1; return x !== [k.on, k.moving].join(); }
      case "_MeC": need(2); if (!d[0]) while (S.ukeys.length < Math.min(d[1], 4)) S.ukeys.push({}); return true;
      case "KeOn": { need(3); if (d[0] || d[1] > 3) return false; while (S.ukeys.length <= d[1]) S.ukeys.push({}); S.ukeys[d[1]].on = d[2] === 1; return true; }
      case "MPrp": { need(8); const i = d.readUInt16BE(0), n = d.readUInt16BE(4); if (d[2]) S.macros.set(i, text(d.subarray(8, 8 + n)) || "Macro " + (i + 1)); else S.macros.delete(i); return true; }
      case "InCm": if (st === "dump") { st = "ok"; why = ""; tries = 0; } return true;
    } return false; }
  // another input is on air: whoever uses the console may want a macro with it. Not when a macro asked
  // for it, here or by way of one in the ATEM: each would set off the next, without end
  const asks = (q, id, auto) => { if (q.by !== "macro") return () => {}; const x = { id, auto, till: Date.now() + 2500 }; C.mine.push(x); return () => { C.mine = C.mine.filter((y) => y !== x); }; };
  function aired(id) { const t = Date.now(); C.mine = C.mine.filter((x) => t < x.till || (x.auto && S.moving)); const i = C.mine.findIndex((x) => x.id === id); if (i >= 0) { C.mine.splice(i, 1); return; } if (C.mac && t < C.mac.till) return;
    C.held = id; clearTimeout(tAir); if (S.moving) tAir = setTimeout(airs, 1000); else airs(); }      // (at the end of a mix, so that the macro can start one)
  function airs() { clearTimeout(tAir); const id = C.held; C.held = null; if (id === null || id !== S.prog) return; const c = o.host(); if (c) try { c.write("data: " + JSON.stringify({ type: "atemair", id }) + "\n\n"); } catch (e) {} }
  const cmd = (name, ...d) => { const n = d.length > 4 ? 20 : 12, b = Buffer.alloc(n); b.writeUInt16BE(n, 0); b.write(name, 4, "latin1"); d.forEach((x, i) => { b[8 + i] = x; }); return b; }, two = (n) => [(n >> 8) & 255, n & 255];
  // sent, and sent again until the switcher says it has it
  function send(list) { return new Promise((yes, no) => { if (st !== "ok") return no(say("The ATEM isn't answering.")); if (flight.length > 60) return no(say("The ATEM isn't keeping up."));
    const body = Buffer.concat(list), b = Buffer.alloc(12); b.writeUInt16BE((F_ACKME << 11) | (12 + body.length), 0); b.writeUInt16BE(sid, 2); b.writeUInt16BE(next, 10); const x = { id: next, b: Buffer.concat([b, body]), t0: Date.now(), at: Date.now(), n: 0, over: (ok) => ok ? yes() : no(say("The ATEM didn't answer, so it may not have been done.")) }; next = (next + 1) % ALL; flight.push(x); put(x.b);
    if (!tFly) tFly = setInterval(() => { const t = Date.now(); if (!flight.length || t - flight[0].at < AGAIN) return; if (flight[0].n >= TRIES || t - flight[0].t0 > 1500) return lost("none");      // (the computer slept meanwhile: a cut that late would be wrong)
       flight.forEach((y) => { y.at = t; y.n++; put(y.b); }); }, 10); }); }
  const say = (m, code) => Object.assign(new Error(m), { status: code || 409 });
  async function run(q) {
    load(); if (q.do === "use") { const host = String(q.host || "").trim(); if (!atemIp(host)) throw say("That isn't an address. One looks like this: 192.168.10.240", 400); set = { on: true, host }; save(); tries = 0; st = "opening"; why = ""; S = fresh(); open(); tell(true); return; }
    if (q.do === "off") { set.on = false; save(); drop(); st = "off"; why = ""; S = fresh(); tell(true); return; }
    if (!set.on) throw say("The ATEM isn't linked on this computer."); if (st !== "ok") throw say("The ATEM isn't answering.");
    const id = Number(q.id), known = () => { if (!info().inputs.some((i) => i.id === id)) throw say("The ATEM has no such input."); }, now = Date.now(), mixing = () => S.moving || now - C.autoAt < 1000, still = () => { if (mixing()) throw say("The ATEM is in the middle of a transition. If it stays there, its T-bar is part way."); };
    const mix = (to, list) => { C.autoAt = now; C.autoTo = to; return send(list).catch((e) => { C.autoAt = 0; C.autoTo = null; throw e; }); };
    if (q.do === "prev") { known(); return send([cmd("CPvI", 0, 0, ...two(id))]); }
    if (q.do === "cut") { if (now - C.cutAt < 300) return; C.cutAt = C.progAt = now; return send([cmd("DCut", 0)]); }      // (a double click would go there and back)
    if (q.do === "auto") { if (!S.moving && mixing()) return; still(); return mix(null, [cmd("DAut", 0)]); }
    if (q.do === "go") { known(); if (S.prog === id && !mixing() && now - C.progAt > 500) return;
      if (q.how !== "auto") { C.progAt = now; const no = asks(q, id); return send([cmd("CPgI", 0, 0, ...two(id))]).catch((e) => { no(); throw e; }); }
      if (mixing() && (C.autoTo === id || (C.autoTo === null && S.prev === id))) return; still();
      if (!S.bkgd) throw say("At the ATEM, the next transition is set to move a key, not the picture. Press BKGD there under Next Transition, or choose Cut here.");
      const no = asks(q, id, true); return mix(id, [cmd("CPvI", 0, 0, ...two(id)), cmd("DAut", 0)]).catch((e) => { no(); throw e; }); }
    if (q.do === "black") { if (S.blacking) throw say("The ATEM is fading already."); if (typeof q.on === "boolean" && q.on === S.black) return; return send([cmd("FtbA", 0)]); }
    if (q.do === "key") { const i = Number(q.i), k = S.keys[i], on = q.on === true; if (!k) throw say("The ATEM has no such key."); if (q.how !== "auto") return send([cmd("CDsL", i, on ? 1 : 0)]); if (k.moving) throw say("That key is fading already."); if (!!k.on === on) return; return send([S.ver >= 0x2001d ? cmd("DDsA", 1, i, on ? 1 : 0) : cmd("DDsA", i)]); }
    // fill and key from this computer: a downstream key takes one input's picture and the other's shape (pre-multiplied, not inverted). Never one that is on air
    if (q.do === "lay") { const i = Number(q.i), k = S.keys[i], a = Number(q.fill), b = Number(q.cut); if (!k) throw say("The ATEM has no such key."); if (!S.inputs.has(a) || !S.inputs.has(b)) throw say("The ATEM has no such input."); if (a === b) throw say("The picture and the key have to come in on two different inputs."); if (k.on || k.moving) throw say("That key is on air. Take it off first.");
      return send([cmd("CDsF", i, 0, ...two(a)), cmd("CDsC", i, 0, ...two(b)), cmd("CDsG", 9, i, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0)]); }
    if (q.do === "ukey") { const i = Number(q.i), on = q.on === true; if (!S.ukeys[i]) throw say("The ATEM has no such key."); return send([cmd("CKOn", 0, i, on ? 1 : 0)]); }
    if (q.do === "macro") { const i = Number(q.i); if (!S.macros.has(i)) throw say("The ATEM has no such macro."); if (q.by === "macro") C.mac = { i, till: now + 3000 }; return send([cmd("MAct", ...two(i), 0)]).catch((e) => { C.mac = null; throw e; }); }
    throw say("There is no such thing to do.", 400);
  }
  function handle(req, res, p, gate) {
    if (p !== "/atem") return false; const json = (code, obj) => { if (res.writableEnded) return true; gate.cors(res, req); res.writeHead(code, { "Content-Type": "application/json", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" }); res.end(JSON.stringify(obj)); return true; };
    if (!gate.allowed(req)) { gate.deny(res, "cross-origin use of the ATEM"); return true; }
    if (req.method === "GET") return json(200, { ok: true, s: info() }); if (req.method !== "POST") return json(405, { ok: false, error: "no such thing" });
    const parts = []; let n = 0; req.on("data", (c) => { n += c.length; if (n <= 4096) parts.push(c); }); req.on("end", () => { let q = null; try { q = n > 4096 ? null : JSON.parse(Buffer.concat(parts).toString("utf8")); } catch (e) {} if (!q || typeof q !== "object") return json(400, { ok: false, error: "bad request" }); run(q).then(() => json(200, { ok: true, s: info() }), (e) => json(e.status || 500, { ok: false, error: e.status ? e.message : "something went wrong" })); }); return true;
  }
  return { handle, info, wake() { load(); if (set.on && st === "off" && !shut) { st = "opening"; open(); } }, close() { shut = true; clearTimeout(tTell); drop(); } };
}

/* OTHER EQUIPMENT: what a slide, a macro or a button sends to the other things in the room. The
   console (lt.html, shGear) knows what each one understands and makes the message; a browser can't
   speak UDP or plain TCP, and can't keep lights lit, so that is done here, to the address typed there:
     POST /gear {do:"udp",host,port,data:[base64,...]}        each sent, a moment apart
     POST /gear {do:"tcp",hold:true,hi:[base64,...],...}      over a line that stays open; hi: said once, as it opens
     POST /gear {do:"ws",host,port,path,data:[...],hi}        the same over a WebSocket
                {do:"tcp",host,port,data,hello,answer}        hello: it speaks first; answer: wait for a line back; gap: ms between two
                {do:"pj",host,port,data,pw}                   a projector (PJLink), which may want a password
                {do:"http",url,method,body}
                {do:"dmx",k,proto,host,uni,set:[[channel,value],...],ms}   and {do:"dmxoff",k}
                {do:"listen",proto,uni}   a light desk that runs Shows; {do:"listenoff"}, {do:"listened"} (how it is)
   The answer is {ok:true,text} or {ok:false,error}, in words for the operator.
   Lights: Art-Net (UDP 6454) and streaming ACN, E1.31 (UDP 5568). A light node goes dark, or back to
   the desk, when it hears nothing for a few seconds, so what was sent last is sent again, all of the
   universe each time. A change fades from what the channels have now.
   Listening: a port is only open while it is on. What the desk sends goes to the console in use (o.host)
   as {type:"desk",all} (every channel: to begin with, and when it comes back after a silence, so nothing
   is done for faders that were up already), then {type:"desk",ch:{channel:value}}, what changed.
   Of two that send the same universe the first one counts, and what this app sends itself never does.
   o: gearPorts {artnet,sacn} for the tests, host() */
const gearHost = (h) => { h = String(h || ""); return h.length <= 253 && /^[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)*$/.test(h) ? h : ""; };
const gearPort = (p) => Number.isInteger(p) && p > 0 && p < 65536 ? p : 0;
function artnetPacket(uni, seq, d) { const b = Buffer.alloc(18 + 512); b.write("Art-Net\0", 0, "latin1"); b.writeUInt16LE(0x5000, 8); b.writeUInt16BE(14, 10); b[12] = seq; b[14] = uni & 255; b[15] = (uni >> 8) & 127; b.writeUInt16BE(512, 16); Buffer.from(d).copy(b, 18); return b; }
function sacnPacket(uni, seq, d, cid, end) {
  const b = Buffer.alloc(638); b.writeUInt16BE(16, 0); b.write("ASC-E1.17\0\0\0", 4, "latin1"); b.writeUInt16BE(0x7000 | 622, 16); b.writeUInt32BE(4, 18); cid.copy(b, 22);
  b.writeUInt16BE(0x7000 | 600, 38); b.writeUInt32BE(2, 40); b.write("Lower Thirds Engine", 44, "latin1"); b[108] = 100; b[111] = seq; b[112] = end ? 0x40 : 0; b.writeUInt16BE(uni, 113);
  b.writeUInt16BE(0x7000 | 523, 115); b[117] = 2; b[118] = 0xa1; b.writeUInt16BE(1, 121); b.writeUInt16BE(513, 123); Buffer.from(d).copy(b, 126); return b;
}
// what came in: {uni, d: the channels, end}, or null
function artnetRead(b) { if (b.length < 20 || b.toString("latin1", 0, 8) !== "Art-Net\0" || b.readUInt16LE(8) !== 0x5000) return null; const n = Math.min(512, b.readUInt16BE(16), b.length - 18), d = Buffer.alloc(512); b.copy(d, 0, 18, 18 + n); return { uni: b[14] | ((b[15] & 127) << 8), d }; }
function sacnRead(b) { if (b.length < 126 || b.toString("latin1", 4, 13) !== "ASC-E1.17" || b.readUInt32BE(18) !== 4 || b.readUInt32BE(40) !== 2 || b[117] !== 2 || b[125] !== 0 || b[112] & 0x80) return null; const n = Math.min(512, b.readUInt16BE(123) - 1, b.length - 126), d = Buffer.alloc(512); b.copy(d, 0, 126, 126 + Math.max(0, n)); return { uni: b.readUInt16BE(113), d, end: !!(b[112] & 0x40), cid: b.toString("hex", 22, 38) }; }
// "Is anybody there?" (ArtPoll): many desks send only to what answers it
function artnetHere(ip, uni) { const b = Buffer.alloc(239); b.write("Art-Net\0", 0, "latin1"); b.writeUInt16LE(0x2100, 8); ip.split(".").forEach((n, i) => { b[10 + i] = b[207 + i] = +n; }); b.writeUInt16LE(0x1936, 14); b[18] = (uni >> 8) & 127; b[19] = (uni >> 4) & 15; b[23] = 0xd0; b.write("Lower Thirds", 26, 17, "latin1"); b.write("Lower Thirds Engine: Shows", 44, 63, "latin1"); b.write("#0001 [0001] OK", 108, 63, "latin1"); b[173] = 1; b[174] = 0x80; b[182] = 0x80; b[190] = uni & 15; b[211] = 1; b[212] = 8; return b; }
// OSC that came in: [[address, what goes with it…], …], a bundle's messages each on their own
function oscRead(b, out, deep) {
  out = out || []; deep = deep || 0; if (b.length > 8 && b.toString("latin1", 0, 8) === "#bundle\0") { for (let i = 16; i + 4 <= b.length && deep < 4 && out.length < 32;) { const n = b.readInt32BE(i); i += 4; if (n <= 0 || i + n > b.length) break; oscRead(b.subarray(i, i + n), out, deep + 1); i += n; } return out; }
  if (b[0] !== 47 || b.length > 4096) return out; let i = 0; const str = () => { let e = b.indexOf(0, i); if (e < 0) e = b.length; const s = b.toString("utf8", i, e); i = (e + 4) & ~3; return s; }, m = [str().slice(0, 300)], tags = b[i] === 44 ? str().slice(1, 17) : "";
  for (const t of tags) { const n = { i: 4, f: 4, h: 8, d: 8 }[t] || 0; if (i + n > b.length) break; if (t === "i") m.push(b.readInt32BE(i)); else if (t === "f") m.push(Math.round(b.readFloatBE(i) * 1000) / 1000); else if (t === "h") m.push(Number(b.readBigInt64BE(i))); else if (t === "d") m.push(b.readDoubleBE(i)); else if (t === "s" || t === "S") { m.push(str().slice(0, 300)); continue; } else if (t === "T" || t === "F") m.push(t === "T"); else break; i += n; }
  out.push(m); return out; }
/* THE SHOWS LIBRARY ON THE DISK, and earlier copies of it. The app's own window hands it in each time it is saved
   (POST /library, the text as it is, with ?n=, a number that only goes up) and reads it when it starts: the storage
   inside the app holds about 5 MB, a church's library can be more. It is never half written: a new file takes the
   old one's place when it is whole. Before that, what was there is put aside if the last copy is half an hour old:
   so a copy is how the library was before the changes that came after it. Kept are all copies of two days, then one
   a day for a month, then one a month for a year, and those kept by hand. They are plain files (JSON, gzip) in "Earlier copies". */
const zlib = require("zlib");
// the new file takes the old one's place. On Windows that is refused while anything has either of them open (a virus scanner, a page that reads it just then): a moment later it works
async function takePlace(t, f) { for (let i = 0; ; i++) { try { return await fs.promises.rename(t, f); } catch (e) { if (i > 8 || !/EPERM|EACCES|EBUSY/.test(e.code || "")) throw e; await new Promise((r) => setTimeout(r, 60)); } } }
// a file is never half written: the new one takes the old one's place when it is whole
async function putWhole(f, data) { const fsp = fs.promises, t = f + ".new"; await fsp.mkdir(path.dirname(f), { recursive: true }); const h = await fsp.open(t, "w"); try { await h.writeFile(data); await h.sync(); } finally { await h.close(); }
  return takePlace(t, f); }
function createLibrary(o) {
  const F = path.join(o.dir, "library.json"), C = path.join(o.dir, "Earlier copies"), now = o.now || Date.now, every = o.every || 18e5, fsp = fs.promises, DAY = 864e5, put = putWhole;
  const head = (t) => { const m = /^\{"n":(\d+),"at":(\d+),"p":(\d+),"l":(\d+),"doc":/.exec(t.slice(0, 120)); return m ? { n: +m[1], at: +m[2], p: +m[3], l: +m[4], len: m[0].length } : null; };
  const whole = (t) => { if (!t || !head(t)) return false; try { const d = JSON.parse(t).doc; return !!d && typeof d === "object" && !Array.isArray(d); } catch (e) { return false; } };
  const nameOf = (h, why) => [h.at, h.p, h.l].join("-") + (why ? "-" + why : "") + ".json.gz", parse = (f) => { const m = /^(\d{12,14})-(\d+)-(\d+)(?:-([a-z]{2,12}))?\.json\.gz$/.exec(f); return m ? { id: f, at: +m[1], p: +m[2], l: +m[3], why: m[4] || "" } : null; };
  let q = Promise.resolve(); const one = (f) => { const p = q.then(f); q = p.catch(() => {}); return p; };
  const read = () => fsp.readFile(F, "utf8").catch(() => "");
  const top = async () => { let h = null; try { h = await fsp.open(F, "r"); const b = Buffer.alloc(120), k = await h.read(b, 0, 120, 0); return head(b.toString("latin1", 0, k.bytesRead)); } catch (e) { return null; } finally { if (h) await h.close().catch(() => {}); } };
  const list = async () => (await fsp.readdir(C).catch(() => [])).map(parse).filter(Boolean).sort((a, b) => b.at - a.at);
  async function thin() {
    const l = await list(), t = now(), seen = new Set(), day = (at) => { const d = new Date(at); return d.getFullYear() + "-" + d.getMonth() + "-" + d.getDate(); }, month = (at) => { const d = new Date(at); return d.getFullYear() + "-" + d.getMonth(); };
    for (const x of l) { const age = t - x.at; if (age < 2 * DAY || x.why === "hand") continue; const k = age < 31 * DAY ? "d" + day(x.at) : age < 366 * DAY ? "m" + month(x.at) : ""; if (k && !seen.has(k)) { seen.add(k); continue; } await fsp.unlink(path.join(C, x.id)).catch(() => {}); }
  }
  async function aside(why) { const t = await read(), h = whole(t) && head(t); if (!h) return; if ((await list()).some((x) => x.at === h.at)) return; const z = await new Promise((res, rej) => zlib.gzip(t, (e, b) => (e ? rej(e) : res(b)))); await put(path.join(C, nameOf(h, why)), z); await thin(); }
  // the one that is there now, kept until it is deleted by hand
  async function keep() { const h = await top(); if (!h) return { ok: false, error: "There is nothing to keep yet." }; const x = (await list()).find((y) => y.at === h.at); if (!x) await aside("hand"); else if (x.why !== "hand") await fsp.rename(path.join(C, x.id), path.join(C, nameOf(x, "hand"))); return { ok: true }; }
  const text = (h, doc) => '{"n":' + h.n + ',"at":' + h.at + ',"p":' + h.p + ',"l":' + h.l + ',"doc":' + doc + "}";
  async function save(h, doc, why) {
    const old = await top(); if (old && old.n >= h.n) return { ok: true, n: old.n, old: true };       // something newer is there already
    if (old && h.at <= old.at && old.at - h.at < 1000) h.at = old.at + 1;
    if (old) { const l = await list(); if (why || !l.length || Math.abs(now() - l[0].at) >= every) { try { await aside(why); } catch (e) { if (why) throw e; } } }      // no room for a copy: the library itself still counts
    await put(F, text(h, doc)); return { ok: true, n: h.n };
  }
  // the page is going, and only a little can be sent any more: just what is different, piece by piece
  async function patch(h, x) {
    const t = await read(), old = head(t); if (!old || old.n >= h.n || old.n < x.on) return { ok: false }; const doc = JSON.parse(t).doc;
    for (const k of Object.keys(x.parts || {})) { const c = x.parts[k]; if (!/^[a-z]{2,12}$/.test(k) || !c) continue; const by = new Map((Array.isArray(doc[k]) ? doc[k] : []).map((i) => [i && i.id, i])); (c.set || []).forEach((i) => { if (i && typeof i.id === "string") by.set(i.id, i); }); (c.del || []).forEach((id) => by.delete(id)); const ord = c.ord ? c.ord.filter((id) => by.has(id)) : []; doc[k] = ord.length === by.size ? ord.map((id) => by.get(id)) : [...by.values()]; }
    return save({ n: h.n, at: h.at, p: (doc.pres || []).length, l: (doc.playlists || []).length }, JSON.stringify(doc));
  }
  async function start() { let t = await read(); if (whole(t)) return { t }; for (const x of await list()) { t = await copy(x.id); if (whole(t)) return { t, old: true }; } return null; }      // a file that can't be read: the newest copy that can
  async function copy(id) { if (!parse(id)) return ""; try { const b = await fsp.readFile(path.join(C, id)); return await new Promise((res, rej) => zlib.gunzip(b, { maxOutputLength: 256e6 }, (e, x) => (e ? rej(e) : res(x.toString("utf8"))))); } catch (e) { return ""; } }
  function handle(req, res, p, query, g) {
    if (p !== "/library" && p.indexOf("/library/") !== 0) return false; if (!g.allowed(req)) { req.resume(); g.deny(res, "cross-origin use of the library"); return true; }
    const out = (code, b) => { if (res.writableEnded) return; res.writeHead(code, { "Content-Type": "application/json", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" }); res.end(typeof b === "string" ? b : JSON.stringify(b)); }, fail = (e) => out(500, { ok: false, full: !!e && e.code === "ENOSPC", error: "The library couldn\u2019t be written: " + ((e && e.code) || "unknown") });
    if (req.method === "GET") {
      if (p === "/library") one(start).then((x) => { if (x) out(x.old ? 203 : 200, x.t); else { res.writeHead(204, { "Cache-Control": "no-store" }); res.end(); } }, fail);
      else if (p === "/library/copies") one(list).then(async (l) => { for (const x of l) { try { x.size = (await fsp.stat(path.join(C, x.id))).size; } catch (e) {} } out(200, { ok: true, dir: C, list: l }); }, fail);
      else if (p === "/library/copy") one(() => copy(String(query.id || ""))).then((t) => (t ? out(200, t) : out(404, { ok: false, error: "That copy isn\u2019t there any more." })), fail);
      else out(404, { ok: false });
      return true;
    }
    if (req.method === "POST" && p === "/library/keep") { req.resume(); one(keep).then((r) => out(200, r), fail); return true; }
    if (req.method !== "POST" || (p !== "/library" && p !== "/library/patch")) { req.resume(); out(405, { ok: false }); return true; }
    const int = (v) => Math.max(0, Math.floor(+v) || 0), h = { n: int(query.n), at: now(), p: int(query.p), l: int(query.l) }, why = /^[a-z]{2,12}$/.test(query.why || "") ? query.why : ""; const parts = []; let n = 0, cut = false;
    req.on("data", (c) => { n += c.length; if (n <= 256e6) parts.push(c); }); req.on("aborted", () => { cut = true; }); req.on("error", () => { cut = true; });
    req.on("end", () => { if (cut || (req.headers["content-length"] && +req.headers["content-length"] !== n)) return; const t = n > 256e6 ? "" : Buffer.concat(parts).toString("utf8"); if (!h.n || t[0] !== "{" || t[t.length - 1] !== "}") return out(400, { ok: false, error: "That isn\u2019t a library." });
      if (p === "/library/patch") { let x = null; try { x = JSON.parse(t); } catch (e) {} return x ? one(() => patch(h, x)).then((r) => out(200, r), fail) : out(400, { ok: false }); } one(() => save(h, t, why)).then((r) => out(200, r), fail); });
    return true;
  }
  return { handle, save: (h, d, w) => one(() => save(h, d, w)), list: () => one(list), idle: () => q };
}
/* BUILDER'S DESIGNS, KEPT BY THEMSELVES. What stands on Preview is one design that is written over with every change, and
   Undo ends with the window. So the app hands a design in now and then as it is made, always before something takes its
   place, when it goes on air, and when a saved look is deleted or saved over (POST /designs, with ?why=). Each is a plain
   file (JSON, gzip) in "designs" beside the library, once: the same design handed in again only gets the newer time. All
   of two weeks are kept, then one a day for four months, then one a month for a year; and never more than fit in `room`. */
function createDesigns(o) {
  const C = o.dir, now = o.now || Date.now, MAX = o.max || 500, ROOM = o.room || 5e8, BIG = 64e6, fsp = fs.promises, DAY = 864e5, cr = require("crypto"), heads = new Map();
  const nameOf = (x) => [x.at, x.n, x.h].join("-") + (x.why ? "-" + x.why : "") + ".json.gz", parse = (f) => { const m = /^(\d{12,14})-(\d{1,4})-([0-9a-f]{12})(?:-([a-z]{2,12}))?\.json\.gz$/.exec(f); return m ? { id: f, at: +m[1], n: +m[2], h: m[3], why: m[4] || "" } : null; };
  let q = Promise.resolve(); const one = (f) => { const p = q.then(f); q = p.catch(() => {}); return p; };
  const files = async () => (await fsp.readdir(C).catch(() => [])).map(parse).filter(Boolean).sort((a, b) => b.at - a.at), unzip = (b, x) => new Promise((res, rej) => zlib.gunzip(b, Object.assign({ maxOutputLength: 256e6 }, x), (e, t) => (e ? rej(e) : res(t.toString("utf8")))));
  // what it is called and the names of its layers stand first in the file: the list reads only that much
  async function head(x) { if (heads.has(x.h)) return heads.get(x.h); let h = null, r = { look: "", names: [] }; try { h = await fsp.open(path.join(C, x.id), "r"); const b = Buffer.alloc(8192), k = await h.read(b, 0, 8192, 0), t = await unzip(b.subarray(0, k.bytesRead), { finishFlush: zlib.constants.Z_SYNC_FLUSH }), i = t.indexOf(',"cfg":'); if (i > 0) { const j = JSON.parse(t.slice(0, i) + "}"); r = { look: String(j.look || ""), names: (Array.isArray(j.names) ? j.names : []).map(String) }; } } catch (e) {} finally { if (h) await h.close().catch(() => {}); } heads.set(x.h, r); return r; }
  async function thin() {
    const l = await files(), t = now(), seen = new Set(), key = (at, m) => { const d = new Date(at); return d.getFullYear() + "-" + d.getMonth() + (m ? "" : "-" + d.getDate()); }; let n = 0, by = 0;
    for (const x of l) { const age = t - x.at, k = age < 14 * DAY ? "" : age < 120 * DAY ? "d" + key(x.at) : age < 366 * DAY ? "m" + key(x.at, true) : "-"; let size = 0; try { size = (await fsp.stat(path.join(C, x.id))).size; } catch (e) {}
      if (k !== "-" && !(k && seen.has(k)) && n < MAX && (!n || by + size <= ROOM)) { if (k) seen.add(k); n++; by += size; continue; } await fsp.unlink(path.join(C, x.id)).catch(() => {}); }
  }
  async function save(t, why, look) {
    let c = null; try { c = JSON.parse(t); } catch (e) {} const el = c && Array.isArray(c.elements) ? c.elements.filter((e) => e && typeof e === "object") : []; if (!el.length) return { ok: false, error: "That isn\u2019t a design." };
    const x = { at: now(), n: Math.min(el.length, 9999), h: cr.createHash("sha1").update(t).digest("hex").slice(0, 12), why }, l = await files(), was = l.find((y) => y.h === x.h); if (l[0] && l[0].at >= x.at && l[0] !== was) x.at = l[0].at + 1; x.id = nameOf(x);
    if (was) { if (!why) x.id = nameOf(Object.assign(x, { why: was.why })); if (x.id !== was.id) await fsp.rename(path.join(C, was.id), path.join(C, x.id)); return { ok: true, id: x.id, again: true }; }
    const cut = (v, n) => String(v || "").replace(/\s+/g, " ").trim().slice(0, n), text = '{"at":' + x.at + ',"look":' + JSON.stringify(cut(look, 80)) + ',"names":' + JSON.stringify(el.slice(0, 12).map((e) => cut(e.name || e.type, 60))) + ',"cfg":' + t + "}";
    await putWhole(path.join(C, x.id), await new Promise((res, rej) => zlib.gzip(text, (e, b) => (e ? rej(e) : res(b))))); await thin(); return { ok: true, id: x.id };
  }
  function handle(req, res, p, query, g) {
    if (p !== "/designs" && p !== "/designs/one") return false; if (!g.allowed(req)) { req.resume(); g.deny(res, "cross-origin use of the designs"); return true; }
    const out = (code, b) => { if (res.writableEnded) return; res.writeHead(code, { "Content-Type": "application/json", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" }); res.end(typeof b === "string" ? b : JSON.stringify(b)); }, fail = (e) => out(500, { ok: false, error: "The design couldn\u2019t be kept: " + ((e && e.code) || "unknown") });
    if (req.method === "GET") {
      if (p === "/designs") one(async () => { const l = await files(); for (const x of l) Object.assign(x, await head(x)); return l; }).then((l) => out(200, { ok: true, dir: C, list: l }), fail);
      else one(async () => (parse(String(query.id || "")) ? unzip(await fsp.readFile(path.join(C, String(query.id)))) : "")).then((t) => (t ? out(200, t) : out(404, { ok: false })), () => out(404, { ok: false, error: "That design isn\u2019t there any more." }));
      return true;
    }
    if (req.method !== "POST" || p !== "/designs") { req.resume(); out(405, { ok: false }); return true; }
    const why = /^[a-z]{2,12}$/.test(query.why || "") ? query.why : "", parts = []; let n = 0, cut = false; req.on("data", (c) => { n += c.length; if (n <= BIG) parts.push(c); }); req.on("aborted", () => { cut = true; }); req.on("error", () => { cut = true; });
    req.on("end", () => { if (cut) return; if (n > BIG) return out(413, { ok: false, error: "That design is too large to keep." }); one(() => save(Buffer.concat(parts).toString("utf8"), why, query.look)).then((r) => out(r.ok ? 200 : 400, r), fail); });
    return true;
  }
  return { handle, save: (t, w, l) => one(() => save(t, w, l)), list: () => one(files), idle: () => q };
}
const ownIps = () => [].concat(...Object.values(require("os").networkInterfaces())).filter((a) => a && (a.family === "IPv4" || a.family === 4));
function createGear(o) {
  const dgram = require("dgram"), cr = require("crypto"), ports = Object.assign({ artnet: 6454, sacn: 5568 }, o.ports), WAIT = o.wait || 4000, STEP = 25, AGAIN = 800, lit = new Map(), cid = cr.randomBytes(16);
  let sock = null, tick = null, shut = false; const say = (t) => Object.assign(new Error(t), { say: true });
  const NET = { ECONNREFUSED: "It is there, but it refused: is the port right, and is remote control switched on in it?", ENOTFOUND: "There is nothing with that name on the network.", EAI_AGAIN: "There is nothing with that name on the network.", EHOSTUNREACH: "It can't be reached. Is it on, and on this network?", EHOSTDOWN: "It can't be reached. Is it on, and on this network?", ENETUNREACH: "This computer isn't on that network.", EADDRNOTAVAIL: "This computer isn't on that network.", ENETDOWN: "This computer isn't on a network.", ECONNRESET: "It hung up.", EPIPE: "It hung up.", ETIMEDOUT: "It didn't answer.", EACCES: "This computer's firewall doesn't let it out.", EPERM: "This computer's firewall doesn't let it out." };
  const words = (e) => (e && e.say ? e.message : (e && NET[e.code]) || "It couldn't be sent" + (e && e.code ? " (" + e.code + ")" : "") + ".");
  const plain = (b) => b.toString("latin1").replace(/[^\x20-\x7e]+/g, " ").trim().slice(0, 200);
  // one socket for everything that goes out over UDP. It may send to a whole network at once, which some boxes want
  function udp() { return new Promise((ok, no) => { if (sock) return ok(sock); const s = dgram.createSocket("udp4"); let up = false; s.on("error", (e) => { if (sock === s) sock = null; try { s.close(); } catch (x) {} if (!up) no(e); }); s.on("message", () => {});
    s.bind(0, () => { up = true; if (shut) { try { s.close(); } catch (x) {} return no(say("The app is closing.")); } if (sock) { try { s.close(); } catch (x) {} return ok(sock); } try { s.setBroadcast(true); s.setMulticastTTL(8); } catch (x) {} s.unref(); sock = s; ok(s); }); }); }
  const put = (b, port, host) => udp().then((s) => new Promise((ok, no) => s.send(b, port, host, (e) => (e ? no(e) : ok()))));
  const later = (ms) => new Promise((r) => setTimeout(r, ms));
  // connects, says its piece and hangs up. talk(what came so far): what to send now, or null for "wait for more"; true ends it
  function tcp(host, port, talk) { return new Promise((ok, no) => { let got = Buffer.alloc(0), over = false; const s = net.connect({ host, port }), t = setTimeout(() => end(say(s.connecting ? "It didn't answer. Is it on, and is the address right?" : "It let us in, but said nothing back.")), WAIT);
    function end(e) { if (over) return; over = true; clearTimeout(t); if (e) { s.destroy(); no(e); } else { s.end(); setTimeout(() => s.destroy(), 300).unref(); ok(plain(got)); } }
    let held = false; const go = () => { if (over || held) return; let a; try { a = talk(got); } catch (e) { return end(e); } if (a === true) return end(); if (!a) return; got = Buffer.alloc(0); const put = () => { held = false; if (!over) s.write(a.data || a, () => go()); }; if (a.after) { held = true; setTimeout(put, a.after); } else put(); };
    s.setNoDelay(true); s.on("connect", go); s.on("data", (d) => { got = Buffer.concat([got, d]).subarray(-8192); go(); }); s.on("error", end); s.on("close", () => end(say("It hung up."))); }); }
  const line = (b) => /[\r\n]/.test(b.toString("latin1"));
  /* ---- a line that stays open: a program that wants a greeting first, or that only listens while it is connected ----
     One for each place (and greeting), opened by the first thing sent, closed after ten quiet minutes. It is opened
     again by itself when it was closed at the other end. */
  const kept = new Map(), IDLE = o.idle || 600000;
  function keep(key, open) { const was = kept.get(key); if (was) return was.up.then((c) => ({ c, old: true })); if (kept.size >= 24) return Promise.reject(say("That is too many places at once."));
    const c = { over: false, end() { if (c.over) return; c.over = true; clearTimeout(c.t); if (kept.get(key) === c) kept.delete(key); if (c.shut) c.shut(); }, rest() { clearTimeout(c.t); c.t = setTimeout(() => c.end(), IDLE); c.t.unref(); } };
    kept.set(key, c); c.up = open(c).then((put) => { c.put = put; c.rest(); return c; }, (e) => { c.end(); throw e; }); return c.up.then(() => ({ c, old: false })); }
  // a line from before may have died unseen (the program was started again, its network was away): what is sent into it is taken
  // by this computer all the same, and only a moment later it turns out there is nobody. So the first piece waits for that moment,
  // and goes again on a new line; what had arrived is never sent twice
  function along(key, open, data, gap) { let at = 0; const go = (again) => keep(key, open).then(({ c, old }) => { const from = at; const step = () => (at >= data.length ? null : (at > from ? later(gap || 60) : Promise.resolve()).then(() => c.put(data[at])).then(() => (old && at === from ? later(150).then(() => { if (c.over) throw say("It hung up."); }) : null)).then(() => { at++; return step(); }));
    return Promise.resolve(step()).then(() => { c.rest(); return "Sent"; }, (e) => { c.end(); if (old && !again) return go(true); throw e; }); }); return go(false); }
  const tcpLine = (host, port, hi) => (c) => new Promise((ok, no) => { let up = false; const s = net.connect({ host, port }), t = setTimeout(() => fail(say("It didn't answer. Is it on, and is the address right?")), WAIT); const fail = (e) => { clearTimeout(t); s.destroy(); c.end(); if (!up) { up = true; no(e); } };
    c.shut = () => s.destroy(); s.setNoDelay(true); s.setKeepAlive(true, 15000); s.on("data", () => {}); s.on("error", fail); s.on("close", () => fail(say("It hung up.")));
    s.on("connect", () => { clearTimeout(t); hi.reduce((p, b) => p.then(() => { s.write(b); return later(250); }), Promise.resolve()).then(() => { if (up) return; up = true; ok((b) => new Promise((y, n) => (c.over ? n(say("It hung up.")) : s.write(b, (e) => (e ? n(e) : y()))))); }); }); });
  // WebSocket, as RFC 6455 has it: words only, one frame each
  function wsFrame(op, b) { const n = b.length, h = n < 126 ? Buffer.from([128 | op, 128 | n]) : n < 65536 ? Buffer.from([128 | op, 254, n >> 8, n & 255]) : null; if (!h) throw say("That is too much to send."); const m = cr.randomBytes(4), d = Buffer.from(b); for (let i = 0; i < n; i++) d[i] ^= m[i & 3]; return Buffer.concat([h, m, d]); }
  const wsLine = (host, port, path, hi) => (c) => new Promise((ok, no) => { let up = false, sock = null, buf = Buffer.alloc(0); const key = cr.randomBytes(16).toString("base64"), tls = port === 443, fail = (e) => { c.end(); if (!up) { up = true; no(e); } };
    const r = (tls ? require("https") : http).request({ host, port, path, headers: { Connection: "Upgrade", Upgrade: "websocket", "Sec-WebSocket-Key": key, "Sec-WebSocket-Version": "13", "User-Agent": "LowerThirdsEngine" }, timeout: WAIT, ...(tls && near(host) ? { rejectUnauthorized: false } : {}) });
    c.shut = () => { if (sock) { try { sock.write(wsFrame(8, Buffer.alloc(0))); } catch (e) {} sock.end(); setTimeout(() => sock.destroy(), 200).unref(); } else r.destroy(); }; r.on("timeout", () => fail(say("It didn't answer. Is it on, and is the address right?"))); r.on("error", fail);
    r.on("response", (a) => { a.resume(); fail(say("It answered " + a.statusCode + ": that isn't where it listens.")); });
    r.on("upgrade", (a, s, head) => { sock = s; if (a.headers["sec-websocket-accept"] !== cr.createHash("sha1").update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64")) return fail(say("What answered isn't a WebSocket."));
      s.setTimeout(0); s.setNoDelay(true); s.on("error", fail); s.on("close", () => fail(say("It hung up.")));
      const read = (d) => { buf = Buffer.concat([buf, d]); for (;;) { if (buf.length < 2) return; let n = buf[1] & 127, at = 2; if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); at = 4; } else if (n === 127) { if (buf.length < 10) return; n = Number(buf.readBigUInt64BE(2)); at = 10; } if (n > 4194304) return fail(say("It said too much.")); if (buf.length < at + n) return; const op = buf[0] & 15, b = buf.subarray(at, at + n); buf = buf.subarray(at + n); if (op === 8) return fail(say("It hung up.")); if (op === 9) try { s.write(wsFrame(10, b.subarray(0, 125))); } catch (e) {} } }; s.on("data", read); if (head && head.length) read(head);
      const put = (b) => new Promise((y, n) => (c.over ? n(say("It hung up.")) : s.write(wsFrame(1, b), (e) => (e ? n(e) : y())))); hi.reduce((p, b) => p.then(() => put(b)).then(() => later(150)), Promise.resolve()).then(() => { if (up) return; up = true; ok(put); }, fail); }); r.end(); });
  // an address of a network of one's own: what is there makes its own certificate, if it has one at all
  const near = (h) => /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(String(h || "")) && net.isIPv4(String(h));
  // headers a person typed: names and words only, and never the ones that say where it goes and how long it is
  const heads = (l) => (Array.isArray(l) ? l : []).slice(0, 20).reduce((m, x) => { const k = String((x && x[0]) || "").trim(), v = String((x && x[1]) || "").replace(/[^\x20-\x7e]/g, "").trim(); if (/^[A-Za-z0-9-]{1,60}$/.test(k) && v && v.length <= 2000 && !/^(host|content-length|transfer-encoding|connection|upgrade|expect|trailer|te)$/i.test(k)) m[k] = v; return m; }, {});
  function web(q) { return new Promise((ok, no) => { let u; try { u = new url.URL(q.url); } catch (e) { return no(say("That isn't a web address.")); } if (!/^https?:$/.test(u.protocol) || u.username || u.password) return no(say("That isn't a web address."));
    const own = heads(q.headers), has = (k) => Object.keys(own).some((x) => x.toLowerCase() === k); const m = /^(GET|POST|PUT)$/.test(q.method) ? q.method : "GET", body = m === "GET" ? "" : String(q.body || ""), h = Object.assign({ "User-Agent": "LowerThirdsEngine" }, own); if (m !== "GET") { h["Content-Length"] = Buffer.byteLength(body); if (!has("content-type")) h["Content-Type"] = /^\s*[[{]/.test(body) ? "application/json" : /^[^\s=&]+=/.test(body) ? "application/x-www-form-urlencoded" : "text/plain; charset=utf-8"; }
    const r = (u.protocol === "https:" ? require("https") : http).request(u, { method: m, headers: h, timeout: WAIT, ...(u.protocol === "https:" && near(u.hostname) ? { rejectUnauthorized: false } : {}) }, (a) => { const code = a.statusCode || 0; let n = 0, t = ""; a.on("data", (d) => { n += d.length; if (n < 2000) t += d; }); const end = () => { clearTimeout(all); if (code >= 200 && code < 400) ok(plain(Buffer.from(t, "utf8")) || "Done"); else no(say("It answered " + code + (code === 401 || code === 403 ? ": it wants a sign-in." : code === 404 ? ": it has no such address." : "."))); }; a.on("end", end); a.on("error", end); });
    const all = setTimeout(() => r.destroy(say("It didn't answer.")), WAIT + 500); r.on("timeout", () => r.destroy(say("It didn't answer."))); r.on("error", (e) => { clearTimeout(all); no(e); }); r.end(body); }); }
  /* ---- lights ---- */
  const at = (u, now) => { const f = u.from && now < u.t0 + u.ms ? Math.max(0, (now - u.t0) / u.ms) : 1; if (f >= 1) { u.from = null; return u.to; } const d = Buffer.alloc(512); for (let i = 0; i < 512; i++) d[i] = Math.round(u.from[i] + (u.to[i] - u.from[i]) * f); return d; };
  const goes = (u) => (u.proto === "sacn" ? [ports.sacn, u.host || "239.255." + (u.uni >> 8) + "." + (u.uni & 255)] : [ports.artnet, u.host || "255.255.255.255"]);
  function light(u, d, end) { u.seq = u.seq >= 255 ? 1 : u.seq + 1; u.sent = Date.now(); const [port, host] = goes(u); return put(u.proto === "sacn" ? sacnPacket(u.uni, u.seq, d, cid, end) : artnetPacket(u.uni, u.seq, d), port, host).then(() => { u.err = ""; }, (e) => { u.err = words(e); throw e; }); }
  function beat() { const now = Date.now(); lit.forEach((u) => { const moving = !!u.from; if (moving || now - u.sent >= AGAIN) light(u, at(u, now)).catch(() => {}); }); const fast = [...lit.values()].some((u) => u.from); clearTimeout(tick); tick = lit.size && !shut ? setTimeout(beat, fast ? STEP : 200) : null; if (tick) tick.unref(); }
  function dmx(q) {
    const proto = q.proto === "sacn" ? "sacn" : "artnet", host = q.host ? gearHost(q.host) : "", uni = Number(q.uni); if (q.host && !host) throw say("That isn't an address."); if (!Number.isInteger(uni) || uni < (proto === "sacn" ? 1 : 0) || uni > (proto === "sacn" ? 63999 : 32767)) throw say("There is no such universe.");
    const k = String(q.k || "").slice(0, 80), key = [proto, host, uni].join("|"); let u = lit.get(k); if (u && u.key !== key) { lit.delete(k); u = null; } if (!u) { u = { key, proto, host, uni, seq: 0, sent: 0, err: "", to: Buffer.alloc(512), from: null, t0: 0, ms: 0 }; if (lit.size >= 32) throw say("That is too many sets of lights."); lit.set(k, u); }
    const now = Date.now(), was = Buffer.from(at(u, now)), to = Buffer.from(u.to), ms = Math.max(0, Math.min(600000, Number(q.ms) || 0)); if (q.dark) to.fill(0); (Array.isArray(q.set) ? q.set : []).slice(0, 512).forEach((x) => { const c = Number(x && x[0]), v = Number(x && x[1]); if (Number.isInteger(c) && c >= 1 && c <= 512 && v >= 0 && v <= 255) to[c - 1] = Math.round(v); });
    u.to = to; u.from = ms ? was : null; u.t0 = now; u.ms = ms; return light(u, at(u, now)).then(() => { beat(); return "Done"; }, (e) => { beat(); throw e; });
  }
  // the lights are the desk's again: for sACN it is said (three times, as the standard has it), Art-Net has no word for it
  function dark(k) { const u = lit.get(String(k || "")); if (!u) return Promise.resolve("Done"); lit.delete(String(k)); const d = u.to; return u.proto === "sacn" ? light(u, d, true).then(() => light(u, d, true)).then(() => light(u, d, true)).then(() => "Done") : Promise.resolve("Done"); }
  /* ---- a light desk that runs Shows ---- */
  const SILENT = o.silent || 3000; let ear = null, tEar = null, told = null;
  const earSay = () => ({ on: !!ear, proto: ear ? ear.proto : "", uni: ear ? ear.uni : 0, from: ear && (ear.last || ear.proto === "osc") ? ear.from : "", err: ear ? ear.err : "", ip: ownIps().filter((a) => !a.internal).map((a) => a.address) });
  function earTell(m) { const c = o.host && o.host(); if (!c) { told = null; return; } if (ear && ear.last && told !== c && !m.all) m = { all: ear.last.toString("base64") }; told = c; try { c.write("data: " + JSON.stringify(Object.assign({ type: "desk", s: earSay() }, m)) + "\n\n"); } catch (e) {} }
  function heard(e, r, who) {
    if (ear !== e || !r || r.uni !== e.uni) return; const now = Date.now(); if (e.who !== who && e.last) return; if (r.end) { if (e.last) { e.last = null; earTell({}); } return; }
    e.at = now; const was = e.last; e.who = who; e.from = who.split(" ")[0]; e.last = r.d; if (!was) { e.ch = {}; return earTell({ all: r.d.toString("base64") }); }
    let any = false; for (let i = 0; i < 512; i++) if (was[i] !== r.d[i]) { e.ch[i + 1] = r.d[i]; any = true; } if (any && !e.t) { const go = () => { e.t = null; if (ear !== e) return; const ch = e.ch; e.ch = {}; earTell({ ch }); }; e.t = setTimeout(go, 25); e.t.unref(); } }
  function deaf() { const e = ear; ear = null; clearInterval(tEar); tEar = null; if (e) { clearTimeout(e.t); if (e.sock) try { e.sock.close(); } catch (x) {} } }
  // (over OSC, uni is the port it comes in at)
  function listen(q) { const proto = q.proto === "osc" ? "osc" : q.proto === "sacn" ? "sacn" : "artnet", uni = Number(q.uni); if (proto === "osc") { if (!Number.isInteger(uni) || uni < 1024 || uni > 65535) throw say("The port has to be a number from 1024 to 65535."); } else if (!Number.isInteger(uni) || uni < (proto === "sacn" ? 1 : 0) || uni > (proto === "sacn" ? 63999 : 32767)) throw say("There is no such universe.");
    if (ear && ear.proto === proto && ear.uni === uni && ear.sock) { told = null; if (ear.last) earTell({}); return Promise.resolve(""); } deaf();
    const e = ear = { proto, uni, sock: null, last: null, from: "", who: "", at: 0, err: "", ch: {}, t: null }, s = dgram.createSocket({ type: "udp4", reuseAddr: true });
    s.on("message", (b, w) => { const who = w.address + " " + w.port; if (proto === "osc") { const l = ear === e ? oscRead(b) : []; if (l.length) { e.from = w.address; earTell({ osc: l }); } return; } if (sock && w.port === sock.address().port && ownIps().some((a) => a.address === w.address)) return;
      if (proto === "sacn") { const r = sacnRead(b); if (r && r.cid !== cid.toString("hex")) heard(e, r, w.address + " " + r.cid); return; }
      if (b.length >= 12 && b.toString("latin1", 0, 8) === "Art-Net\0" && b.readUInt16LE(8) === 0x2000) { const l = ownIps(), near = l.find((a) => !a.internal && a.address.split(".").slice(0, 3).join() === w.address.split(".").slice(0, 3).join()) || l.find((a) => a.address === w.address) || l.find((a) => !a.internal); if (near) try { s.send(artnetHere(near.address, uni), w.port, w.address, () => {}); } catch (x) {} return; }
      heard(e, artnetRead(b), who); });
    return new Promise((ok, no) => { let up = false; s.on("error", (x) => { if (e.sock === s) { e.sock = null; e.err = words(x); earTell({}); } try { s.close(); } catch (y) {} if (!up) { if (ear === e) deaf(); no(/^(EADDRINUSE|EACCES)$/.test(x.code) ? say(proto === "osc" ? "Another program on this computer uses that port. Choose another one." : "Another program on this computer has the lighting port to itself. Close it first.") : x); } });
      s.bind(proto === "osc" ? uni : ports[proto], o.earHost, () => { up = true; if (ear !== e || shut) { try { s.close(); } catch (x) {} return ok(""); } e.sock = s; if (proto === "sacn") { const g = "239.255." + (uni >> 8) + "." + (uni & 255); ownIps().forEach((a) => { try { s.addMembership(g, a.address); } catch (x) {} }); }
        tEar = setInterval(() => { if (ear === e && e.last && Date.now() - e.at > SILENT) { e.last = null; e.who = ""; earTell({}); } }, 500); tEar.unref(); s.unref(); ok(""); }); }); }
  function run(q) {
    if (q.do === "listen") return listen(q).then(() => earSay()); if (q.do === "listenoff") { deaf(); return Promise.resolve(earSay()); } if (q.do === "listened") return Promise.resolve(earSay());
    if (q.do === "dmx") return dmx(q); if (q.do === "dmxoff") return dark(q.k); if (q.do === "http") return (Array.isArray(q.next) ? q.next : []).slice(0, 4).reduce((p, u) => p.then(() => web(u && typeof u === "object" ? u : { url: String(u), method: "GET" })), web(q));
    const host = gearHost(q.host), port = gearPort(q.port); if (!host) throw say("It has no address yet."); if (!port) throw say("It has no port yet.");
    const data = (Array.isArray(q.data) ? q.data : [q.data]).slice(0, 8).map((d) => Buffer.from(String(d || ""), "base64")).filter((b) => b.length); if (!data.length) throw say("There is nothing to send.");
    const hi = (Array.isArray(q.hi) ? q.hi : []).slice(0, 4).map((d) => Buffer.from(String(d || ""), "base64")).filter((b) => b.length), hold = () => cr.createHash("sha1").update([host, port, q.path || "", ...hi].join("|")).digest("hex");
    if (q.do === "ws") { const path = String(q.path || "/"); if (!/^\/[\x21-\x7e]*$/.test(path)) throw say("That isn't an address."); return along("ws " + hold(), wsLine(host, port, path, hi), data, Number(q.gap)); }
    if (q.do === "tcp" && q.hold) return along("tcp " + hold(), tcpLine(host, port, hi), data, Math.min(2000, Number(q.gap) || 0));
    if (q.do === "udp") return data.reduce((p, b, i) => p.then(() => (i ? later(40) : null)).then(() => put(b, port, host)), Promise.resolve()).then(() => "Sent");
    if (q.do === "tcp") { let i = q.hello ? -1 : 0; return tcp(host, port, (got) => { if (i < 0) { if (!line(got)) return null; i = 0; } else if (i > 0 && q.answer && !line(got)) return null; if (i > 0 && q.answer && /^\s*(1\d\d |ERR)/i.test(got.toString("latin1"))) throw say("It said: " + plain(got)); if (i >= data.length) return true; const d = data[i++]; return i > 1 && q.gap ? { after: Math.min(2000, Number(q.gap) || 0), data: d } : d; }); }
    if (q.do === "pj") { let sent = false; return tcp(host, port, (got) => { if (!line(got)) return null; const t = got.toString("latin1"); if (sent) { if (/ERRA/i.test(t)) throw say("The password isn't right."); const e = /=ERR(\d)/i.exec(t); if (e) throw say({ 1: "It can't do that.", 2: "It has no such input.", 3: "It can't do that now: it may still be warming up or cooling down.", 4: "It says something is wrong with it." }[e[1]] || "It said no."); return true; }
        const m = /PJLINK (\d)(?: ([0-9a-f]+))?/i.exec(t); if (!m) throw say("What answered isn't a PJLink projector."); if (m[1] === "1" && !q.pw) throw say("It wants a password. Type it in the Equipment window."); sent = true; return Buffer.concat([Buffer.from(m[1] === "1" ? cr.createHash("md5").update(m[2] + String(q.pw)).digest("hex") : ""), data[0]]); }); }
    throw say("There is no such thing to do.");
  }
  function handle(req, res, p, gate) {
    if (p !== "/gear") return false; const json = (code, obj) => { if (res.writableEnded) return true; gate.cors(res, req); res.writeHead(code, { "Content-Type": "application/json", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" }); res.end(JSON.stringify(obj)); return true; };
    if (!gate.allowed(req)) { req.resume(); gate.deny(res, "cross-origin use of the equipment"); return true; }
    if (req.method !== "POST") return json(405, { ok: false, error: "no such thing" });
    const parts = []; let n = 0; req.on("data", (c) => { n += c.length; if (n <= 65536) parts.push(c); });
    req.on("end", () => { let q = null; try { q = n > 65536 ? null : JSON.parse(Buffer.concat(parts).toString("utf8")); } catch (e) {} if (!q || typeof q !== "object") return json(400, { ok: false, error: "bad json" });
      Promise.resolve().then(() => run(q)).then((text) => json(200, text && typeof text === "object" ? { ok: true, desk: text } : { ok: true, text: text || "" }), (e) => json(200, { ok: false, error: words(e) })); });
    return true;
  }
  return { handle, run, close() { shut = true; deaf(); clearTimeout(tick); lit.clear(); [...kept.values()].forEach((c) => c.end()); if (sock) { try { sock.close(); } catch (e) {} sock = null; } } };
}

/* WINDOWS OF OTHER PROGRAMS as a live input, "input:win:<id>": a call in Zoom, Teams or FaceTime,
   a phone mirrored to this computer. The installed app (wins.js, here as o.desk) lists the
   windows that are open and keeps a hidden page of ours looking at the one that is wanted: that
   page (GRAB_PAGE) sends each picture here as a JPEG, and here every screen that shows it gets the
   newest one, OBS and Wi-Fi screens too, however many there are. A screen asks for the picture
   after the one it has and waits for it, so a slow one skips pictures and never falls behind.
   Nothing looks at a window while no screen asks for it.
   A window is known by its number while it is open. When it is closed and opened again it is
   found by its title and its program (the icon), and only when there is no doubt (pick);
   anything less sure is left to the operator, because the wrong window on air is worse than none.
   o: file, desk, port(), consoles() */
const GRAB_PAGE = "<!doctype html><meta charset=utf-8><title>Lower Thirds Engine</title><script>(" + (async function () {
  const q = new URLSearchParams(location.search), at = "/grab/" + q.get("id") + "?k=" + encodeURIComponent(q.get("k"));
  const keep = new OffscreenCanvas(2, 2), out = new OffscreenCanvas(2, 2), kx = keep.getContext("2d", { alpha: false }), ox = out.getContext("2d", { alpha: false });
  let trim = [0, 0, 0, 0], has = false, dirty = false, busy = false, over = false, track = null;
  const end = () => { over = true; try { track.stop(); } catch (e) {} };
  const say = async (body, more) => {
    const r = await fetch(at + (more || ""), { method: "POST", body: body || "", headers: { "Content-Type": body ? "image/jpeg" : "text/plain" } }), j = await r.json();
    if (!j.ok) return end();
    if (String(j.trim) !== String(trim)) { trim = j.trim; dirty = has; push(); } };
  const push = async () => {
    if (busy || over) return; busy = true;
    try { while (dirty && !over) { dirty = false;
      const W = keep.width, H = keep.height, [t, r, b, l] = trim.map((v, i) => Math.round((i % 2 ? W : H) * v / 100)), w = Math.max(2, W - l - r), h = Math.max(2, H - t - b);
      if (out.width !== w || out.height !== h) { out.width = w; out.height = h; }
      ox.drawImage(keep, l, t, w, h, 0, 0, w, h);
      await say(await out.convertToBlob({ type: "image/jpeg", quality: 0.84 }), "&w=" + w + "&h=" + h); } }
    catch (e) { dirty = true; await new Promise((r) => setTimeout(r, 300)); }
    busy = false; if (dirty && !over) push(); };
  try {
    const st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { mandatory: { chromeMediaSource: "desktop", chromeMediaSourceId: q.get("src"), maxWidth: 1920, maxHeight: 1080, maxFrameRate: 30 } } });
    track = st.getVideoTracks()[0];
    setInterval(() => { if (!over && !busy) say(null, "&beat=1").catch(() => {}); }, 1000);
    const rd = new MediaStreamTrackProcessor({ track }).readable.getReader();
    for (;;) { const { value: f, done } = await rd.read(); if (done || over) break;
      if (keep.width !== f.displayWidth || keep.height !== f.displayHeight) { keep.width = f.displayWidth; keep.height = f.displayHeight; }
      kx.drawImage(f, 0, 0, keep.width, keep.height); f.close(); has = dirty = true; push(); }
    if (!over) await say(null, "&end=1");
  } catch (e) { say(null, "&err=" + encodeURIComponent(String(e && e.name || e))).catch(() => {}); }
}).toString() + ")()</script>";
const WIN_ID = /^[a-z0-9]{6,20}$/;
function createWins(o) {
  const cr = require("crypto"), desk = o.desk || null, LOOK = o.look || 2500, IDLE = o.idle || 8000, HOLD = o.hold || 8000, FIRST = o.first || 6000, DEAD = o.dead || 5000, STILL = o.still || 4000, MOST = 12582912;
  let list = [], loaded = false, tTell = null, tMind = null, shut = false, serial = 0; const run = new Map(), was = new Map(), born = cr.randomBytes(3).toString("hex");      // was: what is remembered of one until the app stops: {here, beside, jpg, tag}; born: a tag from before a restart is never one from after it
  const mem = (id) => { let k = was.get(id); if (!k) was.set(id, k = { here: false, beside: new Set() }); return k; };
  const str = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
  const called = (t) => t.replace(/^\(\d+\)\s*/, "").replace(/\s*\b\d{1,2}(:\d\d){1,2}$/, "").trim() || t;      // "(3) Zoom Meeting 40:21": what counts in a title isn't its name
  const trimOf = (t) => { const l = [0, 1, 2, 3].map((i) => Math.max(0, Math.min(45, Math.round((+(Array.isArray(t) ? t : [])[i] || 0) * 10) / 10))); return l; };
  const norm = (w) => ({ id: typeof w.id === "string" && WIN_ID.test(w.id) ? w.id : cr.randomBytes(6).toString("hex"), name: str(w.name, 60) || str(w.title, 60) || "Window", title: str(w.title, 300), app: /^[0-9a-f]{16}$/.test(w.app) ? w.app : "", src: /^window:[\d:]{1,40}$/.test(w.src) ? w.src : "", trim: trimOf(w.trim) });
  function load() { if (loaded) return; loaded = true; try { const j = JSON.parse(fs.readFileSync(o.file, "utf8")); list = (Array.isArray(j.list) ? j.list : []).filter((w) => w && typeof w === "object").slice(0, 40).map(norm); } catch (e) {} }
  function save() { try { fs.mkdirSync(path.dirname(o.file), { recursive: true }); const tmp = o.file + ".tmp"; fs.writeFileSync(tmp, JSON.stringify({ v: 1, list }), { mode: 0o600 }); fs.renameSync(tmp, o.file); return true; } catch (e) { console.error("[windows] can't be saved: " + ((e && e.message) || e)); return false; } }
  const info = () => { load(); return { here: !!desk, os: desk ? desk.platform : "", list: list.map((w) => { const r = run.get(w.id), k = was.get(w.id) || {}; return { id: w.id, name: w.name, title: w.title, trim: w.trim, st: r ? r.st : "off", why: r ? r.why : "", still: (r && r.tagAt) || k.tag || "" }; }) }; };
  function tell() { if (tTell || shut) return; tTell = setTimeout(() => { tTell = null; const m = "data: " + JSON.stringify({ type: "wins", s: info() }) + "\n\n"; o.consoles().forEach((c) => { try { c.write(m); } catch (e) {} }); }, 30); }
  const say = (r, st, why) => { if (r.st === st && r.why === (why || "")) return; r.st = st; r.why = why || ""; if (r.jpg) r.tagAt = r.tag; tell(); };

  /* ---- which of the open windows it is ----
     While it is open its number tells (kept in the file too, for when this app is started again; a
     number from before counts only with the same title and program, as another window can have it by
     now). After that its title and its program do: only when exactly one window fits, one that wasn't
     open already beside the one that was chosen, and no other window in the list could be meant by it.
     Two phones shown by the same program have the same title, and so do two calls. */
  const titled = (s, w) => called(s.name) === called(w.title), fits = (s, w) => !!w.app && s.app === w.app && titled(s, w);
  function pick(l, w) {
    const k = mem(w.id), n = w.src && l.find((s) => s.id === w.src); if (n && (fits(n, w) || (k.here && (titled(n, w) || (!!w.app && n.app === w.app))))) return n;
    const more = list.filter((x) => x !== w && !(w.src && x.src === w.src)), m = l.filter((s) => fits(s, w) && !k.beside.has(s.id) && !more.some((x) => x.src === s.id));
    return !m.length ? null : m.length > 1 || more.some((x) => fits(m[0], x) && !l.some((s) => s.id === x.src)) ? "which" : m[0]; }
  // it is that one. Whatever else was the same window (one call, trimmed in two ways) goes along with it
  function took(w, s) { const old = w.src, app = w.app; list.forEach((x) => { if (x === w || (old && x.src === old)) { x.src = s.id; mem(x.id).here = true; } }); if (!w.app) w.app = s.app; if (w.src !== old || w.app !== app) save(); }
  // the windows that are open now ({ids}: their numbers and titles only, which costs next to nothing)
  const seen = (l) => { const ids = l.map((s) => s.id); list.forEach((w) => { const k = was.get(w.id); if (k && k.here && ids.includes(w.src)) ids.forEach((i) => { if (i !== w.src) k.beside.add(i); }); }); return l; };
  const all = (q) => Promise.resolve().then(() => desk.list(q)).then((l) => (Array.isArray(l) ? l : []), () => []).then(seen);
  async function find(w) { let l = await all({ ids: true }); if (!l.some((s) => s.id === w.src || titled(s, w))) return null; l = await all({}); const s = pick(l, w); if (s && s !== "which") { took(w, s); seen(l); } return s; }

  /* ---- looking at it, while a screen asks ---- */
  const on = (r) => !shut && run.get(r.w.id) === r;
  function begin(w) { const r = { w, st: "look", why: "", key: "", jpg: null, n: 0, got: 0, turn: 0, redo: false, tag: "", tagAt: "", at: 0, beat: 0, seen: Date.now(), waits: new Set(), t: null, no: ++serial, chk: 0 }; run.set(w.id, r); look(r); mind(); tell(); return r; }
  function look(r) {
    clearTimeout(r.t); r.key = ""; const turn = ++r.turn;
    find(r.w).then((s) => {
      if (!on(r) || r.turn !== turn) return;
      if (!s || s === "which") { gone(r, s || (desk.access() === "granted" ? "closed" : "nothing")); return; }      // macOS shows no windows to an app that isn't allowed to see them
      const had = r.got; r.key = cr.randomBytes(12).toString("hex"); r.beat = Date.now();
      r.t = setTimeout(() => { if (on(r) && r.got === had) gone(r, "nothing"); }, FIRST);
      desk.open(r.w.id, "http://localhost:" + o.port() + "/grab?id=" + r.w.id + "&k=" + r.key + "&src=" + encodeURIComponent(s.id)); }).catch((e) => { console.error("[windows] " + ((e && e.message) || e)); }); }
  // it isn't there: the screens let go of its picture, and it is looked for until it is back
  function gone(r, why) { clearTimeout(r.t); r.turn++; r.key = ""; desk.close(r.w.id); if (r.jpg) last(r); r.jpg = null; say(r, "lost", why); flush(r); r.t = setTimeout(() => { if (on(r)) look(r); }, LOOK); }
  const last = (r) => Object.assign(mem(r.w.id), { jpg: r.jpg, tag: r.tag });
  function end(id) { const r = run.get(id); if (!r) return; run.delete(id); clearTimeout(r.t); if (r.jpg) last(r); r.jpg = null; flush(r); try { desk.close(id); } catch (e) {} tell(); }
  function mind() { if (tMind) return; tMind = setInterval(() => { const now = Date.now();
    run.forEach((r, id) => {
      if (!r.waits.size && now - r.seen > IDLE) return end(id);                       // no screen shows it any more
      if (r.key && r.st !== "look" && now - r.beat > DEAD) { if (r.redo) return gone(r, "nothing"); r.redo = true; return look(r); }      // our own page there has stopped: once more, and then no old picture is left standing
      // nothing moved for a while: most likely nothing moves. But a window that is minimised stands still too
      if (r.key && r.jpg && now - r.at > STILL && now - r.chk > STILL) { r.chk = now; all({ ids: true }).then((l) => { if (on(r) && r.jpg && now >= r.at) say(r, l.length && !l.some((s) => s.id === r.w.src) ? "still" : "on"); }); } });
    if (!run.size) { clearInterval(tMind); tMind = null; } }, Math.min(1000, IDLE / 4)); if (tMind.unref) tMind.unref(); }

  /* ---- a screen asks for the picture after the one it has ---- */
  const H = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  const send = (res, r) => { res.writeHead(200, Object.assign({ "Content-Type": "image/jpeg", "Content-Length": r.jpg.length, "X-LT-N": r.tag }, H)); res.end(r.jpg); };
  const none = (res, tag) => { res.writeHead(204, Object.assign({ "X-LT-N": tag }, H)); res.end(); };
  function flush(r) { const l = [...r.waits]; if (!l.length) return; r.waits.clear(); r.seen = Date.now(); l.forEach((q) => { clearTimeout(q.t); if (q.res.destroyed) return; if (r.jpg && q.may()) send(q.res, r); else none(q.res, "x"); }); }
  function view(req, res, id, after) {
    load(); const w = list.find((x) => x.id === id); if (!w || !desk) { res.writeHead(404, H); return res.end(); }
    const r = run.get(id) || begin(w); r.seen = Date.now();
    if (r.jpg && r.tag !== after) return send(res, r);
    if (!r.jpg && r.st === "lost" && after !== "x") return none(res, "x");
    const q = { res, may: req.ltMay || (() => true), t: setTimeout(() => { r.waits.delete(q); r.seen = Date.now(); none(res, after); }, HOLD) }; r.waits.add(q);
    res.on("close", () => { clearTimeout(q.t); if (r.waits.delete(q)) r.seen = Date.now(); }); }

  /* ---- our page beside that window sends one ---- */
  function got(req, res, id, q) {
    const r = run.get(id), json = (j) => { if (res.destroyed) return; res.writeHead(200, Object.assign({ "Content-Type": "application/json" }, H)); res.end(JSON.stringify(j)); };
    if (!r || !r.key || q.k !== r.key) { req.resume(); return json({ ok: false }); }
    const parts = []; let n = 0; req.on("data", (d) => { n += d.length; if (n <= MOST) parts.push(d); }); req.on("end", () => {
      if (!on(r) || q.k !== r.key) return json({ ok: false }); r.beat = Date.now();
      if (q.end || q.err) { json({ ok: false }); return gone(r, q.err ? "nothing" : "closed"); }
      if (n > 3 && n <= MOST) { const b = Buffer.concat(parts, n); if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) { clearTimeout(r.t); r.got++; r.redo = false;
        if (!r.jpg || !r.jpg.equals(b)) { r.jpg = b; r.tag = born + "-" + r.no + "-" + ++r.n; r.at = Date.now(); say(r, "on"); flush(r); } } }      // the same picture again is a window that stands still
      json({ ok: true, trim: r.w.trim }); }); }

  /* ---- what the console asks for ---- */
  async function control(b) {
    load(); const w = list.find((x) => x.id === b.id);
    if (b.do === "add") {      // a window that is open now; with an id that this computer doesn't know yet, or knows: that one is this window from now on
      if (!desk) return { ok: false, error: "app" }; const l = await all({}), s = l.find((x) => x.id === b.src); if (!s) return { ok: false, error: "gone" };
      const n = norm({ id: b.id, name: b.name || (w && w.name) || called(s.name), title: s.name, app: s.app, src: s.id, trim: w ? w.trim : b.trim }); if (!w && list.length >= 40) return { ok: false, error: "full" };
      end(n.id); was.delete(n.id); mem(n.id).here = true; if (w) list[list.indexOf(w)] = n; else list.push(n); seen(l); const kept = save(); tell(); return { ok: true, id: n.id, kept }; }
    if (b.do === "settings") { if (desk && desk.settings) desk.settings(); return { ok: true }; }
    if (!w) return { ok: false, error: "unknown" };
    if (b.do === "name") w.name = str(b.name, 60) || w.name; else if (b.do === "trim") w.trim = trimOf(b.trim); else if (b.do === "del") { end(w.id); was.delete(w.id); list.splice(list.indexOf(w), 1); } else return { ok: false, error: "unknown" };
    save(); tell(); return { ok: true, id: w.id }; }

  function handle(req, res, p, q, h) {
    if (!/^\/(wins|win|grab)(\/|$)/.test(p)) return false;
    const json = (c, j) => { if (res.writableEnded || res.destroyed) return; res.writeHead(c, Object.assign({ "Content-Type": "application/json" }, H)); res.end(JSON.stringify(j)); }, get = req.method === "GET", post = req.method === "POST"; let m;
    if (!h.allowed(req)) { req.resume(); h.deny(res, "cross-origin use of the windows"); return true; } h.cors(res, req);
    if (get && (m = /^\/win\/([a-z0-9]{6,20})$/.exec(p))) { view(req, res, m[1], /^[\w-]{1,40}$/.test(q.n) ? String(q.n) : ""); return true; }
    if (get && (m = /^\/win\/([a-z0-9]{6,20})\/still$/.exec(p))) { load(); const r = run.get(m[1]), k = was.get(m[1]), j = (r && r.jpg) || (k && k.jpg); if (!j) { res.writeHead(404, H); res.end(); } else { res.writeHead(200, Object.assign({ "Content-Type": "image/jpeg" }, H)); res.end(j); } return true; }
    if (get && p === "/grab" && desk) { res.writeHead(200, Object.assign({ "Content-Type": "text/html; charset=utf-8" }, H)); res.end(GRAB_PAGE); return true; }
    if (post && (m = /^\/grab\/([a-z0-9]{6,20})$/.exec(p))) { got(req, res, m[1], q); return true; }
    if (get && p === "/wins") { json(200, Object.assign({ ok: true }, info())); return true; }
    if (get && p === "/wins/find") { if (!desk) { json(200, { ok: false, error: "app" }); return true; }
      load(); all({ thumbs: true }).then((l) => json(200, { ok: true, access: desk.access(), os: desk.platform, list: l })); return true; }
    if (post && p === "/wins") { let t = ""; req.on("data", (d) => { if (t.length < 20000) t += d; }); req.on("end", () => { let b = null; try { b = JSON.parse(t); } catch (e) {} if (!b || typeof b !== "object") return json(400, { ok: false, error: "bad" }); control(b).then((j) => json(200, Object.assign(j, { s: info() })), (e) => json(500, { ok: false, error: String((e && e.message) || e) })); }); return true; }
    req.resume(); json(404, { ok: false, error: "not found" }); return true; }
  return { handle, info, close() { shut = true; clearTimeout(tTell); clearInterval(tMind); [...run.keys()].forEach(end); } };
}

function createServer(htmlFile, opts) {
  opts = opts || {};
  let programConfig = null;          // last config the console "took" to program
  let configBy = ["", 0];      // which console the last one came from, and its number there
  /* SHOWS: what the console's Shows section has on air (the live slide, its background,
     the transition, which source is live, the screens). Kept apart from the Program config
     because a slide click must reach OBS at once and stay small: posting the whole look on
     every slide would send megabytes per click. Same gate and same SSE stream as /config. */
  let showState = null;
  /* Builder's looks that a screen, a slide or a message is drawn with (lt.html, ONE SET OF DESIGNS): showState.lks names
     them, {id: version}. Each comes once, in lkc, and is kept here for the outputs that connect later. */
  const lookBag = new Map(), LOOKS_KEPT = 40;
  function looksIn(st) { const c = st.lkc; delete st.lkc; if (c && typeof c === "object") Object.keys(c).forEach((id) => { const x = c[id]; if (x && x.cfg && typeof x.cfg === "object") { lookBag.delete(id); lookBag.set(id, { h: x.h, name: String(x.name || ""), cfg: x.cfg }); } });
    const need = st.lks && typeof st.lks === "object" ? st.lks : {}; for (const id of [...lookBag.keys()]) { if (lookBag.size <= LOOKS_KEPT) break; if (!(id in need)) lookBag.delete(id); }
    return Object.keys(need).filter((id) => (lookBag.get(id) || {}).h !== need[id]); }
  const looksNow = () => Object.keys((showState && showState.lks) || {}).filter((id) => lookBag.has(id));
  const looksUsed = () => looksNow().map((id) => lookBag.get(id).cfg);
  const showFull = (st) => { const l = looksNow(); return l.length ? Object.assign({}, st, { lkc: l.reduce((o, id) => { o[id] = lookBag.get(id); return o; }, {}) }) : st; };
  const sseClients  = new Set();     // open /events connections (the outputs)
  const ppFeed      = createPPFeed({ clients: () => [...sseClients] });      // ProPresenter, listened to once for every page
  const PACK_ROOT   = path.dirname(htmlFile), thumbPacks = new Map();
  // The Media bin's files (see mediabin.js). Created lazily, on the first /bin request.
  const bin = createMediaBin({ dir: opts.mediaDir, packRoot: PACK_ROOT, ffmpeg: opts.ffmpeg, packFrom: opts.packFrom });
  // phones, tablets and Wi-Fi screens: a small server of its own on the network, off until asked for
  const remote = createNet({ file: opts.remoteFile || path.join(path.dirname(bin.dir), "remote.json"), page: path.join(PACK_ROOT, "overlays", "remote", "index.html"),
    host: opts.netHost || process.env.LT_NET_HOST || "", route: (req, res) => route(req, res), ppHas: (f) => ppFound.has(f), readHtml, buildId, port: () => { const a = server.address(); return (a && a.port) || 0; },
    ping: opts.netPing, name: opts.linkName, program: () => programConfig, show: () => showState, looks: looksUsed, usesNdi: (id) => usesNdi(id), consoles: () => [...sseClients].filter((c) => c._role === "console"),
    linked: (m, from, d) => linkPass(m, from, d), linkup: (n) => linkUp(n) });
  // computers in step: the ones let in here (remote) and the one this is joined to (link). Each message goes to all of them once
  const linkSeen = [];
  const linkSay = (m) => { const c = remote.host(); if (c) try { c.write("data: " + JSON.stringify(m) + "\n\n"); } catch (e) {} };
  function linkPass(m, from, d) { if (!m || typeof m !== "object" || typeof m.u !== "string" || !/^[a-z0-9.-]{4,60}$/i.test(m.u) || linkSeen.indexOf(m.u) >= 0) return false; linkSeen.push(m.u); if (linkSeen.length > 400) linkSeen.shift();
    if (from !== null) linkSay({ type: "link", from, m }); remote.toLinks(m, from === null ? remote.me() : from, d); if (d !== link) link.say(m); return true; }
  const linkUp = (name) => linkSay({ type: "linkup", name });
  const link = createLink({ file: opts.linkFile || path.join(path.dirname(bin.dir), "link.json"), silent: opts.linkSilent, again: opts.linkAgain, me: () => remote.me(), got: (m, from) => linkPass(m, from, link), up: (n) => linkUp(n), consoles: () => [...sseClients].filter((c) => c._role === "console") });
  const buttons = createButtons({ file: opts.buttonsFile || path.join(path.dirname(bin.dir), "buttons.json"), host: () => remote.host(), port: () => { const a = server.address(); return (a && a.port) || 0; } });
  const planning = createPlanning({ file: opts.planningFile || path.join(path.dirname(bin.dir), "planning.json"), url: opts.planningUrl, second: opts.planningSecond });
  const wins = createWins({ file: opts.winsFile || path.join(path.dirname(bin.dir), "windows.json"), desk: opts.desk, port: () => { const a = server.address(); return (a && a.port) || 0; }, consoles: () => [...sseClients].filter((c) => c._role === "console"),
    look: opts.winLook, idle: opts.winIdle, hold: opts.winHold, first: opts.winFirst, dead: opts.winDead, still: opts.winStill });
  const gear = createGear({ ports: opts.gearPorts, wait: opts.gearWait, silent: opts.gearSilent, idle: opts.gearIdle, earHost: opts.gearEar, host: () => remote.host() });
  const atem = createAtem({ file: opts.atemFile || path.join(path.dirname(bin.dir), "atem.json"), port: opts.atemPort, silent: opts.atemSilent, again: opts.atemAgain, first: opts.atemFirst, host: () => remote.host(), consoles: () => [...sseClients].filter((c) => c._role === "console") });
  // recording to a file and sending live (cast.js). The hidden window that draws the screen is the app's own (capture.js, here as opts.view)
  const cast = createCast({ ffmpeg: findFfmpeg(opts.ffmpeg), file: opts.castFile || path.join(path.dirname(bin.dir), "cast.json"), view: opts.castView || opts.view, dir: opts.castDir, part: opts.ndiPart, port: () => { const a = server.address(); return (a && a.port) || 0; },
    say: (st) => { const t = "data: " + JSON.stringify({ type: "cast", st }) + "\n\n"; for (const c of sseClients) if (c._role === "console") { try { c.write(t); } catch (e) {} } } });
  // the app's screens as NDI (ndi.js), drawn by the same hidden windows
  const ndi = createNdi({ node: opts.ndiPart, find: opts.ndiFind, view: opts.castView || opts.view, file: opts.ndiFile || path.join(path.dirname(bin.dir), "ndi.json"), port: () => { const a = server.address(); return (a && a.port) || 0; },
    say: (st) => { const t = "data: " + JSON.stringify({ type: "ndi", st }) + "\n\n"; for (const c of sseClients) if (c._role === "console") { try { c.write(t); } catch (e) {} } } });
  // the app's screens for a program on this same Mac: ProPresenter, OBS (ndi.js, native/syphon.m)
  const syphon = createSyphon({ node: opts.syphonPart, find: opts.syphonFind, view: opts.castView || opts.view, file: opts.syphonFile || path.join(path.dirname(bin.dir), "syphon.json"), port: () => { const a = server.address(); return (a && a.port) || 0; },
    say: (st) => { const t = "data: " + JSON.stringify({ type: "syphon", st }) + "\n\n"; for (const c of sseClients) if (c._role === "console") { try { c.write(t); } catch (e) {} } } });
  // what others send as NDI, as a live input (input:ndi:<its name>)
  const ndis = new WeakMap(), usesNdi = (id) => [programConfig, showState].concat(looksUsed()).some((x) => { if (!x) return false; let s = ndis.get(x); if (!s) { s = new Set(JSON.stringify(x, (k, v) => (k === "themes" && !x.slide && !x.ann ? null : v)).match(/input:ndi:[A-Za-z0-9_-]{2,400}/g) || []); ndis.set(x, s); } return s.has("input:ndi:" + id); });
  const ndiIn = createNdiIn(Object.assign({ ndi, ffmpeg: findFfmpeg(opts.ffmpeg), air: usesNdi, say: (st) => { const t = "data: " + JSON.stringify({ type: "ndiin", st }) + "\n\n"; for (const c of sseClients) if (c._role === "console") { try { c.write(t); } catch (e) {} } } }, opts.ndiIn));
  const library = createLibrary({ dir: opts.libraryDir || path.join(path.dirname(bin.dir), "library"), now: opts.libraryNow, every: opts.libraryEvery });
  const designs = createDesigns({ dir: opts.designsDir || path.join(path.dirname(bin.dir), "designs"), now: opts.libraryNow, max: opts.designsMax, room: opts.designsRoom });
  function castPart(req, res, it) {
    const json = (code, obj) => { if (res.writableEnded) return; cors(res, req); res.writeHead(code, { "Content-Type": "application/json", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" }); res.end(JSON.stringify(obj)); };
    if (!proxyAllowed(req)) { req.resume(); return deny(res, "cross-origin use of the recorder"); }
    if (req.method === "GET") return json(200, it.info()); if (req.method !== "POST") return json(405, { ok: false, error: "no such thing" });
    const parts = []; let n = 0; req.on("data", (c) => { n += c.length; if (n <= 8e6) parts.push(c); });
    req.on("end", () => { let q = null; try { q = n > 8e6 ? null : JSON.parse(Buffer.concat(parts).toString("utf8")); } catch (e) {} if (!q || typeof q !== "object") return json(400, { ok: false, error: "bad json" }); it.control(q).then((r) => json(200, r)); });
  }
  const online = createOnline({ file: opts.bibleKeysFile || path.join(path.dirname(bin.dir), "bible-keys.json"), esvUrl: opts.esvUrl, apiUrl: opts.apiBibleUrl, fumsUrl: opts.fumsUrl, quiet: opts.bibleQuiet, whole: opts.bibleWhole, taken: () => bibles.list().map((b) => b.id) });
  const bibles = createBibles({ packRoot: PACK_ROOT, dir: opts.biblesDir || path.join(path.dirname(bin.dir), "bibles"), url: opts.biblesUrl, more: () => online.list() });

  // A short hash of the lt.html being served, recomputed only when the file changes.
  let _build = { key: "", id: "" };
  function buildId() {
    try {
      const st = fs.statSync(htmlFile);
      const key = st.size + ":" + st.mtimeMs;
      if (key !== _build.key) _build = { key, id: require("crypto").createHash("sha256").update(fs.readFileSync(htmlFile)).digest("hex").slice(0, 16) };
    } catch (e) { return ""; }
    return _build.id;
  }
  function readHtml() {
    try { return fs.readFileSync(htmlFile); }
    catch (e) {
      return Buffer.from(
        "<h1>App HTML not found</h1><p>Expected at: " + htmlFile + "</p>");
    }
  }
  /* ----- origin policy -------------------------------------------------------
     This used to answer every route with Access-Control-Allow-Origin: *, which
     meant ANY web page open on the stream PC could POST /config and put its own
     text on air mid-service, and could read church-LAN hosts back through /pp.
     Both were reproduced against the running relay.

     CORS alone does NOT fix a state-changing POST — the browser blocks reading
     the RESPONSE, but the write has already happened. So /config POST is gated
     on the origin itself and answers 403.

     Allowed: no Origin header (same-origin navigations, OBS, curl, the tests)
     and loopback origins. "null" (file:// and sandboxed iframes) is refused for
     writes, because any hostile page can produce it from a sandboxed frame. */
  const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
  const SID_RE = /^[A-Za-z0-9]{4,32}$/;      // an output page's id for /presence
  const BUILD_RE = /^[0-9a-f]{8,64}$/;       // a build id (buildId: 16 hex)
  const STALE_MS = opts.staleMs > 0 ? opts.staleMs : 10000;   // an output page that hasn't named its build by then is from before 1.31
  function originOf(req) { return (req && req.headers && req.headers.origin) || ""; }
  function originAllowed(req) { const o = originOf(req); return !o || LOCAL_ORIGIN.test(o); }
  // A no-Origin allowance is right for curl/OBS/tests, but a browser also omits Origin
  // on a plain no-cors GET — so a remote page could still drive /pp and /fetch (it
  // cannot READ the reply, but it can make the stream PC issue the request, which is
  // the SSRF that matters). Sec-Fetch-Site is sent by every current browser and is
  // forbidden to script, so it distinguishes "a browser, cross-site" from "not a
  // browser" without breaking the legitimate no-Origin callers.
  function proxyAllowed(req) {
    if (!originAllowed(req)) return false;
    const site = (req && req.headers && req.headers["sec-fetch-site"]) || "";
    if (site && site !== "same-origin" && site !== "same-site" && site !== "none") return false;
    return true;
  }
  /* What other programs show is for this app's own pages: a page some other program on this computer
     serves (another port) is let in elsewhere, not here. A projector window or an OBS source asks at a
     name of its own (ownName), which a browser calls another site. */
  function ownPage(req) {
    if (!originAllowed(req)) return false; const o = originOf(req), h = (req && req.headers) || {}, port = (t) => (/:(\d+)$/.exec(t || "") || [])[1] || "80";
    if (o) return port(o) === port(h.host); const site = h["sec-fetch-site"] || ""; return !site || site === "same-origin" || site === "none";
  }
  function cors(res, req) {
    const o = originOf(req);
    // Echo the origin only when it is local; otherwise send no ACAO at all so a
    // remote page cannot read the body.
    if (o && LOCAL_ORIGIN.test(o)) res.setHeader("Access-Control-Allow-Origin", o);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Access-Control-Expose-Headers", "X-LT-PP, X-LT-N");
  }
  /* DNS rebinding: a hostile site can point its own name at 127.0.0.1, and then its page's
     requests here look same-origin (no Origin header, Sec-Fetch-Site: same-origin) and pass
     every check above. What gives it away is the Host header, which still carries the
     hostile name. The relay only listens on loopback, so only loopback names are real. */
  const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
  function hostAllowed(req) { const h = (req && req.headers && req.headers.host) || ""; return !h || LOCAL_HOST.test(h) || ownName(req); }
  /* A projector window has a name of its own, <its id>.localhost: a browser opens at most six
     connections to one name, all its pages together (see ownBase in lt.html). The .localhost
     names are this computer's own (RFC 6761), so no site can take one; and it is only for
     listening and for the Media bin's files, asked for by a page this app served. */
  const OWN_NAME = /^[a-z0-9]{4,32}\.localhost(:\d+)?$/i;
  function ownName(req) {
    const h = (req && req.headers && req.headers.host) || "";
    return req.method === "GET" && OWN_NAME.test(h) && LOCAL_ORIGIN.test(originOf(req)) && /^\/(events|bin\/(small\/)?[0-9a-f]{64}\.\w+|win\/[a-z0-9]{6,20}|ndi\/in\/[A-Za-z0-9_-]{2,400}(\/sound)?)(\?|$)/.test(req.url || "");
  }
  function deny(res, why) {
    res.writeHead(403, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "forbidden", detail: why }));
  }
  function broadcast(cfg) {
    const payload = "data: " + JSON.stringify({ type: "program", cfg }) + "\n\n";
    for (const res of sseClients) { try { res.write(payload); } catch (e) {} }
  }
  // now: this computer's clock as it is sent, so a screen on another computer counts a timer with it
  const showOut = (state) => Object.assign({}, state, { now: Date.now() });
  function broadcastShow(state) {
    const payload = "data: " + JSON.stringify({ type: "show", state: showOut(state) }) + "\n\n";
    for (const res of sseClients) { try { res.write(payload); } catch (e) {} }
  }
  function proxyPP(target, res, req) {
    let t;
    try { t = new url.URL(target); } catch (e) { res.writeHead(400); return res.end("bad target"); }
    if (t.protocol !== "http:") { res.writeHead(400); return res.end("http only"); }
    const port = Number(t.port || 80);
    /* ProPresenter on THIS computer (a laptop running both, as at home): the address typed is
       the machine's own LAN IP, read off ProPresenter's Network page. Going out to it can fail
       where loopback can't - macOS asks for Local Network permission for a LAN address, even
       our own, and a firewall can sit on the interface - so loopback is tried too (see
       ppHostsFor), raced with the address as typed (ppConnect). "localhost" goes to 127.0.0.1
       and ::1 the same way. */
    const key = t.hostname.toLowerCase() + ":" + port;
    let hosts = ppHostsFor(t.hostname);
    const best = _ppWinner.get(key);
    if (best && hosts.indexOf(best) > 0) hosts = [best].concat(hosts.filter((h) => h !== best));
    // Fail safely whether or not the client response headers were already piped.
    // Writing headers a second time throws ERR_HTTP_HEADERS_SENT; unhandled, that
    // would crash the relay and take the OBS output offline mid-service.
    // The body says what happened at each address, so the console can name the cause
    // (refused = ProPresenter's network is off or on another port; EHOSTUNREACH on a Mac =
    // Local Network permission; ETIMEDOUT = wrong IP or a firewall).
    const fail = (tried) => {
      _ppWinner.delete(key);
      if (res.headersSent) { try { res.end(); } catch (e) {} return; }
      try {
        cors(res, req);
        res.writeHead(502, { "Content-Type": "application/json", "X-Content-Type-Options": "nosniff" });
        res.end(JSON.stringify({ error: "pp unreachable", port, tried: (tried || []).map((x) => ({ host: x.host, code: x.code, loopback: isLoopback(x.host) })) }));
      } catch (e) {}
    };
    ppConnect(hosts, port, (err, sock, host, tried) => {
      if (err) return fail(tried);
      if (res.destroyed || res.writableEnded) { try { sock.destroy(); } catch (e) {} return; }
      _ppWinner.set(key, host);
      let settled = false;
      const preq = http.request({
        host, port, path: t.pathname + t.search, method: "GET", timeout: 4000,
        createConnection: () => sock, headers: { Host: t.host },   // no agent: use OUR socket
      }, (pres) => {
        settled = true;
        cors(res, req);
        // Always application/json, never the upstream's Content-Type. Echoing it let
        // any http:// host serve HTML/JS on the relay's OWN origin, which would put
        // attacker script next to the console's localStorage.
        // X-LT-PP says which address answered: with it, a 404 means "something answered,
        // but it isn't ProPresenter's API" rather than "nothing there".
        res.writeHead(pres.statusCode || 502, {
          "Content-Type": "application/json",
          "X-Content-Type-Options": "nosniff",
          "X-LT-PP": host,
        });
        pres.on("error", () => { try { res.destroy(); } catch (e) {} });   // upstream tore down mid-body
        pres.pipe(res);
      });
      // also ends a half-open (headers-then-stall) response
      preq.on("timeout", () => { preq.destroy(); if (!settled) fail([{ host, code: "ETIMEDOUT" }]); else fail(); });
      preq.on("error", (e) => { if (!settled) fail([{ host, code: (e && e.code) || "ERROR" }]); else fail(); });
      // The console gave up (its own watchdog): drop the upstream request too.
      res.on("close", () => { if (!res.writableFinished) { try { preq.destroy(); } catch (e) {} } });
      preq.end();
    });
  }

  /* THE PICTURE OR VIDEO ON A PROPRESENTER SLIDE. ProPresenter says which slide is live, never which file is on it. It
     names a slide after its file, though, so the file is looked for by that name: in the Media bin (the console tells
     its names, POST /pp/names, kept beside the bin so the outputs find them with no console open), then in
     ProPresenter's own media folder, when it runs on this computer.
       GET /pp/find?n=<the slide's name>&path=<its presentation's file>   {src, kind} or {}
       GET /pp/thumb?at=http://host:port&uid=<presentation>&i=<slide>     ProPresenter's own picture of a slide, for one
                                                                          whose file isn't here (a still, up to 1920 wide) */
  const PP_KIND = { ".mp4": "video", ".webm": "video", ".m4v": "video", ".mov": "video", ".png": "image", ".jpg": "image", ".jpeg": "image", ".webp": "image", ".gif": "image", ".bmp": "image", ".avif": "image" };
  const PP_BEST = Object.keys(PP_KIND);
  const ppNorm = (n) => { n = String(n || "").normalize("NFC").trim().toLowerCase(); const e = path.extname(n); return PP_KIND[e] ? n.slice(0, -e.length).trim() : n; };
  const ppNamesFile = path.join(path.dirname(bin.dir), "media-names.json");
  let ppNames = null, ppDirs = new Map();
  const ppFound = new Set();           // what /pp/find has answered: a screen on the network may have those files too
  const ppNamesSet = (l) => { ppNames = new Map(); (Array.isArray(l) ? l : []).slice(0, 20000).forEach((x) => { const n = Array.isArray(x) && ppNorm(x[0]); if (n && /^[0-9a-f]{64}\.[a-z0-9]{2,5}$/.test(String(x[1] || "")) && !ppNames.has(n)) ppNames.set(n, { src: "/bin/" + x[1], kind: x[2] === "video" ? "video" : "image" }); }); };
  const ppNamesGet = () => { if (!ppNames) { let l = []; try { l = JSON.parse(fs.readFileSync(ppNamesFile, "utf8")); } catch (e) {} ppNamesSet(l); } return ppNames; };
  // every file in ProPresenter's media folder, by name (looked at again after a while: one may have been added)
  async function ppAssets(pres) {
    const m = /^(.*)[\\/]Libraries[\\/]/i.exec(String(pres || "")); if (!m || pres.indexOf("\0") >= 0 || !path.isAbsolute(m[1]) || !/propresenter/i.test(m[1])) return null;
    return ppAssetsIn(path.join(m[1], "Media")); }
  function ppAssetsIn(root) {
    const had = ppDirs.get(root); if (had && Date.now() - had.t < 15000) return had.l;
    const out = new Map(), l = (async () => { const go = async (dir, deep) => { let es = []; try { es = await fs.promises.readdir(dir, { withFileTypes: true }); } catch (e) { return; }
      for (const e of es) { if (out.size > 20000) return; const f = path.join(dir, e.name); if (e.isDirectory()) { if (deep < 4 && !e.name.startsWith(".")) await go(f, deep + 1); continue; }
        const x = path.extname(e.name).toLowerCase(), n = PP_KIND[x] && ppNorm(e.name), was = n && out.get(n); if (n && (!was || PP_BEST.indexOf(x) < was.b)) out.set(n, { f, kind: PP_KIND[x], b: PP_BEST.indexOf(x) }); } };
      await go(root, 0); return out; })();
    ppDirs.set(root, { t: Date.now(), l }); if (ppDirs.size > 8) ppDirs.delete(ppDirs.keys().next().value); return l; }
  async function ppFind(name, pres) {
    const n = ppNorm(name); if (!n) return {};
    const b = ppNamesGet().get(n); if (b && fs.existsSync(path.join(bin.dir, b.src.slice(5)))) return b;
    const a = await ppAssets(pres), x = a && a.get(n); if (!x) return {};
    if (ppFound.size > 5000) ppFound.clear(); ppFound.add(x.f); return { src: "/media?src=" + encodeURIComponent(x.f), kind: x.kind }; }
  /* HOW FAST A BACKGROUND MOVES, so that scrolling lyrics can go as fast as it does. ProPresenter says the name of the video that plays, and nothing
     about its speed; its file is found by that name as above, and measured once (mediabin.js, flowOf). One at a time.
       GET /pp/pace?n=<name>&path=<a presentation's file>, or ?src=/bin/<file>     {ok, v} percent of the width a second; {ok: false, why: "nofile" | "still" | "cant"} */
  const ppPaces = new Map(); let ppPaceLine = Promise.resolve();
  // newer versions keep their presentations in a store of their own, so a presentation's place says nothing: the media of each workspace on this computer
  async function ppRooms() { const l = [], at = process.platform === "win32" ? [path.join(process.env.APPDATA || "", "RenewedVision", "ProPresenter", "Workspaces"), path.join(process.env.PROGRAMDATA || "", "RenewedVision", "ProPresenter", "Workspaces")] : [path.join(process.env.LT_PP_SUPPORT || path.join(os.homedir(), "Library", "Application Support"), "RenewedVision", "ProPresenter", "Workspaces")];
    for (const w of at) { try { (await fs.promises.readdir(w)).slice(0, 20).forEach((x) => { if (!x.startsWith(".")) l.push(path.join(w, x, "Media")); }); } catch (e) {} } return l; }
  /* Every media folder of ProPresenter's on this computer, and the videos it plays from where they lie (Downloads, Movies, a drive): its presentation,
     its Media bin and its own list of media say where each of those is. Only the endings of a film, only files that are there. */
  const ppHome = () => process.env.LT_PP_HOME_DIR || path.join(os.homedir(), "Documents", "ProPresenter"), ppElses = new Map();
  function ppElse(pres) { const had = ppElses.get(pres || ""); if (had && Date.now() - had.t < 15000) return had.l; if (ppElses.size > 8) ppElses.clear();
    const l = (async () => { const out = new Map(), h = os.homedir(), add = async (f) => { f = path.normalize(f); const x = path.extname(f).toLowerCase(), n = ppNorm(path.basename(f)); if (PP_KIND[x] !== "video" || !n || out.has(n) || out.size > 5000 || f.indexOf("\0") >= 0 || !path.isAbsolute(f)) return; try { if ((await fs.promises.stat(f)).isFile()) out.set(n, { f, kind: "video" }); } catch (e) {} };
      const read = async (f, how) => { try { if ((await fs.promises.stat(f)).size < 64e6) return await fs.promises.readFile(f, how); } catch (e) {} return ""; }, url1 = async (u) => { try { await add(url.fileURLToPath(u)); } catch (e) {} };
      const m = /^(.*)[\\/]Libraries[\\/]/i.exec(String(pres || "")), root = m && path.isAbsolute(m[1]) && /propresenter/i.test(m[1]) ? m[1] : ppHome();
      for (const f of [m && root === m[1] && /\.pro$/i.test(pres) ? pres : "", path.join(root, "Playlists", "Media")]) if (f) for (const u of (await read(f, "latin1")).match(/file:\/\/\/[\x21-\x7e]+?\.(?:mp4|m4v|mov|webm)(?![a-z0-9])/gi) || []) await url1(u);
      for (const w of (await ppRooms()).map(path.dirname)) for (const q of new Set((await read(path.join(w, "DocumentStore", "media-projection-cache-v1.json"), "utf8")).match(/"(?:[^"\\]|\\.)*\.(?:mp4|m4v|mov|webm)"/gi) || [])) { let f = ""; try { f = JSON.parse(q); } catch (e) { continue; }
        if (/^file:/i.test(f)) await url1(f); else if (path.isAbsolute(f)) await add(f); else for (const d of [w, h, "Documents", "Downloads", "Movies", "Videos", "Desktop", "Music", "Pictures", path.join("Library", "Application Support"), "/Users/Shared", "/"]) await add(path.join(path.isAbsolute(d) ? d : path.join(h, d), f)); }
      return out; })(); ppElses.set(pres || "", { t: Date.now(), l }); return l; }
  // ?list=1: the name of every video ProPresenter has on this computer, to measure them before a service
  async function ppFilms(pres) { const m = new Map(); for (const a of [await ppAssets(pres), await ppAssetsIn(path.join(ppHome(), "Media"))].concat(await Promise.all((await ppRooms()).map(ppAssetsIn)), await ppElse(pres))) if (a) a.forEach((x, n) => { if (x.kind === "video" && !m.has(n)) m.set(n, path.basename(x.f, path.extname(x.f))); }); return { ok: true, l: [...m.values()].sort((a, b) => a.localeCompare(b)).slice(0, 2000) }; }
  async function ppPace(q) { let f = "", kind = "video"; const m = /^\/bin\/([0-9a-f]{64}\.[a-z0-9]{2,5})$/.exec(String(q.src || "")), local = (x) => { const s = String((x && x.src) || ""); kind = x && x.kind; return s.startsWith("/bin/") ? path.join(bin.dir, s.slice(5)) : s.startsWith("/media?src=") ? decodeURIComponent(s.slice(11)) : ""; };
    if (m) { f = path.join(bin.dir, m[1]); kind = PP_KIND[path.extname(f)]; } else { const n = String(q.n || "").slice(0, 300); f = local(await ppFind(n, q.path)); if (!f && ppNorm(n)) for (const d of (await ppRooms()).concat(path.join(ppHome(), "Media"), "")) { const x = (await (d ? ppAssetsIn(d) : ppElse(q.path))).get(ppNorm(n)); if (x) { f = x.f; kind = x.kind; break; } } }
    if (!f || !fs.existsSync(f)) return { ok: false, why: "nofile" }; if (kind !== "video") return { ok: false, why: "still" };
    const had = ppPaces.get(f); if (had) return had; if (ppPaces.size > 500) ppPaces.clear();
    const p = (ppPaceLine = ppPaceLine.catch(() => {}).then(() => bin.flow(f)).then((v) => v === null ? { ok: false, why: "cant" } : { ok: true, v })); ppPaces.set(f, p); p.then((r) => { if (!r.ok) ppPaces.delete(f); }, () => ppPaces.delete(f)); return p; }
  // one at a time: drawing them takes ProPresenter a moment, and it may be on air
  const ppShots = new Map(); let ppLine = Promise.resolve();
  function ppShot(at, uid, i) { const key = at + "|" + uid + "|" + i, had = ppShots.get(key); if (had && Date.now() - had.t < 300000) return had.p;
    const p = (ppLine = ppLine.catch(() => {}).then(() => new Promise((ok, no) => { const t = new url.URL(at), port = Number(t.port || 80);
      ppConnect(ppHostsFor(t.hostname), port, (err, sock, host) => { if (err) return no(new Error("ProPresenter didn't answer"));
        const q = http.request({ host, port, path: "/v1/presentation/" + encodeURIComponent(uid) + "/thumbnail/" + i + "?quality=1920", timeout: 15000, createConnection: () => sock, headers: { Host: t.host } }, (x) => {
          const b = []; let n = 0; x.on("data", (d) => { n += d.length; if (n > 24e6) { q.destroy(); no(new Error("too big")); } else b.push(d); }); x.on("error", no);
          x.on("end", () => { const d = Buffer.concat(b), type = d[0] === 0xff && d[1] === 0xd8 ? "image/jpeg" : d.length > 8 && d.readUInt32BE(0) === 0x89504e47 ? "image/png" : ""; if (x.statusCode !== 200 || !type) return no(new Error("no picture of that slide")); ok({ d, type }); }); });
        q.on("timeout", () => { q.destroy(); no(new Error("it took too long")); }); q.on("error", no); q.end(); }); })));
    ppShots.set(key, { t: Date.now(), p }); p.catch(() => { ppShots.delete(key); }); while (ppShots.size > 40) ppShots.delete(ppShots.keys().next().value); return p; }

  const server = http.createServer((req, res) => {
    // One bad request must never take the relay down: in the desktop app it runs inside
    // Electron's main process, where an uncaught throw is a modal error box over the
    // console. Answer 500 and carry on serving OBS.
    try { return route(req, res); }
    catch (e) {
      console.error("[relay] " + req.method + " " + String(req.url).slice(0, 200) + ":", (e && e.message) || e);
      try { if (!res.headersSent) res.writeHead(500, { "Content-Type": "application/json" }); res.end(JSON.stringify({ error: "relay error" })); } catch (_) {}
    }
  });
  // Node hangs up on a connection that was quiet for 5 seconds. On a computer that is busy for longer
  // than that, this cut off a file that was still on its way (a Bible: "terminated").
  server.keepAliveTimeout = 55000;
  function route(req, res) {
    if (!hostAllowed(req)) return deny(res, "this server only answers to localhost");
    let u;
    try { u = url.parse(req.url, true); } catch (e) { res.writeHead(400); return res.end("bad request"); }
    const p = u.pathname;

    if (req.method === "OPTIONS") { cors(res, req); res.writeHead(204); return res.end(); }

    if (req.method === "GET" && (p === "/" || p === "/index.html")) {
      // Deny framing. The console carries a one-click TAKE, so any page open on the stream
      // PC could otherwise iframe it invisibly and clickjack a graphic on air.
      res.writeHead(200, HTML_HEADERS);
      return res.end(readHtml());
    }
    if (req.method === "GET" && (p === "/output" || p === "/output/")) {
      res.writeHead(200, OUTPUT_HEADERS);
      return res.end(readHtml());
    }
    if (p === "/config" && req.method === "GET") {
      cors(res, req); res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify(programConfig || {}));
    }
    if (p === "/config" && req.method === "POST") {
      // Gate the WRITE, not just the response read — see the origin policy above.
      if (!originAllowed(req)) return deny(res, "cross-origin write to /config");
      // Buffer as Buffers and decode once. Concatenating chunks into a string
      // decoded each chunk independently, so any multi-byte character split
      // across a 64KB socket boundary became U+FFFD and went to air corrupted.
      const chunks = []; let len = 0; let tooBig = false;
      req.on("data", (c) => {
        if (tooBig) return;
        len += c.length;
        if (len > CONFIG_MAX) {
          // Do NOT req.destroy() here: killing the socket means the 413 never reaches
          // the console, so an over-size Take failed silently and the operator was told
          // it was on air. Stop buffering, answer honestly, then close.
          tooBig = true; chunks.length = 0;
          cors(res, req);
          res.writeHead(413, { "Content-Type": "application/json", "Connection": "close" });
          res.end(JSON.stringify({ ok: false, error: "config too large", limit: CONFIG_MAX }));
          return;
        }
        chunks.push(c);
      });
      req.on("aborted", () => { /* client gave up; nothing to answer */ });
      req.on("end", () => {
        if (tooBig) return;                 // already answered with 413 above
        let ok = true, detail = null;
        // two Takes right after each other come on connections of their own, and the first can arrive last: it doesn't undo the second
        const by = /^([\w-]{1,64})\.(\d{1,12})$/.exec(String(req.headers["x-lt-n"] || "")), late = !!by && by[1] === configBy[0] && +by[2] < configBy[1];
        try { const c = JSON.parse(Buffer.concat(chunks).toString("utf8")); if (!late) { programConfig = c; if (by) configBy = [by[1], +by[2]]; broadcast(programConfig); } }
        catch (e) { ok = false; detail = String((e && e.message) || e); }
        cors(res, req);
        // Report a parse failure honestly. Answering 200 made a failed Take look
        // like a successful one, so the console said "ON AIR" with nothing sent.
        res.writeHead(ok ? 200 : 400, { "Content-Type": "application/json" });
        res.end(JSON.stringify(ok ? { ok: true } : { ok: false, error: "bad json", detail }));
      });
      return;
    }
    if (p === "/show" && req.method === "GET") {
      cors(res, req); res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify(showState ? showOut(showState) : {}));
    }
    if (p === "/show" && req.method === "POST") {
      if (!originAllowed(req)) return deny(res, "cross-origin write to /show");
      const chunks = []; let len = 0; let tooBig = false;
      req.on("data", (c) => {
        if (tooBig) return;
        len += c.length;
        if (len > SHOW_MAX) {
          tooBig = true; chunks.length = 0;
          cors(res, req);
          res.writeHead(413, { "Content-Type": "application/json", "Connection": "close" });
          res.end(JSON.stringify({ ok: false, error: "show state too large", limit: SHOW_MAX }));
          return;
        }
        chunks.push(c);
      });
      req.on("aborted", () => {});
      req.on("end", () => {
        if (tooBig) return;
        let ok = true, detail = null, want = [];
        try {
          const st = JSON.parse(Buffer.concat(chunks).toString("utf8"));
          if (!st || typeof st !== "object" || Array.isArray(st)) throw new Error("not an object");
          const all = Object.assign({}, st); want = looksIn(st); showState = st; broadcastShow(all);
        } catch (e) { ok = false; detail = String((e && e.message) || e); }
        cors(res, req);
        res.writeHead(ok ? 200 : 400, { "Content-Type": "application/json" });
        res.end(JSON.stringify(ok ? Object.assign({ ok: true }, want.length ? { want } : null) : { ok: false, error: "bad json", detail }));
      });
      return;
    }
    // Is this address this computer's own? OBS shows the one it has on the network, and it is
    // copied from there into the link even when OBS runs right here.
    if (p === "/self" && req.method === "GET") {
      const h = String(u.query.host || "").toLowerCase().replace(/^\[|\]$/g, ""), me = os.hostname().toLowerCase();
      const self = /^(localhost|::1|127(\.\d+){3})$/.test(h) || (!!h && (h === me || h === me.replace(/\.local$/, "") || h === me.replace(/\.local$/, "") + ".local")) ||
        Object.values(os.networkInterfaces()).some(l => (l || []).some(a => String(a.address).toLowerCase() === h));
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      return res.end(JSON.stringify({ self }));
    }
    // Lightweight health probe for the console: how many outputs (OBS browser
    // sources / output tabs) are actually subscribed right now.
    if (p === "/status" && req.method === "GET") {
      // Count OUTPUTS separately from consoles. The console subscribes to /events
      // as well, so a raw client count would show "connected" with nothing on air.
      // `kinds` sorts the outputs by what is showing them (see /events), so the console's
      // OBS light can say "connected" for OBS itself and not for a browser tab someone
      // opened with Open, or for the SDI renderer. "other" is an output page that didn't
      // say: one loaded before this version (OBS keeps its page across an app update until
      // the source is refreshed) or a third-party consumer.
      let outputs = 0, casts = 0;
      // obsOld / old: outputs on a page from another build. "Reported" ones (their page says
      // which build it came from, POST /presence) reload when told to (POST /reload-outputs);
      // a page from before that says nothing, and after STALE_MS with no word it counts as
      // old too ("unreported"): only a Refresh in OBS updates it.
      const kinds = { obs: 0, sdi: 0, display: 0, net: 0, browser: 0, other: 0, obsLive: 0, obsOff: 0, old: 0, obsOld: 0, unreported: 0, obsUnreported: 0 };
      const cur = buildId(), now = Date.now(), screens = Object.create(null);      // the same, by the screen each one shows
      for (const c of sseClients) {
        if (c._role !== "output") continue;
        if (c._via === "cast" || c._via === "still") { casts++; continue; }      // the hidden window that records: nobody looks at it
        outputs++;
        const by = screens[c._screen || "main"] = screens[c._screen || "main"] || { n: 0 }, v = c._via || "other"; by.n++; by[v] = (by[v] || 0) + 1;
        if (v === "obs" && c._live !== null) { const l = c._live ? "obsLive" : "obsOff"; by[l] = (by[l] || 0) + 1; }
        if (c._via) {
          const isObs = c._via === "obs";
          if (c._build) { if (c._build !== cur) { kinds.old++; if (isObs) kinds.obsOld++; } }
          else if (now - (c._t0 || now) > STALE_MS) { kinds.unreported++; if (isObs) kinds.obsUnreported++; }
        }
        if (c._via === "obs") {
          kinds.obs++;
          if (c._live === true) kinds.obsLive++; else if (c._live === false) kinds.obsOff++;
        } else if (c._via === "sdi") kinds.sdi++;
        else if (c._via === "display") kinds.display++;   // a Shows screen on a monitor (displays.js)
        else if (c._via === "net") kinds.net++;           // ... or on a TV or a tablet, over the network (createNet)
        else if (c._via === "browser") kinds.browser++;
        else kinds.other++;
      }
      cors(res, req); res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({
        ok: true,
        clients: outputs,                 // what the OBS lamp reads
        kinds, screens,
        totalClients: sseClients.size,
        consoles: sseClients.size - outputs - casts,
        hasProgram: !!programConfig,
        build: cur,
        uptime: Math.round(process.uptime()),
      }));
    }
    /* An OBS Browser source tells the relay whether it is in the scene OBS has on air
       (OBS fires obsSourceActiveChanged in the page). The console uses it to explain a
       Take that reached OBS but not the stream. Same-site only, a tiny body, and it only
       ever sets a flag on an output that already exists: it can't add a listener or change
       what is on air. */
    if (p === "/presence" && req.method === "POST") {
      if (!proxyAllowed(req)) return deny(res, "cross-origin presence report");
      const chunks = []; let len = 0, big = false;
      req.on("data", (c) => { len += c.length; if (len > 1024) big = true; else chunks.push(c); });
      req.on("aborted", () => {});
      req.on("end", () => {
        cors(res, req);
        if (big) { res.writeHead(413, { "Content-Type": "application/json" }); return res.end('{"ok":false,"error":"too large"}'); }
        let b = null; try { b = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch (e) {}
        const sid = b && typeof b.sid === "string" && SID_RE.test(b.sid) ? b.sid : "";
        // live: is this OBS source in the scene on air; build: which lt.html its page came from
        const live = b && typeof b.live === "boolean" ? b.live : null;
        const build = b && typeof b.build === "string" && BUILD_RE.test(b.build) ? b.build : "";
        if (!sid || (live === null && !build)) {
          res.writeHead(400, { "Content-Type": "application/json" });
          return res.end('{"ok":false,"error":"bad presence"}');
        }
        let found = 0;
        for (const c of sseClients) if (c._role === "output" && c._sid === sid) {
          if (live !== null) c._live = live;
          if (build) c._build = build;
          found++;
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, found }));
      });
      return;
    }
    /* "Update OBS now": every output whose page came from another build reloads at once,
       whatever is on air (the operator asked; on its own a page waits for a quiet moment).
       Same-site only; it can only make a page load this relay's own lt.html again. A page
       from before 1.31 doesn't know the message: it needs a Refresh in OBS. */
    if (p === "/reload-outputs" && req.method === "POST") {
      if (!proxyAllowed(req)) return deny(res, "cross-origin reload");
      req.resume();
      const cur = buildId(); let sent = 0;
      for (const c of sseClients) {
        if (c._role !== "output" || !c._build || c._build === cur) continue;
        try { c.write("data: " + JSON.stringify({ type: "reload", build: cur }) + "\n\n"); sent++; } catch (e) {}
      }
      cors(res, req); res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ ok: true, sent }));
    }
    if (p === "/events" && req.method === "GET") {
      cors(res, req);
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "Connection": "keep-alive" });
      res.write("retry: 2000\n\n");
      // Which lt.html this relay serves. An output page that came from another build (the
      // app has updated itself since OBS loaded it) reloads itself at a quiet moment.
      res.write("data: " + JSON.stringify({ type: "hello", build: buildId() }) + "\n\n");
      if (programConfig) res.write("data: " + JSON.stringify({ type: "program", cfg: programConfig }) + "\n\n");
      if (showState) res.write("data: " + JSON.stringify({ type: "show", state: showOut(showFull(showState)) }) + "\n\n");
      // Default to "output": an OBS Browser Source added before this change (or any
      // third-party consumer) has no role param, and it IS an output.
      // The role is a self-declared hint used only for the console's "is OBS attached?"
      // lamp — never for access control. A cross-site subscriber is not counted at all,
      // so a stray page cannot make the lamp read green when no output is connected.
      // (SSE is same-origin-readable only, so this is about accuracy, not secrecy.)
      const sfs = (req.headers && req.headers["sec-fetch-site"]) || "";
      const foreign = sfs && sfs !== "same-origin" && sfs !== "same-site" && sfs !== "none" && !LOCAL_ORIGIN.test(originOf(req));
      res._role = foreign ? "foreign" : ((u.query.role === "console") ? "console" : "output");
      // What is showing this output, as the page reports it: "obs" (it found OBS's
      // window.obsstudio), "sdi" (the app's own SDI renderer) or "browser". Absent on a page
      // from before this version. Like the role, a hint for the lamp and nothing else.
      // sid ties a later /presence report to this connection.
      const via = typeof u.query.via === "string" ? u.query.via : "";
      res._via = /^(obs|sdi|display|net|cast|still|browser)$/.test(via) ? via : (via ? "browser" : "");
      // which screen it shows ("side__2" is the second display of "side"); without one, the stream's
      res._screen = /^[a-z0-9_-]{1,44}$/i.test(String(u.query.screen || "")) ? String(u.query.screen).replace(/__[1-9]$/, "") : "main";
      res._sid = typeof u.query.sid === "string" && SID_RE.test(u.query.sid) ? u.query.sid : "";
      res._live = null;                    // unknown until OBS reports a change
      res._build = "";                     // which build its page came from, once it says (POST /presence)
      res._t0 = Date.now();
      sseClients.add(res);
      if (res._role === "console") res.write("data: " + JSON.stringify({ type: "netinfo", first: true, info: remote.info() }) + "\n\ndata: " + JSON.stringify({ type: "linkinfo", first: true, info: link.info() }) + "\n\n");
      if (res._role === "console") { res.write("data: " + JSON.stringify({ type: "cast", st: cast.info() }) + "\n\n"); res.write("data: " + JSON.stringify({ type: "ndi", st: ndi.info() }) + "\n\n"); res.write("data: " + JSON.stringify({ type: "syphon", st: syphon.info() }) + "\n\n"); atem.wake(); res.write("data: " + JSON.stringify({ type: "wins", s: wins.info() }) + "\n\n"); res.write("data: " + JSON.stringify({ type: "atem", s: atem.info() }) + "\n\n"); }
      const ka = setInterval(() => { try { res.write(": ping\n\n"); } catch (e) {} }, 25000);
      req.on("close", () => { clearInterval(ka); sseClients.delete(res); ppFeed.off(res); if (res._role === "console") remote.left(res); });
      return;
    }
    // A press of a Stream Deck button (createButtons). Not from a page of another site, whatever it knows.
    if (p.startsWith("/do/") && (req.method === "GET" || req.method === "POST")) {
      req.resume(); if (!proxyAllowed(req)) return deny(res, "cross-origin use of the buttons");
      const m = /^\/do\/([^/]*)\/(.+)$/.exec(p); return buttons.run(req, res, m ? m[1] : "", m ? m[2].replace(/\/+$/, "") : "");
    }
    if (p.startsWith("/did/") && req.method === "GET") return buttons.did(req, res, p.slice(5));
    if ((p === "/buttons" && (req.method === "GET" || req.method === "POST")) || (p === "/buttons/done" && req.method === "POST")) {
      if (!proxyAllowed(req)) return deny(res, "cross-origin use of the buttons");
      const say = (code, obj) => { cors(res, req); res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(obj)); };
      if (req.method === "GET") return say(200, buttons.info());
      const chunks = []; let len = 0; req.on("data", (c) => { len += c.length; if (len > 4096) chunks.length = 0; else chunks.push(c); }); req.on("aborted", () => {});
      req.on("end", () => { let b = null; try { b = len > 4096 ? null : JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch (e) {} if (!b || typeof b !== "object") return say(400, { ok: false, error: "bad json" });
        if (p === "/buttons") return say(200, buttons.control(b)); buttons.done(b); say(200, { ok: true }); });
      return;
    }
    /* Phones, tablets and Wi-Fi screens (createNet): the console's side of it. GET /net says how
       it stands, with the code while one is shown; POST /net switches it, asks for a code, renames
       or removes a device; /net/state is what the phones are to show; /net/done answers one of them. */
    if ((p === "/net" && (req.method === "GET" || req.method === "POST")) || ((p === "/net/state" || p === "/net/done") && req.method === "POST")) {
      if (!proxyAllowed(req)) return deny(res, "cross-origin use of the remote");
      const say = (code, obj) => { cors(res, req); res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(obj)); };
      if (req.method === "GET") return say(200, remote.info());
      const chunks = []; let len = 0;
      req.on("data", (c) => { len += c.length; if (len > NET_MAX) chunks.length = 0; else chunks.push(c); });
      req.on("aborted", () => {});
      req.on("end", () => {
        if (len > NET_MAX) return say(413, { ok: false, error: "too large" });
        let b = null; try { b = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch (e) {}
        if (!b || typeof b !== "object") return say(400, { ok: false, error: "bad json" });
        if (p === "/net") return say(200, remote.control(b));
        if (p === "/net/state") return say(200, remote.state(b));
        remote.done(b); say(200, { ok: true });
      });
      return;
    }
    /* Computers in step (createLink): GET /link says how it stands; POST joins another computer
       ({do:"join",host,code}), leaves it, or says what was done here ({do:"say",m}). */
    if (p === "/link" && (req.method === "GET" || req.method === "POST")) {
      if (!proxyAllowed(req)) return deny(res, "cross-origin use of the link");
      const say = (code, obj) => { if (res.writableEnded || res.destroyed) return; cors(res, req); res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(obj)); };
      if (req.method === "GET") return say(200, link.info());
      const chunks = []; let len = 0; req.on("data", (c) => { len += c.length; if (len > LINK_MAX) chunks.length = 0; else chunks.push(c); }); req.on("aborted", () => {});
      req.on("end", () => { if (len > LINK_MAX) return say(413, { ok: false, error: "too large" }); let b = null; try { b = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch (e) {} if (!b || typeof b !== "object") return say(400, { ok: false, error: "bad json" });
        if (b.do === "say") return say(200, { ok: linkPass(b.m, null, null) }); link.control(b, (r) => say(200, r)); });
      return;
    }
    // Live-data fetch for bound sources (Google Sheets CSV, a JSON endpoint, RSS).
    // Same origin gate as /pp — this can reach anything the stream PC can, so it must
    // not be usable by a remote page. https is allowed here (unlike /pp, which talks
    // to ProPresenter on the LAN over http).
    if (p === "/fetch" && req.method === "GET") {
      if (!proxyAllowed(req)) return deny(res, "cross-origin use of the data proxy");
      const target = u.query.target;
      if (!target) { res.writeHead(400); return res.end("missing target"); }
      let t;
      try { t = new url.URL(target); } catch (e) { res.writeHead(400); return res.end("bad target"); }
      if (t.protocol !== "http:" && t.protocol !== "https:") { res.writeHead(400); return res.end("http(s) only"); }
      let done = false;
      const fail = (why) => {
        if (done) return; done = true;
        if (res.headersSent) { try { res.end(); } catch (e) {} return; }
        try { cors(res, req); res.writeHead(502, { "Content-Type": "application/json" });
              res.end(JSON.stringify({ error: "fetch failed", detail: String(why || "") })); } catch (e) {}
      };
      // Follow redirects. Google answers a published-Sheet CSV URL — the documented
      // primary source — with a 307 to googleusercontent.com. Passing that straight
      // through dropped the Location header (every header is replaced below) and
      // returned an empty body, so the source could NEVER load. Bounded hops, and the
      // scheme is re-validated each time so a redirect cannot walk us to file: or
      // some other protocol.
      const hop = (u, left) => {
        if (done) return;
        if (left < 0) return fail("too many redirects");
        const mod = u.protocol === "https:" ? require("https") : http;
        const opts = { hostname: u.hostname, port: u.port || (u.protocol === "https:" ? 443 : 80),
                       path: u.pathname + u.search, method: "GET", timeout: 8000,
                       headers: { "User-Agent": "LowerThirdsEngine", "Accept": "*/*" } };
        const freq = mod.request(opts, (pres) => {
          const code = pres.statusCode || 0;
          if (code >= 300 && code < 400 && pres.headers.location) {
            pres.resume();                                  // drain, we only want the header
            let next;
            try { next = new url.URL(pres.headers.location, u); } catch (e) { return fail("bad redirect target"); }
            if (next.protocol !== "http:" && next.protocol !== "https:") return fail("redirect to a non-http(s) scheme");
            return hop(next, left - 1);
          }
          // Cap the body: a bound source that turns into a huge download must not be
          // able to exhaust memory mid-service. The cap applies to every hop.
          let len = 0; const chunks = [];
          pres.on("data", (c) => { len += c.length; if (len > 2e6) { pres.destroy(); return fail("response too large"); } chunks.push(c); });
          pres.on("end", () => {
            if (done) return; done = true;
            cors(res, req);
            // Always text/plain + nosniff: the body is untrusted third-party content and
            // must never be able to execute on the relay's own origin.
            res.writeHead(code || 502, { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" });
            res.end(Buffer.concat(chunks).toString("utf8"));
          });
          pres.on("error", (e) => fail(e && e.message));
        });
        freq.on("timeout", () => { freq.destroy(); fail("timeout"); });
        freq.on("error", (e) => fail(e && e.message));
        freq.end();
      };
      hop(t, 5);
      return;
    }
    if (p === "/pp" && req.method === "GET") {
      // The proxy can reach any http host the stream PC can. With a wildcard CORS
      // header a remote page could use it to read church-LAN devices, so it is
      // restricted to local callers like /config.
      if (!proxyAllowed(req)) return deny(res, "cross-origin use of the ProPresenter proxy");
      if (!u.query.target) { res.writeHead(400); return res.end("missing target"); }
      return proxyPP(u.query.target, res, req);
    }
    // a page (named by sid, its line at /events) wants every change of the ProPresenter at this address
    if (p === "/pp/watch" && req.method === "GET") {
      if (!proxyAllowed(req)) return deny(res, "cross-origin use of the ProPresenter proxy");
      cors(res, req); res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" }); return res.end(JSON.stringify(ppFeed.watch(u.query)));
    }
    if (p === "/pp/find" || p === "/pp/thumb" || p === "/pp/names" || p === "/pp/pace") {
      const say = (c, o) => { cors(res, req); res.writeHead(c, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(o)); };
      if (!proxyAllowed(req)) return deny(res, "cross-origin use of the ProPresenter pictures");
      if (p === "/pp/names" && req.method === "POST") { return readJson(req, 4e6).then((l) => { ppNamesSet(l); return fs.promises.mkdir(path.dirname(ppNamesFile), { recursive: true }).then(() => fs.promises.writeFile(ppNamesFile, JSON.stringify(l))).then(() => say(200, { ok: true, n: ppNames.size })); }).catch((e) => say(400, { ok: false, error: String((e && e.message) || e) })); }
      if (req.method !== "GET") { res.writeHead(405); return res.end(); }
      if (p === "/pp/find") return ppFind(u.query.n, u.query.path).then((o) => say(200, o), () => say(200, {}));
      if (p === "/pp/pace") return (u.query.list ? ppFilms(u.query.path) : ppPace(u.query)).then((o) => say(200, o), () => say(200, { ok: false, why: "cant" }));
      let at = null; try { at = new url.URL(String(u.query.at || "")); } catch (e) {} const i = Number(u.query.i);
      if (!at || at.protocol !== "http:" || !/^[0-9A-Fa-f-]{8,64}$/.test(String(u.query.uid || "")) || !Number.isInteger(i) || i < 0 || i > 5000) return say(400, { ok: false, error: "bad request" });
      return ppShot(at.origin, String(u.query.uid), i).then((o) => { if (res.destroyed) return; cors(res, req); res.writeHead(200, { "Content-Type": o.type, "Content-Length": o.d.length, "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" }); res.end(o.d); }, (e) => say(404, { ok: false, error: String((e && e.message) || e) }));
    }
    /* ----- local media, OBS-style ------------------------------------------------
       Serves a local media file to the output/console pages, so a look can point at
       C:\Videos\loop.mp4 instead of embedding it. Embedding pays base64 x 4/3 into a
       config (see CONFIG_MAX above) and blows past what localStorage can hold — while
       a served file costs the config ~100 bytes. This is the same trick OBS itself
       uses ("Local file" on a media source): the page is http-served, and an http page
       may not load file:// subresources, so the server hands the file over http.

       Guard rails, in order of what they protect:
       - proxyAllowed(): a hostile web page open on the stream PC could otherwise probe
         local files through <img>/<video> tags (CORS blocks READING the bytes, but not
         load/error timing). Sec-Fetch-Site refuses cross-site browser loads outright,
         while OBS, Electron, curl and the same-origin pages all pass.
       - extension allowlist: this must never become a generic local-file reader — a
         .txt/.key/.js path answers 403 no matter what it is named in the query.
       - SVG gets a no-script CSP: an <img> never runs SVG script, but a DIRECT
         navigation to /media would execute it on the relay's own origin, right next to
         the console's localStorage.
       The relay listens on 127.0.0.1 only (see start()), so none of this is reachable
       from the LAN at all. */
    if (p === "/media" && req.method === "GET") {
      if (!proxyAllowed(req)) return deny(res, "cross-origin use of local media");
      let fp = String(u.query.src || "");
      if (!fp) { res.writeHead(400); return res.end("missing src"); }
      // fs throws (synchronously, not via the callback) on a NUL byte in a path
      if (fp.indexOf("\0") >= 0) { res.writeHead(400); return res.end("bad src"); }
      // Accept a file:// URL as well as a plain path — both spellings are offered in
      // the console UI, and "Copy as path"/drag-and-drop produce either.
      if (/^file:\/\//i.test(fp)) {
        try { fp = url.fileURLToPath(fp); } catch (e) { res.writeHead(400); return res.end("bad file url"); }
      }
      const MEDIA_TYPES = {
        ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
        ".webp": "image/webp", ".avif": "image/avif", ".bmp": "image/bmp", ".svg": "image/svg+xml",
        ".mp4": "video/mp4", ".m4v": "video/x-m4v", ".webm": "video/webm",
        ".ogv": "video/ogg", ".ogg": "video/ogg", ".mov": "video/quicktime",
      };
      const type = MEDIA_TYPES[path.extname(fp).toLowerCase()];
      if (!type) return deny(res, "not a media file");
      fs.stat(fp, (err, st) => {
        if (err || !st.isFile()) {
          cors(res, req);
          res.writeHead(404, { "Content-Type": "application/json" });
          return res.end(JSON.stringify({ error: "no such media file", path: fp }));
        }
        const headers = {
          "Content-Type": type,
          "X-Content-Type-Options": "nosniff",
          "Accept-Ranges": "bytes",
          // The operator's loop.mp4 gets re-exported over the top of itself; a cached
          // stale copy on air is exactly the kind of failure nobody can diagnose live.
          "Cache-Control": "no-cache",
        };
        if (type === "image/svg+xml") headers["Content-Security-Policy"] = "default-src 'none'; style-src 'unsafe-inline'";
        cors(res, req);
        // Single-range support: Chromium requests ranges for <video>, and without 206s
        // seeking stalls and a loop can hang at the wrap point.
        const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ""));
        if (m && (m[1] !== "" || m[2] !== "")) {
          let start = m[1] === "" ? Math.max(0, st.size - parseInt(m[2], 10)) : parseInt(m[1], 10);
          let end = (m[1] !== "" && m[2] !== "") ? Math.min(parseInt(m[2], 10), st.size - 1) : st.size - 1;
          if (isNaN(start) || isNaN(end) || start > end || start >= st.size) {
            res.writeHead(416, { "Content-Range": "bytes */" + st.size });
            return res.end();
          }
          headers["Content-Range"] = "bytes " + start + "-" + end + "/" + st.size;
          headers["Content-Length"] = end - start + 1;
          res.writeHead(206, headers);
          // pipeline, not pipe: when the player cancels (a seek, a Take that swaps or drops
          // the video) pipe() leaves the file open for the life of the app, and enough of
          // those and nothing can be opened at all, the console's own page included.
          return pourFile(fp, { start, end }, res);
        }
        headers["Content-Length"] = st.size;
        res.writeHead(200, headers);
        pourFile(fp, undefined, res);
      });
      return;
    }
    /* ----- Media bin --------------------------------------------------------------
       The console's own media library: files kept on this PC by content hash, served
       to Preview, Program and OBS at /bin/<hash>.<ext>, downloadable one by one or as
       a zip, and moved to/from Cloud sync storage. Same gates as /media: no cross-site
       browser can load, write or drive it. */
    const own = ownName(req);
    if (own) cors(res, req);
    if (bin.handle(req, res, u, { cors, deny, read: own ? () => true : proxyAllowed, write: proxyAllowed })) return;
    if (atem.handle(req, res, p, { cors, deny, allowed: proxyAllowed })) return;
    if (gear.handle(req, res, p, { cors, deny, allowed: proxyAllowed })) return;
    if (library.handle(req, res, p, u.query, { deny, allowed: ownPage })) return;
    if (designs.handle(req, res, p, u.query, { deny, allowed: ownPage })) return;
    if (p === "/cast") return castPart(req, res, cast);
    if (p === "/ndi") return castPart(req, res, ndi);
    if (p === "/syphon") return castPart(req, res, syphon);
    if (ndiIn.handle(req, res, p, u.query, { cors, deny, allowed: ownPage })) return;
    if (online.handle(req, res, p, u.query, { cors, deny, allowed: proxyAllowed })) return;
    if (bibles.handle(req, res, p, { cors, deny, allowed: proxyAllowed })) return;
    if (planning.handle(req, res, p, { cors, deny, allowed: proxyAllowed })) return;
    if (wins.handle(req, res, p, u.query, { cors, deny, allowed: ownPage })) return;
    /* ----- bundled packs ---------------------------------------------------------
       Seasonal packs ship inside the app: looks/<pack>/*.json (load straight into
       Preview) and overlays/<pack>/* (whole OBS scenes: frames, slates, snow). Serving
       them here means OBS points at http://localhost:7777/overlays/... and an app update
       delivers new ones, instead of the operator downloading files by hand.
       Names are matched against strict patterns on the RAW path (url.parse leaves %xx
       encoded), so "..", "%2e%2e", "\" and any second slash simply never match. Only
       the listed types are served. */
    if (req.method === "GET" && p === "/packs") {
      cors(res, req);
      res.writeHead(200, { "Content-Type": "application/json", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-cache" });
      return res.end(JSON.stringify({ packs: listPacks() }));
    }
    let pm;
    if (req.method === "GET" && (pm = /^\/looks\/([a-z0-9][a-z0-9-]{0,40})\/([a-z0-9][a-z0-9._-]{0,80}\.json)$/i.exec(p))) {
      return sendPackFile(path.join(PACK_ROOT, "looks", pm[1], pm[2]), "application/json", req, res);
    }
    // one optional "thumbs/" level: the Media bin's previews of a pack's stills and videos (a file each, or all in thumbs.bin)
    if (req.method === "GET" && (pm = /^\/overlays\/([a-z0-9][a-z0-9-]{0,40})\/((?:thumbs\/)?[a-z0-9][a-z0-9._-]{0,80})$/i.exec(p))) {
      // media.json lists the pack's rendered stills and videos for the Media bin; library.json is
      // what Add samples puts in the library of Shows (overlays/samples). They are the JSON files
      // served from here (pack.json is read by /packs, not handed out raw).
      const type = /^(media|library)\.json$/.test(pm[2]) ? "application/json" : OVERLAY_TYPES[path.extname(pm[2]).toLowerCase()];
      if (!type) { res.writeHead(404); return res.end("not found"); }
      return sendPackFile(path.join(PACK_ROOT, "overlays", pm[1], pm[2]), type, req, res);
    }
    // the fonts that come with the app, all in one file (tools/fonts.js); a page of another origin may use them (a font asks for that)
    if (req.method === "GET" && (pm = /^\/fonts\/([a-z0-9][a-z0-9.-]{0,80}\.woff2)$/.exec(p))) {
      return appFonts().then((m) => {
        const b = m.get(pm[1]);
        if (!b) { res.writeHead(404); return res.end("not found"); }
        res.writeHead(200, { "Content-Type": "font/woff2", "Content-Length": b.length, "X-Content-Type-Options": "nosniff", "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=604800" });
        res.end(b);
      });
    }
    res.writeHead(404); res.end("not found");
  }
  // a conversion for ProPresenter still running stops with the server
  server.on("close", () => bin.close());
  // the network goes first, and at once: it must never outlive the app
  const close = server.close.bind(server);
  server.close = (cb) => { ppFeed.close(); link.close(); remote.close(); buttons.close(); atem.close(); gear.close(); wins.close(); cast.close(); ndiIn.close(); ndi.close(); syphon.close(); return close(cb); };
  // something shows what the app sends: a screen of the room, a TV, SDI, NDI or a recording, or OBS with the source in its picture (main.js keeps the computer awake for it)
  server.inUse = () => [...sseClients].some((c) => c._role === "output" && c._via !== "still" && c._via !== "browser" && (c._via !== "obs" || c._live !== false));
  server.remote = remote; server.link = link; server.ndi = ndi; server.syphon = syphon; server.ndiIn = ndiIn; server.cast = Object.assign({}, cast, { pcm: (b) => { ndi.pcm(b); cast.pcm(b); } });      // the console sends its sound once
  return server;

  function listPacks() {
    const ids = new Set();
    for (const sub of ["looks", "overlays"]) {
      // Plain readdir + stat, not withFileTypes: in the installed app these folders are read
      // out of app.asar, and Electron's asar layer is surest with the plain calls.
      let names = [];
      try { names = fs.readdirSync(path.join(PACK_ROOT, sub)); } catch (e) {}
      for (const n of names) {
        if (!PACK_ID.test(n)) continue;
        try { if (fs.statSync(path.join(PACK_ROOT, sub, n)).isDirectory()) ids.add(n); } catch (e) {}
      }
    }
    const packs = [];
    for (const id of [...ids].sort()) {
      let man = {};
      try { man = JSON.parse(fs.readFileSync(path.join(PACK_ROOT, "overlays", id, "pack.json"), "utf8")) || {}; } catch (e) {}
      const looks = [];
      let files = [];
      try { files = fs.readdirSync(path.join(PACK_ROOT, "looks", id)).filter(f => /^[a-z0-9][a-z0-9._-]{0,80}\.json$/i.test(f)).sort(); } catch (e) {}
      for (const f of files) {
        try {
          const j = JSON.parse(fs.readFileSync(path.join(PACK_ROOT, "looks", id, f), "utf8"));
          if (j && j.kind === "look") looks.push({ file: f, name: String(j.name || f).slice(0, 80) });
        } catch (e) { /* a broken file is skipped, never fatal */ }
      }
      const scenes = (Array.isArray(man.scenes) ? man.scenes : []).filter(s =>
        s && typeof s.file === "string" && /^[a-z0-9][a-z0-9._-]{0,80}\.html$/i.test(s.file) &&
        fs.existsSync(path.join(PACK_ROOT, "overlays", id, s.file)));
      if (!looks.length && !scenes.length) continue;
      // media.json: the pack's rendered stills and videos, for the Media bin
      const media = fs.existsSync(path.join(PACK_ROOT, "overlays", id, "media.json"));
      packs.push({ id, name: String(man.name || id).slice(0, 60), about: String(man.about || "").slice(0, 400), scenes, looks, media,
        ...(Array.isArray(man.folders) ? { folders: man.folders.map(String).slice(0, 12) } : {}),      // its looks in folders, in this order
        ...(Array.isArray(man.season) && man.season.length === 2 && man.season.every((d) => /^\d\d-\d\d$/.test(d)) ? { season: man.season } : {}) });      // the time of the year it is for: "11-01" to "01-06"
    }
    return packs;
  }
  // The small pictures of a big pack lie in one file (tools/thumbs.js), read once when the first is asked for. So do the fonts.
  function appFonts() { return packThumbs(path.join(PACK_ROOT, "looks", "fonts"), "fonts.bin"); }
  function packThumbs(dir, name) {
    if (!thumbPacks.has(dir)) {
      const p = fs.promises.readFile(path.join(dir, name || "thumbs.bin")).then((b) => {
        const n = 4 + b.readUInt32LE(0);
        return new Map(Object.entries(JSON.parse(b.toString("utf8", 4, n))).map(([k, [at, len]]) => [k, b.subarray(n + at, n + at + len)]));
      }).catch(() => { thumbPacks.delete(dir); return new Map(); });      // no such file, or not now: looked for again next time
      thumbPacks.set(dir, p);
    }
    return thumbPacks.get(dir);
  }
  function sendPackFile(fp, type, req, res) {
    fs.readFile(fp, async (err, buf) => {
      const at = path.dirname(fp);
      if (err && path.basename(at) === "thumbs") { buf = (await packThumbs(path.dirname(at))).get(path.basename(fp)); err = !buf; }
      if (err) { res.writeHead(404); return res.end("not found"); }
      const headers = { "Content-Type": type, "X-Content-Type-Options": "nosniff", "Cache-Control": "no-cache" };
      // An overlay page runs as an opaque, sandboxed origin: it can draw and animate, but
      // it can never read the console's localStorage or call /config as the console's
      // own origin. Its script tag for medallion.js still loads (a plain classic script).
      if (/^text\/html/.test(type)) headers["Content-Security-Policy"] = "sandbox allow-scripts";
      if (type === "image/svg+xml") headers["Content-Security-Policy"] = "default-src 'none'; style-src 'unsafe-inline'";
      cors(res, req);
      res.writeHead(200, headers);
      res.end(buf);
    });
  }
}

/**
 * Start the relay. Returns the http.Server (with a .close()).
 * opts.port      default 7777 (or PORT env when standalone)
 * opts.htmlFile  absolute path to the app HTML (defaults to lt.html next to this file)
 * opts.quiet     suppress the console banner (the desktop app sets this)
 * opts.mediaDir  where the Media bin keeps its files (default: LT_MEDIA_DIR, else
 *                ~/.lower-thirds-engine/media-bin; the desktop app passes its userData)
 * opts.ffmpeg    the ffmpeg that makes "Download for ProPresenter" files (the desktop
 *                app passes the one it ships; else LT_FFMPEG, else vendor/ffmpeg/)
 */
function start(opts) {
  opts = opts || {};
  const port = opts.port || (process.env.PORT ? parseInt(process.env.PORT) : 7777);
  const htmlFile = opts.htmlFile || defaultHtmlFile();
  const server = createServer(htmlFile, { mediaDir: opts.mediaDir, ffmpeg: opts.ffmpeg, netHost: opts.netHost, desk: opts.desk, view: opts.view, castDir: opts.castDir, ndiPart: opts.ndiPart, ndiFind: opts.ndiFind, syphonPart: opts.syphonPart, syphonFind: opts.syphonFind });
  // Bind to loopback only. OBS reads http://localhost:7777/output on the SAME PC,
  // so this keeps the open /pp proxy and writable /config off the church LAN.
  server.listen(port, "127.0.0.1", () => {
    server.remote.resume(); server.link.resume();       // phones and Wi-Fi screens, when they were left switched on
    server.ndi.begin();                                  // and the screens that go out as NDI
    server.syphon.begin();
    if (opts.quiet) return;
    const line = "=".repeat(58);
    console.log("\n" + line);
    console.log("  Lower Thirds Engine — relay running");
    console.log(line);
    console.log("  Operator console : http://localhost:" + port);
    console.log("  OBS Browser Src  : http://localhost:" + port + "/output");
    console.log("                     (1920 x 1080, 'Shutdown source when not visible' OFF)");
    console.log(line);
    console.log("  Leave this window open during service. Ctrl+C to stop.\n");
  });
  return server;
}

module.exports = { start, createServer, defaultHtmlFile, ppHostsFor, ppConnect };

// Standalone: `node relay.js` keeps working exactly as before. Keep the relay
// alive on an unexpected error so the OBS output never goes dark mid-service.
if (require.main === module) {
  process.on("uncaughtException", (err) => { console.error("[relay] uncaught:", (err && err.message) || err); });
  start();
}
