/**
 * Derives `cn()`'s text-size list from tokens.css. tailwind-merge never sees the CSS theme and takes an unknown
 * `text-*` class for a colour, so `cn('text-text-on-brand', 'text-body-sm')` would drop the size. Generating the list
 * keeps it from drifting; `--check` compares bytes.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PRINT_WIDTH = 100;

/** `--text-*` in `@theme inline` only: one on `:root` alone makes no utility. `--color-text-*` doesn't match. */
export function themeTextSizes(tokensCss) {
  const theme = tokensCss.match(/@theme inline\s*\{([\s\S]*?)\n\}/);
  if (!theme) throw new Error('no `@theme inline` block in tokens.css');
  return [...theme[1].matchAll(/^\s*--text-([a-z0-9-]+)\s*:/gm)].map((m) => m[1]);
}

/** Printed as Prettier would print it. */
export function renderTextScaleModule(names, { tokensPath, syncCommand }) {
  const inline = `export const TEXT_SIZES = [${names.map((n) => `'${n}'`).join(', ')}] as const;`;
  const body =
    inline.length <= PRINT_WIDTH
      ? inline
      : `export const TEXT_SIZES = [\n${names.map((n) => `  '${n}',\n`).join('')}] as const;`;

  return `// Generated from ${tokensPath}. Do not edit -- run \`${syncCommand}\`.
//
// Every custom \`--text-*\` name in the \`@theme inline\` block, which Tailwind
// generates a \`text-*\` utility from. \`cn()\` hands these to tailwind-merge,
// which otherwise reads an unrecognised \`text-*\` as a colour and drops the
// real colour beside it. See lint/text-scale.mjs.
${body}
`;
}

/** Paths are relative to `root`, so the generated header never names an absolute checkout path. */
export function syncTextScale({ root, tokensPath, modulePath, syncCommand, check = false }) {
  const names = themeTextSizes(readFileSync(join(root, tokensPath), 'utf8'));
  const wanted = renderTextScaleModule(names, { tokensPath, syncCommand });

  if (!check) {
    writeFileSync(join(root, modulePath), wanted);
    return { ok: true, message: `wrote ${names.length} text sizes to ${modulePath}` };
  }

  let current = null;
  try {
    current = readFileSync(join(root, modulePath), 'utf8');
  } catch {
    /* missing counts as stale */
  }
  if (current === wanted) {
    return { ok: true, message: `${names.length} text sizes, cn() knows all of them` };
  }
  return {
    ok: false,
    message:
      `${modulePath} is out of step with ${tokensPath}.\n` +
      `  tailwind-merge would read a missing size as a COLOUR and drop the real\n` +
      `  colour beside it. Run \`${syncCommand}\` and commit the result.`,
  };
}
