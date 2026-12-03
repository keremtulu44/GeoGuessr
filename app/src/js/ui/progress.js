// İlerleme: localStorage'daki drill ve çift istatistikleri; dışa/içe aktarma ve sıfırlama.

import { h, clear, pct } from '../dom.js';
import { emptyNote } from './common.js';

export function mountProgress(ctx) {
  const { store, dataset, matrix } = ctx;
  const root = h('section', { class: 'face face-ilerleme' });
  let message = null;

  function stat(label, value, sub) {
    return h('div', { class: 'stat' },
      h('span', { class: 'stat-value' }, String(value)),
      h('span', { class: 'stat-label' }, label),
      sub ? h('span', { class: 'stat-sub' }, sub) : null,
    );
  }

  function traitTable(s) {
    const rows = Object.entries(s.traits).map(([id, r]) => {
      const trait = dataset.traitById.get(id);
      const total = (r.correct || 0) + (r.missed || 0) + (r.wrong || 0);
      return { id, label: trait ? trait.label_tr : id, r, total, acc: total ? (r.correct || 0) / total : 0 };
    }).sort((a, b) => a.acc - b.acc || b.total - a.total);
    if (!rows.length) return emptyNote('Henüz drill çözülmedi. Alıştırma sekmesinden başlayın.');
    return h('div', { class: 'table-wrap' },
      h('table', { class: 'mini-table' },
        h('thead', null, h('tr', null,
          h('th', { scope: 'col' }, 'İpucu'),
          h('th', { scope: 'col' }, 'Doğru'),
          h('th', { scope: 'col' }, 'Kaçırıldı'),
          h('th', { scope: 'col' }, 'Hatalı'),
          h('th', { scope: 'col' }, 'Doğruluk'),
        )),
        h('tbody', null, rows.map(({ id, label, r, total, acc }) => h('tr', null,
          h('th', { scope: 'row' }, label),
          h('td', null, String(r.correct || 0)),
          h('td', null, String(r.missed || 0)),
          h('td', null, String(r.wrong || 0)),
          h('td', null, h('span', { class: 'bar', title: pct(r.correct || 0, total) }, h('span', { class: 'bar-fill', style: { width: pct(r.correct || 0, total) } })), h('span', { class: 'muted small' }, ` ${pct(r.correct || 0, total)}`)),
        ))),
      ),
    );
  }

  function countryTable(s) {
    const rows = Object.entries(s.countries)
      .map(([cc, r]) => ({ cc, r }))
      .sort((a, b) => (b.r.missed || 0) - (a.r.missed || 0) || (b.r.seen || 0) - (a.r.seen || 0))
      .slice(0, 12);
    if (!rows.length) return emptyNote('Henüz ülke görülmedi.');
    return h('div', { class: 'table-wrap' },
      h('table', { class: 'mini-table' },
        h('thead', null, h('tr', null,
          h('th', { scope: 'col' }, 'Ülke'),
          h('th', { scope: 'col' }, 'Görülen'),
          h('th', { scope: 'col' }, 'Hedefken korundu'),
          h('th', { scope: 'col' }, 'Hedefken elendi'),
        )),
        h('tbody', null, rows.map(({ cc, r }) => h('tr', null,
          h('th', { scope: 'row' }, h('button', { class: 'link', onclick: () => ctx.openCountry(cc) }, matrix.profiles[cc] ? matrix.profiles[cc].name_tr : cc)),
          h('td', null, String(r.seen || 0)),
          h('td', null, String(r.solved || 0)),
          h('td', null, String(r.missed || 0)),
        ))),
      ),
    );
  }

  function pairTable(s) {
    const rows = Object.entries(s.pairStats)
      .map(([key, r]) => ({ key, r, miss: (r.seen || 0) - (r.correct || 0) }))
      .filter((x) => x.miss > 0)
      .sort((a, b) => b.miss - a.miss)
      .slice(0, 8);
    if (!rows.length) return emptyNote('İkili ayırt etme sorularında henüz yanlış yok.');
    return h('ul', { class: 'pair-list' }, rows.map(({ key, r }) => {
      const pair = ctx.lookalikeByKey.get(key);
      const text = pair ? pair.test_shown_tr : '';
      return h('li', null,
        h('div', { class: 'pair-head' }, h('strong', null, key), h('span', { class: 'muted small' }, ` · ${r.correct || 0}/${r.seen || 0} doğru`)),
        text ? h('p', null, text) : null,
      );
    }));
  }

  function exportJson() {
    if (!URL.createObjectURL) {
      message = 'Bu ortamda dosya indirme desteklenmiyor.';
      render();
      return;
    }
    const url = URL.createObjectURL(new Blob([store.exportText()], { type: 'application/json' }));
    const a = h('a', { href: url, download: 'plaka-ilerleme.json' });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    message = 'İlerleme dosyası indirildi.';
    render();
  }

  async function importJson(file) {
    try {
      const ok = store.importText(await file.text());
      message = ok ? 'İlerleme içe aktarıldı.' : 'Dosya geçerli bir ilerleme kaydı değil.';
    } catch {
      message = 'Dosya okunamadı.';
    }
    render();
  }

  function render() {
    clear(root);
    const s = store.get();
    const d = s.drills;
    const today = new Date().toISOString().slice(0, 10);
    root.append(
      h('section', { class: 'panel' },
        h('h2', { class: 'panel-title' }, 'Özet'),
        h('div', { class: 'stats' },
          stat('çözülen vaka', d.total),
          stat('tam doğru vaka', d.perfect),
          stat('güncel seri', d.streak, `en iyi ${d.best}`),
          stat('bugün', d.days[today] || 0),
          stat('çift sorusu', s.pairs.total, `${s.pairs.correct} doğru`),
        ),
        h('p', { class: 'muted small' }, 'İlerleme yalnızca bu tarayıcıda saklanır; sunucuya gönderilmez. Başka bir cihaza taşımak için dışa aktarın.'),
        message ? h('p', { class: 'banner banner-info', role: 'status' }, message) : null,
        h('div', { class: 'obs-actions' },
          h('button', { class: 'btn', onclick: exportJson }, 'Dışa aktar'),
          h('label', { class: 'btn ghost file-btn' },
            'İçe aktar',
            h('input', {
              type: 'file',
              accept: 'application/json',
              onchange: (e) => {
                const file = e.target.files && e.target.files[0];
                if (file) importJson(file);
              },
            }),
          ),
          h('button', {
            class: 'btn ghost danger',
            onclick: () => {
              if (window.confirm('Tüm ilerleme silinsin mi?')) {
                store.reset();
                message = 'İlerleme sıfırlandı.';
                render();
              }
            },
          }, 'Sıfırla'),
        ),
      ),
      h('section', { class: 'panel' },
        h('h2', { class: 'panel-title' }, 'İpucu bazında doğruluk'),
        h('p', { class: 'hint' }, 'En düşük doğruluklu ipuçlar üsttedir. "Kaçırıldı" elenmesi gereken ülkeyi tutmak, "hatalı" ise kalması gereken ülkeyi elemektir.'),
        traitTable(s),
      ),
      h('section', { class: 'panel' },
        h('h2', { class: 'panel-title' }, 'Ülkeler'),
        countryTable(s),
      ),
      h('section', { class: 'panel' },
        h('h2', { class: 'panel-title' }, 'Karıştırılan çiftler'),
        pairTable(s),
      ),
    );
  }

  render();

  return { el: root, onShow: render };
}
