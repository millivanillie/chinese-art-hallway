// Step 3: a hallway made of eras, built from the data in periods.js.
import './assets.js'; // must be first: says where the big 3D files load from (see assets.js)
import * as THREE from 'three';
import { DragLookControls } from './draglook.js'; // click-and-drag to look; the mouse stays free
import { buildHallway, showArtwork, artMeshes, PIECES_PER_PERIOD, hallPosition, placeAt, constrainVisitor, addModelSpotlight } from './hallway.js';
import { fetchArtworksForPeriod, applyCuration, wait } from './api.js';
import { PERIODS } from './periods.js';
import { findModel, showModel, addRequiredModels, updateModelLoading } from './models.js';
import { setupEnvironment, updateEnvironment } from './environment.js';
import { buildTimeline } from './timeline.js';
import { setupMusic } from './music.js';
import { setupMobile, updateMobile, isTouch, isNarrow, joystick } from './mobile.js'; // phones and tablets

// SCENE
const scene = new THREE.Scene();
scene.background = new THREE.Color();
// FOG fades far-away things into the background colour. It hides the edge of
// the world and makes distance feel real. Fog(colour, nearDistance, farDistance)
scene.fog = new THREE.Fog(0xffffff, 20, 80);

// CAMERA: the visitor's eyes, at head height.
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 1.6, 0);

// RENDERER
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

// LIGHTS
// A HemisphereLight is a softer, more natural "fill" light than AmbientLight:
// light from above is sky-blue, light from below is earth-brown (bounced off
// the ground). It's dimmer than before so the sun's shadows can show.
scene.add(new THREE.HemisphereLight(0xdfe9f5, 0x6b5a45, 1.3));
const sun = new THREE.DirectionalLight(0xfff1dc, 1.8); // warm sunlight
sun.position.set(6, 24, 9); // (environment.js moves it along with you)
scene.add(sun);

// THE HALLWAY: one section per era. "sections" remembers where each starts and ends.
const sections = buildHallway(scene, PERIODS);

// SHADOWS, SKY AND WIND (see environment.js). Must come AFTER the hallway is built.
setupEnvironment(scene, renderer, sun, camera, sections);

// PHONES: lighter shadows. A 1024 shadow picture has a quarter of the pixels
// of 2048, and plain PCF skips the extra blurring of PCFSoft. Shadows look a
// little sharper-edged, but the phone stays cool and smooth.
if (isTouch) {
  sun.shadow.mapSize.set(1024, 1024);
  renderer.shadowMap.type = THREE.PCFShadowMap;
}

// ARTWORK: ask the museum for each era's art, one era at a time, starting
// with the first. The hallway is already visible while this runs, and each
// piece appears as soon as its image arrives.
async function loadAllArt() {
  for (const section of sections) {
    try {
      const found = await fetchArtworksForPeriod(section.period, PIECES_PER_PERIOD);
      // Apply your include / exclude choices from periods.js.
      const curated = await applyCuration(section.period, found, PIECES_PER_PERIOD);
      // Make sure any 3D models you assigned to this era are included.
      const artworks = await addRequiredModels(section.period, curated, PIECES_PER_PERIOD);
      console.log(`${section.period.name}: found ${artworks.length} artworks`, artworks);

      artworks.forEach((art, i) => {
        const model = findModel(art.accession);
        if (model) {
          // In the round garden, a spot lives inside its own turned group (slot.parent).
          showModel(section.slots[i].parent ?? scene, section.slots[i], art, model); // a 3D model takes this spot
          addModelSpotlight(section.slots[i]);              // with a gallery lamp above it
        } else {
          showArtwork(section.slots[i], art);             // otherwise, show the image
        }
      });
    } catch (error) {
      console.error(`Could not load art for ${section.period.name}`, error);
    }
    await wait(500); // a short pause between eras, to be polite to the museum
  }
}
loadAllArt(); // no await here: we start it and let the page carry on
setupMusic(); // the Spotify player in the top-right corner (see music.js)

