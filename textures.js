import * as THREE from 'three';

// Small, self-contained canvas texture factory. All color maps are authored in
// sRGB; scalar and vector maps remain linear, as required by Three.js.
const SIZE = 512;
const MAX_ANISOTROPY = 8;

function canvas2d(width = SIZE, height = SIZE) {
  if (typeof document === 'undefined') throw new Error('Procedural textures require a browser canvas.');
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c;
}

function color(hex, fallback = '#888888') {
  if (typeof hex === 'number') return `#${hex.toString(16).padStart(6, '0').slice(-6)}`;
  if (typeof hex === 'string') return hex;
  return fallback;
}

function rgb(hex) {
  const c = new THREE.Color(color(hex));
  return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
}

function rgba(hex, alpha = 1) {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

function noise(ctx, amount = 0.1, step = 2, base = null) {
  const { width: w, height: h } = ctx.canvas;
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const n = (Math.random() - 0.5) * 255 * amount;
      const b = base || [128, 128, 128];
      img.data[i] = Math.max(0, Math.min(255, b[0] + n));
      img.data[i + 1] = Math.max(0, Math.min(255, b[1] + n));
      img.data[i + 2] = Math.max(0, Math.min(255, b[2] + n));
      img.data[i + 3] = 255;
    }
  }
  const overlay = canvas2d(w, h);
  overlay.getContext('2d').putImageData(img, 0, 0);
  ctx.save();
  ctx.globalAlpha = Math.min(0.18, amount * 0.6);
  ctx.globalCompositeOperation = 'soft-light';
  ctx.drawImage(overlay, 0, 0);
  ctx.restore();
}

function tex(canvas, { srgb = true, repeat = [1, 1], wrap = true, anisotropy = MAX_ANISOTROPY } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  return t;
}

function mapSet(colorCanvas, normalCanvas, roughCanvas, opts = {}) {
  const map = tex(colorCanvas, opts);
  const normalMap = normalCanvas ? tex(normalCanvas, { ...opts, srgb: false }) : null;
  const roughnessMap = roughCanvas ? tex(roughCanvas, { ...opts, srgb: false }) : null;
  return { map, normalMap, roughnessMap };
}

function flatNormal(hex = '#8080ff') {
  const c = canvas2d(4, 4), x = c.getContext('2d');
  x.fillStyle = hex; x.fillRect(0, 0, 4, 4);
  return c;
}

function solidCanvas(hex, w = SIZE, h = SIZE) {
  const c = canvas2d(w, h), x = c.getContext('2d');
  x.fillStyle = color(hex); x.fillRect(0, 0, w, h);
  return c;
}

