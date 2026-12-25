import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const canvas = document.getElementById('scene');
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const lowPower =
  window.innerWidth < 768 ||
  (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);

const TEAL = new THREE.Color('#5CF2C4');
const PURPLE = new THREE.Color('#8B7BFF');
const BLUE = new THREE.Color('#5CB8FF');

/* ------------------------------------------------------------------ *
 *  Shared GLSL — compact value-noise fbm
 * ------------------------------------------------------------------ */
const NOISE = /* glsl */ `
float hash(vec3 p){
  p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float vnoise(vec3 x){
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i+vec3(0,0,0)), hash(i+vec3(1,0,0)), f.x),
        mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
    mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x),
        mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p){           // 5 octaves
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 5; i++){ s += a * vnoise(p); p *= 2.03; a *= 0.5; }
  return s;
}
float fbm4(vec3 p){          // backdrop
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++){ s += a * vnoise(p); p *= 2.03; a *= 0.5; }
  return s;
}
float fbm3(vec3 p){          // per-vertex displacement
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 3; i++){ s += a * vnoise(p); p *= 2.05; a *= 0.5; }
  return s;
}`;

/* ------------------------------------------------------------------ *
 *  Renderer / scene / camera
 * ------------------------------------------------------------------ */
const renderer = new THREE.WebGLRenderer({
  canvas, antialias: !lowPower, alpha: true, powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, lowPower ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 0, 6.2);

const world = new THREE.Group();
world.position.z = -1.6;
scene.add(world);

/* ------------------------------------------------------------------ *
 *  Aurora backdrop — flowing ribbons on the inside of a big sphere
 * ------------------------------------------------------------------ */
const aurora = new THREE.Mesh(
  new THREE.SphereGeometry(32, 32, 24),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uTeal: { value: TEAL },
      uPurple: { value: PURPLE },
      uBlue: { value: BLUE }
    },
    vertexShader: /* glsl */ `
      varying vec3 vPos;
      void main(){
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vPos;
      uniform float uTime;
      uniform vec3 uTeal, uPurple, uBlue;
      ${NOISE}
      void main(){
        vec3 d = normalize(vPos);
        float t = uTime * 0.035;

        // vertical curtains that drift sideways
        float band = fbm4(vec3(d.x * 2.2 + t, d.y * 1.1 - t * 0.6, d.z * 2.2));
        float band2 = fbm4(vec3(d.x * 4.5 - t * 1.4, d.y * 2.0, d.z * 4.5 + t));

        float curtain = smoothstep(0.42, 0.95, band) * 0.9
                      + smoothstep(0.55, 1.0, band2) * 0.5;

        // fade the glow toward the horizon and the poles
        float height = smoothstep(-0.65, 0.75, d.y);
        curtain *= mix(0.25, 1.0, height);

        vec3 col = mix(uTeal, uPurple, smoothstep(0.0, 1.0, band2));
        col = mix(col, uBlue, smoothstep(0.3, 1.0, band) * 0.45);

        vec3 base = vec3(0.027, 0.031, 0.047);
        vec3 outc = base + col * curtain * 0.38;

        // a few faint stars in the gaps
        float st = step(0.9975, hash(floor(d * 320.0)));
        outc += vec3(st) * 0.55 * (1.0 - curtain);

        gl_FragColor = vec4(outc, 1.0);
      }`
  })
);
scene.add(aurora);

/* ------------------------------------------------------------------ *
 *  Corona core — displaced plasma sphere
 * ------------------------------------------------------------------ */
const coreMat = new THREE.ShaderMaterial({
  transparent: true,
  uniforms: {
    uTime: { value: 0 },
    uAmp: { value: 0.22 },
    uTeal: { value: TEAL },
    uPurple: { value: PURPLE },
    uBlue: { value: BLUE }
  },
  vertexShader: /* glsl */ `
    varying vec3 vNormal;
    varying vec3 vView;
    varying float vDisp;
    uniform float uTime, uAmp;
    ${NOISE}
    void main(){
      vec3 p = position;
      float n = fbm3(p * 1.6 + vec3(0.0, uTime * 0.22, uTime * 0.12));
      float n2 = fbm3(p * 3.4 - vec3(uTime * 0.18, 0.0, 0.0));
      float disp = (n * 0.75 + n2 * 0.35) - 0.55;
      vDisp = disp;

      p += normal * disp * uAmp;

      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      vNormal = normalize(normalMatrix * normal);
      vView = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vNormal;
    varying vec3 vView;
    varying float vDisp;
    uniform vec3 uTeal, uPurple, uBlue;
    void main(){
      float fres = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vView)), 0.0, 1.0), 2.4);
      float heat = smoothstep(-0.35, 0.35, vDisp);

      vec3 col = mix(uPurple, uTeal, heat);
      col = mix(col, uBlue, fres * 0.55);
      col += uTeal * fres * 0.75;          // rim light
      col *= 0.34 + heat * 0.6;

      float alpha = 0.42 + fres * 0.42;
      gl_FragColor = vec4(col, alpha);
    }`
});

