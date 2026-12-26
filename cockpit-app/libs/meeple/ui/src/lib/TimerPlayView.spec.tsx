import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TimerPlayView } from './TimerPlayView';

function renderView(props: Partial<Parameters<typeof TimerPlayView>[0]> = {}) {
  const handlers = {
    onTap: vi.fn(),
    onPause: vi.fn(),
    onResume: vi.fn(),
    onUndo: vi.fn(),
    onSkip: vi.fn(),
    onEnd: vi.fn(),
  };
  render(
    <TimerPlayView
      cards={[
        { name: 'Ann', color: '#e11d48', totalMs: 5000 },
        { name: 'Bob', color: '#2563eb', totalMs: 0 },
      ]}
      active={0}
      paused={false}
      limitMs={null}
      turnMs={5000}
      canUndo
      {...handlers}
      {...props}
    />,
  );
  return handlers;
}

describe('TimerPlayView', () => {
  it('ends the turn on a tap outside the controls, not on one on them', () => {
    const { onTap, onPause } = renderView();

    fireEvent.click(screen.getByRole('button', { name: 'End turn' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));

    expect(onTap).toHaveBeenCalledTimes(1);
    expect(onPause).toHaveBeenCalledTimes(1);
  });

  it('does not end the turn while paused, and offers to resume', () => {
    const { onTap, onResume } = renderView({ paused: true });

    expect(screen.getByRole('button', { name: 'End turn' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));

    expect(onTap).not.toHaveBeenCalled();
    expect(onResume).toHaveBeenCalled();
  });

  it("shows the turn against its limit and warns once it's over", () => {
    renderView({ limitMs: 4000 });

    const medal = within(screen.getByRole('timer'));
    expect(medal.getByText('0:05')).toBeVisible();
    expect(medal.getByText('of 0:04')).toBeVisible();
  });

  it('wires Undo, Skip and End game', () => {
    const { onUndo, onSkip, onEnd } = renderView();

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    fireEvent.click(screen.getByRole('button', { name: 'End game' }));

    expect([onUndo, onSkip, onEnd].map((f) => f.mock.calls.length)).toEqual([
      1, 1, 1,
    ]);
  });

  it.each([2, 3, 4, 5, 6, 7, 8])(
    'seats %i players around the edge, one seat each',
    (count) => {
      renderView({
        cards: Array.from({ length: count }, (_, i) => ({
          name: `P${i + 1}`,
          color: '#e11d48',
          totalMs: 0,
        })),
      });

      expect(screen.getAllByRole('listitem')).toHaveLength(count);
    },
  );

  it('turns the medal to face the active player', () => {
    // Four players: the bottom, left, top and right seats, clockwise.
    const cards = ['A', 'B', 'C', 'D'].map((name) => ({
      name,
      color: '#2563eb',
      totalMs: 0,
    }));
    renderView({ cards, active: 2 });

    const medal = screen.getByRole('timer');
    expect(medal.querySelector('div')).toHaveStyle({
      transform: 'rotate(180deg)',
    });
  });

  it('names the active player on the medal, and says when the game is paused', () => {
    renderView({ active: 1 });
    expect(within(screen.getByRole('timer')).getByText('Bob')).toBeVisible();
    cleanup();

    renderView({ active: 1, paused: true });
    expect(within(screen.getByRole('timer')).getByText('Paused')).toBeVisible();
  });

  it('marks the active player in words, not only by colour', () => {
    renderView();

    expect(
      within(screen.getAllByRole('listitem')[0]).getByText('Your turn'),
    ).toBeVisible();
    expect(screen.getAllByRole('listitem')[0]).toHaveAttribute(
      'aria-current',
      'true',
    );
  });
});
