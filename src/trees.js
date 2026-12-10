// trees.js: low-poly trees built from basic shapes (no model files).
//   ginkgo      银杏  forked branches, clusters of fan-shaped yellow-green leaves
//   cathaya     银杉  a rare Chinese conifer: reddish bark, many layered tiers
//                     of drooping branches, a pointed top
//   parashorea  望天树 "the tree that looks at the sky": buttress roots, a very
//                      tall straight pale trunk, an umbrella-shaped crown up high
// Each tree is a THREE.Group: a container for many small meshes that move together.
//
// Dec 10: Millie's real tree MODELS now replace the shapes:
//   ginkgo              -> public/trees/ginkgo.glb
//   cathaya, parashorea -> public/trees/banyan.glb
// The shape-built trees below are kept only as a back-up, in case a model
// file is missing or fails to load.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// flatShading: true gives the faceted, low-poly look and is cheap to draw.
const mat = (color, side = THREE.FrontSide) =>
  new THREE.MeshStandardMaterial({ color, flatShading: true, side });

// A few shades of each colour. Mixing them makes a crown look natural instead
// of one flat colour. The materials are shared by every tree (saves memory).
const BARK = { grey: mat(0x6b625a), red: mat(0x7a4b3a), pale: mat(0xc4bcae) };
const LEAVES = {
  // DoubleSide: the flat fan-shaped leaves must be visible from both sides.
  ginkgo: [0xb8c13a, 0xa3b234, 0xd1c845, 0x93a62f].map((c) => mat(c, THREE.DoubleSide)),
  cathaya: [mat(0x2f5a3c), mat(0x27503a), mat(0x3a6a44)],
  parashorea: [mat(0x3f7a36), mat(0x356b30), mat(0x4c8a3d)],
};

// Unit-sized shapes we stretch with .scale for every part.
const cylinder = new THREE.CylinderGeometry(0.5, 0.5, 1, 7);
const taperedCylinder = new THREE.CylinderGeometry(0.35, 0.5, 1, 7); // thinner at the top
const blob = new THREE.IcosahedronGeometry(1, 1);
const smallBlob = new THREE.IcosahedronGeometry(1, 0); // fewer faces = chunkier
const cone = new THREE.ConeGeometry(1, 1, 9);
const fan = new THREE.CircleGeometry(1, 6, 0, Math.PI * 0.75); // a ginkgo-leaf "fan" wedge

// A branch: a tapered cylinder from point a to point b.
// We place it halfway between them, stretch it to the right length,
// and turn it to point from a to b (quaternion.setFromUnitVectors does the turning).
const UP = new THREE.Vector3(0, 1, 0);
function branch(group, material, a, b, thickness) {
  const direction = new THREE.Vector3().subVectors(b, a);
  const mesh = new THREE.Mesh(taperedCylinder, material);
  mesh.position.copy(a).addScaledVector(direction, 0.5);
  mesh.scale.set(thickness, direction.length(), thickness);
  mesh.quaternion.setFromUnitVectors(UP, direction.clone().normalize());
  group.add(mesh);
}

function leafClump(group, materials, random, position, size, geometry = blob) {
  const mesh = new THREE.Mesh(geometry, materials[Math.floor(random() * materials.length)]);
  mesh.position.copy(position);
  mesh.scale.set(size * (0.9 + random() * 0.3), size * (0.7 + random() * 0.3), size * (0.9 + random() * 0.3));
  mesh.rotation.set(random() * 3, random() * 3, random() * 3);
  group.add(mesh);
}

// ---------- Ginkgo ----------
function ginkgo(height, random) {
  const g = new THREE.Group();
  const trunkTop = new THREE.Vector3(0, height * 0.45, 0);
  branch(g, BARK.grey, new THREE.Vector3(0, 0, 0), trunkTop, height * 0.06);

  // 5 to 7 main branches reaching up and out, each ending in leaf clusters.
  const branches = 5 + Math.floor(random() * 3);
  for (let i = 0; i < branches; i++) {
    const angle = (i / branches) * Math.PI * 2 + random() * 0.5;
    const reach = height * (0.18 + random() * 0.12);
    const start = trunkTop.clone().add(new THREE.Vector3(0, -random() * height * 0.15, 0));
    const end = new THREE.Vector3(Math.cos(angle) * reach, height * (0.62 + random() * 0.25), Math.sin(angle) * reach);
    branch(g, BARK.grey, start, end, height * 0.025);

    // Leaves: a few rounded clumps, plus little fan-shaped leaves around them.
    for (let k = 0; k < 3; k++) {
      const p = end.clone().add(new THREE.Vector3((random() - 0.5) * 1.6, (random() - 0.3) * 1.4, (random() - 0.5) * 1.6));
      leafClump(g, LEAVES.ginkgo, random, p, height * (0.09 + random() * 0.05));
      for (let f = 0; f < 3; f++) {
        const leaf = new THREE.Mesh(fan, LEAVES.ginkgo[f % 4]);
        leaf.position.copy(p).add(new THREE.Vector3((random() - 0.5) * 2, (random() - 0.5) * 2, (random() - 0.5) * 2));
        leaf.scale.setScalar(0.35 + random() * 0.2);
        leaf.rotation.set(random() * 6, random() * 6, random() * 6);
        g.add(leaf);
      }
    }
  }
  // A central clump to fill the middle of the crown.
  leafClump(g, LEAVES.ginkgo, random, new THREE.Vector3(0, height * 0.72, 0), height * 0.16);
  return g;
}

