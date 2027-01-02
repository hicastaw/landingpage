import './style.css';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import interJson from './fonts/inter-800.typeface.json';

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isMobile = window.innerWidth < 768;

/* ------------------------------------------------------------------ */
/* Renderer / scene / camera                                           */
/* ------------------------------------------------------------------ */
const canvas = document.getElementById('webgl');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
} catch (err) {
  // no WebGL: CSS shows the HTML headlines and static backgrounds instead
  document.documentElement.classList.add('no-webgl');
  throw err;
}
const MAX_DPR = Math.min(window.devicePixelRatio, isMobile ? 1.5 : 1.75);
const MIN_DPR = 0.75;
// lite = fewer objects/particles on phones
const lite = isMobile;
let dpr = MAX_DPR;
renderer.setPixelRatio(dpr);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const bgColor = new THREE.Color('#f3dbe8');
scene.background = bgColor;
scene.fog = new THREE.Fog(bgColor, 10, 60);

const camera = new THREE.PerspectiveCamera(isMobile ? 60 : 45, window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.set(0, 0, 7);

scene.add(new THREE.HemisphereLight('#ffffff', '#c9b8ff', 1.2));
const sun = new THREE.DirectionalLight('#ffffff', 2.0);
sun.position.set(4, 6, 5);
scene.add(sun);

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */
function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.6)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const DOT = dotTexture();
const rand = (a, b) => a + Math.random() * (b - a);

/* ------------------------------------------------------------------ */
/* 1. HERO — glass orb, orbiting color blobs, sparkles                 */
/* ------------------------------------------------------------------ */
const hero = new THREE.Group();
// keep the orb clear of the headline: right side on desktop, lower & smaller on mobile
if (isMobile) { hero.position.set(0, -1.6, -1); hero.scale.setScalar(0.75); } else { hero.position.set(2.6, 0, 0); }
scene.add(hero);

const orb = new THREE.Mesh(
  new THREE.SphereGeometry(1.35, 96, 96),
  new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    transmission: 1,
    thickness: 2.2,
    roughness: 0.12,
    metalness: 0.0,
    ior: 1.35,
    iridescence: 0.6,
    iridescenceIOR: 1.3,
    clearcoat: 1,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.2,
  })
);
hero.add(orb);

// colorful blobs living behind/around the orb so the glass has something to refract
const blobColors = ['#5328ff', '#ff7ac4', '#00e2ff', '#b05cff', '#ffb36b'];
const blobs = blobColors.map((col, i) => {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(rand(0.25, 0.5), 48, 48),
    new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35, roughness: 0.35 })
  );
  m.userData = { r: rand(1.4, 2.4), speed: rand(0.15, 0.35) * (i % 2 ? 1 : -1), phase: (i / blobColors.length) * Math.PI * 2, tilt: rand(-0.6, 0.6) };
  hero.add(m);
  return m;
});

// soft pastel backdrop disc for depth
const backdrop = new THREE.Mesh(
  new THREE.CircleGeometry(4.5, 64),
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `
      varying vec2 vUv; uniform float uTime;
      void main(){
        vec2 p = vUv - 0.5;
        float d = length(p);
        vec3 a = vec3(1.0,0.72,0.88), b = vec3(0.64,0.58,1.0), c = vec3(0.6,0.93,1.0);
        float t = 0.5 + 0.5*sin(uTime*0.4 + p.x*4.0);
        vec3 col = mix(mix(a,b,t), c, smoothstep(0.0,0.5,p.y+0.25));
        gl_FragColor = vec4(col, smoothstep(0.5, 0.1, d) * 0.75);
      }`,
  })
);
backdrop.position.z = -2.5;
hero.add(backdrop);

