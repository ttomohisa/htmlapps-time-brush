# Time Brush

Keep a favorite moment from a video and choose a different time for each area you paint. Save the combination as one photo.

[日本語](README.ja.md) · [Offline downloads](https://github.com/ttomohisa/htmlapps-time-brush/releases) · [Phone view](assets/screenshot-mobile-en.png)

![Time Brush combines a 2.50-second base photo, the lake at 0.55 seconds and the cat at 3.75 seconds](assets/screenshot-en.png)

## Features

- Draw boxes or paint over several areas. Browse close-ups and choose a separate time for each one.
- Erase, feather and align each area independently. Correct a small camera shift automatically or in one-pixel steps.
- Compare with the original, undo or redo selections and export a clean PNG.

## How to use

Choose **Play** above the photo to watch the cat follow the bus in the five-second sample. Choose **Stop**, tap the movie or let it finish to return to your edits.

Try **Remove the bus** to reveal the gate behind it. Then choose **Turn the cat’s head**. The cat looks away while the gate stays in view. Switch between **Area 1** and **Area 2** to adjust their times.

1. Select **Open video**. On phones, use **Choose from files** if the video is missing from the media picker.
2. Choose **Whole photo** and find the moment you want to keep. Draw a box or paint on the photo.
3. Select **Area 1** below the photo and choose a thumbnail or move the slider. The step buttons move by 0.05 seconds.
4. Mark another spot to create **Area 2**. Changing **Whole photo** keeps all area times in place.
5. Use **Compare**, edit the filename and select **Download PNG**. Numbers, guides and the original comparison stay out of the saved image.

To keep the same time for several strokes, turn on **Add to this area**. Where areas overlap, the newest appears on top. With **Box**, tap an area or its number on the photo to select it. Use the numbers below the photo to reach areas hidden underneath.

On phones, the bottom bar switches between **Time**, **Select** and **Save**. With a keyboard, focus the photo, move with the arrow keys and press Enter to start and finish a selection. Escape cancels the gesture. The **?** button opens the full instructions.

## Privacy

Your video and edits stay on your device. Only the language preference is stored when available. Changing clips, reloading or closing the tab discards your edits.

## Browser support

Designed for recent Chrome, Edge, Firefox and Safari on desktop and mobile. The browser and device determine which MP4, WebM, MOV and other video codecs can be decoded and where downloads are saved.

## Limitations

- Keep the camera steady and record until the person or vehicle has passed. The desired background must be visible in the clip. Alignment cannot correct rotation, zoom or large camera movements.
- Input limits are 0.01 seconds to 1 hour, 2 GiB, 8,192 px per side and 33,554,432 pixels. Nearby timestamps can display the same frame.
- Output is a composite still at the original aspect ratio, up to 1,920 px on the long edge. Layering many large areas requires more memory.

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
