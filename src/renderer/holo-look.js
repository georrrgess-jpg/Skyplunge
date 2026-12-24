// How the parts look: real, as a hologram, or as a blueprint. One pair of hands for all of
// them: every material gets the same few lines for building up, cutting open, flowing and glowing.
import * as T from '/three/three.module.min.js';
import { skin } from './holo-skins.js';

/** What all materials share. Set once a frame. */
export const shared = {
  uTime: { value: 0 }, uReveal: { value: 0 }, uCut: { value: 0 }, uCutWay: { value: 0 }, uHolo: { value: 0 }, uPlan: { value: 0 }, uTint: { value: new T.Color('#ffb020') }, uRoot: { value: new T.Matrix4() }, uLow: { value: -1 }, uHigh: { value: 1 }, uDim: { value: 0 },
};

const HEAD = `
varying vec3 vRoot; varying vec3 vHere; varying vec2 vAlong; varying vec3 vEye; varying vec3 vOut;
uniform mat4 uRoot; uniform vec3 uShift;`;
const FRAG = `
varying vec3 vRoot; varying vec3 vHere; varying vec2 vAlong; varying vec3 vEye; varying vec3 vOut;
uniform float uTime, uReveal, uCut, uCutWay, uHolo, uPlan, uLow, uHigh, uCuts, uFlow, uLit, uFlowOn, uDim, uGrain, uRough, uMelt;
uniform vec3 uTint;
float grain(vec3 p) { return fract(sin(dot(floor(p * 34.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float bump3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(0.0, 1.0);
  #define H3(o) fract(sin(dot(i + o, vec3(127.1, 311.7, 74.7))) * 43758.5453)
  return mix(mix(mix(H3(e.xxx), H3(e.yxx), f.x), mix(H3(e.xyx), H3(e.yyx), f.x), f.y), mix(mix(H3(e.xxy), H3(e.yxy), f.x), mix(H3(e.xyy), H3(e.yyy), f.x), f.y), f.z); }
float cloud3(vec3 p) { return bump3(p) * 0.53 + bump3(p * 2.1) * 0.27 + bump3(p * 4.3) * 0.13 + bump3(p * 9.0) * 0.07; }`;

