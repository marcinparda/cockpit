import type { EntrySummary } from './types';

export interface EntryLinkProps {
  entry: EntrySummary;
  /** The entry's date as the list shows it. */
  date: string;
}

/**
 * One row of an entry list: a divider, then the title and date. The divider is hidden when it is
 * its parent's first child, so a caller that wraps each row in its own element shows none.
 */
export function EntryLink({ entry, date }: EntryLinkProps) {
  return (
    <>
      {/* `!`: in Tailwind 4 the prose element rules beat a plain margin utility. */}
      <hr className="m-0! first:hidden" />
      <a
        href={entry.href}
        className="not-prose flex justify-between gap-4 py-2 opacity-75 transition-all hover:opacity-100"
      >
        <span>{entry.title}</span>
        <span>{date}</span>
      </a>
    </>
  );
}
