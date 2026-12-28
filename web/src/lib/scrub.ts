import type { Breadcrumb, ErrorEvent } from '@sentry/nextjs';

/** Supabase sign-in links return with tokens in the address, so only the path may leave the browser. */
const bare = (url: unknown) => (typeof url === 'string' ? url.replace(/[?#].*$/s, '') : url);

export function scrubCrumb(crumb: Breadcrumb): Breadcrumb {
  const { data } = crumb;
  if (data) for (const k of ['url', 'from', 'to']) if (k in data) data[k] = bare(data[k]);
  return crumb;
}

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  const { request } = event;
  if (request) {
    if (request.url) request.url = bare(request.url) as string;
    delete request.query_string;
    if (request.headers) for (const k of Object.keys(request.headers)) if (k.toLowerCase() === 'referer') delete request.headers[k];
  }
  return event;
}
