"use strict";
/* WINDOWS OF OTHER PROGRAMS, for Shows: a call in Zoom, Teams or FaceTime, or a phone whose
   screen is mirrored to this computer. This module does only what a web page can't: it lists
   the windows that are open, and keeps a hidden window of our own per window being shown, which
   loads the relay's /grab page and sends what it sees there (createWins in relay.js; which window
   is meant, how it is trimmed and who gets it is all decided there, so it can change without a
   new install).

   Plain Node with Electron passed in, so test/shows_windows_test.js drives it with stand-ins. */

const crypto = require("crypto");

function createWins(o) {
  const { BrowserWindow, desktopCapturer } = o, platform = o.platform || process.platform, port = o.port || 7777;
  const open = new Map();          // id -> the hidden window that looks at it

  // macOS asks the first time, and only lets the app see windows after it was quit and opened again
  function access() {
    if (platform !== "darwin") return "granted";
    try { return String(o.systemPreferences.getMediaAccessStatus("screen")); } catch (e) { return "unknown"; }
  }
  // "window:1234:0": the number is the window's; the rest differs from call to call
  const num = (id) => (/^window:(\d+)/.exec(String(id)) || [])[1] || "";
  function ours() {
    const s = new Set();
    try { BrowserWindow.getAllWindows().forEach((w) => { try { if (!w.isDestroyed()) s.add(num(w.getMediaSourceId())); } catch (e) {} }); } catch (e) {}
    return s;
  }
  // [{id, name, app: tells one program from another (its icon), thumb, icon}]; {ids}: only id and name, which costs next to nothing
  async function list(opt) {
    const thumbs = !!(opt && opt.thumbs), ids = !!(opt && opt.ids);
    const all = await desktopCapturer.getSources({ types: ["window"], thumbnailSize: thumbs ? { width: 480, height: 270 } : { width: 0, height: 0 }, fetchWindowIcons: !ids });
    const own = ours();
    return all.filter((s) => s && s.name && !own.has(num(s.id))).map((s) => {
      let icon = "", thumb = "";
      try { if (!ids && s.appIcon && !s.appIcon.isEmpty()) icon = s.appIcon.toDataURL(); } catch (e) {}
      try { if (thumbs && s.thumbnail && !s.thumbnail.isEmpty()) thumb = "data:image/jpeg;base64," + s.thumbnail.toJPEG(76).toString("base64"); } catch (e) {}
      return { id: String(s.id), name: String(s.name).slice(0, 300), app: icon ? crypto.createHash("sha256").update(icon).digest("hex").slice(0, 16) : "", thumb, icon: thumbs ? icon : "" };
    });
  }
  function start(id, url) {
    const own = "http://localhost:" + port + "/grab?";
    if (String(url).slice(0, own.length) !== own) return false;
    stop(id);
    const w = new BrowserWindow({ show: false, width: 320, height: 180, skipTaskbar: true, title: "Lower Thirds Engine",
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false } });
    w.ltHidden = true;             // main.js: not a window that keeps the app open
    open.set(id, w);
    const over = () => { if (open.get(id) === w) stop(id); };
    w.on("closed", () => { if (open.get(id) === w) open.delete(id); });
    try { w.webContents.setWindowOpenHandler(() => ({ action: "deny" })); } catch (e) {}
    try { w.webContents.on("render-process-gone", over); } catch (e) {}
    Promise.resolve(w.loadURL(url)).catch(over);
    return true;
  }
  function stop(id) { const w = open.get(id); if (!w) return; open.delete(id); try { if (!w.isDestroyed()) w.destroy(); } catch (e) {} }
  function closeAll() { [...open.keys()].forEach(stop); }
  // macOS: the page of System Settings where the app is allowed to see windows
  function settings() { if (platform === "darwin") try { Promise.resolve(o.shell.openExternal("x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture")).catch(() => {}); } catch (e) {} }

  return { platform, access, list, open: start, close: stop, closeAll, settings, count: () => open.size };
}

const install = (electron, opts) => createWins(Object.assign({ BrowserWindow: electron.BrowserWindow, desktopCapturer: electron.desktopCapturer,
  systemPreferences: electron.systemPreferences, shell: electron.shell }, opts));

module.exports = { createWins, install };
