#!/usr/bin/env bash
# Checks a built Mac .dmg the way a church Mac will meet it, on a macOS CI runner:
#   1) the .dmg mounts and holds the app,
#   2) the app is universal (Apple Silicon + Intel) and its ad-hoc signature is intact;
#      a broken signature is what makes macOS call an app "damaged",
#   3) the Windows-only DeckLink binary was left out,
#   4) the ffmpeg it carries for "Download for ProPresenter" is universal, signed and runs
#      (and its Intel half under Rosetta), outside app.asar, with its licence beside it,
#   5) hot updates apply to it (its shell id is this checkout's), and a full update can
#      replace it in place: macupdate.js copies the app out of this .dmg and its swap
#      script puts it where an older copy was, signature intact,
#   6) the app starts, and its built-in server answers the console, the OBS output URL
#      and the Christmas pack, and turns a transparent clip into a HAP Alpha .mov; on Apple
#      Silicon runners with Rosetta, the Intel half is started too.
# Usage: tools/mac-smoke.sh release/Lower-Thirds-Engine-<version>-mac.dmg
set -euo pipefail

dmg="${1:?usage: tools/mac-smoke.sh path/to/app.dmg}"
want_version="$(node -p "require('./package.json').version")"
work="$(mktemp -d)"
mnt="$work/mnt"
pid=""

cleanup() {
  if [ -n "$pid" ]; then kill "$pid" 2>/dev/null || true; fi
  hdiutil detach "$mnt" -quiet 2>/dev/null || true
}
trap cleanup EXIT
fail() { echo "::error::$*"; exit 1; }

echo "== in-place update (macupdate.js): copy the app out of the .dmg, swap it in"
upd="$work/upd"; mkdir -p "$upd" "$work/swap/Applications"
staged="$(node -e '
  require("./macupdate").stageApp(process.argv[1], process.argv[2], { version: process.argv[3] })
    .then((p) => console.log(p), (e) => { console.error(e.message); process.exit(1); });' "$dmg" "$upd" "$want_version")" \
  || fail "stageApp could not copy the app out of the .dmg"
[ -d "$staged" ] || fail "stageApp gave no app ($staged)"
old_app="$work/swap/Applications/$(basename "$staged")"
mkdir -p "$old_app/Contents"
printf '<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundleShortVersionString</key><string>0.0.1</string></dict></plist>' > "$old_app/Contents/Info.plist"
swap_sh="$(node -e 'console.log(require("./macupdate").writeSwapScript(process.argv[1]))' "$upd")"
sleep 2 & waiting=$!
/bin/sh "$swap_sh" "$waiting" "$old_app" "$staged" no-open || fail "the swap script failed"
swapped="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$old_app/Contents/Info.plist")"
[ "$swapped" = "$want_version" ] || fail "after the swap the app says $swapped, not $want_version"
[ ! -e "$old_app.previous" ] || fail "the swap left the old copy behind"
[ ! -e "$staged" ] || fail "the staged copy is still there after the swap"
codesign --verify --deep --strict "$old_app" || fail "the swapped-in app's signature does not verify"
echo "swapped in $swapped; signature intact"
rm -rf "$work/swap" "$upd"

echo "== mount $dmg"
mkdir -p "$mnt"
hdiutil attach "$dmg" -nobrowse -readonly -mountpoint "$mnt" >/dev/null
app_src="$(find "$mnt" -maxdepth 1 -name '*.app' | head -1)"
[ -n "$app_src" ] || fail "no .app inside $dmg"
ls -la "$mnt"

# Run a copy, as dragging it to Applications would make.
app="$work/$(basename "$app_src")"
ditto "$app_src" "$app"
plist="$app/Contents/Info.plist"
exe="$app/Contents/MacOS/$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$plist")"
version="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$plist")"
echo "== $(basename "$app") $version"
[ "$version" = "$want_version" ] || fail "app says $version, package.json says $want_version"
/usr/libexec/PlistBuddy -c 'Print :NSLocalNetworkUsageDescription' "$plist" >/dev/null || fail "no Local Network usage text in Info.plist"

echo "== F1 / F2 handed on to ProPresenter (keypass.js): macOS runs the script (nothing is pressed)"
keys="$(node -e '
  const k = require("./keypass"), c = k.passCommand("F2", "darwin", true);
  require("child_process").execFile(c.cmd, c.args, { timeout: 30000 }, (e, o) => { if (e) { console.error(e.message); process.exit(1); } console.log(String(o).trim()); });')" \
  || fail "macOS would not run the key-press script"
