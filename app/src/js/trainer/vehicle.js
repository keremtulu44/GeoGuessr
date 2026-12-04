// Araç kutusu şeması: yolun hangi tarafından gidildiğini ve direksiyonun yerini gösterir.
// Ülke kodu ya da ülkeye özgü hiçbir işaret içermez; yalnızca trafik yönünü anlatır.

import { s } from '../dom.js';

const ROAD = '#6f7884';
const LINE = '#f4f5f7';
const BODY = '#dfe5ec';
const INK = '#222b30';
const GLASS = '#3d4a57';

function car(cx, y) {
  const w = 26;
  const h = 46;
  const x = cx - w / 2;
  return s('g', { class: 'veh-car' },
    s('rect', { x, y, width: w, height: h, rx: 7, fill: BODY, stroke: INK, 'stroke-width': 2 }),
    // Ön cam yukarıda: araç yukarı doğru gidiyor.
    s('path', { d: `M${x + 4} ${y + 12} H${x + w - 4} L${x + w - 6} ${y + 5} H${x + 6} Z`, fill: GLASS }),
    s('rect', { x: x + 4, y: y + h - 13, width: w - 8, height: 6, rx: 2, fill: GLASS, opacity: 0.7 }),
    s('circle', { cx: x + 5, cy: y + 2.5, r: 1.8, fill: '#f6d743' }),
    s('circle', { cx: x + w - 5, cy: y + 2.5, r: 1.8, fill: '#f6d743' }),
    s('rect', { x: x + 3, y: y + h - 3, width: 5, height: 2, fill: '#c62828' }),
    s('rect', { x: x + w - 8, y: y + h - 3, width: 5, height: 2, fill: '#c62828' }),
  );
}

function wheel(cx, cy) {
  const r = 17;
  return s('g', { class: 'veh-wheel' },
    s('circle', { cx, cy, r, fill: 'none', stroke: INK, 'stroke-width': 4 }),
    s('circle', { cx, cy, r: 3.5, fill: INK }),
    s('path', { d: `M${cx - r + 2} ${cy} H${cx + r - 2} M${cx} ${cy} V${cy + r - 2}`, stroke: INK, 'stroke-width': 3, fill: 'none' }),
  );
}

export function renderVehicle(side) {
  const left = side === 'sol';
  const laneX = left ? 99 : 141;
  const wheelX = left ? 206 : 34;
  const svg = s('svg', {
    viewBox: '0 0 240 132',
    class: 'vehicle-svg',
    role: 'img',
    'aria-label': `Araç şeması: trafik ${left ? 'soldan' : 'sağdan'} akar, direksiyon ${left ? 'sağda' : 'solda'}`,
  });
  svg.append(
    s('rect', { x: 78, y: 6, width: 84, height: 120, rx: 4, fill: ROAD }),
    s('line', { x1: 81, y1: 8, x2: 81, y2: 124, stroke: LINE, 'stroke-width': 2 }),
    s('line', { x1: 159, y1: 8, x2: 159, y2: 124, stroke: LINE, 'stroke-width': 2 }),
    s('line', { x1: 120, y1: 10, x2: 120, y2: 122, stroke: LINE, 'stroke-width': 2, 'stroke-dasharray': '9 8' }),
    // Hareket yönü oku.
    s('path', { d: `M${laneX} 14 L${laneX - 7} 26 H${laneX - 2.5} V40 H${laneX + 2.5} V26 H${laneX + 7} Z`, fill: LINE }),
    car(laneX, 46),
    wheel(wheelX, 58),
    s('text', { x: wheelX, y: 92, 'text-anchor': 'middle', 'font-size': 9, fill: INK }, 'direksiyon'),
    s('text', { x: 120, y: 129, 'text-anchor': 'middle', 'font-size': 8, fill: INK }, 'yol'),
  );
  return svg;
}