/** Takes a material into the fold. @param p the part  @returns the material with its own uniforms in userData.u */
export function dress(m, p) {
  const u = { uShift: { value: new T.Vector3() }, uCuts: { value: p.whole ? 0 : 1 }, uFlow: { value: p.flow ? 1 / p.flow : 0 }, uFlowOn: { value: p.flow && !p.bead ? 1 : 0 }, uLit: { value: 0 }, uGrain: { value: p.grain || 2 }, uRough: { value: p.finish === 'rough' && !p.skin ? 1 : 0 }, uMelt: { value: p.finish === 'glow' && p.colour === '#ff5a1f' ? 1 : 0 } };
  m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>${HEAD}`).replace('#include <project_vertex>', `#include <project_vertex>
      vec4 inRoot = uRoot * modelMatrix * vec4(transformed, 1.0);
      vRoot = inRoot.xyz - uShift; vHere = position; vAlong = uv; vEye = -mvPosition.xyz; vOut = normalize(normalMatrix * objectNormal);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>${FRAG}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (uCuts > 0.5 && uCut > 0.001) {
        // It opens like a door: the piece that is gone grows from nothing to a quarter, or to the front half.
        float gone = uCutWay > 0.5 ? (vRoot.z > mix(uHigh * 3.0 + 1.0, 0.0, uCut) ? 1.0 : 0.0) : (abs(atan(vRoot.x, vRoot.z) - 0.7854) < 0.7854 * uCut ? 1.0 : 0.0);
        if (gone > 0.5) discard;
      }
      float edge = (vRoot.y - uLow) / max(0.001, uHigh - uLow) - uReveal + (grain(vRoot) - 0.5) * 0.05;
      if (edge > 0.0) discard;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      if (uRough > 0.5) diffuseColor.rgb *= 0.68 + 0.62 * cloud3(vHere * uGrain);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (uMelt > 0.5) { float hot = cloud3(vHere * uGrain * 0.8 + vec3(0.0, -uTime * 0.5, uTime * 0.12)); vec3 melt = mix(vec3(0.42, 0.03, 0.0), mix(vec3(1.0, 0.27, 0.02), vec3(1.0, 0.82, 0.3), smoothstep(0.5, 0.75, hot)), smoothstep(0.28, 0.5, hot)); totalEmissiveRadiance = melt; diffuseColor.rgb = melt * 0.4; }`)
      .replace('#include <opaque_fragment>', `
      float side = 1.0 - abs(dot(normalize(vEye), normalize(vOut)));
      if (!gl_FrontFacing && uCut > 0.001 && uCuts > 0.5) outgoingLight = (diffuseColor.rgb * 0.88 + totalEmissiveRadiance * 0.45) * (0.72 + 0.5 * cloud3(vRoot * uGrain * 0.9)); // the cut face: plain, so that it looks solid
      if (uFlowOn > 0.5) outgoingLight += diffuseColor.rgb * 1.5 * pow(0.5 + 0.5 * sin((vAlong.x * 3.0 - uTime * uFlow) * 6.28318), 7.0) + vec3(0.25) * pow(0.5 + 0.5 * sin((vAlong.x * 3.0 - uTime * uFlow) * 6.28318), 22.0);
      outgoingLight += uTint * smoothstep(-0.07, 0.0, edge) * 2.6 * step(uReveal, 1.1);
      outgoingLight += (uTint * 0.6 + diffuseColor.rgb * 0.5) * uLit * (0.22 + 0.75 * pow(side, 2.0));
      outgoingLight *= 1.0 - uDim * 0.72 * (1.0 - uLit);
      if (uHolo > 0.001) {
        float lum = dot(outgoingLight, vec3(0.3, 0.55, 0.15));
        float lines = 0.8 + 0.2 * sin(gl_FragCoord.y * 1.35 - uTime * 7.0), sweep = smoothstep(0.985, 1.0, sin(vRoot.y * 1.2 / max(0.01, uHigh) * 3.0 - uTime * 1.4));
        vec3 light = uTint * (0.12 + lum * 1.05 + pow(side, 2.2) * 1.5 + sweep * 0.7) * lines;
        outgoingLight = mix(outgoingLight, light, uHolo);
        diffuseColor.a = mix(diffuseColor.a, clamp(0.2 + lum * 0.4 + pow(side, 1.8) * 0.8, 0.0, 1.0) * min(1.0, diffuseColor.a * 1.8), uHolo);
      }
      if (uPlan > 0.001) {
        outgoingLight = mix(outgoingLight, vec3(0.008, 0.03, 0.12) + diffuseColor.rgb * 0.02 + vec3(0.06, 0.2, 0.6) * pow(side, 3.0), uPlan);
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'bob';
  return m;
}

const GLASS = 0.32;
export function material(p) {
  const colour = p.colour || '#aeb6c4', o = { color: colour, side: T.DoubleSide };
  if (p.skin) Object.assign(o, { map: skin(p.skin, p.size[0] || 1), color: '#ffffff', roughness: 0.85, metalness: 0 });
  if (p.skin === 'sun') return dress(new T.MeshStandardMaterial({ map: o.map, color: '#000000', emissive: '#ffffff', emissiveMap: o.map, emissiveIntensity: 1.25, side: T.DoubleSide }), p);
  if (p.void) return dress(new T.MeshStandardMaterial({ color: '#000000', roughness: 1, envMapIntensity: 0 }), p);
  const kind = p.finish;
  if (kind === 'glow') Object.assign(o, { emissive: colour, emissiveIntensity: 0.95, roughness: 0.5 });
  else if (kind === 'metal') Object.assign(o, { metalness: 0.92, roughness: 0.3, envMapIntensity: 1.25 });
  else if (kind === 'glass') Object.assign(o, { transparent: true, opacity: p.soft ?? GLASS, roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, depthWrite: false, envMapIntensity: 1.4, side: T.FrontSide });
  else if (kind === 'shiny') Object.assign(o, { roughness: 0.34, clearcoat: 0.8, clearcoatRoughness: 0.18 });
  else if (kind === 'rough') Object.assign(o, { roughness: 0.96, envMapIntensity: 0.7 });
  else if (!p.skin) Object.assign(o, { roughness: 0.6 });
  const m = new T[o.clearcoat ? 'MeshPhysicalMaterial' : 'MeshStandardMaterial'](o);
  if (p.air) Object.assign(m, { opacity: 0.12, side: T.FrontSide });
  return dress(m, p);
}

/** A soft room of lamps, so that metal and glass have something to mirror */
export function room(renderer) {
  const s = new T.Scene(), panel = (colour, power, w, h, x, y, z) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(colour).multiplyScalar(power), side: T.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  s.add(new T.Mesh(new T.SphereGeometry(20, 24, 16), new T.MeshBasicMaterial({ color: '#525a6e', side: T.BackSide })));
  panel('#ffffff', 7, 8, 5, -5, 9, 7);
  panel('#cfe0ff', 3.5, 5, 9, 11, 3, 2);
  panel('#ffd9b8', 2.6, 6, 6, -11, -1, -4);
  panel('#ffffff', 2.4, 14, 1.4, 0, 2, -12);
  panel('#a9b4cc', 1.7, 18, 18, 0, -10, 0);
  panel('#dfe8ff', 1.5, 12, 5, 2, -4, 11);
  const made = new T.PMREMGenerator(renderer), map = made.fromScene(s, 0.03).texture;
  made.dispose();
  return map;
}

let soft = null;
/** A round spot of light */
export function spot() {
  if (soft) return soft;
  const c = new OffscreenCanvas(128, 128), g = c.getContext('2d'), f = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  f.addColorStop(0, 'rgba(255,255,255,1)');
  f.addColorStop(0.22, 'rgba(255,255,255,0.42)');
  f.addColorStop(0.55, 'rgba(255,255,255,0.1)');
  f.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = f;
  g.fillRect(0, 0, 128, 128);
  return (soft = new T.CanvasTexture(c));
}

const shade = (frag, uniforms = {}, more = {}) => new T.ShaderMaterial({
  uniforms: { ...uniforms, uTime: shared.uTime, uTint: shared.uTint, uReveal: shared.uReveal, uHolo: shared.uHolo }, transparent: true, depthWrite: false, side: T.DoubleSide, ...more,
  vertexShader: 'varying vec2 vUv; varying vec3 vP; void main() { vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec2 vUv; varying vec3 vP; uniform float uTime, uReveal, uHolo; uniform vec3 uTint;
    float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    void main() { ${frag}
    #include <colorspace_fragment>
    }`,
});
const glowing = { blending: T.AdditiveBlending };

/** Flat rings with gaps, as around Saturn */
export const ringLook = (from, to) => shade(`float r = (length(vP.xz) - ${from.toFixed(3)}) / ${(to - from).toFixed(3)}; if (r < 0.0 || r > 1.0) discard;
  float b = 0.45 + 0.55 * n(vec2(r * 46.0, 3.0)) * (0.6 + 0.4 * n(vec2(r * 150.0, 8.0))); b *= smoothstep(0.0, 0.08, r) * (1.0 - smoothstep(0.94, 1.0, r)); b *= 1.0 - 0.92 * smoothstep(0.66, 0.675, r) * (1.0 - smoothstep(0.715, 0.73, r));
  gl_FragColor = vec4(mix(mix(vec3(0.62, 0.5, 0.34), vec3(0.93, 0.84, 0.66), n(vec2(r * 21.0, 1.0))), uTint, uHolo), b * 0.95 * step(0.35, uReveal));`);

/** Gas that falls in, faster the nearer it is */
export const swirlLook = (from, to) => shade(`float q = length(vP.xz), r = (q - ${from.toFixed(3)}) / ${(to - from).toFixed(3)}; if (r < 0.0 || r > 1.0) discard;
  float a = atan(vP.z, vP.x), t = a * 2.0 + 5.0 / (0.45 + r) + uTime * 1.4;
  // Seen from the side its streaks lie closer than the dots of the screen: there they melt into one glow, or they would flicker as a pattern.
  float w = fwidth(r), fine = 1.0 - smoothstep(0.25, 0.8, w * 24.0);
  float s = 0.72 + 0.28 * sin(t) * (1.0 - smoothstep(0.5, 1.8, w * 5.0 / ((0.45 + r) * (0.45 + r))));
  s *= mix(0.92, 0.55 + 0.75 * n(vec2(r * 24.0 + sin(a + uTime * 0.2) * 1.5, cos(a + uTime * 0.2) * 3.0)), fine);
  vec3 c = mix(vec3(1.0, 0.97, 0.88), mix(vec3(1.0, 0.62, 0.18), vec3(0.72, 0.13, 0.03), smoothstep(0.3, 1.0, r)), smoothstep(0.0, 0.35, r));
  float near = 0.82 + 0.3 * sin(a + 0.6);
  gl_FragColor = vec4(mix(c, uTint, uHolo * 0.7) * near * 1.25, s * smoothstep(0.0, 0.05, r) * pow(1.0 - r, 0.85) * 1.5 * step(0.3, uReveal));`);

/** The light of the disc behind a black hole, bent over and under it: it always faces whoever looks */
export const lensLook = (r) => shade(`float q = length(vP.xy) / ${r.toFixed(3)}, a = atan(vP.y, vP.x), up = sin(a) * 0.5 + 0.5;
  float line = exp(-pow((q - 0.9) / 0.03, 2.0)), wide = mix(0.12, 0.3, smoothstep(0.35, 0.95, up)), arch = smoothstep(0.9, 0.98, q) * exp(-pow(max(0.0, q - 1.0) / wide, 1.5)) * (1.0 - smoothstep(1.3, 1.5, q));
  arch *= 0.62 + 0.38 * n(vec2(q * 16.0, a * 2.2 + uTime * 0.3)); arch *= mix(0.42, 1.0, smoothstep(0.4, 0.8, up));
  float near = 0.86 - 0.2 * cos(a + 0.4);
  vec3 c = mix(vec3(1.0, 0.95, 0.82), vec3(1.0, 0.52, 0.14), smoothstep(0.92, 1.35, q));
  gl_FragColor = vec4(mix(c, uTint, uHolo * 0.7) * near * 1.15, min(1.0, line * 0.95 + arch * 0.9) * step(0.3, uReveal));`);

/** A stream of light that thins out: jets and flames */
export const jetLook = (colour, flame) => shade(flame
  ? `float y = 1.0 - vUv.y, w = n(vec2(vUv.x * 9.0, y * 5.0 - uTime * 6.0)); vec3 c = mix(vec3(1.0, 0.98, 0.82), mix(vec3(1.0, 0.62, 0.12), vec3(0.9, 0.18, 0.03), smoothstep(0.35, 0.9, y)), smoothstep(0.0, 0.4, y)); gl_FragColor = vec4(c, (1.0 - smoothstep(0.35 + w * 0.5, 0.75 + w * 0.25, y)) * 0.85 * step(0.9, uReveal));`
  : `float y = vUv.y; gl_FragColor = vec4(uCol * 1.3, pow(1.0 - y, 1.3) * smoothstep(0.0, 0.12, y) * (0.35 + 0.3 * n(vec2(vUv.x * 6.0, y * 8.0 + uTime * 3.0))) * step(0.9, uReveal));`.replace('uCol', `vec3(${new T.Color(colour).toArray().map((v) => v.toFixed(3)).join()})`), {}, glowing);

/** The light under it that seems to carry it */
export const baseLook = () => shade(`float r = length(vP.xz); float w = fwidth(r);
  float ring = 0.0; ring += 1.0 - smoothstep(0.0, w * 1.6, abs(r - 0.92)); ring += 0.55 * (1.0 - smoothstep(0.0, w * 1.3, abs(r - 0.8)));
  float a = atan(vP.z, vP.x); ring += 0.75 * (1.0 - smoothstep(0.0, w * 2.6, abs(r - 0.68))) * step(0.35, fract(a * 6.0 / 6.28318 + uTime * 0.05)); ring += 0.4 * step(abs(r - 0.86), 0.018) * step(0.72, fract(a * 72.0 / 6.28318));
  float haze = exp(-r * r * 3.4) * 0.4; float wave = smoothstep(0.05, 0.0, abs(fract(uTime * 0.16) - r)) * 0.22 * (1.0 - r);
  gl_FragColor = vec4(uTint * 1.1, clamp((ring * 0.75 + haze + wave) * smoothstep(1.0, 0.95, r), 0.0, 1.0) * min(1.0, uReveal * 3.0));`, {}, glowing);
export const beamLook = () => shade('float y = vUv.y; gl_FragColor = vec4(uTint, pow(1.0 - y, 2.4) * 0.17 * min(1.0, uReveal * 3.0));', {}, { ...glowing, side: T.BackSide });

/** Dust, smoke and sparks: points that find their own way, by the numbers they were born with */
export function dots(p, kind) {
  const n = kind === 'dust' ? 90 : Math.min(1500, Math.round(p.size[1] || 300)), r = p.size[0], seed = new Float32Array(n * 4), at = new Float32Array(n * 3);
  for (let i = 0; i < n * 4; i++) seed[i] = Math.random();
  const g = new T.BufferGeometry();
  for (let i = 0; i < n; i++) {
    const a = seed[i * 4] * 6.283, c = seed[i * 4 + 1] * 2 - 1, q = Math.sqrt(1 - c * c), far = r * Math.cbrt(seed[i * 4 + 2]);
    if (p.belt) {
      const d = r + (seed[i * 4 + 1] - 0.5) * 2 * p.belt;
      at.set([Math.cos(a) * d, (seed[i * 4 + 2] - 0.5) * p.belt * 0.7, Math.sin(a) * d], i * 3);
    } else at.set([Math.cos(a) * q * far, c * far, Math.sin(a) * q * far], i * 3);
  }
  g.setAttribute('position', new T.BufferAttribute(at, 3));
  g.setAttribute('seed', new T.BufferAttribute(seed, 4));
  g.boundingSphere = new T.Sphere(new T.Vector3(), r * 2);
  const move = {
    smoke: `float life = fract(seed.x + uTime * (0.045 + seed.y * 0.035)); float a = seed.z * 6.283 + life * 2.0; float w = ${r.toFixed(2)} * (0.2 + life * 0.95) * sqrt(seed.w); P = vec3(cos(a) * w + life * life * ${(r * 0.7).toFixed(2)}, (life - 0.55) * ${(r * 1.9).toFixed(2)}, sin(a) * w); big = ${(r * 0.5).toFixed(2)} * (0.35 + life); fade = smoothstep(0.0, 0.12, life) * (1.0 - smoothstep(0.55, 1.0, life)) * 0.42; mixer = 1.0 - smoothstep(0.0, 0.2, life);`,
    fountain: `float life = fract(seed.x + uTime * (0.35 + seed.y * 0.2)); float a = seed.z * 6.283; float v = ${r.toFixed(2)} * (0.5 + seed.w * 0.9); P = vec3(cos(a) * v * life, life * (1.0 - life) * 4.6 * v - life * 0.8, sin(a) * v * life); big = ${(r * 0.12).toFixed(3)}; fade = 1.0 - life * life; mixer = 0.0;`,
    dust: `float life = fract(seed.x + uTime * (0.03 + seed.y * 0.05)); float a = seed.z * 6.283 + uTime * 0.12; float w = 0.25 + 0.62 * seed.w; P = vec3(cos(a) * w, life * 1.5, sin(a) * w); big = 0.012 + 0.014 * seed.y; fade = smoothstep(0.0, 0.1, life) * (1.0 - life) * 0.8; mixer = 0.0;`,
    still: `big = ${(p.belt ? 0.07 : r * 0.05).toFixed(3)} * (0.5 + seed.w); fade = 1.0; mixer = 0.0;`,
  }[kind];
  const lit = kind === 'fountain' || kind === 'dust', m = new T.ShaderMaterial({
    uniforms: { ...shared, uCol: { value: new T.Color(p.colour || '#ffffff') }, uScale: { value: 600 }, uMap: { value: spot() } }, transparent: true, depthWrite: kind === 'still', blending: lit ? T.AdditiveBlending : T.NormalBlending,
    vertexShader: `attribute vec4 seed; uniform float uTime, uScale; varying float vFade, vMix, vS; void main() { vec3 P = position; float big = 0.05, fade = 1.0, mixer = 0.0; ${move} vFade = fade; vMix = mixer; vS = seed.y; vec4 mv = modelViewMatrix * vec4(P, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = max(1.5, big * length(modelViewMatrix[0].xyz) * uScale / -mv.z); }`,
    fragmentShader: `uniform vec3 uCol, uTint; uniform sampler2D uMap; uniform float uReveal, uHolo; varying float vFade, vMix, vS; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot(q, q); if (d > 1.0) discard;
      ${kind === 'still' ? 'vec3 c = uCol * (0.55 + 0.6 * max(0.0, dot(normalize(vec3(q.x, -q.y, sqrt(1.0 - d))), vec3(-0.45, 0.7, 0.55)))); float a = 1.0;' : kind === 'smoke' ? 'vec3 c = mix(uCol * (0.55 + 0.5 * vS), vec3(1.0, 0.45, 0.12), vMix * 0.8); float a = texture2D(uMap, gl_PointCoord).a;' : `vec3 c = ${kind === 'dust' ? 'uTint' : 'uCol'} * 1.5; float a = texture2D(uMap, gl_PointCoord).a;`}
      gl_FragColor = vec4(mix(c, uTint, uHolo * 0.8), a * vFade * step(${kind === 'dust' ? '0.1' : '0.92'}, uReveal));
      #include <colorspace_fragment>
    }`,
  });
  return new T.Points(g, m);
}