// CONTROLS
// The mouse is never captured: drag on the 3D view to look around, and the
// cursor is free for the timeline, other tabs and other apps. No Esc needed.
const controls = new DragLookControls(camera, renderer.domElement);
const startScreen = document.getElementById('start');
startScreen.addEventListener('click', () => controls.lock());
controls.addEventListener('lock', () => (startScreen.style.display = 'none'));

const keys = {};
window.addEventListener('keydown', (e) => (keys[e.code] = true));
window.addEventListener('keyup', (e) => (keys[e.code] = false));
const SPEED = 4;

// ---------- INFO PANEL ----------
// A Raycaster shoots an invisible laser out of the camera and tells us
// which objects it hits, nearest first. We aim it at the centre of the
// screen (the crosshair) to find the artwork you're looking at.
const raycaster = new THREE.Raycaster();
raycaster.far = 5; // only "see" artworks within 5 units
const screenCentre = new THREE.Vector2(0, 0); // (0, 0) = middle of the screen

const infoPanel = document.getElementById('info');
let lookedAtArt = null;  // the artwork currently shown in the panel
let lookedAtMesh = null; // the 3D object the crosshair is on (used by inspect mode)

// Put text into an element by its id, and hide the element if there's no text
// (so an artwork without a location doesn't leave an empty line).
function setText(id, text) {
  const element = document.getElementById(id);
  element.textContent = text || '';
  element.style.display = text ? '' : 'none';
}

function updateInfoPanel() {
  raycaster.setFromCamera(screenCentre, camera);
  // Only test visible artworks (ones whose image has loaded).
  const hits = raycaster.intersectObjects(artMeshes.filter((m) => m.visible));
  lookedAtMesh = hits.length > 0 ? hits[0].object : null;
  const art = lookedAtMesh ? lookedAtMesh.userData.art : null;

  if (art === lookedAtArt) return; // nothing changed, so don't touch the page
  lookedAtArt = art;

  if (!art) {
    infoPanel.style.display = 'none';
    return;
  }
  // textContent (not innerHTML) puts text on the page safely: even if a museum's
  // text contained HTML code, it would be shown as plain text, not run.
  setText('info-title', art.title);
  setText('info-artist', art.artist);
  // "Time period • Material": the date and dynasty, then the material as a link.
  setText('info-period', [art.date, art.period].filter(Boolean).join(' · '));
  const material = document.getElementById('info-material');
  material.textContent = art.technique || 'View on museum site';
  material.href = art.pageUrl;
  setText('info-location', art.location);
  const desc = art.description || 'No description available.';
  setText('info-desc', desc); // the whole description: its box scrolls if it's long
  document.getElementById('info-desc-box').scrollTop = 0; // start at the top
  // "Did you know?" only appears when the museum has a fact for this piece.
  setText('info-fact', art.didYouKnow);
  document.getElementById('info-fact-box').style.display = art.didYouKnow ? 'block' : 'none';
  // Only 3D models can be inspected, so only show the F hint for them.
  document.getElementById('info-inspect').style.display =
    lookedAtMesh.userData.pivot ? 'inline' : 'none';
  infoPanel.style.display = 'block';
}

// ---------- KEEPING THE TEXT OFF THE ARTWORK ----------
// Every frame, work out WHERE the artwork is on the screen, then put the two
// text columns in the free space beside it.
//  1. Box3 = an invisible box around the artwork in the 3D world.
//  2. .project(camera) turns each of its 8 corners into a screen position
//     from -1 to 1 ("normalised device coordinates"), which we turn into pixels.
//  3. The smallest rectangle around those 8 points is the artwork on screen.
const leftColumn = document.getElementById('info-left');
const rightColumn = document.getElementById('info-right');
const artBox = new THREE.Box3();
const corner = new THREE.Vector3();
const GAP = 24;          // space between the artwork and the text, in pixels
const EDGE = 16;         // space from the edge of the screen
const MIN_WIDTH = 240;   // a column narrower than this is too squashed to read
const MAX_WIDTH = 400;
const BOTTOM = 96;       // keep clear of the timeline
const TOP = 64;          // keep clear of the era label (top-left)

