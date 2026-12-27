# Lakeside cat

The five-second example uses three WebP files. The standalone builder embeds them once and reports their sizes. There is no video decoder, player library or network request involved in the sample.

The backdrop uses a lake and mountain still created with OpenAI image generation. The road, cedar deck, flowers, felt cat and bus were modelled for Time Brush and rendered with Blender Cycles. All lighting and poses are baked into the artwork. The destination sign is part of the rendered bus. The app ships no font files. The images contain no user footage.

## Frame layout

All coordinates are in pixels at 1,280 × 720. The origin is at the upper left. Cells are numbered from zero in row order.

| File | Size | Contents |
| --- | --- | --- |
| `lake.webp` | 1,280 × 720 | Fixed background, including the shadow under the cat |
| `bus.webp` | 1,088 × 608 | Two columns of 544 × 304. Four wheel positions cover the angle between two spokes. |
| `cat.webp` | 3,072 × 3,328 | Six columns of 512 × 416. Cells 0–46 contain head poses. Cell 47 holds the stationary body. |

`drawSample` reads the first 408 rows of each pose and 192 rows of the body starting at row 8. These margins allow filtering across the join when making small thumbnails. The 60 entries in `poses` select the head at 12 exposures per second. The bus, falling petals and reflected sunlight use continuous clip time.

When changing the art, check the initial box at 2.50 s against the cleared view at 0.55 s, including both wheels and their shadows. The second box should include the ears and whiskers of the pose at 3.75 s. Verify the masked PNG and regenerate the four application screenshots using `node scripts/capture-template-screenshots.cjs`.
