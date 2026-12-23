// Makes the sounds of the sample library (overlays/samples/*.mp3), note by note, so that all of
// it is our own playing: a piano, a pad and a bell worked out as sums of sine waves.
//
//   node tools/build-sample-sounds.js [--out=/tmp/x] [--only=chime]
//
// Silent Night (F. X. Gruber, 1818) is in the public domain. When each of its lines begins is
// SILENT.cues, which tools/build-samples.js gives to the song's timeline.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const FF = process.env.LT_FFMPEG || path.join(ROOT, 'vendor', 'ffmpeg', process.platform === 'win32' ? 'win' : 'mac', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
const SR = 44100, TAU = 2 * Math.PI;
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(a.indexOf('=') + 1) : d; };
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
let seed = 1; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

const room = (secs) => ({ l: new Float32Array(Math.ceil(secs * SR)), r: new Float32Array(Math.ceil(secs * SR)) });
function put(b, at, x, pan, k) { const i0 = Math.round(at * SR), gl = k * Math.cos((pan + 1) * Math.PI / 4), gr = k * Math.sin((pan + 1) * Math.PI / 4), n = Math.min(x.length, b.l.length - i0); for (let i = Math.max(0, -i0); i < n; i++) { b.l[i0 + i] += x[i] * gl; b.r[i0 + i] += x[i] * gr; } }

// a felt-soft piano: stretched partials, two strings a hair apart, quick then slow in dying away
function piano(m, dur, vel) {
  const f0 = hz(m), n = Math.ceil((dur + .9) * SR), x = new Float32Array(n), B = .00022 * Math.pow(2, (m - 48) / 16), T = 5.2 * Math.pow(2, -(m - 48) / 17), soft = .50 + .22 * (1 - vel) + (m - 60) * .006;
  for (let p = 1; p <= 22; p++) { const f = p * f0 * Math.sqrt(1 + B * p * p); if (f > 8500) break; const a = Math.exp(-(p - 1) * soft) * (.55 + .45 * Math.abs(Math.sin(Math.PI * p / 7.6))), t1 = T * .30 / (1 + .20 * p), t2 = T / (1 + .32 * p);
    for (const [d, g] of [[-.00023, .55], [.00026, .45]]) { const w = TAU * f * (1 + d) / SR, c = 2 * Math.cos(w); let s1 = Math.sin(-w + p * .7), s2 = Math.sin(-2 * w + p * .7), e1 = a * g * .72, e2 = a * g * .28; const k1 = Math.exp(-1 / (t1 * SR)), k2 = Math.exp(-1 / (t2 * SR)); for (let i = 0; i < n; i++) { const s = c * s1 - s2; s2 = s1; s1 = s; x[i] += s * (e1 + e2); e1 *= k1; e2 *= k2; } } }
  let lp = 0; for (let i = 0; i < SR * .05; i++) { lp += ((rnd() * 2 - 1) - lp) * .06; x[i] += lp * .25 * vel * Math.exp(-i / (SR * .009)); }      // the hammer's thud
  const up = SR * (.0045 + .004 * (1 - vel)), off = dur * SR; for (let i = 0; i < n; i++) { let g = i < up ? .5 - .5 * Math.cos(Math.PI * i / up) : 1; if (i > off) g *= Math.exp(-(i - off) / (SR * .16)); x[i] *= g * vel; } for (let i = 0; i < 800; i++) x[n - 1 - i] *= i / 800; return x;
}
// strings far away: each voice three times, slightly out of tune, opening and closing slowly
function pad(m, dur, vel, atk, rel) { const n = Math.ceil((dur + rel) * SR), x = new Float32Array(n), f0 = hz(m);
  for (let v = 0; v < 3; v++) { const det = 1 + (v - 1) * .0021 + (rnd() - .5) * .0006; for (let p = 1; p <= 9; p++) { const f = f0 * p * det; if (f > 5200) break; const a = Math.pow(p, -1.55) * Math.exp(-f / 2300) / 3, ph = rnd() * TAU, lf = .06 + rnd() * .10, lp = rnd() * TAU; for (let i = 0; i < n; i++) x[i] += a * (1 + .30 * Math.sin(TAU * lf * i / SR + lp)) * Math.sin(TAU * f * i / SR + ph); } }
  for (let i = 0; i < n; i++) { const t = i / SR; x[i] *= vel * (t < atk ? .5 - .5 * Math.cos(Math.PI * t / atk) : 1) * (t > dur ? .5 + .5 * Math.cos(Math.PI * Math.min(1, (t - dur) / rel)) : 1); } return x; }
