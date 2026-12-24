// Remakes src/assets/og.png, the picture link previews show (also the repository's social preview): the headline and
// the features beside two of the tour's windows. It shoots those from the running page, then lays them out with og-image.html.
// Start the dev server first (pnpm dev), then: node scripts/og-image.mjs
// CHROME names the browser to use (default google-chrome).
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const url = process.env.URL ?? 'http://localhost:4321/';
// Each window: its tour step, and how long into the step's scene it looks best.
const SHOTS = { html: 15500, mini: 11000 };
// The globe's window lies behind the other: without its sidebar, and with the globe first, the globe stays in view.
const LOOK = { mini: '.wn .side { display: none !important } .wn .view.globe.on { grid-template-columns: 1fr 296px !important } .wn .gl-ball { order: -1 } .wn .gl-side { padding: 0 28px 0 12px !important }' };
const port = 9466;
const tmp = await mkdtemp(join(tmpdir(), 'og-chrome-'));
const chrome = spawn(process.env.CHROME ?? 'google-chrome', [
  '--headless=new', `--user-data-dir=${join(tmp, 'profile')}`, `--remote-debugging-port=${port}`, '--hide-scrollbars',
  '--allow-file-access-from-files', 'about:blank',
], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  let pages;
  for (let i = 0; i < 40 && !pages; i++) {
    pages = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json(), () => undefined);
    if (!pages) await wait(250);
  }
  const ws = new WebSocket(pages.find((p) => p.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
  });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result.result?.value;

  // The windows, at twice the size, on a clear page so their round corners stay round.
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 2, mobile: false });
  await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  await send('Page.navigate', { url });
  await wait(2500);
  await evaluate(`document.documentElement.style.scrollBehavior = 'auto';
    const s = document.createElement('style');
    s.textContent = 'html,body,main,.stick,.story{background:transparent!important} .lights{display:none!important} .wn .cursor{display:none!important}';
    document.head.appendChild(s);
    window.look = document.head.appendChild(document.createElement('style'));`);
  const files = {};
  for (const [step, ms] of Object.entries(SHOTS)) {
    await evaluate(`(() => { window.look.textContent = ${JSON.stringify(LOOK[step] ?? '')}; const s = document.querySelector('#step-${step}'); scrollTo(0, s.getBoundingClientRect().top + scrollY - innerHeight / 2 + s.offsetHeight / 2); })()`);
    await wait(ms);
    const b = await evaluate(`(() => { const r = document.querySelector('.wn').getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height }; })()`);
    const shot = await send('Page.captureScreenshot', { format: 'png', clip: { ...b, scale: 1 } });
    files[step] = join(tmp, `${step}.png`);
    await writeFile(files[step], Buffer.from(shot.result.data, 'base64'));
  }

  const layout = new URL('./og-image.html', import.meta.url);
  for (const [step, file] of Object.entries(files)) layout.searchParams.set(step, pathToFileURL(file).href);
  await send('Emulation.setDefaultBackgroundColorOverride', {});
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 640, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: layout.href });
  await wait(1500);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  await writeFile(new URL('../src/assets/og.png', import.meta.url), Buffer.from(shot.result.data, 'base64'));
  console.log('wrote src/assets/og.png');
  ws.close();
} finally {
  chrome.kill();
  await wait(500);
  await rm(tmp, { recursive: true, force: true });
}
