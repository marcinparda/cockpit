import { ESLintUtils, TSESTree } from '@typescript-eslint/utils';
import { existsSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

// Available in ESLint configs as "@nx/workspace-lazy-heavy-libraries".
export const RULE_NAME = 'lazy-heavy-libraries';

/** Libraries too big for an app's main chunk. */
const HEAVY_PACKAGES = [
  '@monaco-editor/react',
  'html2pdf.js',
  'monaco-editor',
  'react-markdown',
  'react-to-print',
  'recharts',
];

function isHeavy(source: string): boolean {
  return HEAVY_PACKAGES.some(
    (pkg) => source === pkg || source.startsWith(`${pkg}/`),
  );
}

const SCRIPT_EXTENSION = /\.[cm]?[jt]sx?$/;

function isTestOrStory(filename: string): boolean {
  return /\.(spec|stories)\.[cm]?[jt]sx?$/.test(filename);
}

/** The `Lazy<Name>` wrapper file next to `<dir>/<Name>`, if there is one. */
function lazyWrapperOf(dir: string, name: string): string | null {
  for (const ext of ['.tsx', '.ts']) {
    const wrapper = join(dir, `Lazy${name}${ext}`);
    if (existsSync(wrapper)) return wrapper;
  }
  return null;
}

/**
 * Heavy libraries load on demand (docs/standards/frontend/architecture.md,
 * "Code Splitting"). A component that imports one sits next to a
 * `Lazy<Name>` wrapper, and only that wrapper imports the component (with a
 * dynamic `import()`); consumers import the wrapper.
 */
export const rule = ESLintUtils.RuleCreator(() => __filename)({
  name: RULE_NAME,
  meta: {
    type: 'problem',
    docs: {
      description:
        'Require heavy libraries to be imported only by components that a `Lazy<Name>` wrapper loads.',
    },
    schema: [],
    messages: {
      noWrapper:
        '`{{source}}` is heavy: move this component behind a `Lazy{{name}}` wrapper (lazy + Suspense + LoadingFallback) next to it.',
      useWrapper:
        'Import `Lazy{{name}}` instead: `{{source}}` pulls a heavy library into this chunk.',
    },
  },
  defaultOptions: [],
  create(context) {
    const filename = context.filename;
    if (isTestOrStory(filename)) return {};
    const dir = dirname(filename);
    const name = basename(filename).replace(SCRIPT_EXTENSION, '');
    const isWrapper = name.startsWith('Lazy');

    return {
      ImportDeclaration(node) {
        if (
          node.importKind === 'type' ||
          (node.specifiers.length > 0 &&
            node.specifiers.every(
              (s) => s.type === 'ImportSpecifier' && s.importKind === 'type',
            )) ||
          typeof node.source.value !== 'string'
        )
          return;
        const source = node.source.value;
        if (isHeavy(source)) {
          if (!lazyWrapperOf(dir, name)) {
            context.report({
              node,
              messageId: 'noWrapper',
              data: { source, name },
            });
          }
          return;
        }
        if (!source.startsWith('.') || isWrapper) return;
        const target = join(dir, source);
        const targetName = basename(target);
        if (lazyWrapperOf(dirname(target), targetName)) {
          context.report({
            node,
            messageId: 'useWrapper',
            data: { source, name: targetName },
          });
        }
      },
      ExportNamedDeclaration(node) {
        checkReExport(node);
      },
      ExportAllDeclaration(node) {
        checkReExport(node);
      },
    };

    function checkReExport(
      node: TSESTree.ExportNamedDeclaration | TSESTree.ExportAllDeclaration,
    ) {
      const source = node.source?.value;
      if (
        node.exportKind === 'type' ||
        typeof source !== 'string' ||
        !source.startsWith('.') ||
        isWrapper
      ) {
        return;
      }
      const target = join(dir, source);
      const targetName = basename(target);
      if (lazyWrapperOf(dirname(target), targetName)) {
        context.report({
          node,
          messageId: 'useWrapper',
          data: { source, name: targetName },
        });
      }
    }
  },
});
