/* ============================================================================
   Lower Thirds Engine: one of the app's screens as pictures, from a window nobody sees
   ----------------------------------------------------------------------------
   For recording, streaming, NDI and saving slides as pictures (cast.js). A hidden window opens a
   page of ours and draws it at exactly the size asked for, whatever the monitors here are; each
   time it changes, the picture is handed on (BGRA, the see-through already multiplied in).
   Also the two things of the computer cast.js needs: choosing a folder, and showing a file.
   Nothing here looks at the desktop or at other programs, so no permission is asked for.
   ========================================================================== */
"use strict";
const path = require("path");

function createCapture(o) {
  // o: BrowserWindow, dialog, shell, port, parent() (the app's window, for the folder question)
  const { BrowserWindow, dialog, shell } = o, port = o.port || 7777, open = new Set(), WAIT = o.wait || 20000;
  const ours = (u) => { try { const x = new URL(String(u)); return x.protocol === "http:" && (x.hostname === "127.0.0.1" || x.hostname === "localhost") && +x.port === port; } catch (e) { return false; } };
  // q: {url, w, h, fps}. got(picture) for each new one; gone(why) if the window dies. -> {close()}
  function frames(q, got, gone) {
    if (!ours(q.url)) return Promise.reject(new Error("Only the app's own screens can be recorded."));
    const w = new BrowserWindow({ width: q.w, height: q.h, useContentSize: true, show: false, frame: false, transparent: true, backgroundColor: "#00000000", skipTaskbar: true, title: "Lower Thirds Engine",
      // a scale of 1: a monitor set to 150% must not make the picture another size
      webPreferences: { offscreen: { deviceScaleFactor: 1 }, contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false } });
    // Windows makes a new window no larger than the monitor (less, on one set to 125% or 150%), hidden or not; told once more, it obeys
    try { w.setContentSize(q.w, q.h); } catch (e) {}
    const wc = w.webContents, me = { w }; let over = false, up = false; w.ltHidden = true; open.add(me);       // main.js: not a window that keeps the app open
    const stop = () => { if (over) return; over = true; open.delete(me); try { if (!w.isDestroyed()) w.destroy(); } catch (e) {} };
    const fell = (why) => { if (over) return; stop(); try { gone && gone(why); } catch (e) {} };
    wc.setAudioMuted(true); wc.setFrameRate(Math.min(60, q.fps)); wc.setWindowOpenHandler(() => ({ action: "deny" })); wc.on("will-navigate", (e, u) => { if (!ours(u)) e.preventDefault(); });
    // what is drawn before the page is there is an empty window, white on some computers: it is never handed on
    wc.on("paint", (_e, _d, img) => { if (over || !up) return; try { const s = img.getSize(); if (s.width !== q.w || s.height !== q.h) img = img.resize({ width: q.w, height: q.h, quality: "good" }); got(img.toBitmap()); } catch (e) {} });
    wc.on("render-process-gone", () => fell("The hidden window that draws the picture stopped. Start again."));
    return new Promise((res, rej) => {
      let done = false; const end = (f, v) => { if (done) return; done = true; clearTimeout(t); f(v); };
      const t = setTimeout(() => { stop(); end(rej, new Error("The picture took too long to come up. Try again.")); }, WAIT);
      w.once("closed", () => { if (!done) { stop(); end(rej, new Error("The picture was closed while it came up. Try again.")); } else fell("The hidden window that draws the picture was closed."); });
      Promise.resolve(w.loadURL(q.url)).then(() => { if (over) return; up = true; try { wc.invalidate(); } catch (e) {} end(res, { close: stop, run: (js) => wc.executeJavaScript(js, true), again: () => { try { wc.invalidate(); } catch (e) {} } }); }, (e) => { stop(); end(rej, new Error("The picture didn't come up: " + (e && e.message || e))); });
    });
  }
  async function pick(dir) {
    const opt = { title: "Choose a folder", defaultPath: dir, properties: ["openDirectory", "createDirectory"] }, p = o.parent && o.parent();
    const r = await (p ? dialog.showOpenDialog(p, opt) : dialog.showOpenDialog(opt)); return r && !r.canceled && r.filePaths && r.filePaths[0] ? path.resolve(r.filePaths[0]) : "";
  }
  function show(f) { try { shell.showItemInFolder(path.resolve(f)); } catch (e) {} }
  function closeAll() { for (const m of [...open]) { open.delete(m); try { if (!m.w.isDestroyed()) m.w.destroy(); } catch (e) {} } }
  return { frames, pick, show, closeAll, count: () => open.size };
}

const install = (electron, opts) => createCapture(Object.assign({ BrowserWindow: electron.BrowserWindow, dialog: electron.dialog, shell: electron.shell }, opts));

module.exports = { createCapture, install };