function makeSparkles(count, spread, colors) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    pos.set([rand(-spread.x, spread.x), rand(-spread.y, spread.y), rand(-spread.z, spread.z)], i * 3);
    c.set(colors[i % colors.length]);
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Points(
    geo,
    new THREE.PointsMaterial({ size: 0.08, map: DOT, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  );
}
const heroSparkles = makeSparkles(lite ? 200 : 500, { x: 7, y: 5, z: 4 }, ['#ffffff', '#ff9bd2', '#8d7bff', '#7fe9ff']);
hero.add(heroSparkles);

/* ------------------------------------------------------------------ */
/* 2. TUNNEL — floating glass cards the camera flies through           */
/* ------------------------------------------------------------------ */
const tunnel = new THREE.Group();
scene.add(tunnel);

function cardTexture(i) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 680;
  const g = c.getContext('2d');
  const palettes = [
    ['#5328ff', '#ff7ac4'],
    ['#00e2ff', '#5328ff'],
    ['#ff9a6b', '#ff4fa3'],
    ['#7b5cff', '#00f0ff'],
    ['#20174e', '#b05cff'],
  ];
  const [a, b] = palettes[i % palettes.length];
  const grd = g.createLinearGradient(0, 0, 512, 680);
  grd.addColorStop(0, a);
  grd.addColorStop(1, b);
  g.fillStyle = grd;
  g.fillRect(0, 0, 512, 680);
  // abstract shapes
  g.globalAlpha = 0.35;
  g.fillStyle = '#ffffff';
  for (let k = 0; k < 3; k++) {
    g.beginPath();
    g.arc(rand(60, 450), rand(80, 520), rand(40, 140), 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  g.fillStyle = 'rgba(255,255,255,0.95)';
  g.font = '700 54px Inter, system-ui, sans-serif';
  const titles = ['Web', 'Mobile', 'AI', 'Automation', '3D'];
  g.fillText(titles[i % titles.length], 40, 600);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const CARD_COUNT = 11; // tunnel length, in card steps
const CARDS_SHOWN = 4; // after these the HTML project panels take the cards' place
const TUNNEL_START = -10;
const TUNNEL_STEP = 6;
const cardGeo = new RoundedBoxGeometry(2.4, 3.2, 0.08, 4, 0.18);
const frameGeo = new RoundedBoxGeometry(2.7, 3.5, 0.04, 4, 0.24);
const frameMat = new THREE.MeshPhysicalMaterial({
  color: '#ffffff', transmission: 1, thickness: 0.4, roughness: 0.2, ior: 1.3, transparent: true, opacity: 0.85,
});
const cards = [];
for (let i = 0; i < CARDS_SHOWN; i++) {
  const g = new THREE.Group();
  const side = i % 2 === 0 ? -1 : 1;
  g.position.set(side * rand(1.9, 2.6), rand(-0.8, 0.8), TUNNEL_START - i * TUNNEL_STEP);
  g.rotation.y = -side * 0.35;
  const card = new THREE.Mesh(cardGeo, new THREE.MeshStandardMaterial({ map: cardTexture(i), roughness: 0.4 }));
  const frame = new THREE.Mesh(frameGeo, frameMat);
  frame.position.z = -0.08;
  g.add(frame, card);
  g.userData = { baseY: g.position.y, phase: Math.random() * Math.PI * 2 };
  tunnel.add(g);
  cards.push(g);
}
const tunnelSparkles = makeSparkles(lite ? 250 : 700, { x: 6, y: 4, z: 35 }, ['#ffffff', '#c2b5ff', '#9ff2ff']);
tunnelSparkles.position.z = TUNNEL_START - 30;
tunnel.add(tunnelSparkles);

/* ------------------------------------------------------------------ */
/* 3. DEEP — dark ocean, glowing jellyfish, light rays, bubbles        */
/* ------------------------------------------------------------------ */
const deep = new THREE.Group();
deep.position.set(0, -30, -100);
scene.add(deep);

const deepLight = new THREE.PointLight('#7f6bff', 25, 30, 1.6);
deepLight.position.set(2, 7, -6); // kept away from the 3D headline at (0, 1.7, 4.2)
deep.add(deepLight);
const cyanLight = new THREE.PointLight('#00e2ff', 25, 25, 1.6);
cyanLight.position.set(-5, -2, 2);
deep.add(cyanLight);

function makeJelly(color, size) {
  const j = new THREE.Group();
  const bell = new THREE.Mesh(
    new THREE.SphereGeometry(size, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshPhysicalMaterial({
      color, emissive: color, emissiveIntensity: 0.45, roughness: 0.25, transmission: 0.5, thickness: 0.6,
      transparent: true, opacity: 0.85, side: THREE.DoubleSide, iridescence: 0.5,
    })
  );
  const heart = new THREE.Mesh(
    new THREE.SphereGeometry(size * 0.45, 24, 16),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5 })
  );
  heart.position.y = size * 0.3;
  j.add(bell, heart);

  // tentacles as animated lines
  const tentacles = [];
  const SEG = 24;
  const TENTACLES = lite ? 6 : 10;
  for (let t = 0; t < TENTACLES; t++) {
    const a = (t / TENTACLES) * Math.PI * 2;
    const r = size * rand(0.35, 0.85);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SEG * 3), 3));
    const line = new THREE.Line(
      geo,
      new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    line.userData = { x: Math.cos(a) * r, z: Math.sin(a) * r, len: size * rand(2.5, 4.5), phase: Math.random() * 6, SEG };
    j.add(line);
    tentacles.push(line);
  }
  j.userData = { bell, tentacles, size, phase: Math.random() * 6, speed: rand(0.6, 1.0) };
  return j;
}

