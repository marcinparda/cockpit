import { ASTUtils, ESLintUtils, TSESTree } from '@typescript-eslint/utils';

// Available in ESLint configs as "@nx/workspace-no-raw-fetch".
export const RULE_NAME = 'no-raw-fetch';

const HTTP_CLIENT_PACKAGES = [
  'axios',
  'cross-fetch',
  'got',
  'isomorphic-fetch',
  'ky',
  'node-fetch',
  'ofetch',
  'superagent',
  'undici',
];
const GLOBAL_OBJECTS = new Set(['window', 'globalThis', 'self']);

function isHttpClient(source: string): boolean {
  return HTTP_CLIENT_PACKAGES.some(
    (pkg) => source === pkg || source.startsWith(`${pkg}/`),
  );
}

/** The property name of `a.b` or `a['b']`, if it is static. */
function propertyName(node: TSESTree.MemberExpression): string | null {
  if (!node.computed && node.property.type === 'Identifier') {
    return node.property.name;
  }
  if (
    node.property.type === 'Literal' &&
    typeof node.property.value === 'string'
  ) {
    return node.property.value;
  }
  return null;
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
        'Disallow direct `fetch`, `XMLHttpRequest`, `sendBeacon` and HTTP client libraries outside the shared fetcher.',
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
    /** True when `name` is not declared in code (only an implicit global). */
    const isGlobal = (node: TSESTree.Identifier) => {
      const variable = ASTUtils.findVariable(
        context.sourceCode.getScope(node),
        node,
      );
      return !variable || variable.defs.length === 0;
    };

    /** `name`, or `window.name` / `globalThis['name']` / ..., as the global. */
    const isGlobalRef = (node: TSESTree.Node, name: string): boolean => {
      if (node.type === 'Identifier') {
        return node.name === name && isGlobal(node);
      }
      return (
        node.type === 'MemberExpression' &&
        propertyName(node) === name &&
        node.object.type === 'Identifier' &&
        GLOBAL_OBJECTS.has(node.object.name) &&
        isGlobal(node.object)
      );
    };

    const isSendBeacon = (node: TSESTree.Node): boolean =>
      node.type === 'MemberExpression' &&
      propertyName(node) === 'sendBeacon' &&
      isGlobalRef(node.object, 'navigator');

    const checkSource = (
      node: TSESTree.Node,
      source: TSESTree.Node | null | undefined,
    ) => {
      if (
        source?.type === 'Literal' &&
        typeof source.value === 'string' &&
        isHttpClient(source.value)
      ) {
        context.report({
          node,
          messageId: 'httpClient',
          data: { name: source.value },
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
        } else if (isSendBeacon(node.callee)) {
          context.report({
            node,
            messageId: 'rawFetch',
            data: { name: 'navigator.sendBeacon' },
          });
        } else if (
          node.callee.type === 'Identifier' &&
          node.callee.name === 'require'
        ) {
          checkSource(node, node.arguments[0]);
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
        checkSource(node, node.source);
      },
      ExportNamedDeclaration(node) {
        checkSource(node, node.source);
      },
      ExportAllDeclaration(node) {
        checkSource(node, node.source);
      },
      ImportExpression(node) {
        checkSource(node, node.source);
      },
    };
  },
});
