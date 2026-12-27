'use strict';
// Optional regeneration only: run "node tests/fixtures/generate.cjs" with FFmpeg 7
// (libvpx and libx264). The browser tests use the committed, silent clips.
const { execFileSync } = require('node:child_process');
const path = require('node:path');

function frame(width, height, shot) {
  const rgb = Buffer.alloc(width * height * 3);
  // In the early frame the background is 4 px left and 2 px below the base.
  // The centre and corner differ in all three shots. If two areas accidentally
  // share a time, at least one exported pixel must have the wrong colour.
  const base = shot === 'base';
  const late = shot === 'late';
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = x + (base ? 0 : 4);
      const dy = y - (base ? 0 : 2);
      const ux = Math.abs(x - width / 2),
        uy = Math.abs(y - height / 2);
      let color = late ? [16, 48, 235] : [24, 56, 112];
      if (ux > 65 || uy > 53) {
        const cell = Math.floor(dx / 10) * 43 + Math.floor(dy / 10) * 79;
        if (Math.sin(cell * 2.91) > 0.4) color = [108, 180, 175];
      }
      if (x >= 12 && x < 46 && y >= 12 && y < 44) {
        color = base ? [250, 225, 0] : late ? [245, 0, 220] : [0, 245, 0];
      }
      if (base && ux < 38 && uy < 26) color = [246, 35, 23];
      rgb.set(color, 3 * (y * width + x));
    }
  }
  return rgb;
}

function make(width, height, filename, codec) {
  const early = frame(width, height, 'early');
  const base = frame(width, height, 'base');
  const late = frame(width, height, 'late');
  const video = Buffer.concat([early, early, early, base, base, base, late, late]);
  execFileSync(
    'ffmpeg',
    [
      '-loglevel',
      'error',
      '-y',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgb24',
      '-s',
      width + 'x' + height,
      '-r',
      '2',
      '-i',
      'pipe:0',
      '-an',
      '-pix_fmt',
      'yuv420p',
      '-c:v',
      codec,
      '-threads',
      '1',
      '-g',
      '3',
      '-crf',
      '12',
      ...(codec === 'libvpx' ? ['-b:v', '256k'] : []),
      path.join(__dirname, filename),
    ],
    { input: video },
  );
}

make(320, 180, 'landscape.webm', 'libvpx');
make(180, 320, 'portrait.webm', 'libvpx');
make(320, 180, 'landscape.mp4', 'libx264');
execFileSync('ffmpeg', [
  '-loglevel',
  'error',
  '-y',
  '-display_rotation:v:0',
  '90',
  '-i',
  path.join(__dirname, 'landscape.mp4'),
  '-c',
  'copy',
  path.join(__dirname, 'rotated.mp4'),
]);

// 0.07 * 100 is slightly greater than 7. The last seekable frame is at 0.06.
execFileSync('ffmpeg', [
  '-loglevel', 'error', '-y',
  '-f', 'lavfi', '-i', 'testsrc2=size=160x90:rate=100',
  '-frames:v', '7', '-an', '-c:v', 'libvpx',
  '-threads', '1', '-deadline', 'realtime', '-cpu-used', '6',
  path.join(__dirname, 'brief.webm'),
]);
