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

  it("prefixes every cross-habit key with habits.crossHabit(), so invalidating ['habits'] refreshes them", () => {
    const crossHabit = queryKeys.habits.crossHabit();
    expect(
      startsWith(queryKeys.habits.entriesByRange('a', 'b'), crossHabit),
    ).toBe(true);
    expect(startsWith(queryKeys.habits.freezes(), crossHabit)).toBe(true);
    expect(startsWith(queryKeys.habits.report('a', 'b'), crossHabit)).toBe(
      true,
    );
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

  it('gives every query its own cache entry', () => {
    const range = { startDate: 'a', endDate: 'b' };
    const keys = [
      queryKeys.user(),
      queryKeys.userPermissions(),
      queryKeys.userRoles(),
      queryKeys.dashboard.tiles(),
      queryKeys.cv.presetRegistry(),
      queryKeys.cv.storeData.all(),
      queryKeys.cv.storeData.preset('base'),
      queryKeys.store.prefixes(),
      queryKeys.store.categories('p'),
      queryKeys.store.keys('p', 'c'),
      queryKeys.store.entry('p', 'c', 'k'),
      queryKeys.habits.crossHabit(),
      queryKeys.habits.entriesByRange('a', 'b'),
      queryKeys.habits.freezes(),
      queryKeys.habits.report('a', 'b'),
      queryKeys.habits.habit.all(),
      queryKeys.habits.habit.detail('h1'),
      queryKeys.habits.habit.entries('h1', range),
      queryKeys.habits.habit.streak('h1'),
      queryKeys.yearGoals.all(),
      queryKeys.yearGoals.year(2026),
      queryKeys.yearGoals.categories(),
      queryKeys.yearGoals.years(),
      queryKeys.habits.categories(),
      queryKeys.habits.presets(),
      queryKeys.habits.settings(),
    ].map((key) => JSON.stringify(key));
    expect(new Set(keys).size).toBe(keys.length);
  });
});
