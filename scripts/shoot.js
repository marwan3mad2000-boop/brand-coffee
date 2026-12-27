#!/usr/bin/env node
/**
 * Screenshot pass for the HABBA site.
 * Requires the server on http://localhost:3000 and puppeteer-core + a local Chrome.
 *   node scripts/shoot.js [baseUrl]
 */
const path = require('path');
const fs = require('fs');
const puppeteer = require('puppeteer-core');

const BASE = process.argv[2] || 'http://localhost:3000';
const OUT = path.join(__dirname, '..', 'screenshots');
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

fs.mkdirSync(OUT, { recursive: true });

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function settle(page) {
  await page.evaluate(() => document.fonts.ready);
  await wait(700);
}

async function scrollTo(page, y) {
  await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
  await wait(650);
}

async function scrollToSection(page, selector, offset = 90) {
  const y = await page.evaluate((sel, off) => {
    const el = document.querySelector(sel);
    return el ? el.getBoundingClientRect().top + window.scrollY - off : 0;
  }, selector, offset);
  await scrollTo(page, y);
}

async function main() {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--force-color-profile=srgb'],
  });

  const shots = [];
  async function shot(page, name) {
    const file = path.join(OUT, name + '.png');
    await page.screenshot({ path: file });
    shots.push(name);
  }

  /* ---------- desktop ---------- */
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await page.goto(BASE, { waitUntil: 'networkidle0' });
  await settle(page);

  await scrollTo(page, 0);
  await shot(page, '01-hero-1440');

  const heroSpan = await page.evaluate(() => document.getElementById('hero').offsetHeight - window.innerHeight);
  await scrollTo(page, Math.round(heroSpan * 0.62));
  await shot(page, '02-hero-scrolled-1440');

  await scrollToSection(page, '#roasts');
  await shot(page, '03-roasts-1440');

  await page.evaluate(() => {
    const tab = document.querySelector('.roast-tab[data-roast="dark"]');
    if (tab) tab.click();
  });
  await wait(900);
  await shot(page, '04-roasts-dark-1440');

  await scrollToSection(page, '#shop');
  await shot(page, '05-shop-1440');

  await scrollToSection(page, '#story');
  await shot(page, '06-story-1440');

  await scrollToSection(page, '#visit');
  await shot(page, '07-visit-1440');

  // cart with two items
  await page.evaluate(() => {
    const add = (id) => {
      const btn = document.querySelector(`[data-add="${id}"]`);
      if (btn) btn.click();
    };
    add('mid-250');
    add('light-1000');
    add('dark-250');
  });
  await wait(300);
  await page.click('#cartOpen');
  await wait(900);
  await shot(page, '08-cart-1440');

  // checkout confirmation
  await page.evaluate(() => {
    const f = document.getElementById('checkoutForm');
    if (!f) return;
    f.name.value = 'مروان عماد';
    f.phone.value = '01012345678';
    f.area.value = '٦ أكتوبر';
    f.address.value = 'المنطقة الثامنة، شارع النخيل، عمارة 12';
  });
  await page.click('#submitOrder');
  await wait(1200);
  await shot(page, '09-order-confirmed-1440');
  await page.close();

  /* ---------- mobile ---------- */
  const mob = await browser.newPage();
  await mob.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await mob.goto(BASE, { waitUntil: 'networkidle0' });
  await settle(mob);

  await scrollTo(mob, 0);
  await shot(mob, '10-hero-390');

  const mHeroSpan = await mob.evaluate(() => document.getElementById('hero').offsetHeight - window.innerHeight);
  await scrollTo(mob, Math.round(mHeroSpan * 0.62));
  await shot(mob, '11-hero-scrolled-390');

  await scrollToSection(mob, '#roasts');
  await shot(mob, '12-roasts-390');

  await scrollToSection(mob, '#shop');
  await shot(mob, '13-shop-390');

  await scrollToSection(mob, '#story');
  await shot(mob, '14-story-390');

  await mob.evaluate(() => {
    const btn = document.querySelector('[data-add="mid-250"]');
    if (btn) btn.click();
  });
  await wait(250);
  await mob.click('#cartOpen');
  await wait(900);
  await shot(mob, '15-cart-390');

  /* ---------- layout sanity ---------- */
  const report = await mob.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    overflowing: Array.from(document.querySelectorAll('body *'))
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && (r.right > window.innerWidth + 2 || r.left < -2);
      })
      .slice(0, 8)
      .map((el) => `${el.tagName.toLowerCase()}.${(el.className || '').toString().split(' ')[0]} ${Math.round(el.getBoundingClientRect().left)}..${Math.round(el.getBoundingClientRect().right)}`),
  }));
  console.log('MOBILE LAYOUT', JSON.stringify(report, null, 2));

  await browser.close();
  console.log('shots:', shots.join(', '));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