const jellies = [];
const jellyDefs = [
  ['#9c8bff', 1.3, [0.5, 2, -2]],
  ['#6fd8ff', 0.8, [-4, -1, 0]],
  ['#ff8fd1', 0.7, [4.5, 0.5, -1]],
  ['#8a7bff', 0.5, [-2.5, 3, -5]],
  ['#7ff3ff', 0.55, [3, -3, -4]],
  ['#c79bff', 0.9, [-6, 2.5, -8]],
  ['#9c8bff', 0.6, [6.5, 3.5, -9]],
];
for (const [c, s, p] of jellyDefs) {
  const j = makeJelly(c, s);
  j.position.set(...p);
  j.userData.baseY = p[1];
  deep.add(j);
  jellies.push(j);
}

// god rays
const rayMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
  uniforms: { uTime: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `
    varying vec2 vUv; uniform float uTime;
    void main(){
      float edge = smoothstep(0.0,0.4,vUv.x)*smoothstep(1.0,0.6,vUv.x);
      float fade = smoothstep(0.0,1.0,vUv.y);
      float flicker = 0.7 + 0.3*sin(uTime*0.8 + vUv.x*6.0);
      gl_FragColor = vec4(vec3(0.45,0.7,1.0), edge*fade*0.12*flicker);
    }`,
});
for (let i = 0; i < 6; i++) {
  const ray = new THREE.Mesh(new THREE.PlaneGeometry(rand(1.5, 3), 26), rayMat);
  ray.position.set(rand(-8, 8), 6, rand(-10, -2));
  ray.rotation.z = rand(-0.35, 0.35);
  ray.rotation.y = rand(-0.5, 0.5);
  deep.add(ray);
}

// rising bubbles
const BUBBLES = lite ? 200 : 500;
const bubbleGeo = new THREE.BufferGeometry();
const bubblePos = new Float32Array(BUBBLES * 3);
const bubbleSpeed = new Float32Array(BUBBLES);
for (let i = 0; i < BUBBLES; i++) {
  bubblePos.set([rand(-12, 12), rand(-10, 12), rand(-14, 4)], i * 3);
  bubbleSpeed[i] = rand(0.3, 1.2);
}
bubbleGeo.setAttribute('position', new THREE.BufferAttribute(bubblePos, 3));
const bubbles = new THREE.Points(
  bubbleGeo,
  new THREE.PointsMaterial({ size: 0.09, map: DOT, color: '#9fe8ff', transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })
);
deep.add(bubbles);

/* ------------------------------------------------------------------ */
/* 3D TYPE — extruded Inter ExtraBold, one mesh per letter             */
/* ------------------------------------------------------------------ */
const font = new FontLoader().parse(interJson);
const FONT_RES = font.data.resolution;
const glyphCache = new Map();

function glyphGeometry(ch, depth) {
  const key = ch + depth;
  if (!glyphCache.has(key)) {
    const g = new TextGeometry(ch, {
      font, size: 1, depth, curveSegments: 8,
      bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.018, bevelSegments: 3,
    });
    g.computeBoundingBox();
    const cx = (g.boundingBox.min.x + g.boundingBox.max.x) / 2;
    g.translate(-cx, 0, -depth / 2); // pivot each letter around its own centre
    g.userData.cx = cx;
    glyphCache.set(key, g);
  }
  return glyphCache.get(key);
}

/**
 * Builds one line of letters. `materialFor(i, n)` returns the material for letter i.
 * Returns a Group whose letters animate in with a stagger.
 */
function makeLine(text, { depth = 0.22, tracking = -0.04, materialFor, delay = 0 }) {
  const line = new THREE.Group();
  let x = 0;
  const letters = [];
  const n = text.length;
  [...text].forEach((ch, i) => {
    const glyph = font.data.glyphs[ch];
    const adv = (glyph ? glyph.ha : 300) / FONT_RES;
    if (ch !== ' ') {
      const geo = glyphGeometry(ch, depth);
      const m = new THREE.Mesh(geo, materialFor(i, n));
      m.position.x = x + geo.userData.cx;
      m.userData = { baseX: m.position.x, delay: delay + i * 0.045, phase: i * 0.45 };
      line.add(m);
      letters.push(m);
    }
    x += adv + tracking;
  });
  line.userData = { letters, width: x - tracking, born: null };
  return line;
}

function gradientMaterials(from, to, { baseScale = 1, ...params } = {}) {
  const a = new THREE.Color(from);
  const b = new THREE.Color(to);
  const cache = [];
  return (i, n) => {
    if (!cache[i]) {
      const c = a.clone().lerp(b, n > 1 ? i / (n - 1) : 0);
      // baseScale < 1 darkens the lit colour so the emissive glow carries the hue
      cache[i] = new THREE.MeshPhysicalMaterial({ color: c.clone().multiplyScalar(baseScale), emissive: c, ...params });
    }
    return cache[i];
  };
}

