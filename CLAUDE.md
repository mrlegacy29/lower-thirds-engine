# Lower Thirds Engine — project guide (read me first)

This is a **desktop app** (Electron) wrapper around a single-file broadcast
graphics engine for ProPresenter 7 → OBS / ATEM. The engine itself is one HTML
file; Electron hosts it plus a tiny relay and adds auto-update.

## What each file is

| File | Role | Edit it? |
|------|------|----------|
| `lt.html` | **THE app.** All operator-console + OBS-output UI, rendering, ProPresenter polling, Take/Program logic, every element type and control, **linked graphics** (an element's `attach` list: while that layer is on air, the layers it names wear the look or graphic picked for them; applied at render time in `createStage`, never written onto the target; the pairing of a pack frame with its look comes from the pack's `pack.json`), **Shrink to fit** (`fit`, in `makeElRenderer`'s `fitText`), the side panel's tabs (`SEC_TAB`) and layer cards, and **Cloud sync** (`createCloudSync`: the preset library + ProPresenter label list live in a Supabase database, reached over plain REST with a pasted setup code - no login - so every PC with that code has the same presets; console only, works offline from localStorage). Single file (HTML + CSS + JS). | **Yes — this is where features live.** |
| `supabase/lt-sync.sql` | The Cloud sync storage: three `lt_` tables (`lt_library` per library, `lt_media` images by content hash, `lt_library_history` last 40 versions) that the API can't touch directly, and the `lt_sync_*` / `lt_media_*` functions the console calls with the sync code (compare-and-set on `rev`). The Media bin's files live in Storage: bucket `lt-media` (private, `<library id>/<sha256>.<ext>[.pN]`, read/insert only with the library's sync code in an `x-lt-code` header, checked by `lt_bin_ok()` in the two `lt_media_bin_*` policies; no update or delete) and `lt-packs` (public, the seasonal packs' rendered stills/videos at `<pack>/<sha256>.<ext>`); `lt_bin_have()` says which files a library already has. `lt_library_key()` (SQL editor only) makes a library or replaces its code and returns the setup code. Adds only `lt_` objects, so it can share a project with another app (the church's does: never touch anything in it that isn't `lt_`). Apply with plain SQL, not a migration. Safe to re-run. **Never commit a setup code.** | When the sync's storage changes. |
| `relay.js` | Tiny local HTTP server. Serves `lt.html` at `/` and `/output`, relays config console→OBS over SSE, proxies ProPresenter (kills CORS), and serves the bundled packs (`/packs`, `/looks/<pack>/*.json`, `/overlays/<pack>/*`, overlay pages sandboxed). Exports `start()` so Electron hosts it in-process; also runs standalone via `node relay.js`. | Rarely. It's stable. |
| `mediabin.js` | **The Media bin's file store**, mounted by the relay at `/bin`. A content-addressed folder (`<sha256>.<ext>`, in the app's data folder, `media-bin`): upload (hashed while streaming), list, serve with Range and a save-as name, delete, a streamed `.zip` of bin files + pack looks (`/bin/zip`), and the cloud transfer (`/bin/push`, `/bin/pull`): whole files, or 32 MB numbered parts, to and from Supabase Storage, checked against the hash. **Download for ProPresenter** (`/bin/pp`): converts a bin WebM to a HAP Alpha `.mov` with ffmpeg (one job at a time, progress polled, the last 4 kept in `media-bin/propresenter/`); ffmpeg is the one `main.js` passes, else `LT_FFMPEG`, else `vendor/ffmpeg/<platform>/`, and with none `GET /bin/pp` says why. Every route is same-site only (the relay's `proxyAllowed`). The bin's *list* (folders, names, favourites) lives in `lt.html` (`binIdx`) and rides in the Cloud sync document as `bin`. | For bin storage/transfer. |
| `main.js` | Electron main process. Starts the relay in-process on port **7777**, opens the console window, wires `electron-updater` (GitHub Releases; Windows only, a Mac goes through `macupdate.js`), builds the menu, exposes the SDI IPC, and hands the relay the bundled ffmpeg (`resources/ffmpeg/`). | For app-shell behavior only. |
| `macupdate.js` | **Mac updates.** The Mac build is ad-hoc signed (no Apple Developer ID), and electron-updater can't install an update for that. This module checks github.com for a newer release that has a `-mac.dmg` and downloads it into the app's support folder. Its Install opens the `.dmg` and quits the app, and the operator drags the new copy onto Applications. Plain Node with Electron passed in, so `test/mac_update_test.js` drives all of it. | For Mac update behavior. |
| `sdi.js` | **DeckLink fill + key output.** Renders `/output` in an offscreen window (BGRA, which is exactly DeckLink's keying format) and pumps it to the card via the optional `macadam` bridge, newest-frame-wins. Also computes the console's red/amber/green health lamp. Fail-soft: with no bridge/card it reports an actionable status and nothing else is affected. See `SDI-SETUP.md`. | Only for SDI/keying work. |
| `preload.js` | Injects the "Update available" banner into the page and bridges updater IPC. Keeps `lt.html` clean (banner only appears in the desktop app). | For update-UI tweaks. |
| `build/icon.ico` / `icon.png` | App icon. | Replace if you want different art. |
| `test/*.js` + `test/run-all.js` | 40 suites (mostly jsdom) covering every control, clear-detection (F1/F2), media/motion, layering/dock, operator mode, take-state, glow/shape/bevel, source fallback across both render paths, the SDI surface, the shipped Christmas look pack, the bundled-packs routes + console panel, the Mac build settings + update flow, Cloud sync (two consoles against a fake of the `lt_` functions), and the Media bin (`media_bin_test`: the relay store, zips and the part-wise cloud transfer over real HTTP; the list's merge; two consoles sharing a bin), Linked graphics (`linked_graphics_test`: a frame layer's attached lower thirds, the model, the renderer on a real stage, and the layer cards, tabs and bottom-bar tiles against the real relay and Christmas pack), and Download for ProPresenter (`propresenter_export_test`: real ffmpeg makes a real HAP Alpha `.mov`, the console's menus, the packaging; skips without an ffmpeg unless `LT_REQUIRE_FFMPEG=1`, as CI sets). | Add a suite when you add a feature. |
| `looks/christmas/*.json` | The Christmas looks, each in two tones: Classic (`<name>.json`) and the quieter Refined twin (`<name>-refined.json`). They ship in the app: the relay serves them and the console's **Seasonal packs** panel loads them into Preview or the presets (Graphics → Import also takes them). **Generated** by `tools/build-christmas-looks.js` — edit the script, rerun it, commit both. | Via the generator only. |
| `looks/christmas/plates/*.svg` | The framed looks' scripture-plate art, one per frame style and tone (`<style>.svg`, `<style>-refined.svg`). **Generated** by `tools/render-christmas-plates.js` (Playwright renders `frame.html?mode=plate`, and `&tone=refined`), stamped with a hash of `frame.html`, and embedded in the looks by the generator. | Via the render tool only. |
| `overlays/christmas/*.html` + `medallion.js` | Standalone OBS scenes (welcome/countdown, closing slate, snowfall layer, and `frame.html`: the edge border in twelve `style=`s, six of them the `ornaments` colourways; every scene also takes `tone=refined`, the quieter tone - a slim band with one trim, greenery in two corners, deeper panels; its colours in `frame.html`'s `REFINED_STYLES` - and Classic, the default, draws exactly as before; the `frame-*` / `*-framed` looks' scripture plate is cut from it). `medallion.js` draws the church's spinning Victory World Outreach medallion (WebGL, 2-D fallback) for the frame (`logo=` picks its spot, bottom-left by default; in a corner `badge=` sets it in a seal, wreath or poinsettia drawn in that style's own materials) and both slates; the HTML pages load it from their own folder. After editing `frame.html`, run `node tools/render-christmas-plates.js` then `node tools/build-christmas-looks.js` (the test fails on stale plates). The relay serves them at `http://localhost:7777/overlays/christmas/<page>` (as an opaque, sandboxed origin), and the console's **Seasonal packs** panel builds that OBS URL from `pack.json`, the scene manifest (each scene's choices, and the frame style → matching look map, with a `variant` table of Refined looks picked by the `tone` choice; `test/packs_test.js` checks it against the pages). They still work as local files. `media.json` + `thumbs/` list the pack's downloadable stills and videos (the files themselves are in the `lt-packs` bucket, not in git); **generated** by `tools/render-christmas-media.js` (Playwright on a virtual clock + ffmpeg), which also writes the files to `media-out/` for upload. | Yes. |
| `.github/workflows/release.yml` | When `main` gets a `package.json` version that has no published release yet (or on a `v*` tag push): test → build the Windows installer and the Mac `.dmg` (in parallel) → publish GitHub Release `v<version>` with both. So **bumping the version and merging to `main` ships it** — no tag needed (a cloud session can't create tags or releases; this way it never has to). Windows ships even if the Mac build fails. | Rarely. |
| `.github/workflows/build.yml` + `tools/mac-smoke.sh` | Every PR into `main`: run the suites and build the installer on Windows; build the Mac `.dmg`, then `mac-smoke.sh` mounts it, checks it is universal and its ad-hoc signature verifies, starts it (and its Intel half under Rosetta) and asks its server for the console, `/output` and the Christmas pack, and checks the bundled ffmpeg (universal, signed, has HAP) by having the app make a HAP Alpha `.mov` natively and under Rosetta. Windows checks the installer's ffmpeg too, and that none landed in `app.asar`. The `.dmg` is kept as the run's artifact for trying on a real Mac. | When the build changes. |
| `tools/fetch-ffmpeg.js` + `tools/ffmpeg-GPLv3.txt` | Puts the pinned ffmpeg for **Download for ProPresenter** in `vendor/ffmpeg/<win\|mac>/` (git-ignored; downloads cached in `.cache/ffmpeg/`): Gyan's 9.1 full build on Windows (the essentials build has no HAP), Martin Riedl's 9.1 arm64 + x86_64 joined with `lipo` on a Mac, each checked against its SHA-256, with the GPL v3 licence and where to get the source beside it. `npm run dist` / `dist:mac` / `release` run it first; electron-builder copies the folder to `resources/ffmpeg/` (`extraResources`, kept out of `app.asar`). About +64 MB per installer. **Never commit `vendor/ffmpeg/`.** | To move to a newer ffmpeg (new URL + SHA-256). |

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
   syntax-checks `lt.html` and runs all 40 suites. Green = safe to ship.
4. **One source of truth.** There's no build step for `lt.html`; it ships as-is.

## Common commands

```bash
npm install      # first time (pulls electron + electron-builder + updater)
npm test         # syntax-check lt.html + run all 40 suites  (MUST be green)
npm start        # run the desktop app locally (dev)
npm run dist     # build a Windows installer locally, no publish  -> release/
npm run dist:mac # build the Mac .dmg (needs a Mac), no publish   -> release/
npm run release  # build + publish to GitHub Releases (needs GH_TOKEN)
```

See `CLAUDE_CODE_TASKS.md` for the finalize + first-release checklist and the
"ship an update" loop.
