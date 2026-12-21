import rehypeShiki from '@shikijs/rehype';
import type { Element, Root } from 'hast';
import rehypeMermaid from 'rehype-mermaid';
import rehypeRaw from 'rehype-raw';
import rehypeSlug from 'rehype-slug';
import rehypeStringify from 'rehype-stringify';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import remarkSmartypants from 'remark-smartypants';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';

export interface RenderMarkdownOptions {
  /** Public URL of the collection folder that relative image paths (`./images/a.png`) resolve against. */
  imagesBaseUrl: string;
}

function rehypeImagesBaseUrl({ imagesBaseUrl }: RenderMarkdownOptions) {
  return (tree: Root) => {
    visit(tree, 'element', (node: Element) => {
      const src = node.properties['src'];
      if (
        node.tagName === 'img' &&
        typeof src === 'string' &&
        src.startsWith('./')
      ) {
        node.properties['src'] = imagesBaseUrl + src.slice(2);
      }
    });
  };
}

/**
 * rehype-mermaid's `<picture>` swaps to the dark SVG on `prefers-color-scheme` alone, which the
 * site's theme toggle cannot override. Two plain images (`mermaid-light`, `mermaid-dark`) let the
 * stylesheet show the one that matches the active theme.
 */
export function rehypeMermaidThemes() {
  return (tree: Root) => {
    visit(tree, 'element', (node: Element, index, parent) => {
      if (node.tagName !== 'picture' || !parent || index === undefined) return;
      const source = node.children.find(
        (child): child is Element =>
          child.type === 'element' && child.tagName === 'source',
      );
      const img = node.children.find(
        (child): child is Element =>
          child.type === 'element' && child.tagName === 'img',
      );
      // rehype-mermaid writes the lowercase `srcset` key; hast's own spelling is `srcSet`.
      const dark = source?.properties['srcSet'] ?? source?.properties['srcset'];
      if (!img || typeof dark !== 'string') return;
      const light: Element = {
        ...img,
        properties: { ...img.properties, className: ['mermaid-light'] },
      };
      const darkImg: Element = {
        ...img,
        properties: {
          ...img.properties,
          id: undefined,
          src: dark,
          className: ['mermaid-dark'],
        },
      };
      parent.children.splice(index, 1, light, darkImg);
      return index + 2;
    });
  };
}

/**
 * Markdown to HTML the way the Astro site rendered it: GFM, smart quotes, raw HTML, GitHub-style
 * heading ids, Mermaid diagrams as SVG images (rendered in a headless Chromium at build time, with
 * a dark variant) and Shiki's `github-dark` code highlighting.
 */
export async function renderMarkdown(
  markdown: string,
  options: RenderMarkdownOptions,
): Promise<string> {
  const file = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkSmartypants)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeRaw)
    .use(rehypeSlug)
    .use(rehypeMermaid, { strategy: 'img-svg', dark: true })
    .use(rehypeMermaidThemes)
    .use(rehypeShiki, {
      theme: 'github-dark',
      // Without `langs`, the first highlight loads every bundled grammar (seconds locally, past
      // the test timeout on a busy CI runner). Load only the languages a post actually uses.
      langs: [],
      lazy: true,
      defaultLanguage: 'plaintext',
      fallbackLanguage: 'plaintext',
    })
    .use(rehypeImagesBaseUrl, options)
    .use(rehypeStringify)
    .process(markdown);
  return String(file);
}
