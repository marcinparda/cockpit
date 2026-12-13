import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { useCVData } from './useCVData';
import { getCVData, putCVData } from './cvStoreApi';
import { fetchPresetSection, savePresetSection } from './presetApi';
import { headerData } from './defaultCVData';
import {
  createCVDataMock,
  createHeaderDataMock,
} from '@cockpit-app/cv-util/testing';

vi.mock('./cvStoreApi', () => ({
  getCVData: vi.fn(),
  putCVData: vi.fn(),
}));

vi.mock('./presetApi', () => ({
  fetchPresetSection: vi.fn(),
  savePresetSection: vi.fn(),
  fetchRegistry: vi.fn(),
  saveRegistry: vi.fn(),
  clonePresetSections: vi.fn(),
}));

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

describe('useCVData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should be in loading state initially', () => {
    vi.mocked(getCVData).mockResolvedValue(null);
    const { result } = renderHook(() => useCVData(), {
      wrapper: createWrapper(),
    });
    expect(result.current.isLoading).toBe(true);
  });

  it('should load CV data from API and update cvData', async () => {
    const mockData = createCVDataMock({
      header: createHeaderDataMock({ name: 'Test User' }),
    });
    vi.mocked(getCVData).mockResolvedValue(mockData);
    const { result } = renderHook(() => useCVData('base'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.cvData).toEqual(mockData);
  });

  it('should start with isDirty=false', async () => {
    vi.mocked(getCVData).mockResolvedValue(null);
    const { result } = renderHook(() => useCVData('base'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.isDirty).toBe(false);
  });

  it('should mark dirty when markDirty called with non-base preset', async () => {
    vi.mocked(getCVData).mockResolvedValue(null);
    const { result } = renderHook(() => useCVData('my-preset'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() => {
      result.current.markDirty('header');
    });

    expect(result.current.isDirty).toBe(true);
    expect(result.current.dirtySet.has('header')).toBe(true);
  });

  it('loads a preset section by section, falling back to base', async () => {
    vi.mocked(fetchPresetSection).mockImplementation(
      async (presetId, section) => {
        if (presetId === 'my-preset' && section === 'summary') {
          return ['Preset summary'];
        }
        if (presetId === 'base') return section === 'summary' ? [] : null;
        return null;
      },
    );
    const { result } = renderHook(() => useCVData('my-preset'), {
      wrapper: createWrapper(),
    });

    await waitFor(() =>
      expect(result.current.cvData.summary).toEqual(['Preset summary']),
    );
    expect(fetchPresetSection).toHaveBeenCalledWith('base', 'header');
    expect(fetchPresetSection).not.toHaveBeenCalledWith('base', 'summary');
  });

  it('saves only the dirty sections of a preset, then clears dirty', async () => {
    vi.mocked(fetchPresetSection).mockResolvedValue(null);
    vi.mocked(savePresetSection).mockResolvedValue(undefined);
    const { result } = renderHook(() => useCVData('my-preset'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() => result.current.markDirty('projects'));
    act(() => result.current.saveToApi());

    await waitFor(() => expect(result.current.isDirty).toBe(false));
    expect(savePresetSection).toHaveBeenCalledOnce();
    expect(savePresetSection).toHaveBeenCalledWith(
      'my-preset',
      'projects',
      result.current.cvData.personalProjects,
    );
    expect(putCVData).not.toHaveBeenCalled();
  });

  it('does not track dirty sections on the base preset', async () => {
    vi.mocked(getCVData).mockResolvedValue(null);
    const { result } = renderHook(() => useCVData('base'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() => result.current.markDirty('header'));
    expect(result.current.isDirty).toBe(false);
  });

  it('clearDirty drops unsaved-change tracking', async () => {
    vi.mocked(fetchPresetSection).mockResolvedValue(null);
    const { result } = renderHook(() => useCVData('my-preset'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() => result.current.markDirty('header'));
    act(() => result.current.clearDirty());
    expect(result.current.isDirty).toBe(false);
  });

  it('resetToDefault restores the built-in CV content', async () => {
    vi.mocked(getCVData).mockResolvedValue(
      createCVDataMock({ header: createHeaderDataMock({ name: 'Stored' }) }),
    );
    const { result } = renderHook(() => useCVData('base'), {
      wrapper: createWrapper(),
    });
    await waitFor(() =>
      expect(result.current.cvData.header.name).toBe('Stored'),
    );

    act(() => result.current.resetToDefault());
    expect(result.current.cvData.header).toEqual(headerData);
  });

  it('should call putCVData on saveToApi for base preset', async () => {
    vi.mocked(getCVData).mockResolvedValue(null);
    vi.mocked(putCVData).mockResolvedValue(undefined);
    const { result } = renderHook(() => useCVData('base'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() => {
      result.current.saveToApi();
    });

    await waitFor(() => expect(putCVData).toHaveBeenCalled());
  });
  it('reports a failed base save and keeps the edits', async () => {
    vi.mocked(getCVData).mockResolvedValue(null);
    vi.mocked(putCVData).mockRejectedValue(new Error('HTTP 500'));
    const { result } = renderHook(() => useCVData('base'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    const edited = createCVDataMock({ summary: ['Edited'] });

    act(() => result.current.setCVData(edited));
    act(() => result.current.saveToApi());

    await waitFor(() => expect(result.current.saveFailed).toBe(true));
    expect(result.current.cvData).toEqual(edited);
  });

  it('reports a failed preset save and keeps the sections dirty', async () => {
    vi.mocked(fetchPresetSection).mockResolvedValue(null);
    vi.mocked(savePresetSection).mockRejectedValue(new Error('HTTP 500'));
    const { result } = renderHook(() => useCVData('my-preset'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() => result.current.markDirty('summary'));
    act(() => result.current.saveToApi());

    await waitFor(() => expect(result.current.saveFailed).toBe(true));
    expect(result.current.isDirty).toBe(true);
  });

  it('clears a failed save once a retry succeeds', async () => {
    vi.mocked(getCVData).mockResolvedValue(null);
    vi.mocked(putCVData)
      .mockRejectedValueOnce(new Error('HTTP 500'))
      .mockResolvedValueOnce(undefined);
    const { result } = renderHook(() => useCVData('base'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() => result.current.saveToApi());
    await waitFor(() => expect(result.current.saveFailed).toBe(true));

    act(() => result.current.saveToApi());
    await waitFor(() => expect(result.current.saveFailed).toBe(false));
  });

  it('forgets a failed save when the preset changes', async () => {
    vi.mocked(getCVData).mockResolvedValue(null);
    vi.mocked(fetchPresetSection).mockResolvedValue(null);
    vi.mocked(putCVData).mockRejectedValue(new Error('HTTP 500'));
    const { result, rerender } = renderHook(
      ({ presetId }) => useCVData(presetId),
      { wrapper: createWrapper(), initialProps: { presetId: 'base' } },
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    act(() => result.current.saveToApi());
    await waitFor(() => expect(result.current.saveFailed).toBe(true));

    rerender({ presetId: 'my-preset' });

    await waitFor(() => expect(result.current.saveFailed).toBe(false));
  });
  it('shows a saved preset section again after switching away and back', async () => {
    vi.mocked(getCVData).mockResolvedValue(null);
    vi.mocked(fetchPresetSection).mockResolvedValue(null);
    vi.mocked(savePresetSection).mockResolvedValue(undefined);
    const { result, rerender } = renderHook(
      ({ presetId }) => useCVData(presetId),
      { wrapper: createWrapper(), initialProps: { presetId: 'my-preset' } },
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    const edited = { ...result.current.cvData, summary: ['Saved on preset'] };
    act(() => result.current.setCVData(edited));
    act(() => result.current.markDirty('summary'));
    // From the save on, the store holds the saved section.
    vi.mocked(fetchPresetSection).mockImplementation(async (preset, section) =>
      preset === 'my-preset' && section === 'summary'
        ? ['Saved on preset']
        : null,
    );
    act(() => result.current.saveToApi());
    await waitFor(() => expect(result.current.isDirty).toBe(false));

    rerender({ presetId: 'base' });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    rerender({ presetId: 'my-preset' });

    await waitFor(() =>
      expect(result.current.cvData.summary).toEqual(['Saved on preset']),
    );
  });
});
