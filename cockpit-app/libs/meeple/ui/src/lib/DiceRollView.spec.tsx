import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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

vi.mock('./dice3d/DiceTable3D', () => ({
  default: ({
    onUnavailable,
    roll,
    style,
  }: {
    style: string;
    onUnavailable: () => void;
    roll: unknown;
  }) => {
    if (style === 'explode') throw new Error('chunk failed');
    return (
      <div data-testid="table3d" data-has-roll={String(!!roll)}>
        <button type="button" onClick={onUnavailable}>
          no webgl
        </button>
      </div>
    );
  },
}));

describe('DiceRollView in 3D', () => {
  const three = { use3d: true, onStyleChange: vi.fn(), onSettled: vi.fn() };
  const last = { yellow: 3, red: 4, event: null };

  it('draws the 3D table with the sum and a style button of three parts', async () => {
    renderView({ ...three, current: last });
    expect(await screen.findByTestId('table3d')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /^Yellow die/ })).toBeNull();
    expect(screen.getByRole('status', { name: 'Sum' })).toHaveTextContent('7');
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual([
      'Wood',
      'Resin',
      'Ink',
    ]);
    expect(screen.getByRole('radio', { name: 'Wood' })).toBeChecked();
  });

  it('lights the active style and reports a tap on another one', async () => {
    renderView({ ...three, current: last, style: 'resin' });
    await screen.findByTestId('table3d');
    expect(screen.getByRole('radio', { name: 'Resin' })).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: 'Ink' }));
    expect(three.onStyleChange).toHaveBeenCalledWith('ink');
  });

  it('hides the sum while the dice are thrown and ignores style taps then', async () => {
    three.onStyleChange.mockClear();
    renderView({
      ...three,
      current: last,
      incoming: { yellow: 1, red: 1, event: null },
      rolling: true,
    });
    await screen.findByTestId('table3d');
    expect(screen.queryByRole('status', { name: 'Sum' })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Ink' }));
    expect(three.onStyleChange).not.toHaveBeenCalled();
  });

  it('falls back to the flat dice when the 3D table is unavailable', async () => {
    renderView({ ...three, current: last });
    fireEvent.click(await screen.findByRole('button', { name: 'no webgl' }));
    await waitFor(() =>
      expect(screen.getByRole('img', { name: 'Yellow die 3' })).toBeVisible(),
    );
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });

  it('falls back to the flat dice when the 3D code fails to load', async () => {
    const error = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const onSettled = vi.fn();
    renderView({
      ...three,
      onSettled,
      current: last,
      style: 'explode' as never,
    });
    await waitFor(() =>
      expect(screen.getByRole('img', { name: 'Yellow die 3' })).toBeVisible(),
    );
    expect(onSettled).toHaveBeenCalled();
    error.mockRestore();
  });

  it('draws the flat dice when 3D is off', () => {
    renderView({ current: last });
    expect(screen.getByRole('img', { name: 'Red die 4' })).toBeVisible();
    expect(screen.queryByTestId('table3d')).toBeNull();
  });
});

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
