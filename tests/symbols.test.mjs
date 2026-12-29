import test from 'node:test';
import assert from 'node:assert/strict';
import { textAt } from '../public/symbols.js';

test('the text of a component is as far from its edge whatever its width', () => {
  const at = (type, side, more) => textAt({ type, rot: 1, ...more }, side);
  assert.equal(at('lamp', 0) - at('resistor', 0), 17 - 9); // the difference of their half widths
  assert.equal(at('resistor', 0), at('resistor', 2));
});
test('the text follows the wider side of a symbol when it turns', () => {
  const wide = (type, more) => [0, 1, 2, 3].map((rot) => [0, 1, 2, 3].find((side) => side % 2 !== rot % 2 && textAt({ type, rot, ...more }, side) > textAt({ type, rot, ...more }, (side + 2) % 4)));
  assert.deepEqual(wide('led'), [3, 0, 1, 2]);
  assert.deepEqual(wide('relay', { flip: true }), [1, 2, 3, 0]);
});
