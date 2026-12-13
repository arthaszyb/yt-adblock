import { createRequire } from 'node:module'; import path from 'node:path';
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
const ext = path.resolve(new URL('..', import.meta.url).pathname);
const ctx = await chromium.launchPersistentContext('', { channel: 'chromium', headless: true, ignoreHTTPSErrors: true, proxy: { server: process.env.HTTPS_PROXY || process.env.https_proxy, bypass: 'www.youtube.com' }, args: [
  `--disable-extensions-except=${ext}`, `--load-extension=${ext}`,
  '--host-resolver-rules=MAP www.youtube.com 127.0.0.1:8443', '--ignore-certificate-errors'] });
const page = await ctx.newPage();
page.on('console', m => console.log('console:', m.text()));
await page.addInitScript(() => localStorage.setItem('ytab_debug', '1'));
await page.goto('https://www.youtube.com/watch?v=x');
const r = await page.evaluate(() => window.results);
await page.waitForTimeout(600);
r.videoDuringAd = await page.evaluate(() => { const v = document.querySelector('video'); return {muted: v.muted, rate: v.playbackRate}; });
r.dialogGone = await page.evaluate(() => !document.querySelector('ytd-enforcement-message-view-model'));
await page.evaluate(() => document.querySelector('#movie_player').classList.remove('ad-showing'));
await page.waitForTimeout(600);
r.videoAfterAd = await page.evaluate(() => { const v = document.querySelector('video'); return {muted: v.muted, rate: v.playbackRate}; });
console.log(JSON.stringify(r, null, 2));
await ctx.close();
