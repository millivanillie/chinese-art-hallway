// siheyuan.js: a courtyard-style hallway inspired by a siheyuan (四合院),
// the traditional Chinese courtyard house: grey brick base, dark wooden
// lattice walls, red pillars, a grey tiled eave along the top, red lanterns,
// and a stone-paved walkway. There's no roof, so you can see the sky and the trees.
//
// The textures (brick, lattice, paving) are DRAWN BY CODE on a <canvas>,
// so no image files are needed. A CanvasTexture turns a drawing into a texture.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const SIHEYUAN_WALL_HEIGHT = 3.2; // lower than the gallery walls, so trees show above
const BAY = 2.4;          // distance between bay lines (matches the artwork spacing)
const PILLAR_RADIUS = 0.11;
const PILLAR_SPACING = BAY * 2; // a pillar every 2 bays (4.8 units)
let lanternCounter = 0;       // counts lantern spots across ALL sections, so the 3-on-1-off pattern never restarts
const PLINTH_HEIGHT = 0.45; // the grey brick base of the wall

// ---------- Textures drawn with code ----------
// makeCanvasTexture creates a canvas, lets `draw` paint on it, and wraps it
// in a texture that repeats (RepeatWrapping) so it can tile across big surfaces.
function makeCanvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Interlocking stone pavers laid in a "running bond": every other row is
// shifted by half a stone, like bricks in a wall.
function pavingTexture() {
  return makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#6f6a63'; // mortar (the gaps)
    ctx.fillRect(0, 0, w, h);
    const rows = 8, cols = 4;
    const sh = h / rows, sw = w / cols;
    for (let r = 0; r < rows; r++) {
      const shift = r % 2 === 0 ? 0 : sw / 2; // offset every other row
      for (let c = -1; c <= cols; c++) {
        // Slightly different grey for each stone, so it looks natural.
        const shade = 150 + Math.floor(Math.random() * 30);
        ctx.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade - 10})`;
        ctx.fillRect(c * sw + shift + 3, r * sh + 3, sw - 6, sh - 6);
      }
    }
  });
}

// Grey bricks for the wall's base.
function brickTexture() {
  return makeCanvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#55585a';
    ctx.fillRect(0, 0, w, h);
    const rows = 4, cols = 4;
    for (let r = 0; r < rows; r++) {
      const shift = r % 2 === 0 ? 0 : w / cols / 2;
      for (let c = -1; c <= cols; c++) {
        const shade = 110 + Math.floor(Math.random() * 25);
        ctx.fillStyle = `rgb(${shade}, ${shade + 3}, ${shade + 6})`;
        ctx.fillRect(c * (w / cols) + shift + 2, r * (h / rows) + 2, w / cols - 4, h / rows - 4);
      }
    }
  });
}

// Dark wooden wall with lattice window panels, like the doors in your photos.
// One drawing = one bay between two pillars.
function latticeTexture() {
  return makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#4a2e1f'; // dark wood
    ctx.fillRect(0, 0, w, h);
    // Two tall panels per bay
    for (const x0 of [w * 0.08, w * 0.54]) {
      const pw = w * 0.38;
      // Lattice window in the upper part
      ctx.fillStyle = '#2a1a12'; // dark opening behind the lattice
      ctx.fillRect(x0, h * 0.08, pw, h * 0.5);
      ctx.strokeStyle = '#6b4632';
      ctx.lineWidth = 5;
      for (let i = 1; i < 6; i++) { // vertical bars
        ctx.beginPath(); ctx.moveTo(x0 + (pw * i) / 6, h * 0.08); ctx.lineTo(x0 + (pw * i) / 6, h * 0.58); ctx.stroke();
      }
      for (let i = 1; i < 8; i++) { // horizontal bars
        ctx.beginPath(); ctx.moveTo(x0, h * 0.08 + (h * 0.5 * i) / 8); ctx.lineTo(x0 + pw, h * 0.08 + (h * 0.5 * i) / 8); ctx.stroke();
      }
      // Solid carved panel in the lower part
      ctx.fillStyle = '#5a3826';
      ctx.fillRect(x0, h * 0.64, pw, h * 0.3);
      ctx.strokeStyle = '#3a2418';
      ctx.strokeRect(x0 + 12, h * 0.67, pw - 24, h * 0.24);
    }
  });
}

// Plain vertical wooden planks, for the simpler courtyard of the early dynasties.
function plankTexture() {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    const planks = 8;
    for (let i = 0; i < planks; i++) {
      const shade = 70 + Math.floor(Math.random() * 18); // each plank a slightly different brown
      ctx.fillStyle = `rgb(${shade + 20}, ${shade}, ${shade - 25})`;
      ctx.fillRect((i * w) / planks, 0, w / planks, h);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';               // dark gap between planks
      ctx.fillRect((i * w) / planks, 0, 3, h);
    }
  });
}

// Grey roof tiles in ridged rows, for the eave along the top of the wall.
function tileTexture() {
  return makeCanvasTexture(256, 64, (ctx, w, h) => {
    for (let x = 0; x < w; x += 16) {
      const g = ctx.createLinearGradient(x, 0, x + 16, 0); // light-dark-light = rounded tile
      g.addColorStop(0, '#3d4246'); g.addColorStop(0.5, '#70767b'); g.addColorStop(1, '#3d4246');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 16, h);
    }
  });
}

// A painted band (frieze) under the eaves: blue-green panels with gold
// borders and a simple repeating pattern, like the painted beams in your photo.
function friezeTexture() {
  return makeCanvasTexture(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#1f4f5a';            // deep blue-green
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c9a23a';            // gold borders top and bottom
    ctx.fillRect(0, 0, w, 6);
    ctx.fillRect(0, h - 6, w, 6);
    for (let x = 16; x < w; x += 64) {    // a row of rounded medallions
      ctx.fillStyle = '#2f7a6a';
      ctx.beginPath(); ctx.ellipse(x + 16, h / 2, 22, 16, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#e0c060'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#b8322a';          // a red dot in the middle of each one
      ctx.beginPath(); ctx.arc(x + 16, h / 2, 5, 0, Math.PI * 2); ctx.fill();
    }
  });
}

// ---------- Weathered textures (full style only) ----------
// Real places are never perfectly clean. These versions add the marks of age:
// speckled stone, cracks, moss in the gaps, grime splashed up the wall bottoms,
// wood grain, and red paint that has faded and chipped.
//
// Each one is drawn TWICE at the same time:
//   map   the colours you see
//   bump  a black-and-white "height" picture: white = sticks out, black = sunk in.
//         three.js uses it to shade each pixel as if the surface were bumpy,
//         so the gaps between stones look sunken even though the floor is flat.
//         (It's a trick! The surface stays flat. That's why it's cheap.)
export function makeTexturePair(width, height, draw) {
  const colour = document.createElement('canvas');
  const heights = document.createElement('canvas');
  colour.width = heights.width = width;
  colour.height = heights.height = height;
  draw(colour.getContext('2d'), heights.getContext('2d'), width, height);
  const map = new THREE.CanvasTexture(colour);
  const bump = new THREE.CanvasTexture(heights); // no colorSpace: it's data, not colour
  for (const t of [map, bump]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bump };
}

// Copy a texture pair so one section can repeat/offset it differently.
function clonePair(pair, repeatX, repeatY, offsetX = 0) {
  const out = {};
  for (const key of ['map', 'bump']) {
    out[key] = pair[key].clone();
    out[key].needsUpdate = true;
    out[key].repeat.set(repeatX, repeatY);
    out[key].offset.x = offsetX;
  }
  return out;
}

const rand = (min, max) => min + Math.random() * (max - min);

// Lots of tiny dots of slightly lighter and darker colour: the "grain" of stone.
function speckle(ctx, x, y, w, h, count, dark = 0.18, light = 0.12) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = Math.random() < 0.5 ? `rgba(0,0,0,${rand(0, dark)})` : `rgba(255,255,255,${rand(0, light)})`;
    ctx.fillRect(x + Math.random() * w, y + Math.random() * h, rand(1, 3), rand(1, 3));
  }
}

// A jagged crack: a line that wanders a little at every step.
function crack(ctx, hctx, x, y, length) {
  let angle = Math.random() * Math.PI * 2;
  for (const [c, colour, width] of [[ctx, 'rgba(40,36,32,0.7)', 1.5], [hctx, '#202020', 2]]) {
    let px = x, py = y, a = angle;
    c.strokeStyle = colour; c.lineWidth = width;
    c.beginPath(); c.moveTo(px, py);
    for (let i = 0; i < length; i += 6) {
      a += rand(-0.6, 0.6);
      px += Math.cos(a) * 6; py += Math.sin(a) * 6;
      c.lineTo(px, py);
    }
    c.stroke();
  }
}

// Moss: a little cluster of green dots.
function moss(ctx, x, y, size) {
  for (let i = 0; i < size * 3; i++) {
    const g = Math.floor(rand(80, 120));
    ctx.fillStyle = `rgba(${g - 30}, ${g}, ${g - 50}, ${rand(0.4, 0.9)})`;
    ctx.beginPath();
    ctx.arc(x + rand(-size, size), y + rand(-size / 2, size / 2), rand(1, 3), 0, Math.PI * 2);
    ctx.fill();
  }
}

function weatheredPaving() {
  return makeTexturePair(512, 512, (ctx, hctx, w, h) => {
    ctx.fillStyle = '#5f5a52'; ctx.fillRect(0, 0, w, h);   // mortar
    hctx.fillStyle = '#303030'; hctx.fillRect(0, 0, w, h); // mortar sits LOW
    const rows = 8, cols = 4;
    const sh = h / rows, sw = w / cols;
    for (let r = 0; r < rows; r++) {
      const shift = r % 2 === 0 ? 0 : sw / 2;
      for (let c = -1; c <= cols; c++) {
        const x = c * sw + shift + 3, y = r * sh + 3, sw2 = sw - 6, sh2 = sh - 6;
        // Each stone: a slightly different grey, some warmer, some cooler.
        const shade = 140 + Math.floor(Math.random() * 40);
        const warm = Math.floor(rand(-6, 8));
        ctx.fillStyle = `rgb(${shade + warm}, ${shade}, ${shade - 8 - warm})`;
        ctx.fillRect(x, y, sw2, sh2);
        speckle(ctx, x, y, sw2, sh2, 260);
        // Worn darker edges where dirt collects.
        ctx.strokeStyle = 'rgba(40,35,30,0.25)'; ctx.lineWidth = 4;
        ctx.strokeRect(x + 2, y + 2, sw2 - 4, sh2 - 4);
        // Height: stones are high, a little uneven, with rounded (lower) edges.
        const hShade = Math.floor(rand(185, 225));
        hctx.fillStyle = `rgb(${hShade},${hShade},${hShade})`;
        hctx.fillRect(x, y, sw2, sh2);
        hctx.strokeStyle = 'rgba(60,60,60,0.6)'; hctx.lineWidth = 3;
        hctx.strokeRect(x + 1.5, y + 1.5, sw2 - 3, sh2 - 3);
        speckle(hctx, x, y, sw2, sh2, 120, 0.25, 0.15);
        if (Math.random() < 0.15) crack(ctx, hctx, x + rand(10, sw2 - 10), y + rand(5, sh2 - 5), rand(20, 60));
      }
    }
    // Moss growing in the gaps between some stones.
    for (let i = 0; i < 22; i++) {
      const r = Math.floor(Math.random() * rows);
      moss(ctx, Math.random() * w, r * sh + 1.5, rand(4, 12));
    }
  });
}

function weatheredBrick() {
  return makeTexturePair(256, 128, (ctx, hctx, w, h) => {
    ctx.fillStyle = '#4e5153'; ctx.fillRect(0, 0, w, h);
    hctx.fillStyle = '#303030'; hctx.fillRect(0, 0, w, h);
    const rows = 4, cols = 4;
    for (let r = 0; r < rows; r++) {
      const shift = r % 2 === 0 ? 0 : w / cols / 2;
      for (let c = -1; c <= cols; c++) {
        const x = c * (w / cols) + shift + 2, y = r * (h / rows) + 2;
        const bw = w / cols - 4, bh = h / rows - 4;
        const shade = 100 + Math.floor(Math.random() * 30);
        ctx.fillStyle = `rgb(${shade}, ${shade + 3}, ${shade + 6})`;
        ctx.fillRect(x, y, bw, bh);
        speckle(ctx, x, y, bw, bh, 60, 0.25, 0.1);
        const hb = Math.floor(rand(180, 220));
        hctx.fillStyle = `rgb(${hb},${hb},${hb})`;
        hctx.fillRect(x, y, bw, bh);
        // A chipped corner now and then.
        if (Math.random() < 0.25) {
          ctx.fillStyle = 'rgba(60,60,60,0.8)'; hctx.fillStyle = '#505050';
          const cx = Math.random() < 0.5 ? x : x + bw - 6;
          ctx.fillRect(cx, y, 6, 5); hctx.fillRect(cx, y, 6, 5);
        }
      }
    }
    // Grime: rain splashes dirt up the bottom of walls, so it's darker low down.
    const grime = ctx.createLinearGradient(0, h * 0.3, 0, h);
    grime.addColorStop(0, 'rgba(50,42,30,0)');
    grime.addColorStop(1, 'rgba(50,42,30,0.55)');
    ctx.fillStyle = grime; ctx.fillRect(0, 0, w, h);
    // Damp green patches near the ground.
    for (let i = 0; i < 6; i++) moss(ctx, Math.random() * w, h - rand(3, 25), rand(5, 14));
  });
}

function weatheredLattice() {
  return makeTexturePair(512, 512, (ctx, hctx, w, h) => {
    ctx.fillStyle = '#4a2e1f'; ctx.fillRect(0, 0, w, h);
    hctx.fillStyle = '#909090'; hctx.fillRect(0, 0, w, h);
    // Wood grain: many faint wavy vertical lines.
    for (let i = 0; i < 160; i++) {
      const x = Math.random() * w;
      ctx.strokeStyle = Math.random() < 0.5 ? `rgba(20,10,5,${rand(0.05, 0.2)})` : `rgba(140,90,60,${rand(0.04, 0.12)})`;
      ctx.lineWidth = rand(0.5, 2);
      ctx.beginPath(); ctx.moveTo(x, 0);
      for (let y = 0; y <= h; y += 32) ctx.lineTo(x + Math.sin(y * 0.02 + i) * 3, y);
      ctx.stroke();
    }
    for (const x0 of [w * 0.08, w * 0.54]) {
      const pw = w * 0.38;
      // Lattice: dark sunken opening, raised bars.
      ctx.fillStyle = '#22150e'; ctx.fillRect(x0, h * 0.08, pw, h * 0.5);
      hctx.fillStyle = '#202020'; hctx.fillRect(x0, h * 0.08, pw, h * 0.5);
      ctx.strokeStyle = '#6b4632'; hctx.strokeStyle = '#e0e0e0';
      ctx.lineWidth = hctx.lineWidth = 5;
      for (const c of [ctx, hctx]) {
        for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(x0 + (pw * i) / 6, h * 0.08); c.lineTo(x0 + (pw * i) / 6, h * 0.58); c.stroke(); }
        for (let i = 1; i < 8; i++) { c.beginPath(); c.moveTo(x0, h * 0.08 + (h * 0.5 * i) / 8); c.lineTo(x0 + pw, h * 0.08 + (h * 0.5 * i) / 8); c.stroke(); }
      }
      // A frame around the lattice, raised.
      ctx.strokeStyle = '#3a2418'; ctx.lineWidth = 8; ctx.strokeRect(x0, h * 0.08, pw, h * 0.5);
      hctx.strokeStyle = '#ffffff'; hctx.lineWidth = 8; hctx.strokeRect(x0, h * 0.08, pw, h * 0.5);
      // Lower carved panel: a sunken inner rectangle.
      ctx.fillStyle = '#5a3826'; ctx.fillRect(x0, h * 0.64, pw, h * 0.3);
      ctx.strokeStyle = '#3a2418'; ctx.lineWidth = 5; ctx.strokeRect(x0 + 12, h * 0.67, pw - 24, h * 0.24);
      hctx.fillStyle = '#c0c0c0'; hctx.fillRect(x0, h * 0.64, pw, h * 0.3);
      hctx.fillStyle = '#707070'; hctx.fillRect(x0 + 14, h * 0.67 + 2, pw - 28, h * 0.24 - 4);
    }
    // Sun-faded: the upper part is a little paler; dirt and scuffs low down.
    const fade = ctx.createLinearGradient(0, 0, 0, h);
    fade.addColorStop(0, 'rgba(200,170,140,0.10)');
    fade.addColorStop(0.6, 'rgba(200,170,140,0)');
    fade.addColorStop(1, 'rgba(30,20,10,0.35)');
    ctx.fillStyle = fade; ctx.fillRect(0, 0, w, h);
    speckle(ctx, 0, h * 0.85, w, h * 0.15, 300, 0.3, 0.05);
  });
}

// Red lacquer on the pillars: streaky, with chips where the grey-brown
// plaster underneath shows through, and darker near the ground.
// A cylinder's texture wraps AROUND it (x) and runs UP it (y).
function weatheredPillar() {
  return makeTexturePair(128, 512, (ctx, hctx, w, h) => {
    ctx.fillStyle = '#7a1f14'; ctx.fillRect(0, 0, w, h);
    hctx.fillStyle = '#c0c0c0'; hctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { // vertical streaks: paint ages unevenly
      ctx.fillStyle = Math.random() < 0.5 ? `rgba(30,5,0,${rand(0.05, 0.2)})` : `rgba(200,90,70,${rand(0.04, 0.12)})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, rand(1, 4), rand(40, 260));
    }
    for (let i = 0; i < 40; i++) { // chips
      const x = Math.random() * w, y = Math.random() * h, s = rand(1.5, 5);
      ctx.fillStyle = `rgb(${Math.floor(rand(110, 150))}, ${Math.floor(rand(95, 120))}, ${Math.floor(rand(80, 100))})`;
      ctx.beginPath(); ctx.ellipse(x, y, s, s * rand(0.5, 1.2), rand(0, 3), 0, Math.PI * 2); ctx.fill();
      hctx.fillStyle = '#606060';
      hctx.beginPath(); hctx.ellipse(x, y, s, s, 0, 0, Math.PI * 2); hctx.fill();
    }
    // y = h is the BOTTOM of the canvas but the bottom of the pillar too
    // (canvas textures are flipped to match), so grime goes at the bottom.
    const grime = ctx.createLinearGradient(0, h * 0.75, 0, h);
    grime.addColorStop(0, 'rgba(40,25,15,0)');
    grime.addColorStop(1, 'rgba(40,25,15,0.6)');
    ctx.fillStyle = grime; ctx.fillRect(0, 0, w, h);
  });
}

