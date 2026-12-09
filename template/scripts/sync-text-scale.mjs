#!/usr/bin/env node
/**
 * Regenerates `src/lib/text-sizes.generated.ts` from tokens.css, or with
 * `--check` fails when it is stale. The work is in lint/text-scale.mjs; this
 * file only says where the site keeps its files.
 */
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { syncTextScale } from '../lint/text-scale.mjs';

if (process.argv.includes('--help')) {
  console.log('usage: node scripts/sync-text-scale.mjs [--check]   writes src/lib/text-sizes.generated.ts from tokens.css; --check fails when it is stale');
  process.exit(0);
}
const { ok, message } = syncTextScale({
  root: join(dirname(fileURLToPath(import.meta.url)), '..'),
  tokensPath: 'src/styles/tokens.css',
  modulePath: 'src/lib/text-sizes.generated.ts',
  syncCommand: 'npm run tokens:text-scale',
  check: process.argv.includes('--check'),
});

if (!ok) {
  console.error(`\ncheck-text-scale failed:\n\n• ${message}\n`);
  process.exit(1);
}
console.log(`text-scale: ${message}`);
