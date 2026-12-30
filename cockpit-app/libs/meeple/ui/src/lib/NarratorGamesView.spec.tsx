import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { NarratorGamesView } from './NarratorGamesView';

const games = [
  { id: 'g1', name: 'Catan', recordingCount: 2, downloaded: true },
  { id: 'g2', name: 'Carcassonne', recordingCount: 0, downloaded: false },
];

function renderView(props: Partial<Parameters<typeof NarratorGamesView>[0]>) {
  const onOpen = vi.fn();
  const onCreate = vi.fn();
  render(
    <MemoryRouter>
      <NarratorGamesView
        games={games}
        loading={false}
        notice={null}
        error={null}
        canCreate={false}
        onOpen={onOpen}
        onCreate={onCreate}
        {...props}
      />
    </MemoryRouter>,
  );
  return { onOpen, onCreate };
}

describe('NarratorGamesView', () => {
  it('lists the games and says which are saved on the phone', () => {
    const { onOpen } = renderView({});

    expect(screen.getByRole('button', { name: /Catan/ })).toHaveTextContent(
      'On this phone',
    );
    expect(
      screen.getByRole('button', { name: /Carcassonne/ }),
    ).toHaveTextContent('Online');
    fireEvent.click(screen.getByRole('button', { name: /Catan/ }));
    expect(onOpen).toHaveBeenCalledWith('g1');
  });

  it('hides the new game form without the permission', () => {
    renderView({});

    expect(screen.queryByLabelText('New game')).not.toBeInTheDocument();
  });

  it('adds a game for the owner', () => {
    const { onCreate } = renderView({ canCreate: true });

    fireEvent.change(screen.getByLabelText('New game'), {
      target: { value: ' Azul ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add game' }));

    expect(onCreate).toHaveBeenCalledWith('Azul');
  });

  it('shows loading, empty, notice and error states', () => {
    renderView({ games: [], loading: true });
    expect(screen.getByText('Loading the games…')).toBeInTheDocument();
  });

  it('says when there are no games, and shows a notice and an error', () => {
    renderView({ games: [], notice: 'No connection', error: 'Nope' });

    expect(screen.getByText('No games yet.')).toBeInTheDocument();
    expect(screen.getByText('No connection')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Nope');
  });
});