// The painted frieze, faded and scratched by centuries of sun and rain.
function weatheredFrieze() {
  const texture = friezeTexture();
  const ctx = texture.image.getContext('2d');
  const { width: w, height: h } = texture.image;
  for (let i = 0; i < 40; i++) { // pale faded patches
    ctx.fillStyle = `rgba(230,225,210,${rand(0.03, 0.12)})`;
    ctx.beginPath(); ctx.ellipse(Math.random() * w, Math.random() * h, rand(5, 30), rand(3, 12), 0, 0, Math.PI * 2); ctx.fill();
  }
  speckle(ctx, 0, 0, w, h, 400, 0.2, 0.15);
  texture.needsUpdate = true;
  return texture;
}

// Make each texture ONCE and share it, like we share geometries and materials.
let textures = null;
function getTextures() {
  if (!textures) {
    textures = {
      paving: pavingTexture(), brick: brickTexture(), lattice: latticeTexture(),
      tile: tileTexture(), frieze: friezeTexture(), planks: plankTexture(),
      // weathered + bumpy versions, for the full style
      oldPaving: weatheredPaving(), oldBrick: weatheredBrick(), oldLattice: weatheredLattice(),
      oldPillar: weatheredPillar(), oldFrieze: weatheredFrieze(),
    };
  }
  return textures;
}

