/* ============================================================================
   Lower Thirds Engine: one of the app's screens as pictures, from a window nobody sees
   ----------------------------------------------------------------------------
   For recording, streaming, NDI, Syphon and saving slides as pictures (cast.js, ndi.js). A hidden window opens a
   page of ours and draws it at exactly the size asked for, whatever the monitors here are; each
   time it changes, the picture is handed on (BGRA, the see-through already multiplied in).
   Also the two things of the computer cast.js needs: choosing a folder, and showing a file.
   Nothing here looks at the desktop or at other programs, so no permission is asked for.
   ========================================================================== */
"use strict";
const path = require("path");
/* What is drawn before the page is there is an empty window, white on some computers, and one of those pictures
   may still be on its way when the page has come. So the page first shows a mark in its corner; once a picture
   with the mark has come, and then one without it, what comes is the page, and only that is handed on. */
const MARK = { bgr: [0x56, 0x34, 0x12], put: "(()=>{const m=document.createElement('i');m.id='lt-mark';m.style.cssText='position:fixed;left:0;top:0;width:8px;height:8px;background:#123456;z-index:2147483647';document.documentElement.append(m);return 1})()", off: "(()=>{const m=document.getElementById('lt-mark');if(m)m.remove();return 1})()" };
/* A page can stop without dying: it hangs, or its pictures don't come any more. Nothing says so, and on the screen it looks like
   something that just stands still. So where a picture goes out for hours (ndi.js asks for it: watch), one dot nobody can see is drawn
   when nothing has come for a while, and its picture has to come (so it stays until it was drawn, however seldom a window that rests draws). Counted in turns, not by the clock: a computer that slept isn't stuck. */
const DOT = "(()=>{const i=document.createElement('i');i.style.cssText='position:fixed;right:0;bottom:0;width:1px;height:1px;background:rgba(0,0,0,.005);z-index:2147483647';document.documentElement.append(i);const f=requestAnimationFrame,off=()=>i.remove();f(()=>f(()=>f(off)));setTimeout(off,4000);return 1})()", STILL = 3, STUCK = 5;
function guard(wc, turn, stuck) {
  let still = 0, asked = 0; const t = setInterval(() => { if (asked) { if (++asked > STUCK) { clearInterval(t); stuck("The hidden window that draws the picture stood still."); } return; } if (++still < STILL) return; asked = 1; try { wc.executeJavaScript(DOT, true).catch(() => {}); } catch (e) {} }, turn); if (t.unref) t.unref();
  return { came() { still = asked = 0; }, end() { clearInterval(t); } };
}
const marked = (img) => { const b = img.crop({ x: 2, y: 2, width: 1, height: 1 }).toBitmap(); return MARK.bgr.every((v, i) => Math.abs(b[i] - v) < 9); };

