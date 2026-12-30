// Shared by the suites: Settings, opened and used the way a person does it (the gear, its list of pages).
//
//   settings(W, 'keys')   the gear, then that page: its line in the list, and its tab where the line has several; gives the page's box
//   pages(W)              the ids of all the pages
//   done(W)               the Done button
//   clicks(W, true)       "A click on a slide" on its General page: to Preview first; false: on air at once.
//                         While it is Preview the switch is at the foot of Shows too, and the way back uses that.
const click = (W, n) => { if (!n) throw new Error('nothing to click'); n.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true })); };
const box = (W) => W.document.getElementById('setBox');
function settings(W, page) {
  if (!box(W)) click(W, W.document.getElementById('btnSet'));
  if (!box(W)) throw new Error('Settings did not open');
  const f = W.document.getElementById('pfFind'); if (f.value) { f.value = ''; f.dispatchEvent(new W.Event('input', { bubbles: true })); }
  const b = W.document.querySelector('#pfNav [data-has~="' + page + '"]'); if (!b) throw new Error('no page ' + page + ' in Settings');
  click(W, b); const t = W.document.querySelector('#pfTabs [data-page="' + page + '"]'); if (t) click(W, t); return W.document.getElementById('pfPage');
}
function pages(W) { if (!box(W)) click(W, W.document.getElementById('btnSet')); return [...W.document.querySelectorAll('#pfNav [data-has]')].flatMap(b => b.dataset.has.split(' ')); }
function done(W) { if (box(W)) click(W, [...box(W).querySelectorAll('.df button')].find(b => b.textContent === 'Done')); if (box(W)) throw new Error('Settings did not close'); }
function clicks(W, preview) {
  const foot = [...W.document.querySelectorAll('#shRun .seg button')];
  if (!preview) { if (foot.length) click(W, foot.find(b => b.textContent === 'On air')); return; }
  if (foot.length) return;
  click(W, settings(W, 'general').querySelector('[data-set="click"] [data-v="pv"]')); done(W);
}
module.exports = { settings, pages, done, clicks };
