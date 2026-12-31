// Solves the circuit. Modified nodal analysis: the unknowns are the node potentials and the currents of
// the branches that have (almost) no resistance. Time moves with TR-BDF2, which is accurate for
// oscillations and does not ring when a switch is flipped.
//
// An element is { id, type, a, b, ...values }, where a and b are node numbers.
// Voltage is V(a) - V(b), and current is positive from a to b through the element.
// A transistor goes from its collector a to its emitter b and has a third node, base. The voltage and the current from
// the base to the emitter are in the results as its branch 'base'.
// A supply voltage (vcc) and a ground (gnd) go from a to the common node GROUND, which is at zero potential.
// The coil of a relay goes from a to b, and its contact from the node from to the node to, or to the
// node rest when the coil does not pull. The results of the contact are the branches 'pulled' and 'rest'.

import { currentsOf, currentId, GROUND } from './model.js';

const GAMMA = 2 - Math.SQRT2;
const D = GAMMA / 2; // both stages weigh the new derivative with D * h
const A = 1 / (GAMMA * (2 - GAMMA));
const B = A - 1;
const TINY_R = 1e-6;       // ammeters, closed switches and ideal sources
const CAPACITOR_R = 1e-3;  // keeps the current finite when a capacitor is connected straight to a battery
const COIL_LEAK = 1e-6;    // S, where the current of a coil goes when a switch opens
const VOLTMETER_G = 1e-10; // S
const GMIN = 1e-12;        // S, across a diode
const LAMP_TAU = 0.05;     // s, how fast the filament warms up
const LAMP_POWER = 0.2;    // R ~ (U²)^0.2 gives I ~ U^0.6, as in real filament lamps
const LAMP_COLD = 1e-4;

const DIODES = {
  silicon: { nVt: 0.045, is: 2.5e-9, rs: 0.5 },
  ...Object.fromEntries(Object.entries({ red: 1.8, yellow: 2.0, green: 2.2, blue: 2.9, white: 2.9 })
    .map(([color, vf]) => [color, { nVt: 0.05, is: 0.02 / Math.exp(vf / 0.05), rs: 5 }])),
};
// Ebers and Moll: two junctions, and the current of one of them drives the current of the collector
const NPN = { nVt: 0.02585, is: 1e-14, reverse: 1, rb: 10 };
// The coil of a relay has inductance. The contact opens at half the current that closes it, and moving takes a while,
// so an alternating current holds it still.
const RELAY = { l: 0.1, release: 0.5, delay: 0.005 };
const BURN_TAU = 0.5;      // s, how fast a LED or a fuse warms up
/** The voltage that a LED needs to shine properly, at 20 mA. */
export const thresholdOf = (color) => DIODES[color].nVt * Math.log(0.02 / DIODES[color].is);
const diodeOf = (e) => e.type === 'led' ? DIODES[e.color] || DIODES.red : DIODES.silicon;

const isSource = (type) => ['battery', 'supply', 'ac', 'vcc'].includes(type);
const isStiff = (type) => isSource(type) || ['ammeter', 'switch', 'fuse', 'capacitor', 'gnd'].includes(type);
const conducts = (e) => !((e.type === 'switch' && !e.closed) || (e.type === 'fuse' && e.burnt));
export const isDynamic = (elements) => elements.some((e) => ['capacitor', 'inductor', 'ac', 'relay'].includes(e.type));
const isCoil = (e) => e.type === 'inductor' || e.type === 'relay';

const nodesOf = (e) => e.type === 'npn' ? [e.a, e.b, e.base] : e.type === 'relay' ? [e.a, e.b, e.from, e.to, e.rest] :
   [e.a, e.b];
/** The nodes that a component connects to each other, in groups. */
const groupsOf = (e) => e.type === 'relay' ? [[e.a, e.b], [e.from, e.closed ? e.to : e.rest]] : conducts(e) ? [nodesOf(e)] : [];
const fresh = { v: 0, i: 0, heat: 0, vd: 0, be: 0, bc: 0, arm: 0, on: false };