function artworkOnScreen(object) {
  artBox.setFromObject(object);
  const w = window.innerWidth, h = window.innerHeight;
  let left = w, right = 0, top = h, bottom = 0;
  for (let i = 0; i < 8; i++) {
    // i & 1, i & 2, i & 4 pick min or max for x, y, z: all 8 combinations.
    corner.set(i & 1 ? artBox.max.x : artBox.min.x,
               i & 2 ? artBox.max.y : artBox.min.y,
               i & 4 ? artBox.max.z : artBox.min.z).project(camera);
    if (corner.z > 1) return { left: 0, right: w, top: 0, bottom: h }; // a corner is behind you: it fills the view
    const x = (corner.x + 1) / 2 * w, y = (1 - corner.y) / 2 * h;
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  return { left: Math.max(0, left), right: Math.min(w, right), top: Math.max(0, top), bottom: Math.min(h, bottom) };
}

// Put a column at x, with a width, centred beside the artwork (but on screen).
function placeColumn(column, x, width, rect, below = null) {
  const h = window.innerHeight;
  column.style.left = `${x}px`;
  column.style.width = `${width}px`;
  column.style.maxHeight = `${h - TOP - BOTTOM}px`;
  const height = column.offsetHeight; // measured AFTER setting the width
  const centre = (rect.top + rect.bottom) / 2;
  let top = below ?? centre - height / 2;
  top = Math.max(TOP, Math.min(top, h - BOTTOM - height));
  column.style.top = `${top}px`;
  return top + height; // where this column ends (for stacking another under it)
}

let usedCardLayout = false;
function layoutInfoPanel() {
  if (!lookedAtMesh || infoPanel.style.display === 'none') return;
  // SMALL SCREENS: there's no room beside the art, so mobile.js shows the
  // text as a card at the top instead. We just wipe the positions this
  // function wrote on a bigger screen (in case the phone was just turned).
  if (isNarrow()) {
    if (!usedCardLayout) {
      for (const el of [leftColumn, rightColumn, document.getElementById('info-desc-box')]) {
        el.style.left = el.style.top = el.style.width = el.style.maxHeight = '';
      }
      infoPanel.classList.remove('docked');
      usedCardLayout = true;
    }
    return;
  }
  usedCardLayout = false;
  const target = lookedAtMesh.userData.pivot ?? lookedAtMesh; // the whole model, or the painting
  const rect = artworkOnScreen(target);
  const w = window.innerWidth;
  const leftSpace = rect.left - GAP - EDGE;        // free pixels left of the artwork
  const rightSpace = w - rect.right - GAP - EDGE;  // free pixels right of it
  const fit = (space) => Math.min(MAX_WIDTH, space);
  const descBox = document.getElementById('info-desc-box');
  descBox.style.maxHeight = ''; // let the column decide

  infoPanel.classList.remove('docked');
  if (leftSpace >= MIN_WIDTH && rightSpace >= MIN_WIDTH) {
    // Room on BOTH sides: title + fun fact on the left, description on the right.
    placeColumn(leftColumn, rect.left - GAP - fit(leftSpace), fit(leftSpace), rect);
    placeColumn(rightColumn, rect.right + GAP, fit(rightSpace), rect);
  } else if (Math.max(leftSpace, rightSpace) >= MIN_WIDTH) {
    // Room on ONE side only: stack everything in that side's free space.
    const onLeft = leftSpace >= rightSpace;
    const width = fit(onLeft ? leftSpace : rightSpace);
    const x = onLeft ? rect.left - GAP - width : rect.right + GAP;
    const space = onLeft ? leftSpace : rightSpace;
    if (space >= 2 * MIN_WIDTH + GAP) {
      // Wide enough for two columns side by side.
      const half = (Math.min(2 * MAX_WIDTH + GAP, space) - GAP) / 2;
      const start = onLeft ? rect.left - GAP - (2 * half + GAP) : rect.right + GAP;
      placeColumn(leftColumn, start, half, rect);
      placeColumn(rightColumn, start + half + GAP, half, rect);
    } else {
      // One column: the description goes underneath, and scrolls if needed.
      const end = placeColumn(leftColumn, x, width, rect, TOP);
      descBox.style.maxHeight = `${Math.max(80, window.innerHeight - BOTTOM - end - GAP - 28)}px`;
      placeColumn(rightColumn, x, width, rect, end + 16);
    }
  } else {
    // The artwork fills the screen: there's no free space anywhere, so the text
    // docks to the left edge and turns see-through. Step back to see it clearly.
    infoPanel.classList.add('docked');
    const end = placeColumn(leftColumn, EDGE, MAX_WIDTH - 60, rect, TOP);
    descBox.style.maxHeight = `${Math.max(80, window.innerHeight - BOTTOM - end - GAP - 28)}px`;
    placeColumn(rightColumn, EDGE, MAX_WIDTH - 60, rect, end + 16);
  }
}

// ---------- INSPECT MODE ----------
// Press F while looking at a 3D model: YOU stay still and the MODEL floats up
// in front of you, so you can handle it like an object in your hands:
//   drag            spin it (left/right) and tip it (up/down)
//   right-drag      slide it around (two-finger drag on a trackpad)
//   scroll          bring it closer or push it away
//   F or Esc        it glides back onto its stand
//
// How: we put the model inside a "turntable" group whose middle is the
// model's middle. Turning the turntable turns the model around its own
// centre (not around its feet). scene.attach() / parent.attach() move an
// object to a new parent WITHOUT it jumping: three.js works out the new
// local position so it stays in the same place in the world.
const inspectHint = document.getElementById('inspect-hint');
let inspecting = false;
let held = null;                 // the model being inspected and how to put it back
const turntable = new THREE.Group();
scene.add(turntable);
const INSPECT_SPEED = 0.008;     // radians turned per pixel dragged
const GLIDE_IN = 0.6;            // seconds to float up to you / back to the stand
const tmpVec = new THREE.Vector3();

// The layer number for "the thing in your hands" (see renderFrame below).
const HELD_LAYER = 1;

// Put every part of an object on ONE layer only (layers.set), or back on layer 0.
function setLayer(object, layer) {
  object.traverse((child) => child.layers.set(layer));
}

function startInspecting(mesh) {
  // Climb up from the mesh you looked at to the whole artwork: the child of
  // the pivot that holds it. The commode table is a DIFFERENT child of the
  // pivot, so it stays on the floor; you only pick up the artwork.
  let pivot = mesh;
  while (pivot.parent && pivot.parent !== mesh.userData.pivot) pivot = pivot.parent;

  inspecting = true;
  controls.unlock(); // dragging now turns the model instead of your head

  // Measure the model to find its middle and size.
  const box = new THREE.Box3().setFromObject(pivot);
  const centre = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3()).length(); // corner-to-corner

  // Remember EXACTLY where it lived, so it can go back.
  held = {
    pivot,
    parent: pivot.parent,
    position: pivot.position.clone(),
    quaternion: pivot.quaternion.clone(),
    home: centre.clone(),                // where its middle was in the world
    distance: THREE.MathUtils.clamp(size * 1.1 + 0.3, 0.8, 4),
    returning: false,
    t: 0,
  };
  // Put the turntable at the model's middle, unturned, and move the model onto it.
  turntable.position.copy(centre);
  turntable.quaternion.identity();
  turntable.attach(pivot);

  // Move the held artwork onto its own layer so renderFrame can draw it LAST,
  // on top of everything. Lights must see that layer too, or it would go dark.
  setLayer(pivot, HELD_LAYER);
  scene.traverse((child) => { if (child.isLight) child.layers.enable(HELD_LAYER); });

  inspectHint.style.display = 'block';
  infoPanel.style.display = 'block'; // keep the artwork's info visible
}