// Shared materials and geometries for the repeated parts.
// Red-brown lacquer. Its weathered texture is added the first time a pillar is
// built (textures need the page to be ready). roughness 0.6 = a soft sheen.
const pillarMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
const beamMaterial = new THREE.MeshStandardMaterial({ color: 0x3b2418 });
const lanternMaterial = new THREE.MeshStandardMaterial({
  color: 0xc8211b,
  emissive: 0xb3170f,      // "emissive" = the material gives off its own light colour,
  emissiveIntensity: 0.6,  // so lanterns look lit even in shade
});
const goldMaterial = new THREE.MeshStandardMaterial({ color: 0xd9a531, emissive: 0x5a3c00 });
const cordMaterial = new THREE.MeshStandardMaterial({ color: 0x222222 });
const stoneMaterial = new THREE.MeshStandardMaterial({ color: 0x8d8a84, flatShading: true });
const tileMaterial = new THREE.MeshStandardMaterial({ color: 0x4a5055, flatShading: true });
const bracketMaterial = new THREE.MeshStandardMaterial({ color: 0x5a2a1a });
const tealMaterial = new THREE.MeshStandardMaterial({ color: 0x2a6a62 });

// ---------- Pavement ----------
export function stonePathMaterial(width, length) {
  // A copy, so each section can repeat it differently. One drawing covers 1.6 x 1.6 units.
  const { map, bump } = clonePair(getTextures().oldPaving, width / 1.6, length / 1.6);
  // bumpScale = how strong the bumps look. roughness 0.95 = matte stone (1 = no shine at all).
  return new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 2, roughness: 0.95 });
}

