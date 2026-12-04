// Arayüz parçalarının ortak sözlükleri ve küçük bileşenleri.

import { h } from '../dom.js';
import { describePlate } from '../plate-model.js';
import { renderPlate } from '../plate-svg.js';

export const OUTCOME_CLASS = {
  destek: 'destek',
  'olası': 'olasi',
  bilinmiyor: 'bilinmiyor',
  şüpheli: 'supheli',
  çelişki: 'celiski',
  zayıf_çelişki: 'zayif-celiski',
  elenir: 'elenir',
};

export const OUTCOME_MARK = {
  destek: '✓',
  'olası': '~',
  bilinmiyor: '·',
  şüpheli: '?',
  çelişki: '!',
  zayıf_çelişki: '!',
  elenir: '✗',
};

export const OUTCOME_LABEL = {
  destek: 'destekler',
  'olası': 'olası',
  bilinmiyor: 'bilinmiyor',
  şüpheli: 'doğrulanmalı',
  çelişki: 'çelişki',
  zayıf_çelişki: 'zayıf çelişki',
  elenir: 'elenir',
};

export const JUDGE_LABEL = {
  doğru: 'doğru',
  kaçırıldı: 'kaçırıldı',
  hatalı: 'hatalı',
  kabul: 'kabul edilebilir',
};

export const STATUS_LABEL = {
  always: 'her zaman',
  usually: 'genellikle',
  sometimes: 'bazen',
  rare: 'nadiren',
  never: 'asla',
  unknown: 'bilinmiyor',
};

export const SET_LABEL = { core: 'çekirdek', expansion: 'genişletme', eksik: 'eksik veri' };
export const WHERE_LABEL = {
  yok: 'yok',
  ust: 'üstte',
  alt: 'altta',
  ust_alt: 'üstte ve altta',
  sol: 'solda',
  sag: 'sağda',
  degisken: 'değişken',
  bilinmiyor: 'bilinmiyor',
};
export const BAND_LABEL = {
  yok: 'şerit yok',
  ab: 'AB bayrağı + ülke kodu',
  ulke_kodu: 'ülke kodu ve/veya bayrak (AB yıldızı yok)',
  mercosur: 'Mercosur üst bandı',
  bilinmiyor: 'bilinmiyor',
};
export const EMBLEM_LABEL = { yok: 'yok', arma: 'arma', sembol: 'simge', bayrak: 'bayrak', bilinmiyor: 'bilinmiyor' };
export const FRONT_LABEL = { always: 'zorunlu', usually: 'genellikle zorunlu', sometimes: 'ülkenin bir kısmında yok', unknown: 'bilinmiyor' };
export const SOURCE_TYPE_LABEL = {
  encyclopedia: 'Ansiklopedi',
  legislation: 'Mevzuat',
  official: 'Resmî kurum',
  // Gözlem (sahne) kaynakları.
  text_guide: 'Metin rehberi',
  text_reference: 'Metin kaynağı',
  technical_reference: 'Teknik kaynak',
  geographic_geometry: 'Coğrafi veri',
  official_reference: 'Resmî kaynak',
};
export const SOURCE_GROUP_LABEL = {
  wikipedia: 'Vikipedi',
  'eu-eurlex': 'AB mevzuatı (EUR-Lex)',
  'lt-regitra': 'Regitra (Litvanya)',
  'hk-td': 'Hong Kong Ulaştırma Dairesi',
  'uk-legislation': 'legislation.gov.uk',
  'es-boe': 'BOE (İspanya)',
  'fr-legifrance': 'Légifrance',
  'jp-mlit': 'Japonya Ulaştırma Bakanlığı',
  'in-odisha-transport': 'Odisha Ulaştırma Dairesi',
  'au-nsw-gov': 'NSW Hükümeti',
  'tr-resmi-gazete': 'Resmî Gazete',
  'co-senado': 'Kolombiya Senatosu',
  'nz-nzta': 'NZ Transport Agency (Waka Kotahi)',
};

// Bir ülkenin kaynaklarının ait olduğu bağımsız kaynak grupları (ör. Vikipedi + mevzuat).
export function sourceGroups(sources) {
  return [...new Set((sources || []).map((s) => s.independent_source_group))];
}
export const REGION_CODE_LABEL = { yok: 'yok', seride: 'seri içinde', etiket: 'ayrı etiket', bilinmiyor: 'bilinmiyor' };

