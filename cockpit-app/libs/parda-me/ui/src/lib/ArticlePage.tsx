import { formatArticleDate } from './shared/date';

export interface ArticlePageProps {
  title: string;
  pubDate: Date;
  /** The article body, rendered from Markdown at build time. */
  html: string;
}

/** One post or newsletter. */
export function ArticlePage({ title, pubDate, html }: ArticlePageProps) {
  return (
    <div className="grid">
      <p>{formatArticleDate(pubDate)}</p>
      <h1>{title}</h1>
      {/* Build-time HTML from the site's own Markdown, not user input. */}
      <div className="contents" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}
