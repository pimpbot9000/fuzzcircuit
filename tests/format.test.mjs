import test from 'node:test';
import assert from 'node:assert/strict';

// The texts of the page need a document.
globalThis.document = { documentElement: {}, querySelectorAll: () => [], createElement: () => ({}), getElementById: () => ({ append() {} }) };
Object.defineProperty(globalThis, 'navigator', { value: { languages: ['fi'] }, configurable: true });
const { measured } = await import('../public/format.js');

test('a measured current has a unit that suits it, or the one that is chosen', () => {
  const values = [0.1, 0.05, 1.5, 0.0123, -0.02, 0, 5e-6];
  const all = (unit) => values.map((value) => measured(value, 'A', unit));
  assert.deepEqual(all('auto'), ['0,100 A', '50,0 mA', '1,50 A', '12,3 mA', '−20,0 mA', '0,00 A', '5,00 µA']);
  assert.deepEqual(all(undefined), all('auto'));
  assert.deepEqual(all('mA'), ['100 mA', '50,0 mA', '1500 mA', '12,3 mA', '−20,0 mA', '0,00 mA', '0,0050 mA']);
  assert.deepEqual(all('A'), ['0,100 A', '0,0500 A', '1,50 A', '0,0123 A', '−0,0200 A', '0,00 A', '0,00 A']);
  assert.equal(measured(NaN, 'A', 'mA'), '– mA');
});
