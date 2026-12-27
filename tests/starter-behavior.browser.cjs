'use strict';
// Retain this entry point for both PR validation and the release workflow.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const config = require('../app.config.json');
const engine = process.env.BK_BROWSER || 'chromium';
const file = (name) => path.resolve(__dirname, '../dist', name);
const fixture = (name) => path.resolve(__dirname, 'fixtures', name);
const readable = pathToFileURL(file('index.html')).href;
const packed = pathToFileURL(file('index.self-extract.html')).href;
const phase = (page, value) =>
  page.locator('#editor[data-phase="' + value + '"]').waitFor({ state: 'attached' });
const result = (page) => phase(page, 'result');

async function scenario(browser, label, test, { url = readable, phone = false, init = null } = {}) {
  const context = await browser.newContext({
    acceptDownloads: true,
    locale: 'en-US',
    reducedMotion: 'reduce',
    viewport: phone ? { width: 390, height: 844 } : { width: 1360, height: 900 },
    hasTouch: phone,
    deviceScaleFactor: phone ? 2 : 1,
  });
  try {
    if (init) await context.addInitScript(init);
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const errors = [],
      requests = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('request', (request) => {
      if (/^https?:/i.test(request.url())) requests.push(request.url());
    });
    await page.goto(url);
    await result(page);
    await test(page);
    assert.deepEqual(errors, [], label + ' JS errors');
    assert.deepEqual(requests, /^http/.test(url) ? [url, url] : [], label + ' network activity');
    console.log('Time Brush workflow OK', engine, label);
  } catch (error) {
    console.error('Time Brush scenario failed:', engine, label);
    throw error;
  } finally {
    await context.close();
  }
}

