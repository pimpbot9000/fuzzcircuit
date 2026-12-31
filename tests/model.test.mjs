import test from 'node:test';
import assert from 'node:assert/strict';
import { newComponent, normalize, transform, connections, wireCurrents, route, validate, overlaps, terminals, points } from '../public/model.js';
import { EXAMPLES, example } from '../public/examples.js';

const doc = (wires, ...comps) => { const d = { comps: [], wires }; for (const [type, x, y, rot] of comps) d.comps.push(newComponent(d, type, x, y, rot)); return normalize(d); };
const node = (d, id) => { const e = connections(d).elements.find((c) => c.id === id); return [e.a, e.b]; };

test('a component dropped on a wire cuts it', () => {
  const d = doc([[0, 0, 10, 0]], ['resistor', 5, 0, 0]);
  assert.deepEqual(d.wires, [[0, 0, 3, 0], [7, 0, 10, 0]]);
});
test('crossing wires are not connected, but a wire that ends on another is', () => {
  const crossing = doc([[0, 0, 10, 0], [5, -5, 5, 5]]);
  assert.equal(new Set(connections(crossing).wireNodes).size, 2);
  const joint = doc([[0, 0, 10, 0], [5, 0, 5, 5]]);
  assert.equal(joint.wires.length, 3);
  assert.equal(new Set(connections(joint).wireNodes).size, 1);
  assert.deepEqual(normalize({ comps: [], wires: joint.wires.filter((w) => w[1] === w[3]) }).wires, [[0, 0, 10, 0]]);
});
test('long straight wires join into one', () => {
  assert.deepEqual(doc([[0, 0, 2, 0], [2, 0, 4, 0], [4, 0, 9, 0], [8, 0, 6, 0]]).wires, [[0, 0, 9, 0]]);
});
const loop = () => doc([[0, 0, 0, 8], [0, 8, 10, 8], [10, 8, 10, 0], [0, 0, 10, 0]], ['battery', 0, 4, 1], ['resistor', 5, 0, 0]);
test('wires follow a component wherever it goes', () => {
  const start = loop();
  for (let dx = -7; dx <= 12; dx++) for (let dy = -7; dy <= 12; dy++) {
    const d = transform(start, new Set([2]), new Set(), (c) => ({ x: c.x + dx, y: c.y + dy }));
    if (!d) continue;
    const [[a, b], [c, e]] = [node(d, 1), node(d, 2)];
    assert.ok(a === c || b === c || a === e || b === e, `${dx},${dy}`);
    if (terminals(d.comps[1]).every(([x, y]) => x > 0 && x < 10 && y < 0)) assert.deepEqual([a, b], [c, e], `${dx},${dy}`);
  }
  const back = transform(transform(start, new Set([2]), new Set(), (c) => ({ y: c.y - 3 })), new Set([2]), new Set(), (c) => ({ y: c.y + 3 }));
  assert.deepEqual(node(back, 1), node(back, 2)); assert.equal(back.wires.length, start.wires.length);
});
test('turning keeps the connections, and overlapping is refused', () => {
  const d = transform(loop(), new Set([2]), new Set(), (c) => ({ rot: 2 }));
  assert.deepEqual(node(d, 1), node(d, 2).reverse());
  assert.equal(transform(loop(), new Set([2]), new Set(), () => ({ x: 0, y: 4 })), null);
});
test('everything moves together when everything is chosen', () => {
  const start = loop(), d = transform(start, new Set([1, 2]), new Set(start.wires.keys()), (c) => ({ x: c.x + 3, y: c.y + 1 }), [3, 1]);
  const sort = (w) => w.map(String).sort();
  assert.deepEqual(sort(d.wires), sort(start.wires.map(([a, b, c, e]) => [a + 3, b + 1, c + 3, e + 1])));
});
test('a route goes around components', () => {
  const d = doc([], ['resistor', 5, 0, 1]);
  const path = route(d, [0, 0], [10, 0]);
  assert.ok(path.length >= 3);
  assert.ok(!path.some(([x1, y1, x2, y2]) => y1 === y2 && Math.abs(y1) < 2 && Math.min(x1, x2) < 5 && Math.max(x1, x2) > 5));
});
test('currents divide at a junction', () => {
  const d = doc([[0, 0, 0, 4], [0, 0, 10, 0]], ['resistor', 2, 4, 0], ['resistor', 12, 0, 0], ['battery', -2, 0, 0]);
  const i = wireCurrents(d)((id) => ({ 1: 1, 2: 2, 3: 3 })[id]);
  assert.deepEqual([...i].map((v) => Math.round(Math.abs(v) * 1e6) / 1e6).sort(), [1, 2]);
});
test('bad circuits are refused and bad values repaired', () => {
  for (const bad of [null, {}, { comps: [{ type: 'constructor', id: 1, x: 0, y: 0, rot: 0 }], wires: [] }, { comps: [], wires: [[0, 0, 1, 1]] }]) assert.throws(() => validate(bad));
  assert.equal(validate({ comps: [{ id: 1, type: 'resistor', x: 0, y: 0, rot: 0, r: -5 }], wires: [] }).comps[0].r, 0.01);
  assert.ok(overlaps(loop(), { id: 9, x: 5, y: 1, rot: 1 }));
});
test('a joint, an end or a corner of a wire moves, and nothing comes loose', () => {
  let count = 0;
  for (const name of EXAMPLES) {
    const start = example(name).doc, at = points(start);
    for (const { x, y, comps } of at.values()) {
      if (comps.length) continue;
      for (let dx = -3; dx <= 3; dx++) for (let dy = -3; dy <= 3; dy++) {
        if (!dx && !dy) continue;
        const d = transform(start, new Set(), [], null, [dx, dy], [[x, y]]);
        if (!d) continue;
        count++;
        const was = connections(start), is = connections(d), to = { x: x + dx, y: y + dy };
        const pairs = was.elements.flatMap((e, i) => [[e.a, is.elements[i].a], [e.b, is.elements[i].b]]);
        const goes = new Map();
        for (const [a, b] of pairs) { if (!goes.has(a)) goes.set(a, b); assert.equal(goes.get(a), b, `${name} ${x},${y} by ${dx},${dy}: something came loose`); }
        // Nets may only join if the point was put on another conductor
        if (was.nodeAt(to) === null) assert.equal(new Set(goes.values()).size, goes.size, `${name} ${x},${y} by ${dx},${dy}: joined`);
      }
    }
  }
  assert.ok(count > 500, String(count));
});
test('a joint does not go inside a component', () => {
  const d = doc([[0, 0, 10, 0], [5, 0, 5, 5]], ['resistor', 20, 3, 0]);
  assert.equal(transform(d, new Set(), [], null, [15, 3], [[5, 0]]), null);
  assert.deepEqual(transform(d, new Set(), [], null, [0, 2], [[5, 5]]).wires.at(-1), [5, 0, 5, 7]);
});
test('the wires follow all the terminals of a transistor and a relay', () => {
  for (const name of ['transistor', 'amplifier', 'relay', 'blinker']) {
    const start = example(name).doc, q = start.comps.find((c) => ['npn', 'relay'].includes(c.type)), was = connections(start);
    let count = 0;
    const same = (d) => {
      if (!d) return;
      count++;
      const is = connections(d), goes = new Map();
      was.elements.forEach((e, i) => { for (const end of ['a', 'b', 'base', 'from', 'to', 'rest']) if (end in e) { if (!goes.has(e[end])) goes.set(e[end], is.elements[i][end]); assert.equal(goes.get(e[end]), is.elements[i][end], name); } });
    };
    for (let dx = -2; dx <= 3; dx++) for (let dy = -2; dy <= 3; dy++) for (const more of [{}, { flip: true }, { rot: 2 }, { rot: 0 }]) same(transform(start, new Set([q.id]), [], (c) => ({ x: c.x + dx, y: c.y + dy, ...more }), [dx, dy]));
    assert.ok(count > 60, `${name} ${count}`);
  }
});
test('the current of an emitter is that of the collector and the base together', () => {
  const start = example('transistor').doc, q = start.comps.find((c) => c.type === 'npn');
  const flow = wireCurrents(start)((id) => ({ [q.id]: 5, [`${q.id}:base`]: 1 })[id] || 0);
  const at = start.wires.findIndex((w) => w.join() === '0,8,11,8' || w.join() === '11,8,0,8');
  assert.ok(at >= 0);
  const probe = { ...newComponent(start, 'probe', 11, 8), current: true };
  assert.equal(connections(start).nodeAt(probe), connections(start).elements.find((e) => e.id === q.id).b);
  assert.ok(Number.isFinite(flow[at]));
});
test('a relay has five terminals, and no wire goes through it', () => {
  const d = doc([[0, -5, 0, 5], [2, -5, 2, 5]], ['relay', 0, 0, 1]), k = connections(d).elements[0];
  assert.deepEqual(terminals(d.comps[0]).map((p) => p.map((n) => n + 0)), [[0, -2], [0, 2], [2, -2], [2, 2], [3, 2]]);
  assert.equal(new Set([k.a, k.b, k.from, k.to, k.rest]).size, 5);
  assert.equal(d.wires.length, 4);
});
test('a supply voltage and a ground have one terminal, and wires follow it', () => {
  const start = doc([[0, 0, 5, 0]], ['vcc', 0, -1, 3], ['gnd', 5, 1, 1]);
  assert.deepEqual(start.comps.map((c) => terminals(c).map((p) => p.map((n) => n + 0))), [[[0, 0]], [[5, 0]]]);
  const turned = transform(start, new Set([start.comps[1].id]), [], (c) => ({ x: c.x + 2, y: c.y + 3 }), [2, 3]);
  const [vcc, gnd] = connections(turned).elements;
  assert.equal(vcc.a, gnd.a); assert.equal(vcc.b, gnd.b);
  assert.deepEqual(validate(JSON.parse(JSON.stringify(start))), start);
});
test('an ammeter keeps its unit, and one from an older link chooses it by itself', () => {
  const unit = (value) => { const d = doc([], ['ammeter', 0, 0, 0]); if (value === undefined) delete d.comps[0].unit; else d.comps[0].unit = value; return validate(d).comps[0].unit; };
  assert.deepEqual([undefined, 'mA', 'A', 'kA'].map(unit), ['auto', 'mA', 'A', 'auto']);
});
