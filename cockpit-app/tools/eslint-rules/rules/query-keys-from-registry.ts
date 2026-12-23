import { ASTUtils, ESLintUtils, TSESTree } from '@typescript-eslint/utils';

// Available in ESLint configs as "@nx/workspace-query-keys-from-registry".
export const RULE_NAME = 'query-keys-from-registry';

const REGISTRY = 'queryKeys';
const REGISTRY_PACKAGE = '@cockpit-app/shared-react-data-access';
/** Inside shared-react-data-access itself the registry is imported by relative path. */
const REGISTRY_LIB = '/libs/shared/data-access/react/';
const REGISTRY_RELATIVE = /^\.{1,2}\/(?:.*\/)?queryKeys$/;
/** QueryClient methods that take a query key as their first argument. */
const KEY_FIRST_METHODS = new Set([
  'getQueryData',
  'getQueryState',
  'setQueryData',
]);

/** The identifier at the root of `a.b(c).d(e)`, if any. */
function rootIdentifier(node: TSESTree.Node): TSESTree.Identifier | null {
  let current: TSESTree.Node = node;
  for (;;) {
    if (current.type === 'Identifier') return current;
    if (current.type === 'MemberExpression') current = current.object;
    else if (current.type === 'CallExpression') current = current.callee;
    else if (current.type === 'TSAsExpression') current = current.expression;
    else return null;
  }
}

function isQueryKeyProperty(node: TSESTree.Property): boolean {
  if (node.computed) return false;
  return (
    (node.key.type === 'Identifier' && node.key.name === 'queryKey') ||
    (node.key.type === 'Literal' && node.key.value === 'queryKey')
  );
}

/**
 * Every TanStack query key comes from the central `queryKeys` registry of
 * @cockpit-app/shared-react-data-access (docs/standards/frontend/components.md),
 * so invalidations and queries can't drift apart. Checks `queryKey:` options and
 * the key argument of `getQueryData`/`getQueryState`/`setQueryData`.
 */
export const rule = ESLintUtils.RuleCreator(() => __filename)({
  name: RULE_NAME,
  meta: {
    type: 'problem',
    docs: {
      description:
        'Require TanStack query keys to come from the `queryKeys` registry of @cockpit-app/shared-react-data-access.',
    },
    schema: [],
    messages: {
      notFromRegistry:
        'Build this query key with `queryKeys` from @cockpit-app/shared-react-data-access, e.g. `queryKeys.habits.habit.detail(id)`.',
    },
  },
  defaultOptions: [],
  create(context) {
    const inRegistryLib = context.filename
      .replaceAll('\\', '/')
      .includes(REGISTRY_LIB);
    const isRegistryImport = (identifier: TSESTree.Identifier): boolean => {
      const variable = ASTUtils.findVariable(
        context.sourceCode.getScope(identifier),
        identifier,
      );
      return (
        variable?.defs.some(
          (def) =>
            def.type === 'ImportBinding' &&
            def.parent.type === 'ImportDeclaration' &&
            (def.parent.source.value === REGISTRY_PACKAGE ||
              (inRegistryLib &&
                REGISTRY_RELATIVE.test(def.parent.source.value))),
        ) ?? false
      );
    };

    const check = (key: TSESTree.Node) => {
      const root = rootIdentifier(key);
      const fromRegistry =
        root !== null &&
        root !== key &&
        root.name === REGISTRY &&
        isRegistryImport(root);
      if (!fromRegistry) {
        context.report({ node: key, messageId: 'notFromRegistry' });
      }
    };

    return {
      'ObjectExpression > Property'(node: TSESTree.Property) {
        if (isQueryKeyProperty(node)) check(node.value);
      },
      CallExpression(node) {
        const [key] = node.arguments;
        if (
          key &&
          key.type !== 'SpreadElement' &&
          node.callee.type === 'MemberExpression' &&
          !node.callee.computed &&
          node.callee.property.type === 'Identifier' &&
          KEY_FIRST_METHODS.has(node.callee.property.name)
        ) {
          check(key);
        }
      },
    };
  },
});