async function pixel(page, x, y, selector = '#photo') {
  return page.locator(selector).evaluate(
    (canvas, [x, y]) => {
      const sample = document.createElement('canvas').getContext('2d');
      sample.drawImage(canvas, x, y, 1, 1, 0, 0, 1, 1);
      return [...sample.getImageData(0, 0, 1, 1).data];
    },
    [x, y],
  );
}
function isRed(rgb) {
  return rgb[0] > 180 && rgb[1] < 110 && rgb[2] < 100;
}
function isBlue(rgb) {
  return rgb[0] < 60 && rgb[1] < 90 && rgb[2] > 90;
}
async function save(page, expected, width, height, coords) {
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#save').press('Enter');
  const download = await downloadPromise;
  assert.equal(download.suggestedFilename(), expected);
  const bytes = await fs.readFile(await download.path());
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(bytes.readUInt32BE(16), width);
  assert.equal(bytes.readUInt32BE(20), height);
  // Decode the actual downloaded file independently of the app's preview.
  return page.evaluate(
    async ([base64, points]) => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + base64;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(image, 0, 0);
      return points.map(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data]);
    },
    [bytes.toString('base64'), coords],
  );
}
async function setRange(page, selector, value) {
  await page.locator(selector).evaluate((node, value) => {
    node.value = value;
    node.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}
async function drag(page, x0, y0, x1, y1) {
  const image = page.locator('#photo');
  const { x, y, width, height } = await image.boundingBox();
  await page.mouse.move(x + width * x0, y + height * y0);
  await page.mouse.down();
  await page.mouse.move(x + width * x1, y + height * y1, { steps: 5 });
  await page.mouse.up();
}

async function checkSample(page) {
  const name = page.locator('#outputFilename');
  assert.equal(await name.inputValue(), 'time-brush');
  const bus = [704, 456],
    cat = [250, 357],
    edge = [543, 420];
  const before = await pixel(page, ...bus),
    outside = await pixel(page, ...cat);
  assert.ok(isRed(before), JSON.stringify(before));
  await page.locator('#quick').press('Enter');
  await result(page);
  const after = await pixel(page, ...bus);
  assert.notDeepEqual(after, before);
  assert.deepEqual(await pixel(page, ...cat), outside);
  assert.equal(await page.locator('#seek').inputValue(), '55');
  assert.equal(await page.locator('#guide').getAttribute('aria-pressed'), 'false');
  const cleanEdge = await pixel(page, ...edge);
  await page.locator('#guide').press('Space');
  assert.notDeepEqual(await pixel(page, ...edge), cleanEdge);
  await name.fill('');
  await page.locator('#languageButton').press('Enter');
  assert.equal(await name.inputValue(), '');
  assert.equal(await page.locator('#patchValue').textContent(), '0.55 秒');
  await name.fill('湖の猫/晴れ.PNG.png');
  await page.locator('#languageButton').press('Enter');
  assert.equal(await name.inputValue(), '湖の猫/晴れ.PNG.png');
  await page.locator('#compare').press('Enter');
  assert.deepEqual(await pixel(page, ...bus), before);
  const png = await save(page, '湖の猫-晴れ.png', 1280, 720, [bus, cat, edge]);
  assert.deepEqual(png, [after, outside, cleanEdge], 'no comparison, guide or cursor in PNG');
  await page.locator('#compare').press('Enter');
  await page.locator('#clear').press('Enter');
  assert.equal(await page.locator('#patchTime').isDisabled(), true);
  assert.deepEqual(await pixel(page, ...bus), before);
  await page.locator('#appToastAction').press('Enter');
  assert.deepEqual(await pixel(page, ...bus), after);
  await page.locator('#undo').press('Enter');
  assert.deepEqual(await pixel(page, ...bus), before);
  await page.locator('#redo').press('Enter');
  assert.deepEqual(await pixel(page, ...bus), after);
  await page.locator('#clear').press('Enter');
  await page.locator('#forward').press('Enter');
  assert.equal(await page.locator('#appToastAction').isVisible(), false);
  assert.equal(await page.locator('#baseValue').textContent(), '2.55 s');
  await page.locator('#back').press('Enter');
  await page.locator('#photo').focus();
  assert.ok(await page.locator('#photo').evaluate((el) => el.matches(':focus-visible')));
  await page.keyboard.press('Enter');
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Shift+ArrowDown');
  }
  await page.keyboard.press('Space');
  assert.ok(await page.locator('#patchTime').isChecked());
  await page.locator('#seek').press('Home');
  assert.deepEqual(await pixel(page, ...bus), after);
  await page.keyboard.press('Control+z');
  assert.ok(await page.locator('#patchTime').isDisabled());
  await page.keyboard.press('Control+Shift+z');
  assert.deepEqual(await pixel(page, ...bus), after);
  await page.locator('#sample').click();
  assert.ok(await page.locator('#appConfirmDialog').isVisible());
  assert.ok(await page.locator('#appConfirmOk.danger').isVisible());
  await page.keyboard.press('Escape');
  assert.equal(await name.inputValue(), '湖の猫/晴れ.PNG.png');
  assert.deepEqual(await pixel(page, ...bus), after);
  await page.locator('#sample').click();
  await page.locator('#appConfirmOk').click();
  await result(page);
  assert.equal(await name.inputValue(), 'time-brush');
  assert.deepEqual(await pixel(page, ...bus), before);
}

const area = (page, id) => page.locator('[name=moment][data-area-id="' + id + '"]');
const times = (page) => page.locator('#moments .value').allTextContents();

async function checkAreas(page) {
  const bus = [704, 456],
    cat = [250, 357],
    points = [bus, cat, [543, 420], [24, 390]];
  const baseBus = await pixel(page, ...bus),
    baseCat = await pixel(page, ...cat);
  await page.locator('#quick').click();
  const lake = await pixel(page, ...bus);
  const crop = () => page.locator('.frame canvas').first().evaluate((c) => c.toDataURL());
  const busCrop = await crop();
  await page.locator('#quickCat').click();
  const turned = await pixel(page, ...cat);
  assert.notDeepEqual(turned, baseCat);
  assert.deepEqual(await pixel(page, ...bus), lake);
  assert.notEqual(await crop(), busCrop, 'thumbnail follows the active area');
  assert.deepEqual(await times(page), ['2.50 s', '0.55 s', '3.75 s']);
  assert.deepEqual(await page.locator('#areaMarkers span').allTextContents(), ['1', '2']);
  assert.equal(await page.locator('#areaMarkers .current').textContent(), '2');
  assert.equal(await page.locator('#areaPicker').inputValue(), '2');
  await page.locator('#guide').click();
  assert.ok(await page.locator('#areaMarkers').isHidden());
  const clean = await Promise.all(points.map((p) => pixel(page, ...p)));
  await page.locator('#guide').click();
  await page.locator('#compare').click();
  assert.ok(await page.locator('#areaMarkers').isHidden());
  assert.deepEqual(await pixel(page, ...bus), baseBus);
  assert.deepEqual(await pixel(page, ...cat), baseCat);
  assert.deepEqual(await save(page, 'time-brush.png', 1280, 720, points), clean, 'both areas, no guides');
  await page.locator('#compare').click();

  await area(page, 2).press('ArrowLeft');
  assert.ok(await area(page, 1).isChecked());
  assert.equal(await crop(), busCrop);
  assert.equal(await page.locator('#seek').inputValue(), '55');
  await setRange(page, '#seek', 250);
  assert.deepEqual(await pixel(page, ...bus), baseBus);
  assert.deepEqual(await pixel(page, ...cat), turned);
  await setRange(page, '#seek', 55);
  await setRange(page, '#softness', 12);
  await page.locator('#alignment summary').click();
  await page.locator('[data-shift="1,0"]').click();
  await page.locator('#areaPicker').selectOption('2');
  assert.equal(await page.locator('#seek').inputValue(), '375');
  assert.equal(await page.locator('#softness').inputValue(), '5');
  assert.equal(await page.locator('#offset').innerText(), '0, 0 px');
  await page.locator('#baseTime').click();
  await setRange(page, '#seek', 125);
  assert.deepEqual(await times(page), ['1.25 s', '0.55 s', '3.75 s']);
  assert.deepEqual(await pixel(page, ...cat), turned);
  await page.locator('#languageButton').click();
  assert.deepEqual(await times(page), ['1.25 秒', '0.55 秒', '3.75 秒']);
  await page.locator('#areaPicker').selectOption('1');
  assert.equal(await page.locator('#softness').inputValue(), '12');
  assert.equal(await page.locator('#offset').innerText(), '1, 0 px');
  await page.locator('#clear').click();
  assert.deepEqual(await times(page), ['1.25 秒', '3.75 秒']);
  assert.ok(await area(page, 2).isChecked(), 'surviving area keeps its number');
  assert.ok(await page.locator('#areaPicker').isHidden());
  await page.locator('#appToastAction').click();
  assert.deepEqual(await times(page), ['1.25 秒', '0.55 秒', '3.75 秒']);
  assert.equal(await page.locator('#offset').innerText(), '1, 0 px');
  assert.equal(await page.locator('#softness').inputValue(), '12');
  await page.locator('#redo').click();
  assert.ok(await area(page, 2).isChecked());
  await page.locator('#undo').click();
  await page.locator('#languageButton').click();
  assert.deepEqual(await times(page), ['1.25 s', '0.55 s', '3.75 s']);
  await page.locator('#sample').click();
  await page.locator('#appConfirmOk').click();
  await result(page);
  assert.deepEqual(await times(page), ['2.50 s', '2.50 s']);
  assert.ok(await page.locator('#areaMarkers').isHidden());
}

const windowLimits = page => page.locator('#seek').evaluate(el => [+el.min, +el.value, +el.max]);
const currentFrame = page => page.locator('#film [aria-pressed="true"]');
const filmTimes = page => page.locator('#film .frame').allTextContents();

async function checkTimeZoom(page) {
  const zoom = page.locator('#zoom'), detail = page.locator('#detail'), seek = page.locator('#seek');
  const at = (cs) => setRange(page, '#seek', cs);
  const toggle = () => zoom.press('Space');
  const full = await filmTimes(page);
  const center = [276, 291], bus = [704, 456];
  await toggle();
  assert.equal(await zoom.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await windowLimits(page), [150, 250, 350]);
  assert.equal((await filmTimes(page)).length, 25);
  assert.equal(await currentFrame(page).textContent(), '2.50');
  assert.ok(await detail.isVisible());
  await toggle();
  assert.deepEqual(await filmTimes(page), full);
  assert.ok(await detail.isHidden());
  assert.ok(await page.locator('#sample').isHidden(), 'zoom alone must not make the document dirty');
  await page.locator('#quick').click();
  const lake = await pixel(page, ...bus);
  await page.locator('#quickCat').click();
  await at(250);
  const original = await pixel(page, ...center);
  await page.locator('#outputFilename').fill('Blink');
  await toggle();
  // The close-up is the actual source crop, never the numbered guides.
  const sample = () => pixel(page, 272, 249, '#detail');
  assert.deepEqual(await sample(), original);
  const candidates = await filmTimes(page);
  assert.deepEqual(candidates.slice(0, 4), ['1.50', '1.58', '1.67', '1.75']);
  await page.locator('#earlier').click();
  assert.deepEqual(await windowLimits(page), [150, 250, 350], 'paging keeps the edit');
  await currentFrame(page).focus();
  for (const key of ['Home', 'ArrowRight', 'ArrowRight']) await page.keyboard.press(key);
  assert.deepEqual(await windowLimits(page), [150, 167, 350]);
  assert.deepEqual(await filmTimes(page), candidates, 'keep the strip still while comparing');
  assert.ok(await currentFrame(page).evaluate(e => document.activeElement === e));
  assert.deepEqual(await times(page), ['2.50 s', '0.55 s', '1.67 s']);
  const blink = await pixel(page, ...center);
  assert.notDeepEqual(blink, original);
  assert.deepEqual(await sample(), blink);
  await page.locator('#languageButton').click();
  assert.equal(await zoom.locator('span').textContent(), '前後1秒');
  assert.equal(await page.locator('#interval').innerText(), '1.50 – 3.50 秒');
  assert.deepEqual(await windowLimits(page), [150, 167, 350]);
  assert.match(await detail.getAttribute('aria-label'), /範囲 2.*1\.67/);
  await page.locator('#languageButton').click();
  await page.locator('#compare').click();
  assert.deepEqual(await sample(), original);
  assert.deepEqual(await save(page, 'Blink.png', 1280, 720, [center, bus]), [blink, lake]);
  await page.locator('#compare').click();
  await page.locator('#alignment summary').click();
  const left = await pixel(page, 271, 249, '#detail');
  await page.locator('[data-shift="1,0"]').click();
  assert.deepEqual(await sample(), left, 'positive offset selects pixels from the left');
  assert.deepEqual(await sample(), await pixel(page, ...center));
  await page.locator('#resetShift').click();
  await page.locator('#recenter').click();
  assert.deepEqual(await windowLimits(page), [67, 167, 267]);
  assert.equal(await page.locator('#outputFilename').inputValue(), 'Blink');
  await seek.press('ArrowRight');
  assert.deepEqual(await windowLimits(page), [67, 168, 267]);
  await seek.press('End');
  await page.locator('#forward').click();
  assert.deepEqual(await windowLimits(page), [172, 272, 372], 'step through the end of an interval');
  await page.locator('#baseTime').click();
  assert.ok(await detail.isHidden());
  assert.deepEqual(await windowLimits(page), [150, 250, 350]);
  await area(page, 1).click();
  assert.deepEqual(await windowLimits(page), [0, 55, 155]);
  await seek.press('Home');
  assert.ok(await page.locator('#back').isDisabled());
  await page.locator('#recenter').click();
  assert.deepEqual(await windowLimits(page), [0, 0, 100]);
  assert.equal(new Set(await filmTimes(page)).size, 13, 'no duplicate start thumbnails');
  await area(page, 2).click();
  assert.deepEqual(await windowLimits(page), [172, 272, 372]);
  await toggle();
  assert.deepEqual(await windowLimits(page), [0, 272, 500]);
  await seek.press('End');
  await toggle();
  assert.deepEqual(await windowLimits(page), [400, 500, 500]);
  assert.equal(new Set(await filmTimes(page)).size, 13, 'no duplicate end thumbnails');
  assert.ok(await page.locator('#forward').isDisabled());
  await page.locator('#clear').click();
  assert.deepEqual(await windowLimits(page), [0, 0, 100]);
  await page.locator('#undo').click();
  assert.deepEqual(await windowLimits(page), [400, 500, 500]);
  await page.locator('#playSample').click();
  assert.ok(await detail.isHidden());
  await page.keyboard.press('Escape');
  assert.ok(await detail.isVisible());
  assert.deepEqual(await windowLimits(page), [400, 500, 500]);
  await page.locator('#playSample').click();
  await zoom.click();
  assert.ok(await page.locator('#movie').isHidden());
  assert.equal(await zoom.getAttribute('aria-pressed'), 'false', 'one click both stops playback and exits zoom');
  assert.deepEqual(await windowLimits(page), [0, 500, 500]);
  await toggle();
  await page.locator('#sample').click();
  await page.locator('#appConfirmOk').click();
  await result(page);
  assert.deepEqual(await filmTimes(page), full);
  assert.deepEqual(await windowLimits(page), [0, 250, 500]);
  assert.equal(await zoom.getAttribute('aria-pressed'), 'false');
  assert.equal(await detail.getAttribute('width'), '1');
}

async function checkPlayback(page) {
  const play = page.locator('#playSample');
  const movie = page.locator('#movie');
  const bus = [704, 456], cat = [250, 357];
  assert.ok(await movie.isHidden(), 'do not autoplay');
  await page.locator('#guide').click();
  assert.ok(await page.locator('#photo').evaluate((photo) => {
    const ctx = photo.getContext('2d');
    const pixels = () => new Uint32Array(ctx.getImageData(0, 0, photo.width, photo.height).data.buffer);
    const initial = pixels();
    const compare = document.querySelector('#compare');
    compare.click();
    const original = pixels();
    compare.click();
    return initial.every((color, i) => color === original[i]);
  }), 'an unshifted initial selection leaves even the feathered edges untouched');
  const busColor = await pixel(page, ...bus);
  const front = await pixel(page, ...cat);
  await page.locator('#quick').click();
  await page.locator('#quickCat').click();
  const lake = await pixel(page, ...bus);
  const turned = await pixel(page, ...cat);
  await page.locator('#outputFilename').fill('Sunset');
  await play.press('Space');
  assert.ok(await movie.isVisible());
  assert.match(await play.getAttribute('aria-label'), /^Stop/);
  await page.keyboard.press('Escape');
  assert.ok(await movie.isHidden());
  assert.ok(await page.locator('#areaMarkers').isVisible());
  await page.locator('#compare').click();
  await play.click();
  assert.ok(await page.locator('#original').isHidden());
  await play.click();
  assert.ok(await page.locator('#original').isVisible());
  await page.locator('#compare').click();

  // Advance a real requestAnimationFrame loop deterministically, even on a slow CI host.
  await page.clock.install({ time: new Date('2026-05-14T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-05-14T00:01:00Z'));
  await play.press('Enter');
  await page.locator('#languageButton').press('Enter');
  assert.match(await play.getAttribute('aria-label'), /停止/);
  await page.locator('#languageButton').press('Enter');
  await page.clock.fastForward(550);
  assert.deepEqual(await pixel(page, ...bus, '#movie canvas'), lake);
  await page.clock.fastForward(1950);
  assert.deepEqual(await pixel(page, ...bus, '#movie canvas'), busColor);
  assert.deepEqual(await pixel(page, ...cat, '#movie canvas'), front);
  assert.deepEqual(await pixel(page, ...bus), lake, 'the movie never replaces the composite');
  await page.clock.fastForward(1250);
  assert.deepEqual(await pixel(page, ...cat, '#movie canvas'), turned);
  await page.clock.fastForward(1250);
  assert.ok(await movie.isHidden(), 'return to the still after five seconds');
  await page.clock.resume();
  assert.equal(await page.locator('#movie canvas').getAttribute('width'), '1');
  assert.equal(await page.locator('#outputFilename').inputValue(), 'Sunset');
  assert.deepEqual(await times(page), ['2.50 s', '0.55 s', '3.75 s']);
  assert.ok(await area(page, 2).isChecked());
  assert.deepEqual(await pixel(page, ...cat), turned);
  await play.click();
  assert.deepEqual(await save(page, 'Sunset.png', 1280, 720, [bus, cat]), [lake, turned]);
  assert.ok(await movie.isHidden());
  await page.locator('#undo').click();
  assert.deepEqual(await pixel(page, ...cat), front, 'playback does not add an undo entry');
}

async function checkOverlap(page) {
  const bus = [704, 456];
  await page.locator('#quick').click();
  const lake = await pixel(page, ...bus);
  await drag(page, 0.1, 0.24, 0.38, 0.68);
  await setRange(page, '#seek', 375);
  const turned = await pixel(page, 250, 357);
  await drag(page, 0.48, 0.48, 0.64, 0.73);
  assert.deepEqual(await times(page), ['2.50 s', '0.55 s', '3.75 s', '2.50 s']);
  assert.ok(isRed(await pixel(page, ...bus)), 'new area covers the old one at the base time');
  await area(page, 1).click();
  assert.ok(isRed(await pixel(page, ...bus)), 'switching areas must not change the stack');
  const tapBus = async () => {
    const box = await page.locator('#photo').boundingBox();
    await page.mouse.click(box.x + box.width * 0.55, box.y + box.height * (456 / 720));
  };
  await tapBus();
  assert.ok(await area(page, 3).isChecked());
  await page.locator('[value=erase]').click();
  await tapBus();
  assert.deepEqual(await pixel(page, ...bus), lake, 'eraser only affects the top area');
  await page.locator('[value=rect]').click();
  await tapBus();
  assert.ok(await area(page, 1).isChecked(), 'tap through the erased hole');
  await page.locator('#undo').click();
  assert.ok(await area(page, 3).isChecked());
  assert.ok(isRed(await pixel(page, ...bus)));
  await page.locator('#clear').click();
  assert.deepEqual(await pixel(page, ...bus), lake);
  await area(page, 1).click();
  await page.locator('#extendArea').check();
  await drag(page, 0.16, 0.42, 0.25, 0.56);
  assert.deepEqual(await times(page), ['2.50 s', '0.55 s', '3.75 s']);
  assert.deepEqual(await pixel(page, 250, 357), turned, 'adding to a lower area keeps upper pixels');
  await area(page, 2).click();
  assert.equal(await page.locator('#extendArea').isChecked(), false);
  await page.locator('#clear').click();
  assert.notDeepEqual(await pixel(page, 250, 357), turned);
  await page.keyboard.press('Control+z');
  assert.deepEqual(await pixel(page, 250, 357), turned);
  assert.deepEqual(await pixel(page, ...bus), lake);
}

async function checkTouch(page) {
  const choose = (key) => page.locator('[data-mobile-page-target="' + key + '"]').tap();
  await page.locator('#playSample').tap();
  await page.locator('#movie canvas').tap();
  assert.ok(await page.locator('#movie').isHidden());
  assert.ok(await page.locator('#sample').isHidden(), 'a tap to stop playback is not an edit');
  assert.deepEqual(await times(page), ['2.50 s', '2.50 s']);
  await choose('tools');
  await page.locator('#clear').tap();
  await page.locator('[value=brush]').tap();
  await setRange(page, '#size', 20);
  await setRange(page, '#softness', 0);
  const tapPhoto = async (x = 704, y = 456) => {
    const box = await page.locator('#photo').boundingBox();
    await page.touchscreen.tap(box.x + (box.width * x) / 1280, box.y + (box.height * y) / 720);
  };
  await tapPhoto();
  await choose('time');
  await page.locator('.frame').first().tap();
  const changed = await pixel(page, 704, 456);
  assert.ok(!isRed(changed));
  await choose('tools');
  await page.locator('[value=erase]').tap();
  await setRange(page, '#size', 10);
  await tapPhoto();
  assert.ok(isRed(await pixel(page, 704, 456)));
  await page.locator('#undo').tap();
  assert.deepEqual(await pixel(page, 704, 456), changed);
  await page.locator('#languageButton').tap();
  assert.ok(await page.locator('[value=erase]').isChecked());
  assert.equal(await page.locator('#size').inputValue(), '10');
  assert.equal(await page.locator('#softness').inputValue(), '0');
  assert.ok(await page.locator('#tools').isVisible());
  await choose('export');
  await page.locator('#outputFilename').fill('...');
  const [saved] = await save(page, 'time-brush.png', 1280, 720, [[704, 456]]);
  assert.deepEqual(saved, changed);
  await choose('tools');
  await page.locator('[value=brush]').tap();
  const before = await pixel(page, 250, 357);
  await tapPhoto(250, 357);
  assert.equal(await page.locator('#areaPicker').inputValue(), '2');
  await choose('time');
  await page.locator('.frame').nth(6).tap();
  const cat = await pixel(page, 250, 357);
  assert.notDeepEqual(cat, before);
  assert.deepEqual(await times(page), ['2.50 秒', '0.00 秒', '3.75 秒']);
  await page.locator('#zoom').tap();
  assert.ok(await page.locator('#detail').isVisible());
  assert.deepEqual(await windowLimits(page), [275, 375, 475]);
  await page.locator('.frame').filter({ hasText: '3.67' }).tap();
  assert.deepEqual(await windowLimits(page), [275, 367, 475]);
  await page.locator('#recenter').tap();
  assert.deepEqual(await windowLimits(page), [267, 367, 467]);
  await page.locator('.frame').filter({ hasText: '3.75' }).tap();
  await choose('tools');
  assert.ok(await page.locator('#detail').isHidden());
  await page.locator('#areaPicker').selectOption('1');
  await page.locator('#extendArea').tap();
  await tapPhoto(1040, 365);
  assert.equal(await page.locator('#areaPicker option').count(), 2);
  await choose('time');
  assert.equal(await page.locator('#seek').inputValue(), '0');
  assert.deepEqual(await windowLimits(page), [0, 0, 100]);
  assert.ok(await page.locator('#detail').isVisible());
  await choose('export');
  assert.ok(await page.locator('#detail').isHidden());
  assert.deepEqual(await save(page, 'time-brush.png', 1280, 720, [[704, 456], [250, 357]]), [changed, cat]);
}

async function checkSmallScreen(page) {
  await page.setViewportSize({ width: 320, height: 568 });
  const tab = (key) => page.locator('[data-mobile-page-target="' + key + '"]').tap();
  await page.locator('#quick').tap();
  await tab('tools');
  await page.locator('[value=brush]').tap();
  const box = await page.locator('#photo').boundingBox();
  const mark = async (i) => {
    const { x, y, width, height } = await page.locator('#photo').boundingBox();
    await page.touchscreen.tap(x + width * (0.075 + (i % 3) * 0.35), y + height * (i < 3 ? 0.1 : 0.75));
  };
  // The first tap is under the Play button. Revealing Reset must not push the
  // image down and redirect the browser's compatibility click to that button.
  for (let i = 0; i < 6; i++) {
    await mark(i);
    assert.equal(await page.locator('#areaPicker').inputValue(), String(i + 2));
    assert.deepEqual(await page.locator('#photo').boundingBox(), box);
  }
  const targetVisible = () => page.waitForFunction(() => {
    const list = document.querySelector('#moments').getBoundingClientRect();
    const target = document.querySelector('#moments input:checked').getBoundingClientRect();
    return target.height > 0 && target.top >= list.top && target.bottom <= list.bottom;
  });
  await tab('time');
  await targetVisible();
  assert.ok(await area(page, 7).isChecked());
  await page.locator('#back').tap();
  await tab('tools');
  await page.locator('[value=erase]').tap();
  await setRange(page, '#size', 35);
  await mark(5);
  assert.equal(await page.locator('#areaPicker option').count(), 6, 'erasing an entire area removes it');
  await page.locator('#undo').tap();
  assert.equal(await page.locator('#areaPicker').inputValue(), '7');
  await page.locator('[value=rect]').tap();
  const header = await page.locator('.app-header').boundingBox();
  assert.ok((await page.locator('#photo').boundingBox()).y >= header.y + header.height, 'photo below header');
  // Small marks have their number outside their painted pixels.
  const number = await page.locator('#areaMarkers span').nth(1).boundingBox();
  await page.touchscreen.tap(number.x + number.width / 2, number.y + number.height / 2);
  assert.equal(await page.locator('#areaPicker').inputValue(), '2', 'select a brush area by its badge');
  await page.locator('#areaPicker').selectOption('1');
  await tab('time');
  await targetVisible();
  assert.equal(await page.locator('#seek').inputValue(), '55');
  assert.equal((await times(page)).at(-1), '2.45 s', 'erased area restored with its time');
}

// canPlayType() is only a hint. If an import fails, ask an independent, visible
// video element to decode the same bytes. An app regression must fail whenever
// the browser can read the clip. A timeout is not proof of an unsupported codec.
async function nativeDecode(page, name) {
  const bytes = await fs.readFile(fixture(name));
  return page.evaluate(
    async ({ name, data }) => {
      const type = name.endsWith('.mp4') ? 'video/mp4' : 'video/webm';
      const clip = new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], name, { type });
      const url = URL.createObjectURL(clip);
      const video = document.createElement('video');
      video.playsInline = video.muted = video.controls = true;
      video.preload = 'auto';
      document.body.append(video);
      try {
        return await new Promise((resolve) => {
          const done = (state, extra = {}) => {
            clearTimeout(timer);
            resolve({
              state,
              code: video.error?.code,
              width: video.videoWidth,
              height: video.videoHeight,
              canPlayType: video.canPlayType(type),
              ...extra,
            });
          };
          const timer = setTimeout(() => done('timeout'), 10000);
          video.onerror = () => done('native-error');
          video.onloadeddata = () => {
            video.currentTime = 2;
          };
          video.onseeked = () => {
            const frame = document.createElement('canvas');
            frame.width = video.videoWidth;
            frame.height = video.videoHeight;
            const g = frame.getContext('2d');
            g.drawImage(video, 0, 0);
            done('decoded', { color: [...g.getImageData(frame.width / 2, frame.height / 2, 1, 1).data] });
          };
          video.src = url;
        });
      } finally {
        video.onerror = video.onloadeddata = video.onseeked = null;
        video.removeAttribute('src');
        video.load();
        video.remove();
        URL.revokeObjectURL(url);
      }
    },
    { name, data: bytes.toString('base64') },
  );
}

