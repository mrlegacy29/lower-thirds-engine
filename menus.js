/* ============================================================================
   Lower Thirds Engine: the menus at the top (macOS's menu bar; the bar of the window on Windows)
   ----------------------------------------------------------------------------
   What is in them is the console's: it knows what applies, what is on and what each line does (mnTree
   in lt.html), and sends the lines here as a small message whenever something changed. This file
   checks that message, adds what only the app itself can do (About, updates, Quit, the window), and
   sends back nothing but the name of the line that was chosen. Until the console speaks, and for a
   console that never does, there is a plain set (base).

   A line: "-" | {role} | {name, label, key, kind:"check"|"radio", on, off, alt} | {name, label, sub:[...]}
   alt: what the keys do in a text field (copy, undo...), when the line itself does something else.
   ========================================================================== */
"use strict";
const NAME = /^[a-z][a-z0-9.:_-]{0,140}$/;
const KEY = /^((CmdOrCtrl|Cmd|Ctrl|Alt|Shift)\+){0,4}([A-Z0-9]|F([1-9]|1\d|2[0-4])|Enter|[,.\/=\[\]-])$/;
const ROLES = ["undo", "redo", "cut", "copy", "paste", "pasteAndMatchStyle", "delete", "selectAll", "reload", "forceReload", "toggleDevTools",
               "resetZoom", "zoomIn", "zoomOut", "togglefullscreen", "minimize", "zoom", "front", "close"];
const ALTS = ["undo", "redo", "cut", "copy", "paste", "delete", "selectAll"];
const SHELL = ["app:about", "app:update", "app:copyurl", "app:output"];      // what the app does itself
const TOPS = ["file", "edit", "pres", "scr", "view", "window", "help"];
const MAX = { lines: 1600, depth: 5, label: 90, bytes: 600000 };

const text = (v) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, " ").trim().slice(0, MAX.label);
function tidy(l) { const o = []; l.forEach((x) => { if (x && !(x === "-" && (!o.length || o[o.length - 1] === "-"))) o.push(x); }); while (o[o.length - 1] === "-") o.pop(); return o; }
function line(n, depth, c) {
  if (n === "-") return "-";
  if (!n || typeof n !== "object" || ++c.n > MAX.lines) return null;
  if (n.role !== undefined) { if (!ROLES.includes(n.role)) return null; const r = { role: n.role }; if (text(n.label)) r.label = text(n.label); return r; }
  const name = typeof n.name === "string" && NAME.test(n.name) ? n.name : "", label = text(n.label);
  if (!name || !label || c.has.has(name) || (name.startsWith("app:") && !SHELL.includes(name))) return null;
  c.has.add(name); const o = { name, label }; if (n.off === true) o.off = true;
  if (Array.isArray(n.sub)) { if (depth >= MAX.depth) return null; o.sub = lines(n.sub, depth + 1, c); return o; }
  if (typeof n.key === "string" && KEY.test(n.key)) o.key = n.key;
  if (n.kind === "check" || n.kind === "radio") { o.kind = n.kind; o.on = n.on === true; }
  if (ALTS.includes(n.alt)) o.alt = n.alt;
  return o;
}
const lines = (l, depth, c) => tidy((Array.isArray(l) ? l : []).map((n) => line(n, depth, c)));
// the console's message, checked: {app, menus}, or null when it isn't one
function clean(m) {
  try { if (typeof m === "string") { if (m.length > MAX.bytes) return null; m = JSON.parse(m); } } catch (e) { return null; }
  if (!m || typeof m !== "object" || !Array.isArray(m.menus)) return null;
  const c = { n: 0, has: new Set() }, seen = new Set(), app = lines(m.app, 1, c);
  const menus = m.menus.filter((x) => x && TOPS.includes(x.name) && text(x.label) && !seen.has(x.name) && seen.add(x.name)).map((x) => ({ name: x.name, label: text(x.label), items: lines(x.items, 1, c) }));
  return menus.length ? { app, menus } : null;
}
const EDIT = ["undo", "redo", "-", "cut", "copy", "paste", "delete", "selectAll"].map((r) => (r === "-" ? r : { role: r }));
const VIEW = ["resetZoom", "zoomIn", "zoomOut", "-", "togglefullscreen"].map((r) => (r === "-" ? r : { role: r }));
// before the console speaks
const base = () => ({ app: [], menus: [
  { name: "file", label: "File", items: [{ name: "app:copyurl", label: "Copy OBS Address" }, { name: "app:output", label: "Open Output in Browser" }] },
  { name: "edit", label: "Edit", items: EDIT }, { name: "view", label: "View", items: VIEW },
  { name: "help", label: "Help", items: [{ name: "help.fix", label: "Troubleshooting", sub: [{ role: "reload" }, { role: "forceReload" }, { role: "toggleDevTools" }] }] }] });
/* The whole bar: the console's menus with the app's own lines where that system has them. Quit, the window's
   lines, copy and paste are always there, whatever the message left out. */