function stopInspecting() {
  if (!held || held.returning) return;
  held.returning = true; // the animation loop glides it home, then finishes
  held.t = 0;
  held.from = turntable.position.clone();
  held.fromTurn = turntable.quaternion.clone();
  inspectHint.style.display = 'none';
}

// Where the model floats: straight ahead of your eyes, `distance` away.
function inFront(distance) {
  return camera.getWorldDirection(tmpVec).multiplyScalar(distance).add(camera.position);
}

// Called every frame while inspecting.
function updateInspecting(delta) {
  held.t = Math.min(held.t + delta / GLIDE_IN, 1);
  const ease = THREE.MathUtils.smoothstep(held.t, 0, 1);
  if (!held.returning) {
    // Floating up to you, then staying put (dragging changes held.offset).
    if (held.t < 1) turntable.position.lerpVectors(held.home, inFront(held.distance), ease);
    return;
  }
  // Gliding home: back to its old spot, and turned back to how it was
  // (slerp = the in-between of two rotations, like lerp for turns).
  turntable.position.lerpVectors(held.from, held.home, ease);
  turntable.quaternion.slerpQuaternions(held.fromTurn, new THREE.Quaternion(), ease);
  if (held.t === 1) {
    // Home: give the model back to its old parent, exactly as it was.
    setLayer(held.pivot, 0); // back to the normal layer: walls can hide it again
    held.parent.add(held.pivot);
    held.pivot.position.copy(held.position);
    held.pivot.quaternion.copy(held.quaternion);
    held = null;
    inspecting = false;
    controls.lock(); // back to walking
  }
}

