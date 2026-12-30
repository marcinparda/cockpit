/**
 * Splits the big vendor libraries out of an app's main chunk so it holds only
 * the app shell, providers and router. Pass it as
 * `build.rollupOptions.output.manualChunks`. Lazy loading alone can't shrink
 * what every route needs (React, Radix, zod), so those get their own chunks.
 */
const VENDOR_CHUNKS: Array<[chunk: string, packages: string[]]> = [
  [
    'vendor-react',
    ['react', 'react-dom', 'scheduler', 'react-router', 'react-router-dom'],
  ],
  ['vendor-zod', ['zod']],
  ['vendor-radix', ['radix-ui', '@radix-ui', '@floating-ui']],
  ['vendor-query', ['@tanstack']],
  // Loaded on demand by `startErrorReporting`, never part of the main chunk.
  ['vendor-faro', ['@grafana', '@opentelemetry', 'web-vitals']],
];

export function manualChunks(id: string): string | undefined {
  const match = id.match(/node_modules\/((?:@[^/]+\/)?[^/]+)\//);
  if (!match) return undefined;
  const pkg = match[1];
  for (const [chunk, packages] of VENDOR_CHUNKS) {
    if (packages.some((p) => pkg === p || pkg.startsWith(`${p}/`)))
      return chunk;
  }
  return undefined;
}
