import * as THREE from 'three';
import {
  surface,
  sculpt,
  createSkinMaterial,
  createHairMaterial,
  createNailMaterial,
  buildSeatedLegs,
  buildArticulatedHand,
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
  const hairMat = createHairMaterial('#2d1d13', '#4f3524', a || 1);
  hairMat.side = THREE.DoubleSide;
  const beardMat = createHairMaterial('#241710', '#452e20', a || 1);
  beardMat.side = THREE.DoubleSide;
  const shoe = new THREE.MeshPhysicalMaterial({
    color: 0x181a1f, roughness: 0.38, metalness: 0.06, clearcoat: 0.32, clearcoatRoughness: 0.28,
  });
  return { poloMat, sleeveMat, collarMat, trousersMat, skinMat, hairMat, beardMat, shoe, nail: createNailMaterial('#cca18c') };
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

function extractPortraitHeadGeometry(headTemplate) {
  let found = null;
  if (headTemplate && typeof headTemplate.traverse === 'function') {
    headTemplate.traverse((child) => {
      if (!found && child.isMesh && child.geometry) {
        found = child.geometry.clone();
      }
    });
  }
  if (!found) return null;
  found.computeBoundingBox();
  const bbox = found.boundingBox;
  const posAttr = found.attributes.position;
  // Trim bare bust below neck base so it never pokes through the navy polo collar
  if (found.index && bbox.min.y < -2.0 && bbox.max.y > 2.5) {
    const idx = found.index.array;
    const kept = [];
    for (let i = 0; i < idx.length; i += 3) {
      const a0 = idx[i];
      const b0 = idx[i + 1];
      const c0 = idx[i + 2];
      if (posAttr.getY(a0) >= -1.35 && posAttr.getY(b0) >= -1.35 && posAttr.getY(c0) >= -1.35) {
        kept.push(a0, b0, c0);
      }
    }
    if (kept.length > 0) found.setIndex(kept);
  }
  found.computeVertexNormals();
  return found;
}

function mulberry32(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function createPortraitHeadMaterial(headImg, a) {
  const S = 1024;
  const colC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  colC.width = bmpC.width = rghC.width = S;
  colC.height = bmpC.height = rghC.height = S;

  const ctx = colC.getContext('2d');
  const bCtx = bmpC.getContext('2d');
  const rCtx = rghC.getContext('2d');

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#929292';
  rCtx.fillRect(0, 0, S, S);

  if (headImg && (headImg.naturalWidth || headImg.width)) {
    ctx.drawImage(headImg, 0, 0, S, S);

    // Gently warm pale skin areas toward natural medium-brown skin harmonizing with neck/arms
    const imgData = ctx.getImageData(0, 0, S, S);
    const d = imgData.data;
    let sr = 0;
    let sg = 0;
    let sb = 0;
    let count = 0;
    for (let y = Math.floor(S * 0.185); y < Math.floor(S * 0.235); y += 2) {
      for (let x = Math.floor(S * 0.40); x < Math.floor(S * 0.60); x += 2) {
        const idx = (y * S + x) * 4;
        sr += d[idx];
        sg += d[idx + 1];
        sb += d[idx + 2];
        count += 1;
      }
    }
    const avgR = Math.max(60, sr / Math.max(1, count));
    const avgG = Math.max(50, sg / Math.max(1, count));
    const avgB = Math.max(45, sb / Math.max(1, count));

    const targetR = 178;
    const targetG = 124;
    const targetB = 92;
    const rRatio = THREE.MathUtils.clamp(targetR / avgR, 0.70, 1.02);
    const gRatio = THREE.MathUtils.clamp(targetG / avgG, 0.66, 0.98);
    const bRatio = THREE.MathUtils.clamp(targetB / avgB, 0.60, 0.94);

    for (let y = 0; y < S; y += 1) {
      const ny = y / S;
      for (let x = 0; x < S; x += 1) {
        const nx = x / S;
        const idx = (y * S + x) * 4;
        const r = d[idx];
        const g = d[idx + 1];
        const b = d[idx + 2];
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const skinWeight = THREE.MathUtils.smoothstep(lum, 0.24, 0.56);
        const inFace = Math.hypot((nx - 0.5) / 0.185, (ny - 0.37) / 0.215);
        const blend = THREE.MathUtils.lerp(0.74, 0.92, THREE.MathUtils.smoothstep(inFace, 0.82, 1.18));
        const w = skinWeight * blend;
        d[idx] = THREE.MathUtils.clamp(THREE.MathUtils.lerp(r, r * rRatio, w), 0, 255);
        d[idx + 1] = THREE.MathUtils.clamp(THREE.MathUtils.lerp(g, g * gRatio, w), 0, 255);
        d[idx + 2] = THREE.MathUtils.clamp(THREE.MathUtils.lerp(b, b * bRatio, w), 0, 255);
      }
    }
    ctx.putImageData(imgData, 0, 0);
  } else {
    ctx.fillStyle = '#b47d5e';
    ctx.fillRect(0, 0, S, S);
  }

  const rng = mulberry32(202612);

  // 1. Natural asymmetric side-parted hairline (from Office Room head refinement)
  const fhSkinGrad = ctx.createLinearGradient(0, 0.14 * S, 0, 0.25 * S);
  fhSkinGrad.addColorStop(0.0, 'rgba(176, 124, 94, 0.65)');
  fhSkinGrad.addColorStop(0.55, 'rgba(180, 128, 98, 0.30)');
  fhSkinGrad.addColorStop(1.0, 'rgba(180, 128, 98, 0.0)');
  ctx.fillStyle = fhSkinGrad;
  ctx.fillRect(0.28 * S, 0.14 * S, 0.44 * S, 0.12 * S);

  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 520; i += 1) {
    const t = rng();
    const x = (0.285 + t * 0.43) * S;
    const partLift = Math.exp(-Math.pow((t - 0.22) / 0.14, 2)) * 0.028 * S;
    const sweepDrop = (t - 0.22) * 0.036 * S;
    const yTop = 0.105 * S;
    const yBot = 0.174 * S + sweepDrop - partLift + (rng() - 0.5) * 0.018 * S;
    const alpha = 0.38 + rng() * 0.54;
    const shade = Math.floor(rng() * 28);
    ctx.strokeStyle = `rgba(${42 + shade}, ${29 + Math.floor(shade * 0.74)}, ${21 + Math.floor(shade * 0.56)}, ${alpha.toFixed(2)})`;
    ctx.lineWidth = 1.4 + rng() * 2.5;
    ctx.beginPath();
    ctx.moveTo(x - (t < 0.22 ? -6 : 8), yTop);
    ctx.quadraticCurveTo(x + (t < 0.22 ? -5 : 10), (yTop + yBot) * 0.5, x + (t < 0.22 ? -8 : 16), yBot);
    ctx.stroke();

    bCtx.strokeStyle = `rgba(198,198,198,${(alpha * 0.55).toFixed(2)})`;
    bCtx.lineWidth = 1.8;
    bCtx.beginPath();
    bCtx.moveTo(x, yTop);
    bCtx.lineTo(x + (t < 0.22 ? -6 : 12), yBot);
    bCtx.stroke();
  }
  ctx.restore();

  // 2. Natural temples & tapered sideburns connecting hair seamlessly to jaw beard
  for (const side of [-1, 1]) {
    const cx = (0.5 + side * 0.228) * S;
    const sbGrad = ctx.createRadialGradient(cx, 0.355 * S, 10, cx, 0.36 * S, 0.095 * S);
    sbGrad.addColorStop(0, 'rgba(42, 29, 21, 0.86)');
    sbGrad.addColorStop(0.55, 'rgba(50, 36, 26, 0.56)');
    sbGrad.addColorStop(1, 'rgba(50, 36, 26, 0)');
    ctx.fillStyle = sbGrad;
    ctx.beginPath();
    ctx.ellipse(cx, 0.36 * S, 0.056 * S, 0.135 * S, side * 0.14, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 420; i += 1) {
      const fy = rng();
      const px = cx + (rng() - 0.5) * 0.068 * S - side * fy * 0.018 * S;
      const py = (0.22 + fy * 0.255) * S;
      const len = (5 + rng() * 9) * (1 - fy * 0.2);
      const shade = Math.floor(rng() * 28);
      ctx.strokeStyle = `rgba(${34 + shade}, ${24 + Math.floor(shade * 0.78)}, ${18 + Math.floor(shade * 0.62)}, ${(0.42 + rng() * 0.48).toFixed(2)})`;
      ctx.lineWidth = 1.1 + rng() * 1.5;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - side * 2.8, py + len);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3. Thick, full dark beard along jawline, lower cheeks, chin, under-chin & full moustache
  ctx.save();
  const jawPath = new Path2D();
  jawPath.moveTo(0.245 * S, 0.375 * S);
  jawPath.quadraticCurveTo(0.255 * S, 0.525 * S, 0.385 * S, 0.618 * S);
  jawPath.quadraticCurveTo(0.500 * S, 0.655 * S, 0.615 * S, 0.618 * S);
  jawPath.quadraticCurveTo(0.745 * S, 0.525 * S, 0.755 * S, 0.375 * S);
  jawPath.quadraticCurveTo(0.685 * S, 0.428 * S, 0.605 * S, 0.468 * S);
  jawPath.quadraticCurveTo(0.550 * S, 0.488 * S, 0.500 * S, 0.488 * S);
  jawPath.quadraticCurveTo(0.450 * S, 0.488 * S, 0.395 * S, 0.468 * S);
  jawPath.quadraticCurveTo(0.315 * S, 0.428 * S, 0.245 * S, 0.375 * S);
  jawPath.closePath();

  ctx.filter = 'blur(11px)';
  ctx.fillStyle = 'rgba(32, 22, 17, 0.80)';
  ctx.fill(jawPath);
  ctx.filter = 'blur(4px)';
  ctx.fillStyle = 'rgba(28, 19, 14, 0.50)';
  ctx.fill(jawPath);
  ctx.filter = 'none';

  for (const side of [-1, 1]) {
    const patchG = ctx.createRadialGradient((0.5 + side * 0.036) * S, 0.494 * S, 2, (0.5 + side * 0.036) * S, 0.494 * S, 0.028 * S);
    patchG.addColorStop(0, 'rgba(170, 120, 92, 0.42)');
    patchG.addColorStop(1, 'rgba(170, 120, 92, 0)');
    ctx.fillStyle = patchG;
    ctx.beginPath();
    ctx.ellipse((0.5 + side * 0.036) * S, 0.494 * S, 0.026 * S, 0.015 * S, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.lineCap = 'round';
  for (let i = 0; i < 6200; i += 1) {
    const angle = (rng() - 0.5) * Math.PI * 1.18;
    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);
    const radial = 0.64 + rng() * 0.42;
    const x = (0.50 + sinA * 0.242 * radial) * S;
    const y = (0.415 + cosA * 0.205 * radial) * S;

    const dxMouth = (x - 0.50 * S) / (0.064 * S);
    const dyMouth = (y - 0.464 * S) / (0.022 * S);
    if (dxMouth * dxMouth + dyMouth * dyMouth < 1.0) continue;

    const dxL = (x - 0.464 * S) / (0.022 * S);
    const dxR = (x - 0.536 * S) / (0.022 * S);
    const dyUnder = (y - 0.494 * S) / (0.014 * S);
    if ((dxL * dxL + dyUnder * dyUnder < 1.0 || dxR * dxR + dyUnder * dyUnder < 1.0) && rng() < 0.62) continue;

    const cheekTop = 0.370 + (1 - Math.abs(sinA)) * 0.055;
    const cheekFade = Math.min(1, Math.max(0, (y / S - cheekTop) / 0.052));
    const lowerFade = Math.min(1, Math.max(0, (0.648 - y / S) / 0.050));
    const density = cheekFade * lowerFade;
    if (rng() > density) continue;

    const shade = Math.floor(rng() * 28);
    const alpha = (0.46 + rng() * 0.48) * density;
    ctx.strokeStyle = `rgba(${24 + shade}, ${17 + Math.floor(shade * 0.78)}, ${13 + Math.floor(shade * 0.62)}, ${alpha.toFixed(2)})`;
    ctx.lineWidth = 1.0 + rng() * 1.45;
    const len = 3.4 + rng() * 5.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + sinA * 1.8 + (rng() - 0.5) * 1.5, y + len);
    ctx.stroke();

    bCtx.strokeStyle = `rgba(228,228,228,${(alpha * 0.58).toFixed(2)})`;
    bCtx.lineWidth = 1.2;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + sinA * 1.4, y + len * 0.85);
    bCtx.stroke();
    rCtx.fillStyle = `rgba(232,232,232,${(alpha * 0.58).toFixed(2)})`;
    rCtx.fillRect(x, y, 2.5, 3.5);
  }

  // Full, dense dark moustache connecting cleanly into the beard at mouth corners
  const stacheGrad = ctx.createRadialGradient(0.50 * S, 0.440 * S, 8, 0.50 * S, 0.442 * S, 0.095 * S);
  stacheGrad.addColorStop(0, 'rgba(28, 19, 14, 0.76)');
  stacheGrad.addColorStop(0.7, 'rgba(32, 22, 17, 0.52)');
  stacheGrad.addColorStop(1, 'rgba(32, 22, 17, 0)');
  ctx.fillStyle = stacheGrad;
  ctx.beginPath();
  ctx.ellipse(0.50 * S, 0.441 * S, 0.092 * S, 0.021 * S, 0, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 950; i += 1) {
    const t = (rng() - 0.5) * 2;
    const mx = (0.50 + t * 0.094) * S;
    const archY = 0.432 + Math.abs(t) * 0.020 + (rng() - 0.5) * 0.017;
    const my = archY * S;
    const shade = Math.floor(rng() * 26);
    const alpha = 0.54 + rng() * 0.42;
    ctx.strokeStyle = `rgba(${22 + shade}, ${16 + Math.floor(shade * 0.78)}, ${12 + Math.floor(shade * 0.62)}, ${alpha.toFixed(2)})`;
    ctx.lineWidth = 1.05 + rng() * 1.3;
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.lineTo(mx + t * 3.8, my + 4.4 + rng() * 3.2);
    ctx.stroke();

    bCtx.fillStyle = `rgba(222,222,222,${(alpha * 0.45).toFixed(2)})`;
    bCtx.fillRect(mx, my, 2, 3);
    rCtx.fillStyle = `rgba(228,228,228,${(alpha * 0.5).toFixed(2)})`;
    rCtx.fillRect(mx, my, 3, 4);
  }
  ctx.restore();

  // 4. Calm natural eyebrows, clean eyelids & relaxed neutral lips
  ctx.save();
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const bx0 = (0.5 + side * 0.036) * S;
    const bx1 = (0.5 + side * 0.118) * S;
    for (let i = 0; i < 180; i += 1) {
      const t = rng();
      const x = bx0 + (bx1 - bx0) * t;
      const arch = Math.sin(t * Math.PI) * 0.006 * S;
      const y = (0.268 - arch * 0.6 + (rng() - 0.5) * 0.012 * (1 - t * 0.35)) * S;
      const shade = Math.floor(rng() * 22);
      ctx.strokeStyle = `rgba(${30 + shade}, ${21 + Math.floor(shade * 0.78)}, ${15 + Math.floor(shade * 0.6)}, ${(0.38 + rng() * 0.45).toFixed(2)})`;
      ctx.lineWidth = 1.0 + rng() * 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + side * (4 + rng() * 4), y + 0.8 + (rng() - 0.5) * 1.6);
      ctx.stroke();
    }
  }
  ctx.restore();

  const lipGrad = ctx.createRadialGradient(0.50 * S, 0.465 * S, 6, 0.50 * S, 0.465 * S, 0.056 * S);
  lipGrad.addColorStop(0, 'rgba(156, 98, 86, 0.55)');
  lipGrad.addColorStop(0.65, 'rgba(144, 90, 78, 0.34)');
  lipGrad.addColorStop(1, 'rgba(144, 90, 78, 0)');
  ctx.fillStyle = lipGrad;
  ctx.beginPath();
  ctx.ellipse(0.50 * S, 0.465 * S, 0.060 * S, 0.020 * S, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(88, 46, 40, 0.48)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0.450 * S, 0.464 * S);
  ctx.quadraticCurveTo(0.50 * S, 0.468 * S, 0.550 * S, 0.464 * S);
  ctx.stroke();

  for (const ex of [0.428, 0.571]) {
    ctx.strokeStyle = 'rgba(36, 22, 16, 0.74)';
    ctx.lineWidth = 5.0;
    ctx.beginPath();
    ctx.ellipse(ex * S, 0.293 * S, 0.033 * S, 0.010 * S, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(72, 46, 36, 0.40)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(ex * S, 0.296 * S, 0.032 * S, 0.009 * S, 0, Math.PI * 0.08, Math.PI * 0.92);
    ctx.stroke();
  }

  // Under-jaw ambient shadow & clean stray UV corner artefacts on neck base
  const neckShade = ctx.createRadialGradient(0.50 * S, 0.61 * S, 0.04 * S, 0.50 * S, 0.65 * S, 0.20 * S);
  neckShade.addColorStop(0, 'rgba(110, 70, 52, 0.24)');
  neckShade.addColorStop(0.55, 'rgba(145, 98, 76, 0.10)');
  neckShade.addColorStop(1, 'rgba(176, 124, 94, 0)');
  ctx.fillStyle = neckShade;
  ctx.fillRect(0.20 * S, 0.54 * S, 0.60 * S, 0.34 * S);

  ctx.fillStyle = '#ae785a';
  ctx.fillRect(0.18 * S, 0.85 * S, 0.11 * S, 0.12 * S);
  ctx.fillRect(0.71 * S, 0.85 * S, 0.11 * S, 0.12 * S);

  const map = new THREE.CanvasTexture(colC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = a || 1;
  map.flipY = true;

  const bumpMap = new THREE.CanvasTexture(bmpC);
  bumpMap.anisotropy = a || 1;
  bumpMap.flipY = true;

  const roughnessMap = new THREE.CanvasTexture(rghC);
  roughnessMap.anisotropy = a || 1;
  roughnessMap.flipY = true;

  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    map,
    bumpMap,
    bumpScale: 0.0042,
    roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    sheen: 0.14,
    sheenRoughness: 0.74,
    sheenColor: new THREE.Color('#d8a78c'),
    envMapIntensity: 0.42,
  });
}