export const MARKS = [
  { id: 'kalır', label: 'Kalır' },
  { id: 'şüpheli', label: 'Şüpheli' },
  { id: 'elenir', label: 'Elenir' },
];

// En kötü sonuç önce gelir: satırın "ideal işareti" buna göre belirlenir.
const WORST_FIRST = ['elenir', 'çelişki', 'zayıf_çelişki', 'şüpheli', 'bilinmiyor', 'olası', 'destek'];
export function rowOutcome(verdicts) {
  for (const o of WORST_FIRST) if (verdicts.some((v) => v.outcome === o)) return o;
  return 'destek';
}

export function swatch(colour, palette) {
  const hex = (palette && palette[colour]) || '#888';
  const cls = colour === 'renkli' ? 'swatch swatch-rainbow' : 'swatch';
  return h('span', { class: cls, style: { background: hex }, title: colour, 'aria-hidden': 'true' });
}

export function isColourTrait(trait) {
  return trait.group === 'renk';
}

export function valueLabel(ctx, traitId, value) {
  return ctx.dataset.valueLabel(traitId, value);
}

export function valueChip(ctx, traitId, value) {
  const trait = ctx.dataset.traitById.get(traitId);
  const label = valueLabel(ctx, traitId, value);
  const sw = trait && isColourTrait(trait) ? swatch(value, ctx.dataset.traits.colours) : null;
  return h('span', { class: 'value-chip' }, sw, h('span', null, label));
}

export function obsLabel(ctx, obs) {
  const trait = ctx.dataset.traitById.get(obs.trait);
  const label = trait ? trait.label_tr : obs.trait;
  return `${label}: ${valueLabel(ctx, obs.trait, obs.value)}`;
}

export function outcomeBadge(outcome) {
  return h('span', { class: `badge o-${OUTCOME_CLASS[outcome] || 'bilinmiyor'}` },
    h('span', { class: 'mark', 'aria-hidden': 'true' }, OUTCOME_MARK[outcome] || '·'),
    h('span', null, OUTCOME_LABEL[outcome] || outcome),
  );
}

// Bir hücrenin gerekçe izi: "Arka plaka zemini = sarı → her zaman · yüksek güven → destekler"
export function traceText(ctx, verdict) {
  const trait = ctx.dataset.traitById.get(verdict.trait);
  const head = `${trait ? trait.label_tr : verdict.trait} = ${valueLabel(ctx, verdict.trait, verdict.value)}`;
  const cell = verdict.status === 'unknown'
    ? 'kaynak bu değeri söylemiyor'
    : `${STATUS_LABEL[verdict.status] || verdict.status} · ${verdict.certainty} güven`;
  let tail = OUTCOME_LABEL[verdict.outcome] || verdict.outcome;
  const ctxs = (verdict.contexts || []).filter((c) => c.kind !== 'ozel' && c.kind !== 'guncel');
  if (ctxs.length) {
    const c = ctxs[ctxs.length - 1];
    tail += ` (bağlam: ${c.label_tr}${c.status ? `, ${STATUS_LABEL[c.status] || c.status}` : ''}${c.note_tr ? ` — ${c.note_tr}` : ''})`;
  } else if (verdict.note_tr) {
    tail += ` (${verdict.note_tr})`;
  }
  return `${head} → ${cell} → ${tail}`;
}

export function plateFigure(ctx, profile, side) {
  const model = describePlate(profile, side);
  const fig = h('figure', { class: 'plate-figure' },
    renderPlate(model, ctx.dataset.traits.colours),
    h('figcaption', null,
      h('strong', null, side === 'on' ? 'Ön' : 'Arka'),
      ` · ${model.sizeLabel} · ${model.bg} zemin, ${model.fg} yazı`,
      model.status && model.status !== 'always' ? h('span', { class: 'muted' }, ` (${STATUS_LABEL[model.status] || model.status})`) : null,
      model.serialFormat ? null : h('span', { class: 'muted' }, ' · seri biçimi doğrulanmadı'),
    ),
  );
  return fig;
}

export function panel(title, ...children) {
  return h('section', { class: 'panel' }, title ? h('h2', { class: 'panel-title' }, title) : null, ...children);
}

export function emptyNote(text) {
  return h('p', { class: 'empty-note' }, text);
}

export function legend(ctx) {
  const items = ['destek', 'olası', 'bilinmiyor', 'şüpheli', 'çelişki', 'elenir'];
  return h('ul', { class: 'legend' }, items.map((o) => h('li', null, outcomeBadge(o))));
}
