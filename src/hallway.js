// hallway.js: builds one section of hallway for each era in periods.js,
// with empty "frames" where artwork will appear once it downloads.
import * as THREE from 'three';
import { buildSiheyuanWalls, stonePathMaterial } from './siheyuan.js';
import { plantTrees } from './trees.js';
import { buildGarden, GARDEN_ERAS } from './garden.js';
import { buildMoonGate, buildGuardianLions, GATE_PASS_HALF_WIDTH, GATE_PASS_DEPTH } from './gates.js';
import { buildEarlyDetails } from './early.js';
import { buildGalleryRoom } from './indoor.js';
import { buildStartDoor, buildEndDoor } from './doors.js';

// Sizes, in three.js "units". Think of 1 unit as about 1 metre.
export const HALL_WIDTH = 4.5;
// How far outdoor ("leaning") art stands from the edge of the path.
export const LEAN_OFFSET = 0.7;
export const WALL_HEIGHT = 4;
// The hall starts 1 unit BEHIND the visitor's starting spot (z = 0).
// If the walls began exactly where the camera stands, some computers draw
// them on top of everything else (a depth glitch), hiding the paintings.
export const HALL_START = 1;
export const PIECES_PER_PERIOD = 5;
const ART_MAX_SIZE = 1.4; // the longest side of any artwork, in units

// ONE shared loader turns image URLs into textures.
const textureLoader = new THREE.TextureLoader();

// Every artwork mesh, in one list. main.js uses it to find what you're looking at.
export const artMeshes = [];
textureLoader.setCrossOrigin('anonymous'); // ask the museum's server for permission to use its images

// ---------- LAYOUT ----------
// Every era has a "hallway z" range (zStart to zEnd), as if the whole thing
// were one straight hallway. Most eras really ARE straight, but the garden
// eras are bent into a circle (see garden.js). The circle is only 30 units
// deep but holds 80 units of hallway, so every era AFTER the garden is built
// 50 units closer than its hallway z: real z = hallway z + `shift`.
let garden = null;  // the garden's info, once built
let shift = 0;      // how far eras after the garden are moved
const gates = [];   // real z of each straight moon gate (for walking through them)
let realEnd = 0;    // real z where the last era ends

// Which "look" group an era belongs to. A moon gate goes wherever this changes.
function lookGroup(period) {
  if (GARDEN_ERAS.includes(period.id)) return 'garden';
  if (!period.look.walls) return 'outdoor';
  return period.look.style ?? 'indoor';
}

// Build every era, one after another, going into -z (forward = later in time).
// Returns a list of "sections": the era, where it starts and ends (in hallway z),
// and its empty slots.
export function buildHallway(scene, periods) {
  // 1. Work out every era's hallway z range.
  const sections = [];
  let zStart = HALL_START;
  for (const period of periods) {
    const zEnd = zStart - period.length;
    sections.push({ period, zStart, zEnd, slots: null });
    zStart = zEnd; // the next era begins where this one ends
  }

  // 2. Build them. Garden eras are built all together, as one circle.
  const gardenSections = sections.filter((s) => GARDEN_ERAS.includes(s.period.id));
  sections.forEach((section, i) => {
    const previous = sections[i - 1];
    if (GARDEN_ERAS.includes(section.period.id)) {
      if (section === gardenSections[0]) {
        const after = sections[sections.indexOf(gardenSections[gardenSections.length - 1]) + 1];
        garden = buildGarden(scene, gardenSections, section.zStart + shift, makeSlot,
          previous?.period, after?.period);
        gardenSections.forEach((g, k) => (g.slots = garden.slotsPerSection[k]));
        shift = garden.northZ - gardenSections[gardenSections.length - 1].zEnd;
      }
      return; // the garden made its own gates and slots
    }
    const realStart = section.zStart + shift;
    section.slots = buildSection(scene, section.period, realStart, section.zEnd + shift);
    // A moon gate where the look changes (but not next to the garden: it has its own).
    if (previous && !GARDEN_ERAS.includes(previous.period.id) &&
        lookGroup(previous.period) !== lookGroup(section.period)) {
      buildMoonGate(scene, 0, realStart, section.period, previous.period);
      gates.push(realStart);
      // Stone lions guard the way into the grand courtyard eras.
      if (section.period.look.style === 'siheyuan') buildGuardianLions(scene, realStart);
    }
  });
  if (garden) gates.push(garden.southZ, garden.northZ); // their straight sides need the gate rule too
  realEnd = sections[sections.length - 1].zEnd + shift;

  // DOORS at both ends of the whole hallway (see doors.js).
  const last = sections[sections.length - 1].period;
  buildStartDoor(scene, HALL_START, HALL_WIDTH / 2);
  buildEndDoor(scene, realEnd, HALL_WIDTH / 2, last.look.wallColor ?? 0xffffff, WALL_HEIGHT);
  return sections;
}

