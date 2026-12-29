---
name: ship
description: Test, release and confirm a new version of Lower Thirds Engine. Use when the user asks to ship, deploy, release or push out the current work.
argument-hint: "[version, optional]"
---

# Ship a version

Merging a new `version` to `main` publishes it to every installed copy, so each check comes
before the merge. Ship only when the user asked for it, in this conversation or in their own
standing instructions.

1. **Start clean.** `git fetch origin`. Work on a branch made from `origin/main`, never on `main`
   itself. Run `git status` and leave out anything that isn't part of this work.

2. **Test.** `npm test`. On a Mac `sdi_test` fails (a Windows-only file); see `HANDOFF.md` for
   the others known there. Any other failure stops here until it is fixed. A new feature brings
   its own suite, registered in `test/run-all.js`.

3. **Check the diff** (`git diff origin/main`):
   - no setup code, sync code, Supabase address or key;
   - `lt.html` still has only CRLF line endings (the check is in `HANDOFF.md`);
   - which kind of update it is. This prints nothing for a restart; a file name means a full
     install, so look at why:

     ```bash
     git diff --name-only origin/main -- main.js preload.js sdi.js macupdate.js displays.js keypass.js hotupdate.js
     ```

     A changed dependency or Electron version in `package.json` is a full install too.

4. **Version.** Use the one given, else the next patch for fixes or the next minor for features.
   Work that changes nothing in the app (docs, tests) keeps its version: skip steps 4, 7 and 8.

   ```bash
   npm version <version> --no-git-tag-version
   ```

   Update `README.md` and `CLAUDE.md` where the behaviour they describe changed.

5. **Pull request.** Commit with explicit paths, push the branch, then `gh pr create --draft
   --base main`. Say what changed for the operator, and what was not tested on real equipment.

6. **Wait for the checks**, about 10 minutes (once the commit is on `main` as it was tested,
   the release publishes those very files, in a few minutes more):

   ```bash
   gh pr checks <number> --watch
   ```

   Red: read the log (`gh run view <run> --log-failed`), fix the cause, push again. Never skip a
   test; re-run a job once at most.
   Green: merge exactly what was tested.

   ```bash
   gh pr ready <number>
   ```

   ```bash
   gh pr merge <number> --squash --match-head-commit <sha>
   ```

7. **Watch the release**, another 15 to 20 minutes:

   ```bash
   gh run list --workflow release.yml --branch main --limit 1
   ```

   ```bash
   gh run watch <run> --exit-status
   ```

8. **Confirm its files.** `gh release view v<version> --json isDraft,assets --jq '.isDraft, .assets[].name'`
   must show `false`, the `.exe`, its `.blockmap`, `latest.yml`, the `-mac.dmg`, `lt-hot.json` and
   `lt-hot-<version>.bin`. No `.dmg` means the Mac build failed: Windows still shipped, and Macs
   stay on the old version until the next release. Say so.

9. **Tell the user** in plain words: the version, whether it is "Restart now" or a full install,
   what changed, and what to try on the real ProPresenter and OBS.
