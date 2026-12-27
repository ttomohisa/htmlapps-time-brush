'use strict';
// Capture the same edit for both localized READMEs and the Browser Kitty listing.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const browser = await require('playwright').chromium.launch();
  try {
    const url = pathToFileURL(path.resolve(__dirname, '../dist/index.html')).href;
    for (const locale of ['ja-JP', 'en-US']) {
      const english = locale === 'en-US';
      const unit = english ? 's' : '秒';
      for (const [width, height] of [[1360, 900], [390, 844]]) {
        const mobile = width < 820;
        const name = 'screenshot' + (mobile ? '-mobile' : '') + (english ? '-en' : '') + '.png';
        const page = await browser.newPage({
          viewport: { width, height }, deviceScaleFactor: 1, locale, hasTouch: mobile,
        });
        try {
          await page.goto(url);
          await page.locator('#editor[data-phase=result]').waitFor();
          assert.equal(await page.locator('html').getAttribute('lang'), english ? 'en' : 'ja');
          // Use the two sample shortcuts to show three independent timestamps.
          await page.locator('#quick').click();
          await page.locator('#quickCat').click();
          await page.locator('#zoom').click();
          assert.equal(await page.locator('#film button').count(), 25);
          assert.ok(await page.locator('#detail').isVisible());
          await page.locator('#film canvas[data-loading]').first().waitFor({ state: 'detached' });
          await page.mouse.move(0, 0);
          assert.deepEqual(
            await page.locator('#moments .value').allTextContents(),
            ['2.50', '0.55', '3.75'].map(time => time + ' ' + unit),
          );
          assert.equal(await page.locator('#areaMarkers .current').textContent(), '2');
          await page.evaluate(() => document.fonts.ready);
          await page.screenshot({ path: path.resolve(__dirname, '../assets', name), animations: 'disabled' });
        } finally { await page.close(); }
      }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
