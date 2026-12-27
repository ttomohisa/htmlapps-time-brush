# Time Brush / そこだけ巻き戻し

## Purpose

Keep a favorite moment from a video and replace just the painted area with another moment from the same shot. For example, keep a cat looking at the camera and uncover the view behind a passing bus. The output is a composite still. No content is generated. The background must actually be visible at another time. A stationary camera and a short clip work best.

## Inputs and outputs

- Start immediately with an original five-second illustrated sample drawn locally by Canvas 2D. At 2.50 s the bus is selected. One action switches that selection to 0.55 s. Original comparison must keep the same cat pose. The example and user videos use the same editing and compositing functions.
- Accept one local video. Use the primary video picker or desktop drop zone. On small/coarse-pointer screens offer the separate unrestricted files picker as well. Both paths reset the input after selection and run the same checks. Cancelling the file picker has no effect. Treat names as text. No remote URLs, uploads, playback, audio export or device capture.
- The browser must decode and seek in the file (e.g. MP4, WebM or MOV, depending on codecs). Check actual metadata and a decoded frame. Reject empty files, non-video input, files over 2 GiB, invalid or unbounded durations, durations under 0.01 s or over one hour, frames over 8,192 pixels on either side or over 33,554,432 pixels. Show actionable localized errors. Time positions are requests in hundredths of a second. Adjacent positions can decode to the same frame.
- Export a single flattened PNG at processing size with no guides, cursor, watermark or comparison state. The base alone is valid if nothing is selected. Show the actual output dimensions and a visible .png suffix. Default to time-brush for the sample and the input stem plus -time-brush for files. Preserve an edited name across edits, including a blank draft. On export remove redundant suffixes, unsafe characters, controls, path separators and trailing dots/spaces, handle reserved device names, fall back on empty, limit the stem to 120 code points and the complete name to 240 UTF-8 bytes. Report download initiation only. The browser controls final saving.

## Editing

1. Select the whole frame and scrub to the moment to keep. A new video starts near its midpoint. With no mask the second time follows the base.
2. Drag a rectangle or paint with the variable-width brush. Add disjoint areas or use the eraser. Finish a selection to activate its time. All selected pixels share one replacement time. Clear, Undo and Redo edit the mask. Keep a bounded history of recent gestures. Clear is reversible through the toast as well. New edits and source changes invalidate stale toast actions.
3. Choose a thumbnail, seek with the slider, or step by 0.05 s. Show both times. The filmstrip shows the full frame for the base and a common crop of the selected bounds with context for the replacement. It can populate progressively. A missing thumbnail must not block an otherwise usable frame.
4. Toggle the guide or original comparison. Adjust edge softness in output pixels. Advanced controls are collapsed initially. Allow a small translation of the replacement in output pixels with manual nudges, automatic estimation from matching detail outside the mask and a zero reset. Only apply a defensible estimate. Leave unmatched border pixels from the base. Rotation, scale, changing perspective, occlusion, lighting changes and camera motion can leave visible seams.
5. Edit the filename and download the current result. Returning to the sample or accepting a replacement discards the session. Ask before losing user edits with the localized danger dialog. Cancellation keeps the document intact.

## State and geometry

- One live source with a monotonically increasing generation. On accepted replacement, clear the old timeline, frames, mask, operations, undo/redo, guide and comparison state, dimensions, drafts, errors and download readiness. Abort waits and release old video elements, bitmaps and Blob URLs. Revoke download URLs after a grace period or page exit.
- Start at empty, then processing while opening, ready when metadata is valid, processing while seeking and result when both requested frames are current. Only result permits export. Serial video seeks prioritize the latest requested times above background thumbnails. Reject stale work (including pending PNG encoding) by generation and edit revision. An opening failure enters error with retry, replacement and sample recovery. A cancelled open returns to the sample. Failed later seeks retain a usable edit or offer recovery. Never save an obsolete result.
- Use intrinsic videoWidth and videoHeight with orientation as applied by the browser. Do not infer dimensions from encoded pixels, double-rotate, stretch or crop the original. Scale down proportionally to a maximum long edge of 1,920 px, with no upscaling. Canvas, mask, brush, alignment and PNG share this coordinate system. The preview fits inside its stage with the same aspect ratio. Map client coordinates via the painted canvas bounds, excluding letterboxing. CSS pixels already account for devicePixelRatio. Use the same transform for portrait, landscape, mouse, pen and touch.
- No history or media persistence across reload. Store only the validated ja/en preference when storage is available. A blocked storage or clipboard API must not break the editor. Version copying has a manual fallback.

## Layout, accessibility and privacy

- Follow AGENTS.md for the header, desktop footer, light theme, language, modal Help and offline About. Japanese and English cover all instructions, errors and controls. Switching in either direction preserves the open file, selection, settings, active view, progress and unsaved filename draft.
- On phones use a safe-area-aware bottom bar for time, tools and export. Keep the preview, comparison and current controls together. The phone picker and Help omit drop instructions. Allow ordinary scrolling outside the editing surface.
- Native controls, labelled SVG actions, visible keyboard focus, reduced motion, accessible live status. On the focused image use arrows to move, Shift for larger steps, Enter or Space to start and finish, Escape to cancel. Support keyboard Undo/Redo outside text entry. Do not trap focus in the editor. Both dialogs support Escape, backdrop cancellation, focus return and internal scrolling.
- Browser-native implementation, no runtime dependencies. Both standalone variants open over file:// with no external requests. Keep connect-src 'none'. External GitHub navigation is explicit. Images, filenames and masks stay local. No analytics, WebRTC, native sharing or background storage.

## Acceptance

- Preflight PowerShell then run the repository build and checks. Verify the root copy byte-for-byte, the ASCII loader, the icon in all three locations, size reports and empty dependency manifest.
- Run the existing unit, component and mocked release checks and app-specific bilingual layout, workflow and translation checks in PR and release validation. Open both artifacts directly, exercise the editor, check the actual PNG dimensions, name and pixels, verify the hosted entry makes no further network requests and inspect console errors.
- Cover first use, invalid/empty/large and replaced input, same-file retry, late work and cancellation, landscape and portrait media, keyboard and touch masks, clear/undo/redo, comparison, alignment, language and storage failures, very long names and modal scrolling. Check the actual pixels after repeated seeks across cuts, including times between frame starts. Include 320 px, 390 px, short and desktop viewports in Chromium, Firefox and WebKit. Identify separately which codecs and physical devices have been tested.
