/**
 * input.js
 * WHAT: Floating-origin virtual joystick input for touch and mouse.
 * HOW:  Wherever the player first touches becomes `homeX, homeY`. Dragging
 *       away from home outputs a normalized `{ active, dirX, dirY }` vector
 *       with intensity scaled by distance from home. Lifting resets home.
 * WHY:  Feels effortless on both phones and large tablets—you never have to
 *       reach toward the center of the screen to steer.
 */

export function createInputHandler(canvas) {
  const input = {
    active: false,
    dirX: 0,
    dirY: 0,
    // Optional anchor coordinates exposed in case we want to draw a subtle ring later
    homeX: 0,
    homeY: 0,
    currX: 0,
    currY: 0,
  };

  let activePointerId = null;
  const maxDragRadius = 85; // Distance in px from "home" for 100% thrust
  const deadZone = 6;       // Tiny dead-zone to prevent resting finger jitter

  function updateDirection(clientX, clientY) {
    input.currX = clientX;
    input.currY = clientY;

    const dx = clientX - input.homeX;
    const dy = clientY - input.homeY;
    const dist = Math.hypot(dx, dy);

    if (dist < deadZone) {
      input.dirX = 0;
      input.dirY = 0;
      return;
    }

    const intensity = Math.min(1, dist / maxDragRadius);
    input.dirX = (dx / dist) * intensity;
    input.dirY = (dy / dist) * intensity;
  }

  function onPointerDown(e) {
    if (activePointerId !== null) return;
    activePointerId = e.pointerId;
    input.active = true;
    input.homeX = e.clientX;
    input.homeY = e.clientY;
    input.currX = e.clientX;
    input.currY = e.clientY;
    input.dirX = 0;
    input.dirY = 0;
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
