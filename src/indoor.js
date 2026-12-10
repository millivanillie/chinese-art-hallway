// indoor.js: turns the plain indoor eras (Qing, Republic of China, People's
// Republic) into real gallery rooms: a floor, skirting boards, wall panelling,
// a ceiling, and a bench, each in the style of its time.
//   Qing        an imperial hall: "golden brick" floor tiles (金砖, the polished
//               clay tiles of the Forbidden City), red walls with a dark lacquered
//               lower panel, and a painted coffered ceiling (藻井-style grid)
//   Republic    a 1920s–30s room: herringbone parquet floor, cream walls with
//               dark wood panelling, a moulded ceiling and a pendant lamp
//   PRC         a modern white gallery: pale polished floor, white walls, track
//               lighting, and a simple white bench
import * as THREE from 'three';

const WALL_HEIGHT = 4;

function canvasTexture(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- Floor textures (one drawing = 1 x 1 unit) ----------
const FLOORS = {
  // Big square dark-grey tiles, slightly different shades, thin joints.
  qing: () => canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#1f1f1e'; ctx.fillRect(0, 0, w, h);
    const n = 2; // 2 x 2 tiles per unit
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const g = 52 + Math.floor(Math.random() * 14);
      ctx.fillStyle = `rgb(${g}, ${g}, ${g - 3})`;
      ctx.fillRect(i * (w / n) + 2, j * (h / n) + 2, w / n - 4, h / n - 4);
      for (let k = 0; k < 80; k++) { // faint polish marks
        ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.04})`;
        ctx.fillRect(i * (w / n) + Math.random() * (w / n), j * (h / n) + Math.random() * (h / n), 8, 1);
      }
    }
  }),
  // Herringbone parquet: short planks laid in a zigzag.
  republic: () => canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#4a2e1a'; ctx.fillRect(0, 0, w, h);
    const L = 64, W = 16;
    for (let y = -L; y < h + L; y += W * 2) {
      for (let x = -L; x < w + L; x += L) {
        for (const flip of [0, 1]) {
          ctx.save();
          ctx.translate(x + (flip ? W : 0), y + (flip ? W : 0));
          ctx.rotate(flip ? -Math.PI / 4 : Math.PI / 4);
          const g = 90 + Math.floor(Math.random() * 40);
          ctx.fillStyle = `rgb(${g + 30}, ${g - 5}, ${g - 45})`;
          ctx.fillRect(0, 0, L - 2, W - 2);
          ctx.restore();
        }
      }
    }
  }),
  // Pale polished concrete with soft clouding.
  prc: () => canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#c9c6c0'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = `rgba(${Math.random() < 0.5 ? '120,118,112' : '240,238,234'},${Math.random() * 0.06})`;
      ctx.beginPath(); ctx.arc(Math.random() * w, Math.random() * h, 10 + Math.random() * 40, 0, Math.PI * 2); ctx.fill();
    }
  }),
};

// Qing ceiling: a grid of square coffers, each painted blue-green with a gold
// medallion in the middle, like palace ceilings.
function cofferTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#2b5a4e'; ctx.fillRect(0, 0, w, h);           // green frame
    ctx.fillStyle = '#1e3f6a'; ctx.fillRect(18, 18, w - 36, h - 36); // blue panel
    ctx.strokeStyle = '#d9b44a'; ctx.lineWidth = 5; ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.fillStyle = '#d9b44a';
    ctx.beginPath(); ctx.arc(w / 2, h / 2, 48, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b8322a';
    ctx.beginPath(); ctx.arc(w / 2, h / 2, 30, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d9b44a'; ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) { // little petal rays around the medallion
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(w / 2 + Math.cos(a) * 52, h / 2 + Math.sin(a) * 52);
      ctx.lineTo(w / 2 + Math.cos(a) * 80, h / 2 + Math.sin(a) * 80); ctx.stroke();
    }
  });
}

// Each era's palette.
const STYLES = {
  qing:     { wainscot: 0x3a1410, wainscotHeight: 0.9, trim: 0xc9a23a, skirting: 0x2a0f0b, ceiling: 'coffer', bench: 0x3a1c12 },
  republic: { wainscot: 0x4a2e1a, wainscotHeight: 1.0, trim: 0x3a2214, skirting: 0x2e1c10, ceiling: 0xf1ead8, bench: 0x5a3a22, lamp: true },
  prc:      { wainscot: null,     wainscotHeight: 0,   trim: null,     skirting: 0x9a9a96, ceiling: 0xf7f7f5, bench: 0xf2f2f0, tracks: true },
};

function plane(width, height, material) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  return m;
}

export function buildGalleryRoom(scene, period, zStart, zEnd, halfWidth) {
  const style = STYLES[period.id] ?? STYLES.prc;
  const length = zStart - zEnd;
  const centerZ = (zStart + zEnd) / 2;

  // FLOOR, laid just above the plain floor from hallway.js.
  const floorMap = (FLOORS[period.id] ?? FLOORS.prc)();
  floorMap.repeat.set(halfWidth * 2, length);
  const floor = plane(halfWidth * 2, length, new THREE.MeshStandardMaterial({
    map: floorMap,
    roughness: period.id === 'qing' ? 0.35 : 0.55, // polished tiles have a sheen
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.001, centerZ);
  floor.userData.noCastShadow = true;
  scene.add(floor);

  for (const side of [-1, 1]) {
    const face = -side * Math.PI / 2; // turned to face the middle of the room
    const x = side * (halfWidth - 0.004);
    // WAINSCOT: a panelled lower part of the wall, with a trim rail on top.
    if (style.wainscot !== null) {
      const panel = plane(length, style.wainscotHeight, new THREE.MeshStandardMaterial({ color: style.wainscot, roughness: 0.5 }));
      panel.rotation.y = face;
      panel.position.set(x, style.wainscotHeight / 2, centerZ);
      scene.add(panel);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, length), new THREE.MeshStandardMaterial({ color: style.trim, roughness: 0.4, metalness: period.id === 'qing' ? 0.6 : 0 }));
      rail.position.set(side * (halfWidth - 0.02), style.wainscotHeight, centerZ);
      scene.add(rail);
    }
    // SKIRTING BOARD along the floor, and a CORNICE (moulding) under the ceiling.
    const skirting = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, length), new THREE.MeshStandardMaterial({ color: style.skirting }));
    skirting.position.set(side * (halfWidth - 0.015), 0.07, centerZ);
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, length), new THREE.MeshStandardMaterial({ color: style.trim ?? style.ceiling }));
    cornice.position.set(side * (halfWidth - 0.06), WALL_HEIGHT - 0.06, centerZ);
    scene.add(skirting, cornice);
  }

  // CEILING. It doesn't cast shadows, so the sun still "lights" the room a little
  // (a cheat: real rooms are lit by windows and lamps).
  const ceilingMaterial = style.ceiling === 'coffer'
    ? new THREE.MeshStandardMaterial({ map: cofferTexture(), roughness: 0.8 })
    : new THREE.MeshStandardMaterial({ color: style.ceiling, roughness: 0.9 });
  // A ceiling faces DOWN, so the sky light can't reach it and it looks muddy
  // brown. A little emissive light of its own fakes the light bouncing up off
  // the floor and walls.
  ceilingMaterial.emissive = new THREE.Color(style.ceiling === 'coffer' ? 0xffffff : style.ceiling);
  ceilingMaterial.emissiveIntensity = style.ceiling === 'coffer' ? 0 : 0.45;
  if (ceilingMaterial.map) { ceilingMaterial.emissiveMap = ceilingMaterial.map; ceilingMaterial.emissiveIntensity = 0.35; }
  if (ceilingMaterial.map) ceilingMaterial.map.repeat.set(halfWidth * 2 / 1.1, length / 1.1);
  const ceiling = plane(halfWidth * 2, length, ceilingMaterial);
  ceiling.rotation.x = Math.PI / 2; // facing down
  ceiling.position.set(0, WALL_HEIGHT, centerZ);
  ceiling.userData.noCastShadow = true;
  scene.add(ceiling);

  // Qing: big painted beams across the hall every 2.4 units.
  if (period.id === 'qing') {
    const beamMaterial = new THREE.MeshStandardMaterial({ color: 0x7a1f14 });
    const bandMaterial = new THREE.MeshStandardMaterial({ color: 0x2a6a62 });
    for (let z = zStart - 1.2; z > zEnd; z -= 2.4) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(halfWidth * 2, 0.22, 0.2), beamMaterial);
      beam.position.set(0, WALL_HEIGHT - 0.11, z);
      const band = new THREE.Mesh(new THREE.BoxGeometry(halfWidth * 1.2, 0.16, 0.21), bandMaterial); // painted middle section
      band.position.set(0, WALL_HEIGHT - 0.11, z);
      beam.userData.noCastShadow = band.userData.noCastShadow = true;
      scene.add(beam, band);
    }
  }
  // Republic: a pendant lamp hanging in the middle, with a glowing glass shade.
  if (style.lamp) {
    const shade = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xf4e6c4, emissive: 0xffd890, emissiveIntensity: 0.8, side: THREE.DoubleSide }));
    shade.position.set(0, WALL_HEIGHT - 0.9, centerZ);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshStandardMaterial({ emissive: 0xfff2c0, emissiveIntensity: 2 }));
    bulb.position.set(0, WALL_HEIGHT - 0.92, centerZ);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.7, 4), new THREE.MeshStandardMaterial({ color: 0x222222 }));
    cord.position.set(0, WALL_HEIGHT - 0.4, centerZ);
    const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 0.04, 24), new THREE.MeshStandardMaterial({ color: 0xe8e0cc })); // ceiling medallion
    rose.position.set(0, WALL_HEIGHT - 0.02, centerZ);
    for (const m of [shade, bulb, cord, rose]) m.userData.noCastShadow = true;
    scene.add(shade, bulb, cord, rose);
  }
  // PRC: two lines of track lighting along the ceiling, with spotlights aimed at the walls.
  if (style.tracks) {
    const trackMaterial = new THREE.MeshStandardMaterial({ color: 0x2a2a2a });
    const spotMaterial = new THREE.MeshStandardMaterial({ color: 0x333333, emissive: 0xfff6e0, emissiveIntensity: 0.4 });
    for (const side of [-1, 1]) {
      const track = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, length - 1), trackMaterial);
      track.position.set(side * 1.1, WALL_HEIGHT - 0.03, centerZ);
      track.userData.noCastShadow = true;
      scene.add(track);
      for (let z = zStart - 1.5; z > zEnd + 1; z -= 1.6) {
        const spot = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.16, 10), spotMaterial);
        spot.position.set(side * 1.1, WALL_HEIGHT - 0.14, z);
        spot.rotation.z = side * 0.6; // aimed at the wall
        spot.userData.noCastShadow = true;
        scene.add(spot);
      }
    }
  }

  // A BENCH in the middle of the room, for looking at the art.
  scene.add(makeBench(period.id, style.bench, centerZ));
}

function makeBench(id, colour, z) {
  const bench = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: colour, roughness: id === 'prc' ? 0.6 : 0.45 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.45, id === 'prc' ? 0.42 : 0.06, 1.6), wood);
  if (id === 'prc') {
    // A modern bench: one solid white block on a thin dark plinth.
    seat.position.y = 0.25;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 1.55), new THREE.MeshStandardMaterial({ color: 0x222222 }));
    plinth.position.y = 0.02;
    bench.add(seat, plinth);
  } else {
    seat.position.y = 0.45;
    bench.add(seat);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.43, 0.05), wood);
      leg.position.set(sx * 0.17, 0.215, sz * 0.72);
      bench.add(leg);
    }
    // Qing benches have a carved apron under the seat; Republic ones a stretcher bar.
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.4, id === 'qing' ? 0.08 : 0.03, 1.4), wood);
    apron.position.y = id === 'qing' ? 0.38 : 0.12;
    bench.add(apron);
  }
  bench.position.set(0, 0, z);
  return bench;
}
