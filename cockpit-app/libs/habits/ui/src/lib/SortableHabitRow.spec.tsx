import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import '@testing-library/jest-dom';
import { SortableHabitRow, type SortableHabit } from './SortableHabitRow';

// ui specs can't import the data-access factories, so build the narrow prop shape here.
function createSortableHabit(
  overrides: Partial<SortableHabit> = {},
): SortableHabit {
  return {
    id: crypto.randomUUID(),
    name: 'Morning Run',
    icon: 'Running',
    color: '#ff6b6b',
    category_name: undefined,
    is_archived: false,
    sort_order: 0,
    ...overrides,
  };
}

function renderRow(habit: SortableHabit, onView = vi.fn()) {
  render(
    <SortableHabitRow
      habit={habit}
      onView={onView}
      onEdit={vi.fn()}
      onArchive={vi.fn()}
    />,
  );
}

describe('SortableHabitRow', () => {
  it('renders drag handle and habit name', () => {
    renderRow(createSortableHabit());
    expect(screen.getByTestId('drag-handle')).toBeInTheDocument();
    expect(screen.getByText('Morning Run')).toBeInTheDocument();
  });

  it('truncates names over 50 chars and keeps full name in title attribute', () => {
    const longName = 'b'.repeat(60);
    renderRow(createSortableHabit({ name: longName }));
    const expected = `${'b'.repeat(50)}…`;
    expect(screen.getByText(expected)).toBeInTheDocument();
    expect(screen.getByText(expected)).toHaveAttribute('title', longName);
  });

  it('calls onView with the habit when the name is tapped', () => {
    const habit = createSortableHabit();
    const onView = vi.fn();
    renderRow(habit, onView);
    fireEvent.click(screen.getByLabelText('View stats for Morning Run'));
    expect(onView).toHaveBeenCalledWith(habit);
  });

  it('renders the view-stats control as a shared Button', () => {
    renderRow(createSortableHabit());
    expect(screen.getByLabelText('View stats for Morning Run')).toHaveAttribute(
      'data-slot',
      'button',
    );
  });
});
