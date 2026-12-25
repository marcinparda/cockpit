import { render, screen } from '@testing-library/react';
import { vi, describe, it, expect } from 'vitest';
import '@testing-library/jest-dom';
import { ValueLineChart } from './ValueLineChart';

vi.mock('recharts', () => ({
  ComposedChart: ({ children }: { children?: React.ReactNode }) => (
    <div data-testid="composed-chart">{children}</div>
  ),
  Bar: () => <div data-testid="bar" />,
  Line: ({
    dataKey,
    name,
    dot,
    legendType,
  }: {
    dataKey: string;
    name?: string;
    dot?: unknown;
    legendType?: string;
  }) => (
    <div
      data-testid={`line-${dataKey}`}
      data-name={name}
      data-dots={String(dot !== false)}
      data-legend={legendType}
    />
  ),
  XAxis: () => <div />,
  YAxis: ({ domain }: { domain: [number, number] }) => (
    <div data-testid="y-axis" data-domain={JSON.stringify(domain)} />
  ),
  CartesianGrid: () => <div />,
  Tooltip: () => <div />,
  Legend: () => <div data-testid="legend" />,
  ReferenceLine: ({ label }: { label?: { position?: string } }) => (
    <div data-testid="reference-line" data-label-position={label?.position} />
  ),
  ResponsiveContainer: ({ children }: { children?: React.ReactNode }) => (
    <div data-testid="responsive-container">{children}</div>
  ),
}));

function domain(): [number, number] {
  return JSON.parse(screen.getByTestId('y-axis').getAttribute('data-domain')!);
}

describe('ValueLineChart', () => {
  it('draws values as a line with points and no bars, and labels the average', () => {
    render(
      <ValueLineChart
        data={[
          { date: '01-01', value: 10, avg: 10 },
          { date: '01-02', value: 20, avg: 15 },
        ]}
      />,
    );

    expect(screen.queryByTestId('bar')).toBeNull();
    expect(screen.getByTestId('line-value')).toHaveAttribute(
      'data-dots',
      'true',
    );
    const avg = screen.getByTestId('line-avg');
    expect(avg).toHaveAttribute('data-dots', 'false');
    expect(avg).toHaveAttribute('data-name', 'Average of 7 entries');
    expect(screen.getByTestId('legend')).toBeInTheDocument();
    // The legend mirrors the lines: the average's icon has no point, the value's (default) has one.
    expect(avg).toHaveAttribute('data-legend', 'plainline');
    expect(screen.getByTestId('line-value')).not.toHaveAttribute('data-legend');
  });

  it('fits the axis to the values instead of starting at zero', () => {
    render(
      <ValueLineChart
        data={[
          { date: '01-01', value: 80.9, avg: 80.9 },
          { date: '01-02', value: 81.5, avg: 81.2 },
        ]}
      />,
    );

    const [min, max] = domain();
    expect(min).toBeGreaterThan(70);
    expect(min).toBeLessThanOrEqual(80.9);
    expect(max).toBeGreaterThanOrEqual(81.5);
    expect(max).toBeLessThan(90);
  });

  it('includes the target in the axis and draws the target line', () => {
    render(
      <ValueLineChart
        targetValue={70}
        data={[
          { date: '01-01', value: 80.9, avg: 80.9 },
          { date: '01-02', value: 81.5, avg: 81.2 },
        ]}
      />,
    );

    const [min, max] = domain();
    expect(min).toBeLessThanOrEqual(70);
    expect(max).toBeGreaterThanOrEqual(81.5);
    // Off the line, so the dashes don't cross the text.
    expect(screen.getByTestId('reference-line')).toHaveAttribute(
      'data-label-position',
      'insideBottomLeft',
    );
  });

  it.each([
    ['one entry', [{ date: '01-01', value: 5, avg: 5 }]],
    [
      'equal entries',
      [
        { date: '01-01', value: 5, avg: 5 },
        { date: '01-02', value: 5, avg: 5 },
      ],
    ],
  ])('gives %s a non-empty axis range', (_name, data) => {
    render(<ValueLineChart data={data} />);

    const [min, max] = domain();
    expect(min).toBeLessThan(5);
    expect(max).toBeGreaterThan(5);
  });

  it('copes with no entries', () => {
    render(<ValueLineChart data={[]} />);

    const [min, max] = domain();
    expect(max).toBeGreaterThan(min);
  });
});
