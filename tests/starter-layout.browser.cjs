'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const config = require('../app.config.json');
const fs = require('node:fs');
const license = fs.readFileSync(path.resolve(__dirname, '../LICENSE'), 'utf8').trim();
const icon = 'data:image/svg+xml;base64,' +
  fs.readFileSync(path.resolve(__dirname, '../assets/favicon.svg')).toString('base64');
const repositoryUrl = 'https://github.com/' + config.repository.owner + '/' + config.repository.name;
const engine = process.env.BK_BROWSER || 'chromium';
const local = (name) => pathToFileURL(path.resolve(__dirname, '../dist', name)).href;

async function checkShell(page) {
  assert.equal(await page.locator('link[rel=icon]').getAttribute('href'), icon);
  assert.equal(await page.locator('#appBrandIcon').getAttribute('src'), icon);
  await page.locator('#appBrandIcon').evaluate((image) => image.decode());
  assert.equal(await page.locator('header #versionBadge, header .version-badge, #guaranteesTitle').count(), 0);
  assert.equal(await page.locator('footer #footerVersion').textContent(), 'v' + config.version);
  assert.match(await page.locator('footer').textContent(), /MIT License/);
  assert.equal(await page.locator('footer #footerRepo').getAttribute('href'), repositoryUrl);
  assert.equal(await page.locator('footer #footerRepo').getAttribute('rel'), 'noopener noreferrer');
}

async function checkHelp(page, language) {
  const help = page.locator('#helpDialog'),
    openButton = page.locator('#helpButton');
  await openButton.focus();
  await page.keyboard.press('Enter');
  await help.waitFor({ state: 'visible', timeout: 5000 });
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY), 'hidden');
  assert.ok(await help.locator('[data-i18n="helpPrivacyBody"]').isVisible());
  assert.equal(await page.locator('main [data-i18n="buildInfo"]').count(), 0);
  assert.equal(
    await help.locator('#helpTitle').textContent(),
    language === 'ja' ? '使い方と注意事項' : 'How to use & notes',
  );
  assert.match(await help.locator('[data-i18n=helpSave]').textContent(), /PNG/);
  assert.match(await help.locator('[data-i18n=helpSample]').textContent(), language === 'ja' ? /5秒/ : /five-second/);
  assert.match(await help.locator('[data-i18n=helpZoom]').textContent(), language === 'ja' ? /前後1秒/ : /±1 sec/);
  assert.equal(await help.locator('[data-drop-hint]').isVisible(), page.viewportSize().width > 820);
  assert.equal(await help.locator('.files-help').isVisible(), page.viewportSize().width <= 820);
  assert.ok(
    await help.evaluate(
      (e) => e.getBoundingClientRect().top >= 0 && e.getBoundingClientRect().bottom <= innerHeight + 1,
    ),
  );
  const about = help.locator('.dialog-body > details.help-build-info:last-child');
  const summary = about.locator(':scope > summary');
  assert.equal(
    await summary.locator('[data-i18n="buildInfo"]').textContent(),
    language === 'ja' ? 'アプリ情報' : 'About this app',
  );
  assert.equal(await summary.locator('svg.about-icon').count(), 1);
  assert.ok(!(await about.locator('#buildVersion').isVisible()));
  await summary.press('Enter');
  assert.ok(await help.isVisible(), 'keyboard activation inside Help must not dismiss it');
  assert.equal(await about.locator('#buildVersion').textContent(), config.version);
  assert.ok(await about.locator('#buildVersion').isVisible());
  assert.equal(await about.locator('#appLicense').textContent(), 'MIT License');
  const built = await page.evaluate(() => window.StandaloneAssets.manifest.generatedAtUtc);
  assert.equal(await about.locator('#builtAt').textContent(), built.slice(0, 16).replace('T', ' ') + ' UTC');
  assert.equal(
    await about.locator('#thirdParty').isVisible(),
    await page.evaluate(() => window.StandaloneAssets.manifest.dependencies.length > 0),
  );
  const disclosure = about.locator('.license-details > summary').first();
  await disclosure.press('Space');
  const licenseText = about.locator('#appLicenseText');
  assert.ok(await licenseText.isVisible());
  assert.equal((await licenseText.textContent()).trim(), license);
  const body = help.locator('.dialog-body');
  // WebKit can restore the focused summary's scroll position on the first
  // paint after Space. Scroll the expanded content, then check the next paint.
  await body.evaluate(async (e) => {
    const painted = () =>
      new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    await painted();
    e.scrollTo({ top: e.scrollHeight, behavior: 'instant' });
    await painted();
  });
  assert.ok(await body.evaluate((e) => e.scrollWidth <= e.clientWidth));
  assert.ok(
    await body.evaluate(
      (e) =>
        /^(auto|scroll)$/.test(getComputedStyle(e).overflowY) &&
        Math.abs(e.scrollHeight - e.clientHeight - e.scrollTop) <= 1,
    ),
    'Help must scroll to the bottom',
  );
  // On a landscape phone the About actions can be taller than the viewport.
  // Check the last action and the end of the license independently.
  assert.ok(
    await about.locator('[data-bk-copy]').evaluate((e) => e.getBoundingClientRect().bottom <= innerHeight),
  );
  await licenseText.evaluate((e) => e.scrollIntoView({ block: 'end', behavior: 'instant' }));
  assert.ok(
    await licenseText.evaluate((e) => {
      const box = e.closest('.dialog-body').getBoundingClientRect();
      const bottom = e.getBoundingClientRect().bottom;
      return bottom > Math.max(0, box.top) && bottom <= Math.min(innerHeight, box.bottom) + 1;
    }),
    'Last line of the license must be visible in Help',
  );
  assert.ok(await page.locator('#closeHelpButton').evaluate((e) => e.getBoundingClientRect().top >= 0));
  await page.keyboard.press('Escape');
  await help.waitFor({ state: 'hidden', timeout: 5000 });
  assert.ok(await openButton.evaluate((e) => document.activeElement === e));
  assert.notEqual(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY), 'hidden');
  await openButton.click();
  assert.ok(!(await about.locator('#buildVersion').isVisible()));
  await page.locator('#closeHelpButton').click();
  await help.waitFor({ state: 'hidden', timeout: 5000 });
  await openButton.click();
  await page.mouse.click(2, 2);
  await help.waitFor({ state: 'hidden', timeout: 5000 });
}

