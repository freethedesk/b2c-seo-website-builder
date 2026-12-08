import fs from 'node:fs';
import path from 'node:path';

import matter from 'gray-matter';
import { marked } from 'marked';
import type { z } from 'zod';

import { prefixHtml } from '@/lib/paths';

const CONTENT_ROOT = path.join(process.cwd(), 'src', 'content');

export interface Entry<T> {
  id: string;
  data: T;
  html: string;
}

/**
 * One Markdown collection of the site (`src/content/<kind>/*.md`), its frontmatter checked against `schema` at
 * build time so a missing or misspelled field fails the build instead of rendering a blank. The file name is the
 * page's path segment, as on the live site.
 */
export function loadCollection<S extends z.ZodType>(slug: string, kind: string, schema: S): Entry<z.infer<S>>[] {
  const dir = path.join(CONTENT_ROOT, kind);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((file) => file.endsWith('.md'))
    .map((file) => {
      const raw = fs.readFileSync(path.join(dir, file), 'utf8');
      const { data, content } = matter(raw);
      const parsed = schema.safeParse(data);
      if (!parsed.success) {
        throw new Error(`${kind}/${file}: ${parsed.error.message}`);
      }
      const html = prefixHtml(slug, marked.parse(content, { async: false }));
      return { id: file.replace(/\.md$/, ''), data: parsed.data, html };
    });
}
