import * as THREE from 'three';
import {
  createSkinMaps,
  createHairMaps,
  createEyeTexture,
  createRefinedHeadMaps,
  createFabricMaps,
} from './textures.js';

const _v0 = new THREE.Vector3();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _fwd = new THREE.Vector3(0, 0, 1);

function toVec3(v, fallback = [0, 0, 0]) {
  if (!v) return new THREE.Vector3(fallback[0], fallback[1], fallback[2]);
  if (v.isVector3) return v.clone();
  if (Array.isArray(v)) return new THREE.Vector3(v[0] ?? 0, v[1] ?? 0, v[2] ?? 0);
  return new THREE.Vector3(v.x ?? 0, v.y ?? 0, v.z ?? 0);
}

/**
 * Adds a shadow-casting mesh to group `g` and returns it.
 */
export function surface(g, geo, mat) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (g) g.add(mesh);
  return mesh;
}

/**
 * Creates a scaled ellipsoid mesh at center `c` with radii `r`.
 */
export function oval(g, mat, c, r) {
  const geo = new THREE.SphereGeometry(1, 22, 16);
  const mesh = surface(g, geo, mat);
  const center = toVec3(c);
  mesh.position.copy(center);
  if (typeof r === 'number') {
    mesh.scale.set(r, r, r);
  } else if (Array.isArray(r)) {
    mesh.scale.set(r[0] ?? 1, r[1] ?? r[0] ?? 1, r[2] ?? r[0] ?? 1);
  } else if (r && typeof r === 'object') {
    mesh.scale.set(r.x ?? 1, r.y ?? 1, r.z ?? 1);
  }
  return mesh;
}

function parseSection(s) {
  if (Array.isArray(s)) {
    if (s[0] && typeof s[0] === 'object') {
      const p = toVec3(s[0]);
      return {
        p,
        rx: s[1] ?? 0.05,
        rz: s[2] ?? s[1] ?? 0.05,
      };
    }
    return {
      p: new THREE.Vector3(s[0] ?? 0, s[1] ?? 0, s[2] ?? 0),
      rx: s[3] ?? 0.05,
      rz: s[4] ?? s[3] ?? 0.05,
    };
  }
  const p = toVec3(s.c || s.pos || s.p || [s.x ?? 0, s.y ?? 0, s.z ?? 0]);
  const rx = s.rx ?? s.r ?? 0.05;
  const rz = s.rz ?? s.r ?? rx;
  return { p, rx, rz };
}

/**
 * Spline-lofts a smooth anatomical tube/limb/torso through cross-sections `sec`.
 * Each section can be [x, y, z, rx, rz] or { c, rx, rz }.
 */
export function sculpt(g, sec, mat, n = 24) {
  if (!sec || sec.length < 2) return null;
  const parsed = sec.map(parseSection);
  const segs = Math.max(8, n | 0);

  // Subdivide along a Catmull-Rom spine for smooth organic contours
  const sub = parsed.length < 8 ? 3 : parsed.length < 16 ? 2 : 1;
  const pts = parsed.map((s) => s.p);
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.45);
  const ringCount = (parsed.length - 1) * sub + 1;

  const rings = [];
  for (let i = 0; i < ringCount; i++) {
    const t = i / (ringCount - 1);
    const p = curve.getPoint(t);
    const fIdx = t * (parsed.length - 1);
    const i0 = Math.min(parsed.length - 2, Math.floor(fIdx));
    const frac = fIdx - i0;
    const smoothFrac = frac * frac * (3 - 2 * frac);
    const rx = THREE.MathUtils.lerp(parsed[i0].rx, parsed[i0 + 1].rx, smoothFrac);
    const rz = THREE.MathUtils.lerp(parsed[i0].rz, parsed[i0 + 1].rz, smoothFrac);
    rings.push({ p, rx: Math.max(0.001, rx), rz: Math.max(0.001, rz), t });
  }

  // Parallel-transport frame initialized so rx aligns with lateral X and rz with depth Z
  const tangents = rings.map((_, i) => {
    const prev = rings[Math.max(0, i - 1)].p;
    const next = rings[Math.min(rings.length - 1, i + 1)].p;
    const dir = _v0.subVectors(next, prev);
    if (dir.lengthSq() < 1e-10) return _up.clone();
    return dir.normalize().clone();
  });

  const t0 = tangents[0];
  let bAxis = new THREE.Vector3(1, 0, 0);
  if (Math.abs(t0.dot(bAxis)) > 0.92) {
    bAxis.set(0, 0, 1);
  }
  bAxis.addScaledVector(t0, -t0.dot(bAxis)).normalize();
  let nAxis = new THREE.Vector3().crossVectors(t0, bAxis).normalize();

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i < rings.length; i++) {
    const ring = rings[i];
    const ti = tangents[i];
    if (i > 0) {
      const prevT = tangents[i - 1];
      const rotAxis = _v1.crossVectors(prevT, ti);
      const sinA = rotAxis.length();
      if (sinA > 1e-6) {
        rotAxis.divideScalar(sinA);
        const angle = Math.atan2(sinA, THREE.MathUtils.clamp(prevT.dot(ti), -1, 1));
        bAxis.applyAxisAngle(rotAxis, angle).normalize();
      }
      bAxis.addScaledVector(ti, -ti.dot(bAxis)).normalize();
      nAxis.crossVectors(ti, bAxis).normalize();
    }

    for (let j = 0; j <= segs; j++) {
      const u = j / segs;
      const theta = u * Math.PI * 2;
      const cx = Math.cos(theta) * ring.rx;
      const cz = Math.sin(theta) * ring.rz;
      const vx = ring.p.x + bAxis.x * cx + nAxis.x * cz;
      const vy = ring.p.y + bAxis.y * cx + nAxis.y * cz;
      const vz = ring.p.z + bAxis.z * cx + nAxis.z * cz;
      positions.push(vx, vy, vz);
      uvs.push(u, ring.t);
    }
  }

  const stride = segs + 1;
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  // Watertight end caps (outward-facing winding)
  const startCapIdx = positions.length / 3;
  positions.push(rings[0].p.x, rings[0].p.y, rings[0].p.z);
  uvs.push(0.5, 0);
  for (let j = 0; j < segs; j++) {
    indices.push(startCapIdx, j + 1, j);
  }

  const endRingBase = (rings.length - 1) * stride;
  const endCapIdx = positions.length / 3;
  const lastP = rings[rings.length - 1].p;
  positions.push(lastP.x, lastP.y, lastP.z);
  uvs.push(0.5, 1);
  for (let j = 0; j < segs; j++) {
    indices.push(endCapIdx, endRingBase + j, endRingBase + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return surface(g, geo, mat);
}

/**
 * Physical skin material with subtle sheen and micro-pore maps.
 */
export function createSkinMaterial(hex = '#b67d57', a = 4) {
  let maps = {};
  try {
    maps = createSkinMaps(a) || {};
  } catch {
    maps = {};
  }
  const baseCol = new THREE.Color(hex);
  const sheenCol = baseCol.clone().lerp(new THREE.Color('#f2c8b2'), 0.35);
  return new THREE.MeshPhysicalMaterial({
    color: baseCol,
    roughness: 0.82,
    metalness: 0.0,
    sheen: 0.16,
    sheenRoughness: 0.78,
    sheenColor: sheenCol,
    clearcoat: 0.0,
    envMapIntensity: 0.42,
    map: maps.map || null,
    normalMap: maps.normalMap || null,
    bumpMap: maps.bumpMap || null,
    bumpScale: maps.bumpMap ? 0.0014 : 0,
    roughnessMap: maps.roughnessMap || null,
  });
}

/**
 * Natural fingernail material with subtle satin sheen.
 */
export function createNailMaterial(hex = '#d9b5a6') {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(hex),
    roughness: 0.38,
    metalness: 0.0,
    clearcoat: 0.22,
    clearcoatRoughness: 0.35,
  });
}

