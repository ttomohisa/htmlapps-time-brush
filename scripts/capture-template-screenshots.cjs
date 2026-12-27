'use strict';
// Refresh the README from the interactive, generated app without injecting UI.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const browser = await require('playwright').chromium.launch();
  try {
    const url = pathToFileURL(path.resolve(__dirname, '../dist/index.html')).href;
    for (const [width, height, name] of [[1360, 900, 'screenshot.png'], [390, 844, 'screenshot-mobile.png']]) {
      const mobile = width < 820;
      const page = await browser.newPage({
        viewport: { width, height }, deviceScaleFactor: 1, locale: 'ja-JP', hasTouch: mobile,
      });
      try {
        await page.goto(url);
        await page.locator('#editor[data-phase=result]').waitFor();
        // Use the two sample shortcuts to show three independent timestamps.
        await page.locator('#quick').click();
        await page.locator('#quickCat').click();
        await page.mouse.move(0, 0);
        assert.deepEqual(await page.locator('#moments .value').allTextContents(),
          ['2.50 秒', '0.55 秒', '3.75 秒']);
        assert.equal(await page.locator('#areaMarkers .current').textContent(), '2');
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({path: path.resolve(__dirname, '../assets', name), animations:'disabled'});
      } finally { await page.close(); }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
