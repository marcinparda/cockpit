import nx from '@nx/eslint-plugin';
import checkFile from 'eslint-plugin-check-file';
import importPlugin from 'eslint-plugin-import';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import react from 'eslint-plugin-react';

export default [
  ...nx.configs['flat/base'],
  ...nx.configs['flat/typescript'],
  ...nx.configs['flat/javascript'],
  {
    ignores: [
      '**/dist',
      '**/storybook-static',
      '**/vite.config.*.timestamp*',
      '**/vitest.config.*.timestamp*',
      // React Router typegen output (parda-me)
      '**/.react-router',
    ],
  },
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          enforceBuildableLibDependency: true,
          allow: ['^.*/eslint(\\.base)?\\.config\\.[cm]?js$'],
          depConstraints: [
            // Layer enforcement (lower layers cannot import higher)
            { sourceTag: 'type:util', onlyDependOnLibsWithTags: ['type:util'] },
            {
              sourceTag: 'type:data-access',
              onlyDependOnLibsWithTags: ['type:util', 'type:data-access'],
            },
            {
              sourceTag: 'type:ui',
              onlyDependOnLibsWithTags: ['type:util', 'type:ui'],
            },
            {
              sourceTag: 'type:feature',
              onlyDependOnLibsWithTags: [
                'type:util',
                'type:data-access',
                'type:ui',
                'type:feature',
              ],
            },
            // Scope enforcement (app-specific libs cannot leak into other apps)
            {
              sourceTag: 'scope:shared',
              onlyDependOnLibsWithTags: ['scope:shared'],
            },
            {
              sourceTag: 'scope:cockpit',
              onlyDependOnLibsWithTags: ['scope:shared', 'scope:cockpit'],
            },
            {
              sourceTag: 'scope:login',
              onlyDependOnLibsWithTags: ['scope:shared', 'scope:login'],
            },
            {
              sourceTag: 'scope:cv',
              onlyDependOnLibsWithTags: ['scope:shared', 'scope:cv'],
            },
            {
              sourceTag: 'scope:store',
              onlyDependOnLibsWithTags: ['scope:shared', 'scope:store'],
            },
            {
              sourceTag: 'scope:habits',
              onlyDependOnLibsWithTags: ['scope:shared', 'scope:habits'],
            },
            {
              sourceTag: 'scope:meeple',
              onlyDependOnLibsWithTags: ['scope:shared', 'scope:meeple'],
            },
            {
              sourceTag: 'scope:year-goals',
              onlyDependOnLibsWithTags: ['scope:shared', 'scope:year-goals'],
            },
            {
              sourceTag: 'scope:parda-me',
              onlyDependOnLibsWithTags: ['scope:shared', 'scope:parda-me'],
            },
          ],
        },
      ],
    },
  },
  {
    files: [
      '**/*.ts',
      '**/*.tsx',
      '**/*.cts',
      '**/*.mts',
      '**/*.js',
      '**/*.jsx',
      '**/*.cjs',
      '**/*.mjs',
    ],
    // Override or add rules here
    rules: {},
  },
  // Frontend standards that existing plugins check (docs/standards/frontend).
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],
    plugins: {
      'check-file': checkFile,
      import: importPlugin,
      'jsx-a11y': jsxA11y,
      react,
    },
    settings: { react: { version: 'detect' } },
    rules: {
      ...jsxA11y.flatConfigs.recommended.rules,
      'jsx-a11y/label-has-associated-control': [
        'error',
        { controlComponents: ['Input', 'Textarea'], assert: 'either' },
      ],
      'import/first': 'error',
      '@typescript-eslint/consistent-type-definitions': ['error', 'interface'],
      '@typescript-eslint/no-empty-function': 'error',
      'react/function-component-definition': [
        'error',
        {
          namedComponents: 'function-declaration',
          unnamedComponents: ['function-expression', 'arrow-function'],
        },
      ],
      'react/no-danger': 'error',
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@cockpit-app/common-shared-data-access',
              importNames: ['logout'],
              message: 'Use logoutAndRedirect() so the user lands on login.',
            },
            ...[
              'styled-components',
              '@emotion/react',
              '@emotion/styled',
              '@emotion/css',
              '@mui/styled-engine',
              'styled-jsx',
              'goober',
              'linaria',
              '@linaria/core',
              '@stitches/react',
              '@vanilla-extract/css',
              'jss',
              'react-jss',
              'aphrodite',
              'radium',
            ].map((name) => ({
              name,
              message: 'Style with plain CSS and Tailwind, not CSS-in-JS.',
            })),
          ],
        },
      ],
    },
  },
  {
    // Test doubles are throwaway local helpers: arrow functions are fine there.
    files: ['**/*.spec.tsx'],
    rules: {
      'react/function-component-definition': [
        'error',
        {
          namedComponents: ['function-declaration', 'arrow-function'],
          unnamedComponents: ['function-expression', 'arrow-function'],
        },
      ],
    },
  },
  // API-call standards (docs/standards/frontend/components.md), checked by the
  // workspace rules in tools/eslint-rules.
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],
    rules: {
      '@nx/workspace-no-raw-fetch': 'error',
      '@nx/workspace-query-keys-from-registry': 'error',
    },
  },
  // Code-splitting, props naming and class-name standards
  // (docs/standards/frontend), checked by the workspace rules too.
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],
    rules: {
      '@nx/workspace-lazy-route-pages': 'error',
      '@nx/workspace-lazy-heavy-libraries': 'error',
      '@nx/workspace-props-type-name': 'error',
      '@nx/workspace-class-name-bans': 'error',
    },
  },
  {
    // Tests spell out the real wire paths, so they pin the API contract.
    files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],
    ignores: ['**/*.spec.ts', '**/*.spec.tsx'],
    rules: {
      '@nx/workspace-no-inline-api-paths': 'error',
    },
  },
  // Test files use .spec, never .test (docs/standards/testing/test-writing.md).
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      'check-file/filename-blocklist': [
        'error',
        { '**/*.test.{ts,tsx}': '*.spec.{ts,tsx}' },
      ],
    },
  },
];
