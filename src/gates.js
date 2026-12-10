// gates.js: moon gates (月洞门 yuedongmen), the round doorways of Chinese
// gardens. A white plaster wall with a big circle cut out of it, a grey brick
// ring around the circle, grey roof tiles along the top, and a wooden name
// plaque above the opening.
//
// The wall is made with a SHAPE: we draw a flat 2D outline (a rectangle),
// cut a HOLE in it (a circle), and then EXTRUDE it: push it out into 3D,
// like squeezing clay through a mould, so it gets a thickness.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const GATE_WIDTH = 5.2;   // a little wider than the hallway, so no gaps at the sides
const GATE_HEIGHT = 3.6;
const OPENING_RADIUS = 1.3;
const OPENING_CENTRE_Y = 1.4; // so the bottom of the circle is just above the ground
const THICKNESS = 0.4;

// Chinese names for the plaques, by era id. (English comes from periods.js.)
const CHINESE_NAMES = {
  xia: '夏', shang: '商', zhou: '周', qin: '秦', han: '汉',
  'six-dynasties': '六朝', sui: '隋', tang: '唐', 'five-dynasties': '五代',
  song: '宋', jin: '金', yuan: '元', ming: '明', qing: '清',
  republic: '民国', prc: '当代',
};

// When you walk through a gate, you have to fit through the circle: within
// this distance of the gate, you can't be further than this from its middle.
export const GATE_PASS_HALF_WIDTH = 0.95;
export const GATE_PASS_DEPTH = 0.4;

// ---------- Materials (made once, shared by every gate) ----------
let plasterMaterial = null;
function getPlasterMaterial() {
  if (plasterMaterial) return plasterMaterial;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ece8df'; // warm off-white lime plaster
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 300; i++) { // soft blotches: plaster is never perfectly even
    ctx.fillStyle = `rgba(${Math.random() < 0.5 ? '120,110,95' : '255,255,250'},${Math.random() * 0.05})`;
    ctx.beginPath();
    ctx.arc(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 20, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  // Extruded shapes measure their texture in world units, so 1 drawing = 1 unit.
  plasterMaterial = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.95 });
  return plasterMaterial;
}
const brickRingMaterial = new THREE.MeshStandardMaterial({ color: 0x7c8086, roughness: 0.9 });
const roofMaterial = new THREE.MeshStandardMaterial({ color: 0x484e54, roughness: 0.8, flatShading: true });
const plaqueFrameMaterial = new THREE.MeshStandardMaterial({ color: 0x3a2418 });

// A plaque: black lacquer board with gold writing, drawn on a canvas.
function plaqueMaterial(chinese, english) {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1c1512';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#b8892e'; ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 140);
  ctx.fillStyle = '#e2b65a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // A list of fonts: the browser uses the first one the computer has.
  ctx.font = "bold 76px 'Songti SC', 'STSong', 'Noto Serif CJK SC', 'WenQuanYi Zen Hei', serif";
  ctx.fillText(chinese, 256, 66);
  // Shrink the English name until it fits (some names are long).
  let size = 30;
  do { ctx.font = `${size}px Georgia, serif`; size -= 2; } while (ctx.measureText(english).width > 470 && size > 12);
  ctx.fillText(english, 256, 126);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, roughness: 0.5 });
}

// A circle outline, for shapes and holes. absarc = "an arc around a centre point".
function circlePath(PathType, radius, clockwise = false) {
  const path = new PathType();
  path.absarc(0, OPENING_CENTRE_Y, radius, 0, Math.PI * 2, clockwise);
  return path;
}

// Shared geometries
let wallGeometry = null, ringGeometry = null;
function getGeometries() {
  if (wallGeometry) return;
  // The wall: a rectangle with a round hole.
  const wall = new THREE.Shape();
  wall.moveTo(-GATE_WIDTH / 2, 0);
  wall.lineTo(GATE_WIDTH / 2, 0);
  wall.lineTo(GATE_WIDTH / 2, GATE_HEIGHT);
  wall.lineTo(-GATE_WIDTH / 2, GATE_HEIGHT);
  wall.lineTo(-GATE_WIDTH / 2, 0);
  wall.holes.push(circlePath(THREE.Path, OPENING_RADIUS, true));
  wallGeometry = new THREE.ExtrudeGeometry(wall, { depth: THICKNESS, bevelEnabled: false, curveSegments: 48 });
  wallGeometry.translate(0, 0, -THICKNESS / 2); // centre it on its thickness

  // The brick ring: a circle with a slightly smaller circle cut out, a bit
  // thicker than the wall so it stands out on both faces.
  const ring = circlePath(THREE.Shape, OPENING_RADIUS + 0.2);
  ring.holes.push(circlePath(THREE.Path, OPENING_RADIUS, true));
  ringGeometry = new THREE.ExtrudeGeometry(ring, { depth: THICKNESS + 0.08, bevelEnabled: false, curveSegments: 48 });
  ringGeometry.translate(0, 0, -(THICKNESS + 0.08) / 2);
}

