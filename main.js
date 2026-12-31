/* ============================================================================
   Lower Thirds Engine — Electron main process
   ----------------------------------------------------------------------------
   - Hosts the relay (relay.js) IN-PROCESS, so the OBS Browser Source URL
     (http://localhost:7777/output) is live whenever the app is running.
   - Loads the operator console in the app window.
   - Checks GitHub Releases for updates and tells the renderer (preload injects
     the "Update available" banner). Most releases arrive HOT (hotupdate.js): a
     small download of the app's own files, used from the next start, with no
     installer. A release that changes this shell goes the long way: the
     Windows installer (electron-updater, silent) or the Mac's in-place swap
     (macupdate.js).
   ========================================================================== */

const { app, BrowserWindow, Menu, dialog, shell, ipcMain, globalShortcut, systemPreferences, powerSaveBlocker } = require("electron");
const path = require("path");
const fs = require("fs");
// The relay is required in boot(): it is loaded from the hot-update folder when a newer
// version of the app's own files is there (see hotupdate.js), else from the app itself.
let relay = null;
let hot = null;
try { hot = require("./hotupdate"); } catch (e) { hot = null; }
// DeckLink fill+key output. Self-contained and fail-soft: if the optional native
// bridge isn't present it reports an actionable status instead of throwing, so a
// stream PC without a card (or without the SDK) is completely unaffected.
let sdi = null;
try { sdi = require("./sdi"); } catch (e) { sdi = null; }
// Shows' display screens: a frameless full-screen window per screen on a chosen monitor
let displays = null, displaysApi = null;
try { displays = require("./displays"); } catch (e) { displays = null; }
// Windows of other programs as a live input: a call, a mirrored phone (see wins.js)
let wins = null, winsApi = null;
try { wins = require("./wins"); } catch (e) { wins = null; }
// One of the app's screens in a window nobody sees, for recording and streaming (capture.js, used by cast.js)
let capture = null, captureApi = null;
try { capture = require("./capture"); } catch (e) { capture = null; }
// The right-click menu of text boxes, with spelling suggestions
let textMenu = null;
try { textMenu = require("./textmenu"); } catch (e) { textMenu = null; }
// The menus: the console says what is in them, menus.js checks it and builds them
let menus = null;
try { menus = require("./menus"); } catch (e) { menus = null; }

// electron-updater / electron-log are optional at dev-time; guard so `npm start`
// works even before a publish target is configured.
// macOS doesn't use electron-updater: it can only install an update signed with an Apple
// Developer ID, and the Mac build is ad-hoc signed. macupdate.js does the Mac update
// instead (download the new .dmg, then open it for the operator). See macCheck() below.
const IS_MAC = process.platform === "darwin";
let autoUpdater = null, log = null, macUpdate = null;
if (IS_MAC) { try { macUpdate = require("./macupdate"); } catch (e) {} }
else { try { autoUpdater = require("electron-updater").autoUpdater; } catch (e) {} }
try { log = require("electron-log"); } catch (e) {}

// The relay runs inside this process. Electron's default for an uncaught error is a modal
// "A JavaScript error occurred in the main process" box over the operator console, in the
// middle of a service. Log it instead and keep serving OBS (the relay's own handler already
// answers the request that failed).
process.on("uncaughtException", (err) => {
  const msg = "[main] uncaught: " + ((err && err.stack) || err);
  try { if (log) log.error(msg); else console.error(msg); } catch (e) {}
});

/* THE CONSOLE NEVER SLEEPS. Its page runs the timers, slides that go on by themselves, the calendar, lighting cues, the
   sound of a recording and Cloud sync, and is often out of sight: behind OBS, minimized, on another desktop. Chrome slows
   such a page down to a step a minute, and macOS puts the whole app to sleep ("App Nap"). So all of that is off, here and
   in the window's own settings (createWindow), and in package.json (LSAppNapIsDisabled). */
for (const s of ["disable-background-timer-throttling", "disable-renderer-backgrounding", "disable-backgrounding-occluded-windows"]) app.commandLine.appendSwitch(s);
if (process.platform === "darwin" && app.isPackaged) { try { systemPreferences.setUserDefault("NSAppSleepDisabled", "boolean", true); } catch (e) {} }

const PORT = 7777;
let win = null;
let relayServer = null;
let updateState = { status: "idle" };   // idle|checking|current|available|downloading|ready|error
let manualCheck = false;                 // true only for an explicit "Check for Updates" — gates whether a failed check shows a banner
let installAsked = false;                // "Restart now" was clicked on a whole-app update (Windows)
let updateTimer = null;                  // periodic background update check (every 5 min while running)
let relayReady = false;                  // the relay is listening and the first window is open

/* ----- hot updates (see hotupdate.js) -----
   HOT: the version of the app's own files this run uses, when it isn't the shipped one:
   { dir, version, trial }. trial = the first start on it, until the console comes up. */
