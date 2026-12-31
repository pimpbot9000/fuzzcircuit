import test from 'node:test';
import assert from 'node:assert/strict';
import { newComponent, normalize, transform, connections, wireCurrents, probesOf, probeDirection, validate, keepZeros } from '../public/model.js';
import { Simulation } from '../public/solver.js';

const build = (wires, ...comps) => { const d = { comps: [], wires }; for (const [type, x, y, rot, values] of comps) d.comps.push({ ...newComponent(d, type, x, y, rot), ...values }); return normalize(d); };
const run = (d) => { const sim = new Simulation(); const { elements, nodeAt } = connections(d); sim.load(elements, probesOf(d, wireCurrents(d)), (d.zeros || []).map(nodeAt)); return sim; };
const near = (a, b, e = 1e-4) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
const probe = (x, y, values) => ['probe', x, y, 0, values];
// 6 V, and 10 ohms at the top and 20 ohms on the right: 0.2 A clockwise
const loop = (...probes) => build([[0, 0, 0, 2], [0, 0, 4, 0], [8, 0, 12, 0], [12, 0, 12, 2], [12, 6, 12, 8], [0, 8, 12, 8], [0, 6, 0, 8]],
  ['battery', 0, 4, 1, { u: 6 }], ['resistor', 6, 0, 0, { r: 10 }], ['resistor', 12, 4, 1, { r: 20 }], ...probes);
const read = (d, id) => run(d).results.get(id);

test('a probe shows the potential against the negative pole, and the current', () => {
  const d = loop(probe(2, 0), probe(10, 0), probe(5, 8), probe(12, 1), probe(0, 2));
  for (const [id, v, i] of [[4, 6, 0.2], [5, 4, 0.2], [6, 0, -0.2], [7, 4, 0.2]]) { near(read(d, id).v, v); near(read(d, id).i, i); }
  near(read(d, 8).v, 6); near(Math.abs(read(d, 8).i), 0.2);
});
test('a probe changes nothing in the circuit, and the wire under it stays whole', () => {
  const plain = loop(), probed = loop(probe(2, 0), probe(5, 8));
  assert.deepEqual(probed.wires, plain.wires);
  assert.equal(read(probed, 2).i, read(plain, 2).i);
});
test('a turned direction changes the sign', () => {
  near(read(loop(probe(2, 0, { flip: true })), 4).i, -0.2);
  assert.deepEqual(probeDirection(loop(), { x: 2, y: 0, flip: true }), [-1, 0]);
});
test('where wires branch, the current is the sum of what comes in', () => {
  // two resistors side by side: 6 V over 10 and 20 ohms
  const d = build([[0, 0, 0, 2], [0, 0, 14, 0], [8, 0, 8, 2], [14, 0, 14, 2], [8, 6, 8, 8], [14, 6, 14, 8], [0, 8, 14, 8], [0, 6, 0, 8]],
    ['battery', 0, 4, 1, { u: 6 }], ['resistor', 8, 4, 1, { r: 10 }], ['resistor', 14, 4, 1, { r: 20 }], probe(8, 0), probe(8, 8), probe(8, 0, { flip: true }), probe(11, 0));
  for (const id of [4, 5, 6]) near(read(d, id).i, 0.9);
  near(read(d, 7).i, 0.3);
  // a branch that leads nowhere, and components joined without wires
  const open = build([[2, 0, 2, -4], [0, 0, 0, 2], [0, 0, 4, 0], [8, 0, 8, 8], [0, 8, 8, 8], [0, 6, 0, 8]], ['battery', 0, 4, 1, { u: 6 }], ['resistor', 6, 0, 0, { r: 10 }], probe(2, 0));
  near(read(open, 3).i, 0.6);
  const tight = build([[8, 0, 8, 4], [0, 4, 8, 4]], ['battery', 0, 2, 1, { u: 6 }], ['resistor', 2, 0, 0, { r: 10 }], ['resistor', 6, 0, 0, { r: 20 }], ['resistor', 4, 2, 1, { r: 20 }], probe(4, 0));
  near(read(tight, 5).i, 0.3);
});
test('nothing in empty space', () => {
  const d = loop(probe(30, 30));
  assert.ok(Number.isNaN(read(d, 4).v) && Number.isNaN(read(d, 4).i));
});
test('a part without a source has no potential', () => {
  const d = build([[20, 0, 24, 0]], ['battery', 0, 4, 1], ['resistor', 18, 0, 0], probe(22, 0));
  assert.ok(Number.isNaN(read(d, 3).v));
});
test('a probe follows its wire when a component moves', () => {
  const start = loop(probe(2, 0), probe(10, 0), probe(5, 8), probe(8, 0));
  const before = [4, 5, 6, 7].map((id) => read(start, id).v);
  let moved = 0;
  for (let dx = -3; dx <= 6; dx++) for (let dy = -6; dy <= 6; dy++) for (const id of [1, 2, 3]) {
    const d = transform(start, new Set([id]), new Set(), (c) => ({ x: c.x + dx, y: c.y + dy }));
    if (!d || new Set(connections(d).elements.flatMap((e) => [e.a, e.b])).size !== 3) continue; // the component landed on another terminal
    moved++;
    [4, 5, 6, 7].forEach((p, i) => { const v = read(d, p).v; assert.ok(Math.abs(v - before[i]) < 1e-4, `${id} by ${dx},${dy}: probe ${p} shows ${v}, not ${before[i]}`); });
  }
  assert.ok(moved > 200);
});
test('alternating potential has an effective value', () => {
  const sim = run(build([[0, 0, 0, 2], [0, 0, 4, 0], [8, 0, 8, 8], [0, 8, 8, 8], [0, 6, 0, 8]], ['ac', 0, 4, 1, { u: 5 }], ['resistor', 6, 0, 0], probe(2, 0)));
  sim.run(0.045, 0.001);
  near(sim.reading(3).v, 5, 1e-2); near(sim.reading(3).i, 0.5, 1e-3);
});
test('a probe survives a link', () => {
  const d = loop(probe(2, 0, { current: true }));
  assert.deepEqual(validate(JSON.parse(JSON.stringify(d))), d);
});