const inGarden = (pos) => garden && pos.z <= garden.southZ && pos.z >= garden.northZ;

// Where are you in HISTORY? Your real position → hallway z.
export function hallPosition(pos) {
  if (inGarden(pos)) return garden.virtualZ(pos);
  if (garden && pos.z < garden.northZ) return pos.z - shift;
  return pos.z;
}

// The reverse: the spot (and facing direction) for a hallway z. Used by timeline jumps.
export function placeAt(hallZ) {
  if (garden && hallZ <= garden.vStart && hallZ >= garden.vEnd) return garden.placeAt(hallZ);
  const afterGarden = garden && hallZ < garden.vEnd;
  return { x: 0, z: hallZ + (afterGarden ? shift : 0), yaw: 0 }; // yaw 0 = facing down the hall
}

// Keep the visitor where they're allowed to walk.
export function constrainVisitor(pos, look) {
  if (inGarden(pos)) { garden.constrain(pos); return; }
  // Straight hallway: stay between the walls. Outdoors you may step onto the grass a little.
  const halfRoom = look.walls ? HALL_WIDTH / 2 - 0.5 : HALL_WIDTH / 2 + 3;
  pos.x = THREE.MathUtils.clamp(pos.x, -halfRoom, halfRoom);
  pos.z = THREE.MathUtils.clamp(pos.z, realEnd + 0.5, 0);
  // Moon gates: right next to one, you must be lined up with the round opening.
  for (const gateZ of gates) {
    if (Math.abs(pos.z - gateZ) < GATE_PASS_DEPTH) {
      pos.x = THREE.MathUtils.clamp(pos.x, -GATE_PASS_HALF_WIDTH, GATE_PASS_HALF_WIDTH);
    }
  }
}

// Build ONE era's section, using only the data in period.look.
function buildSection(scene, period, zStart, zEnd) {
  const look = period.look;
  const length = zStart - zEnd;
  const centerZ = (zStart + zEnd) / 2;

  // FLOOR / PATH: stone paving for the full siheyuan style, a plain colour otherwise
  // (the simple style uses its plain `path` colour, e.g. brown for dirt).
  const path = look.style === 'siheyuan'
    ? new THREE.Mesh(new THREE.PlaneGeometry(HALL_WIDTH, length), stonePathMaterial(HALL_WIDTH, length))
    : makePlane(HALL_WIDTH, length, look.path);
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, 0, centerZ);
  scene.add(path);

  // GRASS: only for outdoor eras.
  if (look.ground !== null) {
    const grassWidth = 80;
    for (const side of [-1, 1]) {
      const grass = makePlane(grassWidth, length, look.ground);
      grass.rotation.x = -Math.PI / 2;
      grass.position.set(side * (HALL_WIDTH / 2 + grassWidth / 2), -0.01, centerZ);
      scene.add(grass);
    }
  }

  // WALLS: siheyuan courtyard walls, or plain gallery walls for indoor eras.
  if (look.style === 'siheyuan' || look.style === 'siheyuan-simple') {
    buildSiheyuanWalls(scene, zStart, zEnd, HALL_WIDTH / 2, look.style === 'siheyuan-simple');
  } else if (look.walls) {
    for (const side of [-1, 1]) {
      const wall = makePlane(length, WALL_HEIGHT, look.wallColor);
      wall.rotation.y = -side * Math.PI / 2;
      wall.position.set(side * HALL_WIDTH / 2, WALL_HEIGHT / 2, centerZ);
      scene.add(wall);
    }
    // Floor, panelling, ceiling and a bench for the indoor eras (see indoor.js).
    buildGalleryRoom(scene, period, zStart, zEnd, HALL_WIDTH / 2);
  }

  // TREES: growing behind the walls, if this era lists any.
  if (look.trees) {
    // The seed is based on where the section starts, so each era gets its own forest.
    plantTrees(scene, look.trees, zStart, zEnd, HALL_WIDTH / 2, Math.abs(Math.round(zStart * 100)) + 7);
  }

  // SLOTS: evenly spaced spots for artwork, alternating left and right.
  const slots = [];
  // An era can ask for more spots with `pieces` in periods.js (e.g. Qing, which has many models).
  const pieces = period.pieces ?? PIECES_PER_PERIOD;
  const spacing = (length - 4) / pieces; // leave 2 units free at each end
  for (let i = 0; i < pieces; i++) {
    const side = i % 2 === 0 ? -1 : 1; // even = left, odd = right
    const z = zStart - 2 - spacing * (i + 0.5);
    slots.push(makeSlot(scene, look.paintingPlacement, side, z, look.style ?? 'indoor'));
  }

  // EXTRA DETAIL for the early eras (thatch, torches, jars...), see early.js.
  // It goes after the slots so it can keep clear of the artworks.
  if (look.style === 'siheyuan-simple') {
    buildEarlyDetails(scene, zStart, zEnd, HALL_WIDTH / 2, slots, Math.abs(Math.round(zStart * 10)) + 3);
  }
  return slots;
}