let HOT = null;
let SHELL_ID = "";
let hotBusy = false;
function hotDir() { return path.join(app.getPath("userData"), "hot"); }
// The version the operator is running: the hot files' when they are in use.
function appVersion() { return (HOT && HOT.version) || app.getVersion(); }
function logInfo(m) { try { if (log) log.info(m); else console.log(m); } catch (e) {} }

/* ----- single instance: don't double-bind the relay port ----- */
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  // the console is always dark: the window's own frame, its menus (on Windows a bar inside the window) and the app's questions with it
  try { require("electron").nativeTheme.themeSource = "dark"; } catch (e) {}
  app.whenReady().then(boot);
}

// The ffmpeg the installer carries (package.json build.*.extraResources, fetched at build
// time by tools/fetch-ffmpeg.js); the Media bin uses it for "Download for ProPresenter".
// From a source checkout, mediabin.js finds vendor/ffmpeg/ itself.
function bundledFfmpeg() {
  if (!app.isPackaged) return undefined;
  const f = path.join(process.resourcesPath, "ffmpeg", process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg");
  try { return fs.statSync(f).isFile() ? f : undefined; } catch (e) { return undefined; }
}
// The part that joins the app to NDI's own software (native/ndi.c, built by tools/build-ndi.js; ndi.js uses it).
// NDI_PART is that file's fingerprint: a new one must come as a whole-app update, as a restart doesn't bring it (test/ndi_test.js).
const NDI_PART = "7c0e437fc75d";
function ndiPart() {
  const w = process.platform === "win32" ? "win" : "mac", f = app.isPackaged ? path.join(process.resourcesPath, "ndi", "ndi.node") : path.join(__dirname, "vendor", "ndi", w, "ndi.node");
  try { return NDI_PART && fs.statSync(f).isFile() ? f : undefined; } catch (e) { return undefined; }
}
// The same for Syphon, on a Mac (native/syphon.m): it lies beside NDI's (test/syphon_test.js).
const SYPHON_PART = "879a8db6c230";
function syphonPart() {
  if (process.platform !== "darwin" || !SYPHON_PART) return undefined; const f = path.join(app.isPackaged ? path.join(process.resourcesPath, "ndi") : path.join(__dirname, "vendor", "ndi", "mac"), "syphon.node");
  try { return fs.statSync(f).isFile() ? f : undefined; } catch (e) { return undefined; }
}

function boot() {
  if (log) { try { log.transports.file.level = "info"; if (autoUpdater) autoUpdater.logger = log; } catch (e) {} }

  // 0) which files to run: the newest hot version that works on this shell, else our own
  if (hot && app.isPackaged) {
    try { SHELL_ID = hot.shellId({ root: __dirname, electron: process.versions.electron }); } catch (e) { SHELL_ID = ""; }
    // A version whose relay won't even load is marked bad, and the pick runs again: the
    // version that last worked, else the app's own files.
    for (let tries = 0; SHELL_ID && tries < 3 && !relay; tries++) {
      try { HOT = hot.pickAtBoot({ dir: hotDir(), shell: SHELL_ID, bundledVersion: app.getVersion() }); } catch (e) { HOT = null; }
      if (!HOT) break;
      try { relay = require(path.join(HOT.dir, "relay.js")); logInfo("[hot] running " + HOT.version + (HOT.trial ? " (first start)" : "")); }
      catch (e) {
        logInfo("[hot] " + HOT.version + " won't load: " + ((e && e.message) || e));
        try { hot.rollback(hotDir(), HOT.version); } catch (x) {}
        HOT = null; relay = null;
      }
    }
  }
  if (!relay) relay = require("./relay");
  const htmlFile = HOT ? path.join(HOT.dir, "lt.html") : path.join(__dirname, "lt.html");

  // 1) start the relay in-process (quiet — no console banner inside the app)
  try { winsApi = wins ? wins.install(require("electron"), { port: PORT }) : null; } catch (e) { winsApi = null; }
  try { captureApi = capture ? capture.install(require("electron"), { port: PORT, parent: () => (win && !win.isDestroyed() ? win : null) }) : null; } catch (e) { captureApi = null; }
  try {
    relayServer = relay.start({ port: PORT, htmlFile, quiet: true, view: captureApi,
                               // the Media bin's files live with the app's other user data
                               mediaDir: path.join(app.getPath("userData"), "media-bin"),
                               ffmpeg: bundledFfmpeg(), desk: winsApi, ndiPart: ndiPart(), syphonPart: syphonPart() });
  } catch (e) {
    // A hot version whose relay throws on start: back to the last version that worked.
    if (HOT) { failTrial("its local server didn't start: " + ((e && e.message) || e)); return; }
    dialog.showErrorBox("Startup error", String(e && e.message || e));
    app.quit(); return;
  }

  let booted = false;
  // Only open the window once the relay is actually listening, so the console
  // (and the OBS /output URL) never load against a port that failed to bind.
  relayServer.on("listening", () => {
    if (booted) return; booted = true;
    if (displays && !displaysApi) {
      try {
        // which display ProPresenter fills: the Mac says so (native/syphon.m)
        const part = syphonPart(), fills = () => { const n = part && require(part); return n && n.covers ? n.covers("ProPresenter") : []; };
        displaysApi = displays.install(require("electron"), { port: PORT, fills, log: (t) => { try { if (log) log.warn(t); } catch (e) {} },
          notify: (list) => { if (win && !win.isDestroyed()) win.webContents.send("displays:changed", list); } });
      } catch (e) { displaysApi = null; }
    }
    createWindow();
    keepAwake(); setInterval(keepAwake, 5000);
    watchTrial();
    relayReady = true;
    buildMenu();
    setupUpdater();
    // live SDI status -> console (frame counter, key level, faults)
    if (sdi) sdi.onStatus((s) => { if (win && !win.isDestroyed()) win.webContents.send("sdi:status", s); });
    // check for updates shortly after launch, then every 5 minutes while running
    // (packaged builds only). Both are background checks, so a failed check stays quiet.
    if (app.isPackaged && (autoUpdater || macUpdate)) {
      setTimeout(() => { manualCheck = false; safeCheckForUpdates(); }, 3500);
      updateTimer = setInterval(() => { manualCheck = false; safeCheckForUpdates(); }, 5 * 60 * 1000);
    }
  });

  relayServer.on("error", (err) => {
    // A runtime error after a good start shouldn't kill the app mid-service.
    if (booted) { if (log) { try { log.error("relay runtime error:", err); } catch (e) {} } return; }
    const inUse = err && err.code === "EADDRINUSE";
    dialog.showErrorBox(
      inUse ? ("Port " + PORT + " is in use") : "Local server error",
      (inUse
        ? ("Lower Thirds Engine couldn't start its local server on port " + PORT + ".\n\n" +
           "Something else is using that port (another copy of this app, or a leftover\n" +
           "'node relay.js' window). Close it and reopen the app.\n\n")
        : "The local server failed to start, so the app can't run reliably.\n\n") +
      String(err && err.message || err));
    try { if (relayServer) relayServer.close(); } catch (e) {}
    relayServer = null;
    app.quit();   // fail closed rather than leave a dead/foreign window open
  });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1480, height: 900, minWidth: 1100, minHeight: 720,
    backgroundColor: "#0b0f17",
    title: "Lower Thirds Engine",
    icon: path.join(__dirname, "build", process.platform === "win32" ? "icon.ico" : "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,      // see THE CONSOLE NEVER SLEEPS
    },
  });
  try { require("./revive").revive(win, { name: "console", url: "http://localhost:" + PORT + "/", log: (t) => { try { if (log) log.warn(t); else console.error(t); } catch (e) {} } }); } catch (e) {}
  Promise.resolve(win.loadURL("http://localhost:" + PORT + "/")).catch(() => {});
  win.webContents.on("did-finish-load", () => pushUpdateState());
  // open target=_blank / external links in the user's real browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) { Promise.resolve(shell.openExternal(url)).catch(() => {}); return { action: "deny" }; }
    return { action: "allow" };
  });
  try { if (textMenu) textMenu.install(require("electron"), win); } catch (e) {}
  // it is recording or live: closing asks first (the sound comes from this window, so without it there is none)
  win.on("close", (e) => { if (!casting()) return; e.preventDefault(); if (mayEnd()) endCast(() => { if (win && !win.isDestroyed()) win.close(); }); });
  win.on("closed", () => { win = null; if (displaysApi) { try { displaysApi.closeAll(); } catch (e) {} } });
}

