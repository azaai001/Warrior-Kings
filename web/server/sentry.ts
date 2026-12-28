import * as Sentry from '@sentry/node';
import type { Hit } from './honeypot';

// Imported first by index.ts, so that Sentry sees a crash before Colyseus starts shutting down.
const dsn = process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN;
if (dsn) Sentry.init({
  dsn,
  // Colyseus logs errors thrown by message handlers and keeps the room open, so report console.error too.
  integrations: [Sentry.captureConsoleIntegration({ levels: ['error'] })],
  dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false, stackFrameVariables: false },
});

/** Send what is queued before the process exits. */
export const flush = async () => { if (dsn) await Sentry.flush(2000); };

/** The address stays in the server's own log; Sentry gets one grouped warning without it. */
export function reportIntruder({ ip, path, agent, banned }: Hit) {
  // Not console.*: Sentry attaches recent console output to its reports, address included.
  process.stdout.write(`Honeypot: ${JSON.stringify({ ip, path, agent, banned })}\n`);
  Sentry.captureMessage('Honeypot: someone opened a decoy address', { level: 'warning', fingerprint: ['honeypot'], tags: { banned }, extra: { path, agent } });
}
