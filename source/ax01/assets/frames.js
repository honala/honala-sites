(() => {
  const frameWidth = 768;
  const frameHeight = 684;
  const frameCount = 108;
  const framesPerSheet = 6;
  const sheetCount = frameCount / framesPerSheet;

  function create(canvas, onLoad) {
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return null;
    const sheets = new Map();
    let lastFrame = -1;
    let currentSheet = -1;

    function load(index) {
      if (index < 0 || index >= sheetCount || sheets.has(index)) return;
      const image = new Image();
      const page = { image, ready: false };
      sheets.set(index, page);
      image.src = `assets/frames/${index}.webp?v=3`;
      image.decode().then(() => {
        page.ready = true;
        onLoad();
      }).catch(() => {
        // The chapter still stays visible if the image sheet is unavailable.
      });
    }

    function selectSheet(index) {
      if (index === currentSheet) return;
      currentSheet = index;
      load(index);
      load(index + 1);
      load(index - 1);
      for (const cached of sheets.keys()) {
        if (Math.abs(cached - index) > 2) sheets.delete(cached);
      }
    }

    function resize(width, height) {
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.55);
      canvas.width = Math.max(1, Math.round(width * pixelRatio));
      canvas.height = Math.max(1, Math.round(height * pixelRatio));
      ctx.imageSmoothingQuality = "high";
      lastFrame = -1;
    }

    function draw(progress) {
      const frame = Math.round(progress * (frameCount - 1));
      const pageIndex = Math.floor(frame / framesPerSheet);
      selectSheet(pageIndex);
      if (frame === 0) return null;
      const page = sheets.get(pageIndex);
      if (!page?.ready) {
        return lastFrame >= 0 && Math.abs(lastFrame - frame) < framesPerSheet
          ? lastFrame / (frameCount - 1)
          : null;
      }
      if (frame === lastFrame) return frame / (frameCount - 1);

      const index = frame % framesPerSheet;
      const scale = Math.min(canvas.width / frameWidth, canvas.height / frameHeight);
      const width = frameWidth * scale;
      const height = frameHeight * scale;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(
        page.image,
        (index % 2) * frameWidth, Math.floor(index / 2) * frameHeight, frameWidth, frameHeight,
        (canvas.width - width) / 2, (canvas.height - height) / 2, width, height
      );
      lastFrame = frame;
      return frame / (frameCount - 1);
    }

    return { resize, draw };
  }

  window.HonalaFrames = { create };
})();
