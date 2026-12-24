import { render, screen, fireEvent } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import * as dataAccess from '@cockpit-app/habits-data-access';
import {
  createFreezeMock,
  createHabitMock,
} from '@cockpit-app/habits-data-access/testing';
import { addDays, toDateKey } from '@cockpit-app/habits-ui';
import { FreezeWizardPage } from './FreezeWizardPage';

vi.mock('@cockpit-app/habits-data-access', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSettings: () => ({
    data: { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
    isLoading: false,
  }),
  useUpdateSettings: () => ({ mutate: vi.fn() }),
  useFreezes: vi.fn(),
  useHabits: vi.fn(),
  useEntriesByRange: vi.fn(),
  useCreateFreeze: vi.fn(),
  useUpdateFreeze: vi.fn(),
  useDeleteFreeze: vi.fn(),
}));

const today = toDateKey(new Date());
const create = vi.fn();
const update = vi.fn();
const remove = vi.fn();

function Location() {
  return <div data-testid="location">{useLocation().pathname}</div>;
}

function setup({
  path = '/settings/freezes/new',
  freezes = [] as unknown[],
  entries = [] as unknown[],
  createError = null as Error | null,
} = {}) {
  vi.mocked(dataAccess.useFreezes).mockReturnValue({
    data: freezes,
    isLoading: false,
  } as never);
  vi.mocked(dataAccess.useHabits).mockReturnValue({
    isLoading: false,
    data: [
      createHabitMock({ id: 'run', name: 'Run' }),
      createHabitMock({ id: 'read', name: 'Read' }),
      createHabitMock({ id: 'old', name: 'Old', is_archived: true }),
    ],
  } as never);
  vi.mocked(dataAccess.useEntriesByRange).mockReturnValue({
    data: entries,
    isLoading: false,
  } as never);
  vi.mocked(dataAccess.useCreateFreeze).mockReturnValue({
    mutate: create,
    isPending: false,
    error: createError,
  } as never);
  vi.mocked(dataAccess.useUpdateFreeze).mockReturnValue({
    mutate: update,
    isPending: false,
    error: null,
  } as never);
  vi.mocked(dataAccess.useDeleteFreeze).mockReturnValue({
    mutate: remove,
    isPending: false,
    error: null,
  } as never);
  render(
    <MemoryRouter initialEntries={[path]}>
      <Location />
      <Routes>
        <Route path="/settings/freezes/new" element={<FreezeWizardPage />} />
        <Route path="/settings/freezes/:id" element={<FreezeWizardPage />} />
        <Route path="/settings/freezes" element={<div>list</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

const next = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
const save = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));

describe('FreezeWizardPage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('walks Dates → Habits → Reason and saves with every active Habit selected by default', () => {
    setup();
    expect(screen.getByText('1 day')).toBeInTheDocument();
    next();
    expect(screen.getByLabelText('Run')).toBeChecked();
    expect(screen.getByLabelText('Read')).toBeChecked();
    expect(screen.queryByLabelText(/Old/)).toBeNull(); // archived Habits can't be added
    next();
    fireEvent.change(screen.getByLabelText(/Reason/), {
      target: { value: ' Holiday ' },
    });
    save();

    expect(create).toHaveBeenCalledWith(
      {
        start_date: today,
        end_date: today,
        habit_ids: ['run', 'read'],
        reason: 'Holiday',
      },
      expect.anything(),
    );
  });

  it('offers quick picks that fill the range and show the day count', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Next 7 days' }));
    expect(screen.getByLabelText('To')).toHaveValue(addDays(today, 6));
    expect(screen.getByText('7 days')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Yesterday' }));
    expect(screen.getByLabelText('From')).toHaveValue(addDays(today, -1));
  });

  it('blocks an end before the start with a message', () => {
    setup();
    fireEvent.change(screen.getByLabelText('To'), {
      target: { value: addDays(today, -3) },
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      "The end can't be before the start.",
    );
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  it('blocks saving with no Habit selected, and All / None select them', () => {
    setup();
    next();
    fireEvent.click(screen.getByRole('button', { name: 'None' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Pick at least one Habit.',
    );
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(screen.getByLabelText('Run')).toBeChecked();
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
  });

  it('warns which Entries will be removed before saving, and Back saves nothing', () => {
    setup({
      entries: [
        { id: 'e1', habit_id: 'run', logged_at: today },
        { id: 'e2', habit_id: 'other', logged_at: today },
      ],
    });
    next();
    fireEvent.click(screen.getByLabelText('Read')); // only Run stays selected
    next();
    save();

    expect(screen.getByText('1 Entry will be removed')).toBeInTheDocument();
    expect(screen.getAllByTestId('removed-entry')).toHaveLength(1);
    expect(screen.getByTestId('removed-entry')).toHaveTextContent(/^Run/);
    expect(create).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(create).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
  });

  it('saves after the warning is confirmed', () => {
    setup({ entries: [{ id: 'e1', habit_id: 'run', logged_at: today }] });
    next();
    next();
    save();
    fireEvent.click(
      screen.getByRole('button', { name: 'Remove Entries and save' }),
    );
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('shows the error when the API rejects the save', () => {
    setup({ createError: new Error('Habit is archived') });
    next();
    next();
    expect(screen.getByRole('alert')).toHaveTextContent('Habit is archived');
  });

  it('edits an existing freeze with its own values and can delete it', () => {
    const freeze = createFreezeMock({
      id: 'f1',
      habit_ids: ['run'],
      start_date: addDays(today, -1),
      end_date: addDays(today, 1),
      reason: 'Trip',
    });
    setup({ path: '/settings/freezes/f1', freezes: [freeze] });
    expect(screen.getByLabelText('From')).toHaveValue(addDays(today, -1));
    next();
    expect(screen.getByLabelText('Run')).toBeChecked();
    expect(screen.getByLabelText('Read')).not.toBeChecked();
    next();
    expect(screen.getByLabelText(/Reason/)).toHaveValue('Trip');
    save();
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'f1', habit_ids: ['run'] }),
      expect.anything(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Delete freeze' }));
    expect(remove).toHaveBeenCalledWith('f1', expect.anything());
  });

  it('says so when the freeze does not exist', () => {
    setup({ path: '/settings/freezes/nope' });
    expect(screen.getByText('Freeze not found')).toBeInTheDocument();
  });
});
