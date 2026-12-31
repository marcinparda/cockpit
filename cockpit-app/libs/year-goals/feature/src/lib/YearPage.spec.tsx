import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as dataAccess from '@cockpit-app/year-goals-data-access';
import {
  createAverageGoalMock,
  createGoalMock,
  createMonthlyGoalMock,
  createStepsGoalMock,
} from '@cockpit-app/year-goals-data-access/testing';
import { YearPage } from './YearPage';

vi.mock('@cockpit-app/year-goals-data-access', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useYearGoals: vi.fn(),
  useGoalYears: vi.fn(() => ({ data: [] })),
  useYearGoalMutations: vi.fn(),
}));

const changeProgress = { mutate: vi.fn() };
const changeStep = { mutate: vi.fn() };
const takeBackGoal = { mutate: vi.fn() };

function mockGoals(goals: dataAccess.YearGoal[], isLoading = false) {
  vi.mocked(dataAccess.useYearGoals).mockReturnValue({
    data: goals,
    isLoading,
  } as never);
}

function renderPage(entry = '/') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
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
      changeStep,
      takeBackGoal,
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

  it('shows totals without floating-point noise', () => {
    mockGoals([
      createGoalMock({
        name: 'Saved',
        total: 0.1 + 0.2,
        target: 1,
        category_name: 'Money',
      }),
    ]);
    renderPage();

    const money = screen.getByRole('region', { name: 'Money' });
    expect(within(money).getByRole('img', { name: '0.3 of 1' })).toBeVisible();
    expect(within(money).getByText('0.7 to go')).toBeVisible();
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

  it('says how far behind the plan a counter is and what is enough a month', () => {
    mockGoals([
      createGoalMock({
        name: 'Films',
        pace: { expected: 3, difference: -3, needed_per_month: 3 },
      }),
    ]);
    renderPage();

    expect(
      screen.getByText(
        '3 behind the plan. 3 a month is enough to finish in time',
      ),
    ).toBeVisible();
  });

  it('marks goals without progress with a skull', () => {
    mockGoals([
      createGoalMock({ name: 'Films', no_progress: true }),
      createGoalMock({ name: 'Run' }),
    ]);
    renderPage();

    expect(screen.getAllByRole('img', { name: 'No progress' })).toHaveLength(1);
  });

  it('shows a past goal as not achieved, without Pace', () => {
    mockGoals([createGoalMock({ name: 'Films', not_achieved: true })]);
    renderPage();

    expect(screen.getByText('Not achieved')).toBeVisible();
  });

  it('lists dropped goals apart from the active ones, without a card, and takes one back', () => {
    const dropped = createGoalMock({
      name: 'Films',
      dropped: true,
      drop_reason: 'No time',
      pace: null,
    });
    mockGoals([dropped, createGoalMock({ name: 'Run' })]);
    renderPage();

    expect(screen.queryByRole('article', { name: 'Films' })).toBeNull();
    expect(screen.getByRole('article', { name: 'Run' })).toBeVisible();
    const section = screen.getByRole('region', { name: 'Dropped goals' });
    expect(within(section).getByText('Films')).toBeVisible();
    expect(within(section).getByText('No time')).toBeVisible();
    expect(screen.getByText(/0 of 1 goals reached/)).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Take back Films' }));

    expect(takeBackGoal.mutate).toHaveBeenCalledWith(dropped.id);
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

  it('shows how many steps of a goal are done', () => {
    mockGoals([
      createStepsGoalMock({
        name: 'Holiday',
        steps: ['a', 'b', 'c', 'd'].map((name, i) => ({
          id: crypto.randomUUID(),
          name,
          done_month: i === 0 ? 3 : null,
        })),
      }),
    ]);
    renderPage();

    const card = screen.getByRole('article', { name: 'Holiday' });
    expect(within(card).getByText('1 of 4')).toBeVisible();
    expect(within(card).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText(/0 of 1 goals reached/)).toBeVisible();
  });

  it('ticks a goal with one step off on its card', () => {
    const goal = createStepsGoalMock({
      name: 'Marathon',
      steps: [{ id: crypto.randomUUID(), name: 'Run it', done_month: null }],
    });
    mockGoals([goal]);
    renderPage();

    expect(screen.getByText('Not done')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Tick off Marathon' }));

    expect(changeStep.mutate).toHaveBeenCalledWith({
      id: goal.id,
      stepId: goal.steps?.[0].id,
      done: true,
    });
  });

  it('shows an earlier year from its address and keeps it in the links', () => {
    const goal = createGoalMock({ year: 2025, name: 'Old goal' });
    mockGoals([goal]);
    renderPage('/?year=2025');

    expect(dataAccess.useYearGoals).toHaveBeenCalledWith(2025);
    expect(screen.getByLabelText('Year')).toHaveValue('2025');
    expect(screen.getByRole('link', { name: /Old goal/ })).toHaveAttribute(
      'href',
      `/goal/${goal.id}?year=2025`,
    );
  });

  it('has no +1 in a year that has not begun', () => {
    mockGoals([
      createGoalMock({ year: 2027, name: 'Films' }),
      createMonthlyGoalMock({ year: 2027 }),
    ]);
    renderPage('/?year=2027');

    expect(screen.getByRole('article', { name: 'Films' })).toBeVisible();
    expect(screen.getByRole('article', { name: 'Workouts' })).toBeVisible();
    expect(screen.queryByRole('button', { name: /\+1/ })).toBeNull();
  });

  it('switches to an earlier year with goals', () => {
    mockGoals([]);
    vi.mocked(dataAccess.useGoalYears).mockReturnValue({
      data: [2025, 2024],
    } as never);
    renderPage();

    expect(
      screen.getAllByRole('option').map((option) => option.textContent),
    ).toEqual(['2027', '2026', '2025', '2024']);
    fireEvent.change(screen.getByLabelText('Year'), {
      target: { value: '2024' },
    });

    expect(dataAccess.useYearGoals).toHaveBeenLastCalledWith(2024);
  });

  it('celebrates the goal that was just reached, and not one that was already', () => {
    const open = createGoalMock({ id: 'f', name: 'Films', total: 29 });
    mockGoals([open]);
    const { rerender } = renderPage();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    mockGoals([{ ...open, total: 30, achieved: true }]);
    rerender(
      <MemoryRouter initialEntries={['/']}>
        <YearPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('status')).toHaveTextContent('Goal reached: Films');
  });
});
