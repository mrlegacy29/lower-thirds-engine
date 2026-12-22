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
const { pipeline } = require("stream");
const { createMediaBin } = require("./mediabin");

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
      try { await fs.promises.writeFile(tmp, buf); await fs.promises.rename(tmp, own(id)); }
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
    if (p === "/bibles") return req.method === "GET" ? json(200, { ok: true, bibles: list() }) : json(405, { ok: false, error: "GET only" });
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

function createServer(htmlFile, opts) {
  opts = opts || {};
  let programConfig = null;          // last config the console "took" to program
  /* SHOWS: what the console's Shows section has on air (the live slide, its background,
     the transition, which source is live, the screens). Kept apart from the Program config
     because a slide click must reach OBS at once and stay small: posting the whole look on
     every slide would send megabytes per click. Same gate and same SSE stream as /config. */
  let showState = null;
  const sseClients  = new Set();     // open /events connections (the outputs)
  const PACK_ROOT   = path.dirname(htmlFile);
  // The Media bin's files (see mediabin.js). Created lazily, on the first /bin request.
  const bin = createMediaBin({ dir: opts.mediaDir, packRoot: PACK_ROOT, ffmpeg: opts.ffmpeg });
  const bibles = createBibles({ packRoot: PACK_ROOT, dir: opts.biblesDir || path.join(path.dirname(bin.dir), "bibles"), url: opts.biblesUrl });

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
  function cors(res, req) {
    const o = originOf(req);
    // Echo the origin only when it is local; otherwise send no ACAO at all so a
    // remote page cannot read the body.
    if (o && LOCAL_ORIGIN.test(o)) res.setHeader("Access-Control-Allow-Origin", o);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Access-Control-Expose-Headers", "X-LT-PP");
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
    return req.method === "GET" && OWN_NAME.test(h) && LOCAL_ORIGIN.test(originOf(req)) && /^\/(events|bin\/[0-9a-f]{64}\.\w+)(\?|$)/.test(req.url || "");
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
        try { programConfig = JSON.parse(Buffer.concat(chunks).toString("utf8")); broadcast(programConfig); }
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
        let ok = true, detail = null;
        try {
          const st = JSON.parse(Buffer.concat(chunks).toString("utf8"));
          if (!st || typeof st !== "object" || Array.isArray(st)) throw new Error("not an object");
          showState = st; broadcastShow(showState);
        } catch (e) { ok = false; detail = String((e && e.message) || e); }
        cors(res, req);
        res.writeHead(ok ? 200 : 400, { "Content-Type": "application/json" });
        res.end(JSON.stringify(ok ? { ok: true } : { ok: false, error: "bad json", detail }));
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
      let outputs = 0;
      // obsOld / old: outputs on a page from another build. "Reported" ones (their page says
      // which build it came from, POST /presence) reload when told to (POST /reload-outputs);
      // a page from before that says nothing, and after STALE_MS with no word it counts as
      // old too ("unreported"): only a Refresh in OBS updates it.
      const kinds = { obs: 0, sdi: 0, display: 0, browser: 0, other: 0, obsLive: 0, obsOff: 0, old: 0, obsOld: 0, unreported: 0, obsUnreported: 0 };
      const cur = buildId(), now = Date.now();
      for (const c of sseClients) {
        if (c._role !== "output") continue;
        outputs++;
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
        else if (c._via === "browser") kinds.browser++;
        else kinds.other++;
      }
      cors(res, req); res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({
        ok: true,
        clients: outputs,                 // what the OBS lamp reads
        kinds,
        totalClients: sseClients.size,
        consoles: sseClients.size - outputs,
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
      if (showState) res.write("data: " + JSON.stringify({ type: "show", state: showOut(showState) }) + "\n\n");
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
      res._via = /^(obs|sdi|display|browser)$/.test(via) ? via : (via ? "browser" : "");
      res._sid = typeof u.query.sid === "string" && SID_RE.test(u.query.sid) ? u.query.sid : "";
      res._live = null;                    // unknown until OBS reports a change
      res._build = "";                     // which build its page came from, once it says (POST /presence)
      res._t0 = Date.now();
      sseClients.add(res);
      const ka = setInterval(() => { try { res.write(": ping\n\n"); } catch (e) {} }, 25000);
      req.on("close", () => { clearInterval(ka); sseClients.delete(res); });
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
          return pipeline(fs.createReadStream(fp, { start, end }), res, () => {});
        }
        headers["Content-Length"] = st.size;
        res.writeHead(200, headers);
        pipeline(fs.createReadStream(fp), res, () => {});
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
    if (bibles.handle(req, res, p, { cors, deny, allowed: proxyAllowed })) return;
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
    // one optional "thumbs/" level: the Media bin's previews of a pack's stills and videos
    if (req.method === "GET" && (pm = /^\/overlays\/([a-z0-9][a-z0-9-]{0,40})\/((?:thumbs\/)?[a-z0-9][a-z0-9._-]{0,80})$/i.exec(p))) {
      // media.json lists the pack's rendered stills and videos for the Media bin. It is the
      // one JSON file served from here (pack.json is read by /packs, not handed out raw).
      const type = pm[2] === "media.json" ? "application/json" : OVERLAY_TYPES[path.extname(pm[2]).toLowerCase()];
      if (!type) { res.writeHead(404); return res.end("not found"); }
      return sendPackFile(path.join(PACK_ROOT, "overlays", pm[1], pm[2]), type, req, res);
    }
    res.writeHead(404); res.end("not found");
  }
  // a conversion for ProPresenter still running stops with the server
  server.on("close", () => bin.close());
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
      packs.push({ id, name: String(man.name || id).slice(0, 60), about: String(man.about || "").slice(0, 400), scenes, looks, media });
    }
    return packs;
  }
  function sendPackFile(fp, type, req, res) {
    fs.readFile(fp, (err, buf) => {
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
  const server = createServer(htmlFile, { mediaDir: opts.mediaDir, ffmpeg: opts.ffmpeg });
  // Bind to loopback only. OBS reads http://localhost:7777/output on the SAME PC,
  // so this keeps the open /pp proxy and writable /config off the church LAN.
  server.listen(port, "127.0.0.1", () => {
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