async function checkVideoZoom(page, name, center) {
  const zoom = page.locator('#zoom');
  // Press the actual button immediately after drawing. Blurring the picture
  // must not move the controls between pointerdown and pointerup.
  await zoom.click();
  assert.deepEqual(await windowLimits(page), [100, 200, 300]);
  const detail = page.locator('#detail');
  const middle = (node) => node.evaluate(c =>
    [...c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data]);
  assert.ok(isRed(await middle(detail)));
  assert.equal(await page.locator('.frame').count(), 25);
  // Seek while the first row is still loading, then replace the row twice.
  await setRange(page, '#seek', 125);
  await result(page);
  assert.ok(isBlue(await middle(detail)));
  assert.deepEqual(await middle(detail), await pixel(page, ...center));
  await page.locator('#recenter').click();
  assert.deepEqual(await windowLimits(page), [25, 125, 225]);
  await page.locator('#baseTime').click();
  await page.locator('#patchTime').click();
  await setRange(page, '#seek', 200);
  await result(page);
  await page.locator('#recenter').click();
  // The real clip changes colour at 1.50 and 3.00 s. Check every candidate,
  // not just the selected canvas or the video element's reported currentTime.
  await page.locator('#film canvas[data-loading]').first().waitFor({ state: 'detached', timeout: 45000 });
  const colors = await page.locator('#film canvas').evaluateAll(nodes =>
    nodes.map(c => [Number(c.nextElementSibling.textContent),
      ...c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data]));
  assert.equal(colors.length, 25);
  for (const [t, ...rgba] of colors) {
    const expected = t < 1.5 || t >= 3 ? isBlue : isRed;
    assert.ok(rgba[3] === 255 && expected(rgba), name + ' zoom at ' + t + ' s: ' + rgba);
  }
  await page.locator('.frame').filter({ hasText: '1.25' }).click();
  await result(page);
  assert.ok(isBlue(await middle(detail)));
  await zoom.click();
  assert.deepEqual(await windowLimits(page), [0, 125, 399]);
  assert.equal(await page.locator('.frame').count(), 9);
  console.log('Time Brush one-second video thumbnails OK', engine, name);
}

