// Doodle style: draws the finished 3D picture again as a marker sketch. Ink goes where depth, outline or color jumps;
// colors are flattened, and shadows become hatching. It works on the picture, so models need no changes.
import * as THREE from 'three';

const frag = `
uniform sampler2D tC, tD; uniform vec2 res; uniform float near, far, px, seed, chalk; uniform vec3 ink; varying vec2 vUv;
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.), f.x), f.y); }
float vz(vec2 u){ float z = texture2D(tD, u).x * 2. - 1.; return 2. * near * far / (far + near - z * (far - near)); }
vec4 col(vec2 u){ vec4 c = texture2D(tC, u); vec3 k = c.a > .001 ? c.rgb / c.a : vec3(0.);
  #ifdef TONE_MAPPING
    k = toneMapping(k);
  #endif
  return vec4(linearToOutputTexel(vec4(k, 1.)).rgb, min(c.a, 1.)); }
void main(){
  vec2 p = vUv * res / px, one = px / res;
  vec2 w = vec2(ns(p * .035 + seed), ns(p * .035 + seed + 37.)) - .5 + .35 * (vec2(ns(p * .16 + seed), ns(p * .16 + seed + 11.)) - .5);
  vec2 u = vUv + w * 5. * one, o = one * 1.15;
  float z = vz(u), dz = 0.; vec4 c = col(u); float dc = 0.;
  for (int i = 0; i < 4; i++) {
    vec2 d = i == 0 ? vec2(1, 0) : i == 1 ? vec2(0, 1) : i == 2 ? vec2(.7, .7) : vec2(.7, -.7); d *= o;
    float a = vz(u + d), b = vz(u - d); dz = max(dz, abs(a + b - 2. * z) / min(z, min(a, b)));
    vec4 m = col(u + d), n = col(u - d); dc = max(dc, length(m.rgb - n.rgb) * min(m.a, n.a));
  }
  float line = max(smoothstep(.012, .04, dz), .8 * smoothstep(.3, .62, dc));
  line *= .78 + .22 * ns(p * .5);
  vec4 f = col(u + vec2(1.6, -1.2) * one); float l = dot(f.rgb, vec3(.3, .59, .11));
  float band = (floor(l * 5. + .5 * ns(p * .08)) + .6) / 5.; vec3 k = f.rgb * mix(1., band / max(l, .04), .75);
  k = clamp(mix(vec3(dot(k, vec3(.3, .59, .11))), k, 1.3), 0., 1.);
  float s = abs(fract((p.x + p.y) / 7. + w.x * .5) - .5) * 2., hatch = smoothstep(.62, .82, s) * smoothstep(.5, .34, l);
  float streak = ns(vec2((p.x - p.y) * .3, (p.x + p.y) * .025));
  vec3 r; float a = f.a;
  if (chalk > .5) { k = mix(k, vec3(1.), .12); r = k; a *= mix(.62, .97, streak) * (.86 + .14 * h2(floor(p))) ; r = mix(r, vec3(1.), hatch * .25); }
  else { k = mix(k, vec3(1.), .1 + .16 * streak); r = mix(k, k * .55, hatch); }
  float oa = line + a * (1. - line); gl_FragColor = vec4(ink * line + r * a * (1. - line), oa);
}`;

export class Doodle {
  constructor(renderer) {
    this.r = renderer; this.size = new THREE.Vector2();
    this.target = new THREE.WebGLRenderTarget(4, 4, { samples: 4, type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(4, 4) });
    this.mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, fragmentShader: frag, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      uniforms: { tC: { value: this.target.texture }, tD: { value: this.target.depthTexture }, res: { value: this.size }, near: { value: 0 }, far: { value: 0 }, px: { value: 1 }, seed: { value: 0 }, chalk: { value: 0 }, ink: { value: new THREE.Vector3() } } });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); this.quad.frustumCulled = false; this.scene = new THREE.Scene().add(this.quad); this.cam = new THREE.Camera();
  }
  render(scene, camera, { chalk, t }) {
    const r = this.r, u = this.mat.uniforms; r.getDrawingBufferSize(this.size); if (this.target.width !== this.size.x || this.target.height !== this.size.y) this.target.setSize(this.size.x, this.size.y);
    u.near.value = camera.near; u.far.value = camera.far; u.px.value = r.getPixelRatio(); u.seed.value = Math.floor(t * 3) % 4 * 7.3; // the lines are redrawn three times a second, like a flip book
    u.chalk.value = chalk ? 1 : 0; u.ink.value.set(...(chalk ? [.96, .95, .9] : [.13, .13, .17]));
    r.setRenderTarget(this.target); r.clear(); r.render(scene, camera); r.setRenderTarget(null); r.render(this.scene, this.cam);
  }
  dispose() { this.target.depthTexture.dispose(); this.target.dispose(); this.mat.dispose(); this.quad.geometry.dispose(); }
}
