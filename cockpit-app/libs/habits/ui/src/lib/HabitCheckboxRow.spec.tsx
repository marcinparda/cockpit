import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import '@testing-library/jest-dom';
import { HabitCheckboxRow } from './HabitCheckboxRow';

const run = {
  name: 'Run',
  icon: 'Dumbbell',
  color: '#ef4444',
  is_archived: false,
};

describe('HabitCheckboxRow', () => {
  it('is a checkbox named by the Habit alone', () => {
    render(<HabitCheckboxRow habit={run} checked onCheckedChange={vi.fn()} />);
    expect(screen.getByRole('checkbox', { name: 'Run' })).toBeChecked();
  });

  it('reports the new state when the row is clicked', () => {
    const onCheckedChange = vi.fn();
    render(
      <HabitCheckboxRow
        habit={run}
        checked={false}
        onCheckedChange={onCheckedChange}
      />,
    );
    fireEvent.click(screen.getByText('Run'));
    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });

  it('shows the Habit icon on its colour', () => {
    render(
      <HabitCheckboxRow
        habit={run}
        checked={false}
        onCheckedChange={vi.fn()}
      />,
    );
    expect(screen.getByTestId('habit-icon')).toHaveStyle({
      backgroundColor: '#ef4444',
    });
  });

  it('marks an archived Habit without changing its name', () => {
    render(
      <HabitCheckboxRow
        habit={{ ...run, is_archived: true }}
        checked={false}
        onCheckedChange={vi.fn()}
      />,
    );
    expect(
      screen.getByRole('checkbox', { name: 'Run' }),
    ).toHaveAccessibleDescription('Archived');
  });
});
