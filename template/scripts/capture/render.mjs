/** A page as Chrome draws it, used only when the plain download of the home page has almost no words. */
import { spawn } from 'node:child_process';

import { chromePath, removeRun, runFolder } from '../chrome.mjs';
import { isPublicUrl } from './net.mjs';


/** Null with no Chrome, a timeout or an empty page. Chrome's profile goes in a new folder in `under`, removed after. */
export function renderDom(url, { budget = 8000, timeout = 45_000, under = null } = {}) {
  const chrome = chromePath();
  if (!chrome || !isPublicUrl(url)) return Promise.resolve(null);
  const run = runFolder(under ?? undefined);
  return new Promise((resolve) => {
    const child = spawn(
      chrome,
      ['--headless=new', '--dump-dom', `--virtual-time-budget=${budget}`, '--no-first-run', '--disable-extensions', '--hide-scrollbars', `--user-data-dir=${run.profile}`, url],
      { stdio: ['ignore', 'pipe', 'ignore'], env: run.env },
    );
    const chunks = [];
    const timer = setTimeout(() => child.kill('SIGKILL'), timeout);
    child.stdout.on('data', (chunk) => chunks.push(chunk));
    child.on('error', () => resolve(null));
    child.on('close', () => {
      clearTimeout(timer);
      removeRun(run.dir);
      const html = Buffer.concat(chunks).toString('utf8');
      resolve(html.trim() ? html : null);
    });
  });
}
