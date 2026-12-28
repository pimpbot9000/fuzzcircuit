import test from 'node:test';
import assert from 'node:assert/strict';
import { boost } from '../public/model.js';

test('dots of large currents keep their proportion, and those of small ones still move', () => {
  for (const share of [1, 0.5, 0.3]) assert.equal(boost(share), 1);
  let last = 0;
  for (let share = 4e-4; share <= 1; share *= 1.1) { // the larger current always has the faster dots
    const speed = share * boost(share);
    assert.ok(speed > last && speed > 0.15 && speed <= 1, `${share}: ${speed}`); last = speed;
  }
  assert.equal(boost(1e-4), 0); assert.equal(boost(0), 0); assert.equal(boost(NaN), 0);
});
