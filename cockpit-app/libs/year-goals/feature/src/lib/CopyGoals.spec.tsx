import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as dataAccess from '@cockpit-app/year-goals-data-access';
import {
  createAverageGoalMock,
  createGoalMock,
  createStepsGoalMock,
} from '@cockpit-app/year-goals-data-access/testing';
import { CopyGoals } from './CopyGoals';

vi.mock('@cockpit-app/year-goals-data-access', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useYearGoals: vi.fn(),
  useGoalYears: vi.fn(),
  useYearGoalMutations: vi.fn(),
}));

const copyGoals = { mutateAsync: vi.fn(), isPending: false };

const films = createGoalMock({ year: 2025, name: '30 films', target: 30 });
const books = createGoalMock({ year: 2025, name: 'Books', target: 12 });
const sleep = createAverageGoalMock({
  year: 2025,
  name: 'Sleep',
  target: 480,
  direction: 'at_least',
  format: 'duration',
});
const move = createStepsGoalMock({ year: 2025, name: 'Move' });

function mockYears(years: number[], goals: dataAccess.YearGoal[] = []) {
  vi.mocked(dataAccess.useGoalYears).mockReturnValue({ data: years } as never);
  vi.mocked(dataAccess.useYearGoals).mockReturnValue({ data: goals } as never);
}

describe('CopyGoals', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    copyGoals.mutateAsync.mockResolvedValue([]);
    vi.mocked(dataAccess.useYearGoalMutations).mockReturnValue({
      copyGoals,
    } as never);
  });

  it('offers nothing to a User without earlier years', () => {
    mockYears([2026]);
    const { container } = render(<CopyGoals year={2026} existing={[]} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('lets the User choose any earlier year, not only the last one', () => {
    mockYears([2026, 2025, 2023]);
    render(<CopyGoals year={2026} existing={[]} />);

    const options = screen.getAllByRole('option').map((o) => o.textContent);
    expect(options).toEqual(['2025', '2023']);

    fireEvent.change(screen.getByLabelText('Copy from'), {
      target: { value: '2023' },
    });
    expect(dataAccess.useYearGoals).toHaveBeenLastCalledWith(2023);
  });

  it('selects every goal at first and copies them with their targets', async () => {
    mockYears([2025], [films, books, sleep, move]);
    render(<CopyGoals year={2026} existing={[]} />);

    for (const goal of [films, books, sleep, move]) {
      expect(
        screen.getByRole('checkbox', { name: new RegExp(goal.name) }),
      ).toBeChecked();
    }
    fireEvent.click(screen.getByRole('button', { name: /Copy 4 goals/ }));

    await waitFor(() =>
      expect(copyGoals.mutateAsync).toHaveBeenCalledWith({
        from_year: 2025,
        to_year: 2026,
        goals: [
          { goal_id: films.id, target: 30 },
          { goal_id: books.id, target: 12 },
          { goal_id: sleep.id, target: 480 },
          { goal_id: move.id },
        ],
      }),
    );
    expect(await screen.findByText('Copied 4 goals into 2026.')).toBeVisible();
  });

  it('copies only the goals left selected, with a raised target', async () => {
    mockYears([2025], [films, books, sleep]);
    render(<CopyGoals year={2026} existing={[]} />);

    fireEvent.click(screen.getByRole('checkbox', { name: /Books/ }));
    fireEvent.change(screen.getByLabelText('Target of 30 films'), {
      target: { value: '40' },
    });
    fireEvent.change(screen.getByLabelText('Target of Sleep'), {
      target: { value: '7h 30m' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Copy 2 goals/ }));

    await waitFor(() =>
      expect(copyGoals.mutateAsync).toHaveBeenCalledWith({
        from_year: 2025,
        to_year: 2026,
        goals: [
          { goal_id: films.id, target: 40 },
          { goal_id: sleep.id, target: 450 },
        ],
      }),
    );
  });

  it('leaves nothing selected after copying, so a second tap copies nothing', async () => {
    mockYears([2025], [films, books]);
    render(<CopyGoals year={2026} existing={[]} />);

    fireEvent.click(screen.getByRole('button', { name: /Copy 2 goals/ }));
    await screen.findByText('Copied 2 goals into 2026.');

    expect(
      screen.getByRole('checkbox', { name: /30 films/ }),
    ).not.toBeChecked();
    expect(screen.getByRole('button', { name: /Copy 0 goals/ })).toBeDisabled();
  });

  it('cannot copy when no goal is selected', () => {
    mockYears([2025], [films]);
    render(<CopyGoals year={2026} existing={[]} />);

    fireEvent.click(screen.getByRole('checkbox', { name: /30 films/ }));

    expect(screen.getByRole('button', { name: /Copy 0 goals/ })).toBeDisabled();
  });

  it('warns about a goal with the same name the year already has', () => {
    mockYears([2025], [films, books]);
    render(
      <CopyGoals
        year={2026}
        existing={[createGoalMock({ year: 2026, name: '30 Films' })]}
      />,
    );

    expect(screen.getByRole('status')).toHaveTextContent(
      '2026 already has 30 films.',
    );
    fireEvent.click(screen.getByRole('checkbox', { name: /30 films/ }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('does not copy a target that is not a number', () => {
    mockYears([2025], [films]);
    render(<CopyGoals year={2026} existing={[]} />);

    fireEvent.change(screen.getByLabelText('Target of 30 films'), {
      target: { value: 'many' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Copy 1 goal/ }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Check the target of 30 films.',
    );
    expect(copyGoals.mutateAsync).not.toHaveBeenCalled();
  });

  it('says so when copying fails and keeps the choice', async () => {
    copyGoals.mutateAsync.mockRejectedValue(new Error('boom'));
    mockYears([2025], [films]);
    render(<CopyGoals year={2026} existing={[]} />);

    fireEvent.click(screen.getByRole('button', { name: /Copy 1 goal/ }));

    expect(
      await screen.findByText('The goals could not be copied. Try again.'),
    ).toBeVisible();
    expect(screen.getByRole('checkbox', { name: /30 films/ })).toBeChecked();
  });
});
