// Verificação ponta a ponta das estatísticas no editor (Fase 6).
// Requer `bun run dev` em execução. Uso: bun run e2e stats
import {
  SHOTS,
  SILVIE,
  collectErrors,
  createReport,
  importDeck,
  launchBrowser,
  noOverflow,
  phone,
} from './lib.mjs';

const report = createReport();
const { ok } = report;
const browser = await launchBrowser();

/** Soma das contagens (2ª coluna numérica) de um bloco de barras. */
const blockSum = (panel, title) =>
  panel
    .locator('.stats-block', { has: panel.page().getByRole('heading', { name: title }) })
    .locator('.stats-bars__value')
    .allTextContents()
    .then((values) => values.reduce((s, v) => s + Number(v), 0));

const curveSum = (panel) =>
  panel
    .locator('.stats-curve__value')
    .allTextContents()
    .then((values) => values.reduce((s, v) => s + Number(v || 0), 0));

{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const page = await ctx.newPage();
  const errors = collectErrors(page, 'desktop');
  await importDeck(page, SILVIE, 'Silvie stats');

  const item = page.locator('.deck-summary__item--stats');
  const panel = page.locator('.deck-summary__panel--stats');
  const summary = await item.textContent();
  ok(
    'resumo fechado mostra o Main Deck',
    summary.includes('Main Deck: 60 cartas') && summary.includes('custo médio'),
    summary,
  );
  await item.click();
  ok(
    'cartas por zona',
    (await panel.locator('.deck-stats__zones').textContent()).includes('Main Deck 60'),
    await panel.locator('.deck-stats__zones').textContent(),
  );
  ok(
    'zona analisada padrão: Main Deck',
    (await panel.getByRole('radio', { name: 'Main Deck' }).getAttribute('aria-checked')) ===
      'true' && (await panel.locator('.deck-stats__scope').textContent()).includes('Main Deck'),
  );
  ok('curva do Main soma 60 cópias', (await curveSum(panel)) === 60, String(await curveSum(panel)));
  ok(
    'curva do Main é de reserva',
    await panel.getByRole('heading', { name: 'Curva de custo (reserva)' }).isVisible(),
  );
  ok('raridade soma 60', (await blockSum(panel, 'Raridade')) === 60);
  const copies = await panel
    .locator('.stats-block', { has: page.getByRole('heading', { name: 'Cópias por carta' }) })
    .locator('tr')
    .allTextContents();
  ok('cópias por carta listadas', copies.length > 0 && copies[0].startsWith('4 cópias'), copies[0]);
  ok(
    'Floating Memory: 8, com condição',
    (await panel.locator('.stats-hero strong').textContent()) === '8' &&
      (await panel.getByText(/8 dependem de condição/).isVisible()),
  );

  // Atualiza ao editar: remove uma cópia de Slime Eruption do Main.
  await page.getByRole('radio', { name: 'Lista' }).click();
  const before = await curveSum(panel);
  const row = page.getByRole('button', {
    name: 'Remover uma cópia de Slime Eruption de Main Deck',
  });
  await row.first().click();
  await page.waitForTimeout(300);
  ok('estatísticas atualizam após alteração', (await curveSum(panel)) === before - 1);

  await panel.getByRole('radio', { name: 'Material Deck' }).click();
  ok(
    'Material Deck: escopo e curva de memória',
    (await panel.locator('.deck-stats__scope').textContent()).includes('Material Deck') &&
      (await panel.getByRole('heading', { name: 'Curva de custo (memória)' }).isVisible()),
  );
  await page.screenshot({ path: `${SHOTS}desktop-stats.png`, fullPage: true });
  ok('sem erros de console', errors.length === 0, errors.slice(0, 3).join(' || '));
  await ctx.close();
}

{
  const ctx = await browser.newContext(phone(360, 740));
  const page = await ctx.newPage();
  const errors = collectErrors(page, 'mobile');
  await importDeck(page, SILVIE, 'Silvie stats mobile');
  await page.getByRole('tab', { name: /^Deck/ }).click();
  await page.locator('.deck-summary__item--stats').click();
  await noOverflow(ok, page, 'mobile-360: estatísticas sem rolagem horizontal');
  await page.screenshot({ path: `${SHOTS}mobile-360-stats.png`, fullPage: true });
  ok('mobile-360: sem erros de console', errors.length === 0, errors.slice(0, 3).join(' || '));
  await ctx.close();
}

await browser.close();
process.exit(report.finish());