async function checkHeader(page, language) {
  const ja = language === 'ja';
  const header = page.locator('h1.brand-name');
  assert.equal(await page.locator('h1').count(), 1);
  assert.equal(await header.textContent(), ja ? config.nameJa : config.name);
  assert.equal(await page.title(), ja ? config.nameJa : config.name);
  assert.equal(
    await page.locator('#description').textContent(),
    ja ? config.descriptionJa : config.description,
  );
  assert.ok(
    await header.evaluate((e) => e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1),
  );
  assert.equal(await page.locator('#languageButton').textContent(), ja ? 'EN' : 'JA');
  const languageButton = page.locator('#languageButton'),
    help = page.locator('#helpButton');
  for (const [button, label] of [
    [languageButton, ja ? '英語に切り替え' : 'Switch to Japanese'],
    [help, ja ? '使い方と注意事項' : 'How to use & notes'],
  ]) {
    assert.equal(await button.getAttribute('title'), label);
    assert.equal(await button.getAttribute('aria-label'), label);
    const style = await button.evaluate((el) => {
      const css = getComputedStyle(el);
      return [
        css.borderTopWidth,
        css.backgroundColor,
        css.getPropertyValue('-webkit-tap-highlight-color'),
        css.touchAction,
      ];
    });
    assert.equal(style[0], '0px');
    assert.equal(style[1], 'rgba(0, 0, 0, 0)');
    if (style[2]) assert.equal(style[2], 'rgba(0, 0, 0, 0)');
    assert.equal(style[3], 'manipulation');
    const box = await button.boundingBox();
    assert.equal(box.width, 44);
    assert.equal(box.height, 44);
  }
  const a = await languageButton.boundingBox(),
    b = await help.boundingBox();
  const gap = await page.evaluate(() => (matchMedia('(max-width: 680px), (pointer: coarse)').matches ? 8 : 16));
  assert.equal(b.x - a.x - a.width, gap);
  assert.equal(a.y, b.y);
  assert.equal((await help.locator('svg').boundingBox()).width, 20);
  await languageButton.focus();
  await page.keyboard.press('Tab');
  assert.ok(
    await help.evaluate(
      (el) =>
        el === document.activeElement &&
        el.matches(':focus-visible') &&
        getComputedStyle(el).outlineStyle !== 'none',
    ),
  );
}

