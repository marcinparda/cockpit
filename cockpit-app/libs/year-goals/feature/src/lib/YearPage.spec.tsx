import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as dataAccess from '@cockpit-app/year-goals-data-access';
import {
  createAverageGoalMock,
  createGoalMock,
  createMonthlyGoalMock,
} from '@cockpit-app/year-goals-data-access/testing';
import { YearPage } from './YearPage';

vi.mock('@cockpit-app/year-goals-data-access', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useYearGoals: vi.fn(),
  useYearGoalMutations: vi.fn(),
}));

const changeProgress = { mutate: vi.fn() };

function mockGoals(goals: dataAccess.YearGoal[], isLoading = false) {
  vi.mocked(dataAccess.useYearGoals).mockReturnValue({
    data: goals,
    isLoading,
  } as never);
}

function renderPage() {
  render(
    <MemoryRouter>
      <YearPage />
    </MemoryRouter>,
  );
}

describe('YearPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 2, 15));
    vi.mocked(dataAccess.useYearGoalMutations).mockReturnValue({
      changeProgress,
    } as never);
  });

  it('shows an empty state that leads to Plan the year', () => {
    mockGoals([]);
    renderPage();

    expect(screen.getByRole('heading', { name: 'Year' })).toBeInTheDocument();
    expect(screen.getByText('No goals yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Plan the year' })).toHaveAttribute(
      'href',
      '/plan',
    );
  });

  it('asks for the goals of the current year', () => {
    mockGoals([]);
    renderPage();

    expect(dataAccess.useYearGoals).toHaveBeenCalledWith(2026);
  });

  it('shows a card per goal with its progress, grouped by category', () => {
    mockGoals([
      createGoalMock({
        name: 'Films',
        total: 14,
        target: 30,
        category_name: 'Culture',
      }),
      createGoalMock({ name: 'Run', total: 1, target: 5 }),
    ]);
    renderPage();

    const culture = screen.getByRole('region', { name: 'Culture' });
    expect(
      within(culture).getByRole('img', { name: '14 of 30' }),
    ).toBeVisible();
    expect(within(culture).getByText('16 to go')).toBeVisible();
    expect(
      within(screen.getByRole('region', { name: 'Other goals' })).getByText(
        'Run',
      ),
    ).toBeVisible();
    expect(screen.getByText(/0 of 2 goals reached/)).toBeVisible();
  });

  it('shows a goal that reached its target as achieved', () => {
    mockGoals([
      createGoalMock({ name: 'Films', total: 30, target: 30, achieved: true }),
    ]);
    renderPage();

    expect(screen.getByText('Achieved')).toBeVisible();
    expect(screen.getByText(/1 of 1 goals reached/)).toBeVisible();
  });

  it('adds one with +1', () => {
    const goal = createGoalMock({ name: 'Films' });
    mockGoals([goal]);
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: '+1 Films' }));

    expect(changeProgress.mutate).toHaveBeenCalledWith({
      id: goal.id,
      delta: 1,
    });
  });

  it('undoes a tap only when this month has progress', () => {
    const goal = createGoalMock({
      name: 'Films',
      total: 1,
      months: [{ month: 3, amount: 1 }],
    });
    const untouched = createGoalMock({
      name: 'Books',
      months: [{ month: 2, amount: 4 }],
    });
    mockGoals([goal, untouched]);
    renderPage();

    expect(
      screen.getByRole('button', { name: 'Undo +1 Books' }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Undo +1 Films' }));

    expect(changeProgress.mutate).toHaveBeenCalledWith({
      id: goal.id,
      delta: -1,
    });
  });

  it('shows a loading state while the goals load', () => {
    mockGoals([], true);
    renderPage();

    expect(screen.getByRole('status', { name: 'Loading' })).toBeVisible();
  });

  describe('monthly goals and averages', () => {
    it("shows this month's value next to the target and the successful months", () => {
      mockGoals([
        createAverageGoalMock({
          months: [{ month: 3, amount: 50 }],
          current_value: 50,
          successful_months: 1,
          months_total: 10,
        }),
      ]);
      renderPage();

      const card = within(screen.getByRole('article', { name: 'YouTube' }));
      expect(card.getByText('50m')).toBeInTheDocument();
      expect(card.getByText(/target at most 1h/)).toBeInTheDocument();
      expect(card.getByText('1 of 10 months')).toBeInTheDocument();
    });

    it('has no +1 on an average, and +1 on a monthly goal', () => {
      mockGoals([createAverageGoalMock(), createMonthlyGoalMock()]);
      renderPage();

      expect(
        screen.queryByRole('button', { name: '+1 YouTube' }),
      ).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: '+1 Workouts' }));
      expect(changeProgress.mutate).toHaveBeenCalledWith({
        id: expect.any(String),
        delta: 1,
      });
    });

    it("doesn't count them among the goals reached", () => {
      mockGoals([createMonthlyGoalMock()]);
      renderPage();

      expect(screen.queryByText(/goals reached/)).not.toBeInTheDocument();
    });
  });
});
