import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../public/solver.js';
import { example } from '../public/examples.js';
import { connections, newComponent, normalize, probesOf, wireCurrents } from '../public/model.js';

const near = (value, expected, tolerance = 0.005) => assert.ok(Math.abs(value - expected) <= Math.abs(expected) * tolerance + 1e-8, `${value} should be ${expected}`);
const battery = (u, r = 0) => ({ id: 1, type: 'battery', a: 1, b: 0, u, r });
const sim = (...elements) => { const s = new Simulation(); s.load(elements); return s; };
const pass = (s, time, onStep) => { for (let i = 0; i < 100; i++) s.run(time / 100, time / 100, onStep); };

test('Ohm, internal resistance, and meters', () => {
  const s = sim(battery(4.5, 1), { id: 2, type: 'ammeter', a: 1, b: 2 }, { id: 3, type: 'resistor', a: 2, b: 0, r: 8 }, { id: 4, type: 'voltmeter', a: 2, b: 0 });
  near(s.reading(2).i, 0.5); near(s.reading(4).v, 4); near(s.reading(1).i, -0.5);
});
test('parallel resistors divide the current', () => {
  const s = sim(battery(6), { id: 2, type: 'resistor', a: 1, b: 0, r: 10 }, { id: 3, type: 'resistor', a: 1, b: 0, r: 30 });
  near(s.reading(1).i, -0.8); near(s.reading(3).i, 0.2);
});
test('a voltmeter over an open switch shows the voltage of the battery', () => {
  const s = sim(battery(4.5), { id: 2, type: 'switch', a: 1, b: 2, closed: false }, { id: 3, type: 'voltmeter', a: 1, b: 2 }, { id: 4, type: 'resistor', a: 2, b: 0, r: 10 });
  near(s.reading(3).v, 4.5); near(s.reading(4).i, 0);
});
test('a lamp has its rated current at its rated voltage and resists less when colder', () => {
  const lamp = { id: 2, type: 'lamp', a: 1, b: 0, u: 3.5, i: 0.2, heats: true };
  near(sim(battery(3.5), lamp).reading(2).i, 0.2);
  near(sim(battery(1.75), lamp).reading(2).i, 0.2 * 0.5 ** 0.6);
  near(sim(battery(1.75), { ...lamp, heats: false }).reading(2).i, 0.1);
});
test('a red LED with a resistor', () => {
  const led = { id: 3, type: 'led', a: 2, b: 0, color: 'red' }, r = { id: 2, type: 'resistor', a: 1, b: 2, r: 150 };
  const s = sim(battery(4.5), r, led);
  assert.ok(s.reading(3).v > 1.7 && s.reading(3).v < 2.1); near(s.reading(3).i, (4.5 - s.reading(3).v) / 150);
  near(sim(battery(4.5), r, { ...led, a: 0, b: 2 }).reading(2).i, 0);
  assert.ok(sim(battery(4.5), { ...led, a: 1 }).reading(3).i < 1, 'finite without a resistor');
});
test('a capacitor charges and keeps its charge', () => {
  const parts = [battery(10), { id: 2, type: 'switch', a: 1, b: 2, closed: true }, { id: 3, type: 'resistor', a: 2, b: 3, r: 1000 }, { id: 4, type: 'capacitor', a: 3, b: 0, c: 1e-3 }];
  const s = sim(...parts);
  near(s.results.get(3).i, 0.01);
  pass(s, 1);
  near(s.results.get(4).v, 10 * (1 - Math.exp(-1)));
  const v = s.results.get(4).v;
  parts[1] = { ...parts[1], closed: false };
  s.load(parts); pass(s, 1);
  near(s.results.get(4).v, v);
  s.reset(); assert.equal(s.t, 0); near(s.results.get(4).v, 0);
});
test('a coil slows the current down', () => {
  const s = sim(battery(10), { id: 2, type: 'resistor', a: 1, b: 2, r: 9 }, { id: 3, type: 'inductor', a: 2, b: 0, l: 5, r: 1 });
  near(s.results.get(3).i, 0); pass(s, 0.5);
  near(s.results.get(3).i, 1 - Math.exp(-1));
});
test('LC oscillation keeps its frequency and size', () => {
  const parts = [battery(5), { id: 2, type: 'switch', a: 1, b: 2, closed: true }, { id: 3, type: 'capacitor', a: 2, b: 0, c: 1e-3 }, { id: 5, type: 'switch', a: 2, b: 3, closed: false }, { id: 4, type: 'inductor', a: 3, b: 0, l: 1, r: 0 }];
  const s = sim(...parts); pass(s, 0.1);
  s.load(parts.map((p) => p.type === 'switch' ? { ...p, closed: p.id === 5 } : p));
  pass(s, 2 * Math.PI * Math.sqrt(1e-3) * 5);
  near(s.results.get(3).v, 5, 0.02);
});
test('effective values and reactance', () => {
  const ac = { id: 1, type: 'ac', a: 1, b: 0, u: 5, freq: 50 };
  let s = sim(ac, { id: 2, type: 'resistor', a: 1, b: 0, r: 10 }); pass(s, 0.1);
  near(s.reading(2).v, 5, 1e-3); near(s.reading(2).i, 0.5, 1e-3); near(s.reading(2).p, 2.5, 1e-3); near(s.reading(2, 'mean').v, 0, 0) ;
  s = sim(ac, { id: 2, type: 'resistor', a: 1, b: 2, r: 100 }, { id: 3, type: 'capacitor', a: 2, b: 0, c: 1e-5 }); pass(s, 0.5);
  near(s.reading(2).i, 5 / Math.hypot(100, 1 / (2 * Math.PI * 50 * 1e-5)));
  s = sim(ac, { id: 2, type: 'resistor', a: 1, b: 2, r: 20 }, { id: 3, type: 'inductor', a: 2, b: 0, l: 0.1, r: 1 }); pass(s, 0.5);
  near(s.reading(2).i, 5 / Math.hypot(21, 2 * Math.PI * 50 * 0.1));
});
test('a bridge rectifier with a smoothing capacitor', () => {
  const s = sim({ id: 1, type: 'ac', a: 1, b: 2, u: 10, freq: 50 }, ...[[1, 3], [2, 3], [0, 1], [0, 2]].map(([a, b], i) => ({ id: 2 + i, type: 'diode', a, b })),
    { id: 6, type: 'resistor', a: 3, b: 0, r: 1000 }, { id: 7, type: 'capacitor', a: 3, b: 0, c: 1e-3 });
  pass(s, 0.5);
  const v = s.reading(6, 'mean').v;
  assert.ok(v > 12 && v < 13.5, String(v)); near(s.reading(6).v, v, 0.01);
});
test('opening a switch on a coil with a flyback diode', () => {
  const parts = [battery(5), { id: 2, type: 'switch', a: 1, b: 2, closed: true }, { id: 3, type: 'inductor', a: 2, b: 0, l: 1, r: 10 }, { id: 4, type: 'diode', a: 0, b: 2 }];
  const s = sim(...parts); pass(s, 1); near(s.results.get(3).i, 0.5);
  s.load(parts.map((p) => p.id === 2 ? { ...p, closed: false } : p));
  near(s.results.get(4).i, 0.5, 0.01); assert.ok(s.results.get(3).v < 0 && s.results.get(3).v > -2);
  pass(s, 1); near(s.results.get(3).i, 0);
});
test('short circuits are found', () => {
  assert.deepEqual(sim(battery(4.5), { id: 2, type: 'ammeter', a: 1, b: 0 }).shorted(), [1]);
  assert.deepEqual(sim(battery(4.5, 0.5), { id: 2, type: 'ammeter', a: 1, b: 0 }).shorted(), []);
  assert.deepEqual(sim(battery(4.5), { ...battery(3), id: 2 }).shorted(), [1, 2]);
  assert.deepEqual(sim(battery(4.5), { id: 2, type: 'resistor', a: 1, b: 0, r: 1 }).shorted(), []);
});
test('loose and separate parts do not break anything', () => {
  const s = sim(battery(4.5), { id: 2, type: 'resistor', a: 5, b: 6, r: 1 }, { id: 3, type: 'voltmeter', a: 1, b: 7 }, { id: 4, type: 'diode', a: 8, b: 9 }, { id: 5, type: 'battery', a: 11, b: 10, u: 9, r: 0 });
  for (const r of s.results.values()) assert.ok(Number.isFinite(r.v) && Number.isFinite(r.i));
  near(s.reading(3).v, 0); near(s.reading(5).v, 9);
});

