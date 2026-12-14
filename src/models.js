// models.js: your 3D models, and the code that puts them in the hallway.
//
// HOW TO ADD A MODEL
//  1. Put the file in public/models/ (e.g. public/models/1916.1985.glb).
//  2. Add an entry to MODELS below.
//
// Each entry:
//   accession  the Cleveland accession number of the artwork (on its web page)
//   file       where the file is: '/models/' + its file name
//   period     (optional) an era id from periods.js. If you give one, the
//              artwork is GUARANTEED to appear in that era, even if the
//              museum search didn't return it.
//   height     (optional) how tall it should appear, in units. Default 1.2.
//   onTable    (optional) true = stand it on a commode table instead of the floor.
//
// When an era's artwork list contains a piece with a matching accession
// number, the 3D model takes that piece's spot instead of its image.

export const MODELS = [
  { accession: '1960.288', file: '/models/1960.288.glb', period: 'shang', height: 1.2 }, // tripod cauldron (ding)
  { accession: '1952.573', file: '/models/1952.573.glb', period: 'shang', height: 0.8 }, // feline head
  { accession: '1962.281', file: '/models/1962.281.glb', period: 'shang', height: 1.2 }, // tripod ding
  { accession: '1938.9', file: '/models/1938.9.glb', period: 'zhou', height: 1.4 },     // cranes and serpents (Warring States)
  { accession: '1998.77', file: '/models/1998.77.glb', period: 'zhou', height: 0.6, onTable: true },   // set of bells
  { accession: '1988.67', file: '/models/1988.67.glb', period: 'tang', height: 0.6, onTable: true },   // silver vessels
  { accession: '1985.74', file: '/models/1985.74.glb', period: 'tang', height: 0.6, onTable: true },   // recumbent bull
  { accession: '1921.263', file: '/models/1921.263.glb', period: 'tang', height: 0.9 }, // architectural brick with dancer
  { accession: '1914.567', file: '/models/1914.567.glb', period: 'six-dynasties', height: 1.6 }, // stele with Sakyamuni (Eastern Wei, 537)
  { accession: '1957.357', file: '/models/1957.357.glb', period: 'six-dynasties', height: 0.9 }, // monster caryatid (Northern Qi, late 500s)
  { accession: '1957.360', file: '/models/1957.360.glb', period: 'six-dynasties', height: 0.9 }, // kneeling winged monster (Northern Qi, 550-577)
  { accession: '1981.53', file: '/models/1981.53.glb', period: 'jin', height: 1.6 },    // eleven-headed Guanyin (Jin dynasty, 1115-1234)
  { accession: '1995.376', file: '/models/1995.376.glb', period: 'jin', height: 0.6, onTable: true },  // octafoil mirror with Ci Fei (Jin dynasty)
  { accession: '1917.25', file: '/models/1917.25.glb', period: 'qing', height: 0.8 },     // carved stone landscape
  { accession: '1942.206', file: '/models/1942.206.glb', period: 'qing', height: 0.4, onTable: true },   // box with ink cakes (1795-1820)
  { accession: '1965.556', file: '/models/1965.556.glb', period: 'five-dynasties', height: 1.4 }, // Potalaka Guanyin (900s)
  { accession: '1962.154', file: '/models/1962.154.glb', period: 'yuan', height: 0.7 },   // jar with lion-head handles (1300s)
  { accession: '1963.514', file: '/models/1963.514.glb', period: 'qing', height: 0.8, onTable: true },   // vase (Qianlong, 1736-1795)
  { accession: '1964.240', file: '/models/1964.240.glb', period: 'qing', height: 0.9 },   // female figure with crane and squirrel (Kangxi)
  { accession: '1970.131', file: '/models/1970.131.glb', period: 'qing', height: 0.8 },   // Li Taibo (1700s)
  { accession: '1990.84', file: '/models/1990.84.glb', period: 'six-dynasties', height: 0.9 },   // miniature votive stupa (Northern Wei, 435)
  { accession: '1993.108', file: '/models/1993.108.glb', period: 'six-dynasties', height: 1.4 },  // stele with Shakyamuni and Maitreya (Northern Qi, 570s)
  { accession: '1977.7', file: '/models/1977.7.glb', period: 'yuan', height: 0.4, onTable: true },               // raft cup (Yuan or early Ming)
  { accession: '1976.60', file: '/models/1976.60.glb', period: 'qing', height: 0.7 },             // Daoist immortal He Xiangu (1700s)
  { accession: '1991.126', file: '/models/1991.126.glb', period: 'qing', height: 0.35, onTable: true },          // snuff bottle with European figures (1736-95)
  { accession: '1970.137', file: '/models/1970.137.glb', period: 'qing', height: 0.3, onTable: true },           // pair of lotus-leaf boxes (1700s)
  { accession: '1989.330', file: '/models/1989.330.glb', period: 'qing', height: 0.4, onTable: true },           // miniature garden seat (late 1700s)
];

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { HALL_WIDTH, LEAN_OFFSET, artMeshes, showArtwork } from './hallway.js';
import { fetchArtworkByAccession } from './api.js';
import { isTouch } from './mobile.js';

