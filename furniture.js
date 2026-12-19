import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createLightOakMaps, createChairMeshMaps, createContactShadowTexture } from './textures.js';

export const TABLE_DIMS = Object.freeze({ x: -1.55, z: -0.55, w: 1.18, l: 4.40, h: 0.75, topT: 0.036 });

export const SEATS = Object.freeze([
  { id: 'L1', side: 'left', index: 1, x: -2.42, z: 0.80, rotY: Math.PI / 2, wideArms: true },
  { id: 'L2', side: 'left', index: 2, x: -2.42, z: -0.18, rotY: Math.PI / 2 + 0.05, wideArms: true },
  { id: 'L3', side: 'left', index: 3, x: -2.42, z: -1.16, rotY: Math.PI / 2 - 0.04, wideArms: true },
  { id: 'L4', side: 'left', index: 4, x: -2.42, z: -2.14, rotY: Math.PI / 2 + 0.04, wideArms: true },
  { id: 'R1', side: 'right', index: 1, x: -0.68, z: 0.88, rotY: -Math.PI / 2 + 0.08, wideArms: true },
  { id: 'R2', side: 'right', index: 2, x: -0.68, z: -0.10, rotY: -Math.PI / 2 - 0.05, wideArms: true },
  { id: 'R3', side: 'right', index: 3, x: -0.68, z: -1.08, rotY: -Math.PI / 2 + 0.04, wideArms: true },
  { id: 'R4', side: 'right', index: 4, x: -0.68, z: -2.06, rotY: -Math.PI / 2 - 0.06, wideArms: true },
]);

