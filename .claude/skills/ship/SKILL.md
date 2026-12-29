---
name: ship
description: Test and release Adapt Trainer. Use whenever a change to src/, index.html, sw.js, the manifest or the icons is ready to go live, or when asked to test, deploy, publish or push this app.
---

# Test and ship Adapt Trainer

Read `AGENTS.md` first; its rules override anything here.

1. **Before editing**, run `npm ci && npm run build` and `git diff --stat bundle.js`.
   The bundle must be unchanged. If it isn't, find out why before going on.
2. **Edit `src/` only.** Training math goes in `src/progression.js` with a unit
   test; anything a person taps gets a check in `tests/ui.test.mjs`.
3. **Bump `VERSION` in `sw.js`** once per release if any cached file changed.
4. **Run `npm test`.** It rebuilds `bundle.js`, then runs the unit tests and
   drives the built app in Chromium. If Playwright is missing:
   `npm i --no-save playwright && npx playwright install chromium`.
   Never weaken a check to get it passing.
5. **Look at it.** `SHOTS=<existing dir> npm test` saves light and dark
   screenshots of every tab. Open the ones the change touches.
6. **Update the docs**: `README.md` for user-visible behaviour, `AGENTS.md` for
   new rules or storage keys, and a dated entry at the top of `PROJECT.md`.
7. **Commit** source and `bundle.js` together. Merge to `main` fast-forward
   only, and only when the owner asked for the change to go live.
8. **Confirm the deploy.** `main` publishes through the "pages build and
   deployment" Actions run. Check that the run for your exact commit succeeded
   before saying it's live.
