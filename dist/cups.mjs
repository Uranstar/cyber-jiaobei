const TAU = 2 * Math.PI;
const outline = Array.from({ length: 64 }, (_, i) => {
  const angle = i * TAU / 64;
  const x = Math.cos(angle);
  const sine = Math.sin(angle);
  return [x, sine >= 0 ? sine * .57 : sine * .13];
});
const surface = (fraction, thickness) => outline.map(([x, y]) => [
  x * fraction, y * fraction, thickness * (.65 + .35 * Math.sqrt(1 - x * x))
]);
const edge = surface(1, -.035);
const rim = surface(.955, .018);
const top = surface(.87, .025);
const face = surface(0, .025);
const layers = [edge, surface(.84, -.19), surface(.54, -.29), surface(0, -.33)];

function modelFaces() {
  const faces = [];
  const ring = (outer, inner, material) => {
    for (let i = 0; i < outline.length; i++) {
      const j = (i + 1) % outline.length;
      const points = material === 'dome'
        ? [outer[j], outer[i], inner[i], inner[j]]
        : [outer[i], outer[j], inner[j], inner[i]];
      faces.push({ material, points });
    }
  };
  ring(edge, rim, 'rim');
  ring(rim, top, 'top');
  ring(top, face, 'top');
  for (let i = 0; i < layers.length - 1; i++) ring(layers[i], layers[i + 1], 'dome');
  return faces;
}

const model = modelFaces();
const colors = { top: [216, 79, 48], rim: [239, 103, 60], dome: [181, 50, 31] };

export function paintCup(ctx, x, y, scale, { turn, tilt, flip }) {
  const a = Math.cos(flip), b = Math.sin(flip);
  const c = Math.cos(tilt), d = Math.sin(tilt);
  const e = Math.cos(turn), f = Math.sin(turn);
  const transform = ([px, py, pz]) => {
    const yy = py * a - pz * b;
    const zz = py * b + pz * a;
    const depth = yy * d + zz * c;
    const flat = yy * c - zz * d;
    return [px * e - flat * f, px * f + flat * e, depth];
  };
  const visible = [];
  for (const { points, material } of model) {
    const [a, b, c, d] = points.map(transform);
    const u = b.map((v, i) => v - a[i]);
    const v = d.map((value, i) => value - a[i]);
    const nx = u[1] * v[2] - u[2] * v[1];
    const ny = u[2] * v[0] - u[0] * v[2];
    const nz = u[0] * v[1] - u[1] * v[0];
    if (nz < 1e-8) continue;
    const light = Math.max(0, (-nx * .38 - ny * .49 + nz * .78) / Math.hypot(nx, ny, nz));
    visible.push({ material, vertices: [a, b, c, d], light, depth: (a[2] + b[2] + c[2] + d[2]) / 4 });
  }
  visible.sort((a, b) => a.depth - b.depth);
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = 1.08;
  for (const { material, vertices, light } of visible) {
    const color = colors[material].map(channel => Math.round(channel * (.48 + .68 * light)));
    ctx.fillStyle = ctx.strokeStyle = 'rgb(' + color.join(',') + ')';
    ctx.beginPath();
    vertices.forEach(([px, py], i) => ctx[i ? 'lineTo' : 'moveTo'](px * scale, py * scale));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

const rest = [
  { turn: -.58, tilt: .23, flip: .12 },
  { turn: .50, tilt: .37, flip: Math.PI + .10 }
];
const sparks = Array.from({ length: 32 }, (_, i) => ({
  angle: i * 2.39996,
  radius: .21 + (i * 13 % 23) / 42,
  size: .65 + (i % 6) * .19
}));
const smooth = n => n * n * (3 - 2 * n);

export function makeTable(canvas) {
  const ctx = canvas.getContext('2d');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let faces = [true, false];
  let praying = false;
  let revealed = false;
  let frame = 0;
  let throwState;

  function draw(now = performance.now()) {
    frame = 0;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!ctx || !width || !height) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * ratio), pixelHeight = Math.round(height * ratio);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const time = motion.matches ? 0 : now / 1000;
    const radius = Math.min(width * .175, height * .29);
    const center = height * .51;
    for (const { angle, radius: orbit, size } of sparks) {
      const a = angle + time * (praying ? .23 : .055);
      const reach = orbit * radius * 3.7;
      ctx.globalAlpha = (.24 + .18 * Math.sin(angle + time * 2)) * (praying ? 1.8 : 1);
      ctx.fillStyle = '#ffc483';
      ctx.beginPath();
      ctx.arc(width / 2 + Math.cos(a) * reach, center + Math.sin(a) * reach * .67, size * (praying ? 1.8 : 1), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    const progress = throwState ? Math.min(1, (now - throwState.start) / throwState.duration) : 0;
    if (progress >= 1) {
      revealed = true;
      const { done } = throwState;
      throwState = undefined;
      done();
    }

    faces.forEach((flat, i) => {
      const side = i ? 1 : -1;
      const start = rest[i];
      const end = { turn: side * .31, tilt: .15, flip: flat ? 0 : Math.PI };
      const flight = throwState && !motion.matches;
      const t = progress;
      const glide = smooth(t);
      const hop = flight ? Math.sin(Math.PI * t) * height * .29 + Math.abs(Math.sin(t * Math.PI * 4)) * (1 - t) * height * .055 : 0;
      const x = width / 2 + side * radius * (1.07 + (flight ? .28 * glide : revealed ? .28 : 0));
      const y = center + side * height * .056 - hop + (flight || revealed ? height * .045 : Math.sin(time * 1.45 + i) * 3);
      ctx.save();
      ctx.translate(x, center + height * .17);
      ctx.scale(1, .23);
      const localShadow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
      localShadow.addColorStop(0, '#12070585');
      localShadow.addColorStop(1, '#12070500');
      ctx.fillStyle = localShadow;
      ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
      ctx.restore();
      const pose = flight ? {
        turn: start.turn + (end.turn - start.turn) * glide + side * Math.sin(TAU * t) * .76,
        tilt: start.tilt + (end.tilt - start.tilt) * glide + Math.sin(3 * Math.PI * t) * .48 * (1 - t),
        flip: start.flip + (end.flip - start.flip) * glide + side * TAU * (i ? 3 : 2) * glide
      } : revealed ? end : start;
      paintCup(ctx, x, y, radius * (1 + hop / height * .24), pose);
    });
    if (!motion.matches || throwState) requestDraw();
  }

  function requestDraw() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  new ResizeObserver(requestDraw).observe(canvas);
  motion.addEventListener('change', requestDraw);
  requestDraw();
  return {
    setPrayer(active) {
      praying = active;
      requestDraw();
    },
    throw(nextFaces) {
      faces = nextFaces;
      revealed = false;
      return new Promise(done => {
        throwState = { start: performance.now(), duration: motion.matches ? 40 : 1590, done };
        requestDraw();
      });
    }
  };
}