/* Nobody touches the computer during a sermon. While a screen of the room is open its monitor stays on, and while anything
   else shows what the app sends (OBS, a TV, SDI, NDI, a recording) the computer doesn't fall asleep. Otherwise it may. */
const awake = { id: null, kind: "" };
function keepAwake() {
  let k = ""; try { if (displaysApi && displaysApi.count() > 0) k = "prevent-display-sleep"; else if (casting() || (relayServer && relayServer.inUse && relayServer.inUse())) k = "prevent-app-suspension"; } catch (e) {}
  if (k === awake.kind) return; const was = awake.id; awake.kind = k; awake.id = null;
  try { if (k) awake.id = powerSaveBlocker.start(k); } catch (e) { awake.kind = ""; }
  try { if (was !== null) powerSaveBlocker.stop(was); } catch (e) {}
}

/* ----- recording and live (cast.js, in the relay) -----
   Nothing ends one without a question, and a recording is always finished properly first. */
let castOver = false;      // it was asked to end and didn't in time: then the app closes all the same
function casting() { try { return !castOver && !!(relayServer && relayServer.cast && relayServer.cast.busy()); } catch (e) { return false; } }
function mayEnd() {
  try { return dialog.showMessageBoxSync(win && !win.isDestroyed() ? win : undefined, { type: "question", message: "It is still recording or live.", detail: "Closing the app ends it. What was recorded until now is kept.", buttons: ["Keep it open", "End it and close"], defaultId: 0, cancelId: 0, noLink: true }) === 1; } catch (e) { return true; }
}
let castEnding = false;
function endCast(then) {
  if (castEnding) return; castEnding = true;
  const c = relayServer.cast, all = Promise.all([c.control({ do: "live", on: false }), c.control({ do: "rec", on: false })]);
  Promise.race([all, new Promise((r) => setTimeout(r, 12000))]).catch(() => {}).then(() => { castEnding = false; if (casting()) castOver = true; then(); });
}
// what the console plays, and its sound input, for the recording
ipcMain.on("cast:sound", (_e, b) => { try { if (relayServer && relayServer.cast) relayServer.cast.pcm(b); } catch (e) {} });

