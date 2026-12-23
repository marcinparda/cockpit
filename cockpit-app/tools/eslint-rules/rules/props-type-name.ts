import { ESLintUtils, TSESTree } from '@typescript-eslint/utils';

// Available in ESLint configs as "@nx/workspace-props-type-name".
export const RULE_NAME = 'props-type-name';

const COMPONENT_NAME = /^[A-Z][A-Za-z0-9]*$/;

/** Every type name a type annotation mentions: `Props<XProps>` gives both. */
function referencedNames(node: TSESTree.Node, names: string[] = []): string[] {
  switch (node.type) {
    case 'TSTypeReference':
      if (node.typeName.type === 'Identifier') names.push(node.typeName.name);
      node.typeArguments?.params.forEach((p) => referencedNames(p, names));
      break;
    case 'TSIntersectionType':
    case 'TSUnionType':
      node.types.forEach((t) => referencedNames(t, names));
      break;
    default:
      break;
  }
  return names;
}

/**
 * A component's props type is an interface named `<Name>Props`
 * (docs/standards/frontend/components.md, "Named Function Declarations").
 */
export const rule = ESLintUtils.RuleCreator(() => __filename)({
  name: RULE_NAME,
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Require a component props type to be named `<ComponentName>Props`.',
    },
    schema: [],
    messages: {
      propsName:
        'Name the props type of `{{component}}` `{{component}}Props`, not `{{actual}}`.',
      inlineProps:
        'Declare the props of `{{component}}` as `interface {{component}}Props`, not an inline type.',
    },
  },
  defaultOptions: [],
  create(context) {
    if (
      !context.filename.endsWith('.tsx') ||
      /\.spec\.tsx$/.test(context.filename)
    )
      return {};

    /** Types declared in this file or imported by relative path: the app's own. */
    const ownTypes = new Set<string>();

    const pending: Array<() => void> = [];

    const check = (
      name: string,
      param: TSESTree.Parameter | undefined,
      reportNode: TSESTree.Node,
    ) => {
      if (!COMPONENT_NAME.test(name) || !param) return;
      if (param.type !== 'ObjectPattern' && param.type !== 'Identifier') return;
      const annotation = param.typeAnnotation?.typeAnnotation;
      if (!annotation) return;
      if (annotation.type === 'TSTypeLiteral') {
        context.report({
          node: reportNode,
          messageId: 'inlineProps',
          data: { component: name },
        });
        return;
      }
      // Declarations may follow the component, so judge once the file is read.
      pending.push(() => {
        const names = referencedNames(annotation).filter((n) =>
          ownTypes.has(n),
        );
        if (names.length === 0 || names.includes(`${name}Props`)) return;
        context.report({
          node: reportNode,
          messageId: 'propsName',
          data: { component: name, actual: names[0] },
        });
      });
    };

    return {
      'Program:exit'() {
        pending.forEach((run) => run());
      },
      TSInterfaceDeclaration(node) {
        ownTypes.add(node.id.name);
      },
      TSTypeAliasDeclaration(node) {
        ownTypes.add(node.id.name);
      },
      ImportDeclaration(node) {
        if (typeof node.source.value !== 'string') return;
        if (!node.source.value.startsWith('.')) return;
        node.specifiers.forEach((s) => ownTypes.add(s.local.name));
      },
      FunctionDeclaration(node) {
        if (node.id) check(node.id.name, node.params[0], node.id);
      },
      VariableDeclarator(node) {
        if (
          node.id.type === 'Identifier' &&
          node.init &&
          (node.init.type === 'ArrowFunctionExpression' ||
            node.init.type === 'FunctionExpression')
        ) {
          check(node.id.name, node.init.params[0], node.id);
        }
      },
    };
  },
});
