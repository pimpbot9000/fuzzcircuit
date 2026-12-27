// Makes a link that opens the measurements in FuzzPlot (https://fuzzplot.app).
// The format is FuzzPlot's own share link, version 1: see createSnapshot in its index.html.

const FUZZPLOT = 'https://fuzzplot.app/';
const MAX_URL_LENGTH = 8000; // FuzzPlot refuses longer links
export const COLORS = ['#2563eb', '#ff0000', '#059669', '#9333ea', '#0891b2', '#b45309'];

/** Round axis limits that hold zero and all the values, with about the given number of steps. */
function axis(values, steps = 10) {
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  const rough = (high - low || 1) / steps;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = power * [1, 2, 5, 10].find((n) => n * power >= rough * 0.999);
  const tidy = (value) => Number(value.toPrecision(10)) || 0;
  const min = tidy(Math.floor(tidy(low / step)) * step);
  const max = tidy(Math.ceil(tidy(high / step)) * step);
  return { min, max: max > min ? max : tidy(min + steps * step), step: tidy(step) };
}

const toNumber = (text) => Number(text.replace(',', '.'));

/**
 * rows: [time, value, value...] as text, one value for each name.
 * xSteps: about how many steps the time axis has; fewer for a narrow graph.
 * Every name becomes its own series against time. Throws { code: 'too_long' } if the data does not fit in a link.
 */
export async function fuzzPlotUrl({ rows, names, xTitle, yTitle, xSteps }) {
  const x = axis(rows.map(([time]) => toNumber(time)), xSteps);
  const y = axis(rows.flatMap(([, ...values]) => values.map(toNumber)));
  const snapshot = {
    version: 1,
    chart: {
      xTitle, yTitle,
      xMin: x.min, xMax: x.max, xStep: x.step, yMin: y.min, yMax: y.max, yStep: y.step,
      xMinorDivisions: 2, yMinorDivisions: 2, axisFontSize: 100, gridContrast: 100,
      showGrid: true, showMinorGrid: false, showAdvancedSettings: false,
    },
    active: 0,
    trace: { enabled: false, x: null },
    series: names.map((name, i) => ({
      number: i + 1, name, color: COLORS[i % COLORS.length],
      rows: rows.map((row) => [row[0], row[i + 1], false]),
      fit: {
        type: 'none', throughOrigin: false, showEquation: false,
        fixInitialValue: false, initialValue: '1', initialValueEdited: false,
      },
    })),
  };
  const packed = new Blob([JSON.stringify(snapshot)]).stream().pipeThrough(new CompressionStream('deflate'));
  const bytes = new Uint8Array(await new Response(packed).arrayBuffer());
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const payload = btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
  const url = `${FUZZPLOT}#plot=v1.${payload}&tools=1`;
  if (url.length > MAX_URL_LENGTH) throw Object.assign(new Error('Link is too long'), { code: 'too_long' });
  return url;
}
