'use client';
import { Canvas, useThree } from '@react-three/fiber';
import { useEffect, useState } from 'react';
import { ACESFilmicToneMapping, PCFShadowMap } from 'three';
import { Input } from './client/input';
import { rt } from './client/runtime';
import { useGame } from './client/store';
import { loadAssets, type Assets } from './render/assets';
import { Governor } from './render/Governor';
import { PostFx } from './render/PostFx';
import { EXPOSURE, Scene } from './render/Scene';

const DPR = { low: [0.4, 0.8], medium: [0.55, 1.1], high: [0.75, 1.75] } as const;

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
  return assets ? <><Scene assets={assets} /><PostFx quality={quality} /><Governor range={DPR} /></> : null;
}

export default function GameCanvas() {
  return (
    <Canvas
      resize={{ offsetSize: true }} // the stage may be turned on its side
      shadows={{ type: PCFShadowMap }}
      gl={{ antialias: false, stencil: false, powerPreference: 'high-performance', toneMapping: ACESFilmicToneMapping, toneMappingExposure: EXPOSURE }}
      camera={{ fov: 60, near: 0.05, far: 500 }}
      style={{ position: 'fixed', inset: 0 }}
    >
      <Loader />
    </Canvas>
  );
}
