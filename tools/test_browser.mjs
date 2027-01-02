#!/usr/bin/env node
// Copyright 2026 The Hugo Authors. All rights reserved.
// Use of this source code is governed by an Apache-2.0
// license that can be found in the LICENSE file.
//
// Cross-browser regression harness for the Chaos Hugo theme.
// Drives Google Chrome (CDP), Mozilla Firefox (WebDriver BiDi), and Safari
// Technology Preview (W3C WebDriver) with zero npm dependencies, using Node's
// built-in WebSocket, fetch, http, and child_process modules.
//
// Usage:
//   node themes/chaos/tools/test_browser.mjs [options]
//
// Options:
//   --browsers <list>    Comma-separated subset of chrome,firefox,safari
//                        (default: all installed browsers on this host)
//   --screenshots <dir>  Save diagnostic PNG screenshots and print PDFs
//   --public <dir>       Test a pre-built exampleSite directory (default:
//                        builds exampleSite + search index in tmpdir())
//   --chrome <path>      Override Chrome/Chromium binary path
//   --firefox <path>     Override Firefox binary path

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const THEME_ROOT = resolve(__dirname, '..');
const EXAMPLE_SITE_DIR = join(THEME_ROOT, 'exampleSite');
const BUILD_INDEX_SCRIPT = join(__dirname, 'build_search_index.py');
const SAFARIDRIVER_STP = '/Applications/Safari Technology Preview.app/Contents/MacOS/safaridriver';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.xsl': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseArgs(argv) {
  const opts = { browsers: null, screenshots: null, publicDir: null, chrome: '', firefox: '' };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--browsers' && argv[i + 1]) opts.browsers = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
    else if (a === '--screenshots' && argv[i + 1]) opts.screenshots = resolve(argv[++i]);
    else if (a === '--public' && argv[i + 1]) opts.publicDir = resolve(argv[++i]);
    else if (a === '--chrome' && argv[i + 1]) opts.chrome = argv[++i];
    else if (a === '--firefox' && argv[i + 1]) opts.firefox = argv[++i];
    else if (a === '--help' || a === '-h') {
      console.log('Usage: node themes/chaos/tools/test_browser.mjs [--browsers chrome,firefox,safari] [--screenshots dir] [--public dir] [--chrome path] [--firefox path]');
      process.exit(0);
    } else {
      throw new Error(`Unknown option: ${a}`);
    }
  }
  return opts;
}

function findInPath(names) {
  const dirs = (process.env.PATH || '').split(delimiter).filter(Boolean);
  for (const name of names) {
    for (const dir of dirs) {
      const candidate = join(dir, name);
      if (existsSync(candidate)) return candidate;
    }
  }
  return null;
}

function findChrome(explicit) {
  for (const c of [
    explicit,
    process.env.CHROME_BIN,
    process.env.GOOGLE_CHROME_BIN,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ]) {
    if (c && existsSync(c)) return c;
  }
  return findInPath(['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']);
}

function findFirefox(explicit) {
  for (const c of [
    explicit,
    process.env.FIREFOX_BIN,
    '/Applications/Firefox.app/Contents/MacOS/firefox',
  ]) {
    if (c && existsSync(c)) return c;
  }
  return findInPath(['firefox']);
}

function runProcess(cmd, args, opts = {}) {
  return new Promise((res, rej) => {
    const child = spawn(cmd, args, { stdio: 'inherit', ...opts });
    child.on('error', rej);
    child.on('close', (code) => {
      if (code === 0) res();
      else rej(new Error(`${cmd} exited with code ${code}`));
    });
  });
}

function getFreePort() {
  return new Promise((res, rej) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => res(port));
    });
    s.on('error', rej);
  });
}

function startStaticServer(rootDir, port = 0) {
  const root = resolve(rootDir);
  return new Promise((res, rej) => {
    const server = createServer((req, resp) => {
      try {
        const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
        let filePath = join(root, urlPath);
        if (filePath !== root && !filePath.startsWith(root + sep)) {
          resp.writeHead(403);
          resp.end('Forbidden');
          return;
        }
        if (existsSync(filePath) && statSync(filePath).isDirectory()) {
          filePath = join(filePath, 'index.html');
        }
        if (!existsSync(filePath)) {
          if (urlPath === '/favicon.ico') {
            resp.writeHead(204);
            resp.end();
            return;
          }
          resp.writeHead(404, { 'Content-Type': 'text/plain' });
          resp.end(`Not found: ${urlPath}`);
          return;
        }
        const ext = extname(filePath).toLowerCase();
        const contentType = MIME[ext] || 'application/octet-stream';
        const { size } = statSync(filePath);
        const range = req.headers.range;
        if (range) {
          const m = /^bytes=(\d*)-(\d*)$/.exec(range);
          if (m && (m[1] !== '' || m[2] !== '')) {
            const start = m[1] === '' ? Math.max(0, size - Number(m[2])) : Number(m[1]);
            const end = m[2] === '' ? size - 1 : Math.min(size - 1, Number(m[2]));
            if (start <= end && start < size) {
              resp.writeHead(206, {
                'Content-Type': contentType,
                'Content-Range': `bytes ${start}-${end}/${size}`,
                'Content-Length': String(end - start + 1),
                'Accept-Ranges': 'bytes',
                'Cache-Control': 'no-cache',
              });
              createReadStream(filePath, { start, end }).pipe(resp);
              return;
            }
          }
          resp.writeHead(416, { 'Content-Range': `bytes */${size}` });
          resp.end();
          return;
        }
        resp.writeHead(200, {
          'Content-Type': contentType,
          'Content-Length': String(size),
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'no-cache',
        });
        createReadStream(filePath).pipe(resp);
      } catch (err) {
        resp.writeHead(500);
        resp.end(err.message);
      }
    });
    server.listen(port, '127.0.0.1', () => {
      const addr = server.address();
      res({ server, port: addr.port, origin: `http://127.0.0.1:${addr.port}` });
    });
    server.on('error', rej);
  });
}

// Shared JSON-RPC WebSocket client for CDP and WebDriver BiDi.
async function openJsonRpc(wsUrl, onEvent) {
  const ws = new WebSocket(wsUrl);
  await new Promise((ok, err) => {
    ws.addEventListener('open', ok, { once: true });
    ws.addEventListener('error', err, { once: true });
  });
  let seq = 0;
  const pending = new Map();
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { ok, err } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.type === 'error') err(new Error(`${msg.error}: ${msg.message}`));
      else if (msg.error) err(new Error(msg.error.message));
      else ok(msg.result);
      return;
    }
    onEvent?.(msg);
  });
  const send = (method, params = {}) => new Promise((ok, err) => {
    const id = ++seq;
    pending.set(id, { ok, err });
    ws.send(JSON.stringify({ id, method, params }));
  });
  return { ws, send };
}

// ---------------------------------------------------------------------------
// Driver 1: Google Chrome via CDP
// ---------------------------------------------------------------------------
async function createChromeDriver(bin) {
  const userDataDir = await mkdtemp(join(tmpdir(), 'chaos-chrome-'));
  const proc = spawn(bin, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });

  const port = await new Promise((res, rej) => {
    let stderr = '';
    const timer = setTimeout(() => rej(new Error(`Chrome startup timeout: ${stderr}`)), 15000);
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      const m = stderr.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
      if (m) {
        clearTimeout(timer);
        res(Number(m[1]));
      }
    });
    proc.on('exit', (code) => {
      clearTimeout(timer);
      rej(new Error(`Chrome exited early (${code}): ${stderr}`));
    });
  });

  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const pageTarget = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
  if (!pageTarget) throw new Error('Chrome page target not found');

  const errors = [];
  const loadWaiters = [];
  const { ws, send } = await openJsonRpc(pageTarget.webSocketDebuggerUrl, (msg) => {
    if (msg.method === 'Runtime.exceptionThrown') {
      const desc = msg.params?.exceptionDetails?.exception?.description || msg.params?.exceptionDetails?.text;
      errors.push(`exception: ${desc}`);
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
      const txt = (msg.params.args || []).map((a) => a.value ?? a.description ?? a.type).join(' ');
      errors.push(`console.error: ${txt}`);
    } else if (msg.method === 'Page.loadEventFired') {
      while (loadWaiters.length) loadWaiters.shift()();
    }
  });

  await send('Page.enable');
  await send('Runtime.enable');

  const waitLoad = (timeoutMs = 15000) => new Promise((res) => {
    const t = setTimeout(res, timeoutMs);
    loadWaiters.push(() => { clearTimeout(t); res(); });
  });

  return {
    name: 'chrome',
    errors,
    clearErrors() { errors.length = 0; },
    async setViewport(width, height) {
      await send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: width < 768,
      });
    },
    async setTouch(enabled) {
      await send('Emulation.setTouchEmulationEnabled', { enabled, maxTouchPoints: enabled ? 5 : 1 });
      await send('Emulation.setEmitTouchEventsForMouse', { enabled, configuration: enabled ? 'mobile' : 'desktop' });
    },
    async setMedia({ media, colorScheme } = {}) {
      const params = {};
      if (media !== undefined) params.media = media;
      if (colorScheme) params.features = [{ name: 'prefers-color-scheme', value: colorScheme }];
      await send('Emulation.setEmulatedMedia', params);
    },
    async navigate(url) {
      const loaded = waitLoad();
      await send('Page.navigate', { url });
      await loaded;
      await sleep(250);
    },
    async evalJSON(body) {
      const res = await send('Runtime.evaluate', {
        expression: `(async () => JSON.stringify(await (async () => { ${body} })()))()`,
        awaitPromise: true,
        returnByValue: true,
      });
      if (res.exceptionDetails) {
        throw new Error(`Chrome eval error: ${res.exceptionDetails.exception?.description || res.exceptionDetails.text}`);
      }
      return res.result?.value === undefined ? undefined : JSON.parse(res.result.value);
    },
    async screenshot(filePath, { fullPage = false } = {}) {
      const { data } = await send('Page.captureScreenshot', {
        format: 'png',
        ...(fullPage ? { captureBeyondViewport: true } : {}),
      });
      await writeFile(filePath, Buffer.from(data, 'base64'));
    },
    async printToPDF(filePath) {
      const { data } = await send('Page.printToPDF', {
        printBackground: true,
        preferCSSPageSize: true,
      });
      await writeFile(filePath, Buffer.from(data, 'base64'));
    },
    async close() {
      try { ws.close(); } catch {}
      proc.kill('SIGTERM');
      await sleep(300);
      await rm(userDataDir, { recursive: true, force: true }).catch(() => {});
    },
  };
}

// ---------------------------------------------------------------------------
// Driver 2: Mozilla Firefox via built-in WebDriver BiDi
// ---------------------------------------------------------------------------
async function createFirefoxDriver(bin) {
  const profileDir = await mkdtemp(join(tmpdir(), 'chaos-ff-'));
  const proc = spawn(bin, [
    '--headless',
    '--no-remote',
    '--remote-debugging-port=0',
    '--profile',
    profileDir,
    'about:blank',
  ], {
    stdio: ['ignore', 'ignore', 'pipe'],
    env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1' },
  });

  const wsUrl = await new Promise((res, rej) => {
    let stderr = '';
    const timer = setTimeout(() => rej(new Error(`Firefox startup timeout: ${stderr}`)), 20000);
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      const m = stderr.match(/WebDriver BiDi listening on (ws:\/\/127\.0\.0\.1:\d+)/);
      if (m) {
        clearTimeout(timer);
        res(`${m[1]}/session`);
      }
    });
    proc.on('exit', (code) => {
      clearTimeout(timer);
      rej(new Error(`Firefox exited early (${code}): ${stderr}`));
    });
  });

  const errors = [];
  const { ws, send } = await openJsonRpc(wsUrl, (msg) => {
    if (msg.method === 'log.entryAdded' && msg.params?.level === 'error') {
      errors.push(`${msg.params.type}: ${msg.params.text}`);
    }
  });

  await send('session.new', { capabilities: {} });
  const { context } = await send('browsingContext.create', { type: 'tab' });
  await send('session.subscribe', { events: ['log.entryAdded'] });

  return {
    name: 'firefox',
    errors,
    clearErrors() { errors.length = 0; },
    async setViewport(width, height) {
      await send('browsingContext.setViewport', { context, viewport: { width, height } });
    },
    async setMedia() {
      // Driven via localStorage 'theme-mode' + reload (exercises theme-init.js).
    },
    async navigate(url) {
      await send('browsingContext.navigate', { context, url, wait: 'complete' });
      await sleep(300);
    },
    async evalJSON(body) {
      const res = await send('script.evaluate', {
        expression: `(async () => JSON.stringify(await (async () => { ${body} })()))()`,
        target: { context },
        awaitPromise: true,
        resultOwnership: 'none',
      });
      if (res.type === 'exception') {
        throw new Error(`Firefox eval error: ${res.exceptionDetails?.text || JSON.stringify(res.exceptionDetails)}`);
      }
      const val = res.result?.value;
      return val === undefined ? undefined : JSON.parse(val);
    },
    async screenshot(filePath, { fullPage = false } = {}) {
      let data;
      if (fullPage) {
        try {
          ({ data } = await send('browsingContext.captureScreenshot', { context, origin: 'document' }));
        } catch {
          ({ data } = await send('browsingContext.captureScreenshot', { context }));
        }
      } else {
        ({ data } = await send('browsingContext.captureScreenshot', { context }));
      }
      await writeFile(filePath, Buffer.from(data, 'base64'));
    },
    async printToPDF(filePath) {
      const { data } = await send('browsingContext.print', { context, background: true });
      await writeFile(filePath, Buffer.from(data, 'base64'));
    },
    async close() {
      try { await send('session.end', {}); } catch {}
      try { ws.close(); } catch {}
      proc.kill('SIGTERM');
      await sleep(400);
      await rm(profileDir, { recursive: true, force: true }).catch(() => {});
    },
  };
}

