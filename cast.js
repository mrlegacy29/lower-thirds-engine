/* ============================================================================
   Lower Thirds Engine: recording to a file, and sending live to YouTube, Facebook or anywhere else
   ----------------------------------------------------------------------------
     a hidden window draws one of the app's screens (capture.js, in the app itself)
        |  the newest picture, BGRA, in memory both sides can see
     a worker (work() below) hands them on at an even pace, with the sound the console sends
        |                                   |
     ffmpeg -> the file                  ffmpeg -> one stream, made once
                                            |-> ffmpeg (copy) -> YouTube
                                            |-> ffmpeg (copy) -> Facebook, ...
   One place that cuts out doesn't touch the others, nor the file: each is tried again by itself.
   Stream keys stay in cast.json on this computer. They are never sent to a page, not even the console.
   ========================================================================== */
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto");
const { spawn } = require("child_process");

const RATE = 48000;                       // sound: 48 kHz, two channels, 16 bits
const LAG = 0.2;                          // the sound is kept this long (s), so a late piece leaves no hole
const SIZES = { "2160": [3840, 2160], "1080": [1920, 1080], "720": [1280, 720] };
const FPS = [24, 25, 30, 50, 60];
const KINDS = { mp4: "mp4", hevc: "mp4", prores: "mov" };
const PLACES = { yt: { name: "YouTube", url: "rtmps://a.rtmps.youtube.com:443/live2" }, fb: { name: "Facebook", url: "rtmps://rtmp-api.facebook.com:443/rtmp" }, other: { name: "Other", url: "" } };
const AGAIN = [2, 3, 5, 8, 10];           // seconds before the next try