const mat = (color, roughness = 0.68, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const oak = (maps) => new THREE.MeshStandardMaterial({ color: 0xf3e7d2, roughness: 0.48, ...maps });

function addMesh(parent, geometry, material, position, name = '') {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function box(parent, size, material, pos, radius = 0, name = '') {
  const geo = radius ? new RoundedBoxGeometry(...size, 4, radius) : new THREE.BoxGeometry(...size);
  return addMesh(parent, geo, material, pos, name);
}

function tube(parent, points, radius, material, name = '') {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const mesh = addMesh(parent, new THREE.TubeGeometry(curve, Math.max(12, points.length * 7), radius, 8, false), material, [0, 0, 0], name);
  return mesh;
}

function cylinder(parent, rt, rb, h, material, pos, radial = 24, name = '') {
  return addMesh(parent, new THREE.CylinderGeometry(rt, rb, h, radial), material, pos, name);
}

function makeChair(seat, meshMat, frameMat, cushionMat, shadowMat) {
  const root = new THREE.Group();
  root.name = `mesh-chair-${seat.id}`;
  root.position.set(seat.x, 0, seat.z);
  root.rotation.y = seat.rotY;

  // Thin upholstered seat pan and its softly rounded front edge.
  box(root, [0.565, 0.075, 0.49], cushionMat, [0, 0.45, 0.005], 0.035, 'black upholstered seat');
  box(root, [0.515, 0.018, 0.425], mat(0x171a1b, 0.92), [0, 0.493, -0.006], 0.028, 'seat piping');

  // One continuous bent steel cantilever rail on either side. The floor runners
  // continue under the seat and curl upward into the rear back supports.
  for (const sx of [-1, 1]) {
    const x = sx * 0.285;
    tube(root, [
      [x, 0.026, 0.32], [x, 0.026, 0.17], [x, 0.035, -0.12],
      [x, 0.10, -0.255], [x, 0.27, -0.285], [x, 0.43, -0.275],
      [x, 0.60, -0.25], [x, 0.94, -0.205],
    ], 0.014, frameMat, `cantilever rail ${sx}`);
    // Broad, gently padded arm tops at the exact contracted arm coordinates.
    tube(root, [[sx * 0.285, 0.61, -0.21], [sx * 0.315, 0.61, -0.12], [sx * 0.315, 0.61, 0.12], [sx * 0.285, 0.61, 0.20]], 0.022, frameMat, `wide arm ${sx}`);
    box(root, [0.07, 0.024, 0.30], mat(0x191c1d, 0.8), [sx * 0.315, 0.623, 0.025], 0.012, 'arm pad');
    // A cross brace beneath the seat stops the frame reading as unsupported.
  }
  tube(root, [[-0.276, 0.20, -0.22], [-0.15, 0.19, -0.18], [0, 0.19, -0.17], [0.15, 0.19, -0.18], [0.276, 0.20, -0.22]], 0.010, frameMat, 'under-seat brace');

  // Curved, tensioned black mesh back with a bound tubular perimeter.
  const cols = 18, rows = 22, verts = [], uvs = [], indices = [];
  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    const y = 0.535 + v * 0.575;
    const half = 0.263 * (0.90 + 0.10 * Math.sin(Math.PI * v));
    for (let i = 0; i <= cols; i++) {
      const u = i / cols;
      const x = (u * 2 - 1) * half;
      const z = -0.244 - 0.040 * Math.sin(Math.PI * u) + 0.020 * v;
      verts.push(x, y, z); uvs.push(u, v);
      if (i < cols && j < rows) {
        const a = j * (cols + 1) + i, b = a + cols + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const backGeo = new THREE.BufferGeometry();
  backGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  backGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  backGeo.setIndex(indices); backGeo.computeVertexNormals();
  const back = addMesh(root, backGeo, meshMat, [0, 0, 0], 'woven breathable mesh back');
  back.material.side = THREE.DoubleSide;
  const outline = [];
  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    outline.push([0.263 * (0.90 + 0.10 * Math.sin(Math.PI * v)), 0.535 + v * 0.575, -0.244 + 0.020 * v]);
  }
  tube(root, outline.map(([x, y, z]) => [x, y, z]), 0.013, frameMat, 'back perimeter right');
  tube(root, outline.map(([x, y, z]) => [-x, y, z]), 0.013, frameMat, 'back perimeter left');
  tube(root, [[-0.263, 1.105, -0.224], [-0.13, 1.112, -0.225], [0, 1.114, -0.225], [0.13, 1.112, -0.225], [0.263, 1.105, -0.224]], 0.013, frameMat, 'back top rail');

  // Fine floor glides and a soft contact shadow beneath each grounded chair.
  for (const sx of [-1, 1]) {
    cylinder(root, 0.022, 0.022, 0.028, mat(0x101213, 0.72), [sx * 0.285, 0.017, 0.29], 16, 'rubber floor glide');
  }
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.78), shadowMat);
  sh.rotation.x = -Math.PI / 2; sh.position.set(0, 0.004, 0.005); sh.renderOrder = 1; sh.name = 'chair contact shadow';
  root.add(sh);
  return root;
}

function makeLaptop(parent, x, z, angle, screenMat, shellMat) {
  const g = new THREE.Group(); g.position.set(x, 0.75, z); g.rotation.y = angle; g.name = 'rose-gold open laptop'; parent.add(g);
  const base = box(g, [0.355, 0.018, 0.255], shellMat, [0, 0.012, 0], 0.012, 'brushed rose-gold laptop base');
  box(g, [0.29, 0.002, 0.187], mat(0xb9a99d, 0.48, 0.3), [0, 0.022, 0.012], 0.004, 'keyboard deck');
  for (let row = 0; row < 5; row++) for (let col = 0; col < 12; col++)
    box(g, [0.016, 0.0015, 0.012], mat(0x514b49, 0.7, 0.2), [-0.122 + col * 0.022, 0.024, -0.055 + row * 0.018], 0.001, 'individual key');
  box(g, [0.078, 0.0017, 0.048], mat(0x9c8981, 0.5), [0, 0.024, 0.067], 0.004, 'trackpad');
  const hinge = new THREE.Group(); hinge.position.set(0, 0.025, -0.114); hinge.rotation.x = -0.18; g.add(hinge);
  box(hinge, [0.355, 0.225, 0.014], shellMat, [0, 0.107, -0.004], 0.009, 'screen rose-gold bezel');
  box(hinge, [0.329, 0.198, 0.003], screenMat, [0, 0.108, 0.004], 0.004, 'illuminated laptop screen');
  cylinder(hinge, 0.003, 0.003, 0.002, mat(0x252326, 0.35), [0, 0.202, 0.006], 12, 'webcam');
  return base;
}

function makePlant(parent, x, z, scale = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(scale); g.name = 'potted indoor plant'; parent.add(g);
  const ceramic = mat(0xe9e5db, 0.29), soil = mat(0x33271e, 1), green = [0x355844, 0x426b4c, 0x587b56, 0x294838].map(c => mat(c, 0.73));
  cylinder(g, 0.14, 0.105, 0.25, ceramic, [0, 0.125, 0], 32, 'tapered ceramic planter');
  cylinder(g, 0.139, 0.139, 0.018, soil, [0, 0.245, 0], 32, 'potting soil');
  for (let i = 0; i < 13; i++) {
    const a = i * 2.399, height = 0.45 + (i % 5) * 0.075;
    const dx = Math.cos(a), dz = Math.sin(a), reach = 0.20 + (i % 3) * 0.045;
    const start = new THREE.Vector3(0, 0.25, 0), end = new THREE.Vector3(dx * reach, 0.25 + height, dz * reach);
    tube(g, [[0, 0.25, 0], [dx * reach * 0.35, 0.39, dz * reach * 0.35], [dx * reach * 0.72, 0.25 + height * 0.76, dz * reach * 0.72], end.toArray()], 0.008, green[i % green.length], 'leaf stem');
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), green[(i + 1) % green.length]);
    leaf.scale.set(0.064, height * 0.43, 0.025); leaf.position.copy(start).add(end).multiplyScalar(0.5);
    leaf.position.x += dx * 0.045; leaf.position.z += dz * 0.045; leaf.rotation.z = -dx * 0.5; leaf.rotation.x = dz * 0.55; leaf.castShadow = true; leaf.name = 'broad plant leaf'; g.add(leaf);
  }
  return g;
}

