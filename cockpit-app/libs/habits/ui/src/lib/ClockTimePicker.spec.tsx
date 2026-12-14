import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import '@testing-library/jest-dom';
import { ClockTimePicker } from './ClockTimePicker';

const trigger = () => screen.getByRole('button', { name: /^Reminder time/ });
const dial = () => screen.getByRole('group', { name: /dial/ });
const dialButtons = () => within(dial()).getAllByRole('button');

async function open() {
  await userEvent.click(trigger());
  return screen.findByRole('dialog');
}

describe('ClockTimePicker', () => {
  it('shows the given value on the trigger', () => {
    render(<ClockTimePicker value="08:30" onChange={vi.fn()} />);
    expect(trigger()).toHaveTextContent('08:30');
  });

  it('shows a placeholder when value is null', () => {
    render(<ClockTimePicker value={null} onChange={vi.fn()} />);
    expect(trigger()).toHaveTextContent('--:--');
  });

  it('opens on the hour dial with 24 hours and the stored hour pressed', async () => {
    render(<ClockTimePicker value="08:30" onChange={vi.fn()} />);
    await open();
    expect(dial()).toHaveAccessibleName('Hour dial');
    expect(dialButtons()).toHaveLength(24);
    expect(screen.getByRole('button', { name: 'Hour 08' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('emits HH:00 when an hour is picked with no value, then shows minutes', async () => {
    const onChange = vi.fn();
    render(<ClockTimePicker value={null} onChange={onChange} />);
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Hour 07' }));
    expect(onChange).toHaveBeenCalledWith('07:00');
    expect(dial()).toHaveAccessibleName('Minute dial');
    expect(dialButtons()).toHaveLength(12);
  });

  it('emits the picked hour and minute before the value catches up', async () => {
    // The value is saved on the server: it can still be the old one when the minute is picked.
    const onChange = vi.fn();
    render(<ClockTimePicker value={null} onChange={onChange} />);
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Hour 07' }));
    await userEvent.click(screen.getByRole('button', { name: 'Minute 45' }));
    expect(onChange).toHaveBeenLastCalledWith('07:45');
  });

  it('keeps the minute when the hour changes', async () => {
    const onChange = vi.fn();
    render(<ClockTimePicker value="08:30" onChange={onChange} />);
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Hour 21' }));
    expect(onChange).toHaveBeenCalledWith('21:30');
  });

  it('emits the picked minute and closes', async () => {
    const onChange = vi.fn();
    render(<ClockTimePicker value="08:30" onChange={onChange} />);
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Edit minute' }));
    await userEvent.click(screen.getByRole('button', { name: 'Minute 45' }));
    expect(onChange).toHaveBeenCalledWith('08:45');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps an off-step stored minute without pressing any minute', async () => {
    render(<ClockTimePicker value="08:33" onChange={vi.fn()} />);
    expect(trigger()).toHaveTextContent('08:33');
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Edit minute' }));
    expect(
      dialButtons().filter((b) => b.getAttribute('aria-pressed') === 'true'),
    ).toHaveLength(0);
  });

  it('disables the trigger when disabled', () => {
    render(<ClockTimePicker value="08:30" onChange={vi.fn()} disabled />);
    expect(trigger()).toBeDisabled();
  });
});
