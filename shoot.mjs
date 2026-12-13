// shoot.mjs — captures the four staged scenes from shots.json in headless
// Chrome over the DevTools protocol at 1280 by 800, writing JPEGs straight
// into screenshots/. Usage: node shoot.mjs

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const gameRoot = join(here, 'game');
const shotsDir = join(here, 'screenshots');
const shots = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));

const chromeCandidates = [
  process.env.CHROME_BIN,
  join(homedir(), '.cache/ms-playwright/chromium-1255/chrome-linux64/chrome'),
  join(homedir(), '.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell'),
  '/opt/meta-chromium/chrome',
  'google-chrome',
  'chromium',
].filter(Boolean);
const chromePath = chromeCandidates.find((candidate) => {
  if (candidate.includes('/')) return existsSync(candidate);
  return spawnSync('which', [candidate]).status === 0;
});
if (!chromePath) throw new Error('no Chrome or Chromium binary found');

// Static server for game/ on an ephemeral port.
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    let path = decodeURIComponent(url.pathname);
    if (path === '/') path = '/index.html';
    const file = normalize(join(gameRoot, path));
    if (!file.startsWith(gameRoot)) throw new Error('outside root');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;

// Launch Chrome with a debugging port and wait for it to answer.
const debugPort = 19000 + (process.pid % 900);
const chrome = spawn(chromePath, [
  '--headless=new',
  '--disable-gpu',
  '--no-sandbox',
  '--no-proxy-server',
  '--disable-dev-shm-usage',
  '--hide-scrollbars',
  '--window-size=1280,800',
  '--remote-debugging-port=' + debugPort,
  '--user-data-dir=/tmp/lanternfall-shots-' + process.pid,
  'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });
let chromeLog = '';
chrome.stderr.on('data', (chunk) => { chromeLog += String(chunk); });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let version = null;
for (let attempt = 0; attempt < 60 && !version; attempt++) {
  try {
    const response = await fetch('http://127.0.0.1:' + debugPort + '/json/version');
    if (response.ok) version = await response.json();
  } catch {
    await sleep(500);
  }
}
if (!version) {
  chrome.kill('SIGKILL');
  throw new Error('Chrome debugging port never answered: ' + chromeLog.slice(-500));
}

// Minimal DevTools protocol client over the browser websocket.
const socket = new WebSocket(version.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true });
  socket.addEventListener('error', reject, { once: true });
});
let nextId = 1;
const pending = new Map();
const listeners = new Map();
socket.addEventListener('message', (event) => {
  const message = JSON.parse(String(event.data));
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(JSON.stringify(message.error)));
    else resolve(message.result);
  } else if (message.method && listeners.has(message.method)) {
    for (const listener of listeners.get(message.method)) listener(message.params);
  }
});
function send(method, params, sessionId) {
  const id = nextId++;
  const payload = { id, method, params: params || {} };
  if (sessionId) payload.sessionId = sessionId;
  socket.send(JSON.stringify(payload));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}
function onceEvent(method) {
  return new Promise((resolve) => {
    if (!listeners.has(method)) listeners.set(method, []);
    const listener = (params) => {
      listeners.set(method, listeners.get(method).filter((entry) => entry !== listener));
      resolve(params);
    };
    listeners.get(method).push(listener);
  });
}

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
await send('Page.enable', {}, sessionId);
await send('Emulation.setDeviceMetricsOverride', {
  width: 1280, height: 800, deviceScaleFactor: 1, mobile: false,
}, sessionId);

mkdirSync(shotsDir, { recursive: true });
for (const shot of shots) {
  const url = 'http://127.0.0.1:' + port + '/' + shot.query;
  const loaded = onceEvent('Page.loadEventFired');
  await send('Page.navigate', { url }, sessionId);
  await Promise.race([loaded, sleep(15000)]);
  await sleep(900);
  const { data } = await send('Page.captureScreenshot', {
    format: 'jpeg', quality: 84, captureBeyondViewport: false,
  }, sessionId);
  const file = join(shotsDir, shot.name);
  writeFileSync(file, Buffer.from(data, 'base64'));
  console.log(shot.name, statSync(file).size, 'bytes');
}

socket.close();
chrome.kill('SIGTERM');
server.close();
console.log('done');