test('a LED burns when its current is too large for too long', () => {
  const led = { id: 3, type: 'led', a: 2, b: 0, color: 'red', max: 0.03, burns: true, burnt: false };
  const circuit = (u, r, values = {}) => sim(battery(u), { id: 2, type: 'resistor', a: 1, b: 2, r }, { ...led, ...values });
  const life = (s) => { for (let n = 0; n < 1200; n++) { s.age(1 / 60); if (s.burnt.length) return n / 60; } return Infinity; };
  assert.equal(life(circuit(4.5, 150)), Infinity, '17 mA is safe');
  assert.equal(life(circuit(9, 50, { burns: false })), Infinity);
  assert.equal(life(circuit(-9, 50)), Infinity, 'the wrong way round');
  const little = life(circuit(4.5, 78)), much = life(circuit(9, 50));
  assert.ok(little > 0.3 && little < 5, `a little too much: ${little} s`); assert.ok(much < 0.1);
  const s = circuit(9, 50, { burnt: true });
  near(s.results.get(3).i, 0); near(s.results.get(2).v, 0, 1e-3);
});
test('a LED burns during a simulation in time, and cuts the current', () => {
  const s = sim(battery(9), { id: 2, type: 'resistor', a: 1, b: 2, r: 50 }, { id: 3, type: 'led', a: 2, b: 0, color: 'blue', max: 0.03, burns: true, burnt: false }, { id: 4, type: 'capacitor', a: 1, b: 0, c: 1e-6 });
  assert.ok(s.results.get(3).i > 0.05); pass(s, 0.5);
  assert.deepEqual(s.burnt, [3]); near(s.results.get(3).i, 0);
});