async function checkLayout(page, width, height, language) {
  const mobile = width <= 820;
  const label = [engine, width, height, language].join(' ');
  const visible = (selector) => page.locator(selector).isVisible();
  assert.equal(await visible('.local-badge'), !mobile);
  assert.equal(await visible('body > footer'), !mobile);
  assert.equal(await visible('.drop [data-drop-hint]'), !mobile);
  assert.equal(await visible('#files'), mobile);
  assert.equal(await visible('#pages'), mobile);
  assert.equal(await page.locator('#videoFile').getAttribute('accept'), 'video/*');
  assert.equal(await page.locator('#anyFile').getAttribute('accept'), null);
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), 'light');
  assert.equal(await page.locator('.frame').count(), 9);
  assert.equal(await page.locator('#photo').getAttribute('width'), '1280');
  const box = await page.locator('#photo').boundingBox();
  assert.ok(Math.abs(box.width / box.height - 16 / 9) < 0.02, label + ' picture proportions');
  const play = page.locator('#playSample');
  const title = language === 'ja' ? 'サンプルを再生（5秒）' : 'Play sample (5 seconds)';
  assert.equal(await play.getAttribute('aria-label'), title);
  assert.equal(await play.getAttribute('title'), title);
  assert.ok(await play.isEnabled());
  for (const selector of ['#choose', '#playSample', '#guide', '#compare', '#back', '#forward', '#zoom', '#quick', '#undo', '#redo']) {
    const control = page.locator(selector);
    assert.ok(await control.evaluate((el) => el.offsetHeight >= 44 && el.offsetWidth >= 44), label + ' target ' + selector);
    assert.ok(await control.locator('svg[aria-hidden=true]').count());
  }
  assert.ok(await page.locator('.preview-toolbar').evaluate((toolbar) => {
    const captions = toolbar.querySelectorAll('.toggle span');
    return toolbar.scrollWidth <= toolbar.clientWidth + 1 &&
      [...captions].every((el) => el.clientHeight <= Math.ceil(parseFloat(getComputedStyle(el).lineHeight)));
  }), label + ' toolbar with single-line labels');
  const pages = ['time', 'tools', 'export'];
  if (mobile) {
    const bar = await page.locator('#pages').boundingBox();
    assert.ok(Math.abs(bar.y + bar.height - height) < 1, label + ' fixed bottom navigation');
    const zoom = await page.locator('#zoom').boundingBox();
    assert.ok(zoom.y >= 0 && zoom.y + zoom.height <= bar.y + 1, label + ' zoom above mobile navigation');
    assert.ok(
      await page.locator('#quick').evaluate((button) => {
        const rect = button.getBoundingClientRect();
        return (
          document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)?.closest('button') ===
          button
        );
      }),
      label + ' demo button must be reachable on first load',
    );
    for (const pageName of [...pages, 'time']) {
      await page.locator('[data-mobile-page-target="' + pageName + '"]').tap();
      for (const id of pages)
        assert.equal(await visible('#' + id), id === pageName, label + ' active tab ' + pageName);
      assert.ok(await visible('#photo'));
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        label + ' overflow on ' + pageName,
      );
    }
  } else {
    for (const name of pages) assert.ok(await visible('#' + name));
    const footer = await page.locator('.footer-inner').boundingBox();
    const main = await page.locator('#editor').boundingBox();
    assert.ok(Math.abs(footer.x - main.x) < 1);
    assert.ok(Math.abs(footer.width - main.width) < 1);
  }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), label + ' overflow');
  assert.ok(
    await page.evaluate(() => {
      const stage = document.querySelector('#stage').getBoundingClientRect();
      const seek = document.querySelector('#seek').getBoundingClientRect();
      const controls = document.querySelector('#time').getBoundingClientRect();
      return (
        (Math.abs(controls.top - stage.bottom) < 20 && seek.top - stage.bottom < 125) ||
        (Math.abs(controls.left - stage.right) < 20 && seek.left - stage.right < 90)
      );
    }),
    label + ' transport next to image',
  );
}

