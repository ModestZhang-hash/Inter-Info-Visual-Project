const GLYPH = 12;
const PITCH = 13;
const ADVANCE = 7;

export const VORTEX_SOURCE = [
  "makespan", "energy", "latency",
  "edge-1", "edge-2", "cloud-0", "edge-0",
  "low", "medium", "high",
  "fifo", "gateway", "held-out",
  ...Array.from({ length: 36 }, (_, index) => `seed ${3000 + index}`),
].join(" ");

export function vortexFieldSize(width, height) {
  return Math.ceil(Math.hypot(width, height) + GLYPH * 4);
}

export function vortexDensity(width, height, clearRadius) {
  const outer = vortexFieldSize(width, height) / 2;
  const inner = Math.max(Number(clearRadius) || 0, PITCH * 2);
  let rings = 0;
  let glyphs = 0;
  for (let radius = inner; radius <= outer; radius += PITCH) {
    rings += 1;
    glyphs += Math.max(12, Math.floor((Math.PI * 2 * radius) / ADVANCE));
  }
  return { rings, glyphs, glyph: GLYPH, pitch: PITCH, advance: ADVANCE, outer, inner };
}

function mixColor(from, to, t) {
  const amount = Math.min(1, Math.max(0, t));
  const channel = (index) => Math.round(from[index] + (to[index] - from[index]) * amount);
  return `rgb(${channel(0)} ${channel(1)} ${channel(2)})`;
}

function glyphAtlas(ratio) {
  const order = [];
  const seen = new Set();
  for (const char of VORTEX_SOURCE) {
    if (char === " " || seen.has(char)) continue;
    seen.add(char);
    order.push(char);
  }
  const cell = Math.ceil(GLYPH * ratio) + 4;
  const atlas = document.createElement("canvas");
  atlas.width = Math.max(1, cell * order.length);
  atlas.height = cell;
  const context = atlas.getContext("2d");
  context.font = `${GLYPH * ratio}px ui-monospace, Consolas, monospace`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = "#fff";
  const slots = new Int16Array(128).fill(-1);
  order.forEach((char, index) => {
    context.fillText(char, index * cell + cell / 2, cell / 2);
    slots[char.charCodeAt(0)] = index * cell;
  });
  return { atlas, slots, cell };
}

const ready = new WeakSet();

