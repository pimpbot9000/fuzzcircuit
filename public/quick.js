// A slider in the drawing, under the chosen component when it can be adjusted.
import { t } from './i18n.js';
import { given } from './format.js';
import { GRID } from './symbols.js';
import { SLIDERS } from './panel.js';

const WIDTH = 176, HEIGHT = 32, EDGE = 8, BAR = 52; // px; the buttons are at the top and bottom

/** app: { set(id, name, value, last), inspect() } */
export function createQuick(board, app) {
  const root = Object.assign(document.createElement('div'), { id: 'quick', hidden: true });
  const range = Object.assign(document.createElement('input'), { type: 'range' }), output = document.createElement('output');
  root.append(range, output);
  board.append(root);
  let id = null, spec = null;

  const change = (last) => { app.set(id, spec.name, Number(range.value), last); app.inspect(); };
  range.oninput = () => change(false);
  range.onchange = () => change(true);

  return {
    /** c: the only chosen component or undefined, view: { x, y, k } of the drawing */
    show(c, view) {
      spec = c && SLIDERS[c.type];
      const width = board.clientWidth, height = board.clientHeight;
      const x = c && view.x + c.x * GRID * view.k, y = c && view.y + c.y * GRID * view.k;
      root.hidden = !spec || x < 0 || y < 0 || x > width || y > height;
      if (root.hidden) { id = null; return; }
      const [from, to, step] = spec.slider, value = c[spec.name];
      if (id !== c.id || value > Number(range.max)) { // a larger voltage than usual makes the slider longer
        id = c.id;
        range.min = from; range.max = Math.max(to, value); range.step = step;
      }
      if (Number(range.value) !== value) range.value = value;
      range.ariaLabel = `${c.name} ${t(spec.label)}`.trim();
      const text = spec.unit === '%' ? given(Number((c.r * value).toPrecision(3)), 'Ω') : given(value, spec.unit);
      output.textContent = text; range.ariaValueText = text;
      // An upright component has its lower wire there, and a lying one only its symbol
      const away = (c.rot % 2 ? 46 : 22) * view.k + 4, lowest = height - BAR - HEIGHT;
      const top = lowest > y + 20 * view.k ? Math.min(y + away, lowest) : y - away - HEIGHT - (c.rot % 2 ? 0 : 14 * view.k);
      root.style.left = `${Math.max(EDGE, Math.min(width - WIDTH - EDGE, x - WIDTH / 2))}px`;
      root.style.top = `${Math.max(BAR, top)}px`;
    },
  };
}
