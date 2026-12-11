// doors.js: closes off the two ends of the whole hallway (Millie's request).
//   buildStartDoor: an old wooden courtyard gate behind you at the very start,
//                   in the style of the earliest eras (planks, bronze rings, a small roof).
//   buildEndDoor:   a modern gallery door at the far end of the last room,
//                   with a green EXIT sign, like a museum today.
// Both are only shapes: you can't walk through them (hallway.js stops you before them).
import * as THREE from 'three';

const darkWood = new THREE.MeshStandardMaterial({ color: 0x2a1c12, roughness: 0.8 });
const doorWood = new THREE.MeshStandardMaterial({ color: 0x7a4a2a, roughness: 0.75 });
// The sun shines from behind the start gate, so its front would be in deep shadow.
// A little EMISSIVE light (the material glowing faintly by itself) keeps it readable.
doorWood.emissive = new THREE.Color(0x7a4a2a); doorWood.emissiveIntensity = 0.25;
darkWood.emissive = new THREE.Color(0x2a1c12); darkWood.emissiveIntensity = 0.3;
const bronze = new THREE.MeshStandardMaterial({ color: 0x8a6a2a, roughness: 0.35, metalness: 0.8 });
const roofTile = new THREE.MeshStandardMaterial({ color: 0x3b3a38, roughness: 0.9 });
const stone = new THREE.MeshStandardMaterial({ color: 0x8a847a, roughness: 0.95 });

// A canvas texture of vertical planks, so the gate wall matches the plank walls.
function plankTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#3a2a1c';
  g.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 32) {
    g.fillStyle = `rgba(0,0,0,${0.15 + ((x * 7) % 5) / 30})`; // each plank a slightly different shade
    g.fillRect(x, 0, 32, 256);
    g.fillStyle = '#1a120b';
    g.fillRect(x, 0, 2, 256); // the gap between planks
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// A little helper: make a box, put it somewhere, add it to a group.
function box(group, w, h, d, material, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

// z: where the gate stands. halfWidth: half the hallway's width.
// Its front is on the -z side: the side facing the visitor, who stands at smaller z.
export function buildStartDoor(scene, z, halfWidth, wallHeight = 3.2) {
  const gate = new THREE.Group();
  gate.position.set(0, 0, z);
  scene.add(gate);

  // 1. The wall across the hallway (a bit wider, to tuck behind the side walls).
  const map = plankTexture();
  const wallWidth = halfWidth * 2 + 0.6;
  map.repeat.set(wallWidth / 1.5, wallHeight / 1.5);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(wallWidth, wallHeight),
    new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.25, roughness: 0.9, side: THREE.DoubleSide }));
  wall.position.set(0, wallHeight / 2, -0.02); // just inside the floor's edge, so no gap shows
  gate.add(wall);

  // 2. Two posts and a heavy beam on top (the lintel), framing the doorway.
  const doorW = 2.0, doorH = 2.5;
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, doorH + 0.5, 10), darkWood);
    post.position.set(s * (doorW / 2 + 0.15), (doorH + 0.5) / 2, -0.05);
    gate.add(post);
  }
  box(gate, doorW + 0.8, 0.25, 0.3, darkWood, 0, doorH + 0.2, -0.05);
  box(gate, doorW + 0.6, 0.12, 0.5, stone, 0, 0.06, -0.15); // a stone step

  // 3. The two door leaves, with flat bars (battens) across, and nail heads.
  for (const s of [-1, 1]) {
    const leafX = s * doorW / 4;
    box(gate, doorW / 2 - 0.02, doorH, 0.08, doorWood, leafX, doorH / 2 + 0.12, -0.04);
    for (const y of [0.55, 1.35, 2.15]) {
      box(gate, doorW / 2 - 0.1, 0.1, 0.03, darkWood, leafX, y + 0.12, -0.095);
      for (let k = -2; k <= 2; k++) { // a row of round bronze nail heads on each bar
        const nail = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), bronze);
        nail.position.set(leafX + k * 0.17, y + 0.12, -0.11);
        gate.add(nail);
      }
    }
    // A bronze ring knocker near the middle of each leaf.
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.015, 8, 20), bronze);
    ring.position.set(s * 0.18, 1.25, -0.13);
    gate.add(ring);
    const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 12), bronze);
    boss.rotation.x = Math.PI / 2;
    boss.position.set(s * 0.18, 1.36, -0.1);
    gate.add(boss);
  }

  // 4. A small tiled roof over the gate: two sloping slabs meeting at a ridge.
  const roofY = doorH + 0.55;
  for (const s of [-1, 1]) {
    const slab = box(gate, doorW + 1.4, 0.08, 0.7, roofTile, 0, roofY, s * 0.3 - 0.05);
    slab.rotation.x = s * 0.45; // tip each slab down, away from the ridge
  }
  box(gate, doorW + 1.5, 0.1, 0.12, roofTile, 0, roofY + 0.16, -0.05); // the ridge
  return gate;
}

// The EXIT sign: green, like real emergency exit signs in China (出口 = "exit").
function exitSignTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = '#1f8a4c';
  g.fillRect(0, 0, 256, 96);
  g.fillStyle = '#ffffff';
  g.font = 'bold 44px Inter, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('出口 EXIT', 128, 50);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// z: where the last room ends. The door faces back up the hall (+z).
export function buildEndDoor(scene, z, halfWidth, wallColor = 0xffffff, wallHeight = 4) {
  const end = new THREE.Group();
  end.position.set(0, 0, z);
  scene.add(end);

  // 1. The end wall, the same colour as the room's walls.
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(halfWidth * 2, wallHeight),
    new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.9 }));
  wall.position.set(0, wallHeight / 2, 0);
  end.add(wall);
  box(end, halfWidth * 2, 0.12, 0.03, new THREE.MeshStandardMaterial({ color: 0x9a9a96 }), 0, 0.06, 0.015); // skirting

  // 2. A plain modern door: light oak, a thin grey frame, a long steel handle.
  const doorW = 1.1, doorH = 2.3;
  const frame = new THREE.MeshStandardMaterial({ color: 0x8c8c88, roughness: 0.4, metalness: 0.5 });
  box(end, doorW + 0.12, 0.06, 0.06, frame, 0, doorH + 0.03, 0.03);
  for (const s of [-1, 1]) box(end, 0.06, doorH, 0.06, frame, s * (doorW / 2 + 0.03), doorH / 2, 0.03);
  box(end, doorW, doorH, 0.04, new THREE.MeshStandardMaterial({ color: 0xc8a676, roughness: 0.6 }), 0, doorH / 2, 0.02);
  // A narrow window in the door, frosted.
  box(end, 0.18, 0.9, 0.045, new THREE.MeshStandardMaterial({ color: 0xdfe8ea, roughness: 0.15, metalness: 0.1 }), 0.3, 1.55, 0.022);
  const steel = new THREE.MeshStandardMaterial({ color: 0xcfd2d4, roughness: 0.25, metalness: 0.9 });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 10), steel);
  handle.position.set(-doorW / 2 + 0.15, 1.05, 0.09);
  end.add(handle);
  for (const y of [0.85, 1.25]) box(end, 0.02, 0.02, 0.06, steel, -doorW / 2 + 0.15, y, 0.06);

  // 3. The glowing EXIT sign above the door.
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.225),
    new THREE.MeshBasicMaterial({ map: exitSignTexture() })); // Basic = not affected by light, so it "glows"
  sign.position.set(0, doorH + 0.35, 0.05);
  end.add(sign);
  return end;
}