/* The first start on a new hot version is a trial: it becomes "the version that works"
   only once the console has really come up (its Clear All and header exist). If that
   doesn't happen within 45 s, or the relay won't start, the app goes back to the
   version that last worked and restarts on it, and never fetches the bad one again. */
function watchTrial() {
  if (!HOT || !HOT.trial || !hot) return;
  // Only time with a window open counts: on a Mac the window can be closed while the
  // app keeps running in the Dock, and that is no reason to call the version broken.
  let waited = 0, last = Date.now(), done = false;
  const probe = () => {
    if (done) return;
    const now = Date.now();
    const open = !!(win && !win.isDestroyed());
    if (open) waited += now - last;
    last = now;
    if (waited > 45000) { done = true; clearInterval(t); failTrial("the console didn't start"); return; }
    if (!open) return;
    win.webContents.executeJavaScript('typeof window.ltClearAll==="function"&&!!document.querySelector(".apphead")', true)
      .then((ok) => {
        if (!ok || done) return;
        done = true; clearInterval(t);
        try { hot.confirm(hotDir()); } catch (e) {}
        HOT.trial = false;
        logInfo("[hot] " + HOT.version + " confirmed");
      }).catch(() => {});
  };
  const t = setInterval(probe, 1500);
  // ...and straight away once the page has loaded, so even a quick quit counts as a start
  if (win && !win.isDestroyed()) win.webContents.on("did-finish-load", () => setTimeout(probe, 250));
}
function failTrial(why) {
  logInfo("[hot] " + (HOT && HOT.version) + " failed: " + why + "; going back");
  try { hot.rollback(hotDir(), HOT && HOT.version); } catch (e) {}
  app.relaunch();
  app.exit(0);
}

// asked: the operator asked for it just now, so a banner they closed comes back.
function pushUpdateState(asked) {
  if (win && !win.isDestroyed()) {
    win.webContents.send("updater:status", Object.assign({ version: appVersion() }, asked ? { asked: true } : null, updateState));
  }
}
// The one place the update state changes. While an update is ready its banner and button
// stay up: a later look says nothing, and only a NEWER ready one takes its place. force:
// the ready one turned out not to work, so say that instead.
function updateReady() { return !!(updateState && updateState.status === "ready"); }
function setUpdate(s) {
  if (updateReady() && s.status !== "ready" && !s.force) return;
  updateState = s; pushUpdateState();
}

// checkForUpdates() REJECTS asynchronously (no network, DNS blocked, 404 on
// latest.yml). A synchronous try/catch cannot see that, so a failed background check
// surfaced as an unhandled rejection in the main process. Route every call here.
function safeCheckForUpdates() {
  checkHotFirst().catch(() => {});
}
function stopUpdateTimer() { if (updateTimer) { clearInterval(updateTimer); updateTimer = null; } }
// Hot first: a release that runs on this shell is fetched and applied without an
// installer. Only a release that changes the shell goes to the installer path.
async function checkHotFirst() {
  const manual = manualCheck;
  // A whole-app update on disk: nothing left to find. A hot one keeps looking, because the
  // app can stay open for days: it used to stop there, so a restart brought up an old
  // version and, seconds later, a second banner for the newest one.
  if (updateReady() && !updateState.hot) return;
  if (!hot || !app.isPackaged || !SHELL_ID) { fullCheck(); return; }
  if (hotBusy) return;
  hotBusy = true;
  setUpdate({ status: "checking" });
  let r = null, err = null;
  try {
    r = await hot.check({ dir: hotDir(), shell: SHELL_ID, current: updateReady() ? updateState.newVersion : appVersion(),
      onProgress: (percent) => setUpdate({ status: "downloading", percent }) });
  } catch (e) { err = e; }
  finally { hotBusy = false; }
  if (r && r.kind === "ready") { setUpdate({ status: "ready", newVersion: r.version, hot: true }); return; }
  if (r && r.kind === "current") { setUpdate({ status: "current", announce: manual }); return; }
  if (r && r.kind === "bad") {
    setUpdate({ status: "error", quiet: !manual,
      message: "Version " + r.version + " didn't start on this computer, so the app stays on " + appVersion() + "." });
    return;
  }
  // Running hot files, and the release has none (or the check failed): the installer
  // path compares against the SHIPPED version and would reinstall what we already run.
  if (HOT && (!r || r.kind === "none")) {
    setUpdate(err ? { status: "error", message: String((err && err.message) || err), quiet: !manual }
                  : { status: "current", announce: manual });
    return;
  }
  // "full" (the release changes the shell), "none" (an older-style release), or a failed
  // check on the shipped files: the installer path decides, and reports its own errors.
  fullCheck();
}
function fullCheck() {
  if (IS_MAC && macUpdate) { macCheck(); return; }
  if (!autoUpdater) { setUpdate({ status: "error", message: "Updater not available in dev mode." }); return; }
  try {
    const p = autoUpdater.checkForUpdates();
    if (p && typeof p.catch === "function") {
      // The CHECK promise is covered below, but autoDownload is on, so a successful check
      // hands back a SECOND promise for the 102 MB background download — and that one was
      // unhandled. A dropped church network or a full disk mid-download then surfaces as
      // Electron's modal "A JavaScript error occurred in the main process" over the
      // operator console. Swallowing is correct here: the "error" event listener already
      // turns the same failure into { status: "error" } for the banner.
      p.then((r) => {
        const dp = r && r.downloadPromise;
        if (dp && typeof dp.catch === "function") dp.catch(() => {});
      }).catch(() => {});
      p.catch((e) => setUpdate({ status: "error", message: String((e && e.message) || e), quiet: !manualCheck }));
    }
  } catch (e) {
    setUpdate({ status: "error", message: String((e && e.message) || e), quiet: !manualCheck });
  }
}

