import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  createPlasterMaps,
  createMeetingFloorTileMaps,
  createCeilingTileMaps,
  createWoodMaps,
  createAbstractWallArtTexture,
  createDuskExteriorTexture,
  createLinearAOTexture
} from './textures.js';

export const ROOM_DIMS = { w: 7.4, d: 6.8, h: 2.95 };

function cloneWithRepeat(tex, rx, ry) {
  if (!tex || !tex.isTexture) return null;
  const cloned = tex.clone();
  cloned.wrapS = THREE.RepeatWrapping;
  cloned.wrapT = THREE.RepeatWrapping;
  cloned.repeat.set(rx, ry);
  cloned.needsUpdate = true;
  return cloned;
}

function makePlasterMaterial(baseMaps, colorHex, rx, ry, extra = {}) {
  const params = {
    color: colorHex,
    roughness: 0.88,
    metalness: 0.02,
    envMapIntensity: 0.35,
    ...extra
  };
  if (baseMaps && typeof baseMaps === 'object') {
    if (baseMaps.map) params.map = cloneWithRepeat(baseMaps.map, rx, ry);
    if (baseMaps.roughnessMap) params.roughnessMap = cloneWithRepeat(baseMaps.roughnessMap, rx, ry);
    if (baseMaps.bumpMap) {
      params.bumpMap = cloneWithRepeat(baseMaps.bumpMap, rx, ry);
      params.bumpScale = 0.005;
    }
    if (baseMaps.normalMap) params.normalMap = cloneWithRepeat(baseMaps.normalMap, rx, ry);
  }
  return new THREE.MeshStandardMaterial(params);
}

function addWallPlane(parent, w, h, pos, rotY, mat, receiveShadow = true) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.y = rotY;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

function addSkirting(parent, w, h, d, pos, mat, rotY = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.y = rotY;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function buildFloor(roomGroup, maxAnisotropy) {
  const { w, d } = ROOM_DIMS;
  const floorMaps = createMeetingFloorTileMaps(maxAnisotropy);
  const floorParams = {
    color: 0xf4efe6,
    roughness: 0.16,
    metalness: 0.04,
    envMapIntensity: 1.05
  };

  if (floorMaps && typeof floorMaps === 'object') {
    if (floorMaps.map) floorParams.map = cloneWithRepeat(floorMaps.map, 9, 8);
    if (floorMaps.roughnessMap) floorParams.roughnessMap = cloneWithRepeat(floorMaps.roughnessMap, 9, 8);
    if (floorMaps.bumpMap) {
      floorParams.bumpMap = cloneWithRepeat(floorMaps.bumpMap, 9, 8);
      floorParams.bumpScale = 0.003;
    }
    if (floorMaps.normalMap) floorParams.normalMap = cloneWithRepeat(floorMaps.normalMap, 9, 8);
  }

  const floorMat = new THREE.MeshStandardMaterial(floorParams);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  roomGroup.add(floor);

  // Subtle ambient-occlusion strips along wall-floor junctions
  const aoTex = createLinearAOTexture(256);
  if (aoTex) {
    const aoMat = new THREE.MeshBasicMaterial({
      map: aoTex,
      transparent: true,
      opacity: 0.32,
      depthWrite: false
    });
    const stripW = 0.34;
    const strips = [
      { size: [d, stripW], pos: [-w / 2 + stripW / 2, 0.002, 0], rotZ: -Math.PI / 2 },
      { size: [d, stripW], pos: [w / 2 - stripW / 2, 0.002, 0], rotZ: Math.PI / 2 },
      { size: [w, stripW], pos: [0, 0.002, -d / 2 + stripW / 2], rotZ: Math.PI },
      { size: [w, stripW], pos: [0, 0.002, d / 2 - stripW / 2], rotZ: 0 }
    ];
    for (const s of strips) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(s.size[0], s.size[1]), aoMat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = s.rotZ;
      m.position.set(s.pos[0], s.pos[1], s.pos[2]);
      roomGroup.add(m);
    }
  }
}