// Mouse and finger handling while inspecting.
//   mouse:   left-drag spins, right-drag slides
//   fingers: one finger spins, two fingers slide (move together) and
//            zoom (pinch apart = closer, pinch together = further)
// Each finger on the screen is a separate "pointer" with its own id, so we
// keep a Map of where every pointer is right now.
const canvas = renderer.domElement;
const pointers = new Map(); // pointerId -> { x, y, button }
canvas.addEventListener('contextmenu', (e) => { if (inspecting) e.preventDefault(); }); // no right-click menu
canvas.addEventListener('pointerdown', (e) => {
  if (!inspecting || !held || held.returning) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button });
  canvas.setPointerCapture(e.pointerId);
});
const forget = (e) => pointers.delete(e.pointerId);
canvas.addEventListener('pointerup', forget);
canvas.addEventListener('pointercancel', forget);

// Spin the model (dx, dy = pixels dragged).
function spinHeld(dx, dy) {
  const up = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  // Spin around the up-down line, and tip around the line pointing to your right.
  // rotateOnWorldAxis turns it around a direction in the WORLD, so "left"
  // always means your left, however the model is already turned.
  turntable.rotateOnWorldAxis(up, dx * INSPECT_SPEED);
  turntable.rotateOnWorldAxis(right, dy * INSPECT_SPEED);
}
// Slide it in the flat plane facing you. Further away = bigger moves.
function slideHeld(dx, dy) {
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
  const scale = held.distance * 0.0015;
  turntable.position.addScaledVector(right, dx * scale);
  turntable.position.addScaledVector(camUp, -dy * scale);
}
// Move it along the line from your eyes: factor < 1 brings it closer.
function zoomHeld(factor) {
  const toModel = turntable.position.clone().sub(camera.position);
  const d = THREE.MathUtils.clamp(toModel.length() * factor, 0.4, 6);
  turntable.position.copy(camera.position).add(toModel.setLength(d));
}

canvas.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p || !held || held.returning) return;
  if (pointers.size === 2) {
    // TWO FINGERS: compare the gap and the middle point before and after this move.
    const [a, b] = [...pointers.values()];
    const gapBefore = Math.hypot(a.x - b.x, a.y - b.y);
    const midX = (a.x + b.x) / 2, midY = (a.y + b.y) / 2;
    p.x = e.clientX; p.y = e.clientY;      // this finger's new spot
    const gapAfter = Math.hypot(a.x - b.x, a.y - b.y);
    slideHeld((a.x + b.x) / 2 - midX, (a.y + b.y) / 2 - midY);
    if (gapBefore > 0 && gapAfter > 0) zoomHeld(gapBefore / gapAfter); // fingers apart = closer
    return;
  }
  // ONE pointer: a mouse button or a single finger.
  const dx = e.clientX - p.x, dy = e.clientY - p.y; // measured ourselves: iPhones give movementX = 0
  p.x = e.clientX; p.y = e.clientY;
  if (p.button === 0) spinHeld(dx, dy);
  else if (p.button === 2) slideHeld(dx, dy);
});
canvas.addEventListener('wheel', (e) => {
  if (!inspecting || !held || held.returning) return;
  e.preventDefault();
  zoomHeld(1 + e.deltaY * 0.001); // scrolling up brings it closer
}, { passive: false });