// ---------------------------------------------------------------------------
// Driver 3: Safari Technology Preview via W3C WebDriver
// ---------------------------------------------------------------------------
async function createSafariDriver(bin) {
  const port = await getFreePort();
  const proc = spawn(bin, ['--port', String(port)], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let driverStderr = '';
  proc.stderr.on('data', (d) => { driverStderr += d.toString(); });

  const base = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 10000;
  let ready = false;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(`${base}/status`)).ok) { ready = true; break; }
    } catch {}
    await sleep(150);
  }
  if (!ready) {
    proc.kill('SIGTERM');
    throw new Error(`safaridriver did not start: ${driverStderr}`);
  }

  const wd = async (method, path, body) => {
    const r = await fetch(`${base}${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await r.json();
    if (!r.ok || (json.value && json.value.error)) {
      const err = json.value?.error || r.status;
      const msg = json.value?.message || JSON.stringify(json.value);
      throw new Error(`Safari WebDriver ${method} ${path} failed (${err}): ${msg}`);
    }
    return json.value;
  };

  let sessionId = null;
  try {
    const created = await wd('POST', '/session', {
      capabilities: { alwaysMatch: { browserName: 'Safari Technology Preview' } },
    });
    sessionId = created.sessionId;
  } catch (err) {
    proc.kill('SIGTERM');
    throw err;
  }

  const errors = [];
  const collectPageErrors = async () => {
    try {
      const list = await wd('POST', `/session/${sessionId}/execute/sync`, {
        script: 'return JSON.stringify(window.__chaosErrors || []);',
        args: [],
      });
      for (const e of JSON.parse(list)) errors.push(e);
    } catch {}
  };
  const installErrorHook = async () => {
    try {
      await wd('POST', `/session/${sessionId}/execute/sync`, {
        script: `if (!window.__chaosErrHooked) {
          window.__chaosErrHooked = true;
          window.__chaosErrors = [];
          window.addEventListener('error', (e) => window.__chaosErrors.push('error: ' + (e.message || e.type)));
          window.addEventListener('unhandledrejection', (e) => window.__chaosErrors.push('rejection: ' + String(e.reason)));
        }`,
        args: [],
      });
    } catch {}
  };

  return {
    name: 'safari',
    errors,
    clearErrors() { errors.length = 0; },
    async setViewport(width, height) {
      await wd('POST', `/session/${sessionId}/window/rect`, { width, height });
      await sleep(150);
    },
    async setMedia() {
      // Driven via localStorage 'theme-mode' + reload.
    },
    async navigate(url) {
      await wd('POST', `/session/${sessionId}/url`, { url });
      await sleep(300);
      await installErrorHook();
    },
    async evalJSON(body) {
      const raw = await wd('POST', `/session/${sessionId}/execute/async`, {
        script: `const done = arguments[arguments.length - 1];
          (async () => {
            try {
              const out = await (async () => { ${body} })();
              done({ ok: true, value: out === undefined ? null : JSON.stringify(out), undef: out === undefined });
            } catch (e) {
              done({ ok: false, error: (e && e.stack) ? e.stack : String(e) });
            }
          })();`,
        args: [],
      });
      await collectPageErrors();
      if (!raw.ok) throw new Error(`Safari eval error: ${raw.error}`);
      return raw.undef ? undefined : JSON.parse(raw.value);
    },
    async screenshot(filePath) {
      const b64 = await wd('GET', `/session/${sessionId}/screenshot`);
      await writeFile(filePath, Buffer.from(b64, 'base64'));
    },
    async printToPDF() {
      // Safari Technology Preview safaridriver does not implement POST /print.
    },
    async close() {
      try { if (sessionId) await wd('DELETE', `/session/${sessionId}`); } catch {}
      proc.kill('SIGTERM');
      await sleep(300);
    },
  };
}

// ---------------------------------------------------------------------------
// Shared Suite
// ---------------------------------------------------------------------------
const PAGE_AUDIT_BODY = `
  await document.fonts.ready;
  const rgb = (str) => {
    const m = (str || '').match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/);
    return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : null;
  };
  const lum = (c) => c ? (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) : null;
  const cs = getComputedStyle(document.body);
  const bg = rgb(cs.backgroundColor);
  const fg = rgb(cs.color);
  const meta = document.querySelector('meta[name="color-scheme"]');
  const imgs = Array.from(document.querySelectorAll('img')).filter((i) => i.loading !== 'lazy' || i.getBoundingClientRect().top < window.innerHeight * 2);
  const brokenImgs = imgs.filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.getAttribute('src'));
  const overflowX = document.documentElement.scrollWidth - window.innerWidth;
  return {
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    overflowX,
    colorSchemeMeta: meta ? meta.content : null,
    bodyBgLum: bg ? Math.round(lum(bg)) : null,
    bodyFgLum: fg ? Math.round(lum(fg)) : null,
    brokenImgs,
  };