// A slot is a grey placeholder that becomes an artwork once its image loads.
//   where: which kind of place the slot is in ('siheyuan-simple', 'siheyuan',
//          'garden' or 'indoor'), so we know whether it gets a gallery spotlight.
function makeSlot(scene, placement, side, z, where = 'indoor') {
  // A 1 x 1 plane that we STRETCH (scale) to fit each artwork's shape later.
  const mesh = makePlane(1, 1, 0x555555);
  mesh.scale.set(ART_MAX_SIZE, ART_MAX_SIZE * 0.75, 1);
  mesh.visible = false; // hidden until there's art to show

  if (placement === 'hung') {
    mesh.position.set(side * (HALL_WIDTH / 2 - 0.01), 1.7, z);
    mesh.rotation.y = -side * Math.PI / 2;
  } else {
    // 'leaning': in the grass beside the road, tipped back. 'YXZ' = turn first, then tip.
    mesh.position.set(side * (HALL_WIDTH / 2 + LEAN_OFFSET), 0, z);
    mesh.rotation.set(-0.3, -side * Math.PI / 2, 0, 'YXZ');
  }
  scene.add(mesh);
  artMeshes.push(mesh); // remember it, so main.js can check what you're looking at
  return { mesh, placement, side, z, where }; // side and z let a 3D model take this spot
}

// Put one artwork into one slot. Called by main.js once the API answers.
// First we try the image through our proxy. If that fails, we try the
// museum's own link directly, as a backup.
export function showArtwork(slot, art) {
  // The copyright notice has no picture, so we draw it as a sign instead.
  if (art.notice) {
    makeNoticeCard(art).then((texture) => placeTexture(slot, art, texture));
    return;
  }
  loadImage(slot, art, art.imageUrl, () => {
    if (art.directUrl) {
      loadImage(slot, art, art.directUrl, () =>
        console.warn('Could not load image for', art.title, art.directUrl)
      );
    }
  });
}

function loadImage(slot, art, url, onFail) {
  textureLoader.load(
    url,
    // This function runs when the image has finished downloading:
    (texture) => placeTexture(slot, art, texture),
    undefined, // (we don't need download-progress updates)
    onFail // runs if the image fails (moved, deleted, or blocked)
  );
}

