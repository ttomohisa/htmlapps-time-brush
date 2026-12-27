# Verify Time Brush

Run the PowerShell preflight and repository check in the [README](README.md). The check builds both editions, compares the root copy with the readable HTML and verifies that the ASCII self-extract loader restores the same bytes.

## Browser checks

Use Node.js 24 and the same Playwright version as the workflows. Browser tooling is for development only. Run from the repository root in PowerShell.

```powershell
npm install --no-save --no-package-lock --ignore-scripts --no-audit --no-fund playwright@1.58.2
npx playwright install chromium firefox webkit
node --test tests/release.test.cjs tests/webrtc-scan-guide.test.mjs tests/webrtc-camera.test.mjs tests/webrtc-lifecycle.test.mjs tests/component-contracts.test.cjs tests/preview-cleanup.test.cjs tests/preview-browser.test.cjs
foreach ($engine in @('chromium','firefox','webkit')) {
  $env:BK_BROWSER = $engine
  node tests/starter-layout.browser.cjs
  node tests/starter-behavior.browser.cjs
  node tests/components.browser.cjs
}
```

The two starter-named entry points now exercise Time Brush. The layout check uses the readable and self-extracting HTML over `file://`. The workflow check also uses an ephemeral loopback HTTP server to exercise language storage across reloads and detect requests after the initial HTML load. Synthetic media is in `tests/fixtures/`. To regenerate it, use FFmpeg 7 with libvpx and libx264 and run `node tests/fixtures/generate.cjs`.

If a geometry clip fails to load, the test requires an independent native video element to report a decode or format error and checks the app's recovery controls. Windows WebKit can claim support for both codecs and still reject the files. Both validation workflows therefore also open their generated artifacts on Ubuntu WebKit with `BK_REQUIRE_ALL_MEDIA=1`. This check requires all four geometry clips to decode, align and export successfully. A separate 0.07 s WebM checks that the zoom strip stops at the last playable time.

## Manual checks

1. Open each HTML directly with networking disabled. Check that the brand icon, favicon and loader all use the green and white `assets/favicon.svg`, the loader disappears and the Japanese text is readable. Exercise the header, Help, About and full license at short and narrow viewport sizes.
2. Choose **Play**. Watch the cat blink and follow the bus. Confirm the original sample plays for five seconds and returns to a still. Use **Remove the bus** and **Turn the cat’s head**. Check the base at 2.50 s, Area 1 at 0.55 s and Area 2 at 3.75 s. Play again, then tap the movie or press Escape. Check that the edit, time selection, history and filename are unchanged. The sample control should disappear when a local video opens.
   Retiming one area should leave the other times unchanged. Change the feather radius and offset on one area. Check **Compare**, removal, Undo, Redo and the keyboard controls. Add a new overlapping area and erase a hole to reveal the earlier one. Enable **Add to this area** and check that another stroke keeps the same number.
   Try **±1 sec** with the cat selected. The interval should be 2.75–4.75 s with a separate close-up. Select **Whole photo** to see 1.50–3.50 s. Choose 1.67 s, then **Center on time** to see 0.67–2.67 s. Switch languages. Verify the interval stays in place. Switch targets and back. Confirm each time was preserved. Press **±1 sec** again for the full video.
3. Open each landscape, portrait and rotated test clip. Select the red centre at 2 seconds and move the selection to 0 seconds. The centre should turn blue while the corner stays yellow. Select the left half of the corner square separately at 3.50 s. Confirm the centre stays dark blue, the selected part turns pink and the rest of the corner stays yellow, including after switching areas during a seek. In `landscape.mp4`, rewind just the second area from 3.14 s to 1.15 s and from 3.16 s to 0.88 s. Each time, the selected part should change from pink to green in both the preview and the saved image. Check portrait and rotated media. For a steady handheld clip, check a manual shift and automatic alignment.
   Open **±1 sec** immediately after drawing. Scroll or page through the strip as the thumbnails load. Check the beginning and end of the clip, arrow-key navigation, touch selection and a source replacement while loading. Opening, closing and recentering by themselves should leave the PNG unchanged.
   In `brief.webm`, check that the strip has exactly seven timestamps, from 0.00 through 0.06 s, and the last one can be selected.
4. Enter a different filename and download with the guide or original comparison visible. Verify the PNG name, orientation, dimensions and pixels. It should show the composite without the guide.
5. Try an invalid file, cancel a slow import and replace a pending source. A late result must never overwrite a newer photo or enable saving the previous result.
6. On a phone, check both pickers, touch drawing, tab switching, orientation changes and the final download in the device browser. Emulation does not cover OS media or file dialogs.
7. Inspect network requests and console errors. A hosted copy should load just the HTML. Local Blob URLs are expected. Opening the explicit GitHub link is a separate navigation.
