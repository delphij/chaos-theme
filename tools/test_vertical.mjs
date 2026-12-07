#!/usr/bin/env node
// Regression tests for Chaos `.vertical` CJK typesetting across desktop,
// narrow mobile, horizontal toggle, and print media using headless Chrome
// over the Chrome DevTools Protocol (no npm dependencies).
//
// Usage:
//   node themes/chaos/tools/test_vertical.mjs \
//     --public public --path /vol/0/tengwang-ge-xu/ [--chrome "/path/to/chrome"]

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtempSync, rmSync } from 'node:fs';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
};

function parseArgs(argv) {
  const opts = { publicDir: 'public', path: '/vol/0/tengwang-ge-xu/', chrome: '' };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--public' && argv[i + 1]) opts.publicDir = argv[++i];
    else if (argv[i] === '--path' && argv[i + 1]) opts.path = argv[++i];
    else if (argv[i] === '--chrome' && argv[i + 1]) opts.chrome = argv[++i];
  }
  return opts;
}

function findChrome(explicit) {
  const candidates = [
    explicit,
    process.env.CHROME_BIN,
    process.env.GOOGLE_CHROME_BIN,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    'google-chrome',
    'chromium',
  ].filter(Boolean);
  for (const c of candidates) {
    if (c.startsWith('/') && existsSync(c)) return c;
  }
  return candidates[candidates.length - 1];
}

function startStaticServer(rootDir) {
  const root = resolve(rootDir);
  return new Promise((res) => {
    const server = createServer((req, resp) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let filePath = join(root, urlPath);
      if (existsSync(filePath) && statSync(filePath).isDirectory()) {
        filePath = join(filePath, 'index.html');
      }
      if (!existsSync(filePath)) {
        resp.writeHead(404);
        resp.end('Not found');
        return;
      }
      resp.writeHead(200, { 'Content-Type': MIME[extname(filePath)] || 'application/octet-stream' });
      createReadStream(filePath).pipe(resp);
    });
    server.listen(0, '127.0.0.1', () => {
      res({ server, port: server.address().port });
    });
  });
}