function buildLeftWall(roomGroup, plasterMaps, skirtingMat, maxAnisotropy) {
  const { w, d, h } = ROOM_DIMS;
  const xLeft = -w / 2; // -3.7
  const doorCenterZ = 1.98;
  const doorW = 1.12;
  const doorH = 2.40;
  const doorZMin = doorCenterZ - doorW / 2; // 1.42
  const doorZMax = doorCenterZ + doorW / 2; // 2.54

  // Plaster segments framing the recessed glass door
  const seg1Len = doorZMin - (-d / 2); // 4.82
  const seg1Mat = makePlasterMaterial(plasterMaps, 0xb8bcc2, 4.8, 3.0);
  addWallPlane(roomGroup, seg1Len, h, [xLeft, h / 2, -d / 2 + seg1Len / 2], Math.PI / 2, seg1Mat);

  const seg2Len = d / 2 - doorZMax; // 0.86
  const seg2Mat = makePlasterMaterial(plasterMaps, 0xb8bcc2, 0.9, 3.0);
  addWallPlane(roomGroup, seg2Len, h, [xLeft, h / 2, doorZMax + seg2Len / 2], Math.PI / 2, seg2Mat);

  const headerH = h - doorH; // 0.55
  const headerMat = makePlasterMaterial(plasterMaps, 0xb8bcc2, 1.1, 0.6);
  addWallPlane(roomGroup, doorW, headerH, [xLeft, doorH + headerH / 2, doorCenterZ], Math.PI / 2, headerMat);

  // Skirting along left wall plaster segments
  addSkirting(roomGroup, 0.018, 0.10, seg1Len, [xLeft + 0.009, 0.05, -d / 2 + seg1Len / 2], skirtingMat);
  addSkirting(roomGroup, 0.018, 0.10, seg2Len, [xLeft + 0.009, 0.05, doorZMax + seg2Len / 2], skirtingMat);

  // Glass door + blind at z = 1.98
  const doorGroup = new THREE.Group();
  doorGroup.position.set(xLeft, 0, doorCenterZ);
  roomGroup.add(doorGroup);

  const blackMetalMat = new THREE.MeshStandardMaterial({
    color: 0x16181c,
    roughness: 0.34,
    metalness: 0.68,
    envMapIntensity: 0.9
  });

  const frameT = 0.052;
  const frameD = 0.085;
  // Left/right jambs, top header, bottom kick rail
  const jambL = new THREE.Mesh(new THREE.BoxGeometry(frameD, doorH, frameT), blackMetalMat);
  jambL.position.set(0, doorH / 2, -doorW / 2 + frameT / 2);
  jambL.castShadow = true;
  doorGroup.add(jambL);

  const jambR = new THREE.Mesh(new THREE.BoxGeometry(frameD, doorH, frameT), blackMetalMat);
  jambR.position.set(0, doorH / 2, doorW / 2 - frameT / 2);
  jambR.castShadow = true;
  doorGroup.add(jambR);

  const doorHeader = new THREE.Mesh(new THREE.BoxGeometry(frameD, frameT, doorW), blackMetalMat);
  doorHeader.position.set(0, doorH - frameT / 2, 0);
  doorGroup.add(doorHeader);

  const doorSill = new THREE.Mesh(new THREE.BoxGeometry(frameD, 0.035, doorW), blackMetalMat);
  doorSill.position.set(0, 0.0175, 0);
  doorGroup.add(doorSill);

  // Dark corridor recess behind door so narrow glass edge strips look deep
  const corridorBackMat = new THREE.MeshStandardMaterial({
    color: 0x14171c,
    roughness: 0.9,
    metalness: 0.05
  });
  const corridorBack = new THREE.Mesh(new THREE.PlaneGeometry(doorW + 0.1, doorH + 0.1), corridorBackMat);
  corridorBack.position.set(-0.18, doorH / 2, 0);
  corridorBack.rotation.y = Math.PI / 2;
  doorGroup.add(corridorBack);

  // Tinted door glass
  const doorGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1f2830,
    transparent: true,
    opacity: 0.42,
    roughness: 0.08,
    metalness: 0.15,
    envMapIntensity: 1.3,
    depthWrite: false
  });
  const doorGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(doorW - frameT * 2, doorH - frameT - 0.035),
    doorGlassMat
  );
  doorGlass.position.set(-0.01, doorH / 2, 0);
  doorGlass.rotation.y = Math.PI / 2;
  doorGroup.add(doorGlass);

  // Cream roller blind covering most of the door glass, leaving narrow glass strips on sides
  const blindMat = new THREE.MeshStandardMaterial({
    color: 0xe6dec8,
    roughness: 0.85,
    metalness: 0.02,
    emissive: 0x262015,
    emissiveIntensity: 0.14
  });
  const blindW = 0.84;
  const blindH = 2.16;
  const doorBlind = new THREE.Mesh(new THREE.BoxGeometry(0.008, blindH, blindW), blindMat);
  doorBlind.position.set(0.012, 0.12 + blindH / 2, 0);
  doorBlind.castShadow = true;
  doorBlind.receiveShadow = true;
  doorGroup.add(doorBlind);

  const rollerMat = new THREE.MeshStandardMaterial({ color: 0xd8d3c8, roughness: 0.45, metalness: 0.2 });
  const topRoller = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, blindW + 0.04, 16), rollerMat);
  topRoller.rotation.x = Math.PI / 2;
  topRoller.position.set(0.015, 2.30, 0);
  doorGroup.add(topRoller);

  const bottomRail = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.024, blindW + 0.01), rollerMat);
  bottomRail.position.set(0.014, 0.12, 0);
  doorGroup.add(bottomRail);

  // Pull cord on left side of door blind
  const cordMat = new THREE.MeshStandardMaterial({ color: 0xdcd9d0, roughness: 0.6 });
  const pullCord = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 1.55, 8), cordMat);
  pullCord.position.set(0.02, 1.48, -blindW / 2 - 0.02);
  doorGroup.add(pullCord);

  // Brushed stainless door handle
  const handleMat = new THREE.MeshStandardMaterial({ color: 0xc8ccd0, roughness: 0.28, metalness: 0.85 });
  const handlePlate = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.18, 0.036), handleMat);
  handlePlate.position.set(0.045, 1.02, -doorW / 2 + 0.09);
  doorGroup.add(handlePlate);
  const handleLever = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.018, 0.11), handleMat);
  handleLever.position.set(0.068, 1.02, -doorW / 2 + 0.13);
  doorGroup.add(handleLever);

  // Split AC unit above door at y = 2.61, z = 1.98
  const acGroup = new THREE.Group();
  acGroup.position.set(xLeft + 0.11, 2.61, doorCenterZ);
  roomGroup.add(acGroup);

  const acBodyMat = new THREE.MeshStandardMaterial({
    color: 0xe9e4d9,
    roughness: 0.34,
    metalness: 0.06,
    envMapIntensity: 0.6
  });
  const acBody = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.29, 1.08, 4, 0.032), acBodyMat);
  acBody.castShadow = true;
  acBody.receiveShadow = true;
  acGroup.add(acBody);

  const acVentMat = new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.7 });
  const acVentSlot = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.045, 0.94), acVentMat);
  acVentSlot.position.set(0.095, -0.095, 0);
  acGroup.add(acVentSlot);

  const acLouver = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.012, 0.92), acBodyMat);
  acLouver.position.set(0.108, -0.105, 0);
  acLouver.rotation.z = -0.35;
  acGroup.add(acLouver);

  const acSeam = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.006, 1.02), new THREE.MeshStandardMaterial({ color: 0xbcb6aa, roughness: 0.6 }));
  acSeam.position.set(0.11, 0.02, 0);
  acGroup.add(acSeam);

  const acLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.005, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x52d17c })
  );
  acLed.position.set(0.112, -0.035, -0.40);
  acGroup.add(acLed);

  // Walnut accent panel near back-left corner at z = -3.06
  const woodMaps = createWoodMaps('walnut', maxAnisotropy);
  const walnutParams = {
    color: 0x6f472b,
    roughness: 0.48,
    metalness: 0.04,
    envMapIntensity: 0.55
  };
  if (woodMaps && typeof woodMaps === 'object') {
    if (woodMaps.map) walnutParams.map = cloneWithRepeat(woodMaps.map, 1, 3);
    if (woodMaps.roughnessMap) walnutParams.roughnessMap = cloneWithRepeat(woodMaps.roughnessMap, 1, 3);
    if (woodMaps.bumpMap) {
      walnutParams.bumpMap = cloneWithRepeat(woodMaps.bumpMap, 1, 3);
      walnutParams.bumpScale = 0.006;
    }
  }
  const walnutMat = new THREE.MeshStandardMaterial(walnutParams);
  const walnutPanel = new THREE.Mesh(new THREE.BoxGeometry(0.028, h, 0.46), walnutMat);
  walnutPanel.position.set(xLeft + 0.014, h / 2, -3.06);
  walnutPanel.receiveShadow = true;
  walnutPanel.castShadow = true;
  roomGroup.add(walnutPanel);
}

