import { queryKeys } from './queryKeys';

/** TanStack matches `invalidateQueries({ queryKey: prefix })` by array prefix. */
function startsWith(key: readonly unknown[], prefix: readonly unknown[]) {
  return prefix.every((part, i) => key[i] === part);
}

describe('queryKeys', () => {
  it('gives the session queries distinct keys', () => {
    const keys = [
      queryKeys.user(),
      queryKeys.userPermissions(),
      queryKeys.userRoles(),
    ].map((key) => JSON.stringify(key));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("prefixes every cross-habit key with habits.all(), so invalidating ['habits'] refreshes them", () => {
    const all = queryKeys.habits.all();
    expect(startsWith(queryKeys.habits.entriesByRange('a', 'b'), all)).toBe(
      true,
    );
    expect(startsWith(queryKeys.habits.freezes(), all)).toBe(true);
    expect(startsWith(queryKeys.habits.report('a', 'b'), all)).toBe(true);
  });

  it("prefixes every one-habit key with that habit's detail key", () => {
    const detail = queryKeys.habits.habit.detail('h1');
    const range = { startDate: 'a', endDate: 'b' };
    expect(startsWith(detail, queryKeys.habits.habit.all())).toBe(true);
    expect(
      startsWith(queryKeys.habits.habit.entries('h1', range), detail),
    ).toBe(true);
    expect(startsWith(queryKeys.habits.habit.streak('h1'), detail)).toBe(true);
  });

  it("prefixes a preset's CV data with cv.storeData.all()", () => {
    expect(
      startsWith(
        queryKeys.cv.storeData.preset('base'),
        queryKeys.cv.storeData.all(),
      ),
    ).toBe(true);
  });

  it('nests store keys from prefix down to entry', () => {
    expect(queryKeys.store.entry('p', 'c', 'k')).toEqual([
      'store',
      'entry',
      'p',
      'c',
      'k',
    ]);
    expect(queryKeys.store.keys('p', 'c')).toEqual(['store', 'keys', 'p', 'c']);
  });

  it('keeps every key value, so cached data and invalidations still match', () => {
    const range = { startDate: 'a', endDate: 'b' };
    expect([
      queryKeys.user(),
      queryKeys.userPermissions(),
      queryKeys.userRoles(),
      queryKeys.dashboard.tiles(),
      queryKeys.cv.presetRegistry(),
      queryKeys.cv.storeData.all(),
      queryKeys.cv.storeData.preset('base'),
      queryKeys.store.prefixes(),
      queryKeys.store.categories('p'),
      queryKeys.habits.all(),
      queryKeys.habits.entriesByRange('a', 'b'),
      queryKeys.habits.freezes(),
      queryKeys.habits.report('a', 'b'),
      queryKeys.habits.habit.all(),
      queryKeys.habits.habit.detail('h1'),
      queryKeys.habits.habit.entries('h1', range),
      queryKeys.habits.habit.streak('h1'),
      queryKeys.habits.categories(),
      queryKeys.habits.presets(),
      queryKeys.habits.settings(),
    ]).toEqual([
      ['user'],
      ['userPermissions'],
      ['userRoles'],
      ['dashboard', 'tiles'],
      ['cv-presets-registry'],
      ['cv-store-data'],
      ['cv-store-data', 'base'],
      ['store', 'prefixes'],
      ['store', 'categories', 'p'],
      ['habits'],
      ['habits', 'entries', 'a', 'b'],
      ['habits', 'freezes'],
      ['habits', 'report', 'a', 'b'],
      ['habit'],
      ['habit', 'h1'],
      ['habit', 'h1', 'entries', range],
      ['habit', 'h1', 'streak'],
      ['categories'],
      ['presets'],
      ['settings'],
    ]);
  });
});
