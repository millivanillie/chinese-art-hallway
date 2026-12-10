// environment.js: the things that make the world feel ALIVE and REAL,
// rather than the things you walk past:
//   1. SHADOWS  the sun casts real shadows from pillars, eaves and trees
//   2. SKY      a dome with a colour gradient and slowly drifting clouds
//   9. WIND     lanterns sway and trees rustle (see siheyuan.js and trees.js)
//  10. DUSK     walking through the courtyard eras, day slowly turns to dusk
//               and the lanterns light up; the indoor eras fade back to day
//
// main.js calls setupEnvironment() once at the start, and
// updateEnvironment() once every frame.
import * as THREE from 'three';
import { updateSiheyuan, lanternPositions, setLanternGlow } from './siheyuan.js';
import { updateTrees } from './trees.js';
import { updateGarden, GARDEN_ERAS } from './garden.js';
import { updateEarly, torchPositions, torchFlicker } from './early.js';
import { spotlights } from './hallway.js';

// ---------- 1. SHADOWS ----------
// Shadows need THREE switches:
//   renderer.shadowMap.enabled  "I'm willing to do the extra work"
//   light.castShadow            "this light makes shadows"
//   mesh.castShadow / mesh.receiveShadow   "this object blocks light / shows shadows"
//
// How it works: the renderer secretly draws the scene a second time FROM THE
// SUN'S POINT OF VIEW, into a picture called the SHADOW MAP. It only stores how
// far away the nearest thing is in each direction. Later, for every pixel, it
// asks: "is something closer to the sun than me?" If yes, that pixel is in shadow.
//
// The sun's "camera" can only cover a limited box. Our hallway is ~200 units
// long, so instead of one huge blurry box we use a small sharp one that
// FOLLOWS the visitor, like a spotlight on stage.
// Where the sun sits, relative to you: high at midday, low and far at dusk.
// (It stays far away so even 24-unit trees are inside the shadow box.)
const SUN_MIDDAY = new THREE.Vector3(6, 24, 9);
const SUN_DUSK = new THREE.Vector3(32, 12, 16);
const SHADOW_BOX = 16;                          // the box reaches 16 units each way

let sun, renderer, camera, scene, sky, hemi;
let duskStartZ = 0, duskEndZ = 0;

export function setupEnvironment(theScene, theRenderer, theSun, theCamera, sections) {
  scene = theScene; renderer = theRenderer; sun = theSun; camera = theCamera;
  // Find the HemisphereLight main.js made, so dusk can dim it.
  scene.traverse((o) => { if (o.isHemisphereLight) hemi = o; });

  // DUSK runs from the start of the FIRST full-courtyard era to the end of the
  // LAST one, NOT counting the garden eras (Millie, Dec 10: daytime in the
  // garden). With today's eras: Three Kingdoms & Six Dynasties to Tang, then
  // it fades back to daylight over FADE_BACK units as you enter the garden.
  const courtyards = sections.filter((s) =>
    s.period.look.style === 'siheyuan' && !GARDEN_ERAS.includes(s.period.id));
  if (courtyards.length > 0) {
    duskStartZ = courtyards[0].zStart;
    duskEndZ = courtyards[courtyards.length - 1].zEnd;
  }
  makeLanternLights();
  makeGallerySpots();

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap; // soft (blurred) shadow edges

  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);  // shadow picture size: bigger = sharper, slower
  const box = sun.shadow.camera;       // an OrthographicCamera (no perspective)
  box.left = box.bottom = -SHADOW_BOX;
  box.right = box.top = SHADOW_BOX;
  box.near = 1;
  box.far = 110;
  // "Bias" nudges the test a tiny bit, to stop surfaces shadowing THEMSELVES
  // (that bug looks like stripes, and is called "shadow acne").
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  // A light points at its .target. The target must be in the scene to move.
  scene.add(sun.target);

  sky = makeSky();
  scene.add(sky);

  applyShadowFlags();
}

// Walk through every object in the scene (traverse) and turn shadows on.
// Some things shouldn't cast shadows: the sky, flat ground, leaves on the
// floor. Those set userData.noCastShadow = true when they're made.
function applyShadowFlags() {
  scene.traverse((object) => {
    if (!object.isMesh || object.userData.shadowsSet) return;
    object.castShadow = !object.userData.noCastShadow && object !== sky;
    object.receiveShadow = object !== sky;
    object.userData.shadowsSet = true; // so we don't redo it every time
  });
}