/**
 * Woven fabric material backed by procedural fabric maps.
 */
export function createFabricMaterial(hex = '#2a3548', weave = 'plain', a = 4) {
  let maps = {};
  try {
    maps = createFabricMaps(hex, weave, a) || {};
  } catch {
    maps = {};
  }
  const baseCol = new THREE.Color(hex);
  const sheenCol = baseCol.clone().lerp(new THREE.Color('#ffffff'), 0.24);
  return new THREE.MeshPhysicalMaterial({
    color: maps.map ? new THREE.Color('#ffffff') : baseCol,
    roughness: 0.85,
    metalness: 0.0,
    sheen: 0.34,
    sheenRoughness: 0.78,
    sheenColor: sheenCol,
    map: maps.map || null,
    normalMap: maps.normalMap || null,
    bumpMap: maps.bumpMap || null,
    bumpScale: maps.bumpMap ? 0.003 : 0,
    roughnessMap: maps.roughnessMap || null,
  });
}

/**
 * Anisotropic-feel hair material with colored sheen.
 */
export function createHairMaterial(hex = '#1c1816', sheen = '#4a3d35', a = 4) {
  let maps = {};
  try {
    maps = createHairMaps(a) || {};
  } catch {
    maps = {};
  }
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(hex),
    roughness: 0.72,
    metalness: 0.0,
    sheen: 0.35,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color(sheen || hex),
    map: maps.map || null,
    normalMap: maps.normalMap || null,
    bumpMap: maps.bumpMap || null,
    bumpScale: maps.bumpMap ? 0.004 : 0,
    roughnessMap: maps.roughnessMap || null,
  });
}

/**
 * Creates UV-aligned multi-skin-tone head color, bump, and roughness textures
 * from a base head image (`img`) and persona options (`opts`).
 */
