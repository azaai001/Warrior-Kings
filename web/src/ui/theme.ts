import { useEffect } from 'react';
import { sound } from '@/game/client/audio';
import { useGame } from '@/game/client/store';
import { MUSIC } from '@/lib/voice';

export const tune = () => { sound.music(useGame.getState().settings.music); void sound.theme(MUSIC); };
export const wake = () => { sound.start(useGame.getState().settings.volume); tune(); };
/** Browsers keep a page silent until the player does something: the theme starts with the first click, tap or key. */
export function useTheme() {
  useEffect(() => { const kinds = ['pointerup', 'keydown'] as const, f = () => { if (sound.awake && sound.themed) return; wake(); }; kinds.forEach((k) => addEventListener(k, f)); return () => { kinds.forEach((k) => removeEventListener(k, f)); sound.quiet(); sound.mood(0, 0); }; }, []);
}
