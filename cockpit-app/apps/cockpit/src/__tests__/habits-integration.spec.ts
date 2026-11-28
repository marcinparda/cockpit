import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { environments } from '@cockpit-app/shared-utils';

describe('Habits integration', () => {
  it('environments.ts exports habitsUrl', () => {
    expect(environments).toHaveProperty('habitsUrl');
    expect(typeof environments.habitsUrl).toBe('string');
    expect(environments.habitsUrl.length).toBeGreaterThan(0);
  });

  it('habits Dockerfile exists with correct COPY paths', () => {
    const dockerfilePath = resolve(
      __dirname,
      '../../../../apps/habits/Dockerfile',
    );
    expect(existsSync(dockerfilePath)).toBe(true);
    const content = readFileSync(dockerfilePath, 'utf-8');
    expect(content).toContain('dist/apps/habits');
    expect(content).toContain('habits.conf');
  });
});
