function drawSingleFood(ctx, x, y, radius, phase, wobbleSpeed, time, theme, zoom, blurred = false) {
  const pulse = 1 + Math.sin(time * wobbleSpeed + phase) * 0.08;
  const r = Math.max(radius * pulse, 3.0 / Math.max(0.25, zoom));

  ctx.save();
  if (blurred) {
    ctx.globalAlpha = 0.45;
    if ("filter" in ctx) ctx.filter = "blur(2.5px)";
  }

  const grad = ctx.createRadialGradient(x, y, r * 0.1, x, y, r * 2.1);
  grad.addColorStop(0, theme.foodGlow);
  grad.addColorStop(1, "rgba(235, 175, 80, 0)");

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = theme.foodCore;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.72, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = theme.foodStroke;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}
