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
  // Safari on iPhone and iPad ignores the page's own "no zoom" setting, so a pinch is refused here as well.
  useEffect(() => {
    const refuse = (e: Event) => e.preventDefault(), kinds = ['gesturestart', 'gesturechange'];
    const pinch = (e: TouchEvent) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); };
    kinds.forEach((k) => document.addEventListener(k, refuse, { passive: false })); document.addEventListener('touchmove', pinch, { passive: false });
    return () => { kinds.forEach((k) => document.removeEventListener(k, refuse)); document.removeEventListener('touchmove', pinch); };
  }, []);
  return <div id="stage">{children}</div>;
}