export function createPersonaHeadMaps(img, opts = {}, a = 4) {
  const size = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const ctx = colCanvas.getContext('2d');

  // Start from refined head maps if available, or draw img directly
  let baseMaps = null;
  if (img) {
    try {
      baseMaps = createRefinedHeadMaps(img, a);
    } catch {
      baseMaps = null;
    }
  }

  const targetSkin = new THREE.Color(opts.skinHex || opts.skinColor || '#c88e6b');
  const hairCol = new THREE.Color(opts.hairHex || '#1e1815');
  const beardMode = opts.beard || (opts.gender === 'female' ? 'none' : (opts.stubble ? 'stubble' : 'none'));

  if (img && (img.width || img.videoWidth || img.naturalWidth)) {
    ctx.drawImage(img, 0, 0, size, size);
    const imgData = ctx.getImageData(0, 0, size, size);
    const d = imgData.data;

    // Sample ONLY pure uncontaminated forehead & nose-bridge skin (excludes hair, brows, eyes, beard)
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
        count++;
      }
    }
    const avgR = Math.max(60, sr / Math.max(1, count));
    const avgG = Math.max(50, sg / Math.max(1, count));
    const avgB = Math.max(45, sb / Math.max(1, count));

    // Convert linear Three.Color back to sRGB 0..255 so canvas color matches CSS/skinHex accurately
    const srgbSkin = targetSkin.clone().convertLinearToSRGB();
    const tr = srgbSkin.r * 255;
    const tg = srgbSkin.g * 255;
    const tb = srgbSkin.b * 255;

    const srgbHair = hairCol.clone().convertLinearToSRGB();
    const hr = srgbHair.r * 255;
    const hg = srgbHair.g * 255;
    const hb = srgbHair.b * 255;

    const rRatio = THREE.MathUtils.clamp(tr / avgR, 0.32, 1.35);
    const gRatio = THREE.MathUtils.clamp(tg / avgG, 0.32, 1.35);
    const bRatio = THREE.MathUtils.clamp(tb / avgB, 0.32, 1.35);

    const lipTint = opts.lipTint ?? (opts.gender === 'female' ? 0.28 : 0.12);
    const warmth = opts.warmth ?? 0.0;

    for (let y = 0; y < size; y++) {
      const ny = y / size;
      for (let x = 0; x < size; x++) {
        const nx = x / size;
        const idx = (y * size + x) * 4;
        const r = d[idx];
        const g = d[idx + 1];
        const b = d[idx + 2];
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

        // Detect scalp hair area in UV map (top/sides) and tint it to persona hair color
        const inFaceOval = Math.hypot((nx - 0.5) / 0.19, (ny - 0.38) / 0.22) < 1.05;
        const isScalpHair = !inFaceOval && ny < 0.66 && lum < 0.42;

        let nr;
        let ng;
        let nb;
        if (isScalpHair) {
          const shade = THREE.MathUtils.clamp(lum / 0.24, 0.45, 1.25);
          nr = hr * shade;
          ng = hg * shade;
          nb = hb * shade;
        } else {
          // Preserve dark brows/lashes/creases while shifting skin tones cleanly
          const skinWeight = THREE.MathUtils.smoothstep(lum, 0.18, 0.52);
          nr = THREE.MathUtils.lerp(r * 0.85, r * rRatio, skinWeight);
          ng = THREE.MathUtils.lerp(g * 0.85, g * gRatio, skinWeight);
          nb = THREE.MathUtils.lerp(b * 0.85, b * bRatio, skinWeight);
        }

        // Remove painted beard/stubble on lower face for 'none' personas while preserving gentle jaw shading
        if (beardMode === 'none' && ny > 0.34 && ny < 0.60 && nx > 0.30 && nx < 0.70) {
          const lipDist = Math.hypot((nx - 0.5) * 9.5, (ny - 0.468) * 28.0);
          if (lipDist > 0.95) {
            const beardFade = THREE.MathUtils.smoothstep(ny, 0.34, 0.41)
              * (1 - THREE.MathUtils.smoothstep(ny, 0.55, 0.60))
              * (1 - THREE.MathUtils.smoothstep(Math.abs(nx - 0.5), 0.15, 0.21))
              * THREE.MathUtils.smoothstep(lipDist, 0.95, 1.38);
            const darkness = THREE.MathUtils.clamp((0.68 - lum) * 2.4, 0, 1);
            const cleanAmt = THREE.MathUtils.clamp(beardFade * darkness * 0.94, 0, 0.94);
            // Subtle natural chin/jaw contour instead of flat fill
            const jawShade = 0.93 - Math.abs(nx - 0.5) * 0.22 - Math.max(0, ny - 0.48) * 0.35;
            nr = THREE.MathUtils.lerp(nr, tr * jawShade, cleanAmt);
            ng = THREE.MathUtils.lerp(ng, tg * jawShade * 0.98, cleanAmt);
            nb = THREE.MathUtils.lerp(nb, tb * jawShade * 0.96, cleanAmt);
          }
        }

        // Rich, well-aligned full black-brown beard & moustache (Original Man portrait)
        if (beardMode === 'full' && ny > 0.34 && ny < 0.59 && nx > 0.30 && nx < 0.70) {
          const ax = Math.abs(nx - 0.5);
          const lipDist = Math.hypot((nx - 0.5) * 10.5, (ny - 0.468) * 32.0);
          // Smooth horseshoe jaw + lower-cheek + chin beard + natural moustache
          const jawArcY = 0.392 + Math.pow(ax / 0.18, 1.5) * 0.015 - ax * 0.24;
          const inJawBeard = THREE.MathUtils.smoothstep(ny, jawArcY, jawArcY + 0.045)
            * (1 - THREE.MathUtils.smoothstep(ny, 0.555, 0.59))
            * (1 - THREE.MathUtils.smoothstep(ax, 0.155, 0.195));
          const inMoustache = Math.exp(-Math.pow((ny - 0.438) / 0.017, 2))
            * Math.exp(-Math.pow(ax / 0.068, 2));
          const inSoulPatch = Math.exp(-Math.pow((ny - 0.495) / 0.018, 2))
            * Math.exp(-Math.pow(ax / 0.026, 2));
          const mouthClear = THREE.MathUtils.smoothstep(lipDist, 0.85, 1.25);
          const hairNoise = 0.86 + 0.14 * Math.sin(x * 1.9 + y * 0.7) * Math.cos(x * 0.5 - y * 2.1);
          const beardMask = THREE.MathUtils.clamp(
            Math.max(inJawBeard * 0.86, inMoustache * 0.82, inSoulPatch * 0.65) * mouthClear,
            0,
            0.88
          );
          if (beardMask > 0.02) {
            const br = (hr * 0.75 + 10) * hairNoise;
            const bg = (hg * 0.75 + 8) * hairNoise;
            const bb = (hb * 0.75 + 8) * hairNoise;
            nr = THREE.MathUtils.lerp(nr, br, beardMask);
            ng = THREE.MathUtils.lerp(ng, bg, beardMask);
            nb = THREE.MathUtils.lerp(nb, bb, beardMask);
          }
        } else if (beardMode === 'stubble' && ny > 0.40 && ny < 0.58 && nx > 0.33 && nx < 0.67) {
          const ax = Math.abs(nx - 0.5);
          const lipDist = Math.hypot((nx - 0.5) * 10.0, (ny - 0.468) * 30.0);
          const stubMask = THREE.MathUtils.smoothstep(ny, 0.41, 0.45)
            * (1 - THREE.MathUtils.smoothstep(ny, 0.54, 0.58))
            * (1 - THREE.MathUtils.smoothstep(ax, 0.13, 0.17))
            * THREE.MathUtils.smoothstep(lipDist, 0.9, 1.3);
          const grain = 0.75 + 0.25 * Math.sin(x * 2.3 + y * 1.7);
          const amt = stubMask * 0.34 * grain;
          nr = THREE.MathUtils.lerp(nr, hr * 0.9 + 14, amt);
          ng = THREE.MathUtils.lerp(ng, hg * 0.9 + 12, amt);
          nb = THREE.MathUtils.lerp(nb, hb * 0.9 + 12, amt);
        }

        // Natural arched eyebrows aligned to head-color.jpg brow region (ny ~ 0.258)
        const browL = Math.hypot((nx - 0.418) / 0.044, (ny - (0.258 - (nx - 0.418) * 0.14)) / 0.011);
        const browR = Math.hypot((nx - 0.582) / 0.044, (ny - (0.258 + (nx - 0.582) * 0.14)) / 0.011);
        const browMask = Math.max(0, 1 - browL) + Math.max(0, 1 - browR);
        if (browMask > 0) {
          const bAmt = THREE.MathUtils.clamp(browMask * (opts.gender === 'female' ? 0.52 : 0.65), 0, 0.72);
          nr = THREE.MathUtils.lerp(nr, hr * 0.85 + 8, bAmt);
          ng = THREE.MathUtils.lerp(ng, hg * 0.85 + 6, bAmt);
          nb = THREE.MathUtils.lerp(nb, hb * 0.85 + 6, bAmt);
        }

        // Subtle upper-eyelid crease & lash line definition (prevents blank doll eyes)
        const lashL = Math.hypot((nx - 0.422) / 0.036, (ny - 0.285) / 0.008);
        const lashR = Math.hypot((nx - 0.578) / 0.036, (ny - 0.285) / 0.008);
        const lashMask = Math.max(0, 1 - lashL) + Math.max(0, 1 - lashR);
        if (lashMask > 0) {
          const lAmt = THREE.MathUtils.clamp(lashMask * 0.45, 0, 0.52);
          nr = THREE.MathUtils.lerp(nr, 24, lAmt);
          ng = THREE.MathUtils.lerp(ng, 18, lAmt);
          nb = THREE.MathUtils.lerp(nb, 16, lAmt);
        }

        // Subtle rosy cheek warmth on actual cheeks (ny ~ 0.365)
        const cheekDistL = Math.hypot((nx - 0.38) * 1.6, (ny - 0.365) * 2.2);
        const cheekDistR = Math.hypot((nx - 0.62) * 1.6, (ny - 0.365) * 2.2);
        const cheekMask =
          Math.max(0, 1 - cheekDistL * 4.5) + Math.max(0, 1 - cheekDistR * 4.5);
        if (cheekMask > 0) {
          const cAmt = Math.min(0.16, cheekMask * (0.06 + lipTint * 0.22));
          nr += 22 * cAmt;
          ng -= 6 * cAmt;
          nb -= 8 * cAmt;
        }

        // Natural lip tint & gentle lip-line contour around UV mouth region (ny ~ 0.468)
        const mouthDist = Math.hypot((nx - 0.5) * 9.0, (ny - 0.468) * 28.0);
        if (mouthDist < 1) {
          const mAmt = (1 - mouthDist) * lipTint;
          const lipTargetR = Math.min(255, tr * 0.94 + 28);
          const lipTargetG = tg * 0.66;
          const lipTargetB = tb * 0.68;
          nr = THREE.MathUtils.lerp(nr, lipTargetR, mAmt);
          ng = THREE.MathUtils.lerp(ng, lipTargetG, mAmt);
          nb = THREE.MathUtils.lerp(nb, lipTargetB, mAmt);
        }

        if (warmth !== 0) {
          nr += warmth * 12;
          nb -= warmth * 8;
        }

        d[idx] = THREE.MathUtils.clamp(nr, 0, 255);
        d[idx + 1] = THREE.MathUtils.clamp(ng, 0, 255);
        d[idx + 2] = THREE.MathUtils.clamp(nb, 0, 255);
      }
    }
    ctx.putImageData(imgData, 0, 0);
  } else {
    ctx.fillStyle = `#${targetSkin.getHexString()}`;
    ctx.fillRect(0, 0, size, size);
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = a;
  map.flipY = false;

  // Micro-pore bump & roughness maps
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d');
  const bImg = bCtx.createImageData(256, 256);
  for (let i = 0; i < bImg.data.length; i += 4) {
    const n = 120 + ((Math.sin(i * 0.13) * 43758.5453) % 1) * 18;
    bImg.data[i] = n;
    bImg.data[i + 1] = n;
    bImg.data[i + 2] = n;
    bImg.data[i + 3] = 255;
  }
  bCtx.putImageData(bImg, 0, 0);
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = a;

  const roughMap = baseMaps?.roughnessMap || null;

  return { map, bumpMap, roughnessMap: roughMap };
}

