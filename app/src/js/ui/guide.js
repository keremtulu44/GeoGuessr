// Rehber: ipucu kartları (değer -> ülkeler) ve ülke profilleri
// (plaka şeması, düzen, özel sınıflar, kaynak, kanıt, karıştırılabilir ülkeler).

import { h, clear, parseSvg } from '../dom.js';
import { likelyValue } from '../traits.js';
import {
  BAND_LABEL,
  EMBLEM_LABEL,
  FRONT_LABEL,
  REGION_CODE_LABEL,
  SET_LABEL,
  SOURCE_GROUP_LABEL,
  SOURCE_TYPE_LABEL,
  STATUS_LABEL,
  WHERE_LABEL,
  emptyNote,
  isColourTrait,
  legend,
  plateFigure,
  sourceGroups,
  swatch,
  valueChip,
} from './common.js';

const statusOf = (s) => (s ? STATUS_LABEL[s] || s : '');

export function mountGuide(ctx) {
  const { matrix, dataset } = ctx;
  const colours = dataset.traits.colours;
  const nameOf = (cc) => matrix.profiles[cc].name_tr;
  const state = { view: 'traits', trait: 'arka_zemin', query: '', set: 'all', cc: 'TR' };
  const root = h('section', { class: 'face face-rehber' });

  function openCountry(cc) {
    state.view = 'countries';
    state.cc = cc;
    render();
  }

  // ---------- ipuçları ----------

  function traitTable(trait) {
    const groups = new Map();
    const unknown = [];
    for (const cc of matrix.active) {
      const lv = likelyValue(matrix, cc, trait.id);
      if (!lv) {
        unknown.push(cc);
        continue;
      }
      if (!groups.has(lv.value)) groups.set(lv.value, []);
      groups.get(lv.value).push({ cc, cell: lv.cell });
    }
    const rows = trait.values.filter((v) => groups.has(v)).map((v) => h('tr', null,
      h('th', { scope: 'row' }, valueChip(ctx, trait.id, v)),
      h('td', null, h('div', { class: 'country-pills' }, groups.get(v).map(({ cc, cell }) => h('button', {
        class: 'country-pill',
        title: `${nameOf(cc)}: ${statusOf(cell.status)} · ${cell.certainty} güven`,
        onclick: () => openCountry(cc),
      }, nameOf(cc), h('span', { class: 'pill-meta' }, `${statusOf(cell.status)} · ${cell.certainty}`))))),
    ));
    if (unknown.length) {
      rows.push(h('tr', { class: 'unknown-row' },
        h('th', { scope: 'row' }, 'bilinmiyor'),
        h('td', null, h('div', { class: 'country-pills' }, unknown.map((cc) => h('button', {
          class: 'country-pill',
          onclick: () => openCountry(cc),
        }, nameOf(cc))))),
      ));
    }
    return h('div', { class: 'table-wrap' }, h('table', { class: 'trait-table' }, h('tbody', null, rows)));
  }

  function traitCard(trait) {
    const open = state.trait === trait.id;
    const counts = new Map();
    for (const cc of matrix.active) {
      const lv = likelyValue(matrix, cc, trait.id);
      const key = lv ? lv.value : '__yok__';
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return h('article', { class: open ? 'trait-card open' : 'trait-card', dataset: { trait: trait.id } },
      h('header', null,
        h('span', { class: 'prio', title: 'Öncelik sırası' }, String(trait.priority)),
        h('div', { class: 'trait-card-head' },
          h('h3', null, trait.label_tr),
          h('p', { class: 'trait-q' }, trait.question_tr),
        ),
        h('button', {
          class: 'btn ghost',
          'aria-expanded': open ? 'true' : 'false',
          onclick: () => {
            state.trait = open ? null : trait.id;
            render();
          },
        }, open ? 'Ülkeleri gizle' : 'Ülkeleri göster'),
      ),
      h('p', { class: 'guide-text' }, trait.guide_tr),
      h('div', { class: 'chips' }, trait.values.map((v) => h('span', { class: 'chip static' },
        isColourTrait(trait) ? swatch(v, colours) : null,
        dataset.valueLabel(trait.id, v),
        h('span', { class: 'chip-note' }, ` · ${counts.get(v) || 0} ülke`),
      ))),
      open ? traitTable(trait) : null,
    );
  }

  function traitsView() {
    const pol = dataset.traits.policy;
    return h('div', { class: 'traits-view' },
      h('section', { class: 'panel policy' },
        h('h2', { class: 'panel-title' }, 'Eleme kuralları'),
        h('ul', null, [pol.eliminate_tr, pol.flag_tr, pol.unknown_tr, pol.context_tr].map((t) => h('li', null, t))),
        legend(ctx),
        h('p', { class: 'muted small' }, 'Tablodaki sayılar, o değerin özel araçlarda görülme sıklığını gösterir; "bilinmiyor" hiçbir zaman eleme nedeni değildir.'),
      ),
      dataset.traits.traits.map((t) => traitCard(t)),
    );
  }

  // ---------- ülkeler ----------

  function privateTable(p) {
    const rows = [];
    for (const [side, label] of [['front', 'Ön'], ['rear', 'Arka']]) {
      for (const e of p.private[side] || []) {
        rows.push(h('tr', null,
          h('th', { scope: 'row' }, label),
          h('td', null, swatch(e.bg, colours), e.bg),
          h('td', null, swatch(e.fg, colours), e.fg),
          h('td', null, statusOf(e.status)),
          h('td', { class: 'muted' }, e.note_tr || ''),
        ));
      }
    }
    return h('div', { class: 'table-wrap' },
      h('table', { class: 'mini-table' },
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Taraf'), h('th', { scope: 'col' }, 'Zemin'), h('th', { scope: 'col' }, 'Yazı'), h('th', { scope: 'col' }, 'Sıklık'), h('th', { scope: 'col' }, 'Not'))),
        h('tbody', null, rows),
      ),
    );
  }

  function fieldsList(p) {
    const dl = [];
    const add = (k, v) => {
      if (v) dl.push(h('dt', null, k), h('dd', null, v));
    };
    const b = p.band || {};
    add('Sol şerit', `${BAND_LABEL[b.kind] || b.kind}${b.code ? ` (${b.code})` : ''}${b.status ? ` · ${statusOf(b.status)}` : ''}${b.note_tr ? ` — ${b.note_tr}` : ''}`);
    if ((b.variants || []).length) {
      add('Şerit seçenekleri', b.variants.map((v) => `${BAND_LABEL[v.kind] || v.kind} (${statusOf(v.status)}) — ${v.note_tr || ''}`).join(' '));
    }
    if (p.band_right) add('Sağ şerit', p.band_right.note_tr || p.band_right.kind);
    const cl = p.country_label;
    add('Ülke adı', `${WHERE_LABEL[cl.where] || cl.where}${cl.text ? ` · "${cl.text}"` : ''} · ${statusOf(cl.status)}${cl.note_tr ? ` — ${cl.note_tr}` : ''}`);
    const rl = p.region_label;
    add('Bölge adı', `${WHERE_LABEL[rl.where] || rl.where}${rl.text ? ` · "${rl.text}"` : ''} · ${statusOf(rl.status)}${rl.note_tr ? ` — ${rl.note_tr}` : ''}`);
    add('Bölge kodu', `${REGION_CODE_LABEL[p.region_code] || p.region_code}${p.region_code_certainty ? ` · ${p.region_code_certainty} güven` : ''}${p.region_code_note_tr ? ` — ${p.region_code_note_tr}` : ''}`);
    if (p.side_code) add('Yan kod', `${p.side_code.text} · ${statusOf(p.side_code.status)}${p.side_code.note_tr ? ` — ${p.side_code.note_tr}` : ''}`);
    add('Seri biçimi', p.serial_format ? `${p.serial_format}${p.serial_format_note_tr ? ` — ${p.serial_format_note_tr}` : ''}` : 'doğrulanmadı');
    const em = p.emblem;
    add('Arma / simge', `${EMBLEM_LABEL[em.kind] || em.kind} · ${statusOf(em.status)}${em.note_tr ? ` — ${em.note_tr}` : ''}`);
    add('Ön plaka', `${FRONT_LABEL[p.front_required] || p.front_required}${p.front_required_certainty ? ` · ${p.front_required_certainty} güven` : ''}`);
    add('Biçim', `Ön ${p.shape.front}, arka ${p.shape.rear}${p.shape.note_tr ? ` — ${p.shape.note_tr}` : ''}`);
    const secondary = (p.scripts_secondary || []).map((x) => `${dataset.valueLabel('yazi', x.script)} (${statusOf(x.status)}${x.note_tr ? `, ${x.note_tr}` : ''})`);
    add('Yazı', [p.scripts.map((x) => dataset.valueLabel('yazi', x)).join(', '), ...secondary].join(' · '));
    if (p.slogan) add('Slogan', `"${p.slogan.text}" · ${statusOf(p.slogan.status)}${p.slogan.note_tr ? ` — ${p.slogan.note_tr}` : ''}`);
    add('Veri kesinliği', `${p.certainty} güven`);
    return h('dl', { class: 'fields' }, dl);
  }

  function specialList(p) {
    if (!(p.special || []).length) return emptyNote('Özel sınıf kaydı yok.');
    return h('ul', { class: 'class-list' }, p.special.map((s) => h('li', null,
      h('span', { class: 'class-name' }, dataset.classLabel(s.class)),
      s.bg ? h('span', { class: 'class-colours' }, swatch(s.bg, colours), s.bg) : null,
      s.fg ? h('span', { class: 'class-colours' }, swatch(s.fg, colours), s.fg) : null,
      h('span', { class: 'pill-meta' }, statusOf(s.status)),
      s.note_tr ? h('span', { class: 'class-note' }, s.note_tr) : null,
    )));
  }

  function legacyList(p) {
    if (!(p.legacy || []).length) return emptyNote('Eski plaka kaydı yok.');
    return h('ul', { class: 'class-list' }, p.legacy.map((l) => h('li', null,
      h('span', { class: 'class-name' }, l.what_tr),
      l.bg ? h('span', { class: 'class-colours' }, swatch(l.bg, colours), l.bg) : null,
      l.fg ? h('span', { class: 'class-colours' }, swatch(l.fg, colours), l.fg) : null,
      h('span', { class: 'pill-meta' }, statusOf(l.status)),
    )));
  }

  function evidenceList(p) {
    const list = dataset.evidenceList(p);
    if (!list.length) return emptyNote('Bu ülke için gözlem kaydı bağlanmamış.');
    return h('div', { class: 'evidence-list' }, list.map((o) => {
      const diagram = ctx.diagrams[o.id];
      return h('article', { class: 'evidence-card' },
        diagram ? h('div', { class: 'diagram' }, parseSvg(diagram)) : null,
        h('div', { class: 'evidence-text' },
          h('p', { class: 'evidence-obs' }, o.observation_tr),
          o.caveat_tr ? h('p', { class: 'muted' }, `Uyarı: ${o.caveat_tr}`) : null,
          h('p', { class: 'muted small' }, [o.strength, o.review_status, o.visual_evidence_note_tr].filter(Boolean).join(' · ')),
        ),
      );
    }));
  }

  function sourceList(p) {
    const list = dataset.sourceList(p.sources);
    const groups = sourceGroups(list);
    const notes = p.source_notes || {};
    return h('div', { class: 'sources' },
      h('p', { class: 'muted small' }, `Bağımsız kaynak grubu: ${groups.length} (${groups.map((g) => SOURCE_GROUP_LABEL[g] || g).join(', ')})`),
      h('ul', { class: 'source-list' }, list.map((s) => h('li', null,
        h('span', { class: `source-type type-${s.type}` }, SOURCE_TYPE_LABEL[s.type] || s.type),
        h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.title),
        h('span', { class: 'muted small' }, ` · erişim ${s.accessed_on}`),
        notes[s.id] ? h('span', { class: 'source-note' }, `Doğrular: ${notes[s.id]}`) : null,
      ))),
    );
  }

  // İki ülkenin aynı görünen değerleri (neden karıştırılır?).
  function sharedTraits(a, b) {
    const out = [];
    for (const trait of dataset.traits.traits) {
      const la = likelyValue(matrix, a, trait.id);
      const lb = likelyValue(matrix, b, trait.id);
      if (la && lb && la.value === lb.value) out.push({ trait: trait.id, value: la.value });
    }
    return out;
  }

  function lookalikeList(cc) {
    const pairs = ctx.lookalikesByCc.get(cc) || [];
    if (!pairs.length) return emptyNote('Bu ülke için karıştırılabilir çift türetilmedi.');
    return h('ul', { class: 'pair-list' }, pairs.slice(0, 8).map((pair) => {
      const other = pair.a.cc === cc ? pair.b : pair.a;
      const d = pair.discriminators[0];
      const shared = sharedTraits(cc, other.cc);
      return h('li', null,
        h('div', { class: 'pair-head' },
          h('button', { class: 'link', onclick: () => openCountry(other.cc) }, other.name_tr),
          h('span', { class: 'muted small' }, ` · ortaklık ${Math.round(pair.similarity * 100)}% · ${pair.shared_count} ortak ipucu`),
        ),
        shared.length
          ? h('p', { class: 'pair-shared' }, h('span', { class: 'muted small' }, 'Ortak: '),
            shared.slice(0, 6).map((x, i) => [i ? ' · ' : '', `${dataset.traitById.get(x.trait).label_tr} = ${dataset.valueLabel(x.trait, x.value)}`]),
            shared.length > 6 ? ` · +${shared.length - 6}` : null)
          : null,
        h('p', null, pair.test_shown_tr),
        d
          ? h('button', {
            class: 'btn ghost small',
            onclick: () => ctx.tryInTable([{ trait: d.trait, value: d.value }]),
          }, `Masada dene: ${dataset.traitById.get(d.trait).label_tr} = ${dataset.valueLabel(d.trait, d.value)}`)
          : null,
      );
    }));
  }

  function countryDetail(cc) {
    const p = matrix.profiles[cc];
    if (!p) return emptyNote('Ülke bulunamadı.');
    return [
      h('header', { class: 'detail-head' },
        h('div', null, h('h2', null, p.name_tr), h('p', { class: 'muted' }, `${p.name_en} · ${cc}`)),
        h('div', { class: 'badges' },
          h('span', { class: `set-tag set-${p.set}` }, SET_LABEL[p.set]),
          h('span', { class: 'badge cert' }, `${p.certainty} güven`),
        ),
      ),
      h('div', { class: 'plates-row' }, plateFigure(ctx, p, 'on'), plateFigure(ctx, p, 'arka')),
      h('p', { class: 'muted small' }, 'Şematik çizimdir; fotoğraf değildir. Seri karakterleri kurgusaldır, yalnızca biçim ve düzen anlatılır.'),
      h('h3', null, 'Özel araç plakaları'),
      privateTable(p),
      p.private.note_tr ? h('p', { class: 'muted' }, p.private.note_tr) : null,
      h('h3', null, 'Düzen'),
      fieldsList(p),
      h('h3', null, 'Özel sınıflar'),
      specialList(p),
      h('h3', null, 'Eski plakalar'),
      legacyList(p),
      h('h3', null, 'Notlar'),
      h('p', null, p.notes_tr || 'Not yok.'),
      h('h3', null, 'Gözlem kayıtları'),
      evidenceList(p),
      h('h3', null, 'Kaynaklar'),
      sourceList(p),
      h('h3', null, 'Karıştırılabilir ülkeler'),
      lookalikeList(cc),
    ];
  }

  function listItems(el) {
    clear(el);
    const q = state.query.trim().toLocaleLowerCase('tr');
    const list = dataset.countries.filter((cc) => {
      const p = matrix.profiles[cc];
      if (state.set !== 'all' && p.set !== state.set) return false;
      if (!q) return true;
      return p.name_tr.toLocaleLowerCase('tr').includes(q) || p.name_en.toLowerCase().includes(q) || cc.toLowerCase().includes(q);
    });
    if (!list.length) {
      el.append(emptyNote('Eşleşen ülke yok.'));
      return;
    }
    for (const cc of list) {
      const p = matrix.profiles[cc];
      el.append(h('button', {
        class: cc === state.cc ? 'list-item on' : 'list-item',
        'aria-current': cc === state.cc ? 'true' : null,
        onclick: () => {
          state.cc = cc;
          render();
        },
      }, h('span', null, p.name_tr), h('span', { class: `set-tag set-${p.set}` }, SET_LABEL[p.set])));
    }
  }

  function countriesView() {
    const items = h('div', { class: 'list-items' });
    listItems(items);
    return h('div', { class: 'guide-grid' },
      h('aside', { class: 'panel country-list' },
        h('h2', { class: 'panel-title' }, 'Ülkeler'),
        h('div', { class: 'list-controls' },
          h('input', {
            type: 'search',
            class: 'search',
            placeholder: 'Ülke ara…',
            'aria-label': 'Ülke ara',
            value: state.query,
            oninput: (e) => {
              state.query = e.target.value;
              listItems(items);
            },
          }),
          h('select', {
            'aria-label': 'Küme süzgeci',
            onchange: (e) => {
              state.set = e.target.value;
              render();
            },
          }, [['all', 'Tüm kümeler'], ['core', 'Çekirdek'], ['expansion', 'Genişletme'], ['eksik', 'Eksik veri']].map(([id, label]) =>
            h('option', { value: id, selected: id === state.set }, label))),
        ),
        items,
      ),
      h('div', { class: 'panel country-detail' }, countryDetail(state.cc)),
    );
  }

  function render() {
    clear(root);
    root.append(
      h('div', { class: 'subtabs', role: 'tablist' },
        h('button', {
          class: state.view === 'traits' ? 'subtab on' : 'subtab',
          role: 'tab',
          'aria-selected': state.view === 'traits' ? 'true' : 'false',
          onclick: () => {
            state.view = 'traits';
            render();
          },
        }, 'İpuçları'),
        h('button', {
          class: state.view === 'countries' ? 'subtab on' : 'subtab',
          role: 'tab',
          'aria-selected': state.view === 'countries' ? 'true' : 'false',
          onclick: () => {
            state.view = 'countries';
            render();
          },
        }, 'Ülkeler'),
      ),
      state.view === 'traits' ? traitsView() : countriesView(),
    );
  }

  render();

  return {
    el: root,
    openCountry,
    state,
  };
}