// F (or the "Inspect in 3D" / "Done" buttons on a phone) picks up or puts back a model.
function toggleInspect() {
  if (inspecting) stopInspecting();
  else if (controls.isLocked && lookedAtMesh?.userData.pivot) {
    startInspecting(lookedAtMesh);
  }
}
// E (or the "Museum page" button) opens the artwork's museum web page in a new tab.
function openMuseumPage() {
  if (lookedAtArt?.pageUrl) window.open(lookedAtArt.pageUrl, '_blank');
}
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyF') toggleInspect();
  if (e.code === 'Escape' && inspecting) stopInspecting();
  if (e.code === 'KeyE') openMuseumPage();
});

// PHONES AND TABLETS: the joystick, tap buttons, info card and timeline
// scrolling (see mobile.js). The buttons do the same as the F and E keys.
setupMobile({
  controls,
  onInspect: toggleInspect,
  onMuseum: openMuseumPage,
  onDone: () => { if (inspecting) stopInspecting(); },
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Which era is the visitor standing in? Find the section whose start and
// end surround the camera's z position.
// In the round garden your real z isn't your place in history, so we ask
// hallway.js to translate your position into "hallway z" (see garden.js).
function currentSection() {
  const z = hallPosition(camera.position);
  return sections.find((s) => z <= s.zStart && z > s.zEnd) ?? sections[0];
}

// The era label in the corner.
const eraLabel = document.getElementById('era');
let shownPeriodId = null;

// ---------- TIMELINE: jump between eras ----------
// A jump doesn't teleport you: it GLIDES you there in 1 second, so you see
// the eras rush past. A glide remembers where it started, where it's going,
// and how long it has been running.
const GLIDE_SECONDS = 1;
let glide = null; // null = not gliding right now

function jumpToEra(index) {
  if (inspecting) return;                           // not while inspecting a model
  index = THREE.MathUtils.clamp(index, 0, sections.length - 1);
  // Just inside the era's entrance. placeAt turns a hallway z into a real
  // spot, and which way to face (down the hall, or along the garden path).
  const target = placeAt(sections[index].zStart - 1.5);
  glide = {
    fromX: camera.position.x, fromZ: camera.position.z,
    toX: target.x, toZ: target.z,
    time: 0,
  };
  camera.rotation.set(0, target.yaw, 0);            // face the way you'll walk
  if (!controls.isLocked) controls.lock();          // clicking the timeline also resumes walking
}

// Build the timeline bar. Clicking a stop calls jumpToEra with its number.
const highlightEra = buildTimeline(sections, jumpToEra);

// ← and → arrow keys: previous / next era.
window.addEventListener('keydown', (e) => {
  if (!controls.isLocked) return; // only while walking
  const here = sections.indexOf(currentSection());
  if (e.code === 'ArrowRight') jumpToEra(here + 1);
  if (e.code === 'ArrowLeft') jumpToEra(here - 1);
});

// Called every frame while a glide is running.
function updateGlide(delta) {
  glide.time += delta;
  const t = Math.min(glide.time / GLIDE_SECONDS, 1); // 0 at the start ... 1 at the end
  // "Ease in-out": start slowly, speed up, slow down at the end, instead of
  // a sudden start and stop. smoothstep turns a straight 0-to-1 into an S-curve.
  const eased = THREE.MathUtils.smoothstep(t, 0, 1);
  camera.position.z = THREE.MathUtils.lerp(glide.fromZ, glide.toZ, eased);
  camera.position.x = THREE.MathUtils.lerp(glide.fromX, glide.toX, eased);
  if (t === 1) glide = null; // arrived
}

// When the era changes, the sky and fog colours glide to the new era's colours
// instead of snapping. lerp = "linear interpolation" = move part of the way there.
const targetSky = new THREE.Color();

// DRAWING A FRAME
// Normally one render draws everything. While you hold an artwork we draw
// in TWO passes, the way games draw the sword in your hand:
//   1. the world (layer 0) as usual;
//   2. clear the DEPTH buffer, then draw only the held artwork (layer 1).
// The depth buffer is how the GPU remembers "what is closest" at each pixel,
// so a wall in front of the model normally hides it. Wiping that memory
// before pass 2 means nothing in the world can cover the model, so it can
// never look like it is inside a wall, however you spin, slide or zoom it.
function renderFrame() {
  if (!inspecting) {
    renderer.render(scene, camera);
    return;
  }
  camera.layers.set(0);                 // pass 1: the world
  renderer.render(scene, camera);
  renderer.autoClear = false;           // keep pass 1's picture
  renderer.clearDepth();                // forget what was "in front"
  const sky = scene.background;
  scene.background = null;              // don't paint the sky over pass 1
  camera.layers.set(HELD_LAYER);        // pass 2: just the artwork
  renderer.render(scene, camera);
  scene.background = sky;
  renderer.autoClear = true;
  camera.layers.set(0);
}

// ANIMATION LOOP
let lastTime = performance.now();
function animate() {
  const now = performance.now();
  const delta = (now - lastTime) / 1000;
  lastTime = now;

  if (inspecting) {
    updateEnvironment(now / 1000, currentSection().period.look, hallPosition(camera.position)); // sky, shadows, wind, dusk
    updateInspecting(delta); // the model floats to you, or glides home
    if (held) layoutInfoPanel(); // the model moves on screen, so keep the text beside it
    updateMobile({ art: lookedAtArt, canInspect: true, inspecting: true }); // show "Done"
    renderFrame();
    requestAnimationFrame(animate);
    return; // skip walking, the era check and the info panel while inspecting
  }

  if (glide) {
    updateGlide(delta);       // gliding to another era: the keys are ignored until we arrive
  } else if (controls.isLocked) {
    const step = SPEED * delta;
    if (keys['KeyW']) controls.moveForward(step);
    if (keys['KeyS']) controls.moveForward(-step);
    if (keys['KeyD']) controls.moveRight(step);
    if (keys['KeyA']) controls.moveRight(-step);
    // The joystick: how far it's pushed (0 to 1) sets the speed.
    if (joystick.forward) controls.moveForward(step * joystick.forward);
    if (joystick.right) controls.moveRight(step * joystick.right);
  }

  const section = currentSection();
  const look = section.period.look;

  // Keep the visitor where they may walk: between the walls, through the
  // moon gates' circles, and on the garden's paths (see hallway.js).
  if (!glide) constrainVisitor(camera.position, look);

  // Update the label only when the era actually changes (not 60 times a second).
  if (section.period.id !== shownPeriodId) {
    shownPeriodId = section.period.id;
    eraLabel.textContent = `${section.period.name} · ${section.period.years}`;
    highlightEra(section.period.id); // light up this era on the timeline
    targetSky.set(look.sky);
    scene.fog.near = look.fogNear;
    scene.fog.far = look.fogFar;
  }
  // Glide 3% of the way to the target colour each frame.
  scene.background.lerp(targetSky, 0.03);
  scene.fog.color.copy(scene.background); // fog matches the sky, so it blends in

  // Sky, shadows, wind and dusk (see environment.js). It comes AFTER the
  // fog line above, because at dusk it tints the fog orange.
  updateEnvironment(now / 1000, look, hallPosition(camera.position));

  // Start loading any 3D models that are now close by (see models.js).
  updateModelLoading(camera);

  updateInfoPanel();
  layoutInfoPanel();
  updateMobile({ art: lookedAtArt, canInspect: !!lookedAtMesh?.userData.pivot, inspecting: false });
  renderFrame();
  requestAnimationFrame(animate);
}
animate();
