import { render, screen, fireEvent } from '@testing-library/react';
import { vi, describe, it, expect } from 'vitest';
import '@testing-library/jest-dom';
import { toDateKey, addDays } from './utils/date';
import { FROZEN_COLOR, HeatmapCalendar, heatmapRange } from './HeatmapCalendar';

/** Cheap whole-heatmap cell query; role queries are slow in jsdom. */
const gridCells = () =>
  document.querySelectorAll(
    '[role="grid"][aria-label="Habit completion heatmap"] [role="gridcell"]',
  );

/** Days after today in the current Sun–Sat week are not rendered. */
const FUTURE_DAYS_THIS_WEEK = 6 - new Date().getDay();

describe('HeatmapCalendar', () => {
  it('renders correct number of cells for a 12-week range', () => {
    const entries = {};
    render(
      <HeatmapCalendar
        entries={entries}
        today={toDateKey(new Date())}
        color="#22c55e"
        weeks={12}
      />,
    );

    // 12 weeks × 7 days = 84 cells
    expect(gridCells()).toHaveLength(84 - FUTURE_DAYS_THIS_WEEK);
  });

  it('renders each cell as a shared Button', () => {
    render(
      <HeatmapCalendar
        entries={{}}
        today={toDateKey(new Date())}
        color="#22c55e"
        weeks={1}
      />,
    );
    for (const cell of gridCells()) {
      expect(cell).toHaveAttribute('data-slot', 'button');
    }
  });
});

describe('HeatmapCalendar states', () => {
  const today = toDateKey(new Date());
  const yesterday = addDays(today, -1);

  it('labels done / not done / unlogged distinctly', () => {
    render(
      <HeatmapCalendar
        today={today}
        entries={{ [today]: 'done', [yesterday]: 'notDone' }}
        color="#22c55e"
      />,
    );
    expect(
      screen.getByRole('gridcell', { name: `${today}: done` }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('gridcell', { name: `${yesterday}: not done` }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('gridcell', { name: `${addDays(today, -2)}: unlogged` }),
    ).toBeInTheDocument();
  });

  it('does not render days after today and reports clicks on past cells', () => {
    const onCellClick = vi.fn();
    render(
      <HeatmapCalendar
        today={today}
        entries={{}}
        color="#22c55e"
        onCellClick={onCellClick}
      />,
    );
    expect(
      screen.queryByRole('gridcell', {
        name: `${addDays(today, 1)}: unlogged`,
      }),
    ).toBeNull();
    expect(
      screen.getByRole('gridcell', { name: `${today}: unlogged` }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('gridcell', { name: `${yesterday}: unlogged` }),
    );
    expect(onCellClick).toHaveBeenCalledWith(yesterday, 'unlogged');
  });
});

describe('HeatmapCalendar frozen days', () => {
  it('shows frozen days in the freeze colour, disabled, with a legend entry', () => {
    const onCellClick = vi.fn();
    const key = toDateKey(new Date());
    render(
      <HeatmapCalendar
        today={key}
        entries={{ [key]: 'frozen' }}
        color="#22c55e"
        weeks={2}
        onCellClick={onCellClick}
      />,
    );
    const cell = screen.getByLabelText(`${key}: frozen`);
    expect(cell).toBeDisabled();
    expect(cell).toHaveStyle({ backgroundColor: FROZEN_COLOR });
    fireEvent.click(cell);
    expect(onCellClick).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Heatmap legend')).toHaveTextContent('Frozen');
  });
});

describe('heatmapRange', () => {
  it("spans whole weeks ending on this week's Saturday", () => {
    const { startDate, endDate } = heatmapRange(2, toDateKey(new Date()));
    const today = new Date();
    const saturday = toDateKey(
      new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() - today.getDay() + 6,
      ),
    );
    expect(endDate).toBe(saturday);
    expect(startDate).toBe(addDays(saturday, -13));
  });
});

describe('HeatmapCalendar today', () => {
  it('ends the grid with the week of the given today, not the device clock', () => {
    // 2026-12-17 is a Thursday: its week ends Saturday 2026-12-19.
    expect(heatmapRange(1, '2026-12-17')).toEqual({
      startDate: '2026-12-13',
      endDate: '2026-12-19',
    });
    render(
      <HeatmapCalendar
        entries={{}}
        today="2026-12-17"
        color="#22c55e"
        weeks={1}
      />,
    );
    expect(screen.getByLabelText('2026-12-17: unlogged')).toBeInTheDocument();
    expect(screen.queryByLabelText('2026-12-18: unlogged')).toBeNull();
  });
});