test('an adjustable source is an ideal battery', () => {
  const supply = { id: 1, type: 'supply', a: 1, b: 0, u: 6 }, s = sim(supply, { id: 2, type: 'resistor', a: 1, b: 0, r: 12 });
  near(s.reading(2).i, 0.5); near(s.reading(2).v, 6); assert.deepEqual(s.zeros, [{ source: 1 }]);
  assert.deepEqual(sim(supply, { id: 2, type: 'ammeter', a: 1, b: 0 }).shorted(), [1]);
});

// ---- Transistor ----
const npnSim = (elements) => { const s = new Simulation(); s.load(elements); return s; };
const drive = (rb, rc, beta = 100, u = 9) => npnSim([
  { id: 1, type: 'battery', a: 1, b: 0, u, r: 0 }, { id: 2, type: 'resistor', a: 1, b: 2, r: rb },
  { id: 3, type: 'resistor', a: 1, b: 3, r: rc }, { id: 4, type: 'npn', a: 3, b: 0, base: 2, beta }]);
test('a transistor multiplies the base current until it saturates', () => {
  for (const beta of [50, 100, 300]) {
    const s = drive(1e6, 1000, beta), c = s.reading(4), b = s.reading('4:base');
    assert.ok(Math.abs(c.i / b.i - beta) < beta * 1e-3, `${c.i / b.i}`);
    assert.ok(b.v > 0.55 && b.v < 0.75, String(b.v));
    assert.ok(Math.abs(b.i - (9 - b.v) / 1e6) < 1e-10 && Math.abs(c.i - (9 - c.v) / 1000) < 1e-9);
  }
  const s = drive(1e4, 1000);
  assert.ok(s.reading(4).v < 0.2 && s.reading(4).v > 0, String(s.reading(4).v));
  assert.ok(s.reading(4).i < 0.009 && s.reading(4).i > 0.0087);
});
test('without a base current a transistor is off, and nothing breaks when a terminal is loose', () => {
  const off = npnSim([{ id: 1, type: 'battery', a: 1, b: 0, u: 9, r: 0 }, { id: 3, type: 'resistor', a: 1, b: 3, r: 1000 }, { id: 4, type: 'npn', a: 3, b: 0, base: 2, beta: 100 }]);
  assert.ok(Math.abs(off.reading(4).i) < 1e-8 && Math.abs(off.reading(4).v - 9) < 1e-3);
  for (const [a, b, base] of [[5, 0, 1], [1, 5, 2], [5, 6, 7], [1, 0, 1], [0, 1, 1], [1, 1, 0], [1, 0, 0], [0, 1, 0]]) {
    const s = npnSim([{ id: 1, type: 'battery', a: 1, b: 0, u: 9, r: 0 }, { id: 4, type: 'npn', a, b, base, beta: 100 }]);
    for (const id of [1, 4, -4]) assert.ok(Number.isFinite(s.reading(id).i) && Number.isFinite(s.reading(id).v), `${a},${b},${base}`);
  }
});
test('currents add up in every node of random transistor circuits', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = (n) => Math.floor(random() * n);
  for (let round = 0; round < 400; round++) {
    const elements = [{ id: 1, type: 'battery', a: 1, b: 0, u: 1 + 20 * random(), r: 0 }], nodes = 4 + pick(4);
    for (let id = 2; id < 6 + pick(6); id++) { const a = pick(nodes); elements.push({ id, type: 'resistor', a, b: (a + 1 + pick(nodes - 1)) % nodes, r: 10 ** (1 + 5 * random()) }); }
    for (let id = 20; id < 21 + pick(4); id++) elements.push({ id, type: 'npn', a: pick(nodes), b: pick(nodes), base: pick(nodes), beta: 20 + 300 * random() });
    const s = npnSim(elements), sum = new Array(nodes).fill(0);
    let most = 0;
    for (const e of elements) {
      const { i } = s.reading(e.id); most = Math.max(most, Math.abs(i));
      sum[e.a] -= i; sum[e.b] += i;
      if (e.type !== 'npn') continue;
      const c = s.reading(e.id), b = s.reading(`${e.id}:base`), state = s.states.get(e.id);
      sum[e.base] -= b.i; sum[e.b] += b.i; most = Math.max(most, Math.abs(b.i));
      // The junctions really have the currents that Ebers and Moll give
      const f = 1e-14 * (Math.exp(state.be / 0.02585) - 1), r = 1e-14 * (Math.exp(state.bc / 0.02585) - 1);
      assert.ok(Math.abs(c.i - (f - 2 * r)) < 1e-4 * (Math.abs(f) + Math.abs(r)) + 1e-9, `round ${round}: ${c.i} is not ${f - 2 * r}`);
    }
    for (const left of sum) assert.ok(Math.abs(left) < 1e-6 * most + 1e-9, `round ${round}: ${left} of ${most}`);
  }
});

