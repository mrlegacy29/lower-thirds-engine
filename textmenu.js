/* ============================================================================
   Lower Thirds Engine: the right-click menu of a text box, with what a misspelled word could be
   ----------------------------------------------------------------------------
   The page has menus of its own nearly everywhere; where it has none (a box that is typed in, words that
   are selected) a right-click did nothing at all. The words come from the computer's own spelling:
   macOS's, or the dictionary Windows builds of the app fetch for the language of the computer.
   ========================================================================== */
"use strict";
const MAX = 6;
// what is in it: [{label, run} | {role} | "-"]
function items(p, wc) {
  const l = [], can = p.editFlags || {}, w = String(p.misspelledWord || "");
  if (p.isEditable && w) {
    const s = (p.dictionarySuggestions || []).slice(0, MAX);
    if (s.length) s.forEach((x) => l.push({ label: x, run: () => wc.replaceMisspelling(x) })); else l.push({ label: "No suggestions", off: true });
    l.push("-", { label: "Learn \u201c" + (w.length > 30 ? w.slice(0, 29) + "\u2026" : w) + "\u201d", run: () => wc.session.addWordToSpellCheckerDictionary(w) }, "-");
  }
  if (p.isEditable) l.push({ role: "cut", label: "Cut", off: !can.canCut }, { role: "copy", label: "Copy", off: !can.canCopy }, { role: "paste", label: "Paste", off: !can.canPaste }, "-", { role: "selectAll", label: "Select all", off: can.canSelectAll === false });
  else if (String(p.selectionText || "").trim()) l.push({ role: "copy", label: "Copy", off: !can.canCopy });
  return l;
}
function install(electron, win) {
  const wc = win.webContents;
  wc.on("context-menu", (_e, p) => {
    if (win.isDestroyed()) return; const l = items(p, wc); if (!l.length) return;
    electron.Menu.buildFromTemplate(l.map((x) => (x === "-" ? { type: "separator" } : x.role ? { role: x.role, label: x.label, enabled: !x.off } : { label: x.label, enabled: !x.off, click: x.run || undefined }))).popup({ window: win });
  });
}
module.exports = { items, install };
