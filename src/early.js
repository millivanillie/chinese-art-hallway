// early.js: extra detail for the five early eras (Xia, Shang, Zhou, Qin, Han),
// which use the plain 'siheyuan-simple' style: plank walls and a dirt road.
//   11. a straw THATCH roof edge, and rope lashings on the posts
//   12. a lived-in dirt road: cart ruts, pebbles, puddles and weeds
//   13. flickering TORCHES on some posts
//   14. clay storage jars, woven baskets and stacked firewood
import * as THREE from 'three';
import { SIHEYUAN_WALL_HEIGHT } from './siheyuan.js';
import { seededRandom } from './trees.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const BAY = 2.4;
const POST_SPACING = BAY * 2; // matches the posts in siheyuan.js

// Torches: where they are, and their flames (for flickering). environment.js
// puts real lights at the nearest ones, like the lanterns.
export const torchPositions = [];
// Millie took the torches out (Dec 10). Change to true to bring them back.
const SHOW_TORCHES = false;
// Millie also took out the pebbles and puddles (Dec 10). true brings them back.
const SHOW_PEBBLES = false;
const SHOW_PUDDLES = false;
// Ivy taken out too (Dec 10, Millie: "not working well here"). true brings it back.
const SHOW_IVY = false;
const flames = [];

// ---------- Canvas textures ----------
function canvasTexture(w, h, draw, repeat = true) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(canvas);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Thatch: thousands of thin straw strokes, all running down the slope.
let thatchTexture = null;
function getThatchTexture() {
  if (!thatchTexture) {
    thatchTexture = canvasTexture(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#8a7444'; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1400; i++) {
        const x = Math.random() * w, y = Math.random() * h;
        const g = 100 + Math.floor(Math.random() * 90);
        ctx.strokeStyle = `rgba(${g + 40}, ${g + 15}, ${g - 40}, 0.8)`;
        ctx.lineWidth = 1 + Math.random();
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.random() * 4 - 2, y + 12 + Math.random() * 18); ctx.stroke();
      }
      // A ragged, darker lower edge where the straw ends.
      ctx.fillStyle = 'rgba(40, 30, 15, 0.35)';
      ctx.fillRect(0, h - 14, w, 14);
    });
  }
  return thatchTexture;
}