function weaveSet(base, style = 'plain', scale = 1, anisotropy) {
  const c = canvas2d(SIZE, SIZE), ctx = c.getContext('2d');
  ctx.fillStyle = color(base); ctx.fillRect(0, 0, SIZE, SIZE);
  const [r, g, b] = rgb(base);
  const contrast = Math.max(9, Math.min(26, Math.round((r + g + b) / 30)));
  const dark = `rgba(0,0,0,${contrast / 170})`, light = 'rgba(255,255,255,0.12)';
  const spacing = Math.max(3, Math.round(7 / scale));
  if (style === 'twill') {
    for (let y = -SIZE; y < SIZE * 2; y += spacing) {
      ctx.strokeStyle = dark; ctx.lineWidth = Math.max(1, spacing * 0.42);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(SIZE, y + SIZE * 0.52); ctx.stroke();
      ctx.strokeStyle = light; ctx.lineWidth = Math.max(1, spacing * 0.16);
      ctx.beginPath(); ctx.moveTo(0, y - 1); ctx.lineTo(SIZE, y + SIZE * 0.52 - 1); ctx.stroke();
    }
  } else if (style === 'knit') {
    for (let y = 0; y < SIZE; y += spacing * 2) for (let x = 0; x < SIZE; x += spacing) {
      ctx.strokeStyle = dark; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(x + ((y / spacing) % 2) * spacing / 2, y + spacing / 2, spacing * .34, spacing * .72, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = light; ctx.beginPath(); ctx.ellipse(x + ((y / spacing) % 2) * spacing / 2, y + spacing / 2, spacing * .22, spacing * .58, 0, 0, Math.PI * 2); ctx.stroke();
    }
  } else {
    for (let i = 0; i < SIZE; i += spacing) {
      ctx.fillStyle = dark; ctx.fillRect(i, 0, 1, SIZE); ctx.fillRect(0, i, SIZE, 1);
      ctx.fillStyle = light; ctx.fillRect(i + 1, 0, 1, SIZE); ctx.fillRect(0, i + 1, SIZE, 1);
    }
  }
  noise(ctx, 0.035, 2, [r, g, b]);
  const n = canvas2d(SIZE, SIZE), nx = n.getContext('2d');
  nx.fillStyle = '#8080ff'; nx.fillRect(0, 0, SIZE, SIZE);
  for (let y = 0; y < SIZE; y += spacing) for (let x = 0; x < SIZE; x += spacing) {
    nx.fillStyle = style === 'twill' ? '#8580f5' : '#8383f7'; nx.fillRect(x, y, spacing * .45, spacing * .45);
  }
  const rough = solidCanvas('#dedede');
  noise(rough.getContext('2d'), 0.16, 3, [218, 218, 218]);
  return mapSet(c, n, rough, { repeat: [2, 2], anisotropy });
}

function woodSet(base, grain = '#b68a53', { repeat = [2, 2], oak = false, anisotropy } = {}) {
  const c = canvas2d(SIZE, SIZE), ctx = c.getContext('2d');
  ctx.fillStyle = color(base); ctx.fillRect(0, 0, SIZE, SIZE);
  const g = ctx.createLinearGradient(0, 0, SIZE, 0);
  g.addColorStop(0, rgba(base, .04)); g.addColorStop(.18, rgba(grain, .24));
  g.addColorStop(.3, rgba(base, .03)); g.addColorStop(.54, rgba(grain, .16));
  g.addColorStop(.72, rgba(base, .02)); g.addColorStop(1, rgba(grain, .22));
  ctx.fillStyle = g; ctx.fillRect(0, 0, SIZE, SIZE);
  for (let i = 0; i < 95; i++) {
    const y = Math.random() * SIZE, amp = 1 + Math.random() * (oak ? 5 : 3);
    ctx.beginPath(); ctx.moveTo(0, y);
    for (let x = 0; x <= SIZE; x += 16) ctx.lineTo(x, y + Math.sin(x / (oak ? 33 : 58) + i) * amp + Math.sin(x / 8 + i) * .6);
    ctx.strokeStyle = i % 4 === 0 ? rgba(grain, .25) : 'rgba(50,30,16,0.07)';
    ctx.lineWidth = i % 5 === 0 ? 2 : 1; ctx.stroke();
  }
  for (let i = 0; i < 4; i++) {
    const x = Math.random() * SIZE, y = Math.random() * SIZE;
    ctx.strokeStyle = rgba(grain, .22); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x, y, 16 + Math.random() * 18, 4 + Math.random() * 7, .05, 0, Math.PI * 2); ctx.stroke();
  }
  const n = flatNormal();
  const nx = n.getContext('2d');
  for (let y = 0; y < SIZE; y += 12) {
    const shade = Math.round(118 + Math.random() * 20);
    nx.fillStyle = `rgb(${shade},128,250)`; nx.fillRect(0, y, SIZE, 2);
  }
  const rough = solidCanvas('#c8c8c8'); noise(rough.getContext('2d'), .1, 4, [198, 198, 198]);
  return mapSet(c, n, rough, { repeat, anisotropy });
}

export function createRoomEnvironment(renderer, world) {
  // Soft studio-like room lighting in a procedural cubemap, with warm practical
  // lights and a cool window side. Renderer/world args are accepted for API fit.
  const faces = [];
  const warm = world !== false;
  const faceColors = warm
    ? ['#d7d1c5', '#8e98a2', '#bfc6cc', '#4b5662', '#aaa99f', '#7f8c99']
    : ['#d7e0e8', '#8699ad', '#d2dce5', '#4b5c6e', '#c4d2df', '#8395a8'];
  for (let i = 0; i < 6; i++) {
    const c = canvas2d(256, 256), x = c.getContext('2d');
    const grad = x.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, i === 4 ? (warm ? '#f5ead2' : '#f0f5ff') : faceColors[i]);
    grad.addColorStop(.58, faceColors[i]); grad.addColorStop(1, '#28313b');
    x.fillStyle = grad; x.fillRect(0, 0, 256, 256);
    // ceiling fixtures and daylight aperture
    if (i === 2 || i === 4) {
      for (let k = 0; k < 4; k++) {
        x.fillStyle = i === 4 && warm ? 'rgba(255,226,168,.62)' : 'rgba(245,248,255,.55)';
        x.beginPath(); x.ellipse(42 + k * 58, 44 + (k % 2) * 16, 22, 7, 0, 0, Math.PI * 2); x.fill();
      }
    }
    faces.push(c);
  }
  const env = new THREE.CubeTexture(faces);
  env.colorSpace = THREE.SRGBColorSpace;
  env.mapping = THREE.CubeReflectionMapping;
  env.needsUpdate = true;
  return env;
}

