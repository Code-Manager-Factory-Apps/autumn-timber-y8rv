import * as THREE from 'three';
import {
  surface,
  oval,
  sculpt,
  createSkinMaterial,
  createFabricMaterial,
  createHairMaterial,
  createNailMaterial,
  buildMorphedHead,
  buildSeatedLegs,
  buildArticulatedHand,
  buildHairStyle,
} from './humanKit.js';
import {
  createPoloFabricMaps,
  createTrousersFabricMaps,
} from './textures.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

function makeLoft(group, sections, material, sides = 48) {
  const centers = sections.map((s) => v3(s[0], s[1], s[2]));
  const path = new THREE.CatmullRomCurve3(centers, false, 'centripetal');
  const radii = new THREE.CatmullRomCurve3(
    sections.map((s, i) => v3(s[3], s[4], i * 0.1)),
    false,
    'catmullrom',
    0.35,
  );
  const rows = (sections.length - 1) * 6;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let row = 0; row <= rows; row += 1) {
    const t = row / rows;
    const center = path.getPoint(t);
    const tangent = path.getTangent(t).normalize();
    const radius = radii.getPoint(t);
    const reference = Math.abs(tangent.x) > 0.92 ? v3(0, 1, 0) : v3(1, 0, 0);
    const b = new THREE.Vector3().crossVectors(reference, tangent).normalize();
    const a = new THREE.Vector3().crossVectors(tangent, b).normalize();
    for (let col = 0; col < sides; col += 1) {
      const angle = (col / sides) * Math.PI * 2;
      const p = center.clone()
        .addScaledVector(a, radius.x * Math.cos(angle))
        .addScaledVector(b, radius.y * Math.sin(angle));
      positions.push(p.x, p.y, p.z);
      uvs.push(col / sides, t);
      if (row < rows) {
        const k = row * sides + col;
        const l = row * sides + ((col + 1) % sides);
        indices.push(k, k + sides, l, l, k + sides, l + sides);
      }
    }
  }
  for (let i = 1; i < sides - 1; i += 1) {
    indices.push(0, i, i + 1, rows * sides, rows * sides + i + 1, rows * sides + i);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return surface(group, geometry, material);
}

function mirrored(rows, side) {
  return rows.map(([x, ...rest]) => [x * side, ...rest]);
}

function createPhotoPolo(a, poloMaps, onUpd) {
  const map = new THREE.TextureLoader().load('assets/polo.jpg', () => onUpd?.());
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(8, a || 1);
  const mat = new THREE.MeshPhysicalMaterial({
    map,
    bumpMap: poloMaps.bumpMap,
    bumpScale: 0.0028,
    roughnessMap: poloMaps.roughnessMap,
    roughness: 0.92,
    metalness: 0,
    sheen: 0.28,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color(0x525a76),
    envMapIntensity: 0.45,
  });
  return mat;
}

function mapPoloPortraitUV(mesh) {
  // Re-project the torso loft UVs strictly inside the clean navy polo region of assets/polo.jpg
  // so the embroidered chest crest and button placket stay crisp with zero wall/neck/arm bleed.
  const sourceRows = [
    [0.53, 855, 575, 225], [0.58, 820, 575, 232], [0.65, 725, 572, 230],
    [0.8, 545, 570, 232], [0.93, 355, 572, 234], [1.035, 230, 572, 224],
    [1.1, 194, 574, 185], [1.14, 184, 574, 130], [1.175, 178, 574, 78],
  ];
  const p = mesh.geometry.attributes.position;
  const uv = mesh.geometry.attributes.uv;
  for (let i = 0; i < p.count; i += 1) {
    const y = p.getY(i);
    const j = Math.max(1, sourceRows.findIndex((r) => r[0] >= y));
    const lo = sourceRows[j - 1];
    const hi = sourceRows[j];
    const t = THREE.MathUtils.clamp((y - lo[0]) / (hi[0] - lo[0]), 0, 1);
    const section = Math.floor(i / 48);
    const col = i - section * 48;
    const angle = (col / 48) * Math.PI * 2;
    const x = Math.cos(angle);
    const front = Math.sin(angle) >= 0;
    const py = THREE.MathUtils.clamp(THREE.MathUtils.lerp(lo[1], hi[1], t), 178, 858);
    const px = THREE.MathUtils.clamp(
      THREE.MathUtils.lerp(lo[2], hi[2], t) + x * THREE.MathUtils.lerp(lo[3], hi[3], t),
      355,
      795,
    );
    const backPx = THREE.MathUtils.clamp(455 + x * 42, 390, 520);
    const backPy = THREE.MathUtils.clamp(380 + (1.15 - y) * 320, 320, 760);
    uv.setXY(i, (front ? px : backPx) / 1280, 1 - (front ? py : backPy) / 939);
  }
  uv.needsUpdate = true;
}

