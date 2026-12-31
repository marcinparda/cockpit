import { HttpError } from '@cockpit-app/common-shared-data-access';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { getCVData, putCVData } from './cvStoreApi';
import { createEnvelopeMock } from './envelope.mock';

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

const mockEnvelope = createEnvelopeMock({ data: { name: 'test' } });

describe('cvStoreApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should call getRequest for each CV section on getCVData', async () => {
    mockGetRequest.mockResolvedValue(mockEnvelope);
    await getCVData('base');
    expect(mockGetRequest).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/store/base/cv/'),
      expect.anything(),
    );
  });

  it('should return null when all sections return 404', async () => {
    mockGetRequest.mockRejectedValue(new HttpError(404, 'Not Found', ''));
    const result = await getCVData('base');
    expect(result).toBeNull();
  });

  it('should default missing sections when only some return 404', async () => {
    mockGetRequest.mockImplementation((endpoint: string) =>
      endpoint.endsWith('/summary')
        ? Promise.resolve(createEnvelopeMock({ data: ['Hello'] }))
        : Promise.reject(new HttpError(404, 'Not Found', '')),
    );
    const result = await getCVData('base');
    expect(result).toEqual({
      header: {
        name: '',
        title: '',
        phone: '',
        email: '',
        linkedin: { url: '' },
        location: '',
      },
      summary: ['Hello'],
      skills: [],
      achievements: [],
      experience: [],
      education: [],
      personalProjects: [],
      courses: [],
    });
  });

  it('should call putRequest for each CV section on putCVData', async () => {
    mockPutRequest.mockResolvedValue(mockEnvelope);
    const mockCVData = {
      header: {},
      summary: {},
      skills: {},
      achievements: {},
      experience: {},
      education: {},
      personalProjects: {},
      courses: {},
    } as never;
    await putCVData(mockCVData, 'base');
    expect(mockPutRequest).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/store/base/cv/'),
      expect.anything(),
      expect.anything(),
    );
  });
});