async function checkAreaControls(page, width, language) {
  const mobile = width <= 820;
  const label = [engine, width, language, 'multiple areas'].join(' ');
  await page.locator('#quick').click();
  await page.locator('#quickCat').click();
  assert.equal(await page.locator('#moments label').count(), 3, label);
  assert.equal(await page.locator('#areaMarkers span:visible').count(), 2, label);
  async function checkControls(selector) {
    // The second shortcut replaces the demo actions and reflows the time
    // controls. Measure the painted layout, including any fallback fonts.
    const failures = await page.locator(selector).evaluateAll(async (elements) => {
      await document.fonts.ready;
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      const problems = [];
      if (document.documentElement.scrollWidth > innerWidth) {
        problems.push({ pageWidth: document.documentElement.scrollWidth, innerWidth });
      }
      if (!elements.length) problems.push('Missing controls');
      for (const el of elements) {
        const { left, right, height } = el.getBoundingClientRect();
        const { clientWidth, scrollWidth } = el;
        if (left < 0 || right > innerWidth || height < 44 || scrollWidth > clientWidth + 1) {
          problems.push({ control: el.id || el.innerText, left, right, height, clientWidth, scrollWidth });
        }
      }
      return problems;
    });
    assert.deepEqual(failures, [], label + ' ' + selector);
  }
  await checkControls('#moments label > span');
  const zoom = page.locator('#zoom');
  assert.equal(await zoom.locator('span').textContent(), language === 'ja' ? '前後1秒' : '±1 sec');
  if (mobile) await zoom.tap();
  else await zoom.click();
  // Read both boxes together, before the animation frames in checkControls.
  // With reduced motion the active frame should already be fully in view.
  const [strip, target] = await page.locator('#film').evaluate(film =>
    [film, film.querySelector('button[aria-pressed=true]')].map(el => {
      const { left, right, bottom, width } = el.getBoundingClientRect();
      return { left, right, bottom, width };
    }));
  assert.ok(target.width >= 44 && target.left >= strip.left && target.right <= strip.right, label + ' selected frame');
  if (mobile) {
    const bar = await page.locator('#pages').boundingBox();
    assert.ok(target.bottom <= bar.y + 1, label + ' frame above mobile navigation');
  } else await checkControls('#earlier, #later');
  await checkControls('#zoom, #recenter');
  const pane = await page.locator('#detail').boundingBox();
  const picture = await page.locator('#photo').boundingBox();
  assert.ok(pane && pane.width > 80 && pane.x >= picture.x + picture.width, label + ' close-up beside photo');
  await zoom.click();
  if (mobile) await page.locator('[data-mobile-page-target=tools]').tap();
  await checkControls('#areaPicker, #clear, .add-strokes');
  await page.locator('#areaPicker').selectOption('1');
  if (mobile) await page.locator('[data-mobile-page-target=time]').tap();
  assert.ok(await page.locator('#patchTime').isChecked(), label + ' target switch');
  await page.locator('#sample').click();
  await page.locator('#appConfirmOk').click();
  await page.locator('#editor[data-phase="result"]').waitFor();
  await page.evaluate(() => window.scrollTo(0, 0));
}

(async () => {
  const browser = await require('playwright')[engine].launch();
  try {
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [540, 350],
      [740, 360],
      [1360, 900],
    ]) {
      const context = await browser.newContext({
        viewport: { width, height },
        locale: 'ja-JP',
        colorScheme: 'dark',
        reducedMotion: 'reduce',
        hasTouch: width <= 820,
      });
      try {
        const page = await context.newPage();
        page.setDefaultTimeout(12000);
        const errors = [],
          requests = [];
        page.on('pageerror', (e) => errors.push(String(e)));
        page.on('console', (message) => {
          if (message.type() === 'error') errors.push(message.text());
        });
        page.on('request', (r) => {
          if (/^https?:/i.test(r.url())) requests.push(r.url());
        });
        await page.goto(local('index.html'));
        await page.locator('#editor[data-phase="result"]').waitFor();
        await checkShell(page);
        const font = await page.locator('.brand-name').evaluate((e) => getComputedStyle(e).fontSize);
        for (const language of ['ja', 'en']) {
          if (language === 'en') await page.locator('#languageButton').click();
          assert.equal(await page.locator('html').getAttribute('lang'), language);
          await checkHeader(page, language);
          assert.equal(await page.locator('.brand-name').evaluate((e) => getComputedStyle(e).fontSize), font);
          await checkLayout(page, width, height, language);
          await checkHelp(page, language);
          await checkAreaControls(page, width, language);
        }
        await page.goto(local('index.self-extract.html'));
        await page.locator('#editor[data-phase="result"]').waitFor({ timeout: 20000 });
        await checkShell(page);
        await checkHelp(page, await page.locator('html').getAttribute('lang'));
        assert.deepEqual(errors, []);
        assert.deepEqual(requests, []);
        console.log('Time Brush layout OK', engine, width + 'x' + height, 'ja/en, Help, About, file:// x 2');
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
