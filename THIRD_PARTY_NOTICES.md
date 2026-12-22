# Third-Party Notices

This project vendors third-party JavaScript libraries under `assets/vendor/`.

## Included Dependencies

### Yjs (with lib0 and y-indexeddb)
- Package: `yjs` 13.6, built together with `lib0` and `y-indexeddb` (the same build Score Keeper uses)
- Upstream: https://github.com/yjs/yjs, https://github.com/dmonad/lib0, https://github.com/yjs/y-indexeddb
- Vendored file: `assets/vendor/yjs-bundle.min.js` (copied from the pbefocus.com repo by `scripts/sync-teams.mjs` there)
- License: MIT (`licenses/yjs/LICENSE`, `licenses/lib0/LICENSE`, `licenses/y-indexeddb/LICENSE`)
- Used for: the team and block list shared with the other PBEfocus.com sites, loaded after the app starts

### JSZip
- Package: `jszip`
- Version: `3.10.1`
- Upstream: https://github.com/Stuk/jszip
- Vendored file: `assets/vendor/jszip.min.js`
- License expression: `MIT OR GPL-3.0-or-later`
- Project usage in this repository: MIT terms
- License text: `licenses/jszip/LICENSE.markdown`

### PptxGenJS
- Package: `pptxgenjs`
- Version: `3.12.0`
- Upstream: https://github.com/gitbrent/PptxGenJS
- Vendored file: `assets/vendor/pptxgen.min.js`
- License: `MIT`
- License text: `licenses/pptxgenjs/LICENSE`

### compromise
- Package: `compromise`
- Version: `14.14.3`
- Upstream: https://github.com/spencermountain/compromise
- Vendored file: `assets/vendor/compromise.min.js`
- License: `MIT`
- License text: `licenses/compromise/LICENSE`

## Notes

- The license files in `licenses/` are copied from the exact package versions listed above.
- If these dependencies are upgraded, update this notices file and refresh the corresponding license files.
