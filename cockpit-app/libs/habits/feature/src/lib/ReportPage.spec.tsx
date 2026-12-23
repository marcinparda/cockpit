import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import * as dataAccess from '@cockpit-app/habits-data-access';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { ReportPage } from './ReportPage';

vi.mock('@cockpit-app/habits-data-access', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSettings: () => ({
    data: { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
    isLoading: false,
  }),
  useUpdateSettings: () => ({ mutate: vi.fn() }),
  useHabitReport: vi.fn(),
}));

const report: dataAccess.HabitReport = {
  from_date: '2026-12-01',
  to_date: '2026-12-14',
  previous_from_date: '2026-11-17',
  previous_to_date: '2026-11-30',
  summary: {
    done: 3,
    due: 4,
    rate: 0.75,
    previous_rate: 0.5,
    change_pp: 25,
    perfect_days: 2,
  },
  habits: [
    {
      habit_id: 'a',
      name: 'Run',
      icon: 'Running',
      done: 3,
      due: 4,
      rate: 0.75,
      previous_due: 4,
      change: 1,
      is_new: false,
      streak: { current: 2, best: 3, broken: [], frozen: 0 },
    },
  ],
  numbers: [],
  journal: [
    {
      habit_id: 'j',
      name: 'Gratitude',
      icon: 'Smile',
      entries: [{ date: '2026-12-01', text: 'Sunshine' }],
    },
  ],
};

function Location() {
  const l = useLocation();
  return <div data-testid="location">{l.pathname + l.search}</div>;
}

function renderPage(url = '/report?from=2026-12-01&to=2026-12-14') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/report" element={<ReportPage />} />
        <Route path="/habits/:id" element={<div>detail</div>} />
      </Routes>
      <Location />
    </MemoryRouter>,
  );
}

describe('ReportPage', () => {
  beforeEach(() => {
    vi.mocked(dataAccess.useHabitReport).mockReturnValue({
      data: report,
      isLoading: false,
      isError: false,
    } as never);
  });

  it('asks for the Report period of the URL', () => {
    renderPage();
    expect(dataAccess.useHabitReport).toHaveBeenCalledWith(
      '2026-12-01',
      '2026-12-14',
    );
  });

  it('shows the summary, the Habit row and the journal', () => {
    renderPage();
    expect(screen.getByTestId('completion-rate')).toHaveTextContent('75%');
    expect(screen.getByTestId('completion-count')).toHaveTextContent('3/4');
    expect(screen.getByText('+25 pp vs previous period')).toBeInTheDocument();
    expect(screen.getByText('2 perfect days')).toBeInTheDocument();
    expect(screen.getByText('streak 2, best 3')).toBeInTheDocument();
    expect(screen.getByText('Dec 1: Sunshine')).toBeInTheDocument();
  });

  it('opens the Habit detail page from a row', () => {
    renderPage();
    fireEvent.click(screen.getByTestId('report-row'));
    expect(screen.getByText('detail')).toBeInTheDocument();
  });

  it('puts a changed range in the URL', () => {
    renderPage();
    fireEvent.change(screen.getByLabelText('From'), {
      target: { value: '2026-12-05' },
    });
    expect(screen.getByTestId('location')).toHaveTextContent(
      'from=2026-12-05&to=2026-12-14',
    );
  });

  it('copies the whole report and a journal as Markdown', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Copy as Markdown' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(writeText.mock.calls[0][0]).toContain('### Habits · Dec 1–14, 2026');

    fireEvent.click(
      screen.getByRole('button', { name: 'Copy Gratitude as Markdown' }),
    );
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
    expect(writeText.mock.calls[1][0]).toBe('**Gratitude**\n- Dec 1: Sunshine');
  });
});