function setupUpdater() {
  if (!autoUpdater) return;
  autoUpdater.autoDownload = true;            // download in the background once found
  // Updates are already tiny — electron-builder ships a blockmap, so a release downloads
  // only the CHANGED blocks (measured: 839 KB of a 99.5 MB installer, ~1%). The friction
  // was never the download, it was applying it: this used to be false, so the ONLY way to
  // install was the "Restart & Install" button, and that button ran the NSIS installer with
  // its window visible — which reads like a full reinstall every time.
  // Now it applies itself silently when the app is closed, so a normal quit is the whole
  // update. The button still exists for applying it immediately.
  // NOTE for when this starts driving live services: this means closing the app on Saturday
  // means Sunday boots a build that has not been used yet. Say the word and this becomes a
  // "hold updates" toggle instead of a hard-coded choice.
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on("checking-for-update", () => setUpdate({ status: "checking" }));
  autoUpdater.on("update-available", (info) => setUpdate({ status: "available", newVersion: info && info.version }));
  autoUpdater.on("update-not-available", () => {
    // Tell the operator when THEY asked; stay silent for the background checks so
    // nothing flashes mid-service.
    setUpdate({ status: "current", announce: manualCheck });
  });
  autoUpdater.on("download-progress", (p) => setUpdate({ status: "downloading", percent: Math.round(p.percent || 0) }));
  autoUpdater.on("update-downloaded", (info) => {
    // Stop the 5-minute poll: the installer is on disk and there is nothing left to find.
    // Left running, a later check re-emitted "update-available" for the SAME version, which
    // knocked the banner from "Update ready" (with its Restart & Install button) back to a
    // false "downloading..." with no button — every 5 minutes, for the rest of the service.
    stopUpdateTimer();
    setUpdate({ status: "ready", newVersion: info && info.version });
  });
  autoUpdater.on("error", (err) => setUpdate({ status: "error", message: String(err && err.message || err), quiet: !manualCheck && !installAsked, force: installAsked }));
}

/* ----- IPC from the renderer (preload) ----- */
ipcMain.on("updater:check", () => {
  manualCheck = true;   // explicit user check (menu / banner) — surface the result, including failures
  if (!autoUpdater && !macUpdate) { setUpdate({ status: "error", message: "Updater not available in dev mode." }); return; }
  // One that is ready or on its way: show it again, also after its banner was closed.
  if (/^(ready|available|downloading)$/.test(updateState.status)) pushUpdateState(true);
  safeCheckForUpdates();
});
// quitAndInstall() defaults to isSilent=false on Windows, which pops the NSIS installer
// window and its progress bar — the thing that made every update feel like a reinstall
// ("Install: isSilent: false" in the updater log). isSilent=true applies it in place;
// isForceRunAfter=true relaunches the app afterwards, so the whole update is a restart.
ipcMain.on("updater:install", function install() {
  if (casting()) { if (mayEnd()) endCast(install); return; }
  // A hot update is already on disk and checked: restarting is the whole update.
  if (updateState && updateState.hot) { app.relaunch(); app.quit(); return; }
  if (IS_MAC) { macInstall(); return; }
  if (!autoUpdater) return;
  installAsked = true;                        // from here a failure is worth saying, whatever is on the banner
  try { autoUpdater.quitAndInstall(true, true); } catch (e) {}
});

/* ---------------- Mac updates ----------------
   The same banner states electron-updater gives Windows, from macupdate.js's controller.
   For a release that changes the app itself: the new app is copied out of the .dmg, and
   "Restart now" swaps it in place of this one and reopens it (see macupdate.js). Where
   the app can't replace itself, Install opens the installer and closes the app. */
