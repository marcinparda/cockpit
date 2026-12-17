import { render, screen, fireEvent } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import * as dataAccess from '@cockpit-app/habits-data-access';
import { SettingsPage } from './SettingsPage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import { createFreezeMock } from '@cockpit-app/habits-data-access/testing';
import { addDays, toDateKey } from '@cockpit-app/habits-ui';

vi.mock('@cockpit-app/habits-data-access', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSettings: vi.fn(),
  useUpdateSettings: vi.fn(),
  useFreezes: vi.fn(),
}));

function makeQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function withProviders(ui: React.ReactElement) {
  return (
    <MemoryRouter>
      <QueryClientProvider client={makeQueryClient()}>{ui}</QueryClientProvider>
    </MemoryRouter>
  );
}

describe('SettingsPage', () => {
  const mockMutate = vi.fn();

  beforeEach(() => {
    // notifications_enabled: true so clicking disables it — calls mutate synchronously
    vi.mocked(dataAccess.useSettings).mockReturnValue({
      isLoading: false,
      data: {
        id: 'settings-1',
        user_id: 'user-1',
        notifications_enabled: true,
        week_start_day: 0,
      },
      error: null,
    } as any);

    vi.mocked(dataAccess.useFreezes).mockReturnValue({ data: [] } as any);
    vi.mocked(dataAccess.useUpdateSettings).mockReturnValue({
      mutate: mockMutate,
      isPending: false,
    } as any);
  });

  it('has a Streak freezes row with counts that opens the Freezes page', () => {
    const today = toDateKey(new Date());
    vi.mocked(dataAccess.useFreezes).mockReturnValue({
      data: [
        createFreezeMock({ start_date: today, end_date: addDays(today, 2) }),
        createFreezeMock({
          start_date: addDays(today, 5),
          end_date: addDays(today, 6),
        }),
        createFreezeMock({
          start_date: addDays(today, -9),
          end_date: addDays(today, -8),
        }),
      ],
    } as any);

    render(withProviders(<SettingsPage />));

    const row = screen.getByRole('link', { name: /Streak freezes/ });
    expect(row).toHaveAttribute('href', '/settings/freezes');
    expect(row).toHaveTextContent('1 active · 1 upcoming');
  });

  it('push toggle calls PATCH /api/v1/habits/settings on change', () => {
    render(withProviders(<SettingsPage />));

    const toggle = screen.getByTestId('push-toggle');
    fireEvent.click(toggle);

    expect(mockMutate).toHaveBeenCalledWith({
      notifications_enabled: false,
      push_subscription: null,
    });
  });

  const reminderTrigger = () =>
    screen.getByRole('button', { name: /^Reminder time/ });

  /** Opens the clock dial and taps a mark, e.g. `Hour 07` or `Minute 45`. */
  async function pick(mark: string) {
    await userEvent.click(reminderTrigger());
    if (mark.startsWith('Minute')) {
      await userEvent.click(
        await screen.findByRole('button', { name: 'Edit minute' }),
      );
    }
    await userEvent.click(await screen.findByRole('button', { name: mark }));
  }

  function storeReminder() {
    vi.mocked(dataAccess.useSettings).mockReturnValue({
      isLoading: false,
      data: {
        id: 'settings-1',
        user_id: 'user-1',
        notifications_enabled: true,
        reminder_time: '08:30:00',
        timezone: 'Europe/Warsaw',
      },
      error: null,
    } as any);
  }

  it('does not render a native time input', () => {
    const { container } = render(withProviders(<SettingsPage />));
    expect(container.querySelector('input[type="time"]')).toBeNull();
  });

  it('setting a reminder hour saves it with the browser timezone by default', async () => {
    render(withProviders(<SettingsPage />));
    await pick('Hour 07');
    expect(mockMutate).toHaveBeenCalledWith({
      reminder_time: '07:00',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
  });

  it('shows the stored reminder time', () => {
    storeReminder();
    render(withProviders(<SettingsPage />));
    expect(reminderTrigger()).toHaveTextContent('08:30');
  });

  it('keeps the stored timezone when changing the minute', async () => {
    storeReminder();
    render(withProviders(<SettingsPage />));
    await pick('Minute 45');
    expect(mockMutate).toHaveBeenCalledWith({ reminder_time: '08:45' });
  });

  it('keeps the stored timezone when changing the hour', async () => {
    storeReminder();
    render(withProviders(<SettingsPage />));
    await pick('Hour 21');
    expect(mockMutate).toHaveBeenCalledWith({ reminder_time: '21:30' });
  });

  it('disables the time picker while the update is pending', () => {
    storeReminder();
    vi.mocked(dataAccess.useUpdateSettings).mockReturnValue({
      mutate: mockMutate,
      isPending: true,
    } as any);
    render(withProviders(<SettingsPage />));
    expect(reminderTrigger()).toBeDisabled();
  });

  it('clear button unsets the reminder time', () => {
    vi.mocked(dataAccess.useSettings).mockReturnValue({
      isLoading: false,
      data: {
        id: 'settings-1',
        user_id: 'user-1',
        notifications_enabled: true,
        reminder_time: '08:30:00',
        timezone: 'UTC',
      },
      error: null,
    } as any);
    render(withProviders(<SettingsPage />));
    fireEvent.click(screen.getByTestId('reminder-clear'));
    expect(mockMutate).toHaveBeenCalledWith({ reminder_time: null });
  });

  it('enables push notifications when permission granted and subscription succeeds', async () => {
    vi.mocked(dataAccess.useSettings).mockReturnValue({
      isLoading: false,
      data: {
        id: 'settings-1',
        user_id: 'user-1',
        notifications_enabled: false,
        week_start_day: 0,
      },
      error: null,
    } as any);

    // Mock Notification.requestPermission to return 'granted'
    Object.defineProperty(window, 'Notification', {
      value: { requestPermission: vi.fn().mockResolvedValue('granted') },
      writable: true,
    });

    // Mock fetch for VAPID key
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({ public_key: 'test_vapid_key' }),
    } as any);

    // Mock navigator.serviceWorker
    Object.defineProperty(navigator, 'serviceWorker', {
      value: {
        ready: Promise.resolve({
          pushManager: {
            subscribe: vi.fn().mockResolvedValue({
              toJSON: vi
                .fn()
                .mockReturnValue({ endpoint: 'https://test.push', keys: {} }),
            }),
          },
        }),
      },
      writable: true,
    });

    render(withProviders(<SettingsPage />));
    const toggle = screen.getByTestId('push-toggle');
    fireEvent.click(toggle);

    // Wait for the async flow to complete
    await screen.findByTestId('push-toggle');
    expect(mockMutate).toHaveBeenCalledWith(
      expect.objectContaining({ notifications_enabled: true }),
    );
  });

  it('renders loading state while settings load', () => {
    vi.mocked(dataAccess.useSettings).mockReturnValue({
      isLoading: true,
      data: undefined,
      error: null,
    } as any);

    render(withProviders(<SettingsPage />));

    expect(screen.getByText(/Loading/i)).toBeInTheDocument();
  });

  it('shows push error when permission is denied', async () => {
    vi.mocked(dataAccess.useSettings).mockReturnValue({
      isLoading: false,
      data: {
        id: 'settings-1',
        user_id: 'user-1',
        notifications_enabled: false,
        week_start_day: 0,
      },
      error: null,
    } as any);

    // Mock Notification.requestPermission to return 'denied'
    Object.defineProperty(window, 'Notification', {
      value: { requestPermission: vi.fn().mockResolvedValue('denied') },
      writable: true,
    });

    render(withProviders(<SettingsPage />));
    const toggle = screen.getByTestId('push-toggle');
    fireEvent.click(toggle);

    // Wait for async permission check
    await screen.findByRole('alert');
    expect(screen.getByRole('alert')).toHaveTextContent(/denied/i);
  });

  it('shows an error when saving settings fails', () => {
    vi.mocked(dataAccess.useUpdateSettings).mockReturnValue({
      mutate: mockMutate,
      isPending: false,
      isError: true,
    } as any);

    render(withProviders(<SettingsPage />));

    expect(screen.getByRole('alert')).toHaveTextContent(
      "Couldn't save your settings",
    );
  });
});
