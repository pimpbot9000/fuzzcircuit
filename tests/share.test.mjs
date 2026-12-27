import test from 'node:test';
import assert from 'node:assert/strict';
import { EXAMPLES, example } from '../public/examples.js';
import { newComponent } from '../public/model.js';

// The pictures need the texts, and those look for a page as soon as they load. An empty one will do.
globalThis.document = { documentElement: {}, querySelectorAll: () => [], createElement: () => ({}), getElementById: () => ({ append() {} }) };
const { toLink, fromLink } = await import('../public/share.js');

const hashOf = (link) => link.slice(link.indexOf('#'));

test('a link brings back the same circuit and settings', async () => {
  for (const name of EXAMPLES) {
    const { doc } = example(name);
    const value = await fromLink(hashOf(await toLink({ doc, window: 0.1, speed: 0.01 }, 'https://fuzzcircuit.app/')));
    assert.deepEqual(value, { doc, window: 0.1, speed: 0.01 }, name);
  }
});

test('links that people have already shared still open', async () => {
  const { doc } = await fromLink('#c=v1.eJytkj9rwzAQxb_Lm48g-V9dbR0yFEqX0izBg2qrxGBHxpLrmpDvXiS5apeAC0XLu7un48fdXdDoGuKCWveDgThe0DYQnGCXQUHgTVqrxgWETwhGWCAywqitN51l70x7DoI56fnZx3acVIgPspsUxLvsjCJMENkuJ4y-k6n1oF5j0YePa3ilwJFEDjO3tj4FjNxjsBWDRYyXbRh1p41qYn0DRhoxZN8rq8bAwfkNkIdtIL1ufM_JamwDySJIJ_thpShubOVp81ZSt5UWgu0SwklJa_4ynTxCfejO_ppPwm-QHf59PhVhbkflLvjIyL2kIq9SYhUd74jRvVc8JUa8CLpwRv6jeeH_uZTLhx6uUHpVOkMZzKUzrLr4ziecipCvro7o3OjZD8gMyp0cv34B1KsGzQ');
  assert.deepEqual(doc.comps.map((c) => c.type), ['battery', 'switch', 'ammeter', 'lamp', 'voltmeter']);
  assert.equal(doc.comps[0].u, 4.5);
});

test('an address without a circuit gives null, and a broken one throws', async () => {
  assert.equal(await fromLink(''), null);
  assert.equal(await fromLink('#something'), null);
  await assert.rejects(fromLink('#c=v1.abcd'));
  await assert.rejects(toLink({ doc: { comps: {}, wires: [] } }, '').then((link) => fromLink(hashOf(link))));
});

test('a circuit that is too large for a link is refused', async () => {
  const doc = { comps: [], wires: [] };
  for (let i = 0; i < 300; i++) doc.comps.push({ ...newComponent(doc, 'resistor', i * 7 % 83, i * 13 % 97), r: 1 + (i * 7919) % 9973, name: `X${(i * 7919) % 9973}` });
  for (let i = 0; i < 1500; i++) doc.wires.push([i * 7919 % 1999, i * 31 % 1999, i * 7919 % 1999, i * 6151 % 1999]);
  await assert.rejects(toLink({ doc }, ''), { code: 'too_long' });
});
