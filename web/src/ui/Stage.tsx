'use client';
import { useEffect, type ReactNode } from 'react';
import { enterFullscreen, isTouch } from '@/lib/mobile';

/** Everything is drawn on this sheet, which globals.css keeps wider than it is tall. */
export function Stage({ children }: { children: ReactNode }) {
  // Browsers only allow fullscreen after the player does something, so the first click, tap or key anywhere opens it, even while loading.
  // On a computer that happens once, so Esc still leaves; phones and tablets fill the screen again on any tap. Typing and installing are left alone.
  useEffect(() => {
    let opened = false;
    const spared = (e: Event) => !!(e.target as Element).closest?.('input, label, [data-install]');
    const first = (e: Event) => { if (!opened && !spared(e)) void enterFullscreen(); };
    const key = (e: KeyboardEvent) => { if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !['Escape', 'Tab', 'Shift', 'F11'].includes(e.key)) first(e); };
    const click = (e: MouseEvent) => { if (isTouch() && !spared(e)) void enterFullscreen(); else first(e); };
    const change = () => { if (document.fullscreenElement) opened = true; };
    // A disabled button (the loading one) sends no click, only pointerup.
    addEventListener('pointerup', first, true); addEventListener('click', click); addEventListener('keydown', key, true); document.addEventListener('fullscreenchange', change);
    return () => { removeEventListener('pointerup', first, true); removeEventListener('click', click); removeEventListener('keydown', key, true); document.removeEventListener('fullscreenchange', change); };
  }, []);
  return <div id="stage">{children}</div>;
}
