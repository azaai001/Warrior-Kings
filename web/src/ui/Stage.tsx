'use client';
import { useEffect, type ReactNode } from 'react';
import { enterFullscreen, isTouch } from '@/lib/mobile';

/** Everything is drawn on this sheet, which globals.css keeps wider than it is tall. */
export function Stage({ children }: { children: ReactNode }) {
  // Phones and tablets: the first tap fills the screen. Typing and installing are left alone.
  useEffect(() => {
    const f = (e: MouseEvent) => { if (isTouch() && !(e.target as Element).closest?.('input, label, [data-install]')) void enterFullscreen(); };
    addEventListener('click', f); return () => removeEventListener('click', f);
  }, []);
  return <div id="stage">{children}</div>;
}