export function createPlasterMaps(anisotropy) {
  const c = solidCanvas('#d7d3ca'); noise(c.getContext('2d'), .075, 2, [215, 211, 202]);
  const n = flatNormal(); noise(n.getContext('2d'), .06, 3, [128, 128, 250]);
  const r = solidCanvas('#eeeeee'); noise(r.getContext('2d'), .1, 3, [232, 232, 232]);
  return mapSet(c, n, r, { repeat: [3, 2], anisotropy });
}

export function createMeetingFloorTileMaps(anisotropy) {
  const c = canvas2d(), x = c.getContext('2d');
  x.fillStyle = '#e6e1d7'; x.fillRect(0, 0, SIZE, SIZE);
  const tile = SIZE / 2;
  for (let row = 0; row < 2; row++) for (let col = 0; col < 2; col++) {
    const px = col * tile, py = row * tile;
    const g = x.createLinearGradient(px, py, px + tile, py + tile);
    g.addColorStop(0, '#f4f0e9'); g.addColorStop(.5, '#e8e3da'); g.addColorStop(1, '#dcd7ce');
    x.fillStyle = g; x.fillRect(px + 2, py + 2, tile - 4, tile - 4);
    x.fillStyle = 'rgba(255,255,255,.24)'; x.fillRect(px + 12, py + 10, tile - 24, 3);
  }
  noise(x, .024, 1, [232, 227, 218]);
  x.strokeStyle = 'rgba(126,119,108,.28)'; x.lineWidth = 3;
  x.beginPath(); x.moveTo(0, 0); x.lineTo(SIZE, 0); x.moveTo(0, SIZE / 2); x.lineTo(SIZE, SIZE / 2); x.moveTo(0, SIZE); x.lineTo(SIZE, SIZE); x.moveTo(0, 0); x.lineTo(0, SIZE); x.moveTo(SIZE / 2, 0); x.lineTo(SIZE / 2, SIZE); x.moveTo(SIZE, 0); x.lineTo(SIZE, SIZE); x.stroke();
  const n = flatNormal('#8080ff');
  const r = solidCanvas('#bdbdbd');
  return mapSet(c, n, r, { repeat: [3.7, 3.4], anisotropy });
}

export function createCeilingTileMaps(anisotropy) {
  const c = canvas2d(), x = c.getContext('2d');
  x.fillStyle = '#d5d4ce'; x.fillRect(0, 0, SIZE, SIZE);
  const step = SIZE / 4;
  for (let y = 0; y < SIZE; y += step) for (let xx = 0; xx < SIZE; xx += step) {
    const g = x.createLinearGradient(xx, y, xx + step, y + step);
    g.addColorStop(0, '#efeee8'); g.addColorStop(1, '#d7d6d0');
    x.fillStyle = g; x.fillRect(xx + 3, y + 3, step - 6, step - 6);
    x.strokeStyle = 'rgba(114,117,116,.45)'; x.lineWidth = 2; x.strokeRect(xx + 2, y + 2, step - 4, step - 4);
  }
  const n = flatNormal(); const r = solidCanvas('#e0e0e0');
  return mapSet(c, n, r, { repeat: [3, 3], anisotropy });
}

export function createWoodMaps(variant, anisotropy) {
  const v = typeof variant === 'string' ? variant : '#70462c';
  const lower = v.toLowerCase();
  return woodSet(lower.includes('walnut') ? '#553725' : color(v, '#805d3e'), lower.includes('walnut') ? '#9a7046' : '#a47a4b', { repeat: [2, 2], anisotropy });
}

export function createLightOakMaps(anisotropy) {
  return woodSet('#c5a879', '#e3c898', { repeat: [2.4, 4], oak: true, anisotropy });
}

