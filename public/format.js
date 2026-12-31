// Numbers as people write them: three significant digits, a prefix, and the decimal separator of the language.
import { localNumber } from './i18n.js';

export const UNITS = {
  V: [['mV', 1e-3], ['V', 1], ['kV', 1e3]],
  A: [['µA', 1e-6], ['mA', 1e-3], ['A', 1]],
  W: [['µW', 1e-6], ['mW', 1e-3], ['W', 1], ['kW', 1e3]],
  Ω: [['Ω', 1], ['kΩ', 1e3], ['MΩ', 1e6]],
  F: [['pF', 1e-12], ['nF', 1e-9], ['µF', 1e-6], ['mF', 1e-3], ['F', 1]],
  H: [['µH', 1e-6], ['mH', 1e-3], ['H', 1]],
  Hz: [['Hz', 1], ['kHz', 1e3]],
  '': [['', 1]], // a plain number
  s: [['µs', 1e-6], ['ms', 1e-3], ['s', 1]],
};

/** The prefixed unit that suits a value. Volts, amperes and watts stay without a prefix down to 0.1. */
export function unitFor(value, unit) {
  const list = UNITS[unit], size = Math.abs(value) * 1.0000001;
  const base = list.find(([, f]) => f === 1);
  if (!size) return base;
  if (unit && 'VAW'.includes(unit) && size >= 0.0995 && size < 1) return base;
  return [...list].reverse().find(([, f]) => size >= f) || list[0];
}

/** A value that the user has given, without extra zeros: 4,7 kΩ */
export function given(value, unit) {
  const [name, factor] = unitFor(value, unit);
  return `${localNumber(Number((value / factor).toPrecision(6)))} ${name}`.trim();
}

const digits = (value) => {
  const size = Math.abs(value);
  return value.toFixed(size >= 99.95 ? 0 : size >= 9.995 ? 1 : size >= 0.9995 ? 2 : 3);
};

/**
 * A measured value with three digits: 0,450 A. Very small ones are zero and impossible ones a dash.
 * fixed: the prefixed unit to use whatever the size, for example "mA". Then a small value has at most four decimals.
 */
export function measured(value, unit, fixed) {
  const chosen = UNITS[unit].find(([name]) => name === fixed), plain = chosen ? fixed : unit;
  if (!Number.isFinite(value) || Math.abs(value) > 1e5) return `– ${plain}`;
  if (Math.abs(value) < 1e-7) return `${localNumber('0.00')} ${plain}`;
  const [name, factor] = chosen || unitFor(value, unit), scaled = value / factor;
  const text = chosen && Math.abs(scaled) < 0.09995 ? scaled.toFixed(4) : digits(scaled);
  if (!Number(text)) return `${localNumber('0.00')} ${plain}`; // not -0.000 mV
  return `${localNumber(text).replace('-', '−')} ${name}`;
}

export const parse = (text) => {
  const clean = text.trim().replace(',', '.').replace('−', '-');
  return /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(clean) ? Number(clean) : NaN;
};
