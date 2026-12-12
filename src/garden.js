// garden.js: the round garden for Five Dynasties to Ming.
//
//            ↑ to Qing (moon gate)
//        .-----------.
//     .'  Yuan   Jin  '.
//    /                  \
//   | Ming   ~~POND~~  Song |       the path runs all the way round,
//    \     ~~bridge~~   /           the eras are laid along it in order,
//     '.  Five Dyn.  .'             and a zigzag bridge crosses the pond
//        '----○-----'               to the gate that leads on to Qing
//             ↑ from Tang (moon gate)
//
// THE BIG IDEA: everything else in the project measures "where am I in
// history?" by the z coordinate, because the hallway is a straight line.
// A circle breaks that. So the garden TRANSLATES: it turns your real position
// (x, z) into a "hallway z", as if the ring were unrolled into a straight
// line. The ANGLE you've walked round the circle becomes the distance along it.
// (Arc length = radius × angle, with the angle in radians.)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { SIHEYUAN_WALL_HEIGHT, makeTexturePair, lanternPositions, registerGlowMaterial } from './siheyuan.js';
import { plantTreeAt, seededRandom } from './trees.js';
import { buildMoonGate } from './gates.js';

// Which eras live in the garden (by their id in periods.js).
export const GARDEN_ERAS = ['five-dynasties', 'song', 'jin', 'yuan', 'ming'];

const PATH_HALF = 1.0;     // the gravel path is 2 units wide
const WALL_GAP = 2.3;      // from the middle of the path to the outer wall
const POND_GAP = 3.4;      // from the middle of the path to the pond's edge
const BRIDGE_HALF = 0.5;   // half the bridge's width you may walk on
const CORRIDOR_HALF = 0.9; // half the width of the short paths to the gates
const WATER_Y = -0.1;

const random = seededRandom(4242); // same garden every time you load the page
const rand = (min, max) => min + random() * (max - min);
const pick = (list) => list[Math.floor(random() * list.length)];

// Everything that moves every frame (koi), filled in by the builders below.
const koi = [];
// How fast the koi swim: 1 = the old speed. 0.6 = 40% slower (Millie, Dec 11).
// The tail beats slow down to match, so they don't look like they're paddling hard to go nowhere.
const KOI_SPEED = 0.6;

// ---------- BUILD ----------
//   sections:  the garden eras' sections (virtual zStart / zEnd)
//   southZ:    where the garden's entrance gate stands (real z)
//   makeSlot:  hallway.js's function for making an artwork spot
//   before / after: the eras just outside the garden (for the gate plaques)
export function buildGarden(scene, sections, southZ, makeSlot, before, after) {
  const vStart = sections[0].zStart;
  const vEnd = sections[sections.length - 1].zEnd;
  const length = vStart - vEnd;               // 80 units for 5 eras of 16
  const R = length / (Math.PI * 2);           // radius of the path's middle line (~12.7)
  const wallR = R + WALL_GAP;
  const pondR = R - POND_GAP;
  const centre = new THREE.Vector3(0, 0, southZ - wallR);
  const northZ = centre.z - wallR;

  // Where is the point on the path at angle θ? θ = 0 is the south (entrance),
  // and θ grows as you walk round: south → east → north → west → south.
  const pointAt = (theta, radius = R) =>
    new THREE.Vector3(centre.x + Math.sin(theta) * radius, 0, centre.z + Math.cos(theta) * radius);

  const garden = { centre, R, wallR, pondR, southZ, northZ, vStart, vEnd, pointAt };

  // The pavilion stands at the pond's edge in the Song part of the ring.
  // We decide WHERE first, so the pond, plants and lanterns can keep clear of it.
  const pavilionTheta = 1.85;
  garden.pavilion = { theta: pavilionTheta, centre: pointAt(pavilionTheta, pondR - 0.2) };

  buildGround(scene, garden);
  buildMoonGate(scene, 0, southZ, sections[0].period, before);
  buildMoonGate(scene, 0, northZ, after, sections[sections.length - 1].period);
  buildPond(scene, garden);
  garden.bridge = buildBridge(scene, garden);

  // Artwork spots: each era gets its 16 units of the ring, with its spots
  // spread along it like in a straight section, all on the outer wall.
  // Each spot lives inside a GROUP that sits on the path and is turned to
  // face along it, so inside the group "forward" is -z and "the wall" is +x,
  // exactly like a straight section. That way hallway.js and models.js
  // don't need to know anything about circles!
  //
  // KEEP THE EXIT GATE CLEAR (Millie, Dec 11): the moon gate to Qing is cut
  // into the wall at the north (θ = π). A picture placed there would hang in
  // mid-air in the doorway. So no spot may sit within GATE_CLEAR of the
  // gate's middle (measured along the wall). An era whose spots would land
  // there spreads them over the free wall on either side instead.
  const GATE_CLEAR = 3.5; // half the gate's hole in the wall (2.6) + half a picture + a little
  const halfGate = R * Math.asin(GATE_CLEAR / wallR); // the same distance, measured along the path
  const blocked = [Math.PI * R - halfGate, Math.PI * R + halfGate];
  const slotAngles = [];
  const slotsPerSection = sections.map((section) => {
    const pieces = section.period.pieces ?? 5;
    const from = vStart - section.zStart, to = vStart - section.zEnd; // this era's stretch of path
    // The free stretches of wall: normally 2 units in from each end. If the gate
    // is in this era, cut it out (and use 1-unit ends, to make a bit more room).
    let free = [[from + 2, to - 2]];
    if (blocked[0] < to && blocked[1] > from) {
      free = [[from + 1, blocked[0]], [blocked[1], to - 1]].filter(([a, b]) => b > a);
    }
    const freeLength = free.reduce((sum, [a, b]) => sum + (b - a), 0);
    const spacing = freeLength / pieces;
    // Walk `along` the free wall, skipping over the gap where the gate is.
    const arcAt = (along) => {
      for (const [a, b] of free) {
        if (along <= b - a) return a + along;
        along -= b - a;
      }
      return free[free.length - 1][1];
    };
    const slots = [];
    for (let i = 0; i < pieces; i++) {
      const arc = arcAt(spacing * (i + 0.5));
      const theta = arc / R;
      slotAngles.push(theta);
      const holder = new THREE.Group();
      holder.position.copy(pointAt(theta));
      holder.rotation.y = theta - Math.PI / 2; // turn so local -z points along the path
      scene.add(holder);
      const slot = makeSlot(holder, section.period.look.paintingPlacement, 1, 0, 'garden');
      slot.parent = holder; // main.js puts 3D models into this group too
      slots.push(slot);
    }
    return slots;
  });

  buildRingWall(scene, garden, slotAngles);
  buildPavilion(scene, garden);
  buildPlants(scene, garden, slotAngles);
  buildStoneLanterns(scene, garden);
  plantBamboo(scene, garden, slotAngles);
  buildOutsideTrees(scene, garden);

  // ---------- Translating positions ----------
  // Real (x, z) → "hallway z" (see THE BIG IDEA at the top).
  garden.virtualZ = (pos) => {
    const dx = pos.x - centre.x, dz = pos.z - centre.z;
    const r = Math.hypot(dx, dz);
    if (r < R - PATH_HALF - 0.3 && Math.abs(dx) < 2.2) return vEnd + 0.01; // on the bridge: still Ming
    if (r > R + PATH_HALF + 0.4) return dz > 0 ? vStart - 0.01      // entrance path: Five Dynasties
      : vEnd + 0.01;                                               // exit path: Ming
    let theta = Math.atan2(dx, dz);                                // -π..π
    if (theta < 0) theta += Math.PI * 2;                           // 0..2π
    return THREE.MathUtils.clamp(vStart - theta * R, vEnd + 0.01, vStart - 0.01);
  };

  // "Hallway z" → a real spot and facing direction (for timeline jumps).
  garden.placeAt = (vz) => {
    const theta = (vStart - vz) / R;
    const p = pointAt(theta);
    return { x: p.x, z: p.z, yaw: theta - Math.PI / 2 };
  };

  // Keep the visitor on the path, the bridge, or the two short gate paths.
  // Each walkable area can tell us the NEAREST walkable point to you. If you're
  // inside any of them, fine. If not, we move you to the closest one.
  const areas = [
    ringArea(centre, R - PATH_HALF + 0.15, R + PATH_HALF + 0.3),
    corridorArea(new THREE.Vector3(0, 0, centre.z + R), new THREE.Vector3(0, 0, southZ + 0.05), CORRIDOR_HALF),
    corridorArea(new THREE.Vector3(0, 0, centre.z - R), new THREE.Vector3(0, 0, northZ - 0.05), CORRIDOR_HALF),
    ...garden.bridge.map(([a, b]) => corridorArea(a, b, BRIDGE_HALF)),
    // The pavilion: a short path in from the gravel, and its round-ish floor.
    corridorArea(pointAt(pavilionTheta, R - PATH_HALF), garden.pavilion.centre, 0.6),
    discArea(garden.pavilion.centre, 1.25),
  ];
  const nearest = new THREE.Vector3();
  garden.constrain = (pos) => {
    let best = null, bestDistance = Infinity;
    for (const area of areas) {
      area(pos, nearest);
      const d = Math.hypot(nearest.x - pos.x, nearest.z - pos.z);
      if (d < 1e-6) return; // inside a walkable area: nothing to do
      if (d < bestDistance) { bestDistance = d; best = nearest.clone(); }
    }
    pos.x = best.x;
    pos.z = best.z;
  };

  garden.slotsPerSection = slotsPerSection;
  return garden;
}

// A ring-shaped walkable area: keep your distance from the centre between rMin and rMax.
function ringArea(centre, rMin, rMax) {
  return (pos, out) => {
    const dx = pos.x - centre.x, dz = pos.z - centre.z;
    const r = Math.hypot(dx, dz) || 1e-6;
    const clamped = THREE.MathUtils.clamp(r, rMin, rMax);
    out.set(centre.x + (dx / r) * clamped, 0, centre.z + (dz / r) * clamped);
  };
}