// Size the slot to the picture's shape, add its mount and lamp, and show it.
// Used for downloaded images AND for drawn text cards.
function placeTexture(slot, art, texture) {
      texture.colorSpace = THREE.SRGBColorSpace; // show the image's true colours
      const { width, height } = texture.image;
      const aspect = width / height; // > 1 means wide, < 1 means tall

      // Fit the longest side to ART_MAX_SIZE, keeping the shape.
      const w = aspect >= 1 ? ART_MAX_SIZE : ART_MAX_SIZE * aspect;
      const h = aspect >= 1 ? ART_MAX_SIZE / aspect : ART_MAX_SIZE;
      slot.mesh.scale.set(w, h, 1);

      // Leaning art sits on the ground, so lift it by half its height.
      if (slot.placement === 'leaning') slot.mesh.position.y = (h / 2) * Math.cos(0.3);

      // 10. A MOUNT behind the picture: a silk hanging scroll for paintings,
      //     a wooden frame for everything else (see addMount below).
      if (slot.placement === 'hung' && !slot.mount) slot.mount = addMount(slot.mesh, w, h, art.notice ? {} : art); // the notice gets a plain frame

      // 11. A GALLERY SPOTLIGHT above the picture (see addSpotlight below).
      if (slot.placement === 'hung' && !slot.lamp && SPOTLIGHT_PLACES.includes(slot.where)) {
        slot.lamp = addSpotlight(slot.mesh, w, h);
      }

      // Swap the grey material for one showing the image.
      slot.mesh.material.dispose(); // free the old material's memory
      slot.mesh.material = new THREE.MeshStandardMaterial({ map: texture });
      slot.mesh.userData.art = art; // remember title/artist for later (e.g. labels)
      slot.mesh.visible = true;
}

// ---------- The copyright notice ----------
// Draws a museum-style sign on a <canvas> (an invisible drawing board),
// then turns it into a texture, just like a downloaded picture.
// Canvas text doesn't wrap by itself, so wrapLines() splits the text into
// lines that fit, word by word.
function wrapLines(g, text, maxWidth, maxLines) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const test = line ? `${line} ${word}` : word;
    if (g.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
      if (lines.length === maxLines) { // out of room: end the last line with "…"
        lines[maxLines - 1] = lines[maxLines - 1].replace(/\W*\S*$/, ' …');
        return lines;
      }
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

async function makeNoticeCard(art) {
  // Wait until the page's fonts are ready, or the canvas would draw in a plain font.
  await Promise.all([
    document.fonts.load('bold 64px "Bona Nova"'),
    document.fonts.load('400 30px Inter'),
  ]).catch(() => {});
  const W = 768, H = 1024, pad = 64, width = W - pad * 2;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#d8ccb4'; // warm paper (a bit dark, because the lamp brightens it)
  g.fillRect(0, 0, W, H);
  g.strokeStyle = '#b9a98a';
  g.lineWidth = 4;
  g.strokeRect(24, 24, W - 48, H - 48);
  const write = (text, font, colour, lineHeight, maxLines) => {
    g.font = font;
    g.fillStyle = colour;
    for (const l of wrapLines(g, text, width, maxLines)) { g.fillText(l, pad, y); y += lineHeight; }
  };

  let y = pad + 40;
  write('UNDER COPYRIGHT', '600 24px Inter, sans-serif', '#8c1c13', 70, 1);
  write(art.title, 'bold 60px "Bona Nova", serif', '#111', 66, 2);
  y += 6;
  write('Most art from these years is still protected by copyright, so museums can\'t share pictures of it here. You can see it on the museums\' websites, or in person.',
    '400 28px Inter, sans-serif', '#1e1e1e', 38, 5);
  if (art.works?.length) {
    y += 18;
    g.fillStyle = '#b9a98a';
    g.fillRect(pad, y - 20, 120, 3);
    y += 26;
    write('Works to look up:', '600 26px Inter, sans-serif', '#1e1e1e', 40, 1);
    for (const work of art.works) {
      if (y > H - 170) break; // keep room for the footer
      write(`${work.title}`, 'italic 400 26px Inter, sans-serif', '#1e1e1e', 32, 1);
      write(`${work.artist}, ${work.date}`, '400 24px Inter, sans-serif', '#444', 42, 1);
    }
  }
  y = H - pad - 10;
  write('clevelandart.org  ·  metmuseum.org', '600 28px Inter, sans-serif', '#8c1c13', 0, 1);
  return new THREE.CanvasTexture(c);
}

// ---------- 11. Gallery spotlights ----------
// Real lights are expensive: every light adds work for EVERY pixel on the
// screen, so 85 of them would make the site crawl. So each picture gets:
//   1. a small black lamp on an arm (just a shape, no light),
//   2. a soft "pool of light" painted on a see-through plane in front of the
//      picture. It uses ADDITIVE blending: its colour is ADDED to whatever is
//      behind it, which brightens the picture and wall like real light does,
//   3. and environment.js shines one of 6 REAL SpotLights from this lamp
//      when it's one of the 6 nearest to you (see `spotlights`).
// Which places get lamps (Millie chose):
const SPOTLIGHT_PLACES = ['siheyuan-simple', 'siheyuan', 'garden', 'indoor'];
export const spotlights = []; // { lamp, target, aimLocal }: environment.js reads these

const lampMaterial = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.4, metalness: 0.6 });
const bulbMaterial = new THREE.MeshBasicMaterial({ color: 0xfff4d8 }); // the lit glass at the lamp's mouth
const lampArm = new THREE.CylinderGeometry(0.012, 0.012, 1, 6);
const lampCan = new THREE.CylinderGeometry(0.06, 0.045, 0.16, 12);
const lampBulb = new THREE.CircleGeometry(0.055, 12);
const LAMP_UP = 1.3;  // how far above the picture's centre the lamp hangs
const LAMP_OUT = 0.5; // how far out from the wall

