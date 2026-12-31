// The side panel: values and readings of the chosen component.
import { t, localNumber } from './i18n.js';
import { UNITS, unitFor, given, measured, parse } from './format.js';
import { LIMITS, LED_COLORS, isWide, isSingle, currentId } from './model.js';
import { hasValue, LED } from './symbols.js';
import { thresholdOf } from './solver.js';

// [value, text, unit, [slider from, to, step]]
const FIELDS = {
  battery: [['u', 'field.voltage', 'V'], ['r', 'field.internal', 'Ω']],
  supply: [['u', 'field.voltage', 'V', [0, 20, 0.1]]],
  vcc: [['u', 'field.voltage', 'V']],
  ac: [['u', 'field.effective', 'V'], ['freq', 'field.frequency', 'Hz']],
  resistor: [['r', 'field.resistance', 'Ω']],
  resistorUS: [['r', 'field.resistance', 'Ω']],
  rheostat: [['r', 'field.maximum', 'Ω'], ['position', 'field.position', '%', [0, 1, 0.005]]],
  lamp: [['heats', 'field.heats', 'check']],
  led: [['color', 'field.color', 'color']],
  fuse: [['max', 'field.ratedCurrent', 'A']],
  ammeter: [['unit', 'field.unit', ['auto', 'mA', 'A'].map((u) => [u, `unit.${u}`])], ['mode', 'field.mode', ['auto', 'mean', 'rms'].map((m) => [m, `mode.${m}`])]],
  voltmeter: [['mode', 'field.mode', ['auto', 'mean', 'rms'].map((m) => [m, `mode.${m}`])]],
  capacitor: [['c', 'field.capacitance', 'F']],
  npn: [['beta', 'field.beta', '']],
  relay: [['r', 'field.coil', 'Ω'], ['pull', 'field.pull', 'A']],
  probe: [['potential', 'reading.potential', 'check'], ['current', 'reading.i', 'check']],
  inductor: [['l', 'field.inductance', 'H'], ['r', 'field.resistance', 'Ω']],
};

/** What a component has to adjust with a slider: { type: { name, label, unit, slider } } */
export const SLIDERS = Object.fromEntries(Object.entries(FIELDS).flatMap(([type, list]) => list.filter((spec) => Array.isArray(spec[3])).map(([name, label, unit, slider]) => [type, { name, label, unit, slider }])));

// Values that are seldom changed: folded, last in the panel.
const RATINGS = { led: [['max', 'field.maxCurrent', 'A'], ['burns', 'field.burns', 'check']], lamp: [['u', 'field.ratedVoltage', 'V'], ['i', 'field.ratedCurrent', 'A']] };

