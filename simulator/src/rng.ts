// Fast seeded dice. Same generator as seededRng in ../../src/engine/dice, kept as a class so it can be reused.
export class Dice {
  private a = 0;
  /** For the shared engine functions, which take a plain function. */
  readonly fn = () => this.next();

  seed(seed: number): void {
    // Spread neighbouring seeds apart.
    let h = (seed ^ 0x9e3779b9) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    this.a = (h ^ (h >>> 16)) >>> 0;
  }
  next(): number {
    this.a = (this.a + 0x6d2b79f5) >>> 0;
    let t = this.a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** One die, 1 to sides. */
  d(sides: number): number {
    return ((this.next() * sides) | 0) + 1;
  }
  roll(count: number, sides: number): number {
    let t = 0;
    for (let i = 0; i < count; i++) t += this.d(sides);
    return t;
  }
  pick<T>(list: readonly T[]): T {
    return list[(this.next() * list.length) | 0]!;
  }
  /** Index into a running total of weights. */
  weighted(cumulative: readonly number[]): number {
    const r = this.next() * cumulative[cumulative.length - 1]!;
    let i = 0;
    while (i < cumulative.length - 1 && r >= cumulative[i]!) i++;
    return i;
  }
}

export function cumulative(weights: readonly number[]): number[] {
  let t = 0;
  return weights.map((w) => (t += w));
}
