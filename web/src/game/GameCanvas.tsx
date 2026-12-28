'use client';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import { ACESFilmicToneMapping, PCFShadowMap } from 'three';
import { Input } from './client/input';
import { rt } from './client/runtime';
import { useGame } from './client/store';
import { loadAssets, type Assets } from './render/assets';
import { PostFx } from './render/PostFx';
import { Scene } from './render/Scene';

const DPR = { low: [0.5, 0.8], medium: [0.6, 1.25], high: [0.75, 2] } as const;

/** Holds 60 FPS by trading resolution: drops quickly when frames run long, recovers slowly when they do not. */
function ResolutionGovernor() {
  const quality = useGame((s) => s.settings.quality), setDpr = useThree((s) => s.setDpr);
  const t = useRef({ sum: 0, n: 0, good: 0, dpr: 0 });
  useEffect(() => { t.current.dpr = Math.min(DPR[quality][1], window.devicePixelRatio); setDpr(t.current.dpr); }, [quality, setDpr]);
  useFrame((_, dt) => {
    const c = t.current, [lo, hi] = DPR[quality];
    if (dt > 0.25) return; // tab was hidden
    c.sum += dt; c.n++;
    if (c.n < 45) return;
    const ms = (c.sum / c.n) * 1000; c.sum = c.n = 0;
    if (ms > 18.5) { c.good = 0; c.dpr = Math.max(lo, c.dpr * (ms > 28 ? 0.8 : 0.9)); setDpr(c.dpr); } else if (ms < 17.2 && ++c.good > 5) { c.good = 0; const n = Math.min(hi, window.devicePixelRatio, c.dpr * 1.08); if (n > c.dpr) { c.dpr = n; setDpr(n); } }
  });
  return null;
}

function Loader() {
  const gl = useThree((s) => s.gl), quality = useGame((s) => s.settings.quality);
  const [assets, setAssets] = useState<Assets | null>(null);
  useEffect(() => {
    let on = true;
    loadAssets(gl, (p) => useGame.getState().set({ loaded: p }))
      .then((a) => { if (on) setAssets(a); })
      .catch((e) => { console.error(e); useGame.getState().set({ error: 'Some game files failed to load. Reload the page to try again.' }); });
    const input = new Input(gl.domElement);
    rt.input = input;
    // `?debug` exposes internals for automated screenshots and profiling.
    if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { wk: { rt, useGame, gl } });
    return () => { on = false; input.dispose(); rt.input = null; };
  }, [gl]);
  return assets ? <><Scene assets={assets} /><PostFx quality={quality} /><ResolutionGovernor /></> : null;
}

export default function GameCanvas() {
  return (
    <Canvas
      resize={{ offsetSize: true }} // the stage may be turned on its side
      shadows={{ type: PCFShadowMap }}
      gl={{ antialias: false, stencil: false, powerPreference: 'high-performance', toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
      camera={{ fov: 60, near: 0.05, far: 500 }}
      style={{ position: 'fixed', inset: 0 }}
    >
      <Loader />
    </Canvas>
  );
}