function extractHeadGeometry(headTemplate) {
  if (!headTemplate) return new THREE.SphereGeometry(0.105, 32, 24);
  if (headTemplate.isBufferGeometry) return headTemplate.clone();
  if (headTemplate.isMesh && headTemplate.geometry) return headTemplate.geometry.clone();
  let found = null;
  if (typeof headTemplate.traverse === 'function') {
    headTemplate.traverse((child) => {
      if (!found && child.isMesh && child.geometry) {
        found = child.geometry.clone();
      }
    });
  }
  return found || new THREE.SphereGeometry(0.105, 32, 24);
}

function parseEyesData(eyesData, bbox) {
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  bbox.getSize(size);
  bbox.getCenter(center);

  const defaultR = Math.max(0.011, size.x * 0.068);
  const fallback = {
    left: new THREE.Vector3(
      center.x - size.x * 0.195,
      center.y + size.y * 0.055,
      center.z + size.z * 0.365
    ),
    right: new THREE.Vector3(
      center.x + size.x * 0.195,
      center.y + size.y * 0.055,
      center.z + size.z * 0.365
    ),
    radius: defaultR,
  };

  if (!eyesData) return fallback;
  const r = eyesData.radius || eyesData.r || defaultR;
  if (eyesData.left && eyesData.right) {
    return {
      left: toVec3(eyesData.left),
      right: toVec3(eyesData.right),
      radius: r,
    };
  }
  if (eyesData.leftEye && eyesData.rightEye) {
    return {
      left: toVec3(eyesData.leftEye),
      right: toVec3(eyesData.rightEye),
      radius: r,
    };
  }
  if (Array.isArray(eyesData) && eyesData.length >= 2) {
    return {
      left: toVec3(eyesData[0]),
      right: toVec3(eyesData[1]),
      radius: r,
    };
  }
  return fallback;
}

/**
 * Clones `assets.headTemplate`, applies anatomical vertex morphing,
 * applies multi-skin-tone UV textures, and inserts glossy corneas/eyes.
 */