/** SPICE's limit on how far the exponential of a junction may jump from one round to the next. */
function limited(v, old, { nVt, is }) {
  const critical = nVt * Math.log(nVt / (Math.SQRT2 * is));
  if (v <= critical || Math.abs(v - old) <= 2 * nVt) return v;
  if (old <= 0) return nVt * Math.log(Math.max(v / nVt, 1));
  const arg = 1 + (v - old) / nVt;
  return arg > 0 ? old + nVt * Math.log(arg) : critical;
}
/** The current of a junction and how fast it grows with the voltage. */
function junction(v, { nVt, is }) {
  const grow = Math.exp(Math.min(v / nVt, 200));
  return { g: is / nVt * grow, i: is * (grow - 1) };
}

/** Solves the dense system in place. A row without a pivot gets the value 0. */
function gauss(m, rhs, n) {
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    if (p !== c) { [m[p], m[c]] = [m[c], m[p]]; const x = rhs[p]; rhs[p] = rhs[c]; rhs[c] = x; }
    const row = m[c];
    if (Math.abs(row[c]) < 1e-18) { row.fill(0); row[c] = 1; rhs[c] = 0; continue; }
    for (let r = c + 1; r < n; r++) {
      const f = m[r][c] / row[c];
      if (!f) continue;
      for (let k = c; k < n; k++) m[r][k] -= f * row[k];
      rhs[r] -= f * rhs[c];
    }
  }
  for (let r = n - 1; r >= 0; r--) {
    let sum = rhs[r];
    for (let k = r + 1; k < n; k++) sum -= m[r][k] * rhs[k];
    rhs[r] = sum / m[r][r];
  }
}

function unionFind() {
  const parent = new Map();
  const find = (x) => {
    if (!parent.has(x)) parent.set(x, x);
    while (parent.get(x) !== x) x = parent.get(x);
    return x;
  };
  return { find, join: (x, y) => parent.set(find(x), find(y)) };
}

export class Simulation {
  elements = [];
  probes = [];
  t = 0;
  states = new Map();   // what a component remembers: charge, coil current, filament heat
  carry = 0;
  burnt = [];           // ids of the LEDs and the fuses that have burnt since the last look

  /**
   * Takes a new circuit into use. Components with a familiar id keep their charge and current.
   * probes: [{ id, node, current: [[element id, factor]] or null, into: the same for every branch, graph }]. In their results v is the potential.
   * zeros: the nodes that the user wants at zero potential. The first one in each part of the circuit counts.
   * graphs: whether a component has a graph. Time also passes for a graph, even if nothing in the circuit changes by itself.
   */
  load(elements, probes = [], zeros = [], graphs = false) {
    this.probes = probes; this.wantedZeros = zeros;
    this.elements = elements.map((e) => ({ ...e }));
    const old = this.states;
    this.states = new Map(this.elements.map((e) => [e.id, old.get(e.id)?.type === e.type
      ? old.get(e.id) : { type: e.type, ...fresh }]));
    this.ids = [...this.elements.flatMap(currentsOf), ...probes.map((e) => e.id)];
    for (const e of this.elements) if (e.type === 'relay') Object.assign(e, { l: RELAY.l, closed: this.states.get(e.id).on });
    this.burnt = [];
    this.dynamic = isDynamic(this.elements) || graphs || probes.some((probe) => probe.graph);
    this.results = new Map(this.ids.map((id) => [id, { v: 0, i: 0 }]));
    for (const e of probes) this.results.set(e.id, { v: NaN, i: NaN });
    this.relays = this.elements.some((e) => e.type === 'relay');
    this.#index();
    this.period = Math.max(0, ...this.elements.filter((e) => e.type === 'ac').map((e) => 1 / e.freq));
    this.#clearMeans();
    this.settle();
  }