// A round area: stay within `radius` of the centre.
function discArea(c, radius) {
  return (pos, out) => {
    const dx = pos.x - c.x, dz = pos.z - c.z;
    const d = Math.hypot(dx, dz);
    if (d <= radius) out.set(pos.x, 0, pos.z);
    else out.set(c.x + (dx / d) * radius, 0, c.z + (dz / d) * radius);
  };
}

// A straight strip from a to b, `half` wide on each side.
// Find the closest point on the line a→b, then allow up to `half` sideways.
function corridorArea(a, b, half) {
  const ab = new THREE.Vector3().subVectors(b, a);
  const lengthSq = ab.x * ab.x + ab.z * ab.z;
  return (pos, out) => {
    const t = THREE.MathUtils.clamp(((pos.x - a.x) * ab.x + (pos.z - a.z) * ab.z) / lengthSq, 0, 1);
    const cx = a.x + ab.x * t, cz = a.z + ab.z * t;
    let sx = pos.x - cx, sz = pos.z - cz;
    const side = Math.hypot(sx, sz);
    if (side > half) { sx *= half / side; sz *= half / side; }
    out.set(cx + sx, 0, cz + sz);
  };
}

// ---------- GROUND: grass, soil beds, gravel path ----------
function gravelTexture() {
  return makeTexturePair(256, 256, (ctx, hctx, w, h) => {
    ctx.fillStyle = '#9d9382'; ctx.fillRect(0, 0, w, h);
    hctx.fillStyle = '#404040'; hctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 1800; i++) { // hundreds of little pebbles
      const x = Math.random() * w, y = Math.random() * h, r = 1 + Math.random() * 3;
      const g = 120 + Math.floor(Math.random() * 90);
      const warm = Math.floor(Math.random() * 25);
      ctx.fillStyle = `rgb(${g + warm}, ${g + warm / 2}, ${g - 5})`;
      ctx.beginPath(); ctx.ellipse(x, y, r, r * (0.6 + Math.random() * 0.4), Math.random() * 3, 0, Math.PI * 2); ctx.fill();
      hctx.fillStyle = `rgb(${g + 40},${g + 40},${g + 40})`;
      hctx.beginPath(); hctx.ellipse(x, y, r, r * 0.8, 0, 0, Math.PI * 2); hctx.fill();
    }
  });
}

// A flat ring lying on the ground.
function flatRing(innerR, outerR, material, y, garden) {
  const mesh = new THREE.Mesh(new THREE.RingGeometry(innerR, outerR, 128, 1), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(garden.centre.x, y, garden.centre.z);
  mesh.userData.noCastShadow = true;
  return mesh;
}

// polygonOffset stops flat layers flickering against each other (z-fighting).
const layer = (n) => ({ polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n });

function buildGround(scene, garden) {
  const { centre, R, wallR, pondR, southZ, northZ } = garden;
  // Grass: a big rectangle with a round hole where the pond is.
  // (Shapes in a ShapeGeometry are drawn on the x-y plane, so we lay it down after.)
  const grassShape = new THREE.Shape();
  grassShape.moveTo(-60, -southZ); grassShape.lineTo(60, -southZ);
  grassShape.lineTo(60, -northZ); grassShape.lineTo(-60, -northZ);
  const hole = new THREE.Path();
  hole.absarc(centre.x, -centre.z, pondR, 0, Math.PI * 2, true);
  grassShape.holes.push(hole);
  const grass = new THREE.Mesh(new THREE.ShapeGeometry(grassShape, 64),
    new THREE.MeshStandardMaterial({ color: 0x6f8a4a }));
  grass.rotation.x = -Math.PI / 2; // shape y becomes world -z, which is why we used -z above
  grass.position.y = -0.01;
  grass.userData.noCastShadow = true;
  scene.add(grass);

  // Soil in the flower beds (inside and outside the path).
  const soil = new THREE.MeshStandardMaterial({ color: 0x4f3d2c, roughness: 1, ...layer(1) });
  scene.add(flatRing(pondR + 0.2, R - PATH_HALF, soil, 0.002, garden));
  scene.add(flatRing(R + PATH_HALF, wallR, soil, 0.002, garden));

  // Gravel path. A RingGeometry's texture is laid flat across the whole circle,
  // so we repeat it many times (once per ~0.8 units).
  const { map, bump } = gravelTexture();
  const repeats = (wallR * 2) / 0.8;
  map.repeat.set(repeats, repeats);
  bump.repeat.set(repeats, repeats);
  const gravel = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 2, roughness: 1, ...layer(2) });
  scene.add(flatRing(R - PATH_HALF, R + PATH_HALF, gravel, 0.004, garden));
  // The two short gravel paths to the gates.
  for (const [from, to] of [[southZ, centre.z + R], [centre.z - R, northZ]]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(CORRIDOR_HALF * 2 + 0.2, from - to), gravel);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(0, 0.004, (from + to) / 2);
    strip.userData.noCastShadow = true;
    scene.add(strip);
  }
}

// ---------- THE RING WALL ----------
// A circle is drawn as many flat panels, like a 96-sided coin. With so many
// sides you can't see the corners. All 96 panels are ONE InstancedMesh.
const SEGMENTS = 96;
function plasterWallTexture() {
  return makeTexturePair(256, 256, (ctx, hctx, w, h) => {
    ctx.fillStyle = '#ece8df'; ctx.fillRect(0, 0, w, h);
    hctx.fillStyle = '#b0b0b0'; hctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 200; i++) { // soft blotches
      ctx.fillStyle = `rgba(${Math.random() < 0.5 ? '120,110,95' : '255,255,250'},${Math.random() * 0.05})`;
      ctx.beginPath(); ctx.arc(Math.random() * w, Math.random() * h, 4 + Math.random() * 20, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 12; i++) { // faint grey rain streaks running down from the roof
      ctx.fillStyle = `rgba(90,90,85,${0.03 + Math.random() * 0.05})`;
      ctx.fillRect(Math.random() * w, 0, 2 + Math.random() * 5, 40 + Math.random() * 120);
    }
    // A dark grey stone band along the bottom, as on real garden walls.
    ctx.fillStyle = '#6a6c6e'; ctx.fillRect(0, h * 0.9, w, h * 0.1);
    hctx.fillStyle = '#e0e0e0'; hctx.fillRect(0, h * 0.9, w, h * 0.1);
  });
}