// ---------- Walls ----------
// Builds both walls of one section, from zStart to zEnd, at x = ±halfWidth.
//   simple = false: the full design (lattice walls, painted frieze, tiled eave,
//                   bracketed pillars, red lanterns)
//   simple = true:  a plainer early version (plank walls, plain eave, plain
//                   posts, no frieze, no lanterns)
export function buildSiheyuanWalls(scene, zStart, zEnd, halfWidth, simple = false) {
  const length = zStart - zEnd;
  const centerZ = (zStart + zEnd) / 2;
  const t = getTextures();
  // The simple early style has no stone base: its plank wall goes right down to the ground.
  const baseHeight = simple ? 0 : PLINTH_HEIGHT;
  const upperHeight = SIHEYUAN_WALL_HEIGHT - baseHeight;

  for (const side of [-1, 1]) {
    const faceInward = -side * Math.PI / 2;

    // 1. Brick plinth (base), full style only. Its old, bumpy texture repeats along the wall.
    if (!simple) {
      const { map, bump } = clonePair(t.oldBrick, length / 1.2, 1);
      const plinthMaterial = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 2, roughness: 0.95 });
      const plinth = new THREE.Mesh(new THREE.PlaneGeometry(length, PLINTH_HEIGHT), plinthMaterial);
      plinth.rotation.y = faceInward;
      plinth.position.set(side * halfWidth, PLINTH_HEIGHT / 2, centerZ);
      scene.add(plinth);
    }

    // 2. Lattice wood wall above it: one texture repeat per bay.
    // Simple version: plain planks. Full version: lattice panels.
    const latticeMap = (simple ? t.planks : t.lattice).clone(); latticeMap.needsUpdate = true;
    latticeMap.repeat.set(length / BAY, 1);
    // Line the texture up so a bay edge falls exactly where each pillar stands.
    // The texture starts at one end of the wall: zStart on the left wall,
    // zEnd on the right (because the two walls face opposite ways).
    // The first pillar is 2 units from zStart, so we measure from there.
    const distanceToFirstPillar = side === -1 ? 2 : (length - 2) % BAY;
    const offsetX = 1 - (distanceToFirstPillar / BAY) % 1;
    latticeMap.offset.x = offsetX;
    let wallMaterial = new THREE.MeshStandardMaterial({ map: latticeMap });
    if (!simple) {
      const { map, bump } = clonePair(t.oldLattice, length / BAY, 1, offsetX);
      wallMaterial = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 1.5, roughness: 0.85 });
    }
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(length, upperHeight), wallMaterial);
    wall.rotation.y = faceInward;
    wall.position.set(side * halfWidth, baseHeight + upperHeight / 2, centerZ);
    scene.add(wall);

    // 3. A wooden beam along the top, and a tiled eave leaning out over the walkway.
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, length), beamMaterial);
    beam.position.set(side * (halfWidth - 0.12), SIHEYUAN_WALL_HEIGHT - 0.12, centerZ);
    scene.add(beam);

    if (simple) {
      // Simple version: no frieze or tiles. Its thatched roof edge, torches and
      // other details are added by early.js.
      for (let z = zStart - 2; z >= zEnd; z -= PILLAR_SPACING) {
        addPlainPost(scene, side * (halfWidth - PILLAR_RADIUS), z);
      }
      continue; // skip the rest of the loop: no frieze, tiles, brackets or lanterns
    }

    // A painted frieze band just under the eave, facing the walkway.
    const friezeMap = t.oldFrieze.clone(); friezeMap.needsUpdate = true;
    friezeMap.repeat.set(length / 1.5, 1);
    const frieze = new THREE.Mesh(new THREE.PlaneGeometry(length, 0.32),
      new THREE.MeshStandardMaterial({ map: friezeMap }));
    frieze.rotation.y = faceInward;
    frieze.position.set(side * (halfWidth - 0.26), SIHEYUAN_WALL_HEIGHT - 0.2, centerZ);
    scene.add(frieze);

    buildEave(scene, side, halfWidth, zStart, length, centerZ);

    // 4. Every bay line gets a lantern hanging from the eave (except every
    //    4th one, which is left empty) and maybe a jar or plant. Only every
    //    OTHER bay line gets a pillar (PILLAR_SPACING = 2 bays).
    //    zStart - 2 is where the first artwork bay begins (see hallway.js).
    for (let z = zStart - 2, bayLine = 0; z >= zEnd; z -= BAY, bayLine++) {
      if (bayLine % 2 === 0) addPillar(scene, side * (halfWidth - PILLAR_RADIUS), z);
      // % 4 === 3 means "the 4th, 8th, 12th..." lantern spot: skip it, so 3 of every 4 remain.
      if (lanternCounter++ % 4 !== 3) addLantern(scene, side * (halfWidth - 0.45), z);
      // 5. Now and then, a water jar or a potted plant along the wall.
      addCourtyardObject(scene, side * (halfWidth - 0.62), z);
    }
  }
  // 6. Fallen leaves along the path (full style only, for now).
  if (!simple) scatterLeaves(scene, zStart, zEnd, halfWidth);
}