const macUpdater = macUpdate && macUpdate.controller({
  currentVersion: () => appVersion(),
  isPackaged: () => app.isPackaged,
  dir: () => path.join(app.getPath("userData"), "updates"),
  setState: (s) => setUpdate(s),
  openPath: (file) => shell.openPath(file),
  quit: () => app.quit(),
  // the running .app, so the update can replace it (null in a dev checkout)
  appPath: () => (app.isPackaged ? macUpdate.appBundleOf(process.execPath) : null),
  pid: process.pid,
  // the .dmg is on disk: stop the 5-minute poll, there is nothing left to find
  onReady: () => stopUpdateTimer(),
});
function macCheck() { if (macUpdater) macUpdater.check(manualCheck); }
function macInstall() { if (macUpdater) macUpdater.install(); }

ipcMain.handle("app:info", () => ({ version: appVersion(), shellVersion: app.getVersion(), hot: !!HOT,
                                     name: app.getName(), port: PORT, packaged: app.isPackaged }));

/* ---------------- dedicated "clear the scripture list" hotkey ----------------
   ProPresenter's API CANNOT distinguish Clear All from Clear Slide when the slide is the
   only thing on screen — measured on PP 21.2, both report "every layer off" and
   presentation:null. So on a rig that runs scripture with no background, no amount of
   inference can make F1 empty the reference list while F2 keeps it. Two releases were spent
   trading one wrong answer for the other.
   This is the way out: a key of the operator's own, observed by the APP rather than
   inferred from ProPresenter, so it is exact every time. It is a GLOBAL shortcut on purpose
   — the operator is looking at ProPresenter, not at this window, so a page-level keydown
   would never fire.
   F5 by default because in ProPresenter that is Clear Audio, and Brandon's rig never uses
   the audio layer. Registering it here does mean ProPresenter stops receiving F5; that is
   the deliberate trade, and the key is configurable for anyone who does use audio. */
let clearListKey = null;
function setClearListKey(accel) {
  const next = (typeof accel === "string" && accel.trim()) ? accel.trim() : null;
  if (clearListKey && clearListKey !== next) {
    try { globalShortcut.unregister(clearListKey); } catch (e) {}
    clearListKey = null;
  }
  if (!next) return { ok: true, key: null, registered: false };
  if (clearListKey === next) return { ok: true, key: next, registered: true };
  let registered = false;
  // register() returns false when another app already owns the accelerator — report that
  // honestly instead of leaving the operator pressing a key that does nothing.
  try { registered = globalShortcut.register(next, () => {
    if (win && !win.isDestroyed()) win.webContents.send("lt:clear-list");
  }); } catch (e) { registered = false; }
  clearListKey = registered ? next : null;
  return { ok: registered, key: next, registered };
}
ipcMain.handle("clearkey:set", (_e, accel) => setClearListKey(accel));
ipcMain.handle("clearkey:get", () => ({ key: clearListKey, registered: !!clearListKey }));

/* ---------------- Clear All (F1), driven FROM the app ----------------
   Settled against ProPresenter's own OpenAPI spec: /v1/status/layers returns seven booleans
   and nothing else, and there is no endpoint that reports WHICH clear was triggered. With
   only the slide on screen — a sermon with no background, which is how this rig runs — F1
   and F2 leave byte-identical state. Detecting F1 by watching ProPresenter is not hard, it
   is impossible, and three releases were spent proving it.
   So invert the direction: the app OWNS the key and tells ProPresenter to clear. Pressing F1
   now means exactly one thing, and ProPresenter still clears because the renderer forwards
   GET /v1/clear/layer/{layer} for every layer — the documented way to do it. Engine,
   ProPresenter and OBS end up in the same state by construction instead of by inference. */
let clearAllKey = null;
// here: pressed with one of this app's own windows in front, not in ProPresenter
const pressedHere = () => { try { return !!BrowserWindow.getFocusedWindow(); } catch (e) { return false; } };
function fireClearAll() { if (win && !win.isDestroyed()) win.webContents.send("lt:clear-all", { here: pressedHere() }); }
function setClearAllKey(accel) {
  const next = (typeof accel === "string" && accel.trim()) ? accel.trim() : null;
  if (clearAllKey && clearAllKey !== next) {
    try { globalShortcut.unregister(clearAllKey); } catch (e) {}
    clearAllKey = null;
  }
  if (!next) return { ok: true, key: null, registered: false };
  if (clearAllKey === next) return { ok: true, key: next, registered: true };
  let registered = false;
  try { registered = globalShortcut.register(next, () => {
    fireClearAll();
  }); } catch (e) { registered = false; }
  clearAllKey = registered ? next : null;
  return { ok: registered, key: next, registered };
}
ipcMain.handle("clearallkey:set", (_e, accel) => setClearAllKey(accel));
ipcMain.handle("clearallkey:get", () => ({ key: clearAllKey, registered: !!clearAllKey }));

