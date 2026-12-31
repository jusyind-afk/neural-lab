import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';

const browser = await chromium.launch({channel:'chrome'});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(8500);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:8100/');
  for (const width of [1360,375]) {
    await page.setViewportSize({width,height:850});
    await page.screenshot({path:`preview-${width}.png`,fullPage:true});
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await page.click('[data-kind=rings]');
  await page.click('#reset');
  assert.equal(Number(await page.innerText('#epoch')),0);
  await page.click('#step');
  assert.equal(Number(await page.innerText('#epoch')),1);
  const before = await page.locator('#field').evaluate(c=>c.toDataURL());
  await page.click('#play');
  await page.waitForFunction(()=>Number(document.querySelector('#epoch').textContent)>10);
  await page.click('#play');
  assert.ok(before!==await page.locator('#field').evaluate(c=>c.toDataURL()));
  await page.click('#guide');
  await page.locator('#help[open]').waitFor();
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