// ---------- Cathaya ----------
function cathaya(height, random) {
  const g = new THREE.Group();
  branch(g, BARK.red, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, height, 0), height * 0.04);

  // 7 tiers. Each tier is a flat, wide cone (drooping branches) that gets
  // smaller toward the top, slightly turned so the tiers don't line up.
  const tiers = 7;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers; // 0 at the bottom tier, close to 1 at the top
    const radius = height * (0.2 - t * 0.15) * (0.9 + random() * 0.2);
    const tier = new THREE.Mesh(cone, LEAVES.cathaya[i % 3]);
    tier.position.y = height * (0.3 + t * 0.62);
    tier.scale.set(radius, height * 0.12, radius);
    tier.rotation.set((random() - 0.5) * 0.15, random() * 6, (random() - 0.5) * 0.15);
    g.add(tier);
    // A few branch tips poking out past the tier, so the outline isn't a perfect circle.
    for (let k = 0; k < 4; k++) {
      const a = random() * Math.PI * 2;
      leafClump(g, LEAVES.cathaya, random,
        new THREE.Vector3(Math.cos(a) * radius * 0.9, tier.position.y - height * 0.03, Math.sin(a) * radius * 0.9),
        radius * 0.25, smallBlob);
    }
  }
  // The pointed top ("leader").
  const top = new THREE.Mesh(cone, LEAVES.cathaya[2]);
  top.position.y = height * 0.98;
  top.scale.set(height * 0.03, height * 0.1, height * 0.03);
  g.add(top);
  return g;
}

// ---------- Parashorea chinensis ----------
function parashorea(height, random) {
  const g = new THREE.Group();
  const trunkTop = new THREE.Vector3(0, height * 0.78, 0);
  branch(g, BARK.pale, new THREE.Vector3(0, 0, 0), trunkTop, height * 0.05);

  // BUTTRESS ROOTS: thin flared fins at the base, typical of big rainforest trees.
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(cone, BARK.pale);
    const a = (i / 4) * Math.PI * 2 + random() * 0.4;
    fin.scale.set(height * 0.06, height * 0.12, height * 0.008); // very thin in one direction
    fin.position.set(Math.cos(a) * height * 0.025, height * 0.05, Math.sin(a) * height * 0.025);
    fin.rotation.y = -a + Math.PI / 2;
    g.add(fin);
  }

  // A few big branches near the top, spreading into an umbrella-shaped crown.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + random() * 0.5;
    const reach = height * (0.12 + random() * 0.08);
    const end = new THREE.Vector3(Math.cos(a) * reach, height * (0.86 + random() * 0.06), Math.sin(a) * reach);
    branch(g, BARK.pale, trunkTop, end, height * 0.018);
    for (let k = 0; k < 3; k++) {
      const p = end.clone().add(new THREE.Vector3((random() - 0.5) * 2.5, random() * 0.8, (random() - 0.5) * 2.5));
      leafClump(g, LEAVES.parashorea, random, p, height * (0.05 + random() * 0.03));
    }
  }
  leafClump(g, LEAVES.parashorea, random, new THREE.Vector3(0, height * 0.93, 0), height * 0.09);
  return g;
}

// Which builder makes which tree, and their usual heights (min, max), in units.
//   model: the .glb file that replaces the shapes (in public/trees/)
const TREE_TYPES = {
  ginkgo: { build: ginkgo, height: [9, 13], model: '/trees/ginkgo.glb' },
  cathaya: { build: cathaya, height: [10, 14], model: '/trees/banyan.glb' },
  parashorea: { build: parashorea, height: [12, 16], model: '/trees/banyan.glb' },
};

// ---------- TREE MODELS ----------
// Each .glb is loaded ONCE. Every tree is then a clone() of it. A clone
// makes new "nodes" (position, size, turn) but SHARES the geometry (the
// triangles) and materials (colours, textures) with the original, so 100
// banyans use about as much memory as one.
const loader = new GLTFLoader();
const modelCache = {}; // file name -> Promise of a ready-to-clone tree