// The pool of light: a radial gradient, brightest a little above the middle.
const lightPoolTexture = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 50, 4, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,240,215,1)');
  grad.addColorStop(0.55, 'rgba(255,235,205,0.45)');
  grad.addColorStop(1, 'rgba(255,235,205,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
const lightPoolMaterial = new THREE.MeshBasicMaterial({
  map: lightPoolTexture, transparent: true, opacity: 0.22,
  blending: THREE.AdditiveBlending, depthWrite: false,
});

// aimLocal: the point the light aims at, measured from the picture's centre
// (x across the wall, y up, z out from the wall). For a picture it's its middle.
function addSpotlight(mesh, w, h, aimLocal = new THREE.Vector3(0, 0, 0), poolY = 0.1) {
  const lamp = new THREE.Group();
  // Same spot and turn as the picture (its front faces +z, up is +y).
  lamp.position.copy(mesh.position);
  lamp.quaternion.copy(mesh.quaternion);
  mesh.parent.add(lamp);

  // The arm: straight out from the wall.
  const arm = new THREE.Mesh(lampArm, lampMaterial);
  arm.rotation.x = Math.PI / 2;            // a cylinder stands up; lay it along z
  arm.scale.y = LAMP_OUT;
  arm.position.set(0, LAMP_UP + 0.05, LAMP_OUT / 2);
  // The can, tipped to aim at the middle of the picture. atan2 gives the
  // angle of the line from the lamp down to the picture.
  const can = new THREE.Group();
  can.position.set(0, LAMP_UP, LAMP_OUT);
  // Tip the can so its open end (pointing down) aims at aimLocal. atan2
  // gives the angle of the line from the lamp to that point.
  can.rotation.x = Math.atan2(aimLocal.z - LAMP_OUT, LAMP_UP - aimLocal.y);
  const body = new THREE.Mesh(lampCan, lampMaterial);
  const bulb = new THREE.Mesh(lampBulb, bulbMaterial);
  bulb.rotation.x = Math.PI / 2;           // face the circle down, out of the can's mouth
  bulb.position.y = -0.081;
  can.add(body, bulb);

  // The pool of light, just in front of the picture and a bit bigger than it.
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.9, h + 1.1), lightPoolMaterial);
  pool.position.set(0, poolY, 0.02);
  pool.userData.noCastShadow = true;

  lamp.add(arm, can, pool);
  lamp.traverse((m) => (m.userData.noCastShadow = m.userData.noCastShadow || m === pool));
  spotlights.push({ lamp: can, target: lamp, aimLocal });
  return lamp;
}

// A lamp above a 3D MODEL (main.js calls this when a model takes a spot).
// It hangs on the wall where the picture would have been, and aims down and
// out at the model standing in front of the wall. The glow goes on the wall
// behind the model.
export function addModelSpotlight(slot) {
  if (slot.lamp || slot.placement !== 'hung' || !SPOTLIGHT_PLACES.includes(slot.where)) return;
  slot.lamp = addSpotlight(slot.mesh, 1.2, 1.2, new THREE.Vector3(0, -0.8, 1.0), -0.4);
}