async function checkVideoAreas(page, { name, w, h, center, marker, patch, mobile }) {
  if (mobile) await page.locator('[data-mobile-page-target=time]').click();
  await page.locator('#photo').scrollIntoViewIfNeeded();
  // The left side of the corner square comes from the late shot. Leave its
  // right side untouched, beyond the feather, as a control from the base.
  const [x, y] = marker;
  const outside = [x + 16, y];
  const yellow = await pixel(page, ...outside);
  assert.ok(yellow[0] > 180 && yellow[1] > 160 && yellow[2] < 90, 'base corner ' + yellow);
  assert.ok(patch[2] < 160, 'early shot has a dark blue centre');
  await drag(page, (x - 10) / w, (y - 11) / h, (x + 8) / w, (y + 11) / h);
  assert.ok(await area(page, 2).isChecked());
  await setRange(page, '#seek', 350);
  await result(page);
  const pink = await pixel(page, ...marker);
  assert.ok(pink[0] > 160 && pink[1] < 80 && pink[2] > 160, 'late corner ' + pink);
  assert.deepEqual(await pixel(page, ...center), patch, 'first area retained');

  // Force both requests into a single JS turn, before a real seek can finish.
  const switchDuringSeek = (time) => page.evaluate((cs) => {
    document.querySelector('#patchTime').click();
    const seek = document.querySelector('#seek');
    seek.value = cs;
    seek.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('[data-area-id="2"]').click();
    return document.querySelector('#save').disabled;
  }, time);
  assert.ok(await switchDuringSeek(225), 'cannot export pending areas');
  await result(page);
  assert.ok(isRed(await pixel(page, ...center)), 'seek in the now inactive area committed');
  assert.deepEqual(await pixel(page, ...marker), pink, 'active area kept its chosen frame');
  assert.equal(await page.locator('#seek').inputValue(), '350');
  assert.ok(await switchDuringSeek(0));
  await result(page);
  if (mobile) await page.locator('[data-mobile-page-target=tools]').click();
  await page.evaluate(() => {
    document.querySelector('#clear').click();
    document.querySelector('#appToastAction').click();
  });
  await result(page);
  assert.deepEqual((await times(page)).slice(1), ['0.00 s', '3.50 s']);
  if (mobile) await page.locator('[data-mobile-page-target=export]').click();
  const output = await save(page, 'CON-file.png', w, h, [center, marker, outside]);
  assert.deepEqual(output, [patch, pink, yellow], name + ' three times in one PNG');
  if (name === 'landscape.mp4') {
    // A paused MP4 can report the requested currentTime while still showing
    // the last shot after a backward seek. Check the actual area and the PNG.
    for (const cs of [314, 115, 316, 88, 392, 52]) {
      await setRange(page, '#seek', cs);
      await result(page);
      const color = await pixel(page, ...marker);
      const matches = cs >= 300
        ? color[0] > 160 && color[1] < 80 && color[2] > 160
        : color[0] < 70 && color[1] > 160 && color[2] < 80;
      assert.ok(matches, name + ' area rewind ' + cs + ' cs: ' + color);
      assert.deepEqual(await pixel(page, ...center), patch, 'rewind only affects the selected area');
    }
    const green = await pixel(page, ...marker);
    const rewound = await save(page, 'CON-file.png', w, h, [center, marker, outside]);
    assert.deepEqual(rewound, [patch, green, yellow], 'export after rewind');
    console.log('Time Brush area rewind and PNG OK', engine, name);
  }
  console.log('Time Brush multi-area video seeks and PNG OK', engine, name);
}

