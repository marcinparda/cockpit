import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { usePresets } from './usePresets';
import { fetchRegistry, saveRegistry, clonePresetSections } from './presetApi';

vi.mock('./presetApi', () => ({
  fetchRegistry: vi.fn(),
  saveRegistry: vi.fn(),
  clonePresetSections: vi.fn(),
}));

// jsdom doesn't implement replaceState fully — stub it
Object.defineProperty(window, 'location', {
  value: { href: 'http://localhost/', search: '' },
  writable: true,
});

window.history.replaceState = vi.fn();

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

const activePreset = {
  id: 'senior-fe',
  label: 'Senior FE',
  archived: false,
  created_at: '2024-01-01',
};

async function renderLoaded() {
  const hook = renderHook(() => usePresets(), { wrapper: createWrapper() });
  await waitFor(() => expect(hook.result.current.isLoading).toBe(false));
  return hook;
}

describe('usePresets', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.location.search = '';
  });

  it('selects the preset named in the URL', async () => {
    window.location.search = '?preset=senior-fe';
    vi.mocked(fetchRegistry).mockResolvedValue([activePreset]);
    const { result } = await renderLoaded();
    expect(result.current.selectedPresetId).toBe('senior-fe');
  });

  it('falls back to base for an unknown preset in the URL', async () => {
    window.location.search = '?preset=gone';
    vi.mocked(fetchRegistry).mockResolvedValue([activePreset]);
    const { result } = await renderLoaded();
    expect(result.current.selectedPresetId).toBe('base');
    expect(window.history.replaceState).toHaveBeenCalled();
  });

  it('selectPreset switches the selection and writes it to the URL', async () => {
    vi.mocked(fetchRegistry).mockResolvedValue([activePreset]);
    const { result } = await renderLoaded();
    act(() => result.current.selectPreset('senior-fe'));
    expect(result.current.selectedPresetId).toBe('senior-fe');
    expect(window.history.replaceState).toHaveBeenLastCalledWith(
      null,
      '',
      'http://localhost/?preset=senior-fe',
    );
  });

  it('archivePreset saves the registry and hides the preset', async () => {
    vi.mocked(fetchRegistry).mockResolvedValue([activePreset]);
    vi.mocked(saveRegistry).mockResolvedValue(undefined);
    const { result } = await renderLoaded();

    act(() => result.current.archivePreset('senior-fe'));

    expect(saveRegistry).toHaveBeenCalledWith([
      { ...activePreset, archived: true },
    ]);
    await waitFor(() => expect(result.current.presets).toEqual([]));
  });

  it('refuses to archive the base preset', async () => {
    vi.mocked(fetchRegistry).mockResolvedValue([]);
    const { result } = await renderLoaded();
    expect(() => result.current.archivePreset('base')).toThrow(
      'Cannot archive the base preset.',
    );
  });

  it('createPreset copies the selected non-base preset under a unique slug', async () => {
    window.location.search = '?preset=senior-fe';
    vi.mocked(fetchRegistry).mockResolvedValue([activePreset]);
    vi.mocked(saveRegistry).mockResolvedValue(undefined);
    const { result } = await renderLoaded();

    const created = await result.current.createPreset('Senior FE', 'Copy');

    expect(created).toMatchObject({
      id: 'senior-fe-2',
      label: 'Senior FE',
      description: 'Copy',
      archived: false,
    });
    expect(clonePresetSections).toHaveBeenCalledWith(
      'senior-fe',
      'senior-fe-2',
      expect.arrayContaining(['header', 'projects']),
    );
    expect(saveRegistry).toHaveBeenCalledWith([activePreset, created]);
  });

  it('should load presets from fetchRegistry on mount', async () => {
    const mockPresets = [
      {
        id: 'preset-1',
        label: 'Preset 1',
        archived: false,
        created_at: '2024-01-01',
      },
    ];
    vi.mocked(fetchRegistry).mockResolvedValue(mockPresets);
    const { result } = renderHook(() => usePresets(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(fetchRegistry).toHaveBeenCalled();
    expect(result.current.presets).toEqual(mockPresets);
  });

  it('should return empty presets initially while loading', () => {
    vi.mocked(fetchRegistry).mockResolvedValue([]);
    const { result } = renderHook(() => usePresets(), {
      wrapper: createWrapper(),
    });
    expect(result.current.presets).toEqual([]);
  });

  it('should filter out archived presets', async () => {
    vi.mocked(fetchRegistry).mockResolvedValue([
      {
        id: 'active',
        label: 'Active',
        archived: false,
        created_at: '2024-01-01',
      },
      {
        id: 'archived',
        label: 'Archived',
        archived: true,
        created_at: '2024-01-01',
      },
    ]);
    const { result } = renderHook(() => usePresets(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.presets).toHaveLength(1);
    expect(result.current.presets[0].id).toBe('active');
  });

  it('should call saveRegistry and fetchRegistry when createPreset is called', async () => {
    vi.mocked(fetchRegistry).mockResolvedValue([]);
    vi.mocked(saveRegistry).mockResolvedValue(undefined);
    const { result } = renderHook(() => usePresets(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await result.current.createPreset('New Preset');

    expect(saveRegistry).toHaveBeenCalled();
    // From base the new preset starts empty and inherits base.
    expect(clonePresetSections).not.toHaveBeenCalled();
  });
});
