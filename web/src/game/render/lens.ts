import { BlendFunction, Effect, EffectAttribute } from 'postprocessing';
import { Uniform } from 'three';

/**
 * A camera lens for both games. `depth` throws whatever is not at `focus` metres out of focus, for scenes that are
 * watched rather than fought; `edge` softens and darkens the rim of the picture once the player has fallen; a trace of colour
 * fringing stays in the corners. Nothing near the middle of the screen is ever blurred in a fight.
 */
export class LensEffect extends Effect {
  /** `sharp` brings out edges that a lowered resolution has softened. */
  constructor(sharp = 0) {
    super('Lens', /* glsl */ `
      uniform float uDepth; uniform float uFocus; uniform float uEdge;
      float wkBlur(const in float d){ // how far out of focus, 0..1: quickly in front of the subject, slowly behind it
        return uDepth * (d < uFocus ? smoothstep(0.35, 0.8, 1.0 - d / uFocus) : smoothstep(0.12, 0.85, 1.0 - uFocus / d)); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor){
        vec2 c = uv - 0.5; float r = length(c * vec2(aspect, 1.0)) / length(vec2(aspect, 1.0) * 0.5), rim = smoothstep(0.62, 1.0, r);
        float own = wkBlur(-getViewZ(depth)), soft = max(own, rim * uEdge * 0.55);
        vec3 col = inputColor.rgb;
        if (soft > 0.02) {
          vec3 sum = col; float w = 1.0; vec2 reach = vec2(1.0 / aspect, 1.0) * 0.011 * soft;
          for (int i = 1; i <= 14; i++) {
            float a = float(i) * 2.39996, q = sqrt(float(i) / 14.0); vec2 at = uv + vec2(cos(a), sin(a)) * q * reach;
            float there = max(wkBlur(-getViewZ(readDepth(at))), rim * uEdge * 0.55), k = smoothstep(0.0, 1.0, there / soft) + 0.02; // sharp things do not bleed outwards
            sum += texture2D(inputBuffer, at).rgb * k; w += k;
          }
          col = sum / w;
        }
        ${sharp ? `else { vec3 a = texture2D(inputBuffer, uv + vec2(texelSize.x, 0.0)).rgb, b = texture2D(inputBuffer, uv - vec2(texelSize.x, 0.0)).rgb, d = texture2D(inputBuffer, uv + vec2(0.0, texelSize.y)).rgb, e = texture2D(inputBuffer, uv - vec2(0.0, texelSize.y)).rgb;
          vec3 lo = min(col, min(min(a, b), min(d, e))), hi = max(col, max(max(a, b), max(d, e))); col = clamp(col + (col - (a + b + d + e) * 0.25) * ${sharp.toFixed(2)}, lo * 0.94, hi * 1.06); }` : ''}
        vec2 split = c * r * r * 0.0022;
        col.r += texture2D(inputBuffer, uv + split).r - inputColor.r; col.b += texture2D(inputBuffer, uv - split).b - inputColor.b;
        outputColor = vec4(max(col, 0.0) * (1.0 - rim * uEdge * 0.4), inputColor.a);
      }`, { blendFunction: BlendFunction.NORMAL, attributes: EffectAttribute.DEPTH | EffectAttribute.CONVOLUTION, uniforms: new Map([['uDepth', new Uniform(0)], ['uFocus', new Uniform(3)], ['uEdge', new Uniform(0)]]) });
  }
}

/** Written by the frame loops. Absent at low quality, where the picture stays plain and fast. */
export const lens = {
  effect: null as LensEffect | null,
  set(depth: number, focus: number, edge: number) { const u = this.effect?.uniforms; if (!u) return; u.get('uDepth')!.value = depth; u.get('uFocus')!.value = Math.max(0.3, focus); u.get('uEdge')!.value = edge; },
};
