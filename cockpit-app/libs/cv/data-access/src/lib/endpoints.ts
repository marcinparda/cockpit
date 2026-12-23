import type { SectionKey } from '@cockpit-app/cv-util';

/** Store paths of the CV data: one entry per section under a preset's prefix. */
export const CV_ENDPOINTS = {
  presetRegistry: () => '/api/v1/store/registry/cv/presets',
  section: (prefix: string, section: SectionKey) =>
    `/api/v1/store/${prefix}/cv/${section}`,
} as const;
