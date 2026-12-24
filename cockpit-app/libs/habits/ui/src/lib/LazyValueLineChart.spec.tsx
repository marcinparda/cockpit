import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { LazyValueLineChart } from './LazyValueLineChart';

vi.mock('./ValueLineChart', () => ({
  ValueLineChart: () => <div data-testid="chart" />,
}));

describe('LazyValueLineChart', () => {
  it('shows a loading fallback, then the chart once its chunk has loaded', async () => {
    render(<LazyValueLineChart data={[]} />);

    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    expect(await screen.findByTestId('chart')).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Loading' })).toBeNull();
  });
});