// Earthenware (unglazed fired clay): orange-brown with darker scorch marks.
function clayTexture() {
  return canvasTexture(128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#9a5a36'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 300; i++) {
      ctx.fillStyle = `rgba(${Math.random() < 0.5 ? '40,20,10' : '200,140,100'},${Math.random() * 0.2})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 6, 1 + Math.random() * 3);
    }
    ctx.strokeStyle = 'rgba(50,25,10,0.5)'; ctx.lineWidth = 2; // incised cord pattern, common on early pots
    for (let y = 18; y < h; y += 9) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y + 3); ctx.stroke(); }
  });
}

// Woven basket: criss-cross strips.
function basketTexture() {
  return canvasTexture(128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#6b5530'; ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8) {
      for (let x = (y / 8) % 2 ? 0 : 8; x < w; x += 16) {
        ctx.fillStyle = '#b39462'; ctx.fillRect(x, y + 1, 14, 6);
      }
    }
  });
}

// ---------- Shared materials ----------
const ropeMaterial = new THREE.MeshStandardMaterial({ color: 0xa08a5c, roughness: 1 });
const ironMaterial = new THREE.MeshStandardMaterial({ color: 0x2b2a28, roughness: 0.6, metalness: 0.5 });
const woodMaterial = new THREE.MeshStandardMaterial({ color: 0x5b3a26, roughness: 0.9 });
const logMaterial = new THREE.MeshStandardMaterial({ color: 0x6a4a30, roughness: 1, flatShading: true });
const flameMaterial = new THREE.MeshStandardMaterial({
  color: 0xffb040, emissive: 0xff7a10, emissiveIntensity: 2.5,
  transparent: true, opacity: 0.9, depthWrite: false,
});
const puddleMaterial = new THREE.MeshStandardMaterial({
  color: 0x7d8c94, roughness: 0.05, // very smooth = shiny: a muddy puddle catching the sky
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
});
const rutMaterial = new THREE.MeshStandardMaterial({
  color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false,
  polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
});
let clayMaterial = null, basketMaterial = null;

// Shared shapes
const lathe = (points, segments = 16) =>
  new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments);
const jarGeometry = lathe([[0.001, 0], [0.12, 0], [0.2, 0.12], [0.22, 0.25], [0.17, 0.42], [0.1, 0.5], [0.11, 0.55], [0.09, 0.55]]);
const basketGeometry = new THREE.CylinderGeometry(0.22, 0.17, 0.28, 16, 1, true);
const basketBottom = new THREE.CircleGeometry(0.17, 16);
const logGeometry = new THREE.CylinderGeometry(0.06, 0.06, 0.8, 7);
const pebbleGeometry = new THREE.IcosahedronGeometry(1, 0);
const tuftGeometry = new THREE.ConeGeometry(0.012, 0.25, 3);
const ropeGeometry = new THREE.TorusGeometry(0.115, 0.014, 4, 12); // just wider than a post

// ---------- BUILD ----------
// Called by hallway.js for each early-era section, after its art spots exist.
export function buildEarlyDetails(scene, zStart, zEnd, halfWidth, slots, seed) {
  const random = seededRandom(seed);
  const rand = (min, max) => min + random() * (max - min);
  const length = zStart - zEnd;
  const centerZ = (zStart + zEnd) / 2;
  if (!clayMaterial) {
    clayMaterial = new THREE.MeshStandardMaterial({ map: clayTexture(), roughness: 0.95, side: THREE.DoubleSide });
    basketMaterial = new THREE.MeshStandardMaterial({ map: basketTexture(), roughness: 1, side: THREE.DoubleSide });
  }
  // Is there an artwork near this spot on this side? (Keep objects clear of them.)
  const nearArt = (side, z) => slots.some((s) => s.side === side && Math.abs(s.z - z) < 0.9);

  // IVY: patches hanging down the walls from under the thatch, kept clear
  // of the artworks (a picture needs a gap of 1.4 either side).
  for (const side of [-1, 1]) {
    for (let z = zStart - rand(0.8, 2); z > zEnd + 0.8; z -= rand(1.5, 2.8)) {
      if (slots.some((s) => s.side === side && Math.abs(s.z - z) < 1.5)) continue;
      ivySpots.push({ x: side * (halfWidth - 0.02), z, side, size: rand(0.8, 1.1), flip: random() < 0.5 });
    }
  }
  if (SHOW_IVY) loadIvy(scene);

  // 11. THATCH: a thick, sloping straw roof edge along the top of each wall,
  //     hanging out over the road, with a rounded ridge on top.
  for (const side of [-1, 1]) {
    const map = getThatchTexture().clone();
    map.needsUpdate = true;
    map.repeat.set(length / 1.5, 1);
    const thatch = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, length),
      [ // a box has 6 faces; the straw texture goes on top and bottom, plain straw colour on the edges
        new THREE.MeshStandardMaterial({ color: 0x6f5c35 }), new THREE.MeshStandardMaterial({ color: 0x6f5c35 }),
        new THREE.MeshStandardMaterial({ map, roughness: 1 }), new THREE.MeshStandardMaterial({ map, roughness: 1 }),
        new THREE.MeshStandardMaterial({ color: 0x6f5c35 }), new THREE.MeshStandardMaterial({ color: 0x6f5c35 }),
      ]);
    thatch.position.set(side * (halfWidth - 0.3), SIHEYUAN_WALL_HEIGHT + 0.12, centerZ);
    thatch.rotation.z = side * 0.42; // slope down toward the road
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, length, 8), new THREE.MeshStandardMaterial({ map, roughness: 1 }));
    ridge.rotation.x = Math.PI / 2; // lie it along the wall
    ridge.position.set(side * (halfWidth + 0.15), SIHEYUAN_WALL_HEIGHT + 0.3, centerZ);
    scene.add(thatch, ridge);
  }

  // Rope lashings: two coils of rope around each post, near the top and lower down.
  // 13. TORCHES on every other post, alternating sides.
  let postIndex = 0;
  for (let z = zStart - 2; z >= zEnd; z -= POST_SPACING, postIndex++) {
    for (const side of [-1, 1]) {
      const x = side * (halfWidth - 0.11);
      for (const y of [SIHEYUAN_WALL_HEIGHT - 0.35, SIHEYUAN_WALL_HEIGHT - 0.5, 0.9]) {
        const rope = new THREE.Mesh(ropeGeometry, ropeMaterial);
        rope.rotation.x = Math.PI / 2; // a torus is made standing up; lay it flat round the post
        rope.position.set(x, y, z);
        scene.add(rope);
      }
      if (SHOW_TORCHES && (postIndex + (side === 1 ? 1 : 0)) % 2 === 0) addTorch(scene, side, x, z);
    }
  }

  // 12. THE ROAD: two cart-wheel ruts (dark strips), pebbles, puddles, weeds.
  for (const x of [-0.7, 0.7]) {
    const rut = new THREE.Mesh(new THREE.PlaneGeometry(0.22, length), rutMaterial);
    rut.rotation.x = -Math.PI / 2;
    rut.position.set(x, 0.002, centerZ);
    rut.userData.noCastShadow = true;
    scene.add(rut);
  }
  const dummy = new THREE.Object3D();
  const colour = new THREE.Color();
  const pebbles = new THREE.InstancedMesh(pebbleGeometry,
    new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.9 }), Math.floor(length * 12));
  for (let i = 0; i < pebbles.count; i++) {
    dummy.position.set(rand(-halfWidth + 0.1, halfWidth - 0.1), 0.005, zStart - random() * length);
    dummy.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
    const s = rand(0.015, 0.05);
    dummy.scale.set(s, s * 0.6, s * rand(0.8, 1.3));
    dummy.updateMatrix();
    pebbles.setMatrixAt(i, dummy.matrix);
    const g = rand(0.22, 0.38);
    pebbles.setColorAt(i, colour.setRGB(g * 1.1, g, g * 0.85)); // brownish-grey, like the earth around them
  }
  pebbles.userData.noCastShadow = true;
  if (SHOW_PEBBLES) scene.add(pebbles);
  for (let i = 0; i < 3; i++) { // puddles, mostly in the ruts where water collects
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(1, 20), puddleMaterial);
    puddle.rotation.x = -Math.PI / 2;
    puddle.scale.set(rand(0.25, 0.5), rand(0.4, 0.9), 1);
    puddle.position.set(random() < 0.7 ? (random() < 0.5 ? -0.7 : 0.7) : rand(-1, 1), 0.004, zStart - rand(1, length - 1));
    puddle.userData.noCastShadow = true;
    if (SHOW_PUDDLES) scene.add(puddle);
  }
  // Weeds: clumps of thin green blades along the bottom of each wall and in the middle of the road.
  const tufts = new THREE.InstancedMesh(tuftGeometry,
    new THREE.MeshStandardMaterial({ flatShading: true }), Math.floor(length * 30));
  let n = 0;
  for (let c = 0; c < length * 3 && n < tufts.count - 10; c++) {
    const side = random() < 0.5 ? -1 : 1;
    const middle = random() < 0.15; // a few weeds grow between the ruts
    const cx = middle ? rand(-0.3, 0.3) : side * (halfWidth - rand(0.05, 0.35));
    const cz = zStart - random() * length;
    const blades = 6 + Math.floor(random() * 5);
    for (let b = 0; b < blades; b++) {
      dummy.position.set(cx + rand(-0.06, 0.06), 0.1, cz + rand(-0.06, 0.06));
      dummy.rotation.set(rand(-0.4, 0.4), rand(0, 3), rand(-0.4, 0.4)); // blades lean every which way
      dummy.scale.set(1, rand(0.5, 1.4), 1);
      dummy.updateMatrix();
      tufts.setMatrixAt(n, dummy.matrix);
      tufts.setColorAt(n, colour.set([0x5d7a2e, 0x6e8a35, 0x7d8a3a, 0x8a8a45][Math.floor(random() * 4)]));
      n++;
    }
  }
  tufts.count = n;
  scene.add(tufts);

  // 14. EVERYDAY OBJECTS against the walls, beside some of the posts.
  for (let z = zStart - 2; z >= zEnd; z -= POST_SPACING) {
    for (const side of [-1, 1]) {
      if (random() < 0.35) continue; // not every post
      const oz = z + (random() < 0.5 ? -0.55 : 0.55);
      if (nearArt(side, oz)) continue;
      const ox = side * (halfWidth - 0.32);
      const roll = random();
      if (roll < 0.45) addJars(scene, ox, oz, random);
      else if (roll < 0.75) addBaskets(scene, ox, oz, random);
      else addFirewood(scene, side, ox, oz, random);
    }
  }
}

function addTorch(scene, side, x, z) {
  const torch = new THREE.Group();
  // An iron bracket sticking out from the post, holding a wooden torch.
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.03, 0.03), ironMaterial);
  arm.position.set(-side * 0.18, 0, 0);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.45, 6), woodMaterial);
  handle.position.set(-side * 0.3, 0.1, 0);
  handle.rotation.z = side * 0.25; // tilted away from the post
  const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.12, 8), new THREE.MeshStandardMaterial({ color: 0x2a1c10 }));
  wrap.position.set(-side * 0.36, 0.33, 0);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 8), flameMaterial);
  flame.position.set(-side * 0.37, 0.5, 0);
  flame.userData.noCastShadow = true;
  torch.add(arm, handle, wrap, flame);
  torch.position.set(x, 2.1, z);
  scene.add(torch);
  flames.push({ flame, phase: Math.random() * 100 });
  torchPositions.push(new THREE.Vector3(x - side * 0.37, 2.65, z));
}

function addJars(scene, x, z, random) {
  const count = 1 + Math.floor(random() * 3);
  for (let i = 0; i < count; i++) {
    const jar = new THREE.Mesh(jarGeometry, clayMaterial);
    const s = 0.7 + random() * 0.6;
    jar.scale.setScalar(s);
    jar.position.set(x + (random() - 0.5) * 0.2, 0, z + (i - (count - 1) / 2) * 0.38);
    jar.rotation.y = random() * 6;
    scene.add(jar);
  }
}

function addBaskets(scene, x, z, random) {
  const basket = new THREE.Group();
  const body = new THREE.Mesh(basketGeometry, basketMaterial);
  body.position.y = 0.14;
  const bottom = new THREE.Mesh(basketBottom, basketMaterial);
  bottom.rotation.x = -Math.PI / 2;
  bottom.position.y = 0.01;
  basket.add(body, bottom);
  // Some baskets hold something: a heap of millet (yellow grain, the main crop of early China).
  if (random() < 0.6) {
    const grain = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xd9b84a, roughness: 1 }));
    grain.scale.y = 0.35;
    grain.position.y = 0.24;
    basket.add(grain);
  }
  basket.position.set(x, 0, z);
  scene.add(basket);
}

function addFirewood(scene, side, x, z, random) {
  // A small stack: rows of logs lying along the wall, each row a little shorter.
  const rows = 3;
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < rows - r + 1; i++) {
      const log = new THREE.Mesh(logGeometry, logMaterial);
      log.rotation.x = Math.PI / 2; // lie along the wall (the z direction)
      log.rotation.z = (random() - 0.5) * 0.1;
      log.position.set(x - side * (i * 0.12 + r * 0.06) + side * 0.12, 0.06 + r * 0.105, z + (random() - 0.5) * 0.1);
      scene.add(log);
    }
  }
}

// ---------- IVY (Millie's model) ----------
// public/models/ivy.glb is ivy hanging over the top of a wall. The original
// was 616,000 triangles and came with its own wall block; the block was
// removed and the stems simplified, leaving 40,000 triangles. Every patch
// on every early wall is drawn with INSTANCING (one InstancedMesh for the
// stems and one for the leaves), so 30 patches cost 2 draw calls.
const IVY_FILE = '/models/ivy.glb';
// In the model, the wall it grew on had its top front edge here. We shift
// the ivy so that edge sits at (0, 0, 0), then place (0, 0, 0) at the top of
// our wall's inner face. +z in the model points away from the wall.
const IVY_ANCHOR = new THREE.Vector3(-0.42, 4.81, 2.0);
const ivySpots = [];
let ivyLoading = false;
function loadIvy(scene) {
  if (ivyLoading) return; // every era calls this; load once
  ivyLoading = true;
  new GLTFLoader().loadAsync(IVY_FILE).then((gltf) => {
    gltf.scene.updateMatrixWorld(true);
    const dummy = new THREE.Object3D();
    gltf.scene.traverse((child) => {
      if (!child.isMesh) return;
      const geometry = child.geometry.clone().applyMatrix4(child.matrixWorld);
      geometry.translate(-IVY_ANCHOR.x, -IVY_ANCHOR.y, -IVY_ANCHOR.z);
      const material = child.material;
      // Leaf pictures have see-through gaps: use alphaTest (cut-out), not
      // blending, so they sort correctly and cast leafy shadows.
      if (material.transparent) { material.transparent = false; material.alphaTest = 0.5; material.depthWrite = true; }
      // The walls are often in shade, where dark leaves vanish against dark
      // planks. A little self-glow from the leaf picture keeps them readable.
      if (material.alphaTest > 0 && material.map) {
        material.emissive = new THREE.Color(0xffffff);
        material.emissiveMap = material.map;
        material.emissiveIntensity = 0.3;
      }
      material.side = THREE.DoubleSide;
      const mesh = new THREE.InstancedMesh(geometry, material, ivySpots.length);
      ivySpots.forEach((spot, i) => {
        dummy.position.set(spot.x, SIHEYUAN_WALL_HEIGHT - 0.04, spot.z);
        // Turn it so the model's +z (away from its wall) points to the road.
        dummy.rotation.set(0, -spot.side * Math.PI / 2, 0);
        dummy.scale.set(spot.flip ? -spot.size : spot.size, spot.size, spot.size); // a mirror image for variety
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.frustumCulled = false; // the patches are spread along the whole hallway
      scene.add(mesh);
    });
  }).catch((error) => console.warn('Ivy model failed to load:', error));
}

// ---------- EVERY FRAME ----------
// Flames flicker: their size wobbles with a mix of fast sine waves (a cheap
// stand-in for real randomness that still changes smoothly).
export function updateEarly(time) {
  for (const { flame, phase } of flames) {
    const f = 1 + Math.sin(time * 13 + phase) * 0.12 + Math.sin(time * 23 + phase * 2) * 0.08;
    flame.scale.set(1 / Math.sqrt(f), f, 1 / Math.sqrt(f));
  }
}
// How bright torch light is right now (environment.js uses it for the real lights).
export function torchFlicker(time, i) {
  return 1 + Math.sin(time * 11 + i * 7) * 0.15 + Math.sin(time * 19 + i * 3) * 0.1;
}