function makeShellChair(parent, x, z, rot, white, metal) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; g.name = 'white shell lounge chair'; parent.add(g);
  // Molded bucket shell assembled as a curved bowl and an enveloping back.
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.37, 32, 20, 0, Math.PI * 2, 0.16, 1.12), white);
  shell.scale.set(1, 0.96, 0.74); shell.position.set(0, 0.63, -0.07); shell.rotation.x = -0.08; shell.castShadow = true; shell.receiveShadow = true; g.add(shell);
  box(g, [0.51, 0.075, 0.48], mat(0xf7f5ef, 0.8), [0, 0.44, 0.02], 0.08, 'white seat cushion');
  for (const sx of [-1, 1]) {
    tube(g, [[sx * 0.235, 0.43, 0.17], [sx * 0.21, 0.25, 0.12], [sx * 0.18, 0.035, 0.10]], 0.012, metal, 'splayed chair leg');
    tube(g, [[sx * 0.235, 0.43, -0.17], [sx * 0.21, 0.23, -0.12], [sx * 0.18, 0.035, 0.10]], 0.012, metal, 'crossed chair leg');
    tube(g, [[sx * 0.24, 0.59, -0.06], [sx * 0.34, 0.59, -0.02], [sx * 0.34, 0.58, 0.12]], 0.018, white, 'molded shell arm');
  }
  return g;
}