[ "$keys" = "120,120" ] || fail "the key-press script made key '$keys', not F2 (120) down and up"

echo "== architectures"
archs="$(lipo -archs "$exe")"; echo "$archs"
[[ "$archs" == *arm64* && "$archs" == *x86_64* ]] || fail "not universal: $archs"

echo "== main executable UUID (its own, not the one every Electron app shares)"
# macOS Local Network privacy uses it to tell apps apart (tools/mac-unique-uuid.js)
want_uuids="$(node tools/mac-unique-uuid.js --expect "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$plist")")"
got_uuids="$(dwarfdump --uuid "$exe")"; echo "$got_uuids"
while read -r arch u; do
  grep -q "UUID: $u ($arch)" <<< "$got_uuids" || fail "the $arch executable doesn't carry its own UUID ($u)"
done <<< "$want_uuids"

echo "== signature"
codesign --verify --deep --strict --verbose=2 "$app" || fail "signature does not verify (macOS would call the app damaged)"
codesign -dv "$app" 2>&1 | grep -E '^(Signature|Identifier|Format)' || true
codesign -dv "$app" 2>&1 | grep -q 'Signature=adhoc' || fail "expected an ad-hoc signature"

echo "== contents"
if find "$app" -name 'macadam.node' | grep -q .; then fail "the Windows DeckLink binary was packaged"; fi
asar="$app/Contents/Resources/app.asar"
[ -f "$asar" ] || fail "no app.asar"
node -e 'console.log(require("@electron/asar").listPackage(process.argv[1]).join("\n"))' "$asar" > "$work/asar.txt"
for f in /main.js /macupdate.js /hotupdate.js /relay.js /lt.html /overlays/christmas/pack.json; do
  grep -qx "$f" "$work/asar.txt" || fail "app.asar is missing $f"
done
echo "app.asar: $(wc -l < "$work/asar.txt") entries"
if grep -qi ffmpeg "$work/asar.txt"; then fail "ffmpeg went into app.asar (it can't run from there)"; fi

echo "== hot updates apply to this build"
node tools/hot-bundle.js --verify "$asar" || fail "this app's shell id is not the one its hot updates name"

echo "== ffmpeg (Download for ProPresenter)"
ffdir="$app/Contents/Resources/ffmpeg"
ff="$ffdir/ffmpeg"
[ -x "$ff" ] || fail "no ffmpeg at Contents/Resources/ffmpeg/ffmpeg"
for f in LICENSE.txt SOURCE.txt; do [ -f "$ffdir/$f" ] || fail "no $f beside ffmpeg"; done
ffarchs="$(lipo -archs "$ff")"; echo "ffmpeg: $ffarchs, $(wc -c < "$ff") bytes"
[[ "$ffarchs" == *arm64* && "$ffarchs" == *x86_64* ]] || fail "ffmpeg is not universal: $ffarchs"
codesign --verify --strict --verbose=2 "$ff" || fail "ffmpeg's signature does not verify (Apple Silicon won't run it)"
# to files, then grep: under pipefail, `ffmpeg | grep -q` fails when grep stops reading early
"$ff" -hide_banner -encoders > "$work/ff-enc.txt" || fail "ffmpeg does not run"
"$ff" -hide_banner -decoders > "$work/ff-dec.txt" || fail "ffmpeg does not run"
grep -qE '^ *V[^ ]* +hap ' "$work/ff-enc.txt" || fail "ffmpeg has no HAP encoder"
grep -qE '^ *V[^ ]* +libvpx-vp9 ' "$work/ff-dec.txt" || fail "ffmpeg cannot read transparent VP9 (no libvpx)"
if [ "$(uname -m)" = "arm64" ] && arch -x86_64 /usr/bin/true 2>/dev/null; then
  arch -x86_64 "$ff" -hide_banner -version > "$work/ff-intel.txt" || fail "the Intel half of ffmpeg does not run"
  echo "ffmpeg's Intel half runs (Rosetta): $(head -1 "$work/ff-intel.txt")"
fi
echo "ok: ffmpeg is universal, signed, and has HAP + libvpx"

echo "== the NDI part"
nd="$app/Contents/Resources/ndi/ndi.node"
[ -f "$nd" ] || fail "no ndi.node at Contents/Resources/ndi"
ndarchs="$(lipo -archs "$nd")"; echo "ndi.node: $ndarchs"
[[ "$ndarchs" == *arm64* && "$ndarchs" == *x86_64* ]] || fail "ndi.node is not universal: $ndarchs"
codesign --verify --strict "$nd" || fail "ndi.node's signature does not verify"
if grep -qiE 'ndi\.node|fakendi' "$work/asar.txt"; then fail "the NDI part, or the pretend one of the tests, went into app.asar"; fi