const str = (v, n) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, n || 200) : "");
const num = (v, a, b, d) => { v = +v; return isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };
const goodUrl = (u) => /^(rtmps?|srt):\/\/[^\s"'|]+$/i.test(u);

/* ------------------------------------------------------------------ the worker: an even pace
   Written to stand alone: it is started from its own text, so it needs no file of its own. */
function work() {
  const { workerData: d, parentPort } = require("worker_threads"), { spawn } = require("child_process");
  const size = d.w * d.h * 4, shared = new Uint8Array(d.buf), meta = new Int32Array(d.meta), RATE = d.rate, jobs = new Map(), hr = () => Number(process.hrtime.bigint()) / 1e9;
  let part = {}; if (d.part) try { part = require(d.part); if (part.first) part.first(); } catch (e) {}      // its turn on time, on a busy computer too (native/ndi.c)
  const t0 = hr(); let made = 0, peak = 0;
  // the sound that came in: a ring of four seconds, read a little faster or slower than it is written,
  // as no two clocks run the same: over a whole service that is more than a blink
  const N = RATE * 4, ring = new Float32Array(N * 2); let wr = 0, rd = 0, at = 0, primed = false, extra = d.delay || 0;
  const target = Math.round(d.lag * RATE);
  function hear(b, when) { at = when || hr(); const s = new Int16Array(b), n = s.length >> 1; for (let i = 0; i < n; i++) { const k = ((wr + i) % N) * 2; ring[k] = s[i * 2]; ring[k + 1] = s[i * 2 + 1]; } wr += n; if (wr - rd > N - RATE / 2) { rd = wr - target; primed = false; } }
  const curve = (a, b, c, d, f) => Math.max(-32768, Math.min(32767, b + .5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))));
  /* n samples, the last of them as it was d.lag before NOW. How much has to lie ready for that is told by the clock: this thread and the
     app's each stand still now and then on a busy computer, and "as much as the lag" was too little by as long as this one had: a stop just
     as the sound began left all of it early, by up to a fifth of a second. */
  function sound(n, now) {
    const out = Buffer.alloc(n * 4), want = target + n - Math.round((now - at) * RATE); let have = wr - rd;
    if (!primed) { if (have < want || want <= n) return out; rd = wr - want; primed = true; have = want; }
    const step = 1 + Math.max(-.004, Math.min(.004, (have - want) / target * .004));
    for (let i = 0; i < n; i++) {
      if (rd + 2 >= wr) { primed = false; break; }
      // between two samples: a curve through four of them, as a straight line would dull the high notes
      const a = Math.floor(rd), f = rd - a, h = (Math.max(0, a - 1) % N) * 2, k = (a % N) * 2, m = ((a + 1) % N) * 2, q = ((a + 2) % N) * 2, l = curve(ring[h], ring[k], ring[m], ring[q], f), r = curve(ring[h + 1], ring[k + 1], ring[m + 1], ring[q + 1], f); rd += step;
      out.writeInt16LE(Math.round(l), i * 4); out.writeInt16LE(Math.round(r), i * 4 + 2); peak = Math.max(peak, Math.abs(l), Math.abs(r));
    }
    return out;
  }
  if (d.ndi) return asNdi();
  // one screen as NDI (ndi.js): NDI makes its own stream of the pictures, so no ffmpeg. When nobody looks, two a second are enough.
  function asNdi() {
    const N = require(d.ndi.node); if (!N.load(d.ndi.lib)) throw new Error("NDI didn\u2019t start"); const out = N.open(d.ndi.name), S16 = (b) => new Int16Array(b.buffer, b.byteOffset, b.length >> 1); let n = 0, sent = 0, seen = 0, air = 0, asked = -1, skip = 0, had = -1, saw = -1, came = 0, gap = 0, gone = 0, P = 1 / d.fps;
    const beat = () => {
      const now = hr(), want = Math.floor((now - t0) * d.fps); if (now - asked > .1) { asked = now; const s = N.state(out), other = s[0] !== seen || s[1] !== air; seen = s[0]; air = s[1]; if (other) tell(); }
      // a new picture goes as soon as it is there; at a beat of our own it lay waiting, up to a whole picture's time. What stands still goes at that beat
      const f = Atomics.load(meta, 0), fresh = f !== had, beat = want > n; if (f !== saw) { const t = now - came; gap = t > .15 ? 0 : gap ? gap + (t - gap) * .25 : t; saw = f; came = now; }
      /* A film has 24 to 30 pictures a second, half of what goes out: each goes twice. The second one goes right in the middle. Sent at the next beat
         instead, it was often on its way just as the next new one came: that one waited then, the film ran unevenly, and a TV got 41 a second, not 60. */
      const film = seen && !fresh && gap > P * 1.6 && now - came < .15, twice = film && now - gone >= P * .92 && (came + gap - now > P * .75 || now - came > gap + P * .5);
      if (!beat && !twice && !(fresh && seen)) return; n = want;
      const k = beat ? Math.floor((now - t0) * RATE) - made : 0; if (k > 0) { const b = sound(Math.min(k, RATE), now); made += k; if (d.ndi.sound && seen) N.audio(out, S16(b), RATE); }
      if (f < 0 || (film ? !twice : seen ? now - gone < P * (fresh ? .6 : now - came < .15 ? 1.5 : .5) : !beat || now - skip < .5)) return; skip = gone = now; had = f; N.video(out, shared.subarray(f * size, (f + 1) * size), d.w, d.h, d.fps, d.ndi.clear); sent++;
    }, go = setInterval(beat, 4), tell = () => parentPort.postMessage({ st: { sent, seen, air } }), told = setInterval(tell, 500);
    // pic: a new one lies there. Told, it goes at once; found by looking, it lay there for up to 4 ms, another while each time
    parentPort.on("message", (m) => { if (m.pic) beat(); else if (m.pcm) hear(m.pcm, m.at); else if (m.fps) { d.fps = m.fps; P = 1 / d.fps; n = Math.floor((hr() - t0) * d.fps); } else if (m.quit) { clearInterval(go); clearInterval(told); N.close(out); parentPort.postMessage({ shut: 1 }); process.exit(0); } }); parentPort.postMessage({ ready: 1 });
  }
  /* A Mac's pipe between two programs holds 8 KB: a picture of 8 MB goes over in a thousand small pieces, each one waiting for
     both programs to have their turn, and on a busy computer most of a recording was lost to that waiting while the encoder had
     nothing to do. A connection on this computer itself holds a few MB. Windows hands a picture over in one piece. */
  const net = require("net"), wide = d.wide !== false && process.platform === "darwin", early = new Set(), coming = new Set();   // (stopped before it had begun)
  /* The first time so much is on its way, macOS has to find the memory for it, and on an Intel Mac that has just worked hard it looks for that
     for seconds: this thread stood still in the middle of handing over a picture, right after a recording had begun, and the film had a
     still picture without sound there. So before anything begins, as much as a file and a stream together can have on their way (17 MB)
     goes into connections nobody reads: the memory is there then, and stays. (About 30 ms; no more than 5 s.) */
  function warm() {
    return new Promise((res) => {
      const t = hr(), b = Buffer.alloc(65536), ends = [], all = 17e6 / b.length; let made = 0, over = false;
      const v = net.createServer({ noDelay: true, pauseOnConnect: true }, (s) => { s.on("error", () => {}); ends.push(s); });
      const end = () => { if (over) return; over = true; clearInterval(look); for (const s of ends) try { if (s.resetAndDestroy) s.resetAndDestroy(); else s.destroy(); } catch (e) {} try { v.close(); } catch (e) {} res({ s: hr() - t, mb: made * b.length / 1e6 }); };
      const more = () => { if (over || ends.length > 80) return; const s = net.connect({ port: v.address().port, host: "127.0.0.1", noDelay: true }, () => { if (over) { s.destroy(); return; } const next = () => s.write(b, (e) => { if (e || over) return; if (++made >= all) end(); else next(); }); next(); more(); }); s.on("error", () => {}); ends.push(s); };
      const look = setInterval(() => { if (hr() - t > (made ? 5 : 2)) end(); }, 50); v.on("error", end); v.listen(0, "127.0.0.1", more);
    });
  }
  function start(m) {
    if (!wide) return go(m, null); const v = net.createServer({ noDelay: true }); let on = false; coming.add(m.id); const once = (x) => { if (on) return; on = true; coming.delete(m.id); go(m, x); if (early.delete(m.id)) jobs.get(m.id).stop = 1; };
    v.maxConnections = 1; v.on("error", () => { try { v.close(); } catch (e) {} once(null); }); v.listen(0, "127.0.0.1", () => once(v));      // (no such connection to be had: the pipe)
  }
  function go(m, v) {
    const live = m.live, nv = !!(m.thin && part.nv12), told = nv ? m.thin : m.args, args = v ? told.map((a) => a === "pipe:0" ? "tcp://127.0.0.1:" + v.address().port + "?recv_buffer_size=4194304" : a) : told, kid = spawn(d.ffmpeg, args, { windowsHide: true, stdio: ["pipe", live ? "pipe" : "ignore", "pipe", "pipe"] }), j = { pic: v ? null : kid.stdin, nv, most: nv ? size * 3 / 4 : size * 2, id: m.id, kid, t0: hr(), n: 0, a: 0, owe: 0, cut: Math.round((d.lag - extra) * RATE) + Math.max(0, Math.floor((hr() - t0) * RATE) - made), lost: 0, late: 0, stop: false, over: false, err: "" };
    if (kid.pid && part.first) try { part.first(kid.pid); } catch (e) {}      // ffmpeg too
    jobs.set(m.id, j); kid.stdin.on("error", () => {}); kid.stdio[3].on("error", () => {}); kid.stderr.on("data", (x) => { j.err = (j.err + x).slice(-3000); });
    if (live) kid.stdout.on("data", (x) => { const b = new Uint8Array(x); parentPort.postMessage({ data: m.id, b }, [b.buffer]); });
    // the pictures come as "ivf": a line about them all, then each with its own time in front, so one can be left out
    const top = Buffer.alloc(32); top.write("DKIF"); top.writeUInt16LE(32, 6); top.write(nv ? "NV12" : "BGRA", 8, "latin1"); top.writeUInt16LE(d.w, 12); top.writeUInt16LE(d.h, 14); top.writeUInt32LE(d.fps, 16); top.writeUInt32LE(1, 20); if (j.pic) j.pic.write(top);
    if (v) v.on("connection", (s) => { s.on("error", () => {}); if (j.pic || j.over) { s.destroy(); return; } s.write(top); j.pic = s; v.close(); });
    let done = false; const end = (code) => { if (done) return; done = true; if (v) { try { v.close(); } catch (e) {} if (j.pic) j.pic.destroy(); } jobs.delete(m.id); parentPort.postMessage({ end: m.id, code, err: j.err, n: j.n, lost: j.lost }); };
    kid.on("error", (e) => { j.err += String(e && e.message || e); end(-1); }); kid.on("close", end); kid.on("exit", (c) => setTimeout(end, 1000, c));   // (why both: see send())
  }
  /* A picture goes out from where it lies, in the memory shared with the app: no copy is made. (One for every picture, for the file
     and the stream each, was 500 MB a second, and new memory for it was wiped first: on a busy computer that alone filled a
     processor core, and half of the recording was lost.) meta: [0] the newest place, [2 + k] how many are still sending place k;
     the app fills only a place nobody is sending. Two pictures at a time: catching up all at once stopped everything else.
     More than a few behind: this computer is swamped. The pictures in between are left out then, and the next one says its own time,
     so nothing is missing: the film is as long as it was, with all of its sound, and a little less smooth just there. (Until it had
     begun, an encoder takes a second or two to start: that isn't counted.) Never among the first five: the encoder looks at a few pictures
     ahead, and with a hole there it moves the start of the film, which then has a gap at the front of its sound.
     On a Mac the app's own part turns each picture into a video's colours first (native/ndi.c, nv12), once for the file and the
     stream together: meta[1] counts the pictures, so one that is there already is used again. */
  const lay = [], sent = (k) => () => Atomics.sub(meta, 2 + k, 1); let blank = null;
  function pic() {
    for (let i = 0; i < 9; i++) { const k = Atomics.load(meta, 0); if (k < 0) break; const u = Atomics.load(meta, 2 + k); if (u >= 0 && Atomics.compareExchange(meta, 2 + k, u, u + 1) === u) return [lay[k] || (lay[k] = Buffer.from(d.buf, k * size, size)), sent(k)]; }
    return [blank || (blank = Buffer.alloc(size)), () => {}];
  }
  const thin = []; let newest = null;
  function small() {
    const c = Atomics.load(meta, 1); if (!newest || newest.c !== c) {
      let t = thin.find((x) => !x.used && x !== newest); if (!t && thin.length < 12) thin.push(t = { b: Buffer.alloc(size * 3 / 8), used: 0, c: -1 });
      if (t) { const [b, done] = pic(); if (part.nv12(b, t.b, d.w, d.h)) { t.c = c; newest = t; } done(); }
    }
    const t = newest || (newest = { b: Buffer.alloc(size * 3 / 8, 128).fill(16, 0, size / 4), used: 0, c: -1 }); t.used++; return [t.b, () => { t.used--; }];
  }
  function put(j, n) { for (let i = 0; i < 2 && j.pic && j.n < n && j.pic.writableLength < j.most; i++) {
    const k = n - j.n - 1; if (j.n > 4 && k > Math.max(4, d.fps / 6)) { if (j.up || j.n > d.fps * 10) j.lost += k; j.n += k; } else if (k < 2 && j.n > d.fps) j.up = true;
    const [b, done] = j.nv ? small() : pic(), q = Buffer.alloc(12); q.writeUInt32LE(b.length); q.writeUInt32LE(j.n, 4); j.pic.write(q); j.pic.write(b, done); j.n++;
  } }
  function tick() {
    const now = hr(), n = Math.floor((now - t0) * RATE) - made; let snd = null; if (n > 0) { snd = sound(n, now); made += n; }
    for (const j of jobs.values()) { if (j.over) continue;
      const want = j.stop || Math.floor((now - j.t0) * d.fps), late = want - j.n;
      put(j, want); if (!j.stop) j.late = Math.max(j.late, want - j.n);   // how far behind the pictures are, at worst since it was last told
      if (snd) { let b = snd; if (j.cut < 0) { b = Buffer.concat([Buffer.alloc(-j.cut * 4), b]); j.cut = 0; } if (j.cut > 0) { const c = Math.min(j.cut, b.length / 4); j.cut -= c; b = b.subarray(c * 4); }
        if (j.stop) { const most = Math.round(want / d.fps * RATE) - j.a - j.owe; if (b.length / 4 > most) b = b.subarray(0, Math.max(0, most) * 4); }
        // a minute of sound nobody took: the disk or ffmpeg stands still. No more is kept, and silence goes in its place, so what comes after is still on time
        const p = j.kid.stdio[3]; if (p.writableLength > RATE * 4 * 60) { j.owe += b.length / 4; b = b.subarray(0, 0); } else if (j.owe) { const k = Math.min(j.owe, RATE); p.write(Buffer.alloc(k * 4)); j.owe -= k; j.a += k; if (j.owe) { j.owe += b.length / 4; b = b.subarray(0, 0); } }
        if (b.length) { p.write(Buffer.from(b)); j.a += b.length / 4; } }
      if (j.stop && j.n >= want && j.a >= Math.round(j.n / d.fps * RATE)) { j.over = true; if (j.pic) j.pic.end(); j.kid.stdio[3].end(); } }
  }
  const timer = setInterval(tick, 8), tell = setInterval(() => { parentPort.postMessage({ st: [...jobs.values()].map((j) => { const late = j.late; j.late = 0; return { id: j.id, n: j.n, lost: j.lost, late }; }), peak: Math.min(1, peak / 32767), heard: wr > 0 && primed, at: hr() }); peak = 0; }, 500);
  parentPort.on("message", (m) => {
    if (m.pcm) hear(m.pcm, m.at); else if (m.start) start(m.start); else if (m.delay != null) extra = m.delay;
    else if (m.stop) { const j = jobs.get(m.stop); if (!j && coming.has(m.stop)) early.add(m.stop); if (j && !j.stop) { j.stop = Math.max(1, Math.floor((hr() - j.t0) * d.fps)); setTimeout(() => { if (jobs.get(j.id) === j) j.kid.kill("SIGKILL"); }, m.by || 30000); } }
    else if (m.kill) { for (const j of jobs.values()) j.kid.kill(); }
    else if (m.quit) { clearInterval(timer); clearInterval(tell); for (const j of jobs.values()) j.kid.kill(); process.exit(0); }
  });
  if (wide) warm().then((w) => parentPort.postMessage({ ready: 1, warm: w })); else parentPort.postMessage({ ready: 1 });
}

