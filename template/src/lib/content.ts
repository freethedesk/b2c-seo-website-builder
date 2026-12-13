import fs from 'node:fs';
import path from 'node:path';

import matter from 'gray-matter';
import { marked } from 'marked';
import type { z } from 'zod';

import { prefixHtml } from '@/lib/paths';
import { rawHtmlIn, rawHtmlInData, rawHtmlProblem } from '@/lib/raw-html';

const CONTENT_ROOT = path.join(process.cwd(), 'src', 'content');

export interface Entry<T> {
  id: string;
  data: T;
  html: string;
}

/**
 * Frontmatter is checked against `schema` at build time, so a missing or misspelled field fails the build instead of
 * rendering blank. Dangerous HTML in a page's text (a script, hidden content) fails it too, every tag listed
 * (lib/raw-html.ts). The file name is the
 * page's path segment.
 */
export function loadCollection<S extends z.ZodType>(slug: string, kind: string, schema: S): Entry<z.infer<S>>[] {
  const dir = path.join(CONTENT_ROOT, kind);
  if (!fs.existsSync(dir)) return [];
  const html: { file: string; line: number; html: string; why: string }[] = [];
  const entries = fs
    .readdirSync(dir)
    .filter((file) => file.endsWith('.md'))
    .map((file) => {
      const raw = fs.readFileSync(path.join(dir, file), 'utf8');
      const { data, content } = matter(raw);
      const parsed = schema.safeParse(data);
      if (!parsed.success) {
        throw new Error(`${kind}/${file}: ${parsed.error.message}`);
      }
      const above = raw.slice(0, content ? raw.lastIndexOf(content) : raw.length).split('\n').length - 1;
      const name = `src/content/${kind}/${file}`;
      for (const found of [...rawHtmlInData(data, raw), ...rawHtmlIn(content, above)]) html.push({ file: name, ...found });
      return { id: file.replace(/\.md$/, ''), data: parsed.data, html: prefixHtml(slug, marked.parse(content, { async: false })) };
    });
  if (html.length) throw new Error(rawHtmlProblem(html));
  return entries;
}
