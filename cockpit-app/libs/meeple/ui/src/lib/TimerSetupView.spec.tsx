import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { TimerSetupView } from './TimerSetupView';

describe('TimerSetupView', () => {
  it('starts with no limit unless one is typed', () => {
    const onStart = vi.fn();
    render(
      <MemoryRouter>
        <TimerSetupView onStart={onStart} />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(onStart.mock.calls[0][0].limitMs).toBeNull();

    fireEvent.change(screen.getByLabelText(/Limit per turn/), {
      target: { value: '90' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(onStart.mock.calls[1][0].limitMs).toBe(90_000);
  });

  it('drops the starting player marker with the last player removed', () => {
    const onStart = vi.fn();
    render(
      <MemoryRouter>
        <TimerSetupView onStart={onStart} />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByLabelText('Player 4 starts'));
    fireEvent.click(screen.getByRole('button', { name: 'Fewer players' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));

    expect(onStart.mock.calls[0][0].starting).toBe(2);
  });

  it('starts with the edited names, colours and order, the chosen player first', () => {
    const onStart = vi.fn();
    render(
      <MemoryRouter>
        <TimerSetupView onStart={onStart} />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Name of player 1'), {
      target: { value: 'Ann' },
    });
    fireEvent.click(screen.getByLabelText('Change colour of player 1'));
    fireEvent.click(screen.getByLabelText('Move player 1 down'));
    fireEvent.click(screen.getByLabelText('Move player 3 up'));
    fireEvent.click(screen.getByLabelText('Player 3 starts'));
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));

    const { players, starting } = onStart.mock.calls[0][0];
    expect(players.map((p: { name: string }) => p.name)).toEqual([
      'Player 2',
      'Player 3',
      'Ann',
      'Player 4',
    ]);
    expect(starting).toBe(2);
    expect(players[2].color).not.toBe('#e11d48');
  });

  it('adds players up to 8 and removes them down to 2', () => {
    render(
      <MemoryRouter>
        <TimerSetupView onStart={vi.fn()} />
      </MemoryRouter>,
    );

    for (let i = 0; i < 6; i++) {
      fireEvent.click(screen.getByRole('button', { name: 'More players' }));
    }
    expect(screen.getAllByRole('textbox')).toHaveLength(8);
    expect(screen.getByRole('button', { name: 'More players' })).toBeDisabled();

    for (let i = 0; i < 6; i++) {
      fireEvent.click(screen.getByRole('button', { name: 'Fewer players' }));
    }
    expect(screen.getAllByRole('textbox')).toHaveLength(2);
    expect(
      screen.getByRole('button', { name: 'Fewer players' }),
    ).toBeDisabled();
  });
});