/* ---------------- Clear Slide (F2), driven FROM the app ----------------
   F2 pressed in ProPresenter reached the lower third only when the console's poll saw
   ProPresenter's slide go off, and a ProPresenter that has stopped answering ("no response")
   never shows that: the verse stayed up in OBS while ProPresenter's own screen cleared, and
   F1 (owned above) was the only key that worked. So the app owns F2 the same way. Pressing
   it takes the lower third down here and in OBS at once and keeps the scripture list, and the
   renderer tells ProPresenter to clear its slide with GET /v1/clear/layer/slide. When
   ProPresenter isn't answering, the key itself is handed on to it (keypass.js). */
let clearSlideKey = null;
function fireClearSlide() { if (win && !win.isDestroyed()) win.webContents.send("lt:clear-slide", { here: pressedHere() }); }
function setClearSlideKey(accel) {
  const next = (typeof accel === "string" && accel.trim()) ? accel.trim() : null;
  if (clearSlideKey && clearSlideKey !== next) {
    try { globalShortcut.unregister(clearSlideKey); } catch (e) {}
    clearSlideKey = null;
  }
  if (!next) return { ok: true, key: null, registered: false };
  if (clearSlideKey === next) return { ok: true, key: next, registered: true };
  let registered = false;
  try { registered = globalShortcut.register(next, () => {
    fireClearSlide();
  }); } catch (e) { registered = false; }
  clearSlideKey = registered ? next : null;
  return { ok: registered, key: next, registered };
}
ipcMain.handle("clearslidekey:set", (_e, accel) => setClearSlideKey(accel));
ipcMain.handle("clearslidekey:get", () => ({ key: clearSlideKey, registered: !!clearSlideKey }));

// F1 / F2 handed on to ProPresenter while it isn't answering (see keypass.js)
let keyPass = null;
try {
  keyPass = require("./keypass").createKeyPass({
    globalShortcut, focused: pressedHere,
    keys: () => [{ accel: clearAllKey, fire: fireClearAll }, { accel: clearSlideKey, fire: fireClearSlide }].filter((k) => k.accel),
    trusted: (ask) => systemPreferences.isTrustedAccessibilityClient(ask),
    lost: (accel) => { if (clearAllKey === accel) clearAllKey = null; if (clearSlideKey === accel) clearSlideKey = null; },
  });
} catch (e) { keyPass = null; }
const NO_PASS = { supported: false, trusted: false, mac: IS_MAC };
ipcMain.handle("passkey:send", (_e, key) => (keyPass ? keyPass.send(String(key)) : { ok: false, why: "none" }));
ipcMain.handle("passkey:status", () => (keyPass ? keyPass.status() : NO_PASS));
ipcMain.handle("passkey:ask", () => (keyPass ? keyPass.ask() : NO_PASS));
// Windows keeps system-wide hotkeys alive past quit unless they are released.
app.on("will-quit", () => { try { globalShortcut.unregisterAll(); } catch (e) {} });

/* ----- DeckLink SDI fill + key -----
   Every handler answers with a plain object rather than rejecting, so a renderer
   mid-service never has to deal with an exception on a hardware call. */
function sdiUnavailable() {
  return { supported: false, on: false, reason: "SDI output module failed to load.", frames: 0, dropped: 0 };
}
ipcMain.handle("sdi:status",  () => (sdi ? sdi.status() : sdiUnavailable()));
ipcMain.handle("sdi:modes",   () => (sdi ? sdi.modes() : []));
ipcMain.handle("sdi:devices", async () => (sdi ? await sdi.listDevices() : []));
ipcMain.handle("sdi:start",   async (_e, opts) => {
  if (!sdi) return sdiUnavailable();
  try {
    // ?via=sdi: the relay counts this renderer as the SDI output, not as OBS (see /status)
    // &screen=: the Shows screen it shows (its own look), when one was chosen
    // Each screen that goes out by a card is an output of its own (id); without one it is the one on the OBS and output page of Settings.
    const scr = opts && typeof opts.screen === "string" && /^[a-z0-9_-]{1,40}$/i.test(opts.screen) ? opts.screen : "";
    const o = Object.assign({}, opts, { id: scr || "main", url: "http://localhost:" + PORT + "/output?via=sdi" + (scr && scr !== "main" ? "&screen=" + scr : "") });
    return await sdi.start(o);
  } catch (e) { return sdi.status(); }   // status already carries the human-readable error
});
ipcMain.handle("sdi:stop",  async (_e, id) => { if (!sdi) return sdiUnavailable(); try { return await sdi.stop(id); } catch (e) { return sdi.status(); } });
ipcMain.handle("sdi:level", (_e, v, id) => { if (!sdi) return sdiUnavailable(); try { sdi.setLevel(v, id); } catch (e) {} return sdi.status(); });
ipcMain.on("sdi:ramp", (_e, dir, frames, id) => {
  if (!sdi) return;
  try { dir === "down" ? sdi.rampDown(frames, id) : sdi.rampUp(frames, id); } catch (e) {}
});
ipcMain.handle("sdi:test", async (_e, seconds, id) => {
  if (!sdi) return sdiUnavailable();
  try { return await sdi.testPattern(seconds, id); } catch (e) { return sdi.status(); }
});

