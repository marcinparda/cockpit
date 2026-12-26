import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TurnTimerPage } from './TurnTimerPage';
import { ring } from './timer/ring';

vi.mock('./timer/ring', () => ({ ring: vi.fn(), unlockSound: vi.fn() }));

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function card(name: string) {
  // The medal names the active player too: look only among the seats.
  return within(screen.getByRole('list'))
    .getByText(name)
    .closest('li') as HTMLElement;
}

function startWith(players: number, limitSeconds?: string) {
  render(
    <MemoryRouter>
      <TurnTimerPage />
    </MemoryRouter>,
  );
  for (let i = 4; i < players; i++) {
    fireEvent.click(screen.getByRole('button', { name: 'More players' }));
  }
  for (let i = 4; i > players; i--) {
    fireEvent.click(screen.getByRole('button', { name: 'Fewer players' }));
  }
  if (limitSeconds) {
    fireEvent.change(screen.getByLabelText(/Limit per turn/), {
      target: { value: limitSeconds },
    });
  }
  fireEvent.click(screen.getByRole('button', { name: 'Start' }));
}

const tap = () =>
  fireEvent.click(screen.getByRole('button', { name: 'End turn' }));

describe('TurnTimerPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  describe('setup', () => {
    it('starts right away with the names Player 1, Player 2 and so on', () => {
      startWith(3);

      expect(card('Player 1')).toHaveAttribute('aria-current', 'true');
      expect(screen.getByText('Player 3')).toBeInTheDocument();
      expect(screen.queryByText('Player 4')).not.toBeInTheDocument();
    });

    it('keeps the number of players between 2 and 8', () => {
      render(
        <MemoryRouter>
          <TurnTimerPage />
        </MemoryRouter>,
      );
      for (let i = 0; i < 10; i++) {
        fireEvent.click(screen.getByRole('button', { name: 'More players' }));
      }
      expect(screen.getAllByRole('textbox')).toHaveLength(8);
      for (let i = 0; i < 10; i++) {
        const fewer = screen.getByRole('button', { name: 'Fewer players' });
        if (!(fewer as HTMLButtonElement).disabled) fireEvent.click(fewer);
      }
      expect(screen.getAllByRole('textbox')).toHaveLength(2);
    });

    it('lets names, colours, order and the starting player change', () => {
      render(
        <MemoryRouter>
          <TurnTimerPage />
        </MemoryRouter>,
      );
      fireEvent.change(screen.getByLabelText('Name of player 1'), {
        target: { value: 'Ann' },
      });
      fireEvent.change(screen.getByLabelText('Name of player 2'), {
        target: { value: ' ' },
      });
      const before = screen.getByLabelText('Change colour of player 1').style
        .backgroundColor;
      fireEvent.click(screen.getByLabelText('Change colour of player 1'));
      expect(
        screen.getByLabelText('Change colour of player 1').style
          .backgroundColor,
      ).not.toBe(before);
      // Ann moves down to second place and is the one who starts.
      fireEvent.click(screen.getByLabelText('Move player 1 down'));
      fireEvent.click(screen.getByLabelText('Player 2 starts'));
      fireEvent.click(screen.getByRole('button', { name: 'Start' }));

      const names = screen.getAllByRole('listitem').map((li) => li.textContent);
      expect(names[0]).toContain('Ann');
      expect(names[1]).toContain('Player 3');
      // A blank name falls back to its place in the order.
      expect(names[3]).toContain('Player 1');
      expect(card('Ann')).toHaveAttribute('aria-current', 'true');
    });

    it('keeps the starting player marked while the order changes around them', () => {
      render(
        <MemoryRouter>
          <TurnTimerPage />
        </MemoryRouter>,
      );
      fireEvent.click(screen.getByLabelText('Player 1 starts'));
      fireEvent.click(screen.getByLabelText('Move player 1 down'));
      expect(screen.getByLabelText('Player 2 starts')).toBeChecked();
      fireEvent.click(screen.getByLabelText('Move player 2 up'));
      expect(screen.getByLabelText('Player 1 starts')).toBeChecked();
      fireEvent.click(screen.getByLabelText('Player 3 starts'));
      fireEvent.click(screen.getByLabelText('Move player 3 up'));
      expect(screen.getByLabelText('Player 2 starts')).toBeChecked();
    });
  });

  describe('playing', () => {
    it('counts the active clock up and passes the turn on a tap', () => {
      startWith(3);

      advance(5000);
      expect(within(card('Player 1')).getByText('0:05')).toBeInTheDocument();
      tap();
      advance(3000);

      expect(card('Player 2')).toHaveAttribute('aria-current', 'true');
      expect(within(card('Player 1')).getByText('0:05')).toBeInTheDocument();
      expect(within(card('Player 2')).getByText('0:03')).toBeInTheDocument();
    });

    it('says whose turn it is in words, not only colour', () => {
      startWith(2);

      expect(within(card('Player 1')).getByText(/Your turn/)).toBeVisible();
      expect(within(card('Player 2')).queryByText(/Your turn/)).toBeNull();
    });

    it('does not pass the turn when a control is tapped', () => {
      startWith(3);
      fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
      fireEvent.click(screen.getByRole('button', { name: 'Pause' }));

      expect(card('Player 2')).toHaveAttribute('aria-current', 'true');
      expect(card('Player 3')).not.toHaveAttribute('aria-current');
    });

    it('stops the clock on pause and goes on from the same time', () => {
      startWith(2);
      advance(4000);
      fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
      advance(60_000);
      expect(within(card('Player 1')).getByText('0:04')).toBeInTheDocument();
      expect(within(card('Player 1')).getByText(/Paused/)).toBeVisible();

      tap();
      expect(card('Player 1')).toHaveAttribute('aria-current', 'true');

      fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
      advance(2000);
      expect(within(card('Player 1')).getByText('0:06')).toBeInTheDocument();
    });

    it('undoes an accidental tap and the previous clock goes on with its time', () => {
      startWith(3);
      advance(7000);
      tap();
      advance(1000);

      fireEvent.click(screen.getByRole('button', { name: 'Undo' }));

      expect(card('Player 1')).toHaveAttribute('aria-current', 'true');
      expect(within(card('Player 1')).getByText('0:07')).toBeInTheDocument();
      expect(within(card('Player 2')).getByText('0:00')).toBeInTheDocument();
      advance(2000);
      expect(within(card('Player 1')).getByText('0:09')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
    });

    it('undoes a tap while paused and stays paused', () => {
      startWith(2);
      advance(2000);
      tap();
      advance(1000);
      fireEvent.click(screen.getByRole('button', { name: 'Pause' }));

      fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
      advance(5000);

      expect(within(card('Player 1')).getByText('0:02')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Resume' })).toBeVisible();
    });

    it('skips the active player without counting a turn', () => {
      startWith(3);
      fireEvent.click(screen.getByRole('button', { name: 'Skip' }));

      expect(card('Player 2')).toHaveAttribute('aria-current', 'true');
    });

    it('keeps right times when the phone was locked', () => {
      startWith(2);
      // Timers are frozen while the phone sleeps; only the clock moves on.
      act(() => {
        vi.setSystemTime(Date.now() + 90_000);
        document.dispatchEvent(new Event('visibilitychange'));
      });

      expect(within(card('Player 1')).getByText('1:30')).toBeInTheDocument();
    });

    it('brings the game back after closing and reopening the App', () => {
      const first = render(
        <MemoryRouter>
          <TurnTimerPage />
        </MemoryRouter>,
      );
      fireEvent.click(screen.getByRole('button', { name: 'Start' }));
      advance(4000);
      tap();
      advance(2000);
      first.unmount();
      vi.setSystemTime(Date.now() + 10_000);

      render(
        <MemoryRouter>
          <TurnTimerPage />
        </MemoryRouter>,
      );

      expect(card('Player 2')).toHaveAttribute('aria-current', 'true');
      expect(within(card('Player 1')).getByText('0:04')).toBeInTheDocument();
      expect(within(card('Player 2')).getByText('0:12')).toBeInTheDocument();
    });

    it('shows eight players on one screen', () => {
      startWith(8);

      expect(screen.getAllByRole('listitem')).toHaveLength(8);
    });
  });

  describe('limit per turn', () => {
    it('is off by default: nothing rings', () => {
      startWith(2);
      advance(600_000);

      expect(ring).not.toHaveBeenCalled();
    });

    it('rings once when it runs out and the clock keeps counting', () => {
      startWith(2, '5');
      advance(4000);
      expect(ring).not.toHaveBeenCalled();
      advance(2000);
      advance(5000);

      expect(ring).toHaveBeenCalledTimes(1);
      expect(
        within(card('Player 1')).getAllByText(/0:11/).length,
      ).toBeGreaterThan(0);
    });

    it('rings again in the next turn that runs out', () => {
      startWith(2, '2');
      advance(3000);
      tap();
      advance(3000);

      expect(ring).toHaveBeenCalledTimes(2);
    });

    it('stays silent when sound is off in Settings', () => {
      localStorage.setItem(
        'meeple.settings',
        JSON.stringify({ soundOn: false }),
      );
      startWith(2, '1');
      advance(3000);

      expect(ring).not.toHaveBeenCalled();
    });
  });

  describe('screen on', () => {
    it('asks for a wake lock during a game and lets it go when the game ends', async () => {
      const release = vi.fn().mockResolvedValue(undefined);
      const request = vi.fn().mockResolvedValue({ release });
      vi.stubGlobal('navigator', { ...navigator, wakeLock: { request } });

      startWith(2);
      await act(async () => {
        await Promise.resolve();
      });
      expect(request).toHaveBeenCalledWith('screen');

      fireEvent.click(screen.getByRole('button', { name: 'End game' }));
      expect(release).toHaveBeenCalled();
      vi.unstubAllGlobals();
    });

    it('plays on when the browser has no wake lock', () => {
      startWith(2);

      expect(card('Player 1')).toHaveAttribute('aria-current', 'true');
    });
  });

  describe('ending the game', () => {
    it("shows each player's total time and average turn, then starts a new game", () => {
      startWith(2);
      advance(4000);
      tap();
      advance(6000);
      tap();
      advance(2000);
      fireEvent.click(screen.getByRole('button', { name: 'End game' }));

      const row1 = screen.getByRole('row', { name: /Player 1/ });
      expect(
        within(row1)
          .getAllByRole('cell')
          .map((c) => c.textContent),
      ).toEqual(['0:06', '0:03']);
      const row2 = screen.getByRole('row', { name: /Player 2/ });
      expect(
        within(row2)
          .getAllByRole('cell')
          .map((c) => c.textContent),
      ).toEqual(['0:06', '0:06']);

      fireEvent.click(screen.getByRole('button', { name: 'New game' }));
      expect(screen.getByRole('button', { name: 'Start' })).toBeVisible();
    });
  });
});

describe('TurnTimerPage with a stored game of an unknown shape', () => {
  it('starts from setup instead of crashing', () => {
    localStorage.setItem('meeple.timer', JSON.stringify({ players: [{}] }));

    render(
      <MemoryRouter>
        <TurnTimerPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('button', { name: 'Start' })).toBeVisible();
  });
});