function buildRingWall(scene, garden, slotAngles) {
  const { centre, wallR } = garden;
  const H = SIHEYUAN_WALL_HEIGHT;
  const step = (Math.PI * 2) / SEGMENTS;
  const panelWidth = 2 * wallR * Math.sin(step / 2) + 0.02; // the straight distance between corners
  const panelR = wallR * Math.cos(step / 2);                 // panels sit a bit inside the corners
  const gateGap = Math.asin(2.6 / wallR);                    // leave room for the two gates

  const angles = [];
  for (let i = 0; i < SEGMENTS; i++) {
    const theta = (i + 0.5) * step;
    const fromSouth = Math.min(theta, Math.PI * 2 - theta);
    if (fromSouth < gateGap || Math.abs(theta - Math.PI) < gateGap) continue; // gate goes here
    angles.push(theta);
  }

  // 1. LEAK WINDOWS: pick panels that are well away from every artwork and
  //    from the gates, at least 4 panels apart, and give them a window.
  const windowPanels = new Set();
  let lastWindow = -10;
  angles.forEach((theta, i) => {
    const clearOfArt = slotAngles.every((a) => Math.abs(((theta - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * wallR > 1.3);
    const fromSouth = Math.min(theta, Math.PI * 2 - theta);
    const clearOfGates = fromSouth > gateGap + 2 * step && Math.abs(theta - Math.PI) > gateGap + 2 * step;
    if (clearOfArt && clearOfGates && i - lastWindow >= 4) { windowPanels.add(i); lastWindow = i; }
  });

  const { map, bump } = plasterWallTexture();
  const plaster = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 0.6, roughness: 0.95, side: THREE.DoubleSide });
  const roof = new THREE.MeshStandardMaterial({ color: 0x484e54, roughness: 0.8, flatShading: true });
  const parts = [
    // [geometry, material, height above ground, how far outward from the panel, tilt]
    [new THREE.PlaneGeometry(panelWidth, H), plaster, H / 2, 0, 0],
    [new THREE.BoxGeometry(panelWidth + 0.03, 0.1, 0.55), roof, H + 0.05, 0, 0],
    [new THREE.BoxGeometry(panelWidth + 0.06, 0.06, 0.5), roof, H + 0.2, -0.2, 0.5],   // inner slope (down toward the garden)
    [new THREE.BoxGeometry(panelWidth + 0.06, 0.06, 0.5), roof, H + 0.2, 0.2, -0.5],   // outer slope
    [new THREE.BoxGeometry(panelWidth + 0.06, 0.14, 0.14), roof, H + 0.33, 0, 0],      // ridge
  ];
  const dummy = new THREE.Object3D();
  for (const [geometry, material, y, out, tilt] of parts) {
    const isPlaster = material === plaster;
    // The plain plaster panel is skipped where a window panel goes instead.
    const panelAngles = isPlaster ? angles.filter((_, i) => !windowPanels.has(i)) : angles;
    const mesh = new THREE.InstancedMesh(geometry, material, panelAngles.length);
    panelAngles.forEach((theta, i) => {
      const r = panelR + out;
      dummy.position.set(centre.x + Math.sin(theta) * r, y, centre.z + Math.cos(theta) * r);
      // Face the centre: the panel's front (+z) must point inward.
      dummy.rotation.set(0, theta + Math.PI, 0);
      dummy.rotateX(tilt);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    scene.add(mesh);
  }

  garden.windowAngles = [...windowPanels].map((i) => angles[i]); // the bamboo keeps clear of these
  [...windowPanels].forEach((i, k) => {
    const theta = angles[i];
    const panel = leakWindowPanel(panelWidth, H, plaster, k);
    panel.position.set(centre.x + Math.sin(theta) * panelR, 0, centre.z + Math.cos(theta) * panelR);
    panel.rotation.y = theta + Math.PI;
    scene.add(panel);
  });
}

// One wall panel with a decorative window. The panel is a SHAPE with a HOLE
// (like the moon gates), and the hole is filled with a lattice drawn on a
// canvas, whose see-through parts let you glimpse the trees outside.
const WINDOW_SHAPES = ['circle', 'hexagon', 'octagon', 'diamond', 'fan'];
const WINDOW_PATTERNS = ['ice', 'grid', 'coins', 'diamonds'];
const WINDOW_SIZE = 0.72;   // width of the opening
const WINDOW_Y = 1.65;      // height of its centre

function windowOutline(kind) {
  // Points round the outline, as [x, y] pairs centred on (0, 0), radius 1.
  const polygon = (n, turn = 0) => Array.from({ length: n }, (_, i) => {
    const a = turn + (i / n) * Math.PI * 2;
    return [Math.cos(a), Math.sin(a)];
  });
  if (kind === 'circle') return polygon(40);
  if (kind === 'hexagon') return polygon(6);
  if (kind === 'octagon') return polygon(8, Math.PI / 8);
  if (kind === 'diamond') return polygon(4, Math.PI / 4).map(([x, y]) => [x * 0.95, y * 0.95]);
  // fan: the shape of a folding fan, an arc on top and a smaller arc below
  const pts = [];
  for (let i = 0; i <= 16; i++) { const a = Math.PI * (0.15 + 0.7 * (i / 16)); pts.push([Math.cos(a), Math.sin(a) * 0.9 - 0.1]); }
  for (let i = 16; i >= 0; i--) { const a = Math.PI * (0.15 + 0.7 * (i / 16)); pts.push([Math.cos(a) * 0.35, Math.sin(a) * 0.32 - 0.45]); }
  return pts;
}

function latticeMaterial(outline, pattern) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const toCanvas = ([x, y]) => [size / 2 + x * size / 2, size / 2 - y * size / 2];
  const trace = () => { ctx.beginPath(); outline.forEach((p, i) => (i ? ctx.lineTo(...toCanvas(p)) : ctx.moveTo(...toCanvas(p)))); ctx.closePath(); };
  trace(); ctx.save(); ctx.clip(); // only draw inside the window's outline
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 7; ctx.lineCap = 'square';
  if (pattern === 'grid') {
    for (let i = 16; i < size; i += 32) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, size); ctx.moveTo(0, i); ctx.lineTo(size, i); ctx.stroke(); }
  } else if (pattern === 'diamonds') {
    for (let i = -size; i < size * 2; i += 40) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + size, size); ctx.moveTo(i, size); ctx.lineTo(i + size, 0); ctx.stroke(); }
  } else if (pattern === 'coins') { // overlapping circles, like strings of old coins
    for (let x = 0; x <= size; x += 48) for (let y = 0; y <= size; y += 48) { ctx.beginPath(); ctx.arc(x, y, 30, 0, Math.PI * 2); ctx.stroke(); }
  } else { // "ice-crack": straight lines meeting at random angles, like cracks in ice
    const points = Array.from({ length: 14 }, () => [Math.random() * size, Math.random() * size]);
    points.forEach(([x, y], i) => {
      const [x2, y2] = points[(i + 1 + Math.floor(Math.random() * 3)) % points.length];
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke();
    });
  }
  ctx.restore();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 22; trace(); ctx.stroke(); // a thick frame round the edge
  const texture = new THREE.CanvasTexture(canvas);
  // White lines on see-through: the white becomes the lattice, tinted grey by `color`.
  return new THREE.MeshStandardMaterial({ map: texture, color: 0x75756f, alphaTest: 0.5, transparent: false, side: THREE.DoubleSide });
}

function leakWindowPanel(width, height, plaster, k) {
  const kind = WINDOW_SHAPES[k % WINDOW_SHAPES.length];
  const outline = windowOutline(kind);
  const half = WINDOW_SIZE / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0); shape.lineTo(width / 2, 0); shape.lineTo(width / 2, height); shape.lineTo(-width / 2, height);
  const hole = new THREE.Path();
  outline.forEach(([x, y], i) => (i ? hole.lineTo(x * half, WINDOW_Y + y * half) : hole.moveTo(x * half, WINDOW_Y + y * half)));
  shape.holes.push(hole);
  const geometry = new THREE.ShapeGeometry(shape);
  // A ShapeGeometry's texture coordinates are its x and y in units. Squash them
  // into 0..1 across the panel, so the plaster matches the plain panels.
  const uv = geometry.attributes.uv, position = geometry.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (position.getX(i) + width / 2) / width, position.getY(i) / height);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(geometry, plaster));
  const lattice = new THREE.Mesh(new THREE.PlaneGeometry(WINDOW_SIZE, WINDOW_SIZE), latticeMaterial(outline, WINDOW_PATTERNS[k % WINDOW_PATTERNS.length]));
  lattice.position.y = WINDOW_Y;
  lattice.userData.noCastShadow = true; // alpha-tested shapes cast square shadows
  group.add(lattice);
  return group;
}

// ---------- 2. THE POND PAVILION ----------
// A six-sided pavilion (亭 ting) at the water's edge: a stone platform, six red
// pillars, built-in benches between them, and a sweeping roof with upturned
// corners. The roof is a LatheGeometry with only 6 sides, so the "round" lathe
// comes out hexagonal, and its outline curves inward, like real Chinese roofs.
function buildPavilion(scene, garden) {
  const { centre: c, theta } = garden.pavilion;
  const stone = new THREE.MeshStandardMaterial({ color: 0xb3ada2, roughness: 0.9, flatShading: true });
  const red = new THREE.MeshStandardMaterial({ color: 0x8a2a1a, roughness: 0.6 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x4a2a1a, roughness: 0.8 });
  const roofTiles = new THREE.MeshStandardMaterial({ color: 0x3e444a, roughness: 0.8, flatShading: true, side: THREE.DoubleSide });
  const pav = new THREE.Group();
  const PR = 1.55; // pillar radius from the centre
  const floorY = 0.12;

  const platform = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.9, 0.8, 6), stone);
  platform.position.y = floorY - 0.4;
  pav.add(platform);
  const corner = (k, r) => [Math.sin((k * Math.PI) / 3) * r, Math.cos((k * Math.PI) / 3) * r];

  for (let k = 0; k < 6; k++) {
    const [x, z] = corner(k, PR);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.4, 10), red);
    pillar.position.set(x, floorY + 1.2, z);
    pav.add(pillar);
    // Beam from this pillar to the next, and a bench between them (not on the entrance side, k = 0).
    const [x2, z2] = corner(k + 1, PR);
    const mid = new THREE.Vector3((x + x2) / 2, 0, (z + z2) / 2);
    const angle = Math.atan2(x2 - x, z2 - z);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, PR), wood);
    beam.position.set(mid.x, floorY + 2.35, mid.z);
    beam.rotation.y = angle;
    const frieze = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, PR - 0.2), red); // a hanging carved band under the beam
    frieze.position.set(mid.x, floorY + 2.15, mid.z);
    frieze.rotation.y = angle;
    pav.add(beam, frieze);
    if (k !== 0) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, PR - 0.15), wood);
      seat.position.set(mid.x * 0.95, floorY + 0.45, mid.z * 0.95);
      seat.rotation.y = angle;
      const front = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, PR - 0.15), wood);
      front.position.set(mid.x * 0.85, floorY + 0.22, mid.z * 0.85);
      front.rotation.y = angle;
      // The curved backrest leans OUT over the water ("beauty's rest", 美人靠).
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.5, PR - 0.15), wood);
      back.position.set(mid.x * 1.04, floorY + 0.72, mid.z * 1.04);
      back.rotation.y = angle;
      // Tilt it outward: turn it about its own length (local z). Which way is
      // "outward" depends on which way the box's local x points, so we check
      // with a dot product (positive = same direction).
      const localX = new THREE.Vector3(Math.cos(angle), 0, -Math.sin(angle));
      back.rotateZ(-0.35 * Math.sign(localX.dot(mid)));
      pav.add(seat, front, back);
    }
  }

  // The roof.
  const roofBase = floorY + 2.45;
  const profile = [[2.45, 0], [2.0, 0.2], [1.45, 0.48], [0.9, 0.85], [0.4, 1.25], [0.05, 1.45]];
  const roof = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 6), roofTiles);
  roof.position.y = roofBase;
  pav.add(roof);
  for (let k = 0; k < 6; k++) { // upturned corners: little horns curling up at each corner
    const [x, z] = corner(k, 2.5);
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.45, 5), roofTiles);
    horn.position.set(x, roofBase + 0.12, z);
    horn.lookAt(x * 2, roofBase + 1.4, z * 2); // point outward and upward...
    horn.rotateX(Math.PI / 2);                 // (a cone points along +y; lookAt aims +z, so turn it)
    pav.add(horn);
  }
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), roofTiles); // a gourd-shaped top
  finial.position.y = roofBase + 1.52;
  const finialTop = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), roofTiles);
  finialTop.position.y = roofBase + 1.66;
  pav.add(finial, finialTop);

  // A red lantern hanging in the middle, which glows at dusk like the others.
  const glowRed = new THREE.MeshStandardMaterial({ color: 0xc8211b, emissive: 0xb3170f, emissiveIntensity: 0.6 });
  registerGlowMaterial(glowRed);
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), glowRed);
  lantern.scale.y = 0.85;
  lantern.position.y = floorY + 1.95;
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.8, 4), wood);
  cord.position.y = floorY + 2.55;
  pav.add(lantern, cord);

  // Turn the pavilion so its open side (between corners 0 and 1) faces the path.
  pav.position.copy(c);
  pav.rotation.y = theta - Math.PI / 6;
  scene.add(pav);
  lanternPositions.push(c.clone().setY(floorY + 1.95));

  // A short stone walkway from the gravel path to the platform.
  const from = garden.pointAt(theta, garden.R - PATH_HALF);
  const length = from.distanceTo(c) - 1.2;
  const walk = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.24, length + 0.4), stone);
  const dir = new THREE.Vector3().subVectors(c, from).normalize();
  walk.position.copy(from).addScaledVector(dir, length / 2).setY(0);
  walk.rotation.y = Math.atan2(dir.x, dir.z);
  scene.add(walk);
}