function bell(f, dur, vel) { const n = Math.ceil(dur * SR), x = new Float32Array(n); [[.5, .35, 1], [1, 1, .85], [1.19, .28, .6], [1.5, .22, .5], [2, .62, .55], [2.51, .20, .35], [3.01, .26, .28], [4.1, .16, .18], [5.4, .08, .11]].forEach(([r, a, d], j) => { for (let i = 0; i < n; i++) x[i] += a * Math.exp(-i / (SR * d * dur * .34)) * Math.sin(TAU * f * r * i / SR + j); }); for (let i = 0; i < n; i++) x[i] *= vel * Math.min(1, i / (SR * .002)) * Math.min(1, (n - i) / (SR * .2)); return x; }
// the room it is in (Schroeder's combs and all-passes, one set for each ear), wet: how loud beside the playing itself, in dB
function reverb(b, wet, size, damp) { const n = b.l.length, go = (inp, spread) => { const o = new Float32Array(n); for (const d of [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617]) { const L = d + spread, q = new Float32Array(L); let i = 0, s = 0; for (let k = 0; k < n; k++) { const y = q[i]; s = y * (1 - damp) + s * damp; q[i] = inp[k] + s * size; if (++i === L) i = 0; o[k] += y; } } for (const d of [556, 441, 341, 225]) { const L = d + spread, q = new Float32Array(L); let i = 0; for (let k = 0; k < n; k++) { const y = q[i], v = o[k]; o[k] = y - v; q[i] = v + y * .5; if (++i === L) i = 0; } } return o; };
  const m = new Float32Array(n); for (let k = 0; k < n; k++) m[k] = (b.l[k] + b.r[k]) * .015; const L = go(m, 0), R = go(m, 23), pow = (x, y) => { let q = 0; for (let k = 0; k < n; k++) q += x[k] * x[k] + y[k] * y[k]; return Math.sqrt(q); }, k0 = pow(b.l, b.r) / pow(L, R) * Math.pow(10, wet / 20); for (let k = 0; k < n; k++) { b.l[k] += L[k] * k0; b.r[k] += R[k] * k0; } return b; }
function level(b, peak) { let m = 0; for (const c of [b.l, b.r]) for (const v of c) m = Math.max(m, Math.abs(v)); const k = Math.pow(10, peak / 20) / m; for (const c of [b.l, b.r]) for (let i = 0; i < c.length; i++) c[i] *= k; return b; }
const cut = (b, a, e) => ({ l: b.l.slice(Math.round(a * SR), Math.round(e * SR)), r: b.r.slice(Math.round(a * SR), Math.round(e * SR)) });
const fade = (b, a, z) => { const n = b.l.length; for (const c of [b.l, b.r]) { for (let i = 0; i < a * SR; i++) c[i] *= i / (a * SR); for (let i = 0; i < z * SR; i++) c[n - 1 - i] *= Math.pow(i / (z * SR), 1.4); } return b; };
const raw = (b) => { const o = Buffer.alloc(b.l.length * 8); for (let i = 0; i < b.l.length; i++) { o.writeFloatLE(b.l[i], i * 8); o.writeFloatLE(b.r[i], i * 8 + 4); } return o; };

const EIGHTH = .45, BAR = 6 * EIGHTH, INTRO = 2 * BAR;
const SILENT = { bar: BAR, cues: [0, 2, 4, 6, 8, 10].map((b) => Math.round((INTRO + b * BAR - .30) * 100) / 100) };