// ---- Relay ----
const relaySim = (u, more = {}, load = []) => { const s = new Simulation(); s.load([{ id: 1, type: 'battery', a: 1, b: 0, u, r: 0 }, { id: 2, type: 'switch', a: 1, b: 2, closed: true }, { id: 3, type: 'relay', a: 2, b: 0, from: 4, to: 5, rest: 7, r: 100, pull: 0.03, ...more },
  { id: 4, type: 'battery', a: 4, b: 6, u: 10, r: 0 }, { id: 5, type: 'resistor', a: 5, b: 6, r: 50 }, ...load]); return s; };
const elapse = (s, seconds) => { for (let i = 0; i < seconds * 60; i++) s.run(1 / 60, 1 / 60); };
test('a relay closes the other circuit when the current of its coil is large enough', () => {
  const s = relaySim(6);
  assert.deepEqual(s.closed, []); assert.ok(Math.abs(s.results.get(5).i) < 1e-9);
  elapse(s, 0.2);
  assert.deepEqual(s.closed, [3]);
  assert.ok(Math.abs(s.results.get(3).i - 0.06) < 1e-5 && Math.abs(s.results.get(5).i - 0.2) < 1e-5);
  assert.ok(Math.abs(s.results.get('3:pulled').i - 0.2) < 1e-5);
  const weak = relaySim(2.5); elapse(weak, 0.2);
  assert.deepEqual(weak.closed, []);
});
test('the contact stays closed until the current has fallen to a half', () => {
  const s = relaySim(6), at = (u) => { s.load(s.elements.map((e) => e.id === 1 ? { ...e, u } : e)); elapse(s, 0.2); return s.closed.length; };
  assert.equal(at(2), 0); assert.equal(at(3.1), 1); assert.equal(at(2), 1); assert.equal(at(1.4), 0); assert.equal(at(2), 0);
  at(6); s.reset(); assert.deepEqual(s.closed, []); elapse(s, 0.2); assert.deepEqual(s.closed, [3]);
  s.load(s.elements.map((e) => e.id === 2 ? { ...e, closed: false } : e)); elapse(s, 0.2);
  assert.deepEqual(s.closed, []); assert.ok(Math.abs(s.results.get(5).i) < 1e-9);
});
test('an alternating current holds a relay closed, and a diode takes the voltage peak of its coil away', () => {
  const s = new Simulation(); s.load([{ id: 1, type: 'ac', a: 1, b: 0, u: 9, freq: 50 }, { id: 3, type: 'relay', a: 1, b: 0, from: 2, to: 3, rest: 4, r: 100, pull: 0.03 }]);
  elapse(s, 0.1); let open = 0; for (let i = 0; i < 60; i++) s.run(1 / 60, 1 / 60, () => { if (!s.closed.length) open++; });
  assert.equal(open, 0);
  for (const diode of [false, true]) {
    const q = relaySim(6, {}, diode ? [{ id: 9, type: 'diode', a: 0, b: 2 }] : []); elapse(q, 0.2);
    q.load(q.elements.map((e) => e.id === 2 ? { ...e, closed: false } : e));
    const peak = Math.abs(q.results.get(3).v);
    assert.ok(diode ? peak < 2 : peak > 100, `${diode} ${peak}`);
  }
});
test('a relay that cuts its own current buzzes', () => {
  const s = new Simulation(); s.load([{ id: 1, type: 'battery', a: 1, b: 0, u: 6, r: 0 }, { id: 3, type: 'relay', a: 2, b: 0, from: 1, to: 3, rest: 2, r: 100, pull: 0.03 }]);
  let turns = 0, was = false; for (let i = 0; i < 60; i++) s.run(1 / 60, 1 / 60, () => { const now = s.closed.length > 0; if (now !== was) turns++; was = now; assert.ok(Number.isFinite(s.results.get(3).i)); });
  assert.ok(turns > 40 && turns < 250, String(turns));
});
test('the current of the contact goes to one side at a time, and the example flashes its LED about once a second', () => {
  const s = relaySim(6, {}, [{ id: 6, type: 'resistor', a: 7, b: 6, r: 100 }]);
  assert.ok(Math.abs(s.results.get('3:rest').i - 0.1) < 1e-5 && s.results.get('3:pulled').i === 0);
  elapse(s, 0.2);
  assert.ok(Math.abs(s.results.get('3:pulled').i - 0.2) < 1e-5 && s.results.get('3:rest').i === 0);
  const { doc } = example('blinker'), q = new Simulation(); q.load(connections(doc).elements);
  const led = doc.comps.find((c) => c.type === 'led').id; let flashes = 0, on = false, most = 0;
  for (let i = 0; i < 300; i++) q.run(1 / 60, 1 / 60, () => { const { i } = q.results.get(led); most = Math.max(most, i); if (i > 0.005 && !on) flashes++; on = i > 0.005; });
  assert.ok(flashes >= 5 && flashes <= 7 && most > 0.018 && most < 0.025, `${flashes} ${most}`);
});
test('the LEDs of the multivibrator light up in turns', () => {
  const { doc } = example('multivibrator'), s = new Simulation(); s.load(connections(doc).elements);
  const leds = doc.comps.filter((c) => c.type === 'led').map((c) => c.id), starts = [];
  elapse(s, 1);
  let on = leds.map(() => true);
  for (let i = 0; i < 180; i++) s.run(1 / 60, 1 / 60, () => { const now = leds.map((id) => s.results.get(id).i > 0.005); now.forEach((lit, k) => { if (lit && !on[k]) starts.push([k, s.t]); }); on = now; });
  assert.ok(starts.length >= 8 && starts.length <= 12, String(starts.length));
  starts.slice(1).forEach(([k, t], i) => { assert.notEqual(k, starts[i][0]); assert.ok(Math.abs(t - starts[i][1] - 0.3) < 0.05, String(t - starts[i][1])); });
});

