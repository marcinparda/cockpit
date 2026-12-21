import { ESLintUtils, TSESLint, TSESTree } from '@typescript-eslint/utils';

// Available in ESLint configs as "@nx/workspace-query-keys-from-registry".
export const RULE_NAME = 'query-keys-from-registry';

const REGISTRY = 'queryKeys';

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

function isImported(scope: TSESLint.Scope.Scope, name: string): boolean {
  let current: TSESLint.Scope.Scope | null = scope;
  while (current) {
    const variable = current.set.get(name);
    if (variable)
      return variable.defs.some((def) => def.type === 'ImportBinding');
    current = current.upper;
  }
  return false;
}

function isQueryKeyProperty(node: TSESTree.Property): boolean {
  if (node.computed) return false;
  return (
    (node.key.type === 'Identifier' && node.key.name === 'queryKey') ||
    (node.key.type === 'Literal' && node.key.value === 'queryKey')
  );
}

/**
 * Every TanStack `queryKey` comes from the central `queryKeys` registry of
 * @cockpit-app/shared-react-data-access (docs/standards/frontend/components.md),
 * so invalidations and queries can't drift apart.
 */
export const rule = ESLintUtils.RuleCreator(() => __filename)({
  name: RULE_NAME,
  meta: {
    type: 'problem',
    docs: {
      description:
        'Require TanStack `queryKey` values to come from the imported `queryKeys` registry.',
    },
    schema: [],
    messages: {
      notFromRegistry:
        'Build this query key with the imported `queryKeys` registry (@cockpit-app/shared-react-data-access), e.g. `queryKeys.habits.list()`.',
    },
  },
  defaultOptions: [],
  create(context) {
    return {
      'ObjectExpression > Property'(node: TSESTree.Property) {
        if (!isQueryKeyProperty(node)) return;
        const root = rootIdentifier(node.value);
        const fromRegistry =
          root !== null &&
          root !== node.value &&
          root.name === REGISTRY &&
          isImported(context.sourceCode.getScope(root), REGISTRY);
        if (!fromRegistry) {
          context.report({ node: node.value, messageId: 'notFromRegistry' });
        }
      },
    };
  },
});