// ---------- 10. Mounts ----------
// Chinese paintings were mounted on silk and rolled up for storage: a HANGING
// SCROLL (立轴) has a tall silk border, a wooden rod at the top with a cord to
// hang it, and a heavy roller at the bottom with knobs on the ends.
// Landscape-shaped paintings get a silk border in a frame, and photos of
// objects (bronzes, jade, ceramics) get a simple wooden frame with a pale mat.
const silkMaterial = new THREE.MeshStandardMaterial({ color: 0xd8cdb0, roughness: 0.9 });
const darkSilkMaterial = new THREE.MeshStandardMaterial({ color: 0x5a6670, roughness: 0.9 }); // the blue-grey top band
const matMaterial = new THREE.MeshStandardMaterial({ color: 0xece6d6, roughness: 0.95 });
const frameMaterial = new THREE.MeshStandardMaterial({ color: 0x2e1c12, roughness: 0.5 });
const knobMaterial = new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 0.4 });
const cordMaterial = new THREE.MeshStandardMaterial({ color: 0x8a6a3a });

function isPainting(art) {
  return /silk|paper|scroll|album|ink|colou?r on/i.test(`${art.technique} ${art.title}`);
}

function addMount(mesh, w, h, art) {
  const mount = new THREE.Group();
  // Sit exactly where the picture is, turned the same way, but a hair closer to the wall.
  mount.position.copy(mesh.position);
  mount.quaternion.copy(mesh.quaternion);
  mesh.parent.add(mount);
  const back = -0.004; // behind the picture (its front faces +z)
  const add = (geometry, material, x, y, z) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    mount.add(m);
    return m;
  };

  if (isPainting(art) && h >= w) {
    // HANGING SCROLL: silk above and below, more above (the "heaven") than below (the "earth").
    const top = h / 2 + 0.36, bottom = -h / 2 - 0.2, width = w + 0.12;
    add(new THREE.PlaneGeometry(width, top - bottom), silkMaterial, 0, (top + bottom) / 2, back);
    add(new THREE.PlaneGeometry(width, 0.18), darkSilkMaterial, 0, top - 0.09, back + 0.001);
    add(new THREE.BoxGeometry(width + 0.04, 0.025, 0.02), frameMaterial, 0, top, 0.005);           // top rod
    const roller = add(new THREE.CylinderGeometry(0.022, 0.022, width + 0.04, 10), frameMaterial, 0, bottom, 0.012);
    roller.rotation.z = Math.PI / 2;                                                                  // lie it sideways
    for (const s of [-1, 1]) {
      const knob = add(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 10), knobMaterial, s * (width / 2 + 0.045), bottom, 0.012);
      knob.rotation.z = Math.PI / 2;
      // The hanging cord: from each end of the rod up to a hook above.
      const cord = add(new THREE.CylinderGeometry(0.004, 0.004, Math.hypot(width / 2, 0.22), 4), cordMaterial, s * width / 4, top + 0.11, 0.003);
      cord.rotation.z = s * Math.atan2(width / 2, 0.22);
    }
  } else {
    // FRAMED: silk border for paintings, a pale mat for everything else, then a wooden frame.
    const border = 0.07;
    const W = w + border * 2, H = h + border * 2;
    add(new THREE.PlaneGeometry(W, H), isPainting(art) ? silkMaterial : matMaterial, 0, 0, back);
    const t = 0.035; // frame thickness
    add(new THREE.BoxGeometry(W + t * 2, t, 0.03), frameMaterial, 0, H / 2 + t / 2, 0);
    add(new THREE.BoxGeometry(W + t * 2, t, 0.03), frameMaterial, 0, -H / 2 - t / 2, 0);
    add(new THREE.BoxGeometry(t, H, 0.03), frameMaterial, W / 2 + t / 2, 0, 0);
    add(new THREE.BoxGeometry(t, H, 0.03), frameMaterial, -W / 2 - t / 2, 0, 0);
  }
  return mount;
}

function makePlane(width, height, color) {
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshStandardMaterial({ color })
  );
}
