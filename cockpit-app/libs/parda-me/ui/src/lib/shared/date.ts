// Dates are formatted in UTC: frontmatter dates are UTC midnights, and the prerendered HTML must
// read the same as the page the browser hydrates, whatever the visitor's time zone.
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const pad = (value: number) => value.toString().padStart(2, '0');

/** `MM/DD`, as in the blog and newsletter archives. */
export const formatMonthAndDay = (date: Date) =>
  `${pad(date.getUTCMonth() + 1)}/${pad(date.getUTCDate())}`;

/** `YYYY/MM/DD`, as in the recent posts list. */
export const formatFullDate = (date: Date) =>
  `${date.getUTCFullYear()}/${formatMonthAndDay(date)}`;

/** `Mar 26 2023`, as above an article. */
export const formatArticleDate = (date: Date) =>
  `${MONTHS[date.getUTCMonth()]} ${pad(date.getUTCDate())} ${date.getUTCFullYear()}`;