// ---------- Roof eave made of real tiles ----------
// A siheyuan eave is a sloping slab covered in rows of rounded grey tiles
// running down the slope, each row ending in a round "drip tile".
// That's hundreds of identical pieces, so we use an InstancedMesh: ONE geometry
// and ONE material drawn many times in a single go, each copy with its own
// position and rotation. Far faster than hundreds of separate meshes.
const EAVE_DEPTH = 1.0;   // how far the eave reaches from the wall top toward the walkway
const TILE_SLOPE = 0.4;   // how steeply it slopes down toward the walkway, in radians
const ridgeGeometry = new THREE.CylinderGeometry(0.045, 0.045, EAVE_DEPTH, 6); // one row of tiles
const dripGeometry = new THREE.CylinderGeometry(0.06, 0.06, 0.03, 10);         // round tile end

const tileShade = new THREE.Color();
function buildEave(scene, side, halfWidth, zStart, length, centerZ) {
  // The eave's centre line: from just outside the wall top, down toward the walkway.
  const centreX = side * (halfWidth - EAVE_DEPTH / 2 + 0.15);
  const centreY = SIHEYUAN_WALL_HEIGHT + 0.25;
  // Tilt so the end nearest the walkway is lower.
  // (For the left wall, side = -1, the walkway is toward +x, and vice versa.)
  const tilt = side * TILE_SLOPE;

  // 1. The sloping base slab.
  const slab = new THREE.Mesh(new THREE.BoxGeometry(EAVE_DEPTH, 0.04, length), tileMaterial);
  slab.position.set(centreX, centreY, centerZ);
  slab.rotation.z = tilt;
  scene.add(slab);

  // 2. Rows of rounded tiles on top of the slab, and a drip tile at each lower end.
  const spacing = 0.15;
  const count = Math.floor(length / spacing);
  const rows = new THREE.InstancedMesh(ridgeGeometry, tileMaterial, count);
  const drips = new THREE.InstancedMesh(dripGeometry, tileMaterial, count);
  const dummy = new THREE.Object3D(); // we place this, then copy its matrix into each instance

  // "Up" from the slab's surface, and "down the slope", after tilting.
  const up = new THREE.Vector3(-Math.sin(tilt), Math.cos(tilt), 0);
  const downSlope = new THREE.Vector3(Math.cos(tilt), Math.sin(tilt), 0).multiplyScalar(-side);

  for (let i = 0; i < count; i++) {
    const z = zStart - spacing / 2 - i * spacing;

    // A tile row: a thin cylinder lying along the slope, sitting on the slab.
    dummy.position.set(centreX, centreY, z).addScaledVector(up, 0.04);
    dummy.rotation.set(0, 0, tilt + Math.PI / 2); // turn the cylinder from upright to along the slope
    dummy.updateMatrix();
    rows.setMatrixAt(i, dummy.matrix);
    // Each row of tiles a slightly different grey: some newer, some stained.
    const g = rand(0.75, 1.15);
    rows.setColorAt(i, tileShade.setRGB(g, g, g * rand(0.95, 1.05)));

    // A drip tile at the lower end, facing the walkway.
    dummy.position.set(centreX, centreY, z).addScaledVector(downSlope, EAVE_DEPTH / 2).addScaledVector(up, 0.03);
    dummy.updateMatrix(); // same rotation as the row
    drips.setMatrixAt(i, dummy.matrix);
  }
  scene.add(rows, drips);

  // 3. A solid ridge along the top edge, above the wall.
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, length), tileMaterial);
  ridge.position.set(side * (halfWidth + 0.15), SIHEYUAN_WALL_HEIGHT + 0.48, centerZ);
  scene.add(ridge);
}

// A plain wooden post on a stone base, for the simple version.
const plainPostGeometry = new THREE.CylinderGeometry(PILLAR_RADIUS * 0.9, PILLAR_RADIUS, SIHEYUAN_WALL_HEIGHT, 8);
const postMaterial = new THREE.MeshStandardMaterial({ color: 0x5b3a26 });
function addPlainPost(scene, x, z) {
  const post = new THREE.Mesh(plainPostGeometry, postMaterial);
  post.position.set(x, SIHEYUAN_WALL_HEIGHT / 2, z);
  const base = new THREE.Mesh(pillarBase, stoneMaterial);
  base.position.set(x, 0.1, z);
  scene.add(post, base);
}

// ---------- Pillars ----------
// Each pillar has: a carved stone base, a red lacquered column, a teal painted
// band near the top, and stacked wooden brackets (a simple "dougong" 斗拱,
// the interlocking brackets that hold up Chinese roofs).
const pillarGeometry = new THREE.CylinderGeometry(PILLAR_RADIUS, PILLAR_RADIUS * 1.08, SIHEYUAN_WALL_HEIGHT - 0.25, 12);
const pillarBase = new THREE.CylinderGeometry(PILLAR_RADIUS * 1.6, PILLAR_RADIUS * 1.9, 0.2, 8);
const pillarBand = new THREE.CylinderGeometry(PILLAR_RADIUS * 1.04, PILLAR_RADIUS * 1.04, 0.18, 12);
const bracketBlock = new THREE.BoxGeometry(0.16, 0.1, 0.16);
const bracketArm = new THREE.BoxGeometry(0.1, 0.07, 0.5);