function buildManMaterials(a, onUpd) {
  const polo = createPoloFabricMaps(a || 1);
  const trousers = createTrousersFabricMaps(a || 1);
  const poloMat = createPhotoPolo(a, polo, onUpd);
  const sleeveMat = new THREE.MeshPhysicalMaterial({
    map: polo.map,
    bumpMap: polo.bumpMap,
    bumpScale: 0.0028,
    roughnessMap: polo.roughnessMap,
    roughness: 0.92,
    metalness: 0,
    sheen: 0.26,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color(0x4b536e),
    envMapIntensity: 0.42,
  });
  const collarMat = sleeveMat;
  const trousersMat = new THREE.MeshPhysicalMaterial({
    map: trousers.map,
    bumpMap: trousers.bumpMap,
    bumpScale: 0.004,
    roughnessMap: trousers.roughnessMap,
    roughness: 0.86,
    metalness: 0,
    sheen: 0.2,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color(0x464952),
    envMapIntensity: 0.42,
  });
  const skinMat = createSkinMaterial('#a97253', a || 1);
  const hairMat = createHairMaterial('#1a1412', '#3a2b22', a || 1);
  hairMat.side = THREE.DoubleSide;
  const shoe = new THREE.MeshPhysicalMaterial({
    color: 0x181a1f, roughness: 0.38, metalness: 0.06, clearcoat: 0.32, clearcoatRoughness: 0.28,
  });
  return { poloMat, sleeveMat, collarMat, trousersMat, skinMat, hairMat, shoe, nail: createNailMaterial('#cca18c') };
}

function buildPoloTorso(group, mats) {
  const torso = makeLoft(group, [
    [0, 0.53, 0, 0.17, 0.12], [0, 0.58, 0.008, 0.247, 0.165],
    [0, 0.603, 0.014, 0.257, 0.17], [0, 0.622, 0.008, 0.25, 0.164],
    [0, 0.65, 0.016, 0.248, 0.17], [0, 0.68, 0.007, 0.244, 0.165],
    [0, 0.72, 0.01, 0.238, 0.163], [0, 0.8, -0.01, 0.229, 0.157],
    [0, 0.925, -0.024, 0.244, 0.158], [0, 1.032, -0.028, 0.268, 0.148],
    [0, 1.096, -0.032, 0.264, 0.132], [0, 1.132, -0.032, 0.194, 0.104],
    [0, 1.158, -0.032, 0.098, 0.082], [0, 1.17, -0.034, 0.074, 0.07],
  ], mats.poloMat);
  mapPoloPortraitUV(torso);

  makeLoft(group, [
    [0.002, 1.116, -0.036, 0.073, 0.069], [0.002, 1.156, -0.036, 0.065, 0.064],
    [0.003, 1.19, -0.038, 0.063, 0.063], [0.004, 1.224, -0.042, 0.062, 0.062],
  ], mats.skinMat, 36);
  const collarPoints = [];
  for (let i = 0; i < 32; i += 1) {
    const angle = (i / 32) * Math.PI * 2;
    collarPoints.push(v3(Math.sin(angle) * 0.07, 1.168 + Math.cos(angle) * 0.011, -0.036 - Math.cos(angle) * 0.067));
  }
  const collar = surface(group, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(collarPoints, true), 48, 0.0155, 14, true), mats.collarMat);
  collar.scale.set(1, 1.32, 1);
  collar.position.y = -0.374;
  makeLoft(group, [[0.002, 1.132, 0.022, 0.042, 0.022], [0.002, 1.152, 0.026, 0.034, 0.018], [0.002, 1.166, 0.022, 0.022, 0.014]], mats.collarMat, 24);
  for (const side of [-1, 1]) {
    makeLoft(group, [
      [side * 0.012, 1.158, 0.034, 0.011, 0.014], [side * 0.046, 1.152, 0.036, 0.014, 0.022],
      [side * 0.084, 1.156, 0.012, 0.013, 0.024], [side * 0.088, 1.168, -0.034, 0.012, 0.02],
      [side * 0.064, 1.178, -0.082, 0.011, 0.016], [side * 0.014, 1.182, -0.104, 0.01, 0.014],
    ], mats.collarMat, 20);
  }
}