function loadTreeModel(file) {
  if (!modelCache[file]) {
    modelCache[file] = loader.loadAsync(file).then((gltf) => {
      const model = gltf.scene;
      model.traverse((child) => {
        if (!child.isMesh) return;
        const m = child.material;
        // Leaves are pictures of leaves with see-through gaps (alpha).
        // "Blend" transparency draws in the wrong order and casts no shadow,
        // so we switch to alphaTest: each pixel is either fully shown or
        // fully cut out. Crisp edges, correct order, and leafy shadows.
        if (m.transparent || m.alphaTest > 0) {
          m.transparent = false;
          m.alphaTest = 0.5;
          m.depthWrite = true;
        }
        m.side = THREE.DoubleSide;
      });
      // Every model comes in its own size and position. Measure it with a
      // bounding box, then make a wrapper that is exactly 1 unit tall,
      // standing on y = 0 and centred on x = 0, z = 0.
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const centre = box.getCenter(new THREE.Vector3());
      model.position.set(-centre.x, -box.min.y, -centre.z);
      const unit = new THREE.Group();
      unit.add(model);
      unit.scale.setScalar(1 / size.y);
      return unit;
    });
  }
  return modelCache[file];
}

// Make one tree. It returns a Group straight away (so the wind and the
// position work at once) and fills it with the model when the file arrives.
function makeTree(type, height, random) {
  if (!type.model) return type.build(height, random);
  const holder = new THREE.Group();
  const spread = 0.85 + random() * 0.3; // some trees wider, some narrower
  loadTreeModel(type.model)
    .then((unit) => {
      const tree = unit.clone();
      tree.scale.set(unit.scale.x * height * spread, unit.scale.y * height, unit.scale.z * height * spread);
      holder.add(tree);
    })
    .catch((error) => {
      console.warn('Tree model failed, using the shape-built tree instead:', type.model, error);
      holder.add(type.build(height, random));
    });
  return holder;
}

// A "seeded" random number generator. Math.random() gives different numbers
// every time, so the trees would change on every reload. This one gives the
// SAME sequence for the same seed, so the forest is random-looking but stable.
function seededRandom(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

// Plant trees on both sides, behind the walls, between zStart and zEnd.
//   types:  e.g. ['ginkgo', 'cathaya', 'parashorea']
//   wallX:  how far the walls are from the centre line
export function plantTrees(scene, types, zStart, zEnd, wallX, seed = 1) {
  const random = seededRandom(seed);
  const pick = (min, max) => min + random() * (max - min);

  for (const side of [-1, 1]) {
    // The models have big crowns, so they are spaced 4 to 6 apart (fewer trees,
    // and fewer triangles for the computer to draw).
    for (let z = zStart - 1; z > zEnd; z -= pick(4, 6)) {
      const type = TREE_TYPES[types[Math.floor(random() * types.length)]];
      // Each tree gets the same `random` function, so its branches vary too.
      const tree = makeTree(type, pick(...type.height), random);
      // 2.5 to 8 units behind the wall, so they peek over it without
      // their branches hanging over the walkway.
      // Model trees stand 3 further back so their wide crowns don't push
      // through the lanterns and eaves.
      tree.position.set(side * (wallX + pick(2.5, 8) + (type.model ? 3 : 0)), 0, z);
      tree.rotation.y = random() * Math.PI * 2; // turn each one differently
      scene.add(tree);
      // Remember it for the wind. Each tree gets its own "phase" (where it is
      // in its sway), so they don't all move in step like a dance troupe.
      swayingTrees.push({ tree, phase: random() * Math.PI * 2 });
    }
  }
}

// ---------- WIND ----------
// Every frame, tip each tree by a tiny angle that goes back and forth.
// Math.sin(time) smoothly swings between -1 and 1, like a pendulum.
// Adding a slow swing and a faster, smaller one makes it look like gusts
// instead of a metronome. 0.012 radians is less than one degree, but the top
// of a 20-unit tree still moves about a quarter of a unit.
const swayingTrees = [];
export function updateTrees(time) {
  for (const { tree, phase } of swayingTrees) {
    const gust = 0.6 + 0.4 * Math.sin(time * 0.3 + phase * 0.2); // wind getting stronger and weaker
    tree.rotation.x = (Math.sin(time * 0.9 + phase) * 0.012 + Math.sin(time * 2.7 + phase * 3) * 0.003) * gust;
    tree.rotation.z = Math.sin(time * 0.7 + phase * 1.7) * 0.008 * gust;
  }
}

// Plant ONE tree of a given type at (x, z). Used by garden.js, which places
// its trees around a circle instead of along two straight lines.
export function plantTreeAt(scene, typeName, x, z, random) {
  const type = TREE_TYPES[typeName];
  const tree = makeTree(type, type.height[0] + random() * (type.height[1] - type.height[0]), random);
  tree.position.set(x, 0, z);
  tree.rotation.y = random() * Math.PI * 2;
  scene.add(tree);
  swayingTrees.push({ tree, phase: random() * Math.PI * 2 });
}
export { seededRandom };
