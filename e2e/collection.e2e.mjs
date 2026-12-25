// Verificação ponta a ponta da coleção no deck (3.1.0): "Você tem X de Y" só para quem tem
// binders, marcas no deck, enviar o que falta para uma wantlist (sem repetir), "Já tenho" da
// wantlist para o binder com desfazer; e a quantidade pelo teclado e pelo "−" da busca.
// Requer `bun run dev`. Uso: bun run e2e collection
import { readFileSync } from 'node:fs';
import {
  BASE,
  SHOTS,
  audit,
  closeDialog,
  collectErrors,
  createReport,
  editorAction,
  gridItem,
  importDeck,
  launchBrowser,
  noOverflow,
  openCard,
  phone,
  searchCard,
} from './lib.mjs';

const SILVIE = readFileSync(
  new URL('../packages/core/test/fixtures/omnidex/silvie-slime.standard.txt', import.meta.url),
  'utf8',
);

const report = createReport();
const { ok } = report;
const browser = await launchBrowser();

async function importSilvie(page) {
  await importDeck(page, SILVIE, 'Silvie');
  await page.locator('.deck-editor .deck-tile').first().waitFor({ state: 'attached' });
}

/** Guarda cópias num binder pelo detalhe da carta (edição padrão). */
async function addToBinder(page, name, quantity, binderName) {
  const dialog = await openCard(page, name);
  await dialog.locator('.binder-add-section > summary').click();
  const form = dialog.locator('form.binder-add');
  await form.waitFor();
  const newName = form.getByLabel('Nome do novo binder');
  if (await newName.count()) await newName.fill(binderName);
  await form.getByLabel('Quantidade').fill(String(quantity));
  await form.locator('button[type="submit"]').click();
  await form.getByText(`adicionada(s) a “${binderName}”`).waitFor();
  await closeDialog(page);
}

const tile = (page, zone, name) =>
  page
    .locator(`section[aria-labelledby="zone-${zone}"] .deck-tile`)
    .filter({ has: page.getByRole('img', { name, exact: true }) });
const tileQty = async (page, zone, name) => {
  const t = tile(page, zone, name);
  return (await t.count()) ? Number(await t.locator('.deck-entry__qty').textContent()) : 0;
};
const collectionItem = (page) => page.locator('.deck-summary__item--collection');