const gltfLoader = new GLTFLoader(); // reads .glb and .gltf files
// The shrunk models store their shapes "meshopt-compressed" (packed tightly).
// The decoder is the little program that unpacks them again. Without this
// line, the shrunk .glb files would fail to load.
gltfLoader.setMeshoptDecoder(MeshoptDecoder);
const objLoader = new OBJLoader();   // reads .obj files

// ---------- The commode table ----------
// One commode file is loaded ONCE, then copied (.clone()) for every small piece
// that has onTable: true. Loading it once saves time and memory.
const TABLE_FILE = '/models/commode.glb';
const TABLE_HEIGHT = 0.8; // how tall the table stands, in units
let tablePromise = null;  // remembers the loading "IOU" so we only load it once

function loadTable() {
  if (!tablePromise) {
    tablePromise = gltfLoader.loadAsync(TABLE_FILE).then((gltf) => {
      const table = gltf.scene;
      // Same size-and-centre steps as the artworks below (1, 2).
      const box = new THREE.Box3().setFromObject(table);
      table.scale.setScalar(TABLE_HEIGHT / box.getSize(new THREE.Vector3()).y);
      box.setFromObject(table);
      const centre = box.getCenter(new THREE.Vector3());
      table.position.set(-centre.x, -box.min.y, -centre.z);
      const holder = new THREE.Group(); // wrap it so clones keep that offset
      holder.add(table);
      return holder;
    });
  }
  return tablePromise;
}

// Find the model entry for an accession number, or undefined if there isn't one.
// .find() returns the FIRST item in a list that passes the test.
export function findModel(accession) {
  return MODELS.find((m) => m.accession === accession);
}

// Make sure every model that names this era is in its artwork list.
// Missing ones are looked up by accession number and put at the FRONT.
export async function addRequiredModels(period, artworks, max) {
  const list = [...artworks]; // a copy, so we don't change the original list
  for (const model of MODELS) {
    if (model.period !== period.id) continue; // not for this era: skip it
    if (list.some((art) => art.accession === model.accession)) continue; // already there
    try {
      list.unshift(await fetchArtworkByAccession(model.accession)); // unshift = add to the front
    } catch (error) {
      console.error('Could not look up model artwork', model.accession, error);
    }
  }
  return list.slice(0, period.pieces ?? max); // an era's own `pieces` (periods.js) wins
}

// ---------- Lazy loading ----------
// Loading all 27 models when the page opens made the site slow. Instead,
// showModel() only puts an empty "pivot" in the right spot and adds it to a
// waiting list. Every frame, updateModelLoading() checks which waiting models
// are now close to the visitor and loads those, nearest first.
const LOAD_DISTANCE = 30; // start loading when the visitor is this close (units)
// Phones have less memory and slower downloads, so they fetch one at a time.
const MAX_AT_ONCE = isTouch ? 1 : 2; // how many models may download at the same time
const waiting = [];       // models placed but not loaded yet
let loadingNow = 0;       // how many are downloading right now
const tmpPos = new THREE.Vector3();

