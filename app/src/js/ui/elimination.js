// Eleme masası: ipucu seçimi -> eleme tablosu, gerekçe izi, çelişki denetimi,
// sonraki ipucu önerisi ve doğrulama (kendini dene) modu.

import { h, clear } from '../dom.js';
import { evaluate, evaluateCountry, judgeMark } from '../engine.js';
import { hardClues } from '../drill-core.js';
import {
  JUDGE_LABEL,
  MARKS,
  OUTCOME_CLASS,
  OUTCOME_LABEL,
  OUTCOME_MARK,
  SET_LABEL,
  emptyNote,
  isColourTrait,
  outcomeBadge,
  plateFigure,
  rowOutcome,
  sourceGroups,
  swatch,
  traceText,
  valueChip,
} from './common.js';

const GROUPS = [
  { label: 'Renk', traits: ['arka_zemin', 'arka_yazi', 'on_zemin', 'on_yazi', 'on_arka_farkli'] },
  { label: 'Şerit ve yazılar', traits: ['serit', 'kod', 'ust_bant', 'ulke_adi', 'bolge_adi', 'bolge_kodu', 'arma'] },
  { label: 'Biçim', traits: ['arka_sekil', 'on_sekil', 'on_plaka_yok'] },
  { label: 'Yazı', traits: ['yazi'] },
];

const QUALITY = {
  güçlü: { cls: 'strong', label: 'güçlü aday' },
  orta: { cls: 'mid', label: 'orta' },
  zayıf: { cls: 'weak', label: 'zayıf' },
};
const MARK_CLASS = { kalır: 'kalir', şüpheli: 'supheli', elenir: 'elenir' };
const JUDGE_CLASS = { doğru: 'ok', kaçırıldı: 'miss', hatalı: 'bad', kabul: 'fine' };

