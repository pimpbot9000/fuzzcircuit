import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../public/solver.js';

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
