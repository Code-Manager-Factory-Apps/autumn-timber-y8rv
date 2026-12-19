import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createRoomEnvironment } from './textures.js';
import { buildRoom } from './room.js';
import { buildFurniture } from './furniture.js';
import { buildOriginalMan } from './originalMan.js';
import { buildLeftColleagues } from './peopleLeft.js';
import { buildRightColleagues } from './peopleRight.js';

window.__SCENE_READY__ = false;

let redraw = true;
THREE.DefaultLoadingManager.onLoad = () => { redraw = true; };

const vec = (a) => new THREE.Vector3(...a);

const container = document.getElementById('canvas-wrap');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x36393e);

const camera = new THREE.PerspectiveCamera(42, container.clientWidth / container.clientHeight, 0.05, 40);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
container.appendChild(renderer.domElement);

const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

// Synthesized interior office PMREM environments for Warm & Daylight modes
const warmEnv = createRoomEnvironment(renderer, true);
const daylightEnv = createRoomEnvironment(renderer, false);
scene.environment = warmEnv;
scene.environmentIntensity = 0.72;

const controls = new OrbitControls(camera, renderer.domElement);
controls.addEventListener('change', () => { redraw = true; });
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 0.55;
controls.maxDistance = 18;
controls.maxPolarAngle = Math.PI * 0.94;

// --- 1. Closed 3D Meeting Room Architecture & Exterior ---
const {
  ceilingGroup,
  diffuserMat,
  ceilingGlowMat,
} = buildRoom(scene, maxAnisotropy);

// --- 2. Conference Table, 8 Mesh Chairs, Props & Lounge Area ---
const { shadowTight, seats } = buildFurniture(scene, maxAnisotropy);

// --- 3. Load Shared Human Assets & Build All 8 Seated Colleagues ---
const loader = new GLTFLoader();
const fileLoader = new THREE.FileLoader().setResponseType('json');

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

let peopleGroups = [];

Promise.all([
  new Promise((resolve, reject) => loader.load('assets/head.glb', resolve, undefined, reject)),
  loadImage('assets/head-color.jpg'),
  new Promise((resolve, reject) => fileLoader.load('assets/eyes.json', resolve, undefined, reject)),
]).then(([gltf, headImg, eyesData]) => {
  const assets = {
    headTemplate: gltf.scene,
    headImg,
    eyesData,
  };

  const seatL1 = seats.find((s) => s.id === 'L1') || seats[0];
  const manGroup = buildOriginalMan(
    scene,
    assets,
    seatL1,
    shadowTight,
    maxAnisotropy,
    () => { redraw = true; }
  );
  const leftGroups = buildLeftColleagues(scene, assets, seats, shadowTight, maxAnisotropy) || [];
  const rightGroups = buildRightColleagues(scene, assets, seats, shadowTight, maxAnisotropy) || [];

  peopleGroups = [manGroup, ...leftGroups, ...rightGroups].filter(Boolean);
  window.__SCENE_READY__ = true;
  redraw = true;
}).catch((err) => {
  console.error('Failed to load human scene assets:', err);
});

// --- 4. Warm Interior Meeting Room Lighting + Cool Dusk Window Fill ---
const hemiLight = new THREE.HemisphereLight(0xfff4e2, 0xcabca8, 0.95);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xffeed4, 1.35);
keyLight.position.set(1.4, 2.85, 2.1);
keyLight.target.position.set(-1.3, 0.75, 0.1);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.4;
keyLight.shadow.camera.far = 14.0;
keyLight.shadow.camera.left = -4.8;
keyLight.shadow.camera.right = 4.8;
keyLight.shadow.camera.top = 4.6;
keyLight.shadow.camera.bottom = -4.6;
keyLight.shadow.bias = -0.00035;
keyLight.shadow.normalBias = 0.016;
scene.add(keyLight);
scene.add(keyLight.target);

const ceilingLight = new THREE.PointLight(0xffebd0, 3.2, 8.5, 1.5);
ceilingLight.position.set(-1.55, 2.15, 0.65);
scene.add(ceilingLight);

const fillLight = new THREE.PointLight(0xffe9cc, 2.4, 9.0, 1.5);
fillLight.position.set(1.25, 2.45, -0.55);
scene.add(fillLight);

