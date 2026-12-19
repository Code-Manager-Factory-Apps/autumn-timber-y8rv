import * as THREE from 'three';
import {
  surface,
  oval,
  sculpt,
  createFabricMaterial,
  createSkinMaterial,
  createNailMaterial,
  createHairMaterial,
  buildMorphedHead,
  buildSeatedLegs,
  buildArticulatedHand,
  buildHairStyle,
  buildEyeglasses,
} from './humanKit.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const color = (hex) => new THREE.Color(hex);

function tube(group, points, radius, material, name = '') {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => v3(...p)));
  const mesh = surface(group, new THREE.TubeGeometry(curve, Math.max(12, points.length * 6), radius, 10, false), material);
  mesh.name = name;
  return mesh;
}

function torso(group, mat, feminine = false) {
  const s = feminine ? 0.92 : 1;
  return sculpt(group, [
    [0, 0.525, -0.026, 0.17 * s, 0.12],
    [0, 0.558, -0.02, 0.225 * s, 0.153],
    [0, 0.615, -0.025, 0.235 * s, 0.157],
    [0, 0.704, -0.026, 0.226 * s, 0.15],
    [0, 0.805, -0.035, 0.229 * s, 0.151],
    [0, 0.928, -0.037, 0.25 * s, 0.145],
    [0, 1.034, -0.031, 0.267 * s, 0.13],
    [0, 1.103, -0.032, 0.238 * s, 0.11],
    [0, 1.145, -0.035, 0.15 * s, 0.085],
    [0, 1.166, -0.038, 0.075 * s, 0.066],
  ], mat, 40);
}

function neckAndCollar(group, skin, shirt, shirtHex = '#f2eee5') {
  const neckSkin = skin || createSkinMaterial('#c88e6b', 4);
  sculpt(group, [[0, 1.105, -0.04, 0.072, 0.064], [0, 1.165, -0.04, 0.063, 0.06], [0, 1.23, -0.04, 0.06, 0.058]], neckSkin, 24);
  const light = shirt || new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.8 });
  // Two crisp collar leaves wrapping cleanly around the neckline.
  sculpt(group, [[-0.062, 1.15, -0.008, 0.024, 0.014], [-0.048, 1.174, 0.014, 0.02, 0.012], [-0.022, 1.186, 0.016, 0.014, 0.009]], light, 14);
  sculpt(group, [[0.062, 1.15, -0.008, 0.024, 0.014], [0.048, 1.174, 0.014, 0.02, 0.012], [0.022, 1.186, 0.016, 0.014, 0.009]], light, 14);
}

function makeLapels(group, mat, accent = null) {
  const lapelMat = accent || mat;
  sculpt(group, [[-0.068, 1.142, 0.042, 0.026, 0.012], [-0.112, 1.084, 0.094, 0.028, 0.014], [-0.078, 1.008, 0.105, 0.024, 0.013], [-0.014, 0.942, 0.108, 0.012, 0.01]], lapelMat, 16);
  sculpt(group, [[0.068, 1.142, 0.042, 0.026, 0.012], [0.112, 1.084, 0.094, 0.028, 0.014], [0.078, 1.008, 0.105, 0.024, 0.013], [0.014, 0.942, 0.108, 0.012, 0.01]], lapelMat, 16);
}

