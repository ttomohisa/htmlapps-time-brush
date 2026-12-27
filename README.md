# Time Brush

Keep a favorite moment from a video and replace just the area you paint with another moment from the same shot.

[日本語](README.ja.md) · [Offline downloads](https://github.com/ttomohisa/htmlapps-time-brush/releases) · [Phone view](assets/screenshot-mobile.png)

![Time Brush keeps the cat at 2.50 seconds and replaces a passing bus with the view of the lake at 0.55 seconds](assets/screenshot.png)

## Features

- Box or brush over an area, then browse close-ups of it at different times.
- Trim the selection with the eraser and feather its edges. Correct a small camera shift automatically or in one-pixel steps.
- Compare with the original, undo or redo selections and export a clean PNG.

## How to use

Try **Remove the bus** in the built-in illustration. The gate behind the bus comes into view while the cat keeps looking at you.

1. Select **Open video**. On phones, use **Choose from files** if the video is missing from the media picker.
2. Choose **Whole photo** and find the moment you want to keep. Draw a box or paint on the photo.
3. Under **Selection**, choose a thumbnail or move the slider. The step buttons move by 0.05 seconds.
4. Use **Compare**, edit the filename and select **Download PNG**. The original comparison and guides stay out of the saved image.

On phones, the bottom bar switches between **Time**, **Select** and **Save**. With a keyboard, focus the photo, move with the arrow keys and press Enter to start and finish a selection. Escape cancels the gesture. The **?** button opens the full instructions.

## Privacy

Your video and edits stay on your device. Only the language preference is stored when available. Changing clips, reloading or closing the tab discards your edits.

## Browser support

Designed for recent Chrome, Edge, Firefox and Safari on desktop and mobile. The browser and device determine which MP4, WebM, MOV and other video codecs can be decoded and where downloads are saved.

## Limitations

- Keep the camera steady and record until the person or vehicle has passed. The desired background must be visible in the clip. Alignment cannot correct rotation, zoom or large camera movements.
- Input limits are 0.01 seconds to 1 hour, 2 GiB, 8,192 px per side and 33,554,432 pixels. Nearby timestamps can display the same frame.
- All selected areas share one replacement time. Output is a composite still at the original aspect ratio, up to 1,920 px on the long edge.

## Offline use

Save either `time-brush.html` or `time-brush.self-extract.html` from [Releases](https://github.com/ttomohisa/htmlapps-time-brush/releases) and open it in a browser. Each file works independently. Use the readable version if the browser cannot expand the compressed file. The repository also includes the [readable build](time-brush.html).

## Development and checks

Read [AGENTS.md](AGENTS.md) and the [specification](APP_SPEC.md). Edit `src/index.template.html`. On Windows run the preflight and repository check in order.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\check-powershell-syntax.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\check-repository.ps1
```

[Browser and offline checks](VERIFY_OFFLINE.md) · [Release procedure](docs/RELEASING.md)

## License

[MIT License](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
