(() => {
  const unit = value => Math.max(0, Math.min(1, value));
  const fade = (value, start, end) => {
    const progress = unit((value - start) / (end - start));
    return progress * progress * (3 - 2 * progress);
  };

  // Label offsets are measured from the projected point on each part.
  const placements = {
    shell:   { x:  .035, y:  .168, from: .447 },
    winding: { x: -.127, y: -.198, from: .458 },
    seal:    { x: -.107, y: -.152, from: .469 },
    cap:     { x:  .048, y:  .174, from: .479 }
  };

  function create(visual) {
    const canvas = visual.querySelector("#annotation-canvas");
    const context = canvas.getContext("2d");
    if (!context) return null;
    const labels = [...visual.querySelectorAll(".callouts li")].map(element => ({
      element,
      name: element.dataset.part,
      placement: placements[element.dataset.part]
    }));
    let width = 1;
    let height = 1;
    let visible = false;

    function resize(newWidth, newHeight) {
      width = newWidth;
      height = newHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      for (const label of labels) {
        label.width = label.element.offsetWidth;
        label.height = label.element.offsetHeight;
      }
    }

    function drawLabel(label, point, opacity) {
      if (opacity <= .004 || point.x < 0 || point.x > width || point.y < 0 || point.y > height) {
        label.element.style.opacity = "0";
        return;
      }

      const compact = width < 460;
      const { x, y } = label.placement;
      const margin = compact ? 9 : 17;
      const vertical = Math.max(compact ? 32 : 39, Math.min(compact ? 66 : 115, Math.abs(y) * height));
      const center = Math.max(margin + label.width / 2, Math.min(width - margin - label.width / 2, point.x + x * width));
      const top = Math.max(margin, Math.min(height - margin - label.height, point.y + Math.sign(y) * vertical - label.height / 2));
      const endX = center + Math.sign(point.x - center) * Math.min(label.width * .31, Math.abs(point.x - center));
      const endY = y > 0 ? top : top + label.height;
      const turnY = point.y + (endY - point.y) * .66;
      label.element.style.opacity = opacity.toFixed(3);
      label.element.style.transform = `translate3d(${(center - label.width / 2).toFixed(1)}px, ${top.toFixed(1)}px, 0)`;

      context.globalAlpha = opacity;
      context.lineWidth = 1;
      context.strokeStyle = "#91b4f1";
      context.beginPath();
      context.moveTo(point.x, point.y);
      context.lineTo(endX, turnY);
      context.lineTo(endX, endY);
      context.stroke();
      context.fillStyle = "#d5e7ff";
      context.beginPath();
      context.arc(point.x, point.y, compact ? 2 : 2.5, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = "#9fc5ff91";
      context.beginPath();
      context.arc(point.x, point.y, compact ? 4.3 : 5.6, 0, Math.PI * 2);
      context.stroke();
    }

    function drawPulse(point, progress) {
      const expansion = 1 - (1 - progress) ** 2;
      const radius = (Math.min(width, height) * .19) * (.24 + expansion);
      context.lineWidth = 1.3;
      context.strokeStyle = "#b0d4ff";
      context.shadowColor = "#618cff";
      context.shadowBlur = 13;
      for (const front of [1, .77]) {
        context.globalAlpha = (1 - progress) ** 2 * .63 * front;
        context.beginPath();
        context.ellipse(point.x, point.y, radius * front, radius * front * .42, -.52, 0, Math.PI * 2);
        context.stroke();
      }
      context.shadowBlur = 0;
    }

    function paint(pose, progress, reduced) {
      const outgoing = 1 - fade(progress, .678, .725);
      const labelWindow = progress >= .447 && outgoing > 0;
      const pulse = reduced ? -1 : (progress - .896) / .077;
      const lock = pulse >= 0 && pulse <= 1;
      if (!labelWindow && !lock && !visible) return;
      context.clearRect(0, 0, width, height);
      const points = labelWindow || lock ? window.HonalaCell.projectParts(pose, width, height) : null;
      for (const label of labels) {
        const opacity = labelWindow && points
          ? outgoing * fade(progress, label.placement.from, label.placement.from + .039)
          : 0;
        if (opacity) drawLabel(label, points[label.name], opacity);
        else label.element.style.opacity = "0";
      }
      if (lock) drawPulse(points.cap, pulse);
      context.globalAlpha = 1;
      visible = labelWindow || lock;
    }

    return { resize, paint };
  }

  window.HonalaAnnotations = { create };
})();