// ---------- THE POND ----------
const koiShapes = (() => {
  const body = new THREE.SphereGeometry(1, 12, 8);
  body.rotateX(Math.PI / 2);          // make the long (pole-to-pole) axis point along z
  body.scale(0.07, 0.045, 0.22);      // long, narrow, a bit flat
  const tail = new THREE.CircleGeometry(0.09, 8, -0.6, 1.2); // a fan-shaped fin
  tail.rotateY(Math.PI / 2);          // stand it upright, pointing backwards (-z)
  return { body, tail };
})();

// Koi colour patterns, painted on canvases: kohaku (white with orange patches),
// ogon (all orange), and white with orange and a few black specks.
function koiTexture(kind) {
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = kind === 'ogon' ? '#f07820' : '#f4f1ea';
  ctx.fillRect(0, 0, 128, 64);
  if (kind !== 'ogon') {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = '#e8621a';
      ctx.beginPath(); ctx.ellipse(10 + Math.random() * 108, Math.random() * 64, 10 + Math.random() * 14, 8 + Math.random() * 14, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (kind === 'showa') {
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = '#1a1a1a';
      ctx.beginPath(); ctx.arc(Math.random() * 128, Math.random() * 64, 2 + Math.random() * 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildPond(scene, garden) {
  const { centre, pondR } = garden;
  const at = (x, y, z) => new THREE.Vector3(centre.x + x, y, centre.z + z);

  // A sunken basin: dark sides and bottom, and a see-through water surface,
  // so you can see the koi swimming underneath.
  const side = new THREE.Mesh(new THREE.CylinderGeometry(pondR, pondR * 0.96, 0.7, 64, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x2c3328, side: THREE.BackSide }));
  side.position.copy(at(0, -0.35, 0));
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(pondR, 64),
    new THREE.MeshStandardMaterial({ color: 0x253020 }));
  bottom.rotation.x = -Math.PI / 2;
  bottom.position.copy(at(0, -0.69, 0));
  const water = new THREE.Mesh(new THREE.CircleGeometry(pondR, 64),
    new THREE.MeshStandardMaterial({
      color: 0x3d7a74, roughness: 0.05, metalness: 0.1,
      transparent: true, opacity: 0.45, // 55% solid: you can see the koi underneath
    }));
  water.rotation.x = -Math.PI / 2;
  water.position.copy(at(0, WATER_Y, 0));
  for (const m of [side, bottom, water]) { m.userData.noCastShadow = true; scene.add(m); }
  loadWaterModel(scene, garden, water);

  // Rocks around the edge: squashed, lumpy stones, all one InstancedMesh.
  const rockGeometry = new THREE.IcosahedronGeometry(1, 0);
  const rockCount = Math.floor((Math.PI * 2 * pondR) / 0.45);
  const rocks = new THREE.InstancedMesh(rockGeometry,
    new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.95 }), rockCount);
  const dummy = new THREE.Object3D();
  const colour = new THREE.Color();
  for (let i = 0; i < rockCount; i++) {
    const a = (i / rockCount) * Math.PI * 2;
    dummy.position.copy(at(Math.sin(a) * (pondR + 0.05), 0.02, Math.cos(a) * (pondR + 0.05)));
    dummy.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
    dummy.scale.set(rand(0.25, 0.38), rand(0.12, 0.22), rand(0.22, 0.32));
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
    const g = rand(0.5, 0.7);
    rocks.setColorAt(i, colour.setRGB(g, g * 0.98, g * 0.93));
  }
  scene.add(rocks);
  loadPondRocks(scene, garden, rocks); // Millie's river rocks replace these when they load

  // Lily pads: flat green circles with a notch, floating on the water.
  const padGeometry = new THREE.CircleGeometry(0.28, 14, 0.3, Math.PI * 2 - 0.6);
  padGeometry.rotateX(-Math.PI / 2);
  const padCount = 70;
  const pads = new THREE.InstancedMesh(padGeometry,
    new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, ...layer(1) }), padCount);
  pads.userData.noCastShadow = true;
  const padSpots = [];
  for (let i = 0; i < padCount; i++) {
    // Pads gather in clusters, and keep clear of the bridge in the middle.
    const a = rand(0, Math.PI * 2), r = rand(2.5, pondR - 0.6);
    const x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (Math.abs(x) < 2.3 || nearPavilion(garden, x, z, 2.4)) continue;
    padSpots.push([x, z]);
    dummy.position.copy(at(x, WATER_Y + 0.01, z));
    dummy.rotation.set(0, rand(0, 6.3), 0);
    dummy.scale.setScalar(rand(0.6, 1.5));
    dummy.updateMatrix();
    pads.setMatrixAt(padSpots.length - 1, dummy.matrix);
    pads.setColorAt(padSpots.length - 1, colour.set(pick([0x4f7a32, 0x5c8a38, 0x44702c, 0x6a9040])));
  }
  pads.count = padSpots.length; // only draw the ones we placed
  scene.add(pads);

  // Lotus flowers: a cup of pink petals with a yellow centre, on some of the pads.
  // Plus a few big lotus leaves standing up out of the water on stems.
  const petal = new THREE.SphereGeometry(1, 8, 6);
  petal.scale(0.035, 0.1, 0.018);
  petal.translate(0, 0.08, 0); // so it tips outward from its bottom end
  const petalMaterials = [0xf2a0bc, 0xf8c8d8, 0xe67fa3].map((color) => new THREE.MeshStandardMaterial({ color, emissive: 0x220008 }));
  const centreMaterial = new THREE.MeshStandardMaterial({ color: 0xe8c840 });
  const stemMaterial = new THREE.MeshStandardMaterial({ color: 0x4a6a2a });
  const leafMaterial = new THREE.MeshStandardMaterial({ color: 0x4d7f34, side: THREE.DoubleSide });
  const codeFlowers = []; // swapped for Millie's water lilies when they load
  const lilySpots = [];   // which pads get a flower
  for (let i = 0; i < 16 && i < padSpots.length; i++) {
    const [x, z] = padSpots[i * 3 % padSpots.length];
    lilySpots.push(i * 3 % padSpots.length);
    const flower = new THREE.Group();
    const material = pick(petalMaterials);
    for (let k = 0; k < 10; k++) { // two rings of petals, the inner ring more upright
      const p = new THREE.Mesh(petal, material);
      const inner = k >= 6;
      p.rotation.set(inner ? 0.35 : 0.8, ((k % 6) / 6) * Math.PI * 2 + (inner ? 0.5 : 0), 0, 'YXZ');
      p.userData.noCastShadow = true;
      flower.add(p);
    }
    const middle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.04, 10), centreMaterial);
    middle.position.y = 0.04;
    flower.add(middle);
    const raised = random() < 0.4; // some flowers stand on a stem above the water
    flower.position.copy(at(x + rand(-0.1, 0.1), WATER_Y + (raised ? 0.35 : 0.02), z + rand(-0.1, 0.1)));
    scene.add(flower);
    codeFlowers.push(flower);
    if (raised) {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.36, 4), stemMaterial);
      stem.position.copy(flower.position).setY(WATER_Y + 0.17);
      scene.add(stem);
      codeFlowers.push(stem);
    }
  }
  loadWaterLilies(scene, pads, codeFlowers, lilySpots); // Millie's lilies + pads replace these
  for (let i = 0; i < 10; i++) { // standing lotus leaves
    const a = rand(0, Math.PI * 2), r = rand(3, pondR - 0.8);
    const x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (Math.abs(x) < 2.3 || nearPavilion(garden, x, z, 2.4)) continue;
    const height = rand(0.3, 0.7);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, height, 4), stemMaterial);
    stem.position.copy(at(x, WATER_Y + height / 2, z));
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.12, 16, 1, true), leafMaterial); // an upside-down shallow cup
    leaf.rotation.set(Math.PI + rand(-0.3, 0.3), 0, rand(-0.3, 0.3));
    leaf.position.copy(at(x, WATER_Y + height + 0.04, z));
    scene.add(stem, leaf);
  }

  // Koi: each one swims its own oval loop at its own speed and depth.
  const textures = ['kohaku', 'kohaku', 'ogon', 'showa', 'kohaku', 'ogon'].map(koiTexture);
  for (let i = 0; i < 16; i++) {
    const texture = textures[i % textures.length];
    // A little self-glow (emissive) so the bright koi colours shine through the dark water.
    const material = new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.4 });
    const fish = new THREE.Group();
    const body = new THREE.Mesh(koiShapes.body, material);
    const tail = new THREE.Mesh(koiShapes.tail, material);
    const tailPivot = new THREE.Group(); // so the tail swishes from where it joins the body
    tailPivot.position.z = -0.18;
    tail.position.z = -0.04;
    tailPivot.add(tail);
    fish.add(body, tailPivot);
    fish.traverse((m) => (m.userData.noCastShadow = true));
    fish.scale.setScalar(rand(1.3, 2));
    scene.add(fish);
    koi.push({
      fish, tailPivot,
      cx: centre.x + rand(-2, 2), cz: centre.z + rand(-2, 2),     // centre of its loop
      a: rand(3, pondR - 2.5), b: rand(3, pondR - 2.5),          // loop size
      speed: rand(0.08, 0.2) * KOI_SPEED * (random() < 0.5 ? 1 : -1),        // some swim the other way
      phase: rand(0, Math.PI * 2),
      depth: rand(-0.26, -0.15),
    });
  }
  loadKoiModel();
}