function bar(tree, mac) {
  const about = { name: "app:about", label: "About Lower Thirds Engine" }, update = { name: "app:update", label: "Check for Updates\u2026" }, by = {}, b = base();
  tree.menus.forEach((m) => { by[m.name] = m; }); b.menus.forEach((m) => { if (!by[m.name]) by[m.name] = m; });
  if (!by.edit.items.some((x) => x.role === "paste" || x.alt === "paste")) by.edit = b.menus[1];
  const its = (n) => (by[n] ? by[n].items : []), out = [];
  if (mac) out.push({ name: "app", label: "Lower Thirds Engine", items: [about, update, "-", ...tree.app, "-", { role: "services" }, "-", { role: "hide" }, { role: "hideOthers" }, { role: "unhide" }, "-", { role: "quit" }] });
  TOPS.forEach((n) => {
    if (n === "window") { out.push({ name: n, label: "Window", role: mac ? "window" : "", items: mac ? [{ role: "minimize" }, { role: "zoom" }, "-", ...its(n), "-", { role: "front" }] : [{ role: "minimize" }, ...its(n)] }); return; }
    if (!by[n]) return; const m = { name: n, label: by[n].label, items: its(n) };
    if (n === "file") m.items = mac ? [...m.items, "-", { role: "close" }] : [...m.items, "-", ...tree.app, "-", { role: "quit", label: "Exit" }];
    if (n === "help") { if (mac) m.role = "help"; else m.items = [...m.items, "-", update, about]; }
    out.push(m);
  });
  return out.map((m) => Object.assign(m, { items: tidy(m.items) }));
}
// o: {mac, on: {name: is it on}, click(line, byKey)}
function item(n, o) {
  if (n === "-") return { type: "separator" };
  if (n.role) return n.label ? { role: n.role, label: n.label } : { role: n.role };
  const m = { id: n.name, label: n.label.replace(/&/g, "&&"), enabled: !n.off };
  if (n.sub) { m.submenu = n.sub.map((x) => item(x, o)); m.enabled = m.enabled && n.sub.length > 0; return m; }
  // macOS gives a key without Command to the menu before the page: F1, F2 and the others stay the console's, and are only named here
  if (n.key) { if (o.mac && !/Cmd/.test(n.key)) m.label += "  (" + n.key + ")"; else { m.accelerator = n.key; if (!o.mac) m.registerAccelerator = false; } }
  if (n.kind) { m.type = "checkbox"; m.checked = !!n.on; }
  m.click = (mi, _w, ev) => { if (n.kind && mi) mi.checked = !!o.on[n.name]; o.click(n, !!(ev && ev.triggeredByAccelerator)); };      // the console says when it is on, not the click
  return m;
}
const template = (tree, o) => bar(tree, o.mac).map((m) => Object.assign({ id: "menu." + m.name, label: m.label, submenu: m.items.map((x) => item(x, o)) }, m.role ? { role: m.role } : {}));
const each = (l, f) => l.forEach((n) => { if (n && n.name) { f(n); if (n.sub) each(n.sub, f); } });
const all = (tree, f) => { each(tree.app, f); tree.menus.forEach((m) => each(m.items, f)); };
// the same lines, whatever is on or applies: then the bar is changed where it stands
const shape = (tree) => JSON.stringify(tree, (k, v) => (k === "on" || k === "off" ? undefined : v));

/* h: {win(): the console's window or null, open(): makes it, about, update, copyurl, output} */
function install(electron, h) {
  const { Menu, ipcMain } = electron, mac = (h.platform || process.platform) === "darwin", o = { mac, on: {} }; let now = null, sig = "", menu = null;
  o.click = (n, byKey) => {
    if (SHELL.includes(n.name)) { const f = h[n.name.slice(4)]; if (f) f(); return; }
    const w = h.win(), wc = w && !w.isDestroyed() ? w.webContents : null; if (!wc) { if (h.open) h.open(); return; }
    // the console had the key first and left it: it was for the text that is being typed
    if (byKey && n.alt) { if (typeof wc[n.alt] === "function") wc[n.alt](); return; }
    wc.send("menu:run", n.name, byKey);
  };
  const put = (tree) => {
    o.on = {}; all(tree, (n) => { if (n.kind) o.on[n.name] = !!n.on; }); const s = shape(tree);
    if (menu && s === sig) all(tree, (n) => { const m = menu.getMenuItemById(n.name); if (!m) return; m.enabled = !n.off && !(n.sub && !n.sub.length); if (n.kind) m.checked = !!n.on; });
    else { menu = Menu.buildFromTemplate(template(tree, o)); Menu.setApplicationMenu(menu); }
    now = tree; sig = s;
  };
  ipcMain.on("menu:set", (e, m) => { const w = h.win(); if (!w || w.isDestroyed() || !e || e.sender !== w.webContents) return; const t = clean(m); if (t) try { put(t); } catch (x) {} });
  put(clean(base()));
  return { now: () => now, reset: () => put(clean(base())) };
}
module.exports = { clean, base, bar, template, install, NAME, KEY, ROLES, SHELL };