// ---------- 2. SKY ----------
// A giant ball around the visitor, drawn from the INSIDE (BackSide).
// Its colours come from a SHADER: a tiny program that runs on the graphics
// card for every pixel. The pixel's direction tells us how high up we're looking:
//   at the horizon  -> the era's sky colour (the same as the fog, so it blends)
//   straight up     -> a deeper blue
// Clouds come from "noise": smooth random patterns, layered at different sizes
// (called fBm, "fractal Brownian motion"), and moved a little every frame.
const skyVertexShader = /* glsl */ `
  varying vec3 vDirection;
  void main() {
    vDirection = normalize(position); // which way this point of the ball faces
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const skyFragmentShader = /* glsl */ `
  uniform vec3 horizonColor;
  uniform float time;
  uniform float outdoors; // 1 = open sky, 0 = an indoor era (plain colour, no clouds)
  uniform float dusk;     // 0 = midday, 1 = dusk
  varying vec3 vDirection;

  // A quick random number from a 2D position.
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  // Smooth noise: random values at grid corners, blended in between.
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
               mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  // Add 5 layers of noise, each half the size and half as strong.
  float fbm(vec2 p) {
    float total = 0.0, strength = 0.5;
    for (int i = 0; i < 5; i++) { total += noise(p) * strength; p *= 2.03; strength *= 0.5; }
    return total;
  }

  void main() {
    vec3 dir = normalize(vDirection);
    float up = max(dir.y, 0.0); // 0 at the horizon, 1 straight up

    // Gradient: horizon colour fading into a deeper blue overhead.
    vec3 zenith = horizonColor * vec3(0.45, 0.62, 0.95) + vec3(0.02, 0.05, 0.15);
    zenith = mix(zenith, vec3(0.06, 0.07, 0.22), dusk); // deep evening blue overhead
    vec3 color = mix(horizonColor, zenith, pow(up, 0.5) * outdoors);

    // Clouds: project the direction onto a flat "ceiling" of clouds high above.
    vec2 cloudPos = dir.xz / (dir.y + 0.15) * 1.5 + vec2(time * 0.01, time * 0.004);
    float c = fbm(cloudPos);
    c = smoothstep(0.45, 0.8, c);           // only the thicker parts become clouds
    c *= smoothstep(0.02, 0.25, up);        // fade clouds out near the horizon (into the haze)
    vec3 cloudColor = mix(vec3(1.0), horizonColor, 0.25);
    cloudColor = mix(cloudColor, vec3(0.95, 0.55, 0.5), dusk); // clouds lit pink from below
    color = mix(color, cloudColor, c * 0.85 * outdoors);

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function makeSky() {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      horizonColor: { value: scene.fog.color }, // the SAME Color object as the fog, so they always match
      time: { value: 0 },
      outdoors: { value: 1 },
      dusk: { value: 0 },
    },
    vertexShader: skyVertexShader,
    fragmentShader: skyFragmentShader,
    side: THREE.BackSide, // we're inside the ball, so draw its inside
    depthWrite: false,    // it's infinitely far away: never hide anything behind it
    fog: false,           // fog would turn the whole sky one colour
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), material);
  mesh.renderOrder = -1;          // draw it first, before everything else
  mesh.frustumCulled = false;
  return mesh;
}

// ---------- 10. DUSK and LANTERN LIGHTS ----------
// Every light makes EVERY material do more maths for every pixel, so 100+
// lantern lights would be far too slow. Instead we make a small pool of 6
// PointLights (light spreading out in all directions from a point, like a
// bulb) and, every frame, move them to the 6 lanterns nearest to you.
// Far-away lanterns still GLOW (emissive), you just can't tell they're not lighting anything.
const LANTERN_LIGHTS = 6;
const lanternLights = [];
function makeLanternLights() {
  for (let i = 0; i < LANTERN_LIGHTS; i++) {
    // PointLight(colour, intensity, distance it reaches, decay = how fast it fades)
    const light = new THREE.PointLight(0xff9a4a, 0, 5, 1.5);
    scene.add(light);
    lanternLights.push(light);
  }
}

const DUSK_HORIZON = new THREE.Color(0xf0a070); // peach-orange glow near the horizon
const MIDDAY_SUN = new THREE.Color(0xfff1dc);
const DUSK_SUN = new THREE.Color(0xff8a40);
const DAY_HEMI = new THREE.Color(0xdfe9f5);
const DUSK_HEMI = new THREE.Color(0x7a6a9a);     // purple-blue evening light

// How far into dusk are we at this z position? 0 = midday ... 1 = dusk.
// smoothstep makes the change ease in and out instead of a straight line.
const FADE_BACK = 10; // units after the last courtyard to fade back to daylight (into the garden)
function duskAmount(z) {
  if (z > duskStartZ) return 0;                                  // before the courtyards
  if (z > duskEndZ) {                                            // inside them: getting later
    return THREE.MathUtils.smoothstep(duskStartZ - z, 0, duskStartZ - duskEndZ);
  }
  return 1 - THREE.MathUtils.smoothstep(duskEndZ - z, 0, FADE_BACK); // the garden and after: back to day
}

