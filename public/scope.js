// The oscilloscope: voltages in one graph and currents in another, on the same time axis.
import { t, localNumber } from './i18n.js';
import { Axis, niceStep } from './axis.js';

export const COLORS = ['#2563eb', '#ff0000', '#059669', '#9333ea', '#0891b2', '#b45309'];
export const WINDOWS = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 60];
const SAMPLES = 1500; // in one window

export class Scope {
  window = 5;
  period = 0;        // of the alternating voltage, or 0
  chosen = null;     // whether the user has switched the trigger on or off
  traces = [];       // { id, kind: 'u' | 'i', name, color, t: [], y: [] }
  axes = { u: new Axis([0, 1], 1e-3), i: new Axis([0, 0.1], 1e-6) };

  constructor(canvases) { this.canvases = canvases; }

  /** Takes the traces that the components ask for. The old ones keep their history. */
  setTraces(comps) {
    const old = this.traces;
    this.traces = comps.flatMap((c) => [c.scopeU && 'u', c.scopeI && 'i'].filter(Boolean)
      .map((kind) => ({ t: [], y: [], ...old.find((o) => o.id === c.id && o.kind === kind), id: c.id, kind, name: c.name, probe: c.type === 'probe' })));
    const colors = new Map();
    for (const trace of this.traces) {
      if (!colors.has(trace.id)) colors.set(trace.id, COLORS[colors.size % COLORS.length]);
      trace.color = colors.get(trace.id);
    }
  }

  /** Probes show the potential V, and the others the voltage U. */
  symbol() {
    const list = this.traces.filter((trace) => trace.kind === 'u'), probes = list.filter((trace) => trace.probe).length;
    return !probes ? 'U' : probes === list.length ? 'V' : 'U, V';
  }

  clear() { for (const trace of this.traces) { trace.t = []; trace.y = []; } for (const axis of Object.values(this.axes)) axis.clear(); }

  sample(time, results) {
    for (const trace of this.traces) {
      const r = results.get(trace.id), last = trace.t.at(-1);
      if (!r || !Number.isFinite(trace.kind === 'u' ? r.v : r.i) || (last !== undefined && time - last < Math.max(this.window, this.period / 4) / SAMPLES)) continue;
      trace.t.push(time); trace.y.push(trace.kind === 'u' ? r.v : r.i);
      if (trace.t.length > 6000) {
        const old = trace.t.findIndex((x) => x > time - 2.5 * this.window - this.period);
        const drop = Math.max(old, trace.t.length > 20000 ? 5000 : 0);
        trace.t.splice(0, drop); trace.y.splice(0, drop);
      }
    }
  }

  /**
   * Whether the trigger holds a repeating curve still. It goes on by itself when the curve would be too fast to follow.
   * The choice of the user holds until the curve turns from slow to fast or back.
   */
  held(period, speed) {
    const fast = period > 0 && period / speed < 0.5;
    if (fast !== this.fast) { this.fast = fast; this.chosen = null; }
    return period > 0 && (this.chosen ?? fast);
  }

  /** The visible time. With the trigger it moves a whole period at a time, so a repeating curve stands still. */
  visible(now, period, speed) {
    let end = Math.max(now, this.window);
    if (this.held(period, speed) && now > this.window) end = Math.max(this.window, Math.floor(now / period + 1e-6) * period);
    return [end - this.window, end];
  }

  /**
   * The time that the axis calls zero. With the trigger, or when the window passes in a moment, nobody could read the running numbers,
   * and the axis stands still and starts from zero, as in a real oscilloscope. Otherwise it shows the time of the simulation.
   */
  zero([from], period, speed) { return this.held(period, speed) || this.window / speed < 1.5 ? from : 0; }

  /** The points of the traces of one graph inside the visible time. */
  points(kind, [from, to]) {
    return this.traces.filter((trace) => trace.kind === kind).map((trace) => {
      const list = [];
      for (let i = 0; i < trace.t.length; i++) if (trace.t[i] >= from - this.window / 200 && trace.t[i] <= to + 1e-12) list.push([trace.t[i], trace.y[i]]);
      return { ...trace, list };
    });
  }

  #range(kind, lists, moving, clock) {
    let low = 0, high = 0;
    for (const { list } of lists) for (const [, y] of list) { if (y < low) low = y; if (y > high) high = y; }
    return this.axes[kind].range(low, high, moving, clock);
  }

  draw(now, period, speed, p) {
    this.period = period;
    const time = this.visible(now, period, speed), zero = this.zero(time, period, speed), clock = performance.now(), moving = now !== this.drawn;
    this.drawn = now;
    for (const kind of ['u', 'i']) {
      const canvas = this.canvases[kind], w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) continue;
      const ratio = devicePixelRatio || 1;
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
      const ctx = canvas.getContext('2d');
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const lists = this.points(kind, time), [low, high] = this.#range(kind, lists, moving, clock);
      const left = 46, right = w - 12, top = 26, bottom = h - 26;
      const X = (v) => left + (v - time[0]) / this.window * (right - left), Y = (v) => bottom - (v - low) / (high - low) * (bottom - top);
      ctx.font = '12px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      ctx.lineWidth = 1; ctx.strokeStyle = p.dots; ctx.fillStyle = p.muted;
      const milli = this.window < 1 ? 1000 : 1;
      const small = kind === 'i' && Math.max(-low, high) < 0.1 ? 1000 : 1;
      const number = (v, step) => localNumber(v.toFixed(Math.max(0, Math.min(6, -Math.floor(Math.log10(step) + 1e-9))))).replace(/^-/, '−');
      const yStep = niceStep(high - low, Math.max(2, Math.min(6, (bottom - top) / 28)));
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      for (let n = Math.ceil(low / yStep - 1e-6); n * yStep <= high * 1.0001 + 1e-12; n++) {
        const y = Math.round(Y(n * yStep)) + 0.5;
        ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(right, y);
        ctx.strokeStyle = n ? p.dots : p.muted; ctx.stroke();
        ctx.fillText(number(n * yStep * small, yStep * small), left - 6, y);
      }
      const xStep = niceStep(this.window, Math.max(2, Math.min(10, (right - left) / 60)));
      ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.strokeStyle = p.dots;
      for (let n = Math.ceil((time[0] - zero) / xStep - 1e-6); n * xStep <= time[1] - zero + xStep * 1e-6; n++) {
        const x = Math.round(X(zero + n * xStep)) + 0.5;
        ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke();
        if (x < right - 34) ctx.fillText(number(n * xStep * milli, xStep * milli), x, bottom + 9);
      }
      ctx.textAlign = 'right'; ctx.fillText(`t (${milli > 1 ? 'ms' : 's'})`, right, bottom + 9);
      ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.font = `600 ${ctx.font}`;
      ctx.fillStyle = p.ink; ctx.fillText(kind === 'u' ? `${this.symbol()} (V)` : `I (${small > 1 ? 'mA' : 'A'})`, 6, 2);
      ctx.save(); ctx.beginPath(); ctx.rect(left, 0, right - left, h); ctx.clip();
      ctx.lineWidth = 2; ctx.lineJoin = 'round';
      for (const { list, color } of lists) {
        ctx.strokeStyle = p.traces[COLORS.indexOf(color)]; ctx.beginPath();
        list.forEach(([x, y], i) => i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)));
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}