// ---------- MILLIE'S RIVER ROCKS ----------
// public/water/river-rocks.glb holds 8 different rocks (4 big, 4 small). We
// ring the pond with copies of them using INSTANCING: one InstancedMesh per
// rock shape draws every copy of that shape in a single go, so ~100 rocks
// cost only 8 "draw calls" (one per shape). Each copy gets its own spot,
// turn and size, so the ring doesn't look repeated.
const ROCKS_FILE = '/water/river-rocks.glb';
function loadPondRocks(scene, garden, oldRocks) {
  const { centre, pondR } = garden;
  const random = seededRandom(4242); // same ring of rocks on every visit
  const between = (min, max) => min + random() * (max - min);
  new GLTFLoader().loadAsync(ROCKS_FILE).then((gltf) => {
    gltf.scene.updateMatrixWorld(true);
    // 1. Make each rock a clean "unit" shape: its own turn and position baked
    //    in, centred, sitting on y = 0, and 1 unit across.
    const shapes = [];
    gltf.scene.traverse((child) => {
      if (!child.isMesh) return;
      const geometry = child.geometry.clone().applyMatrix4(child.matrixWorld);
      geometry.computeBoundingBox();
      const b = geometry.boundingBox;
      geometry.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
      const across = Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
      geometry.scale(1 / across, 1 / across, 1 / across);
      shapes.push({ geometry, material: child.material, spots: [] });
    });
    if (!shapes.length) return;
    // 2. Walk round the pond edge, dropping a rock every 0.3 to 0.5 units.
    for (let a = 0; a < Math.PI * 2; ) {
      const size = between(0.38, 0.62);
      const r = pondR + between(-0.08, 0.12);
      const pick = shapes[Math.floor(random() * shapes.length)];
      pick.spots.push({ x: centre.x + Math.sin(a) * r, z: centre.z + Math.cos(a) * r, size, turn: random() * Math.PI * 2 });
      a += (size * 0.75) / pondR; // the next rock goes just past this one (arc length = angle * radius)
    }
    // 3. One InstancedMesh per shape.
    const dummy = new THREE.Object3D();
    for (const shape of shapes) {
      if (!shape.spots.length) continue;
      const mesh = new THREE.InstancedMesh(shape.geometry, shape.material, shape.spots.length);
      shape.spots.forEach((spot, i) => {
        dummy.position.set(spot.x, -0.08, spot.z); // sunk a little, as if bedded into the bank
        dummy.rotation.set(0, spot.turn, 0);
        dummy.scale.set(spot.size, spot.size * between(0.7, 1), spot.size);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.receiveShadow = true;
      scene.add(mesh);
    }
    scene.remove(oldRocks); // out with the old lumpy stones
  }).catch((error) => console.warn('River rocks failed, keeping the simple rocks:', error));
}

// ---------- MILLIE'S WATER LILIES AND LILY PADS ----------
// public/water/lily-pad.glb and public/water/lily-flower.glb are Millie's
// OBJ models, converted to glb (the flower went from 151,000 triangles to
// 8,000; textures 4096 -> 1024 pixels).
// The pads reuse the SAME spots, turns and sizes as the code pads (we copy
// each instance's matrix), so nothing moves except the look. Every flower
// sits on top of a pad. Both are InstancedMeshes: ~60 pads + 16 flowers
// cost just 2 draw calls.
const PAD_FILE = '/water/lily-pad.glb';
const LILY_FILE = '/water/lily-flower.glb';
const PAD_LENGTH = 0.56;   // the code pads were 0.56 across, before their random size
const LILY_ACROSS = 0.3;   // a water lily flower, about 30 cm wide
const PAD_LIFT = 0.04;     // a little higher than the code pads, so the ripples don't wash over them
function loadWaterLilies(scene, oldPads, codeFlowers, lilySpots) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder); // both files are compressed with meshopt
  // Bake a model into one geometry: centred, base at y = 0, `size` across.
  const bake = (gltf, size) => {
    gltf.scene.updateMatrixWorld(true);
    const parts = [];
    gltf.scene.traverse((child) => {
      if (!child.isMesh) return;
      parts.push({ geometry: child.geometry.clone().applyMatrix4(child.matrixWorld), material: child.material });
    });
    const box = new THREE.Box3();
    for (const part of parts) { part.geometry.computeBoundingBox(); box.union(part.geometry.boundingBox); }
    const scale = size / Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
    for (const part of parts) {
      part.geometry.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
      part.geometry.scale(scale, scale, scale);
    }
    return parts;
  };
  const padMatrix = new THREE.Matrix4();
  Promise.all([loader.loadAsync(PAD_FILE), loader.loadAsync(LILY_FILE)]).then(([padGltf, lilyGltf]) => {
    // 1. Pads: one copy at each old pad's matrix (same place, turn and size).
    for (const part of bake(padGltf, PAD_LENGTH)) {
      const pads = new THREE.InstancedMesh(part.geometry, part.material, oldPads.count);
      for (let i = 0; i < oldPads.count; i++) {
        oldPads.getMatrixAt(i, padMatrix);
        padMatrix.elements[13] += PAD_LIFT; // elements[13] is the y of the position
        pads.setMatrixAt(i, padMatrix);
      }
      pads.userData.noCastShadow = true;
      pads.receiveShadow = true;
      scene.add(pads);
    }
    // 2. Flowers: one on each chosen pad, a little smaller or bigger, turned randomly.
    const random = seededRandom(777);
    const dummy = new THREE.Object3D();
    const position = new THREE.Vector3();
    for (const part of bake(lilyGltf, LILY_ACROSS)) {
      // A little self-glow, like the koi, so the white petals stay bright
      // instead of turning grey in the shade of the garden walls.
      part.material.emissive = new THREE.Color(0xffffff);
      part.material.emissiveMap = part.material.map;
      part.material.emissiveIntensity = 0.3;
      const lilies = new THREE.InstancedMesh(part.geometry, part.material, lilySpots.length);
      lilySpots.forEach((padIndex, i) => {
        oldPads.getMatrixAt(padIndex, padMatrix);
        position.setFromMatrixPosition(padMatrix);
        dummy.position.set(position.x, position.y + PAD_LIFT + 0.004, position.z); // resting on the pad
        dummy.rotation.set(0, random() * Math.PI * 2, 0);
        dummy.scale.setScalar(0.8 + random() * 0.4);
        dummy.updateMatrix();
        lilies.setMatrixAt(i, dummy.matrix);
      });
      lilies.userData.noCastShadow = true;
      scene.add(lilies);
    }
    // 3. Out with the code pads and pink code flowers.
    scene.remove(oldPads);
    for (const flower of codeFlowers) scene.remove(flower);
  }).catch((error) => console.warn('Water lilies failed, keeping the simple pads and flowers:', error));
}

// ---------- MILLIE'S KOI MODEL ----------
// public/water/koi.glb replaces the egg-shaped koi above once it loads
// (they stay as the back-up if it fails). The model has a SKELETON: bones
// inside it that bend the mesh, like the bones in a real fish. We bend its
// two tail bones (b and c) from side to side to make it swim.
// A skinned (boned) model must be copied with SkeletonUtils.clone, because a
// plain clone() would leave every copy wired to the ORIGINAL's bones.
const KOI_FILE = '/water/koi.glb';
function loadKoiModel() {
  new GLTFLoader().loadAsync(KOI_FILE).then((gltf) => {
    const model = gltf.scene;
    model.traverse((child) => {
      if (!child.isMesh) return;
      const m = child.material;
      m.transparent = false; // solid fish: under see-through water, "blend" draws in the wrong order
      m.depthWrite = true;
      m.emissive = new THREE.Color(0xffffff); // the same little self-glow as before,
      m.emissiveMap = m.map;                   // so the colours shine through the water
      m.emissiveIntensity = 0.35;
      child.frustumCulled = false; // a bent fish can poke outside its stored box
    });
    // Measure the fish and scale it so it's 0.45 long (our old koi's length).
    const box = new THREE.Box3().setFromObject(model);
    const length = box.getSize(new THREE.Vector3()).z;
    const centre = box.getCenter(new THREE.Vector3());
    for (const k of koi) {
      const copy = SkeletonUtils.clone(model);
      copy.position.set(-centre.x, -centre.y, -centre.z);
      const holder = new THREE.Group();
      holder.add(copy);
      holder.scale.setScalar(0.45 / length);
      k.fish.clear();          // take out the old egg-shaped body and fin
      k.fish.add(holder);
      copy.traverse((child) => {
        child.userData.noCastShadow = true;
        if (child.name === 'b_04') k.tailBone1 = child;
        if (child.name === 'c_05') k.tailBone2 = child;
      });
    }
  }).catch((error) => console.warn('Koi model failed, keeping the simple koi:', error));
}

// Is the point (x, z), measured from the garden's centre, within `distance` of the pavilion?
function nearPavilion(garden, x, z, distance) {
  const p = garden.pavilion.centre;
  return Math.hypot(garden.centre.x + x - p.x, garden.centre.z + z - p.z) < distance;
}

