/* Handing a clear key on to ProPresenter.
   =======================================
   The app owns F2 (Clear Slide) and F1 (Clear All) system-wide, so ProPresenter never hears
   them itself: the app clears the graphics, then asks ProPresenter to clear through its API.
   When ProPresenter isn't answering, that request goes nowhere, and its own screen would keep
   the slide although the key was pressed in ProPresenter. So the key is handed on: the app
   lets go of it, sends the same key press to whatever is in front, and takes it back.

   Where the app may not send key presses (macOS until it is allowed under Accessibility, or
   when sending fails) it lets go of the key for a moment instead, so pressing it a second
   time reaches ProPresenter the ordinary way.

   Plain Node with Electron's parts passed in, so test/clear_slide_key_test.js drives it. */
const path = require("path");
const { execFile } = require("child_process");

const KEYS = { F1: { mac: 122, win: "{F1}" }, F2: { mac: 120, win: "{F2}" } };   // macOS virtual key codes
const LET_GO_MS = 2500;    // how long a second press can reach ProPresenter
const SEND_MS = 1500;      // give up on sending after this: a late clear could take down the next verse
const SETTLE_MS = 150;     // the sent key is delivered before the app listens for it again

// The command that presses `key`. `check`: only prove the pieces work, press nothing.
function passCommand(key, platform, check) {
  const k = KEYS[key];
  if (!k) return null;
  if (platform === "darwin") {
    // 0x800000: the "fn" flag every real function-key press carries. 0: kCGHIDEventTap.
    const js = 'ObjC.import("CoreGraphics");function run(){var c=[];[true,false].forEach(function(d){' +
      "var e=$.CGEventCreateKeyboardEvent($()," + k.mac + ",d);$.CGEventSetFlags(e,0x800000);" +
      (check ? "c.push(String($.CGEventGetIntegerValueField(e,9)));" : "$.CGEventPost(0,e);") + "});return c.join();}";
    return { cmd: "/usr/bin/osascript", args: ["-l", "JavaScript", "-e", js] };
  }
  if (platform === "win32") {
    const ps = path.win32.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    const s = "$w = New-Object -ComObject WScript.Shell; " + (check ? "'" + key + "'" : "$w.SendKeys('" + k.win + "')");
    return { cmd: ps, args: ["-NoProfile", "-NonInteractive", "-Command", s] };
  }
  return null;
}

function runCommand(c) {
  return new Promise((resolve, reject) => {
    execFile(c.cmd, c.args, { timeout: SEND_MS, windowsHide: true }, (err, out) => (err ? reject(err) : resolve(String(out || "").trim())));
  });
}

/* o.globalShortcut  Electron's
   o.keys()          the keys the app holds now: [{ accel, fire }]
   o.focused()       is one of the app's own windows in front?
   o.trusted(ask)    macOS: may the app send key presses? (ask: show the system's question)
   o.lost(accel)     the key could not be taken back */
function createKeyPass(o) {
  const platform = o.platform || process.platform;
  const run = o.run || runCommand;
  const wait = o.wait || ((ms) => new Promise((r) => setTimeout(r, ms)));
  let busy = false;
  const trusted = (ask) => { if (platform !== "darwin") return true; try { return !!o.trusted(!!ask); } catch (e) { return false; } };
  const canSend = () => platform === "darwin" || platform === "win32";

  function release(key) { o.keys().forEach((k) => { if (k.accel === key) { try { o.globalShortcut.unregister(key); } catch (e) {} } }); }
  function takeBack(key) {
    o.keys().forEach((k) => {
      if (k.accel !== key) return;
      let ok = false;
      try { ok = o.globalShortcut.isRegistered(key) || o.globalShortcut.register(key, k.fire); } catch (e) { ok = false; }
      if (!ok && o.lost) o.lost(key);
    });
  }

  // { ok:true } the key was sent on; why: "again" press it once more, "here" this app is in
  // front (nothing to hand it to), "busy" the last one is still on its way
  async function send(key) {
    if (!KEYS[key]) return { ok: false, why: "key" };
    if (busy) return { ok: false, why: "busy" };
    if (o.focused()) return { ok: false, why: "here" };
    busy = true;
    release(key);
    if (canSend() && trusted(false)) {
      let sent = false;
      try { await run(passCommand(key, platform)); sent = true; } catch (e) { sent = false; }
      if (sent) { await wait(SETTLE_MS); takeBack(key); busy = false; return { ok: true }; }
    }
    wait(LET_GO_MS).then(() => { takeBack(key); busy = false; });
    return { ok: false, why: "again" };
  }
  const status = () => ({ supported: canSend(), trusted: canSend() && trusted(false), mac: platform === "darwin" });
  const ask = () => { if (canSend()) trusted(true); return status(); };
  return { send, status, ask };
}

module.exports = { createKeyPass, passCommand, runCommand, KEYS, LET_GO_MS };