function buildRightWall(roomGroup, plasterMaps, skirtingMat, maxAnisotropy) {
  const { w, d, h } = ROOM_DIMS;
  const xRight = w / 2; // +3.7

  // Charcoal feature wall
  const charcoalMat = makePlasterMaterial(plasterMaps, 0x2b2e33, 6.8, 3.0, {
    roughness: 0.86,
    envMapIntensity: 0.25
  });
  addWallPlane(roomGroup, d, h, [xRight, h / 2, 0], -Math.PI / 2, charcoalMat);

  // Cream/stone skirting along right wall
  addSkirting(roomGroup, 0.022, 0.12, d, [xRight - 0.011, 0.06, 0], skirtingMat);

  // Large abstract monochrome/slate mural on right wall
  const muralTex = createAbstractWallArtTexture(maxAnisotropy);
  const muralMat = new THREE.MeshStandardMaterial({
    map: muralTex || null,
    color: muralTex ? 0xffffff : 0x454a52,
    roughness: 0.62,
    metalness: 0.03,
    envMapIntensity: 0.35
  });
  const muralW = 5.65;
  const muralH = 2.54;
  const mural = new THREE.Mesh(new THREE.PlaneGeometry(muralW, muralH), muralMat);
  mural.position.set(xRight - 0.008, 1.54, -0.05);
  mural.rotation.y = -Math.PI / 2;
  mural.receiveShadow = true;
  roomGroup.add(mural);
}

