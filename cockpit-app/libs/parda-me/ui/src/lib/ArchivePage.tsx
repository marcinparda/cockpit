import { formatMonthAndDay } from './shared/date';
import type { EntrySummary } from './shared/types';

export interface ArchivePageProps {
  heading: string;
  rss: { href: string; label: string };
  /** Newest first. */
  entries: EntrySummary[];
}

function groupByYear(entries: EntrySummary[]): [number, EntrySummary[]][] {
  const groups = new Map<number, EntrySummary[]>();
  for (const entry of entries) {
    const year = entry.pubDate.getUTCFullYear();
    groups.set(year, [...(groups.get(year) ?? []), entry]);
  }
  return [...groups].sort(([a], [b]) => b - a);
}

/** The blog and newsletter archives: entries grouped by year, newest first. */
export function ArchivePage({ heading, rss, entries }: ArchivePageProps) {
  return (
    <>
      <h1>{heading}</h1>
      <a href={rss.href}>{rss.label}</a>
      {/* `!`: in Tailwind 4 the prose element rules beat a plain margin utility. */}
      <hr className="mb-0!" />
      {groupByYear(entries).map(([year, yearEntries]) => (
        <div key={year} className="grid grid-flow-col grid-cols-4 border-b">
          <span className="py-2 font-bold">{year}</span>
          <div className="col-span-3">
            {yearEntries.map((entry) => (
              <div key={entry.href}>
                <hr className="m-0! first:hidden" />
                <a
                  href={entry.href}
                  className="not-prose flex justify-between gap-4 py-2 opacity-75 transition-all hover:opacity-100"
                >
                  <span>{entry.title}</span>
                  <span>{formatMonthAndDay(entry.pubDate)}</span>
                </a>
              </div>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
