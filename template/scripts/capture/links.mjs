/**
 * The web addresses the capture holds, so a button's link is one the business published, never an invented one.
 * Matched by host and path: a tracking query may differ.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export function linkKey(address) {
  try {
    const url = new URL(address);
    if (!/^https?:$/.test(url.protocol)) return null;
    return `${url.hostname.replace(/^www\./, '')}${decodeURI(url.pathname).replace(/\/+$/, '')}`;
  } catch {
    return null;
  }
}

export function capturedLinks(capture) {
  if (!existsSync(capture)) return null;
  const keys = new Set();
  const files = [
    ...readdirSync(capture).filter((name) => name.endsWith('.txt') || name === 'inventory.json'),
    ...(existsSync(join(capture, 'pages')) ? readdirSync(join(capture, 'pages')).filter((name) => name.endsWith('.txt')).map((name) => join('pages', name)) : []),
  ];
  for (const file of files) {
    for (const address of readFileSync(join(capture, file), 'utf8').match(/https?:\/\/[^\s"'<>)\]]+/g) ?? []) {
      const key = linkKey(address);
      if (key) keys.add(key);
    }
  }
  return keys;
}