export function buildMorphedHead(assets = {}, opts = {}, a = 4) {
  const headGroup = new THREE.Group();
  const geo = extractHeadGeometry(assets.headTemplate);
  geo.computeBoundingBox();

  const bbox = geo.boundingBox;
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  bbox.getSize(size);
  bbox.getCenter(center);

  const isFemale = opts.gender === 'female';
  const jawWidth = opts.jawWidth ?? (isFemale ? 0.91 : 1.04);
  const cheekbone = opts.cheekbone ?? (isFemale ? 0.035 : 0.015);
  const chinLength = opts.chinLength ?? (isFemale ? -0.018 : 0.018);
  const noseWidth = opts.noseWidth ?? (isFemale ? -0.025 : 0.02);
  const browRidge = opts.browRidge ?? (isFemale ? -0.02 : 0.025);
  const smile = opts.smile ?? 0.015;
  const faceWidth = opts.faceWidth ?? 1.0;

  // Trim LeePerrySmith shoulder/bust triangles below the neck base (y < -1.35)
  // so bare bust geometry never pokes through tailored shirts or blazers.
  const posAttr = geo.attributes.position;
  if (geo.index && bbox.min.y < -2.0 && bbox.max.y > 2.5) {
    const idx = geo.index.array;
    const kept = [];
    for (let i = 0; i < idx.length; i += 3) {
      const a0 = idx[i];
      const b0 = idx[i + 1];
      const c0 = idx[i + 2];
      if (posAttr.getY(a0) >= -1.35 && posAttr.getY(b0) >= -1.35 && posAttr.getY(c0) >= -1.35) {
        kept.push(a0, b0, c0);
      }
    }
    if (kept.length > 0) {
      geo.setIndex(kept);
    }
  }

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const nx = (x - center.x) / Math.max(1e-4, size.x * 0.5);
    const ny = (y - center.y) / Math.max(1e-4, size.y * 0.5);
    const nz = (z - center.z) / Math.max(1e-4, size.z * 0.5);

    // Overall face width
    x = center.x + (x - center.x) * faceWidth;

    // Jawline taper/widening (lower front-sides)
    if (ny < -0.1 && nz > -0.2) {
      const jawW = Math.exp(-Math.pow((ny + 0.48) / 0.35, 2)) * THREE.MathUtils.smoothstep(nz, -0.2, 0.45);
      x = center.x + (x - center.x) * THREE.MathUtils.lerp(1, jawWidth, jawW);
    }

    // Cheekbone projection
    if (Math.abs(nx) > 0.25 && ny > -0.15 && ny < 0.25 && nz > 0.15) {
      const cw =
        Math.exp(-Math.pow((ny - 0.04) / 0.18, 2)) *
        Math.exp(-Math.pow((Math.abs(nx) - 0.52) / 0.26, 2));
      x += Math.sign(nx) * size.x * cheekbone * 0.35 * cw;
      z += size.z * cheekbone * 0.25 * cw;
    }

    // Chin length
    if (ny < -0.45 && Math.abs(nx) < 0.42 && nz > 0.2) {
      const chW = Math.exp(-Math.pow(nx / 0.28, 2)) * THREE.MathUtils.smoothstep(ny, -0.45, -0.85);
      y += size.y * chinLength * chW;
    }

    // Nose width
    if (Math.abs(nx) < 0.22 && ny > -0.22 && ny < 0.12 && nz > 0.55) {
      const nw = Math.exp(-Math.pow((ny + 0.06) / 0.16, 2));
      x = center.x + (x - center.x) * THREE.MathUtils.lerp(1, 1 + noseWidth * 2.2, nw);
    }

    // Brow ridge
    if (ny > 0.12 && ny < 0.34 && Math.abs(nx) < 0.55 && nz > 0.45) {
      const bw = Math.exp(-Math.pow((ny - 0.22) / 0.1, 2)) * Math.exp(-Math.pow(nx / 0.45, 2));
      z += size.z * browRidge * bw;
    }

    // Subtle mouth-corner smile lift
    if (smile !== 0 && ny > -0.38 && ny < -0.16 && Math.abs(nx) > 0.12 && Math.abs(nx) < 0.34 && nz > 0.45) {
      const smW =
        Math.exp(-Math.pow((ny + 0.27) / 0.09, 2)) *
        Math.exp(-Math.pow((Math.abs(nx) - 0.22) / 0.09, 2));
      y += size.y * smile * smW;
      z -= size.z * smile * 0.25 * smW;
    }

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();

  const maps = createPersonaHeadMaps(assets.headImg, opts, a);
  const skinCol = new THREE.Color(opts.skinHex || opts.skinColor || '#c88e6b');
  const headMat = new THREE.MeshPhysicalMaterial({
    color: assets.headImg ? new THREE.Color('#ffffff') : skinCol,
    map: maps.map,
    bumpMap: maps.bumpMap,
    bumpScale: 0.0018,
    roughnessMap: maps.roughnessMap,
    roughness: 0.82,
    metalness: 0.0,
    sheen: 0.15,
    sheenRoughness: 0.76,
    sheenColor: skinCol.clone().lerp(new THREE.Color('#f2c8b2'), 0.35),
    envMapIntensity: 0.42,
  });

  const headMesh = surface(headGroup, geo, headMat);
  headMesh.name = 'morphedHead';

  // Natural eyes: use exact mesh geometry from eyes.json seated cleanly inside the sockets
  let eyeTex = null;
  try {
    eyeTex = createEyeTexture(a, opts.irisHex || opts.eyeColor || '#3a2618');
  } catch {
    eyeTex = null;
  }

  const eyeMat = new THREE.MeshStandardMaterial({
    map: eyeTex,
    color: eyeTex ? new THREE.Color('#ffffff') : new THREE.Color('#dfd6cc'),
    roughness: 0.22,
    metalness: 0.0,
    envMapIntensity: 0.55,
  });
  const corneaMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    transparent: true,
    opacity: 0.14,
    roughness: 0.06,
    metalness: 0.0,
    clearcoat: 0.85,
    clearcoatRoughness: 0.06,
    ior: 1.38,
    depthWrite: false,
  });

  if (Array.isArray(assets.eyesData) && assets.eyesData.length >= 2 && Array.isArray(assets.eyesData[0]?.positions)) {
    assets.eyesData.forEach((eyeSpec, idx) => {
      const eyeGeo = new THREE.BufferGeometry();
      const rawPos = eyeSpec.positions;
      const seatedPos = new Float32Array(rawPos.length);
      for (let i = 0; i < rawPos.length; i += 3) {
        // Match head faceWidth morph and seat eye surface slightly back into the eyelids (no bulging)
        seatedPos[i] = center.x + (rawPos[i] - center.x) * faceWidth;
        seatedPos[i + 1] = rawPos[i + 1];
        seatedPos[i + 2] = rawPos[i + 2] - 0.045;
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
      eyeMesh.name = idx === 0 ? 'eyeLeft' : 'eyeRight';
      headGroup.add(eyeMesh);
    });
  } else {
    const eyes = parseEyesData(assets.eyesData, bbox);
    [eyes.left, eyes.right].forEach((eyePos, idx) => {
      const eyeBall = new THREE.Mesh(new THREE.SphereGeometry(eyes.radius, 20, 16), eyeMat);
      eyeBall.position.copy(eyePos);
      eyeBall.rotation.y = Math.PI * -0.5; // orient iris forward (+Z)
      eyeBall.name = idx === 0 ? 'eyeLeft' : 'eyeRight';
      headGroup.add(eyeBall);

      const cornea = new THREE.Mesh(new THREE.SphereGeometry(eyes.radius * 1.03, 18, 14), corneaMat);
      cornea.position.copy(eyePos);
      headGroup.add(cornea);
    });
  }

  if (opts.headScale) {
    if (typeof opts.headScale === 'number') {
      headGroup.scale.setScalar(opts.headScale);
    } else if (Array.isArray(opts.headScale)) {
      headGroup.scale.set(opts.headScale[0], opts.headScale[1], opts.headScale[2]);
    }
  }

  headGroup.userData.headMat = headMat;
  headGroup.userData.bbox = bbox;
  return headGroup;
}

