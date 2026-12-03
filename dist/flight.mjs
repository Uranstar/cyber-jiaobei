const GRAVITY = 2.9;
const TAU = Math.PI * 2;
const clamp = value => Math.max(0, Math.min(1, value));

function traceBounce(height, speed) {
  const arcs = [];
  const impacts = [];
  let start = 0;
  for (const restitution of [.36, .29, 0]) {
    const end = start + (speed + Math.sqrt(speed ** 2 + 2 * GRAVITY * height)) / GRAVITY;
    const impact = Math.abs(speed - GRAVITY * (end - start));
    arcs.push({ start, end, height, speed });
    impacts.push({ at: end, strength: clamp(impact / 1.55) });
    start = end;
    height = 0;
    speed = impact * restitution;
  }
  return { arcs, impacts, duration: start + .19 };
}

export function makeFlight(rest, flat, index, random = Math.random) {
  const side = index ? 1 : -1;
  const drift = .92 + random() * .16;
  const speed = (index ? .84 : .99) + random() * .10;
  const bounce = traceBounce(.095, speed);
  const first = bounce.impacts[0].at;
  const last = bounce.impacts.at(-1).at;
  const end = { turn: side * .31, tilt: .15, flip: flat ? 0 : Math.PI };
  const spin = end.flip + side * TAU * (index ? 2 : 1);
  const decay = 3.5;
  const travel = elapsed => (1 - Math.exp(-decay * Math.min(elapsed, bounce.duration))) / (1 - Math.exp(-decay * bounce.duration));

  return {
    impacts: bounce.impacts.map(hit => ({ ...hit, spread: travel(hit.at) * drift })),
    duration: bounce.duration,
    sample(elapsed) {
      const arc = bounce.arcs.find(segment => elapsed < segment.end);
      const local = arc ? Math.max(0, elapsed - arc.start) : 0;
      const lift = arc ? Math.max(0, arc.height + arc.speed * local - GRAVITY * local ** 2 / 2) : 0;
      const progress = clamp(elapsed / first);
      const ground = Math.max(0, elapsed - first);
      const settle = 1 - clamp((elapsed - last) / (bounce.duration - last));
      const wobble = Math.sin(ground * 26) * Math.exp(-ground * 6) * settle;
      return {
        lift,
        spread: travel(elapsed) * drift,
        pose: {
          turn: rest.turn + (end.turn - rest.turn) * progress + side * (.32 * Math.sin(Math.PI * progress) + wobble * .28),
          tilt: rest.tilt + (end.tilt - rest.tilt) * progress + .43 * Math.sin(Math.PI * progress) + wobble * .34,
          flip: rest.flip + (spin - rest.flip) * progress + side * wobble * .48
        }
      };
    }
  };
}
