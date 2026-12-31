import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as dataAccess from '@cockpit-app/year-goals-data-access';
import {
  createAverageGoalMock,
  createGoalMock,
  createStepsGoalMock,
} from '@cockpit-app/year-goals-data-access/testing';
import { GoalPage } from './GoalPage';

vi.mock('@cockpit-app/year-goals-data-access', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useYearGoals: vi.fn(),
  useGoalYears: vi.fn(() => ({ data: [] })),
  useYearGoalMutations: vi.fn(() => ({})),
}));

// recharts needs a real layout; the page's job is to hand it the right points.
vi.mock('@cockpit-app/year-goals-ui', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  LazyGoalMonthsChart: ({
    points,
    bestIndex,
    clockTarget,
  }: {
    points: { label: string; amount: number | null }[];
    bestIndex?: number;
    clockTarget?: number;
  }) => (
    <div
      data-testid="chart"
      data-best={bestIndex}
      data-clock-target={clockTarget}
    >
      {points.map((p) => `${p.label}=${p.amount ?? 'none'}`).join(',')}
    </div>
  ),
}));

function renderPage(goal: dataAccess.YearGoal) {
  vi.mocked(dataAccess.useYearGoals).mockReturnValue({
    data: [goal],
    isLoading: false,
  } as never);
  render(
    <MemoryRouter initialEntries={[`/goal/${goal.id}`]}>
      <Routes>
        <Route path="/goal/:id" element={<GoalPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('GoalPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 3, 15));
  });

  it('shows the best month, the table and the starting amount without floating-point noise', () => {
    renderPage(
      createGoalMock({
        months: [{ month: 1, amount: 0.1 + 0.2 }],
        total: 0.1 + 0.2,
        target: 1,
        starting_amount: 0.1 + 0.2,
        best_month: 1,
      }),
    );

    expect(screen.getByText(/Best month: January with 0\.3$/)).toBeVisible();
    expect(screen.getByText(/0\.3 of 1/)).toBeVisible();
    expect(screen.getByText(/Starting amount: 0\.3/)).toBeVisible();
    expect(screen.getByRole('cell', { name: '0.3 (best)' })).toBeVisible();
  });

  it('charts every month up to the current one, telling a missing month from zero', () => {
    renderPage(
      createGoalMock({
        months: [
          { month: 1, amount: 2 },
          { month: 3, amount: 0, note: 'Was ill' },
        ],
        total: 2,
        best_month: 1,
      }),
    );

    expect(screen.getByTestId('chart')).toHaveTextContent(
      'Jan=2,Feb=none,Mar=0,Apr=none',
    );
    expect(screen.getByTestId('chart')).toHaveAttribute('data-best', '0');
  });

  it('charts an average time of day around its target, and other averages by value', () => {
    const months = [{ month: 1, amount: 26 }];
    renderPage(createAverageGoalMock({ format: 'time', target: 0, months }));
    expect(screen.getByTestId('chart')).toHaveAttribute(
      'data-clock-target',
      '0',
    );
    expect(screen.getByText(/The line is the target, 0:00/)).toBeVisible();
    cleanup();

    renderPage(createAverageGoalMock({ months }));
    expect(screen.getByTestId('chart')).not.toHaveAttribute(
      'data-clock-target',
    );
  });

  it('names the best month and offers the months as a table', () => {
    renderPage(
      createGoalMock({
        months: [
          { month: 1, amount: 2 },
          { month: 2, amount: 5 },
        ],
        total: 7,
        best_month: 2,
      }),
    );

    expect(screen.getByText('Best month: February with 5')).toBeInTheDocument();
    expect(screen.getByRole('table')).toHaveTextContent('5 (best)');
    expect(screen.getByRole('table')).toHaveTextContent('No record');
  });

  it('shows the starting amount apart from the months', () => {
    renderPage(
      createGoalMock({
        starting_amount: 4,
        total: 6,
        months: [{ month: 1, amount: 2 }],
        best_month: 1,
      }),
    );

    expect(
      screen.getByText('Starting amount: 4, not part of any month.'),
    ).toBeInTheDocument();
  });

  it('lists the notes with their months', () => {
    renderPage(
      createGoalMock({
        months: [{ month: 2, amount: 1, note: 'Slow month' }],
        total: 1,
        best_month: 2,
      }),
    );

    expect(screen.getByRole('region', { name: 'Notes' })).toHaveTextContent(
      'February: Slow month',
    );
  });

  it('shows an empty state instead of a chart for a goal without records', () => {
    renderPage(createGoalMock());

    expect(screen.getByText('No months recorded yet')).toBeInTheDocument();
    expect(screen.queryByTestId('chart')).not.toBeInTheDocument();
  });

  it('says so when the goal is not in this year', () => {
    vi.mocked(dataAccess.useYearGoals).mockReturnValue({
      data: [],
      isLoading: false,
    } as never);
    render(
      <MemoryRouter initialEntries={['/goal/x']}>
        <Routes>
          <Route path="/goal/:id" element={<GoalPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Goal not found')).toBeInTheDocument();
  });

  it('shows in which month each step was done, in place of the chart', () => {
    renderPage(
      createStepsGoalMock({
        name: 'Holiday',
        steps: [
          { id: crypto.randomUUID(), name: 'Book a trip', done_month: 2 },
          { id: crypto.randomUUID(), name: 'Pack', done_month: null },
        ],
      }),
    );

    expect(screen.getByText('1 of 2 steps done in 2026.')).toBeVisible();
    expect(screen.getByText('Done in February')).toBeVisible();
    expect(screen.queryByTestId('chart')).not.toBeInTheDocument();
    expect(
      screen.queryByText('No months recorded yet'),
    ).not.toBeInTheDocument();
  });

  it('opens a goal of an earlier year and goes back to that year', () => {
    const goal = createGoalMock({ year: 2025, name: 'Old goal' });
    vi.mocked(dataAccess.useYearGoals).mockReturnValue({
      data: [goal],
      isLoading: false,
    } as never);
    render(
      <MemoryRouter initialEntries={[`/goal/${goal.id}?year=2025`]}>
        <Routes>
          <Route path="/goal/:id" element={<GoalPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(dataAccess.useYearGoals).toHaveBeenCalledWith(2025);
    expect(
      screen.getByRole('link', { name: 'Back to the year' }),
    ).toHaveAttribute('href', '/?year=2025');
  });
});