/* ------------------------------------------------------------------ what ffmpeg is told */
// px: "nv12" when the pictures come in a video's colours already (see small()): then nothing is left to turn into anything
const TAGS = ["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"];
const input = (px) => ["-hide_banner", "-nostdin", "-y", "-loglevel", "warning", "-probesize", "32", "-analyzeduration", "0", "-f", "ivf", "-c:v", "rawvideo", ...(px ? TAGS : []), "-i", "pipe:0",
  "-f", "s16le", "-ar", String(RATE), "-ac", "2", "-i", "pipe:3", "-map", "0:v", "-map", "1:a"];
const colour = (px, w, h, from) => (from && !w ? [] : ["-vf", (w ? "scale=" + w + ":" + h + ":" : "scale=") + (from ? "in_color_matrix=bt709:in_range=tv:" : "") + "out_color_matrix=bt709:out_range=tv,format=" + px]).concat(TAGS, "-fps_mode", "vfr");      // (each picture keeps its time)
// how much a second (Mbit/s) if nobody says: what YouTube and Facebook take well, and more for a file
function autoRate(h, fps, file) { const b = h >= 2160 ? 25 : h >= 1080 ? 6 : 4; return Math.round(b * (fps > 30 ? 1.5 : 1) * (file ? 2 : 1)); }
function video(enc, mbit, fps, live) {
  const b = Math.round(mbit * 1000) + "k", l = ["-c:v", enc, "-b:v", b];
  if (/^libx26/.test(enc)) l.push("-preset", "veryfast", "-profile:v", enc === "libx264" ? "high" : "main");
  else if (/nvenc/.test(enc)) l.push("-preset", "p4", "-rc", live ? "cbr" : "vbr");
  else if (/videotoolbox/.test(enc)) l.push("-realtime", "1", "-allow_sw", "1");
  if (live) l.push("-maxrate", b, "-bufsize", Math.round(mbit * 2000) + "k", "-g", String(fps * 2), "-force_key_frames", "expr:gte(t,n_forced*2)", ...(enc === "libx264" ? ["-keyint_min", String(fps * 2), "-sc_threshold", "0"] : []), "-bf", "0");
  else l.push("-g", String(fps * 2)); return l;
}
function recArgs(o) {
  const l = input(o.px);
  if (o.kind === "prores") return l.concat(colour("yuv422p10le"), ["-c:v", "prores_ks", "-profile:v", "2", "-vendor", "apl0", "-c:a", "pcm_s16le", "-movflags", "+hybrid_fragmented+frag_keyframe", "-frag_duration", "2000000", "-flush_packets", "1", o.file]);
  // a file that is whole at any moment: if the power goes, what was recorded until then plays
  return l.concat(colour("yuv420p", 0, 0, o.px), video(o.enc, o.mbit, o.fps), o.kind === "hevc" ? ["-tag:v", "hvc1"] : [], ["-c:a", "aac", "-b:a", "192k", "-movflags", "+hybrid_fragmented+frag_keyframe", "-frag_duration", "2000000", "-flush_packets", "1", o.file]);
}
const liveArgs = (o) => input(o.px).concat(colour("yuv420p", o.h > o.outH && Math.round(o.outH * o.w / o.h / 2) * 2, o.outH, o.px), video(o.enc, o.mbit, o.fps, true), ["-c:a", "aac", "-b:a", "160k", "-bsf:v", "dump_extra=freq=keyframe", "-f", "mpegts", "-flush_packets", "1", "pipe:1"]);
const sendArgs = (url) => ["-hide_banner", "-nostdin", "-loglevel", "warning", "-progress", "pipe:1", "-stats_period", "1", "-fflags", "+genpts", "-probesize", "2000000", "-analyzeduration", "1500000", "-f", "mpegts", "-i", "pipe:0", "-map", "0", "-c", "copy",
  ...(/^srt:/i.test(url) ? ["-f", "mpegts"] : ["-rw_timeout", "10000000", "-flvflags", "no_duration_filesize", "-f", "flv"]), url];