export function initOverviewVortex(canvas) {
  if (!canvas || typeof window === "undefined" || ready.has(canvas)) return;
  ready.add(canvas);
  if (document.documentElement.classList.contains("overview-jumped")) return;
  const pin = canvas.parentElement;
  const title = pin?.querySelector(".overview-opening-title");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const context = canvas.getContext("2d", { alpha: false });
  if (!context || !pin) return;
  const field = document.createElement("canvas");
  const tint = document.createElement("canvas");
  const fieldContext = field.getContext("2d", { alpha: true });
  const tintContext = tint.getContext("2d", { alpha: true });
  let width = 0;
  let height = 0;
  let fieldSide = 0;
  let fieldRatio = 1;
  let angle = 0;
  let spinStart = 0;
  let frame = 0;
  let atlas = null;
  let built = false;
  let buildRing = 0;
  let buildInner = 0;
  let buildOuter = 0;
  const source = VORTEX_SOURCE;
  const sourceLength = source.length;
  const paper = [247, 244, 239];
  const black = [14, 14, 12];
  const ink = [28, 27, 25];
  const light = [232, 228, 220];

  function clearRadius() {
    const box = title?.getBoundingClientRect();
    if (!box || box.width < 8) return Math.min(width, height) * 0.28;
    return Math.hypot(box.width, box.height) / 2 + 36;
  }

  function resetField() {
    buildRing = 0;
    built = false;
    angle = 0;
    spinStart = 0;
    buildInner = Math.max(clearRadius(), PITCH * 2);
    buildOuter = fieldSide / 2;
    fieldContext.setTransform(1, 0, 0, 1, 0, 0);
    fieldContext.clearRect(0, 0, field.width, field.height);
  }

  function stampRing(radius, ring) {
    const count = Math.max(12, Math.floor((Math.PI * 2 * radius) / ADVANCE));
    const span = Math.max(1, buildOuter - buildInner);
    fieldContext.globalAlpha = 0.14 + 0.5 * (1 - (radius - buildInner) / span);
    const turn = ring * 0.37;
    let cursor = (ring * 29) % sourceLength;
    const center = fieldSide / 2;
    const dest = atlas.cell / fieldRatio;
    const half = dest / 2;
    for (let index = 0; index < count; index += 1) {
      const sx = atlas.slots[source.charCodeAt(cursor)];
      cursor += 1;
      if (cursor === sourceLength) cursor = 0;
      if (sx < 0) continue;
      const angleOnRing = turn + (index / count) * Math.PI * 2;
      const rotation = angleOnRing + Math.PI / 2;
      const cos = Math.cos(rotation);
      const sin = Math.sin(rotation);
      fieldContext.setTransform(
        fieldRatio * cos, fieldRatio * sin,
        -fieldRatio * sin, fieldRatio * cos,
        fieldRatio * (center + Math.cos(angleOnRing) * radius),
        fieldRatio * (center + Math.sin(angleOnRing) * radius),
      );
      fieldContext.drawImage(atlas.atlas, sx, 0, atlas.cell, atlas.cell, -half, -half, dest, dest);
    }
  }

  function drawBudget(milliseconds) {
    if (built) return;
    const deadline = performance.now() + milliseconds;
    while (buildInner + buildRing * PITCH <= buildOuter) {
      stampRing(buildInner + buildRing * PITCH, buildRing);
      buildRing += 1;
      if (performance.now() >= deadline) return;
    }
    built = true;
    fieldContext.globalAlpha = 1;
  }

  function resize() {
    const bounds = pin.getBoundingClientRect();
    const nextWidth = Math.max(1, Math.round(bounds.width));
    const nextHeight = Math.max(1, Math.round(bounds.height));
    if (nextWidth === width && nextHeight === height && atlas) return;
    width = nextWidth;
    height = nextHeight;
    const displayRatio = Math.min(window.devicePixelRatio || 1, 2);
    fieldRatio = Math.min(displayRatio, 1.5);
    canvas.width = Math.round(width * displayRatio);
    canvas.height = Math.round(height * displayRatio);
    tint.width = canvas.width;
    tint.height = canvas.height;
    fieldSide = vortexFieldSize(width, height);
    field.width = Math.max(1, Math.round(fieldSide * fieldRatio));
    field.height = field.width;
    fieldRatio = field.width / fieldSide;
    atlas = glyphAtlas(fieldRatio);
    fieldContext.imageSmoothingEnabled = false;
    resetField();
  }

  function shown() {
    const rect = pin.getBoundingClientRect();
    const header = document.querySelector(".research-header")?.offsetHeight || 0;
    return rect.bottom > header + 24 && rect.top < window.innerHeight;
  }

  function render(now) {
    if (!width) return;
    if (!reduce && shown() && built) {
      if (!spinStart) spinStart = now || performance.now();
      angle = (((now || spinStart) - spinStart) / 1000) * 0.08;
    }
    const ratio = canvas.width / width;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.fillStyle = mixColor(paper, black, mix);
    context.fillRect(0, 0, width, height);
    tintContext.setTransform(ratio, 0, 0, ratio, 0, 0);
    tintContext.clearRect(0, 0, width, height);
    tintContext.translate(width / 2, height / 2);
    tintContext.rotate(angle);
    tintContext.drawImage(field, -fieldSide / 2, -fieldSide / 2, fieldSide, fieldSide);
    tintContext.setTransform(ratio, 0, 0, ratio, 0, 0);
    tintContext.globalCompositeOperation = "source-in";
    tintContext.fillStyle = mixColor(ink, light, mix);
    tintContext.fillRect(0, 0, width, height);
    tintContext.globalCompositeOperation = "source-over";
    context.drawImage(tint, 0, 0, width, height);
  }

  function paint(now) {
    frame = 0;
    if (!built) drawBudget(now ? 12 : 32);
    const onScreen = reduce || shown();
    visible = onScreen;
    render(now);
    if (!built || (!reduce && onScreen)) frame = window.requestAnimationFrame(paint);
  }

  let visible = true;
  let mix = 0;
  window.addEventListener("overview-hero-mix", (event) => {
    mix = Number(event.detail) || 0;
    if (!reduce && shown()) {
      visible = true;
      if (!frame) frame = window.requestAnimationFrame(paint);
    } else {
      render(performance.now());
    }
  });
  const resizeObserver = new ResizeObserver(() => {
    const bounds = pin.getBoundingClientRect();
    const nextWidth = Math.max(1, Math.round(bounds.width));
    const nextHeight = Math.max(1, Math.round(bounds.height));
    if (nextWidth === width && nextHeight === height) return;
    resize();
    if (!frame) frame = window.requestAnimationFrame(paint);
  });
  resizeObserver.observe(pin);
  if (!reduce) {
    const visibility = new IntersectionObserver(() => {
      visible = shown();
      if (visible) {
        if (!frame) frame = window.requestAnimationFrame(paint);
      } else if (frame && built) {
        window.cancelAnimationFrame(frame);
        frame = 0;
      }
    });
    visibility.observe(pin);
  }
  resize();
  paint(0);
}

function bootOverviewVortex() {
  if (typeof document === "undefined" || typeof document.querySelector !== "function") return;
  initOverviewVortex(document.querySelector(".overview-vortex"));
}

bootOverviewVortex();