function createPortraitEyeTexture(anisotropy) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const x = c.getContext('2d');

  // Warm natural sclera
  const sg = x.createRadialGradient(256, 128, 40, 256, 128, 250);
  sg.addColorStop(0, '#e4dad0');
  sg.addColorStop(0.65, '#cbbab0');
  sg.addColorStop(1, '#9c867b');
  x.fillStyle = sg;
  x.fillRect(0, 0, 512, 256);

  // Soft eyelid shadow & lash line at top/bottom so eyes sit naturally in sockets
  const lidAO = x.createLinearGradient(0, 0, 0, 256);
  lidAO.addColorStop(0, 'rgba(22,12,8,0.82)');
  lidAO.addColorStop(0.18, 'rgba(30,16,12,0.34)');
  lidAO.addColorStop(0.50, 'rgba(30,16,12,0.0)');
  lidAO.addColorStop(0.84, 'rgba(36,20,16,0.20)');
  lidAO.addColorStop(1, 'rgba(26,14,10,0.58)');
  x.fillStyle = lidAO;
  x.fillRect(0, 0, 512, 256);

  // Corner caruncle tint
  const cornerAO = x.createLinearGradient(0, 0, 512, 0);
  cornerAO.addColorStop(0, 'rgba(130,72,64,0.55)');
  cornerAO.addColorStop(0.18, 'rgba(130,72,64,0.0)');
  cornerAO.addColorStop(0.82, 'rgba(130,72,64,0.0)');
  cornerAO.addColorStop(1, 'rgba(130,72,64,0.55)');
  x.fillStyle = cornerAO;
  x.fillRect(0, 0, 512, 256);

  // Natural proportioned dark brown iris & pupil looking forward
  x.save();
  x.translate(256, 128);
  x.scale(1.16, 1.0);
  const ir = 108;
  const grad = x.createRadialGradient(0, 0, 22, 0, 0, ir);
  grad.addColorStop(0, '#120a06');
  grad.addColorStop(0.28, '#3b2112');
  grad.addColorStop(0.76, '#24140b');
  grad.addColorStop(0.92, '#100a07');
  grad.addColorStop(1, 'rgba(16,10,7,0.0)');
  x.fillStyle = grad;
  x.beginPath();
  x.arc(0, 0, ir, 0, Math.PI * 2);
  x.fill();

  for (let i = 0; i < 96; i += 1) {
    const ang = (i / 96) * Math.PI * 2;
    const r0 = 34;
    const r1 = 56 + (i % 7) * 6;
    x.strokeStyle = i % 3 === 0 ? 'rgba(175,126,86,0.22)' : 'rgba(12,8,6,0.34)';
    x.lineWidth = 1.4;
    x.beginPath();
    x.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
    x.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
    x.stroke();
  }

  x.fillStyle = '#080606';
  x.beginPath();
  x.arc(0, 0, 44, 0, Math.PI * 2);
  x.fill();

  x.fillStyle = 'rgba(255,250,244,0.78)';
  x.beginPath();
  x.arc(-22, -26, 11, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = 'rgba(255,250,244,0.30)';
  x.beginPath();
  x.arc(24, 20, 5, 0, Math.PI * 2);
  x.fill();
  x.restore();

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy || 1;
  return t;
}