function addPillar(scene, x, z) {
  if (!pillarMaterial.map) {
    const { map, bump } = clonePair(getTextures().oldPillar, 2, 1); // wraps twice around
    pillarMaterial.map = map;
    pillarMaterial.bumpMap = bump;
    pillarMaterial.bumpScale = 1.5;
    pillarMaterial.needsUpdate = true;
  }
  const pillar = new THREE.Group();

  const base = new THREE.Mesh(pillarBase, stoneMaterial);
  base.position.y = 0.1;
  const column = new THREE.Mesh(pillarGeometry, pillarMaterial);
  column.position.y = 0.2 + (SIHEYUAN_WALL_HEIGHT - 0.25) / 2;
  const band = new THREE.Mesh(pillarBand, tealMaterial);
  band.position.y = SIHEYUAN_WALL_HEIGHT - 0.45;
  pillar.add(base, column, band);

  // Brackets: a block on top, an arm spreading along the wall, two more blocks on the arm.
  const top = SIHEYUAN_WALL_HEIGHT - 0.05;
  const block = new THREE.Mesh(bracketBlock, bracketMaterial);
  block.position.y = top;
  const arm = new THREE.Mesh(bracketArm, bracketMaterial);
  arm.position.y = top + 0.085;
  const left = new THREE.Mesh(bracketBlock, bracketMaterial);
  left.position.set(0, top + 0.16, 0.2);
  const right = new THREE.Mesh(bracketBlock, bracketMaterial);
  right.position.set(0, top + 0.16, -0.2);
  pillar.add(block, arm, left, right);

  pillar.position.set(x, 0, z);
  scene.add(pillar);
}

// ---------- Lanterns ----------
// The body is made with LatheGeometry: you give it the OUTLINE of one side
// (a list of 2D points) and it spins that outline around the vertical axis,
// like a potter's wheel. Perfect for round things like lanterns and vases.
const lanternOutline = [];
for (let i = 0; i <= 12; i++) {
  const t = i / 12;                    // 0 = bottom, 1 = top
  const y = (t - 0.5) * 0.36;          // 0.36 tall
  const r = 0.085 + Math.sin(t * Math.PI) * 0.11; // narrow at the ends, round in the middle
  lanternOutline.push(new THREE.Vector2(r, y));
}
const lanternBody = new THREE.LatheGeometry(lanternOutline, 20);
// Thin gold ribs running top to bottom: half-circle tori around the body.
const ribGeometry = new THREE.TorusGeometry(0.198, 0.005, 4, 16, Math.PI);
const lanternCap = new THREE.CylinderGeometry(0.09, 0.1, 0.05, 12);
const threadGeometry = new THREE.CylinderGeometry(0.006, 0.006, 0.3, 3);
const knotGeometry = new THREE.SphereGeometry(0.025, 8, 6);
const cordGeometry = new THREE.CylinderGeometry(0.008, 0.008, 0.45, 4);

function addLantern(scene, x, z) {
  const lantern = new THREE.Group(); // all the parts move together

  const cord = new THREE.Mesh(cordGeometry, cordMaterial);
  cord.position.y = 0.42;
  const body = new THREE.Mesh(lanternBody, lanternMaterial);
  const top = new THREE.Mesh(lanternCap, goldMaterial);
  top.position.y = 0.19;
  const bottom = new THREE.Mesh(lanternCap, goldMaterial);
  bottom.position.y = -0.19;
  lantern.add(cord, body, top, bottom);

  // 6 ribs, each turned a little further around the lantern.
  for (let i = 0; i < 6; i++) {
    const rib = new THREE.Mesh(ribGeometry, goldMaterial);
    rib.rotation.set(0, (i / 6) * Math.PI, Math.PI / 2); // stand it up, then turn it
    rib.scale.set(1, 0.95, 1);
    lantern.add(rib);
  }

  // Tassel: a gold knot with 7 threads hanging from it.
  const knot = new THREE.Mesh(knotGeometry, goldMaterial);
  knot.position.y = -0.24;
  lantern.add(knot);
  for (let i = 0; i < 7; i++) {
    const thread = new THREE.Mesh(threadGeometry, goldMaterial);
    const a = (i / 7) * Math.PI * 2;
    thread.position.set(Math.cos(a) * 0.018, -0.4, Math.sin(a) * 0.018);
    lantern.add(thread);
  }

  // To SWAY, a lantern must swing from the top of its cord, not spin around
  // its middle. So we put it inside a "hanger" group whose origin is the
  // hanging point, and rotate the hanger. (Like holding a yo-yo by its string.)
  const HANG = 0.645; // from the lantern's middle up to the top of the cord
  const hanger = new THREE.Group();
  hanger.position.set(x, SIHEYUAN_WALL_HEIGHT - 0.85 + HANG, z);
  lantern.position.y = -HANG;
  hanger.add(lantern);
  // Lanterns no longer always hang beside a pillar, so give each one a cord
  // reaching up to the underside of the eave.
  const upperCord = new THREE.Mesh(cordGeometry, cordMaterial);
  upperCord.position.y = 0.21;
  hanger.add(upperCord);
  scene.add(hanger);
  swayingLanterns.push({ hanger, phase: Math.random() * Math.PI * 2 });
  codeLanterns.push(lantern);
  if (lanternModel) useLanternModel(lantern); // model already loaded: swap straight away
  else loadLanternModel();
  lanternPositions.push(new THREE.Vector3(x, SIHEYUAN_WALL_HEIGHT - 0.85, z));
}

// ---------- Millie's lantern model ----------
// public/models/chinese-lantern.glb is Millie's OBJ lantern, converted to glb:
// 152,000 triangles -> 13,000, and its 4096-pixel textures shrunk to
// 256-1024 pixels (14.5 MB -> 0.4 MB). It has 4 materials: red paper with
// gold symbols, a gold frame, an orange silk tassel and a dark satin cord.
//
// Every lantern above is first built from code shapes, so the courtyard is
// never empty while the file downloads. When the model arrives, each code
// lantern's parts are swapped for a clone of the model. The sway still works
// because the clone goes inside the same `lantern` group, inside the hanger.
const LANTERN_MODEL_HEIGHT = 0.75;  // tassel tip to cord top, in metres
const LANTERN_BODY_FROM_BASE = 0.42; // tassel tip up to the middle of the paper body
const codeLanterns = [];
let lanternModel = null;
let lanternLoading = false;
let lanternPaper = null; // the red paper material: it glows at dusk

