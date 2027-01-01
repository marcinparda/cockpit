import { HttpError } from '@cockpit-app/common-shared-data-access';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import {
  fetchRegistry,
  saveRegistry,
  fetchPresetSection,
  savePresetSection,
  clonePresetSections,
} from './presetApi';
import { createEnvelopeMock } from './envelope.mock';
import { createPresetMock } from '@cockpit-app/cv-util/testing';

const { mockGetRequest, mockPutRequest } = vi.hoisted(() => ({
  mockGetRequest: vi.fn(),
  mockPutRequest: vi.fn(),
}));

vi.mock('@cockpit-app/common-shared-data-access', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@cockpit-app/common-shared-data-access')
  >()),
  baseApi: {
    getRequest: mockGetRequest,
    putRequest: mockPutRequest,
  },
}));

const mockEnvelope = createEnvelopeMock({
  data: [
    createPresetMock({
      id: 'preset-1',
      label: 'Preset 1',
      created_at: '2024-01-01',
    }),
  ],
});

describe('presetApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should call getRequest with registry endpoint on fetchRegistry', async () => {
    mockGetRequest.mockResolvedValue(mockEnvelope);
    await fetchRegistry();
    expect(mockGetRequest).toHaveBeenCalledWith(
      '/api/v1/store/registry/cv/presets',
      expect.anything(),
    );
  });

  it('should return empty array when registry returns 404', async () => {
    mockGetRequest.mockRejectedValue(new HttpError(404, 'Not Found', ''));
    const result = await fetchRegistry();
    expect(result).toEqual([]);
  });

  it('should call putRequest with registry endpoint on saveRegistry', async () => {
    mockPutRequest.mockResolvedValue(mockEnvelope);
    await saveRegistry([]);
    expect(mockPutRequest).toHaveBeenCalledWith(
      '/api/v1/store/registry/cv/presets',
      expect.anything(),
      expect.anything(),
    );
  });

  it('should call getRequest with correct preset section endpoint', async () => {
    mockGetRequest.mockResolvedValue({ ...mockEnvelope, data: { items: [] } });
    await fetchPresetSection('my-preset', 'header');
    expect(mockGetRequest).toHaveBeenCalledWith(
      '/api/v1/store/my-preset/cv/header',
      expect.anything(),
    );
  });

  it('should call putRequest with correct preset section endpoint on savePresetSection', async () => {
    mockPutRequest.mockResolvedValue(mockEnvelope);
    await savePresetSection('my-preset', 'skills', { items: [] });
    expect(mockPutRequest).toHaveBeenCalledWith(
      '/api/v1/store/my-preset/cv/skills',
      expect.anything(),
      expect.anything(),
    );
  });

  it('rethrows registry errors other than 404', async () => {
    mockGetRequest.mockRejectedValue(new HttpError(500, 'Server Error', ''));
    await expect(fetchRegistry()).rejects.toThrow('HTTP 500');
  });

  it('returns null for a preset section that is not stored (404)', async () => {
    mockGetRequest.mockRejectedValue(new HttpError(404, 'Not Found', ''));
    await expect(fetchPresetSection('my-preset', 'header')).resolves.toBeNull();
  });

  it('rethrows preset section errors other than 404', async () => {
    mockGetRequest.mockRejectedValue(new HttpError(500, 'Server Error', ''));
    await expect(fetchPresetSection('my-preset', 'header')).rejects.toThrow(
      'HTTP 500',
    );
  });

  it('clones only the sections the source preset stores', async () => {
    mockGetRequest.mockImplementation(async (endpoint: string) => {
      if (endpoint.endsWith('/header')) {
        return createEnvelopeMock({ data: { name: 'Me' } });
      }
      throw new HttpError(404, 'Not Found', '');
    });
    mockPutRequest.mockResolvedValue(mockEnvelope);

    await clonePresetSections('source', 'target', ['header', 'skills']);

    expect(mockPutRequest).toHaveBeenCalledOnce();
    expect(mockPutRequest).toHaveBeenCalledWith(
      '/api/v1/store/target/cv/header',
      expect.anything(),
      expect.objectContaining({ data: { name: 'Me' } }),
    );
  });
});
