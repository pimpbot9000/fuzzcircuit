// The side panel: values and readings of the chosen component, and the table of measurements.
import { t, localNumber } from './i18n.js';
import { UNITS, unitFor, given, measured, parse } from './format.js';
import { LIMITS, LED_COLORS } from './model.js';
import { hasValue } from './symbols.js';
import { fuzzPlotUrl } from './fuzzplot.js';

// [value, text, unit, [slider from, to, step]]
const FIELDS = {
  battery: [['u', 'field.voltage', 'V', [0, 20, 0.1]], ['r', 'field.internal', 'Ω']],
  ac: [['u', 'field.effective', 'V', [0, 24, 0.1]], ['freq', 'field.frequency', 'Hz']],
  resistor: [['r', 'field.resistance', 'Ω']],
  rheostat: [['r', 'field.maximum', 'Ω'], ['position', 'field.position', '%', [0, 1, 0.005]]],
  lamp: [['u', 'field.ratedVoltage', 'V'], ['i', 'field.ratedCurrent', 'A'], ['heats', 'field.heats', 'check']],
  led: [['color', 'field.color', LED_COLORS.map((c) => [c, `color.${c}`])]],
  ammeter: [['mode', 'field.mode', ['auto', 'mean', 'rms'].map((m) => [m, `mode.${m}`])]],
  voltmeter: [['mode', 'field.mode', ['auto', 'mean', 'rms'].map((m) => [m, `mode.${m}`])]],
  capacitor: [['c', 'field.capacitance', 'F']],
  inductor: [['l', 'field.inductance', 'H'], ['r', 'field.resistance', 'Ω']],
};

