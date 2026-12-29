/* The clock the suites run on (_lab.js). It has to be right on a computer that is busy with other things,
   so nothing here says how long something may take: only what the clock shows against what happened. */
'use strict';
require('./_lab.js');
const { spawn } = require('child_process'), { Worker } = require('worker_threads'), fs = require('fs'), os = require('os'), path = require('path'), net = require('net'), vm = require('vm');
let pass = 0, fail = 0; const ok = (n, c, x) => { if (c) { pass++; console.log('PASS  ' + n); } else { fail++; console.log('**FAIL**  ' + n + '   -> ' + JSON.stringify(x)); } };
const sleep = (ms) => new Promise(r => setTimeout(r, ms)), hang = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lt-lab-')), 'now'), real = () => { fs.writeFileSync(f, 'x'); return fs.statSync(f).mtimeMs; };   // the real time: the disk's
const child = (ms) => new Promise(r => spawn(process.execPath, ['-e', 'setTimeout(()=>{},' + ms + ')'], { env: Object.assign({}, process.env, { LT_LAB: 'off' }) }).on('exit', r));
const thread = (ms) => new Promise(r => new Worker('Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,' + ms + ')', { eval: true }).on('exit', r));
(async () => {
  let t, r, l = [];
  await Promise.all([30, 10, 20, 10].map((ms, i) => sleep(ms).then(() => l.push(i)))); ok('Waits end in their order, those of one length in the order they began', l.join() === '1,3,2,0', l);
  t = Date.now(); await sleep(2000); r = Date.now() - t; ok('A wait lasts as long as it says', r >= 2000 && r < 2100, r);
  { let n = 0; await new Promise(d => { const i = setInterval(() => { if (++n === 5) { clearInterval(i); d(); } }, 50); }); await sleep(300); ok('An interval comes again and again, until it is told to stop', n === 5, n); }
  { let n = 0; const a = setTimeout(() => n++, 20), b = setTimeout(() => n++, 20); clearTimeout(a); clearTimeout(+b); await sleep(100); ok('One that is called off never comes', n === 0, n); }
  t = Date.now(); hang(300); r = Date.now() - t; ok('It stands still while there is work to do', r < 20, r);
  l = []; setTimeout(() => l.push('late'), 100); setTimeout(() => { hang(300); setImmediate(() => l.push('first')); }, 10); await sleep(200); ok('...so what the work brings about comes before what was to come later', l.join() === 'first,late', l);
  { const c = vm.createContext({}), a = vm.runInContext('Date.now()', c); await sleep(1000); r = vm.runInContext('Date.now()', c) - a; ok('A page shows the same time', r >= 1000 && r < 1100, r); }

  // what works in real time
  t = Date.now(); await child(700); r = Date.now() - t; ok('Another program: its time counts', r >= 600, r);
  t = Date.now(); { const w = sleep(60000); await child(700); r = Date.now() - t; ok('...also with a long wait running', r >= 600 && r < 50000, r); void w; }
  t = Date.now(); { const i = setInterval(() => {}, 7); await child(700); r = Date.now() - t; clearInterval(i); ok('...and with short ones', r >= 600, r); }
  t = Date.now(); await thread(700); r = Date.now() - t; ok('A helper thread: the same', r >= 600, r);
  { const a = real(); t = Date.now(); const k = child(900); await sleep(600); r = Date.now() - t; const b = real() - a; ok('A wait beside them lasts as long in real time', r >= 600 && b >= 590, [r, b]); await k; }
  t = Date.now(); await new Promise(d => spawn(path.join(os.tmpdir(), 'no such program')).on('error', d)); await sleep(1000); r = Date.now() - t; ok('One that isn\u2019t there changes nothing', r >= 1000 && r < 1500, r);
  { const dead = await new Promise(d => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => d(p)); }); }), a = real(); t = Date.now();
    await new Promise(d => net.connect({ host: '127.0.0.1', port: dead }).on('error', d)); setTimeout(() => {}, 1); r = Date.now() - t; const b = real() - a; ok('A connection that is being refused (Windows takes two seconds): not faster than real time', r <= b + 50, [r, b]); }
  { const dead = await new Promise(d => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => d(p)); }); }); let how = ''; await new Promise(d => { const s = net.connect({ host: '127.0.0.1', port: dead }), w = setTimeout(() => { how = 'gave up'; s.destroy(); d(); }, 3000); s.on('error', () => { clearTimeout(w); how = 'refused'; d(); }); }); ok('...so three seconds are enough to hear it', how === 'refused', how); }
  console.log('LAB RESULT  pass=' + pass + '  fail=' + fail); process.exit(fail ? 1 : 0);
})();