const lanternOrder = [];
function updateDusk(d, time) {
  // Sky and fog: mix the era's colour with the dusk colour.
  // (scene.background is the era's colour that main.js glides between.)
  scene.fog.color.copy(scene.background).lerp(DUSK_HORIZON, d * 0.75);
  sky.material.uniforms.dusk.value = d;

  // The sun gets lower, more orange and weaker; the sky light dims and turns purple.
  sun.color.copy(MIDDAY_SUN).lerp(DUSK_SUN, d);
  sun.intensity = 1.8 - d * 1.2;
  if (hemi) {
    hemi.color.copy(DAY_HEMI).lerp(DUSK_HEMI, d);
    hemi.intensity = 1.3 - d * 0.75;
  }

  // Lanterns glow brighter, and the 6 nearest light sources really light things up.
  // Torches (early.js) share the same 6 lights: they burn all day, flickering.
  setLanternGlow(d);
  lanternOrder.length = 0;
  if (d > 0.01) {
    for (const p of lanternPositions) {
      if (p.distanceToSquared(camera.position) < 400) lanternOrder.push({ p, strength: d * 3 }); // within 20 units
    }
  }
  torchPositions.forEach((p, i) => {
    if (p.distanceToSquared(camera.position) < 400) lanternOrder.push({ p, strength: 1.6 * torchFlicker(time, i) });
  });
  lanternOrder.sort((a, b) => a.p.distanceToSquared(camera.position) - b.p.distanceToSquared(camera.position));
  lanternLights.forEach((light, i) => {
    const source = lanternOrder[i];
    if (!source) { light.intensity = 0; return; }
    light.position.copy(source.p);
    light.intensity = source.strength;
  });
}

// ---------- GALLERY SPOTLIGHTS ----------
// Like the lanterns: only 6 real SpotLights, moved every frame to the lamps
// above the 6 pictures nearest to you (hallway.js makes the lamps).
// A SpotLight is a cone of light: `angle` is how wide the cone is, and
// `penumbra` softens its edge (0 = hard circle, 1 = very soft).
const GALLERY_SPOTS = 6;
const gallerySpots = [];
function makeGallerySpots() {
  for (let i = 0; i < GALLERY_SPOTS; i++) {
    const spot = new THREE.SpotLight(0xfff0d8, 0, 4.5, 0.55, 0.7, 1.2);
    scene.add(spot, spot.target); // the target is a point it aims at; it must be in the scene
    gallerySpots.push(spot);
  }
}
const spotOrder = [];
function updateGallerySpots() {
  spotOrder.length = 0;
  for (const s of spotlights) {
    // Where the lamp and picture are in the world (the garden's are inside
    // turned groups, so we ask three.js to work it out). They never move,
    // so we work it out once and remember it.
    if (!s.world) {
      s.world = s.lamp.getWorldPosition(new THREE.Vector3());
      s.aim = s.target.localToWorld(s.aimLocal.clone()); // the aim point, in the world
    }
    const dist = s.world.distanceToSquared(camera.position);
    if (dist < 225) spotOrder.push({ s, dist }); // within 15 units
  }
  spotOrder.sort((a, b) => a.dist - b.dist);
  gallerySpots.forEach((spot, i) => {
    const pick = spotOrder[i];
    if (!pick) { spot.intensity = 0; return; }
    spot.position.copy(pick.s.world);
    spot.target.position.copy(pick.s.aim);
    spot.intensity = 6;
  });
}

// ---------- EVERY FRAME ----------
let frame = 0;
const sunOffset = new THREE.Vector3();
//   hallZ: where you are in HISTORY ("hallway z", see garden.js). In the
//          straight hallway it's just your z; in the round garden it isn't.
let duskShown = 0;
export function updateEnvironment(time, look, hallZ) {
  // The sky ball and the sun's shadow box both travel with you.
  sky.position.copy(camera.position);
  // Ease toward the right amount of dusk instead of jumping (the garden's
  // entrance is where Five Dynasties meets the end of Ming, so a single step
  // there can change the time of day a lot).
  duskShown += (duskAmount(hallZ) - duskShown) * 0.05;
  const d = duskShown;
  sun.target.position.set(camera.position.x, 0, camera.position.z);
  sun.position.copy(sun.target.position).add(sunOffset.lerpVectors(SUN_MIDDAY, SUN_DUSK, d));
  updateDusk(d, time);
  updateGallerySpots();

  const u = sky.material.uniforms;
  u.time.value = time;
  // Indoor eras (no ground outside) fade to the old plain-colour "ceiling".
  const target = look.ground !== null ? 1 : 0;
  u.outdoors.value += (target - u.outdoors.value) * 0.03;

  // 9. Wind
  updateSiheyuan(time);
  updateTrees(time);
  updateGarden(time); // koi swimming
  updateEarly(time);  // torch flames flicker

  // 3D models arrive a while after the start, so every 2 seconds or so
  // we look for new objects that still need their shadow switches turned on.
  if (++frame % 120 === 0) applyShadowFlags();
}
