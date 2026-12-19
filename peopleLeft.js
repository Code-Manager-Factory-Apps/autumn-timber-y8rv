import * as THREE from 'three';
import {
  surface,
  oval,
  sculpt,
  createSkinMaterial,
  createNailMaterial,
  createFabricMaterial,
  createHairMaterial,
  buildMorphedHead,
  buildSeatedLegs,
  buildArticulatedHand,
  buildHairStyle,
  buildEyeglasses,
} from './humanKit.js';
import { createLaptopScreenTexture } from './textures.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

function makePersonGroup(seat, name, pose) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(seat.x, 0, seat.z);
  g.rotation.y = seat.rotY;
  g.userData.seatId = seat.id;
  g.userData.pose = pose;
  return g;
}

function addNeck(group, skinMat, topY = 1.21, baseR = 0.054, topR = 0.049, zOff = -0.036) {
  sculpt(
    group,
    [
      [0, 1.115, zOff + 0.004, baseR * 1.08, baseR],
      [0, 1.155, zOff + 0.001, baseR * 0.96, baseR * 0.94],
      [0, topY, zOff - 0.004, topR, topR],
    ],
    skinMat,
    20
  );
}

function addHeadRig(group, assets, headOpts, hairStyle, hairMat, rigOpts, a) {
  const head = buildMorphedHead(assets, headOpts, a);
  if (!head) return null;

  const rig = new THREE.Group();
  rig.name = `${group.name}HeadRig`;
  rig.position.set(...rigOpts.pos);
  if (rigOpts.rot) {
    rig.rotation.set(rigOpts.rot[0], rigOpts.rot[1], rigOpts.rot[2]);
  }

  head.position.set(0, 0, 0);
  rig.add(head);

  const hair = buildHairStyle(hairStyle, hairMat);
  if (hair) rig.add(hair);

  if (rigOpts.glassesHex) {
    const glasses = buildEyeglasses(rigOpts.glassesHex);
    rig.add(glasses);
  }

  group.add(rig);
  return rig;
}

function addShoeMaterials(hex, roughness = 0.34, metalness = 0.08) {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(hex),
    roughness,
    metalness,
    clearcoat: 0.28,
    clearcoatRoughness: 0.3,
  });
}

function buildNotebookAndPen(group, x, z, yaw, coverHex = '#2c3d4f') {
  const prop = new THREE.Group();
  prop.position.set(x, 0.75, z);
  prop.rotation.y = yaw;

  const coverMat = new THREE.MeshStandardMaterial({ color: coverHex, roughness: 0.65 });
  const pageMat = new THREE.MeshStandardMaterial({ color: '#f2eee4', roughness: 0.88 });
  const penMat = new THREE.MeshStandardMaterial({ color: '#242830', roughness: 0.32, metalness: 0.55 });
  const clipMat = new THREE.MeshStandardMaterial({ color: '#c8b282', roughness: 0.28, metalness: 0.82 });

  const cover = surface(prop, new THREE.BoxGeometry(0.165, 0.008, 0.22), coverMat);
  cover.position.set(0, 0.004, 0);
  const pages = surface(prop, new THREE.BoxGeometry(0.156, 0.005, 0.212), pageMat);
  pages.position.set(0.003, 0.006, 0);

  const pen = surface(prop, new THREE.CylinderGeometry(0.0042, 0.0036, 0.135, 12), penMat);
  pen.rotation.x = Math.PI * 0.5;
  pen.rotation.z = 0.22;
  pen.position.set(0.108, 0.0045, 0.01);

  const clip = surface(prop, new THREE.CylinderGeometry(0.0048, 0.0048, 0.02, 10), clipMat);
  clip.rotation.x = Math.PI * 0.5;
  clip.rotation.z = 0.22;
  clip.position.set(0.118, 0.0045, -0.036);

  group.add(prop);
}