`;

async function setStoredMode(driver, origin, mode) {
  const cur = await driver.evalJSON('return location.origin;').catch(() => '');
  if (cur !== origin) await driver.navigate(`${origin}/`);
  await driver.setMedia({ colorScheme: mode });
  await driver.evalJSON(`localStorage.setItem('theme-mode', ${JSON.stringify(mode)}); return true;`);
}

async function runBrowserSuite(driver, origin, screenshotsDir) {
  const outDir = screenshotsDir ? join(screenshotsDir, driver.name) : null;
  if (outDir) await mkdir(outDir, { recursive: true });

  const checks = [];
  const failures = [];
  const record = (name, ok, detail = '') => {
    checks.push({ name, ok, detail });
    console.log(`  [${driver.name}] ${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
    if (!ok) failures.push({ name, detail });
  };
  const snap = async (filename, opts) => {
    if (outDir) await driver.screenshot(join(outDir, filename), opts);
  };

  const matrixPages = [
    '/',
    '/posts/specimen/',
    '/posts/code-and-diagrams/',
    '/posts/alerts-and-callouts/',
    '/posts/typography-specimen/',
    '/posts/vertical-typesetting/',
    '/archives/',
    '/tags/',
  ];

  // 1. Viewport x Color-Scheme matrix
  for (const vp of [
    { label: 'wide', w: 1440, h: 900 },
    { label: 'narrow', w: 390, h: 844 },
  ]) {
    await driver.setViewport(vp.w, vp.h);
    for (const mode of ['light', 'dark']) {
      await setStoredMode(driver, origin, mode);
      for (const path of matrixPages) {
        driver.clearErrors();
        await driver.navigate(`${origin}${path}`);
        const a = await driver.evalJSON(PAGE_AUDIT_BODY);
        const bgOk = mode === 'light' ? a.bodyBgLum > 200 : a.bodyBgLum < 50;
        const ok = bgOk && a.colorSchemeMeta === mode && a.overflowX <= 1 && a.brokenImgs.length === 0 && driver.errors.length === 0;
        record(
          `matrix:${vp.label}:${mode}:${path}`,
          ok,
          `iw=${a.innerWidth} sw=${a.scrollWidth} bg=${a.bodyBgLum} fg=${a.bodyFgLum} meta=${a.colorSchemeMeta}${a.brokenImgs.length ? ` brokenImgs=${a.brokenImgs}` : ''}${driver.errors.length ? ` errs=${driver.errors.join(' | ')}` : ''}`
        );
        if (path === '/') await snap(`home-${vp.label}-${mode}.png`);
        if (path === '/posts/specimen/') await snap(`specimen-${vp.label}-${mode}.png`);
        if (path === '/posts/code-and-diagrams/' && vp.label === 'wide' && outDir) {
          await driver.evalJSON(`document.querySelector('.code-vars-panel')?.scrollIntoView({ block: 'start', behavior: 'instant' }); return true;`);
          await sleep(250);
          await snap(`code-${vp.label}-${mode}.png`);
        }
      }
    }
  }

  // 2. XSLT feed & sitemap
  await driver.setViewport(1440, 900);
  await setStoredMode(driver, origin, 'light');
  driver.clearErrors();
  await driver.navigate(`${origin}/atom.xml`);
  await sleep(500);
  const feedCheck = await driver.evalJSON(`
    const entries = document.querySelectorAll('.feed-entries article').length;
    const status = document.getElementById('feedCopyStatus');
    const preIssues = [];
    for (const pre of document.querySelectorAll('.feed-entry-content .highlight pre')) {
      if (pre.scrollWidth <= pre.clientWidth && (pre.hasAttribute('tabindex') || pre.getAttribute('role') === 'region' || pre.hasAttribute('aria-label'))) {
        preIssues.push(pre.textContent.slice(0, 20));
      }
    }
    return {
      entries,
      statusLive: status?.getAttribute('aria-live'),
      statusAtomic: status?.getAttribute('aria-atomic'),
      preIssues,
      overflowX: document.documentElement.scrollWidth - window.innerWidth,
    };
  `);
  record(
    'xsl:feed-light',
    feedCheck.entries > 0 && feedCheck.statusLive === 'polite' && feedCheck.statusAtomic === 'true' && feedCheck.preIssues.length === 0 && feedCheck.overflowX <= 1 && driver.errors.length === 0,
    JSON.stringify({ ...feedCheck, errs: driver.errors })
  );
  await snap('feed-xsl-wide-light.png');

  await setStoredMode(driver, origin, 'dark');
  driver.clearErrors();
  await driver.navigate(`${origin}/sitemap.xml`);
  await sleep(500);
  if (driver.name === 'chrome') {
    record('xsl:sitemap-dark', driver.errors.length === 0, `raw XSLT skipped (Chrome uses static companions); errs=${driver.errors.join(' | ')}`);
  } else {
    const sitemapCheck = await driver.evalJSON(`
      const rows = document.querySelectorAll('#sitemapTbody tr[data-type]').length;
      const initialCount = Number(document.getElementById('visibleCount')?.textContent);
      const postPill = document.querySelector('.stat-pill[data-filter="post"]');
      postPill?.click();
      const afterToggleCount = Number(document.getElementById('visibleCount')?.textContent);
      const afterPressed = postPill?.getAttribute('aria-pressed');
      postPill?.click();
      document.querySelector('#thPath .sort-btn')?.click();
      const pathSort = document.getElementById('thPath')?.getAttribute('aria-sort');
      return {
        rows, initialCount, afterToggleCount, afterPressed, pathSort,
        meta: document.querySelector('meta[name="color-scheme"]')?.content,
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
      };
    `);
    record(
      'xsl:sitemap-dark',
      sitemapCheck.rows > 0 && sitemapCheck.afterToggleCount < sitemapCheck.initialCount && sitemapCheck.afterPressed === 'false' && sitemapCheck.pathSort === 'ascending' && sitemapCheck.meta === 'dark' && sitemapCheck.overflowX <= 1 && driver.errors.length === 0,
      JSON.stringify({ ...sitemapCheck, errs: driver.errors })
    );
    await snap('sitemap-xsl-wide-dark.png');
  }

  // 3. Theme toggle cycle & search
  driver.clearErrors();
  await setStoredMode(driver, origin, 'light');
  await driver.navigate(`${origin}/`);
  const cycle = await driver.evalJSON(`
    const btn = document.getElementById('themeToggle');
    const state = () => ({ stored: localStorage.getItem('theme-mode'), bg: getComputedStyle(document.body).backgroundColor });
    const states = [state()];
    for (let i = 0; i < 3; i++) { btn.click(); states.push(state()); }
    return states;
  `);
  record('feature:theme-toggle-cycle', new Set(cycle.map((s) => s.bg)).size >= 2, JSON.stringify(cycle));

  driver.clearErrors();
  const searchRes = await driver.evalJSON(`
    document.getElementById('searchToggle')?.click();
    const dlg = document.getElementById('searchDialog');
    const input = document.getElementById('searchInput');
    const open = dlg?.open;
    input.value = 'Chaos';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const deadline = Date.now() + 4000;
    while (Date.now() < deadline && document.querySelectorAll('#searchResults .search-item-link').length === 0) {
      await new Promise((r) => setTimeout(r, 80));
    }
    const count = document.querySelectorAll('#searchResults .search-item-link').length;
    dlg.close();
    return { open, count, closed: !dlg.open };
  `);
  record('feature:search', searchRes.open && searchRes.count > 0 && searchRes.closed && driver.errors.length === 0, JSON.stringify({ ...searchRes, errs: driver.errors }));

  // 4. Code blocks, code_vars, Mermaid (light & dark), and TOC zero horizontal overflow
  await setStoredMode(driver, origin, 'light');
  driver.clearErrors();
  await driver.navigate(`${origin}/posts/code-and-diagrams/`);
  await sleep(900);
  const codeLight = await driver.evalJSON(`
    const blocks = Array.from(document.querySelectorAll('.highlight'));
    const missingCopy = blocks.filter((b) => !b.querySelector('.code-copy-btn')).length;
    const preIssues = [];
    for (const b of blocks) {
      const pre = b.querySelector('.lntable .lntd:last-child pre') || b.querySelector('pre');
      if (!pre) continue;
      const overflows = pre.scrollWidth > pre.clientWidth;
      const hasTi = pre.hasAttribute('tabindex');
      const role = pre.getAttribute('role');
      const label = pre.getAttribute('aria-label');
      if (!overflows && (hasTi || role === 'region' || label)) preIssues.push({ type: 'orphan', hasTi, role, label });
      if (overflows && (!hasTi || role !== 'region' || !label)) preIssues.push({ type: 'missing', hasTi, role, label });
    }
    const panel = document.querySelector('.code-vars-panel');
    const panelVisible = panel ? !panel.hidden : false;
    const resetBtn = panel?.querySelector('.code-vars-reset');
    const badgeEl = document.querySelector('.code-vars-badge');
    const resetHiddenInitially = resetBtn ? getComputedStyle(resetBtn).display === 'none' : true;
    const badgeHiddenInitially = badgeEl ? getComputedStyle(badgeEl).display === 'none' : true;
    let varUpdated = false;
    let queryUpdated = false;
    let resetShownAfterEdit = false;
    let badgeShownAfterEdit = false;
    const firstInput = panel?.querySelector('input');
    if (firstInput) {
      const newVal = firstInput.value + '-test';
      firstInput.value = newVal;
      firstInput.dispatchEvent(new Event('input', { bubbles: true }));
      firstInput.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 150));
      varUpdated = Array.from(document.querySelectorAll('var.code-var')).some((v) => v.textContent.includes(newVal));
      queryUpdated = location.search.includes(encodeURIComponent(newVal)) || location.search.includes(newVal);
      resetShownAfterEdit = resetBtn ? getComputedStyle(resetBtn).display !== 'none' : false;
      badgeShownAfterEdit = Array.from(document.querySelectorAll('.code-vars-badge')).some((b) => getComputedStyle(b).display !== 'none');
    }
    const firstVar = document.querySelector('var.code-var');
    const restingVars = Array.from(document.querySelectorAll('var.code-var'));
    const restingEditableOk = restingVars.length > 0 && restingVars.every((v) =>
      v.hasAttribute('data-editable') && !v.hasAttribute('contenteditable') && !v.hasAttribute('role'));
    let clickActivates = false;
    let blurDeactivates = false;
    if (firstVar) {
      firstVar.click();
      clickActivates = firstVar.isContentEditable && firstVar.getAttribute('role') === 'textbox' && document.activeElement === firstVar;
      firstVar.blur();
      // Headless Chrome skips focusout on programmatic blur() when the window
      // lacks focus, matching the synthetic FocusEvent used for firstInput above.
      if (!document.hasFocus()) {
        firstVar.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      }
      blurDeactivates = !firstVar.hasAttribute('contenteditable') && !firstVar.hasAttribute('role');
    }
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline && document.querySelectorAll('pre.mermaid svg').length === 0 && document.querySelectorAll('pre.mermaid').length > 0) {
      await new Promise((r) => setTimeout(r, 150));
    }
    const mermaids = Array.from(document.querySelectorAll('pre.mermaid')).map((m) => {
      const r = m.querySelector('svg')?.getBoundingClientRect();
      return { hasSvg: !!r, w: Math.round(r?.width || 0), h: Math.round(r?.height || 0), err: m.textContent.includes('Syntax error') };
    });
    return { blocks: blocks.length, missingCopy, preIssues, panelVisible, resetHiddenInitially, badgeHiddenInitially, resetShownAfterEdit, badgeShownAfterEdit, varUpdated, queryUpdated, restingEditableOk, clickActivates, blurDeactivates, mermaids };
  `);
  record(
    'feature:code-vars-mermaid-light',
    codeLight.blocks > 0 && codeLight.missingCopy === 0 && codeLight.preIssues.length === 0
      && codeLight.panelVisible && codeLight.resetHiddenInitially && codeLight.badgeHiddenInitially
      && codeLight.resetShownAfterEdit && codeLight.badgeShownAfterEdit
      && codeLight.varUpdated && codeLight.queryUpdated
      && codeLight.restingEditableOk && codeLight.clickActivates && codeLight.blurDeactivates
      && codeLight.mermaids.every((m) => m.hasSvg && m.w > 0 && m.h > 0 && !m.err)
      && driver.errors.length === 0,
    JSON.stringify({ ...codeLight, errs: driver.errors })
  );

  const mermaidDark = await driver.evalJSON(`
    const btn = document.getElementById('themeToggle');
    for (let i = 0; i < 3; i++) {
      if (document.querySelector('meta[name="color-scheme"]')?.content === 'dark') break;
      btn.click();
    }
    await new Promise((r) => setTimeout(r, 700));
    document.querySelector('pre.mermaid')?.scrollIntoView({ block: 'center', behavior: 'instant' });
    await new Promise((r) => setTimeout(r, 250));
    const toc = document.querySelector('.toc-content');
    return {
      mode: document.querySelector('meta[name="color-scheme"]')?.content,
      count: document.querySelectorAll('pre.mermaid svg').length,
      tocOverflowX: toc ? toc.scrollWidth - toc.clientWidth : 0,
    };
  `);
  record(
    'feature:mermaid-dark-and-toc-no-overflow',
    mermaidDark.mode === 'dark' && mermaidDark.count > 0 && mermaidDark.tocOverflowX <= 1,
    JSON.stringify(mermaidDark)
  );
  await snap('mermaid-wide-dark.png');

  // 5. Narrow-screen mobile menu, modal TOC, focus handoff, and SEARCH_OPEN_EVENT
  await driver.setViewport(390, 844);
  await setStoredMode(driver, origin, 'dark');
  driver.clearErrors();
  await driver.navigate(`${origin}/posts/code-and-diagrams/`);
  const overlay1 = await driver.evalJSON(`
    const menuBtn = document.getElementById('menuToggle');
    const nav = document.getElementById('mainNav');
    menuBtn.click();
    const menuOpened = nav.classList.contains('menu-open') && menuBtn.getAttribute('aria-expanded') === 'true';
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    const menuClosedEsc = !nav.classList.contains('menu-open');
    const tocBtn = document.getElementById('tocToggle');
    const toc = document.getElementById('tableOfContents');
    const article = document.querySelector('article.post');
    tocBtn.click();
    const tocOpened = toc.classList.contains('toc-open') && toc.getAttribute('role') === 'dialog' && toc.getAttribute('aria-modal') === 'true' && article.inert === true;
    return { menuOpened, menuClosedEsc, tocOpened };
  `);
  if (outDir) { await sleep(400); await snap('code-narrow-toc-open-dark.png'); }
  const overlay2 = await driver.evalJSON(`
    const tocBtn = document.getElementById('tocToggle');
    const toc = document.getElementById('tableOfContents');
    const article = document.querySelector('article.post');
    toc.querySelector('a[href^="#"]')?.click();
    const closedByLink = !toc.classList.contains('toc-open') && !toc.hasAttribute('role') && !toc.hasAttribute('aria-modal') && article.inert === false;
    const didNotStealFocus = document.activeElement !== tocBtn;
    tocBtn.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }));
    const searchDlg = document.getElementById('searchDialog');
    const closedBySearch = !toc.classList.contains('toc-open') && article.inert === false;
    const searchOpened = !!searchDlg?.open;
    searchDlg?.close();
    return { closedByLink, didNotStealFocus, closedBySearch, searchOpened };
  `);
  record(
    'feature:narrow-menu-toc-search-handoff',
    overlay1.menuOpened && overlay1.menuClosedEsc && overlay1.tocOpened && overlay2.closedByLink && overlay2.didNotStealFocus && overlay2.closedBySearch && overlay2.searchOpened && driver.errors.length === 0,
    JSON.stringify({ ...overlay1, ...overlay2, errs: driver.errors })
  );

  // 6. Tabs sync & panel tabindex
  await driver.setViewport(1440, 900);
  await setStoredMode(driver, origin, 'light');
  driver.clearErrors();
  await driver.navigate(`${origin}/posts/alerts-and-callouts/`);
  const tabsRes = await driver.evalJSON(`
    const groups = Array.from(document.querySelectorAll('.tabs'));
    const codePanelWithTabindex = Array.from(document.querySelectorAll('.tab-panel:not([hidden])')).filter((p) => p.querySelector('.code-copy-btn') && p.hasAttribute('tabindex')).length;
    const sig = (g) => Array.from(g.querySelectorAll(':scope > .tab-bar .tab-btn')).map((b) => b.textContent.trim()).sort().join('|');
    let syncedOk = false;
    for (let i = 0; i < groups.length; i++) {
      const matchIdx = groups.findIndex((g, j) => j > i && sig(g) === sig(groups[i]));
      if (matchIdx !== -1) {
        const btnsA = groups[i].querySelectorAll(':scope > .tab-bar .tab-btn');
        const btnsB = groups[matchIdx].querySelectorAll(':scope > .tab-bar .tab-btn');
        btnsA[1].click();
        const label = btnsA[1].textContent.trim();
        const activeB = Array.from(btnsB).find((b) => b.getAttribute('aria-selected') === 'true');
        syncedOk = btnsA[1].getAttribute('aria-selected') === 'true' && activeB?.textContent.trim() === label;
        break;
      }
    }
    return { groupCount: groups.length, codePanelWithTabindex, syncedOk };
  `);
  record('feature:tabs-sync-and-tabindex', tabsRes.groupCount >= 2 && tabsRes.codePanelWithTabindex === 0 && tabsRes.syncedOk && driver.errors.length === 0, JSON.stringify({ ...tabsRes, errs: driver.errors }));

  // 7. Footnote popover (top preference, hover preview + click-to-pin, direct toggle)
  driver.clearErrors();
  await driver.navigate(`${origin}/posts/typography-specimen/`);
  const popRes = await driver.evalJSON(`
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const ref = document.querySelector('a.footnote-ref[href^="#"]');
    ref.scrollIntoView({ block: 'center', behavior: 'instant' });
    await wait(150);
    const pop = document.querySelector('.footnote-popover');
    const activeBefore = document.activeElement;

    // 1. Hover preview opens unpinned, prefers top, keeps focus, auto-closes on leave
    ref.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    await wait(450);
    const hoverOpened = pop?.matches(':popover-open') || false;
    const hoverUnpinned = hoverOpened && !pop.classList.contains('is-pinned');
    const hoverPlacement = pop?.dataset.placement || '';
    const hoverFocusKept = document.activeElement === activeBefore;
    ref.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', relatedTarget: document.body }));
    await wait(340);
    const hoverClosed = !pop?.matches(':popover-open');

    // 2. Hover preview -> click same marker upgrades to pinned (survives pointerout)
    ref.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    await wait(450);
    ref.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse', button: 0 }));
    ref.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'mouse', button: 0 }));
    ref.click();
    await wait(60);
    const pinnedAfterHover = (pop?.matches(':popover-open') && pop.classList.contains('is-pinned') && ref.classList.contains('is-footnote-pinned')) || false;
    ref.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', relatedTarget: document.body }));
    await wait(340);
    const pinnedSurvivedLeave = (pop?.matches(':popover-open') && pop.classList.contains('is-pinned')) || false;
    // Close pinned card
    ref.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse', button: 0 }));
    pop?.hidePopover();
    ref.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'mouse', button: 0 }));
    await wait(80);
    ref.click();
    const closedAfterPinnedSecond = !pop?.matches(':popover-open');

    // 3. Direct click opens pinned, inBounds, second click closes
    ref.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
    ref.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0 }));
    ref.click();
    const opened = pop?.matches(':popover-open') || false;
    const directPinned = opened && pop.classList.contains('is-pinned');
    const r = pop?.getBoundingClientRect();
    const inBounds = r ? (r.left >= -1 && r.right <= window.innerWidth + 1) : false;
    ref.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
    pop?.hidePopover();
    ref.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0 }));
    await wait(80);
    ref.click();
    const closedAfterSecond = !pop?.matches(':popover-open');

    // 4. Single-reference backref (↑) and multi-reference numbered backrefs (↑ 8.1 8.2) + hover context preview
    const singleBack = document.querySelectorAll('.footnotes li[id="fn:1"] a.footnote-backref');
    const singleOk = singleBack.length === 1 && singleBack[0].textContent === '↑' && !document.querySelector('.footnotes li[id="fn:1"] .footnote-backrefs');
    const multiGroup = document.querySelector('.footnotes li[id="fn:8"] .footnote-backrefs');
    const multiArrow = multiGroup?.querySelector('[aria-hidden]')?.textContent || '';
    const multiLinks = multiGroup ? Array.from(multiGroup.querySelectorAll('a.footnote-backref.is-numbered')) : [];
    const multiLabels = multiLinks.map((a) => a.textContent);
    let ctx1Ok = false;
    let ctx2Ok = false;
    let ctxPlacement = '';
    let ctxFocusKept = false;
    let ctxClosed = false;
    let ctxJumpHref = '';
    let ctxJumpClosed = false;
    let ctxJumpFocused = false;
    let ctxJumpInView = false;
    if (multiLinks.length === 2) {
      multiLinks[0].scrollIntoView({ block: 'center', behavior: 'instant' });
      await wait(120);
      const actBefore = document.activeElement;
      multiLinks[0].dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
      await wait(450);
      const b1 = pop?.querySelector('.footnote-popover-body');
      const jump1 = b1?.querySelector('a.footnote-ref[aria-current]');
      ctx1Ok = Boolean(pop?.matches(':popover-open') && b1 && b1.textContent.includes('角标') && jump1);
      ctxJumpHref = jump1?.getAttribute('href') || '';
      ctxPlacement = pop?.dataset.placement || '';
      ctxFocusKept = document.activeElement === actBefore;
      multiLinks[1].dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
      await wait(60);
      const b2 = pop?.querySelector('.footnote-popover-body');
      ctx2Ok = Boolean(pop?.matches(':popover-open') && b2 && b2.textContent.includes('见脚注'));
      multiLinks[1].dispatchEvent(new PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', relatedTarget: document.body }));
      await wait(340);
      ctxClosed = !pop?.matches(':popover-open');

      // Re-open 8.1 context preview and click the citation number link inside it
      multiLinks[0].dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
      for (let i = 0; i < 15 && !pop?.querySelector('a.footnote-ref[href="#fnref:8"]'); i++) await wait(100);
      const jumpAgain = pop?.querySelector('a.footnote-ref[href="#fnref:8"]');
      if (jumpAgain) {
        jumpAgain.focus();
        jumpAgain.click();
        let lastY = window.scrollY;
        for (let i = 0; i < 18; i++) {
          await wait(120);
          const targetRef = document.getElementById('fnref:8')?.querySelector('a.footnote-ref');
          const tr = targetRef?.getBoundingClientRect();
          if (Math.abs(window.scrollY - lastY) < 1 && tr && tr.top > 80) break;
          lastY = window.scrollY;
        }
        const targetRef = document.getElementById('fnref:8')?.querySelector('a.footnote-ref');
        const tr = targetRef?.getBoundingClientRect();
        ctxJumpClosed = !pop?.matches(':popover-open');
        ctxJumpFocused = Boolean(targetRef && document.activeElement === targetRef);
        ctxJumpInView = Boolean(tr && tr.top > 80 && tr.top < window.innerHeight - 40);
      }
    }

    return {
      hoverOpened, hoverUnpinned, hoverPlacement, hoverFocusKept, hoverClosed,
      pinnedAfterHover, pinnedSurvivedLeave, closedAfterPinnedSecond,
      opened, directPinned, inBounds, closedAfterSecond,
      singleOk, multiArrow, multiLabels, ctx1Ok, ctx2Ok, ctxPlacement, ctxFocusKept, ctxClosed,
      ctxJumpHref, ctxJumpClosed, ctxJumpFocused, ctxJumpInView,
    };
  `);
  record(
    'feature:footnote-popover',
    popRes.hoverOpened && popRes.hoverUnpinned && popRes.hoverPlacement === 'top' && popRes.hoverFocusKept && popRes.hoverClosed &&
      popRes.pinnedAfterHover && popRes.pinnedSurvivedLeave && popRes.closedAfterPinnedSecond &&
      popRes.opened && popRes.directPinned && popRes.inBounds && popRes.closedAfterSecond &&
      popRes.singleOk && popRes.multiArrow === '↑' && popRes.multiLabels.join(',') === '8.1,8.2' &&
      popRes.ctx1Ok && popRes.ctx2Ok && popRes.ctxPlacement === 'top' && popRes.ctxFocusKept && popRes.ctxClosed &&
      popRes.ctxJumpHref === '#fnref:8' && popRes.ctxJumpClosed && popRes.ctxJumpFocused && popRes.ctxJumpInView &&
      driver.errors.length === 0,
    JSON.stringify({ ...popRes, errs: driver.errors })
  );

  // 7b. Ruby Loupe popover (horizontal, wide gloss, Escape, mizige exclusion, vertical mirror, touch tap)
  driver.clearErrors();
  await driver.navigate(`${origin}/posts/specimen/`);
  const loupeRes = await driver.evalJSON(`
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const pop = document.querySelector('.ruby-loupe');
    if (!pop) return { found: false };
    const inView = (el) => {
      const r = el.getBoundingClientRect();
      return r.left >= -1 && r.right <= window.innerWidth + 1 && r.top >= -1 && r.bottom <= window.innerHeight + 1;
    };
    const rtInsideBody = (body) => {
      const br = body.getBoundingClientRect();
      const range = document.createRange();
      const overflows = [];
      for (const rt of body.querySelectorAll('rt')) {
        range.selectNodeContents(rt);
        const rr = range.getBoundingClientRect();
        if (rr.width === 0 && rr.height === 0) continue;
        if (rr.left < br.left - 1 || rr.right > br.right + 1 || rr.top < br.top - 1 || rr.bottom > br.bottom + 1) {
          overflows.push({
            text: rt.textContent,
            dxL: Math.round((br.left - rr.left) * 10) / 10,
            dxR: Math.round((rr.right - br.right) * 10) / 10,
            dyT: Math.round((br.top - rr.top) * 10) / 10,
            dyB: Math.round((rr.bottom - br.bottom) * 10) / 10,
          });
        }
      }
      return overflows;
    };
    const findRubyByText = (substr, filter = () => true) =>
      Array.from(document.querySelectorAll('article.post ruby')).find(
        (r) => r.textContent.includes(substr) && filter(r)
      );

    // 1. Horizontal consecutive Bopomofo hover
    const bpmfRuby = findRubyByText('山', (r) => !r.closest('.vertical, .mizige') && r.querySelector('rt.rt-bopomofo'));
    if (!bpmfRuby) return { found: true, missing: 'bpmfRuby' };
    bpmfRuby.scrollIntoView({ block: 'center', behavior: 'instant' });
    await wait(120);
    const activeBefore = document.activeElement;
    bpmfRuby.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    await wait(450);
    const hBody = pop.querySelector('.ruby-loupe-body');
    const hOpened = pop.matches(':popover-open');
    const hCount = hBody?.querySelectorAll('ruby').length || 0;
    const hVertical = pop.classList.contains('is-vertical');
    const hInBounds = hOpened && inView(pop);
    const hFocusKept = document.activeElement === activeBefore;

    // 2. Instant switch to wide gloss while already open
    const wideRuby = findRubyByText('方案', (r) => !r.closest('.vertical, .mizige'));
    if (!wideRuby) return { found: true, missing: 'wideRuby' };
    wideRuby.scrollIntoView({ block: 'center', behavior: 'instant' });
    await wait(60);
    wideRuby.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    await wait(40);
    const wOpened = pop.matches(':popover-open');
    const wBody = pop.querySelector('.ruby-loupe-body');
    const wHasWide = wBody?.textContent?.includes('方案') || false;
    const wOverflows = wBody ? rtInsideBody(wBody) : ['no-body'];

    // 3. Escape dismiss
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await wait(60);
    const escClosed = !pop.matches(':popover-open');

    // 4. .mizige-unit exclusion
    const mizigeRuby = document.querySelector('article.post ruby.mizige-unit');
    let mizigeBlocked = true;
    if (mizigeRuby) {
      mizigeRuby.scrollIntoView({ block: 'center', behavior: 'instant' });
      await wait(60);
      mizigeRuby.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
      await wait(450);
      mizigeBlocked = !pop.matches(':popover-open');
    }

    // 5. Vertical mirroring (prefers right / block-start and clears painted <rt>)
    const vRuby = findRubyByText('春', (r) => Boolean(r.closest('.vertical')) && Boolean(r.querySelector('rt')));
    if (!vRuby) return { found: true, missing: 'vRuby' };
    // Scroll vertically via window.scrollBy: in WebKit, scrollIntoView({ block: 'center' })
    // on a vertical-rl element aligns the horizontal block axis and can leave it at the
    // very bottom edge of the viewport.
    const vPre = vRuby.getBoundingClientRect();
    window.scrollBy({ top: vPre.top - window.innerHeight / 2, behavior: 'instant' });
    await wait(120);
    vRuby.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    await wait(450);
    const vBody = pop.querySelector('.ruby-loupe-body');
    const vOpened = pop.matches(':popover-open');
    const vClass = pop.classList.contains('is-vertical');
    const vPlacement = pop.dataset.placement || '';
    const vMode = vBody ? getComputedStyle(vBody).writingMode : '';
    const vCount = vBody?.querySelectorAll('ruby').length || 0;
    const vInBounds = vOpened && inView(pop);
    const vOverflows = vBody ? rtInsideBody(vBody) : ['no-body'];
    const vRange = document.createRange();
    let vRtRight = vRuby.getBoundingClientRect().right;
    let vFirstRt = null;
    for (const rt of document.querySelectorAll('article.post .vertical ruby rt')) {
      if (!vRuby.contains(rt)) continue;
      if (!vFirstRt) vFirstRt = rt;
      vRange.selectNodeContents(rt);
      vRtRight = Math.max(vRtRight, vRange.getBoundingClientRect().right);
    }
    const vPopRect = pop.getBoundingClientRect();
    const vNoOverlapRt = vPlacement === 'right'
      ? vPopRect.left >= vRtRight - 1
      : vPlacement === 'left'
        ? vPopRect.right <= vRuby.getBoundingClientRect().left + 1
        : false;
    pop.hidePopover();
    await wait(60);

    // 5b. Hit-testing directly on vertical Bopomofo <rt> hits <ruby> and opens loupe
    let vRtHitRuby = false;
    let vRtHoverOpened = false;
    if (vFirstRt) {
      vRange.selectNodeContents(vFirstRt);
      const rr = vRange.getBoundingClientRect();
      const hit = document.elementFromPoint(rr.left + rr.width / 2, rr.top + rr.height / 2);
      vRtHitRuby = Boolean(hit?.closest('ruby') === vRuby);
      vFirstRt.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
      await wait(450);
      vRtHoverOpened = pop.matches(':popover-open') && pop.classList.contains('is-vertical');
      pop.hidePopover();
      await wait(60);
    }

    // 6. Touch tap open & close on non-link horizontal ruby
    wideRuby.scrollIntoView({ block: 'center', behavior: 'instant' });
    await wait(100);
    wideRuby.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', button: 0 }));
    wideRuby.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch', button: 0 }));
    wideRuby.click();
    await wait(40);
    const tOpened = pop.matches(':popover-open');
    wideRuby.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', button: 0 }));
    pop.hidePopover();
    wideRuby.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch', button: 0 }));
    await wait(40);
    wideRuby.click();
    const tClosed = !pop.matches(':popover-open');

    // 7. Horizontal non-Bopomofo rt sits above base text without collapsing
    const inlineRt = Array.from(document.querySelectorAll('article.post p ruby > rt'))
      .find((rt) => !rt.closest('.vertical, .mizige') && !rt.classList.contains('rt-bopomofo'));
    let rtCheck = { ok: false };
    if (inlineRt) {
      const rr = inlineRt.getBoundingClientRect();
      const baseRange = document.createRange();
      baseRange.setStart(inlineRt.parentElement, 0);
      baseRange.setEndBefore(inlineRt.parentElement.querySelector('rp, rt'));
      const br = baseRange.getBoundingClientRect();
      const rtCy = rr.top + rr.height / 2;
      const baseCy = br.top + br.height / 2;
      rtCheck = {
        ok: rr.height > 0 && rtCy < baseCy,
        rtH: Math.round(rr.height * 10) / 10,
        gap: Math.round((br.top - rr.bottom) * 10) / 10,
      };
    }

    return {
      found: true,
      hOpened, hCount, hVertical, hInBounds, hFocusKept,
      wOpened, wHasWide, wOverflows,
      escClosed, mizigeBlocked,
      vOpened, vClass, vPlacement, vNoOverlapRt, vRtHitRuby, vRtHoverOpened, vMode, vCount, vInBounds, vOverflows,
      tOpened, tClosed,
      rtCheck,
    };
  `);
  record(
    'feature:ruby-loupe',
    loupeRes.found && !loupeRes.missing &&
      loupeRes.hOpened && loupeRes.hCount === 4 && !loupeRes.hVertical && loupeRes.hInBounds && loupeRes.hFocusKept &&
      loupeRes.wOpened && loupeRes.wHasWide && loupeRes.wOverflows.length === 0 &&
      loupeRes.escClosed && loupeRes.mizigeBlocked &&
      loupeRes.vOpened && loupeRes.vClass && loupeRes.vPlacement === 'right' && loupeRes.vNoOverlapRt && loupeRes.vRtHitRuby && loupeRes.vRtHoverOpened && loupeRes.vMode === 'vertical-rl' && loupeRes.vCount === 5 && loupeRes.vInBounds && loupeRes.vOverflows.length === 0 &&
      loupeRes.tOpened && loupeRes.tClosed &&
      loupeRes.rtCheck.ok &&
      driver.errors.length === 0,
    JSON.stringify({ ...loupeRes, errs: driver.errors })
  );

  // 7c. Vertical .jiazhu & .pangpi-text loupe (and disabled in horizontal toggle view)
  driver.clearErrors();
  await driver.navigate(`${origin}/posts/vertical-typesetting/`);
  const vjLoupeRes = await driver.evalJSON(`
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const pop = document.querySelector('.ruby-loupe');
    if (!pop) return { found: false };
    const inView = (el) => {
      const r = el.getBoundingClientRect();
      return r.left >= -1 && r.right <= window.innerWidth + 1 && r.top >= -1 && r.bottom <= window.innerHeight + 1;
    };
    const clearsSource = (src, placement) => {
      const sr = src.getBoundingClientRect();
      const pr = pop.getBoundingClientRect();
      if (placement === 'right') return pr.left >= sr.right - 1;
      if (placement === 'left') return pr.right <= sr.left + 1;
      if (placement === 'top') return pr.bottom <= sr.top + 1;
      return pr.top >= sr.bottom - 1;
    };

    const pangpi = document.querySelector('article.post .vertical .pangpi-text');
    const jiazhu = document.querySelector('article.post .vertical .jiazhu');
    if (!pangpi || !jiazhu) return { found: true, missing: !pangpi ? 'pangpi' : 'jiazhu' };

    // 1. Hover targeted .pangpi-text in vertical mode
    pangpi.scrollIntoView({ block: 'center', behavior: 'instant' });
    await wait(120);
    const pTarget = document.querySelector('article.post .vertical .v-note-target[data-note-id="n1"]');
    const pTargetTop = pTarget ? pTarget.getBoundingClientRect().top : 0;
    const pAlignedToTarget = pTarget ? Math.abs(pangpi.getBoundingClientRect().top - pTargetTop) <= 12 : false;
    pangpi.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    await wait(450);
    const pOpened = pop.matches(':popover-open');
    const pClasses = pop.classList.contains('is-vertical') && pop.classList.contains('is-pangpi') && pop.classList.contains('has-note-target');
    const pPlacement = pop.dataset.placement || '';
    const pBody = pop.querySelector('.ruby-loupe-body');
    const pMode = pBody ? getComputedStyle(pBody).writingMode : '';
    const pClone = pBody?.querySelector('.pangpi-text');
    const pCloneTarget = pBody?.querySelector('.v-note-target');
    const pTransformCleared = pClone ? !pClone.hasAttribute('style') : false;
    const pTargetHighlighted = pTarget ? pTarget.classList.contains('is-ruby-loupe-active') : false;
    const pOrderOk = Boolean(pClone && pCloneTarget && pClone.getBoundingClientRect().left >= pCloneTarget.getBoundingClientRect().right - 1);
    const pInBounds = pOpened && inView(pop);
    const pNoOverlap = pOpened && clearsSource(pangpi, pPlacement);

    // 2. Hover targeted .jiazhu in vertical mode (scrolling away closes pangpi's popover, so allow hover-open delay)
    const jScrollR = jiazhu.getBoundingClientRect();
    window.scrollBy({ top: jScrollR.top - window.innerHeight / 2, behavior: 'instant' });
    await wait(120);
    jiazhu.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    await wait(450);
    const jOpened = pop.matches(':popover-open');
    const jClasses = pop.classList.contains('is-vertical') && pop.classList.contains('is-jiazhu') && pop.classList.contains('has-note-target');
    const jPlacement = pop.dataset.placement || '';
    const jBody = pop.querySelector('.ruby-loupe-body');
    const jMode = jBody ? getComputedStyle(jBody).writingMode : '';
    const jHasTarget = Boolean(jBody?.querySelector('.v-note-target')?.textContent?.includes('臧否'));
    const jRpHidden = jBody ? Array.from(jBody.querySelectorAll('.jiazhu-rp')).every((el) => getComputedStyle(el).display === 'none') : false;
    const jInBounds = jOpened && inView(pop);
    const jNoOverlap = jOpened && clearsSource(jiazhu, jPlacement);

    // 3. Vertical Pinyin spacing & hit-testing on 咨诹
    const zizou = Array.from(document.querySelectorAll('article.post .vertical ruby'))
      .find((r) => r.textContent.includes('咨诹'));
    let zizouCheck = { found: false };
    if (zizou) {
      const zPre = zizou.getBoundingClientRect();
      window.scrollBy({ top: zPre.top - window.innerHeight / 2, behavior: 'instant' });
      await wait(100);
      const rubyRect = zizou.getBoundingClientRect();
      const rt = zizou.querySelector('rt');
      const range = document.createRange();
      range.selectNodeContents(rt);
      const rtRect = range.getBoundingClientRect();
      const hit = document.elementFromPoint(rtRect.left + rtRect.width / 2, rtRect.top + rtRect.height / 2);
      zizouCheck = {
        found: true,
        gapPx: Math.round((rtRect.left - rubyRect.right) * 10) / 10,
        rtHitRuby: Boolean(hit?.closest('ruby') === zizou),
      };
    }

    // 4. Vertical footnote popover prefers right without overlapping marker, and backref scrolls visibly below nav
    const vFnRef = document.querySelector('article.post .vertical a.footnote-ref[href^="#"]');
    let vFnCheck = { found: false };
    if (vFnRef) {
      const preR = vFnRef.getBoundingClientRect();
      window.scrollBy({ top: preR.top - window.innerHeight / 2, behavior: 'instant' });
      await wait(120);
      vFnRef.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
      vFnRef.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0 }));
      vFnRef.click();
      await wait(60);
      const fnPop = document.querySelector('.footnote-popover');
      const fnOpened = fnPop?.matches(':popover-open') || false;
      const fnPlacement = fnPop?.dataset.placement || '';
      const fnR = fnPop?.getBoundingClientRect();
      const refR = vFnRef.getBoundingClientRect();
      const fnInBounds = fnR ? inView(fnPop) : false;
      const fnNoOverlap = fnR
        ? (fnPlacement === 'right' ? fnR.left >= refR.right - 1 : fnPlacement === 'left' ? fnR.right <= refR.left + 1 : false)
        : false;
      fnPop?.hidePopover();
      await wait(40);

      // Test backref scroll centering keeps vertical ref below sticky nav
      const backref = document.querySelector('article.post .footnotes a.footnote-backref[href="#fnref:1"]');
      let backrefTop = -1;
      if (backref) {
        const bR = backref.getBoundingClientRect();
        window.scrollBy({ top: bR.top - window.innerHeight / 2, behavior: 'instant' });
        await wait(60);
        backref.click();
        let lastY = window.scrollY;
        for (let i = 0; i < 18; i++) {
          await wait(120);
          if (Math.abs(window.scrollY - lastY) < 1 && vFnRef.getBoundingClientRect().top > 80) break;
          lastY = window.scrollY;
        }
        backrefTop = Math.round(vFnRef.getBoundingClientRect().top);
      }
      vFnCheck = { found: true, fnOpened, fnPlacement, fnInBounds, fnNoOverlap, backrefTop };
    }

    // 5. Switch the first vertical book to horizontal and ensure loupe stays closed
    const toggle = pangpi.closest('.vertical-book')?.querySelector('.vertical-mode-toggle');
    let hDisabled = false;
    if (toggle) {
      toggle.click();
      await wait(120);
      const hPangpi = document.querySelector('article.post blockquote.vertical-as-quote .pangpi-text');
      if (hPangpi) {
        hPangpi.scrollIntoView({ block: 'center', behavior: 'instant' });
        await wait(60);
        hPangpi.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
        await wait(450);
        hDisabled = !pop.matches(':popover-open');
      }
    }

    return {
      found: true,
      pOpened, pClasses, pAlignedToTarget, pTargetHighlighted, pOrderOk, pPlacement, pMode, pTransformCleared, pInBounds, pNoOverlap,
      jOpened, jClasses, jHasTarget, jPlacement, jMode, jRpHidden, jInBounds, jNoOverlap,
      zizouCheck, vFnCheck,
      hDisabled,
    };
  `);
  record(
    'feature:vertical-notes-loupe',
    vjLoupeRes.found && !vjLoupeRes.missing &&
      vjLoupeRes.pOpened && vjLoupeRes.pClasses && vjLoupeRes.pAlignedToTarget && vjLoupeRes.pTargetHighlighted && vjLoupeRes.pOrderOk && vjLoupeRes.pMode === 'vertical-rl' && vjLoupeRes.pTransformCleared && vjLoupeRes.pInBounds && vjLoupeRes.pNoOverlap &&
      vjLoupeRes.jOpened && vjLoupeRes.jClasses && vjLoupeRes.jHasTarget && vjLoupeRes.jMode === 'vertical-rl' && vjLoupeRes.jRpHidden && vjLoupeRes.jInBounds && vjLoupeRes.jNoOverlap &&
      vjLoupeRes.zizouCheck.found && vjLoupeRes.zizouCheck.gapPx >= 0 && vjLoupeRes.zizouCheck.rtHitRuby &&
      vjLoupeRes.vFnCheck.found && vjLoupeRes.vFnCheck.fnOpened && vjLoupeRes.vFnCheck.fnPlacement === 'right' && vjLoupeRes.vFnCheck.fnInBounds && vjLoupeRes.vFnCheck.fnNoOverlap && vjLoupeRes.vFnCheck.backrefTop > 80 &&
      vjLoupeRes.hDisabled &&
      driver.errors.length === 0,
    JSON.stringify({ ...vjLoupeRes, errs: driver.errors })
  );

  // 8. Lightbox & multi-image thumbnail strip
  driver.clearErrors();
  await driver.navigate(`${origin}/posts/specimen/`);
  const lbRes = await driver.evalJSON(`
    const a = document.querySelector('a[data-lightbox="true"]');
    if (!a) return { found: false };
    a.scrollIntoView({ block: 'center', behavior: 'instant' });
    a.click();
    await new Promise((r) => setTimeout(r, 200));
    const dlg = document.querySelector('dialog.image-lightbox');
    const open = !!dlg?.open;
    const strip = dlg?.querySelector('.image-lightbox-strip');
    const thumbs = Array.from(strip?.querySelectorAll('.image-lightbox-thumb') || []);
    const stripVisible = !!strip && !strip.hidden && getComputedStyle(strip).display !== 'none';
    const tabStops = thumbs.filter((b) => b.tabIndex === 0).length;
    const initialCurrent = thumbs.findIndex((b) => b.getAttribute('aria-current') === 'true');
    const firstImgSrc = thumbs[0]?.querySelector('img')?.getAttribute('src') || '';
    const firstLinkHref = a.getAttribute('href') || '';
    const firstSrcset = a.querySelector('img')?.getAttribute('srcset') || '';
    const smallestSrc = firstSrcset ? firstSrcset.split(',')[0].trim().split(/\\s+/)[0] : '';
    const usesSmallestSrcset = !smallestSrc || firstImgSrc === smallestSrc;
    const svgAdaptCopied = thumbs.some((b) => b.querySelector('img.svg-adapt'));

    // Click thumbnail 2 directly
    thumbs[2]?.click();
    await new Promise((r) => setTimeout(r, 80));
    const clickedCurrent = thumbs.findIndex((b) => b.getAttribute('aria-current') === 'true');
    const clickedTabStop = thumbs[2]?.tabIndex === 0 && thumbs[0]?.tabIndex === -1;

    // Wheel inside strip must not zoom the main image
    const zoomBtn = dlg?.querySelector('.image-lightbox-zoom');
    const zoomBeforeWheel = zoomBtn?.textContent || '';
    strip?.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 50));
    const zoomAfterWheel = zoomBtn?.textContent || '';

    // Zooming in keeps strip visible; clicking the already-active thumb keeps zoom
    const zoomInBtn = Array.from(dlg?.querySelectorAll('.image-lightbox-step') || [])[1];
    zoomInBtn?.click();
    await new Promise((r) => setTimeout(r, 50));
    const stripVisibleWhenZoomed = !!strip && !strip.hidden && getComputedStyle(strip).display !== 'none';
    thumbs[2]?.click();
    await new Promise((r) => setTimeout(r, 40));
    const activeClickKeptZoom = !!dlg?.querySelector('.image-lightbox-stage')?.classList.contains('is-zoomed');

    // PageDown jumps ahead cleanly (from index 2 by 10 -> clamped to last)
    dlg?.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 50));
    const pageDownCurrent = thumbs.findIndex((b) => b.getAttribute('aria-current') === 'true');

    // Close cleans up strip
    dlg?.querySelector('.image-lightbox-actions button:last-child')?.click();
    await new Promise((r) => setTimeout(r, 150));
    const cleaned = !!strip?.hidden && strip.children.length === 0;
    return {
      found: true,
      open,
      closed: !dlg?.open,
      thumbCount: thumbs.length,
      stripVisible,
      tabStops,
      initialCurrent,
      usesSmallestSrcset,
      firstDifferentFromFull: !smallestSrc || firstImgSrc !== firstLinkHref,
      svgAdaptCopied,
      clickedCurrent,
      clickedTabStop,
      wheelDidNotZoom: zoomBeforeWheel === zoomAfterWheel,
      stripVisibleWhenZoomed,
      activeClickKeptZoom,
      pageDownCurrent,
      cleaned,
    };
  `);
  record(
    'feature:lightbox',
    lbRes.found &&
      lbRes.open &&
      lbRes.closed &&
      lbRes.thumbCount >= 5 &&
      lbRes.stripVisible &&
      lbRes.tabStops === 1 &&
      lbRes.initialCurrent === 0 &&
      lbRes.usesSmallestSrcset &&
      lbRes.svgAdaptCopied &&
      lbRes.clickedCurrent === 2 &&
      lbRes.clickedTabStop &&
      lbRes.wheelDidNotZoom &&
      lbRes.stripVisibleWhenZoomed &&
      lbRes.activeClickKeptZoom &&
      lbRes.pageDownCurrent === lbRes.thumbCount - 1 &&
      lbRes.cleaned &&
      driver.errors.length === 0,
    JSON.stringify({ ...lbRes, errs: driver.errors })
  );

  // 8a. Lightbox video integration: the specimen's real page-bundle clip
  // (tools/misc/generate_lorenz_clip.py) joins the gallery and filmstrip in
  // article order, after every image.
  driver.clearErrors();
  await driver.navigate(`${origin}/posts/specimen/`);
  const lbVidRes = await driver.evalJSON(`
    const firstImgLink = document.querySelector('article.post a[data-lightbox="true"]');
    const vid = document.querySelector('article.post video[controls]');
    if (!firstImgLink || !vid) return { found: false };
    const vp = vid.nextElementSibling;
    const placeholderOk = Boolean(
      vp?.matches('a.video-print[data-print-text]') &&
      vp.textContent === '' &&
      getComputedStyle(vp).display === 'none' &&
      vp.href === new URL(vid.getAttribute('src'), location.href).href
    );
    const figcaption = vid.closest('figure')?.querySelector('figcaption')?.textContent || '';

    firstImgLink.scrollIntoView({ block: 'center', behavior: 'instant' });
    firstImgLink.click();
    await new Promise((r) => setTimeout(r, 150));

    const dlg = document.querySelector('dialog.image-lightbox');
    const strip = dlg?.querySelector('.image-lightbox-strip');
    const thumbs = Array.from(strip?.querySelectorAll('.image-lightbox-thumb') || []);
    const lastThumb = thumbs[thumbs.length - 1];
    const thumbIsVideo = Boolean(lastThumb?.classList.contains('is-video') && lastThumb.querySelector('.image-lightbox-thumb-play'));
    const thumbHydrated = Boolean(lastThumb?.querySelector('video')?.src.includes('#t=0.001'));

    const zoomBtn = dlg?.querySelector('.image-lightbox-zoom');
    zoomBtn?.focus();
    dlg?.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 100));

    const closeBtn = dlg?.querySelector('.image-lightbox-actions button:last-child');
    const focusRescued = document.activeElement === closeBtn;
    const lbVid = dlg?.querySelector('.image-lightbox-video');
    const lbImg = dlg?.querySelector('.image-lightbox-img');
    const stepBtns = Array.from(dlg?.querySelectorAll('.image-lightbox-step') || []);
    const caption = dlg?.querySelector('.image-lightbox-caption')?.textContent || '';
    const openHref = dlg?.querySelector('.image-lightbox-actions a.image-lightbox-btn')?.href || '';

    const onVideoVisible = Boolean(lbVid && !lbVid.hidden && getComputedStyle(lbVid).display !== 'none');
    const onVideoImgHidden = Boolean(lbImg && lbImg.hidden && getComputedStyle(lbImg).display === 'none');
    const onVideoZoomHidden = Boolean(
      zoomBtn && zoomBtn.hidden && getComputedStyle(zoomBtn).display === 'none' &&
      stepBtns.every((b) => b.hidden && getComputedStyle(b).display === 'none')
    );

    for (let i = 0; i < 30 && !(lbVid?.readyState >= 1 && lbVid.videoWidth > 0); i++) {
      await new Promise((r) => setTimeout(r, 50));
    }
    await new Promise((r) => setTimeout(r, 80));
    const stageEl = dlg?.querySelector('.image-lightbox-stage');
    const stageCS = stageEl ? getComputedStyle(stageEl) : null;
    const availW = stageEl ? stageEl.clientWidth - parseFloat(stageCS.paddingLeft) - parseFloat(stageCS.paddingRight) : 0;
    const availH = stageEl ? stageEl.clientHeight - parseFloat(stageCS.paddingTop) - parseFloat(stageCS.paddingBottom) : 0;
    const vRect = lbVid?.getBoundingClientRect();
    const videoScaledToStage = Boolean(
      vRect && lbVid.videoWidth > 0 &&
      vRect.width > lbVid.videoWidth &&
      (Math.abs(vRect.width - availW) <= 2 || Math.abs(vRect.height - availH) <= 2)
    );
    const videoAutoPlayed = Boolean(lbVid && (!lbVid.paused || lbVid.currentTime > 0));

    dlg?.querySelector('.image-lightbox-prev')?.click();
    await new Promise((r) => setTimeout(r, 100));

    const afterStepVidHidden = Boolean(lbVid && lbVid.hidden && !lbVid.hasAttribute('src'));
    const afterStepImgVisible = Boolean(lbImg && !lbImg.hidden && getComputedStyle(lbImg).display !== 'none');
    const afterStepZoomVisible = Boolean(zoomBtn && !zoomBtn.hidden && getComputedStyle(zoomBtn).display !== 'none');

    closeBtn?.click();
    await new Promise((r) => setTimeout(r, 120));

    return {
      found: true,
      placeholderOk,
      thumbIsVideo,
      thumbHydrated,
      focusRescued,
      onVideoVisible,
      onVideoImgHidden,
      onVideoZoomHidden,
      videoScaledToStage,
      videoAutoPlayed,
      captionOk: caption !== '' && caption === figcaption,
      hrefOk: openHref === new URL(vid.getAttribute('src'), location.href).href,
      afterStepVidHidden,
      afterStepImgVisible,
      afterStepZoomVisible,
    };
  `);
  let vidPrintOk = true;
  if (driver.name === 'chrome') {
    await driver.setMedia({ media: 'print' });
    const vpRes = await driver.evalJSON(`
      window.dispatchEvent(new Event('beforeprint'));
      const vid = document.querySelector('article.post video[controls]');
      const vp = vid?.nextElementSibling;
      const hasNoteSup = Boolean(vp?.nextElementSibling?.classList.contains('print-note-ref'));
      const label = vp ? getComputedStyle(vp, '::before').content : '';
      const ok = Boolean(
        vid && getComputedStyle(vid).display === 'none' &&
        vp && getComputedStyle(vp).display === 'block' &&
        label.includes('洛伦兹') &&
        !hasNoteSup
      );
      window.dispatchEvent(new Event('afterprint'));
      return ok;
    `);
    vidPrintOk = Boolean(vpRes);
    await driver.setMedia({ media: '' });
  }
  record(
    'feature:lightbox-video',
    lbVidRes.found &&
      lbVidRes.placeholderOk &&
      lbVidRes.thumbIsVideo &&
      lbVidRes.thumbHydrated &&
      lbVidRes.focusRescued &&
      lbVidRes.onVideoVisible &&
      lbVidRes.onVideoImgHidden &&
      lbVidRes.onVideoZoomHidden &&
      lbVidRes.videoScaledToStage &&
      lbVidRes.videoAutoPlayed &&
      lbVidRes.captionOk &&
      lbVidRes.hrefOk &&
      lbVidRes.afterStepVidHidden &&
      lbVidRes.afterStepImgVisible &&
      lbVidRes.afterStepZoomVisible &&
      vidPrintOk &&
      driver.errors.length === 0,
    JSON.stringify({ ...lbVidRes, vidPrintOk, errs: driver.errors })
  );

  // 8a'. Print-only text inside article content (YouTube card) stays out of
  // the page text and meta description, and is drawn only in print.
  if (driver.name === 'chrome') {
    driver.clearErrors();
    await driver.navigate(`${origin}/posts/external-embeds/`);
    const ytScreen = await driver.evalJSON(`
      const card = document.querySelector('.youtube-print');
      const desc = document.querySelector('meta[name="description"]')?.content || '';
      return {
        found: Boolean(card),
        noText: Boolean(card) && card.textContent.trim() === '',
        descClean: !desc.includes('youtu.be'),
      };
    `);
    await driver.setMedia({ media: 'print' });
    const ytPrint = await driver.evalJSON(`
      const spans = Array.from(document.querySelectorAll('.youtube-print [data-print-text]'));
      const drawn = spans.map((el) => getComputedStyle(el, '::before').content);
      return drawn.length === 2 && drawn[1].includes('youtu.be');
    `);
    await driver.setMedia({ media: '' });
    record(
      'feature:print-generated-text',
      ytScreen.found && ytScreen.noText && ytScreen.descClean && ytPrint && driver.errors.length === 0,
      JSON.stringify({ ...ytScreen, ytPrint, errs: driver.errors })
    );
  }

  // 8b. Lightbox flat panorama mode (e ratio + 1000px threshold), #nopano guard, Fit Height, pan, minimap, justified gallery
  driver.clearErrors();
  await driver.navigate(`${origin}/posts/specimen/`);
  const panoRes = await driver.evalJSON(`
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const waitForImg = async (dlg) => {
      const img = dlg?.querySelector('.image-lightbox-img');
      for (let i = 0; i < 40 && !(img?.complete && img.naturalWidth > 0); i++) await wait(50);
      await wait(100);
    };

    // 0. Justified equal-height gallery on multi-image paragraph (plates 1..4)
    const gridP = document.querySelector('p:not(.cols):has(> a[data-lightbox] + a[data-lightbox], > a[data-lightbox] + br + a[data-lightbox])');
    const gridDisplay = gridP ? getComputedStyle(gridP).display : '';
    const gridLinks = gridP ? Array.from(gridP.querySelectorAll(':scope > a[data-lightbox]')) : [];
    const gridHasAr = gridLinks.length >= 2 && gridLinks.every((l) => parseFloat(l.style.getPropertyValue('--ar')) > 0);
    let gridRowsEqual = false;
    if (gridLinks.length >= 2) {
      gridP.scrollIntoView({ block: 'center', behavior: 'instant' });
      await wait(80);
      const r0 = gridLinks[0].getBoundingClientRect();
      const r1 = gridLinks[1].getBoundingClientRect();
      gridRowsEqual = r0.height > 0 && Math.abs(r0.height - r1.height) <= 2;
    }

    // 1. Natural non-panorama (wairo.png, 2.5:1 < e): no data-panorama, no badge, Fit Height hidden
    const firstLink = document.querySelector('a[data-lightbox="true"]');
    if (!firstLink) return { ok: false, stage: 'missing-first-link' };
    const wairoUnmarked = !firstLink.hasAttribute('data-panorama');
    const wairoHasBadge = Boolean(firstLink.querySelector('.panorama-badge'));
    firstLink.scrollIntoView({ block: 'center', behavior: 'instant' });
    firstLink.click();
    await wait(150);
    const dlg = document.querySelector('dialog.image-lightbox');
    await waitForImg(dlg);
    const wairoBtnHidden = Boolean(dlg?.querySelector('.image-lightbox-pano-btn')?.hidden);
    dlg?.querySelector('.image-lightbox-actions button:last-child')?.click();
    await wait(150);

    // 2. Real panorama inside <figure>/<figcaption> with .panorama-badge
    const pano = document.querySelector('figure > a[data-lightbox][data-panorama="true"]');
    if (!pano) return { ok: false, stage: 'missing-pano' };
    const hasFigcaption = Boolean(pano.closest('figure')?.querySelector('figcaption'));
    const hasBadge = Boolean(pano.querySelector('.panorama-badge'));
    pano.scrollIntoView({ block: 'center', behavior: 'instant' });
    pano.click();
    await wait(150);
    await waitForImg(dlg);

    const panoBtn = dlg?.querySelector('.image-lightbox-pano-btn');
    const panoHint = dlg?.querySelector('.image-lightbox-pano-hint');
    const minimap = dlg?.querySelector('.image-lightbox-minimap');
    const track = dlg?.querySelector('.image-lightbox-minimap-track');
    const stage = dlg?.querySelector('.image-lightbox-stage');
    const strip = dlg?.querySelector('.image-lightbox-strip');
    const stripThumbs = Array.from(strip?.querySelectorAll('.image-lightbox-thumb') || []);
    const qingmingThumb = stripThumbs[1];
    const plateThumb = stripThumbs[4];
    const stripWideMarked = Boolean(qingmingThumb?.classList.contains('is-wide'));
    const stripEqualHeight = Boolean(
      qingmingThumb && plateThumb &&
      Math.abs(qingmingThumb.getBoundingClientRect().height - plateThumb.getBoundingClientRect().height) <= 1
    );
    const initBtnVisible = Boolean(panoBtn && !panoBtn.hidden && !panoBtn.hasAttribute('aria-pressed') && !panoBtn.classList.contains('is-active'));
    const initBtnLabelOk = Boolean(panoBtn?.textContent?.includes('适合高度'));
    const initHintVisible = Boolean(panoHint && !panoHint.hidden && panoHint.textContent?.includes('适合高度'));
    const initMapHidden = Boolean(minimap?.hidden);
    const initStripVisible = Boolean(strip && !strip.hidden);

    // 3. Click stage-bottom Fit Height hint pill -> zoomed, minimap visible, filmstrip hidden, hint hidden
    panoHint?.click();
    await wait(100);
    const fitActive = Boolean(panoBtn?.classList.contains('is-active'));
    const fitBtnLabelOk = Boolean(panoBtn?.textContent?.includes('查看全图'));
    const fitHintHidden = Boolean(panoHint?.hidden);
    const fitZoomed = Boolean(stage?.classList.contains('is-zoomed'));
    const fitMapVisible = Boolean(minimap && !minimap.hidden);
    const fitStripHidden = Boolean(strip?.hidden);
    const isSlider = track?.getAttribute('role') === 'slider';
    const valBefore = Number(track?.getAttribute('aria-valuenow'));

    // 4. ArrowRight pans horizontally and increases slider aria-valuenow
    dlg?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    await wait(80);
    const valAfter = Number(track?.getAttribute('aria-valuenow'));

    // 5. Pressing F while minimap slider is focused resets zoom, restores filmstrip + hint, and moves focus to panoBtn
    track?.focus({ preventScroll: true });
    dlg?.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true, cancelable: true }));
    await wait(80);
    const resetUnzoomed = !stage?.classList.contains('is-zoomed');
    const resetInactive = !panoBtn?.classList.contains('is-active');
    const resetFocusKept = document.activeElement === panoBtn;
    const resetMapHidden = Boolean(minimap?.hidden);
    const resetHintVisible = Boolean(panoHint && !panoHint.hidden);
    const resetStripVisible = Boolean(strip && !strip.hidden);

    dlg?.querySelector('.image-lightbox-actions button:last-child')?.click();
    await wait(150);

    // 6. Explicit data-panorama="false" (#nopano) disables panorama mode in Lightbox
    pano.dataset.panorama = 'false';
    pano.click();
    await wait(150);
    await waitForImg(dlg);
    const noPanoBtnHidden = Boolean(dlg?.querySelector('.image-lightbox-pano-btn')?.hidden);
    const noPanoHintHidden = Boolean(dlg?.querySelector('.image-lightbox-pano-hint')?.hidden);
    dlg?.querySelector('.image-lightbox-actions button:last-child')?.click();
    await wait(150);
    pano.dataset.panorama = 'true';

    // 6b. Badge and viewer agree for panoramas the build measured: a marked
    // 1558x504 panorama (as badged) gets Fit Height + minimap on desktop, while
    // an unmarked 900x300 image (ratio >= e but under 1000px, so unbadged) does not.
    const addSynthetic = (w, h, marked) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const url = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = url;
      link.dataset.lightbox = 'true';
      if (marked) link.dataset.panorama = 'true';
      const img = document.createElement('img');
      img.src = url;
      img.width = w;
      img.height = h;
      link.append(img);
      pano.closest('figure')?.after(link);
      return link;
    };
    const medLink = addSynthetic(1558, 504, true);
    medLink.click();
    await wait(150);
    await waitForImg(dlg);
    const medBtnVisible = Boolean(panoBtn && !panoBtn.hidden);
    const medHintVisible = Boolean(panoHint && !panoHint.hidden);
    panoHint?.click();
    await wait(100);
    const medFitZoomed = Boolean(stage?.classList.contains('is-zoomed'));
    const medFitMapVisible = Boolean(minimap && !minimap.hidden);
    const medFitStripHidden = Boolean(strip?.hidden);
    dlg?.querySelector('.image-lightbox-actions button:last-child')?.click();
    await wait(150);
    medLink.remove();

    const smallLink = addSynthetic(900, 300, false);
    smallLink.click();
    await wait(150);
    await waitForImg(dlg);
    const smallBtnHidden = Boolean(panoBtn?.hidden && panoHint?.hidden);
    dlg?.querySelector('.image-lightbox-actions button:last-child')?.click();
    await wait(150);
    smallLink.remove();

    return {
      ok: true,
      gridDisplay,
      gridHasAr,
      gridRowsEqual,
      wairoUnmarked,
      wairoHasBadge,
      wairoBtnHidden,
      hasFigcaption,
      hasBadge,
      stripWideMarked,
      stripEqualHeight,
      initBtnVisible,
      initBtnLabelOk,
      initHintVisible,
      initMapHidden,
      initStripVisible,
      fitActive,
      fitBtnLabelOk,
      fitHintHidden,
      fitZoomed,
      fitMapVisible,
      fitStripHidden,
      isSlider,
      valBefore,
      valAfter,
      resetUnzoomed,
      resetInactive,
      resetFocusKept,
      resetMapHidden,
      resetHintVisible,
      resetStripVisible,
      noPanoBtnHidden,
      noPanoHintHidden,
      medBtnVisible,
      medHintVisible,
      medFitZoomed,
      medFitMapVisible,
      medFitStripHidden,
      smallBtnHidden,
      closed: !dlg?.open,
    };
  `);
  // 7. Mobile viewport (390x844 portrait + 844x390 landscape) filmstrip & panorama flow
  await driver.setViewport(390, 844);
  const mobilePanoRes = await driver.evalJSON(`
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const waitForImg = async (dlg) => {
      const img = dlg?.querySelector('.image-lightbox-img');
      for (let i = 0; i < 40 && !(img?.complete && img.naturalWidth > 0); i++) await wait(50);
      await wait(100);
    };
    const pano = document.querySelector('figure > a[data-lightbox][data-panorama="true"]');
    if (!pano) return { ok: false };
    pano.scrollIntoView({ block: 'center', behavior: 'instant' });
    pano.click();
    await wait(150);
    const dlg = document.querySelector('dialog.image-lightbox');
    await waitForImg(dlg);
    const hint = dlg?.querySelector('.image-lightbox-pano-hint');
    const panoBtn = dlg?.querySelector('.image-lightbox-pano-btn');
    const minimap = dlg?.querySelector('.image-lightbox-minimap');
    const stage = dlg?.querySelector('.image-lightbox-stage');
    const strip = dlg?.querySelector('.image-lightbox-strip');
    const thumbs = Array.from(strip?.querySelectorAll('.image-lightbox-thumb') || []);
    const portraitStripVisible = Boolean(strip && !strip.hidden && getComputedStyle(strip).display !== 'none');
    const thumbTouchTargetsOk = thumbs.length >= 5 && thumbs.every((b) => {
      const r = b.getBoundingClientRect();
      return r.width >= 43.5 && r.height >= 43.5;
    });
    const initHintVisible = Boolean(hint && !hint.hidden);
    hint?.click();
    await wait(100);
    const zoomed = Boolean(stage?.classList.contains('is-zoomed'));
    const mapVisible = Boolean(minimap && !minimap.hidden);
    const stripHiddenInPano = Boolean(strip?.hidden);
    const hintHidden = Boolean(hint?.hidden);
    panoBtn?.click();
    await wait(100);
    const resetOk = !stage?.classList.contains('is-zoomed') &&
      Boolean(hint && !hint.hidden) &&
      Boolean(strip && !strip.hidden && getComputedStyle(strip).display !== 'none');
    dlg?.querySelector('.image-lightbox-actions button:last-child')?.click();
    await wait(150);
    return {
      ok: true,
      portraitStripVisible,
      thumbTouchTargetsOk,
      initHintVisible,
      zoomed,
      mapVisible,
      stripHiddenInPano,
      hintHidden,
      resetOk,
      closed: !dlg?.open,
    };
  `);
  await driver.setViewport(844, 390);
  const landscapeStripHidden = await driver.evalJSON(`
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const a = document.querySelector('a[data-lightbox="true"]');
    if (!a) return false;
    a.scrollIntoView({ block: 'center', behavior: 'instant' });
    a.click();
    await wait(150);
    const dlg = document.querySelector('dialog.image-lightbox');
    const strip = dlg?.querySelector('.image-lightbox-strip');
    const hiddenByMedia = Boolean(strip && getComputedStyle(strip).display === 'none');
    dlg?.querySelector('.image-lightbox-actions button:last-child')?.click();
    await wait(150);
    return hiddenByMedia;
  `);
  await driver.setViewport(1440, 900);
  record(
    'feature:lightbox-panorama',
    panoRes.ok &&
      panoRes.gridDisplay === 'flex' &&
      panoRes.gridHasAr &&
      panoRes.gridRowsEqual &&
      panoRes.wairoUnmarked &&
      !panoRes.wairoHasBadge &&
      panoRes.wairoBtnHidden &&
      panoRes.hasFigcaption &&
      panoRes.hasBadge &&
      panoRes.stripWideMarked &&
      panoRes.stripEqualHeight &&
      panoRes.initBtnVisible &&
      panoRes.initBtnLabelOk &&
      panoRes.initHintVisible &&
      panoRes.initMapHidden &&
      panoRes.initStripVisible &&
      panoRes.fitActive &&
      panoRes.fitBtnLabelOk &&
      panoRes.fitHintHidden &&
      panoRes.fitZoomed &&
      panoRes.fitMapVisible &&
      panoRes.fitStripHidden &&
      panoRes.isSlider &&
      Number.isFinite(panoRes.valBefore) &&
      Number.isFinite(panoRes.valAfter) &&
      panoRes.valAfter > panoRes.valBefore &&
      panoRes.resetUnzoomed &&
      panoRes.resetInactive &&
      panoRes.resetFocusKept &&
      panoRes.resetMapHidden &&
      panoRes.resetHintVisible &&
      panoRes.resetStripVisible &&
      panoRes.noPanoBtnHidden &&
      panoRes.noPanoHintHidden &&
      panoRes.medBtnVisible &&
      panoRes.medHintVisible &&
      panoRes.medFitZoomed &&
      panoRes.medFitMapVisible &&
      panoRes.medFitStripHidden &&
      panoRes.smallBtnHidden &&
      panoRes.closed &&
      mobilePanoRes.ok &&
      mobilePanoRes.portraitStripVisible &&
      mobilePanoRes.thumbTouchTargetsOk &&
      mobilePanoRes.initHintVisible &&
      mobilePanoRes.zoomed &&
      mobilePanoRes.mapVisible &&
      mobilePanoRes.stripHiddenInPano &&
      mobilePanoRes.hintHidden &&
      mobilePanoRes.resetOk &&
      mobilePanoRes.closed &&
      landscapeStripHidden &&
      driver.errors.length === 0,
    JSON.stringify({ ...panoRes, mobile: mobilePanoRes, landscapeStripHidden, errs: driver.errors })
  );

  // 9. Vertical typesetting
  driver.clearErrors();
  await driver.navigate(`${origin}/posts/vertical-typesetting/`);
  await sleep(400);
  const vertRes = await driver.evalJSON(`
    await document.fonts.ready;
    const sheets = Array.from(document.querySelectorAll('.vertical-stage > .vertical'));
    const failures = [];
    for (let i = 0; i < sheets.length; i++) {
      const s = sheets[i];
      if (s.scrollWidth > s.clientWidth + 1) failures.push(\`sheet \${i + 1} overflow\`);
      const sr = s.getBoundingClientRect();
      for (const el of s.querySelectorAll('.pangpi-text')) {
        const nr = el.getBoundingClientRect();
        if (nr.right > sr.right + 2 || nr.left < sr.left - 2) failures.push(\`sheet \${i + 1} note out of bounds\`);
      }
    }
    return { count: sheets.length, failures };
  `);
  record('feature:vertical-typesetting', vertRes.count > 0 && vertRes.failures.length === 0 && driver.errors.length === 0, JSON.stringify({ ...vertRes, errs: driver.errors }));
  if (outDir && driver.name !== 'safari') await driver.printToPDF(join(outDir, 'vertical-print.pdf'));

  // 10. Print footnotes lifecycle & Chrome print-media styles from dark mode
  await setStoredMode(driver, origin, 'dark');
  driver.clearErrors();
  await driver.navigate(`${origin}/posts/typography-specimen/`);
  await sleep(300);
  const printRes = await driver.evalJSON(`
    window.dispatchEvent(new Event('beforeprint'));
    const refs = document.querySelectorAll('.print-note-ref').length;
    const list = document.querySelectorAll('#print-references li').length;
    window.dispatchEvent(new Event('afterprint'));
    return { refs, list, restored: document.querySelectorAll('.print-note-ref').length === 0 };
  `);
  record('feature:print-footnotes-lifecycle', printRes.refs > 0 && printRes.list > 0 && printRes.restored && driver.errors.length === 0, JSON.stringify({ ...printRes, errs: driver.errors }));

  if (driver.name === 'chrome') {
    await driver.setMedia({ media: 'print', colorScheme: 'dark' });
    await sleep(250);
    const ps = await driver.evalJSON(`
      const lum = (s) => {
        const m = (s || '').match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/);
        return m ? Math.round(0.2126 * m[1] + 0.7152 * m[2] + 0.0722 * m[3]) : null;
      };
      const disp = (sel) => { const el = document.querySelector(sel); return el ? getComputedStyle(el).display : 'missing'; };
      const contain = (sel) => { const el = document.querySelector(sel); return el ? getComputedStyle(el).contain : 'missing'; };
      const cs = getComputedStyle(document.body);
      return {
        bodyBgLum: lum(cs.backgroundColor),
        bodyFgLum: lum(cs.color),
        nav: disp('.site-nav'),
        toc: disp('.toc-wrapper'),
        share: disp('.post-share'),
        copyBtn: disp('.code-copy-btn'),
        alertContain: contain('.alert'),
      };
    `);
    const ok = ps.bodyBgLum > 220 && ps.bodyFgLum < 80
      && ps.nav === 'none'
      && (ps.toc === 'none' || ps.toc === 'missing')
      && (ps.share === 'none' || ps.share === 'missing')
      && (ps.copyBtn === 'none' || ps.copyBtn === 'missing')
      && (ps.alertContain === 'none' || ps.alertContain === 'missing');
    record('feature:print-media-styles-from-dark', ok, JSON.stringify(ps));
    await snap('typography-print-media-chrome.png');
    await driver.setMedia({ media: '', colorScheme: 'dark' });
  }
  if (outDir && driver.name !== 'safari') await driver.printToPDF(join(outDir, 'typography-print-from-dark.pdf'));

  // 11. Full-page specimen audit (every section, wide dark/light & narrow light)
  await driver.setViewport(1440, 900);
  await setStoredMode(driver, origin, 'dark');
  driver.clearErrors();
  await driver.navigate(`${origin}/posts/specimen/`);
  await sleep(1000);
  const specWide = await driver.evalJSON(`
    await document.fonts.ready;
    const issues = [];
    // Wait for Mermaid SVG
    const mDeadline = Date.now() + 5000;
    while (Date.now() < mDeadline && document.querySelectorAll('pre.mermaid svg').length === 0 && document.querySelectorAll('pre.mermaid').length > 0) {
      await new Promise((r) => setTimeout(r, 150));
    }
    // Force all lazy images to load before inspecting
    for (const img of document.querySelectorAll('img[loading="lazy"]')) {
      img.loading = 'eager';
    }
    await Promise.all(Array.from(document.querySelectorAll('img')).map((img) => img.complete ? null : new Promise((r) => {
      img.addEventListener('load', r, { once: true });
      img.addEventListener('error', r, { once: true });
      setTimeout(r, 3000);
    })));
    // #inline
    for (const sel of ['kbd', 'abbr', 'cite', 'dfn', 'em.em-dot', '.color-swatch-chip', '.footnotes li']) {
      if (!document.querySelector(sel)) issues.push(\`inline missing \${sel}\`);
    }
    // Horizontal ruby annotations must render non-zero <rt> height; vertical
    // Bopomofo <rt> intentionally collapses to block-size: 0 to float off-axis.
    const rts = Array.from(document.querySelectorAll('ruby > rt')).filter((rt) => !rt.closest('.vertical'));
    if (!rts.length || rts.some((rt) => rt.getBoundingClientRect().height <= 0)) {
      issues.push(\`inline ruby rt invalid (count=\${rts.length})\`);
    }
    // #lists
    const topUl = document.querySelector('.post-body > ul');
    if (!topUl || getComputedStyle(topUl).paddingLeft !== '0px') {
      issues.push(\`lists desktop ul paddingLeft=\${topUl ? getComputedStyle(topUl).paddingLeft : 'missing'}\`);
    }
    if (document.querySelector('ul.cols input[type="checkbox"]')) {
      issues.push('lists task list merged into ul.cols');
    }
    for (const cls of ['dl.dialogue', 'dl.bilingual']) {
      const dl = document.querySelector(cls);
      const dt = dl?.querySelector('dt');
      const dd = dl?.querySelector('dd');
      if (!dt || !dd || dd.getBoundingClientRect().left <= dt.getBoundingClientRect().left + 10) {
        issues.push(\`lists \${cls} not 2-col on wide\`);
      }
    }
    const mz = document.querySelector('.mizige-char');
    if (!mz || mz.getBoundingClientRect().width <= 0 || mz.getBoundingClientRect().height <= 0) {
      issues.push('lists missing visible .mizige-char');
    }
    // #callouts (7 alert types + overflow .tab-more popover)
    for (const t of ['note', 'tip', 'important', 'warning', 'caution', 'historical', 'disclaimer']) {
      if (!document.querySelector(\`.alert-\${t}\`)) issues.push(\`callouts missing .alert-\${t}\`);
    }
    const tabGroups = Array.from(document.querySelectorAll('.tabs'));
    const overflowGroup = tabGroups.find((g) => g.querySelectorAll('.tab-btn').length >= 10);
    const moreBtn = overflowGroup?.querySelector('.tab-more');
    if (!moreBtn || moreBtn.hidden || getComputedStyle(moreBtn).display === 'none') {
      issues.push('callouts 12-tab overflow .tab-more not visible');
    } else {
      moreBtn.click();
      const menu = overflowGroup.querySelector('.tab-menu');
      if (!menu?.matches(':popover-open')) issues.push('callouts .tab-more did not open .tab-menu popover');
      else menu.hidePopover();
    }
    // #tables
    const tableWraps = Array.from(document.querySelectorAll('.table-wrap'));
    if (!tableWraps.length) issues.push('tables missing .table-wrap');
    for (const w of tableWraps) {
      if (w.getAttribute('role') !== 'region' || !w.getAttribute('aria-label') || w.getAttribute('tabindex') !== '0') {
        issues.push('tables .table-wrap missing region/aria-label/tabindex');
      }
    }
    if (!document.querySelector('table.fixed > caption')) {
      issues.push('tables missing table.fixed > caption');
    }
    // #code (BOTH overflowing and non-overflowing <pre> branches!)
    let overflowChecked = 0;
    let nonOverflowChecked = 0;
    for (const b of document.querySelectorAll('.highlight')) {
      if (b.closest('[hidden]')) continue;
      const pre = b.querySelector('.lntable .lntd:last-child pre') || b.querySelector('pre');
      if (!pre) continue;
      const overflows = pre.scrollWidth > pre.clientWidth;
      const hasTi = pre.hasAttribute('tabindex');
      const role = pre.getAttribute('role');
      const label = pre.getAttribute('aria-label');
      if (overflows) {
        overflowChecked++;
        if (!hasTi || role !== 'region' || !label) issues.push(\`code overflowing pre missing attrs (ti=\${hasTi}, role=\${role}, label=\${label})\`);
      } else {
        nonOverflowChecked++;
        if (hasTi || role === 'region' || label) issues.push(\`code non-overflowing pre has orphan attrs (ti=\${hasTi}, role=\${role}, label=\${label})\`);
      }
    }
    if (overflowChecked === 0) issues.push('code: zero overflowing <pre> blocks found to test region branch');
    if (nonOverflowChecked === 0) issues.push('code: zero non-overflowing <pre> blocks found');
    // Verify 2-column numbered blocks when present (e.g., codeWrap = false).
    const lntable = Array.from(document.querySelectorAll('.highlight:not(.wrap) .lntable')).find((t) => {
      if (t.closest('[hidden]') || t.getBoundingClientRect().height <= 0) return false;
      const firstTd = t.querySelector('.lntd:first-child');
      return firstTd && getComputedStyle(firstTd).display !== 'none';
    });
    if (lntable) {
      const nums = lntable.querySelectorAll('.lntd:first-child .lnt');
      const lines = lntable.querySelectorAll('.lntd:last-child > pre > code > .line');
      if (nums.length && nums.length === lines.length) {
        const dFirst = Math.abs(nums[0].getBoundingClientRect().top - lines[0].getBoundingClientRect().top);
        const dLast = Math.abs(nums[nums.length - 1].getBoundingClientRect().top - lines[lines.length - 1].getBoundingClientRect().top);
        if (dFirst > 4 || dLast > 4) issues.push(\`code lntable drift first=\${dFirst.toFixed(1)} last=\${dLast.toFixed(1)}\`);
      }
    }
    // #math & #diagram
    const kd = document.querySelector('.katex-display');
    if (!kd || kd.getBoundingClientRect().height <= 0) issues.push('math missing rendered .katex-display');
    const mSvg = document.querySelector('pre.mermaid svg');
    if (!mSvg || mSvg.getBoundingClientRect().width <= 0) issues.push('diagram missing rendered mermaid svg');
    // #image (broken check, dark svg-adapt vs #raw, 2-col gallery, 3-col .cols)
    const brokenImgs = Array.from(document.querySelectorAll('img')).filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.getAttribute('src'));
    if (brokenImgs.length) issues.push(\`image broken: \${brokenImgs.join(', ')}\`);
    const adaptSvg = document.querySelector('img.svg-adapt');
    const rawSvg = Array.from(document.querySelectorAll('img[src$=".svg"]')).find((i) => !i.classList.contains('svg-adapt') && i.getAttribute('src')?.includes('xiantu'));
    if (!adaptSvg || getComputedStyle(adaptSvg).filter === 'none') issues.push('image dark .svg-adapt missing invert filter');
    if (rawSvg && getComputedStyle(rawSvg).filter !== 'none') issues.push('image dark #raw svg unexpectedly filtered');
    const galleryP = Array.from(document.querySelectorAll('.post-body > p')).find((p) => !p.classList.contains('cols') && p.querySelectorAll('img').length >= 4);
    if (galleryP) {
      const gi = Array.from(galleryP.querySelectorAll('img'));
      if (Math.abs(gi[0].getBoundingClientRect().top - gi[1].getBoundingClientRect().top) > 6) {
        issues.push('image 2-col gallery not side-by-side on wide');
      }
    } else issues.push('image 2-col gallery paragraph not found');
    const colsP = document.querySelector('.post-body > p.cols');
    if (colsP) {
      const ci = Array.from(colsP.querySelectorAll('img'));
      if (ci.length < 3 || Math.abs(ci[0].getBoundingClientRect().top - ci[2].getBoundingClientRect().top) > 6) {
        issues.push('image p.cols 3-col not side-by-side on wide');
      }
    } else issues.push('image p.cols paragraph not found');
    // #embed & #vertical
    if (!document.querySelector('.x-card')) issues.push('embed missing .x-card');
    const vBlocks = Array.from(document.querySelectorAll('.vertical'));
    if (!vBlocks.length) issues.push('vertical missing .vertical blocks');
    for (let i = 0; i < vBlocks.length; i++) {
      if (vBlocks[i].scrollWidth > vBlocks[i].clientWidth + 1) issues.push(\`vertical block \${i + 1} overflow\`);
    }
    return { overflowChecked, nonOverflowChecked, issues };
  `);

  if (outDir) {
    if (driver.name === 'safari') {
      for (const sec of ['lists', 'callouts', 'tables', 'code', 'image', 'vertical']) {
        await driver.evalJSON(`document.getElementById(${JSON.stringify(sec)})?.scrollIntoView({ block: 'start', behavior: 'instant' }); return true;`);
        await sleep(200);
        await snap(`specimen-sec-${sec}-dark.png`);
      }
    } else {
      await driver.evalJSON('window.scrollTo(0, 0); return true;');
      await sleep(200);
      await snap('specimen-full-wide-dark.png', { fullPage: true });
    }
  }

  // Light full-page capture (Chrome & Firefox)
  if (outDir && driver.name !== 'safari') {
    await setStoredMode(driver, origin, 'light');
    await driver.navigate(`${origin}/posts/specimen/`);
    await sleep(900);
    await driver.evalJSON(`for (const img of document.querySelectorAll('img[loading="lazy"]')) img.loading = 'eager'; await new Promise((r) => setTimeout(r, 300)); return true;`);
    await snap('specimen-full-wide-light.png', { fullPage: true });
  }

  // Narrow (390x844) responsive layout checks on /posts/specimen/
  driver.clearErrors();
  await driver.setViewport(390, 844);
  await setStoredMode(driver, origin, 'light');
  await driver.navigate(`${origin}/posts/specimen/`);
  await sleep(500);
  const specNarrow = await driver.evalJSON(`
    const issues = [];
    if (document.documentElement.scrollWidth - window.innerWidth > 1) {
      issues.push(\`narrow page overflow \${document.documentElement.scrollWidth}>\${window.innerWidth}\`);
    }
    const topUl = document.querySelector('.post-body > ul');
    if (!topUl || parseFloat(getComputedStyle(topUl).paddingLeft) <= 0) {
      issues.push(\`narrow ul paddingLeft=\${topUl ? getComputedStyle(topUl).paddingLeft : 'missing'}\`);
    }
    const bi = document.querySelector('dl.bilingual');
    const biDt = bi?.querySelector('dt');
    const biDd = bi?.querySelector('dd');
    if (!biDt || !biDd || biDd.getBoundingClientRect().top < biDt.getBoundingClientRect().bottom - 2) {
      issues.push('narrow dl.bilingual did not stack');
    }
    const galleryP = Array.from(document.querySelectorAll('.post-body > p')).find((p) => !p.classList.contains('cols') && p.querySelectorAll('img').length >= 4);
    if (galleryP) {
      const gi = Array.from(galleryP.querySelectorAll('img'));
      if (gi[1].getBoundingClientRect().top < gi[0].getBoundingClientRect().bottom - 2) {
        issues.push('narrow 2-col gallery did not stack');
      }
    }
    return { issues };
  `);
  const allSpecIssues = [...specWide.issues, ...specNarrow.issues];
  record(
    'feature:specimen-full-audit',
    allSpecIssues.length === 0 && driver.errors.length === 0,
    JSON.stringify({ overflowChecked: specWide.overflowChecked, nonOverflowChecked: specWide.nonOverflowChecked, issues: allSpecIssues, errs: driver.errors })
  );

  // 12. Task list localStorage persistence, opt-out, revert session, reset/undo & stale date
  await driver.setViewport(1440, 900);
  driver.clearErrors();
  await driver.navigate(`${origin}/posts/lists/`);
  await sleep(300);
  await driver.evalJSON(`
    for (const k of Object.keys(localStorage)) {
      if (k.startsWith('chaos:task:')) localStorage.removeItem(k);
    }
    return true;
  `);
  await driver.navigate(`${origin}/posts/lists/`);
  await sleep(400);
  const taskStep1 = await driver.evalJSON(`
    const issues = [];
    const taskKey = 'chaos:task:/posts/lists/';
    const article = document.querySelector('article.post');
    const inlineBar = document.querySelector('.task-bar');
    const tocCard = document.querySelector('.toc-task-card');
    if (!article || article.dataset.taskKey !== '/posts/lists/') issues.push('missing data-task-key');
    if (Object.keys(localStorage).some((k) => k.startsWith('chaos:task:'))) issues.push('unexpected task key on initial load');
    if (!inlineBar || !inlineBar.hidden || getComputedStyle(inlineBar).display !== 'none') issues.push('inline .task-bar should be hidden initially');
    if (tocCard && (!tocCard.hidden || getComputedStyle(tocCard).display !== 'none')) issues.push('.toc-task-card should be hidden initially');

    // Step 2: .task-nopersist stays in-session and writes nothing
    const staticCb = document.querySelector('ul.task-nopersist input[type="checkbox"]');
    if (!staticCb) issues.push('missing .task-nopersist checkbox');
    else {
      const before = staticCb.checked;
      staticCb.click();
      if (staticCb.checked === before) issues.push('.task-nopersist checkbox did not toggle');
      if (localStorage.getItem(taskKey) !== null) issues.push('.task-nopersist wrote localStorage');
      if (!inlineBar.hidden) issues.push('.task-nopersist revealed .task-bar');
      if (staticCb.closest('li')?.hasAttribute('data-task-modified')) issues.push('.task-nopersist got data-task-modified');
      staticCb.click();
    }

    // Step 3: toggle a persistable checkbox
    const persistCbs = Array.from(document.querySelectorAll('article.post li > input[type="checkbox"], article.post li > p:first-child > input[type="checkbox"]'))
      .filter((cb) => !cb.closest('.task-nopersist'));
    if (persistCbs.length < 2) issues.push('fewer than 2 persistable checkboxes');
    const cb0 = persistCbs[0];
    const orig0 = cb0.checked;
    const orig1 = persistCbs[1].checked;
    cb0.click();
    const raw = localStorage.getItem(taskKey);
    if (!raw) issues.push('persistable click did not write localStorage');
    else {
      const parsed = JSON.parse(raw);
      if (parsed.v !== 1 || typeof parsed.u !== 'number' || Object.keys(parsed.d).length !== 1) {
        issues.push('unexpected stored delta: ' + raw);
      }
    }
    if (inlineBar.hidden || getComputedStyle(inlineBar).display === 'none') issues.push('.task-bar stayed hidden after click');
    if (tocCard && (tocCard.hidden || getComputedStyle(tocCard).display === 'none')) issues.push('.toc-task-card stayed hidden after click');
    const li0 = cb0.closest('li');
    if (!li0?.hasAttribute('data-task-modified')) issues.push('li0 missing data-task-modified');
    if (!li0?.hasAttribute('data-task-session-modified')) issues.push('li0 missing data-task-session-modified');
    const btns = Array.from(inlineBar.querySelectorAll('.task-action-btn'));
    const revertBtn = btns[0];
    const resetBtn = btns[1];
    if (resetBtn.hidden) issues.push('resetBtn hidden after modification');
    if (!revertBtn.hidden) issues.push('revertBtn should be hidden when page had no prior saved state');
    const badgeText = inlineBar.querySelector('.task-bar-count')?.textContent || '';
    if (!/^\\d+\\/\\d+$/.test(badgeText)) issues.push('invalid count badge: ' + badgeText);
    return { issues, orig0, orig1, hasTocCard: Boolean(tocCard), storedKey: raw ? Object.keys(JSON.parse(raw).d)[0] : '' };
  `);

  // Step 4: reload and verify persistence
  await driver.navigate(`${origin}/posts/lists/`);
  await sleep(400);
  const taskStep2 = await driver.evalJSON(`
    const issues = [];
    const taskKey = 'chaos:task:/posts/lists/';
    const article = document.querySelector('article.post');
    const inlineBar = document.querySelector('.task-bar');
    const persistCbs = Array.from(document.querySelectorAll('article.post li > input[type="checkbox"], article.post li > p:first-child > input[type="checkbox"]'))
      .filter((cb) => !cb.closest('.task-nopersist'));
    const cb0 = persistCbs[0];
    const cb1 = persistCbs[1];
    if (cb0.checked === ${JSON.stringify(taskStep1.orig0)}) issues.push('cb0 did not persist across reload');
    if (!inlineBar || inlineBar.hidden) issues.push('.task-bar not visible after reload with saved state');
    const [revertBtn, resetBtn, undoBtn] = Array.from(inlineBar.querySelectorAll('.task-action-btn'));
    if (!revertBtn.hidden) issues.push('revertBtn should be hidden immediately after reload');

    // Step 5: modify second item, preview session & modified, revert session
    cb1.click();
    if (revertBtn.hidden) issues.push('revertBtn did not appear after session edit on saved page');
    revertBtn.dispatchEvent(new Event('pointerenter'));
    if (article.dataset.taskPreview !== 'session') issues.push('hover revertBtn did not set preview=session');
    revertBtn.dispatchEvent(new Event('pointerleave'));
    if (article.dataset.taskPreview) issues.push('pointerleave revertBtn did not clear preview');
    resetBtn.focus();
    if (!document.hasFocus()) resetBtn.dispatchEvent(new FocusEvent('focus'));
    if (article.dataset.taskPreview !== 'modified') issues.push('focus resetBtn did not set preview=modified');
    resetBtn.blur();
    if (!document.hasFocus()) resetBtn.dispatchEvent(new FocusEvent('blur'));
    if (article.dataset.taskPreview) issues.push('blur resetBtn did not clear preview');
    revertBtn.click();
    if (cb1.checked !== ${JSON.stringify(taskStep1.orig1)}) issues.push('revertBtn did not revert cb1');
    if (cb0.checked === ${JSON.stringify(taskStep1.orig0)}) issues.push('revertBtn wrongly reverted pre-reload cb0');
    if (!revertBtn.hidden) issues.push('revertBtn should hide after reverting session');

    // Step 6: Reset -> Undo
    resetBtn.click();
    if (cb0.checked !== ${JSON.stringify(taskStep1.orig0)}) issues.push('resetBtn did not restore cb0 default');
    if (localStorage.getItem(taskKey) !== null) issues.push('resetBtn did not remove localStorage key');
    if (undoBtn.hidden) issues.push('undoBtn did not appear after reset');
    if (document.activeElement !== undoBtn) issues.push('undoBtn did not receive focus after reset');
    if (inlineBar.hidden) issues.push('.task-bar hid prematurely during undo');
    undoBtn.click();
    if (cb0.checked === ${JSON.stringify(taskStep1.orig0)}) issues.push('undoBtn did not restore cb0');
    if (localStorage.getItem(taskKey) === null) issues.push('undoBtn did not re-write localStorage key');

    // Step 7: toggle back to default removes storage & hides bars
    cb0.click();
    if (localStorage.getItem(taskKey) !== null) issues.push('returning to default did not remove localStorage key');
    if (!inlineBar.hidden) issues.push('.task-bar did not hide when all items returned to default');
    const tocCard = document.querySelector('.toc-task-card');
    if (tocCard && !tocCard.hidden) issues.push('.toc-task-card did not hide when all items returned to default');

    // Step 7b: synthetic cross-tab storage sync updates UI and refreshes session baseline
    const extVal = ${JSON.stringify(taskStep1.orig0)} ? 0 : 1;
    const extPayload = JSON.stringify({ v: 1, u: Date.now(), d: { [${JSON.stringify(taskStep1.storedKey)}]: extVal } });
    window.dispatchEvent(new StorageEvent('storage', { key: taskKey, newValue: extPayload, storageArea: localStorage }));
    if (cb0.checked === ${JSON.stringify(taskStep1.orig0)}) issues.push('storage event did not update cb0');
    if (inlineBar.hidden || resetBtn.hidden) issues.push('storage event did not reveal .task-bar/resetBtn');
    if (!revertBtn.hidden) issues.push('storage event should refresh initialChecked and keep revertBtn hidden');
    window.dispatchEvent(new StorageEvent('storage', { key: taskKey, newValue: null, storageArea: localStorage }));
    if (cb0.checked !== ${JSON.stringify(taskStep1.orig0)}) issues.push('clear storage event did not reset cb0');
    if (!inlineBar.hidden) issues.push('clear storage event did not hide .task-bar');

    // Prepare Step 8: inject >30-day-old timestamp
    const staleTs = Date.now() - 45 * 24 * 60 * 60 * 1000;
    const d = new Date(staleTs);
    const expectedDate = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const itemVal = ${JSON.stringify(taskStep1.orig0)} ? 0 : 1;
    localStorage.setItem(taskKey, JSON.stringify({ v: 1, u: staleTs, d: { [${JSON.stringify(taskStep1.storedKey)}]: itemVal } }));
    return { issues, expectedDate };
  `);

  // Step 8: stale date notice & cleanup
  await driver.navigate(`${origin}/posts/lists/`);
  await sleep(400);
  const taskStep3 = await driver.evalJSON(`
    const issues = [];
    const saved = document.querySelector('.task-bar .task-bar-saved');
    if (!saved || saved.hidden) issues.push('stale .task-bar-saved did not appear');
    else if (!saved.textContent.includes(${JSON.stringify(taskStep2.expectedDate)})) {
      issues.push('stale date mismatch: ' + saved.textContent + ' vs ' + ${JSON.stringify(taskStep2.expectedDate)});
    }
    for (const k of Object.keys(localStorage)) {
      if (k.startsWith('chaos:task:')) localStorage.removeItem(k);
    }
    return { issues };
  `);
  const allTaskIssues = [...taskStep1.issues, ...taskStep2.issues, ...taskStep3.issues];
  record(
    'feature:task-list-persist',
    allTaskIssues.length === 0 && driver.errors.length === 0,
    JSON.stringify({ hasTocCard: taskStep1.hasTocCard, issues: allTaskIssues, errs: driver.errors })
  );

  // Selection share popover: icon toolbar on desktop, docked bottom-centre on touch.
  driver.clearErrors();
  await driver.setViewport(1280, 800);
  await driver.navigate(`${origin}/posts/typography-specimen/`);
  await sleep(350);
  const selDesktop = await driver.evalJSON(`
    const issues = [];
    const p = document.querySelector('article.post .post-body p');
    if (!p) return { issues: ['missing post paragraph'] };
    const r = document.createRange();
    r.selectNodeContents(p);
    const sel = document.getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
    document.dispatchEvent(new Event('selectionchange'));
    await new Promise((res) => setTimeout(res, 450));
    const pop = document.querySelector('.selection-share');
    if (!pop) return { issues: ['missing .selection-share'] };
    if (pop.hidden) issues.push('desktop .selection-share stayed hidden');
    const visItems = [...pop.querySelectorAll('li:not([hidden])')];
    if (visItems.length <= 1) issues.push('desktop expected >1 visible items, got ' + visItems.length);
    const rect = pop.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) issues.push('desktop popover has zero size');
    if (rect.top < 0 || rect.bottom > window.innerHeight || rect.left < 0 || rect.right > window.innerWidth) {
      issues.push('desktop popover outside viewport: ' + JSON.stringify({ t: rect.top, b: rect.bottom, l: rect.left, r: rect.right, vh: window.innerHeight, vw: window.innerWidth }));
    }
    sel.removeAllRanges();
    document.dispatchEvent(new Event('selectionchange'));
    await new Promise((res) => setTimeout(res, 450));
    if (!pop.hidden) issues.push('desktop .selection-share did not hide on collapse');
    return { issues, visCount: visItems.length };
  `);

  if (driver.setTouch) await driver.setTouch(true);
  await driver.setViewport(390, 844);
  await driver.navigate(`${origin}/posts/typography-specimen/`);
  await sleep(350);
  const selMobile = await driver.evalJSON(`
    const issues = [];
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const p = document.querySelector('article.post .post-body p');
    if (!p) return { coarse, issues: ['missing post paragraph'] };
    const r = document.createRange();
    r.selectNodeContents(p);
    const sel = document.getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
    document.dispatchEvent(new Event('selectionchange'));
    await new Promise((res) => setTimeout(res, 450));
    const pop = document.querySelector('.selection-share');
    if (!pop) return { coarse, issues: ['missing .selection-share'] };
    if (pop.hidden) issues.push('mobile .selection-share stayed hidden');
    const rect = pop.getBoundingClientRect();
    if (coarse) {
      if (rect.top < 0 || rect.bottom > window.innerHeight || rect.bottom < window.innerHeight - 64) {
        issues.push('mobile coarse popover not docked at viewport bottom: ' + JSON.stringify({ t: rect.top, b: rect.bottom, vh: window.innerHeight }));
      }
      if (Math.abs((rect.left + rect.right) / 2 - window.innerWidth / 2) > 2) {
        issues.push('mobile coarse popover not horizontally centered: ' + JSON.stringify({ l: rect.left, r: rect.right, vw: window.innerWidth }));
      }
    }
    sel.removeAllRanges();
    document.dispatchEvent(new Event('selectionchange'));
    await new Promise((res) => setTimeout(res, 450));
    if (!pop.hidden) issues.push('mobile .selection-share did not hide on collapse');
    return {
      coarse,
      issues,
      popRect: { t: Math.round(rect.top), b: Math.round(rect.bottom), l: Math.round(rect.left), r: Math.round(rect.right) },
    };
  `);
  if (driver.setTouch) await driver.setTouch(false);
  await driver.setViewport(1280, 800);
  const allSelIssues = [...selDesktop.issues, ...selMobile.issues];
  if (driver.setTouch && !selMobile.coarse) allSelIssues.push('touch emulation did not yield (pointer: coarse)');
  record(
    'feature:selection-share',
    allSelIssues.length === 0 && driver.errors.length === 0,
    JSON.stringify({ desktopVis: selDesktop.visCount, mobileCoarse: selMobile.coarse, popRect: selMobile.popRect, issues: allSelIssues, errs: driver.errors })
  );

  return { browser: driver.name, checks, failures };
}

