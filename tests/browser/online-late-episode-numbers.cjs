const assert = require('node:assert/strict');
const { chromium, webkit, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { setup } = require('../fixtures/native-browser.cjs');
const { stage } = require('../fixtures/online-browser.cjs');

async function prepare(page) {
 await stage(page, true, 2, false, 16, { lateEpisodeNumbers: [1, 2, 5], fixtureProgress: false, view: 'list' });
 await page.addStyleTag({ content: '.explorer__files-body .scroll { height: 420px !important; overflow-y: auto !important; } .explorer__files-body .scroll__content { height: auto !important; }' });
 await page.waitForFunction(() => document.querySelectorAll('.nova-card').length === 16);
 await page.evaluate(() => {
  const box = document.querySelector('.nova__list').closest('.scroll');
  const originals = [...box.querySelectorAll('.online-prestige--full')];
  const cards = [...document.querySelectorAll('.nova-card')];
  window.qaNumber = (index, number) => {
   const origin = originals[index];
   const slot = origin.querySelector('.online-prestige__episode-number') || document.createElement('div');
   slot.className = 'online-prestige__episode-number';
   slot.textContent = number;
   if (!slot.isConnected) origin.append(slot);
  };
  window.qaGesture = type => box.dispatchEvent(new TouchEvent(type, { bubbles: true }));
  window.qaMoveAfter = (index, after) => originals[after].after(originals[index]);
  window.qaScrollToCard = index => {
   const y = cards[index].getBoundingClientRect().top - box.getBoundingClientRect().top;
   box.scrollTop += y + 7;
  };
  window.qaEpisodeState = (index, currentIndex = index) => {
   const current = [...document.querySelectorAll('.nova-card')];
   const card = current[currentIndex];
   return { count: current.length, kept: card === cards[index], number: card?.querySelector('.pt-episode-number')?.textContent,
    offset: card?.getBoundingClientRect().top - box.getBoundingClientRect().top, scroll: box.scrollTop,
    hero: document.querySelector('.nova-btn--main')?.getAttribute('aria-label') };
  };
 });
}

async function run(browser, name) {
 const { page, context, errors } = await setup(browser, { ...devices['iPhone 15 Pro'], mode: 'mobile' });
 try {
  await prepare(page);
  await page.evaluate(() => {
   qaGesture('touchstart');
   qaScrollToCard(4);
  });
  const firstScroll = await page.evaluate(() => qaEpisodeState(4));
  assert.ok(firstScroll.scroll > 0, 'First gesture starts below the top');
  await page.evaluate(() => qaNumber(0, 1));
  await page.waitForFunction(() => qaEpisodeState(4).hero?.includes('Серия 1'), null, { timeout: 5000 });
  assert.ok((await page.evaluate(() => qaEpisodeState(4))).kept, 'Confirming the number must keep the original cards');
  await page.evaluate(() => qaNumber(4, 24));
  await page.waitForFunction(() => qaEpisodeState(4).number?.includes('24'), null, { timeout: 5000 });
  const corrected = await page.evaluate(() => qaEpisodeState(4));
  assert.ok(corrected.kept, 'Renumbering in the same position keeps the original card node');
  assert.equal(corrected.count, 16);
  assert.ok(Math.abs(corrected.offset - firstScroll.offset) <= 2, 'The viewport keeps the same position during an in-place correction');

  await page.evaluate(() => {
   qaScrollToCard(6);
   qaNumber(1, 1);
   qaMoveAfter(2, 8);
  });
  const before = await page.evaluate(() => qaEpisodeState(6));
  await page.waitForTimeout(330);
  const held = await page.evaluate(() => qaEpisodeState(6));
  assert.equal(held.count, 16, 'Reordering playable rows waits while the finger stays down');
  assert.ok(held.kept);
  await page.evaluate(() => qaGesture('touchend'));
  await page.waitForFunction(() => qaEpisodeState(6, 4).count === 15, null, { timeout: 5000 });
  const after = await page.evaluate(() => qaEpisodeState(6, 4));
  assert.match(after.number, /Серия 7\b/);
  assert.ok(Math.abs(after.offset - before.offset) <= 2, 'The same episode stays at the same viewport offset after the reorder: '+JSON.stringify({before,after}));
  assert.deepEqual(errors, []);
  console.log(name, 'first gesture, late confirmation, in-place renumbering and deferred reorder', JSON.stringify({
   firstScroll: firstScroll.scroll, before: before.offset, after: after.offset
  }));
 } finally {
  await context.close();
 }
}

(async () => {
 for (const [name, engine, executablePath] of [
  ['Chromium', chromium, process.env.CHROMIUM_EXECUTABLE],
  ['WebKit', webkit, process.env.WEBKIT_EXECUTABLE]
 ]) {
  const browser = await engine.launch({ headless: true, executablePath });
  try { await run(browser, name); }
  finally { await browser.close(); }
 }
})().catch(error => {
 console.error(error);
 process.exitCode = 1;
});
