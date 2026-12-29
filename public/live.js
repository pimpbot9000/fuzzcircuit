// What moves in the drawing while time passes: the dots of the current, the readings, the glow and the smoke.
// The circuit is drawn once, and this changes only these parts of it. It calculates no physics.
import { LED } from './symbols.js';
import { boost, currentsOf } from './model.js';

const LASTING = 0.12; // seconds. A shorter burst of current says nothing about the size of the current after it
const DOT_GAP = 20; // pixels from dot to dot, as in the dashes of the drawing

export function createLive(drawing) {
  let parts = { readings: [], glows: [], wires: [], comps: [] };
  let wireDots = [], compDots = new Map(); // of each wire and component: { at: how far its dots have moved, high: its largest current lately, recent: [[seconds ago, current]], seenAt, seen }
  let peak = 0, last = null;

  return {
    /** Finds the parts in a new drawing. */
    find() {
      const all = (name) => [...drawing.querySelectorAll(`#circuit [${name}]`)];
      parts = {
        readings: all('data-label').map((g) => [Number(g.dataset.label), g.querySelector('.reading')]).filter(([, text]) => text),
        glows: all('data-glow').map((g) => [Number(g.dataset.glow), g, drawing.querySelector(`#circuit [data-comp="${g.dataset.glow}"] .bulb`)]),
        wires: all('data-flow-wire'), comps: all('data-flow-comp').map((g) => [g.dataset.flowComp.split(',').map((id) => Number(id) || id), g]),
      };
      wireDots.length = parts.wires.length;
    },

    /** texts: from the id of a meter to what it shows */
    read(texts) { for (const [id, element] of parts.readings) element.textContent = texts.get(id) ?? ''; },

    /** glowOf(id): 0 is dark and 1 is the normal brightness. paper: the color of a dark bulb. */
    shine(comps, glowOf, paper) {
      for (const [id, halo, bulb] of parts.glows) {
        const c = comps.find((x) => x.id === id), glow = glowOf(id);
        halo.setAttribute('opacity', Math.min(1, glow ** 0.7 * 0.85).toFixed(3));
        halo.setAttribute('r', (24 + 22 * Math.min(1.6, glow ** 0.4)).toFixed(1));
        const color = c?.type === 'led' ? LED[c.color] : '#ffd23f';
        bulb?.setAttribute('fill', glow > 0.004 ? `color-mix(in srgb, ${color} ${Math.round(Math.min(1, glow ** 0.5) * 100)}%, ${paper})` : paper);
      }
    },

    /** Puts the dots of all wires in step. */
    restart() { wireDots = []; compDots.clear(); },
    /** Forgets the currents of the earlier circuit. */
    forget() { peak = 0; last = null; for (const dots of [...wireDots, ...compDots.values()]) if (dots) Object.assign(dots, { high: 0, recent: [], seenAt: undefined, seen: false }); },
    /** The [currentOf, moments] that the dots showed last. They stay on view when time stops. */
    get last() { return last; },

    /**
     * Moves the dots. Inside a circuit the speeds of large currents are in proportion, and small ones get a boost.
     * From circuit to circuit the speeds grow slowly.
     * currentOf gives the mean current since the last picture, which moves the dots. moments are functions like it for
     * single moments, and tell where there is current at all: the mean of a fast alternating current is zero.
     * flowOf: from the currents of the components to those of the wires. patience: how long (ms) dots stay without current.
     * alternating: whether a source makes the current alternate, so that it is small now and then in any case.
     * pace: speeds up or slows down all the dots alike, up to 400 px/s, where the eye can still follow them.
     */
    flow(seconds, [currentOf, moments], { comps, flowOf, shorted, patience, alternating, pace = 1 }) {
      if (!(parts.wires.length + parts.comps.length)) return;
      const time = performance.now(), ids = comps.flatMap(currentsOf);
      peak = Math.max(peak * Math.exp(-seconds / 3), 1e-12, ...moments.flatMap((of) => ids.map((id) => Math.abs(of(id)))));
      // The largest current: 23 px/s at 1 mA, 33 at 20 mA and 85 at 0.5 A
      const scale = peak > 1e-7 && !shorted ? Math.min(140, 20 + 65 * Math.sqrt(peak / 0.5)) / peak : 0;
      const fade = Math.exp(-seconds / 3);
      const move = (element, i, most, dots = { at: 0, high: 0, recent: [] }) => {
        // When a transistor switches, a capacitor can send a burst through a branch that has little current otherwise
        if (seconds) dots.recent = [[0, most], ...dots.recent.map(([ago, i]) => [ago + seconds, i]).filter(([ago]) => ago < LASTING)];
        const lasting = alternating ? most : Math.min(...dots.recent.map(([, i]) => i), most);
        dots.high = Math.max(dots.high * fade, lasting); // not the current of the moment, or an alternating one would jerk
        const more = boost(Math.max(dots.high, most) / peak);
        dots.at = (dots.at - i * more * Math.min(scale * pace, 400 / peak) * seconds) % DOT_GAP;
        if (most * more * scale > 0.4) dots.seenAt = time;
        dots.seen = time - dots.seenAt <= patience || !seconds && Boolean(dots.seen); // on pause also in a new drawing
        element.setAttribute('visibility', dots.seen ? 'visible' : 'hidden');
        if (dots.seen) element.setAttribute('stroke-dashoffset', dots.at.toFixed(2));
        return dots;
      };
      const wires = flowOf(currentOf), now = moments.map(flowOf);
      const most = (list) => Math.max(0, ...list.map((i) => Math.abs(i || 0)));
      parts.wires.forEach((element, n) => { wireDots[n] = move(element, wires[n] || 0, most(now.map((of) => of[n])), wireDots[n]); });
      for (const [list, element] of parts.comps) { // through the emitter of a transistor go two currents
        const through = (of) => list.reduce((sum, id) => sum + of(id), 0), name = list.join();
        compDots.set(name, move(element, through(currentOf), most(moments.map(through)), compDots.get(name)));
      }
      const keep = (of) => { const kept = new Map(ids.map((id) => [id, of(id)])); return (id) => kept.get(id) ?? 0; };
      last = [keep(currentOf), moments.map(keep)];
    },

    /** A flash where a component burns out, and smoke unless it is a fuse, which is made for that. */
    smoke(c) {
      const puff = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      puff.classList.add('puff'); puff.setAttribute('transform', `translate(${c.x * 20} ${c.y * 20})`); puff.style.pointerEvents = 'none';
      puff.innerHTML = `<circle class="flash" r="0"/>${(c.type === 'fuse' ? [] : [-6, 4, -1]).map((x, n) => `<circle class="smoke" cx="${x}" r="0" style="animation-delay:${0.1 + n * 0.25}s"/>`).join('')}`;
      drawing.querySelector('#world').append(puff);
      setTimeout(() => puff.remove(), 2600);
    },
    clearSmoke() { drawing.querySelectorAll('.puff').forEach((puff) => puff.remove()); },
  };
}