const portraitFill = new THREE.PointLight(0xfff4e6, 1.15, 4.5, 1.5);
portraitFill.position.set(-1.35, 1.65, 1.15);
scene.add(portraitFill);

const duskWindowLight = new THREE.DirectionalLight(0x88b4e6, 0.58);
duskWindowLight.position.set(0.8, 2.1, -4.8);
duskWindowLight.target.position.set(0.2, 0.6, 1.2);
scene.add(duskWindowLight);
scene.add(duskWindowLight.target);

// --- 5. Camera Presets, Toggles & UI Wiring ---
let active = 'photo';
let warm = true;
let locked = true;
let transition = null;
let preferredCeiling = true;

const refAspect = 1280 / 960;

const names = {
  photo: 'Photo Angle',
  quarter: '3/4 Room',
  side: 'Window Side',
  rear: 'Rear View',
  person: 'Person Close-Up',
  top: 'Top-Down',
};

const presets = {
  photo: [vec([0.92, 1.90, 3.24]), vec([-0.82, 0.96, -0.70]), 62],
  quarter: [vec([3.12, 2.28, 2.88]), vec([-0.78, 0.94, -0.32]), 48],
  side: [vec([2.42, 1.72, -2.82]), vec([-1.12, 0.98, 0.55]), 52],
  rear: [vec([-2.82, 1.82, 2.72]), vec([0.48, 1.04, -1.18]), 52],
  person: [vec([-1.32, 1.34, 1.24]), vec([-2.38, 1.14, 0.80]), 36],
  top: [vec([0, 9.8, 0.01]), vec([0, 0.5, 0]), 44],
};

const btnCeiling = document.querySelector('#btn-ceiling');
const btnLight = document.querySelector('#btn-light');
const btnOrbit = document.querySelector('#btn-orbit');
const stage = document.querySelector('#stage');

function setCeiling(closed) {
  redraw = true;
  ceilingGroup.visible = Boolean(closed);
  document.querySelector('#ceilingstate').textContent = closed ? 'Closed' : 'Cutaway';
  btnCeiling.querySelector('i').classList.toggle('on', Boolean(closed));
  btnCeiling.setAttribute('aria-pressed', String(Boolean(closed)));
}

function setWarm(isWarm) {
  redraw = true;
  warm = Boolean(isWarm);
  scene.environment = warm ? warmEnv : daylightEnv;
  keyLight.color.setHex(warm ? 0xffeed4 : 0xe4f0ff);
  hemiLight.color.setHex(warm ? 0xfff4e2 : 0xe4f0ff);
  hemiLight.groundColor.setHex(warm ? 0xcabca8 : 0xc2ccd8);
  ceilingLight.color.setHex(warm ? 0xffebd0 : 0xeef6ff);
  fillLight.color.setHex(warm ? 0xffe9cc : 0xecf4ff);
  portraitFill.color.setHex(warm ? 0xfff4e6 : 0xf0f6ff);
  diffuserMat.emissive.setHex(warm ? 0xfff1d6 : 0xe8f3ff);
  ceilingGlowMat.emissive.setHex(warm ? 0xffe9c2 : 0xdcecff);
  document.querySelector('#lightstate').textContent = warm ? 'Warm' : 'Daylight';
  btnLight.querySelector('i').classList.toggle('on', warm);
  btnLight.setAttribute('aria-pressed', String(warm));
}

btnCeiling.onclick = () => {
  preferredCeiling = !ceilingGroup.visible;
  setCeiling(preferredCeiling);
};

btnLight.onclick = () => {
  setWarm(!warm);
};

function fit(preset) {
  const [pos, look, fov] = presets[preset];
  const aspect = stage.clientWidth / stage.clientHeight;
  const minimum = preset === 'photo' ? refAspect : preset === 'person' ? 0.9 : 1.45;
  const actual = THREE.MathUtils.radToDeg(
    2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * Math.max(1, minimum / aspect))
  );
  return { pos, look, fov: actual };
}

function orbit(on) {
  controls.autoRotate = on;
  controls.autoRotateSpeed = 1;
  btnOrbit.classList.toggle('active', on);
  btnOrbit.setAttribute('aria-pressed', String(on));
}

