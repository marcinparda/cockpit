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
});