# The app's relay converts a transparent clip (made with the same ffmpeg; $1 = seconds long,
# so each run converts a new one) and serves a HAP Alpha .mov.
pp_check() {
  local label="$1" secs="$2" clip="$work/pp-$1.webm" name st url=""
  "$ff" -hide_banner -loglevel error -nostdin -y -f lavfi -i "color=c=red@0.5:s=64x36:d=$secs:r=10,format=yuva420p" \
    -c:v libvpx-vp9 -pix_fmt yuva420p -auto-alt-ref 0 "$clip" || fail "ffmpeg could not make a test clip"
  name="$(curl -fsS -X POST --data-binary @"$clip" 'http://localhost:7777/bin/upload?ext=webm' | node -pe 'JSON.parse(require("fs").readFileSync(0, "utf8")).name')"
  for _ in $(seq 1 120); do
    st="$(curl -sS -X POST -H 'Content-Type: application/json' -d "{\"name\":\"$name\"}" http://localhost:7777/bin/pp || true)"
    case "$st" in *'"ready"'*) break ;; *'"waiting"'*|*'"working"'*) sleep 0.5 ;; *) fail "Download for ProPresenter ($label): $st" ;; esac
  done
  url="$(node -pe 'JSON.parse(process.argv[1]).url || ""' "$st")"
  [ -n "$url" ] || fail "Download for ProPresenter ($label) never finished: $st"
  curl -fsS -o "$work/pp-$label.mov" "http://localhost:7777$url" || fail "could not download the .mov ($label)"
  LC_ALL=C grep -aq Hap5 "$work/pp-$label.mov" || fail "the .mov is not HAP Alpha ($label)"
  echo "ok: Download for ProPresenter made a HAP Alpha .mov ($(wc -c < "$work/pp-$label.mov") bytes)"
}

run() {   # $1 = label, $2 = seconds to wait for it, rest = command prefix (e.g. arch -x86_64)
  local label="$1" wait="$2"; shift 2
  echo "== start ($label)"
  local t0=$SECONDS
  "$@" "$exe" > "$work/app-$label.log" 2>&1 &
  pid=$!
  local up=""
  for _ in $(seq 1 "$wait"); do
    if curl -fsS -o /dev/null http://localhost:7777/ 2>/dev/null; then up=1; break; fi
    kill -0 "$pid" 2>/dev/null || break
    sleep 1
  done
  if [ -z "$up" ]; then cat "$work/app-$label.log"; fail "the app ($label) never served http://localhost:7777/ (waited ${wait}s)"; fi
  echo "serving after $((SECONDS - t0))s"
  # Save, then grep: `curl | grep -q` fails under pipefail, because grep stops reading at
  # the first match and curl then reports a write error (23) on the 120 KB console page.
  curl -fsS -o "$work/console.html" http://localhost:7777/ || fail "console page did not answer"
  grep -qi '<html' "$work/console.html" || fail "console page is not HTML"
  curl -fsS -o /dev/null http://localhost:7777/output || fail "OBS output URL did not answer"
  curl -fsS -o "$work/packs.json" http://localhost:7777/packs || fail "/packs did not answer"
  grep -q '"christmas"' "$work/packs.json" || fail "/packs does not list the Christmas pack"
  curl -fsS -o /dev/null http://localhost:7777/overlays/christmas/frame.html || fail "Christmas frame scene did not answer"
  if [ "$label" = "native" ]; then pp_check "$label" 1; else pp_check "$label" 2; fi
  sleep 3   # let the window load; a crash shows up here
  kill -0 "$pid" 2>/dev/null || { cat "$work/app-$label.log"; fail "the app ($label) quit on its own"; }
  echo "ok: console, /output, /packs and the Christmas scenes answer"
  kill "$pid"; wait "$pid" 2>/dev/null || true; pid=""
  for _ in $(seq 1 20); do curl -fsS -o /dev/null http://localhost:7777/ 2>/dev/null || break; sleep 0.5; done
}

run native 90
# Rosetta translates the whole Electron framework the first time the Intel half starts:
# on a CI runner that takes a minute and a half or more (96s in one run, past 105s in the
# next), so it gets four minutes. Later starts on a real Mac are quick.
if [ "$(uname -m)" = "arm64" ] && arch -x86_64 /usr/bin/true 2>/dev/null; then
  run intel 240 arch -x86_64
else
  echo "(no Rosetta on this runner: skipped starting the Intel half)"
fi
echo "== Mac app OK"
