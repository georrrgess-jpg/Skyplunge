// The stage of a hologram: the floor of dark glass under it with its soft shadow and its mirror image, and the way from
// the drawn scene to the screen (light that spills over, darker corners, tones). All of it comes in four grades: the page
// begins with what the graphics card should manage, measures its own pictures, and does with less when they come too late.
//
//   3 everything   2 without the darker corners, the mirror every other time   1 straight to the screen, with a shadow   0 as plain as it goes
import * as T from '/three/three.module.min.js';
import { shared } from './holo-look.js';

export const MODEL = 0, LIGHTS = 1, FLOOR = 2; // the layers: what is solid, what only shines, the ground
const REACH = 1.7; // how far the floor's shadow looks, and how large the floor is
const RATIO = [0.75, 1, 1.35, 2];
const THIN = 0.6; // of that while it moves on a PC that is too slow for the plainest grade

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const quad = new T.BufferGeometry();
quad.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
quad.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
const pass = (fragmentShader, uniforms) => new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: `varying vec2 vUv;\n${fragmentShader}`, uniforms, depthTest: false, depthWrite: false, blending: T.NoBlending, toneMapped: false });
const target = (w, h, o = {}) => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, depthBuffer: false, ...o });

/** Which grade to begin with, by the name of what draws */
export function guess(name = '') {
  if (/swiftshader|llvmpipe|basic render|software|warp/i.test(name)) return 0; // no graphics card: the processor paints each point
  if (/intel.*\b(?:hd|gma)\b|mali-[4t]|adreno \(tm\) [2-5]\d\d|radeon hd|geforce (?:[2-7]\d\d|gt)\b/i.test(name)) return 2;
  return 3;
}

/**
 * Whether to do with less, from how long the last pictures took to come. It never climbs again by itself: going to and
 * fro between two looks is worse than the plainer one.
 */
export class Pace {
  constructor() {
    this.list = [];
    this.gaps = 0; // long ones, one right after the other
  }
  /** @param ms since the last picture  @param meant how far apart they were meant to be  @returns by how many grades to go down */
  next(ms, meant) {
    // Once, the window was hidden or the PC asleep. Three in a row, and it is as slow as that.
    if (ms > 400) return (this.list.length = 0), ++this.gaps < 3 ? 0 : ((this.gaps = 0), 2);
    this.gaps = 0;
    this.list.push(ms / meant);
    if (this.list.length < 18) return 0;
    const late = [...this.list].sort((a, b) => a - b)[9];
    this.list.length = 0;
    return late > 3.4 ? 2 : late > 1.7 ? 1 : 0;
  }
  clear() {
    this.list.length = this.gaps = 0;
  }
}

export class Stage {
  constructor(canvas) {
    const r = (this.renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' }));
    r.setClearColor(0, 0);
    r.toneMapping = T.NeutralToneMapping;
    r.toneMappingExposure = 1.04;
    r.shadowMap.enabled = true;
    r.shadowMap.type = T.PCFSoftShadowMap;
    r.shadowMap.autoUpdate = false; // the scene is drawn up to three times for one picture, its shadows once
    const gl = r.getContext(), d = gl.getExtension('WEBGL_debug_renderer_info');
    this.name = d ? String(gl.getParameter(d.UNMASKED_RENDERER_WEBGL)) : '';
    this.grade = guess(this.name);
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) this.grade = Math.min(1, this.grade);
    this.soft = guess(this.name) === 0; // nothing but the processor draws here
    this.thin = false;
    this.turn = 0;
    this.flat = new T.Mesh(quad);
    this.flat.frustumCulled = false;
    this.flatScene = new T.Scene().add(this.flat);
    this.flatCam = new T.Camera();
    this.w = this.h = 0;

    // The shadow on the ground: the model seen from below, drawn in black and blurred twice
    this.under = [0, 1].map(() => new T.WebGLRenderTarget(256, 256, { depthBuffer: true }));
    this.foot = new T.Camera();
    this.foot.layers.set(MODEL);
    this.blur = pass(`uniform sampler2D map; uniform vec2 by; void main() { float a = 0.0, w = 0.0; for (int i = -7; i <= 7; i++) { float k = float(i) / 7.0, g = exp(-k * k * 2.6); a += texture2D(map, vUv + by * k).a * g; w += g; } gl_FragColor = vec4(0.0, 0.0, 0.0, a / w); }`, { map: { value: null }, by: { value: new T.Vector2() } });
    // The mirror image
    this.mirror = target(4, 4, { depthBuffer: true });
    this.eye = new T.PerspectiveCamera();
    this.eye.layers.enable(LIGHTS);
    this.toMirror = new T.Matrix4();
    this.floor = new T.Mesh(new T.CircleGeometry(REACH, 72).rotateX(-Math.PI / 2), this.ground());
    this.floor.layers.set(FLOOR);
    this.floor.renderOrder = -4;
    this.make();
  }