/**
 * Builds 7 distinct 3D hairstyles in head-local coordinates.
 */
export function buildHairStyle(style = 'short-part', mat) {
  const g = new THREE.Group();
  const hairMat = mat || createHairMaterial('#1e1916', '#4a3d35', 4);
  const key = String(style || 'short-part').toLowerCase();

  // Skull-conforming base hair layer (envelopes cranium cleanly without scalp poke-through)
  const addCap = (rx = 0.094, ry = 0.092, rz = 0.104, y = 0.036, z = -0.012) => {
    const cap = oval(g, hairMat, [0, y, z], [rx * 1.11, ry * 1.1, rz * 1.11]);
    return cap;
  };

  if (key.includes('bob') || key === '2') {
    // Sleek chin-length parted bob framing the cheeks
    addCap(0.096, 0.09, 0.106, 0.04, -0.014);
    [-1, 1].forEach((side) => {
      sculpt(
        g,
        [
          [side * 0.032, 0.125, -0.01, 0.046, 0.075],
          [side * 0.088, 0.075, -0.005, 0.026, 0.072],
          [side * 0.096, -0.005, 0.002, 0.022, 0.068],
          [side * 0.082, -0.085, 0.012, 0.018, 0.056],
          [side * 0.064, -0.125, 0.022, 0.014, 0.042],
        ],
        hairMat,
        16
      );
    });
    // Back curtain
    sculpt(
      g,
      [
        [0, 0.095, -0.06, 0.088, 0.042],
        [0, 0.02, -0.098, 0.096, 0.034],
        [0, -0.06, -0.094, 0.092, 0.028],
        [0, -0.125, -0.078, 0.082, 0.022],
      ],
      hairMat,
      18
    );
  } else if (key.includes('long') || key.includes('wave') || key === '3') {
    // Long layered waves cascading past shoulders
    addCap(0.096, 0.092, 0.106, 0.04, -0.015);
    [-1, 1].forEach((side) => {
      sculpt(
        g,
        [
          [side * 0.028, 0.126, -0.01, 0.048, 0.078],
          [side * 0.092, 0.065, -0.005, 0.026, 0.07],
          [side * 0.098, -0.03, -0.015, 0.024, 0.058],
          [side * 0.092, -0.135, -0.03, 0.025, 0.048],
          [side * 0.084, -0.225, -0.025, 0.02, 0.038],
        ],
        hairMat,
        16
      );
    });
    // Flowing back waves
    sculpt(
      g,
      [
        [0, 0.09, -0.065, 0.09, 0.04],
        [0, 0.0, -0.102, 0.1, 0.036],
        [0, -0.11, -0.106, 0.106, 0.034],
        [0, -0.22, -0.098, 0.096, 0.028],
        [0, -0.285, -0.088, 0.076, 0.02],
      ],
      hairMat,
      18
    );
  } else if (key.includes('bun') || key.includes('updo') || key.includes('chignon') || key === '4') {
    // Sleek pulled-back updo with sculpted chignon bun
    addCap(0.092, 0.088, 0.102, 0.036, -0.015);
    // Swept-back temple bands
    [-1, 1].forEach((side) => {
      sculpt(
        g,
        [
          [side * 0.045, 0.108, 0.032, 0.036, 0.036],
          [side * 0.086, 0.055, -0.01, 0.02, 0.048],
          [side * 0.062, 0.01, -0.075, 0.022, 0.038],
        ],
        hairMat,
        14
      );
    });
    // Chignon bun at lower-mid back of skull
    oval(g, hairMat, [0, 0.008, -0.132], [0.052, 0.048, 0.044]);
    oval(g, hairMat, [0, 0.012, -0.152], [0.038, 0.034, 0.028]);
  } else if (key.includes('curl') || key.includes('afro') || key === '5') {
    // Textured cluster of sculpted curls with tapered sides
    addCap(0.094, 0.094, 0.102, 0.042, -0.012);
    const curlOffsets = [
      [0, 0.138, 0.01, 0.038],
      [-0.042, 0.128, 0.022, 0.034],
      [0.042, 0.128, 0.022, 0.034],
      [-0.072, 0.102, 0.0, 0.032],
      [0.072, 0.102, 0.0, 0.032],
      [0, 0.122, -0.048, 0.04],
      [-0.052, 0.104, -0.055, 0.035],
      [0.052, 0.104, -0.055, 0.035],
      [0, 0.062, -0.095, 0.038],
      [-0.052, 0.052, -0.088, 0.032],
      [0.052, 0.052, -0.088, 0.032],
      [-0.082, 0.048, -0.035, 0.026],
      [0.082, 0.048, -0.035, 0.026],
    ];
    curlOffsets.forEach(([cx, cy, cz, cr]) => {
      oval(g, hairMat, [cx, cy, cz], [cr, cr * 0.92, cr]);
    });
  } else if (key.includes('pony') || key === '6') {
    // Swept-back crown + flowing high ponytail
    addCap(0.092, 0.088, 0.102, 0.038, -0.014);
    // Hair tie ring
    const tieMat = new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.55 });
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.007, 10, 20), tieMat);
    tie.position.set(0, 0.055, -0.118);
    tie.rotation.x = Math.PI * 0.35;
    g.add(tie);

    // Ponytail arc
    sculpt(
      g,
      [
        [0, 0.058, -0.12, 0.024, 0.024],
        [0, 0.035, -0.158, 0.034, 0.032],
        [0, -0.035, -0.165, 0.04, 0.036],
        [0, -0.125, -0.152, 0.034, 0.03],
        [0, -0.205, -0.135, 0.02, 0.018],
      ],
      hairMat,
      16
    );
  } else if (key.includes('quiff') || key.includes('crop') || key === '7') {
    // Modern textured crop with forward-swept quiff & clean temple fade
    addCap(0.09, 0.086, 0.098, 0.036, -0.016);
    sculpt(
      g,
      [
        [0, 0.095, -0.065, 0.072, 0.032],
        [0, 0.125, -0.01, 0.076, 0.034],
        [0.008, 0.132, 0.042, 0.064, 0.032],
        [0.014, 0.114, 0.076, 0.042, 0.022],
      ],
      hairMat,
      16
    );
  } else {
    // Default #1: 'short-part' / 'executive-part' (natural short dark side-swept hair)
    addCap(0.092, 0.088, 0.102, 0.038, -0.012);
    // Natural layered side-parted crown & swept front hairline
    sculpt(
      g,
      [
        [-0.014, 0.098, -0.068, 0.072, 0.028],
        [0.008, 0.122, -0.012, 0.076, 0.03],
        [0.018, 0.116, 0.044, 0.064, 0.026],
        [0.016, 0.098, 0.078, 0.044, 0.018],
      ],
      hairMat,
      16
    );
    // Tapered temple locks blending smoothly into sideburns
    [-1, 1].forEach((side) => {
      sculpt(
        g,
        [
          [side * 0.074, 0.076, 0.024, 0.024, 0.034],
          [side * 0.086, 0.03, -0.006, 0.018, 0.038],
          [side * 0.078, -0.022, -0.01, 0.012, 0.022],
        ],
        hairMat,
        12
      );
    });
    // Clean nape taper
    oval(g, hairMat, [0, -0.01, -0.088], [0.068, 0.04, 0.026]);
  }

  // Align hair with the scaled head.glb skull crown (y ~ +0.084m above head origin)
  g.position.set(-0.003, 0.084, 0.002);
  return g;
}

