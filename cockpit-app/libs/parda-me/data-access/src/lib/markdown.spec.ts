import rehypeRaw from 'rehype-raw';
import rehypeStringify from 'rehype-stringify';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { renderMarkdown, rehypeMermaidThemes } from './markdown';

const imagesBaseUrl = '/content/posts/';

describe('renderMarkdown', () => {
  it('shouldHighlightCodeBlocksWithShikiGithubDark', async () => {
    const html = await renderMarkdown(
      '```ts\nconst answer: number = 42;\n```',
      { imagesBaseUrl },
    );

    expect(html).toContain('<pre class="shiki github-dark"');
    expect(html).toMatch(/<span style="color:#[0-9A-F]{6}">const<\/span>/i);
  });

  it('shouldStillHighlightCodeBlocksWithoutALanguage', async () => {
    const html = await renderMarkdown('```\nplain text\n```', {
      imagesBaseUrl,
    });

    expect(html).toContain('<pre class="shiki github-dark"');
  });

  it('shouldRenderMermaidToAnSvgImageAtBuildTime', async () => {
    const html = await renderMarkdown('```mermaid\ngraph LR\n  A --> B\n```', {
      imagesBaseUrl,
    });

    expect(html).toContain('src="data:image/svg+xml');
    expect(html).not.toContain('language-mermaid');
    expect(html).toContain('class="mermaid-light"');
    expect(html).toContain('class="mermaid-dark"');
    expect(html).not.toContain('<picture');
  });

  it('shouldSplitAMermaidPictureIntoALightAndADarkImage', async () => {
    const html = String(
      await unified()
        .use(remarkParse)
        .use(remarkRehype, { allowDangerousHtml: true })
        .use(rehypeRaw)
        .use(rehypeMermaidThemes)
        .use(rehypeStringify)
        .process(
          '<picture><source media="(prefers-color-scheme: dark)" srcset="data:dark"><img id="m" src="data:light" alt="d"></picture>',
        ),
    );

    expect(html).toMatch(/<img[^>]*src="data:light"[^>]*class="mermaid-light"/);
    expect(html).toMatch(/<img[^>]*src="data:dark"[^>]*class="mermaid-dark"/);
    expect(html).not.toContain('<picture');
  });

  it('shouldGiveHeadingsGithubStyleIds', async () => {
    const html = await renderMarkdown('## Component displaying data', {
      imagesBaseUrl,
    });

    expect(html).toContain(
      '<h2 id="component-displaying-data">Component displaying data</h2>',
    );
  });

  it('shouldPointRelativeImagesAtTheCollectionsPublicUrl', async () => {
    const html = await renderMarkdown(
      '![Alt](./images/pic.png) ![Remote](https://x.dev/a.png)',
      {
        imagesBaseUrl,
      },
    );

    expect(html).toContain('src="/content/posts/images/pic.png"');
    expect(html).toContain('src="https://x.dev/a.png"');
  });

  it('shouldKeepGfmTablesSmartQuotesAndRawHtml', async () => {
    const html = await renderMarkdown(
      '| a |\n| - |\n| 1 |\n\n"quoted"\n\n<details><summary>More</summary>Hidden</details>',
      { imagesBaseUrl },
    );

    expect(html).toContain('<table>');
    expect(html).toContain('“quoted”');
    expect(html).toContain('<details><summary>More</summary>Hidden</details>');
  });
});
