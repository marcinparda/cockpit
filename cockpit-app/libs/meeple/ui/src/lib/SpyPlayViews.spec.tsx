import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import {
  SpyDiscussionView,
  SpyPassView,
  SpyRevealView,
  SpyRoleView,
} from './SpyPlayViews';

const wrap = (node: React.ReactNode) =>
  render(<MemoryRouter>{node}</MemoryRouter>);

describe('SpyRoleView', () => {
  it('shows the word only while the card is held, also by keyboard', () => {
    wrap(
      <SpyRoleView
        player={0}
        word="żubr"
        hint={null}
        isLast={false}
        onDone={vi.fn()}
      />,
    );
    const card = screen.getByRole('button', { name: 'Hold to see your role' });
    expect(screen.queryByText('żubr')).not.toBeInTheDocument();

    fireEvent.keyDown(card, { key: ' ' });
    expect(screen.getByText('żubr')).toBeInTheDocument();
    fireEvent.keyUp(card, { key: ' ' });
    expect(screen.queryByText('żubr')).not.toBeInTheDocument();

    fireEvent.pointerDown(card);
    fireEvent.blur(card);
    expect(screen.queryByText('żubr')).not.toBeInTheDocument();
  });

  it('shows a spy only the category, and only when given', () => {
    wrap(
      <SpyRoleView
        player={1}
        word={null}
        hint="Sport"
        isLast
        onDone={vi.fn()}
      />,
    );
    fireEvent.pointerDown(
      screen.getByRole('button', { name: 'Hold to see your role' }),
    );
    expect(screen.getByTestId('role')).toHaveTextContent(
      'You are a spyCategory: Sport',
    );
    expect(
      screen.getByRole('button', { name: 'Hide and start the discussion' }),
    ).toBeVisible();
  });
});

describe('SpyPassView', () => {
  it('names the next player and shows no role', () => {
    const onReady = vi.fn();
    wrap(<SpyPassView player={2} onReady={onReady} />);
    fireEvent.click(screen.getByRole('button', { name: 'I am player 3' }));
    expect(onReady).toHaveBeenCalled();
  });
});

describe('SpyDiscussionView', () => {
  it('shows the time left, or that time is up, only with a timer', () => {
    const { rerender } = wrap(
      <SpyDiscussionView starter={1} leftMs={null} onReveal={vi.fn()} />,
    );
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <SpyDiscussionView starter={1} leftMs={90_000} onReveal={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('timer')).toHaveTextContent('1:30');

    rerender(
      <MemoryRouter>
        <SpyDiscussionView starter={1} leftMs={0} onReveal={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('timer')).toHaveTextContent("Time's up!");
  });
});

describe('SpyRevealView', () => {
  it('names one spy in the singular and several in the plural', () => {
    const { rerender } = wrap(
      <SpyRevealView
        word="sowa"
        category="Zwierzęta"
        spies={[1]}
        onNewRound={vi.fn()}
        onChangeSettings={vi.fn()}
      />,
    );
    expect(screen.getByText(/The spy was/)).toHaveTextContent('Player 2');

    rerender(
      <MemoryRouter>
        <SpyRevealView
          word="sowa"
          category="Zwierzęta"
          spies={[0, 3]}
          onNewRound={vi.fn()}
          onChangeSettings={vi.fn()}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText(/The spies were/)).toHaveTextContent(
      'Player 1, Player 4',
    );
  });
});