const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.0, lowPower ? 18 : 34), coreMat);
world.add(core);

// inner solid so the core never looks hollow
const innerCore = new THREE.Mesh(
  new THREE.IcosahedronGeometry(0.82, 16),
  new THREE.MeshBasicMaterial({ color: 0x0a1a1c })
);
world.add(innerCore);

/* ------------------------------------------------------------------ *
 *  Wireframe shell
 * ------------------------------------------------------------------ */
const shell = new THREE.Mesh(
  new THREE.IcosahedronGeometry(1.52, 2),
  new THREE.MeshBasicMaterial({
    color: TEAL, wireframe: true, transparent: true,
    opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false
  })
);
world.add(shell);

/* ------------------------------------------------------------------ *
 *  Orbit rings
 * ------------------------------------------------------------------ */
const rings = new THREE.Group();
[
  { r: 2.05, c: TEAL, rx: 1.25, rz: 0.2, o: 0.5 },
  { r: 2.5, c: PURPLE, rx: -0.75, rz: 0.75, o: 0.38 },
  { r: 2.95, c: BLUE, rx: 1.9, rz: -0.45, o: 0.26 }
].forEach(({ r, c, rx, rz, o }) => {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(r, 0.004, 6, 128),
    new THREE.MeshBasicMaterial({
      color: c, transparent: true, opacity: o,
      blending: THREE.AdditiveBlending, depthWrite: false
    })
  );
  ring.rotation.set(rx, 0, rz);
  rings.add(ring);
});
world.add(rings);

/* ------------------------------------------------------------------ *
 *  Orbiting shards
 * ------------------------------------------------------------------ */
const SHARDS = lowPower ? 26 : 54;
const shardGeo = new THREE.OctahedronGeometry(0.055, 0);
const shardMat = new THREE.MeshBasicMaterial({
  transparent: true, opacity: 0.6,
  blending: THREE.AdditiveBlending, depthWrite: false
});
const shards = new THREE.InstancedMesh(shardGeo, shardMat, SHARDS);
shards.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(SHARDS * 3), 3);

const shardData = [];
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();

for (let i = 0; i < SHARDS; i++) {
  shardData.push({
    radius: 1.9 + Math.random() * 1.5,
    speed: (0.1 + Math.random() * 0.26) * (Math.random() < 0.3 ? -1 : 1),
    phase: Math.random() * Math.PI * 2,
    tilt: (Math.random() - 0.5) * 1.5,
    yaw: Math.random() * Math.PI,
    bob: 0.1 + Math.random() * 0.4,
    scale: 0.5 + Math.random() * 1.1,
    spin: Math.random() * 2
  });
  const c = [TEAL, PURPLE, BLUE][Math.floor(Math.random() * 3)];
  shards.instanceColor.setXYZ(i, c.r, c.g, c.b);
}
world.add(shards);

/* ------------------------------------------------------------------ *
 *  Dust / star field
 * ------------------------------------------------------------------ */
const DUST = lowPower ? 900 : 2600;
const dustPos = new Float32Array(DUST * 3);
const dustCol = new Float32Array(DUST * 3);
for (let i = 0; i < DUST; i++) {
  const r = 5 + Math.random() * 16;
  const th = Math.random() * Math.PI * 2;
  const ph = Math.acos(2 * Math.random() - 1);
  dustPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
  dustPos[i * 3 + 1] = r * Math.cos(ph) * 0.65;
  dustPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
  const c = Math.random() < 0.5 ? TEAL : (Math.random() < 0.5 ? PURPLE : BLUE);
  const f = 0.3 + Math.random() * 0.7;
  dustCol[i * 3] = c.r * f; dustCol[i * 3 + 1] = c.g * f; dustCol[i * 3 + 2] = c.b * f;
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 3));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
  size: 0.021, vertexColors: true, transparent: true, opacity: 0.6,
  blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true
}));
scene.add(dust);

/* ------------------------------------------------------------------ *
 *  Post-processing
 * ------------------------------------------------------------------ */
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  lowPower ? 0.42 : 0.6, 0.55, 0.34
);
composer.addPass(bloom);
composer.addPass(new OutputPass());
composer.setPixelRatio(Math.min(window.devicePixelRatio, lowPower ? 1.5 : 2));
composer.setSize(window.innerWidth, window.innerHeight);