function buildBackWindowWallAndExterior(roomGroup, plasterMaps, skirtingMat, maxAnisotropy) {
  const { w, d, h } = ROOM_DIMS;
  const zBack = -d / 2; // -3.4
  const winStartX = -2.35;
  const winEndX = w / 2; // 3.70
  const winTotalW = winEndX - winStartX; // 6.05

  // Solid plaster section on back-left: x in [-3.7, -2.35]
  const solidW = winStartX - (-w / 2); // 1.35
  const solidMat = makePlasterMaterial(plasterMaps, 0xb8bcc2, 1.4, 3.0);
  addWallPlane(roomGroup, solidW, h, [-w / 2 + solidW / 2, h / 2, zBack], 0, solidMat);
  addSkirting(roomGroup, solidW, 0.10, 0.018, [-w / 2 + solidW / 2, 0.05, zBack + 0.009], skirtingMat);

  // Black aluminum window mullions & transoms
  const mullionMat = new THREE.MeshStandardMaterial({
    color: 0x16181c,
    roughness: 0.35,
    metalness: 0.68,
    envMapIntensity: 0.9
  });

  const frameGroup = new THREE.Group();
  roomGroup.add(frameGroup);

  const mulW = 0.048;
  const mulD = 0.07;

  // Horizontal bars: bottom sill, mid transom (y=1.12), upper transom (y=2.24), top header
  const horizYs = [0.025, 1.12, 2.24, h - 0.025];
  for (const hy of horizYs) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(winTotalW, mulW, mulD), mullionMat);
    bar.position.set(winStartX + winTotalW / 2, hy, zBack);
    bar.castShadow = true;
    bar.receiveShadow = true;
    frameGroup.add(bar);
  }

  // Vertical mullions dividing into 6 panes (3 main blind bays + intermediate mullions)
  const vertXs = [-2.35, -1.34, -0.35, 0.67, 1.70, 2.70, 3.676];
  for (const vx of vertXs) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(mulW, h, mulD), mullionMat);
    bar.position.set(vx, h / 2, zBack);
    bar.castShadow = true;
    bar.receiveShadow = true;
    frameGroup.add(bar);
  }

  // Window glass pane
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd6e6f2,
    transparent: true,
    opacity: 0.16,
    roughness: 0.05,
    metalness: 0.08,
    envMapIntensity: 1.45,
    depthWrite: false
  });
  const glassMesh = new THREE.Mesh(new THREE.PlaneGeometry(winTotalW - 0.04, h - 0.06), glassMat);
  glassMesh.position.set(winStartX + winTotalW / 2, h / 2, zBack);
  roomGroup.add(glassMesh);

  // 3 Roller Blinds across the window wall
  const blindFabricMat = new THREE.MeshStandardMaterial({
    color: 0xb4b8be,
    roughness: 0.85,
    metalness: 0.02,
    transparent: true,
    opacity: 0.92,
    emissive: 0x1a1e24,
    emissiveIntensity: 0.18
  });
  const cassetteMat = new THREE.MeshStandardMaterial({
    color: 0xdadce0,
    roughness: 0.4,
    metalness: 0.25
  });

  const blinds = [
    { x0: -2.33, x1: -0.37, drop: 0.64 }, // left bay (higher, matching reference photo)
    { x0: -0.33, x1: 1.68, drop: 0.96 },  // center bay
    { x0: 1.72, x1: 3.66, drop: 0.96 }    // right bay
  ];

  for (const b of blinds) {
    const bw = b.x1 - b.x0;
    const bx = (b.x0 + b.x1) / 2;
    const topY = h - 0.04;
    const blindZ = zBack + 0.085;

    // Top cassette
    const cassette = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.065, 0.065), cassetteMat);
    cassette.position.set(bx, topY - 0.032, blindZ);
    cassette.castShadow = true;
    roomGroup.add(cassette);

    // Blind fabric sheet
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.02, b.drop, 0.008), blindFabricMat);
    sheet.position.set(bx, topY - 0.06 - b.drop / 2, blindZ);
    sheet.castShadow = true;
    sheet.receiveShadow = true;
    roomGroup.add(sheet);

    // Weighted bottom bar
    const weightBar = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.01, 0.024, 0.018), cassetteMat);
    weightBar.position.set(bx, topY - 0.06 - b.drop, blindZ);
    roomGroup.add(weightBar);
  }

  // Dusk Terrace Exterior (z < -3.4)
  const extGroup = new THREE.Group();
  roomGroup.add(extGroup);

  const terraceFloorMat = new THREE.MeshStandardMaterial({
    color: 0x3b352f,
    roughness: 0.78,
    metalness: 0.05
  });
  const terraceFloor = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 4.2), terraceFloorMat);
  terraceFloor.rotation.x = -Math.PI / 2;
  terraceFloor.position.set(0.6, -0.04, zBack - 2.1);
  extGroup.add(terraceFloor);

  // Dusk exterior backdrop + side wraps so no angle through windows shows void
  const duskTex = createDuskExteriorTexture(maxAnisotropy);
  const duskMat = new THREE.MeshStandardMaterial({
    map: duskTex || null,
    color: duskTex ? 0xffffff : 0x1e2c40,
    emissive: 0x18263a,
    emissiveMap: duskTex || null,
    emissiveIntensity: 0.75,
    roughness: 0.9
  });
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(10.0, 4.6), duskMat);
  backdrop.position.set(0.6, 1.85, zBack - 3.9);
  extGroup.add(backdrop);

  const sideWrapMat = new THREE.MeshStandardMaterial({
    color: 0x1c2533,
    emissive: 0x111926,
    emissiveIntensity: 0.5,
    roughness: 0.9
  });
  const leftWrap = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.6), sideWrapMat);
  leftWrap.position.set(-4.3, 1.85, zBack - 2.0);
  leftWrap.rotation.y = Math.PI / 2;
  extGroup.add(leftWrap);

  const rightWrap = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.6), sideWrapMat);
  rightWrap.position.set(5.3, 1.85, zBack - 2.0);
  rightWrap.rotation.y = -Math.PI / 2;
  extGroup.add(rightWrap);

  // Exterior planter box & lush dusk foliage along the glass
  const planterMat = new THREE.MeshStandardMaterial({ color: 0x2c2b29, roughness: 0.85 });
  const planter = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.42, 0.55), planterMat);
  planter.position.set(0.7, 0.17, zBack - 0.52);
  extGroup.add(planter);

  const foliageMats = [
    new THREE.MeshStandardMaterial({ color: 0x1e3524, roughness: 0.82 }),
    new THREE.MeshStandardMaterial({ color: 0x28452e, roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ color: 0x17291c, roughness: 0.85 })
  ];
  const bushPositions = [
    [-1.95, 0.62, -3.95, 0.34],
    [-1.45, 0.78, -4.02, 0.42],
    [-0.95, 0.58, -3.92, 0.30],
    [-0.45, 0.65, -4.00, 0.36],
    [0.25, 0.52, -3.94, 0.28],
    [0.95, 0.72, -3.98, 0.38],
    [1.65, 0.56, -3.94, 0.31],
    [2.35, 0.68, -4.02, 0.37],
    [3.05, 0.60, -3.96, 0.34]
  ];
  bushPositions.forEach(([bx, by, bz, br], idx) => {
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(br, 1), foliageMats[idx % foliageMats.length]);
    bush.position.set(bx, by, bz);
    bush.scale.set(1.15, 0.95, 0.9);
    extGroup.add(bush);
  });

  // Outdoor terrace tables & chairs visible through the dusk glass
  const extWoodMat = new THREE.MeshStandardMaterial({ color: 0x6b4b32, roughness: 0.65 });
  const extMetalMat = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.5, metalness: 0.5 });
  for (const [tx, tz] of [[0.35, -5.05], [2.35, -5.25]]) {
    const tTop = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.035, 20), extWoodMat);
    tTop.position.set(tx, 0.72, tz);
    extGroup.add(tTop);
    const tCol = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.72, 12), extMetalMat);
    tCol.position.set(tx, 0.36, tz);
    extGroup.add(tCol);
  }
}

