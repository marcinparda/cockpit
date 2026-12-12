import { formatArticleDate, formatFullDate, formatMonthAndDay } from './date';

const date = new Date('2023-03-06T00:00:00Z');

describe('date formatting', () => {
  it('shouldFormatInUtcWithZeroPadding', () => {
    expect(formatMonthAndDay(date)).toBe('03/06');
    expect(formatFullDate(date)).toBe('2023/03/06');
    expect(formatArticleDate(date)).toBe('Mar 06 2023');
  });
});
