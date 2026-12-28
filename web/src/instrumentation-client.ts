import * as Sentry from '@sentry/nextjs';
import { watchInstall } from '@/lib/install';
import { scrubCrumb, scrubEvent } from '@/lib/scrub';

watchInstall();

// Errors only: no tracing or session replay, which would cost frame time and record players.
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
if (dsn) Sentry.init({
  dsn,
  // Failures the game handles itself (assets, joining a match) are only logged, so report console.error too.
  integrations: [Sentry.captureConsoleIntegration({ levels: ['error'] })],
  dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
  beforeBreadcrumb: scrubCrumb,
  beforeSend: scrubEvent,
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