// ---------- THE ZIGZAG BRIDGE ----------
// Zigzag bridges (九曲桥) were said to keep evil spirits away, because spirits
// can only travel in straight lines! Returns the bridge's segments [a, b],
// which are also the walkable strips.
function buildBridge(scene, garden) {
  const { centre, R } = garden;
  const south = centre.z + R - PATH_HALF + 0.1;
  const north = centre.z - R + PATH_HALF - 0.1;
  const span = south - north;
  const xs = [0, 0, 1.4, -1.4, 1.4, 0, 0];               // the zigzag, left and right
  const zs = [0, 2.2, 2.2 + (span - 4.4) * 0.25, 2.2 + (span - 4.4) * 0.5, 2.2 + (span - 4.4) * 0.75, span - 2.2, span];
  const points = xs.map((x, i) => new THREE.Vector3(x, 0, south - zs[i]));

  const stone = new THREE.MeshStandardMaterial({ color: 0xb3ada2, roughness: 0.9 });
  const segments = [];
  const deckTop = 0.12;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    segments.push([a, b]);
    const length = a.distanceTo(b);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const angle = Math.atan2(b.x - a.x, b.z - a.z); // which way this piece points
    const piece = new THREE.Group();
    piece.position.set(mid.x, 0, mid.z);
    piece.rotation.y = angle;
    // The deck, a little longer than the segment so the corners overlap.
    const deck = new THREE.Mesh(new THREE.BoxGeometry(BRIDGE_HALF * 2 + 0.3, 0.12, length + 0.8), stone);
    deck.position.y = deckTop - 0.06;
    piece.add(deck);
    // (The railings are built separately below, along the WHOLE zigzag, so
    // that they can meet neatly at the corners.)
    // Stone legs down into the water.
    for (const end of [-0.5, 0.5]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.8, 0.25), stone);
      leg.position.set(0, -0.4, end * length);
      piece.add(leg);
    }
    scene.add(piece);
  }
  buildBridgeRailings(scene, points, stone, deckTop);
  return segments;
}

// The railings run along each side of the zigzag. Each side is the bridge's
// centre line "offset" sideways by RAIL_OFFSET. At every bend, the two
// neighbouring rails must END at the SAME point, where the offset lines of
// the two pieces cross (a "mitre" joint, like the corner of a picture frame).
// A slightly fatter post stands on that shared corner point.
const RAIL_OFFSET = BRIDGE_HALF + 0.12;
function buildBridgeRailings(scene, points, stone, deckTop) {
  // The sideways direction ("normal") of each piece, pointing to its right.
  const normals = [];
  for (let i = 0; i < points.length - 1; i++) {
    const d = points[i + 1].clone().sub(points[i]).normalize();
    normals.push(new THREE.Vector3(-d.z, 0, d.x));
  }
  for (const side of [-1, 1]) {
    // Corner points for this side of the bridge.
    const corners = points.map((p, i) => {
      const before = normals[i - 1] || normals[i];   // the ends have only one piece
      const after = normals[i] || normals[i - 1];
      // Mitre: go along the average of the two normals, and go further when the
      // bend is sharper (divide by 1 + cos(turn)) so we land on BOTH offset lines.
      const mitre = before.clone().add(after).multiplyScalar(RAIL_OFFSET / (1 + before.dot(after)));
      return p.clone().addScaledVector(mitre, side);
    });
    for (let i = 0; i < corners.length - 1; i++) {
      const a = corners[i], b = corners[i + 1];
      const length = a.distanceTo(b);
      const angle = Math.atan2(b.x - a.x, b.z - a.z);
      // The rail goes exactly from corner a to corner b — no overhang.
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, length), stone);
      rail.position.set((a.x + b.x) / 2, deckTop + 0.42, (a.z + b.z) / 2);
      rail.rotation.y = angle;
      scene.add(rail);
      // Posts in between the corners, about every 1.2 units.
      const gaps = Math.max(1, Math.ceil(length / 1.2));
      for (let k = 1; k < gaps; k++) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.48, 0.1), stone);
        post.position.lerpVectors(a, b, k / gaps);
        post.position.y = deckTop + 0.22;
        post.rotation.y = angle;
        scene.add(post);
      }
    }
    // One shared, slightly bigger post on every corner (and at both ends).
    corners.forEach((c, i) => {
      const before = normals[i - 1] || normals[i], after = normals[i] || normals[i - 1];
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.54, 0.14), stone);
      post.position.set(c.x, deckTop + 0.25, c.z);
      // Turn it halfway between the two pieces so it sits square on the joint.
      post.rotation.y = Math.atan2(before.x + after.x, before.z + after.z);
      scene.add(post);
    });
  }
}

// ---------- PLANTS ----------
// To keep it fast, every bush, bloom and blossom of the same kind is a copy
// in ONE InstancedMesh (like the leaves and roof tiles). `Bucket` collects
// positions as we go, then makes the InstancedMesh at the end.
class Bucket {
  constructor(geometry, material, castShadow = true) {
    this.geometry = geometry; this.material = material;
    this.items = []; this.castShadow = castShadow;
  }
  add(position, scale, rotation, color) { this.items.push({ position, scale, rotation, color }); }
  build(scene) {
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, this.items.length);
    const dummy = new THREE.Object3D();
    const colour = new THREE.Color();
    this.items.forEach((item, i) => {
      dummy.position.copy(item.position);
      dummy.scale.copy(item.scale);
      dummy.rotation.copy(item.rotation);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, colour.set(item.color));
    });
    mesh.userData.noCastShadow = !this.castShadow;
    scene.add(mesh);
    return mesh; // handed back so it can be swapped out later (see the bush trees)
  }
}

