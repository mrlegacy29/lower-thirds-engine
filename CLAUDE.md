# Lower Thirds Engine — project guide (read me first)

This is a **desktop app** (Electron) wrapper around a single-file broadcast
graphics engine for ProPresenter 7 → OBS / ATEM. The engine itself is one HTML
file; Electron hosts it plus a tiny relay and adds auto-update.

## What each file is

| File | Role | Edit it? |
|------|------|----------|
| `lt.html` | **THE app.** All operator-console + OBS-output UI, rendering, ProPresenter polling, Take/Program logic, every element type and control. ~123 KB, single file (HTML + CSS + JS). | **Yes — this is where features live.** |
| `relay.js` | Tiny local HTTP server. Serves `lt.html` at `/` and `/output`, relays config console→OBS over SSE, proxies ProPresenter (kills CORS), and serves the bundled packs (`/packs`, `/looks/<pack>/*.json`, `/overlays/<pack>/*`, overlay pages sandboxed). Exports `start()` so Electron hosts it in-process; also runs standalone via `node relay.js`. | Rarely. It's stable. |
| `main.js` | Electron main process. Starts the relay in-process on port **7777**, opens the console window, wires `electron-updater` (GitHub Releases), builds the menu, and exposes the SDI IPC. | For app-shell behavior only. |
| `sdi.js` | **DeckLink fill + key output.** Renders `/output` in an offscreen window (BGRA, which is exactly DeckLink's keying format) and pumps it to the card via the optional `macadam` bridge, newest-frame-wins. Also computes the console's red/amber/green health lamp. Fail-soft: with no bridge/card it reports an actionable status and nothing else is affected. See `SDI-SETUP.md`. | Only for SDI/keying work. |
| `preload.js` | Injects the "Update available" banner into the page and bridges updater IPC. Keeps `lt.html` clean (banner only appears in the desktop app). | For update-UI tweaks. |
| `build/icon.ico` / `icon.png` | App icon. | Replace if you want different art. |
| `test/*.js` + `test/run-all.js` | 35 jsdom suites covering every control, clear-detection (F1/F2), media/motion, layering/dock, operator mode, take-state, glow/shape/bevel, source fallback across both render paths, the SDI surface, the shipped Christmas look pack, and the bundled-packs routes + console panel. | Add a suite when you add a feature. |
| `looks/christmas/*.json` | The Christmas looks, each in two tones: Classic (`<name>.json`) and the quieter Refined twin (`<name>-refined.json`). They ship in the app: the relay serves them and the console's **Seasonal packs** panel loads them into Preview or the presets (Graphics → Import also takes them). **Generated** by `tools/build-christmas-looks.js` — edit the script, rerun it, commit both. | Via the generator only. |
| `looks/christmas/plates/*.svg` | The framed looks' scripture-plate art, one per frame style and tone (`<style>.svg`, `<style>-refined.svg`). **Generated** by `tools/render-christmas-plates.js` (Playwright renders `frame.html?mode=plate`, and `&tone=refined`), stamped with a hash of `frame.html`, and embedded in the looks by the generator. | Via the render tool only. |
| `overlays/christmas/*.html` + `medallion.js` | Standalone OBS scenes (welcome/countdown, closing slate, snowfall layer, and `frame.html`: the edge border in twelve `style=`s, six of them the `ornaments` colourways; every scene also takes `tone=refined`, the quieter tone - a slim band with one trim, greenery in two corners, deeper panels; its colours in `frame.html`'s `REFINED_STYLES` - and Classic, the default, draws exactly as before; the `frame-*` / `*-framed` looks' scripture plate is cut from it). `medallion.js` draws the church's spinning Victory World Outreach medallion (WebGL, 2-D fallback) for the frame (`logo=` picks its spot, bottom-left by default; in a corner `badge=` sets it in a seal, wreath or poinsettia drawn in that style's own materials) and both slates; the HTML pages load it from their own folder. After editing `frame.html`, run `node tools/render-christmas-plates.js` then `node tools/build-christmas-looks.js` (the test fails on stale plates). The relay serves them at `http://localhost:7777/overlays/christmas/<page>` (as an opaque, sandboxed origin), and the console's **Seasonal packs** panel builds that OBS URL from `pack.json`, the scene manifest (each scene's choices, and the frame style → matching look map, with a `variant` table of Refined looks picked by the `tone` choice; `test/packs_test.js` checks it against the pages). They still work as local files. | Yes. |
| `.github/workflows/release.yml` | When `main` gets a `package.json` version that has no published release yet (or on a `v*` tag push): install → test → build Windows installer → publish GitHub Release `v<version>`. So **bumping the version and merging to `main` ships it** — no tag needed (a cloud session can't create tags or releases; this way it never has to). | Rarely. |

## Architecture in one paragraph

`lt.html` runs in two modes, decided by the URL: **Console** (the operator UI,
served at `/`) and **Output** (a transparent 1920×1080 layer for OBS, served at
`/output`). The operator edits **Preview**, hits **Take**, which copies Preview→
**Program** and POSTs Program to `relay.js`; the Output page is subscribed to the
relay over SSE, so OBS updates without ever changing its URL. Both pages poll
ProPresenter (through the relay's `/pp` proxy) for the live slide + layer status.
Electron simply hosts the relay and the Console window in one app, and checks
GitHub for updates.

## Golden rules

1. **Features go in `lt.html`.** It must keep working as a plain file in a
   browser and in OBS — so never hard-depend on Electron there. Anything
   Electron-only (like the updater) is detected at runtime (`window.ltDesktop`).
2. **The OBS URL is sacred:** `http://localhost:7777/output`. Don't change the
   port without a reason; if you must, update `PORT` in both `main.js` and
   `relay.js` and tell the user to re-point OBS.
3. **Always run `npm test` before building or releasing.** `run-all.js`
   syntax-checks `lt.html` and runs all 35 suites. Green = safe to ship.
4. **One source of truth.** There's no build step for `lt.html`; it ships as-is.

## Common commands

```bash
npm install      # first time (pulls electron + electron-builder + updater)
npm test         # syntax-check lt.html + run all 35 suites  (MUST be green)
npm start        # run the desktop app locally (dev)
npm run dist     # build a Windows installer locally, no publish  -> release/
npm run release  # build + publish to GitHub Releases (needs GH_TOKEN)
```

See `CLAUDE_CODE_TASKS.md` for the finalize + first-release checklist and the
"ship an update" loop.