function armPair(group, { sleeve, skin, nail, pose = 'table', raisedSide = -1, sleeveDetail = null }) {
  for (const side of [-1, 1]) {
    const shoulder = [side * 0.19, 1.094, -0.025, 0.064, 0.072];
    if (pose === 'gesture' && side === raisedSide) {
      const elbow = [side * 0.305, 0.98, 0.075];
      const wrist = [side * 0.34, 1.065, 0.20];
      sculpt(group, [shoulder, [side * 0.24, 1.065, 0.0, 0.075, 0.082], [side * 0.29, 1.016, 0.045, 0.068, 0.071], [...elbow, 0.059, 0.058]], sleeve, 20);
      sculpt(group, [[...elbow, 0.056, 0.055], [side * 0.33, 1.005, 0.128, 0.049, 0.05], [side * 0.35, 1.038, 0.17, 0.041, 0.042], [...wrist, 0.034, 0.036]], skin, 18);
      const hand = buildArticulatedHand(group, side, v3(...wrist), v3(side * 0.18, 0.5, 0.85), skin, nail, 0.92);
      hand.name = `${side < 0 ? 'left' : 'right'} speaking hand`;
      // Fingers relaxed apart like a measured conversational gesture.
      if (sleeveDetail) oval(group, sleeveDetail, [side * 0.295, 1.015, 0.046], [0.012, 0.012, 0.012]);
    } else {
      const elbow = [side * 0.29, 0.914, 0.045];
      const forearmEnd = [side * 0.30, 0.78, 0.425 + (side < 0 ? -0.025 : 0.015)];
      const wrist = [forearmEnd[0], 0.775, forearmEnd[2] + 0.06];
      sculpt(group, [shoulder, [side * 0.24, 1.06, 0.005, 0.074, 0.08], [side * 0.276, 0.986, 0.027, 0.066, 0.07], [...elbow, 0.057, 0.06]], sleeve, 20);
      sculpt(group, [[...elbow, 0.054, 0.055], [side * 0.30, 0.86, 0.17, 0.049, 0.051], [side * 0.30, 0.795, 0.32, 0.042, 0.043], [...forearmEnd, 0.036, 0.037]], sleeve, 20);
      sculpt(group, [[...forearmEnd, 0.035, 0.036], [...wrist, 0.031, 0.032]], skin, 14);
      const hand = buildArticulatedHand(group, side, v3(...wrist), v3(0, 0.05, 1), skin, nail, 0.92);
      hand.name = `${side < 0 ? 'left' : 'right'} resting hand`;
      if (sleeveDetail) {
        tube(group, [[side * 0.283, 0.942, 0.052], [side * 0.299, 0.92, 0.068], [side * 0.302, 0.899, 0.076]], 0.003, sleeveDetail, 'cuff seam');
      }
    }
  }
}

function headFor(group, assets, a, persona) {
  const head = buildMorphedHead(assets, {
    headScale: 0.053,
    gender: persona.gender,
    skinHex: persona.skin,
    hairHex: persona.hair,
    irisHex: persona.iris,
    beard: persona.beard || (persona.gender === 'female' ? 'none' : 'none'),
    faceWidth: persona.faceWidth,
    jawWidth: persona.jawWidth,
    cheekbone: persona.cheekbone,
    chinLength: persona.chinLength,
    noseWidth: persona.noseWidth,
    browRidge: persona.browRidge,
    smile: persona.smile,
    warmth: persona.warmth ?? 0,
    lipTint: persona.gender === 'female' ? 0.28 : 0.1,
  }, a);
  const rig = new THREE.Group();
  rig.name = `${persona.id} head rig`;
  rig.position.set(persona.headX || 0, 1.238, -0.044);
  rig.rotation.y = persona.headYaw || 0;
  head.name = `${persona.id} detailed face`;
  head.position.set(0, 0, 0);
  rig.add(head);
  const hair = buildHairStyle(persona.hairStyle, createHairMaterial(persona.hair, persona.sheen, a));
  hair.name = `${persona.id} ${persona.hairStyle} hairstyle`;
  rig.add(hair);
  if (persona.glasses) {
    const glasses = buildEyeglasses(persona.glasses);
    glasses.name = `${persona.id} eyeglasses`;
    rig.add(glasses);
  }
  group.add(rig);
  return rig;
}

function buttonRow(group, hex = '#b7a88f') {
  const button = new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.36, metalness: 0.22 });
  for (const y of [0.91, 0.84, 0.77, 0.70]) oval(group, button, [0.008, y, 0.118], [0.006, 0.006, 0.003]);
}

function addBlazer(group, skin, jacket, shirt, seam, feminine = false) {
  torso(group, jacket, feminine);
  neckAndCollar(group, skin, shirt);
  makeLapels(group, jacket, jacket);
  // Subtle flush center seam along the tailored jacket front.
  tube(group, [[0, 0.94, 0.108], [0.002, 0.79, 0.122], [0.004, 0.63, 0.124], [0, 0.565, 0.106]], 0.0022, seam, 'jacket center seam');
  if (!feminine) buttonRow(group);
}

