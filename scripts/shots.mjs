// Real-scroll screenshots of the landing page with Playwright.
// Usage: npm run dev   (in another terminal), then: node scripts/shots.mjs [outDir]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const URL = process.env.URL || 'http://localhost:5173/';
const outDir = process.argv[2] || 'screenshots';
mkdirSync(outDir, { recursive: true });

const viewports = [
  { name: 'desktop', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  { name: 'mobile', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
];
const stops = [0, 0.17, 0.33, 0.5, 0.58, 0.67, 0.84, 1];

const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
let failed = false;

for (const vp of viewports) {
  const page = await browser.newPage(vp);
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(`[${vp.name}] console.${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => {
    failed = true;
    console.log(`[${vp.name}] PAGE ERROR: ${e.message}`);
  });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: 'html{scroll-behavior:auto!important}' });
  await page.waitForTimeout(2500); // let the 3D headline finish its entrance

  for (const p of stops) {
    await page.evaluate((p) => window.scrollTo(0, p * (document.documentElement.scrollHeight - innerHeight)), p);
    await page.waitForTimeout(2500); // camera easing + 0.9s CSS reveal (slow on software WebGL)
    const file = `${outDir}/${vp.name}-${String(Math.round(p * 100)).padStart(3, '0')}.png`;
    await page.screenshot({ path: file });
    console.log('saved', file);
  }
  await page.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