export function buildFurniture(scene, a = {}) {
  const furnGroup = new THREE.Group(); furnGroup.name = 'meeting room furniture'; scene.add(furnGroup);
  const oakMaps = createLightOakMaps(a) || {};
  const meshMaps = createChairMeshMaps(a) || {};
  const tableTopMat = oak(oakMaps), oakEdge = mat(0xb89569, 0.54), darkSteel = mat(0x242729, 0.36, 0.68);
  const blackMesh = new THREE.MeshStandardMaterial({ color: 0x313435, roughness: 0.91, transparent: true, opacity: 0.97, side: THREE.DoubleSide, ...meshMaps });
  const blackFabric = mat(0x17191a, 0.94), whiteShell = mat(0xf1efe9, 0.31), chrome = mat(0xb9b8b2, 0.26, 0.83);

  // Long oak slab with a real edge band and a restrained, architectural trestle.
  const top = box(furnGroup, [TABLE_DIMS.w, TABLE_DIMS.topT, TABLE_DIMS.l], tableTopMat, [TABLE_DIMS.x, TABLE_DIMS.h - TABLE_DIMS.topT / 2, TABLE_DIMS.z], 0.027, 'light oak conference table');
  box(furnGroup, [TABLE_DIMS.w - 0.012, 0.009, TABLE_DIMS.l - 0.018], oakEdge, [TABLE_DIMS.x, TABLE_DIMS.h - TABLE_DIMS.topT + 0.002, TABLE_DIMS.z], 0.02, 'oak edge band');
  // Two inset graphite pedestal frames keep the underside free for all chair knees.
  for (const z of [-1.76, 0.67]) {
    box(furnGroup, [0.73, 0.055, 0.075], darkSteel, [TABLE_DIMS.x, 0.708, z], 0.024, 'table mounting rail');
    for (const sx of [-1, 1]) {
      box(furnGroup, [0.046, 0.665, 0.052], darkSteel, [TABLE_DIMS.x + sx * 0.275, 0.365, z], 0.018, 'slender trestle support');
      box(furnGroup, [0.055, 0.035, 0.80], darkSteel, [TABLE_DIMS.x + sx * 0.275, 0.035, z], 0.018, 'wide stabilizing foot');
    }
  }
  // Small recessed fasteners are visible from oblique and top views.
  const screw = mat(0x88765e, 0.38, 0.45);
  for (const x of [TABLE_DIMS.x - 0.48, TABLE_DIMS.x + 0.48]) for (const z of [-2.64, -1.8, 0.7, 1.54])
    cylinder(furnGroup, 0.006, 0.006, 0.0015, screw, [x, TABLE_DIMS.h - 0.018, z], 12, 'tabletop flush fastener');

  const shadowTight = createContactShadowTexture(0.55);
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTight, transparent: true, opacity: 0.42, depthWrite: false });
  const seats = SEATS.map(s => ({ ...s, object: makeChair(s, blackMesh, darkSteel, blackFabric, shadowMat) }));
  for (const s of seats) furnGroup.add(s.object);

  // Two matching open rose-gold computers at the head end, screens turned toward the seated original.
  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = 256;
  screenCanvas.height = 160;
  const sctx = screenCanvas.getContext('2d');
  if (sctx) {
    const grad = sctx.createLinearGradient(0, 0, 256, 160);
    grad.addColorStop(0, '#1e2736');
    grad.addColorStop(1, '#2a374b');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 256, 160);
    // Top bar
    sctx.fillStyle = '#151c27';
    sctx.fillRect(0, 0, 256, 16);
    // Sidebar
    sctx.fillStyle = '#232e40';
    sctx.fillRect(0, 16, 52, 144);
    // Content cards & text lines
    sctx.fillStyle = '#33445c';
    sctx.fillRect(62, 26, 182, 46);
    sctx.fillRect(62, 82, 86, 62);
    sctx.fillRect(158, 82, 86, 62);
    sctx.fillStyle = '#7ea6d6';
    sctx.fillRect(72, 36, 90, 6);
    sctx.fillStyle = '#9bb8d9';
    sctx.fillRect(72, 48, 140, 4);
    sctx.fillRect(72, 57, 110, 4);
  }
  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  const laptopScreen = new THREE.MeshStandardMaterial({
    map: screenTex,
    emissive: 0x3b4d66,
    emissiveMap: screenTex,
    emissiveIntensity: 0.65,
    roughness: 0.22,
    metalness: 0.05,
  });
  const laptopShell = mat(0xc58b79, 0.34, 0.68);
  makeLaptop(furnGroup, -1.76, 1.00, -Math.PI / 2 - 0.10, laptopScreen, laptopShell);
  makeLaptop(furnGroup, -1.74, 0.48, -Math.PI / 2 + 0.24, laptopScreen, laptopShell);

  // Reference-photo table items: two tissue cartons, a power strip, and two insulated flasks.
  const tissue = mat(0xe8e5de, 0.84), tissuePrint = mat(0xaaa19c, 0.9), chromeBottle = mat(0x5b5751, 0.28, 0.62), bottleCap = mat(0x282522, 0.38, 0.4);
  function tissueBox(x, z, sx = 0.25, sz = 0.22) {
    box(furnGroup, [sx, 0.115, sz], tissue, [x, 0.8075, z], 0.018, 'rectangular tissue carton');
    box(furnGroup, [sx * 0.49, 0.004, sz * 0.23], tissuePrint, [x, 0.866, z], 0.012, 'carton printed top detail');
    const tab = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.075), new THREE.MeshStandardMaterial({ color: 0xf7f5ee, side: THREE.DoubleSide, roughness: 0.9 }));
    tab.position.set(x, 0.873, z); tab.rotation.x = -Math.PI / 2; furnGroup.add(tab);
  }
  tissueBox(-1.26, 0.72, 0.27, 0.21);
  tissueBox(-1.44, -1.95, 0.25, 0.20);
  // A low, flat power strip aligned with the long table grain.
  box(furnGroup, [0.11, 0.038, 0.39], mat(0x373a3a, 0.55), [-1.38, 0.769, 0.14], 0.016, 'black tabletop power strip');
  for (let i = 0; i < 4; i++) cylinder(furnGroup, 0.014, 0.014, 0.002, mat(0x171919, 0.55), [-1.38, 0.791, -0.005 + i * 0.095], 16, 'power outlet socket');
  function flask(x, z, bodyColor) {
    const body = mat(bodyColor, 0.26, 0.63);
    cylinder(furnGroup, 0.047, 0.052, 0.275, body, [x, 0.8875, z], 32, 'stainless vacuum flask');
    cylinder(furnGroup, 0.031, 0.034, 0.052, bottleCap, [x, 1.047, z], 24, 'flask screw cap');
    cylinder(furnGroup, 0.036, 0.036, 0.012, chrome, [x, 0.786, z], 24, 'flask base ring');
  }
  flask(-1.88, 1.34, 0x24282b); flask(-1.50, -0.32, 0x665342);
  // A small accessory box and a neat stack of meeting notes from the photo.
  box(furnGroup, [0.21, 0.07, 0.16], mat(0xd1c7b9, 0.8), [-1.27, 0.803, -2.56], 0.015, 'small stationery box');
  for (let i = 0; i < 3; i++) box(furnGroup, [0.25, 0.008, 0.19], mat([0xe5e1d9, 0xd8d5ce, 0xeeeae2][i], 0.95), [-1.73, 0.754 + i * 0.009, -2.46], 0.004, 'meeting papers');

  // Lounge nook: low circular accent table and four white molded shell chairs.
  const round = new THREE.Group(); round.position.set(2.15, 0, -0.65); round.name = 'round lounge table'; furnGroup.add(round);
  cylinder(round, 0.72, 0.72, 0.045, tableTopMat, [0, 0.72, 0], 64, 'round oak tabletop');
  cylinder(round, 0.695, 0.695, 0.012, oakEdge, [0, 0.694, 0], 64, 'round table edge band');
  cylinder(round, 0.12, 0.16, 0.64, darkSteel, [0, 0.34, 0], 32, 'round table pedestal');
  cylinder(round, 0.39, 0.39, 0.035, darkSteel, [0, 0.035, 0], 48, 'round weighted table base');
  // Simple lounge cup and a thin magazine stack add the small reference props.
  cylinder(round, 0.048, 0.055, 0.105, mat(0xf5f2e9, 0.28), [0.25, 0.795, -0.14], 24, 'porcelain lounge cup');
  cylinder(round, 0.044, 0.044, 0.005, mat(0x554b40, 0.3), [0.25, 0.851, -0.14], 24, 'coffee surface');
  box(round, [0.27, 0.014, 0.19], mat(0x9c7d68, 0.72), [-0.28, 0.755, 0.12], 0.006, 'lounge magazine');
  makeShellChair(furnGroup, 2.15, -1.70, 0, whiteShell, chrome);
  makeShellChair(furnGroup, 2.15, 0.40, Math.PI, whiteShell, chrome);
  makeShellChair(furnGroup, 1.08, -0.65, Math.PI / 2, whiteShell, chrome);
  makeShellChair(furnGroup, 3.22, -0.65, -Math.PI / 2, whiteShell, chrome);

  // Compact side table beside the window-side seating, plus green plants at the room margins.
  const side = new THREE.Group(); side.position.set(1.25, 0, -1.92); side.name = 'small side table'; furnGroup.add(side);
  cylinder(side, 0.34, 0.34, 0.035, tableTopMat, [0, 0.53, 0], 48, 'side table top');
  cylinder(side, 0.075, 0.105, 0.49, darkSteel, [0, 0.265, 0], 24, 'side table stem');
  cylinder(side, 0.24, 0.24, 0.028, darkSteel, [0, 0.025, 0], 40, 'side table foot');
  cylinder(side, 0.043, 0.047, 0.085, mat(0xece9df, 0.3), [0.10, 0.59, 0.03], 24, 'side table cup');
  makePlant(furnGroup, 3.05, -2.78, 1.0);
  makePlant(furnGroup, 3.02, 2.62, 0.9);
  makePlant(furnGroup, -3.12, -2.72, 0.82);

  // One broad, subtle table contact footprint for the overall grounding.
  const tableShadow = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 4.95), shadowMat);
  tableShadow.rotation.x = -Math.PI / 2; tableShadow.position.set(TABLE_DIMS.x, 0.003, TABLE_DIMS.z); tableShadow.name = 'table floor contact shadow'; tableShadow.renderOrder = 0; furnGroup.add(tableShadow);

  return { furnGroup, shadowTight, seats };
}