const make = (tag, props = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children.filter((c) => c !== null));
  return element;
};
/** U_CE with CE as a subscript */
const quantity = (text) => text.split(/_(\w+)/).map((part, i) => i % 2 ? make('sub', { textContent: part }) : part);
const icon = (path) => { const s = document.createElement('span'); s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`; return s.firstChild; };
const ICONS = {
  // The first steps
  place: '<path d="M3 8h4M17 8h4M7 4.500h10v7H7zM12 14v6M9 17.500l3 3 3-3"/>', wire: '<circle cx="5" cy="18" r="2"/><path d="M5 16V7h12"/><circle cx="19" cy="7" r="2"/>', choose: '<path d="M5 3l14 8-6 1.500L10 19z"/>',
  rotate: '<path d="M19 12a7 7 0 1 1-2.500-5.400M17 2.500v4.500h-4.500"/>', flip: '<path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/>',
  mirror: '<path d="M12 3v18M9 7v10H3zM15 7v10h6z"/>',
  duplicate: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 15V6a2 2 0 0 1 2-2h9"/>', remove: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
};

/** app: { set(id, name, value, last), setAll(name, value), act(name), toggle(id) } */
export function createInspector(root, app) {
  let shown = null, cells = null, unfolded = false;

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
    const factor = () => select ? Number(select.value) : 1;
    const write = (value) => { input.value = localNumber(Number((value / factor()).toPrecision(6))); };
    write(c[name]);
    const read = (last) => {
      const value = parse(input.value) * factor();
      const good = value >= limits[0] * 0.999999 && value <= limits[1] * 1.000001;
      input.ariaInvalid = String(!good); problem.hidden = good;
      if (!good) { problem.textContent = t('invalid', { min: given(limits[0], unit), max: given(limits[1], unit) }); return; }
      const clean = Number(value.toPrecision(12));
      if (range) range.value = clean;
      app.set(c.id, name, clean, last);
    };
    input.oninput = () => read(false); input.onchange = () => read(true); if (select) select.onchange = () => read(true);
    if (range) {
      const follow = (last) => { const value = Number(range.value); select.value = String(UNITS[unit].find(([, f]) => f === 1)[1]); write(value); input.ariaInvalid = 'false'; problem.hidden = true; app.set(c.id, name, value, last); };
      range.oninput = () => follow(false); range.onchange = () => follow(true);
    }
    return make('div', { className: 'field' }, make('span', {}, make('label', { htmlFor: id, textContent: t(label) })), make('div', { className: 'with-unit' }, input, select || null), range || null, problem);
  }

  function field(c, spec) {
    const [name, label, kind] = spec;
    if (kind === 'check') return checkbox(c, name, label);
    if (kind === 'color') return colors(c, name, label);
    if (!Array.isArray(kind)) return unitField(c, spec);
    const select = make('select', { id: `value-${name}` }, ...kind.map(([value, text]) => make('option', { value, textContent: t(text), selected: value === c[name] })));
    select.onchange = () => app.set(c.id, name, select.value, true);
    return make('label', { className: 'field' }, make('span', { textContent: t(label) }), select);
  }

  /** The colors of a LED, and the voltage that the chosen one needs. */
  function colors(c, name, label) {
    const text = make('small'), buttons = LED_COLORS.map((color) => {
      const button = make('button', { ariaLabel: t(`color.${color}`), title: t(`color.${color}`), onclick: () => { app.set(c.id, name, color, true); follow(color); } }, make('i'));
      button.firstChild.style.background = LED[color];
      return button;
    });
    const follow = (chosen) => {
      buttons.forEach((button, i) => { button.ariaPressed = String(LED_COLORS[i] === chosen); });
      text.textContent = `${t(`color.${chosen}`)}: ${t('threshold', { u: `${localNumber(thresholdOf(chosen).toFixed(1))} V` })}`;
    };
    follow(c[name]);
    const group = make('div', { className: 'colors', role: 'group', ariaLabel: t(label) }, ...buttons);
    return make('div', { className: 'field' }, make('span', { textContent: t(label) }), group, text);
  }

  function checkbox(c, name, label) {
    const box = make('input', { type: 'checkbox', checked: c[name] });
    box.onchange = () => app.set(c.id, name, box.checked, true);
    return make('label', { className: 'check' }, box, make('span', {}, ...quantity(t(label))));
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

  /** What the box is about, as the box above it is about the view. */
  const heading = (count) => count ? [make('h2', { className: 'heading', textContent: t(count > 1 ? 'components' : 'component') })] : [];

  const actions = (names) => make('div', { className: 'actions' }, ...names.map((name) => {
    const button = make('button', { ariaLabel: t(name), title: t(name), onclick: () => app.act(name) }, icon(ICONS[name]));
    return button;
  }));

  return {
    /** comps: the chosen components, wires: how many wires are chosen */
    show(comps, wires) {
      cells = null;
      shown = comps.length === 1 && !wires ? comps[0] : null;
      if (!comps.length && !wires) {
        const step = (mark, name) => make('li', {}, mark, make('span', { textContent: t(`start.${name}`) })), key = (textContent) => make('kbd', { textContent });
        root.replaceChildren(make('h2', { className: 'heading', textContent: t('start') }), make('ul', { className: 'steps' },
          ...['place', 'wire', 'choose'].map((name) => step(icon(ICONS[name]), name)), step(key('R'), 'rotate'), step(key('Del'), 'remove')));
        return;
      }
      if (!shown) {
        const count = comps.length + wires;
        root.replaceChildren(...heading(comps.length), make('h2', { textContent: count === 1 ? t('wire') : t('many', { count }) }), actions(comps.length ? ['duplicate', 'remove'] : ['remove']), ...(comps.length ? [labelChoices(comps)] : []));
        return;
      }
      const c = shown;
      const name = make('input', { id: 'name', value: c.name, maxLength: 12, ariaLabel: t('name'), title: t('name'), autocomplete: 'off' });
      name.oninput = () => app.set(c.id, 'name', name.value, false);
      name.onchange = () => app.set(c.id, 'name', name.value, true);
      const poles = !['resistor', 'resistorUS', 'rheostat', 'lamp', 'switch', 'fuse', 'capacitor', 'inductor', 'ac'].includes(c.type);
      const parts = [...heading(1), make('div', { className: 'title' }, make('h2', { textContent: t(`type.${c.type}`) }), ...(isSingle(c) ? [] : [name])), actions(['rotate', isWide(c) ? 'mirror' : poles && !isSingle(c) && 'flip', 'duplicate', 'remove'].filter(Boolean))];
      if (c.type === 'switch') parts.push(make('button', { className: 'main', textContent: t(c.closed ? 'switch.open' : 'switch.close'), onclick: () => app.toggle(c.id) }));
      if (c.burnt) parts.push(make('p', { className: 'burnt', textContent: t(`${c.type}.burnt`, { i: given(c.max, 'A') }) }), make('button', { className: 'main', textContent: t(`${c.type}.replace`), onclick: () => app.replace(c.id) }));
      if (!isSingle(c)) parts.push(labelChoices([c]));
      const fields = (FIELDS[c.type] || []).map((spec) => field(c, spec));
      if (c.type === 'probe') parts.push(make('div', {}, make('span', { className: 'caption', textContent: t('probe.measures') }), make('div', { className: 'choices' }, ...fields)));
      else parts.push(...fields);
      cells = Object.fromEntries(['u', 'i', 'p', 'ube', 'uce', 'ib', 'ic', 'ucoil', 'icoil', 'contact', 'icontact'].map((k) => [k, make('dd')]));
      const effective = make('small', { textContent: t(c.type === 'npn' ? 'reading.mean' : 'reading.effective'), hidden: true });
      cells.effective = effective;
      const wanted = { ammeter: ['i'], voltmeter: ['u'], probe: ['u', 'i'], npn: ['ube', 'uce', 'ib', 'ic', 'p'], relay: ['ucoil', 'icoil', 'contact', 'icontact'], fuse: ['u', 'i'], vcc: ['i', 'p'], gnd: ['i'] }[c.type] || ['u', 'i', 'p'];
      parts.push(make('dl', { className: 'readings' }, ...wanted.flatMap((k) => [make('dt', {}, ...quantity(t(c.type === 'probe' && k === 'u' ? 'reading.potential' : `reading.${k}`))), cells[k]]), effective));
      if (c.type === 'probe') parts.push(make('p', { className: 'note', textContent: t('probe.note') }));
      if (isSingle(c)) parts.push(make('p', { className: 'note', textContent: t(`${c.type}.note`) }));
      if (!isSingle(c) || c.type === 'probe') parts.push(make('div', {}, make('span', { className: 'caption', textContent: t('scope') }), make('div', { className: 'choices' }, checkbox(c, 'scopeU', c.type === 'probe' ? 'reading.potential' : c.type === 'npn' ? 'reading.uce' : c.type === 'relay' ? 'reading.ucoil' : 'scope.u'), checkbox(c, 'scopeI', c.type === 'npn' ? 'reading.ic' : c.type === 'relay' ? 'reading.icoil' : 'scope.i'))));
      if (RATINGS[c.type]) {
        const fold = make('details', { open: unfolded }, make('summary', { textContent: t('ratings') }), ...RATINGS[c.type].map((spec) => field(c, spec)));
        fold.ontoggle = () => { if (fold.isConnected) unfolded = fold.open; };
        parts.push(fold);
      }
      root.replaceChildren(...parts);
    },
    /** closed: the ids of the relays whose coil has pulled the contact */
    update(reading, alternating, closed) {
      if (!cells || !shown) return;
      const r = reading(shown);
      const delivers = ['battery', 'supply', 'ac', 'vcc'].includes(shown.type); // a source shows what it gives
      if (Math.abs(r.p) < 1e-3 * Math.abs(r.v * r.i)) r.p = 0; // an ideal capacitor uses no power
      cells.u.textContent = measured(r.v, 'V');
      cells.i.textContent = measured(delivers && !alternating ? -r.i || 0 : r.i, 'A', shown.unit);
      cells.p.textContent = measured(delivers ? -r.p || 0 : r.p, 'W');
      if (shown.type === 'npn') {
        const base = reading({ ...shown, id: currentId(shown.id, 'base') });
        cells.ube.textContent = measured(base.v, 'V'); cells.uce.textContent = measured(r.v, 'V');
        cells.ib.textContent = measured(base.i, 'A'); cells.ic.textContent = measured(r.i, 'A');
        cells.p.textContent = measured(r.p + base.p, 'W');
      }
      if (shown.type === 'relay') {
        cells.ucoil.textContent = measured(r.v, 'V'); cells.icoil.textContent = measured(r.i, 'A');
        cells.contact.textContent = t(closed.includes(shown.id) ? 'contact.closed' : 'contact.open');
        cells.icontact.textContent = measured(['pulled', 'rest'].reduce((sum, branch) => sum + reading({ ...shown, id: currentId(shown.id, branch) }).i, 0), 'A');
      }
      cells.effective.hidden = !alternating || ['ammeter', 'voltmeter', 'probe'].includes(shown.type);
    },
  };
}
