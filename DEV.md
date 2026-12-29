# DEV notes — test harness

Most suites run under **jsdom** (no browser) and load `lt.html` from `../lt.html`;
`relay_test` and `relay_security_test` are plain Node and drive the real `relay.js`
over HTTP instead. `npm test` runs `test/run-all.js`, which first syntax-checks the
single-file app, then runs all 40 suites and aggregates pass/fail.

`test/_onair.js` is a **shared helper, not a suite** — which is why `test/` holds 42
`.js` files: `run-all.js`, `_onair.js` and the 40 suites `run-all.js` registers. Read the **Hidden elements** bullet before you
write any on-air assertion.

## Conventions that matter (jsdom quirks)

- **`element.animate` doesn't exist in jsdom.** All continuous-motion code in
  `lt.html` is guarded with `if(target.animate)`. To assert motion keyframes,
  stub it and record calls:
  ```js
  w.__anim=[];
  w.Element.prototype.animate=function(frames,opts){ w.__anim.push({el:this,frames,opts}); return {cancel(){},finished:Promise.resolve()}; };
  ```
- **`canvas.getContext` and `window.open` are missing** — guarded in the app;
  stub `URL.createObjectURL` when exercising media import.
- **Mock ProPresenter** by stubbing `w.fetch`: return `{current:{text}}` for
  `/slide`, a layers object for `/layers`, and — see the next bullet — a body for
  `/v1/presentation/active`. Drive the feed by typing the IP into
  `input[placeholder="192.168.1.100"]` and clicking Connect; poll runs ~200 ms, so
  `await sleep(400)` between steps.
- **Clear detection is NOT a layers-only decision.** Measured on the real rig
  (PP 21.2, 2026-08-16, recorded in the comment at `lt.html` `isListClear()`):
  Clear Slide (F2) and Clear All (F1) report **byte-identical** status — every
  layer `false`, `presentation` absent — so nothing can separate them from layers
  alone. `isListClear()` asks three questions in order:
  1. `/v1/presentation/active`, but only once the poller has *watched* that field
     separate the two keys on this rig (`presTells` latches when the slide layer
     goes off while the presentation is still populated). Then deck active →
     Clear Slide, deck cleared → Clear All.
  2. Otherwise, an all-off reading that is *attributable* (`allOffSure`): some
     non-slide visual layer was up a moment earlier and went down with the slide
     → Clear All.
  3. Otherwise the clear is **ambiguous and the reference list is kept** (default
     `ambigList` is `"keep"` — wiping the list is irreversible, keeping it costs
     one click).

  So in a suite, stub `/v1/presentation/active` too, and note:
  - `{slide:false, media:true}` → not all off → Clear **Slide** (F2); ref list stays.
  - `{slide:false, media:false}` after a live `{slide:true, media:true}` →
    attributable all-off → Clear **All** (F1); ref list clears. This is why
    `exclude_test2` and `clear_rule_test` still pass as written — `media` was on
    while live.
  - `{slide:false, media:false}` after a live `{slide:true, media:false}` — no
    background, which is how a sermon is actually run — → **ambiguous, list
    stays**. Separate F1 from F2 here with the presentation field, as
    `clear_screen_test` does: F2 = `presActive` true, F1 = `presActive` false.

  And **F1 is a key the app owns**, not something it infers: `doClearAll()` /
  `window.ltClearAll` empties the list locally and forwards
  `/v1/clear/layer/<layer>` for all seven layers (Electron global shortcut,
  default F1). F5 clears the list on demand.
- **Hidden elements keep their text** — the engine hides an element with
  `opacity:0` on its `.lt-el` wrapper and hides individual nodes with
  `display:none`, and `hide()` deliberately leaves the last content in the DOM so
  the out-animation has something to fade. So `textContent` or DOM presence is
  **not** evidence that something is on air — asserting on it means the engine
  could composite the right text fully transparent into OBS and `npm test` would
  still print ALL SUITES PASSED. Use the shared helpers in `test/_onair.js` —
  `onAirText(D,W,sel)`, `onAirNodes(D,W,sel)`, `painted(node,W,D)` — which walk
  text nodes and filter on display/visibility/opacity up the ancestor chain.
  Never filter on `getBoundingClientRect()`: it returns 0×0 in jsdom and makes
  every assertion vacuous in the other direction.
- **List exit animation** — the ref list animates out over ~450 ms; when
  asserting it cleared, wait ≥ 600–700 ms before reading the DOM.
