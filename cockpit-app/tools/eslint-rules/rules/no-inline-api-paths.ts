import { basename } from 'node:path';
import { ESLintUtils, TSESTree } from '@typescript-eslint/utils';

// Available in ESLint configs as "@nx/workspace-no-inline-api-paths".
export const RULE_NAME = 'no-inline-api-paths';

/** Endpoint constant modules: the only files allowed to spell out API paths. */
const ENDPOINTS_FILE = 'endpoints.ts';
/**
 * An API path: `/api/...` at the start of the text, after the dev API origin
 * (`http://localhost:8000/api/...`) or after a Playwright route glob
 * (`**` + `/api/...`). Public links such as `https://api.parda.me/api/docs` are
 * pages, not calls, and stay allowed.
 */
const API_PATH = /^(?:https?:\/\/localhost(?::\d+)?|\*\*)?\/api\//;
const SCREAMING_SNAKE = /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/;

/** String literal types (OpenAPI's generated path map) are types, not paths. */
function isTypePosition(node: TSESTree.Node): boolean {
  const parent = node.parent;
  return (
    parent?.type === 'TSLiteralType' ||
    (parent?.type === 'TSPropertySignature' && parent.key === node)
  );
}

/**
 * API paths live in `endpoints.ts` modules as SCREAMING_SNAKE const objects
 * (docs/standards/frontend/components.md). A string or template literal that
 * starts an API path (see `API_PATH`) anywhere else is flagged.
 */
export const rule = ESLintUtils.RuleCreator(() => __filename)({
  name: RULE_NAME,
  meta: {
    type: 'problem',
    docs: {
      description:
        "Disallow '/api/...' path literals outside endpoints.ts modules, and require SCREAMING_SNAKE endpoint constants.",
    },
    schema: [],
    messages: {
      inlinePath:
        'Move this API path to an `endpoints.ts` constant (e.g. `HABITS_ENDPOINTS.LIST`) and import it.',
      constantName:
        'Endpoint constant `{{name}}` must be SCREAMING_SNAKE_CASE (e.g. `HABITS_ENDPOINTS`).',
    },
  },
  defaultOptions: [],
  create(context) {
    if (basename(context.filename) === ENDPOINTS_FILE) {
      return {
        'Program > VariableDeclaration > VariableDeclarator, Program > ExportNamedDeclaration > VariableDeclaration > VariableDeclarator'(
          node: TSESTree.VariableDeclarator,
        ) {
          if (
            node.id.type === 'Identifier' &&
            !SCREAMING_SNAKE.test(node.id.name)
          ) {
            context.report({
              node: node.id,
              messageId: 'constantName',
              data: { name: node.id.name },
            });
          }
        },
      };
    }

    return {
      Literal(node) {
        if (
          typeof node.value === 'string' &&
          API_PATH.test(node.value) &&
          !isTypePosition(node)
        ) {
          context.report({ node, messageId: 'inlinePath' });
        }
      },
      TemplateLiteral(node) {
        if (
          node.quasis.some((quasi) => API_PATH.test(quasi.value.cooked ?? ''))
        ) {
          context.report({ node, messageId: 'inlinePath' });
        }
      },
    };
  },
});