// HERO headline
const inkMat = new THREE.MeshStandardMaterial({ color: '#1a1240', roughness: 0.6, metalness: 0.0, envMapIntensity: 0.15 });
const heroText = new THREE.Group();
scene.add(heroText);
const heroLines = [
  makeLine('Your idea,', { materialFor: () => inkMat, delay: 0.15 }),
  makeLine('shipped.', {
    materialFor: gradientMaterials('#4a1fff', '#e8329a', { emissiveIntensity: 0.12, roughness: 0.45, envMapIntensity: 0.3, iridescence: 0.3 }),
    delay: 0.55,
  }),
];
heroLines[1].position.y = -1.12;
heroText.add(...heroLines);

// DEEP headline — glowing letters the bloom pass picks up
const deepText = new THREE.Group();
deep.add(deepText);
const deepLines = [
  makeLine('Below the surface,', {
    materialFor: gradientMaterials('#38c8ff', '#7b6bff', { baseScale: 0.15, emissiveIntensity: 0.75, roughness: 0.5, envMapIntensity: 0.25 }),
  }),
  makeLine('everything glows.', {
    materialFor: gradientMaterials('#8a6bff', '#ff5fb7', { baseScale: 0.15, emissiveIntensity: 0.75, roughness: 0.5, envMapIntensity: 0.25 }),
  }),
];
deepLines[1].position.y = -1.22;
deepLines.forEach((l) => (l.userData.waitForVisible = true));
deepText.add(...deepLines);

const visibleWidth = (dist) => 2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
const visibleHeight = (dist) => 2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));

// Fit both headlines to the viewport; called on load and resize.
function layoutText() {
  const narrow = window.innerWidth < 768;
  // hero: camera starts at z=7 looking at the origin
  {
    const dist = 7;
    const vw = visibleWidth(dist);
    const vh = visibleHeight(dist);
    const w = Math.max(...heroLines.map((l) => l.userData.width));
    const s = Math.min((vw * (narrow ? 0.86 : 0.55)) / w, vh * 0.125);
    heroText.scale.setScalar(s);
    const left = -vw / 2 + vw * 0.06;
    // block (two lines) centred at ~40% from the top of the screen (higher on mobile)
    const centreY = vh * (narrow ? 0.2 : 0.1);
    heroText.position.set(left, centreY + s * 0.2, 0);
  }
  // deep: centred in front of the camera's p≈0.67 viewpoint
  {
    deep.updateMatrixWorld(true);
    const camLocal = new THREE.Vector3(0, 3, 12);
    deepText.position.set(0, 1.7, 4.2);
    const dist = camLocal.distanceTo(deepText.position);
    const w = Math.max(...deepLines.map((l) => l.userData.width));
    const s = Math.min((visibleWidth(dist) * (narrow ? 0.9 : 0.62)) / w, 0.95);
    deepText.scale.setScalar(s);
    deepLines.forEach((l) => (l.position.x = -l.userData.width / 2));
    deepText.lookAt(deep.localToWorld(camLocal.clone()));
  }
}
layoutText();

const easeOutBack = (x) => 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2);

// exit (0→1) makes the letters drift up and shrink away once the camera moves past
function updateText(lines, t, motion, exit = 0) {
  for (const line of lines) {
    const ud = line.userData;
    // deep headline starts its entrance the first time it becomes visible
    if (ud.born === null) {
      if (ud.waitForVisible && !(deep.visible && progress > 0.6)) {
        line.visible = false;
        continue;
      }
      ud.born = t;
      line.visible = true;
    }
    const local = t - ud.born;
    for (const m of ud.letters) {
      const k = motion ? THREE.MathUtils.clamp((local - m.userData.delay) / 0.9, 0, 1) : 1;
      const e = easeOutBack(k);
      const wave = Math.sin(t * 1.4 + m.userData.phase) * 0.04 * motion;
      m.position.y = (1 - e) * -1.2 + wave + exit * (1.5 + m.userData.phase * 0.08);
      m.rotation.x = (1 - e) * 1.4;
      m.rotation.y = Math.sin(t * 0.9 + m.userData.phase) * 0.06 * motion;
      m.scale.setScalar(Math.max(0.001, Math.min(1, k * 1.4) * (1 - exit)));
    }
  }
}

