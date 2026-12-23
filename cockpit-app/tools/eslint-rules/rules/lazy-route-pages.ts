import { ESLintUtils, TSESTree } from '@typescript-eslint/utils';

// Available in ESLint configs as "@nx/workspace-lazy-route-pages".
export const RULE_NAME = 'lazy-route-pages';

const PAGE_MODULE = /Page$/;

/** parda.me uses React Router framework mode: it splits every route file itself. */
function isFrameworkModeApp(filename: string): boolean {
  return /\/(apps|libs)\/parda-me[/-]/.test(filename.replace(/\\/g, '/'));
}

function isTestOrStory(filename: string): boolean {
  return /\.(spec|stories)\.[cm]?[jt]sx?$/.test(filename);
}

/**
 * Route pages load on demand (docs/standards/frontend/architecture.md, "Code
 * Splitting"): a module named `<Name>Page` is only reached through a dynamic
 * `import('./<Name>Page')` (see `lazyPages.ts`), never a static import or
 * re-export. A static one drags the page, and its libraries, into the main chunk.
 */
export const rule = ESLintUtils.RuleCreator(() => __filename)({
  name: RULE_NAME,
  meta: {
    type: 'problem',
    docs: {
      description:
        'Require route pages (modules named `<Name>Page`) to load through a dynamic import.',
    },
    schema: [],
    messages: {
      eagerPage:
        "Load the route page lazily: `lazy(() => import('{{source}}'))`, exported from a lazyPages.ts, not a static import.",
    },
  },
  defaultOptions: [],
  create(context) {
    const filename = context.filename;
    if (isFrameworkModeApp(filename) || isTestOrStory(filename)) return {};

    const check = (
      node: TSESTree.Node,
      source: TSESTree.Node | null | undefined,
      typeOnly: boolean,
    ) => {
      if (
        typeOnly ||
        source?.type !== 'Literal' ||
        typeof source.value !== 'string' ||
        !source.value.startsWith('.')
      ) {
        return;
      }
      const last = source.value.split('/').pop() ?? '';
      if (PAGE_MODULE.test(last)) {
        context.report({
          node,
          messageId: 'eagerPage',
          data: { source: source.value },
        });
      }
    };

    return {
      ImportDeclaration(node) {
        check(
          node,
          node.source,
          node.importKind === 'type' ||
            (node.specifiers.length > 0 &&
              node.specifiers.every(
                (s) => s.type === 'ImportSpecifier' && s.importKind === 'type',
              )),
        );
      },
      ExportNamedDeclaration(node) {
        check(node, node.source, node.exportKind === 'type');
      },
      ExportAllDeclaration(node) {
        check(node, node.source, node.exportKind === 'type');
      },
    };
  },
});
