import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypeScript from 'eslint-config-next/typescript';
import { cssModuleBoundaryImports, designSystemNoRestrictedSyntax } from './lint/design-system.mjs';

// Next's rules plus lint/design-system.mjs. One config object per rule: flat config replaces a rule's options across
// objects, it doesn't merge them.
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