  reset() {
    this.t = 0; this.carry = 0;
    for (const s of this.states.values()) Object.assign(s, fresh);
    if (this.closed.length) { for (const e of this.elements) if (e.type === 'relay') e.closed = false; this.#index(); }
    this.#clearMeans();
    this.settle();
  }

  /** Numbers the unknowns and grounds one node in every separate part of the circuit. */
  #index() {
    const parts = unionFind();
    for (const e of this.elements) { nodesOf(e).forEach(parts.find); for (const [first, ...rest] of groupsOf(e)) for (const node of rest) parts.join(first, node); }
    const grounded = new Map();
    const zeros = new Map(); // for every part with a source: { source: its id } if the negative pole is at zero, or { chosen: number in the list of wanted ones }
    if (this.elements.some((e) => e.b === GROUND)) grounded.set(parts.find(GROUND), GROUND); // its symbol already shows where the zero is
    for (const e of this.elements) if (isSource(e.type) && !grounded.has(parts.find(e.b))) { grounded.set(parts.find(e.b), e.b); zeros.set(parts.find(e.b), { source: e.id }); }
    /** The nodes whose potential is known: those connected to a source or a ground. */
    const powered = new Set(grounded.keys());
    this.wantedZeros.forEach((node, chosen) => { const part = parts.find(node); if (zeros.get(part)?.source) { grounded.set(part, node); zeros.set(part, { chosen }); } });
    this.zeros = [...zeros.values()];
    this.known = new Set(this.elements.flatMap(nodesOf).filter((node) => powered.has(parts.find(node))));
    this.unknown = new Map();
    let n = 0;
    for (const e of this.elements) for (const node of nodesOf(e)) {
      const part = parts.find(node);
      if (!grounded.has(part)) grounded.set(part, node);
      if (!this.unknown.has(node)) this.unknown.set(node, grounded.get(part) === node ? -1 : n++);
    }
    for (const e of this.elements) {
      e.na = this.unknown.get(e.a); e.nb = this.unknown.get(e.b);
      if (isStiff(e.type) && conducts(e)) e.row = n++;
      if (e.type === 'diode' || e.type === 'led') e.row = n++; // the node between the junction and its resistance
      if (e.type === 'npn') { e.nbase = this.unknown.get(e.base); e.row = n++; } // the same inside the base
      if (e.type === 'relay') e.contact = { na: this.unknown.get(e.from), nb: this.unknown.get(e.closed ? e.to : e.rest), row: n++ };
    }
    this.n = n;
  }