const make = (tag, props = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children.filter((c) => c !== null));
  return element;
};
const icon = (path) => { const s = document.createElement('span'); s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`; return s.firstChild; };
const ICONS = {
  rotate: '<path d="M19 12a7 7 0 1 1-2.500-5.400M17 2.500v4.500h-4.500"/>', flip: '<path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/>',
  duplicate: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 15V6a2 2 0 0 1 2-2h9"/>', remove: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
};

/** app: { set(id, name, value, last), setAll(name, value), act(name), toggle(id) } */
export function createInspector(root, app) {
  let shown = null, cells = null;

  function unitField(c, [name, label, unit, slider]) {
    const id = `value-${name}`, limits = LIMITS[c.type][name];
    const problem = make('p', { className: 'problem', id: `${id}-problem`, hidden: true });
    const range = slider && make('input', { type: 'range', min: slider[0], max: slider[1], step: slider[2], value: c[name], ariaLabel: t(label) });
    if (unit === '%') {
      const output = make('output', { textContent: given(c.r * c[name], 'Ω') });
      range.oninput = () => { app.set(c.id, name, Number(range.value)); output.textContent = given(Number((c.r * range.value).toPrecision(3)), 'Ω'); };
      range.onchange = () => app.set(c.id, name, Number(range.value), true);
      return make('div', { className: 'field' }, make('span', { textContent: t(label) }), make('div', { className: 'with-unit single' }, range, output));
    }
    const input = make('input', { id, inputMode: 'decimal', autocomplete: 'off' });
    const [first] = unitFor(c[name], unit);
    const select = UNITS[unit].length > 1 && make('select', { id: `${id}-unit`, ariaLabel: `${t(label)}, ${unit}` }, ...UNITS[unit].map(([u, f]) => make('option', { value: f, textContent: u, selected: u === first })));
    const write = (value) => { input.value = localNumber(Number((value / Number(select.value)).toPrecision(6))); };
    write(c[name]);
    const read = (last) => {
      const value = parse(input.value) * Number(select.value);
      const good = value >= limits[0] * 0.999999 && value <= limits[1] * 1.000001;
      input.ariaInvalid = String(!good); problem.hidden = good;
      if (!good) { problem.textContent = t('invalid', { min: given(limits[0], unit), max: given(limits[1], unit) }); return; }
      const clean = Number(value.toPrecision(12));
      if (range) range.value = clean;
      app.set(c.id, name, clean, last);
    };
    input.oninput = () => read(false); input.onchange = () => read(true); select.onchange = () => read(true);
    if (range) {
      const follow = (last) => { const value = Number(range.value); select.value = String(UNITS[unit].find(([, f]) => f === 1)[1]); write(value); input.ariaInvalid = 'false'; problem.hidden = true; app.set(c.id, name, value, last); };
      range.oninput = () => follow(false); range.onchange = () => follow(true);
    }
    return make('div', { className: 'field' }, make('span', {}, make('label', { htmlFor: id, textContent: t(label) })), make('div', { className: 'with-unit' }, input, select), range || null, problem);
  }

  function field(c, spec) {
    const [name, label, kind] = spec;
    if (kind === 'check') return checkbox(c, name, label);
    if (!Array.isArray(kind)) return unitField(c, spec);
    const select = make('select', { id: `value-${name}` }, ...kind.map(([value, text]) => make('option', { value, textContent: t(text), selected: value === c[name] })));
    select.onchange = () => app.set(c.id, name, select.value, true);
    return make('label', { className: 'field' }, make('span', { textContent: t(label) }), select);
  }

  function checkbox(c, name, label) {
    const box = make('input', { type: 'checkbox', checked: c[name] });
    box.onchange = () => app.set(c.id, name, box.checked, true);
    return make('label', { className: 'check' }, box, make('span', { textContent: t(label) }));
  }

  /** Boxes for the name and the value in the drawing, for one or many components. */
  function labelChoices(comps) {
    const choice = (name, label, list) => {
      if (!list.length) return null;
      const count = list.filter((c) => c[name]).length;
      const box = make('input', { type: 'checkbox', checked: count === list.length, indeterminate: count > 0 && count < list.length });
      box.onchange = () => app.setAll(name, box.checked);
      return make('label', { className: 'check' }, box, make('span', { textContent: t(label) }));
    };
    return make('div', { className: 'choices' }, ...[choice('showName', 'show.name', comps), choice('showValue', 'show.value', comps.filter(hasValue))].filter(Boolean));
  }

  const actions = (names) => make('div', { className: 'actions' }, ...names.map((name) => {
    const button = make('button', { ariaLabel: t(name), title: t(name), onclick: () => app.act(name) }, icon(ICONS[name]));
    return button;
  }));

  return {
    /** comps: the chosen components, wires: how many wires are chosen */
    show(comps, wires, dynamic) {
      cells = null;
      shown = comps.length === 1 && !wires ? comps[0] : null;
      if (!comps.length && !wires) {
        root.replaceChildren(make('h2', { textContent: t('empty.title') }), make('ol', {}, ...[1, 2, 3, 4].map((n) => make('li', { textContent: t(`empty.${n}`) }))));
        return;
      }
      if (!shown) {
        const count = comps.length + wires;
        root.replaceChildren(make('h2', { textContent: count === 1 ? t('wire') : t('many', { count }) }), actions(comps.length ? ['duplicate', 'remove'] : ['remove']), ...(comps.length ? [labelChoices(comps)] : []));
        return;
      }
      const c = shown;
      const name = make('input', { id: 'name', value: c.name, maxLength: 12, ariaLabel: t('name'), title: t('name'), autocomplete: 'off' });
      name.oninput = () => app.set(c.id, 'name', name.value, false);
      name.onchange = () => app.set(c.id, 'name', name.value, true);
      const poles = !['resistor', 'rheostat', 'lamp', 'switch', 'capacitor', 'inductor', 'ac'].includes(c.type);
      const parts = [make('div', { className: 'title' }, make('h2', { textContent: t(`type.${c.type}`) }), name), actions(['rotate', poles && 'flip', 'duplicate', 'remove'].filter(Boolean))];
      if (c.type === 'switch') parts.push(make('button', { className: 'main', textContent: t(c.closed ? 'switch.open' : 'switch.close'), onclick: () => app.toggle(c.id) }));
      parts.push(labelChoices([c]));
      for (const spec of FIELDS[c.type] || []) parts.push(field(c, spec));
      cells = Object.fromEntries(['u', 'i', 'p'].map((k) => [k, make('dd')]));
      const effective = make('small', { textContent: t('reading.effective'), hidden: true });
      cells.effective = effective;
      const wanted = { ammeter: ['i'], voltmeter: ['u'] }[c.type] || ['u', 'i', 'p'];
      parts.push(make('dl', { className: 'readings' }, ...wanted.flatMap((k) => [make('dt', { textContent: t(`reading.${k}`) }), cells[k]]), effective));
      if (dynamic) parts.push(make('div', {}, make('span', { className: 'caption', textContent: t('scope.add') }), make('div', { className: 'choices' }, checkbox(c, 'scopeU', 'scope.u'), checkbox(c, 'scopeI', 'scope.i'))));
      root.replaceChildren(...parts);
    },
    update(reading, alternating) {
      if (!cells || !shown) return;
      const r = reading(shown);
      const delivers = shown.type === 'battery' || shown.type === 'ac'; // a source shows what it gives
      if (Math.abs(r.p) < 1e-3 * Math.abs(r.v * r.i)) r.p = 0; // an ideal capacitor uses no power
      cells.u.textContent = measured(r.v, 'V');
      cells.i.textContent = measured(delivers && !alternating ? -r.i || 0 : r.i, 'A');
      cells.p.textContent = measured(delivers ? -r.p || 0 : r.p, 'W');
      cells.effective.hidden = !alternating || ['ammeter', 'voltmeter'].includes(shown.type);
    },
  };
}

const STORE = 'fuzzcircuit.data';

/** app: { meters(), read(meter), time(), dynamic(), say(key) } */
export function createTable(app) {
  const $ = (id) => document.getElementById(id);
  let data = { columns: [], rows: [] }; // columns: { key, name, unit }, rows: { key: value }
  try {
    const old = JSON.parse(localStorage.getItem(STORE));
    if (Array.isArray(old?.rows) && Array.isArray(old.columns) && old.columns.every((c) => typeof c.key === 'string' && typeof c.name === 'string' && ['V', 'A', 's'].includes(c.unit))) data = old;
  } catch { /* Nothing to restore. */ }

  const digits = (value) => value === undefined ? '' : localNumber(Math.abs(value) < 1e-9 ? 0 : Number(value.toPrecision(4)));
  const title = (c) => `${c.key === 'time' ? 't' : c.name} (${c.unit})`;
  const used = () => data.columns.filter((c) => data.rows.some((r) => c.key in r));

  function show() {
    try { localStorage.setItem(STORE, JSON.stringify(data)); } catch { /* The table still works. */ }
    const columns = used(), has = data.rows.length > 0;
    $('record').disabled = !app.meters().length || !app.powered();
    $('data-hint').hidden = has; $('data-hint').textContent = t(app.meters().length ? 'data.empty' : 'data.noMeters');
    $('data-clear').hidden = $('data-copy').hidden = !has;
    $('data-plot').hidden = columns.length < 2;
    const head = make('tr', {}, ...columns.map((c) => make('th', { textContent: title(c) })), make('th'));
    const rows = data.rows.map((row, i) => make('tr', {}, ...columns.map((c) => make('td', { textContent: digits(row[c.key]) })),
      make('td', {}, make('button', { textContent: '×', ariaLabel: t('data.removeRow'), title: t('data.removeRow'), onclick: () => { data.rows.splice(i, 1); show(); } }))));
    $('table').replaceChildren(...(has ? [head, ...rows] : []));
    for (const [id, preferred] of [['x-axis', columns.find((c) => c.unit === 'A') || columns[0]], ['y-axis', columns.find((c) => c.unit === 'V') || columns[1]]]) {
      const before = $(id).value;
      const chosen = columns.some((c) => c.key === before) ? before : preferred?.key;
      $(id).replaceChildren(...columns.map((c) => make('option', { value: c.key, textContent: title(c), selected: c.key === chosen })));
    }
  }

  $('record').onclick = () => {
    const row = {};
    const add = (key, name, unit, value) => {
      const column = data.columns.find((c) => c.key === key);
      if (column) column.name = name; else data.columns.push({ key, name, unit });
      row[key] = value;
    };
    if (app.dynamic()) add('time', 't', 's', app.time());
    for (const meter of app.meters()) add(`${meter.type}-${meter.id}`, meter.name, meter.type === 'ammeter' ? 'A' : 'V', app.read(meter));
    data.rows.push(row);
    show();
    document.querySelector('.table').scrollTop = 1e6;
  };
  $('data-clear').onclick = () => { data = { columns: [], rows: [] }; show(); };
  $('data-copy').onclick = async () => {
    const columns = used();
    const text = [columns.map(title), ...data.rows.map((r) => columns.map((c) => digits(r[c.key])))].map((r) => r.join('\t')).join('\n');
    try { await navigator.clipboard.writeText(text); app.say('say.copied'); } catch { app.say('say.failed'); }
  };
  $('plot').onclick = () => {
    const [x, y] = ['x-axis', 'y-axis'].map((id) => data.columns.find((c) => c.key === $(id).value));
    const label = (c) => `${t({ V: 'quantity.voltage', A: 'quantity.current', s: 'data.time' }[c.unit])} (${c.unit})`;
    const rows = data.rows.filter((r) => x.key in r && y.key in r).map((r) => [digits(r[x.key]), digits(r[y.key])]);
    openPlot(async () => fuzzPlotUrl({ rows, names: [y.name], xTitle: label(x), yTitle: label(y) }), app.say);
  };
  return { show };
}

/** Opens FuzzPlot in a new tab. The tab must be opened before the link is ready, or the browser would block it. */
export async function openPlot(link, say) {
  const tab = window.open('about:blank', '_blank');
  try {
    const url = await link();
    if (!tab) throw new Error('No tab');
    tab.opener = null; tab.location.href = url;
  } catch { tab?.close(); say('say.plotFailed'); }
}
