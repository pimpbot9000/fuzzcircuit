import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Axis } from '../public/axis.js';

const voltage = () => new Axis([0, 1], 1e-3);
/** Runs the axis for a signal of the given size at 60 pictures in a second, and returns all the limits. */
function run(axis, seconds, size, { moving = true, from = 0 } = {}) {
  const out = [];
  for (let n = 0; n < seconds * 60; n++) {
    const a = size(n / 60);
    out.push(axis.range(-a, a, moving, from + n * 1000 / 60));
    assert.ok(out.at(-1)[1] >= a && out.at(-1)[0] <= -a, 'the signal fits in the graph');
  }
  return out;
}
const top = (range) => range[1];

test('the axis grows at once', () => {
  const axis = voltage();
  assert.equal(top(run(axis, 1, () => 2).at(-1)), 4);
  assert.ok(top(run(axis, 0.02, () => 9, { from: 1000 })[0]) >= 9);
});
test('the axis shrinks calmly with a fading signal', () => {
  const tops = run(voltage(), 20, (t) => 10 * Math.exp(-t / 1.5)).map(top);
  let starts = 0;
  for (let i = 1; i < tops.length; i++) {
    assert.ok(tops[i] <= tops[i - 1] + 1e-12, 'never back up');
    assert.ok(tops[i - 1] - tops[i] < 0.1 * tops[0], 'no jump');
    if (tops[i] < tops[i - 1] && (i < 2 || tops[i - 1] === tops[i - 2])) starts++;
  }
  assert.ok(starts >= 2 && starts <= 7, `${starts} changes`);
  assert.ok(tops.at(-1) < 0.01);
});
test('a signal that is small for a moment does not move the axis', () => {
  const tops = run(voltage(), 12, (t) => t % 3 < 1.5 ? 10 : 1).map(top);
  assert.equal(new Set(tops).size, 1);
});
test('the axis stands still when time does, and when the signal has faded to nothing', () => {
  const axis = voltage(), start = top(run(axis, 1, () => 10).at(-1));
  assert.equal(top(run(axis, 5, () => 1, { moving: false, from: 1000 }).at(-1)), start);
  assert.equal(top(run(axis, 5, () => 1e-5, { from: 6000 }).at(-1)), start);
});