/**
 * Builds refined 3D eyeglasses in head-local coordinates.
 */
export function buildEyeglasses(hex = '#24272d') {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(hex),
    roughness: 0.28,
    metalness: 0.65,
  });
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#eef6ff'),
    transparent: true,
    opacity: 0.16,
    roughness: 0.05,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    depthWrite: false,
  });

  const eyeX = 0.036;
  const eyeY = 0.092;
  const eyeZ = 0.104;
  const rimR = 0.02;

  [-1, 1].forEach((side) => {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(rimR, 0.0022, 10, 24), frameMat);
    rim.position.set(side * eyeX, eyeY, eyeZ);
    rim.scale.set(1.12, 0.9, 1);
    g.add(rim);

    const lens = new THREE.Mesh(new THREE.CircleGeometry(rimR * 0.96, 20), lensMat);
    lens.position.set(side * eyeX, eyeY, eyeZ);
    lens.scale.set(1.1, 0.88, 1);
    g.add(lens);

    // Temple arm back to ear
    sculpt(
      g,
      [
        [side * (eyeX + rimR * 1.1), eyeY + 0.004, eyeZ - 0.002, 0.002, 0.0022],
        [side * 0.068, eyeY + 0.003, eyeZ - 0.055, 0.002, 0.0022],
        [side * 0.072, eyeY + 0.001, eyeZ - 0.105, 0.002, 0.002],
        [side * 0.072, eyeY - 0.014, eyeZ - 0.122, 0.0018, 0.0018],
      ],
      frameMat,
      8
    );
  });

  // Nose bridge
  sculpt(
    g,
    [
      [-0.012, eyeY + 0.005, eyeZ, 0.002, 0.002],
      [0, eyeY + 0.008, eyeZ + 0.003, 0.002, 0.002],
      [0.012, eyeY + 0.005, eyeZ, 0.002, 0.002],
    ],
    frameMat,
    8
  );

  // Align hair cap with the scaled head.glb skull crown (y ~ +0.086m above head origin)
  g.position.set(-0.004, 0.086, 0.002);
  return g;
}

/**
 * Builds grounded seated legs, skirt/trousers, and shoes on the floor (y = 0)
 * with pelvis at y = 0.45 and knees around z ~ 0.37.
 */