const outputUrl = () => "http://localhost:" + PORT + "/output";
function aboutBox() {
  if (!win) return;
  dialog.showMessageBox(win, {
    type: "info", title: "About",
    message: "Lower Thirds Engine",
    detail: "Version " + appVersion() + (HOT ? " (app " + app.getVersion() + ")" : "") + "\n" +
            "ProPresenter 7 broadcast graphics for OBS / ATEM.\n\n" +
            "OBS Browser Source: " + outputUrl(),
    buttons: ["OK"],
  });
}
/* The menus are the console's own (see menus.js): it says what applies and what is on, and does what is
   chosen. Here is only what the app itself does. Without menus.js: the system's plain ones, so that copy and
   paste, which on a Mac come from the Edit menu, always work. */
function buildMenu() {
  if (!menus) {
    Menu.setApplicationMenu(Menu.buildFromTemplate([...(IS_MAC ? [{ role: "appMenu" }] : []), { role: "fileMenu" }, { role: "editMenu" }, { role: "viewMenu" }, { role: "windowMenu" }]));
    return;
  }
  menus.install(require("electron"), {
    win: () => win, open: () => { if (relayReady) createWindow(); },
    about: aboutBox, update: () => { ipcMain.emit("updater:check"); },
    output: () => { Promise.resolve(shell.openExternal(outputUrl())).catch(() => {}); },
    copyurl: () => {
      require("electron").clipboard.writeText(outputUrl());
      if (win) dialog.showMessageBox(win, { type: "info", title: "OBS address copied",
        message: "Copied:\n\n" + outputUrl(),
        detail: "For a Browser source in OBS, 1920 x 1080. Turn OFF 'Shutdown source when not visible'." });
    },
  });
}

/* Open with the computer (Settings, General). Only the installed app: a copy started from its code would
   put Electron itself in the list. */
const loginState = () => { let on = false; try { on = app.isPackaged && !!app.getLoginItemSettings().openAtLogin; } catch (e) {} return { on, can: !!app.isPackaged }; };
ipcMain.handle("login:get", loginState);
ipcMain.handle("login:set", (_e, on) => { if (app.isPackaged) try { app.setLoginItemSettings({ openAtLogin: on === true }); } catch (e) {} return loginState(); });

// Tear the relay down only on real quit (Windows: window close => quit => here).
// On macOS the app stays alive in the dock with the relay still serving OBS, so
// re-activating reopens a window pointed at a live server (not a dead port).
// Release the DeckLink before the relay: the card is an exclusive resource, and
// leaving it open would block the next launch (or ProPresenter) from claiming it.
app.on("before-quit", (e) => {
  if (casting()) { e.preventDefault(); if (mayEnd()) endCast(() => app.quit()); return; }
  try { if (sdi) sdi.stopAll(); } catch (e) {}
  try { if (winsApi) winsApi.closeAll(); } catch (e) {}
  try { if (captureApi) captureApi.closeAll(); } catch (e) {}
  try { if (relayServer) relayServer.close(); } catch (e) {} relayServer = null;
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });

// The SDI renderer is an OFFSCREEN BrowserWindow (and wins.js keeps hidden ones), so it counts as an open window and
// 'window-all-closed' never fires while SDI is running: closing the console left an
// invisible process still holding the DeckLink and port 7777, and the next launch
// failed to bind. Quit when the last VISIBLE window goes, releasing the card first.
function visibleWindowCount() {
  return BrowserWindow.getAllWindows().filter((w) => {
    try { return !w.isDestroyed() && !w.ltHidden && !w.webContents.isOffscreen(); } catch (e) { return true; }
  }).length;
}
// app has NO "browser-window-closed" event — it declares only browser-window-created,
// -focus and -blur (grep electron.d.ts: zero hits for -closed). Bound to a name that is
// never emitted, this net never fired: closing the console while SDI held an OFFSCREEN
// window left the process running with no visible window — invisible, not closable from
// any UI, and the single-instance lock then refused every relaunch until it was killed
// from Task Manager. Bind the per-window "closed" event, which does exist.
app.on("browser-window-created", (_e, win) => {
  win.on("closed", () => {
    if (process.platform === "darwin") return;
    // defer: the window is still in getAllWindows() while this fires
    setImmediate(() => {
      if (visibleWindowCount() === 0) { try { if (sdi) sdi.stopAll(); } catch (e) {} app.quit(); }
    });
  });
});
// macOS also fires "activate" when the app first launches, possibly before the relay is
// listening: opening a window then gave a dead page plus a second window once boot()
// opened its own. Only reopen a window once boot() has opened the first one.
app.on("activate", () => { if (relayReady && visibleWindowCount() === 0) createWindow(); });
