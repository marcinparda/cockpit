import { useSearchParams } from 'react-router-dom';
import { useGoalYears } from '@cockpit-app/year-goals-data-access';

const SELECT_CLASS =
  'border-input bg-background focus-visible:ring-ring h-11 rounded-md border px-3 text-base focus-visible:ring-2 focus-visible:outline-none';

/** The year of the page: `?year=` in the address, the current year when missing or not a year. */
export function useSelectedYear(): [number, (year: number) => void] {
  const [params, setParams] = useSearchParams();
  const current = new Date().getFullYear();
  const asked = Number(params.get('year'));
  const year = Number.isInteger(asked) && asked >= 2000 ? asked : current;
  const select = (next: number) =>
    setParams(next === current ? {} : { year: String(next) }, {
      replace: true,
    });
  return [year, select];
}

/** `?year=2025` for a link that keeps an earlier year open; nothing for the current year. */
export function yearQuery(year: number): string {
  return year === new Date().getFullYear() ? '' : `?year=${year}`;
}

/** Picks the year to look at: the current one, the next one and every year with goals. */
interface YearSwitcherProps {
  year: number;
  onChange: (year: number) => void;
}

export function YearSwitcher({ year, onChange }: YearSwitcherProps) {
  const { data: withGoals = [] } = useGoalYears();
  const current = new Date().getFullYear();
  const years = [...new Set([current + 1, current, year, ...withGoals])].sort(
    (a, b) => b - a,
  );
  return (
    <div className="flex items-center gap-2">
      <label htmlFor="year-switcher" className="text-sm font-medium">
        Year
      </label>
      <select
        id="year-switcher"
        value={year}
        onChange={(event) => onChange(Number(event.target.value))}
        className={SELECT_CLASS}
      >
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
    </div>
  );
}
