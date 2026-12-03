const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

function describeHand(points, aspect) {
  const hand = points.map(({ x, y }) => ({ x: x * aspect, y }));
  const wrist = hand[0];
  const knuckle = hand[9];
  const palm = midpoint(wrist, knuckle);
  const size = distance(wrist, knuckle);
  const tip = midpoint(hand[8], hand[12]);
  const fingers = [8, 12, 16, 20].filter(i =>
    distance(wrist, hand[i]) > distance(wrist, hand[i - 2]) + size * .28
  ).length;
  return { palm, size, tip, wrist, upright: wrist.y - tip.y > size * .65, open: fingers >= 3 };
}

export class PrayerGesture {
  reset() {
    this.prayerStart = null;
    this.lastPrayer = 0;
    this.armedAt = null;
    this.openStart = null;
    this.center = null;
  }

  update(landmarks, aspect, now) {
    const hands = landmarks.map(points => describeHand(points, aspect)).filter(hand => hand.size > .025);
    const [first, second] = hands;
    const scale = second ? (first.size + second.size) / 2 : first?.size || 0;
    const gap = second ? distance(first.palm, second.palm) : Infinity;
    const together = second && first.upright && second.upright &&
      gap < scale * 1.05 && distance(first.tip, second.tip) < scale * .9 &&
      Math.min(first.size, second.size) > Math.max(first.size, second.size) * .55;

    if (this.armedAt != null && now - this.armedAt > 8500) this.reset();
    if (this.armedAt == null) {
      if (together) {
        if (this.prayerStart == null || now - this.lastPrayer > 190) this.prayerStart = now;
        this.lastPrayer = now;
        this.center = midpoint(first.palm, second.palm);
        if (now - this.prayerStart >= 600) {
          this.armedAt = now;
          return 'ready';
        }
        return 'holding';
      }
      if (now - this.lastPrayer > 190) this.prayerStart = null;
      return 'waiting';
    }

    if (together) this.armedAt = now;
    const release = second
      ? gap > scale * 1.35 && hands.some(hand => hand.open)
      : first?.open && distance(first.palm, this.center) > first.size * .95;
    if (!release) {
      this.openStart = null;
      return 'ready';
    }
    this.openStart ??= now;
    if (now - this.openStart < 130) return 'ready';
    this.reset();
    return 'cast';
  }

  constructor() {
    this.reset();
  }
}
