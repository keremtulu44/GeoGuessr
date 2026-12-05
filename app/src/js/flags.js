// 90 ülke için hafif, çevrimdışı vektör bayrak çizimleri (30×20).
// Harici görsel ya da işletim sistemine bağımlı emoji kullanmaz.

import { s } from './dom.js';

const W = 30;
const H = 20;

const R = (x, y, width, height, fill) => s('rect', { x, y, width, height, fill });
const C = (cx, cy, r, fill) => s('circle', { cx, cy, r, fill });
const P = (points, fill) => s('polygon', { points, fill });
const L = (x1, y1, x2, y2, stroke, sw) => s('line', { x1, y1, x2, y2, stroke, 'stroke-width': sw });

const hStripes = (cols, weights) => {
  const sum = weights ? weights.reduce((a, b) => a + b, 0) : cols.length;
  let y = 0;
  return cols.map((c, i) => {
    const h = (H * (weights ? weights[i] : 1)) / sum;
    const node = R(0, y, W, h + 0.15, c);
    y += h;
    return node;
  });
};

const vStripes = (cols, weights) => {
  const sum = weights ? weights.reduce((a, b) => a + b, 0) : cols.length;
  let x = 0;
  return cols.map((c, i) => {
    const w = (W * (weights ? weights[i] : 1)) / sum;
    const node = R(x, 0, w + 0.15, H, c);
    x += w;
    return node;
  });
};

const nordic = (bg, cross, inner) => [
  R(0, 0, W, H, bg),
  R(8, 0, inner ? 4.4 : 3.6, H, cross),
  R(0, inner ? 7.8 : 8.2, W, inner ? 4.4 : 3.6, cross),
  ...(inner ? [R(9.1, 0, 2.2, H, inner), R(0, 8.9, W, 2.2, inner)] : []),
];

const unionJack = (x, y, w, h) => [
  R(x, y, w, h, '#012169'),
  L(x, y, x + w, y + h, '#ffffff', h * 0.2),
  L(x + w, y, x, y + h, '#ffffff', h * 0.2),
  L(x, y, x + w, y + h, '#c8102e', h * 0.09),
  L(x + w, y, x, y + h, '#c8102e', h * 0.09),
  R(x + w * 0.4, y, w * 0.2, h, '#ffffff'),
  R(x, y + h * 0.36, w, h * 0.28, '#ffffff'),
  R(x + w * 0.44, y, w * 0.12, h, '#c8102e'),
  R(x, y + h * 0.42, w, h * 0.16, '#c8102e'),
];

const star = (cx, cy, r, fill) => {
  const pts = [];
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.42;
    pts.push(`${(cx + Math.cos(a) * rr).toFixed(2)},${(cy + Math.sin(a) * rr).toFixed(2)}`);
  }
  return P(pts.join(' '), fill);
};

const crescent = (cx, cy, r, bg, fg = '#ffffff') => [
  C(cx, cy, r, fg),
  C(cx + r * 0.32, cy, r * 0.8, bg),
];

const triangleLeft = (cols, tri) => [
  ...hStripes(cols),
  P(`0,0 13,10 0,20`, tri),
];

