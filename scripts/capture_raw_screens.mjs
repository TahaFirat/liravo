#!/usr/bin/env node
/**
 * Captures 5 real @3x Retina mobile screenshots of the live Liravo UI (http://localhost:3001)
 * using headless Chrome DevTools Protocol (zero npm dependencies!).
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '..', 'store_assets', 'raw');
fs.mkdirSync(OUT_DIR, { recursive: true });

const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
];
const chromeBin = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!chromeBin) {
  console.error('No Chrome or Edge binary found.');
  process.exit(1);
}

const PORT = 9247;
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'liravo-cdp-'));
const proc = spawn(
  chromeBin,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ],
  { stdio: 'ignore' }
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getWsUrl() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      // retry
    }
    await sleep(250);
  }
  throw new Error('Could not connect to Chrome CDP');
}

class CdpClient {
  constructor(ws) {
    this.ws = ws;
    this.seq = 0;
    this.pending = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    return r?.result?.value;
  }
}

try {
  const wsUrl = await getWsUrl();
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve);
    ws.addEventListener('error', reject);
  });
  const cdp = new CdpClient(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 3,
    mobile: true,
  });

  await cdp.send('Page.navigate', { url: 'http://localhost:3001/' });
  await sleep(2200);

  // Set a clean deterministic greeting & light warm alabaster paper theme for consistent marketing shots
  await cdp.eval(`
    (async () => {
      localStorage.setItem('sarmal_daily_goal_min', '20');
      localStorage.setItem('sarmal_resume_v1', JSON.stringify({
        podcastId: 'world-greece-aesop-wolf',
        segmentIdx: 1,
        totalSegments: 6,
        title: 'The Boy Who Cried Wolf'
      }));
    })()
  `);
  await cdp.send('Page.reload', { ignoreCache: true });
  await sleep(2200);

  async function snap(filename) {
    await sleep(600);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
    const outPath = path.join(OUT_DIR, filename);
    fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
    console.log('Captured:', outPath);
  }

  // 1. Ana Sayfa
  await snap('01_home.png');

  // 2. PDF & Makale AI Okuyucu (The Great Gatsby.pdf + Ne Anlatıyor? sheet!)
  await cdp.eval(`
    (() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const readerBtn = btns.find(b => b.textContent?.includes('PDF Oku'));
      readerBtn?.click();
    })()
  `);
  await sleep(900);
  await cdp.eval(`
    (() => {
      const spans = Array.from(document.querySelectorAll('span[role="button"]'));
      const gatsbySent = spans.find(s => s.textContent?.includes('Whenever you feel like criticizing anyone'));
      gatsbySent?.click();
    })()
  `);
  await sleep(1200);
  await snap('02_reader.png');
  // Exit reader cleanly back to main tabs
  await cdp.eval(`document.querySelector('button[aria-label="Geri"]')?.click()`);
  await sleep(600);

  // 3. Dinle (open The Boy Who Cried Wolf)
  await cdp.eval(`document.querySelector('[data-tab="2"]')?.click()`);
  await sleep(900);
  await snap('03_player.png');

  // 4. Keşfet (rich curated + live news & world stories!)
  await cdp.eval(`document.querySelector('[data-tab="1"]')?.click()`);
  await sleep(900);
  await snap('04_explore.png');

  // 5. Konuş (send a natural sample cafe turn so % score + AI tip render cleanly above dock!)
  await cdp.eval(`document.querySelector('[data-tab="3"]')?.click()`);
  await sleep(700);
  await cdp.eval(`
    (() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const cafe = btns.find(b => b.textContent?.trim() === 'Kafe');
      cafe?.click();
    })()
  `);
  await sleep(400);
  await cdp.eval(`
    (() => {
      const inp = document.querySelector('input[placeholder*="Yaz"]');
      if (inp) {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(inp, 'Hi, can I get an iced latte with oat milk please?');
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      }
    })()
  `);
  await sleep(1000);
  await snap('05_speak.png');

  ws.close();
} finally {
  proc.kill();
  try {
    fs.rmSync(userDataDir, { recursive: true, force: true });
  } catch {
    // ignore
  }
}
