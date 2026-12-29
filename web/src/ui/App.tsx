'use client';
import { useEffect, useState } from 'react';
import GameCanvas from '@/game/GameCanvas';
import { sound } from '@/game/client/audio';
import { rt } from '@/game/client/runtime';
import { useGame } from '@/game/client/store';
import { cloud } from '@/lib/cloud';
import { Hud } from './Hud';
import { Menu } from './Menu';
import { PauseMenu } from './PauseMenu';
import { useTheme } from './theme';

export default function App() {
  const screen = useGame((s) => s.screen), paused = useGame((s) => s.menuOpen);
  const [supported] = useState(() => !!document.createElement('canvas').getContext('webgl2'));
  useTheme();
  useEffect(() => { void cloud.init(); }, []);
  // Switching apps on a phone: silence the game and leave it on the pause menu.
  useEffect(() => { const f = () => { sound.hush(document.hidden); if (document.hidden) { rt.input?.clear(); if (useGame.getState().screen === 'playing') useGame.getState().set({ menuOpen: true }); } }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, []);
  if (!supported) return <main className="grid h-full place-items-center p-8 text-center"><p>Warrior Kings needs WebGL 2. Turn on hardware acceleration in your browser settings, or try another browser.</p></main>;
  return (
    <>
      <GameCanvas />
      <div className="arena-ui">
        {screen !== 'playing' && <Menu />}
        {screen === 'playing' && <Hud />}
        {screen === 'playing' && paused && <PauseMenu />}
      </div>
    </>
  );
}