function buildSlimSilverLaptop(group, x, z, yaw, a) {
  const laptop = new THREE.Group();
  laptop.name = 'slimSilverLaptop';
  laptop.position.set(x, 0.75, z);
  laptop.rotation.y = yaw;

  const aluminum = new THREE.MeshStandardMaterial({
    color: '#d2d7df',
    roughness: 0.26,
    metalness: 0.78,
  });
  const darkKeys = new THREE.MeshStandardMaterial({
    color: '#20242b',
    roughness: 0.65,
    metalness: 0.1,
  });
  const trackpadMat = new THREE.MeshStandardMaterial({
    color: '#b8bec8',
    roughness: 0.34,
    metalness: 0.55,
  });

  let screenTex = null;
  try {
    screenTex = createLaptopScreenTexture(a || 4);
  } catch {
    screenTex = null;
  }
  const screenMat = new THREE.MeshStandardMaterial({
    map: screenTex,
    color: screenTex ? '#ffffff' : '#dce6f2',
    emissive: new THREE.Color('#8ab0d8'),
    emissiveIntensity: 0.28,
    roughness: 0.22,
    metalness: 0.04,
  });

  // Base deck
  const base = surface(laptop, new THREE.BoxGeometry(0.305, 0.011, 0.21), aluminum);
  base.position.set(0, 0.0055, 0);

  const keyWell = surface(laptop, new THREE.BoxGeometry(0.265, 0.002, 0.098), darkKeys);
  keyWell.position.set(0, 0.0112, 0.022);

  const trackpad = surface(laptop, new THREE.BoxGeometry(0.096, 0.0015, 0.062), trackpadMat);
  trackpad.position.set(0, 0.0112, -0.064);

  // Hinged display lid angled toward L4
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.011, 0.102);
  lidPivot.rotation.x = -0.28; // tilted slightly away from user (~106 deg open)
  laptop.add(lidPivot);

  const lid = surface(lidPivot, new THREE.BoxGeometry(0.305, 0.198, 0.0055), aluminum);
  lid.position.set(0, 0.099, 0);

  const bezel = surface(lidPivot, new THREE.BoxGeometry(0.295, 0.188, 0.002), darkKeys);
  bezel.position.set(0, 0.099, -0.0025);

  const display = surface(lidPivot, new THREE.PlaneGeometry(0.282, 0.174), screenMat);
  display.position.set(0, 0.101, -0.0038);
  display.rotation.y = Math.PI;

  group.add(laptop);
}

/**
 * L2: South Asian woman in cream blazer and teal silk blouse.
 */