function buildR1(assets, seat, shadow, a) {
  const g = new THREE.Group(); g.name = 'R1 sage blazer colleague';
  const skin = createSkinMaterial('#d6aa8b', a), nail = createNailMaterial('#dcb8a8');
  const jacket = createFabricMaterial('#6d8370', 'fine-twill', a);
  const blouse = createFabricMaterial('#e6dfd3', 'plain', a);
  const skirt = createFabricMaterial('#333b37', 'twill', a);
  const seam = new THREE.MeshStandardMaterial({ color: '#566a58', roughness: 0.9 });
  addBlazer(g, skin, jacket, blouse, seam, true);
  // Clean flush V-neck blouse trim tucked neatly inside the blazer lapels (no protruding chest blob).
  sculpt(g, [[0, 1.148, 0.034, 0.036, 0.008], [0, 1.07, 0.088, 0.032, 0.008], [0, 0.995, 0.102, 0.018, 0.006]], blouse, 16);
  buildSeatedLegs(g, { legSpread: 0.13, hipWidth: 0.18, skirt: true, skirtLength: 'midi', skirtHex: '#333b37', skinHex: '#d6aa8b', shoeHex: '#35332f', heelHeight: 0.035 }, { skirtMat: skirt, skinMat: skin, shoeMat: new THREE.MeshPhysicalMaterial({ color: '#33302d', roughness: 0.31, clearcoat: 0.32 }), trouserMat: skirt }, shadow);
  armPair(g, { sleeve: jacket, skin, nail, sleeveDetail: seam });
  const p = { id: 'R1', gender: 'female', skin: '#d6aa8b', iris: '#4c382d', beard: 'none', faceWidth: 0.97, jawWidth: 0.9, cheekbone: 0.055, chinLength: -0.026, noseWidth: -0.028, browRidge: -0.018, smile: 0.02, warmth: 0.08, hairStyle: 'bun', hair: '#493b32', sheen: '#8a6d56', headYaw: -0.05 };
  headFor(g, assets, a, p);
  return seatGroup(g, seat, 'R1');
}

function buildR2(assets, seat, shadow, a) {
  const g = new THREE.Group(); g.name = 'R2 Mediterranean senior colleague';
  const skin = createSkinMaterial('#c28763', a), nail = createNailMaterial('#d0ae9d');
  const jacket = createFabricMaterial('#26374d', 'worsted-wool', a);
  const shirt = createFabricMaterial('#e5e9ed', 'poplin', a);
  const trim = new THREE.MeshStandardMaterial({ color: '#3b4e66', roughness: 0.86 });
  addBlazer(g, skin, jacket, shirt, trim, false);
  // Subtle flush shirt V-inset under the navy blazer.
  sculpt(g, [[0, 1.145, 0.036, 0.036, 0.008], [0, 1.055, 0.092, 0.028, 0.008], [0, 0.965, 0.106, 0.014, 0.006]], shirt, 14);
  buildSeatedLegs(g, { legSpread: 0.15, hipWidth: 0.19, trouserHex: '#30343d', shoeHex: '#252321' }, { trouserMat: createFabricMaterial('#30343d', 'wool-twill', a), shoeMat: new THREE.MeshPhysicalMaterial({ color: '#292624', roughness: 0.34, clearcoat: 0.28 }) }, shadow);
  armPair(g, { sleeve: jacket, skin, nail, pose: 'gesture', raisedSide: -1, sleeveDetail: trim });
  const p = { id: 'R2', gender: 'male', skin: '#c28763', iris: '#443229', beard: 'stubble', faceWidth: 1.03, jawWidth: 1.08, cheekbone: 0.028, chinLength: 0.03, noseWidth: 0.035, browRidge: 0.04, smile: 0.006, hairStyle: 'short-part', hair: '#6b6762', sheen: '#b0a596', headYaw: -0.08, glasses: '#51483e' };
  headFor(g, assets, a, p);
  return seatGroup(g, seat, 'R2');
}

