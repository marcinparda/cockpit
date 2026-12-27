import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SpyPage } from './SpyPage';
import { WORDS } from './spy/words';

const { ring } = vi.hoisted(() => ({ ring: vi.fn() }));
vi.mock('./timer/ring', () => ({ ring, unlockSound: vi.fn() }));

function renderPage() {
  return render(
    <MemoryRouter>
      <SpyPage />
    </MemoryRouter>,
  );
}

function start(players: string, spies = '1') {
  fireEvent.change(screen.getByLabelText('Number of players'), {
    target: { value: players },
  });
  fireEvent.change(screen.getByLabelText('Number of spies'), {
    target: { value: spies },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Start' }));
}

const hold = () =>
  fireEvent.pointerDown(
    screen.getByRole('button', { name: 'Hold to see your role' }),
  );
const release = () =>
  fireEvent.pointerUp(
    screen.getByRole('button', { name: 'Hold to see your role' }),
  );

/** Every player's role, read by holding the card in turn. */
function readRoles(players: number) {
  const roles: string[] = [];
  for (let i = 1; i <= players; i++) {
    fireEvent.click(screen.getByRole('button', { name: `I am player ${i}` }));
    hold();
    roles.push(screen.getByTestId('role').textContent ?? '');
    release();
    fireEvent.click(screen.getByRole('button', { name: /^Hide and/ }));
  }
  return roles;
}

describe('SpyPage', () => {
  beforeEach(() => {
    localStorage.clear();
    ring.mockClear();
    vi.spyOn(Math, 'random').mockReturnValue(0);
  });
  afterEach(() => vi.restoreAllMocks());

  it('plays a round: every player sees a role, the reveal names the word and the spy', () => {
    renderPage();
    start('5', '2');

    const roles = readRoles(5);
    const spies = roles.filter((r) => /spy/i.test(r));
    expect(spies).toHaveLength(2);
    const word = roles.find((r) => !/spy/i.test(r));
    expect(word).toBe(WORDS['Jedzenie'][0]);

    fireEvent.click(screen.getByRole('button', { name: 'Reveal' }));
    expect(screen.getByTestId('revealed-word')).toHaveTextContent(word ?? '');
    expect(screen.getByTestId('revealed-spies')).toHaveTextContent(
      'Player 1, Player 2',
    );
  });

  it('shows a role only while the card is held', () => {
    renderPage();
    start('3');
    fireEvent.click(screen.getByRole('button', { name: 'I am player 1' }));

    expect(screen.queryByTestId('role')).not.toBeInTheDocument();
    hold();
    expect(screen.getByTestId('role')).toBeInTheDocument();
    release();
    expect(screen.queryByTestId('role')).not.toBeInTheDocument();

    hold();
    fireEvent.pointerLeave(
      screen.getByRole('button', { name: 'Hold to see your role' }),
    );
    expect(screen.queryByTestId('role')).not.toBeInTheDocument();
  });

  it('puts a pass step before every player, with no role on it', () => {
    renderPage();
    start('3');

    expect(screen.getByText(/Give the phone to/)).toHaveTextContent('Player 1');
    fireEvent.click(screen.getByRole('button', { name: 'I am player 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hide and pass on' }));

    expect(screen.getByText(/Give the phone to/)).toHaveTextContent('Player 2');
    expect(screen.queryByTestId('role')).not.toBeInTheDocument();
  });

  it('lands on the pass step after the App is closed and reopened, never on a role', () => {
    const first = renderPage();
    start('4');
    fireEvent.click(screen.getByRole('button', { name: 'I am player 1' }));
    hold();
    first.unmount();

    renderPage();

    expect(screen.getByRole('button', { name: 'I am player 1' })).toBeVisible();
    expect(screen.queryByTestId('role')).not.toBeInTheDocument();
  });

  it('tells a spy only that they are a spy, and the category only with the hint on', () => {
    renderPage();
    start('3');
    fireEvent.click(screen.getByRole('button', { name: 'I am player 1' }));
    hold();
    expect(screen.getByTestId('role')).toHaveTextContent('You are a spy');
    expect(screen.getByTestId('role')).not.toHaveTextContent(/spies|Category/);
  });

  it('shows spies the category when the hint is on', () => {
    renderPage();
    fireEvent.click(screen.getByRole('switch', { name: /category/ }));
    start('3');
    fireEvent.click(screen.getByRole('button', { name: 'I am player 1' }));
    hold();
    expect(screen.getByTestId('role')).toHaveTextContent('Category: Jedzenie');
  });

  it('refuses more spies than fewer than half of the players, naming the maximum', () => {
    renderPage();
    fireEvent.change(screen.getByLabelText('Number of players'), {
      target: { value: '5' },
    });
    fireEvent.change(screen.getByLabelText('Number of spies'), {
      target: { value: '3' },
    });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'At most 2 spies with 5 players.',
    );
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
  });

  it('raises players and spies by buttons, the spies only up to the maximum', () => {
    renderPage();
    for (let i = 0; i < 2; i++)
      fireEvent.click(screen.getByRole('button', { name: 'More players' }));
    expect(screen.getByLabelText('Number of players')).toHaveValue(6);

    fireEvent.click(screen.getByRole('button', { name: 'More spies' }));
    expect(screen.getByLabelText('Number of spies')).toHaveValue(2);
    expect(screen.getByRole('button', { name: 'More spies' })).toBeDisabled();
  });

  it('needs at least three players and one category', () => {
    renderPage();
    fireEvent.change(screen.getByLabelText('Number of players'), {
      target: { value: '2' },
    });
    expect(screen.getByRole('alert')).toHaveTextContent('At least 3 players');

    fireEvent.change(screen.getByLabelText('Number of players'), {
      target: { value: '120' },
    });
    expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled();

    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'at least one category',
    );
  });

  it('draws words from the chosen categories only', () => {
    renderPage();
    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Sport' }));
    start('3', '1');

    const roles = readRoles(3);
    expect(roles.find((r) => !/spy/i.test(r))).toBe(WORDS['Sport'][0]);
  });

  it('names the player who starts the discussion', () => {
    renderPage();
    start('3');
    readRoles(3);

    expect(screen.getByText(/starts\./)).toHaveTextContent('Player 1 starts.');
  });

  it('starts a new round with the same settings and a new word', () => {
    renderPage();
    start('4', '1');
    const first = readRoles(4).find((r) => !/spy/i.test(r));
    fireEvent.click(screen.getByRole('button', { name: 'Reveal' }));

    fireEvent.click(screen.getByRole('button', { name: 'New round' }));

    expect(screen.getByRole('button', { name: 'I am player 1' })).toBeVisible();
    const second = readRoles(4).find((r) => !/spy/i.test(r));
    expect(second).not.toBe(first);
  });

  describe('discussion timer', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    function discuss(minutes?: string) {
      renderPage();
      if (minutes)
        fireEvent.change(screen.getByLabelText(/Discussion timer/), {
          target: { value: minutes },
        });
      start('3');
      readRoles(3);
    }

    it('is off by default: no timer, no ring', () => {
      discuss();
      act(() => void vi.advanceTimersByTime(10 * 60_000));

      expect(screen.queryByRole('timer')).not.toBeInTheDocument();
      expect(ring).not.toHaveBeenCalled();
    });

    it('counts down and rings once when the time runs out', () => {
      discuss('1');
      expect(screen.getByRole('timer')).toHaveTextContent('1:00');

      act(() => void vi.advanceTimersByTime(30_000));
      expect(screen.getByRole('timer')).toHaveTextContent('0:30');
      expect(ring).not.toHaveBeenCalled();

      act(() => void vi.advanceTimersByTime(31_000));
      expect(screen.getByRole('timer')).toHaveTextContent("Time's up!");
      act(() => void vi.advanceTimersByTime(5_000));
      expect(ring).toHaveBeenCalledTimes(1);
    });
  });
});
