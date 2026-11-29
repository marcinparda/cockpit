import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { NewPresetModal } from './NewPresetModal';

const defaultProps = {
  isOpen: true,
  existingSlugs: [],
  onClose: vi.fn(),
  onConfirm: vi.fn().mockResolvedValue(undefined),
};

describe('NewPresetModal', () => {
  it('renders the dialog when isOpen is true', () => {
    render(<NewPresetModal {...defaultProps} />);
    expect(
      screen.getByRole('alertdialog', { name: 'New Preset' }),
    ).toBeInTheDocument();
  });

  it('renders a Name input', () => {
    render(<NewPresetModal {...defaultProps} />);
    expect(screen.getByLabelText(/name/i)).toBeInTheDocument();
  });

  it('renders Cancel and Create buttons', () => {
    render(<NewPresetModal {...defaultProps} />);
    expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create/i })).toBeInTheDocument();
  });

  it('renders nothing when isOpen is false', () => {
    render(<NewPresetModal {...defaultProps} isOpen={false} />);
    expect(screen.queryByText('New Preset')).not.toBeInTheDocument();
  });

  it('calls onClose when Cancel button is clicked', () => {
    const onClose = vi.fn();
    render(<NewPresetModal {...defaultProps} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('calls onClose on Escape', () => {
    const onClose = vi.fn();
    render(<NewPresetModal {...defaultProps} onClose={onClose} />);
    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('disables Create until a name is typed', () => {
    render(<NewPresetModal {...defaultProps} />);
    expect(screen.getByRole('button', { name: /create/i })).toBeDisabled();
  });

  it('shows the slug and warns when it collides', () => {
    render(<NewPresetModal {...defaultProps} existingSlugs={['my-preset']} />);
    fireEvent.change(screen.getByLabelText(/name/i), {
      target: { value: 'My Preset' },
    });
    expect(screen.getByText('my-preset')).toBeInTheDocument();
    expect(screen.getByText(/already exists/i)).toBeInTheDocument();
  });

  it('confirms with label and description, then closes', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    render(
      <NewPresetModal
        {...defaultProps}
        onConfirm={onConfirm}
        onClose={onClose}
      />,
    );
    fireEvent.change(screen.getByLabelText(/name/i), {
      target: { value: 'My Preset' },
    });
    fireEvent.change(screen.getByPlaceholderText(/short description/i), {
      target: { value: 'A description' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create/i }));
    expect(onConfirm).toHaveBeenCalledWith('My Preset', 'A description');
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });

  it('confirms without description as undefined', () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    render(<NewPresetModal {...defaultProps} onConfirm={onConfirm} />);
    fireEvent.change(screen.getByLabelText(/name/i), {
      target: { value: 'My Preset' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create/i }));
    expect(onConfirm).toHaveBeenCalledWith('My Preset', undefined);
  });

  it('ignores Escape while the preset is being created', () => {
    const onClose = vi.fn();
    render(
      <NewPresetModal
        {...defaultProps}
        onClose={onClose}
        onConfirm={() => new Promise(() => undefined)}
      />,
    );
    fireEvent.change(screen.getByLabelText(/name/i), {
      target: { value: 'My Preset' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create/i }));
    expect(screen.getByRole('button', { name: /creating/i })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });
});