{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const page = await ctx.newPage();
  const errors = collectErrors(page, 'desktop');
  await importSilvie(page);

  // ---------- Quantidade pelo teclado ----------
  const slime = tile(page, 'main', 'Slime Eruption');
  await slime.scrollIntoViewIfNeeded();
  await slime.hover();
  await page.keyboard.press('2');
  ok(
    'teclado: 2 com o mouse na carta do deck',
    (await tileQty(page, 'main', 'Slime Eruption')) === 2,
  );
  await page.keyboard.press('+');
  ok('teclado: + soma uma', (await tileQty(page, 'main', 'Slime Eruption')) === 3);
  await page.keyboard.press('-');
  await page.keyboard.press('Control+-');
  ok('teclado: − tira uma; Ctrl+− não age', (await tileQty(page, 'main', 'Slime Eruption')) === 2);
  await page.keyboard.press('0');
  ok('teclado: 0 remove', (await tile(page, 'main', 'Slime Eruption').count()) === 0);
  await page.locator('.edit-toast__action').click();
  ok('desfazer no aviso devolve', (await tileQty(page, 'main', 'Slime Eruption')) === 2);

  const input = page.getByRole('searchbox', { name: 'Buscar cartas' });
  await searchCard(page, 'Slime Eruption');
  await gridItem(page, 'Slime Eruption').hover();
  await page.keyboard.press('4');
  ok(
    'digitando na busca, o número é do campo',
    (await input.inputValue()) === 'Slime Eruption4' &&
      (await tileQty(page, 'main', 'Slime Eruption')) === 2,
  );
  await searchCard(page, 'Slime Eruption');
  await input.blur();
  await gridItem(page, 'Slime Eruption').hover();
  await page.keyboard.press('4');
  ok('teclado: 4 na carta da busca', (await tileQty(page, 'main', 'Slime Eruption')) === 4);

  // ---------- "−" na busca ----------
  const minus = gridItem(page, 'Slime Eruption').locator('.card-tile__remove');
  await minus.click();
  ok('"−" da busca tira uma cópia', (await tileQty(page, 'main', 'Slime Eruption')) === 3);
  await page.keyboard.press('4');
  ok('de volta a 4', (await tileQty(page, 'main', 'Slime Eruption')) === 4);
  await searchCard(page, 'Abiding Figures');
  ok('"−" só em carta do deck', (await page.locator('.card-tile__remove').count()) === 0);

  // ---------- Coleção ----------
  ok('sem binder, nada de coleção', (await collectionItem(page).count()) === 0);
  await addToBinder(page, 'Slime Eruption', 3, 'Fichário');
  await collectionItem(page).waitFor();
  const summary = await collectionItem(page).textContent();
  ok('resumo da coleção', /Você tem 3 de \d+/.test(summary), summary);
  await collectionItem(page).click();
  const panel = page.locator('.deck-collection');
  ok(
    'painel lista a carta incompleta',
    (await panel.locator('li', { hasText: 'Slime Eruption' }).textContent()).includes('3 de 4'),
  );
  ok(
    'o deck marca o que falta',
    (await tile(page, 'main', 'Slime Eruption').locator('.badge--missing').textContent()) ===
      'tem 3 de 4',
  );
  ok('lista grande começa fechada', !(await panel.locator('details').evaluate((d) => d.open)));
  await tile(page, 'material', 'Spirit of Fire').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}collection-desktop.png` });
  await panel.locator('summary').click();
  let axe = await audit(page, 'body');
  ok('axe: painel da coleção', axe.length === 0, axe.join(' || '));

  // ---------- Enviar o que falta ----------
  await panel.getByRole('button', { name: 'Enviar as que faltam' }).click();
  const send = page.locator('dialog.modal[open]');
  ok(
    'textos do diálogo cabem nele',
    await send.evaluate(
      (d) =>
        [...d.querySelectorAll('*')].every(
          (x) => x.getBoundingClientRect().right <= d.getBoundingClientRect().right,
        ) && d.scrollWidth <= d.clientWidth,
    ),
  );
  ok('abre com "só as que faltam"', await send.getByLabel('Só as cópias que faltam').isChecked());
  const total = Number(/de (\d+)/.exec(summary)[1]);
  ok(
    'conta só o que falta',
    (await send.locator('button[type="submit"]').textContent()).includes(` ${total - 3} `),
    await send.locator('button[type="submit"]').textContent(),
  );
  await page.screenshot({ path: `${SHOTS}collection-send.png` });
  await send.locator('button[type="submit"]').click();
  await send.getByText(`${total - 3} cópias adicionadas`).waitFor();
  await send.locator('button[type="submit"]').click();
  await send.getByText('já pedia tudo o que falta').waitFor();
  ok('enviar de novo não repete', true);
  await send.getByRole('link', { name: 'Abrir wantlist' }).click();
  const row = page.locator('.want-entry').filter({ hasText: 'Slime Eruption' });
  await row.waitFor();
  ok('a wantlist pede 1', (await row.locator('.deck-entry__qty').textContent()) === '1');

  // ---------- "Já tenho" ----------
  await row.getByRole('button', { name: /^Já tenho/ }).click();
  const receive = page.locator('dialog.modal[open]');
  await receive.locator('form.binder-add button[type="submit"]').waitFor();
  await page.screenshot({ path: `${SHOTS}collection-receive.png` });
  axe = await audit(page, 'body');
  ok('axe: "Já tenho"', axe.length === 0, axe.join(' || '));
  await receive.locator('form.binder-add button[type="submit"]').click();
  await page.locator('.edit-toast__text').waitFor();
  ok('sai da wantlist', (await row.count()) === 0);
  await page.locator('.edit-toast__action').click();
  await row.waitFor();
  ok('desfazer devolve o pedido', (await row.locator('.deck-entry__qty').textContent()) === '1');
  await page.goto(`${BASE}#/binders`);
  await page.locator('.deck-card__name', { hasText: 'Fichário' }).click();
  const owned = page.locator('.binder-entry').filter({ hasText: 'Slime Eruption' });
  await owned.waitFor();
  ok(
    'desfazer também tira do binder',
    (await owned.locator('.deck-entry__qty').textContent()).trim() === '3',
  );
  await page.goto(`${BASE}#/wants`);
  await page.locator('.deck-card__name', { hasText: 'Wants: Silvie' }).click();
  await row.getByRole('button', { name: /^Já tenho/ }).click();
  await receive.locator('form.binder-add button[type="submit"]').click();
  await page.locator('.edit-toast__text').waitFor();
  await page.goto(`${BASE}#/decks`);
  await page.locator('.deck-card__name', { hasText: 'Silvie' }).click();
  await collectionItem(page).waitFor();
  ok(
    'o deck conta a cópia recebida',
    (await collectionItem(page).textContent()).includes(`Você tem 4 de ${total}`),
  );

  // ---------- Menu "Para a wantlist" continua levando o deck inteiro ----------
  await editorAction(page, 'Para a wantlist');
  ok(
    'pelo menu, "só as que faltam" começa desmarcado',
    !(await page.locator('dialog.modal[open]').getByLabel('Só as cópias que faltam').isChecked()),
  );
  await page.keyboard.press('Escape');

  for (const width of [960, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForTimeout(200);
    await noOverflow(ok, page, `${width} px sem rolagem horizontal`);
    const squeezed = await page
      .locator('.deck-summary__item')
      .evaluateAll((items) =>
        items.filter((i) => i.scrollWidth > i.clientWidth + 1).map((i) => i.textContent),
      );
    ok(`${width} px: textos da faixa cabem`, squeezed.length === 0, squeezed.join(' | '));
    await page.screenshot({ path: `${SHOTS}collection-${width}.png` });
  }
  ok('desktop: sem erros de console', errors.length === 0, errors.slice(0, 3).join(' || '));
  await ctx.close();
}