async function checkVideo(page) {
  const decoded = [];
  const clips = ['landscape.webm', 'portrait.webm', 'landscape.mp4', 'rotated.mp4'];
  for (const name of clips) {
    const mobile = name === 'portrait.webm' || name === 'rotated.mp4';
    await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1360, height: 900 });
    const fileInput = page.locator(mobile ? '#anyFile' : '#videoFile');
    if (name === 'landscape.webm') {
      // Exercise the real desktop drop handler, including a filename that must remain plain text.
      const bytes = await fs.readFile(fixture(name));
      await page.evaluate((base64) => {
        const transfer = new DataTransfer();
        const data = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        transfer.items.add(new File([data], '<b>lake</b>.webm', { type: 'video/webm' }));
        const drop = document.querySelector('#drop');
        for (const type of ['dragenter', 'dragover', 'drop']) {
          const event = new Event(type, { bubbles: true, cancelable: true });
          Object.defineProperty(event, 'dataTransfer', { value: transfer });
          drop.dispatchEvent(event);
        }
      }, bytes.toString('base64'));
      assert.equal(await page.locator('#sourceName b').count(), 0);
    } else {
      await fileInput.setInputFiles(fixture(name));
      assert.equal(await fileInput.inputValue(), '');
    }
    await page.locator('#editor:is([data-phase=result],[data-phase=error])').waitFor({ state: 'attached' });
    assert.ok(await page.locator('#playSample').isHidden(), name + ' has no sample controls');
    if ((await page.locator('#editor').getAttribute('data-phase')) === 'error') {
      const native = await nativeDecode(page, name);
      const message = await page.locator('#openStatus').textContent();
      console.log('Time Brush native decoder comparison', engine, name, JSON.stringify(native), message);
      assert.ok(
        native.state === 'native-error' && [3, 4].includes(native.code),
        engine + ' failed a video without an independent native decode error: ' + name,
      );
      assert.match(message, /Cannot read this video/);
      assert.ok(await page.locator('#save').isDisabled());
      assert.ok(await page.locator('#photo').isHidden());
      assert.ok(await page.locator('#retry').isEnabled());
      await page.locator('#sample').click();
      await result(page);
      continue;
    }
    decoded.push(name);
    const intrinsic = await page.locator('video').evaluate((v) => [v.videoWidth, v.videoHeight]);
    const [w, h] = intrinsic;
    assert.deepEqual(await page.locator('#photo').evaluate((c) => [c.width, c.height]), intrinsic);
    if (name !== 'rotated.mp4') assert.deepEqual(intrinsic, mobile ? [180, 320] : [320, 180]);
    const rotated = name === 'rotated.mp4' && h > w;
    const center = [w / 2, h / 2],
      marker = [24, rotated ? h - 24 : 24];
    const before = await pixel(page, ...center);
    const reference = await pixel(page, ...marker);
    assert.ok(isRed(before), name + ' initial frame ' + before);
    assert.ok(reference[0] > 180 && reference[1] > 160, name + ' orientation ' + reference);
    const currentName = await page.locator('#outputFilename').inputValue();
    assert.match(currentName, /-time-brush$/);
    assert.ok(await page.locator('#patchTime').isDisabled());
    if (name === 'portrait.webm') {
      // A seek can finish before the new frame replaces the previous surface.
      // Cross both cuts repeatedly, including positions between frame starts.
      for (const cs of [0, 250, 380, 160, 120, 200, 30, 210, 375, 200]) {
        await setRange(page, '#seek', cs);
        await result(page);
        const color = await pixel(page, ...center);
        const matches = cs >= 150 && cs < 300
          ? isRed(color)
          : isBlue(color) && (cs < 150 ? color[2] < 160 : color[2] > 180);
        assert.ok(matches, name + ' seek ' + cs + ' cs: ' + color);
      }
      console.log('Time Brush repeated seeks OK', engine, name);
    }
    // Drag in normalized coordinates on both a wide image and a letterboxed tall image.
    await drag(page, 0.29, 0.28, 0.71, 0.72);
    assert.ok(await page.locator('#patchTime').isChecked());
    await checkVideoZoom(page, name, center);
    await page.locator('.frame').first().click();
    await result(page);
    const patch = await pixel(page, ...center);
    assert.ok(isBlue(patch), name + ' selected area ' + patch);
    assert.deepEqual(await pixel(page, ...marker), reference, name + ' unchanged outside mask');
    assert.equal(await page.locator('#seek').inputValue(), '0');
    await page.locator('#languageButton').click();
    assert.equal(await page.locator('#outputFilename').inputValue(), currentName);
    assert.deepEqual(await pixel(page, ...center), patch);
    assert.ok(await page.locator('#sourceName').textContent());
    await page.locator('#languageButton').click();
    await page.locator('#compare').click();
    assert.deepEqual(await pixel(page, ...center), before);
    await page.locator('#compare').click();
    if (mobile) await page.locator('[data-mobile-page-target=tools]').click();
    await page.locator('#alignment summary').click();
    await page.locator('#align').click();
    const shift = await page.locator('#offset').innerText();
    assert.equal(shift, rotated ? '-2, -4 px' : '4, -2 px', name + ' known translation');
    await page.locator('#resetShift').click();
    await page.locator('[data-shift="1,0"]').click();
    assert.equal(await page.locator('#offset').innerText(), '1, 0 px');
    await page.locator('#resetShift').click();
    if (mobile) await page.locator('[data-mobile-page-target=export]').click();
    const filename = page.locator('#outputFilename');
    await filename.fill('CON.png');
    const png = await save(page, 'CON-file.png', w, h, [center, marker]);
    assert.deepEqual(png, [patch, reference], name + ' output');
    await checkVideoAreas(page, { name, w, h, center, marker, patch, mobile });
    if (mobile) await page.locator('[data-mobile-page-target=time]').click();
    await page.locator('#zoom').click();
    await page.locator('#sample').click();
    await page.locator('#appConfirmOk').click();
    await result(page);
    assert.equal(await page.locator('video').count(), 0);
    assert.equal(await page.locator('#zoom').getAttribute('aria-pressed'), 'false');
    assert.equal(await page.locator('#film .frame').count(), 9);
    assert.equal(await page.locator('#detail').getAttribute('width'), '1');
    assert.deepEqual(await times(page), ['2.50 s', '2.50 s']);
    assert.equal(await page.locator('#offset').textContent(), '0, 0 px');
    assert.equal(await page.locator('#outputFilename').inputValue(), 'time-brush');
  }
  if (process.env.BK_REQUIRE_ALL_MEDIA === '1') {
    assert.deepEqual(decoded, clips, 'All four videos must decode on the media runner');
  } else if (engine !== 'webkit' || process.platform !== 'win32') {
    assert.ok(decoded.includes('landscape.webm') && decoded.includes('portrait.webm'));
  }
  if (decoded.includes('landscape.webm')) {
    await page.locator('#videoFile').setInputFiles(fixture('brief.webm'));
    await result(page);
    await page.locator('#zoom').click();
    assert.deepEqual(await windowLimits(page), [0, 3, 6]);
    assert.deepEqual(await filmTimes(page), ['0.00', '0.01', '0.02', '0.03', '0.04', '0.05', '0.06']);
    await page.locator('#seek').press('End');
    await result(page);
    assert.equal(await currentFrame(page).textContent(), '0.06');
    assert.ok(await page.locator('#forward').isDisabled());
    console.log('Time Brush 0.07 s clip OK', engine);
  }
  console.log('Time Brush native video decoding', engine, decoded.join(', ') || 'no supported system decoder');
}

