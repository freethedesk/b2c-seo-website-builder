/**
 * Derives `cn()`'s text-size list from tokens.css instead of restating it.
 *
 * `tailwind-merge` is a runtime JavaScript library and the theme is CSS: it
 * never sees the stylesheet. Its whole job is knowing that `text-body-sm` and
 * `text-title-sm` are the same group (later wins, earlier is dropped) while
 * `text-text-primary` is a different one (both survive) -- and it does that
 * from a hardcoded table of Tailwind's stock class names. Every custom
 * `--text-*` token generates a `text-*` utility it has never heard of, and its
 * fallback for an unrecognised `text-*` is "probably a colour". So
 * `cn('text-text-on-brand', 'text-body-sm')` sees two colours, keeps the last,
 * and silently drops the size -- which is how a CTA rendered black on green.
 *
 * Restating the names in `lib/utils.ts` is what that fallback forces; keeping
 * the restatement *by hand* is not. Generating the list removes the copy, and
 * with it the thing that could drift: `--check` compares bytes rather than
 * reconciling two name lists.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** The line width the generated file is wrapped to. */
const PRINT_WIDTH = 100;

/**
 * The `--text-*` rungs declared in `@theme inline`, in declaration order.
 *
 * Only that block: a `--text-*` defined on `:root` alone is a value for
 * hand-written CSS to read through `var()` and generates no utility, so it is
 * not tailwind-merge's problem. `--color-text-*` rungs are colours and do not
 * match -- the prefix is anchored.
 */
export function themeTextSizes(tokensCss) {
  const theme = tokensCss.match(/@theme inline\s*\{([\s\S]*?)\n\}/);
  if (!theme) throw new Error('no `@theme inline` block in tokens.css');
  return [...theme[1].matchAll(/^\s*--text-([a-z0-9-]+)\s*:/gm)].map((m) => m[1]);
}

/** The generated module, rendered as Prettier would print it. */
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

/**
 * Write the generated module, or (with `check`) report whether it is current.
 *
 * Paths are given relative to `root` so the generated header names them the way
 * the repository does rather than leaking an absolute checkout path.
 *
 * Returns `{ ok, message }`; the caller owns the exit code so a repo can wrap
 * this in whatever script name it uses.
 */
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