// why it isn't on, in words. (Never what ffmpeg wrote: the address in it has the key.) On Windows it often has only a number:
// 107 refused, 110 and 118 no way there, 138 no answer, and the same from the network part, 10051 to 10065
function why(err, was) {
  if (/resolve|name or service|nodename|No such host|getaddrinfo/i.test(err)) return "Its address can\u2019t be found. Is the internet there?";
  if (/BadName|BadAuth|denied|Unauthorized|Rejected|not authorized|InvalidKey|Forbidden|already publishing/i.test(err)) return "It didn\u2019t take the stream key. Copy it again from the page where the stream is set up.";
  if (/refused|timed out|unreachable|No route|Operation timed out|Error number -(107|110|118|138|10051|10060|10061|10064|10065) /i.test(err)) return "It can\u2019t be reached.";
  if (/Protocol not found|Invalid argument/i.test(err)) return "The address isn\u2019t one it can send to.";
  return was ? "The line was cut." : "It hung up. Check the stream key, and that the stream is set up there.";
}
const recWhy = (err) => /No space left/i.test(err) ? "The disk is full." : /Permission denied|Read-only|Operation not permitted/i.test(err) ? "This folder can\u2019t be written to." : "The recording stopped by itself.";

/* A picture as a PNG file. b: BGRA with the see-through multiplied in; keep: leave it see-through, else on black */
const CRC = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
function png(b, w, h, keep) {
  const zlib = require("zlib"), ch = keep ? 4 : 3, raw = Buffer.allocUnsafe((w * ch + 1) * h); let p = 0, i = 0;
  for (let y = 0; y < h; y++) { raw[p++] = 1; let r0 = 0, g0 = 0, b0 = 0, a0 = 0;                 // each pixel as what differs from the one before it: smaller files
    for (let x = 0; x < w; x++, i += 4) { let B = b[i], G = b[i + 1], R = b[i + 2]; const A = b[i + 3]; if (keep) { if (A && A < 255) { R = Math.min(255, Math.round(R * 255 / A)); G = Math.min(255, Math.round(G * 255 / A)); B = Math.min(255, Math.round(B * 255 / A)); } else if (!A) R = G = B = 0; } raw[p++] = R - r0; raw[p++] = G - g0; raw[p++] = B - b0; r0 = R; g0 = G; b0 = B; if (keep) { raw[p++] = A - a0; a0 = A; } } }
  const part = (type, d) => { const n = Buffer.alloc(8), e = Buffer.alloc(4); n.writeUInt32BE(d.length); n.write(type, 4, "latin1"); let c = -1; for (const x of [n.subarray(4), d]) for (let k = 0; k < x.length; k++) c = CRC[(c ^ x[k]) & 255] ^ (c >>> 8); e.writeInt32BE(c ^ -1); return Buffer.concat([n, d, e]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = keep ? 6 : 2;
  return new Promise((res, rej) => zlib.deflate(raw, { level: 5 }, (e, z) => (e ? rej(e) : res(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part("IHDR", head), part("IDAT", z), part("IEND", Buffer.alloc(0))])))));
}

