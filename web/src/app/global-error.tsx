'use client';
import { captureException } from '@sentry/nextjs';
import { useEffect } from 'react';

/** Replaces the whole page after a render crash, so it cannot rely on the global styles. */
export default function GlobalError({ error }: { error: unknown }) {
  useEffect(() => { captureException(error); }, [error]);
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: '100dvh', display: 'grid', placeContent: 'center', justifyItems: 'center', gap: 16, padding: 24, textAlign: 'center', background: '#0d1014', color: '#dfe5ec', fontFamily: 'system-ui, sans-serif' }}>
        <title>Warrior Kings</title>
        <h1 style={{ margin: 0 }}>The game stopped working</h1>
        <p style={{ margin: 0 }}>Reload the page to start again.</p>
        <button onClick={() => location.reload()} style={{ padding: '10px 20px', font: 'inherit', cursor: 'pointer' }}>Reload</button>
      </body>
    </html>
  );
}
