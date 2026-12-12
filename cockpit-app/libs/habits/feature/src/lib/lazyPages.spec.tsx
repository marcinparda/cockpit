import { Suspense } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { SettingsPage } from './lazyPages';

vi.mock('./SettingsPage', () => ({
  SettingsPage: () => <div data-testid="settings" />,
}));

describe('lazyPages', () => {
  it('renders a page once its chunk has loaded', async () => {
    render(
      <Suspense fallback={<p>loading</p>}>
        <SettingsPage />
      </Suspense>,
    );

    expect(screen.getByText('loading')).toBeInTheDocument();
    expect(await screen.findByTestId('settings')).toBeInTheDocument();
  });
});