function setPreset(name, instant = false) {
  if (!presets[name]) return;
  active = name;
  locked = true;
  orbit(false);
  setCeiling(name === 'top' ? false : preferredCeiling);
  const p = fit(name);
  transition = instant
    ? null
    : { ...p, start: performance.now(), from: camera.position.clone(), focus: controls.target.clone(), f: camera.fov };
  if (instant) {
    camera.position.copy(p.pos);
    controls.target.copy(p.look);
    camera.fov = p.fov;
    camera.updateProjectionMatrix();
    controls.update();
    redraw = true;
  }
  document.querySelectorAll('[data-cam]').forEach((b) => {
    b.classList.toggle('active', b.dataset.cam === name);
    b.setAttribute('aria-pressed', String(b.dataset.cam === name));
  });
  document.querySelector('#viewname').textContent = names[name];
}

function free() {
  locked = false;
  transition = null;
  document.querySelector('#viewname').textContent = 'Free orbit';
  document.querySelectorAll('[data-cam]').forEach((b) => {
    b.classList.remove('active');
    b.setAttribute('aria-pressed', 'false');
  });
}

controls.addEventListener('start', free);
btnOrbit.onclick = () => {
  free();
  orbit(!controls.autoRotate);
};
document.querySelectorAll('[data-cam]').forEach((b) => {
  b.onclick = () => setPreset(b.dataset.cam);
});
document.querySelector('#btn-ref').onclick = (e) => {
  const el = document.querySelector('#ref-card');
  el.hidden = !el.hidden;
  e.currentTarget.setAttribute('aria-pressed', String(!el.hidden));
};

const dialog = document.querySelector('#refdialog');
const dialogImg = document.querySelector('#refdialog img');
const dialogTitle = document.querySelector('#refdialog h2');
const openRefDialog = (src, title, alt) => {
  if (dialogImg) {
    dialogImg.src = src;
    dialogImg.alt = alt;
  }
  if (dialogTitle) dialogTitle.textContent = title;
  dialog.showModal();
};
document.querySelector('#expandref').onclick = () =>
  openRefDialog('assets/room_new.jpg', 'Meeting Room Reference', 'Meeting room reference photograph at full size');
const expandPortrait = document.querySelector('#expandportrait');
if (expandPortrait) {
  expandPortrait.onclick = () =>
    openRefDialog('assets/portrait.jpg', 'Subject Reference', 'Original seated subject reference photograph at full size');
}
document.querySelector('#closeref').onclick = () => dialog.close();
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close();
};
document.querySelector('#fullscreen').onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen();
  else await document.querySelector('.view').requestFullscreen();
};

for (const [id, k] of [['zoomin', 0.84], ['zoomout', 1.19]]) {
  document.querySelector('#' + id).onclick = () => {
    locked = false;
    transition = null;
    const offset = camera.position.clone().sub(controls.target);
    offset.setLength(THREE.MathUtils.clamp(offset.length() * k, controls.minDistance, controls.maxDistance));
    camera.position.copy(controls.target).add(offset);
    controls.update();
    redraw = true;
  };
}

new ResizeObserver(() => {
  camera.aspect = stage.clientWidth / stage.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(stage.clientWidth, stage.clientHeight);
  if (locked) setPreset(active, true);
  else redraw = true;
}).observe(stage);

window.__SCENE_DEBUG__ = {
  setPreset,
  setCeiling: (closed) => {
    preferredCeiling = Boolean(closed);
    setCeiling(preferredCeiling);
  },
  setWarm,
  getPeopleCount: () => peopleGroups.length,
};

setPreset('photo', true);

function animate() {
  requestAnimationFrame(animate);
  if (transition) {
    const t = Math.min(1, (performance.now() - transition.start) / 560);
    const s = t * t * (3 - 2 * t);
    redraw = true;
    camera.position.lerpVectors(transition.from, transition.pos, s);
    controls.target.lerpVectors(transition.focus, transition.look, s);
    camera.fov = THREE.MathUtils.lerp(transition.f, transition.fov, s);
    camera.updateProjectionMatrix();
    if (t === 1) transition = null;
  }
  controls.update();
  if (!redraw) return;
  redraw = false;
  renderer.render(scene, camera);
}

animate();
