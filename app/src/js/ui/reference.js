// Hızlı Rehber sekmesi: Alfabe Şekilleri, Güneş & Yarımküre, Eleme Masası ve İlerleme/Plaka Sözlüğü.

import { h, clear } from '../dom.js';
import { renderFlag } from '../flags.js';
import { renderScriptCardSvg, renderSolarCompassSvg } from '../vibe-svg.js';
import { mountElimination } from './elimination.js';
import { mountGuide } from './guide.js';
import { mountProgress } from './progress.js';

export function mountReference(root, ctx, env, onStartDuoLesson, onOpenCountry) {
  let subtab = 'alfabe';
  let scriptGroup = 'all';

  // Alt görünümlerin kök kapları (mevcut araçları yeniden kurmadan saklar)
  const subBody = h('div', { class: 'ref-body' });
  let tableMounted = null;
  let guideMounted = null;
  let progressMounted = null;

  const SUBTABS = [
    { id: 'alfabe', label: '🔤 Alfabe Şekilleri' },
    { id: 'gunes', label: '☀️ Güneş & Yarımküre' },
    { id: 'eleme', label: '🔍 Plaka Eleme Masası' },
    { id: 'sozluk', label: '📘 Plaka Sözlüğü' },
    { id: 'ilerleme', label: '📊 İlerleme & Yedek' },
  ];

  function renderScriptGuide() {
    const groups = [
      { id: 'all', label: 'Tümü (12)' },
      { id: 'east-asia', label: 'Doğu Asya (Çin / JP / KR)' },
      { id: 'south-se-asia', label: 'Güney & G.Doğu Asya' },
      { id: 'europe', label: 'Avrupa & Kiril' },
    ];
    const list = scriptGroup === 'all'
      ? env.scriptGuide
      : env.scriptGuide.filter((s) => s.group === scriptGroup);

    return h('div', { class: 'ref-section' },
      h('div', { class: 'duo-banner duo-banner-sky' },
        h('div', null,
          h('span', { class: 'duo-banner-kicker' }, 'ŞEKİLSEL ALFABE REHBERİ'),
          h('h2', null, 'Okumadan, Sadece Harfin Şeklinden Ülkeyi Tanı'),
          h('p', null, 'Çince düz/köşeli, Japonca eğimli/kıvrımlı (の/あ), Korece yuvarlak halkalı (ㅇ), Hintçe üstten çamaşır ipi çizgili!'),
        ),
        h('div', { class: 'duo-banner-actions' },
          h('button', {
            type: 'button',
            class: 'duo-btn duo-btn-white',
            onClick: () => onStartDuoLesson('duo:alfabe-dogu'),
          }, 'Doğu Asya Dersi →'),
          h('button', {
            type: 'button',
            class: 'duo-btn duo-btn-white',
            onClick: () => onStartDuoLesson('duo:alfabe-guney'),
          }, 'Güney Asya Dersi →'),
        ),
      ),
      h('div', { class: 'region-pills' },
        groups.map((g) => h('button', {
          type: 'button',
          class: `filter-pill${scriptGroup === g.id ? ' active' : ''}`,
          onClick: () => { scriptGroup = g.id; renderBody(); },
        }, g.label)),
      ),
      h('div', { class: 'script-guide-grid' },
        list.map((sc) => h('article', { class: 'script-guide-card' },
          h('div', { class: 'script-guide-head' },
            h('strong', null, sc.name_tr),
            h('div', { class: 'script-cc-row' },
              sc.countries.map((cc) => h('button', {
                type: 'button',
                class: 'mini-cc-btn',
                title: `${env.nameOf(cc)} kartını aç`,
                onClick: () => onOpenCountry(cc),
              }, renderFlag(cc, 18), h('span', null, env.nameOf(cc)))),
            ),
          ),
          h('div', { class: 'script-svg-wrap' }, renderScriptCardSvg(sc)),
          h('p', { class: 'script-rule-main' }, h('strong', null, 'Şekil kuralı: '), sc.shape_rule_tr),
          h('p', { class: 'script-rule-trick' }, h('span', { class: 'trick-tag' }, '1 sn ipucu'), ' ', sc.trick_tr),
          h('p', { class: 'muted small' }, h('strong', null, 'Karıştırma: '), sc.contrast_tr),
        )),
      ),
    );
  }

  function renderSolarGuide() {
    const northList = env.core.filter((c) => env.latitudeOf(c).eq === 'north');
    const southList = env.core.filter((c) => env.latitudeOf(c).eq === 'south');
    const tropList = env.core.filter((c) => env.latitudeOf(c).eq === 'crosses');

    return h('div', { class: 'ref-section' },
      h('div', { class: 'duo-banner duo-banner-gold' },
        h('div', null,
          h('span', { class: 'duo-banner-kicker' }, 'İLK 2 SANİYE KURALI'),
          h('h2', null, 'Güneş & Yarımküre Pusulası'),
          h('p', null, 'Gökyüzüne veya dikey direk gölgesine bak: Güneş güneydeyse Kuzey Yarımküre, kuzeydeyse Güney Yarımküre!'),
        ),
        h('div', { class: 'duo-banner-actions' },
          h('button', {
            type: 'button',
            class: 'duo-btn duo-btn-white',
            onClick: () => onStartDuoLesson('duo:gunes'),
          }, 'Güneş Dersini Başlat →'),
        ),
      ),
      h('div', { class: 'solar-cards-grid' },
        h('article', { class: 'solar-info-card' },
          renderSolarCompassSvg('north'),
          h('h3', null, 'Kuzey Yarımküre (Güneş Güneyde)'),
          h('p', { class: 'muted small' }, 'Avrupa’nın tamamı, ABD, Kanada, Japonya, Güney Kore, Türkiye, Tayland, Hindistan.'),
          h('div', { class: 'flag-chip-row' },
            northList.slice(0, 14).map((cc) => h('button', {
              type: 'button',
              class: 'mini-cc-btn',
              onClick: () => onOpenCountry(cc),
            }, renderFlag(cc, 16), h('span', null, env.nameOf(cc)))),
          ),
        ),
        h('article', { class: 'solar-info-card' },
          renderSolarCompassSvg('south'),
          h('h3', null, 'Güney Yarımküre (Güneş Kuzeyde)'),
          h('p', { class: 'muted small' }, 'Avustralya, Yeni Zelanda, Güney Afrika, Arjantin, Şili, Uruguay, Peru, Bolivya.'),
          h('div', { class: 'flag-chip-row' },
            southList.map((cc) => h('button', {
              type: 'button',
              class: 'mini-cc-btn',
              onClick: () => onOpenCountry(cc),
            }, renderFlag(cc, 16), h('span', null, env.nameOf(cc)))),
          ),
        ),
        h('article', { class: 'solar-info-card' },
          renderSolarCompassSvg('crosses'),
          h('h3', null, 'Ekvator & Tropik Kuşak (Dikkat!)'),
          h('p', { class: 'muted small' }, 'Güneş mevsime göre kuzeyde, güneyde veya tam tepede olabilir; tek başına yarımküre karar vermez.'),
          h('div', { class: 'flag-chip-row' },
            tropList.map((cc) => h('button', {
              type: 'button',
              class: 'mini-cc-btn',
              onClick: () => onOpenCountry(cc),
            }, renderFlag(cc, 16), h('span', null, env.nameOf(cc)))),
          ),
        ),
      ),
      env.solarRules.length
        ? h('details', { class: 'fb-details solar-rules-details' },
          h('summary', null, `Doğrulanmış ${env.solarRules.length} güneş & gölge geometri kuralını göster`),
          h('div', { class: 'solar-rules-list' },
            env.solarRules.map((r) => h('div', { class: 'solar-rule-row' },
              h('strong', null, r.title_tr),
              h('p', { class: 'muted small' }, r.explanation_tr),
            )),
          ),
        )
        : null,
    );
  }

  function renderBody() {
    clear(subBody);
    if (subtab === 'alfabe') {
      subBody.append(renderScriptGuide());
    } else if (subtab === 'gunes') {
      subBody.append(renderSolarGuide());
    } else if (subtab === 'eleme') {
      if (!tableMounted) {
        const res = mountElimination(ctx);
        ctx._elimApi = res;
        tableMounted = h('div', { class: 'legacy-tool-wrap' }, res.el);
      }
      subBody.append(tableMounted);
    } else if (subtab === 'sozluk') {
      if (!guideMounted) {
        const res = mountGuide(ctx);
        ctx._guideApi = res;
        guideMounted = h('div', { class: 'legacy-tool-wrap' }, res.el);
      }
      subBody.append(guideMounted);
    } else if (subtab === 'ilerleme') {
      if (!progressMounted) {
        const res = mountProgress(ctx);
        ctx._progressApi = res;
        progressMounted = h('div', { class: 'legacy-tool-wrap' }, res.el);
      } else if (ctx._progressApi && ctx._progressApi.onShow) {
        ctx._progressApi.onShow();
      }
      subBody.append(progressMounted);
    }
  }

  function render() {
    clear(root);
    root.append(
      h('div', { class: 'ref-tabs', role: 'tablist', 'aria-label': 'Hızlı rehber araçları' },
        SUBTABS.map((t) => h('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': String(subtab === t.id),
          class: `ref-tab-btn${subtab === t.id ? ' active' : ''}`,
          onClick: () => { subtab = t.id; render(); },
        }, t.label)),
      ),
      subBody,
    );
    renderBody();
  }

  render();

  return {
    openSubtab(id) {
      subtab = id;
      render();
    },
    refresh() {
      if (subtab === 'ilerleme' && ctx._progressApi && ctx._progressApi.refresh) {
        ctx._progressApi.refresh();
      }
    },
  };
}