const FLAGS = {
  AL: () => [R(0, 0, W, H, '#e41e20'), P('11,6 15,8 19,6 17,11 19,15 15,13 11,15 13,11', '#111111')],
  AR: () => [...hStripes(['#74acdf', '#ffffff', '#74acdf']), C(15, 10, 2.2, '#f6b40e')],
  AT: () => hStripes(['#ed2939', '#ffffff', '#ed2939']),
  AU: () => [R(0, 0, W, H, '#00008b'), ...unionJack(0, 0, 15, 10), star(7.5, 15, 2.2, '#ffffff'), star(22, 6, 1.3, '#ffffff'), star(25, 10, 1.2, '#ffffff'), star(22, 15, 1.4, '#ffffff')],
  BA: () => [R(0, 0, W, H, '#002395'), P('9,0 24,0 24,20', '#fecb00'), star(11, 3, 1.1, '#ffffff'), star(14, 7, 1.1, '#ffffff'), star(17, 11, 1.1, '#ffffff'), star(20, 15, 1.1, '#ffffff')],
  BB: () => [...vStripes(['#00267f', '#ffc726', '#00267f']), P('13,7 15,13 17,7 15,9', '#111111')],
  BE: () => vStripes(['#111111', '#fae042', '#ed2939']),
  BG: () => hStripes(['#ffffff', '#00966e', '#d62612']),
  BN: () => [R(0, 0, W, H, '#f7e017'), P('0,4 30,13 30,17 0,8', '#ffffff'), P('0,8 30,17 30,20 0,11', '#111111'), C(15, 10, 2.4, '#cf1126')],
  BO: () => hStripes(['#d52b1e', '#f9e300', '#007934']),
  BR: () => [R(0, 0, W, H, '#009c3b'), P('15,2.5 27,10 15,17.5 3,10', '#ffdf00'), C(15, 10, 4, '#002776'), L(11.4, 9.2, 18.6, 11, '#ffffff', 0.9)],
  BW: () => hStripes(['#75aadb', '#ffffff', '#111111', '#ffffff', '#75aadb'], [4, 1, 2.5, 1, 4]),
  BY: () => [...hStripes(['#cf101a', '#007c30'], [2, 1]), R(0, 0, 4.5, H, '#ffffff'), R(1.2, 0, 2, H, '#cf101a')],
  CA: () => [...vStripes(['#d80621', '#ffffff', '#d80621'], [1, 2, 1]), P('15,5 16.5,8.5 19,8 17,10.5 18,13 15.6,12.2 15.6,15 14.4,15 14.4,12.2 12,13 13,10.5 11,8 13.5,8.5', '#d80621')],
  CH: () => [R(0, 0, W, H, '#d52b1e'), R(13, 4.5, 4, 11, '#ffffff'), R(9.5, 8, 11, 4, '#ffffff')],
  CL: () => [R(0, 0, W, 10, '#ffffff'), R(0, 10, W, 10, '#d52b1e'), R(0, 0, 10, 10, '#0039a6'), star(5, 5, 2.5, '#ffffff')],
  CN: () => [R(0, 0, W, H, '#de2910'), star(6, 5.5, 2.8, '#ffde00'), star(11, 3, 0.9, '#ffde00'), star(12.2, 5.2, 0.9, '#ffde00'), star(11.6, 7.6, 0.9, '#ffde00'), star(9.8, 9.2, 0.9, '#ffde00')],
  CO: () => hStripes(['#fcd116', '#003893', '#ce1126'], [2, 1, 1]),
  CR: () => hStripes(['#002b7f', '#ffffff', '#ce1126', '#ffffff', '#002b7f'], [1, 1, 2, 1, 1]),
  CY: () => [R(0, 0, W, H, '#ffffff'), P('10,11 15,7 20,8 18,12 12,12', '#d57800'), L(11, 15, 19, 15, '#4e5b31', 1.2)],
  CZ: () => triangleLeft(['#ffffff', '#d7141a'], '#11457e'),
  DE: () => hStripes(['#111111', '#dd0000', '#ffce00']),
  DK: () => nordic('#c60c30', '#ffffff'),
  DZ: () => [...vStripes(['#006233', '#ffffff']), ...crescent(15, 10, 3.6, '#ffffff', '#d21034'), star(16.6, 10, 1.4, '#d21034')],
  EC: () => [...hStripes(['#ffdd00', '#034ea2', '#ed1c24'], [2, 1, 1]), C(15, 10, 2.1, '#8d5a2b')],
  EE: () => hStripes(['#0072ce', '#111111', '#ffffff']),
  ES: () => [...hStripes(['#aa151b', '#f1bf00', '#aa151b'], [1, 2, 1]), R(6.5, 7.2, 3.6, 5.6, '#aa151b')],
  FI: () => nordic('#ffffff', '#003580'),
  FR: () => vStripes(['#002395', '#ffffff', '#ed2939']),
  GB: () => unionJack(0, 0, W, H),
  GH: () => [...hStripes(['#ce1126', '#fcd116', '#006b3f']), star(15, 10, 2.5, '#111111')],
  GR: () => [...hStripes(['#0d5eaf', '#ffffff', '#0d5eaf', '#ffffff', '#0d5eaf', '#ffffff', '#0d5eaf', '#ffffff', '#0d5eaf']), R(0, 0, 11.2, 11.2, '#0d5eaf'), R(4.5, 0, 2.2, 11.2, '#ffffff'), R(0, 4.5, 11.2, 2.2, '#ffffff')],
  GT: () => [...vStripes(['#4997d0', '#ffffff', '#4997d0']), C(15, 10, 2.2, '#6ca965')],
  HK: () => [R(0, 0, W, H, '#de2910'), star(15, 10, 4.4, '#ffffff')],
  HR: () => [...hStripes(['#ff0000', '#ffffff', '#171796']), R(13, 6.8, 4, 5.4, '#ff0000'), R(13, 6.8, 2, 2.7, '#ffffff'), R(15, 9.5, 2, 2.7, '#ffffff')],
  HU: () => hStripes(['#cd2a3e', '#ffffff', '#436f4d']),
  ID: () => hStripes(['#ce1126', '#ffffff']),
  IE: () => vStripes(['#169b62', '#ffffff', '#ff883e']),
  IL: () => [R(0, 0, W, H, '#ffffff'), R(0, 2.5, W, 2.4, '#0038b8'), R(0, 15.1, W, 2.4, '#0038b8'), P('15,6.2 18.2,12 11.8,12', 'none'), s('polygon', { points: '15,6.2 18.2,12 11.8,12', fill: 'none', stroke: '#0038b8', 'stroke-width': 1 }), s('polygon', { points: '15,13.8 18.2,8 11.8,8', fill: 'none', stroke: '#0038b8', 'stroke-width': 1 })],
  IN: () => [...hStripes(['#ff9933', '#ffffff', '#138808']), s('circle', { cx: 15, cy: 10, r: 2.3, fill: 'none', stroke: '#000080', 'stroke-width': 0.9 })],
  IS: () => nordic('#02529c', '#ffffff', '#dc1e35'),
  IT: () => vStripes(['#009246', '#ffffff', '#ce2b37']),
  JM: () => [R(0, 0, W, H, '#009b3a'), P('0,0 13,10 0,20', '#111111'), P('30,0 17,10 30,20', '#111111'), L(0, 0, 30, 20, '#fed100', 2.8), L(30, 0, 0, 20, '#fed100', 2.8)],
  JP: () => [R(0, 0, W, H, '#ffffff'), C(15, 10, 5.2, '#bc002d')],
  KE: () => [...hStripes(['#111111', '#ffffff', '#bb0000', '#ffffff', '#006600'], [6, 1, 6, 1, 6]), s('ellipse', { cx: 15, cy: 10, rx: 2.3, ry: 4.8, fill: '#bb0000', stroke: '#ffffff', 'stroke-width': 0.8 })],
  KH: () => [...hStripes(['#032ea1', '#e00025', '#032ea1'], [1, 2, 1]), P('11,13 13,8 15,6 17,8 19,13', '#ffffff')],
  KP: () => [...hStripes(['#024fa2', '#ffffff', '#ed1c27', '#ffffff', '#024fa2'], [2, 0.7, 7, 0.7, 2]), C(10, 10, 3.2, '#ffffff'), star(10, 10, 2.5, '#ed1c27')],
  KR: () => [R(0, 0, W, H, '#ffffff'), C(15, 10, 4.4, '#cd2e3a'), s('path', { d: 'M10.6 10 A4.4 4.4 0 0 0 19.4 10 A2.2 2.2 0 0 0 15 10 A2.2 2.2 0 0 1 10.6 10 Z', fill: '#0047a0' }), L(5, 4.5, 8.5, 7, '#111111', 1.2), L(21.5, 7, 25, 4.5, '#111111', 1.2), L(5, 15.5, 8.5, 13, '#111111', 1.2), L(21.5, 13, 25, 15.5, '#111111', 1.2)],
  LA: () => [...hStripes(['#ce1126', '#002868', '#ce1126'], [1, 2, 1]), C(15, 10, 3.6, '#ffffff')],
  LK: () => [R(0, 0, W, H, '#ffbe29'), R(1.5, 1.5, 4.5, 17, '#00534e'), R(6, 1.5, 4.5, 17, '#eb7400'), R(12, 1.5, 16.5, 17, '#8d153a'), R(17, 7, 7, 6, '#ffbe29')],
  LT: () => hStripes(['#fdb913', '#006a44', '#c1272d']),
  LU: () => hStripes(['#ea141d', '#ffffff', '#51adfa']),
  LV: () => hStripes(['#9e3039', '#ffffff', '#9e3039'], [2, 1, 2]),
  MD: () => [...vStripes(['#003da5', '#ffd200', '#cc092f']), C(15, 10, 2.2, '#7b4b26')],
  ME: () => [R(0, 0, W, H, '#c40308'), s('rect', { x: 1, y: 1, width: 28, height: 18, fill: 'none', stroke: '#d4af37', 'stroke-width': 1.4 }), C(15, 10, 3.3, '#d4af37')],
  MK: () => [R(0, 0, W, H, '#d20000'), L(0, 0, 30, 20, '#ffe600', 2), L(30, 0, 0, 20, '#ffe600', 2), L(15, 0, 15, 20, '#ffe600', 2), L(0, 10, 30, 10, '#ffe600', 2), C(15, 10, 3.5, '#ffe600')],
  MM: () => [...hStripes(['#fecb00', '#34b233', '#ea2839']), star(15, 10, 5.2, '#ffffff')],
  MN: () => [...vStripes(['#da2032', '#0066b3', '#da2032']), R(3.5, 5.5, 3, 9, '#ffd900')],
  MT: () => [...vStripes(['#ffffff', '#cf142b']), R(3, 3, 3.2, 3.2, '#b8bec4')],
  MU: () => hStripes(['#ea2839', '#1a206d', '#ffd500', '#00a551']),
  MX: () => [...vStripes(['#006847', '#ffffff', '#ce1126']), C(15, 10, 2.4, '#7b5526')],
  MY: () => [...hStripes(['#cc0001', '#ffffff', '#cc0001', '#ffffff', '#cc0001', '#ffffff', '#cc0001', '#ffffff', '#cc0001', '#ffffff']), R(0, 0, 15, 11, '#010066'), ...crescent(6, 5.5, 3, '#010066', '#ffcc00'), star(10.2, 5.5, 2, '#ffcc00')],
  NG: () => vStripes(['#008751', '#ffffff', '#008751']),
  NL: () => hStripes(['#ae1c28', '#ffffff', '#21468b']),
  NO: () => nordic('#ba0c2f', '#ffffff', '#00205b'),
  NZ: () => [R(0, 0, W, H, '#00247d'), ...unionJack(0, 0, 15, 10), star(22, 5, 1.4, '#cc142b'), star(25.5, 9, 1.3, '#cc142b'), star(19.5, 10, 1.2, '#cc142b'), star(22, 15.5, 1.5, '#cc142b')],
  PE: () => vStripes(['#d91023', '#ffffff', '#d91023']),
  PH: () => [...triangleLeft(['#0038a8', '#ce1126'], '#ffffff'), C(4.5, 10, 2.2, '#fcd116')],
  PL: () => hStripes(['#ffffff', '#dc143c']),
  PT: () => [...vStripes(['#006600', '#ff0000'], [2, 3]), C(12, 10, 3.2, '#ffdf00'), R(10.8, 8.4, 2.4, 3.2, '#ffffff')],
  RO: () => vStripes(['#002b7f', '#fcd116', '#ce1126']),
  RS: () => [...hStripes(['#c6363c', '#0c4076', '#ffffff']), R(8, 6.5, 3.8, 6.2, '#e4b84b')],
  RU: () => hStripes(['#ffffff', '#0039a6', '#d52b1e']),
  SE: () => nordic('#006aa7', '#fecc00'),
  SG: () => [...hStripes(['#ef3340', '#ffffff']), ...crescent(6, 5, 2.8, '#ef3340', '#ffffff'), star(10, 4, 0.8, '#ffffff'), star(11.4, 5.2, 0.8, '#ffffff'), star(9.8, 6.4, 0.8, '#ffffff')],
  SI: () => [...hStripes(['#ffffff', '#005da4', '#ed1c24']), R(6, 4.5, 3.5, 4.5, '#005da4')],
  SK: () => [...hStripes(['#ffffff', '#0b4ea2', '#ee1c25']), R(6.5, 5.5, 4, 7.5, '#ee1c25'), R(8, 6.8, 1, 4.8, '#ffffff'), R(7.1, 8, 2.8, 0.9, '#ffffff')],
  TH: () => hStripes(['#a51931', '#f4f5f8', '#2d2a4a', '#f4f5f8', '#a51931'], [1, 1, 2, 1, 1]),
  TL: () => [R(0, 0, W, H, '#dc241f'), P('0,0 16,10 0,20', '#ffc726'), P('0,0 11,10 0,20', '#111111'), star(4.2, 10, 2.3, '#ffffff')],
  TR: () => [R(0, 0, W, H, '#e30a17'), ...crescent(11.5, 10, 4.5, '#e30a17', '#ffffff'), star(17.5, 10, 2.2, '#ffffff')],
  TW: () => [R(0, 0, W, H, '#fe0000'), R(0, 0, 15, 10.5, '#000095'), C(7.5, 5.25, 2.8, '#ffffff')],
  TZ: () => [R(0, 0, W, H, '#1eb53a'), P('30,0 30,20 0,20', '#00a3dd'), L(0, 20, 30, 0, '#fcd116', 6.5), L(0, 20, 30, 0, '#111111', 4)],
  UA: () => hStripes(['#0057b7', '#ffd700']),
  UG: () => [...hStripes(['#111111', '#fcdc04', '#d90000', '#111111', '#fcdc04', '#d90000']), C(15, 10, 3.2, '#ffffff'), C(15, 10, 1.4, '#111111')],
  US: () => [...hStripes(['#b22234', '#ffffff', '#b22234', '#ffffff', '#b22234', '#ffffff', '#b22234', '#ffffff', '#b22234', '#ffffff', '#b22234']), R(0, 0, 13.5, 11, '#3c3b6e'), C(3, 3, 0.9, '#ffffff'), C(6.8, 3, 0.9, '#ffffff'), C(10.5, 3, 0.9, '#ffffff'), C(4.8, 5.5, 0.9, '#ffffff'), C(8.6, 5.5, 0.9, '#ffffff'), C(3, 8, 0.9, '#ffffff'), C(6.8, 8, 0.9, '#ffffff'), C(10.5, 8, 0.9, '#ffffff')],
  UY: () => [...hStripes(['#ffffff', '#0038a8', '#ffffff', '#0038a8', '#ffffff', '#0038a8', '#ffffff', '#0038a8', '#ffffff']), R(0, 0, 11, 11, '#ffffff'), C(5.5, 5.5, 3, '#fcd116')],
  VE: () => [...hStripes(['#cf142b', '#00247d', '#ffcc00'].reverse()), C(11, 10.6, 0.7, '#ffffff'), C(13, 9.6, 0.7, '#ffffff'), C(15, 9.2, 0.7, '#ffffff'), C(17, 9.6, 0.7, '#ffffff'), C(19, 10.6, 0.7, '#ffffff')],
  VN: () => [R(0, 0, W, H, '#da251d'), star(15, 10, 4.8, '#ffff00')],
  ZA: () => [R(0, 0, W, 10, '#e03c31'), R(0, 10, W, 10, '#001489'), P('0,0 13,10 0,20', '#ffb81c'), P('0,2.5 10,10 0,17.5', '#111111'), L(0, 0, 13, 10, '#ffffff', 4.6), L(0, 20, 13, 10, '#ffffff', 4.6), L(13, 10, 30, 10, '#ffffff', 5.2), L(0, 0, 13, 10, '#007749', 3), L(0, 20, 13, 10, '#007749', 3), L(13, 10, 30, 10, '#007749', 3.4)],
  ZW: () => [...triangleLeft(['#006400', '#ffd200', '#d40000', '#111111', '#d40000', '#ffd200', '#006400'], '#ffffff'), star(4.2, 10, 2.3, '#d40000')],
};

let flagUid = 0;

export function renderFlag(cc, size = 'md') {
  const code = String(cc || '').toUpperCase();
  const clipId = `flg-${(flagUid += 1)}`;
  const draw = FLAGS[code];
  const svg = s('svg', {
    viewBox: `0 0 ${W} ${H}`,
    class: `flag-svg flag-${size}`,
    'aria-hidden': 'true',
  });
  const defs = s('defs', null,
    s('clipPath', { id: clipId }, s('rect', { x: 0, y: 0, width: W, height: H, rx: 2.5 })),
  );
  svg.append(defs);
  const body = s('g', { 'clip-path': `url(#${clipId})` });
  if (draw) {
    body.append(...draw());
  } else {
    body.append(R(0, 0, W, H, '#475569'), s('text', { x: 15, y: 13.5, 'text-anchor': 'middle', 'font-size': 8.5, 'font-weight': 700, fill: '#ffffff' }, code));
  }
  svg.append(body, s('rect', { x: 0.4, y: 0.4, width: W - 0.8, height: H - 0.8, rx: 2.3, fill: 'none', stroke: 'rgba(15,23,42,0.22)', 'stroke-width': 0.8 }));
  return svg;
}