function buildR3(assets, seat, shadow, a) {
  const g = new THREE.Group(); g.name = 'R3 burgundy blouse colleague';
  const skin = createSkinMaterial('#b9795c', a), nail = createNailMaterial('#cea99b');
  const blouse = createFabricMaterial('#792d3c', 'silk-crepe', a);
  const camisole = createFabricMaterial('#e2d2cc', 'plain', a);
  const skirt = createFabricMaterial('#302c31', 'stretch-wool', a);
  const fold = new THREE.MeshStandardMaterial({ color: '#612330', roughness: 0.86 });
  torso(g, blouse, true);
  neckAndCollar(g, skin, camisole);
  // Soft flush V-neckline trim.
  sculpt(g, [[-0.056, 1.142, 0.024, 0.022, 0.01], [-0.036, 1.085, 0.084, 0.018, 0.009], [0, 1.032, 0.102, 0.008, 0.007]], camisole, 14);
  sculpt(g, [[0.056, 1.142, 0.024, 0.022, 0.01], [0.036, 1.085, 0.084, 0.018, 0.009], [0, 1.032, 0.102, 0.008, 0.007]], camisole, 14);
  buildSeatedLegs(g, { legSpread: 0.125, hipWidth: 0.176, skirt: true, skirtLength: 'midi', skinHex: '#b9795c', heelHeight: 0.04, shoeHex: '#272327' }, { skirtMat: skirt, skinMat: skin, shoeMat: new THREE.MeshPhysicalMaterial({ color: '#292429', roughness: 0.32, clearcoat: 0.35 }), trouserMat: skirt }, shadow);
  armPair(g, { sleeve: blouse, skin, nail, sleeveDetail: fold });
  const p = { id: 'R3', gender: 'female', skin: '#b9795c', iris: '#30221d', beard: 'none', faceWidth: 0.98, jawWidth: 0.91, cheekbone: 0.06, chinLength: -0.024, noseWidth: -0.005, browRidge: -0.01, smile: 0.025, warmth: 0.1, hairStyle: 'long-wave', hair: '#211816', sheen: '#5e3d30', headYaw: 0.065 };
  headFor(g, assets, a, p);
  return seatGroup(g, seat, 'R3');
}

function buildR4(assets, seat, shadow, a) {
  const g = new THREE.Group(); g.name = 'R4 forest knit colleague';
  const skin = createSkinMaterial('#b88464', a), nail = createNailMaterial('#cca896');
  const knit = createFabricMaterial('#344b3b', 'fine-knit', a);
  const shirt = createFabricMaterial('#e9e6dc', 'oxford', a);
  const knitTrim = new THREE.MeshStandardMaterial({ color: '#273a2d', roughness: 0.92 });
  const trouser = createFabricMaterial('#34363a', 'wool-twill', a);
  torso(g, knit, false);
  neckAndCollar(g, skin, shirt);
  buildSeatedLegs(g, { legSpread: 0.15, hipWidth: 0.19, trouserHex: '#34363a', shoeHex: '#262320' }, { trouserMat: trouser, shoeMat: new THREE.MeshPhysicalMaterial({ color: '#292622', roughness: 0.36 }) }, shadow);
  armPair(g, { sleeve: knit, skin, nail, sleeveDetail: knitTrim });
  const p = { id: 'R4', gender: 'male', skin: '#b88464', iris: '#36261c', beard: 'none', faceWidth: 1.01, jawWidth: 1.05, cheekbone: 0.022, chinLength: 0.02, noseWidth: 0.015, browRidge: 0.028, smile: 0.012, hairStyle: 'quiff', hair: '#28211e', sheen: '#554439', headYaw: 0.03 };
  headFor(g, assets, a, p);
  return seatGroup(g, seat, 'R4');
}

function seatGroup(person, seat, id) {
  person.position.set(seat.x, 0, seat.z);
  person.rotation.y = seat.rotY;
  person.userData.seatId = id;
  person.userData.pose = id === 'R2' ? 'seated-speaking-gesture' : 'seated-attentive-at-table';
  return person;
}

export function buildRightColleagues(scene, assets, seats, sh, a) {
  const byId = new Map((seats || []).map((seat) => [seat.id, seat]));
  const definitions = [
    ['R1', buildR1],
    ['R2', buildR2],
    ['R3', buildR3],
    ['R4', buildR4],
  ];
  return definitions.map(([id, build]) => {
    const seat = byId.get(id);
    if (!seat) throw new Error(`Missing contracted mesh chair ${id}`);
    const person = build(assets || {}, seat, sh, a || 1);
    scene.add(person);
    return person;
  });
}
