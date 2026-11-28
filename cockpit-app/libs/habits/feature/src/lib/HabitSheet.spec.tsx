import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as dataAccess from '@cockpit-app/habits-data-access';
import { HabitSheet } from './HabitSheet';
import type { Habit } from '@cockpit-app/habits-data-access';
import { createHabitMock } from '@cockpit-app/habits-data-access/testing';

vi.mock('@cockpit-app/habits-data-access', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useEntryMutations: vi.fn(),
}));

function makeQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function withQueryClient(ui: React.ReactElement) {
  return (
    <QueryClientProvider client={makeQueryClient()}>{ui}</QueryClientProvider>
  );
}

const mockUpsertMutate = vi.fn();

const createDrinkWater = (overrides: Partial<Habit> = {}) =>
  createHabitMock({
    id: 'habit-numeric-1',
    name: 'Drink Water',
    icon: 'droplet',
    color: '#0ea5e9',
    type: 'numeric',
    current_streak: 0,
    best_streak: 0,
    target_value: 8,
    unit: 'glasses',
    ...overrides,
  });

describe('HabitSheet', () => {
  beforeEach(() => {
    vi.mocked(dataAccess.useEntryMutations).mockReturnValue({
      upsertEntry: { mutate: mockUpsertMutate },
      deleteEntry: { mutate: vi.fn() },
    } as any);
    mockUpsertMutate.mockClear();
  });

  it('renders numeric input and confirm button for numeric type', () => {
    const onClose = vi.fn();
    render(
      withQueryClient(
        <HabitSheet
          habit={createDrinkWater()}
          date="2026-11-18"
          entry={null}
          onClose={onClose}
        />,
      ),
    );

    expect(screen.getByLabelText(/Value/i)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Confirm/i }),
    ).toBeInTheDocument();
  });

  it('shows progress bar when numeric value is entered and target_value is set', () => {
    const onClose = vi.fn();
    render(
      withQueryClient(
        <HabitSheet
          habit={createDrinkWater()}
          date="2026-11-18"
          entry={null}
          onClose={onClose}
        />,
      ),
    );

    const input = screen.getByLabelText(/Value/i);
    fireEvent.change(input, { target: { value: '4' } });

    expect(
      screen.getByRole('progressbar', { name: 'Progress to target' }),
    ).toHaveAttribute('aria-valuenow', '4');
  });

  it('calls upsertEntry with numeric_value when Confirm is clicked', () => {
    const onClose = vi.fn();
    render(
      withQueryClient(
        <HabitSheet
          habit={createDrinkWater()}
          date="2026-11-18"
          entry={null}
          onClose={onClose}
        />,
      ),
    );

    const input = screen.getByLabelText(/Value/i);
    fireEvent.change(input, { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirm/i }));

    expect(mockUpsertMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        habitId: 'habit-numeric-1',
        numeric_value: 5,
      }),
    );
    expect(onClose).toHaveBeenCalled();
  });

  it('does not call upsertEntry when Confirm is clicked with invalid numeric input', () => {
    const onClose = vi.fn();
    render(
      withQueryClient(
        <HabitSheet
          habit={createDrinkWater()}
          date="2026-11-18"
          entry={null}
          onClose={onClose}
        />,
      ),
    );

    // Leave input empty — parseFloat('') = NaN
    fireEvent.click(screen.getByRole('button', { name: /Confirm/i }));

    expect(mockUpsertMutate).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('renders textarea for text type habit', () => {
    const textHabit = createDrinkWater({ id: 'habit-text-1', type: 'text' });
    const onClose = vi.fn();
    render(
      withQueryClient(
        <HabitSheet
          habit={textHabit}
          date="2026-11-18"
          entry={null}
          onClose={onClose}
        />,
      ),
    );

    expect(
      screen.getByRole('textbox', { name: /Diary entry/i }),
    ).toBeInTheDocument();
  });

  it('calls upsertEntry with text_value on textarea blur', () => {
    const textHabit = createDrinkWater({ id: 'habit-text-1', type: 'text' });
    const onClose = vi.fn();
    render(
      withQueryClient(
        <HabitSheet
          habit={textHabit}
          date="2026-11-18"
          entry={null}
          onClose={onClose}
        />,
      ),
    );

    const textarea = screen.getByRole('textbox', { name: /Diary entry/i });
    fireEvent.change(textarea, { target: { value: 'Great day today' } });
    fireEvent.blur(textarea);

    expect(mockUpsertMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        habitId: 'habit-text-1',
        text_value: 'Great day today',
      }),
    );
  });

  it('saves typed diary text when Escape closes the sheet, once', async () => {
    const textHabit = createDrinkWater({ id: 'habit-text-1', type: 'text' });
    const onClose = vi.fn();
    render(
      withQueryClient(
        <HabitSheet
          habit={textHabit}
          date="2026-11-18"
          entry={null}
          onClose={onClose}
        />,
      ),
    );

    await userEvent.type(
      screen.getByRole('textbox', { name: /Diary entry/i }),
      'Long walk',
    );
    await userEvent.keyboard('{Escape}');

    expect(mockUpsertMutate).toHaveBeenCalledTimes(1);
    expect(mockUpsertMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        habitId: 'habit-text-1',
        text_value: 'Long walk',
      }),
    );
    expect(onClose).toHaveBeenCalled();
  });

  it('does not save the diary again on close when the text is unchanged since blur', () => {
    const textHabit = createDrinkWater({ id: 'habit-text-1', type: 'text' });
    render(
      withQueryClient(
        <HabitSheet
          habit={textHabit}
          date="2026-11-18"
          entry={null}
          onClose={vi.fn()}
        />,
      ),
    );

    const textarea = screen.getByRole('textbox', { name: /Diary entry/i });
    fireEvent.change(textarea, { target: { value: 'Great day today' } });
    fireEvent.blur(textarea);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(mockUpsertMutate).toHaveBeenCalledTimes(1);
  });

  it('is a dialog named after the check-in', () => {
    render(
      withQueryClient(
        <HabitSheet
          habit={createDrinkWater()}
          date="2026-11-18"
          entry={null}
          onClose={vi.fn()}
        />,
      ),
    );
    expect(
      screen.getByRole('dialog', { name: 'Check in for Drink Water' }),
    ).toBeInTheDocument();
  });

  it('closes the sheet on Escape', async () => {
    const onClose = vi.fn();
    render(
      withQueryClient(
        <HabitSheet
          habit={createDrinkWater()}
          date="2026-11-18"
          entry={null}
          onClose={onClose}
        />,
      ),
    );

    await userEvent.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalled();
  });

  it('closes the sheet from the Close button', () => {
    const onClose = vi.fn();
    render(
      withQueryClient(
        <HabitSheet
          habit={createDrinkWater()}
          date="2026-11-18"
          entry={null}
          onClose={onClose}
        />,
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(onClose).toHaveBeenCalled();
  });
});