const MAKE = {
  // Silent Night, one verse, in B flat
  'silent-night': () => { const K = -2, b = room(INTRO + 12 * BAR + 6.2), P = (at, m, d, v, pan) => put(b, at + .06 + (rnd() - .5) * .014, piano(m + K, d, v * (.95 + rnd() * .1)), pan, .30);
    const mel = [[67, 1.5], [69, .5], [67, 1], [64, 3], [67, 1.5], [69, .5], [67, 1], [64, 3], [74, 2], [74, 1], [71, 3], [72, 2], [72, 1], [67, 3], [69, 2], [69, 1], [72, 1.5], [71, .5], [69, 1], [67, 1.5], [69, .5], [67, 1], [64, 3], [69, 2], [69, 1], [72, 1.5], [71, .5], [69, 1], [67, 1.5], [69, .5], [67, 1], [64, 3], [74, 2], [74, 1], [77, 1.5], [74, .5], [71, 1], [72, 3], [76, 3], [72, 1.5], [67, .5], [64, 1], [67, 1.5], [65, .5], [62, 1], [60, 6]];
    let t = INTRO; mel.forEach(([m, d], i) => { const hi = m >= 74 ? .06 : 0; P(t, m, d * EIGHTH + .10, .56 + hi, .12); if (d >= 1 && m > 62) P(t + .012, { 67: 64, 69: 65, 64: 60, 74: 71, 71: 67, 72: 67, 77: 74, 76: 72, 65: 62 }[m] || m - 4, d * EIGHTH + .08, .26, .02); t += d * EIGHTH; });
    const C = [36, 43, 48, 52, 48, 43], G = [31, 43, 47, 50, 47, 43], F = [41, 48, 53, 57, 53, 48], CG = [31, 43, 48, 52, 47, 43]; [C, F, C, C, G, C, F, C, F, C, G, C, CG].forEach((c, i) => c.forEach((m, j) => P(i * BAR + j * EIGHTH, m + (m < 40 ? 12 : 0), (6 - j) * EIGHTH + .05, j ? .27 : .40, -.22)));
    const e = 13 * BAR; [36, 43, 48, 52, 55, 60].forEach((m, j) => P(e + j * EIGHTH * 1.12, m + (m < 40 ? 12 : 0), 6, .32 - j * .012, -.2 + j * .08)); [64, 67].forEach((m, j) => P(BAR * 1 + 3 * EIGHTH + j * EIGHTH * 1.5, m, 1.1, .34, .2)); P(e + 7.4 * EIGHTH, 72, 5, .22, .3); return fade(level(reverb(b, -11, .84, .34), -3), .01, 3); },
  // These two go round: played three times over with the very same notes (the seed is put back), and the second time is kept.
  // So what is held over the end is what sounds at the start, and the two meet without a tick.
  // something quiet for before the service
  'walk-in': () => { const bt = 60 / 72, L = 32 * bt, b = room(2 * L + .1), ch = [[38, 45, 54, 57, 62, 66], [37, 45, 52, 57, 61, 64], [35, 42, 50, 57, 62, 66], [31, 43, 50, 54, 59, 66], [38, 45, 54, 57, 62, 69], [37, 45, 52, 57, 61, 64], [40, 43, 50, 55, 59, 66], [33, 45, 50, 52, 57, 64]], top = [[74, 0, 2], [73, 2, 2], [69, 0, 3], [71, 3, 1], [74, 0, 2.5], [78, 2.5, 1.5], [76, 0, 3], [74, 3, 1], [73, 0, 4], [69, .5, 3], [71, 1, 3], [73, 1.5, 2.5]], bar = [0, 0, 1, 1, 2, 2, 3, 3, 5, 4, 6, 7];
    const s0 = seed; for (let r = 0; r < 3; r++) { seed = s0; ch.forEach((c, i) => { const t = r * L + i * 4 * bt; [0, 2, 3, 4, 5, 4, 3, 2].forEach((k, j) => put(b, t + j * bt / 2 + .02 + rnd() * .012, piano(c[k], (j ? 1.6 : 3.8) * bt, (j ? .25 : .36) + (j === 4 ? .05 : 0)), -.25 + k * .09, .30)); [c[1], c[2] - (i % 2 ? 0 : 0), c[3], c[4]].forEach((m, j) => put(b, t - .5, pad(m, 4 * bt + .3, .10, 1.4, 1.7), [-.6, .5, -.3, .6][j], .55)); }); top.forEach(([m, at, d], i) => put(b, r * L + (bar[i] * 4 + at) * bt + .03, piano(m, d * bt + .3, .40), .25, .30)); }
    return level(cut(reverb(b, -9, .86, .30), L, 2 * L), -4); },
  // a bed of strings to talk or pray over
  'pad': () => { const S = 8, L = 4 * S, b = room(2 * L + .1), ch = [[36, 55, 62, 64, 67, 72], [33, 52, 60, 64, 67, 71], [41, 53, 60, 64, 69, 72], [43, 55, 60, 62, 67, 74]]; const s0 = seed; for (let r = 0; r < 3; r++) { seed = s0; ch.forEach((c, i) => c.forEach((m, j) => put(b, Math.max(0, r * L + i * S - 1.6), pad(m, S + 1.0, j ? .15 : .24, 3.0, 3.4), [0, -.7, .6, -.35, .75, .2][j], .6))); } return level(cut(reverb(b, -5, .90, .42), L, 2 * L), -5); },
  'chime': () => { const b = room(4); [[659.26, 0, .8, -.3], [830.61, .11, .7, .1], [987.77, .22, .75, .35], [1318.5, .36, .62, 0]].forEach(([f, t, v, p]) => put(b, t, bell(f, 2.9, v), p, .28)); return fade(level(reverb(b, -10, .82, .25), -4), 0, .8); },
  // the sound of the countdown film: a tap a second, strings that rise under it, a chord at nought
  'countdown.wav': () => { const b = room(13); for (let i = 0; i < 10; i++) { put(b, i, bell(i > 6 ? 587.33 : 440, .55, .55 + i * .02), i % 2 ? .25 : -.25, .16); put(b, i, piano(i > 6 ? 50 : 45, .5, .34), 0, .35); } [38, 50, 57, 62].forEach((m, j) => put(b, 1, pad(m, 8.6, .16, 8, 1.2), [-.5, .5, -.2, .3][j], .7)); [38, 45, 50, 57, 62, 66, 69, 74].forEach((m, j) => put(b, 10 + j * .014, piano(m, 2.6, .60), -.4 + j * .11, .34)); [[587.33, .3], [739.99, -.2], [880, .1], [1174.7, 0]].forEach(([f, p], j) => put(b, 10 + j * .07, bell(f, 2.7, .5), p, .16)); [50, 57, 62, 66].forEach((m) => put(b, 9.7, pad(m, 1.3, .14, .4, 1.8), 0, .7)); return fade(level(reverb(b, -12, .84, .30), -3), 0, .7); },
};
module.exports = { SILENT };

if (require.main === module) { const OUT = path.resolve(arg('out', path.join(ROOT, 'overlays', 'samples'))), only = arg('only', ''); fs.mkdirSync(OUT, { recursive: true });
  Object.keys(MAKE).filter((k) => only ? only.split(',').includes(k) : k !== 'countdown.wav').forEach((k, i) => { seed = 77 + Object.keys(MAKE).indexOf(k); const b = MAKE[k](), f = path.join(OUT, /\./.test(k) ? k : k + '.mp3');
    const r = spawnSync(FF, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', '-', ...(/\.wav$/.test(f) ? ['-c:a', 'pcm_s16le'] : ['-c:a', 'libmp3lame', '-b:a', '128k', '-id3v2_version', '0', '-write_id3v1', '0']), '-fflags', '+bitexact', f], { input: raw(b), maxBuffer: 1 << 28 }); if (r.status) throw new Error(String(r.stderr)); console.log(path.basename(f) + ': ' + (b.l.length / SR).toFixed(1) + ' s, ' + (fs.statSync(f).size / 1024).toFixed(0) + ' KB'); }); if (!only) console.log('the lines of Silent Night begin at', SILENT.cues.join(', ')); }