/* ================================================================== */
function createCast(o) {
  // o: ffmpeg, file (cast.json), view (capture.js, or nothing outside the app), port, dir, say(state)
  const file = o.file, say = o.say || (() => {}), again = o.again || AGAIN;
  let S = { v: 1, set: {}, keys: {} }; try { const j = JSON.parse(fs.readFileSync(file, "utf8")); if (j && typeof j === "object") S = { v: 1, set: j.set || {}, keys: j.keys || {} }; } catch (e) {}
  function clean(s) { s = s && typeof s === "object" ? s : {}; const r = s.rec || {}, l = s.live || {}, a = s.sound || {}, ids = new Set();
    return { screen: str(s.screen, 80), size: SIZES[s.size] ? String(s.size) : "1080", fps: FPS.includes(+s.fps) ? +s.fps : 30, enc: str(s.enc, 30),
      rec: { dir: str(r.dir, 1000), kind: KINDS[r.kind] ? r.kind : "mp4", mbit: num(r.mbit, 0, 200, 0) },
      live: { mbit: num(l.mbit, 0, 50, 0), size: l.size === "720" || l.size === "1080" ? l.size : "", to: (Array.isArray(l.to) ? l.to : []).filter((x) => x && typeof x.id === "string" && /^[\w-]{1,40}$/.test(x.id) && !ids.has(x.id) && ids.add(x.id)).slice(0, 8).map((x) => { const kind = PLACES[x.kind] ? x.kind : "other"; return { id: x.id, kind, name: str(x.name, 60) || PLACES[kind].name, url: kind === "other" ? str(x.url, 500) : "", on: x.on !== false }; }) },
      sound: { app: a.app !== false, vol: num(a.vol, 0, 2, 1), in: str(a.in, 300), label: str(a.label, 200), inVol: num(a.inVol, 0, 4, 1), delay: Math.round(num(a.delay, -200, 2000, 0)) } }; }
  S.set = clean(S.set); for (const k of Object.keys(S.keys)) if (typeof S.keys[k] !== "string") delete S.keys[k];
  function save() { try { fs.mkdirSync(path.dirname(file), { recursive: true }); const t = file + ".tmp"; fs.writeFileSync(t, JSON.stringify(S), { mode: 0o600 }); fs.renameSync(t, file); } catch (e) {} }

  const rec = { on: false, since: 0, file: "", err: "", bytes: 0, last: "" }, live = { on: false, since: 0, err: "" }, to = new Map();
  let src = null, stat = { peak: 0, heard: false, lost: 0, behind: 0 }, room = null, encs = null, closing = false, timer = null, wait = Promise.resolve();
  const dir = () => S.set.rec.dir || o.dir || path.join(os.homedir(), process.platform === "darwin" ? "Movies" : "Videos", "Lower Thirds Engine");
  const urlOf = (x) => { const k = S.keys[x.id] || "", u = x.kind === "other" ? x.url : PLACES[x.kind].url; return k ? u.replace(/\/+$/, "") + (/^srt:/i.test(u) ? (u.includes("?") ? "&" : "?") + "streamid=" + encodeURIComponent(k) : "/" + k) : u; };

  function info() {
    return { ok: true, can: !!(o.view && o.view.frames), ffmpeg: !!o.ffmpeg, set: S.set, keys: Object.keys(S.keys), dir: dir(), room, encs: encs && encs.map((e) => e), size: src ? [src.w, src.h, src.fps] : null, now: Date.now(),
      rec: { on: rec.on, since: rec.since, file: rec.file && path.basename(rec.file), err: rec.err, bytes: rec.bytes, last: rec.last && path.basename(rec.last), gone: !!rec.ending },
      live: { on: live.on, since: live.since, err: live.err, to: [...to.values()].map((t) => ({ id: t.id, st: t.st, err: t.err, since: t.since, n: t.tries })) }, sound: { peak: stat.peak, heard: stat.heard }, lost: stat.lost, still, behind: Math.max(stat.behind, quiet()) };
  }
  // the recorder says every half second how it is. Nothing for longer: it stands still, and what is on now is missing from the film.
  // (It said "all well" until then, as the last thing heard was that nothing was behind.)
  let still = 0;      // s it stood still, since it was opened last
  const quiet = () => { const q = src && src.at && (rec.on || live.on) ? Number(process.hrtime.bigint()) / 1e9 - src.at - .5 : 0; return q > .7 ? q : 0; };
  const tell = () => { if (!closing) say(info()); };

  /* ---- which encoder: the computer's own chip if it has one, else the processor ---- */
  function tryEnc(e) { return new Promise((res) => { let k; try { k = spawn(o.ffmpeg, ["-hide_banner", "-nostdin", "-loglevel", "error", "-f", "lavfi", "-i", "color=black:s=1280x720:r=30", "-frames:v", "8", "-pix_fmt", "yuv420p", "-c:v", e, "-f", "null", "-"], { windowsHide: true, stdio: "ignore" }); } catch (x) { return res(false); } const t = setTimeout(() => k.kill(), 15000); k.on("error", () => { clearTimeout(t); res(false); }); k.on("close", (c) => { clearTimeout(t); res(c === 0); }); }); }
  const ENC = o.encs || (process.platform === "darwin" ? ["h264_videotoolbox", "libx264"] : process.platform === "win32" ? ["h264_nvenc", "h264_qsv", "h264_amf", "libx264"] : ["libx264"]);
  let finding = null; function encoders() { return finding || (finding = (async () => { const l = []; for (const e of ENC) if (await tryEnc(e)) l.push(e); encs = l; return l; })()); }
  async function pick(kind) { const l = await encoders(), h = l.includes(S.set.enc) ? S.set.enc : l[0]; if (!h) throw new Error("Nothing on this computer can make the video. Restart the app, and if it stays, tell us."); if (kind !== "hevc") return h; const e = h === "libx264" ? "libx265" : h.replace("h264", "hevc"); return (await tryEnc(e)) ? e : "libx265"; }

  /* ---- the picture: one hidden window for both ---- */
  async function open() {
    if (src) return src; if (!o.view || !o.view.frames) throw new Error("This works in the app itself, not in a browser."); if (!o.ffmpeg) throw new Error("A part of the app is missing (ffmpeg). Install the app again.");
    const [w, h] = SIZES[S.set.size], fps = S.set.fps, size = w * h * 4, HOLD = h > 1440 ? 5 : 8, buf = new SharedArrayBuffer(size * HOLD), meta = new SharedArrayBuffer(8 + HOLD * 4), m = new Int32Array(meta), all = new Uint8Array(buf); m[0] = -1; let k = 0;
    const { Worker } = require("worker_threads"), me = { w, h, fps, got: 0 };
    me.worker = new Worker("(" + (o.work || work).toString() + ")()", { eval: true, workerData: { buf, meta, w, h, fps, rate: RATE, lag: LAG, delay: S.set.sound.delay / 1000, ffmpeg: o.ffmpeg, part: o.part } });
    // it has to answer before anything is called recording
    const up = new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("The recorder didn\u2019t start. Restart the app, then try again.")), o.upWait || 20000); me.up = (e) => { clearTimeout(t); if (e) rej(e); else res(); }; });
    const dead = (why) => { me.up(new Error(why)); if (src === me) stuck(why); };
    me.worker.on("message", (x) => { if (x.ready) me.up(); else heard(me, x); }); me.worker.on("error", (e) => dead("The recorder stopped: " + (e && e.message || e))); me.worker.on("exit", () => dead("The recorder stopped."));
    try { await up; } catch (e) { me.worker.terminate(); throw e; }
    try { me.view = await o.view.frames({ url: "http://127.0.0.1:" + o.port() + "/output?screen=" + encodeURIComponent(S.set.screen) + "&via=cast", w, h, fps }, (b) => { if (b.length !== size) return; me.got++; let at = -1; for (let i = 1; i < HOLD && at < 0; i++) { const x = (k + i) % HOLD; if (Atomics.compareExchange(m, 2 + x, 0, -1) === 0) at = x; } if (at < 0) return; k = at; all.set(b, k * size); Atomics.store(m, 2 + k, 0); Atomics.store(m, 0, k); Atomics.add(m, 1, 1); }, (why) => fell(why)); }
    catch (e) { me.worker.postMessage({ quit: 1 }); throw e; }
    me.at = Number(process.hrtime.bigint()) / 1e9; still = 0; src = me; return me;
  }
  function shut() { if (!src || rec.on || rec.ending || live.on || live.ending) return; const s = src; src = null; stat = { peak: 0, heard: false, lost: 0, behind: 0 }; try { s.view.close(); } catch (e) {} s.worker.postMessage({ quit: 1 }); clearInterval(timer); timer = null; }
  function fell(why) { if (rec.on) { rec.err = why; stopRec(); } if (live.on) { live.err = why; stopLive(); } tell(); }
  // the recorder doesn't answer any more: what was going on is over, and said so. ffmpeg ends its file by itself when nobody feeds it
  function stuck(why) { const s = src; if (!s) return; s.worker.removeAllListeners("exit"); s.worker.terminate(); if (rec.on || rec.ending) { rec.err = rec.err || why; heard(s, { end: "rec", n: 1 }); } if (live.on || live.ending) { live.err = live.err || why; heard(s, { end: "live" }); } }
  // looked at once a second: it answers, and what it writes grows
  function alive() {
    const s = src, most = Math.max(4, Math.round((o.deaf || 8000) / (o.every || 1000))); if (!s) return; s.quiet = (s.quiet || 0) + 1; if (s.quiet > most) { stuck("The recorder stopped answering. Restart the app before the next recording."); return; }
    for (const id of ["rec", "live"]) { const j = (s.jobs || []).find((x) => x.id === id), g = s["g" + id] || (s["g" + id] = { n: -1, same: 0 }); if (!j || !(id === "rec" ? rec.on : live.on)) { g.n = -1; g.same = 0; continue; } if (j.n > g.n) { g.n = j.n; g.same = 0; } else if (++g.same > most) { g.same = 0; if (id === "rec") { rec.err = "Nothing was being written any more, so the recording was ended. Is the disk still there?"; stopRec(3000); } else { live.err = "The picture stopped going out. Press Go live again."; stopLive(); } } }
  }
  function run() { if (!timer) { timer = setInterval(async () => { alive(); if (rec.on) { try { rec.bytes = (await fs.promises.stat(rec.file)).size; } catch (e) {} await space(); if (room != null && room < 300e6 && rec.on) { rec.err = "The disk is nearly full, so the recording was ended while it could still be saved."; stopRec(); } } tell(); }, o.every || 1000); if (timer.unref) timer.unref(); } }
  async function space() { let d = dir(); for (let i = 0; i < 12; i++) { try { const s = await fs.promises.statfs(d); room = s.bavail * s.bsize; return room; } catch (e) { const up = path.dirname(d); if (up === d) break; d = up; } } room = null; return null; }

  function heard(me, x) {
    if (x.data) { const b = Buffer.from(x.b.buffer, x.b.byteOffset, x.b.length); for (const t of to.values()) give(t, b); return; }
    if (x.st) { if (me.at && x.at - me.at > 1.5 && x.st.length) still += x.at - me.at - .5; me.at = x.at; me.quiet = 0; me.jobs = x.st; stat.peak = x.peak; stat.heard = x.heard; stat.lost = x.st.reduce((a, j) => Math.max(a, j.lost / me.fps), 0); stat.behind = x.st.reduce((a, j) => Math.max(a, (j.late || 0) / me.fps), 0); return; }
    if (x.end === "rec") { const was = rec.on; rec.on = false; const f = rec.file; rec.ending = false; if (was && !rec.err) rec.err = recWhy(x.err); if (x.n && fs.existsSync(f)) rec.last = f; if (rec.done) { rec.done(); rec.done = null; } shut(); tell(); }
    if (x.end === "live") { const was = live.on; live.ending = false; if (was) { live.on = false; live.err = live.err || "The stream stopped by itself. Press Go live again."; drop(); } if (live.done) { live.done(); live.done = null; } shut(); tell(); }
  }

  /* ---- a file ---- */
  function nameFor(d, ext) { const t = new Date(), p = (n) => String(n).padStart(2, "0"), base = t.getFullYear() + "-" + p(t.getMonth() + 1) + "-" + p(t.getDate()) + " " + p(t.getHours()) + "." + p(t.getMinutes()); for (let i = 1; ; i++) { const f = path.join(d, base + (i > 1 ? " (" + i + ")" : "") + "." + ext); if (!fs.existsSync(f)) return f; } }
  async function startRec() {
    if (rec.on || rec.ending) return; const s = S.set, d = dir(); rec.err = "";
    try { await fs.promises.mkdir(d, { recursive: true }); const t = path.join(d, ".lt-" + crypto.randomBytes(4).toString("hex")); await fs.promises.writeFile(t, ""); await fs.promises.unlink(t); } catch (e) { throw new Error("The folder for recordings can\u2019t be written to. Choose another one."); }
    if ((await space()) != null && room < 1e9) throw new Error("There is less than 1 GB free on this disk. Make room, or choose another folder.");
    const enc = s.rec.kind === "prores" ? "" : await pick(s.rec.kind), m = await open(), f = nameFor(d, KINDS[s.rec.kind]);
    Object.assign(rec, { on: true, since: Date.now(), file: f, bytes: 0 }); const a = { w: m.w, h: m.h, fps: m.fps, kind: s.rec.kind, enc, mbit: s.rec.mbit || autoRate(m.h, m.fps, true), file: f };
    m.worker.postMessage({ start: { id: "rec", args: recArgs(a), thin: a.kind !== "prores" && recArgs(Object.assign({ px: "nv12" }, a)) } }); run();     // (ProRes keeps more colour than that)
  }
  function stopRec(by) { if (!rec.on) return Promise.resolve(); rec.on = false; rec.ending = true; const p = new Promise((r) => { rec.done = r; }); src.worker.postMessage({ stop: "rec", by }); return p; }

  /* ---- live ---- */
  function send(t) {
    if (!live.on || t.kid || t.off) return; t.st = "try"; t.on = 0; let err = "", kid;
    try { kid = spawn(o.ffmpeg, sendArgs(t.url), { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] }); } catch (e) { t.st = "again"; t.err = "It couldn\u2019t start."; return; }
    t.kid = kid; kid.stdin.on("error", () => {}); kid.stderr.on("data", (x) => { err = (err + x).slice(-4000); });
    kid.stdout.on("data", (x) => { const m = /total_size=(\d+)/g; let r, n = 0; x = String(x); while ((r = m.exec(x))) n = +r[1]; if (n > 0 && ++t.on === 2) { t.st = "on"; t.err = ""; t.tries = 0; if (!t.since) t.since = Date.now(); tell(); } });
    let over = false; const end = () => { if (over) return; over = true; if (t.kid === kid) t.kid = null; if (!live.on || t.off) return; const n = t.tries++; t.err = t.slow ? "The internet here is too slow for this quality. Choose a lower one." : why(err, t.st === "on"); t.slow = false; t.st = "again"; tell(); t.timer = setTimeout(() => send(t), again[Math.min(n, again.length - 1)] * 1000); };
    // "close" waits for its pipes too, and on Windows a program that the other thread started at the same
    // moment may hold those as well: then a service that hung up would never be noticed. So "exit" counts too.
    kid.on("error", end); kid.on("close", end); kid.on("exit", () => setTimeout(end, 300));
  }
  function give(t, b) { const k = t.kid; if (!k || !k.stdin.writable) return; if (k.stdin.writableLength > 12e6) { t.slow = true; k.kill(); return; } k.stdin.write(b); }
  function drop() { for (const t of to.values()) { t.off = true; clearTimeout(t.timer); const k = t.kid; if (k) { try { k.stdin.end(); } catch (e) {} const x = setTimeout(() => k.kill(), 3000); k.on("close", () => clearTimeout(x)); } } to.clear(); }
  async function startLive() {
    if (live.on || live.ending) return; const s = S.set, l = s.live.to.filter((x) => x.on); live.err = "";
    if (!l.length) throw new Error("Add where it should go first.");
    for (const x of l) { if (x.kind !== "other" && !S.keys[x.id]) throw new Error(x.name + " has no stream key yet."); if (!goodUrl(urlOf(x))) throw new Error("The address of " + x.name + " should start with rtmp://, rtmps:// or srt://."); }
    const enc = await pick(), m = await open(), outH = Math.min(m.h, s.live.size ? +s.live.size : 1080); live.on = true; live.since = Date.now(); to.clear();
    for (const x of l) { const t = { id: x.id, url: urlOf(x), st: "try", err: "", tries: 0, since: 0 }; to.set(x.id, t); }
    const a = { w: m.w, h: m.h, fps: m.fps, outH, enc, mbit: s.live.mbit || autoRate(outH, m.fps) };
    m.worker.postMessage({ start: { id: "live", live: true, args: liveArgs(a), thin: liveArgs(Object.assign({ px: "nv12" }, a)) } }); for (const t of to.values()) send(t); run();
  }
  function stopLive() { if (!live.on) return Promise.resolve(); live.on = false; live.ending = true; const p = new Promise((r) => { live.done = r; }); src.worker.postMessage({ stop: "live" }); p.then(drop); return p; }

  /* ---- slides as pictures: a hidden window of their own, told each slide, a PNG file for each ---- */
  let pics = null, lastPics = "";
  function picsEnd() { const p = pics; pics = null; if (p) { clearTimeout(p.t); try { p.view.close(); } catch (e) {} } }
  const idle = () => { clearTimeout(pics.t); pics.t = setTimeout(picsEnd, 60000); if (pics.t.unref) pics.t.unref(); };
  async function picsStart(q) {
    if (!o.view || !o.view.frames) throw new Error("This works in the app itself, not in a browser."); picsEnd(); const [w, h] = SIZES[q.size] || SIZES["1080"], mem = q.mem === true, d = mem ? "" : await o.view.pick(dir()); if (!d && !mem) return "";      // mem: for the Media bin. The page is given each picture, nothing is written
    const name = str(q.name, 80).replace(/[\\/:*?"<>|]/g, "-").replace(/^\.+|[. ]+$/g, "") || "Slides"; let to = mem ? "" : path.join(d, name); for (let i = 2; to && fs.existsSync(to); i++) to = path.join(d, name + " (" + i + ")");
    if (to) try { await fs.promises.mkdir(to, { recursive: true }); } catch (e) { throw new Error("That folder can\u2019t be written to. Choose another one."); }
    const me = { w, h, dir: to, mem, n: 0, got: null }; me.view = await o.view.frames({ url: "http://127.0.0.1:" + o.port() + "/output?screen=" + encodeURIComponent(str(q.screen, 80)) + "&via=still", w, h, fps: 30 }, (b) => { if (me.got) me.got(b); }, () => { if (pics === me) picsEnd(); }); pics = me; if (to) lastPics = to; idle(); return to;
  }
  async function pic(q) {
    const p = pics; if (!p) throw new Error("It was stopped."); idle(); await p.view.run("window.ltStill(" + JSON.stringify(q.q || {}).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, " ") + ")");
    const b = await new Promise((res, rej) => { const t = setTimeout(() => { p.got = null; rej(new Error("The picture didn\u2019t come.")); }, o.picWait || 8000); let n = 0; p.got = (x) => { if (++n < 2) { p.view.again(); return; } p.got = null; clearTimeout(t); res(x); }; p.view.again(); });      // the second one: the first may have been on its way already
    if (p.mem) return { png: (await png(b, p.w, p.h, !!q.clear)).toString("base64") };
    const f = path.join(p.dir, String(++p.n).padStart(2, "0") + (str(q.name, 60).replace(/[\\/:*?"<>|]/g, "-") ? " " + str(q.name, 60).replace(/[\\/:*?"<>|]/g, "-").replace(/[. ]+$/, "") : "") + ".png"); await fs.promises.writeFile(f, await png(b, p.w, p.h, !!q.clear)); return f;
  }

  // one thing after another: two clicks at once don't open two windows
  const one = (f) => { const p = wait.then(f); wait = p.catch(() => {}); return p; };
  async function control(q) {
    q = q || {}; const busy = rec.on || live.on || rec.ending || live.ending;
    try {
      if (q.do === "rec") await one(q.on ? startRec : () => stopRec());
      else if (q.do === "live") await one(q.on ? startLive : stopLive);
      else if (q.do === "set") { const n = clean(q.set); if (busy) { for (const k of ["screen", "size", "fps"]) n[k] = S.set[k]; } if (src && n.sound.delay !== S.set.sound.delay) src.worker.postMessage({ delay: n.sound.delay / 1000 }); S.set = n; const ids = new Set(n.live.to.map((x) => x.id)); for (const k of Object.keys(S.keys)) if (!ids.has(k)) delete S.keys[k]; save(); await space(); }
      else if (q.do === "key") { if (!S.set.live.to.some((x) => x.id === q.id)) return { ok: false, error: "That one isn\u2019t in the list." }; const k = str(q.key, 400); if (/[\s"'|]/.test(k)) return { ok: false, error: "A stream key has no spaces in it." }; if (k) S.keys[q.id] = k; else delete S.keys[q.id]; save(); }
      else if (q.do === "look") { await encoders(); await space(); }
      else if (q.do === "folder") { if (!o.view || !o.view.pick) return { ok: false, error: "This works in the app itself." }; const d = await o.view.pick(dir()); if (d) { S.set.rec.dir = d; save(); await space(); } }
      else if (q.do === "pics") { const d = q.on ? await one(() => picsStart(q)) : (picsEnd(), ""); return { ok: true, dir: d }; }
      else if (q.do === "pic") { const f = await one(() => pic(q)); return f.png ? { ok: true, png: f.png } : { ok: true, file: path.basename(f) }; }
      else if (q.do === "show" && q.at) { if (o.view && o.view.show && q.at === lastPics && fs.existsSync(lastPics)) o.view.show(lastPics); return { ok: true }; }
      else if (q.do === "show") { if (o.view && o.view.show) o.view.show(rec.last && fs.existsSync(rec.last) ? rec.last : rec.on ? rec.file : dir()); }
      else return { ok: false, error: "?" };
      tell(); return info();
    } catch (e) { if (/^pic/.test(q.do)) { if (q.do === "pics") picsEnd(); return { ok: false, error: String(e && e.message || e) }; } shut(); tell(); return Object.assign(info(), { ok: false, error: String(e && e.message || e) }); }
  }
  // sound from the console: 48 kHz, two channels, 16 bits
  function pcm(b) { if (!src || !b || !b.byteLength || b.byteLength % 4 || b.byteLength > 768000) return; const c = b.buffer ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : b; src.worker.postMessage({ pcm: c, at: Number(process.hrtime.bigint()) / 1e9 }, [c]); }
  // the app is closing: the file is ended properly first
  async function close(ms) { if (closing) return; closing = true; picsEnd(); const s = src; const all = Promise.all([stopRec(), stopLive()]); await Promise.race([all, new Promise((r) => { const t = setTimeout(r, ms || 8000); if (t.unref) t.unref(); })]); drop(); if (src === s && s) { src = null; try { s.view.close(); } catch (e) {} s.worker.postMessage({ quit: 1 }); } clearInterval(timer); }
  return { control, info, pcm, close, busy: () => rec.on || live.on || !!rec.ending || !!live.ending };
}

module.exports = { createCast, work, LAG, PLACES, SIZES, FPS, RATE, recArgs, liveArgs, sendArgs, why, autoRate, png };