async function checkInvalid(page) {
  const input = page.locator('#videoFile');
  for (const [name, mimeType, data, expected] of [
    ['empty.mp4', 'video/mp4', '', /empty/],
    ['no.txt', 'text/plain', 'text', /Cannot read/],
    ['bad.mp4', 'video/mp4', 'broken clip', /Cannot read/],
    ['bad.mp4', 'video/mp4', 'broken clip', /Cannot read/],
  ]) {
    await input.setInputFiles({ name, mimeType, buffer: Buffer.from(data) });
    await phase(page, 'error');
    assert.match(await page.locator('#openStatus').textContent(), expected);
    assert.equal(await input.inputValue(), '');
    assert.ok(await page.locator('#save').isDisabled());
    assert.ok(await page.locator('#photo').isHidden());
    assert.equal(await page.locator('#outputFilename').inputValue(), '');
    assert.equal(await page.locator('#dimensions').textContent(), '');
    assert.equal(await page.locator('.frame').count(), 0);
  }
  await page.locator('#retry').click();
  await phase(page, 'error');
  assert.ok(await page.locator('#retry').isEnabled());
  // Check the size gate without allocating 2 GiB.
  await page.locator('#anyFile').evaluate((input) => {
    const file = new File(['x'], 'large.webm', { type: 'video/webm' });
    Object.defineProperty(file, 'size', { value: 2147483649 });
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    delete input.files;
  });
  await phase(page, 'error');
  assert.match(await page.locator('#openStatus').textContent(), /2 GiB/);
  await page.locator('#sample').click();
  await result(page);
  await page.locator('#outputFilename').fill('猫'.repeat(145));
  await page
    .locator('#videoFile')
    .setInputFiles({ name: 'bad.mp4', mimeType: 'video/mp4', buffer: Buffer.from('no') });
  await page.locator('#appConfirmCancel').click();
  assert.equal(await page.locator('#outputFilename').inputValue(), '猫'.repeat(145));
  await save(page, '猫'.repeat(78) + '.png', 1280, 720, []);
}
// Deterministic callback control for cancellation paths that would otherwise
// depend on the speed of a particular machine's decoder and PNG encoder.
function delayMedia() {
  const desc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'src');
  const revoke = URL.revokeObjectURL.bind(URL);
  window.pending = [];
  window.revoked = [];
  window.frameWatches = [];
  HTMLVideoElement.prototype.requestVideoFrameCallback = function (notify) {
    return window.frameWatches.push({ video: this, notify, cancelled: false }) - 1;
  };
  HTMLVideoElement.prototype.cancelVideoFrameCallback = function (id) {
    const watch = window.frameWatches[id];
    if (watch.video !== this) throw new Error('Wrong decoder cancelled');
    watch.cancelled = true;
  };
  URL.revokeObjectURL = (url) => {
    window.revoked.push(url);
    revoke(url);
  };
  Object.defineProperty(HTMLMediaElement.prototype, 'src', {
    ...desc,
    set(url) {
      window.pending.push([this, url]);
    },
  });
}
async function checkRaces(page) {
  const input = page.locator('#videoFile');
  await page.locator('#playSample').click();
  await input.setInputFiles(fixture('landscape.webm'));
  await phase(page, 'processing');
  assert.ok(await page.locator('#movie').isHidden());
  assert.equal(await page.locator('.frame').count(), 0);
  assert.equal(await page.locator('#save').isDisabled(), true);
  await input.setInputFiles(fixture('portrait.webm'));
  await phase(page, 'processing');
  assert.equal(await page.locator('#pendingName').textContent(), 'portrait.webm');
  await page.evaluate(() => {
    const [old, url] = window.pending[0];
    if (!window.revoked.includes(url)) throw new Error('Previous video still retained');
    const watch = window.frameWatches[0];
    if (watch.video !== old || !watch.cancelled) throw new Error('Old presentation callback still active');
    // A callback already on the event queue must not subscribe again.
    watch.notify(0, { mediaTime: 2 });
    if (window.frameWatches.length !== 2) throw new Error('Stale decoder subscribed again');
    old.dispatchEvent(new Event('loadedmetadata'));
    old.dispatchEvent(new Event('error'));
  });
  assert.equal(await page.locator('#pendingName').textContent(), 'portrait.webm');
  await page.locator('#cancel').click();
  await result(page);
  assert.equal(await page.locator('#outputFilename').inputValue(), 'time-brush');
  assert.ok(
    await page.evaluate(
      () =>
        window.frameWatches.every((watch) => watch.cancelled) &&
        window.pending.every(([video, url]) => !video.isConnected && window.revoked.includes(url)),
    ),
  );
  await page.evaluate(() => {
    window.pending[1][0].dispatchEvent(new Event('seeked'));
    window.pending[1][0].dispatchEvent(new Event('error'));
    HTMLCanvasElement.prototype.toBlob = function (callback) {
      window.finish = callback;
    };
    window.downloads = 0;
    HTMLAnchorElement.prototype.click = function () {
      window.downloads++;
    };
  });
  await page.locator('#save').click();
  assert.ok(await page.locator('#save').isDisabled());
  await page.locator('#quick').click();
  await page.evaluate(() => window.finish(new Blob(['stale'], { type: 'image/png' })));
  assert.equal(await page.evaluate(() => window.downloads), 0);
  assert.ok(await page.locator('#save').isEnabled());
  await page.locator('#save').click();
  await page.evaluate(() => window.finish(null));
  assert.match(await page.locator('#appToastMessage').textContent(), /Could not/);
  await page.locator('#save').click();
  await page.locator('#languageButton').click();
  await input.setInputFiles(fixture('landscape.webm'));
  await phase(page, 'processing');
  await page.evaluate(() => window.finish(new Blob(['stale'], { type: 'image/png' })));
  assert.equal(await page.evaluate(() => window.downloads), 0);
  assert.ok(await page.locator('#save').isDisabled());

  // Reject one decode, then delay the next sample until another file has taken its place.
  await page.evaluate(() => {
    const decode = HTMLImageElement.prototype.decode;
    let fail = true;
    HTMLImageElement.prototype.decode = async function () {
      if (!this.src.startsWith('data:image/webp')) return decode.call(this);
      if (fail) throw new Error('Image unavailable');
      await decode.call(this);
      window.waiting++;
      await window.gate;
    };
    window.delaySample = () => {
      fail = false;
      window.waiting = 0;
      window.gate = new Promise((resolve) => { window.resumeSample = resolve; });
    };
  });
  await page.locator('#cancel').click();
  await phase(page, 'error');
  assert.match(await page.locator('#openStatus').textContent(), /サンプル/);
  assert.ok(await page.locator('#save').isDisabled());
  await page.evaluate(() => window.delaySample());
  await page.locator('#sample').click();
  await phase(page, 'processing');
  await page.waitForFunction(() => window.waiting === 3);
  await input.setInputFiles(fixture('portrait.webm'));
  await page.evaluate(async () => {
    window.resumeSample();
    await new Promise(requestAnimationFrame);
  });
  assert.equal(await page.locator('#pendingName').textContent(), 'portrait.webm');
  assert.ok(await page.locator('#save').isDisabled());
  await page.locator('#cancel').click();
  await result(page);
  assert.ok(await page.locator('#playSample').isVisible());
  assert.equal(await page.locator('#outputFilename').inputValue(), 'time-brush');
}