test('the zero of the potential can be anywhere in the circuit', () => {
  const d = { ...loop(probe(2, 0), probe(10, 0), probe(5, 8)), zeros: [{ x: 10, y: 0 }] }; // between the resistors
  for (const [id, v] of [[4, 2], [5, 0], [6, -4]]) near(read(d, id).v, v);
  near(read(d, 4).i, 0.2); assert.deepEqual(run(d).zeros, [{ chosen: 0 }]);
  const away = { ...d, zeros: [{ x: 10, y: 0 }, { x: 2, y: 0 }] }; // the first one counts
  near(read(away, 5).v, 0);
});
test('a zero in a part without a source changes nothing', () => {
  const d = { ...build([[0, 2, 0, 0], [20, 0, 24, 0]], ['battery', 0, 4, 1, { u: 6 }], ['resistor', 18, 0, 0], probe(0, 0)), zeros: [{ x: 22, y: 0 }] };
  near(read(d, 3).v, 6); assert.deepEqual(run(d).zeros, [{ source: 1 }]);
});
test('the zero follows its conductor, and goes with it', () => {
  const d = { ...loop(probe(2, 0)), zeros: [{ x: 12, y: 2 }] }; // the upper end of the right resistor
  const moved = transform(d, new Set([3]), [], (c) => ({ x: c.x + 2, y: c.y }), [2, 0]);
  assert.deepEqual(moved.zeros, [{ x: 14, y: 2 }]);
  near(read(moved, 4).v, 2);
  const bare = normalize({ comps: d.comps, wires: d.wires });
  assert.deepEqual(keepZeros(d, bare).zeros, d.zeros);
  const without = (...ids) => keepZeros(d, normalize({ comps: d.comps.filter((c) => !ids.includes(c.id)), wires: [] })).zeros;
  assert.deepEqual(without(3), [{ x: 8, y: 0 }], 'what is left of the conductor');
  assert.equal(without(2, 3), undefined);
});
test('a saved zero comes back, and a bad one is left out', () => {
  const d = { ...loop(), zeros: [{ x: 10, y: 0 }] };
  assert.deepEqual(validate(JSON.parse(JSON.stringify(d))).zeros, d.zeros);
  assert.equal(validate({ ...d, zeros: [{ x: 'a', y: 0 }, null] }).zeros, undefined);
  assert.equal('zeros' in validate(loop()), false);
});

test('time passes in a circuit of direct current when a component has a graph', () => {
  const d = { comps: [], wires: [] }; for (const at of [['battery', 0, 0, 1], ['resistor', 4, 0, 1]]) d.comps.push(newComponent(d, ...at));
  const sim = new Simulation(); let samples = 0;
  sim.load(connections(d).elements); sim.run(0.1, 0.01, () => samples++); assert.equal(samples, 0);
  sim.load(connections(d).elements, [], [], true); sim.run(0.1, 0.01, () => samples++); assert.ok(samples > 0); assert.ok(sim.t > 0.09);
});