function buildColleagueL2(assets, seat, sh, a) {
  const g = makePersonGroup(seat, 'colleagueL2', 'seated-attentive-listening');

  const skinHex = '#a56d4f';
  const skinMat = createSkinMaterial(skinHex, a);
  const nailMat = createNailMaterial('#d9a998');
  const creamBlazerMat = createFabricMaterial('#e8dfd1', 'twill', a);
  const tealBlouseMat = createFabricMaterial('#1b6b73', 'plain', a);
  const trouserMat = createFabricMaterial('#252a34', 'twill', a);
  const hairMat = createHairMaterial('#181311', '#42322b', a);
  const shoeMat = addShoeMaterials('#231b18');

  // Grounded seated legs in dark tailored trousers
  buildSeatedLegs(
    g,
    {
      hipWidth: 0.162,
      legSpread: 0.092,
      ankleCross: 1,
      heelHeight: 0.024,
      trouserHex: '#252a34',
      shoeHex: '#231b18',
    },
    { trouserMat, skinMat, shoeMat },
    sh
  );

  // Inner teal blouse torso
  sculpt(
    g,
    [
      [0, 0.535, -0.015, 0.142, 0.102],
      [0, 0.66, -0.01, 0.132, 0.096],
      [0, 0.78, -0.012, 0.13, 0.098],
      [0, 0.915, -0.012, 0.156, 0.118],
      [0, 1.025, -0.022, 0.168, 0.106],
      [0, 1.095, -0.03, 0.125, 0.082],
      [0, 1.132, -0.034, 0.068, 0.062],
    ],
    tealBlouseMat,
    24
  );

  // Subtle V-neck skin collarbone & gold pendant
  oval(g, skinMat, [0, 1.095, 0.022], [0.038, 0.028, 0.014]);
  const goldMat = new THREE.MeshStandardMaterial({ color: '#d7b46a', roughness: 0.25, metalness: 0.85 });
  oval(g, goldMat, [0, 1.058, 0.064], [0.007, 0.009, 0.003]);

  // Tailored cream blazer back & side panels (open front revealing teal blouse)
  sculpt(
    g,
    [
      [0, 0.53, -0.032, 0.154, 0.095],
      [0, 0.72, -0.028, 0.142, 0.09],
      [0, 0.92, -0.028, 0.17, 0.105],
      [0, 1.05, -0.032, 0.184, 0.098],
      [0, 1.11, -0.036, 0.14, 0.082],
    ],
    creamBlazerMat,
    24
  );

  // Blazer front panels + notched lapels
  for (const side of [-1, 1]) {
    sculpt(
      g,
      [
        [side * 0.092, 0.55, 0.036, 0.056, 0.052],
        [side * 0.088, 0.75, 0.042, 0.052, 0.048],
        [side * 0.088, 0.93, 0.048, 0.058, 0.052],
        [side * 0.094, 1.055, 0.03, 0.058, 0.046],
        [side * 0.066, 1.12, -0.01, 0.034, 0.032],
      ],
      creamBlazerMat,
      16
    );
    // Sculpted lapel fold
    sculpt(
      g,
      [
        [side * 0.048, 1.135, -0.012, 0.018, 0.014],
        [side * 0.062, 1.05, 0.052, 0.024, 0.014],
        [side * 0.052, 0.955, 0.088, 0.02, 0.012],
        [side * 0.044, 0.87, 0.086, 0.014, 0.01],
      ],
      creamBlazerMat,
      12
    );
  }

  // Arms: both forearms resting gracefully on the table near her notebook
  const armPaths = [
    {
      side: -1,
      pts: [
        [-0.175, 1.055, -0.025, 0.048, 0.054],
        [-0.228, 0.935, 0.025, 0.044, 0.048],
        [-0.242, 0.815, 0.14, 0.039, 0.042],
        [-0.19, 0.768, 0.325, 0.032, 0.034],
      ],
      wrist: [-0.184, 0.766, 0.345],
      dir: [0.32, -0.02, 0.95],
    },
    {
      side: 1,
      pts: [
        [0.175, 1.055, -0.025, 0.048, 0.054],
        [0.23, 0.94, 0.035, 0.044, 0.048],
        [0.24, 0.82, 0.165, 0.039, 0.042],
        [0.165, 0.768, 0.36, 0.032, 0.034],
      ],
      wrist: [0.158, 0.766, 0.38],
      dir: [-0.28, -0.02, 0.96],
    },
  ];

  armPaths.forEach(({ side, pts, wrist, dir }) => {
    sculpt(g, pts, creamBlazerMat, 16);
    // Subtle wrist skin cuff bridge
    oval(g, skinMat, wrist, [0.024, 0.021, 0.028]);
    buildArticulatedHand(g, side, v3(...wrist), v3(...dir), skinMat, nailMat, 0.92);
  });

  addNeck(g, skinMat, 1.2, 0.048, 0.044, -0.034);
  addHeadRig(
    g,
    assets,
    {
      gender: 'female',
      headScale: 0.05,
      skinHex,
      hairHex: '#181311',
      irisHex: '#231710',
      beard: 'none',
      faceWidth: 0.96,
      jawWidth: 0.89,
      cheekbone: 0.036,
      chinLength: -0.014,
      noseWidth: -0.012,
      browRidge: -0.018,
      smile: 0.018,
    },
    'long',
    hairMat,
    { pos: [0, 1.215, -0.038], rot: [-0.03, 0.18, -0.02] },
    a
  );

  buildNotebookAndPen(g, 0.02, 0.45, -0.14, '#24404a');
  return g;
}

/**
 * L3: Black man in light-blue Oxford shirt and charcoal tailored vest.
 */