- **A second `Color` label appears only in glow single mode.** The glow default is
  `colorMode:"accent"` (no color row at all) and `dual` labels them `Color A` /
  `Color B` — so on a default element the only `Color` label is the **text** color.
  Set the **Glow color** select to `single` first, *then* take the last matching
  `label.fld` (see `custom_take_test`). Taking the last match without that
  precondition silently drives the text color while you believe you set the glow.

## The suites

Listed in the order `run-all.js` runs them.

| Suite | Covers |
|-------|--------|
| `final_check2` | a no-console-error sweep of every inspector control on the eight text element types (never `media`/`clock`/`qr`/`logo`), reorder up/down + delete, **a stale reorder button must be a safe no-op once the rows beneath it shift**, connect + live verse + clear, URL modes/copy/open, the sim verse/name/clear buttons and live toggle, presets (folder/save/rename/overwrite/delete/export), output bg + safe-area, and transition + revert |
| `exclude_test2` | live-log behavior, exclude-live, **F1 vs F2 clear** (Clear-All empties the ref list, clear-slide keeps it), the clear-on-F1 toggle |
| `sweep` | broad add/select/edit pass |
| `evtest4` | manual event-list chips |
| `media_motion_test` | media URL/fit/crop/scrim + every motion type incl. ticker/roll |
| `motion_waapi_test` | exact keyframes per motion type (animate-stub) |
| `layer_dock_test` | persistent/always-on survives clear, linked visibility, z-order, yield-beneath, dock reflow |
| `operator_test` | view switching (Builder/Shows), the look tiles in Shows, Blank, one-tap and Preview clicks, Take, ON-AIR, clock |
| `shows_bible_test` | the Bible in Shows: typed references (English and Spanish), the slides made and read back through the lower thirds' parser (every verse of both built-in Bibles), the word search, the panel (Enter, Enter again, books, chapters, verse numbers, two translations), a verse staying up while more of its chapter is opened, the playlist going on after it, keeping a passage, Undo, a restart, getting and removing a Bible |
| `bibles_server_test` | `/bibles`: the list, the built-in texts, a download checked against its hash, a broken or missing one, who may ask |
| `shows_windows_test` | calls and phone screens: `wins.js` with stand-ins for Electron, then made-up windows (`fake_desk.js`) through the real relay to the console and an output page: choosing, trimming, on air, closed, opened again under another title, minimised, two that could be it, a playlist from another computer, who may ask |
| `shows_atem_test` | the ATEM link against a stand-in switcher (`fake_atem.js`, real UDP on this computer only): inputs, preview, keys, macros and fade to black from both sides, a third of the packets lost, numbers that wrap, older firmware, a switcher that is off, full or comes back, a next transition set to a key, a T-bar part way, macros both ways, who may ask |
| `shows_online_bibles_test` | the ESV and API.Bible over real HTTP against `fake_bibles.js` (made-up words): the keys, who may ask, the words verse by verse, what goes wrong; adding and forgetting a key; the slides, the publisher's line, the limits, a second translation, the word search, no internet, a plan's readings |
| `shows_online_bibles_slow_test` | the same on a bad day: slow and failed answers while the operator goes on, a second translation that comes later, verses printed as one or numbered in another way (`bibSpan`, `bibOff`), what is kept, key changes at the same moment, a plan's readings with the service down |
| `shows_timers_test` | timers in Shows: counting, names, `{timer: Name}` and `{time}` on every layer, start/pause/reset and what is sent, messages with blanks and with a time of their own, an older library and cloud copy |
| `shows_transitions_test` | all 152 transitions drawn, whose is used (the usual one, a presentation's, a slide's), the picker, an item's own way in and out, words that replace words a piece at a time |
| `shows_samples_test` | the sample library: the file against the tool that makes it, adding, nothing on air, Undo and Redo, taking out while things are on air, one's own things kept |
| `settings_window_test` | Settings: every page opens, every line of its search points at something, what moved out of Builder still works, the toolbar and tabs arranged and put back |
| `menus_test` | the menus: the lines, words, ticks and grays; a choice runs only while it is in the list; the keys; a shell without them |
| `shows_macros_test` | macros (every kind of step, clearing then showing, a slide's own macro, the menu of steps) and sound (music, effects, volume, fading, what happens at the end, the output it comes out of, adding files, Cloud sync) |
| `shows_screens_test` | screens: the model (an older screen keeps all it had), the stage picture and what it is sent, an output page turned, mirrored, black or for the stage, screen looks (ready-made, your own, in a macro), the Room and Stage switches, "Which is which", the pictures in the Screens window, what `<id>.localhost` may ask the relay for |
| `shows_editor_test` | the slide editor: opening and leaving with nothing changed, every kind of piece, designs for other slides and as a theme, slides added, copied and taken out, a verse's reference on its own, all the words on one page (where an empty line splits and where it doesn't, IME, pasting), what goes on air and when, the look put aside, and changes from Undo or another computer while it is open |
| `shows_obs_test` | the link to OBS, against a stand-in for its remote control (`fake_obs.js`): the password, OBS closing and coming back, scenes, sources, stream and recording from either side, adding the graphics, macros both ways, what stays on this computer |
| `shows_remote_test` | the remote end to end: the console, a phone's page and the real relay between them over real HTTP: letting a phone, a tablet and a Wi-Fi screen in, next, back, any slide, playlists, finding a song, every tool, clearing, what the phone is told, removing a device, switching off |
| `shows_auto_test` | slides that go on by themselves: after a time, past a skipped one, at the end (stop, again, on in the playlist), announcements on their own layer; what stops them; holding them; two windows; where the times are set; an older computer in between |
| `shows_timeline_test` | slides that follow a sound: at their times, after a pause, a jump and the end; let go by F2 or another presentation, stopped by F1, held; recording, again and from a point; the panel; a chorus that comes twice, other orders, deleted slides; copies; an older computer in between |
| `shows_buttons_test` | a Stream Deck's addresses over real HTTP, each action, who may use them and who may not (another site, a wrong or old key, the network), a press sent twice or too late; a made-up MIDI pad: Learn, notes, controls, programs, letting go, moving one; one window listens |
| `shows_planning_test` | Planning Center, against a stand-in for it (`fake_planning.js`): the token, that only reads are asked and nothing else can be, being told to wait; matching songs, orders and readings; the window; the playlist, and bringing it up to date without losing what was done here |
| `shows_import_test` | files brought in: a PowerPoint built in the test the way PowerPoint writes one (what a slide takes from its layout, master and theme, lists, tables, cut and turned pictures, groups, notes, sections), what is said to be missing, files that aren't what they say, every kind of song file, then the library itself: one Undo, names, a playlist, stopping half way, no room left, pictures as slides |
| `remote_test` | the small server for devices on the network (`createNet`): the numbers and wrong tries, what a phone's key and a screen's key open, that everything else is refused, other sites and other names, which console is asked, removing, a port that is taken. It listens on 127.0.0.1 only |
| `shows_layout_test` | the Shows page: the tree, a playlist end to end, what is redrawn and what isn't, stepping, the three views, the usual transition, the clear buttons, column widths |
| `custom_take_test` | take pending/synced state + `_take` nonce, take-replay, glow color modes (single/dual/rainbow/size), bevel, shapes |
| `relay_test` | relay routes: `/`, `/output`, `/config` GET+POST, SSE `/events`, the `/pp` proxy |
| `output_test` | the OBS output page: isOutput bootstrap, SSE program subscribe, live verse render, output-side F1/F2 history clear |
| `pp_resilience_test` | ProPresenter poll failures hold the last good state instead of blanking the on-air verse |
| `clear_rule_test` | the configurable Clear Behavior rules (`pres` / `all` / layer-based) |
| `manual_source_test` | Scripture/Reference in **Manual** source render `d.content`; live elements never fall back to it (placeholder-leak guard) |
| `source_fallback_test` | the same source rules across **both** render paths (static *and* ticker), plus the Name/Text live-placeholder guard and the standing-role-label rule |
| `sdi_test` | DeckLink fill+key: `sdi.js` pure logic, the status lamp naming each fault, and the guard that SDI settings never enter the config |
| `relay_security_test` | the relay's origin policy: cross-origin and sandboxed-iframe writes to `/config` refused, `/pp` not an open proxy, no wildcard CORS, honest 400 on bad JSON |
| `graphics_io_test` | graphics import/export: every malformed file is refused **without writing anything** (incl. the `folders`-isn't-a-list bricking case), imported elements are rebuilt from known-good defaults, ids re-issued, visWith/dock.to remapped or dropped |
| `clock_test` | Timer/clock element: duration + wall-clock formatting (24-hour formats zero-pad, 12-hour must not), **a passed countdown target stays negative instead of rolling to tomorrow**, hide-at-zero vs the configured zero text, the permissive `ppTimerSeconds`/`ppTimerName` payload parsers, and the ProPresenter timer mirror end to end through the real poll: `/v1/timers/current` not the `/v1/timers` definitions, follows the value as it counts, a stopped timer shows its real 0:00, a timer name with stray whitespace still matches, and an unrecognised body holds the last value while a genuinely empty list releases it |
| `theme_rules_test` | brand tokens resolve at render (and literals stay literal — a theme-only change restyles the element), plus the rules engine: full control, release-on-clear, invalid regex, ref-vs-text |
| `qr_test` | the QR encoder: RS cross-checked against an independent implementation, published degree-10 generator, zero syndromes, and round trips through a decoder written from the READ side of the spec |
| `qr_smoke_test` | structural smoke subset of `qr_test`: `qrEncode` is reachable, `HELLO WORLD` lands as a v1 21×21 symbol, finder patterns in all three corners, alternating timing row/col 6, the always-dark module at `(4*version+9, 8)` (once clobbered by a mis-walked format-info copy), `qrSvg` emits real `<svg` markup, version grows with payload, and **past capacity it returns `null` instead of truncating** |
| `take_status_test` | a refused TAKE never reads as success: a forced 413 flashes `flashfail` not `flashok` and names the specific fix ("too large for the local server", link the local file) **in text actually painted on screen in both views**, not just the `display:none` relay pill, while a 200 TAKE still flashes success with no failure text |
| `preset_resilience_test` | boot survives a corrupt `pplt.presets.v2`: nine bad values (`null`, `[]`, `42`, a bare string, `folders` as a string, folders of junk, an unrelated object, truncated JSON, empty) each still render the preview stage with elements and log no error — **valid JSON of the wrong shape, not just unparseable JSON, was the bricking case** — while a well-formed library still loads its folder and saved look intact |
| `console_controls_test` | console controls that were wired but inert, judged on a fresh boot with no ProPresenter host and no Name element: `simLive` refuses to latch on and its label names the missing ProPresenter IP, `Connect / reconnect` refuses an empty IP and says so in its label, `simName` flashes a message, and each button puts its own label back afterwards — **`simName` too when a second click lands while the first flash is still up** (that one used to keep the flash text for the rest of the session), with no console errors |
| `databind_test` | {{placeholder}} substitution (unknown names stay verbatim, never blank), CSV/JSON parsing incl. the ambiguous 2-column case, and the relay's /fetch origin gate + content-type pinning |
| `audit_fixes_test` | second-audit regressions: countdown no longer rolls a passed target to ~24h, imported rules are remapped to the new element ids (a dangling target is nulled) and the remapped rule provably drives the real element, wrong-typed imported style values are rejected in favour of the type defaults, {{placeholders}} resolve in nine operator-typed fields across seven element types via the real bound feed, QR survives a lone surrogate, leaving an empty ticker doesn't throw |
| `pp_label_ui_test` | the Layers-list binding dropdown (`select.ppbind`), one per row: fills itself with no typing from the live deck's slide labels and group, ProPresenter's global `/v1/groups` library, and a deck merely focused in PP (no need to present it), picks up labels added or edited mid-session without a reconnect, contributes no blank entry for an unlabelled slide, keeps "Any slide" first, persists to `pplt.pplib.v1`, and reports an unknown stored binding as "Not in the current deck" rather than silently falling back to "Any slide"; picking a label writes `ppMatch` and marks the row `ppon`/`ppoff` as the live slide matches or not, clearing it puts the element back on air, the askText entry is trimmed, merged into the library and matched case-insensitively, Always live / Never show write `visible` + `clearImmune` + `ppMatch` together so the eye and the select can't disagree, and **the Program monitor obeys a binding after a Take while the builder preview deliberately ignores it, so a bound element can still be positioned** |
| `logo_layer_test` | Logo / Slogan layer and the generalised Layers row: every layer's button goes straight to air and back with no second Take and no TAKE left pending (probed on Scripture too), a logo rides untouched over a live verse and over another layer's clear, a new logo ships off air, an empty logo with no text and no media never rides on air, an image-only logo renders on Program, and F1/F2 *do* clear the logo — but **only by gating the render, never by writing `visible=false`** — so the layer re-arms itself on the next live slide, media included; no Logo button exists until a logo does, and deleting it retires that button while the stock layer buttons stay |
| `clear_screen_test` | a clear takes the whole SCREEN down, asserted type by type: F1 leaves the stage empty (the scripture reference list, the event list and the `PREVIOUSLY REFERENCED` title included), F2 spares only those two running lists, both clears are transient — the next live slide restores every element with nothing re-armed — and a text-less live slide is not a clear; on the no-background rig F1 and F2 read identically in the layers, so only the `presentation` field separates them, and **an all-off clear the app cannot attribute counts as a Clear Slide, so the list is left alone** — only a positively identified Clear All empties it; plus `clearImmune` riding a clock or name through F1 without exempting anything else, the reference list's own `clearOnAll:false` surviving F1 while the rest of the screen goes, the Logo row's `_clearOver` holding the logo up until the next live slide retires it, F5 / `_clearHist` dropping the list and title on demand without re-logging the verse ProPresenter still has live, the title staying hidden until the first scripture (a song lyric does not raise it), and a dead `/v1/status/layers` degrading to the text-mode reading instead of latching OBS blank |
| `copy_look_test` | the "Match other layers" paste: box shape, media and anim land exactly on the ticked layers only, text styles **map across element types by role** (`body`→`name`, `ref`→`title`), a `ticker` loop degrades to `none` on a QR code, content/geometry/name/`ppMatch`/`source.kind` are never copied, the copy buffer survives a `renderPanels()` rebuild, and the paste deep-clones so editing a pasted fill leaves the source and the other target alone |
| `local_media_test` | local-file media: the relay's `/media` endpoint over real HTTP — byte-exact serving with the real content type, `nosniff` and `Accept-Ranges`, the `file://` spelling of `src` served just as well, bounded/suffix/unsatisfiable `Range` (206 with `Content-Range`, 416), the extension allowlist (non-media 403 — never a generic file reader), cross-site and foreign-`Origin` 403, 404/400/directory refusals, no-script CSP on SVG — plus the console's two fields: a typed path stores the relay URL in `mediaSrc` while `mediaLocal` keeps the readable path, `boxDefaults` carries `mediaLocal` so import/export sanitize keeps it, an `.mp4` hidden behind the relay URL still renders as a `<video>`, **a `file://` paste in the web-URL field is rerouted through `/media` instead of reaching the renderer**, a later web URL clears the local link, and Remove clears src/type/path |
| `big_look_test` | the 9 MB-look regression against the REAL relay over HTTP: a look carrying embedded media (past the old 5 MB `/config` cap) is accepted, broadcast over SSE with `mediaSrc` intact, and served to an output that connects later, while a 600 MB body is still refused; **a full localStorage never stops a Take** — `lsSet` swallows `QuotaExceededError`, returns `false` and warns once, not per keystroke — plus `ltClearAll` forwarding `/v1/clear/layer/{layer}` for all 7 ProPresenter layers |
| `christmas_looks_test` | the Christmas look pack and its OBS scenes: every value in `looks/christmas/*.json` survives `parseGfx()` leaf by leaf (the importer silently drops unknown or wrong-typed fields, so a typo would ship factory colours), the committed JSON is exactly what `tools/build-christmas-looks.js` produces, every `@token` exists in the look's theme and the theme fonts match a `THEME_FONTS` entry, the extras (countdown, greeting, QR) ship off, each look renders on the output page, the framed looks' scripture plate is `frame.html`'s own `mode=plate` render (**stamped with a hash of `frame.html`, so a stale plate fails here** — rerun `tools/render-christmas-plates.js` then the look builder), laid out on the box it was cut from and docked on the bottom edge, plus the frame's badges, medallion speed and see-through well, and that the overlay pages' scripts parse |
| `packs_test` | the bundled packs, end to end: the relay's `/packs`, `/looks/<pack>/` and `/overlays/<pack>/` over real HTTP (byte-exact files, overlay pages served `sandbox allow-scripts` with no `allow-same-origin`, `medallion.js` still loading cross-site for them, and two dozen traversal / wrong-type / plate / manifest requests all 404), a missing or broken pack folder never failing the relay, the Christmas `pack.json` offering only values its pages accept (with text defaults equal to the pages' own, since the console leaves defaults out of the URL), and the console's **Seasonal packs** panel booted against a REAL relay: the URL it builds, choices that hide others, focus kept while typing, the start-time warning, Load (asks first, keeps `conn`), Add all (one folder, refreshed in place on a second run, the operator's own looks kept), the dead-relay and `file://` messages, and `package.json` shipping `looks/**` and `overlays/**`. |
| `mac_update_test` | the Mac app: `package.json` builds one universal, ad-hoc signed `.dmg` (hardened runtime off, the Windows DeckLink binary named only in `win.files` — `mac.files` would be packed alongside `build.files`, not instead of it — the 512px icon, a Local Network prompt that names ProPresenter) whose file name is the one `macupdate.js` looks for, and every module `main.js` loads is packaged; then `macupdate.js` against a local stand-in for github.com that behaves as the real one was measured to (`/releases/latest` answers with a redirect, the file host refuses HEAD): version order incl. pre-releases, the tag read off the redirect, a release with no `.dmg` read as up to date, errors and a hung server rejecting, a download that follows the redirect with climbing progress, re-uses a finished file, clears older ones and leaves nothing behind when cut off; the controller's banner states (checking → available → downloading → ready, quiet background failures, no download from `npm start`, one check at a time, Install opens the `.dmg` then quits, or says so and stays open); and the banner itself, Mac and Windows wording |
| `linked_graphics_test` | linked graphics, the layer cards, tabs and the bottom bar: `createElement`'s `attach` / `fit` / `lookFrom`; `cleanAttach` (one entry per target, at most 12, bad pictures and looks for non-targets dropped, a look's layout clamped and its local path stripped) and `attachSrcOk`; `sanitizeElements` remapping `attach[].to` through new ids and dropping a look whose type isn't its target's. On a real `createStage`: the target wears the look only while its owner is active, the first owner wins, a graphic attachment swaps only the background, the config is never written to. Against the REAL relay and Christmas pack (media.json answered with two fake bin files): a pack frame picked in a card's Graphic list, "+ Attach a lower third" pairing the scripture with `frame-santa.json`, switching the frame re-pairing it (a hand-picked look is kept), retargeting, detaching, the Look list, the inspector's wear note, folding groups, tabs, chips and bottom-bar tiles through Take, Off and an edit, and deleting a layer releasing its attachments; an older saved layer loads without Shrink to fit |

