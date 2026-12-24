"use strict";
/* A PAGE THAT DIES COMES BACK. The console and each projector's window is a page of its own process, and such a process can
   die in the middle of a service: out of memory, a graphics driver that starts over, somebody ending it in Task Manager.
   Electron then leaves an empty window for good. Here the page is loaded again at once. What is on air is kept by the relay
   (in the app itself, not in the page), so a projector shows the same thing again, and the console knows what is on air.
   One that keeps dying is tried again a little later each time, and never given up on.

   Plain Node: test/revive_test.js drives it with a stand-in for the window. */

const WAIT = [0, 400, 1500, 5000, 15000], CALM = 60000;       // the first, the second ... within a minute

function revive(win, o) {
  o = o || {}; const wc = win.webContents, say = typeof o.log === "function" ? o.log : () => {};
  const later = o.later || setTimeout, now = o.now || Date.now, name = o.name || "page";
  let fell = [], t = null;
  const again = (why) => {
    if (t || win.isDestroyed()) return;
    const at = now(); fell = fell.filter((x) => at - x < CALM); const ms = WAIT[Math.min(fell.length, WAIT.length - 1)]; fell.push(at);
    try { say("[revive] " + name + ": " + why + ", again in " + ms + " ms"); } catch (e) {}
    t = later(() => { t = null; if (win.isDestroyed()) return; try { if (o.url) Promise.resolve(wc.loadURL(o.url)).catch(() => {}); else wc.reload(); } catch (e) { again("could not load"); } }, ms);
  };
  wc.on("render-process-gone", (_e, d) => { const why = (d && d.reason) || "unknown"; if (why !== "clean-exit") again(why); });
  // the page itself couldn't be fetched (-3: another load took its place)
  wc.on("did-fail-load", (_e, code, text, _url, main) => { if (main !== false && code !== -3) again("not loaded (" + (text || code) + ")"); });
  return { count: () => fell.length };
}

module.exports = { revive, WAIT, CALM };
