import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DicePage, ROLL_MS } from './DicePage';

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
});