  ground() {
    return new T.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { ...shared, tMirror: { value: this.mirror.texture }, tShade: { value: this.under[0].texture }, uTo: { value: this.toMirror }, uMirror: { value: 1 }, uOn: { value: 1 }, uSize: { value: 0.8 }, uRim: { value: 1 }, uView: { value: new T.Vector2(1, 1) } },
      vertexShader: `uniform mat4 uTo; varying vec4 vTo; varying vec3 vP; varying vec3 vW; void main() { vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vTo = uTo * w; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform sampler2D tMirror, tShade; uniform vec3 uTint; uniform vec2 uView; uniform float uMirror, uOn, uReveal, uHolo, uPlan, uSize, uRim, uTime; varying vec4 vTo; varying vec3 vP, vW;
        void main() {
          float r = length(vP.xz), far = 1.0 - smoothstep(0.45, 1.0, r / ${REACH.toFixed(2)}), w = fwidth(r), come = min(1.0, uReveal * 2.0);
          vec2 on = gl_FragCoord.xy / uView; come *= smoothstep(0.0, 0.13, on.y) * smoothstep(0.0, 0.1, on.x) * smoothstep(1.0, 0.9, on.x); // the picture ends there, and nothing may be cut off by that
          vec3 look = normalize(cameraPosition - vW); float flatly = 1.0 - abs(look.y);
          vec2 q = vTo.xy / vTo.w; vec4 m = vec4(0.0);
          float soft = 0.0032; for (int i = 0; i < 6; i++) { float a = float(i) * 1.047; m += texture2D(tMirror, q + vec2(cos(a), sin(a) * 1.6) * soft); } m += texture2D(tMirror, q) * 2.0; m /= 8.0;
          float mir = m.a * mix(0.16, 0.46, flatly * flatly) * far * uMirror * (1.0 - uHolo * 0.4) * (1.0 - uPlan * 0.6);
          float shade = clamp(texture2D(tShade, vP.xz / ${(REACH * 2).toFixed(2)} + 0.5).a, 0.0, 1.0) * 0.62 * far * (1.0 - uHolo) * (1.0 - uPlan * 0.75) * uOn;
          // The glass itself: a breath of light on it, and one thin line where it ends
          float sheen = (0.05 + 0.05 * smoothstep(-0.6, 0.9, vP.z / ${REACH.toFixed(2)} - vP.x * 0.35)) * far;
          float edge = (1.0 - smoothstep(0.0, w * 1.25, abs(r - uSize))) * 0.42 + exp(-pow((r - uSize) / 0.035, 2.0)) * 0.07;
          float grid = 0.0; if (uPlan > 0.01) { vec2 g = abs(fract(vP.xz * 5.0 - 0.5) - 0.5) / fwidth(vP.xz * 5.0); grid = (1.0 - min(1.0, min(g.x, g.y))) * 0.3 * far * uPlan; }
          vec3 c = vec3(0.0); float a = 0.0;
          #define OVER(col, al) { float k = clamp(al, 0.0, 1.0); c = mix(c, col, k); a = a + k * (1.0 - a); }
          OVER(vec3(0.0), shade)
          OVER(vec3(0.72, 0.8, 1.0), sheen * (1.0 - shade))
          if (m.a > 0.002) OVER(m.rgb / m.a, mir)
          OVER(mix(uTint, vec3(0.62, 0.8, 1.0), uPlan), edge * uRim * (1.0 - uHolo * 0.7))
          OVER(vec3(0.5, 0.72, 1.0), grid)
          gl_FragColor = vec4(a > 0.0005 ? c / a : vec3(0.0), a * come);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
  }

  /** What stands between the drawn scene and the screen */
  make() {
    const map = { value: null };
    this.dim = pass(`uniform sampler2D tDepth; uniform mat4 uInv, uProj; uniform vec2 uPx; uniform float uFar;
      vec3 at(vec2 u) { vec4 p = uInv * vec4(u * 2.0 - 1.0, texture2D(tDepth, u).r * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
      void main() {
        float d = texture2D(tDepth, vUv).r; if (d > 0.9999) { gl_FragColor = vec4(1.0, 99.0, 0.0, 1.0); return; }
        vec3 p = at(vUv), l = at(vUv - vec2(uPx.x, 0.0)), r = at(vUv + vec2(uPx.x, 0.0)), b = at(vUv - vec2(0.0, uPx.y)), t = at(vUv + vec2(0.0, uPx.y));
        vec3 dx = abs(l.z - p.z) < abs(r.z - p.z) ? p - l : r - p, dy = abs(b.z - p.z) < abs(t.z - p.z) ? p - b : t - p, n = normalize(cross(dx, dy));
        float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.28318, sum = 0.0, R = 0.2, big = R * uProj[1][1] / -p.z * 0.5;
        for (int i = 0; i < 12; i++) {
          float k = (float(i) + 0.5) / 12.0, a = spin + float(i) * 2.399963; vec2 u = vUv + vec2(cos(a) * uPx.x / uPx.y, sin(a)) * big * k;
          vec3 v = at(u) - p; float vv = dot(v, v), near = max(0.0, 1.0 - vv / (R * R));
          sum += max(0.0, dot(v, n) - 0.006) / (sqrt(vv) + 0.004) * near;
        }
        gl_FragColor = vec4(pow(clamp(1.0 - sum / 12.0 * 1.9, 0.0, 1.0), 1.25), -p.z, 0.0, 1.0);
      }`, { tDepth: { value: null }, uInv: { value: new T.Matrix4() }, uProj: { value: new T.Matrix4() }, uPx: { value: new T.Vector2() }, uFar: { value: 1 } });
    this.down = pass(`uniform sampler2D map; uniform vec2 px; uniform float first; void main() { vec4 c = texture2D(map, vUv) * 4.0; c += texture2D(map, vUv + px) + texture2D(map, vUv - px) + texture2D(map, vUv + vec2(px.x, -px.y)) + texture2D(map, vUv - vec2(px.x, -px.y)); c /= 8.0;
      if (first > 0.5) { float l = max(c.r, max(c.g, c.b)); c.rgb *= smoothstep(1.25, 3.2, l); c.rgb = min(c.rgb, vec3(3.0)); } gl_FragColor = vec4(c.rgb, 1.0); }`, { map, px: { value: new T.Vector2() }, first: { value: 0 } });
    this.up = pass(`uniform sampler2D map, more; uniform vec2 px; void main() { vec3 c = texture2D(map, vUv + vec2(-px.x * 2.0, 0.0)).rgb + texture2D(map, vUv + vec2(px.x * 2.0, 0.0)).rgb + texture2D(map, vUv + vec2(0.0, px.y * 2.0)).rgb + texture2D(map, vUv - vec2(0.0, px.y * 2.0)).rgb;
      c += 2.0 * (texture2D(map, vUv + px).rgb + texture2D(map, vUv - px).rgb + texture2D(map, vUv + vec2(px.x, -px.y)).rgb + texture2D(map, vUv - vec2(px.x, -px.y)).rgb); gl_FragColor = vec4(c / 12.0 + texture2D(more, vUv).rgb, 1.0); }`, { map: { value: null }, more: { value: null }, px: { value: new T.Vector2() } });
    this.last = pass(`uniform sampler2D map, tGlow, tDim, tDepth; uniform vec2 uHalf; uniform float uGlow, uDimOn, uNear, uFarOff, uExpo;
      vec3 tone(vec3 color) { // Khronos neutral: the colours stay what they are
        float x = min(color.r, min(color.g, color.b)), o = x < 0.08 ? x - 6.25 * x * x : 0.04; color -= o; float peak = max(color.r, max(color.g, color.b)); const float s = 0.76; if (peak < s) return color;
        float d = 1.0 - s, n = 1.0 - d * d / (peak + d - s); color *= n / peak; float g = 1.0 - 1.0 / (0.15 * (peak - n) + 1.0); return mix(color, vec3(n), g); }
      vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
      void main() {
        vec4 c = texture2D(map, vUv); vec3 rgb = c.a > 0.0 ? c.rgb / c.a : vec3(0.0);
        if (uDimOn > 0.5) {
          float z = texture2D(tDepth, vUv).r; float here = uNear * uFarOff / (uFarOff - z * (uFarOff - uNear)), s = 0.0, w = 0.0;
          if (z < 0.9999) { for (int x = -1; x <= 2; x++) for (int y = -1; y <= 2; y++) { vec2 q = texture2D(tDim, vUv + (vec2(x, y) - 0.5) * uHalf).rg; float k = 1.0 / (0.002 + abs(q.g - here)); s += q.r * k; w += k; } rgb *= mix(vec3(0.05, 0.06, 0.1), vec3(1.0), s / w); }
        }
        vec3 glow = texture2D(tGlow, vUv).rgb * uGlow; float g = max(glow.r, max(glow.g, glow.b));
        vec3 o = srgb(tone(rgb * uExpo)); o = mix(vec3(dot(o, vec3(0.3, 0.59, 0.11))), o, 0.93); o = mix(o, o * o * (3.0 - 2.0 * o), 0.16); // a little more depth in the tones
        float a = c.a; vec3 gl = srgb(tone(glow));
        o = o * a + gl * (1.0 - o * a * 0.6); a = max(a, min(1.0, a + g * 0.75 * (1.0 - a)));
        o += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0 * a;
        gl_FragColor = vec4(o, a);
      }`, { map: { value: null }, tGlow: { value: null }, tDim: { value: null }, tDepth: { value: null }, uHalf: { value: new T.Vector2() }, uGlow: { value: 0.5 }, uDimOn: { value: 1 }, uNear: { value: 0.5 }, uFarOff: { value: 30 }, uExpo: { value: 1.04 } });
  }

  /** @param ratio dots for each pixel of the screen */
  size(w, h, ratio = globalThis.devicePixelRatio || 1, style = true) {
    const { renderer: r } = this;
    this.ratio = Math.min(ratio, RATIO[this.grade]) * (this.thin && style ? THIN : 1);
    r.setPixelRatio(this.ratio);
    r.setSize(w, h, style);
    this.fit();
  }
  fit() {
    const { x, y } = this.renderer.getDrawingBufferSize(new T.Vector2()), half = [Math.max(1, x >> 1), Math.max(1, y >> 1)];
    if (this.grade < 2) return void this.drop();
    if (this.main && this.w === x && this.h === y && this.was === this.grade) return;
    this.drop();
    Object.assign(this, { w: x, h: y, was: this.grade });
    this.main = target(x, y, { depthBuffer: true, samples: 4, depthTexture: this.grade > 2 ? new T.DepthTexture(x, y, T.UnsignedIntType) : null });
    this.corners = this.grade > 2 ? target(...half) : null;
    this.glows = [2, 3, 4, 5].map((k) => target(Math.max(1, x >> k), Math.max(1, y >> k)));
    this.rise = this.glows.slice(0, -1).map((g) => target(g.width, g.height));
    this.mirror.setSize(...half);
  }
  drop() {
    for (const t of [this.main, this.corners, ...(this.glows || []), ...(this.rise || [])]) t?.depthTexture?.dispose(), t?.dispose();
    this.main = this.corners = this.glows = this.rise = null;
    this.w = this.h = 0;
  }
  /** Does with less from now on. @returns whether there was anything left to do without */
  lower(by = 1) {
    if (!this.grade) return false;
    this.grade = Math.max(0, this.grade - by);
    return true;
  }

  run(material, to) {
    this.flat.material = material;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.flatScene, this.flatCam);
  }

  /** The shadow on the ground. @param lean which way the light falls, for each step up */
  tread(scene, y) {
    const { renderer: r, foot, blur, under } = this, high = 2.6, kx = 0.2, kz = 0.3, m = foot.projectionMatrix;
    m.set(1 / REACH, kx / REACH, 0, (-kx * y) / REACH, 0, kz / REACH, 1 / REACH, (-kz * y) / REACH, 0, 2 / high, 0, (-2 * y) / high - 1 - 0.01, 0, 0, 0, 1);
    foot.projectionMatrixInverse.copy(m).invert();
    shared.uPass.value = 1;
    r.setRenderTarget(under[0]);
    r.clear();
    r.render(scene, foot);
    shared.uPass.value = 0;
    for (const [k, d] of [[0, 0.05], [1, 0.05], [0, 0.022], [1, 0.022]]) {
      blur.uniforms.map.value = under[k].texture;
      blur.uniforms.by.value.set(k ? 0 : d, k ? d : 0);
      this.run(blur, under[1 - k]);
    }
  }
  /** What the glass mirrors: the same scene from as far below it as they are above. */
  reflect(scene, camera, y) {
    const { renderer: r, eye } = this, at = camera.getWorldPosition(new T.Vector3()), to = new T.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).add(at);
    eye.position.set(at.x, 2 * y - at.y, at.z);
    eye.up.set(0, -1, 0);
    eye.lookAt(to.x, 2 * y - to.y, to.z);
    eye.projectionMatrix.copy(camera.projectionMatrix);
    eye.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    eye.updateMatrixWorld();
    this.toMirror.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
    shared.uPass.value = 2;
    r.setRenderTarget(this.mirror);
    r.clear();
    r.render(scene, eye);
    shared.uPass.value = 0;
  }

  /** @param y how high the ground is  @param o { shadow: a new one is needed, low: no ground is to be seen } */
  render(scene, camera, y, { ground = true } = {}) {
    const { renderer: r, floor, grade } = this, u = floor.material.uniforms, n = this.turn++;
    floor.visible = ground;
    floor.position.y = y;
    r.shadowMap.needsUpdate = grade > 0 && (grade > 1 || n % 2 === 0);
    r.autoClear = false;
    shared.uGround.value = y;
    if (ground && grade > 0 && (grade > 2 || n % 2 === 0)) this.tread(scene, y);
    u.uOn.value = grade > 0 ? 1 : 0;
    u.uMirror.value = grade > 1 ? 1 : 0;
    if (ground && grade > 1 && (grade > 2 || n % 2 === 1 || n < 3)) this.reflect(scene, camera, y);
    r.setRenderTarget(grade > 1 ? this.main : null);
    r.getDrawingBufferSize(u.uView.value);
    r.clear();
    r.render(scene, camera);
    if (grade > 1) this.finish(camera, null);
    r.setRenderTarget(null);
  }

  finish(camera, to) {
    const { main, corners, glows, rise, dim, down, up, last } = this;
    if (corners) {
      dim.uniforms.tDepth.value = main.depthTexture;
      dim.uniforms.uInv.value.copy(camera.projectionMatrixInverse);
      dim.uniforms.uProj.value.copy(camera.projectionMatrix);
      dim.uniforms.uPx.value.set(1 / this.w, 1 / this.h);
      this.run(dim, corners);
    }
    glows.forEach((g, i) => {
      const from = i ? glows[i - 1] : main;
      down.uniforms.map.value = from.texture;
      down.uniforms.first.value = i ? 0 : 1;
      down.uniforms.px.value.set(1 / from.width, 1 / from.height);
      this.run(down, g);
    });
    for (let i = rise.length - 1; i >= 0; i--) {
      const from = i === rise.length - 1 ? glows[i + 1] : rise[i + 1];
      up.uniforms.map.value = from.texture;
      up.uniforms.more.value = glows[i].texture;
      up.uniforms.px.value.set(0.5 / from.width, 0.5 / from.height);
      this.run(up, rise[i]);
    }
    Object.assign(last.uniforms.map, { value: main.texture });
    last.uniforms.tGlow.value = rise[0].texture;
    last.uniforms.tDim.value = corners?.texture || null;
    last.uniforms.tDepth.value = main.depthTexture;
    last.uniforms.uDimOn.value = corners ? 1 : 0;
    last.uniforms.uHalf.value.set(2 / this.w, 2 / this.h);
    last.uniforms.uNear.value = camera.near;
    last.uniforms.uFarOff.value = camera.far;
    this.run(last, to);
  }
}