function buildFrontWall(roomGroup, plasterMaps, skirtingMat) {
  const { w, d, h } = ROOM_DIMS;
  const zFront = d / 2; // +3.4

  // FrontSide only so camera orbiting slightly outside +Z never gets blocked
  const frontMat = makePlasterMaterial(plasterMaps, 0xb8bcc2, 7.4, 3.0, {
    side: THREE.FrontSide
  });
  addWallPlane(roomGroup, w, h, [0, h / 2, zFront], Math.PI, frontMat);

  const frontSkirtMat = skirtingMat.clone();
  frontSkirtMat.side = THREE.FrontSide;
  const skirt = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.10), frontSkirtMat);
  skirt.position.set(0, 0.05, zFront - 0.005);
  skirt.rotation.y = Math.PI;
  skirt.receiveShadow = true;
  roomGroup.add(skirt);

  // Subtle wall switch plate on front-left wall
  const switchPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.09, 0.012),
    new THREE.MeshStandardMaterial({ color: 0xe8e6e0, roughness: 0.4, metalness: 0.1 })
  );
  switchPlate.position.set(-2.95, 1.25, zFront - 0.006);
  roomGroup.add(switchPlate);
}

function buildCeiling(ceilingGroup, maxAnisotropy) {
  const { w, d, h } = ROOM_DIMS;

  // Ceiling acoustic tile plane
  const tileMaps = createCeilingTileMaps(maxAnisotropy);
  const tileParams = {
    color: 0xeae6dc,
    roughness: 0.9,
    metalness: 0.02,
    envMapIntensity: 0.3
  };
  if (tileMaps && typeof tileMaps === 'object') {
    if (tileMaps.map) tileParams.map = cloneWithRepeat(tileMaps.map, 12, 11);
    if (tileMaps.roughnessMap) tileParams.roughnessMap = cloneWithRepeat(tileMaps.roughnessMap, 12, 11);
    if (tileMaps.bumpMap) {
      tileParams.bumpMap = cloneWithRepeat(tileMaps.bumpMap, 12, 11);
      tileParams.bumpScale = 0.006;
    }
  }
  const tileMat = new THREE.MeshStandardMaterial(tileParams);
  const ceilingPlane = new THREE.Mesh(new THREE.PlaneGeometry(w, d), tileMat);
  ceilingPlane.position.set(0, h, 0);
  ceilingPlane.rotation.x = Math.PI / 2;
  ceilingPlane.receiveShadow = true;
  ceilingGroup.add(ceilingPlane);

  // Black T-bar suspended grid (12 x 11 tiles)
  const gridMat = new THREE.MeshStandardMaterial({
    color: 0x16181c,
    roughness: 0.42,
    metalness: 0.55
  });
  const cols = 12;
  const rows = 11;
  const barW = 0.024;
  const barH = 0.016;

  for (let i = 0; i <= cols; i++) {
    const x = -w / 2 + (i * w) / cols;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(barW, barH, d), gridMat);
    bar.position.set(x, h - barH / 2, 0);
    ceilingGroup.add(bar);
  }
  for (let j = 0; j <= rows; j++) {
    const z = -d / 2 + (j * d) / rows;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, barH, barW), gridMat);
    bar.position.set(0, h - barH / 2, z);
    ceilingGroup.add(bar);
  }

  // Exported emissive materials for lighting toggle (Warm / Daylight)
  const diffuserMat = new THREE.MeshStandardMaterial({
    color: 0xfff4e0,
    emissive: 0xffdfb0,
    emissiveIntensity: 1.85,
    roughness: 0.25,
    metalness: 0.05
  });

  const ceilingGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff6e8,
    emissive: 0xffe4bc,
    emissiveIntensity: 2.2,
    roughness: 0.22,
    metalness: 0.04,
    transparent: true,
    opacity: 0.94
  });

  // Recessed circular LED downlights
  const bezelMat = new THREE.MeshStandardMaterial({ color: 0xd8d6d0, roughness: 0.35, metalness: 0.4 });
  const downlightCoords = [
    [-2.15, -2.16], [0.0, -2.16], [2.15, -2.16],
    [-2.15, -0.31], [0.0, -0.31], [2.15, -0.31],
    [-2.15, 1.54],  [0.0, 1.54],  [2.15, 1.54]
  ];
  for (const [lx, lz] of downlightCoords) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.062, 0.088, 24), bezelMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(lx, h - 0.004, lz);
    ceilingGroup.add(ring);

    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.062, 24), diffuserMat);
    disc.rotation.x = Math.PI / 2;
    disc.position.set(lx, h - 0.005, lz);
    ceilingGroup.add(disc);
  }

  // Square louvered HVAC ceiling diffusers
  const hvacMat = new THREE.MeshStandardMaterial({ color: 0xdcdad4, roughness: 0.48, metalness: 0.3 });
  const hvacDarkMat = new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.8 });
  const hvacCoords = [
    [-2.16, 1.54],
    [0.92, 0.31],
    [-0.92, -1.54]
  ];
  // Offset slightly from downlights if needed so they sit in clean tiles
  hvacCoords[0] = [-2.16, 0.93];

  for (const [hx, hz] of hvacCoords) {
    const ventGroup = new THREE.Group();
    ventGroup.position.set(hx, h - 0.006, hz);
    ceilingGroup.add(ventGroup);

    const backing = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.48), hvacDarkMat);
    backing.rotation.x = Math.PI / 2;
    ventGroup.add(backing);

    for (const size of [0.50, 0.36, 0.22, 0.10]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(size, 0.012, size), hvacMat);
      frame.position.y = -0.004;
      // Use perimeter bars for outer frames so dark gaps show between louvers
      if (size > 0.15) {
        const t = 0.025;
        const barN = new THREE.Mesh(new THREE.BoxGeometry(size, 0.012, t), hvacMat);
        barN.position.set(0, -0.005, -size / 2 + t / 2);
        const barS = barN.clone();
        barS.position.z = size / 2 - t / 2;
        const barE = new THREE.Mesh(new THREE.BoxGeometry(t, 0.012, size - t * 2), hvacMat);
        barE.position.set(size / 2 - t / 2, -0.005, 0);
        const barW2 = barE.clone();
        barW2.position.x = -size / 2 + t / 2;
        ventGroup.add(barN, barS, barE, barW2);
      } else {
        ventGroup.add(frame);
      }
    }
  }

  // 3 Cylindrical Pendant Lamps over the conference table (x = -1.55)
  const pendantMat = new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.35, metalness: 0.65 });
  for (const pz of [0.65, -0.55, -1.75]) {
    const pGroup = new THREE.Group();
    pGroup.position.set(-1.55, h, pz);
    ceilingGroup.add(pGroup);

    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.02, 16), pendantMat);
    canopy.position.y = -0.01;
    pGroup.add(canopy);

    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.56, 8), pendantMat);
    cord.position.y = -0.29;
    pGroup.add(cord);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.052, 0.11, 20), pendantMat);
    cap.position.y = -0.625;
    pGroup.add(cap);

    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.22, 20), ceilingGlowMat);
    shade.position.y = -0.79;
    pGroup.add(shade);

    const bottomRing = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.014, 20), pendantMat);
    bottomRing.position.y = -0.905;
    pGroup.add(bottomRing);
  }

  // Black Track Light Rail near back-right window wall
  const trackGroup = new THREE.Group();
  trackGroup.position.set(1.15, h - 0.03, -2.38);
  ceilingGroup.add(trackGroup);

  const trackRail = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.028, 0.036), pendantMat);
  trackGroup.add(trackRail);

  for (const sx of [-0.48, 0.0, 0.48]) {
    const spotHolder = new THREE.Group();
    spotHolder.position.set(sx, -0.04, 0);
    trackGroup.add(spotHolder);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.05, 8), pendantMat);
    stem.position.y = 0.02;
    spotHolder.add(stem);

    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.11, 16), pendantMat);
    head.rotation.x = 0.55;
    head.rotation.z = -0.25;
    head.position.y = -0.025;
    spotHolder.add(head);

    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.032, 16), diffuserMat);
    lens.position.set(0.012, -0.058, -0.032);
    lens.rotation.x = Math.PI / 2 + 0.55;
    spotHolder.add(lens);
  }

  return { diffuserMat, ceilingGlowMat };
}