export function buildSeatedLegs(g, opts = {}, mats = {}, sh = null) {
  const hipW = opts.hipWidth ?? 0.165;
  const spread = opts.legSpread ?? 0.105;
  const isSkirt = Boolean(opts.skirt || opts.dress);
  const ankleCross = opts.ankleCross ?? 0; // -1, 0, or 1
  const heelH = opts.heelHeight ?? (isSkirt ? 0.025 : 0.0);

  const trouserMat =
    mats.trouserMat || createFabricMaterial(opts.trouserHex || '#242934', 'twill', 4);
  const skirtMat =
    mats.skirtMat || trouserMat;
  const skinMat =
    mats.skinMat || createSkinMaterial(opts.skinHex || '#c88e6b', 4);
  const shoeMat =
    mats.shoeMat ||
    new THREE.MeshStandardMaterial({
      color: opts.shoeHex || '#1b1817',
      roughness: 0.36,
      metalness: 0.08,
    });
  const sockMat =
    mats.sockMat ||
    new THREE.MeshStandardMaterial({
      color: opts.sockHex || '#1f222a',
      roughness: 0.86,
    });

  // Pelvis / hip seat block grounded on chair cushion y = 0.45
  const hipMat = isSkirt ? skirtMat : trouserMat;
  oval(g, hipMat, [0, 0.495, -0.025], [hipW, 0.068, 0.125]);

  if (isSkirt) {
    // Tailored seated skirt wrapping thighs down to knees
    const skirtLen = opts.skirtLength === 'midi' ? 0.42 : 0.34;
    sculpt(
      g,
      [
        [0, 0.515, -0.02, hipW * 1.02, 0.12],
        [0, 0.505, 0.12, hipW * 1.04, 0.095],
        [0, 0.485, 0.25, hipW * 0.96, 0.082],
        [0, 0.455, skirtLen, hipW * 0.88, 0.074],
      ],
      skirtMat,
      24
    );
  }

  [-1, 1].forEach((side) => {
    const hipX = side * (hipW * 0.56);
    const kneeX = side * spread + (ankleCross === side ? -side * 0.02 : 0);
    const ankleX = kneeX + (ankleCross === side ? -side * 0.045 : 0);
    const ankleZ = 0.365 + (ankleCross === side ? 0.04 : ankleCross === -side ? -0.03 : 0);

    // Thigh (covered by trousers or skirt; upper knee visible in skirt)
    if (!isSkirt) {
      sculpt(
        g,
        [
          [hipX, 0.505, -0.02, 0.076, 0.068],
          [(hipX + kneeX) * 0.5, 0.5, 0.17, 0.068, 0.064],
          [kneeX, 0.485, 0.355, 0.058, 0.056],
        ],
        trouserMat,
        18
      );
    } else {
      // Bare/hosiery knee cap
      oval(g, skinMat, [kneeX, 0.482, 0.352], [0.05, 0.048, 0.05]);
    }

    // Shin (trousers down to ankle, or bare/hosiery calf for skirt)
    const shinMat = isSkirt ? skinMat : trouserMat;
    sculpt(
      g,
      [
        [kneeX, 0.48, 0.358, 0.052, 0.052],
        [(kneeX + ankleX) * 0.5, 0.29, (0.358 + ankleZ) * 0.5 - 0.01, 0.046, 0.048],
        [ankleX, 0.088 + heelH, ankleZ, isSkirt ? 0.032 : 0.044, isSkirt ? 0.034 : 0.046],
      ],
      shinMat,
      16
    );

    if (!isSkirt) {
      // Sock ankle bridge
      oval(g, sockMat, [ankleX, 0.068 + heelH, ankleZ], [0.034, 0.028, 0.036]);
    }

    // Grounded shoe (sole bottom strictly at y = 0)
    const shoeG = new THREE.Group();
    shoeG.position.set(ankleX, 0, ankleZ);
    if (ankleCross === side) shoeG.rotation.y = -side * 0.12;
    else shoeG.rotation.y = side * 0.06;

    // Shoe upper + toe box
    sculpt(
      shoeG,
      [
        [0, 0.038 + heelH, -0.025, 0.038, 0.032],
        [0, 0.032 + heelH * 0.5, 0.045, 0.041, 0.026],
        [0, 0.022, 0.115, 0.035, 0.018],
        [0, 0.015, 0.148, 0.022, 0.011],
      ],
      shoeMat,
      16
    );
    // Sole grounded at y = 0
    const sole = new THREE.Mesh(
      new THREE.BoxGeometry(0.072, 0.012, 0.185),
      new THREE.MeshStandardMaterial({ color: '#111113', roughness: 0.75 })
    );
    sole.position.set(0, 0.006, 0.055);
    sole.castShadow = true;
    sole.receiveShadow = true;
    shoeG.add(sole);

    if (heelH > 0.005) {
      const heel = new THREE.Mesh(
        new THREE.BoxGeometry(0.042, heelH, 0.036),
        shoeMat
      );
      heel.position.set(0, heelH * 0.5, -0.02);
      heel.castShadow = true;
      shoeG.add(heel);
    }

    // Optional floor contact shadow under shoe
    if (sh && sh.isTexture) {
      const shadowPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(0.18, 0.28),
        new THREE.MeshBasicMaterial({
          map: sh,
          transparent: true,
          opacity: 0.48,
          depthWrite: false,
        })
      );
      shadowPlane.rotation.x = -Math.PI * 0.5;
      shadowPlane.position.set(0, 0.002, 0.055);
      shoeG.add(shadowPlane);
    }

    g.add(shoeG);
  });
}

/**
 * Builds an articulated 5-finger hand with fingernails, oriented along `dir` from `wrist`.
 */
export function buildArticulatedHand(g, side = 1, wrist = [0, 0, 0], dir = [0, 0, 1], skin, nail, sp = 1) {
  const s = typeof side === 'string' ? (side.toLowerCase().startsWith('l') ? -1 : 1) : side >= 0 ? 1 : -1;
  const skinMat = skin || createSkinMaterial('#c88e6b', 4);
  const nailMat = nail || createNailMaterial('#e7c5b8');

  const handG = new THREE.Group();
  handG.position.copy(toVec3(wrist));

  const forward = toVec3(dir, [0, 0, 1]).normalize();
  const quat = new THREE.Quaternion().setFromUnitVectors(_fwd, forward);
  handG.quaternion.copy(quat);
  handG.scale.setScalar(sp);

  // Sculpted palm (metacarpal)
  sculpt(
    handG,
    [
      [0, 0, 0.0, 0.026, 0.011],
      [0, -0.001, 0.036, 0.034, 0.012],
      [0, -0.003, 0.072, 0.036, 0.011],
    ],
    skinMat,
    14
  );

  // Four naturally relaxed curved fingers (index -> pinky)
  const fingers = [
    { x: -s * 0.023, splay: -s * 0.003, len: 0.068, r: 0.008, curl: 0.022 },
    { x: -s * 0.007, splay: 0, len: 0.075, r: 0.0082, curl: 0.025 },
    { x: s * 0.009, splay: s * 0.002, len: 0.07, r: 0.0078, curl: 0.026 },
    { x: s * 0.024, splay: s * 0.005, len: 0.056, r: 0.0066, curl: 0.022 },
  ];

  fingers.forEach((f) => {
    const z0 = 0.07;
    const z1 = z0 + f.len * 0.42;
    const z2 = z0 + f.len * 0.74;
    const z3 = z0 + f.len * 0.96;
    sculpt(
      handG,
      [
        [f.x, -0.002, z0, f.r, f.r * 0.92],
        [f.x + f.splay * 0.4, -0.003 - f.curl * 0.28, z1, f.r * 0.9, f.r * 0.84],
        [f.x + f.splay * 0.8, -0.006 - f.curl * 0.72, z2, f.r * 0.8, f.r * 0.75],
        [f.x + f.splay, -0.009 - f.curl, z3, f.r * 0.65, f.r * 0.6],
      ],
      skinMat,
      10
    );

    // Fingernail on dorsal tip
    const nailMesh = oval(
      handG,
      nailMat,
      [f.x + f.splay, -0.005 - f.curl * 0.94, z3 - f.r * 0.55],
      [f.r * 0.54, f.r * 0.2, f.r * 0.68]
    );
    nailMesh.rotation.x = 0.36;
  });

  // Opposable thumb on medial side (-s * X)
  const tx = -s * 0.036;
  sculpt(
    handG,
    [
      [tx * 0.75, -0.004, 0.022, 0.011, 0.009],
      [tx * 1.15, -0.009, 0.048, 0.0095, 0.0085],
      [tx * 1.32, -0.014, 0.074, 0.008, 0.0072],
    ],
    skinMat,
    10
  );
  oval(
    handG,
    nailMat,
    [tx * 1.28, -0.011, 0.07],
    [0.0045, 0.0022, 0.006]
  );

  if (g) g.add(handG);
  return handG;
}
