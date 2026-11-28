import { describe, it, expect } from 'vitest';
import { groupByCategory } from './groupByCategory';

const habit = (id: string, category?: [string, string]) => ({
  id,
  category_id: category?.[0] ?? null,
  category_name: category?.[1],
});

const habits = [
  habit('a', ['c-work', 'Work']),
  habit('b'),
  habit('c', ['c-health', 'Health']),
  habit('d', ['c-work', 'Work']),
];

const summary = (groups: ReturnType<typeof groupByCategory>) =>
  groups.map((g) => [g.categoryName, g.habits.map((h) => h.id)]);

describe('groupByCategory', () => {
  it('keeps list order and puts Uncategorized last', () => {
    expect(summary(groupByCategory(habits, 'list'))).toEqual([
      ['Work', ['a', 'd']],
      ['Health', ['c']],
      ['Uncategorized', ['b']],
    ]);
  });

  it('sorts named categories alphabetically, Uncategorized last', () => {
    expect(summary(groupByCategory(habits, 'alphabetical'))).toEqual([
      ['Health', ['c']],
      ['Work', ['a', 'd']],
      ['Uncategorized', ['b']],
    ]);
  });

  it('keeps the category id, null for Uncategorized', () => {
    const groups = groupByCategory(habits, 'list');
    expect(groups.map((g) => g.categoryId)).toEqual([
      'c-work',
      'c-health',
      null,
    ]);
  });
});