function loadLanternModel() {
  if (lanternLoading) return; // load the file ONCE, however many lanterns ask
  lanternLoading = true;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder); // the file is compressed with meshopt
  loader.load('/models/chinese-lantern.glb', (gltf) => {
    const model = gltf.scene;
    // Normalise: make it LANTERN_MODEL_HEIGHT tall with the tassel tip at y = 0.
    const box = new THREE.Box3().setFromObject(model);
    const scale = LANTERN_MODEL_HEIGHT / (box.max.y - box.min.y);
    model.scale.setScalar(scale);
    model.position.y = -box.min.y * scale;
    model.traverse((o) => {
      if (!o.isMesh) return;
      if (o.material.name === 'paper') {
        // Emissive map = the paper's own red-and-gold picture, so it glows red
        // with the symbols showing, like a candle behind paper.
        o.material.emissive = new THREE.Color(0xffffff);
        o.material.emissiveMap = o.material.map;
        o.material.emissiveIntensity = lanternMaterial.emissiveIntensity;
        lanternPaper = o.material;
      }
    });
    lanternModel = new THREE.Group();
    lanternModel.add(model);
    for (const lantern of codeLanterns) useLanternModel(lantern);
  }, undefined, () => {
    console.warn('chinese-lantern.glb not found: keeping the code lanterns');
  });
}

function useLanternModel(lantern) {
  lantern.clear(); // take out the code-built body, caps, ribs and tassel
  const copy = lanternModel.clone(); // clones SHARE geometry + materials (cheap)
  // Keep the paper's middle where the old lantern's middle was (y = 0 in this
  // group), so the dusk lights still sit inside the lanterns.
  copy.position.y = -LANTERN_BODY_FROM_BASE;
  lantern.add(copy);
  // A cord from the top of the model up to the hanging point.
  const cordTop = 0.645; // HANG in addLantern
  const cordBottom = LANTERN_MODEL_HEIGHT - LANTERN_BODY_FROM_BASE;
  const cord = new THREE.Mesh(cordGeometry, cordMaterial);
  cord.scale.y = (cordTop - cordBottom) / 0.45; // cordGeometry is 0.45 tall
  cord.position.y = (cordTop + cordBottom) / 2;
  lantern.add(cord);
}

// Where every lantern hangs (environment.js puts real lights at the nearest ones).
export const lanternPositions = [];

// How brightly the lanterns glow: 0 = daytime, 1 = full dusk.
// All lanterns SHARE one material, so changing it once changes them all.
// Other files (like garden.js's stone lanterns) can add their own glowing
// materials to this list, so they light up at dusk too.
const glowMaterials = [];
export function registerGlowMaterial(material) {
  glowMaterials.push(material);
}
export function setLanternGlow(amount) {
  lanternMaterial.emissiveIntensity = 0.6 + amount * 2.4;
  if (lanternPaper) lanternPaper.emissiveIntensity = 0.6 + amount * 2.4;
  for (const m of glowMaterials) m.emissiveIntensity = 0.3 + amount * 2.7;
}

// ---------- 9. Wind ----------
// main.js -> environment.js calls this every frame with the time in seconds.
// Each lantern swings like a pendulum: Math.sin goes smoothly from -1 to 1 and
// back. A slow swing plus a small fast one looks like a breeze, not a clock.
const swayingLanterns = [];
export function updateSiheyuan(time) {
  for (const { hanger, phase } of swayingLanterns) {
    hanger.rotation.z = Math.sin(time * 1.1 + phase) * 0.05 + Math.sin(time * 2.9 + phase * 2) * 0.012;
    hanger.rotation.x = Math.sin(time * 0.8 + phase * 1.3) * 0.035;
  }
}

// ---------- 7. Water jars and potted plants ----------
// Big bronze water jars (太平缸 taiping gang, "peace vats") stood in palace and
// temple courtyards, kept full of water in case of fire. Potted bamboo and
// shrubs in blue-and-white porcelain pots were common in courtyards too.
// Like the lantern, the round shapes are made with LatheGeometry.
function lathe(points, segments = 24) {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}
//                       radius, height (from the bottom up)
const jarGeometry = lathe([[0.001, 0], [0.22, 0], [0.3, 0.12], [0.35, 0.3], [0.34, 0.48], [0.31, 0.58], [0.34, 0.62], [0.33, 0.64], [0.29, 0.6]]);
const potGeometry = lathe([[0.001, 0], [0.13, 0], [0.17, 0.05], [0.2, 0.2], [0.18, 0.33], [0.2, 0.36], [0.19, 0.37], [0.17, 0.34]]);
const waterGeometry = new THREE.CircleGeometry(0.3, 24);
const lilyPadGeometry = new THREE.CircleGeometry(0.07, 12, 0.3, Math.PI * 2 - 0.3); // a pad with a notch
const handleGeometry = new THREE.TorusGeometry(0.05, 0.012, 6, 12);
const stalkGeometry = new THREE.CylinderGeometry(0.014, 0.018, 1, 6);
const bambooLeafGeometry = new THREE.ConeGeometry(0.035, 0.22, 3); // a thin pointed leaf
const shrubGeometry = new THREE.IcosahedronGeometry(1, 1);

let jarMaterial = null, potMaterial = null; // textured, so made the first time they're needed
const waterMaterial = new THREE.MeshStandardMaterial({ color: 0x1d3430, roughness: 0.05 }); // smooth = shiny
const padMaterial = new THREE.MeshStandardMaterial({ color: 0x4f7a32, side: THREE.DoubleSide });
const bambooMaterial = new THREE.MeshStandardMaterial({ color: 0x6f8f3a, roughness: 0.6 });
const bambooLeafMaterial = new THREE.MeshStandardMaterial({ color: 0x4d7a2e, flatShading: true });
const shrubMaterials = [0x355f2a, 0x2f5525, 0x41702f].map((color) => new THREE.MeshStandardMaterial({ color, flatShading: true }));

// Bronze turns green over time (patina), in blotches, darker where hands don't wipe it.
function bronzeTexture() {
  return makeCanvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#5b4a2e'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = `rgba(${Math.floor(rand(60, 90))}, ${Math.floor(rand(110, 140))}, ${Math.floor(rand(95, 115))}, ${rand(0.1, 0.45)})`;
      ctx.beginPath(); ctx.ellipse(Math.random() * w, Math.random() * h, rand(4, 22), rand(3, 12), rand(0, 3), 0, Math.PI * 2); ctx.fill();
    }
    speckle(ctx, 0, 0, w, h, 500, 0.25, 0.12);
    ctx.fillStyle = '#8a6a32'; ctx.fillRect(0, h * 0.06, w, 4); // two raised bands near the rim
    ctx.fillRect(0, h * 0.14, w, 3);
  });
}
// Blue-and-white porcelain: a white glaze with cobalt-blue bands and a wavy vine.
function porcelainTexture() {
  return makeCanvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#eef0ec'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#25408f';
    ctx.fillRect(0, h * 0.08, w, 5); ctx.fillRect(0, h * 0.82, w, 5);
    ctx.strokeStyle = '#2d4ea3'; ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 4) ctx.lineTo(x, h * 0.45 + Math.sin((x / w) * Math.PI * 8) * h * 0.15);
    ctx.stroke();
    for (let x = 16; x < w; x += 32) { // little flowers along the vine
      ctx.fillStyle = '#3a5bb5';
      ctx.beginPath(); ctx.arc(x, h * 0.45 + Math.sin((x / w) * Math.PI * 8) * h * 0.15, 7, 0, Math.PI * 2); ctx.fill();
    }
  });
}