function buildColleagueL3(assets, seat, sh, a) {
  const g = makePersonGroup(seat, 'colleagueL3', 'seated-engaged-discussion');

  const skinHex = '#5c3a28';
  const skinMat = createSkinMaterial(skinHex, a);
  const nailMat = createNailMaterial('#b98c78');
  const oxfordMat = createFabricMaterial('#8fb3d9', 'plain', a);
  const vestMat = createFabricMaterial('#2c3038', 'twill', a);
  const trouserMat = createFabricMaterial('#2d3138', 'twill', a);
  const hairMat = createHairMaterial('#151211', '#2e2622', a);
  const shoeMat = addShoeMaterials('#422a1c');

  buildSeatedLegs(
    g,
    {
      hipWidth: 0.184,
      legSpread: 0.138,
      ankleCross: 0,
      heelHeight: 0,
      trouserHex: '#2d3138',
      shoeHex: '#422a1c',
    },
    { trouserMat, skinMat, shoeMat },
    sh
  );

  // Light-blue Oxford shirt base torso & collar
  sculpt(
    g,
    [
      [0, 0.535, -0.01, 0.168, 0.118],
      [0, 0.67, -0.005, 0.172, 0.125],
      [0, 0.81, -0.008, 0.178, 0.13],
      [0, 0.945, -0.012, 0.205, 0.138],
      [0, 1.055, -0.02, 0.222, 0.126],
      [0, 1.12, -0.028, 0.155, 0.095],
      [0, 1.158, -0.032, 0.076, 0.07],
    ],
    oxfordMat,
    24
  );

  // Structured Oxford collar
  for (const side of [-1, 1]) {
    sculpt(
      g,
      [
        [side * 0.016, 1.148, 0.036, 0.012, 0.014],
        [side * 0.052, 1.15, 0.032, 0.014, 0.02],
        [side * 0.078, 1.158, -0.015, 0.012, 0.02],
        [side * 0.048, 1.168, -0.078, 0.011, 0.015],
      ],
      oxfordMat,
      12
    );
  }

  // Charcoal tailored vest cleanly enveloping the Oxford shirt torso (no shirt bleed-through)
  sculpt(
    g,
    [
      [0, 0.55, -0.008, 0.182, 0.132],
      [0, 0.70, -0.004, 0.186, 0.138],
      [0, 0.84, -0.008, 0.194, 0.144],
      [0, 0.96, -0.012, 0.214, 0.148],
      [0, 1.055, -0.020, 0.228, 0.134],
    ],
    vestMat,
    24
  );

  // Vest V-neck lapels & front buttons
  for (const side of [-1, 1]) {
    sculpt(
      g,
      [
        [side * 0.078, 1.095, 0.034, 0.026, 0.018],
        [side * 0.056, 1.015, 0.106, 0.024, 0.015],
        [side * 0.024, 0.93, 0.134, 0.022, 0.014],
      ],
      vestMat,
      12
    );
  }
  const btnMat = new THREE.MeshStandardMaterial({ color: '#17191d', roughness: 0.4, metalness: 0.2 });
  [0.88, 0.81, 0.74, 0.67].forEach((by) => {
    oval(g, btnMat, [0, by, 0.138], [0.0075, 0.0075, 0.004]);
  });

  // Rolled-up Oxford sleeves + bare forearms resting on the table
  [-1, 1].forEach((side) => {
    const xMul = side;
    // Upper sleeve in Oxford fabric down to mid-forearm
    sculpt(
      g,
      [
        [xMul * 0.198, 1.06, -0.022, 0.058, 0.064],
        [xMul * 0.252, 0.945, 0.01, 0.054, 0.058],
        [xMul * 0.268, 0.84, 0.115, 0.048, 0.05],
        [xMul * 0.252, 0.805, 0.195, 0.046, 0.047],
      ],
      oxfordMat,
      16
    );
    // Rolled cuff ring
    oval(g, oxfordMat, [xMul * 0.25, 0.802, 0.2], [0.048, 0.048, 0.024]);

    // Bare lower forearm to table wrist
    const wristX = side < 0 ? -0.155 : 0.145;
    const wristZ = side < 0 ? 0.375 : 0.395;
    sculpt(
      g,
      [
        [xMul * 0.248, 0.8, 0.205, 0.041, 0.042],
        [xMul * 0.215, 0.778, 0.285, 0.036, 0.037],
        [wristX, 0.768, wristZ, 0.031, 0.032],
      ],
      skinMat,
      14
    );

    const dir = side < 0 ? [0.35, -0.02, 0.94] : [-0.25, -0.02, 0.97];
    buildArticulatedHand(g, side, v3(wristX, 0.768, wristZ), v3(...dir), skinMat, nailMat, 1.0);
  });

  // Metallic wristwatch on left wrist
  const watchMat = new THREE.MeshStandardMaterial({ color: '#b4bac4', roughness: 0.26, metalness: 0.86 });
  oval(g, watchMat, [-0.165, 0.772, 0.358], [0.033, 0.033, 0.014]);

  addNeck(g, skinMat, 1.225, 0.06, 0.056, -0.034);
  addHeadRig(
    g,
    assets,
    {
      gender: 'male',
      headScale: 0.053,
      skinHex,
      hairHex: '#151211',
      irisHex: '#1b120d',
      beard: 'stubble',
      faceWidth: 1.01,
      jawWidth: 1.05,
      cheekbone: 0.024,
      chinLength: 0.016,
      noseWidth: 0.032,
      browRidge: 0.024,
      smile: 0.012,
    },
    'curl',
    hairMat,
    { pos: [0, 1.238, -0.038], rot: [0.02, -0.14, 0.01] },
    a
  );

  return g;
}

/**
 * L4: East Asian woman with glasses in camel knit typing on a slim silver laptop.
 */
