import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { CVEditorPanel } from './CVEditorPanel';
import type { Preset } from '@cockpit-app/cv-util';
import { createCVDataMock } from '@cockpit-app/cv-util/testing';

const mockCVData = createCVDataMock({
  header: {
    name: 'Test',
    title: 'Dev',
    phone: '',
    email: '',
    linkedin: { url: '' },
    location: '',
  },
});

const defaultProps = {
  cvData: mockCVData,
  setCVData: vi.fn(),
  resetToDefault: vi.fn(),
  saveToApi: vi.fn(),
  isSaving: false,
  saveFailed: false,
  markDirty: vi.fn(),
  presets: [] as Preset[],
  selectedPresetId: 'base',
  isDirty: false,
  onSelectPreset: vi.fn(),
  onCreatePreset: vi.fn(),
  onArchivePreset: vi.fn(),
};

describe('CVEditorPanel', () => {
  it('renders without crashing', () => {
    render(<CVEditorPanel {...defaultProps} />);
    expect(screen.getByText('CV Editor')).toBeInTheDocument();
  });

  it('renders all section tabs, Header selected', () => {
    render(<CVEditorPanel {...defaultProps} />);
    expect(screen.getAllByRole('tab')).toHaveLength(8);
    expect(screen.getByRole('tab', { name: 'Header' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('renders Save and Reset buttons', () => {
    render(<CVEditorPanel {...defaultProps} />);
    expect(screen.getByRole('button', { name: /save/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /reset/i })).toBeInTheDocument();
  });

  it('calls saveToApi when Save is clicked', () => {
    const saveToApi = vi.fn();
    render(<CVEditorPanel {...defaultProps} saveToApi={saveToApi} />);
    fireEvent.click(screen.getByRole('button', { name: /save/i }));
    expect(saveToApi).toHaveBeenCalledOnce();
  });

  it('shows a generic error when the save failed', () => {
    render(<CVEditorPanel {...defaultProps} saveFailed={true} />);
    expect(screen.getByRole('alert')).toHaveTextContent(
      "Couldn't save the CV. Please try again.",
    );
  });

  it('shows no error while the last save did not fail', () => {
    render(<CVEditorPanel {...defaultProps} />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('calls resetToDefault when Reset is clicked', () => {
    const resetToDefault = vi.fn();
    render(<CVEditorPanel {...defaultProps} resetToDefault={resetToDefault} />);
    fireEvent.click(screen.getByRole('button', { name: /reset/i }));
    expect(resetToDefault).toHaveBeenCalledOnce();
  });

  it('calls onCreatePreset when new preset button is clicked', () => {
    const onCreatePreset = vi.fn();
    render(<CVEditorPanel {...defaultProps} onCreatePreset={onCreatePreset} />);
    fireEvent.click(screen.getByRole('button', { name: /base/i }));
    fireEvent.click(screen.getByRole('button', { name: /new preset/i }));
    expect(onCreatePreset).toHaveBeenCalledOnce();
  });

  it('switches to the clicked section tab and shows its editor', () => {
    render(<CVEditorPanel {...defaultProps} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Skills' }));
    expect(screen.getByRole('tab', { name: 'Skills' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(
      screen.getByRole('button', { name: /add skill/i }),
    ).toBeInTheDocument();
  });

  it('marks the edited section dirty', () => {
    const setCVData = vi.fn();
    const markDirty = vi.fn();
    render(
      <CVEditorPanel
        {...defaultProps}
        setCVData={setCVData}
        markDirty={markDirty}
      />,
    );
    fireEvent.change(screen.getByDisplayValue('Test'), {
      target: { value: 'New name' },
    });
    expect(setCVData).toHaveBeenCalledOnce();
    expect(markDirty).toHaveBeenCalledWith('header');
  });
});
