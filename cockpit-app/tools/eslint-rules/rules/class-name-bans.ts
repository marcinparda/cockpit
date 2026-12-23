import { ESLintUtils, TSESTree } from '@typescript-eslint/utils';

// Available in ESLint configs as "@nx/workspace-class-name-bans".
export const RULE_NAME = 'class-name-bans';

/** Functions whose string arguments are class lists. */
const CLASS_HELPERS = new Set(['cn', 'cva', 'clsx', 'twMerge', 'classNames']);

/** Utilities that colour a surface or line: light-only when white or a light shade. */
const SURFACE_PROPERTIES =
  '(?:bg|border|border-[xytrblse]|ring|divide|outline|fill|stroke|from|via|to)';
/** Utilities that colour text: light-only when black or a dark shade. */
const TEXT_PROPERTIES = '(?:text|decoration|placeholder|caret|accent)';
const PALETTE =
  '(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)';
/** `bg-white`, `border-gray-200`: a light fixed colour, opaque (an alpha overlay works on both themes). */
const LIGHT_SURFACE = new RegExp(
  `^(${SURFACE_PROPERTIES})-(?:white|${PALETTE}-(?:50|100|200|300))$`,
);
/** `text-black`, `text-slate-900`: a dark fixed colour. */
const DARK_TEXT = new RegExp(
  `^(${TEXT_PROPERTIES})-(?:black|${PALETTE}-(?:700|800|900|950))$`,
);

/** `parda.me` keeps Tailwind palette colours with `dark:` variants of its own. */
function isPardaMe(filename: string): boolean {
  return /\/(apps|libs)\/parda-me[/-]/.test(filename.replace(/\\/g, '/'));
}

function isHelperName(callee: TSESTree.Node): boolean {
  return callee.type === 'Identifier' && CLASS_HELPERS.has(callee.name);
}

/** The `className`/`class` attribute or class helper call a string sits in, if any. */
function classListRoot(node: TSESTree.Node): TSESTree.Node | null {
  for (let n: TSESTree.Node | undefined = node.parent; n; n = n.parent) {
    if (n.type === 'JSXAttribute') {
      return n.name.type === 'JSXIdentifier' &&
        (n.name.name === 'className' || n.name.name === 'class')
        ? n
        : null;
    }
    if (n.type === 'CallExpression' && isHelperName(n.callee)) return n;
    if (
      n.type === 'FunctionDeclaration' ||
      n.type === 'ArrowFunctionExpression' ||
      n.type === 'FunctionExpression'
    ) {
      return null;
    }
  }
  return null;
}

/** The utility of a class token, without variants (`md:hover:-mt-2` gives `mt-2`). */
function utilityOf(token: string): string {
  const base = token.split(':').pop() ?? token;
  return base.replace(/^[!-]+/, '').replace(/!$/, '');
}

/** Values of the text and border utilities that set no colour. */
const NOT_A_COLOR =
  /^(?:xs|sm|base|lg|\d?xl|left|center|right|justify|start|end|wrap|nowrap|balance|pretty|ellipsis|clip|\d+|solid|dashed|dotted|double|hidden|none|collapse|separate|spacing.*)$/;

/** True when `utility` sets a colour with the same property (`border-x` counts as `border`). */
function isColorOf(utility: string, property: string): boolean {
  const base = property.replace(/^border-[xytrblse]$/, 'border');
  const prefix = `${base}-`;
  if (!utility.startsWith(prefix)) return false;
  const value = utility.slice(prefix.length).replace(/^[xytrblse]-/, '');
  return !NOT_A_COLOR.test(value);
}

function variantsOf(token: string): string[] {
  return token.split(':').slice(0, -1);
}

/**
 * Tailwind class bans (docs/standards/frontend/components.md, "Stack With Gap,
 * Not Space" and "Dark Mode"; responsive.md for `break-all`):
 * `space-y-*`, `break-all`, and fixed colours with no `dark:` twin.
 */
export const rule = ESLintUtils.RuleCreator(() => __filename)({
  name: RULE_NAME,
  meta: {
    type: 'problem',
    docs: {
      description:
        'Ban `space-y-*`, `break-all` and light-only colours without a dark variant in class lists.',
    },
    schema: [],
    messages: {
      spaceY:
        'Stack with `flex flex-col gap-*`, not `{{token}}`: margins animate when a child appears later.',
      breakAll:
        'Use `wrap-break-word`, not `break-all`: it also splits text that would fit on its line.',
      lightOnly:
        '`{{token}}` is a light-only colour: use a theme token that swaps under `.dark`, or add a `dark:` variant.',
    },
  },
  defaultOptions: [],
  create(context) {
    const checkColors = !isPardaMe(context.filename);

    const check = (node: TSESTree.Node, root: TSESTree.Node, text: string) => {
      const tokens = text.split(/\s+/).filter(Boolean);
      // The dark twin may sit in another string of the same class list.
      const darkAny = context.sourceCode
        .getText(root)
        .split(/[\s'"`]+/)
        .filter((t) => variantsOf(t).includes('dark'));
      for (const token of tokens) {
        const utility = utilityOf(token);
        if (utility.startsWith('space-y-')) {
          context.report({ node, messageId: 'spaceY', data: { token } });
        } else if (utility === 'break-all') {
          context.report({ node, messageId: 'breakAll', data: { token } });
        } else if (checkColors && !variantsOf(token).includes('dark')) {
          const property = (LIGHT_SURFACE.exec(utility) ??
            DARK_TEXT.exec(utility))?.[1];
          if (
            property &&
            !darkAny.some((t) => isColorOf(utilityOf(t), property))
          ) {
            context.report({ node, messageId: 'lightOnly', data: { token } });
          }
        }
      }
    };

    return {
      Literal(node) {
        const root = typeof node.value === 'string' && classListRoot(node);
        if (root) check(node, root, String(node.value));
      },
      TemplateElement(node) {
        const root = classListRoot(node);
        if (root) check(node, root, node.value.cooked ?? node.value.raw);
      },
    };
  },
});