async function connectCDP(port) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/list`);
      const targets = await r.json();
      const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) {
        const ws = new WebSocket(page.webSocketDebuggerUrl);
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
            msg.error ? err(new Error(msg.error.message)) : ok(msg.result);
          }
        });
        const send = (method, params = {}) =>
          new Promise((ok, err) => {
            const id = ++seq;
            pending.set(id, { ok, err });
            ws.send(JSON.stringify({ id, method, params }));
          });
        return { ws, send };
      }
    } catch {
      // retry until Chrome debugger is listening
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Timed out waiting for Chrome DevTools Protocol');
}

const AUDIT_FN = `(() => {
  const sheets = Array.from(document.querySelectorAll('.vertical-stage > .vertical'));
  const failures = [];
  if (!sheets.length) return { count: 0, failures: ['No .vertical sheets found'] };

  const firstLH = parseFloat(getComputedStyle(sheets[0]).lineHeight);
  for (let i = 0; i < sheets.length; i++) {
    const s = sheets[i];
    const cs = getComputedStyle(s);
    const lh = parseFloat(cs.lineHeight);
    if (Math.abs(lh - firstLH) > 1.5) {
      failures.push(\`Sheet \${i + 1}: lineHeight mismatch (\${lh.toFixed(1)}px vs \${firstLH.toFixed(1)}px)\`);
    }
    if (s.scrollWidth > s.clientWidth + 1) {
      failures.push(\`Sheet \${i + 1}: horizontal overflow (scrollWidth \${s.scrollWidth} > clientWidth \${s.clientWidth})\`);
    }
    const rect = s.getBoundingClientRect();
    const notes = Array.from(s.querySelectorAll('.pangpi-text')).map((el) => ({
      text: (el.textContent || '').slice(0, 10),
      r: el.getBoundingClientRect(),
    }));
    for (let a = 0; a < notes.length; a++) {
      const nr = notes[a].r;
      if (nr.right > rect.right + 1 || nr.left < rect.left - 1) {
        failures.push(\`Sheet \${i + 1}: note "\${notes[a].text}" protrudes outside sheet X bounds\`);
      }
      for (let b = a + 1; b < notes.length; b++) {
        const mr = notes[b].r;
        const xOver = Math.min(nr.right, mr.right) - Math.max(nr.left, mr.left);
        const yOver = Math.min(nr.bottom, mr.bottom) - Math.max(nr.top, mr.top);
        if (xOver > 1 && yOver > 1) {
          failures.push(\`Sheet \${i + 1}: notes "\${notes[a].text}" and "\${notes[b].text}" overlap\`);
        }
      }
    }
  }
  return { count: sheets.length, lineHeight: firstLH, failures };
})()`;

async function evalJS(send, expression) {
  const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.text);
  return res.result.value;
}

async function run() {
  const opts = parseArgs(process.argv);
  const { server, port } = await startStaticServer(opts.publicDir);
  const debugPort = 9222 + Math.floor(Math.random() * 500);
  const userDataDir = mkdtempSync(join(tmpdir(), 'chaos-vertical-test-'));
  const chromeBin = findChrome(opts.chrome);
  const chrome = spawn(chromeBin, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ], { stdio: 'ignore' });

  const allFailures = [];
  try {
    const { ws, send } = await connectCDP(debugPort);
    await send('Page.enable');
    const url = `http://127.0.0.1:${port}${opts.path}`;

    const checkMode = async (label, width, height, printMedia = false) => {
      await send('Emulation.setEmulatedMedia', { media: printMedia ? 'print' : 'screen' });
      await send('Emulation.setDeviceMetricsOverride', {
        width, height, deviceScaleFactor: 2, mobile: width < 500,
      });
      await send('Page.navigate', { url });
      await new Promise((r) => setTimeout(r, 900));
      if (printMedia) {
        await evalJS(send, `window.dispatchEvent(new Event('beforeprint'))`);
        await new Promise((r) => setTimeout(r, 300));
      }
      const out = await evalJS(send, AUDIT_FN);
      if (out.failures.length) {
        console.error(`  FAIL  ${label}: ${out.failures.join('; ')}`);
        allFailures.push(...out.failures.map((f) => `${label}: ${f}`));
      } else {
        console.log(`  ok    ${label}: ${out.count} sheet(s), pitch ${out.lineHeight.toFixed(1)}px`);
      }
    };

    await checkMode('desktop-vertical (1440x900)', 1440, 900, false);
    await checkMode('mobile-vertical (390x844)', 390, 844, false);
    await checkMode('print-vertical (750x1050, 11pt)', 750, 1050, true);

    // Horizontal toggle check on mobile
    await send('Emulation.setEmulatedMedia', { media: 'screen' });
    await send('Emulation.setDeviceMetricsOverride', {
      width: 390, height: 844, deviceScaleFactor: 2, mobile: true,
    });
    await send('Page.navigate', { url });
    await new Promise((r) => setTimeout(r, 700));
    const hCheck = await evalJS(send, `(() => {
      const btn = document.querySelector('.vertical-mode-toggle');
      if (!btn) return { ok: false, msg: 'Missing .vertical-mode-toggle' };
      btn.click();
      const bq = document.querySelector('blockquote.vertical-as-quote');
      if (!bq) return { ok: false, msg: 'Horizontal toggle did not render vertical-as-quote' };
      const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
      const pangpi = bq.querySelector('.pangpi');
      const jiazhu = bq.querySelector('.jiazhu');
      const sameColor = pangpi && jiazhu && getComputedStyle(pangpi).color === getComputedStyle(jiazhu).color;
      if (overflow) return { ok: false, msg: 'Horizontal mobile view overflows viewport' };
      if (sameColor) return { ok: false, msg: 'Horizontal .pangpi and .jiazhu share identical color' };
      return { ok: true, msg: 'clean' };
    })()`);
    if (!hCheck.ok) {
      console.error(`  FAIL  mobile-horizontal: ${hCheck.msg}`);
      allFailures.push(`mobile-horizontal: ${hCheck.msg}`);
    } else {
      console.log(`  ok    mobile-horizontal: ${hCheck.msg}`);
    }

    ws.close();
  } finally {
    chrome.kill('SIGTERM');
    server.close();
    rmSync(userDataDir, { recursive: true, force: true });
  }

  if (allFailures.length) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
