import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import '@testing-library/jest-dom';
import { TimeSelect } from './TimeSelect';

const hour = () => screen.getByRole('combobox', { name: 'Reminder hour' });
const minute = () => screen.getByRole('combobox', { name: 'Reminder minute' });

describe('TimeSelect', () => {
  it('renders the given value', () => {
    render(<TimeSelect value="08:30" onChange={vi.fn()} />);
    expect(hour()).toHaveTextContent('08');
    expect(minute()).toHaveTextContent('30');
  });

  it('shows placeholders and disables minute when value is null', () => {
    render(<TimeSelect value={null} onChange={vi.fn()} />);
    expect(hour()).toHaveTextContent('--');
    expect(minute()).toHaveTextContent('--');
    expect(minute()).toBeDisabled();
    expect(hour()).toBeEnabled();
  });

  it('emits HH:00 when an hour is picked with no value', async () => {
    const onChange = vi.fn();
    render(<TimeSelect value={null} onChange={onChange} />);
    await userEvent.click(hour());
    expect(await screen.findAllByRole('option')).toHaveLength(24);
    await userEvent.click(screen.getByRole('option', { name: '07' }));
    expect(onChange).toHaveBeenCalledWith('07:00');
  });

  it('keeps the minute when the hour changes', async () => {
    const onChange = vi.fn();
    render(<TimeSelect value="08:30" onChange={onChange} />);
    await userEvent.click(hour());
    await userEvent.click(await screen.findByRole('option', { name: '21' }));
    expect(onChange).toHaveBeenCalledWith('21:30');
  });

  it('emits the new minute in 5-minute steps', async () => {
    const onChange = vi.fn();
    render(<TimeSelect value="08:30" onChange={onChange} />);
    await userEvent.click(minute());
    expect(await screen.findAllByRole('option')).toHaveLength(12);
    await userEvent.click(screen.getByRole('option', { name: '45' }));
    expect(onChange).toHaveBeenCalledWith('08:45');
  });

  it('offers an off-step stored minute', async () => {
    render(<TimeSelect value="08:33" onChange={vi.fn()} />);
    expect(minute()).toHaveTextContent('33');
    await userEvent.click(minute());
    expect(await screen.findAllByRole('option')).toHaveLength(13);
    expect(screen.getByRole('option', { name: '33' })).toBeInTheDocument();
  });

  it('disables both selects when disabled', () => {
    render(<TimeSelect value="08:30" onChange={vi.fn()} disabled />);
    expect(hour()).toBeDisabled();
    expect(minute()).toBeDisabled();
  });
});
