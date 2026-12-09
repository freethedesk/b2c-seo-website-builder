#!/usr/bin/env node
/**
 * Saves a source the legal pass quotes (a page of a legislation register, a regulator's guidance) as text, with where
 * it came from and when, so every quote in legal/report.json can be checked against the words read that day.
 *
 *   node scripts/legal-source.mjs <address> [--name <name>] [--from <file>] [--project <folder>]
 *
 * Writes legal/sources/<name>.txt: a header (address, read, title, via), a blank line, then the page's text, one
 * block a line (a heading, a paragraph, a list item, a table row). The name defaults to one made from the address.
 * Saving the same name again replaces it: a source is read again, never kept from an older reading.
 *
 *   --from <file>   the page was saved another way (curl with other options, a browser's "save page as"): read that
 *                   HTML file instead of fetching the address. The header says so.
 *
 * HTML only. A PDF is refused, since reading one needs a dependency this project does not carry: registers publish
 * the same text as HTML (a "whole act", print or EPUB view), so save that. A page built by script answers with
 * almost no text: it is saved, with a warning to find the plain HTML version.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as cheerio from 'cheerio';

/* Like the capture, it introduces itself as a desktop browser, as many registers refuse anything else: to settle
   before release, with the capture's. */
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';
const MAX_BYTES = 40 * 1024 * 1024;
/** Fewer characters than this, and the page is most likely a script's empty shell. */
const THIN = 400;

const BLOCKS = new Set([
  'address', 'article', 'aside', 'blockquote', 'br', 'caption', 'dd', 'div', 'dl', 'dt', 'fieldset', 'figcaption', 'figure', 'footer', 'form',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'tr', 'ul',
]);

/** A page's title and its words, one block a line. Scripts, styles and drawings say nothing a visitor reads. */
export function htmlToText(html) {
  const $ = cheerio.load(html);
  const title = $('title').first().text().replace(/\s+/g, ' ').trim();
  $('script, style, noscript, template, svg, iframe, object, head').remove();
  const parts = [];
  const walk = (node) => {
    for (const child of node.children ?? []) {
      // A text's own line breaks are the source's wrapping, not its blocks. JavaScript's \s includes the no-break space.
      if (child.type === 'text') parts.push(child.data.replace(/\s+/g, ' '));
      else if (child.type === 'tag') {
        const block = BLOCKS.has(child.name);
        if (block) parts.push('\n');
        else if (child.name === 'td' || child.name === 'th') parts.push(' ');
        walk(child);
        if (block) parts.push('\n');
      }
    }
  };
  walk($('body').get(0) ?? $.root().get(0));
  const lines = parts
    .join('')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  return { title, text: lines.join('\n') };
}

/** Bytes as text: the header's charset, else the page's own meta charset, else UTF-8 (never Latin-1 by default). */
export function decode(bytes, type = '') {
  const sniff = Buffer.from(bytes).subarray(0, 4096).toString('latin1');
  const label = /charset=["']?([\w-]+)/i.exec(type)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(sniff)?.[1] ?? 'utf-8';
  try {
    return new TextDecoder(label).decode(bytes);
  } catch {
    return new TextDecoder('utf-8').decode(bytes);
  }
}

/** A file name from an address: its host (less www.) and path, in letters, digits and dashes. */
export function nameOf(address) {
  let url;
  try {
    url = new URL(address);
  } catch {
    return 'source';
  }
  const words = `${url.hostname.replace(/^www\./, '')}${url.pathname}${url.search}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return words.slice(0, 90).replace(/-$/, '') || 'source';
}

/** Today as YYYY-MM-DD, on this machine's clock. */
export const today = () => new Date().toLocaleDateString('en-CA');

/** The saved file: its header, a blank line, the text. */
export function sourceFile({ address, asked, read, title, via, text }) {
  const header = [`address: ${address}`, asked && asked !== address ? `asked: ${asked}` : null, `read: ${read}`, `title: ${title || '(none)'}`, `via: ${via}`];
  return `${header.filter(Boolean).join('\n')}\n\n${text}\n`;
}

const isPdf = (bytes, type) => /application\/pdf/i.test(type) || Buffer.from(bytes).subarray(0, 5).toString('latin1') === '%PDF-';

async function fetchPage(address) {
  const res = await fetch(address, {
    redirect: 'follow',
    signal: AbortSignal.timeout(60_000),
    headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' },
  });
  if (Number(res.headers.get('content-length') ?? 0) > MAX_BYTES) throw new Error('the page is over 40 MB');
  const bytes = Buffer.from(await res.arrayBuffer());
  return { status: res.status, url: res.url || address, type: res.headers.get('content-type') ?? '', bytes };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes('--help') || !args.length) {
    console.log('usage: node scripts/legal-source.mjs <address> [--name <name>] [--from <saved.html>] [--project <folder>]   saves a source as legal/sources/<name>.txt');
    process.exit(args.length ? 0 : 2);
  }
  const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
  const fail = (message) => {
    console.error(`legal-source: ${message}`);
    process.exit(1);
  };
  const address = args.find((arg, i) => !arg.startsWith('--') && !['--name', '--from', '--project'].includes(args[i - 1]));
  if (!address || !/^https?:\/\//i.test(address)) fail(`give the source's web address (http or https): ${address ?? '(none)'}`);
  const project = resolve(option('--project') ?? '.');
  const from = option('--from');

  let page;
  if (from) {
    if (!existsSync(from)) fail(`no file at ${from}`);
    const bytes = readFileSync(from);
    page = { status: 200, url: address, type: '', bytes, via: `file ${basename(from)}` };
  } else {
    try {
      page = { ...(await fetchPage(address)), via: 'fetched' };
    } catch (error) {
      fail(`could not fetch ${address} (${error?.cause?.code ?? error?.message ?? error}). Try curl, or save it from a browser and give it with --from`);
    }
  }
  if (page.status !== 200) fail(`${address} answered ${page.status}. Try curl, or save it from a browser and give it with --from`);
  if (isPdf(page.bytes, page.type)) fail(`${page.url} is a PDF, which this tool does not read. Find the same text as HTML on the register (a "whole act", print or EPUB view) and save that`);
  if (page.bytes.length > MAX_BYTES) fail('the page is over 40 MB');

  const { title, text } = htmlToText(decode(page.bytes, page.type));
  const name = (option('--name') ?? nameOf(page.url)).replace(/\.txt$/, '').replace(/[^A-Za-z0-9._-]+/g, '-');
  const dir = join(project, 'legal', 'sources');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${name}.txt`);
  const replaced = existsSync(file);
  const read = today();
  writeFileSync(file, sourceFile({ address: page.url, asked: address, read, title, via: page.via, text }));
  const lines = text ? text.split('\n').length : 0;
  console.log(`legal-source: ${relative(project, file)}${replaced ? ' (replaced)' : ''}: ${lines} lines, "${title || 'no title'}", read ${read}. Cite it as "${name}"`);
  if (text.length < THIN) console.log(`legal-source: only ${text.length} characters of text: the page may be built by script. Find the register's plain HTML version of the same text, or save the page from a browser and give it with --from`);
}
