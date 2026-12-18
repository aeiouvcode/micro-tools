// A frame of the notice page's example state, for the record. Run: node scripts/shot-np-example.mjs <label>
import puppeteer from 'puppeteer-core';
const label = process.argv[2] || 'build';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
for (const [width, name] of [[393, 'phone'], [1280, 'desk']]) {
  const page = await browser.newPage();
  await page.setViewport({ width, height: 900, deviceScaleFactor: 2 });
  await page.goto('file:///downloads/mtb/notice-period-recovery.html', { waitUntil: 'load' });
  await page.screenshot({ path: `/downloads/shots/np-example-${name}-${label}.png`, fullPage: false });
  await page.close();
}
await browser.close();
console.log('shots written');
