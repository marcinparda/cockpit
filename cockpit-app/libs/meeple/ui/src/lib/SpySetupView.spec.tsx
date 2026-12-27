import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { SpySetupView } from './SpySetupView';
import type { SpySetup } from './spyShared';

const initial: SpySetup = {
  players: 4,
  spies: 1,
  categories: ['A', 'B'],
  hint: false,
  timerMinutes: null,
};

function renderSetup(onStart = vi.fn()) {
  render(
    <MemoryRouter>
      <SpySetupView
        initial={initial}
        categories={['A', 'B']}
        onStart={onStart}
      />
    </MemoryRouter>,
  );
  return onStart;
}

describe('SpySetupView', () => {
  it('starts with the remembered choice, no hint and no timer', () => {
    const onStart = renderSetup();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(onStart).toHaveBeenCalledWith(initial);
  });

  it('starts with the typed timer, the hint and the chosen categories', () => {
    const onStart = renderSetup();
    fireEvent.click(screen.getByRole('switch'));
    fireEvent.click(screen.getByRole('checkbox', { name: 'B' }));
    fireEvent.change(screen.getByLabelText(/Discussion timer/), {
      target: { value: '5' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(onStart).toHaveBeenCalledWith({
      ...initial,
      categories: ['A'],
      hint: true,
      timerMinutes: 5,
    });
  });

  it('does not go below three players or one spy by the buttons', () => {
    renderSetup();
    fireEvent.click(screen.getByRole('button', { name: 'Fewer players' }));
    expect(
      screen.getByRole('button', { name: 'Fewer players' }),
    ).toBeDisabled();
    expect(screen.getByLabelText('Number of players')).toHaveValue(3);
    expect(screen.getByRole('button', { name: 'Fewer spies' })).toBeDisabled();
  });

  it('refuses a timer that is not a number of minutes', () => {
    renderSetup();
    fireEvent.change(screen.getByLabelText(/Discussion timer/), {
      target: { value: '-3' },
    });
    expect(screen.getByRole('alert')).toHaveTextContent('number of minutes');
  });

  it('says "1 spy" when only one is allowed', () => {
    renderSetup();
    fireEvent.change(screen.getByLabelText('Number of spies'), {
      target: { value: '2' },
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'At most 1 spy with 4 players.',
    );
  });
});
