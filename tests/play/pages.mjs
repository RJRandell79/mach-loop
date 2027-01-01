/* Serves the original single-file game and the new build to a real browser, with the same hooks in both */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { chromium } from 'playwright';

const root = path.resolve(import.meta.dirname, '../..'),
  dist = path.resolve(root, process.env.DIST || 'dist-test');
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.bin': 'application/octet-stream',
};
const HOOK = `window.__game={S,J,P,keyIn,run,cam,shot,gate,composer,renderer,sound,radio,setManual,setCam,setSpeed,setPlay,resetRun,tick,showTitle,
  world:{gates:BRIDGES.map(B=>Object.assign(B,{room:ROOM[B.type]})),gap:bridgeGap,past,groundAt,guide:{across,path:pathAt,dir:dirAt,at:cx,slope:cxp}},
  startLine(){seaOn=true;S.z=SEA_START;S.off=null;S.roll=S.pitchRate=S.rollRate=S.turn=S.gam=S.vap=S.spray=S.strain=0;S.g=1;S.out=S.warned=false;trailPts.length=0;gate.B=gate.last=null;pathAt(S.z,P);dirAt(S.z,_f,5);S.h=Math.atan2(_f.x,_f.z);S.gam=Math.asin(_f.y);J.pos.copy(P);J.fwd.copy(_f);}};
requestAnimationFrame=()=>0;`;

export function buildForTest() {
  execSync('npx vite build --mode test', { cwd: root, stdio: 'pipe', env: { ...process.env, OUT_DIR: 'dist-test' } });
}
export async function browser() {
  return chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
}
export async function open(
  chrome,
  which,
  { width = 400, height = 300, phone = false, saved = {}, run = 'canyon', density = 1, from = dist } = {},
) {
  const context = await chrome.newContext({
      viewport: { width, height },
      hasTouch: phone,
      isMobile: phone,
      deviceScaleFactor: density,
    }),
    page = await context.newPage(),
    errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await context.addInitScript((o) => {
    if (!sessionStorage.seeded) {
      sessionStorage.seeded = 1;
      for (const k in o) localStorage.setItem(k, o[k]);
    }
  }, saved);
  const old =
    which === 'prototype' &&
    fs
      .readFileSync(path.join(root, 'prototype/canyon-run.html'), 'utf8')
      .replace("stepJet(1/60); setCam('chase')", HOOK + "stepJet(1/60); setCam('chase')");
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.host === 'game.test') {
      if (old)
        return url.pathname === '/'
          ? route.fulfill({ body: old, contentType: 'text/html' })
          : route.fulfill({ status: 404 });
      const file = path.join(from, url.pathname === '/' ? 'index.html' : url.pathname);
      return fs.existsSync(file)
        ? route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file)] })
        : route.fulfill({ status: 404 });
    }
    const three = url.href.split('three@0.170.0/')[1];
    return three
      ? route.fulfill({ path: path.join(root, 'node_modules/three', three), contentType: 'text/javascript' })
      : route.abort();
  });
  await page.goto('http://game.test/' + (old ? '' : '?run=' + run));
  await page
    .waitForFunction(() => window.__game && document.getElementById('cover').classList.contains('off'), null, {
      timeout: 120000,
    })
    .catch(async (e) => {
      throw new Error(`${which} didn't start: ${errors.join(' | ') || e.message}`);
    });
  return { page, errors };
}
