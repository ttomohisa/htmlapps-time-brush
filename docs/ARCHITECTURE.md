# Architecture

## Overview

The repository separates editable source from the release artifact:

```text
app.config.json              Product metadata
APP_SPEC.md                  Product behavior and acceptance contract
dependencies.json            Exact npm packages, assets, and update policy
dependencies.lock.json       Committed tarball SHA-256 lock
components/                   Reusable source snippets copied/adapted into apps
src/index.template.html      Editable application source
src/sample/                  Lakeside artwork and frame layout
build-standalone.ps1         Dependency lock verification, embed, and build
scripts/check-dependency-updates.ps1  Update discovery/reporting
scripts/update-dependency.ps1          Reviewed upgrade helper
scripts/verify-standalone.ps1 Static release checks
time-brush.html              Generated repository-root copy of the readable artifact
dist/index.html              Generated readable release artifact
dist/index.self-extract.html Generated gzip self-extracting artifact
dist/build-size-report.json    Generated size and embedded-asset storage report
```

`dist/index.html`, `dist/index.self-extract.html`, and the repository-root readable copy are generated and must not be edited manually. The root copy is named from `app.config.json` `repository.name`, with a leading `htmlapps-` removed, and must remain byte-for-byte identical to `dist/index.html`.


## Time Brush editor

A source owns an abort controller, a generation, requested and decoded times in centiseconds, two decoded canvases and the filmstrip. Only one HTML video element seeks at a time. The decoder finishes a requested base frame, any pending inactive areas and the current area before advancing the thumbnail queue. After a seek, the area identity and requested time must still match the outstanding request. Switching the active area never cancels a different area's pending time change. Replacement disposes of the old source. An edit revision also protects asynchronous PNG encoding within a single source.

Some decoders signal `seeked` while the previous frame can still be drawn. Where supported, the editor subscribes to `requestVideoFrameCallback` so the hidden, paused video retains its current picture and supplies the presentation time. For positions between frame starts, it checks the reported `VideoFrame` interval when available and releases the probe immediately. With no timing data it allows a paint cycle for the new picture. Source replacement cancels the subscription and any wait. A short timeout covers suspended animation callbacks and gaps in the media timeline. The initial decode also checks for nonempty alpha so black footage stays valid.

When a decoder supplies timestamps without durations, a backward seek may leave the previous picture on screen indefinitely. The editor compares the timestamps before and after the seek because they may have a fixed offset from the source timeline. If the timestamp stays unchanged, the editor seeks once to a nearby position and returns to the exact request. Adjacent requests can legitimately share a frame, so the retry is bounded.

Use browser-oriented intrinsic dimensions to fit a 1,920 px long edge. The displayed canvas is contained inside the stage. Client positions are transformed by its own bounding rectangle to output coordinates, including when a close-up shares the stage.

The ordered list of areas is independent of the current time control. Each area owns its number, time, feather radius, x/y offset and a sequence of vector strokes. The last 50 selection edits hold references to the before and after strokes and the original index, so undo restores both the stacking order and the area's own settings. An erased or removed area releases its cropped pixels. Tapping with Box checks visible number labels first, then the masks from top to bottom, including holes.

The editor replays one area's strokes into a shared mask. Pixel reads and a separable blur of the mask alpha are limited to the bounds of the painted strokes plus a margin for feathering. Alignment uses coarse-to-fine comparisons of texture outside that mask. The second full-size decoded frame is reused across areas. A cropped tile for each area contains its masked pixels plus the feather margin and is invalidated by changes to the time, offset, radius or strokes. The compositor draws these tiles in creation order over the base. Only the output canvas is encoded. Numbered guides, the keyboard cursor and comparison are separate display operations.

## Filmstrip and close-ups

The full timeline has up to nine thumbnails. Its crops follow the active area bounds and are recomputed from cached small frames. The ±1 sec view retains this overview and replaces the visible strip with up to 25 small crops. Its fixed center belongs to the active target. The slider covers the center plus or minus 100 centiseconds, limited to valid times. Recenter, switching targets and stepping outside the interval set a new center. A short clip uses finer spacing. Each candidate time appears once. For a file the last requested time is strictly before its duration, including when the duration is an exact centisecond.

The detail canvas draws the current source with context around the mask bounds. Subtract the area's translation to find the corresponding source pixels. Compare uses the unshifted base. A thumbnail is drawn directly into its small canvas, so a full-size frame per candidate is unnecessary. The detail canvas, frame controls and guides never enter the output.

The active target can use a decoded frame immediately. When the user scrolls the filmstrip, the visible thumbnails take priority in the same serial decoder. Each asynchronous thumbnail checks both the live source and the current interval object. A completed crop can move to a new interval if the time, area, strokes and alignment match. Release the other canvases on interval change, close or source replacement. An unavailable thumbnail leaves its timestamp selectable.

## Five-second sample

The builder puts the [three local WebP images](../src/sample/README.md) in the sample field of the existing asset bundle. It records their sizes separately from npm dependencies. The source generation guards asynchronous image decoding. The browser can open a local video even if sample decoding fails.

The same time-based Canvas 2D function supplies editing frames, filmstrip thumbnails and playback. The landscape stays fixed. The cat uses a sheet of rendered poses, and the bus position and wheel rotation share a distance. Shimmer and petals depend on the requested time, making backward seeks repeatable.

During playback a separate canvas covers the editor. The animation uses elapsed time, skipping frames on slower displays. Stopping cancels the frame callback and releases that canvas buffer. Playback never writes to the edit history, frame cache or export canvas.

## Reusable component layer

