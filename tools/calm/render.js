// Draws the pictures of the calm frames (tools/calm/art.js):
//   frame-<id>.png, frame-<id>--name.png, frame-<id>--[m-]outline|solid|silver|gold.png   3840 x 2160, see-through
//   plate-, song-, picture-<id>.png   camera-<shape>-<id>.png   name-<id>.png   coin-mark-*.png, coin-solid-*.png
//   calm-1.json   where the name and the medallion are on each frame, and where the camera's picture lies in each camera frame
//
//   node_modules/.bin/electron tools/calm/render.js --out=media-out/calm [--coins=media-out/church] [--only=mat,arc-navy] [--kind=frame,plate,song,picture,name,camera,coin] [--ver=m-outline,name] [--part=1/3]
//   node_modules/.bin/electron tools/calm/render.js --look=<dir> [--back=<picture>]     sheets to look at, over a picture
//
// --part: every third frame only, so that three of these can work side by side; each writes its own calm-<part>.json.
// What was written there before stays in it. --info: only that, no pictures.
// --coins: where coin-silver.png, coin-gold.png and the two for light colors are (tools/church/coin.js draws them).
// The words of two designs are set in Baskerville, which every Mac has: draw them on one.
'use strict';
const { app, BrowserWindow } = require('electron'), fs = require('fs'), path = require('path'), os = require('os'), { pathToFileURL } = require('url'), { execFile } = require('child_process');
const ROOT = path.join(__dirname, '..', '..'), arg = (k, d) => { const a = process.argv.find((x) => x === '--' + k || x.startsWith('--' + k + '=')); return a ? (a.includes('=') ? a.slice(a.indexOf('=') + 1) : true) : d; };
const FF = process.env.LT_FFMPEG || path.join(ROOT, 'vendor', 'ffmpeg', 'mac', 'ffmpeg'), A = require('./art.js'), { SHAPES } = A, SIZE = { plate: [1480, 250], song: [1240, 168], picture: [1040, 620] };
const COINS = path.resolve(String(arg('coins', path.join(ROOT, 'media-out', 'church')))), only = String(arg('only', '')).split(',').filter(Boolean), kinds = String(arg('kind', 'frame,plate,song,picture,name,camera,coin')).split(','), vers = String(arg('ver', '')).split(',').filter(Boolean);
// the medallion by itself, flat: [id, what is said of it, ink, the figure on a solid one]
const FLAT = { white: ['white', '#ffffff', '#12161d'], black: ['black', '#12161d', '#ffffff'], champagne: ['champagne', '#e6d3a6', '#12161d'], navy: ['navy', '#0f1b2d', '#ffffff'], burgundy: ['burgundy', '#5b1a26', '#ffffff'] };
if (app.dock) app.dock.hide(); app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'lt-calm-')));
app.whenReady().then(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-calm-p-')), face = (fs.readFileSync(path.join(ROOT, 'lt.html'), 'utf8').match(/@font-face\{font-family:"LTE Archivo"[\s\S]*?\}/) || [''])[0]; if (!face) throw new Error('the app\u2019s font moved');
  for (const m of ['silver', 'gold', 'silver-light', 'gold-light']) fs.copyFileSync(path.join(COINS, 'coin-' + m + '.png'), path.join(tmp, 'coin-' + m + '.png')); fs.copyFileSync(path.join(__dirname, 'mark.png'), path.join(tmp, 'mark.png'));
  fs.writeFileSync(path.join(tmp, 'p.html'), '<!doctype html><meta charset=utf-8><style>' + face + ' html,body{margin:0;background:transparent} svg{display:block} text{white-space:pre}</style><div id=a></div>');
  const w = new BrowserWindow({ show: false, width: 1920, height: 1080, useContentSize: true, transparent: true, frame: false, webPreferences: { nodeIntegration: true, contextIsolation: false, backgroundThrottling: false } });
  await w.loadFile(path.join(tmp, 'p.html')); const g = w.webContents.debugger; g.attach('1.3'); await g.sendCommand('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  const js = (c) => w.webContents.executeJavaScript(c);
  await js(`window.A=require(${JSON.stringify(path.join(__dirname, 'art.js'))}); window.L=A.all(); window.FLAT=${JSON.stringify(FLAT)}; 
    Promise.all(['100','400','600','700'].map(x=>document.fonts.load(x+' 20px "LTE Archivo"'))).then(()=>document.fonts.ready).then(()=>1)`);
  await js(`window.make=(kind,id,x)=>{ const a=L.find(q=>q.id===id), m=A.M; if(kind==='frame') return A.frame(a.f,a.c,x); if(kind==='name') return A.nameplate(a.c,a.f.plate); if(kind==='camera') return A.camera(a.c,a.f.plate,x[0],x[1]);
      if(kind==='coin'){ const [,ink,on]=FLAT[id]; return {svg:A.mark(x,128,128,120.3,{ink,on,ring:7.5}),w:256,h:256}; } return {svg:A.panel(a.c,a.f.plate,m,m,x[0],x[1],A.INSET[kind]),w:x[0]+2*m,h:x[1]+2*m}; };
    window.show=async(kind,id,x)=>{ const o=make(kind,id,x); document.getElementById('a').innerHTML='<svg xmlns="http://www.w3.org/2000/svg" width="'+o.w+'" height="'+o.h+'" viewBox="0 0 '+o.w+' '+o.h+'">'+o.svg+'</svg>'; await Promise.all([...document.querySelectorAll('image')].map(i=>i.decode?i.decode().catch(()=>{}):0)); await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))); return {w:o.w,h:o.h,keep:o.keep,win:o.win}; }; 1`);
  // the two that are drawn with a mask or a coin need theirs in the cache before the first picture
  for (const k of ['outline', 'solid', 'silver', 'gold']) await js(`show('frame','mat-ivory','${k}').then(()=>show('frame','mat-navy','${k}')).then(()=>new Promise(r=>setTimeout(r,150)))`);
  let size = ''; const shoot = async (kind, id, x, scale) => { const o = await js(`show(${JSON.stringify(kind)},${JSON.stringify(id)},${JSON.stringify(x)})`), k = o.w + 'x' + o.h + '@' + scale; if (size !== k) { size = k; await g.sendCommand('Emulation.setDeviceMetricsOverride', { width: o.w, height: o.h, deviceScaleFactor: scale, mobile: false }); await js('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))'); } const r = await g.sendCommand('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: o.w, height: o.h, scale: 1 } }); return { ...o, png: Buffer.from(r.data, 'base64') }; };
  const [part, parts] = String(arg('part', '1/1')).split('/').map(Number), list = A.all().filter((a) => !only.length || only.includes(a.f.id) || only.includes(a.id)).filter((a, i) => i % parts === part - 1);

  if (arg('look', false)) {
    const out = path.resolve(String(arg('look'))), back = arg('back', '') ? pathToFileURL(path.resolve(String(arg('back')))).href : ''; fs.mkdirSync(out, { recursive: true });
    const css = 'body{margin:0;background:#1b1e24!important;color:#e9ebef;font:400 22px "LTE Archivo"} .g{display:grid;grid-template-columns:repeat(4,620px);gap:10px 12px;padding:20px} .c{position:relative;width:620px;height:349px;background:#555 center/cover} .c svg{position:absolute;inset:0;width:100%;height:100%} .n{grid-column:1/-1;padding-top:6px;font-weight:600}';
    for (const f of A.DESIGNS.filter((d) => list.some((a) => a.f === d))) { const mine = list.filter((a) => a.f === f), html = '<div class=g>' + mine.map((a) => `<div class=n>${a.name}</div>` + (vers.length ? vers : ['blank', 'name', 'outline', a.c.light ? 'm-solid' : a === mine[0] ? 'm-silver' : 'm-gold']).map((v) => `<div class=c data-id="${a.id}" data-v="${v}"${back ? ` style="background-image:url(${back})"` : ''}></div>`).join('')).join('') + '</div>';
      await js(`(async()=>{ document.getElementById('a').innerHTML=${JSON.stringify('<style>' + css + '</style>' + html)}; document.querySelectorAll('.c').forEach(c=>{ const o=make('frame',c.dataset.id,c.dataset.v); c.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080">'+o.svg+'</svg>'; }); await new Promise(r=>setTimeout(r,350)); })()`);
      const H = 20 + mine.length * (349 + 10 + 43) + 10; await g.sendCommand('Emulation.setDeviceMetricsOverride', { width: 2556, height: H, deviceScaleFactor: 1, mobile: false }); await js('new Promise(r=>setTimeout(r,200))'); const r = await g.sendCommand('Page.captureScreenshot', { format: 'jpeg', quality: 88 }); fs.writeFileSync(path.join(out, f.id + '.jpg'), Buffer.from(r.data, 'base64')); }
    fs.rmSync(tmp, { recursive: true, force: true }); app.exit(0); return;
  }

  const out = path.resolve(String(arg('out', path.join(ROOT, 'media-out', 'calm')))); fs.mkdirSync(out, { recursive: true }); const file = path.join(out, 'calm-' + part + '.json'), info = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}; let left = 0, n = 0; const errs = [];
  // Chrome packs a PNG quickly, not tightly: ffmpeg does it again, four at a time
  const note = (key, o) => { info[key] = { w: o.w * 2, h: o.h * 2, ...(o.keep && o.keep.length ? { keep: o.keep } : {}), ...(o.win ? { win: o.win.map((v) => Math.round(v * 2)) } : {}) }; };
  const save = async (key, o) => { note(key, o); const raw = path.join(tmp, key + '.png'); fs.writeFileSync(raw, o.png); while (left > 3) await new Promise((r) => setTimeout(r, 15)); left++; n++;
    execFile(FF, ['-y', '-loglevel', 'error', '-i', raw, '-pix_fmt', 'rgba', '-compression_level', '9', '-pred', 'mixed', '-bitexact', path.join(out, key + '.png')], (e, a, b) => { left--; if (e) errs.push(key + ' ' + b); fs.rmSync(raw, { force: true }); }); };
  const t0 = Date.now();
  if (arg('info', false)) { for (const a of list) for (const v of A.VERS) note('frame-' + a.id + (v === 'blank' ? '' : '--' + v), await js(`(()=>{ const o=make('frame','${a.id}','${v}'); return {w:o.w,h:o.h,keep:o.keep}; })()`)); fs.writeFileSync(file, JSON.stringify(info)); fs.rmSync(tmp, { recursive: true, force: true }); console.log(Object.keys(info).length + ' known'); app.exit(0); return; }
  if (kinds.includes('frame')) for (const a of list) for (const v of A.VERS) if (!vers.length || vers.includes(v)) await save('frame-' + a.id + (v === 'blank' ? '' : '--' + v), await shoot('frame', a.id, v, 2));
  for (const k of ['plate', 'song', 'picture']) if (kinds.includes(k)) for (const a of list) await save(k + '-' + a.id, await shoot(k, a.id, SIZE[k], 2));
  if (kinds.includes('name')) for (const a of list) await save('name-' + a.id, await shoot('name', a.id, null, 2));
  if (kinds.includes('camera')) for (const s of Object.keys(SHAPES)) for (const a of list) await save('camera-' + s + '-' + a.id, await shoot('camera', a.id, SHAPES[s], 2));
  if (kinds.includes('coin') && !only.length && part === 1) for (const id of Object.keys(FLAT)) for (const k of ['outline', 'solid']) await save('coin-' + (k === 'solid' ? 'solid-' : 'mark-') + id, await shoot('coin', id, k, 2));
  while (left) await new Promise((r) => setTimeout(r, 20)); fs.writeFileSync(file, JSON.stringify(info)); fs.rmSync(tmp, { recursive: true, force: true });
  console.log(n + ' pictures in ' + Math.round((Date.now() - t0) / 1000) + ' s'); if (errs.length) { console.log(errs.slice(0, 5).join('\n')); app.exit(1); } else app.exit(0);
}).catch((e) => { console.log(e && e.stack || e); app.exit(1); });
module.exports = { FLAT };