function buildSweptPortraitHair(hairMat) {
  const hairGroup = new THREE.Group();
  hairGroup.name = 'originalPortraitHair';

  // Office Room sculpted 3D swept side-parted hair in head.glb local space (midline X = -0.09, crown Y = 3.97)
  const segU = 72;
  const segV = 30;
  const cx = -0.09;
  const cz = -0.08;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let j = 0; j <= segV; j += 1) {
    const v = j / segV;
    for (let i = 0; i <= segU; i += 1) {
      const u = i / segU;
      const az = (u - 0.5) * Math.PI * 2;
      const sinA = Math.sin(az);
      const cosA = Math.cos(az);

      let perimY;
      if (cosA >= 0) {
        const frontW = Math.pow(cosA, 0.75);
        const partNotch = Math.exp(-Math.pow((sinA + 0.52) / 0.28, 2)) * 0.42;
        const rightSweep = THREE.MathUtils.clamp((sinA + 0.35) * 0.36, -0.08, 0.36);
        const foreheadY = 2.94 + partNotch - rightSweep;
        const sideY = 1.68;
        perimY = THREE.MathUtils.lerp(sideY, foreheadY, frontW);
      } else {
        const backW = Math.pow(-cosA, 0.85);
        perimY = THREE.MathUtils.lerp(1.68, 0.25, backW);
      }

      const crownY = 4.16;
      const yBase = THREE.MathUtils.lerp(crownY, perimY, Math.pow(v, 1.18));
      const sinTheta = Math.sin(Math.min(1, v * 0.95) * Math.PI * 0.54);
      let rx = 1.94 * sinTheta;
      let rz = (cosA > 0 ? 2.34 : 2.18) * sinTheta;

      const edgeTaper = 1 - 0.035 * THREE.MathUtils.smoothstep(v, 0.88, 1.0);
      rx *= edgeTaper;
      rz *= edgeTaper;

      let x = cx + sinA * rx;
      let z = cz + cosA * rz;
      let y = yBase;

      const partDist = Math.abs(x - (-1.02));
      const upperMask = THREE.MathUtils.smoothstep(y, 2.75, 3.65);
      const partGroove = Math.exp(-Math.pow(partDist / 0.22, 2)) * upperMask * 0.14;
      y -= partGroove;

      const rightVol = THREE.MathUtils.smoothstep(x, -0.95, 0.35) * (1 - THREE.MathUtils.smoothstep(x, 0.95, 1.75));
      const topVol = THREE.MathUtils.smoothstep(y, 2.7, 3.85) * (0.6 + 0.4 * Math.max(0, cosA));
      y += rightVol * topVol * 0.26;
      z += rightVol * topVol * Math.max(0, cosA) * 0.14;

      const wave = (Math.sin(az * 7 + v * 4.5) * 0.032 + Math.cos(az * 13 - v * 6.0) * 0.018) * Math.sin(v * Math.PI);
      x += sinA * wave;
      z += cosA * wave;
      y += wave * 0.55;

      positions.push(x, y, z);
      uvs.push(u * 2.4, v * 1.4);

      if (j < segV && i < segU) {
        const a0 = j * (segU + 1) + i;
        const b0 = a0 + 1;
        const c0 = a0 + (segU + 1);
        const d0 = c0 + 1;
        indices.push(a0, c0, b0, b0, c0, d0);
      }
    }
  }

  const baseGeo = new THREE.BufferGeometry();
  baseGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  baseGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  baseGeo.setIndex(indices);
  baseGeo.computeVertexNormals();
  surface(hairGroup, baseGeo, hairMat);

  const sweptLocks = [
    [
      [-1.02, 3.34, 1.56, 0.16, 0.08],
      [-0.45, 3.30, 1.98, 0.28, 0.11],
      [0.24, 3.10, 2.10, 0.30, 0.12],
      [0.92, 2.84, 1.92, 0.26, 0.11],
      [1.46, 2.52, 1.38, 0.20, 0.10],
      [1.64, 2.08, 0.72, 0.14, 0.08],
    ],
    [
      [-1.06, 3.56, 1.24, 0.18, 0.10],
      [-0.36, 3.60, 1.72, 0.32, 0.13],
      [0.42, 3.40, 1.84, 0.34, 0.14],
      [1.14, 3.08, 1.58, 0.28, 0.12],
      [1.62, 2.66, 0.94, 0.20, 0.10],
    ],
    [
      [-1.02, 3.78, 0.76, 0.20, 0.11],
      [-0.26, 3.90, 1.26, 0.36, 0.14],
      [0.58, 3.72, 1.36, 0.36, 0.14],
      [1.30, 3.34, 1.04, 0.28, 0.13],
      [1.70, 2.84, 0.42, 0.20, 0.11],
    ],
    [
      [-0.96, 3.94, 0.16, 0.22, 0.11],
      [-0.14, 4.12, 0.62, 0.38, 0.15],
      [0.72, 3.94, 0.70, 0.36, 0.14],
      [1.42, 3.50, 0.36, 0.28, 0.13],
      [1.72, 2.94, -0.24, 0.20, 0.11],
    ],
    [
      [-0.86, 4.00, -0.48, 0.22, 0.11],
      [-0.04, 4.18, -0.10, 0.38, 0.15],
      [0.82, 3.98, -0.06, 0.34, 0.14],
      [1.48, 3.52, -0.36, 0.26, 0.13],
      [1.68, 2.88, -0.84, 0.19, 0.11],
    ],
    [
      [-0.58, 3.22, 1.92, 0.14, 0.065],
      [0.06, 3.02, 2.14, 0.22, 0.08],
      [0.72, 2.74, 2.02, 0.22, 0.08],
      [1.26, 2.40, 1.56, 0.16, 0.075],
      [1.54, 1.96, 0.96, 0.11, 0.065],
    ],
  ];

  const leftSideLocks = [
    [
      [-1.14, 3.42, 1.28, 0.15, 0.11],
      [-1.58, 3.04, 1.18, 0.22, 0.15],
      [-1.80, 2.48, 0.98, 0.22, 0.15],
      [-1.82, 1.88, 0.76, 0.18, 0.13],
      [-1.72, 1.24, 0.56, 0.11, 0.09],
    ],
    [
      [-1.18, 3.68, 0.64, 0.18, 0.13],
      [-1.66, 3.24, 0.54, 0.24, 0.16],
      [-1.86, 2.60, 0.34, 0.24, 0.16],
      [-1.82, 1.92, 0.18, 0.19, 0.14],
      [-1.68, 1.26, 0.14, 0.12, 0.10],
    ],
    [
      [-1.14, 3.82, -0.06, 0.18, 0.14],
      [-1.66, 3.34, -0.18, 0.25, 0.17],
      [-1.84, 2.64, -0.38, 0.24, 0.16],
      [-1.76, 1.90, -0.48, 0.20, 0.15],
    ],
  ];

  const rightSideLocks = [
    [
      [1.36, 2.74, 1.24, 0.18, 0.12],
      [1.64, 2.24, 0.94, 0.20, 0.14],
      [1.68, 1.68, 0.68, 0.16, 0.12],
      [1.56, 1.16, 0.52, 0.10, 0.08],
    ],
    [
      [1.46, 2.98, 0.58, 0.20, 0.14],
      [1.72, 2.38, 0.34, 0.22, 0.15],
      [1.68, 1.72, 0.16, 0.17, 0.13],
      [1.54, 1.18, 0.12, 0.11, 0.09],
    ],
  ];

  for (const lock of [...sweptLocks, ...leftSideLocks, ...rightSideLocks]) {
    sculpt(hairGroup, lock, hairMat, 18);
  }

  return hairGroup;
}

