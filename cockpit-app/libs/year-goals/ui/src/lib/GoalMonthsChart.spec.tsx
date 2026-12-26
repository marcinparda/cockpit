import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { GoalMonthsChart } from './GoalMonthsChart';
import { LazyGoalMonthsChart } from './LazyGoalMonthsChart';

let chartData: unknown[] = [];

// recharts needs a real layout; the mock draws each bar's label the way the chart would.
vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
  BarChart: ({ data, children }: { data: unknown[]; children: ReactNode }) => {
    chartData = data;
    return <svg>{children}</svg>;
  },
  Bar: ({ children }: { children: ReactNode }) => <g>{children}</g>,
  Cell: () => null,
  XAxis: () => null,
  YAxis: () => null,
  ReferenceLine: () => null,
  LabelList: () => (
    <>
      {chartData.map((d, index) => (
        <text key={index}>{(d as { text: string }).text}</text>
      ))}
    </>
  ),
}));

describe('GoalMonthsChart', () => {
  it('labels a missing month with a dash, a zero month with 0 and the best month with a star', () => {
    render(
      <GoalMonthsChart
        points={[
          { label: 'Jan', amount: 4 },
          { label: 'Feb', amount: null },
          { label: 'Mar', amount: 0 },
        ]}
        bestIndex={0}
        color="#3b82f6"
      />,
    );

    expect(screen.getByText('★ 4')).toBeInTheDocument();
    expect(screen.getByText('–')).toBeInTheDocument();
    expect(screen.getByText('0')).toBeInTheDocument();
  });

  it('loads on demand behind a loading state', async () => {
    render(
      <LazyGoalMonthsChart
        points={[{ label: 'Jan', amount: 1 }]}
        color="#3b82f6"
      />,
    );

    expect(await screen.findByText('1')).toBeInTheDocument();
  });
});

describe('GoalMonthsChart of an average', () => {
  it('writes the labels with the given format', () => {
    render(
      <GoalMonthsChart
        points={[{ label: 'Jan', amount: 50 }]}
        color="#3b82f6"
        fit
        format={(v) => `${v}m`}
      />,
    );

    expect(screen.getByText('50m')).toBeInTheDocument();
  });

  it('draws times of day by how far they are from the target, across midnight', () => {
    render(
      <GoalMonthsChart
        points={[
          { label: 'Jan', amount: 23 * 60 + 50 },
          { label: 'Feb', amount: 26 },
          { label: 'Mar', amount: null },
        ]}
        color="#3b82f6"
        clockTarget={0}
        format={(v) => `${v} min`}
      />,
    );

    expect(chartData).toMatchObject([
      { value: -10, text: '1430 min' },
      { value: 26, text: '26 min' },
      { value: 0, text: '–' },
    ]);
    expect(screen.getByText(/line is the target, 0 min/)).toBeInTheDocument();
  });
});
