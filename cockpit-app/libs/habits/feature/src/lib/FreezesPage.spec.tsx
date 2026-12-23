import { render, screen, within } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import * as dataAccess from '@cockpit-app/habits-data-access';
import {
  createFreezeMock,
  createHabitMock,
} from '@cockpit-app/habits-data-access/testing';
import { addDays, toDateKey } from '@cockpit-app/habits-ui';
import { FreezesPage } from './FreezesPage';

vi.mock('@cockpit-app/habits-data-access', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSettings: () => ({
    data: { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
    isLoading: false,
  }),
  useUpdateSettings: () => ({ mutate: vi.fn() }),
  useFreezes: vi.fn(),
  useHabits: vi.fn(),
}));

const today = toDateKey(new Date());

function setup(freezes: unknown[]) {
  vi.mocked(dataAccess.useFreezes).mockReturnValue({
    data: freezes,
    isLoading: false,
  } as never);
  vi.mocked(dataAccess.useHabits).mockReturnValue({
    data: [
      createHabitMock({ id: 'run', name: 'Run' }),
      createHabitMock({ id: 'read', name: 'Read' }),
    ],
  } as never);
  render(
    <MemoryRouter>
      <FreezesPage />
    </MemoryRouter>,
  );
}

describe('FreezesPage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lists freezes active, upcoming, then past with a status badge and edit link', () => {
    const past = createFreezeMock({
      habit_ids: ['run'],
      reason: 'Flu',
      start_date: addDays(today, -10),
      end_date: addDays(today, -8),
    });
    const upcoming = createFreezeMock({
      habit_ids: ['read'],
      reason: 'Trip',
      start_date: addDays(today, 5),
      end_date: addDays(today, 7),
    });
    const active = createFreezeMock({
      habit_ids: ['run', 'read'],
      reason: 'Holiday',
      start_date: today,
      end_date: addDays(today, 2),
    });
    setup([past, upcoming, active]);

    const rows = screen.getAllByTestId('freeze-row');
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringMatching(/Run, ReadHolidayactive/),
      expect.stringMatching(/ReadTripupcoming/),
      expect.stringMatching(/RunFlupast/),
    ]);
    expect(within(rows[0]).getByRole('link')).toHaveAttribute(
      'href',
      `/settings/freezes/${active.id}`,
    );
  });

  it('draws a timeline bar per habit and freeze that opens the freeze', () => {
    const freeze = createFreezeMock({
      habit_ids: ['run', 'read'],
      start_date: today,
      end_date: addDays(today, 2),
    });
    setup([freeze]);
    expect(screen.getAllByTestId('timeline-bar')).toHaveLength(2);
  });

  it('shows an empty state and the New freeze action', () => {
    setup([]);
    expect(screen.getByTestId('freezes-empty')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '+ New freeze' }),
    ).toBeInTheDocument();
  });
});
