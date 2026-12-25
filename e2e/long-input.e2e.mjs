// Texto gigante nas caixas de busca não pode alargar a página (rolagem horizontal).
// Um amigo colou milhares de caracteres sem espaço e a página passou a rolar para o lado.
// Requer o app em execução. Uso: bun run e2e long-input
import { BASE, createReport, launchBrowser, noOverflow } from './lib.mjs';

const HUGE = 'a'.repeat(5000);
const VIEWPORTS = [
  { name: 'celular 360', width: 360, height: 740, mobile: true },
  { name: 'desktop 1366', width: 1366, height: 900, mobile: false },
];

const report = createReport();
const { ok } = report;
const browser = await launchBrowser();

for (const vp of VIEWPORTS) {
  const ctx = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    isMobile: vp.mobile,
    hasTouch: vp.mobile,
  });
  const page = await ctx.newPage();
  const fits = async (screen) => {
    await noOverflow(ok, page, `${vp.name}: ${screen} sem rolagem horizontal`);
  };

  // Catálogo: sem resultados (a mensagem repete o texto buscado).
  await page.goto(`${BASE}#/catalog`);
  const search = page.locator('.catalog-toolbar input[type="search"]');
  await search.waitFor({ timeout: 30000 });
  await search.fill(HUGE);
  await page.locator('.empty-state').waitFor();
  await fits('catálogo com busca gigante');
  const length = await search.evaluate((input) => input.value.length);
  ok(`${vp.name}: busca limitada a 200 caracteres`, length === 200, `${length}`);

  await ctx.close();
}

await browser.close();
process.exit(report.finish());
