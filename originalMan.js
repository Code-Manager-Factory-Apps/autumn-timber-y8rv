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
  const hairMat = createHairMaterial('#382417', '#66452e', a || 1);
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

function createPortraitHeadMaterial(headImg, a) {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (headImg && (headImg.naturalWidth || headImg.width)) {
    ctx.drawImage(headImg, 0, 0, size, size);
    const imgData = ctx.getImageData(0, 0, size, size);
    const d = imgData.data;

    // Sample forehead skin tone from the portrait UV map to gently warm/enrich pale
    // areas toward natural medium-brown skin while preserving 100% of portrait facial detail.
    let sr = 0;
    let sg = 0;
    let sb = 0;
    let count = 0;
    for (let y = Math.floor(size * 0.185); y < Math.floor(size * 0.235); y += 2) {
      for (let x = Math.floor(size * 0.40); x < Math.floor(size * 0.60); x += 2) {
        const idx = (y * size + x) * 4;
        sr += d[idx];
        sg += d[idx + 1];
        sb += d[idx + 2];
        count += 1;
      }
    }
    const avgR = Math.max(60, sr / Math.max(1, count));
    const avgG = Math.max(50, sg / Math.max(1, count));
    const avgB = Math.max(45, sb / Math.max(1, count));

    // Target warm medium-brown skin (harmonizes portrait face with neck/arms without washed-out highlights)
    const targetR = 172;
    const targetG = 118;
    const targetB = 86;
    const rRatio = THREE.MathUtils.clamp(targetR / avgR, 0.66, 1.02);
    const gRatio = THREE.MathUtils.clamp(targetG / avgG, 0.62, 0.98);
    const bRatio = THREE.MathUtils.clamp(targetB / avgB, 0.56, 0.94);

    for (let y = 0; y < size; y += 1) {
      const ny = y / size;
      for (let x = 0; x < size; x += 1) {
        const nx = x / size;
        const idx = (y * size + x) * 4;
        const r = d[idx];
        const g = d[idx + 1];
        const b = d[idx + 2];
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

        // Gently warm skin pixels; leave dark eyebrows, beard hair, lashes & scalp hair rich & crisp
        const skinWeight = THREE.MathUtils.smoothstep(lum, 0.22, 0.54);
        const inFace = Math.hypot((nx - 0.5) / 0.185, (ny - 0.37) / 0.215);
        const blend = THREE.MathUtils.lerp(0.72, 0.90, THREE.MathUtils.smoothstep(inFace, 0.82, 1.18));
        const w = skinWeight * blend;

        let nr = THREE.MathUtils.lerp(r, r * rRatio, w);
        let ng = THREE.MathUtils.lerp(g, g * gRatio, w);
        let nb = THREE.MathUtils.lerp(b, b * bRatio, w);

        // Enrich the portrait's real beard & moustache pixels into a thick, full dark brown beard
        // without painting over the lips or adding detached geometry
        if (ny > 0.36 && ny < 0.585 && nx > 0.31 && nx < 0.69) {
          const ax = Math.abs(nx - 0.5);
          const lipDist = Math.hypot((nx - 0.5) * 11.0, (ny - 0.466) * 34.0);
          const mouthClear = THREE.MathUtils.smoothstep(lipDist, 0.85, 1.25);
          // Follow the portrait's actual dark beard/stubble pixels (low luminance) + lower jaw/chin fullness
          const portraitHair = THREE.MathUtils.clamp((0.64 - lum) * 2.2, 0, 1);
          const jawArcY = 0.405 + Math.pow(ax / 0.17, 1.5) * 0.01 - ax * 0.22;
          const inJaw = THREE.MathUtils.smoothstep(ny, jawArcY, jawArcY + 0.04)
            * (1 - THREE.MathUtils.smoothstep(ny, 0.545, 0.585))
            * (1 - THREE.MathUtils.smoothstep(ax, 0.145, 0.185));
          const inStache = Math.exp(-Math.pow((ny - 0.440) / 0.015, 2))
            * Math.exp(-Math.pow(ax / 0.064, 2));
          const hairGrain = 0.82 + 0.18 * Math.sin(x * 1.7 + y * 0.9) * Math.cos(x * 0.6 - y * 1.8);
          const beardStrength = THREE.MathUtils.clamp(
            Math.max(portraitHair * 0.78, inJaw * 0.68, inStache * 0.72) * mouthClear,
            0,
            0.84,
          );
          if (beardStrength > 0.02) {
            nr = THREE.MathUtils.lerp(nr, 36 * hairGrain, beardStrength);
            ng = THREE.MathUtils.lerp(ng, 24 * hairGrain, beardStrength);
            nb = THREE.MathUtils.lerp(nb, 18 * hairGrain, beardStrength);
          }
        }

        d[idx] = THREE.MathUtils.clamp(nr, 0, 255);
        d[idx + 1] = THREE.MathUtils.clamp(ng, 0, 255);
        d[idx + 2] = THREE.MathUtils.clamp(nb, 0, 255);
      }
    }
    ctx.putImageData(imgData, 0, 0);
  } else {
    ctx.fillStyle = '#b47d5e';
    ctx.fillRect(0, 0, size, size);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = a || 1;
  map.flipY = true;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d');
  const bImg = bCtx.createImageData(256, 256);
  for (let i = 0; i < bImg.data.length; i += 4) {
    const n = 122 + ((Math.sin(i * 0.13) * 43758.5453) % 1) * 14;
    bImg.data[i] = n;
    bImg.data[i + 1] = n;
    bImg.data[i + 2] = n;
    bImg.data[i + 3] = 255;
  }
  bCtx.putImageData(bImg, 0, 0);
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = a || 1;

  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    map,
    bumpMap,
    bumpScale: 0.0014,
    roughness: 0.74,
    metalness: 0.0,
    sheen: 0.14,
    sheenRoughness: 0.76,
    sheenColor: new THREE.Color('#d8a78c'),
    envMapIntensity: 0.38,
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
  const g = new THREE.Group();
  g.name = 'originalPortraitHair';

  // Close-fitting crown/rear base hugging the skull behind the front hairline
  const baseGeo = new THREE.SphereGeometry(0.094, 28, 22, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const baseMesh = surface(g, baseGeo, hairMat);
  baseMesh.scale.set(0.98, 0.93, 1.07);
  baseMesh.position.set(-0.005, 0.114, -0.012);
  baseMesh.rotation.x = -0.32;

  // Sleek, natural short side-swept dark brown locks hugging the head closely
  // (parted on his right / viewer's left +X, sweeping diagonally across forehead to -X)
  const sweptLocks = [
    // Front swept fringe across upper forehead
    [
      [0.068, 0.144, 0.066, 0.012, 0.0075],
      [0.032, 0.158, 0.094, 0.022, 0.0095],
      [-0.018, 0.154, 0.102, 0.024, 0.0095],
      [-0.066, 0.140, 0.086, 0.018, 0.009],
      [-0.092, 0.118, 0.048, 0.013, 0.010],
    ],
    // Mid-front diagonal sweep overlapping smoothly
    [
      [0.072, 0.160, 0.036, 0.015, 0.0085],
      [0.024, 0.178, 0.068, 0.025, 0.0105],
      [-0.028, 0.174, 0.074, 0.026, 0.0105],
      [-0.078, 0.154, 0.052, 0.019, 0.010],
      [-0.096, 0.122, 0.014, 0.013, 0.011],
    ],
    // Upper crown swept layer
    [
      [0.066, 0.174, -0.004, 0.018, 0.0095],
      [0.012, 0.194, 0.030, 0.027, 0.0115],
      [-0.042, 0.188, 0.036, 0.026, 0.011],
      [-0.086, 0.164, 0.010, 0.019, 0.011],
      [-0.096, 0.124, -0.026, 0.014, 0.011],
    ],
    // Crown-back layer
    [
      [0.054, 0.178, -0.046, 0.020, 0.010],
      [0.000, 0.196, -0.014, 0.028, 0.0115],
      [-0.052, 0.188, -0.010, 0.025, 0.011],
      [-0.088, 0.158, -0.036, 0.018, 0.011],
    ],
    // Rear crown sweep
    [
      [0.044, 0.168, -0.080, 0.022, 0.011],
      [-0.006, 0.186, -0.056, 0.028, 0.012],
      [-0.056, 0.172, -0.056, 0.024, 0.011],
      [-0.084, 0.136, -0.066, 0.018, 0.011],
    ],
    // Right temple (+X, viewer's left) neatly tapered down toward ear/sideburn
    [
      [0.056, 0.162, 0.056, 0.013, 0.009],
      [0.080, 0.144, 0.036, 0.015, 0.013],
      [0.089, 0.114, 0.012, 0.013, 0.017],
      [0.086, 0.082, 0.008, 0.009, 0.014],
    ],
    // Left temple (-X, viewer's right) fuller swept side lock framing ear/sideburn
    [
      [-0.058, 0.156, 0.070, 0.014, 0.0095],
      [-0.086, 0.134, 0.048, 0.016, 0.015],
      [-0.097, 0.104, 0.016, 0.014, 0.019],
      [-0.092, 0.074, 0.008, 0.009, 0.014],
    ],
    // Back/nape tapered layers
    [
      [-0.072, 0.128, -0.080, 0.022, 0.014],
      [-0.006, 0.140, -0.099, 0.032, 0.015],
      [0.062, 0.128, -0.080, 0.022, 0.014],
    ],
    [
      [-0.060, 0.082, -0.086, 0.018, 0.013],
      [-0.006, 0.088, -0.099, 0.028, 0.014],
      [0.050, 0.082, -0.086, 0.018, 0.013],
    ],
  ];

  sweptLocks.forEach((sections) => {
    sculpt(g, sections, hairMat, 14);
  });

  return g;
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

  // Open eyes from eyes.json at their exact authored eye-socket positions (+0.012 Z to clear lids cleanly)
  if (Array.isArray(assets?.eyesData) && assets.eyesData.length >= 2 && Array.isArray(assets.eyesData[0]?.positions)) {
    const eyeTex = createPortraitEyeTexture(a || 1);
    const eyeMat = new THREE.MeshStandardMaterial({
      map: eyeTex,
      color: new THREE.Color('#ffffff'),
      roughness: 0.16,
      metalness: 0.0,
      envMapIntensity: 0.65,
    });
    assets.eyesData.forEach((eyeSpec, idx) => {
      const eyeGeo = new THREE.BufferGeometry();
      const rawPos = eyeSpec.positions;
      const seatedPos = new Float32Array(rawPos.length);
      for (let i = 0; i < rawPos.length; i += 3) {
        seatedPos[i] = rawPos[i];
        seatedPos[i + 1] = rawPos[i + 1];
        seatedPos[i + 2] = rawPos[i + 2] + 0.012;
      }
      eyeGeo.setAttribute('position', new THREE.Float32BufferAttribute(seatedPos, 3));
      if (Array.isArray(eyeSpec.uv)) {
        eyeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(eyeSpec.uv, 2));
      }
      if (Array.isArray(eyeSpec.indices)) {
        eyeGeo.setIndex(eyeSpec.indices);
      }
      eyeGeo.computeVertexNormals();
      const eyeMesh = new THREE.Mesh(eyeGeo, eyeMat);
      eyeMesh.name = idx === 0 ? 'originalEyeLeft' : 'originalEyeRight';
      head.add(eyeMesh);
    });
  }

  rig.add(head);
  rig.add(buildSweptPortraitHair(mats.hairMat));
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