function buildColleagueL4(assets, seat, sh, a) {
  const g = makePersonGroup(seat, 'colleagueL4', 'seated-typing-laptop');

  const skinHex = '#e0b89d';
  const skinMat = createSkinMaterial(skinHex, a);
  const nailMat = createNailMaterial('#ecc9bc');
  const camelKnitMat = createFabricMaterial('#c49a6c', 'knit', a);
  const skirtMat = createFabricMaterial('#2e2a28', 'twill', a);
  const hairMat = createHairMaterial('#151314', '#38343a', a);
  const shoeMat = addShoeMaterials('#241d19');

  // Tailored charcoal-brown midi skirt & low-heel pumps
  buildSeatedLegs(
    g,
    {
      skirt: true,
      skirtLength: 'midi',
      hipWidth: 0.158,
      legSpread: 0.088,
      ankleCross: 0,
      heelHeight: 0.022,
      trouserHex: '#2e2a28',
      shoeHex: '#241d19',
    },
    { skirtMat, skinMat, shoeMat },
    sh
  );

  // Camel fine-knit sweater torso (leaning slightly forward toward laptop)
  sculpt(
    g,
    [
      [0, 0.535, -0.012, 0.142, 0.1],
      [0, 0.665, -0.004, 0.134, 0.096],
      [0, 0.79, 0.004, 0.134, 0.098],
      [0, 0.92, 0.006, 0.156, 0.116],
      [0, 1.03, -0.004, 0.168, 0.104],
      [0, 1.1, -0.018, 0.122, 0.08],
      [0, 1.142, -0.024, 0.066, 0.06],
    ],
    camelKnitMat,
    24
  );

  // Ribbed mock-neck collar ring
  oval(g, camelKnitMat, [0, 1.148, -0.024], [0.062, 0.024, 0.058]);

  // Knit sleeves reaching forward to type on the slim silver laptop
  [-1, 1].forEach((side) => {
    const xMul = side;
    const wristX = side * 0.088;
    const wristZ = 0.375;
    sculpt(
      g,
      [
        [xMul * 0.168, 1.055, -0.008, 0.048, 0.054],
        [xMul * 0.218, 0.935, 0.045, 0.044, 0.048],
        [xMul * 0.222, 0.815, 0.175, 0.039, 0.041],
        [xMul * 0.145, 0.778, 0.3, 0.034, 0.035],
        [wristX, 0.774, wristZ, 0.029, 0.03],
      ],
      camelKnitMat,
      16
    );
    // Ribbed cuff & wrist skin bridge
    oval(g, camelKnitMat, [wristX, 0.774, wristZ - 0.01], [0.031, 0.031, 0.016]);
    oval(g, skinMat, [wristX, 0.773, wristZ + 0.006], [0.023, 0.02, 0.018]);

    const hand = buildArticulatedHand(
      g,
      side,
      v3(wristX, 0.774, wristZ + 0.01),
      v3(-side * 0.12, -0.14, 0.98),
      skinMat,
      nailMat,
      0.9
    );
    if (hand) hand.name = side < 0 ? 'l4LeftTypingHand' : 'l4RightTypingHand';
  });

  addNeck(g, skinMat, 1.205, 0.046, 0.042, -0.026);
  addHeadRig(
    g,
    assets,
    {
      gender: 'female',
      headScale: 0.049,
      skinHex,
      hairHex: '#151314',
      irisHex: '#1f1612',
      beard: 'none',
      faceWidth: 0.95,
      jawWidth: 0.88,
      cheekbone: 0.028,
      chinLength: -0.016,
      noseWidth: -0.022,
      browRidge: -0.022,
      smile: 0.01,
    },
    'bob',
    hairMat,
    {
      pos: [0, 1.215, -0.028],
      rot: [0.16, 0.02, 0],
      glassesHex: '#262428',
    },
    a
  );

  // Slim silver laptop directly in front of L4 on the oak conference table
  buildSlimSilverLaptop(g, 0.0, 0.51, 0.0, a);
  return g;
}

/**
 * Builds the three seated colleagues on the left side of the conference table (L2-L4).
 */
export function buildLeftColleagues(scene, assets, seats, sh, a) {
  const byId = new Map((seats || []).map((s) => [s.id, s]));
  const groups = [];

  const sL2 = byId.get('L2');
  if (sL2) {
    const g2 = buildColleagueL2(assets, sL2, sh, a);
    scene.add(g2);
    groups.push(g2);
  }

  const sL3 = byId.get('L3');
  if (sL3) {
    const g3 = buildColleagueL3(assets, sL3, sh, a);
    scene.add(g3);
    groups.push(g3);
  }

  const sL4 = byId.get('L4');
  if (sL4) {
    const g4 = buildColleagueL4(assets, sL4, sh, a);
    scene.add(g4);
    groups.push(g4);
  }

  return groups;
}
