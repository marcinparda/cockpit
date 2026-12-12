// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { PassThrough } from 'node:stream';
import type { ViteDevServer } from 'vite';
import { contentAssets } from './content-assets';

let dir: string;

function write(file: string, content = 'x') {
  mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
  writeFileSync(path.join(dir, file), content);
}

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'parda-me-assets-'));
  write('posts/dal.md');
  write('posts/images/pic.png', 'png-bytes');
  write('newsletters/issue.md');
  write('wip/template.png');
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

type Hook = (this: unknown) => void;

describe('contentAssets build', () => {
  it('shouldCopyTheCollectionsImagesIntoTheClientBuildOnly', () => {
    const emitFile = vi.fn();
    const generateBundle = contentAssets(dir).generateBundle as unknown as Hook;

    generateBundle.call({ environment: { name: 'ssr' }, emitFile });
    expect(emitFile).not.toHaveBeenCalled();

    generateBundle.call({ environment: { name: 'client' }, emitFile });
    expect(emitFile).toHaveBeenCalledTimes(1);
    expect(emitFile).toHaveBeenCalledWith({
      type: 'asset',
      fileName: 'content/posts/images/pic.png',
      source: Buffer.from('png-bytes'),
    });
  });
});

describe('contentAssets dev server', () => {
  function middleware() {
    let handler: (
      req: IncomingMessage,
      res: ServerResponse,
      next: () => void,
    ) => void = () => undefined;
    const server = {
      middlewares: {
        use: (_base: string, fn: typeof handler) => (handler = fn),
      },
    };
    (contentAssets(dir).configureServer as (s: ViteDevServer) => void)(
      server as unknown as ViteDevServer,
    );
    return handler;
  }

  async function request(url: string) {
    const res = new PassThrough();
    const next = vi.fn();
    middleware()(
      { url } as IncomingMessage,
      res as unknown as ServerResponse,
      next,
    );
    if (next.mock.calls.length) return { next: true, body: '' };
    const chunks: Buffer[] = [];
    for await (const chunk of res) chunks.push(chunk as Buffer);
    return { next: false, body: Buffer.concat(chunks).toString() };
  }

  it('shouldServeACollectionImage', async () => {
    expect(await request('/posts/images/pic.png?v=1')).toEqual({
      next: false,
      body: 'png-bytes',
    });
  });

  it.each([
    '/posts/dal.md',
    '/wip/template.png',
    '/posts/images/missing.png',
    '/posts/images',
    '/../etc',
  ])('shouldPassOn %s', async (url) => {
    expect((await request(url)).next).toBe(true);
  });
});
