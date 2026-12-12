import nx from '@nx/eslint-plugin';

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
];