## The source-fallback rule (read before touching `setText` / `marqText`)

Every element ships with placeholder content (`John 3:16`, `Pastor Mike Reynolds`,
`Custom text`) in `d.content`. What may fall back to it is **per type**, and two of the
rules are counterintuitive:

- **Scripture / Reference / Text** — fall back only when Source is *Manual*. `manualContent(d)`
  returns `null` for live elements precisely so they can't. Never loosen this: a non-scripture
  slide legitimately yields `{ref:"", body:<slide text>}`, so an unguarded fallback paints
  *John 3:16 next to an announcement slide*.
- **Name** — asymmetric on purpose, via `nameFor()` / `titleFor()`. The **name** never falls
  back when live. The **title** does, because it doubles as a standing role label for
  one-line slides — but only when a live name exists, so a blank slide paints nothing.

**Both render paths need every rule.** `setText()` early-returns into `renderMarquee()` when
Motion is Ticker or Credits-Roll, so `marqText()` renders that DOM instead and needs the
identical logic. A fix applied to only one path is invisible until someone turns on a ticker —
that is exactly how the manual-Scripture-scrolls-only-diamonds bug survived v1.0.5.

## Adding a feature

1. Implement in `lt.html`.
2. Add assertions to the closest existing suite, or a new `test/<name>.js`
   (and add its name to the `suites` array in `test/run-all.js`). For on-air
   assertions use `test/_onair.js`, never raw `textContent`.
3. `npm test` must stay green before you bump the version: a new version merged to
   `main` releases itself (`.github/workflows/release.yml`).
4. A new suite **must** call `process.exit()` when it finishes. Loading `lt.html`
   in jsdom starts the app's `setInterval` timers, which hold Node's event loop
   open forever — one ad-hoc probe ran for 44 HOURS before anyone noticed.
   `run-all.js` now caps each suite at five minutes and reports a hang as a failure.
   Exit non-zero on failure and mark failed assertions `**FAIL**`; `run-all.js`
   checks for both. An `ERRORS:` line is optional, but if you print one it must say
   `none` (or `NONE`) when clean: any other value, even `ERRORS: []`, counts as FAILED.
5. `run-all.js` runs each suite in the lab (`test/_lab.js`), several side by side. There the
   suite and the app share a clock that stands still while there is work to do, so
   `await sleep(600)` means "once the app has had 600 ms with nothing else to do", on any
   computer. The page's script is read once and isn't in the page's text: a check on
   `document.body.textContent` sees what the page shows, not the code. One suite by itself:
   `node test/run-all.js designs`, or plain `node test/designs_test.js` without the lab.
