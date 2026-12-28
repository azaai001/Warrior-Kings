'use client';
import { useState } from 'react';
import { install, useInstall } from '@/lib/install';

const KEY = 'warrior-kings:install-later';
/** The offer to install, on the title screen. "Not now" shrinks it to a link. */
export function Install() {
  const way = useInstall(), [later, setLater] = useState(() => { try { return !!localStorage.getItem(KEY); } catch { return false; } });
  if (!way) return null;
  const put = (v: boolean) => { setLater(v); try { if (v) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* private mode */ } };
  const place = 'absolute top-[max(1.25rem,var(--safe-top))] right-[max(1.25rem,var(--safe-right))]';
  if (later) return <button data-install="" onClick={() => put(false)} className={`${place} min-h-11 bg-night/75 px-4 text-lg font-bold hover:text-ember`}>Install the game</button>;
  return <section data-install="" aria-labelledby="install-title" className={`${place} w-72 bg-night/90 p-4 short:w-48 short:p-3`}>
    <h2 id="install-title" className="font-display text-2xl leading-tight short:text-xl">Install the game</h2>
    <p className="mt-1 leading-snug text-frost/90">{way === 'button' ? 'Opens full screen from your home screen or desktop.' : way === 'ios' ? 'Tap Share in your browser, then “Add to Home Screen”. It then opens full screen.' : 'Open your browser menu and choose “Install app” or “Add to Home screen”.'}</p>
    <div className="mt-3 flex items-center gap-5">
      {way === 'button' && <button onClick={() => void install()} className="min-h-11 bg-ember px-5 text-lg font-bold text-night hover:bg-[#f0b765]">Install</button>}
      <button onClick={() => put(true)} className="min-h-11 text-lg underline-offset-4 hover:text-ember hover:underline">Not now</button>
    </div>
  </section>;
}
