import { render, screen } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import '@testing-library/jest-dom';
import * as dataAccess from '@cockpit-app/habits-data-access';
import { MemoryRouter } from 'react-router-dom';
import { ReportPage } from './ReportPage';
import { deviceTimeZone, todayIn } from './today';

vi.mock('@cockpit-app/habits-data-access', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useHabitReport: vi.fn(),
  useSettings: vi.fn(),
  useUpdateSettings: vi.fn(),
}));

const NOW = new Date('2026-12-16T12:00:00Z');
const mutate = vi.fn();

/** A zone whose calendar day differs from the device's at NOW. */
const savedZone = ['Pacific/Kiritimati', 'Pacific/Pago_Pago'].find(
  (zone) => todayIn(zone, NOW) !== todayIn(deviceTimeZone(), NOW),
) as string;

function renderPage() {
  render(
    <MemoryRouter>
      <ReportPage />
    </MemoryRouter>,
  );
}

describe('Habits "today" follows the saved Settings timezone', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    vi.clearAllMocks();
    vi.mocked(dataAccess.useUpdateSettings).mockReturnValue({
      mutate,
    } as never);
    vi.mocked(dataAccess.useHabitReport).mockReturnValue({
      isLoading: true,
    } as never);
  });
  afterEach(() => vi.useRealTimers());

  it('asks for the report period ending today in the saved timezone', () => {
    vi.mocked(dataAccess.useSettings).mockReturnValue({
      data: { timezone: savedZone },
      isLoading: false,
    } as never);
    renderPage();
    const today = todayIn(savedZone, NOW);
    expect(dataAccess.useHabitReport).toHaveBeenLastCalledWith(
      `${today.slice(0, 8)}01`,
      today,
    );
    expect(mutate).not.toHaveBeenCalled();
  });

  it('shows nothing and asks for no report while Settings load', () => {
    vi.mocked(dataAccess.useSettings).mockReturnValue({
      data: undefined,
      isLoading: true,
    } as never);
    renderPage();
    expect(screen.getByText('Loading...')).toBeInTheDocument();
    expect(dataAccess.useHabitReport).not.toHaveBeenCalled();
  });

  it('saves the device timezone once when none is saved', () => {
    vi.mocked(dataAccess.useSettings).mockReturnValue({
      data: { timezone: null, reminder_time: '08:00:00' },
      isLoading: false,
    } as never);
    renderPage();
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate).toHaveBeenCalledWith({ timezone: deviceTimeZone() });
  });

  it('stays usable on the device timezone when Settings fail to load', () => {
    vi.mocked(dataAccess.useSettings).mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
    } as never);
    renderPage();
    const today = todayIn(undefined, NOW);
    expect(dataAccess.useHabitReport).toHaveBeenLastCalledWith(
      `${today.slice(0, 8)}01`,
      today,
    );
  });
});