export function buildRoom(scene, maxAnisotropy = 8) {
  const roomGroup = new THREE.Group();
  roomGroup.name = 'meeting-room-shell';

  const ceilingGroup = new THREE.Group();
  ceilingGroup.name = 'meeting-room-ceiling';
  roomGroup.add(ceilingGroup);

  const plasterMaps = createPlasterMaps(maxAnisotropy);
  const skirtingMat = new THREE.MeshStandardMaterial({
    color: 0xe6dfd3,
    roughness: 0.34,
    metalness: 0.04,
    envMapIntensity: 0.65
  });

  buildFloor(roomGroup, maxAnisotropy);
  buildLeftWall(roomGroup, plasterMaps, skirtingMat, maxAnisotropy);
  buildRightWall(roomGroup, plasterMaps, skirtingMat, maxAnisotropy);
  buildBackWindowWallAndExterior(roomGroup, plasterMaps, skirtingMat, maxAnisotropy);
  buildFrontWall(roomGroup, plasterMaps, skirtingMat);

  const { diffuserMat, ceilingGlowMat } = buildCeiling(ceilingGroup, maxAnisotropy);

  if (scene) {
    scene.add(roomGroup);
  }

  return { roomGroup, ceilingGroup, diffuserMat, ceilingGlowMat };
}
