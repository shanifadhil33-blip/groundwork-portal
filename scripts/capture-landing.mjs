// Real landing media from the current app on demo data. Start a local server, then run:
//   BASE_URL=http://localhost:3000 node scripts/capture-landing.mjs
// Needs Playwright with Chromium, and ffmpeg with libwebp, libx264 and libvpx-vp9.
// Writes public/landing/dashboard.webp (Imran, owner Home, 1440 wide at 2x), public/landing/ravi-today.webp
// (Ravi, technician Today, 390 wide at 3x) and public/landing/plan.{mp4,webm} with plan-poster.webp
// (a screen recording of Imran approving today's plan). All in the light theme. Nothing is drawn or generated.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = (() => { try { return require('../e2e/node_modules/playwright'); } catch { return require('playwright'); } })();
const base = process.env.BASE_URL ?? 'http://localhost:3000';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('Use a local demo server.');
const out = name => new URL(`../public/landing/${name}`, import.meta.url).pathname;
const ffmpeg = args => execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...args]);
const temporary = await mkdtemp(join(tmpdir(), 'groundwork-landing-'));
const browser = await chromium.launch();
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const laptop = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
async function demo(persona, options) {
  const context = await browser.newContext({ ...options, locale: 'en-US' });
  const started = await context.request.post(`${base}/api/demo/start`, { data: { persona, language: 'en-US' } });
  if (!started.ok()) throw new Error(`Demo start for ${persona}: ${started.status()}`);
  const page = await context.newPage();
  await page.addInitScript(() => { localStorage.setItem('groundwork-theme', 'light'); });
  return { context, page };
}
async function ready(page, path) {
  await page.goto(`${base}${path}`);
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' });
  await page.waitForTimeout(1500);
}
async function still(page, name) {
  const path = join(temporary, `${name}.png`);
  await page.screenshot({ path });
  ffmpeg(['-i', path, '-c:v', 'libwebp', '-quality', '80', '-frames:v', '1', out(`${name}.webp`)]);
  // A tiny copy of the same capture, inlined in the page so the frame is filled at first paint.
  const tiny = join(temporary, `${name}-tiny.webp`);
  ffmpeg(['-i', path, '-vf', `scale=${name === 'dashboard' ? 64 : 24}:-2:flags=lanczos`, '-c:v', 'libwebp', '-quality', '40', '-frames:v', '1', tiny]);
  placeholders[name] = `data:image/webp;base64,${(await readFile(tiny)).toString('base64')}`;
}
const placeholders = {};
try {
  { const { context, page } = await demo('imran', laptop); await ready(page, '/dashboard'); await page.mouse.move(0, 899); await still(page, 'dashboard'); await context.close(); }
  { const { context, page } = await demo('ravi', phone); await ready(page, '/today'); await still(page, 'ravi-today'); await context.close(); }
  await writeFile(new URL('../lib/landing-placeholders.ts', import.meta.url), `// Written by scripts/capture-landing.mjs: tiny copies of the landing screenshots, shown until the full images load.\nexport const DASHBOARD_PLACEHOLDER = '${placeholders.dashboard}';\nexport const RAVI_PLACEHOLDER = '${placeholders['ravi-today']}';\n`);
  // The recording: frames from the browser at their real timing, joined by ffmpeg. A small dot shows each tap.
  const { context, page } = await demo('imran', { viewport: laptop.viewport, deviceScaleFactor: 1 });
  await ready(page, '/dashboard');
  await page.addStyleTag({ content: '#rec-dot{position:fixed;z-index:99999;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(17,20,24,.35);border:2px solid #fff;pointer-events:none;transition:transform .12s}#rec-dot.down{transform:scale(.7)}' });
  await page.evaluate(() => { const d = document.createElement('div'); d.id = 'rec-dot'; d.style.left = '760px'; d.style.top = '520px'; document.body.appendChild(d); addEventListener('mousemove', e => { d.style.left = `${e.clientX}px`; d.style.top = `${e.clientY}px`; }, true); addEventListener('mousedown', () => d.classList.add('down'), true); addEventListener('mouseup', () => d.classList.remove('down'), true); });
  await page.mouse.move(760, 520);
  const frames = join(temporary, 'frames'); await mkdir(frames);
  const cdp = await context.newCDPSession(page), list = [];
  cdp.on('Page.screencastFrame', async frame => {
    const file = join(frames, `${String(list.length).padStart(5, '0')}.jpg`); list.push({ t: frame.metadata.timestamp, file });
    await writeFile(file, Buffer.from(frame.data, 'base64')); await cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1440, maxHeight: 900 });
  const tap = async locator => { const box = await locator.boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 28 }); await page.waitForTimeout(250); await page.mouse.down(); await page.waitForTimeout(90); await page.mouse.up(); };
  await page.waitForTimeout(1400);
  await tap(page.getByRole('button', { name: /Approve today’s plan/i }));
  await page.waitForTimeout(2600);
  await tap(page.getByRole('dialog').getByRole('button', { name: 'Approve plan' }));
  await page.waitForTimeout(3000);
  await cdp.send('Page.stopScreencast'); await context.close();
  const concat = list.map((f, i) => `file '${f.file}'\nduration ${i === list.length - 1 ? '2.500' : Math.max(0.01, list[i + 1].t - f.t).toFixed(3)}`).join('\n') + `\nfile '${list.at(-1).file}'\n`;
  await writeFile(join(temporary, 'list.txt'), concat);
  // The landing scrubs the recording with the scroll, so every encode has a keyframe each half second.
  const source = join(temporary, 'plan-source.mp4');
  ffmpeg(['-f', 'concat', '-safe', '0', '-i', join(temporary, 'list.txt'), '-vf', 'fps=30,scale=1280:800:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-an', source]);
  const scrub = ['-g', '15', '-keyint_min', '15', '-sc_threshold', '0', '-bf', '0'];
  for (const [width, height, suffix, h264, vp9] of [[1280, 800, '', '26', '40'], [720, 450, '-720', '25', '38']]) {
    const scale = `scale=${width}:${height}:flags=lanczos`;
    ffmpeg(['-i', source, '-vf', `${scale},format=yuv420p`, '-c:v', 'libx264', '-preset', 'slow', '-crf', h264, ...scrub, '-movflags', '+faststart', '-an', out(`plan${suffix}.mp4`)]);
    ffmpeg(['-i', source, '-vf', scale, '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', vp9, '-g', '15', '-auto-alt-ref', '0', '-lag-in-frames', '0', '-row-mt', '1', '-an', out(`plan${suffix}.webm`)]);
  }
  ffmpeg(['-i', out('plan.mp4'), '-frames:v', '1', '-c:v', 'libwebp', '-quality', '80', out('plan-poster.webp')]);
  console.log('Updated dashboard.webp, ravi-today.webp, plan.mp4, plan.webm, plan-720.mp4, plan-720.webm and plan-poster.webp in public/landing, and lib/landing-placeholders.ts');
} finally { await browser.close(); await rm(temporary, { recursive: true, force: true }); }