// A flower texture with see-through background (alpha): `petals` petals
// around a centre. White, so each copy can be tinted with its own colour.
function flowerTexture(petals, petalLength, petalWidth, centreColour) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.translate(64, 64);
  for (let i = 0; i < petals; i++) {
    ctx.rotate((Math.PI * 2) / petals);
    ctx.fillStyle = i % 2 ? '#ffffff' : '#ececec';
    ctx.beginPath(); ctx.ellipse(0, -petalLength / 2, petalWidth, petalLength / 2, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = centreColour;
  ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// alphaTest: pixels more see-through than 0.5 aren't drawn at all, giving crisp petal edges.
const flowerMaterial = (texture) => new THREE.MeshStandardMaterial({ map: texture, alphaTest: 0.5, side: THREE.DoubleSide });

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const E = (x = 0, y = 0, z = 0) => new THREE.Euler(x, y, z);

function buildPlants(scene, garden, slotAngles) {
  const { centre, R, wallR, pondR } = garden;
  const blob = new THREE.IcosahedronGeometry(1, 1);
  const flatDisc = new THREE.CircleGeometry(1, 20);
  flatDisc.rotateX(-Math.PI / 2); // lie flat, facing up

  const shrubs = new Bucket(blob, new THREE.MeshStandardMaterial({ flatShading: true }));
  // The free-standing bushes get their OWN bucket, so that once Millie's tree
  // model loads we can remove just them (the green mounds under the peonies
  // and chrysanthemums stay in `shrubs`). `bushSpots` remembers where each
  // bush stood and how big it was, so a tree can take its place.
  const bushes = new Bucket(blob, shrubs.material);
  const bushSpots = [];
  const peonyBlooms = new Bucket(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshStandardMaterial({ roughness: 0.7 }));
  const chrysanthemums = new Bucket(flatDisc, flowerMaterial(flowerTexture(28, 56, 4, '#c9962a')), false);
  // Plum blossoms are tiny, so a little chunky gem shape reads better than a flat flower.
  const blossoms = new Bucket(new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ flatShading: true, emissive: 0x3a1020 }), false);
  const branches = new Bucket(new THREE.CylinderGeometry(0.6, 1, 1, 5), new THREE.MeshStandardMaterial({ color: 0x3a2a22, flatShading: true }));
  const rocks = new Bucket(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.95 }));

  const GREENS = [0x355f2a, 0x2f5525, 0x41702f, 0x3c6a34, 0x4a7a36];
  const PEONY = [0xf2a7bd, 0xe0457a, 0xfbe9ee, 0xc8204a, 0xf6c1cf];
  const CHRYS = [0xf2c230, 0xf08a24, 0xfaf6ea, 0xd96a2a, 0xe8d65a];
  const PLUM = [0xf7c3d2, 0xfbeef2, 0xf0a3bb];
  const at = (theta, r, y = 0) => V(centre.x + Math.sin(theta) * r, y, centre.z + Math.cos(theta) * r);

  // A round, clipped bush made of a few overlapping green blobs.
  const shrub = (p, size, into = shrubs) => {
    for (let i = 0; i < 4; i++) {
      const s = size * rand(0.55, 0.85);
      into.add(V(p.x + rand(-0.6, 0.6) * size, s * 0.75, p.z + rand(-0.6, 0.6) * size),
        V(s, s * 0.8, s), E(rand(0, 3), rand(0, 3), 0), pick(GREENS));
    }
  };
  // A free-standing bush: drawn with blobs for now, then swapped for a tree.
  const bush = (p, size) => {
    shrub(p, size, bushes);
    bushSpots.push({ position: p, size });
  };
  // Peony: a leafy bush with big, layered blooms (a dark outer cup, a pale inner one).
  const peony = (p) => {
    shrub(p, 0.32);
    const colour = pick(PEONY);
    for (let i = 0; i < 5; i++) {
      const b = V(p.x + rand(-0.3, 0.3), rand(0.45, 0.65), p.z + rand(-0.3, 0.3));
      const s = rand(0.08, 0.12);
      peonyBlooms.add(b, V(s, s * 0.6, s), E(), colour);
      peonyBlooms.add(V(b.x, b.y + s * 0.35, b.z), V(s * 0.6, s * 0.45, s * 0.6), E(), 0xfff0f3);
    }
  };
  // Chrysanthemums: a low green mound covered in little many-petalled flowers.
  const chrysanthemum = (p) => {
    const s = rand(0.2, 0.28);
    shrubs.add(V(p.x, s * 0.6, p.z), V(s * 1.3, s, s * 1.3), E(0, rand(0, 3), 0), pick(GREENS));
    const colour = pick(CHRYS);
    for (let i = 0; i < 9; i++) {
      const a = rand(0, Math.PI * 2), r = rand(0, s * 1.1);
      chrysanthemums.add(V(p.x + Math.sin(a) * r, s * 1.3 + rand(-0.05, 0.03), p.z + Math.cos(a) * r),
        V(0.085, 1, 0.085).multiplyScalar(rand(0.8, 1.2)).setY(1), E(rand(-0.3, 0.3), 0, rand(-0.3, 0.3)), colour);
    }
  };
  // Plum tree: a short, crooked dark trunk that splits into twisty branches,
  // with pale pink and white five-petalled blossoms along them.
  const plumTree = (p) => {
    const grow = (from, dir, length, thickness, depth) => {
      const to = from.clone().addScaledVector(dir, length);
      const mid = from.clone().add(to).multiplyScalar(0.5);
      const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir);
      branches.add(mid, V(thickness, length, thickness), new THREE.Euler().setFromQuaternion(q), 0xffffff);
      if (depth === 0 || length < 0.25) {
        for (let k = 0; k < 24; k++) { // blossoms gather at the twig ends
          blossoms.add(to.clone().add(V(rand(-0.25, 0.25), rand(-0.2, 0.2), rand(-0.25, 0.25))),
            V(1, 1, 1).multiplyScalar(rand(0.03, 0.05)), E(rand(-1.5, 1.5), rand(0, 6), rand(-1.5, 1.5)), pick(PLUM));
        }
        return;
      }
      for (let k = 0; k < 2; k++) { // split in two, each bending a different way
        const bend = dir.clone().add(V(rand(-0.8, 0.8), rand(-0.1, 0.5), rand(-0.8, 0.8))).normalize();
        grow(to, bend, length * rand(0.6, 0.8), thickness * 0.65, depth - 1);
      }
      for (let k = 0; k < 10; k++) { // and blossoms dotted along the branch itself
        blossoms.add(from.clone().lerp(to, random()).add(V(rand(-0.06, 0.06), 0.03, rand(-0.06, 0.06))),
          V(1, 1, 1).multiplyScalar(rand(0.025, 0.04)), E(rand(-1, 1), rand(0, 6), rand(-1, 1)), pick(PLUM));
      }
    };
    grow(p.clone(), V(rand(-0.2, 0.2), 1, rand(-0.2, 0.2)).normalize(), rand(0.8, 1.1), 0.07, 3);
  };
  // A garden rock (a "scholar's rock"): tall, pale and lumpy.
  const rock = (p) => {
    const s = rand(0.3, 0.55);
    rocks.add(V(p.x, s * 0.9, p.z), V(s * 0.7, s * 1.4, s * 0.6), E(rand(0, 0.4), rand(0, 3), rand(0, 0.4)), pick([0xb9b5ab, 0xa8a59c, 0xc4c0b6]));
  };

  // Keep plants off the bridge (which crosses the inner bed at the south and north).
  const nearBridge = (theta, r) => Math.abs(Math.sin(theta) * r) < 1.4;
  // Keep the outer bed clear in front of the artworks and 3D models.
  const nearArt = (theta) => slotAngles.some((a) => Math.abs(((theta - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * R < 0.9);

  // INNER BED (between the path and the pond): the main planting.
  const innerMin = pondR + 0.5, innerMax = R - PATH_HALF - 0.25;
  for (let arc = 0.6; arc < Math.PI * 2 * R; arc += rand(0.5, 0.9)) {
    const theta = arc / R;
    const r = rand(innerMin, innerMax);
    if (nearBridge(theta, r) || Math.abs(Math.cos(theta)) > 0.97 && Math.abs(Math.sin(theta) * r) < 1.6) continue;
    const p = at(theta, r);
    if (p.distanceTo(garden.pavilion.centre) < 2.6) continue; // keep the pavilion and its path clear
    const roll = random();
    if (roll < 0.3) bush(p, rand(0.25, 0.45));
    else if (roll < 0.55) peony(p);
    else if (roll < 0.85) chrysanthemum(p);
    else if (roll < 0.92) rock(p);
    else bush(p, rand(0.2, 0.3));
  }
  // Plum trees, spaced out round the inner bed.
  for (let i = 0; i < 10; i++) {
    const theta = ((i + 0.5) / 10) * Math.PI * 2 + rand(-0.1, 0.1);
    const r = rand(innerMin + 0.3, innerMax - 0.3);
    if (nearBridge(theta, r) || at(theta, r).distanceTo(garden.pavilion.centre) < 3) continue;
    plumTree(at(theta, r));
  }
  // OUTER BED (by the wall): low planting, keeping clear of the art.
  for (let arc = 0.4; arc < Math.PI * 2 * R; arc += rand(0.6, 1.1)) {
    const theta = arc / R;
    if (nearArt(theta) || Math.abs(Math.sin(theta) * wallR) < 1.6) continue;
    const p = at(theta, rand(R + PATH_HALF + 0.3, wallR - 0.4));
    if (random() < 0.6) chrysanthemum(p); else bush(p, rand(0.2, 0.3));
  }

  for (const bucket of [shrubs, peonyBlooms, chrysanthemums, blossoms, branches, rocks]) bucket.build(scene);
  const codeBushes = bushes.build(scene);
  loadBushTrees(scene, codeBushes, bushSpots);
}

// ---------- MILLIE'S BUSH TREE ----------
// public/trees/simple_tree.glb is Millie's little tree model. It takes the
// place of EVERY free-standing bush in the garden: same spot, and as big as
// the bush it replaces (a bigger bush makes a bigger tree).
// It was shrunk from 2.1 MB to 285 KB: the trunk went from 29,000 triangles
// to 4,300 (you can hardly see it under the leaves), the leaves were kept
// as they were, and the file is squeezed with meshopt.
// Like the lily pads, the code bushes stay until the model has loaded, so
// if the file is missing you still get bushes rather than bare soil.
// All the trees share ONE InstancedMesh per part (trunk, leaves): about 60
// trees cost just 2 draw calls.
// meshopt stores positions as small whole numbers between -1 and 1 (that's
// part of how it squeezes the file). If we move or stretch those numbers
// they can't go past 1, so the tree gets squashed into a box! `unsqueeze`
// turns them back into ordinary decimal numbers first.
function unsqueeze(geometry) {
  for (const name of Object.keys(geometry.attributes)) {
    const old = geometry.getAttribute(name);
    if (old.array instanceof Float32Array && !old.normalized) continue;
    const numbers = new Float32Array(old.count * old.itemSize);
    for (let i = 0; i < old.count; i++) {
      for (let k = 0; k < old.itemSize; k++) numbers[i * old.itemSize + k] = old.getComponent(i, k);
    }
    geometry.setAttribute(name, new THREE.BufferAttribute(numbers, old.itemSize));
  }
  return geometry;
}
const BUSH_TREE_FILE = '/trees/simple_tree.glb';
const BUSH_TREE_HEIGHT = 3; // tree height = 3 x the bush's size (about 0.6 to 1.35 m tall)
// Tints multiply the model's own colours, so each tree is a slightly different green.
const BUSH_TREE_TINTS = [0xffffff, 0xeef6e2, 0xf8ffea, 0xdfeccf, 0xfff8e8];
function loadBushTrees(scene, codeBushes, bushSpots) {
  loadModelLoader().loadAsync(BUSH_TREE_FILE).then((gltf) => {
    const random = seededRandom(31); // same turns every visit
    const trees = bushSpots.map(({ position, size }) => ({
      position,
      turn: random() * Math.PI * 2,
      height: size * BUSH_TREE_HEIGHT * (0.9 + random() * 0.2),
      tint: BUSH_TREE_TINTS[Math.floor(random() * BUSH_TREE_TINTS.length)],
    }));
    plantCopies(scene, bakeOneUnitTall(gltf), trees);
    scene.remove(codeBushes); // out with the blob bushes
  }).catch((error) => console.warn('Bush tree model failed, keeping the code bushes:', error));
}

// ---------- MILLIE'S BAMBOO ----------
// public/trees/bamboo.glb is Millie's bamboo: a clump of three stalks. Her
// OBJ (63 MB, 425,000 triangles, plus 6 PNG textures) was turned into one
// glb, then shrunk to about 5 MB: 132,000 triangles, WebP textures, meshopt.
// Bamboo against a white wall is a classic Chinese garden picture, so the
// clumps stand in the outer bed with their backs to the ring wall, poking
// up above it. They keep clear of the artworks, the leak windows and the
// two gates. One InstancedMesh per part again: all clumps = 2 draw calls.
const BAMBOO_FILE = '/trees/bamboo.glb';
const BAMBOO_HEIGHT = [3.4, 4.2];  // metres; the wall is 3.2, so the tops show over it
const BAMBOO_FROM_WALL = 0.65;     // the clump's middle, this far in from the wall
const BAMBOO_SPACING = 3.5;        // at least this far apart, measured along the wall
function plantBamboo(scene, garden, slotAngles) {
  const { centre, wallR } = garden;
  const random = seededRandom(88);
  // How far apart two angles are, as a distance along the wall.
  const apart = (a, b) => Math.abs(((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * wallR;
  const clumps = [];
  let last = -Infinity;
  for (let arc = 0; arc < Math.PI * 2 * wallR; arc += 0.25) {
    const theta = arc / wallR;
    const clear = slotAngles.every((a) => apart(theta, a) > 2.2)            // not in front of art
      && (garden.windowAngles || []).every((a) => apart(theta, a) > 1.8)   // not hiding a leak window
      && apart(theta, 0) > 4.5 && apart(theta, Math.PI) > 4.5;             // not in a gateway
    if (!clear || arc - last < BAMBOO_SPACING) continue;
    last = arc;
    const r = wallR - BAMBOO_FROM_WALL;
    clumps.push({
      position: V(centre.x + Math.sin(theta) * r, 0, centre.z + Math.cos(theta) * r),
      // Turn the clump so its wide side runs along the wall (sometimes flipped round).
      turn: theta + (random() < 0.5 ? 0 : Math.PI),
      height: BAMBOO_HEIGHT[0] + random() * (BAMBOO_HEIGHT[1] - BAMBOO_HEIGHT[0]),
      tint: 0xffffff,
    });
  }
  loadModelLoader().loadAsync(BAMBOO_FILE)
    .then((gltf) => plantCopies(scene, bakeOneUnitTall(gltf), clumps))
    .catch((error) => console.warn('Bamboo model failed, so no bamboo:', error));
}

// ---------- HELPERS FOR MODEL PLANTS ----------
// A GLTFLoader that can open meshopt-squeezed files.
function loadModelLoader() {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}
// Bake each part of a model (e.g. trunk, leaves) into one geometry: base at
// y = 0, middle over (0, 0), exactly 1 unit tall. Then a copy's scale IS its
// height in metres.
function bakeOneUnitTall(gltf) {
  gltf.scene.updateMatrixWorld(true);
  const parts = [];
  gltf.scene.traverse((child) => {
    if (child.isMesh) parts.push({ geometry: unsqueeze(child.geometry.clone()).applyMatrix4(child.matrixWorld), material: child.material });
  });
  const box = new THREE.Box3();
  for (const part of parts) { part.geometry.computeBoundingBox(); box.union(part.geometry.boundingBox); }
  const scale = 1 / (box.max.y - box.min.y);
  for (const part of parts) {
    part.geometry.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    part.geometry.scale(scale, scale, scale);
  }
  return parts;
}
// One InstancedMesh per part, with a copy at each { position, turn, height, tint }.
// Every part gets the same list, so trunk and leaves line up.
function plantCopies(scene, parts, copies) {
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  for (const part of parts) {
    const mesh = new THREE.InstancedMesh(part.geometry, part.material, copies.length);
    copies.forEach((copy, i) => {
      dummy.position.set(copy.position.x, 0, copy.position.z);
      dummy.rotation.set(0, copy.turn, 0);
      dummy.scale.setScalar(copy.height);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, tint.set(copy.tint)); // tints multiply the model's own colours
    });
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

// ---------- STONE LANTERNS ----------
// A stone garden lantern (石灯笼): a base, a post, a little house with a
// glowing window, and a pointed roof. They glow brighter at dusk.
function buildStoneLanterns(scene, garden) {
  const { R } = garden;
  const stone = new THREE.MeshStandardMaterial({ color: 0x9e998f, roughness: 0.95, flatShading: true });
  const glow = new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffa040, emissiveIntensity: 0.3 });
  registerGlowMaterial(glow); // so siheyuan.js turns it up at dusk with the red lanterns
  const parts = [
    [new THREE.CylinderGeometry(0.22, 0.26, 0.12, 6), stone, 0.06],  // base
    [new THREE.CylinderGeometry(0.07, 0.09, 0.55, 6), stone, 0.4],   // post
    [new THREE.CylinderGeometry(0.2, 0.16, 0.08, 6), stone, 0.71],   // platform
    [new THREE.BoxGeometry(0.2, 0.2, 0.2), glow, 0.85],              // glowing light box
    [new THREE.ConeGeometry(0.3, 0.2, 6), stone, 1.05],              // roof
    [new THREE.SphereGeometry(0.05, 8, 6), stone, 1.18],             // finial on top
  ];
  const count = 10;
  for (let i = 0; i < count; i++) {
    const theta = ((i + 0.25) / count) * Math.PI * 2;
    const p = garden.pointAt(theta, R - PATH_HALF - 0.3);
    if (Math.abs(p.x) < 1.4 || p.distanceTo(garden.pavilion.centre) < 2.8) continue; // not on the bridge or by the pavilion
    const lantern = new THREE.Group();
    for (const [geometry, material, y] of parts) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.y = y;
      lantern.add(mesh);
    }
    // Four little stone corner posts around the light box, so it looks like a window.
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const corner = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.04), stone);
      corner.position.set(x * 0.11, 0.85, z * 0.11);
      lantern.add(corner);
    }
    lantern.position.copy(p);
    lantern.rotation.y = theta;
    scene.add(lantern);
    lanternPositions.push(p.clone().setY(0.9)); // environment.js puts real lights at the nearest ones
  }
}

