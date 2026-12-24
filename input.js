/**
 * input.js
 * WHAT: Handles touch and mouse steering relative to the screen center.
 * HOW:  Tracks pointer down/move/up events on the canvas and outputs a
 *       simple state object: `{ active, dirX, dirY }`.
 * WHY:  Isolating input here keeps browser events completely out of
 *       `simulation.js`, making controls easy to tweak or swap later.
 */

export function createInputHandler(canvas) {
  const input = {
    active: false,
    dirX: 0,
    dirY: 0,
  };

  let activePointerId = null;

  // Convert a screen position into a normalized direction vector from screen center
  function updateDirection(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    const dx = clientX - centerX;
    const dy = clientY - centerY;
    const dist = Math.hypot(dx, dy);

    // Small dead-zone in the exact center so the cell doesn't jitter
    if (dist < 10) {
      input.dirX = 0;
      input.dirY = 0;
      return;
    }

    // Clamp intensity smoothly from 0..1 within the first 120px from center
    const intensity = Math.min(1, dist / 120);
    input.dirX = (dx / dist) * intensity;
    input.dirY = (dy / dist) * intensity;
  }

  function onPointerDown(e) {
    if (activePointerId !== null) return;
    activePointerId = e.pointerId;
    input.active = true;
    updateDirection(e.clientX, e.clientY);
  }

  function onPointerMove(e) {
    if (e.pointerId !== activePointerId) return;
    updateDirection(e.clientX, e.clientY);
  }

  function onPointerUp(e) {
    if (e.pointerId !== activePointerId) return;
    activePointerId = null;
    input.active = false;
    input.dirX = 0;
    input.dirY = 0;
  }

  canvas.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);

  return {
    state: input,
    destroy() {
      canvas.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    },
  };
}
