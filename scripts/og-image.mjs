// Remakes src/assets/og.png, the picture link previews show: the top of the page at 1200x630, with no OS picked and
// the strip of notes hidden. Start the dev server first (pnpm dev), then: node scripts/og-image.mjs
// CHROME names the browser to use (default google-chrome).
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const url = process.env.URL ?? 'http://localhost:4321/';
const port = 9466;
const profile = await mkdtemp(join(tmpdir(), 'og-chrome-'));
const chrome = spawn(process.env.CHROME ?? 'google-chrome', [
  '--headless=new', `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, '--hide-scrollbars', 'about:blank',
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

  await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  await wait(2500);
  await send('Runtime.evaluate', {
    expression: `document.documentElement.dataset.os = 'other';
      document.querySelector('.ribbon').style.visibility = 'hidden';
      document.querySelector('.hero').style.paddingTop = '72px';`,
  });
  // The lights behind the page move; this lets them settle where they look best.
  await wait(1500);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  await writeFile(new URL('../src/assets/og.png', import.meta.url), Buffer.from(shot.result.data, 'base64'));
  console.log('wrote src/assets/og.png');
  ws.close();
} finally {
  chrome.kill();
  await wait(500);
  await rm(profile, { recursive: true, force: true });
}
