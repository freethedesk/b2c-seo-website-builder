import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypeScript from 'eslint-config-next/typescript';
import { cssModuleBoundaryImports, designSystemNoRestrictedSyntax } from './lint/design-system.mjs';

/**
 * Next's own rules plus the design-system rules (lint/design-system.mjs), which hold every component to the token
 * contract (docs/token-contract.md). One config object for the rule: flat config replaces, not merges, a rule's
 * options across objects.
 */
export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  {
    name: 'site/design-system',
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': designSystemNoRestrictedSyntax(),
      'no-restricted-imports': cssModuleBoundaryImports(),
    },
  },
  globalIgnores(['.next/**', 'out/**', 'node_modules/**', 'next-env.d.ts']),
]);