// ---------- TREES outside the wall ----------
function buildOutsideTrees(scene, garden) {
  const { centre, wallR } = garden;
  const types = ['ginkgo', 'cathaya', 'parashorea'];
  for (let arc = 0; arc < Math.PI * 2 * wallR; arc += rand(4.5, 6)) {
    const theta = arc / wallR;
    // Leave the hallways to the south and north clear.
    if (Math.min(theta, Math.PI * 2 - theta) < 0.4 || Math.abs(theta - Math.PI) < 0.4) continue;
    const r = wallR + rand(5, 10); // far enough back for the wide tree models
    plantTreeAt(scene, pick(types), centre.x + Math.sin(theta) * r, centre.z + Math.cos(theta) * r, random);
  }
}

// ---------- MILLIE'S WATER MODEL ----------
// public/water/pond-water.glb is an animated ocean: a big square sheet whose
// waves are 50 stored shapes ("morph targets") that the animation blends
// between, round and round in a perfect loop. We:
//   1. shrink it so the square just covers the pond,
//   2. squash it flat (WAVE_HEIGHT) so it ripples like a calm pond,
//   3. make it a little see-through so the koi show underneath,
//   4. cut away the corners outside the round pond (in the shader),
//   5. play its animation with an AnimationMixer.
// Until it has loaded (or if it fails), the plain code-built water stays.
const WATER_FILE = '/water/pond-water.glb';
const WAVE_HEIGHT = 0.3; // 1 = the model's own wave height (stormy), 0.3 = gentle ripples

// A pretend sky for the water to REFLECT. Ripples only show up when they
// tilt reflections around: with nothing to reflect, moving water looks flat.
// We paint a tall gradient (deep blue at the top, pale at the horizon) and
// turn it into an "environment map" that the shiny water mirrors.
function makeSkyReflection() {
  const canvas = document.createElement('canvas');
  canvas.width = 64; canvas.height = 256;
  const g = canvas.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#5f8fc9');    // straight up: blue sky
  grad.addColorStop(0.45, '#cfe0ee'); // near the horizon: pale and bright
  grad.addColorStop(0.5, '#e8eef0');
  grad.addColorStop(0.55, '#4a5a48'); // below the horizon: dark garden
  grad.addColorStop(1, '#2a3328');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
let waterMixer = null;
let lastWaterTime = null;

function loadWaterModel(scene, garden, plainWater) {
  const { centre, pondR } = garden;
  const loader = new GLTFLoader();
  // The file is compressed with "meshopt" (95 MB down to 25 MB).
  // The MeshoptDecoder un-squeezes it as it loads.
  loader.setMeshoptDecoder(MeshoptDecoder);
  loader.loadAsync(WATER_FILE).then((gltf) => {
    const sea = gltf.scene;
    const skyReflection = makeSkyReflection();
    const box = new THREE.Box3().setFromObject(sea);
    const size = box.getSize(new THREE.Vector3());
    const middle = box.getCenter(new THREE.Vector3());
    const s = (pondR * 2.1) / Math.min(size.x, size.z); // a bit bigger than the pond
    const holder = new THREE.Group();
    sea.position.set(-middle.x, -middle.y, -middle.z);
    holder.add(sea);
    holder.scale.set(s, s * WAVE_HEIGHT, s);
    holder.position.set(centre.x, WATER_Y, centre.z);

    sea.traverse((child) => {
      if (!child.isMesh) return;
      child.userData.noCastShadow = true;
      child.frustumCulled = false; // the waves move outside its stored box
      const m = child.material;
      m.color.set(0x2f6f6a); // pond green-teal instead of deep-ocean blue
      m.roughness = 0.05;
      m.envMap = skyReflection;   // shiny: mirrors the pretend sky, so ripples glint
      m.envMapIntensity = 1.2;
      m.transparent = true;
      m.opacity = 0.6;
      m.depthWrite = false;
      // Cut a circle: any pixel further than pondR from the pond centre is
      // thrown away ("discard"). vPondPos is the pixel's world position,
      // passed from the vertex shader (after the waves have moved it).
      m.onBeforeCompile = (shader) => {
        shader.uniforms.pondCentre = { value: new THREE.Vector2(centre.x, centre.z) };
        shader.uniforms.pondRadius = { value: pondR };
        shader.vertexShader = 'varying vec3 vPondPos;\n' + shader.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\n vPondPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        shader.fragmentShader = 'varying vec3 vPondPos;\nuniform vec2 pondCentre;\nuniform float pondRadius;\n' +
          shader.fragmentShader.replace('void main() {',
            'void main() {\n if (distance(vPondPos.xz, pondCentre) > pondRadius) discard;');
      };
      m.needsUpdate = true;
    });
    scene.add(holder);
    plainWater.visible = false;

    if (gltf.animations.length) {
      waterMixer = new THREE.AnimationMixer(sea);
      for (const clip of gltf.animations) waterMixer.clipAction(clip).play();
    }
  }).catch((error) => console.warn('Pond water model failed, keeping the plain water:', error));
}

// ---------- EVERY FRAME ----------
// Koi swim round their ovals. The direction a fish faces comes from where
// it's going next: (next position - this position).
export function updateGarden(time) {
  // The mixer needs the time since last frame (in seconds).
  if (waterMixer && lastWaterTime !== null) waterMixer.update(time - lastWaterTime);
  lastWaterTime = time;
  for (const k of koi) {
    const angle = time * k.speed + k.phase;
    const x = k.cx + Math.cos(angle) * k.a;
    const z = k.cz + Math.sin(angle) * k.b;
    // Velocity = how x and z change with the angle (their derivatives).
    const vx = -Math.sin(angle) * k.a * k.speed;
    const vz = Math.cos(angle) * k.b * k.speed;
    k.fish.position.set(x, k.depth + Math.sin(time * 0.7 + k.phase) * 0.03, z);
    k.fish.rotation.y = Math.atan2(vx, vz);                         // head (local +z) points where it's going
    k.tailPivot.rotation.y = Math.sin(time * 6 * KOI_SPEED + k.phase) * 0.45; // swish swish
    // The model fish: bend the two tail bones. The tip lags a little behind
    // the middle (- 0.8), which makes an S-shaped wave run down the body.
    if (k.tailBone1) {
      k.tailBone1.rotation.y = Math.sin(time * 5 * KOI_SPEED + k.phase) * 0.3;
      k.tailBone2.rotation.y = Math.sin(time * 5 * KOI_SPEED + k.phase - 0.8) * 0.45;
    }
  }
}
