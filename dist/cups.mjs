import { makeFlight } from './flight.mjs';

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

export function makeTable(canvas) {
  const ctx = canvas.getContext('2d');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let faces = [true, false];
  let praying = false;
  let revealed = false;
  let frame = 0;
  let throwState;
  let landingSpreads = [1, 1];
  let ripples = [];

  function draw(now = performance.now()) {
    frame = 0;
    const active = throwState;
    const elapsed = active ? Math.max(0, (now - active.start) / 1000) : 0;
    if (active) {
      while (active.hits.length && active.hits[0].at <= elapsed) {
        const hit = active.hits.shift();
        if (elapsed - hit.at < .18) {
          active.onImpact(hit.strength, hit.cup);
          if (!motion.matches) ripples.push({ ...hit, time: active.start + hit.at * 1000 });
        }
      }
      if (elapsed >= active.duration) {
        revealed = true;
        throwState = undefined;
        active.done();
      }
    }

    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!ctx || !width || !height) {
      if (throwState) requestDraw();
      return;
    }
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
    const floor = i => center + (i ? 1 : -1) * height * .056 + height * .09;
    const horizontal = (i, spread) => width / 2 + (i ? 1 : -1) * radius * (1.07 + .35 * spread);
    ripples = ripples.filter(ripple => now - ripple.time < 390);
    if (!motion.matches) {
      for (const ripple of ripples) {
        const life = Math.max(0, (now - ripple.time) / 390);
        const reach = radius * (.13 + life * .9);
        ctx.strokeStyle = '#fbb579';
        ctx.globalAlpha = (.49 * ripple.strength) * (1 - life) ** 2;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.ellipse(horizontal(ripple.cup, ripple.spread), floor(ripple.cup) + radius * .23, reach, reach * .29, 0, 0, TAU);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    faces.forEach((flat, i) => {
      const side = i ? 1 : -1;
      const end = { turn: side * .31, tilt: .15, flip: flat ? 0 : Math.PI };
      const flight = throwState && !throwState.reduced && !motion.matches ? throwState.flights[i].sample(elapsed) : undefined;
      const settled = revealed || (throwState && motion.matches);
      const lift = flight?.lift ?? (settled ? 0 : .09);
      const x = horizontal(i, flight?.spread ?? (settled ? landingSpreads[i] : 0));
      const y = floor(i) - lift * height + (flight || settled ? 0 : Math.sin(time * 1.45 + i) * 3);
      ctx.save();
      ctx.translate(x, floor(i) + radius * .23);
      ctx.scale(1, .23);
      const shadowRadius = radius * (1 + .7 * lift);
      const localShadow = ctx.createRadialGradient(0, 0, 0, 0, 0, shadowRadius);
      localShadow.addColorStop(0, '#120705' + Math.round(139 - lift * 210).toString(16).padStart(2, '0'));
      localShadow.addColorStop(1, '#12070500');
      ctx.fillStyle = localShadow;
      ctx.fillRect(-shadowRadius, -shadowRadius, shadowRadius * 2, shadowRadius * 2);
      ctx.restore();
      paintCup(ctx, x, y, radius * (1 + lift * .19), flight?.pose ?? (settled ? end : rest[i]));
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
    throw(nextFaces, onImpact) {
      faces = nextFaces;
      revealed = false;
      ripples = [];
      const reduced = motion.matches;
      const flights = faces.map((flat, cup) => makeFlight(rest[cup], flat, cup));
      landingSpreads = flights.map(flight => flight.sample(flight.duration).spread);
      const hits = flights.flatMap((flight, cup) => reduced
        ? [{ ...flight.impacts[0], at: .07 + cup * .09, cup }]
        : flight.impacts.map(hit => ({ ...hit, cup })));
      hits.sort((a, b) => a.at - b.at);
      const duration = reduced ? .26 : Math.max(...flights.map(flight => flight.duration));
      return new Promise(done => {
        throwState = { start: performance.now(), duration, reduced, flights, hits, onImpact, done };
        requestDraw();
      });
    }
  };
}
