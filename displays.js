"use strict";
/* Shows' DISPLAY screens: a projector, a TV, a confidence monitor, an AirPlay receiver the
   Mac extends its desktop to. Each is a frameless window filling one monitor that loads the
   same output page OBS does, for one screen: /output?screen=<id>&via=display. The console
   says which monitor (ltDesktop.displays, through preload.js); this module opens, moves and
   closes the windows, closes one whose monitor is unplugged, and tells the console whenever
   the list of monitors changes.

   Plain Node with Electron passed in (createDisplays({BrowserWindow, screen, ...})), so
   test/shows_test.js drives all of it with stand-ins. */

const { revive } = require("./revive");
const SID = /^[a-z0-9_-]{1,40}$/i;

function createDisplays(o) {
  const BrowserWindow = o.BrowserWindow, screen = o.screen;
  const port = o.port || 7777, platform = o.platform || process.platform;
  const notify = typeof o.notify === "function" ? o.notify : () => {};
  const wins = new Map();          // screen id -> { win, display }

  function all() { try { return screen.getAllDisplays() || []; } catch (e) { return []; } }
  /* Which displays ProPresenter fills now: one of its windows lies exactly over the whole display. Its outputs lie above everything else, so
     when there are such windows only they count; otherwise not the display with the menu bar, where its own window can be as large. */
  function filled(l, prim) {
    let w; try { w = o.fills ? o.fills() : []; } catch (e) { w = []; } if (!Array.isArray(w) || !w.length) return new Set();
    const near = (a, b) => Math.abs(a - b) <= 2, on = []; for (const d of l) { const b = d.bounds || {}; for (const v of w) if (near(v[0], b.x) && near(v[1], b.y) && near(v[2], b.width) && near(v[3], b.height)) on.push([d.id, v[4] > 0]); }
    const top = on.some((x) => x[1]); return new Set(on.filter((x) => (top ? x[1] : l.length > 1 && !(prim && prim.id === x[0]))).map((x) => x[0]));
  }
  function find(id) { return all().find((d) => String(d.id) === String(id)) || null; }
  function list() {
    let prim = null; try { prim = screen.getPrimaryDisplay(); } catch (e) {}
    const l = all(), pp = filled(l, prim);
    return l.map((d, i) => {
      const b = d.bounds || { x: 0, y: 0, width: 0, height: 0 };
      return { id: String(d.id), label: String(d.label || ("Display " + (i + 1))), primary: !!(prim && prim.id === d.id),
               internal: !!d.internal, width: b.width, height: b.height, x: b.x, y: b.y, scale: d.scaleFactor || 1, hz: Math.round(+d.displayFrequency || 0), pp: pp.has(d.id) };
    });
  }
  function open() { return [...wins].map(([screenId, w]) => ({ screen: screenId, display: w.display })); }
  function status() { return { displays: list(), open: open() }; }
  function changed() { try { notify(list(), open()); } catch (e) {} }
  function urlFor(id) { return "http://localhost:" + port + "/output?screen=" + encodeURIComponent(id) + "&via=display"; }

  // Fill the monitor. On a Mac the old-style full screen covers the menu bar without moving
  // the window to a Space of its own (which would hide it from a presenter's screen).
  function cover(win, d) {
    try { win.setBounds(d.bounds); } catch (e) {}
    if (platform === "darwin") { try { win.setSimpleFullScreen(true); } catch (e) {} }
    else { try { win.setFullScreen(true); } catch (e) {} }
  }

  function openScreen(req) {
    req = req || {};
    const id = String(req.screen || "");
    if (!SID.test(id)) return { ok: false, msg: "That screen has no usable name." };
    const d = find(req.display);
    if (!d) return { ok: false, msg: req.display ? "That display isn't connected." : "Choose a display first." };
    const had = wins.get(id);
    if (had && had.display === String(d.id) && had.win && !had.win.isDestroyed()) {
      cover(had.win, d); try { had.win.show(); } catch (e) {}
      return { ok: true, screen: id, display: String(d.id) };
    }
    closeScreen(id, true);
    const win = new BrowserWindow({
      x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height,
      frame: false, show: false, backgroundColor: "#000000", autoHideMenuBar: true,
      title: "Lower Thirds Engine - " + id, fullscreenable: true, skipTaskbar: true,
      webPreferences: { contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
    });
    const entry = { win, display: String(d.id) };
    wins.set(id, entry);
    try { win.setMenuBarVisibility(false); } catch (e) {}
    win.once("ready-to-show", () => { if (win.isDestroyed()) return; cover(win, d); win.show(); });
    win.on("closed", () => { if (wins.get(id) === entry) { wins.delete(id); changed(); } });
    // nothing this page opens leaves it (it has no links); never a new window from it
    try { win.webContents.setWindowOpenHandler(() => ({ action: "deny" })); } catch (e) {}
    try { revive(win, { name: "screen " + id, url: urlFor(id), log: o.log }); } catch (e) {}      // a projector must not stay dark
    Promise.resolve(win.loadURL(urlFor(id))).catch(() => {});
    changed();
    return { ok: true, screen: id, display: String(d.id) };
  }

  function closeScreen(id, quiet) {
    const w = wins.get(String(id || ""));
    if (!w) return { ok: true };
    wins.delete(String(id));
    try { if (!w.win.isDestroyed()) w.win.destroy(); } catch (e) {}
    if (!quiet) changed();
    return { ok: true };
  }
  // with the console: closing it must never leave a full-screen window behind
  function closeAll() { const n = wins.size; for (const id of [...wins.keys()]) closeScreen(id, true); if (n) changed(); }

  // a monitor unplugged takes its window with it; one that moved or changed size is followed
  function onRemoved() {
    for (const [id, w] of [...wins]) if (!find(w.display)) closeScreen(id, true);
    changed();
  }
  function onMetrics() {
    for (const [, w] of wins) { const d = find(w.display); if (d && !w.win.isDestroyed()) cover(w.win, d); }
    changed();
  }
  try {
    screen.on("display-added", changed);
    screen.on("display-removed", onRemoved);
    screen.on("display-metrics-changed", onMetrics);
  } catch (e) {}

  return { list, status, open: openScreen, close: (id) => closeScreen(id), closeAll, urlFor, count: () => wins.size };
}

/* Wire it to the app: IPC for the console, and a camera / capture-card permission that only
   this app's own pages get. Everything else keeps Electron's default answer. */
function install(electron, opts) {
  const { ipcMain, session } = electron;
  const d = createDisplays(Object.assign({ BrowserWindow: electron.BrowserWindow, screen: electron.screen }, opts));
  ipcMain.handle("displays:list", () => d.list());
  ipcMain.handle("displays:status", () => d.status());
  ipcMain.handle("displays:open", (_e, req) => { try { return d.open(req); } catch (e) { return { ok: false, msg: String((e && e.message) || e) }; } });
  ipcMain.handle("displays:close", (_e, id) => d.close(id));
  const local = (u) => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\//i.test(String(u || ""));
  try {
    const ses = session.defaultSession;
    ses.setPermissionRequestHandler((wc, perm, cb, details) => {
      if (perm === "media") return cb(local((details && details.requestingUrl) || (wc && wc.getURL && wc.getURL())));
      cb(true);
    });
    ses.setPermissionCheckHandler((wc, perm, origin) => (perm === "media" ? local(origin + "/") || local(origin) : true));
  } catch (e) {}
  return d;
}

module.exports = { createDisplays, install };