export function mountElimination(ctx) {
  const { matrix, dataset, store } = ctx;
  const nameOf = (cc) => matrix.profiles[cc].name_tr;
  const state = {
    obs: [],
    scope: store.get().settings.scope || 'core',
    hideEliminated: false,
    expanded: null,
    verify: false,
    marks: {},
    checked: false,
    sample: null,
  };
  const root = h('section', { class: 'face face-masa' });

  const codesFor = (scope) =>
    (scope === 'all' ? matrix.active : matrix.active.filter((cc) => matrix.profiles[cc].set === scope));
  const codes = () => codesFor(state.scope);

  function setObs(obs) {
    state.obs = obs;
    state.marks = {};
    state.checked = false;
    state.expanded = null;
  }

  function toggle(trait, value) {
    const has = state.obs.some((o) => o.trait === trait && o.value === value);
    const next = state.obs.filter((o) => o.trait !== trait);
    if (!has) next.push({ trait, value });
    state.sample = null;
    setObs(next);
    render();
  }

  function addObs(trait, value) {
    state.sample = null;
    setObs([...state.obs.filter((o) => o.trait !== trait), { trait, value }]);
    render();
  }

  function removeObs(trait) {
    state.sample = null;
    setObs(state.obs.filter((o) => o.trait !== trait));
    render();
  }

  function loadSample() {
    const targets = codes().filter((cc) => hardClues(matrix, cc).length >= 2);
    if (!targets.length) return;
    const target = targets[Math.floor(ctx.random() * targets.length)];
    state.verify = false;
    setObs(hardClues(matrix, target).slice(0, 3));
    state.sample = { target, revealed: false, stillCandidate: true };
    render();
  }

  // ---------- parçalar ----------

  function traitRow(id) {
    const trait = dataset.traitById.get(id);
    const selected = state.obs.find((o) => o.trait === id);
    return h('div', { class: 'trait-row', dataset: { trait: id } },
      h('div', { class: 'trait-head' },
        h('span', { class: 'trait-name' }, trait.label_tr),
        selected
          ? h('button', { class: 'link', onclick: () => removeObs(id) }, 'kaldır')
          : null,
      ),
      h('p', { class: 'trait-q' }, trait.question_tr),
      h('div', { class: id === 'kod' ? 'chips compact' : 'chips' },
        trait.values.map((v) => {
          const on = Boolean(selected && selected.value === v);
          return h('button', {
            class: on ? 'chip on' : 'chip',
            'aria-pressed': on ? 'true' : 'false',
            title: `${trait.question_tr} ${dataset.valueLabel(id, v)}`,
            onclick: () => toggle(id, v),
          }, isColourTrait(trait) ? swatch(v, dataset.traits.colours) : null, dataset.valueLabel(id, v));
        }),
      ),
    );
  }

  function picker() {
    return h('aside', { class: 'panel picker' },
      h('h2', { class: 'panel-title' }, 'İpuçları'),
      h('p', { class: 'hint' }, 'Plakada gördüğünüz özellikleri seçin. Her ipucudan en fazla bir değer seçilir; tablo anında güncellenir.'),
      GROUPS.map((g) => h('div', { class: 'trait-group' },
        h('h3', null, g.label),
        g.traits.map((id) => traitRow(id)),
      )),
    );
  }

  function scopeSelect() {
    const opts = [['core', 'Çekirdek'], ['expansion', 'Genişletme'], ['all', 'Tümü']];
    return h('label', { class: 'field' },
      h('span', null, 'Kapsam'),
      h('select', {
        onchange: (e) => {
          state.scope = e.target.value;
          store.setSetting('scope', state.scope);
          state.expanded = null;
          state.marks = {};
          state.checked = false;
          state.sample = null;
          render();
        },
      }, opts.map(([id, label]) => h('option', { value: id, selected: id === state.scope }, `${label} (${codesFor(id).length})`))),
    );
  }

  function sampleBanner() {
    const s = state.sample;
    const p = matrix.profiles[s.target];
    let text;
    if (!s.revealed) {
      text = 'Hedef ülke gizli. Yukarıdaki ipuçları bu ülkenin plakalarında görülür; tabloyu inceleyip tahmin edin.';
    } else if (s.stillCandidate) {
      text = `Hedef ülke: ${p.name_tr}. Seçilen ipuçlarıyla hâlâ aday.`;
    } else {
      text = `Hedef ülke: ${p.name_tr}. Seçilen ipuçlarıyla eleniyor; bu bir veri tutarsızlığıdır.`;
    }
    return h('div', { class: 'banner banner-info' },
      h('div', null, h('strong', null, 'Örnek vaka · '), text),
      h('div', { class: 'banner-actions' },
        s.revealed
          ? null
          : h('button', {
            class: 'btn',
            onclick: () => {
              s.revealed = true;
              s.stillCandidate = !evaluateCountry(matrix, s.target, state.obs).eliminated;
              render();
            },
          }, 'Hedefi aç'),
        h('button', { class: 'btn ghost', onclick: loadSample }, 'Başka örnek'),
      ),
    );
  }

  function obsPanel() {
    const pills = state.obs.map((o) => h('span', { class: 'pill' },
      valueChip(ctx, o.trait, o.value),
      h('button', {
        class: 'pill-x',
        'aria-label': 'Bu ipucunu kaldır',
        title: 'Kaldır',
        onclick: () => removeObs(o.trait),
      }, '×'),
    ));
    return h('section', { class: 'panel obs-panel' },
      h('div', { class: 'obs-head' },
        h('h2', { class: 'panel-title' }, 'Gözlemler'),
        h('div', { class: 'obs-actions' },
          scopeSelect(),
          h('button', { class: 'btn', onclick: loadSample }, 'Örnek vaka yükle'),
          h('button', {
            class: 'btn ghost',
            disabled: !state.obs.length,
            onclick: () => {
              state.sample = null;
              setObs([]);
              render();
            },
          }, 'Temizle'),
        ),
      ),
      state.obs.length
        ? h('div', { class: 'pills' }, pills)
        : emptyNote('Henüz ipucu seçilmedi. Soldaki listeden seçin ya da "Örnek vaka yükle" ile başlayın.'),
      state.sample ? sampleBanner() : null,
    );
  }

  function statsRow(result) {
    const stat = (label, value, cls) =>
      h('div', { class: `stat ${cls || ''}` }, h('span', { class: 'stat-value' }, String(value)), h('span', { class: 'stat-label' }, label));
    return h('div', { class: 'stats' },
      stat('aday', result.candidates.length, 'stat-candidates'),
      stat('elenen', result.eliminated.length, 'stat-eliminated'),
      stat('doğrulanmalı', result.flagged.length, 'stat-flagged'),
      stat('çelişki', result.contradiction.length ? 'var' : 'yok', result.contradiction.length ? 'stat-conflict' : ''),
    );
  }

  function alerts(result) {
    if (!result.contradiction.length) return null;
    return h('div', { class: 'banner banner-warn', role: 'alert' },
      h('strong', null, 'Çelişki · '),
      'Bu gözlemler birlikte kapsamdaki hiçbir ülkede görülmüyor. Birini kaldırın ya da gözleminizi yeniden denetleyin.',
      h('ul', { class: 'conflict-list' }, result.contradiction.map((pair) => h('li', null,
        pair.map((o, i) => [
          i ? h('span', { class: 'conflict-sep' }, '↔') : null,
          h('span', { class: 'pill' },
            valueChip(ctx, o.trait, o.value),
            h('button', { class: 'pill-x', title: 'Kaldır', 'aria-label': 'Bu ipucunu kaldır', onclick: () => removeObs(o.trait) }, '×')),
        ]),
      ))),
    );
  }

  function suggestions(result) {
    if (state.verify || result.candidates.length < 2 || !result.suggestions.length) return null;
    return h('section', { class: 'panel suggest' },
      h('h2', { class: 'panel-title' }, 'Sıradaki en ayırt edici ipucu'),
      result.suggestions.map((sg) => {
        const trait = dataset.traitById.get(sg.trait);
        return h('div', { class: 'suggest-row' },
          h('p', { class: 'suggest-q' }, h('strong', null, trait.label_tr), ` — ${trait.question_tr}`),
          h('div', { class: 'chips' }, sg.breakdown.slice(0, 4).map((b) => h('button', {
            class: 'chip',
            title: 'Bu değeri gözlem olarak ekle',
            onclick: () => addObs(sg.trait, b.value),
          },
          isColourTrait(trait) ? swatch(b.value, dataset.traits.colours) : null,
          dataset.valueLabel(sg.trait, b.value),
          h('span', { class: 'chip-note' }, ` · ${b.elim} adayı eler${b.flag ? `, ${b.flag} doğrulanmalı` : ''}`),
          ))),
        );
      }),
    );
  }

  function detailRow(row, span) {
    const p = matrix.profiles[row.cc];
    const sourceList = dataset.sourceList(p.sources);
    const sources = `${sourceList.map((s) => s.title).join(' · ')} · ${sourceGroups(sourceList).length} bağımsız kaynak grubu`;
    return h('tr', { class: 'detail-row' },
      h('td', { colSpan: span },
        h('div', { class: 'detail' },
          h('div', { class: 'detail-plates' }, plateFigure(ctx, p, 'on'), plateFigure(ctx, p, 'arka')),
          h('div', { class: 'detail-trace' },
            h('h3', null, 'Gerekçe izi'),
            h('ol', null, row.verdicts.map((v) => h('li', null, traceText(ctx, v)))),
            h('h3', null, 'Notlar'),
            h('p', null, p.notes_tr || 'Bu ülke için not yok.'),
            h('p', { class: 'muted' }, `Kaynak: ${sources}`),
            h('button', { class: 'btn ghost', onclick: () => ctx.openCountry(row.cc) }, 'Rehberde aç'),
          ),
        ),
      ),
    );
  }

  function rowView(row, cols) {
    const p = matrix.profiles[row.cc];
    const open = state.expanded === row.cc;
    const q = QUALITY[row.quality] || QUALITY.orta;
    const tr = h('tr', {
      class: `row ${row.eliminated ? 'is-eliminated' : ''} ${!row.eliminated && row.quality === 'zayıf' ? 'is-flagged' : ''}`,
      dataset: { cc: row.cc },
    },
    h('th', { scope: 'row' },
      h('button', {
        class: 'row-toggle',
        'aria-expanded': open ? 'true' : 'false',
        onclick: () => {
          state.expanded = open ? null : row.cc;
          render();
        },
      },
      h('span', { class: 'row-name' }, p.name_tr),
      h('span', { class: `set-tag set-${p.set}` }, SET_LABEL[p.set]),
      ),
    ),
    row.verdicts.map((v) => h('td', {
      class: `cell o-${OUTCOME_CLASS[v.outcome]}`,
      title: traceText(ctx, v),
    }, h('span', { class: 'mark', 'aria-hidden': 'true' }, OUTCOME_MARK[v.outcome]), h('span', { class: 'cell-note' }, OUTCOME_LABEL[v.outcome]))),
    h('td', { class: 'status-cell' },
      row.eliminated
        ? h('span', { class: 'badge o-elenir' }, 'elendi')
        : h('span', { class: `badge q-${q.cls}` }, q.label),
    ),
    );
    return open ? [tr, detailRow(row, cols.length + 2)] : tr;
  }

  function tableView(result) {
    if (!state.obs.length) {
      return emptyNote('Tablo, seçilen ipuçlarına göre ülkeleri aday ve elenen olarak ayırır. Bir ülke satırına tıklayınca plaka şeması ve gerekçe izi açılır.');
    }
    const cols = state.obs;
    const rows = [...result.candidates, ...(state.hideEliminated ? [] : result.eliminated)];
    const head = h('tr', null,
      h('th', { scope: 'col' }, 'Ülke'),
      cols.map((o) => h('th', { scope: 'col', class: 'col-obs' },
        h('span', { class: 'col-trait' }, dataset.traitById.get(o.trait).label_tr),
        valueChip(ctx, o.trait, o.value),
      )),
      h('th', { scope: 'col' }, 'Durum'),
    );
    return h('div', { class: 'table-wrap' },
      h('table', { class: 'elim-table' },
        h('thead', null, head),
        h('tbody', null, rows.map((row) => rowView(row, cols))),
      ),
    );
  }

  function verifyView(result) {
    const rows = [...result.rows].sort((a, b) => nameOf(a.cc).localeCompare(nameOf(b.cc), 'tr'));
    const tally = { doğru: 0, kaçırıldı: 0, hatalı: 0, kabul: 0 };
    let counterEl = null;
    let checkBtn = null;
    const refreshCounter = () => {
      const n = Object.keys(state.marks).length;
      if (counterEl) counterEl.textContent = `${n}/${rows.length} ülke işaretlendi`;
      if (checkBtn) checkBtn.disabled = n === 0;
    };
    const body = rows.map((row) => {
      const mark = state.marks[row.cc];
      const outcome = rowOutcome(row.verdicts);
      const judge = state.checked && mark ? judgeMark(outcome, mark) : null;
      if (judge) tally[judge] += 1;
      return h('tr', {
        class: `row ${state.checked && outcome === 'elenir' ? 'is-eliminated' : ''}`,
        dataset: { cc: row.cc },
      },
      h('th', { scope: 'row' }, h('span', { class: 'row-name' }, nameOf(row.cc))),
      h('td', { class: 'mark-cell' },
        h('div', { class: 'mark-group', role: 'group', 'aria-label': `${nameOf(row.cc)} için işaret` },
          MARKS.map((m) => h('button', {
            class: mark === m.id ? `mark-btn on mark-${MARK_CLASS[m.id]}` : 'mark-btn',
            disabled: state.checked,
            'aria-pressed': mark === m.id ? 'true' : 'false',
            onclick: (e) => {
              state.marks[row.cc] = m.id;
              for (const b of e.currentTarget.parentElement.children) {
                const on = b === e.currentTarget;
                b.classList.toggle('on', on);
                b.classList.toggle(`mark-${MARK_CLASS[m.id]}`, on);
                b.setAttribute('aria-pressed', on ? 'true' : 'false');
              }
              refreshCounter();
            },
          }, m.label)),
        ),
      ),
      h('td', { class: 'verify-cell' },
        state.checked
          ? [outcomeBadge(outcome), judge ? h('span', { class: `judge j-${JUDGE_CLASS[judge]}` }, JUDGE_LABEL[judge]) : h('span', { class: 'muted' }, 'işaretlenmedi')]
          : h('span', { class: 'muted' }, mark ? 'hazır' : '—'),
      ),
      );
    });
    counterEl = h('span', { class: 'muted counter' });
    checkBtn = h('button', {
      class: 'btn',
      onclick: () => {
        state.checked = true;
        render();
      },
    }, 'Kontrol et');
    const summary = state.checked
      ? h('div', { class: 'banner banner-info' },
        h('strong', null, 'Sonuç · '),
        `Doğru ${tally.doğru} · Kaçırıldı ${tally.kaçırıldı} · Hatalı ${tally.hatalı} · Kabul edilebilir ${tally.kabul}`,
        h('div', { class: 'banner-actions' },
          h('button', {
            class: 'btn ghost',
            onclick: () => {
              state.marks = {};
              state.checked = false;
              render();
            },
          }, 'Yeniden dene'),
        ),
      )
      : null;
    refreshCounter();
    return [
      h('p', { class: 'hint' }, 'Tablo gizli. Her ülke için Kalır, Şüpheli ya da Elenir işaretleyin; sonra "Kontrol et"e basın. İşaretlediğiniz ülkeler puanlanır.'),
      h('div', { class: 'verify-bar' }, counterEl, checkBtn),
      summary,
      h('div', { class: 'table-wrap' },
        h('table', { class: 'elim-table verify-table' },
          h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Ülke'), h('th', { scope: 'col' }, 'İşaretiniz'), h('th', { scope: 'col' }, 'Sonuç'))),
          h('tbody', null, body),
        ),
      ),
    ];
  }

  function tablePanel(result) {
    const canVerify = state.obs.length > 0;
    return h('section', { class: 'panel table-panel' },
      h('div', { class: 'table-head' },
        h('h2', { class: 'panel-title' }, state.verify ? 'Doğrulama' : 'Eleme tablosu'),
        h('div', { class: 'table-actions' },
          state.verify
            ? null
            : h('label', { class: 'check' },
              h('input', {
                type: 'checkbox',
                checked: state.hideEliminated,
                onchange: (e) => {
                  state.hideEliminated = e.target.checked;
                  render();
                },
              }),
              'Elenenleri gizle',
            ),
          h('button', {
            class: state.verify ? 'btn ghost' : 'btn',
            disabled: !canVerify,
            title: canVerify ? '' : 'Önce en az bir ipucu seçin',
            onclick: () => {
              state.verify = !state.verify;
              state.marks = {};
              state.checked = false;
              state.expanded = null;
              render();
            },
          }, state.verify ? 'Tabloya dön' : 'Kendini dene'),
        ),
      ),
      state.verify ? verifyView(result) : tableView(result),
    );
  }

  function render() {
    clear(root);
    const result = evaluate(matrix, state.obs, { countries: codes() });
    root.append(
      h('div', { class: 'masa-grid' },
        picker(),
        h('div', { class: 'masa-main' },
          obsPanel(),
          statsRow(result),
          alerts(result),
          suggestions(result),
          tablePanel(result),
        ),
      ),
    );
  }

  render();

  return {
    el: root,
    setObs(obs) {
      state.sample = null;
      state.verify = false;
      setObs(obs);
      render();
    },
    state,
  };
}