{
  const ctx = await browser.newContext(phone(360, 740));
  const page = await ctx.newPage();
  const errors = collectErrors(page, 'celular');
  await importSilvie(page);
  await searchCard(page, 'Slime Eruption');
  const minus = gridItem(page, 'Slime Eruption').locator('.card-tile__remove');
  ok('celular: "−" à vista na carta do deck', await minus.isVisible());
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}collection-phone-search.png` });
  // O estado passa por "Salvando…" e volta a "Salvo": o cabeçalho não pode mudar de altura.
  await page.evaluate(() => {
    const header = document.querySelector('.editor-header');
    window.headerHeights = new Set([header.offsetHeight]);
    new ResizeObserver(() => window.headerHeights.add(header.offsetHeight)).observe(header);
  });
  await minus.tap();
  ok(
    'celular: "−" tira uma cópia',
    (await gridItem(page, 'Slime Eruption').locator('.card-tile__count').textContent()) === '3',
  );
  await page.waitForTimeout(1500);
  const heights = await page.evaluate(() => [...window.headerHeights]);
  ok('celular: salvar não mexe no cabeçalho', heights.length === 1, heights.join(' → '));
  await addToBinder(page, 'Slime Eruption', 1, 'Fichário');
  await page.getByRole('tab').nth(1).click();
  await collectionItem(page).click();
  await page.locator('.deck-collection').waitFor();
  await page.screenshot({ path: `${SHOTS}collection-phone.png` });
  await noOverflow(ok, page, '360 px sem rolagem horizontal');
  const axe = await audit(page, 'body');
  ok('axe: celular', axe.length === 0, axe.join(' || '));
  ok('celular: sem erros de console', errors.length === 0, errors.slice(0, 3).join(' || '));
  await ctx.close();
}

await browser.close();
process.exit(report.finish());
