import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as dataAccess from '@cockpit-app/year-goals-data-access';
import {
  createAverageGoalMock,
  createGoalMock,
} from '@cockpit-app/year-goals-data-access/testing';
import { MonthPage } from './MonthPage';

vi.mock('@cockpit-app/year-goals-data-access', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useYearGoals: vi.fn(),
  useGoalYears: vi.fn(() => ({ data: [] })),
  useYearGoalMutations: vi.fn(),
}));

const mutateAsync = vi.fn();

function mockGoals(goals: dataAccess.YearGoal[]) {
  vi.mocked(dataAccess.useYearGoals).mockReturnValue({
    data: goals,
    isLoading: false,
  } as never);
}

function renderPage(entry = '/') {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <MonthPage />
    </MemoryRouter>,
  );
}

describe('MonthPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 2, 15));
    mutateAsync.mockResolvedValue({});
    vi.mocked(dataAccess.useYearGoalMutations).mockReturnValue({
      setMonth: { mutateAsync, isPending: false },
    } as never);
  });

  it('shows an empty state without goals', () => {
    mockGoals([]);
    renderPage();

    expect(screen.getByRole('heading', { name: 'Month' })).toBeInTheDocument();
    expect(screen.getByText('Nothing to fill in')).toBeInTheDocument();
  });

  it('shows a counter total and a month amount without floating-point noise', () => {
    mockGoals([
      createGoalMock({
        name: 'Saved',
        target: 1,
        total: 0.1 + 0.2,
        months: [{ month: 3, amount: 0.1 + 0.2 }],
      }),
    ]);
    renderPage();

    expect(screen.getByText('0.3 of 1')).toBeVisible();
    expect(screen.getByLabelText('Amount Saved')).toHaveValue('0.3');
  });

  it('raises an amount by one without floating-point noise', () => {
    mockGoals([
      createGoalMock({
        name: 'Saved',
        months: [{ month: 3, amount: 0.1 + 0.2 }],
      }),
    ]);
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Raise Saved' }));

    expect(screen.getByLabelText('Amount Saved')).toHaveValue('1.3');
  });

  it('leaves out dropped goals', () => {
    mockGoals([
      createGoalMock({ name: 'Films' }),
      createGoalMock({ name: 'Run', dropped: true }),
    ]);
    renderPage();

    expect(screen.getByLabelText('Amount Films')).toBeInTheDocument();
    expect(screen.queryByLabelText('Amount Run')).toBeNull();
  });

  it('opens on the current month and never moves to a future one', () => {
    mockGoals([createGoalMock()]);
    renderPage();

    expect(screen.getByText('March 2026')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(screen.getByText('February 2026')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByText('March 2026')).toBeVisible();
  });

  it("can't go before January", () => {
    mockGoals([createGoalMock()]);
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));

    expect(screen.getByText('January 2026')).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Previous month' }),
    ).toBeDisabled();
  });

  it('shows the amount and note saved for the chosen month', () => {
    mockGoals([
      createGoalMock({
        name: 'Films',
        months: [{ month: 2, amount: 4, note: 'Good one' }],
      }),
    ]);
    renderPage();

    expect(screen.getByLabelText('Amount Films')).toHaveValue('');
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(screen.getByLabelText('Amount Films')).toHaveValue('4');
    expect(screen.getByLabelText('Note Films')).toHaveValue('Good one');
  });

  it('saves the typed amounts and notes of several goals for the month', async () => {
    const films = createGoalMock({ name: 'Films' });
    const books = createGoalMock({ name: 'Books' });
    mockGoals([films, books]);
    renderPage();

    fireEvent.change(screen.getByLabelText('Amount Films'), {
      target: { value: '3' },
    });
    fireEvent.change(screen.getByLabelText('Amount Books'), {
      target: { value: '2' },
    });
    fireEvent.change(screen.getByLabelText('Note Books'), {
      target: { value: ' Slow month ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save March' }));

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(2));
    expect(mutateAsync).toHaveBeenCalledWith({
      id: films.id,
      month: 3,
      amount: 3,
      note: null,
    });
    expect(mutateAsync).toHaveBeenCalledWith({
      id: books.id,
      month: 3,
      amount: 2,
      note: 'Slow month',
    });
  });

  it('raises and lowers an amount, and clears it when emptied', async () => {
    const films = createGoalMock({
      name: 'Films',
      months: [{ month: 3, amount: 1, note: null }],
    });
    mockGoals([films]);
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Raise Films' }));
    expect(screen.getByLabelText('Amount Films')).toHaveValue('2');
    fireEvent.click(screen.getByRole('button', { name: 'Lower Films' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lower Films' }));
    expect(screen.getByLabelText('Amount Films')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Lower Films' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Save March' }));

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        id: films.id,
        month: 3,
        amount: null,
        note: null,
      }),
    );
  });

  it('keeps what was typed and says it was not saved when saving fails', async () => {
    mutateAsync.mockRejectedValue(new Error('offline'));
    mockGoals([createGoalMock({ name: 'Films' })]);
    renderPage();

    fireEvent.change(screen.getByLabelText('Amount Films'), {
      target: { value: '3' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save March' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Not saved');
    expect(screen.getByLabelText('Amount Films')).toHaveValue('3');
  });

  it('does not save an amount that is not a number', () => {
    mockGoals([createGoalMock({ name: 'Films' })]);
    renderPage();

    fireEvent.change(screen.getByLabelText('Amount Films'), {
      target: { value: 'abc' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save March' }));

    expect(mutateAsync).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Amount must be');
  });

  describe('averages', () => {
    it('saves a typed duration as minutes, without a stepper', async () => {
      mockGoals([createAverageGoalMock()]);
      renderPage();

      expect(
        screen.queryByRole('button', { name: 'Raise YouTube' }),
      ).not.toBeInTheDocument();
      fireEvent.change(screen.getByLabelText('Value YouTube'), {
        target: { value: '50m' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Save March' }));

      await waitFor(() =>
        expect(mutateAsync).toHaveBeenCalledWith({
          id: expect.any(String),
          month: 3,
          amount: 50,
          note: null,
        }),
      );
    });

    it('says what format is expected and saves nothing for text that is not a duration', () => {
      mockGoals([createAverageGoalMock()]);
      renderPage();

      fireEvent.change(screen.getByLabelText('Value YouTube'), {
        target: { value: 'a lot' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Save March' }));

      expect(
        screen.getByText('Enter a duration such as 1h 30m or 50m'),
      ).toBeVisible();
      expect(mutateAsync).not.toHaveBeenCalled();
    });

    it('shows the value saved for the month the way it is typed', () => {
      mockGoals([
        createAverageGoalMock({ months: [{ month: 3, amount: 90 }] }),
      ]);
      renderPage();

      expect(screen.getByLabelText('Value YouTube')).toHaveValue('1h 30m');
    });
  });

  it('corrects the months of an earlier year, up to December', () => {
    mockGoals([createGoalMock({ year: 2025 })]);
    renderPage('/?year=2025');

    expect(dataAccess.useYearGoals).toHaveBeenCalledWith(2025);
    expect(screen.getByText('December 2025')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Previous month' }),
    ).toBeEnabled();
  });
});
