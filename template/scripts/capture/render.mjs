/**
 * A page as Chrome draws it, for a site that is an empty shell until its scripts run. Used only when the plain
 * download of the home page comes back with almost no words.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { isPublicUrl } from './net.mjs';

const PATHS = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
];
export const chromePath = () => PATHS.find((path) => path && existsSync(path)) ?? null;

/** The page's HTML after its scripts have run, or null (no Chrome, a timeout, an empty page). */
export function renderDom(url, { budget = 8000, timeout = 45_000 } = {}) {
  const chrome = chromePath();
  if (!chrome || !isPublicUrl(url)) return Promise.resolve(null);
  const profile = mkdtempSync(join(tmpdir(), 'capture-chrome-'));
  return new Promise((resolve) => {
    const child = spawn(
      chrome,
      ['--headless=new', '--dump-dom', `--virtual-time-budget=${budget}`, '--no-first-run', '--disable-extensions', '--hide-scrollbars', `--user-data-dir=${profile}`, url],
      { stdio: ['ignore', 'pipe', 'ignore'] },
    );
    const chunks = [];
    const timer = setTimeout(() => child.kill('SIGKILL'), timeout);
    child.stdout.on('data', (chunk) => chunks.push(chunk));
    child.on('error', () => resolve(null));
    child.on('close', () => {
      clearTimeout(timer);
      try {
        rmSync(profile, { recursive: true, force: true });
      } catch {
        /* Chrome may still hold a file for a moment; the temp folder is the system's to clear. */
      }
      const html = Buffer.concat(chunks).toString('utf8');
      resolve(html.trim() ? html : null);
    });
  });
}
