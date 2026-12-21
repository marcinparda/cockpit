import { ESLintUtils, TSESLint, TSESTree } from '@typescript-eslint/utils';

// Available in ESLint configs as "@nx/workspace-no-raw-fetch".
export const RULE_NAME = 'no-raw-fetch';

const HTTP_CLIENT_PACKAGES = new Set([
  'axios',
  'cross-fetch',
  'got',
  'isomorphic-fetch',
  'ky',
  'node-fetch',
  'ofetch',
  'superagent',
  'undici',
]);
const GLOBAL_OBJECTS = new Set(['window', 'globalThis', 'self']);

/** True when `name` is not declared anywhere up the scope chain (or only implicitly). */
function isGlobal(scope: TSESLint.Scope.Scope, name: string): boolean {
  let current: TSESLint.Scope.Scope | null = scope;
  while (current) {
    const variable = current.set.get(name);
    if (variable) return variable.defs.length === 0;
    current = current.upper;
  }
  return true;
}

/**
 * API calls go through the shared `fetcher()` (credentials, token refresh, zod
 * schema). Anything else that talks HTTP directly is flagged; the fetcher
 * itself carries the one `eslint-disable-next-line`.
 */
export const rule = ESLintUtils.RuleCreator(() => __filename)({
  name: RULE_NAME,
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow direct `fetch`, `XMLHttpRequest` and HTTP client libraries outside the shared fetcher.',
    },
    schema: [],
    messages: {
      rawFetch:
        'Call the API through `baseApi`/`fetcher()` from @cockpit-app/common-shared-data-access, not `{{name}}`.',
      httpClient:
        'Call the API through `baseApi`/`fetcher()` from @cockpit-app/common-shared-data-access, not the `{{name}}` package.',
    },
  },
  defaultOptions: [],
  create(context) {
    const isGlobalName = (node: TSESTree.Node, name: string) =>
      isGlobal(context.sourceCode.getScope(node), name);

    const isGlobalRef = (node: TSESTree.Node, name: string): boolean => {
      if (node.type === 'Identifier') {
        return node.name === name && isGlobalName(node, name);
      }
      return (
        node.type === 'MemberExpression' &&
        !node.computed &&
        node.property.type === 'Identifier' &&
        node.property.name === name &&
        node.object.type === 'Identifier' &&
        GLOBAL_OBJECTS.has(node.object.name) &&
        isGlobalName(node.object, node.object.name)
      );
    };

    const checkSource = (node: TSESTree.Node, source: string) => {
      if (HTTP_CLIENT_PACKAGES.has(source)) {
        context.report({
          node,
          messageId: 'httpClient',
          data: { name: source },
        });
      }
    };

    return {
      CallExpression(node) {
        if (isGlobalRef(node.callee, 'fetch')) {
          context.report({
            node,
            messageId: 'rawFetch',
            data: { name: 'fetch' },
          });
        }
        if (
          node.callee.type === 'Identifier' &&
          node.callee.name === 'require' &&
          node.arguments[0]?.type === 'Literal' &&
          typeof node.arguments[0].value === 'string'
        ) {
          checkSource(node, node.arguments[0].value);
        }
      },
      NewExpression(node) {
        if (isGlobalRef(node.callee, 'XMLHttpRequest')) {
          context.report({
            node,
            messageId: 'rawFetch',
            data: { name: 'XMLHttpRequest' },
          });
        }
      },
      ImportDeclaration(node) {
        checkSource(node, node.source.value);
      },
      ImportExpression(node) {
        if (
          node.source.type === 'Literal' &&
          typeof node.source.value === 'string'
        ) {
          checkSource(node, node.source.value);
        }
      },
    };
  },
});
