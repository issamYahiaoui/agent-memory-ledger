// Renders assets/social.png (1280x640) from the light banner and logo: `node scripts/render-social.mjs`.
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const banner = await readFile(new URL('../assets/banner-light.svg', import.meta.url), 'utf8');
const html = `<!doctype html><html><body style="margin:0;width:1280px;height:640px;display:flex;
align-items:center;justify-content:center;background:#f9fafb">
<div style="width:1280px">${banner}</div></body></html>`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 640 } });
await page.setContent(html);
await page.screenshot({ path: new URL('../assets/social.png', import.meta.url).pathname });
await browser.close();
