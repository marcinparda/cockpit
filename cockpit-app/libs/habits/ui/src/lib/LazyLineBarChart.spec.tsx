import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { LazyLineBarChart } from './LazyLineBarChart';

vi.mock('./LineBarChart', () => ({
  LineBarChart: () => <div data-testid="chart" />,
}));

describe('LazyLineBarChart', () => {
  it('shows a loading fallback, then the chart once its chunk has loaded', async () => {
    render(<LazyLineBarChart data={[]} />);

    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    expect(await screen.findByTestId('chart')).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Loading' })).toBeNull();
  });
});