The editor adapts the file picker, export controls, progress feedback, generation guard, segmented controls and mobile page bar from [components](../components/README.md). It uses the shared confirmation dialog for discarding an edit and the Undo toast for removing an area. The components are source snippets, with no additional runtime imports.

## Build pipeline

1. Read `app.config.json`, `dependencies.json`, and `dependencies.lock.json`.
2. Require one matching lock entry for every configured dependency.
3. Resolve each exact npm version through the npm registry when it is not already cached.
4. Verify the tarball SHA-256 against the committed lock before embedding anything.
5. Cache and extract each tarball.
6. Validate the package's own version.
7. Read only the explicitly listed asset files.
8. Calculate SHA-256 hashes for the original npm assets. Read the three application images from `src/sample/`.
9. Optionally gzip each declared asset (`gzip` / `auto`), then Base64-encode the stored bytes exactly once.
10. Embed the asset bundle JSON directly, avoiding a second Base64 wrapper around the whole bundle.
11. Replace the three source placeholders exactly once.
12. Write and verify `dist/index.html`, then copy it byte-for-byte to the repository root using `repository.name` with a leading `htmlapps-` removed.
13. Gzip that HTML, embed it into a small ASCII-only native `DecompressionStream` loader, inherit the readable HTML favicon, and write `dist/index.self-extract.html`.
14. Verify that the loader stays ASCII-only and embedded-only, the favicon matches the readable HTML, and the gzip payload restores byte-for-byte.
15. Write manifests, `build-size-report.json`, and `dist/.nojekyll`; emit warning-only size-budget messages when configured thresholds are exceeded.
16. Reject the declared unresolved build placeholders and common external runtime resource references.

## Dependency maintenance lifecycle

The runtime build stays deterministic while release discovery remains separate from source changes:

1. `scripts/check-dependency-updates.ps1` reads update policies and queries npm for newer versions.
2. `.github/workflows/dependency-updates.yml` runs weekly and creates/refreshes one open maintenance Issue when updates exist.
3. No dependency source file is changed by the scheduled workflow.
4. A human reviews release notes and chooses whether to run `scripts/update-dependency.ps1`.
5. The update helper refreshes the selected lock entry, verifies declared asset paths, runs the standalone build, and rolls config/lock files back if the process fails.

The update checker is a repository-maintenance network operation. It does not run inside the distributed browser app and does not weaken the app's runtime `connect-src 'none'` boundary.

## Build placeholders

The source template contains exactly one of each data placeholder:

- `__APP_CONFIG_JSON__`
- `__BUILD_MANIFEST_JSON__`
- `__EMBEDDED_ASSET_BUNDLE_JSON__`

The build manifest supplies the UTC timestamp, repository link and `LICENSE` text. For bundled dependencies it also carries package details from `dependencies.json` and redistribution notices from `THIRD_PARTY_NOTICES.md`, excluding the starter block marked `TEMPLATE:BEGIN` / `TEMPLATE:END`. Both HTML variants can display this information without fetching files at runtime.

`__APP_ICON_DATA_URI__` intentionally appears exactly twice: once for the browser favicon and once for the upper-left application brand icon. The builder reads `assets/favicon.svg` once and substitutes the same Base64 data URI into both locations; the standalone verifier rejects mismatched icon payloads.

Do not rename or duplicate these placeholders without changing the builder and verifier. Other runtime identifiers that happen to use a `__NAME__` convention are allowed and must not be rejected as build placeholders.

## Embedded asset API

The generated page exposes `window.StandaloneAssets`:

```js
StandaloneAssets.list();
StandaloneAssets.has('library-id', 'asset-key');
StandaloneAssets.bytes('library-id', 'asset-key'); // uncompressed only
await StandaloneAssets.bytesAsync('library-id', 'asset-key'); // compressed or uncompressed
StandaloneAssets.text('library-id', 'asset-key'); // uncompressed only
await StandaloneAssets.textAsync('library-id', 'asset-key');
StandaloneAssets.blobUrl('library-id', 'asset-key'); // uncompressed only
await StandaloneAssets.blobUrlAsync('library-id', 'asset-key');
await StandaloneAssets.loadClassicScript('library-id', 'main', 'ExpectedGlobal');
const module = await StandaloneAssets.importModule('library-id', 'main');
```

Blob URLs are revoked after script/module loading and on page exit. Gzip assets are expanded with native `DecompressionStream` and cached in memory after first use.

### Important limitation

`importModule` does not rewrite relative imports inside a module. Choose a self-contained browser bundle, list every required file and implement a package-specific loader, or bundle the library before embedding.

## Runtime security boundary

The default Content Security Policy blocks ordinary fetch/XHR/WebSocket-style runtime connections with `connect-src 'none'`. It also blocks frames, objects, forms, and external base URLs. Inline CSS and JavaScript are allowed because the release is intentionally one HTML document. Embedded scripts and workers may be loaded through `blob:` URLs. Time Brush uses no WebRTC or server communication.

Static scanning is a guardrail, not a proof. Browser developer tools should still be used to verify that the generated app makes no unexpected request.

## Large applications

Keep source in one HTML while it remains understandable. When an app grows substantially, development files may be split under `src/` and assembled by the build script. Preserve these properties:

- Two generated one-file release variants.
- Pinned and auditable dependencies.
- No runtime external resource.
- Clear state ownership.
- A build that fails on missing input.

## Release and component verification

The PR and release workflows run Time Brush layout and editing checks through the existing browser entry points, together with the shared component tests. See [offline verification](../VERIFY_OFFLINE.md) for media fixtures and the manual device checks.
