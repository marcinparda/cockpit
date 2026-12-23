import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { PresetDropdown } from './PresetDropdown';
import type { Preset } from '@cockpit-app/cv-util';
import { createPresetMock } from '@cockpit-app/cv-util/testing';

const presets: Preset[] = [
  createPresetMock({ id: 'senior-fe', label: 'Senior Frontend' }),
];

const defaultProps = {
  presets,
  selectedPresetId: 'base',
  isDirty: false,
  onSelect: vi.fn(),
  onCreateNew: vi.fn(),
  onArchive: vi.fn(),
};

describe('PresetDropdown', () => {
  it('renders the selected preset label (Base by default)', () => {
    render(<PresetDropdown {...defaultProps} />);
    expect(screen.getByRole('button', { name: /base/i })).toBeInTheDocument();
  });

  it('opens the dropdown and shows presets on click', () => {
    render(<PresetDropdown {...defaultProps} />);
    fireEvent.click(screen.getByRole('button', { name: /base/i }));
    expect(screen.getByText('Senior Frontend')).toBeInTheDocument();
  });

  it('calls onSelect when a preset option is clicked', () => {
    const onSelect = vi.fn();
    render(<PresetDropdown {...defaultProps} onSelect={onSelect} />);
    fireEvent.click(screen.getByRole('button', { name: /base/i }));
    fireEvent.click(screen.getByText('Senior Frontend'));
    expect(onSelect).toHaveBeenCalledWith('senior-fe');
  });

  it('shows New Preset option in the open dropdown', () => {
    render(<PresetDropdown {...defaultProps} />);
    fireEvent.click(screen.getByRole('button', { name: /base/i }));
    expect(
      screen.getByRole('button', { name: /new preset/i }),
    ).toBeInTheDocument();
  });

  it('calls onCreateNew when New Preset is clicked', () => {
    const onCreateNew = vi.fn();
    render(<PresetDropdown {...defaultProps} onCreateNew={onCreateNew} />);
    fireEvent.click(screen.getByRole('button', { name: /base/i }));
    fireEvent.click(screen.getByRole('button', { name: /new preset/i }));
    expect(onCreateNew).toHaveBeenCalledOnce();
  });

  it('calls onArchive when archive button is clicked on a preset', () => {
    const onArchive = vi.fn();
    const onSelect = vi.fn();
    render(
      <PresetDropdown
        {...defaultProps}
        onArchive={onArchive}
        onSelect={onSelect}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /base/i }));
    fireEvent.mouseEnter(
      screen.getByRole('option', { name: /senior frontend/i }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Archive Senior Frontend' }),
    );
    expect(onArchive).toHaveBeenCalledWith('senior-fe');
    expect(onSelect).not.toHaveBeenCalled();
  });

  describe.each(['{Enter}', ' '])('keyboard key %j', (key) => {
    it('selects a preset option', async () => {
      const user = userEvent.setup();
      const onSelect = vi.fn();
      render(<PresetDropdown {...defaultProps} onSelect={onSelect} />);
      await user.click(screen.getByRole('button', { name: /base/i }));
      screen.getByRole('option', { name: /senior frontend/i }).focus();
      await user.keyboard(key);
      expect(onSelect).toHaveBeenCalledWith('senior-fe');
    });

    it('archives with the Archive button and does not select', async () => {
      const user = userEvent.setup();
      const onSelect = vi.fn();
      const onArchive = vi.fn();
      render(
        <PresetDropdown
          {...defaultProps}
          onSelect={onSelect}
          onArchive={onArchive}
        />,
      );
      await user.click(screen.getByRole('button', { name: /base/i }));
      screen.getByRole('button', { name: 'Archive Senior Frontend' }).focus();
      await user.keyboard(key);
      expect(onArchive).toHaveBeenCalledWith('senior-fe');
      expect(onSelect).not.toHaveBeenCalled();
    });
  });

  it('closes dropdown when clicking outside', () => {
    render(<PresetDropdown {...defaultProps} />);
    fireEvent.click(screen.getByRole('button', { name: /base/i }));
    expect(screen.getByText('Senior Frontend')).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByText('Senior Frontend')).not.toBeInTheDocument();
  });

  it('shows dirty indicator when isDirty is true', () => {
    const { container } = render(
      <PresetDropdown {...defaultProps} isDirty={true} />,
    );
    // The dirty indicator is a small dot element
    expect(container.querySelector('.bg-amber-500')).toBeInTheDocument();
  });
});
