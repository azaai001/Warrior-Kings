import { withSentryConfig } from '@sentry/nextjs/config';
import type { NextConfig } from 'next';
import { existsSync } from 'node:fs';
import path from 'node:path';

const config: NextConfig = {
  output: 'export', // plain static files: host anywhere, the match server is separate
  trailingSlash: true, // writes arena/index.html, so /arena/ opens on any static host
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
  // The bot maps' models are bought and not in the repository. Without them the menu offers only the outpost.
  env: { PLACES: ['town', 'castle'].every((n) => existsSync(path.join(import.meta.dirname, `public/assets/models/place_${n}.glb`))) ? 'yes' : '' },
  turbopack: { root: import.meta.dirname },
};

// Uploads source maps so Sentry shows real file names. Needs SENTRY_ORG, SENTRY_PROJECT and SENTRY_AUTH_TOKEN at build time.
export default withSentryConfig(config, {
  silent: !process.env.CI,
  telemetry: false,
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
});
