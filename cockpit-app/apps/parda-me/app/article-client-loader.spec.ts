import { serverLoaderOr404 } from './article-client-loader';

describe('serverLoaderOr404', () => {
  it('shouldReturnThePrerenderedData', async () => {
    await expect(
      serverLoaderOr404(async () => ({ title: 'DAL' })),
    ).resolves.toEqual({ title: 'DAL' });
  });

  it('shouldTurnAMissingDataFileIntoA404', async () => {
    const error = await serverLoaderOr404(() =>
      Promise.reject(new Error('No result found')),
    ).catch((e: unknown) => e);

    expect(error).toMatchObject({ init: { status: 404 } });
  });
});