/* ------------------------------------------------------------------ */
/* FISH — schools of iridescent fish circling the jellyfish            */
/* ------------------------------------------------------------------ */
function fishBodyGeometry() {
  // ellipsoid tapered toward the tail; nose points +Z
  const g = new THREE.SphereGeometry(1, 28, 18);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i);
    const taper = z < 0 ? 1 + z * 0.62 : 1 - z * 0.12;
    p.setXYZ(i, p.getX(i) * 0.3 * taper, p.getY(i) * 0.48 * taper, z);
  }
  g.computeVertexNormals();
  return g;
}
function tailGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(-0.35, 0.25, -0.75, 0.55);
  s.quadraticCurveTo(-0.55, 0.0, -0.75, -0.55);
  s.quadraticCurveTo(-0.35, -0.25, 0, 0);
  const g = new THREE.ShapeGeometry(s, 12);
  g.rotateY(-Math.PI / 2); // shape -x → -z (behind the pivot)
  return g;
}
function finGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0.35, 0);
  s.quadraticCurveTo(0.05, 0.5, -0.45, 0.42);
  s.quadraticCurveTo(-0.25, 0.15, -0.5, 0);
  s.lineTo(0.35, 0);
  const g = new THREE.ShapeGeometry(s, 10);
  g.rotateY(-Math.PI / 2);
  return g;
}
const FISH_BODY = fishBodyGeometry();
const FISH_TAIL = tailGeometry();
const FISH_FIN = finGeometry();
const FISH_EYE = new THREE.SphereGeometry(0.07, 10, 8);
const eyeMat = new THREE.MeshStandardMaterial({ color: '#0a0a1a', roughness: 0.1, metalness: 1 });

function makeFishMaterials(color, glow) {
  return {
    body: new THREE.MeshPhysicalMaterial({
      color, metalness: 0.7, roughness: 0.22, iridescence: 1, iridescenceIOR: 1.6,
      emissive: glow, emissiveIntensity: 0.15, clearcoat: 1,
    }),
    fin: new THREE.MeshPhysicalMaterial({
      color: glow, emissive: glow, emissiveIntensity: 0.3, transparent: true, opacity: 0.55,
      roughness: 0.3, side: THREE.DoubleSide, depthWrite: false, iridescence: 0.7,
    }),
  };
}

function makeFish(mats) {
  const fish = new THREE.Group();
  const body = new THREE.Mesh(FISH_BODY, mats.body);
  const tail = new THREE.Group();
  tail.position.z = -0.92;
  tail.add(new THREE.Mesh(FISH_TAIL, mats.fin));
  const dorsal = new THREE.Mesh(FISH_FIN, mats.fin);
  dorsal.position.set(0, 0.38, -0.05);
  const finL = new THREE.Mesh(FISH_FIN, mats.fin);
  finL.scale.setScalar(0.55);
  finL.position.set(0.22, -0.18, 0.15);
  finL.rotation.z = -2.2;
  const finR = finL.clone();
  finR.position.x = -0.22;
  finR.rotation.z = 2.2;
  const eyeL = new THREE.Mesh(FISH_EYE, eyeMat);
  eyeL.position.set(0.2, 0.1, 0.62);
  const eyeR = eyeL.clone();
  eyeR.position.x = -0.2;
  fish.add(body, tail, dorsal, finL, finR, eyeL, eyeR);
  fish.userData = { tail, finL, finR };
  return fish;
}

// each school orbits the jellyfish on its own tilted ellipse
const schoolDefs = [
  { count: lite ? 7 : 14, size: 0.22, radius: 6.5, height: 0.5, speed: 0.22, tilt: 0.25, color: '#cfefff', glow: '#3fb8ff' },
  { count: lite ? 5 : 10, size: 0.28, radius: 4.2, height: 3.2, speed: -0.3, tilt: -0.2, color: '#ffe0f4', glow: '#ff5fb7' },
  { count: lite ? 4 : 8, size: 0.18, radius: 8.5, height: -2.2, speed: 0.17, tilt: 0.1, color: '#e6ddff', glow: '#8a6bff' },
];
const loners = [
  { size: 0.6, radius: 10, height: 1.5, speed: -0.09, tilt: 0.3, color: '#bfe9ff', glow: '#00c8ff' },
  { size: 0.5, radius: 7.5, height: -3.5, speed: 0.11, tilt: -0.25, color: '#ffd8ee', glow: '#c86bff' },
];
const fishes = [];
const fishTmp = new THREE.Vector3();
schoolDefs.forEach((sd) => {
  const mats = makeFishMaterials(sd.color, sd.glow);
  for (let i = 0; i < sd.count; i++) {
    const f = makeFish(mats);
    f.scale.setScalar(sd.size * rand(0.85, 1.15));
    f.userData.path = {
      ...sd,
      phase: rand(-0.35, 0.35), // stay bunched together along the orbit
      offset: new THREE.Vector3(rand(-0.9, 0.9), rand(-0.6, 0.6), rand(-0.9, 0.9)),
      wiggle: rand(8, 12),
      seed: Math.random() * 10,
    };
    deep.add(f);
    fishes.push(f);
  }
});
loners.forEach((ld) => {
  const f = makeFish(makeFishMaterials(ld.color, ld.glow));
  f.scale.setScalar(ld.size);
  f.userData.path = { ...ld, phase: Math.random() * 6, offset: new THREE.Vector3(), wiggle: 5, seed: Math.random() * 10 };
  deep.add(f);
  fishes.push(f);
});

