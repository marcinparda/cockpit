import type { ReactNode } from 'react';
import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as dataAccess from '@cockpit-app/cv-data-access';
import {
  createCVDataMock,
  createPresetMock,
} from '@cockpit-app/cv-util/testing';
import { CVEditor } from './CVEditor';

vi.mock('@cockpit-app/cv-data-access', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useCVData: vi.fn(),
  usePresets: vi.fn(),
}));

vi.mock('react-resizable-panels', () => ({
  Panel: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Group: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Separator: () => <div />,
}));

vi.mock('react-to-print', () => ({ useReactToPrint: () => vi.fn() }));

const selectPreset = vi.fn();
const createPreset = vi.fn();
const clearDirty = vi.fn();

function setup({
  isDirty = false,
  isLoading = false,
  presetsLoading = false,
} = {}) {
  vi.mocked(dataAccess.usePresets).mockReturnValue({
    presets: [createPresetMock({ id: 'preset1', label: 'Preset One' })],
    selectedPresetId: 'base',
    isLoading: presetsLoading,
    selectPreset,
    createPreset,
    archivePreset: vi.fn(),
  });
  vi.mocked(dataAccess.useCVData).mockReturnValue({
    cvData: createCVDataMock({
      header: {
        name: 'Test User',
        title: 'Dev',
        phone: '',
        email: '',
        linkedin: { url: '' },
        location: '',
      },
    }),
    setCVData: vi.fn(),
    resetToDefault: vi.fn(),
    saveToApi: vi.fn(),
    isSaving: false,
    saveFailed: false,
    isLoading,
    dirtySet: new Set(),
    markDirty: vi.fn(),
    isDirty,
    clearDirty,
  });
  render(<CVEditor />);
}

/** Stubs `matchMedia` so every `min-width` query (the md breakpoint) matches or not. */
function stubViewport(isDesktop: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: isDesktop,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

function pickPreset(label: string) {
  fireEvent.click(screen.getByRole('button', { name: /base/i }));
  fireEvent.click(screen.getByRole('option', { name: label }));
}

describe('CVEditor', () => {
  beforeEach(() => {
    selectPreset.mockReset();
    createPreset.mockReset();
    clearDirty.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders the editor and preview panels', async () => {
    setup();
    expect(
      screen.getByRole('heading', { name: 'CV Editor' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: 'Preview' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /save/i })).toBeInTheDocument();
  });

  it('shows the editor and preview side by side on a desktop', async () => {
    stubViewport(true);
    setup();
    expect(screen.queryByRole('tab', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'CV Editor' })).toBeVisible();
    expect(
      await screen.findByRole('heading', { name: 'Preview' }),
    ).toBeVisible();
  });

  it('on a phone, switches between Edit and Preview tabs and keeps the open section', async () => {
    stubViewport(false);
    setup();
    expect(screen.getByRole('heading', { name: 'CV Editor' })).toBeVisible();
    expect(
      screen.queryByRole('heading', { name: 'Preview' }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Skills' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Preview' }));
    expect(
      await screen.findByRole('heading', { name: 'Preview' }),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: /export pdf/i })).toBeVisible();
    expect(
      screen.queryByRole('heading', { name: 'CV Editor' }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Edit' }));
    expect(screen.getByRole('tab', { name: 'Skills' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('does not render its own theme toggle (the App shell has it)', () => {
    setup();
    expect(
      screen.queryByRole('button', { name: 'Toggle dark mode' }),
    ).not.toBeInTheDocument();
  });

  it('switches preset straight away when there are no unsaved changes', () => {
    setup();
    pickPreset('Preset One');
    expect(selectPreset).toHaveBeenCalledWith('preset1');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('asks before discarding unsaved changes, then switches', () => {
    setup({ isDirty: true });
    pickPreset('Preset One');
    expect(selectPreset).not.toHaveBeenCalled();
    expect(
      screen.getByRole('alertdialog', { name: 'Unsaved changes' }),
    ).toHaveTextContent('Preset One');

    fireEvent.click(screen.getByRole('button', { name: /discard changes/i }));
    expect(clearDirty).toHaveBeenCalledOnce();
    expect(selectPreset).toHaveBeenCalledWith('preset1');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('stays on the current preset when the switch is cancelled', () => {
    setup({ isDirty: true });
    pickPreset('Preset One');
    fireEvent.click(screen.getByRole('button', { name: /stay here/i }));
    expect(selectPreset).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('creates a preset and selects it', async () => {
    createPreset.mockResolvedValue(createPresetMock({ id: 'senior-fe' }));
    setup();
    fireEvent.click(screen.getByRole('button', { name: /base/i }));
    fireEvent.click(screen.getByRole('button', { name: /new preset/i }));
    const dialog = screen.getByRole('alertdialog', { name: 'New Preset' });
    fireEvent.change(within(dialog).getByLabelText(/name/i), {
      target: { value: 'Senior FE' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^create$/i }));
    await waitFor(() => expect(selectPreset).toHaveBeenCalledWith('senior-fe'));
    expect(createPreset).toHaveBeenCalledWith('Senior FE', undefined);
    await waitFor(() =>
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument(),
    );
  });

  it.each([
    ['CV data', { isLoading: true }],
    ['presets', { presetsLoading: true }],
  ])('shows a loading message while %s load', (_what, state) => {
    setup(state);
    expect(screen.getByText('Loading...')).toBeInTheDocument();
  });
});
