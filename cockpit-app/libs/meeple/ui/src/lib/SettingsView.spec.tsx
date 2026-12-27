import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { SettingsView } from './SettingsView';

describe('SettingsView', () => {
  it('shows the sound state and the App version', () => {
    render(
      <MemoryRouter>
        <SettingsView soundOn onSoundChange={vi.fn()} version="abc1234" />
      </MemoryRouter>,
    );

    expect(screen.getByRole('switch', { name: 'Sound' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByText('Version abc1234')).toBeInTheDocument();
  });

  it('asks to turn sound off', () => {
    const onSoundChange = vi.fn();
    render(
      <MemoryRouter>
        <SettingsView soundOn onSoundChange={onSoundChange} version="x" />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('switch', { name: 'Sound' }));

    expect(onSoundChange).toHaveBeenCalledWith(false);
  });
});
