import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TimerSummaryView } from './TimerSummaryView';

describe('TimerSummaryView', () => {
  it('lists total time and average turn per player and starts a new game', () => {
    const onNewGame = vi.fn();
    render(
      <TimerSummaryView
        rows={[
          { name: 'Ann', color: '#fff', totalMs: 90_000, averageMs: 30_000 },
        ]}
        onNewGame={onNewGame}
      />,
    );

    expect(screen.getByRole('row', { name: /Ann 1:30 0:30/ })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'New game' }));
    expect(onNewGame).toHaveBeenCalled();
  });
});