// Put a model's spot in the hallway. The model itself loads later, when the
// visitor comes near (see updateModelLoading below).
export function showModel(parent, slot, art, model) {
  // PLACE: an empty "pivot" group at the slot. Indoors: on the floor near the
  // wall. Outdoors: in the grass. The model goes inside it once it has loaded.
  const pivot = new THREE.Group();
  const x = slot.placement === 'hung' ? HALL_WIDTH / 2 - 0.8 : HALL_WIDTH / 2 + LEAN_OFFSET;
  pivot.position.set(slot.side * x, 0, slot.z);
  pivot.rotation.y = -slot.side * Math.PI / 2; // face the path, like the images
  parent.add(pivot);
  waiting.push({ pivot, slot, art, model });
}

// Called every frame from main.js. Cheap: it only measures distances.
export function updateModelLoading(camera) {
  if (waiting.length === 0 || loadingNow >= MAX_AT_ONCE) return;
  // Find the closest waiting model. getWorldPosition works everywhere,
  // even inside the round garden's turned groups.
  let nearest = -1;
  let nearestDistance = Infinity;
  waiting.forEach((entry, i) => {
    const d = entry.pivot.getWorldPosition(tmpPos).distanceTo(camera.position);
    if (d < nearestDistance) { nearestDistance = d; nearest = i; }
  });
  if (nearestDistance > LOAD_DISTANCE) return; // nothing close enough yet
  const [entry] = waiting.splice(nearest, 1); // take it off the waiting list
  loadingNow++;
  loadModel(entry).finally(() => loadingNow--); // finally = whether it worked or not
}

// Load one model file into its pivot.
function loadModel({ pivot, slot, art, model }) {
  const isObj = model.file.toLowerCase().endsWith('.obj');
  const loader = isObj ? objLoader : gltfLoader;

  return loader.loadAsync(model.file).then(
    (result) => {
      // GLTFLoader gives { scene: ... }; OBJLoader gives the object directly.
      const object = isObj ? result : result.scene;
      console.log('Model loaded!', model.file);

      // 1. SIZE: models come in every size. Measure it with a Box3 (an invisible
      //    box around it), then scale it so it's `height` units tall.
      const box = new THREE.Box3().setFromObject(object);
      const size = box.getSize(new THREE.Vector3());
      object.scale.setScalar((model.height ?? 1.2) / size.y);

      // 2. CENTRE: a model's "origin" point can be anywhere, even far away from
      //    the model itself. Measure again after scaling, then shift it so its
      //    middle is at (0, ?, 0) and its bottom sits exactly at y = 0.
      box.setFromObject(object);
      const centre = box.getCenter(new THREE.Vector3());
      object.position.set(-centre.x, -box.min.y, -centre.z);

      // 3. PLACE: into the pivot that showModel() already put at the slot.
      pivot.add(object);

      // ON A TABLE: lift the artwork up to the tabletop and put a copy of the
      // commode underneath. The table is added to the pivot, NOT to artMeshes,
      // so looking at it doesn't open the info panel (it's furniture, not art).
      if (model.onTable) {
        object.position.y += TABLE_HEIGHT;
        loadTable()
          .then((table) => pivot.add(table.clone()))
          .catch((error) => console.error('Table failed:', TABLE_FILE, error));
      }

      // 4. INFO PANEL: a model is made of many small meshes, and the raycaster
      //    hits just ONE of them, so every piece needs to know its artwork.
      object.traverse((child) => {
        if (child.isMesh) {
          child.userData.art = art;
          child.userData.pivot = pivot; // lets inspect mode find the whole model
          artMeshes.push(child);
        }
      });
    },
    (error) => {
      // If the model fails, show the artwork's image instead, so the spot isn't empty.
      console.error('Model failed:', model.file, error);
      showArtwork(slot, art);
    }
  );
}
