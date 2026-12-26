import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { DiceRollView } from './DiceRollView';

const props = {
  history: [],
  counts: Array(11).fill(0),
  withEvent: false,
  fair: true,
  rolling: false,
  onRoll: vi.fn(),
  onNewGame: vi.fn(),
};

function renderView(over: Partial<Parameters<typeof DiceRollView>[0]> = {}) {
  return render(
    <MemoryRouter>
      <DiceRollView current={null} {...props} {...over} />
    </MemoryRouter>,
  );
}

describe('DiceRollView', () => {
  it('shows the dice and a 7 as a seven, with the dice told apart by name and shape', () => {
    renderView({
      current: { yellow: 3, red: 4, event: 'blue' },
      withEvent: true,
    });
    expect(screen.getByRole('img', { name: 'Yellow die 3' })).toBeVisible();
    expect(screen.getByRole('img', { name: 'Red die 4' })).toBeVisible();
    expect(
      screen.getByRole('img', { name: 'Event die: Blue gate' }),
    ).toBeVisible();
    expect(screen.getByRole('status', { name: 'Sum' })).toHaveTextContent(
      '7 (seven)',
    );
  });

  it('does not call onRoll while rolling', () => {
    const onRoll = vi.fn();
    renderView({ rolling: true, onRoll });
    fireEvent.click(screen.getByRole('button', { name: 'Rolling' }));
    expect(onRoll).not.toHaveBeenCalled();
  });

  it('lists the last rolls and the count of every sum', () => {
    const counts = Array(11).fill(0);
    counts[5] = 2;
    renderView({
      history: [{ yellow: 6, red: 1, event: null }],
      counts,
    });
    expect(screen.getByText('6+1=7')).toBeVisible();
    expect(screen.getByRole('listitem', { name: 'Sum 7: 2' })).toBeVisible();
    expect(screen.getAllByRole('listitem', { name: /^Sum / })).toHaveLength(11);
  });
});