function createCapture(o) {
  // o: BrowserWindow, dialog, shell, port, parent() (the app's window, for the folder question)
  const { BrowserWindow, dialog, shell } = o, port = o.port || 7777, open = new Set(), WAIT = o.wait || 20000;
  const ours = (u) => { try { const x = new URL(String(u)); return x.protocol === "http:" && (x.hostname === "127.0.0.1" || x.hostname === "localhost") && +x.port === port; } catch (e) { return false; } };
  // q: {url, w, h, fps, watch: one that stands still for good is noticed}. got(picture) for each new one; gone(why) if the window dies. -> {close()}
  function frames(q, got, gone) {
    if (!ours(q.url)) return Promise.reject(new Error("Only the app's own screens can be recorded."));
    const w = new BrowserWindow({ width: q.w, height: q.h, useContentSize: true, show: false, frame: false, transparent: true, backgroundColor: "#00000000", skipTaskbar: true, title: "Lower Thirds Engine",
      // a scale of 1: a monitor set to 150% must not make the picture another size
      webPreferences: { offscreen: { deviceScaleFactor: 1 }, contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false } });
    // Windows makes a new window no larger than the monitor (less, on one set to 125% or 150%), hidden or not; told once more, it obeys
    try { w.setContentSize(q.w, q.h); } catch (e) {}
    const wc = w.webContents, me = { w }; let over = false, up = 0, ready = null, eye = null; w.ltHidden = true; open.add(me);       // main.js: not a window that keeps the app open
    const stop = () => { if (over) return; over = true; if (eye) eye.end(); open.delete(me); try { if (!w.isDestroyed()) w.destroy(); } catch (e) {} };
    const fell = (why) => { if (over) return; stop(); try { gone && gone(why); } catch (e) {} };
    wc.setAudioMuted(true); wc.setFrameRate(Math.min(60, q.fps)); wc.setWindowOpenHandler(() => ({ action: "deny" })); wc.on("will-navigate", (e, u) => { if (!ours(u)) e.preventDefault(); });
    // up: 0 the page isn't there yet, 1 its mark isn't, 2 the mark is still seen, 3 this is the page
    const js = (s) => { try { wc.executeJavaScript(s, true).catch(() => {}); } catch (e) {} };
    wc.on("paint", (_e, _d, img) => { if (over || !up) return; if (up < 3) { let m = false; try { m = marked(img); } catch (e) {} if (up === 1) { if (m) { up = 2; js(MARK.off); } return; } if (m) return; up = 3; if (ready) ready(); } if (eye) eye.came(); try { const s = img.getSize(); if (s.width !== q.w || s.height !== q.h) img = img.resize({ width: q.w, height: q.h, quality: "good" }); got(img.toBitmap()); } catch (e) {} });
    wc.on("render-process-gone", () => fell("The hidden window that draws the picture stopped. Start again."));
    return new Promise((res, rej) => {
      let done = false; const end = (f, v) => { if (done) return; done = true; clearTimeout(t); f(v); };
      const t = setTimeout(() => { stop(); end(rej, new Error("The picture took too long to come up. Try again.")); }, WAIT);
      w.once("closed", () => { if (!done) { stop(); end(rej, new Error("The picture was closed while it came up. Try again.")); } else fell("The hidden window that draws the picture was closed."); });
      Promise.resolve(w.loadURL(q.url)).then(() => { if (over) return; up = 1; js(MARK.put);
        // a picture that never shows the mark doesn't stop anything: after a while it goes on without
        return new Promise((go) => { ready = go; setTimeout(() => { if (over || up === 3) return; up = 3; js(MARK.off); try { wc.invalidate(); } catch (e) {} go(); }, 4000); }); }).then(() => { if (over) return; if (q.watch) eye = guard(wc, o.turn || 1000, fell); end(res, { close: stop, run: (js) => wc.executeJavaScript(js, true), again: () => { try { wc.invalidate(); } catch (e) {} } }); }, (e) => { stop(); end(rej, new Error("The picture didn't come up: " + (e && e.message || e))); });
    });
  }
  /* The same window, on a Mac, with its picture left on the graphics chip (ndi.js, Syphon). got(surface, done) is given each new one
     and says whether it took it; done() gives it back, and has to come, as there are only a few to go round.
     The newest is held until the next is there: invalidate() draws nothing new here, so what stands still, and the last picture of a
     movement, would never come if it wasn't taken the first time. It is offered again until it is. */
  function shared(q, got, gone) {
    if (!ours(q.url)) return Promise.reject(new Error("Only the app's own screens can go out."));
    const w = new BrowserWindow({ width: q.w, height: q.h, useContentSize: true, show: false, frame: false, transparent: true, backgroundColor: "#00000000", skipTaskbar: true, title: "Lower Thirds Engine",
      webPreferences: { offscreen: { useSharedTexture: true, deviceScaleFactor: 1 }, contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false } });
    try { w.setContentSize(q.w, q.h); } catch (e) {}
    const wc = w.webContents, me = { w }; let over = false, up = false, first = null, tm = 0, now = null, eye = null; w.ltHidden = true; open.add(me);
    const less = (x) => { if (x && !--x.n) try { x.t.release(); } catch (e) {} };      // n: who still needs it
    const stop = () => { if (over) return; over = true; clearTimeout(tm); if (eye) eye.end(); const x = now; now = null; less(x); open.delete(me); try { if (!w.isDestroyed()) w.destroy(); } catch (e) {} }, fell = (why) => { if (over) return; stop(); try { gone && gone(why); } catch (e) {} };
    const NONE = "This Mac\u2019s graphics chip doesn\u2019t hand the picture over. Use NDI for this screen instead.";
    function hand() { const x = now; if (over || !up || !x || x.sent) return; let back = false, took = false; const give = () => { if (!back) { back = true; less(x); } }; x.n++; try { took = got(x.h, give) === true; } catch (e) {} if (took) { x.sent = true; if (first) first(); } else { give(); if (!tm) tm = setTimeout(() => { tm = 0; hand(); }, 6); } }
    wc.setAudioMuted(true); wc.setFrameRate(Math.min(120, q.fps)); wc.setWindowOpenHandler(() => ({ action: "deny" })); wc.on("will-navigate", (e, u) => { if (!ours(u)) e.preventDefault(); });
    wc.on("paint", (e) => { const t = e && e.texture; if (!t) return; const h = t.textureInfo && t.textureInfo.handle && t.textureInfo.handle.ioSurface; if (over || !h) { try { t.release(); } catch (x) {} return; } if (eye) eye.came(); const was = now; now = { t, h, n: 1, sent: false }; less(was); hand(); });
    wc.on("render-process-gone", () => fell("The hidden window that draws the picture stopped. Start again."));
    return new Promise((res, rej) => {
      let done = false; const end = (e) => { if (done) return; done = true; clearTimeout(t); first = null; if (e) { stop(); rej(e); return; } if (q.watch) eye = guard(wc, o.turn || 1000, fell); res({ close: stop, run: (js) => wc.executeJavaScript(js, true) }); }; first = end;
      const t = setTimeout(() => end(new Error(up ? NONE : "The picture took too long to come up. Try again.")), WAIT); w.once("closed", () => { if (!done) end(new Error("The picture was closed while it came up. Try again.")); else fell("The hidden window that draws the picture was closed."); });
      // what is drawn before the page is there isn't handed on. (A speck for a moment: something has to be drawn, or there is no picture of an empty page)
      Promise.resolve(w.loadURL(q.url)).then(() => wc.executeJavaScript("new Promise(r=>{const i=document.createElement('i'),f=requestAnimationFrame;i.style.cssText='position:fixed;left:0;top:0;width:1px;height:1px;background:#fff;opacity:.01';document.body.append(i);f(()=>f(()=>{i.remove();f(()=>f(()=>r(1)));}));})", true)).then(() => { if (over) return; up = true; hand(); }, (e) => end(new Error("The picture didn't come up: " + (e && e.message || e))));
    });
  }
  async function pick(dir) {
    const opt = { title: "Choose a folder", defaultPath: dir, properties: ["openDirectory", "createDirectory"] }, p = o.parent && o.parent();
    const r = await (p ? dialog.showOpenDialog(p, opt) : dialog.showOpenDialog(opt)); return r && !r.canceled && r.filePaths && r.filePaths[0] ? path.resolve(r.filePaths[0]) : "";
  }
  function show(f) { try { shell.showItemInFolder(path.resolve(f)); } catch (e) {} }
  function closeAll() { for (const m of [...open]) { open.delete(m); try { if (!m.w.isDestroyed()) m.w.destroy(); } catch (e) {} } }
  return { frames, shared, pick, show, closeAll, count: () => open.size };
}

const install = (electron, opts) => createCapture(Object.assign({ BrowserWindow: electron.BrowserWindow, dialog: electron.dialog, shell: electron.shell }, opts));

module.exports = { createCapture, install };
