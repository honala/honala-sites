(() => {
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (motion.matches || !("IntersectionObserver" in window)) return;

  const panels = document.querySelectorAll("[data-metric-enter]");
  const duration = 1080;
  const threshold = 0.22;

  function runCountUp(panel) {
    const counters = Array.from(panel.querySelectorAll("[data-count-to]"), element => {
      const raw = element.dataset.countTo;
      const decimals = raw.includes(".") ? raw.split(".")[1].length : 0;
      const formatter = new Intl.NumberFormat("en-US", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      });
      return { element, formatter, value: Number(raw), finalText: element.textContent };
    });
    const started = performance.now();

    function update(timestamp) {
      const progress = Math.min(Math.max((timestamp - started) / duration, 0), 1);
      const finished = progress === 1 || motion.matches;
      const eased = 1 - (1 - progress) ** 3;
      for (const counter of counters) {
        counter.element.textContent = finished ? counter.finalText : counter.formatter.format(counter.value * eased);
      }
      if (!finished) requestAnimationFrame(update);
    }

    update(started);
  }

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.intersectionRatio < threshold) continue;
      observer.unobserve(entry.target);
      entry.target.removeAttribute("data-metric-pending");
      if (!motion.matches) {
        entry.target.setAttribute("data-metric-play", "");
        runCountUp(entry.target);
      }
    }
  }, { threshold });

  for (const panel of panels) {
    panel.setAttribute("data-metric-pending", "");
    observer.observe(panel);
  }
})();
