import { withSentryConfig } from '@sentry/nextjs/config';
import type { NextConfig } from 'next';

const config: NextConfig = {
  output: 'export', // plain static files: host anywhere, the match server is separate
  trailingSlash: true, // writes arena/index.html, so /arena/ opens on any static host
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
  turbopack: { root: import.meta.dirname },
};

// Uploads source maps so Sentry shows real file names. Needs SENTRY_ORG, SENTRY_PROJECT and SENTRY_AUTH_TOKEN at build time.
export default withSentryConfig(config, {
  silent: !process.env.CI,
  telemetry: false,
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
});