// Every pillar gets the next object in this repeating pattern (null = nothing),
// so the courtyard feels arranged by a person, not scattered at random.
const COURTYARD_PATTERN = ['jar', null, 'bamboo', null, 'shrub', null, null, 'jar', null, 'shrub', 'bamboo', null];
let patternIndex = 0;

function addCourtyardObject(scene, x, z) {
  const kind = COURTYARD_PATTERN[patternIndex++ % COURTYARD_PATTERN.length];
  if (!kind) return;
  if (!jarMaterial) {
    jarMaterial = new THREE.MeshStandardMaterial({ map: bronzeTexture(), metalness: 0.35, roughness: 0.55, side: THREE.DoubleSide });
    potMaterial = new THREE.MeshStandardMaterial({ map: porcelainTexture(), roughness: 0.25, side: THREE.DoubleSide });
  }
  const group = new THREE.Group();

  if (kind === 'jar') {
    group.add(new THREE.Mesh(jarGeometry, jarMaterial));
    const water = new THREE.Mesh(waterGeometry, waterMaterial);
    water.rotation.x = -Math.PI / 2; // circles are made standing up; lay it flat
    water.position.y = 0.55;
    group.add(water);
    for (let i = 0; i < 3; i++) { // floating lily pads
      const pad = new THREE.Mesh(lilyPadGeometry, padMaterial);
      pad.rotation.set(-Math.PI / 2, 0, Math.random() * 6);
      pad.position.set(rand(-0.15, 0.15), 0.555, rand(-0.15, 0.15));
      pad.userData.noCastShadow = true;
      group.add(pad);
    }
    for (const s of [-1, 1]) { // ring handles on the sides
      const ring = new THREE.Mesh(handleGeometry, jarMaterial);
      ring.position.set(0, 0.42, s * 0.355);
      group.add(ring);
    }
  } else {
    group.add(new THREE.Mesh(potGeometry, potMaterial));
    if (kind === 'bamboo') {
      for (let i = 0; i < 6; i++) {
        const height = rand(0.9, 1.4);
        const stalk = new THREE.Mesh(stalkGeometry, bambooMaterial);
        const lean = new THREE.Vector3(rand(-0.12, 0.12), 1, rand(-0.12, 0.12)).normalize();
        stalk.scale.y = height;
        stalk.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), lean);
        const base = new THREE.Vector3(rand(-0.08, 0.08), 0.33, rand(-0.08, 0.08));
        stalk.position.copy(base).addScaledVector(lean, height / 2);
        group.add(stalk);
        for (let k = 0; k < 9; k++) { // leaves near the top half
          const leaf = new THREE.Mesh(bambooLeafGeometry, bambooLeafMaterial);
          leaf.position.copy(base).addScaledVector(lean, height * rand(0.45, 1));
          leaf.rotation.set(rand(0.8, 2.2), rand(0, 6.3), 0); // pointing out and drooping
          leaf.scale.set(1, 1, 0.25); // flatten it into a blade
          group.add(leaf);
        }
      }
    } else { // shrub: a few round green clumps, trimmed into a mound
      for (let i = 0; i < 5; i++) {
        const clump = new THREE.Mesh(shrubGeometry, shrubMaterials[i % 3]);
        clump.scale.setScalar(rand(0.13, 0.2));
        clump.position.set(rand(-0.1, 0.1), 0.45 + rand(0, 0.15), rand(-0.1, 0.1));
        group.add(clump);
      }
    }
  }
  group.position.set(x, 0, z);
  group.rotation.y = Math.random() * Math.PI * 2;
  scene.add(group);
}

// ---------- 8. Fallen leaves ----------
// Hundreds of tiny flat leaves would be hundreds of meshes, so (like the roof
// tiles) we use ONE InstancedMesh per leaf shape. setColorAt gives each copy
// its own colour: ginkgo yellows, and browns from other trees.
const ginkgoLeafGeometry = new THREE.CircleGeometry(0.05, 6, Math.PI * 0.125, Math.PI * 0.75); // a fan
const ovalLeafGeometry = new THREE.CircleGeometry(0.035, 7);
ovalLeafGeometry.scale(1, 1.8, 1); // stretch the circle into an oval
const leafMaterial = new THREE.MeshStandardMaterial({
  side: THREE.DoubleSide,
  // polygonOffset pulls the leaves slightly "toward" the camera when deciding
  // what's in front, so they never flicker against the floor (z-fighting).
  polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
});
const LEAF_COLOURS = {
  ginkgo: [0xd9b83a, 0xe3c44a, 0xc9a22e, 0xb8a83a],
  oval: [0x8a5a2b, 0x6e4a26, 0xa06a30, 0x7a6a3a],
};
const leafColour = new THREE.Color();

function scatterLeaves(scene, zStart, zEnd, halfWidth) {
  const length = zStart - zEnd;
  const count = Math.floor(length * 9); // about 9 leaves per unit of path
  for (const [kind, geometry] of [['ginkgo', ginkgoLeafGeometry], ['oval', ovalLeafGeometry]]) {
    const leaves = new THREE.InstancedMesh(geometry, leafMaterial, count);
    leaves.userData.noCastShadow = true; // too thin to cast a shadow
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      // Most leaves gather near the walls (where wind and feet push them);
      // multiplying two randoms makes small numbers much more likely.
      const fromWall = Math.random() * Math.random() * halfWidth;
      dummy.position.set(side * (halfWidth - 0.05 - fromWall), 0.004 + Math.random() * 0.004, zStart - Math.random() * length);
      // Lay it flat, spin it, and tip it a little (leaves curl and overlap).
      dummy.rotation.set(-Math.PI / 2 + rand(-0.15, 0.15), rand(-0.15, 0.15), Math.random() * Math.PI * 2);
      dummy.scale.setScalar(rand(0.7, 1.3));
      dummy.updateMatrix();
      leaves.setMatrixAt(i, dummy.matrix);
      const colours = LEAF_COLOURS[kind];
      leaves.setColorAt(i, leafColour.set(colours[i % colours.length]).multiplyScalar(rand(0.8, 1.1)));
    }
    scene.add(leaves);
  }
}