function fishPosition(path, time, out) {
  const a = path.phase + time * path.speed;
  const sway = Math.sin(time * 0.7 + path.seed) * 0.35;
  out.set(
    Math.cos(a) * path.radius + path.offset.x + sway,
    path.height + Math.sin(a) * path.radius * path.tilt + Math.sin(time * 1.1 + path.seed) * 0.25 + path.offset.y,
    Math.sin(a) * path.radius * 0.7 + path.offset.z - 2
  );
  return out;
}

function updateFish(t, dt, motion) {
  if (!deep.visible) return;
  const time = t * motion;
  for (const f of fishes) {
    const { path, tail, finL, finR } = f.userData;
    fishPosition(path, time, f.position);
    // face the direction of travel
    fishPosition(path, time + 0.08 * Math.sign(path.speed || 1), fishTmp);
    if (motion) f.lookAt(deep.localToWorld(fishTmp));
    const w = Math.sin(t * path.wiggle + path.seed) * motion;
    tail.rotation.y = w * 0.55;
    finL.rotation.y = w * 0.3;
    finR.rotation.y = -w * 0.3;
  }
}


/* ------------------------------------------------------------------ */
/* Scroll timeline — scroll % drives camera keyframes                  */
/* ------------------------------------------------------------------ */
const tunnelEnd = TUNNEL_START - (CARD_COUNT - 1) * TUNNEL_STEP; // -70
const keys = [
  // p,    position,                lookAt
  // HTML panels sit at the p values in PANEL_STOPS
  [0.0, [0, 0, 7], [0, 0, 0]],
  [0.1, [0, 0.4, 2.5], [0, 0, -10]],
  [0.17, [0, 0, -6], [0, 0, -20]],
  [0.5, [0, 0, tunnelEnd - 2], [0, 0, tunnelEnd - 20]],
  [0.58, [0, -12, tunnelEnd - 16], [0, -30, -100]],
  [0.67, [0, -27, -88], [0, -30, -100]],
  [0.84, [0, -29, -90], [0, -30, -102]],
  [1.0, [0, -31, -92], [0, -29, -104]],
];
const posCurve = new THREE.CatmullRomCurve3(keys.map((k) => new THREE.Vector3(...k[1])), false, 'centripetal');
const lookCurve = new THREE.CatmullRomCurve3(keys.map((k) => new THREE.Vector3(...k[2])), false, 'centripetal');

// map scroll progress to curve parameter so each keyframe lands at its p
function remap(p) {
  const n = keys.length - 1;
  for (let i = 0; i < n; i++) {
    const [p0] = keys[i];
    const [p1] = keys[i + 1];
    if (p <= p1) return (i + (p - p0) / (p1 - p0)) / n;
  }
  return 1;
}

const bgStops = [
  [0.0, '#f3dbe8'],
  [0.22, '#ead6f5'],
  [0.33, '#e2cbf7'],
  [0.45, '#d8c4fa'],
  [0.53, '#7a6fc4'],
  [0.6, '#20174e'],
  [0.75, '#0b0636'],
  [1.0, '#05002a'],
].map(([p, c]) => [p, new THREE.Color(c)]);
function bgAt(p, out) {
  for (let i = 0; i < bgStops.length - 1; i++) {
    const [p0, c0] = bgStops[i];
    const [p1, c1] = bgStops[i + 1];
    if (p <= p1) return out.copy(c0).lerp(c1, (p - p0) / (p1 - p0));
  }
  return out.copy(bgStops[bgStops.length - 1][1]);
}

// timeline position of each HTML .panel, in order (add an entry when adding a panel)
const PANEL_STOPS = [0, 0.17, 0.25, 0.33, 0.41, 0.49, 0.67, 0.84, 1];
const panels = [...document.querySelectorAll('.panel')];
// The camera reaches a panel's stop when the panel fills the screen, and holds
// there while a panel taller than the viewport scrolls through.
function scrollToTimeline(y) {
  const vh = window.innerHeight;
  for (let i = 0; i < panels.length - 1; i++) {
    const leave = panels[i].offsetTop + Math.max(0, panels[i].offsetHeight - vh);
    const arrive = panels[i + 1].offsetTop;
    if (y <= leave) return PANEL_STOPS[i];
    if (y < arrive) return THREE.MathUtils.lerp(PANEL_STOPS[i], PANEL_STOPS[i + 1], (y - leave) / (arrive - leave));
  }
  return 1;
}

