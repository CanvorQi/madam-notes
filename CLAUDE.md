# Madam Notes

Turkish-language note-taking PWA with a smart mode that tidies typed text and converts handwriting to clean text. Pure HTML/CSS/JS, no build step, no dependencies.

## Run / test
- Run: any static server in the project root (service worker needs a server, not `file://`).
- Test: `node --test` (Node only; no packages). `VERBOSE=1` prints every misread handwriting line.

## Structure
- `js/tidy.js` text rules (`Tidy.run(text, opts)`); output must be idempotent. Be conservative: never alter ambiguous numbers, URLs or code.
- `js/recognizer.js` handwriting recognizer; glyph templates `T` live in a frame with cap top y=0, baseline y=100, x-height y=45.
- `js/ink.js` canvas (virtual page at least 1000 units wide, grows with the editor); `js/store.js` IndexedDB notes + `madamnt_*` prefs; `js/export.js` TXT/PDF writer; `js/app.js` hash router and pages.

## Rules
- UI text in Turkish; escape user text with `esc()` before `innerHTML`.
- Ink strokes and items are treated as immutable (undo keeps references); replace, never mutate.
- New shipped file → add to `index.html` and `APP_SHELL` in `sw.js`. After changing any shipped file, bump `CACHE_NAME`.