/* ------------------------------------------------------------------ *
 *  Interaction
 * ------------------------------------------------------------------ */
const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
if (!lowPower) {
  window.addEventListener('pointermove', e => {
    pointer.tx = (e.clientX / window.innerWidth - 0.5) * 2;
    pointer.ty = (e.clientY / window.innerHeight - 0.5) * 2;
  }, { passive: true });
}

let scrollN = 0;
const readScroll = () => {
  const h = window.innerHeight;
  scrollN = Math.min(window.scrollY / h, 1.6);
};
readScroll();
window.addEventListener('scroll', readScroll, { passive: true });

let visible = true;
new IntersectionObserver(
  ([e]) => { visible = e.isIntersecting; },
  { threshold: 0 }
).observe(canvas);
document.addEventListener('visibilitychange', () => { visible = !document.hidden; });

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  readScroll();
}
window.addEventListener('resize', resize);

/* ------------------------------------------------------------------ *
 *  Loop
 * ------------------------------------------------------------------ */
const clock = new THREE.Clock();

function frame() {
  requestAnimationFrame(frame);
  if (!visible) return;

  const t = clock.getElapsedTime();
  const dt = Math.min(clock.getDelta(), 0.05);

  // ease pointer
  pointer.x += (pointer.tx - pointer.x) * Math.min(dt * 3.2, 1);
  pointer.y += (pointer.ty - pointer.y) * Math.min(dt * 3.2, 1);

  coreMat.uniforms.uTime.value = t;
  aurora.material.uniforms.uTime.value = t;

  // scroll: push the camera back and let the core drift up out of frame
  const s = scrollN;
  camera.position.z = 6.2 + s * 4.2;
  camera.position.x += ((pointer.x * 0.55) - camera.position.x) * Math.min(dt * 2.4, 1);
  camera.position.y += ((-pointer.y * 0.4 + s * 1.5) - camera.position.y) * Math.min(dt * 2.4, 1);
  camera.lookAt(0, s * 0.5, 0);

  const breathe = 1 + Math.sin(t * 0.9) * 0.025;
  core.scale.setScalar(breathe);
  innerCore.scale.setScalar(breathe * 0.99);
  core.rotation.y = t * 0.1;
  core.rotation.x = Math.sin(t * 0.17) * 0.18;
  innerCore.rotation.copy(core.rotation);

  shell.rotation.y = -t * 0.07;
  shell.rotation.z = t * 0.04;

  rings.rotation.y = t * 0.05;
  rings.children.forEach((r, i) => { r.rotation.z += dt * (0.05 + i * 0.03); });

  // shards orbit
  for (let i = 0; i < SHARDS; i++) {
    const d = shardData[i];
    const a = d.phase + t * d.speed;
    _v.set(
      Math.cos(a) * d.radius,
      Math.sin(a * 0.8 + d.yaw) * d.bob + Math.sin(d.tilt) * d.radius * 0.35,
      Math.sin(a) * d.radius
    );
    _e.set(t * d.spin * 0.5, a * 1.4, t * d.spin * 0.3);
    _q.setFromEuler(_e);
    _s.setScalar(d.scale);
    _m.compose(_v, _q, _s);
    shards.setMatrixAt(i, _m);
  }
  shards.instanceMatrix.needsUpdate = true;

  dust.rotation.y = t * 0.012;
  world.rotation.y = pointer.x * 0.12;
  world.rotation.x = pointer.y * 0.08;

  // bloom eases off as you scroll away so text stays readable
  bloom.strength = (lowPower ? 0.42 : 0.6) * (1 - Math.min(s, 1) * 0.5);

  composer.render();
}

if (reduced) {
  coreMat.uniforms.uTime.value = 2.0;
  aurora.material.uniforms.uTime.value = 2.0;
  for (let i = 0; i < SHARDS; i++) {
    const d = shardData[i];
    _v.set(Math.cos(d.phase) * d.radius, Math.sin(d.yaw) * d.bob, Math.sin(d.phase) * d.radius);
    _q.setFromEuler(_e.set(0, d.phase, 0));
    _m.compose(_v, _q, _s.setScalar(d.scale));
    shards.setMatrixAt(i, _m);
  }
  shards.instanceMatrix.needsUpdate = true;
  composer.render();
} else {
  frame();
}

// tell the page the scene is up
document.documentElement.classList.add('scene-ready');
window.dispatchEvent(new CustomEvent('corona:ready'));
