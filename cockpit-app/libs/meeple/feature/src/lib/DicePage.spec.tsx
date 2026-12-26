import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DicePage, ROLL_3D_FALLBACK_MS, ROLL_MS } from './DicePage';

const { canUse3D } = vi.hoisted(() => ({ canUse3D: vi.fn(() => false) }));
vi.mock('@cockpit-app/meeple-ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cockpit-app/meeple-ui')>()),
  canUse3D,
}));
// The 3D table needs WebGL: this stands in for it and stops on whatever it is given.
vi.mock('../../../ui/src/lib/dice3d/DiceTable3D', () => ({
  default: ({
    roll,
    style,
    throwing,
    onSettled,
  }: {
    roll: { yellow: number; red: number } | null;
    style: string;
    throwing: boolean;
    onSettled: () => void;
  }) => (
    <div
      data-testid="table3d"
      data-style={style}
      data-throwing={String(throwing)}
    >
      {roll ? `${roll.yellow}+${roll.red}` : 'empty'}
      <button type="button" onClick={onSettled}>
        stop
      </button>
    </div>
  ),
}));

function renderPage() {
  return render(
    <MemoryRouter>
      <DicePage />
    </MemoryRouter>,
  );
}

const start = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Start' }));
const tap = () =>
  fireEvent.click(
    screen.getByRole('button', { name: /Roll the dice|Rolling/ }),
  );
const settle = () =>
  act(() => {
    vi.advanceTimersByTime(ROLL_MS);
  });

describe('DicePage', () => {
  beforeEach(() => {
    localStorage.clear();
    canUse3D.mockReturnValue(false);
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('sets up Catan with fair dice by default, and rolls a yellow and a red die', () => {
    renderPage();
    expect(screen.getByRole('radio', { name: 'Catan' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Fair dice' })).toBeChecked();
    start();

    tap();
    settle();

    expect(screen.getByRole('img', { name: 'Yellow die 1' })).toBeVisible();
    expect(screen.getByRole('img', { name: 'Red die 1' })).toBeVisible();
    expect(screen.queryByRole('img', { name: /Event die/ })).toBeNull();
    expect(screen.getByRole('status', { name: 'Sum' })).toHaveTextContent('2');
  });

  it('adds the event die for Cities & Knights', () => {
    renderPage();
    fireEvent.click(screen.getByRole('checkbox', { name: /Cities/ }));
    start();

    tap();
    settle();

    expect(screen.getByRole('img', { name: 'Event die: Ship' })).toBeVisible();
  });

  it('offers no expansions for another two-dice game', () => {
    renderPage();
    fireEvent.click(
      screen.getByRole('radio', { name: 'Another two-dice game' }),
    );
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('ignores a second tap during a roll', () => {
    renderPage();
    start();

    tap();
    tap();
    tap();
    settle();

    expect(screen.getByRole('listitem', { name: 'Sum 2: 1' })).toBeVisible();
    expect(screen.getAllByRole('listitem', { name: /^Sum 2: / })).toHaveLength(
      1,
    );
    expect(screen.getByText('1+1=2')).toBeVisible();
  });

  it('draws the combination the source points at: 0.5 is yellow 4, red 1', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    renderPage();
    start();
    tap();
    settle();
    expect(screen.getByRole('status', { name: 'Sum' })).toHaveTextContent('5');
  });

  it('remembers the history, the counts and the last choice after closing the App', () => {
    const first = renderPage();
    fireEvent.click(screen.getByRole('checkbox', { name: /Cities/ }));
    fireEvent.click(screen.getByRole('switch', { name: 'Fair dice' }));
    start();
    tap();
    settle();
    first.unmount();

    renderPage();

    expect(screen.getByRole('img', { name: 'Event die: Ship' })).toBeVisible();
    expect(screen.getByRole('listitem', { name: 'Sum 2: 1' })).toBeVisible();
    expect(screen.getByText('Ordinary dice')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'New game' }));
    expect(screen.getByRole('checkbox', { name: /Cities/ })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Fair dice' })).not.toBeChecked();
  });

  describe('with 3D', () => {
    beforeEach(() => canUse3D.mockReturnValue(true));

    const table = async () => screen.findByTestId('table3d');

    it('throws the drawn roll in 3D and shows the sum only once the dice stopped', async () => {
      vi.useRealTimers();
      renderPage();
      start();
      tap();
      expect(await table()).toHaveTextContent('1+1');
      expect(screen.queryByRole('status', { name: 'Sum' })).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: 'stop' }));

      expect(screen.getByRole('status', { name: 'Sum' })).toHaveTextContent(
        '2',
      );
      expect(screen.getByText('1+1=2')).toBeVisible();
    });

    it('shows the result when the throw never reports back', async () => {
      renderPage();
      start();
      tap();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(ROLL_3D_FALLBACK_MS);
      });
      expect(screen.getByRole('status', { name: 'Sum' })).toBeVisible();
    });

    it('changes the style without a new roll and keeps it after closing the App', async () => {
      vi.useRealTimers();
      const first = renderPage();
      start();
      tap();
      await table();
      fireEvent.click(screen.getByRole('button', { name: 'stop' }));
      expect(screen.getByRole('radio', { name: 'Wood' })).toBeChecked();

      fireEvent.click(screen.getByRole('radio', { name: 'Ink' }));

      expect(screen.getByRole('radio', { name: 'Ink' })).toBeChecked();
      expect(screen.getByTestId('table3d')).toHaveAttribute(
        'data-style',
        'ink',
      );
      expect(screen.getByTestId('table3d')).toHaveAttribute(
        'data-throwing',
        'false',
      );
      expect(
        screen.getAllByRole('listitem', { name: /^Sum 2: / }),
      ).toHaveLength(1);
      expect(screen.getByText('1+1=2')).toBeVisible();
      first.unmount();

      renderPage();
      expect(screen.getByRole('radio', { name: 'Ink' })).toBeChecked();
    });
  });

  it('uses the flat dice without 3D: no style choice', () => {
    renderPage();
    start();
    tap();
    settle();
    expect(screen.queryByTestId('table3d')).toBeNull();
    expect(screen.queryByRole('radiogroup', { name: 'Dice style' })).toBeNull();
  });
});