async function main() {
  const opts = parseArgs(process.argv);
  const chromeBin = findChrome(opts.chrome);
  const firefoxBin = findFirefox(opts.firefox);
  const hasSafari = existsSync(SAFARIDRIVER_STP);

  const available = {
    chrome: chromeBin,
    firefox: firefoxBin,
    safari: hasSafari ? SAFARIDRIVER_STP : null,
  };
  const targets = opts.browsers || Object.keys(available).filter((k) => Boolean(available[k]));
  if (!targets.length) throw new Error('No supported browser found (chrome, firefox, safari TP)');

  let tempSite = null;
  let publicDir = opts.publicDir;
  let serverPort = 0;

  try {
    if (!publicDir) {
      serverPort = await getFreePort();
      const baseURL = `http://127.0.0.1:${serverPort}/`;
      tempSite = await mkdtemp(join(tmpdir(), 'chaos-example-'));
      publicDir = tempSite;
      console.log(`Building exampleSite into ${publicDir} (${baseURL})...`);
      await runProcess('hugo', ['--source', EXAMPLE_SITE_DIR, '--destination', publicDir, '--baseURL', baseURL, '--gc', '--minify']);
      await mkdir(join(publicDir, '_data', 'v1'), { recursive: true });
      await runProcess('python3', [
        BUILD_INDEX_SCRIPT,
        '--content', join(EXAMPLE_SITE_DIR, 'content'),
        '--output', join(publicDir, '_data', 'v1', 'search-index.json'),
        '--base-url', baseURL,
        '--hugo', 'hugo',
        '--no-progress',
      ], { cwd: EXAMPLE_SITE_DIR });
    }

    const srv = await startStaticServer(publicDir, serverPort);
    console.log(`Serving exampleSite at ${srv.origin}`);
    const summary = [];

    try {
      for (const name of targets) {
        if (!available[name]) throw new Error(`Requested browser "${name}" is not installed/found`);
        console.log(`\n=== ${name} ===`);
        let driver;
        try {
          if (name === 'chrome') driver = await createChromeDriver(available.chrome);
          else if (name === 'firefox') driver = await createFirefoxDriver(available.firefox);
          else if (name === 'safari') driver = await createSafariDriver(available.safari);
          else throw new Error(`Unknown browser: ${name}`);
          summary.push(await runBrowserSuite(driver, srv.origin, opts.screenshots));
        } finally {
          if (driver) await driver.close();
        }
      }
    } finally {
      srv.server.close();
    }

    console.log('\n=== SUMMARY ===');
    let totalFails = 0;
    for (const s of summary) {
      const passed = s.checks.filter((c) => c.ok).length;
      console.log(`${s.browser}: ${passed}/${s.checks.length} passed, ${s.failures.length} failed`);
      totalFails += s.failures.length;
    }
    process.exitCode = totalFails > 0 ? 1 : 0;
  } finally {
    if (tempSite) await rm(tempSite, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
