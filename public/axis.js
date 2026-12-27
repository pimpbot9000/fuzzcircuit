// The vertical axis of the oscilloscope: round limits that follow the signal calmly.

const PATIENCE = 2000, GLIDE = 500; // ms: how long a signal is small before the axis shrinks, and how long that takes

export const niceStep = (span, count) => {
  const rough = span / count, power = 10 ** Math.floor(Math.log10(rough));
  return power * [1, 2, 5, 10].find((n) => n * power >= rough * 0.999);
};

/** Round limits that hold zero and the values, with some room. */
function limits(low, high) {
  const span = high - low, step = niceStep(span * 1.1, 4), tidy = (v) => Number(v.toPrecision(10));
  return [low < -span * 1e-3 ? tidy(Math.floor(low * 1.05 / step) * step) : 0, high > span * 1e-3 ? tidy(Math.ceil(high * 1.05 / step) * step) : 0];
}

export class Axis {
  #now = null; // { from, to, start, clock, small }: the limits glide from one pair to another; small is for how long the signal has been small

  /** empty: the limits without a signal. least: a signal below this has faded to nothing, and is not followed. */
  constructor(empty, least) { this.empty = empty; this.least = least; }

  clear() { this.#now = null; }

  /**
   * The limits for a signal between low and high. They grow at once, but shrink only when the signal has been small for
   * a while, and then smoothly. clock is in milliseconds, and moving tells if the simulated time goes on.
   */
  range(low, high, moving, clock) {
    const now = this.#now, span = high - low;
    if (span < 1e-9 && !now) return this.empty;
    if (!now || low < now.to[0] || high > now.to[1]) {
      const to = limits(low, high);
      this.#now = { from: to, to, start: clock, clock, small: 0 };
      return to;
    }
    const small = span < (now.to[1] - now.to[0]) / 3 && span > this.least;
    now.small = small ? now.small + (moving ? Math.min(100, clock - now.clock) : 0) : 0;
    now.clock = clock;
    const part = Math.min(1, (clock - now.start) / GLIDE), eased = part * part * (3 - 2 * part);
    const shown = part < 1 ? now.to.map((v, i) => now.from[i] + (v - now.from[i]) * eased) : now.to;
    if (now.small >= PATIENCE) this.#now = { from: shown, to: limits(low, high), start: clock, clock, small: 0 };
    return shown;
  }
}