  /** mode 'dc': the final steady state. Otherwise k = D * h and history(state) gives the fixed part of v or i. */
  #solve(mode, t, k, history) {
    const { n, elements } = this;
    const diodes = elements.filter((e) => e.type === 'diode' || (e.type === 'led' && !e.burnt));
    const transistors = elements.filter((e) => e.type === 'npn');
    const lamps = mode === 'dc' ? elements.filter((e) => e.type === 'lamp' && e.heats) : [];
    if (this.matrix?.length !== n) { this.matrix = Array.from({ length: n }, () => new Float64Array(n)); }
    const m = this.matrix; // the same memory every time, because this runs thousands of times a second
    let x;
    for (let round = 0; round < 200; round++) {
      for (const row of m) row.fill(0);
      const rhs = new Float64Array(n);
      const conductance = (a, b, g) => {
        if (a >= 0) m[a][a] += g;
        if (b >= 0) m[b][b] += g;
        if (a >= 0 && b >= 0) { m[a][b] -= g; m[b][a] -= g; }
      };
      const current = (a, b, i) => { if (a >= 0) rhs[a] -= i; if (b >= 0) rhs[b] += i; };
      const branch = (e, r, v) => { // V(a) - V(b) - r * i = v
        if (e.na >= 0) { m[e.na][e.row] += 1; m[e.row][e.na] += 1; }
        if (e.nb >= 0) { m[e.nb][e.row] -= 1; m[e.row][e.nb] -= 1; }
        m[e.row][e.row] -= r; rhs[e.row] = v;
      };
      for (const e of elements) {
        const s = this.states.get(e.id);
        switch (e.type) {
          case 'battery': branch(e, Math.max(e.r, TINY_R), e.u); break;
          case 'supply': case 'vcc': branch(e, TINY_R, e.u); break;
          case 'ac': branch(e, TINY_R, e.u * Math.SQRT2 * Math.sin(2 * Math.PI * e.freq * t)); break;
          case 'ammeter': case 'gnd': branch(e, TINY_R, 0); break;
          case 'switch': if (e.closed) branch(e, TINY_R, 0); break;
          case 'voltmeter': conductance(e.na, e.nb, VOLTMETER_G); break;
          case 'fuse': if (!e.burnt) branch(e, TINY_R, 0); break;
          case 'resistor': case 'resistorUS': conductance(e.na, e.nb, 1 / Math.max(e.r, TINY_R)); break;
          case 'rheostat': conductance(e.na, e.nb, 1 / Math.max(e.r * e.position, 1e-3)); break;
          case 'lamp': conductance(e.na, e.nb, 1 / this.#lampR(e, s)); break;
          case 'capacitor':
            if (mode === 'dc') { m[e.row][e.row] = 1; break; }
            branch(e, CAPACITOR_R + k / e.c, history(s, 'v', k / e.c)); break;
          case 'relay': branch(e.contact, TINY_R, 0); // and the coil:
          case 'inductor': { // eslint-disable-line no-fallthrough
            if (mode === 'dc') { conductance(e.na, e.nb, 1 / Math.max(e.r, TINY_R)); break; }
            const q = k / e.l, d = 1 + q * e.r;
            conductance(e.na, e.nb, q / d + COIL_LEAK);
            current(e.na, e.nb, history(s, 'i', q) / d);
            break;
          }
          case 'diode': case 'led': {
            const { nVt, is, rs } = diodeOf(e);
            if (e.burnt) { conductance(e.na, e.row, GMIN); conductance(e.row, e.nb, 1 / rs); break; }
            const j = junction(s.vd, { nVt, is }), g = j.g + GMIN, i = j.i + GMIN * s.vd;
            conductance(e.na, e.row, g); current(e.na, e.row, i - g * s.vd);
            conductance(e.row, e.nb, 1 / rs);
            break;
          }
          case 'npn': {
            const { reverse, rb } = NPN, base = e.row, be = junction(s.be, NPN), bc = junction(s.bc, NPN);
            conductance(e.nbase, base, 1 / rb);
            const gBe = be.g / e.beta + GMIN, gBc = bc.g / reverse + GMIN;
            conductance(base, e.nb, gBe); current(base, e.nb, be.i / e.beta + GMIN * s.be - gBe * s.be);
            conductance(base, e.na, gBc); current(base, e.na, bc.i / reverse + GMIN * s.bc - gBc * s.bc);
            // From the collector to the emitter goes what the voltages of both junctions tell
            const fixed = be.i - bc.i - be.g * s.be + bc.g * s.bc;
            for (const [row, sign] of [[e.na, 1], [e.nb, -1]]) if (row >= 0) {
              m[row][base] += sign * (be.g - bc.g);
              if (e.nb >= 0) m[row][e.nb] -= sign * be.g;
              if (e.na >= 0) m[row][e.na] += sign * bc.g;
              rhs[row] -= sign * fixed;
            }
            s.line = { fixed, be: be.g, bc: bc.g, gBc, iBc: bc.i / reverse + GMIN * s.bc - gBc * s.bc };
          }
        }
      }
      gauss(m, rhs, n);
      x = rhs;
      let change = 0;
      const follow = (s, key, wanted, kind) => { // Newton's method
        const v = limited(wanted, s[key], kind);
        change = Math.max(change, Math.abs(v - s[key]), Math.abs(v - wanted));
        s[key] = v;
      };
      for (const e of diodes) follow(this.states.get(e.id), 'vd', this.#at(x, e.na) - x[e.row], diodeOf(e));
      for (const e of transistors) {
        const s = this.states.get(e.id);
        follow(s, 'be', x[e.row] - this.#at(x, e.nb), NPN);
        follow(s, 'bc', x[e.row] - this.#at(x, e.na), NPN);
      }
      for (const e of lamps) {
        const s = this.states.get(e.id);
        const heat = ((this.#at(x, e.na) - this.#at(x, e.nb)) / e.u) ** 2;
        change = Math.max(change, Math.abs(heat - s.heat) / (heat + 1e-3));
        s.heat = heat;
      }
      if (change < 1e-7) break;
    }
    for (const e of elements) this.#result(e, x, mode, k, history);
    for (const probe of this.probes) {
      const out = this.results.get(probe.id);
      out.v = this.known.has(probe.node) ? this.#at(x, this.unknown.get(probe.node)) : NaN;
      const total = (parts) => parts.reduce((sum, [id, factor]) => sum + factor * this.results.get(id).i, 0);
      // Where wires branch: all that comes to the point, which is also all that leaves it
      out.i = probe.current ? total(probe.current) : probe.into ? probe.into.reduce((sum, branch) => sum + Math.max(0, total(branch)), 0) : NaN;
    }
  }

  #at = (x, node) => node < 0 ? 0 : x[node];

  #lampR(e, s) {
    const hot = e.u / e.i;
    return e.heats ? hot * ((s.heat + LAMP_COLD) / (1 + LAMP_COLD)) ** LAMP_POWER : hot;
  }

  #result(e, x, mode, k, history) {
    const s = this.states.get(e.id), out = this.results.get(e.id);
    const v = out.v = this.#at(x, e.na) - this.#at(x, e.nb);
    switch (e.type) {
      case 'voltmeter': out.i = 0; break;
      case 'resistor': case 'resistorUS': out.i = v / Math.max(e.r, TINY_R); break;
      case 'rheostat': out.i = v / Math.max(e.r * e.position, 1e-3); break;
      case 'lamp': out.i = v / this.#lampR(e, s); break;
      case 'switch': case 'fuse': out.i = conducts(e) ? x[e.row] : 0; break;
      case 'diode': case 'led': out.i = e.burnt ? 0 : (x[e.row] - this.#at(x, e.nb)) / diodeOf(e).rs; break;
      case 'capacitor': out.i = mode === 'dc' ? 0 : x[e.row]; out.inner = v - CAPACITOR_R * out.i; break;
      case 'relay': {
        for (const [branch, node, on] of [['pulled', e.to, e.closed], ['rest', e.rest, !e.closed]]) {
          const contact = this.results.get(currentId(e.id, branch));
          contact.v = this.#at(x, this.unknown.get(e.from)) - this.#at(x, this.unknown.get(node));
          contact.i = on ? x[e.contact.row] : 0;
        }
      } // and the coil:
      case 'inductor': {
        if (mode === 'dc') { out.i = v / Math.max(e.r, TINY_R); break; }
        const q = k / e.l;
        out.core = (history(s, 'i', q) + q * v) / (1 + q * e.r);
        out.i = out.core; out.inner = v - e.r * out.core;
        break;
      }
      case 'npn': {
        const { line } = s, be = x[e.row] - this.#at(x, e.nb), bc = x[e.row] - this.#at(x, e.na), second = this.results.get(currentId(e.id, 'base'));
        out.i = line.fixed + line.be * be - line.bc * bc - line.gBc * bc - line.iBc;
        second.v = this.#at(x, e.nbase) - this.#at(x, e.nb);
        second.i = (this.#at(x, e.nbase) - x[e.row]) / NPN.rb;
        break;
      }
      default: out.i = x[e.row];
    }
  }

  /** The state right after a change, before any time passes. */
  settle() {
    if (!this.n) return;
    if (!this.dynamic) { this.#solve('dc', 0); return; }
    this.#solve('step', this.t, 1e-9, (s, key) => s[key]);
    this.#remember(false);
  }

  /** Keeps the slopes that the next step starts from, and the new charge and coil current if time passed. */
  #remember(moved) {
    for (const e of this.elements) {
      const s = this.states.get(e.id), r = this.results.get(e.id);
      if (e.type === 'capacitor') { if (moved) s.v = r.inner; s.slope = r.i; }
      if (isCoil(e)) { if (moved) s.i = r.core; s.slope = r.inner; }
    }
  }

  /**
   * Too much current burns a LED or a fuse. Its heat goes towards the square of the current, and 1 is what it stands: a little
   * too much takes a few seconds, and much too much no time at all.
   */
  #warm(h) {
    let cut = false;
    for (const e of this.elements) if (((e.type === 'led' && e.burns) || e.type === 'fuse') && !e.burnt) {
      const s = this.states.get(e.id), { i } = this.results.get(e.id);
      s.heat += (((e.type === 'led' ? Math.max(0, i) : i) / e.max) ** 2 - s.heat) * (1 - Math.exp(-h / BURN_TAU));
      if (s.heat > 1.0001) { e.burnt = true; s.heat = 0; s.vd = 0; this.burnt.push(e.id); cut ||= e.type === 'fuse'; }
    }
    if (cut) { this.#index(); this.settle(); } // the circuit is in other parts now
  }

  /** The coils of the relays pull their contacts or let them go. */
  #pull(h) {
    let turned = false;
    for (const e of this.elements) if (e.type === 'relay') {
      const s = this.states.get(e.id), i = Math.abs(this.results.get(e.id).i);
      const towards = i >= e.pull * 0.999999 ? 1 : i < e.pull * RELAY.release ? -1 : s.on ? 1 : -1;
      s.arm = Math.min(1, Math.max(0, s.arm + towards * h / RELAY.delay));
      if (s.on ? s.arm === 0 : s.arm === 1) { s.on = e.closed = !s.on; turned = true; }
    }
    if (turned) { this.#index(); this.settle(); }
  }
  /** The ids of the relays whose coil has pulled the contact. */
  get closed() { return this.elements.filter((e) => e.type === 'relay' && e.closed).map((e) => e.id); }

  /** Real time goes by in a circuit where nothing else changes with time. */
  age(dt) { if (!this.dynamic && this.n) this.#warm(dt); }

  #step(h) {
    const k = D * h;
    this.#solve('step', this.t + GAMMA * h, k, (s, key, q) => s[key] + q * s.slope);
    for (const e of this.elements) {
      const s = this.states.get(e.id), r = this.results.get(e.id);
      if (e.type === 'capacitor') s.middle = r.inner;
      if (isCoil(e)) s.middle = r.core;
    }
    this.#solve('step', this.t + h, k, (s, key) => A * s.middle - B * s[key]);
    this.#remember(true);
    this.t += h;
    this.#warm(h);
    if (this.relays) this.#pull(h);
    for (const e of this.elements) if (e.type === 'lamp') {
      const s = this.states.get(e.id);
      s.heat += ((this.results.get(e.id).v / e.u) ** 2 - s.heat) * (1 - Math.exp(-h / LAMP_TAU));
    }
  }

  /** A step that is short compared with everything that happens in the circuit. */
  #stepSize(frame) {
    const of = (type, key) => this.elements.filter((e) => e.type === type).map((e) => e[key]);
    const resistances = [...of('resistor', 'r'), ...of('resistorUS', 'r'), ...this.elements.filter((e) => e.type === 'lamp').map((e) => e.u / e.i)].filter((r) => r > 0);
    const c = Math.min(...of('capacitor', 'c')), l = Math.min(...of('inductor', 'l'));
    let h = Math.min(frame, this.relays ? RELAY.delay / 10 : 0.005);
    if (resistances.length) h = Math.min(h, c * Math.min(...resistances) / 10, l / Math.max(...resistances) / 10);
    h = Math.min(h, 2 * Math.PI * Math.sqrt(l * c) / 80, ...of('ac', 'freq').map((f) => 1 / f / 100));
    const heavy = this.elements.some((e) => e.type === 'npn'); // each step takes several rounds
    const budget = Math.min(heavy ? 100 : 600, Math.max(15, 2e6 / (this.n + 4) ** 3 * 20));
    h = Math.max(h, frame / budget);
    // A whole number of steps in a period makes the effective values exact.
    return this.period ? this.period / Math.ceil(this.period / Math.min(h, this.period / 40)) : h;
  }

  /** Lets the given time pass. frame is the usual size of dt, and onStep(t) is called after every step. */
  run(dt, frame, onStep) {
    if (!this.n || !this.dynamic) return;
    const h = this.#stepSize(frame);
    this.carry = Math.min(this.carry + dt, 1000 * h);
    const started = performance.now();
    while (this.carry >= h * 0.999999) {
      this.#step(h);
      this.carry -= h;
      if (this.period) this.#collect(h);
      onStep?.(this.t);
      if (performance.now() - started > 25) { this.carry = 0; break; } // a slow computer slows the time down
    }
    if (this.carry < 0) this.carry = 0;
  }

  // Means over one period, for the readings of an alternating current circuit
  #clearMeans() {
    this.sums = new Map(this.ids.map((id) => [id, [0, 0, 0, 0, 0]]));
    this.means = null; this.collected = 0;
  }

  #collect(h) {
    for (const id of this.ids) {
      const { v, i } = this.results.get(id), s = this.sums.get(id);
      s[0] += v * v * h; s[1] += i * i * h; s[2] += v * h; s[3] += i * h; s[4] += v * i * h;
    }
    this.collected += h;
    if (this.collected < this.period - h / 2) return;
    this.means = this.#average();
    for (const s of this.sums.values()) s.fill(0);
    this.collected = 0;
  }

  #average() {
    const T = this.collected;
    return new Map([...this.sums].map(([id, [vv, ii, v, i, p]]) => [id,
      { vRms: Math.sqrt(vv / T), iRms: Math.sqrt(ii / T), v: v / T, i: i / T, p: p / T }]));
  }

  /** { v, i, p } as a meter shows them. mode: 'auto', 'mean' or 'rms'. */
  reading(id, mode = 'auto') {
    const now = this.results.get(id);
    if (!now) return { v: 0, i: 0, p: 0 };
    if (!this.period) return { v: now.v, i: now.i, p: now.v * now.i };
    const m = (this.means || (this.collected ? this.#average() : null))?.get(id);
    if (!m) return { v: 0, i: 0, p: 0 };
    return mode === 'mean' ? { v: m.v, i: m.i, p: m.p } : { v: m.vRms, i: m.iRms, p: m.p };
  }

  /** How brightly a lamp or a LED shines: 0 is dark and 1 is its normal brightness. */
  glow(id) {
    const e = this.elements.find((el) => el.id === id);
    if (!e) return 0;
    const r = this.results.get(id);
    if (e.type === 'led') return Math.max(0, r.i) / 0.02;
    if (!e.heats) return this.period ? this.reading(id).p / (e.u * e.i) : r.v * r.i / (e.u * e.i);
    return this.states.get(id).heat ** 0.8;
  }

  /** The ids of the sources whose poles are joined without any resistance. */
  shorted() {
    const joined = unionFind();
    for (const e of this.elements) if (e.type === 'ammeter' || e.type === 'gnd' || (['switch', 'fuse'].includes(e.type) && conducts(e))) joined.join(e.a, e.b); else if (e.type === 'relay') joined.join(e.from, e.closed ? e.to : e.rest);
    const ideal = this.elements.filter((e) => isSource(e.type) && !e.r);
    return ideal.filter((e) => (e.u && joined.find(e.a) === joined.find(e.b))
      || Math.abs(this.results.get(e.id).i) > 1e4).map((e) => e.id);
  }
}
