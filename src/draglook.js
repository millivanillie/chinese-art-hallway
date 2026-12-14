// draglook.js: look around by CLICKING AND DRAGGING, with the mouse left free.
//
// The old PointerLockControls "captured" the mouse: the cursor disappeared and
// you needed Esc to get it back. This works like Google Street View instead:
//   hold the left button + drag  ->  turn your head
//   a plain click (no drag)      ->  still clicks things (timeline, links)
// It has the same parts main.js used before (isLocked, lock, unlock,
// moveForward, moveRight, 'lock'/'unlock' events), so little else had to change.
import * as THREE from 'three';

const TURN_SPEED = 0.004;          // radians turned per pixel dragged
const MAX_PITCH = Math.PI / 2 - 0.05; // can't look further than straight up/down

export class DragLookControls extends THREE.EventDispatcher {
  constructor(camera, element) {
    super();
    this.camera = camera;
    this.element = element;   // the <canvas>: drags start only on the 3D view
    this.isLocked = false;    // "active": true while walking, false while paused or inspecting
    this.dragging = false;
    // 'YXZ' order: turn left/right first (Y), then up/down (X), so the
    // horizon never tilts.
    this.euler = new THREE.Euler(0, 0, 0, 'YXZ');

    element.addEventListener('pointerdown', (e) => {
      if (!this.isLocked || e.button !== 0 || this.dragging) return; // one finger looks at a time
      this.dragging = true;
      this.pointerId = e.pointerId;   // remember WHICH finger/mouse is dragging
      this.lastX = e.clientX;         // and where it was, to measure each move
      this.lastY = e.clientY;
      element.setPointerCapture(e.pointerId); // keep getting moves even off the canvas
      element.style.cursor = 'grabbing';
    });
    element.addEventListener('pointermove', (e) => {
      if (!this.dragging || e.pointerId !== this.pointerId) return;
      // How far it moved since last time. (We measure this ourselves instead of
      // using e.movementX, because iPhones report movementX as 0 for fingers.)
      const dx = e.clientX - this.lastX, dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.euler.setFromQuaternion(this.camera.quaternion);
      this.euler.y -= dx * TURN_SPEED;
      this.euler.x -= dy * TURN_SPEED;
      this.euler.x = THREE.MathUtils.clamp(this.euler.x, -MAX_PITCH, MAX_PITCH);
      this.camera.quaternion.setFromEuler(this.euler);
    });
    const stop = (e) => {
      if (e.pointerId !== this.pointerId) return; // another finger lifted: keep looking
      this.dragging = false;
      element.style.cursor = this.isLocked ? 'grab' : '';
    };
    element.addEventListener('pointerup', stop);
    element.addEventListener('pointercancel', stop);
  }

  lock() {
    if (this.isLocked) return;
    this.isLocked = true;
    this.element.style.cursor = 'grab'; // an open hand: "you can drag me"
    this.dispatchEvent({ type: 'lock' });
  }

  unlock() {
    if (!this.isLocked) return;
    this.isLocked = false;
    this.dragging = false;
    this.element.style.cursor = '';
    this.dispatchEvent({ type: 'unlock' });
  }

  // Walk forward/back along the floor (ignoring whether you look up or down).
  moveForward(distance) {
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    forward.y = 0;
    forward.normalize();
    this.camera.position.addScaledVector(forward, distance);
  }

  // Step sideways (strafe).
  moveRight(distance) {
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    right.y = 0;
    right.normalize();
    this.camera.position.addScaledVector(right, distance);
  }
}