export function createChairMeshMaps(anisotropy) {
  const c = canvas2d(), x = c.getContext('2d');
  x.fillStyle = '#151a1c'; x.fillRect(0, 0, SIZE, SIZE);
  const gap = 9;
  for (let y = 0; y < SIZE; y += gap) for (let xx = 0; xx < SIZE; xx += gap) {
    x.fillStyle = ((xx / gap + y / gap) % 2) ? '#20272a' : '#111618';
    x.beginPath(); x.arc(xx + 2, y + 2, 2.2, 0, Math.PI * 2); x.fill();
  }
  const n = flatNormal(); const nx = n.getContext('2d');
  for (let y = 0; y < SIZE; y += gap) for (let xx = 0; xx < SIZE; xx += gap) {
    nx.fillStyle = '#8880f4'; nx.fillRect(xx, y, 3, 3);
  }
  return mapSet(c, n, solidCanvas('#c8c8c8'), { repeat: [3, 3], anisotropy });
}

export function createAbstractWallArtTexture(anisotropy) {
  const c = canvas2d(768, 512), x = c.getContext('2d');
  const bg = x.createLinearGradient(0, 0, 768, 512);
  bg.addColorStop(0, '#e7e1d6'); bg.addColorStop(.5, '#c9c4bd'); bg.addColorStop(1, '#eee9df');
  x.fillStyle = bg; x.fillRect(0, 0, 768, 512);
  // layered charcoal, muted rust, and ivory gestural shapes
  x.fillStyle = '#252b2e'; x.beginPath(); x.moveTo(88, 390); x.bezierCurveTo(205, 250, 140, 112, 316, 74); x.bezierCurveTo(392, 156, 290, 236, 386, 296); x.bezierCurveTo(276, 339, 274, 408, 88, 390); x.fill();
  x.fillStyle = '#676663'; x.beginPath(); x.ellipse(486, 195, 176, 76, -.43, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#a66048'; x.beginPath(); x.moveTo(396, 431); x.bezierCurveTo(445, 330, 575, 340, 650, 248); x.bezierCurveTo(667, 378, 558, 468, 396, 431); x.fill();
  x.strokeStyle = '#f2eee5'; x.lineWidth = 20; x.lineCap = 'round'; x.beginPath(); x.moveTo(135, 308); x.bezierCurveTo(263, 225, 294, 125, 434, 110); x.stroke();
  x.strokeStyle = 'rgba(35,39,39,.62)'; x.lineWidth = 8; x.beginPath(); x.moveTo(75, 460); x.bezierCurveTo(233, 418, 282, 470, 354, 356); x.stroke();
  for (let i = 0; i < 130; i++) { x.fillStyle = i % 3 ? 'rgba(38,42,44,.12)' : 'rgba(255,255,255,.28)'; x.fillRect(Math.random() * 768, Math.random() * 512, 1 + Math.random() * 10, 1 + Math.random() * 3); }
  return tex(c, { wrap: false, anisotropy });
}

export function createDuskExteriorTexture(anisotropy) {
  const c = canvas2d(1024, 512), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#17243a'); g.addColorStop(.45, '#596780'); g.addColorStop(.72, '#c47e65'); g.addColorStop(1, '#252f3c');
  x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
  // far skyline and terrace silhouette
  for (let i = 0; i < 25; i++) {
    const xx = i * 44 - 8, h = 70 + Math.random() * 120;
    x.fillStyle = i % 2 ? '#202b38' : '#283444'; x.fillRect(xx, 286 - h, 34, h + 115);
    for (let wy = 306 - h; wy < 286; wy += 19) for (let wx = xx + 6; wx < xx + 31; wx += 12) {
      x.fillStyle = Math.random() > .55 ? 'rgba(255,207,138,.72)' : 'rgba(144,177,207,.28)'; x.fillRect(wx, wy, 4, 7);
    }
  }
  x.fillStyle = '#19232b'; x.fillRect(0, 390, 1024, 122);
  x.fillStyle = '#35423d'; x.beginPath(); x.moveTo(0, 424); x.lineTo(150, 378); x.lineTo(340, 421); x.lineTo(516, 383); x.lineTo(720, 425); x.lineTo(1024, 390); x.lineTo(1024, 512); x.lineTo(0, 512); x.fill();
  // tiny warm terrace lamps
  for (let i = 0; i < 8; i++) { x.fillStyle = 'rgba(255,210,137,.8)'; x.beginPath(); x.arc(55 + i * 135, 413 + Math.sin(i) * 17, 3, 0, Math.PI * 2); x.fill(); }
  return tex(c, { wrap: false, anisotropy });
}

export function createLaptopScreenTexture(variant) {
  const c = canvas2d(512, 320), x = c.getContext('2d');
  const pink = variant === undefined || variant === null || variant === 0 || variant === 'pink';
  const g = x.createLinearGradient(0, 0, 512, 320);
  g.addColorStop(0, pink ? '#342938' : '#142332'); g.addColorStop(1, pink ? '#d889a8' : '#6aa7c2');
  x.fillStyle = g; x.fillRect(0, 0, 512, 320);
  x.fillStyle = 'rgba(255,255,255,.85)'; x.font = '600 27px system-ui'; x.fillText(pink ? 'MEETING NOTES' : 'ROOM STUDIO', 30, 52);
  x.fillStyle = 'rgba(255,255,255,.6)'; x.fillRect(30, 72, 180, 2);
  for (let i = 0; i < 5; i++) { x.fillStyle = `rgba(255,255,255,${.48 - i * .05})`; x.fillRect(32, 104 + i * 27, 170 + (i % 3) * 55, 5); }
  x.fillStyle = pink ? '#f5c2d0' : '#a8d7e7'; x.beginPath(); x.roundRect(335, 92, 130, 152, 12); x.fill();
  x.fillStyle = pink ? '#b76584' : '#3c7c97'; x.beginPath(); x.arc(400, 145, 28, 0, Math.PI * 2); x.fill();
  x.fillStyle = 'rgba(20,25,32,.45)'; x.fillRect(0, 292, 512, 28);
  return tex(c, { wrap: false });
}

export function createContactShadowTexture(opacity = 0.55) {
  const c = canvas2d(256, 256), x = c.getContext('2d');
  const g = x.createRadialGradient(128, 128, 4, 128, 128, 124);
  g.addColorStop(0, `rgba(13,17,22,${opacity})`); g.addColorStop(.42, `rgba(13,17,22,${opacity * .55})`); g.addColorStop(1, 'rgba(13,17,22,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  return tex(c, { wrap: false });
}

export function createLinearAOTexture(size = 256) {
  const c = canvas2d(size, size), x = c.getContext('2d');
  const g = x.createRadialGradient(size / 2, size / 2, size * .08, size / 2, size / 2, size * .7);
  g.addColorStop(0, '#252525'); g.addColorStop(.45, '#777777'); g.addColorStop(1, '#ffffff');
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  return tex(c, { srgb: false, wrap: false });
}

export function createPoloFabricMaps(anisotropy) { return weaveSet('#242a40', 'knit', 1, anisotropy); }
export function createTrousersFabricMaps(anisotropy) { return weaveSet('#252a30', 'twill', 1.2, anisotropy); }
export function createSkinMaps(anisotropy) {
  const c = canvas2d(), x = c.getContext('2d');
  // Neutral luminance pore & undertone variation map so material.color sets accurate skin tone without double-darkening
  const g = x.createLinearGradient(0, 0, SIZE, SIZE);
  g.addColorStop(0, '#f4ede8'); g.addColorStop(0.5, '#ebe2dc'); g.addColorStop(1, '#f3ece7');
  x.fillStyle = g; x.fillRect(0, 0, SIZE, SIZE);
  noise(x, 0.032, 2, [218, 198, 186]);
  noise(x, 0.018, 3, [242, 232, 224]);
  const n = flatNormal(); noise(n.getContext('2d'), 0.022, 2, [128, 128, 249]);
  return mapSet(c, n, solidCanvas('#dcdcdc'), { repeat: [2, 2], anisotropy });
}

export function createHairMaps(anisotropy) {
  const c = canvas2d(), x = c.getContext('2d');
  // High-contrast neutral strand pattern so hair material color tints cleanly across dark, brown, and grey hair
  x.fillStyle = '#c8c4c0'; x.fillRect(0, 0, SIZE, SIZE);
  for (let i = 0; i < 1100; i++) {
    const px = Math.random() * SIZE, py = Math.random() * SIZE;
    x.strokeStyle = i % 4 === 0 ? 'rgba(255,252,246,0.28)' : 'rgba(28,24,22,0.34)';
    x.lineWidth = 0.6 + Math.random() * 1.4;
    x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + 2, py + 12, px + Math.sin(i) * 5, py + 28); x.stroke();
  }
  const n = flatNormal('#8080ff');
  return mapSet(c, n, solidCanvas('#b8b8b8'), { repeat: [2, 2], anisotropy });
}

export function createEyeTexture(anisotropy, iris = '#382315') {
  const c = canvas2d(512, 256), x = c.getContext('2d');
  // Warm, softly shaded sclera (never glowing white)
  const sg = x.createRadialGradient(256, 128, 50, 256, 128, 250);
  sg.addColorStop(0, '#dfd4ca');
  sg.addColorStop(0.65, '#cbbab0');
  sg.addColorStop(1, '#a99489');
  x.fillStyle = sg; x.fillRect(0, 0, 512, 256);

  // Subtle upper & lower eyelid ambient occlusion shadow so eyes sit naturally in sockets
  const lidAO = x.createLinearGradient(0, 0, 0, 256);
  lidAO.addColorStop(0, 'rgba(32,18,14,0.62)');
  lidAO.addColorStop(0.24, 'rgba(42,24,18,0.18)');
  lidAO.addColorStop(0.55, 'rgba(42,24,18,0.0)');
  lidAO.addColorStop(0.84, 'rgba(46,28,22,0.16)');
  lidAO.addColorStop(1, 'rgba(34,20,16,0.45)');
  x.fillStyle = lidAO; x.fillRect(0, 0, 512, 256);

  // Corner caruncle / shadow tint on left & right edges
  const cornerAO = x.createLinearGradient(0, 0, 512, 0);
  cornerAO.addColorStop(0, 'rgba(135,76,68,0.48)');
  cornerAO.addColorStop(0.18, 'rgba(135,76,68,0.0)');
  cornerAO.addColorStop(0.82, 'rgba(135,76,68,0.0)');
  cornerAO.addColorStop(1, 'rgba(135,76,68,0.48)');
  x.fillStyle = cornerAO; x.fillRect(0, 0, 512, 256);

  // Proportioned iris (slightly wider in U to read circular on the almond eye patch)
  const cx = 256, cy = 128;
  x.save();
  x.translate(cx, cy);
  x.scale(1.12, 1.0);
  const ir = 88;
  const grad = x.createRadialGradient(0, 0, 18, 0, 0, ir);
  grad.addColorStop(0, '#140c08');
  grad.addColorStop(0.26, color(iris));
  grad.addColorStop(0.76, '#231710');
  grad.addColorStop(0.92, '#120d0a');
  grad.addColorStop(1, 'rgba(18,13,10,0.0)');
  x.fillStyle = grad; x.beginPath(); x.arc(0, 0, ir, 0, Math.PI * 2); x.fill();

  for (let i = 0; i < 110; i++) {
    const a = (i / 110) * Math.PI * 2, r0 = 28, r1 = 44 + (i % 7) * 5;
    x.strokeStyle = i % 3 === 0 ? 'rgba(195,152,110,0.22)' : 'rgba(14,10,8,0.34)';
    x.lineWidth = 1.2;
    x.beginPath(); x.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); x.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); x.stroke();
  }
  // Natural pupil & soft realistic catchlight
  x.fillStyle = '#090808'; x.beginPath(); x.arc(0, 0, 34, 0, Math.PI * 2); x.fill();
  x.fillStyle = 'rgba(255,250,244,0.72)'; x.beginPath(); x.arc(-18, -22, 9, 0, Math.PI * 2); x.fill();
  x.fillStyle = 'rgba(255,250,244,0.28)'; x.beginPath(); x.arc(20, 18, 4.5, 0, Math.PI * 2); x.fill();
  x.restore();
  return tex(c, { wrap: false, anisotropy });
}

export function createRefinedHeadMaps(image, anisotropy) {
  const c = canvas2d(512, 512), x = c.getContext('2d');
  x.fillStyle = '#b97e5e'; x.fillRect(0, 0, 512, 512);
  if (image && image.complete !== false && (image.naturalWidth || image.width)) {
    try { x.drawImage(image, 0, 0, 512, 512); } catch { /* image not drawable yet; keep a valid skin map */ }
  }
  const n = flatNormal();
  const rough = solidCanvas('#d2d2d2');
  return mapSet(c, n, rough, { repeat: [1, 1], wrap: false, anisotropy });
}

export function createFabricMaps(hex, weave = 'plain', anisotropy) {
  return weaveSet(color(hex), String(weave || 'plain').toLowerCase(), 1, anisotropy);
}