function denyStorageAndCopy() {
  Storage.prototype.getItem = () => {
    throw new Error('denied');
  };
  Storage.prototype.setItem = () => {
    throw new Error('denied');
  };
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {
      writeText: async () => {
        throw new Error('denied');
      },
    },
  });
}
async function checkDenied(page) {
  await page.locator('#outputFilename').fill('private photo');
  await page.locator('#languageButton').click();
  assert.equal(await page.title(), config.nameJa);
  await page.locator('#helpButton').click();
  await page.locator('[data-bk-about] > summary').click();
  await page.locator('[data-bk-copy]').click();
  const selection = page.locator('[data-bk-select]');
  await selection.waitFor();
  const details = await selection.inputValue();
  assert.ok(details.includes(config.version));
  assert.ok(!details.includes('private photo'));
  await page.keyboard.press('Escape');
  await page.locator('#helpButton').click();
  await page.locator('[data-bk-about] > summary').click();
  assert.ok(await selection.isHidden());
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#outputFilename').inputValue(), 'private photo');
}

async function checkHosted(browser) {
  const content = await fs.readFile(file('index.html'));
  const server = http.createServer((request, response) => {
    response.writeHead(request.url === '/' ? 200 : 404, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    response.end(request.url === '/' ? content : '');
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  try {
    const url = 'http://127.0.0.1:' + server.address().port + '/';
    await scenario(
      browser,
      'HTTP entry, language persistence and zero subrequests',
      async (page) => {
        assert.equal(await page.title(), config.name);
        assert.ok(
          (await page.locator('meta[http-equiv=Content-Security-Policy]').getAttribute('content')).includes(
            "connect-src 'none'",
          ),
        );
        await page.locator('#languageButton').click();
        await page.locator('#quick').click();
        await page.locator('#outputFilename').fill('private');
        assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), [config.slug + ':language']);
        await page.reload();
        await result(page);
        assert.equal(await page.title(), config.nameJa);
        assert.equal(await page.locator('#outputFilename').inputValue(), 'time-brush');
        assert.equal(await page.locator('#seek').inputValue(), '250');
      },
      {
        url,
        init: () => {
          if (!localStorage.length) localStorage.setItem('time-brush:language', 'invalid');
        },
      },
    );
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
async function main() {
  const browser = await require('playwright')[engine].launch();
  try {
    await scenario(browser, 'demo, PNG pixels, keyboard and undo', checkSample);
    await scenario(browser, 'independent times, settings and deletion', checkAreas);
    await scenario(browser, 'one-second close-ups, recentering, alignment and PNG', checkTimeZoom);
    await scenario(browser, 'five-second sample playback, interruption and still export', checkPlayback);
    await scenario(browser, 'overlap order, mask hit testing and add to area', checkOverlap);
    await scenario(browser, 'self-extract, touch brush and eraser', checkTouch, { url: packed, phone: true });
    await scenario(browser, 'small-screen area list and full erase', checkSmallScreen, { phone: true });
    await scenario(browser, 'video import, geometry and error recovery', checkVideo);
    await scenario(browser, 'invalid files, retry and name limits', checkInvalid);
    await scenario(browser, 'cancel, replacement and stale callbacks', checkRaces, { init: delayMedia });
    await scenario(browser, 'storage and clipboard denied', checkDenied, { init: denyStorageAndCopy });
    await checkHosted(browser);
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