// Build one gate centred at (x, z), facing along the hallway.
//   ahead:  the era you walk INTO when going forward (its name faces you)
//   behind: the era you came from (its name is on the back, for the walk back)
export function buildMoonGate(scene, x, z, ahead, behind) {
  getGeometries();
  const gate = new THREE.Group();

  const wall = new THREE.Mesh(wallGeometry, getPlasterMaterial());
  const ring = new THREE.Mesh(ringGeometry, brickRingMaterial);
  gate.add(wall, ring);

  // Roof: a flat cap, two sloping tile slabs and a ridge on top.
  const cap = new THREE.Mesh(new THREE.BoxGeometry(GATE_WIDTH + 0.3, 0.1, 0.55), roofMaterial);
  cap.position.y = GATE_HEIGHT + 0.05;
  gate.add(cap);
  for (const s of [-1, 1]) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(GATE_WIDTH + 0.4, 0.06, 0.5), roofMaterial);
    slab.position.set(0, GATE_HEIGHT + 0.2, s * 0.2);
    slab.rotation.x = s * 0.5; // tilt down toward each side
    gate.add(slab);
  }
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(GATE_WIDTH + 0.5, 0.14, 0.14), roofMaterial);
  ridge.position.y = GATE_HEIGHT + 0.33;
  gate.add(ridge);

  // Plaques: one on each face, between the top of the circle and the roof.
  const plaqueY = OPENING_CENTRE_Y + OPENING_RADIUS + 0.45;
  for (const [period, face] of [[ahead, 1], [behind, -1]]) {
    if (!period) continue;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 0.06), plaqueFrameMaterial);
    frame.position.set(0, plaqueY, face * (THICKNESS / 2 + 0.03));
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.44),
      plaqueMaterial(CHINESE_NAMES[period.id] ?? '', period.name));
    board.position.set(0, plaqueY, face * (THICKNESS / 2 + 0.065));
    if (face === -1) board.rotation.y = Math.PI; // turn it to face backward
    gate.add(frame, board);
  }

  gate.position.set(x, 0, z);
  scene.add(gate);
  return gate;
}

// ---------- 7. Stone guardian lions (石狮 shishi) ----------
// Pairs of stone lions guarded the gates of palaces and grand houses. The male
// rests a paw on an embroidered ball (the world); the female rests hers on a cub.
// Built from simple shapes: spheres, boxes and cylinders, with flatShading for a
// carved-stone look. They face +z, toward a visitor walking down the hallway.
const lionStone = new THREE.MeshStandardMaterial({ color: 0xa9a59c, roughness: 0.95, flatShading: true });
const curl = new THREE.IcosahedronGeometry(1, 0);  // one curl of the mane
const round = new THREE.SphereGeometry(1, 10, 8);

function part(group, geometry, x, y, z, sx, sy, sz, rx = 0) {
  const mesh = new THREE.Mesh(geometry, lionStone);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.rotation.x = rx;
  group.add(mesh);
  return mesh;
}