// ---- Supply voltage and ground ----
const railDoc = (comps, wires) => { const doc = { comps: [], wires }; for (const [type, x, y, rot, values] of comps) doc.comps.push({ ...newComponent(doc, type, x, y, rot), ...values }); return normalize(doc); };
const railSim = (doc) => { const s = new Simulation(), k = connections(doc); s.load(k.elements, probesOf(doc, wireCurrents(doc)), (doc.zeros || []).map(k.nodeAt)); return s; };
const isNear = (a, b) => assert.ok(Math.abs(a - b) < 1e-4, `${a} is not ${b}`);
test('the current goes from the supply voltage to a ground that no wire connects to it', () => {
  const doc = railDoc([['vcc', 0, -1, 3], ['resistor', 0, 2, 1, { r: 90 }], ['gnd', 0, 5, 1], ['vcc', 9, -1, 3, { u: 5 }], ['resistor', 9, 2, 1, { r: 100 }], ['gnd', 9, 5, 1]], []);
  const s = railSim(doc), i = doc.comps.map((c) => s.results.get(c.id).i);
  [-0.1, 0.1, 0.1, -0.05, 0.05, 0.05].forEach((want, n) => isNear(i[n], want));
  assert.deepEqual(s.zeros, []); assert.deepEqual(s.shorted(), []);
});
test('without a ground no current goes from the supply voltage', () => {
  const s = railSim(railDoc([['vcc', 0, -1, 3], ['resistor', 0, 2, 1]], []));
  isNear(s.results.get(2).i, 0);
});
test('ground is the zero of the potential, also in a circuit with a battery', () => {
  // The ground is at the positive pole of the battery, so the negative one is below zero
  const doc = railDoc([['battery', 0, 2, 1, { u: 6 }], ['resistor', 5, 2, 1, { r: 10 }], ['gnd', 5, -1, 3], ['probe', 0, 4, 0]], [[0, 0, 5, 0], [0, 4, 5, 4]]);
  const s = railSim(doc);
  isNear(s.results.get(4).v, -6); isNear(s.results.get(3).i, 0); isNear(s.results.get(2).i, 0.6);
  doc.zeros = [{ x: 0, y: 4 }]; isNear(railSim(doc).results.get(4).v, -6);
});
test('a supply voltage straight to ground, or to another voltage, is a short circuit', () => {
  assert.deepEqual(railSim(railDoc([['vcc', 0, -1, 3], ['gnd', 0, 3, 1]], [[0, 0, 0, 2]])).shorted(), [1]);
  assert.equal(railSim(railDoc([['vcc', 0, -1, 3], ['vcc', 4, -1, 3, { u: 5 }], ['gnd', 9, 3, 1]], [[0, 0, 4, 0]])).shorted().length, 2);
  const same = railSim(railDoc([['vcc', 0, -1, 3], ['vcc', 4, -1, 3], ['resistor', 2, 2, 1, { r: 90 }], ['gnd', 2, 5, 1]], [[0, 0, 4, 0]]));
  assert.deepEqual(same.shorted(), []); isNear(same.results.get(3).i, 0.1);
});
test('both ways to draw the same circuit give the same current', () => {
  const { doc } = example('twoways'), s = railSim(doc), leds = doc.comps.filter((c) => c.type === 'led').map((c) => s.results.get(c.id).i);
  assert.ok(leds[0] > 0.02 && leds[0] < 0.025); isNear(leds[0], leds[1]); assert.deepEqual(s.shorted(), []);
});

