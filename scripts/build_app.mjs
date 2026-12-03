// Tek dosyalık çevrimdışı HTML üretir: app/src (şablon + CSS + JS) + data/ -> app/dist/index.html
// Çalıştır: npm run build

import { build as esbuild } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ROOT, loadRaw } from './app_data.mjs';

export async function build({ out = join(ROOT, 'app/dist/index.html') } = {}) {
  const raw = loadRaw();
  const result = await esbuild({
    entryPoints: [join(ROOT, 'app/src/js/main.js')],
    bundle: true,
    format: 'iife',
    minify: true,
    target: ['es2019'],
    write: false,
    legalComments: 'none',
    charset: 'utf8',
    logLevel: 'silent',
  });
  // </script> ve <!-- dizileri gömülü betiği bozmasın.
  const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
  const css = readFileSync(join(ROOT, 'app/src/css/app.css'), 'utf8');
  const template = readFileSync(join(ROOT, 'app/src/index.html'), 'utf8');
  // JSON verisi <script type="application/json"> içinde durur; "<" kaçışlanır.
  const data = JSON.stringify(raw).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const html = template
    .replace('/*__CSS__*/', () => css)
    .replace('/*__DATA__*/', () => data)
    .replace('/*__JS__*/', () => js);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  return {
    out,
    bytes: Buffer.byteLength(html),
    counts: {
      profiles: Object.keys(raw.profiles.profiles).length,
      sources: raw.sources.sources.length,
      observations: raw.observations.length,
      lookalikes: raw.lookalikes.length,
      diagrams: Object.keys(raw.diagrams).length,
    },
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const info = await build();
  const mb = (info.bytes / 1048576).toFixed(2);
  console.log(`yazıldı: ${info.out} (${mb} MB)`);
  console.log(
    `profil ${info.counts.profiles} · kaynak ${info.counts.sources} · gözlem ${info.counts.observations} · çift ${info.counts.lookalikes} · şema ${info.counts.diagrams}`,
  );
}