function makeLion(male) {
  const lion = new THREE.Group();
  // Pedestal: a carved stone block with a thinner slab on top.
  part(lion, new THREE.BoxGeometry(1, 1, 1), 0, 0.25, 0, 0.62, 0.5, 0.85);
  part(lion, new THREE.BoxGeometry(1, 1, 1), 0, 0.53, 0, 0.68, 0.06, 0.92);
  const y0 = 0.56; // top of the pedestal
  // Body: sitting up, chest forward, haunches at the back.
  part(lion, round, 0, y0 + 0.38, 0.02, 0.2, 0.32, 0.22, -0.25);
  for (const s of [-1, 1]) {
    part(lion, round, s * 0.14, y0 + 0.16, -0.18, 0.12, 0.16, 0.2);     // haunch
    part(lion, round, s * 0.15, y0 + 0.04, 0.0, 0.07, 0.05, 0.12);      // back paw
    part(lion, new THREE.CylinderGeometry(1, 1, 1, 6), s * 0.11, y0 + 0.2, 0.17, 0.05, 0.4, 0.05); // front leg
  }
  // The front paw on the right rests on a ball or a cub, so it's raised.
  part(lion, round, -0.11, y0 + 0.03, 0.22, 0.06, 0.04, 0.08);           // left front paw, on the pedestal
  if (male) {
    part(lion, round, 0.12, y0 + 0.09, 0.26, 0.09, 0.09, 0.09);          // the embroidered ball
    part(lion, round, 0.12, y0 + 0.19, 0.25, 0.06, 0.04, 0.08);          // paw on top of it
  } else {
    part(lion, round, 0.13, y0 + 0.06, 0.24, 0.07, 0.06, 0.09);          // the cub's body
    part(lion, round, 0.13, y0 + 0.12, 0.3, 0.045, 0.045, 0.045);        // the cub's head, looking up
    part(lion, round, 0.12, y0 + 0.16, 0.22, 0.06, 0.04, 0.08);          // mother's paw on the cub
  }
  // Head: big and round, with a square snout, bulging eyes and an open mouth.
  const headY = y0 + 0.8;
  part(lion, round, 0, headY, 0.12, 0.17, 0.16, 0.15);
  part(lion, new THREE.BoxGeometry(1, 1, 1), 0, headY - 0.05, 0.25, 0.14, 0.08, 0.1); // snout
  part(lion, new THREE.BoxGeometry(1, 1, 1), 0, headY - 0.11, 0.23, 0.12, 0.03, 0.08); // lower jaw (mouth open between)
  for (const s of [-1, 1]) {
    part(lion, round, s * 0.07, headY + 0.05, 0.24, 0.035, 0.035, 0.03); // eye
    part(lion, round, s * 0.14, headY + 0.1, 0.1, 0.05, 0.04, 0.03);     // ear
  }
  // Mane: rows of little curls around the back and sides of the head, and down the neck.
  for (let row = 0; row < 3; row++) {
    const r = 0.17 + row * 0.03;
    const count = 9 + row * 3;
    for (let i = 0; i < count; i++) {
      const a = (i / (count - 1)) * Math.PI * 1.3 - Math.PI * 0.65; // a fan from one side round the back to the other
      part(lion, curl, Math.sin(a) * r, headY - 0.05 - row * 0.07 + Math.cos(a) * 0.04, 0.1 - Math.cos(a) * r * 0.8,
        0.045, 0.045, 0.045);
    }
  }
  return lion;
}

// ---------- MILLIE'S LION MODEL ----------
// public/models/chinese-lion.glb is a 3D scan of a real stone lion (by
// fosafosa on Sketchfab). The scan was 920,000 triangles and 35 MB; it was
// simplified to 64,000 triangles and a 2048 texture (1.7 MB), which looks
// the same at this distance. The code-built lions above stay as the back-up.
const LION_FILE = '/models/chinese-lion.glb';
const LION_HEIGHT = 1.7;    // how tall the lion stands, in units (a person's eyes are at 1.6)
const LION_TURN = Math.PI / 2; // turns the scan so it faces down the path toward you
let lionModel = null;       // the loaded scan, shared by every pair (a Promise)

function loadLion() {
  if (!lionModel) {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder); // the file is compressed with meshopt
    lionModel = loader.loadAsync(LION_FILE).then((gltf) => {
      const model = gltf.scene;
      model.traverse((child) => {
        if (!child.isMesh) return;
        // The scan comes "unlit" (it always looks the same, whatever the
        // light). Swap to a normal material so the sun, the shadows and
        // dusk light it like the stone around it.
        const old = child.material;
        child.material = new THREE.MeshStandardMaterial({ map: old.map, roughness: 0.9 });
        old.dispose();
      });
      // Stand it on the ground, centred, LION_HEIGHT tall.
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const centre = box.getCenter(new THREE.Vector3());
      model.position.set(-centre.x, -box.min.y, -centre.z);
      const unit = new THREE.Group();
      unit.add(model);
      unit.scale.setScalar(LION_HEIGHT / size.y);
      return unit;
    });
  }
  return lionModel;
}

// A pair, standing in front of a gate at gateZ (on the side you walk in from).
export function buildGuardianLions(scene, gateZ) {
  for (const s of [-1, 1]) {
    const lion = makeLion(s === -1); // the male stands on the left as you face the gate
    lion.position.set(s * 1.65, 0, gateZ + 1.1);
    lion.scale.x = -s; // mirror the right-hand lion, so both raised paws are on the inner side
    scene.add(lion);
    // When the scan has loaded, put it in the same spot and remove the
    // code-built lion. The right-hand one is a mirror image, as real
    // pairs are.
    loadLion().then((unit) => {
      const scan = unit.clone(); // clones share the triangles and texture
      const holder = new THREE.Group();
      holder.add(scan);
      scan.rotation.y = LION_TURN;
      holder.position.copy(lion.position);
      holder.scale.x = -s;
      scene.add(holder);
      scene.remove(lion);
    }).catch((error) => console.warn('Lion model failed, keeping the simple lions:', error));
  }
}