function addPortraitHead(group, assets, mats, a) {
  const geo = extractPortraitHeadGeometry(assets?.headTemplate);
  if (!geo) return;

  const rig = new THREE.Group();
  rig.name = 'originalPortraitHeadRig';
  rig.position.set(0.004, 1.238, -0.044);

  const head = new THREE.Group();
  head.name = 'originalPortraitHead';
  head.scale.setScalar(0.053);

  const headMat = createPortraitHeadMaterial(assets?.headImg, a);
  const headMesh = surface(head, geo, headMat);
  headMesh.name = 'originalPortraitHeadMesh';

  // Open eyes from eyes.json with clean front-facing orthographic UV projection for centred forward gaze
  if (Array.isArray(assets?.eyesData) && assets.eyesData.length >= 2 && Array.isArray(assets.eyesData[0]?.positions)) {
    const eyeTex = createPortraitEyeTexture(a || 1);
    const eyeMat = new THREE.MeshStandardMaterial({
      map: eyeTex,
      color: new THREE.Color('#ffffff'),
      roughness: 0.16,
      metalness: 0.0,
      envMapIntensity: 0.65,
    });
    const eyeSpecs = [
      { cx: -0.768, cy: 1.746, w: 0.52, h: 0.172 },
      { cx: 0.578, cy: 1.746, w: 0.52, h: 0.172 },
    ];
    assets.eyesData.forEach((eyeSpec, idx) => {
      const eyeGeo = new THREE.BufferGeometry();
      const rawPos = eyeSpec.positions;
      const seatedPos = new Float32Array(rawPos.length);
      const spec = eyeSpecs[idx] || { cx: 0, cy: 1.746, w: 0.52, h: 0.172 };
      const count = rawPos.length / 3;
      const projUv = new Float32Array(count * 2);
      for (let i = 0; i < count; i += 1) {
        const px = rawPos[i * 3];
        const py = rawPos[i * 3 + 1];
        const pz = rawPos[i * 3 + 2] + 0.008;
        seatedPos[i * 3] = px;
        seatedPos[i * 3 + 1] = py;
        seatedPos[i * 3 + 2] = pz;
        projUv[i * 2] = THREE.MathUtils.clamp((px - spec.cx) / spec.w + 0.5, 0.02, 0.98);
        projUv[i * 2 + 1] = THREE.MathUtils.clamp((py - spec.cy) / spec.h + 0.5, 0.02, 0.98);
      }
      eyeGeo.setAttribute('position', new THREE.Float32BufferAttribute(seatedPos, 3));
      eyeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(projUv, 2));
      if (Array.isArray(eyeSpec.indices)) {
        eyeGeo.setIndex(eyeSpec.indices);
      }
      eyeGeo.computeVertexNormals();
      const eyeMesh = new THREE.Mesh(eyeGeo, eyeMat);
      eyeMesh.name = idx === 0 ? 'originalEyeLeft' : 'originalEyeRight';
      head.add(eyeMesh);
    });
  }

  head.add(buildSweptPortraitHair(mats.hairMat));
  rig.add(head);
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
