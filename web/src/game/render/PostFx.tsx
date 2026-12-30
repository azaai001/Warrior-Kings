'use client';
import { Bloom, EffectComposer, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { BlendFunction, Effect, ToneMappingMode } from 'postprocessing';
import { useMemo } from 'react';
import { HalfFloatType, Uniform } from 'three';
import { LensEffect, lens } from './lens';
import type { Quality } from '../client/store';

/**
 * Film grade: cool shadows, warm highlights, lowered saturation, a little grain. `cold` is the snowbound castle; the
 * story keeps more colour and never crushes its shadows, because much of it happens at night.
 */
export class GradeEffect extends Effect {
  constructor(cold = true) {
    super('Grade', /* glsl */ `
      uniform float uHurt;
      float wkRand(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        vec3 c = inputColor.rgb;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        float warm = smoothstep(0.02, 0.22, c.r - c.b);           // leave firelight alone
        c = mix(vec3(l), c, mix(${cold ? '0.8, 1.08' : '0.9, 1.0'}, warm));
        c *= mix(${cold ? 'vec3(0.92, 0.985, 1.08)' : 'vec3(0.95, 0.99, 1.05)'}, vec3(1.05, 1.0, 0.94), clamp(smoothstep(0.35, 0.95, l) + warm, 0.0, 1.0));
        c = mix(c, c * c * (3.0 - 2.0 * c), ${cold ? '0.3' : '0.2'});  // contrast
        c += vec3(0.004, 0.007, 0.012) * (1.0 - l);
        float edge = smoothstep(0.3, 0.85, length(uv - 0.5));
        c = mix(c, vec3(0.32, 0.012, 0.01) * (0.35 + l), edge * uHurt);
        c += (wkRand(uv + fract(time)) - 0.5) * 0.014;
        outputColor = vec4(c, inputColor.a);
      }`, { blendFunction: BlendFunction.NORMAL, uniforms: new Map([['uHurt', new Uniform(0)]]) });
  }
}
/** Written by the frame loop: 0..1 red pulse at the screen edge. */
export const grade = { effect: null as GradeEffect | null, hurt(v: number) { if (this.effect) this.effect.uniforms.get('uHurt')!.value = v; } };

export function PostFx({ quality }: { quality: Quality }) {
  const effect = useMemo(() => (grade.effect = new GradeEffect()), []);
  const glass = useMemo(() => (lens.effect = new LensEffect()), []);
  // Low skips bloom and anti-aliasing passes but keeps tone mapping and the grade: they define the look.
  return quality === 'low' ? (
    <EffectComposer multisampling={0} frameBufferType={HalfFloatType}>
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <primitive object={effect} />
      <Vignette offset={0.26} darkness={0.62} />
    </EffectComposer>
  ) : (
    <EffectComposer multisampling={quality === 'high' ? 4 : 0} frameBufferType={HalfFloatType}>
      <Bloom mipmapBlur intensity={0.55} luminanceThreshold={1.05} luminanceSmoothing={0.3} levels={6} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <SMAA />
      <primitive object={glass} />
      <primitive object={effect} />
      <Vignette offset={0.26} darkness={0.62} />
    </EffectComposer>
  );
}