function buildArmsAndHands(group, mats, seat, shadow, a) {
  for (const side of [-1, 1]) {
    const mirror = (rows) => mirrored(rows, side);
    makeLoft(group, mirror([
      [0.125, 1.118, -0.032, 0.052, 0.082], [0.182, 1.096, -0.03, 0.068, 0.098],
      [0.232, 1.058, -0.023, 0.076, 0.096], [0.268, 0.996, -0.012, 0.078, 0.086],
      [0.287, 0.942, -0.003, 0.076, 0.081], [0.292, 0.918, 0.001, 0.073, 0.077],
    ]), mats.sleeveMat);
    // Forearms angle forward across the table to the two open pink laptops.
    makeLoft(group, mirror([
      [0.292, 0.918, 0.001, 0.071, 0.075], [0.306, 0.88, 0.11, 0.064, 0.066],
      [0.32, 0.825, 0.25, 0.055, 0.056], [0.326, 0.785, 0.39, 0.047, 0.048],
      [0.326, 0.774, 0.52, 0.039, 0.04], [0.326, 0.772, 0.59, 0.033, 0.034],
    ]), mats.skinMat);
    const wrist = v3(side * 0.326, 0.77, 0.57);
    const hand = buildArticulatedHand(group, side, wrist, v3(0, 0.02, 1), mats.skinMat, mats.nail, 1);
    if (hand) hand.name = side < 0 ? 'leftTypingHand' : 'rightTypingHand';
  }
}

function addPortraitHead(group, assets, mats, a) {
  const head = buildMorphedHead(assets, {
    headScale: 0.053,
    gender: 'male',
    skinHex: '#a97253',
    hairHex: '#1a1412',
    irisHex: '#23140c',
    beard: 'full',
    faceWidth: 1.0,
    jawWidth: 1.04,
    cheekbone: 0.015,
    chinLength: 0.016,
    noseWidth: 0.018,
    browRidge: 0.024,
    smile: 0.01,
    warmth: 0.04,
    lipTint: 0.14,
  }, a);
  if (!head) return;
  const rig = new THREE.Group();
  rig.name = 'originalPortraitHeadRig';
  rig.position.set(0.004, 1.238, -0.044);
  head.name = 'originalPortraitHead';
  head.position.set(0, 0, 0);
  rig.add(head);
  const hair = buildHairStyle('short-part', mats.hairMat);
  if (hair) rig.add(hair);
  group.add(rig);
}

export function buildOriginalMan(scene, assets, seat, sh, a, onUpd) {
  const man = new THREE.Group();
  man.name = 'originalMan';
  man.position.set(seat.x, 0, seat.z);
  man.rotation.y = seat.rotY;
  man.userData.seatId = seat.id || 'L1';
  const mats = buildManMaterials(a, onUpd);

  buildPoloTorso(man, mats);
  // The shared leg builder keeps pelvis, bent knees, trouser folds and shoes aligned
  // with the exact chair dimensions used by all seven colleagues.
  buildSeatedLegs(man, {
    legSpread: 0.148,
    hipWidth: 0.19,
    trouserHex: '#252731',
    shoeHex: '#181a1f',
  }, { trouserMat: mats.trousersMat, shoeMat: mats.shoe }, sh);
  buildArmsAndHands(man, mats, seat, sh, a);
  addPortraitHead(man, assets, mats, a);
  scene.add(man);

  man.userData.onUpdate = onUpd;
  man.userData.pose = 'seated-forward-typing';
  return man;
}