let target = 0;
let progress = 0;
const progressBar = document.getElementById('progress-bar');
function readScroll() {
  target = scrollToTimeline(window.scrollY);
}
window.addEventListener('scroll', readScroll, { passive: true });
readScroll();
progress = target;

const pointer = new THREE.Vector2();
const pointerSmooth = new THREE.Vector2();
window.addEventListener('pointermove', (e) => {
  pointer.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
});

/* ------------------------------------------------------------------ */
/* Post-processing: bloom + film grain + vignette                      */
/* ------------------------------------------------------------------ */
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.3, 0.45, 0.85);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const grainPass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uAmount: { value: 0.06 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uAmount; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uTime) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      c.rgb += (hash(vUv*1000.0) - 0.5) * uAmount;
      float v = smoothstep(0.95, 0.35, length(vUv - 0.5));
      c.rgb *= mix(0.82, 1.0, v);
      gl_FragColor = c;
    }`,
});
composer.addPass(grainPass);


/* ------------------------------------------------------------------ */
/* Adaptive resolution — drop pixel ratio when FPS is low, raise it    */
/* back when there is headroom. Add ?fps to the URL to see a meter.    */
/* ------------------------------------------------------------------ */
const fpsMeter = new URLSearchParams(location.search).has('fps')
  ? Object.assign(document.body.appendChild(document.createElement('div')), {
      id: 'fps-meter',
      style: 'position:fixed;left:12px;bottom:12px;z-index:99;font:12px/1.4 monospace;padding:6px 10px;border-radius:8px;background:rgba(0,0,0,.6);color:#0f0',
    })
  : null;
let frames = 0;
let acc = 0;
let goodSeconds = 0;
function adaptResolution(dt) {
  frames++;
  acc += dt;
  if (acc < 1) return;
  const fps = frames / acc;
  frames = 0;
  acc = 0;
  let next = dpr;
  if (fps < 45 && dpr > MIN_DPR) {
    next = Math.max(MIN_DPR, dpr - 0.25);
    goodSeconds = 0;
  } else if (fps > 57) {
    if (++goodSeconds >= 3 && dpr < MAX_DPR) {
      next = Math.min(MAX_DPR, dpr + 0.25);
      goodSeconds = 0;
    }
  } else goodSeconds = 0;
  if (next !== dpr) {
    dpr = next;
    renderer.setPixelRatio(dpr);
    composer.setPixelRatio(dpr);
  }
  if (fpsMeter) fpsMeter.textContent = `${fps.toFixed(0)} fps · dpr ${dpr.toFixed(2)}`;
}
/* ------------------------------------------------------------------ */
/* Loop                                                                */
/* ------------------------------------------------------------------ */
const timer = new THREE.Timer();
const tmpPos = new THREE.Vector3();
const tmpLook = new THREE.Vector3();
const tmpColor = new THREE.Color();
let darkMode = false;

function tick(timestamp) {
  timer.update(timestamp);
  const dt = Math.min(timer.getDelta(), 0.05);
  const t = timer.getElapsed();
  const motion = reducedMotion ? 0 : 1;

  // smooth scroll easing
  progress += (target - progress) * (reducedMotion ? 1 : 1 - Math.pow(0.001, dt));
  const u = remap(progress);
  posCurve.getPoint(Math.min(u, 1), tmpPos);
  lookCurve.getPoint(Math.min(u, 1), tmpLook);

  pointerSmooth.lerp(pointer, 1 - Math.pow(0.02, dt));
  camera.position.copy(tmpPos);
  camera.position.x += pointerSmooth.x * 0.35 * motion;
  camera.position.y += -pointerSmooth.y * 0.25 * motion;
  camera.lookAt(tmpLook);

  // background / fog
  bgAt(progress, tmpColor);
  scene.background.copy(tmpColor);
  scene.fog.color.copy(tmpColor);
  const deepness = THREE.MathUtils.smoothstep(progress, 0.5, 0.62);
  scene.fog.near = THREE.MathUtils.lerp(10, 4, deepness);
  scene.fog.far = THREE.MathUtils.lerp(60, 40, deepness);
  bloom.strength = THREE.MathUtils.lerp(0.3, 0.55, deepness);
  bloom.threshold = THREE.MathUtils.lerp(0.85, 0.6, deepness);

  const dark = progress > 0.56;
  if (dark !== darkMode) {
    darkMode = dark;
    document.body.classList.toggle('dark', dark);
  }
  progressBar.style.height = `${progress * 100}%`;
  // project screens tilt with the pointer, like the 3D objects around them
  if (motion && progress > 0.25 && progress < 0.6) {
    document.documentElement.style.setProperty('--tilt-x', pointerSmooth.x.toFixed(3));
    document.documentElement.style.setProperty('--tilt-y', pointerSmooth.y.toFixed(3));
  }

  // hero
  orb.rotation.y = t * 0.15 * motion;
  orb.position.y = Math.sin(t * 0.8) * 0.12 * motion;
  blobs.forEach((b) => {
    const { r, speed, phase, tilt } = b.userData;
    const a = phase + t * speed * motion;
    b.position.set(Math.cos(a) * r, Math.sin(a * 1.3) * 0.6 + tilt, Math.sin(a) * r * 0.6 - 0.6);
  });
  heroSparkles.rotation.y = t * 0.03 * motion;
  backdrop.material.uniforms.uTime.value = t;

  // tunnel
  cards.forEach((c, i) => {
    c.position.y = c.userData.baseY + Math.sin(t * 0.6 + c.userData.phase) * 0.15 * motion;
    c.rotation.z = Math.sin(t * 0.4 + i) * 0.04 * motion;
  });

  // 3D type
  updateText(heroLines, t, motion);
  const deepExit = THREE.MathUtils.smoothstep(progress, 0.74, 0.84);
  deepText.visible = deepExit < 1;
  updateText(deepLines, t, motion, deepExit);
  heroText.rotation.y = pointerSmooth.x * 0.12 * motion;
  heroText.rotation.x = pointerSmooth.y * 0.06 * motion;

  // deep
  updateFish(t, dt, motion);
  rayMat.uniforms.uTime.value = t;
  jellies.forEach((j) => {
    const { bell, tentacles, size, phase, speed } = j.userData;
    const pulse = Math.sin(t * speed * 2 + phase);
    bell.scale.set(1 + pulse * 0.08 * motion, 1 - pulse * 0.1 * motion, 1 + pulse * 0.08 * motion);
    j.position.y = j.userData.baseY + Math.sin(t * speed * 0.5 + phase) * 0.6 * motion;
    j.rotation.y = t * 0.1 * motion;
    tentacles.forEach((line) => {
      const { x, z, len, phase: ph, SEG } = line.userData;
      const arr = line.geometry.attributes.position.array;
      for (let s = 0; s < SEG; s++) {
        const k = s / (SEG - 1);
        const wave = Math.sin(t * 2 * motion + ph + k * 5) * 0.25 * k;
        arr[s * 3] = x * (1 + k * 0.3) + wave;
        arr[s * 3 + 1] = -k * len + size * 0.05;
        arr[s * 3 + 2] = z * (1 + k * 0.3) + Math.cos(t * 1.6 * motion + ph + k * 4) * 0.2 * k;
      }
      line.geometry.attributes.position.needsUpdate = true;
    });
  });
  if (progress > 0.5 && motion) {
    for (let i = 0; i < BUBBLES; i++) {
      bubblePos[i * 3 + 1] += bubbleSpeed[i] * dt;
      bubblePos[i * 3] += Math.sin(t + i) * 0.002;
      if (bubblePos[i * 3 + 1] > 12) bubblePos[i * 3 + 1] = -10;
    }
    bubbleGeo.attributes.position.needsUpdate = true;
  }

  // skip rendering regions far from camera
  hero.visible = heroText.visible = progress < 0.3;
  tunnel.visible = progress > 0.06 && progress < 0.62;
  deep.visible = progress > 0.45;

  adaptResolution(dt);
  onResize(); // cheap no-op unless the viewport changed
  grainPass.uniforms.uTime.value = t;
  composer.render();
  requestAnimationFrame(tick);
}
tick();

/* ------------------------------------------------------------------ */
/* Resize + reveal-on-scroll                                           */
/* ------------------------------------------------------------------ */
var lastW = 0; // var: tick() runs before this line is reached
var lastH = 0;
function onResize() {
  if (window.innerWidth === lastW && window.innerHeight === lastH) return;
  lastW = window.innerWidth;
  lastH = window.innerHeight;
  camera.aspect = lastW / lastH;
  camera.updateProjectionMatrix();
  renderer.setSize(lastW, lastH);
  composer.setSize(lastW, lastH);
  layoutText();
  readScroll();
}
window.addEventListener('resize', onResize);

const io = new IntersectionObserver(
  (entries) => entries.forEach((e) => e.isIntersecting && e.target.classList.add('in')),
  { threshold: 0.2 }
);
document.querySelectorAll('.panel > *:not(.scroll-hint)').forEach((el) => {
  el.classList.add('reveal');
  io.observe(el);
});