// ---- Fuse ----
const fuse = { id: 3, type: 'fuse', a: 2, b: 0, max: 1, burnt: false };
const fused = (u, r, more = [], values = {}) => sim(battery(u), { id: 2, type: 'resistor', a: 1, b: 2, r }, { ...fuse, ...values }, ...more);
test('a fuse has no resistance, and blows in either direction when its current is over the limit', () => {
  const life = (s) => { for (let n = 0; n < 1200; n++) { s.age(1 / 60); if (s.burnt.length) return n / 60; } return Infinity; };
  assert.equal(life(fused(10, 10)), Infinity, 'exactly the limit');
  const s = fused(-9, 5); assert.ok(Math.abs(s.results.get(3).v) < 1e-5); assert.ok(life(s) < 1);
  near(s.results.get(3).i, 0); near(s.results.get(3).v, -9, 1e-3); near(s.results.get(2).i, 0);
  assert.ok(life(fused(11, 10)) > 0.3); assert.ok(life(fused(9, 0.1)) < 0.05);
});
test('a fuse saves a source from a short circuit', () => {
  const s = sim(battery(9), { ...fuse, a: 1 });
  assert.deepEqual(s.shorted(), [1]); s.age(1 / 60);
  assert.deepEqual(s.burnt, [3]); assert.deepEqual(s.shorted(), []); near(s.results.get(1).i, 0);
});
test('a fuse blows during a simulation in time, also with a coil or alternating current', () => {
  const s = fused(9, 3, [{ id: 4, type: 'inductor', a: 1, b: 2, l: 0.1, r: 1 }]); pass(s, 1);
  assert.deepEqual(s.burnt, [3]); near(s.results.get(3).i, 0, 1e-6);
  const ac = (u) => { const t = sim({ id: 1, type: 'ac', a: 1, b: 0, u, freq: 50 }, { id: 2, type: 'resistor', a: 1, b: 2, r: 10 }, fuse); pass(t, 4); return t.burnt.length; };
  assert.equal(ac(9.5), 0, 'the peak is over the limit but not the effective value'); assert.equal(ac(11), 1);
});
test('the diodes of the distortion pedal cut the tops of a large signal, but let a small one through whole', () => {
  const top = (u) => {
    const { doc } = example('electra'); doc.comps.find((c) => c.type === 'ac').u = u;
    const s = railSim(doc), out = doc.comps.find((c) => c.name === 'Out').id; let most = 0;
    for (let n = 0; n < 250; n++) s.run(0.001, 0.001, (t) => { if (t > 0.2) most = Math.max(most, Math.abs(s.results.get(out).v)); });
    return most;
  };
  const small = top(0.002), large = top(0.05);
  assert.ok(small > 0.05 && small < 0.1, `${small}`); assert.ok(large > 0.4 && large < 0.5, `${large}, and not 25 times ${small}`);
});
test('a resistor with the American symbol works as any other, also with a capacitor', () => {
  for (const other of [['resistor', 5, 2, 1, { r: 20 }], ['capacitor', 5, 2, 1, { c: 1e-4 }]]) {
    const run = (type) => { const s = railSim(railDoc([['battery', 0, 2, 1, { u: 6 }], [type, 2, 0, 0, { r: 10 }], other], [[4, 0, 5, 0], [0, 4, 5, 4]])); s.run(0.001, 0.001, () => {}); return s.results.get(2); };
    const us = run('resistorUS'); assert.ok(us.i > 0.1); assert.deepEqual(us, run('resistor'));
  }
});
test('two similar resistors halve the current in series and double it in parallel', () => {
  const { doc } = example('resistors'), s = new Simulation(); s.load(connections(doc).elements);
  const [one, series, parallel] = doc.comps.filter((c) => c.type === 'ammeter').map((c) => s.reading(c.id, c.mode).i);
  near(one, 0.1); near(series, 0.05); near(parallel, 0.2);
});
test('the resistor of the example follows the law of Ohm when its switch is closed', () => {
  const { doc } = example('resistor'), of = (type) => doc.comps.find((c) => c.type === type);
  const read = (closed) => { of('switch').closed = closed; const s = new Simulation(); s.load(connections(doc).elements); return [s.reading(of('ammeter').id).i, s.reading(of('voltmeter').id).v]; };
  const [i, u] = read(true); near(i, 0.3); near(u, 4.5);
  near(read(false)[0], 0);
});
