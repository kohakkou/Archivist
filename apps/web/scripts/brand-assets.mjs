// Gera as imagens da marca em `apps/web/public/` a partir de `brand-assets.html`, com o
// desenho do emblema de `src/ui/brand-mark-path.ts`:
//   favicon.svg                      ícone da aba
//   og.png               (1200×630) prévia do link em redes sociais e mensageiros
//   apple-touch-icon.png (180×180)  ícone ao salvar o site na tela inicial
//   icon-192.png, icon-512.png       ícones do app instalável (manifest.webmanifest)
//   icon-maskable-512.png            ícone recortável (Android), desenho na zona segura
// Uso (na raiz do repositório): bun run brand:assets
// Usa o mesmo Edge/Chrome dos testes ponta a ponta (`E2E_BROWSER_PATH` para outro).
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { launchBrowser } from '../../../e2e/lib.mjs';
import { BRAND_MARK_PATH } from '../src/ui/brand-mark-path.ts';
import { Orrery } from '../src/ui/Ornaments.tsx';

const here = dirname(fileURLToPath(import.meta.url));
const publicDir = join(here, '..', 'public');
const require = createRequire(join(here, '..', 'package.json'));
const cinzel = require.resolve('@fontsource-variable/cinzel/files/cinzel-latin-wght-normal.woff2');

const alice = require.resolve('@fontsource/alice/files/alice-latin-400-normal.woff2');

const favicon =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs>' +
  '<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#232a3c"/><stop offset="1" stop-color="#0e1118"/></linearGradient>' +
  '<linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0d488"/><stop offset="1" stop-color="#c9a24c"/></linearGradient>' +
  '</defs><rect width="32" height="32" rx="8" fill="url(#bg)"/>' +
  `<path transform="translate(2.4 2.2) scale(.85)" d="${BRAND_MARK_PATH}" fill="url(#gold)"/></svg>\n`;
writeFileSync(join(publicDir, 'favicon.svg'), favicon);

const html = readFileSync(join(here, 'brand-assets.html'), 'utf8')
  .replace('CINZEL_URL', pathToFileURL(cinzel).href)
  .replace('ALICE_URL', pathToFileURL(alice).href)
  .replace('ORRERY_SVG', renderToStaticMarkup(createElement(Orrery)))
  .replaceAll('MARK_PATH', BRAND_MARK_PATH)
  .replaceAll('FAVICON_URL', pathToFileURL(join(publicDir, 'favicon.svg')).href);
const tmp = join(here, '.brand-assets.tmp.html');
writeFileSync(tmp, html);

const browser = await launchBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1300, height: 2200 } });
  await page.goto(pathToFileURL(tmp).href);
  await page.evaluate(() => document.fonts.ready);
  await page.locator('#og').screenshot({ path: join(publicDir, 'og.png') });
  await page.locator('#icon').screenshot({ path: join(publicDir, 'apple-touch-icon.png') });
  await page.locator('#icon192').screenshot({ path: join(publicDir, 'icon-192.png') });
  await page.locator('#icon512').screenshot({ path: join(publicDir, 'icon-512.png') });
  await page.locator('#maskable').screenshot({ path: join(publicDir, 'icon-maskable-512.png') });
} finally {
  await browser.close();
  rmSync(tmp, { force: true });
}
console.log('og.png e ícones gerados em', publicDir);
