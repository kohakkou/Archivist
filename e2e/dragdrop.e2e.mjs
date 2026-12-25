// Verificação ponta a ponta do arrastar e soltar no editor de deck.
// Requer `bun run dev` em execução. Uso: bun run e2e dragdrop
import {
  collectErrors,
  createReport,
  dragTo,
  importDeck,
  launchBrowser,
  zoneCount,
} from './lib.mjs';

const report = createReport();
const { ok } = report;
const browser = await launchBrowser();

const DECK =
  '# Material Deck\n1 Spirit of Fire\n\n# Main Deck\n4 Slime Eruption\n3 Baby Gray Slime\n';

const zone = (page, id) => page.locator(`section.deck-zone[aria-labelledby="zone-${id}"]`);
const tile = (page, id, name) => zone(page, id).locator(`.deck-tile:has(img[alt="${name}"])`);

const ctx = await browser.newContext({ viewport: { width: 1366, height: 2000 } });
const page = await ctx.newPage();
const errors = collectErrors(page, 'desktop');

await importDeck(page, DECK, 'Arrastar');
await zone(page, 'main').locator('.deck-tile').first().waitFor();

// As imagens carregando mudam o layout: espera estabilizar antes de medir posições.
await page.waitForLoadState('networkidle');
ok(
  'dica de arrastar no balão de ajuda (com mouse)',
  (await page.locator('.deck-toolbar__help-drag').count()) === 1,
);

// ---------- Main → Material: bloqueado ----------
{
  const seen = await dragTo(page, tile(page, 'main', 'Slime Eruption'), zone(page, 'material'), {
    beforeDrop: async () => ({
      drop: await zone(page, 'material').getAttribute('data-drop'),
      note: await zone(page, 'material')
        .locator('.deck-zone__drop-note')
        .textContent({ timeout: 2000 })
        .catch(() => null),
      sideboard: await zone(page, 'sideboard').getAttribute('data-drop'),
    }),
  });
  ok('Main → Material marcado como bloqueado', seen.drop === 'blocked', JSON.stringify(seen));
  ok('motivo do bloqueio exibido', /Main Deck e Material Deck/.test(seen.note ?? ''), seen.note);
  ok('Sideboard marcado como permitido durante o arraste', seen.sideboard === 'allowed');
  ok(
    'soltar no Material não move',
    (await zoneCount(page, 'main')) === 7 && (await zoneCount(page, 'material')) === 1,
  );
  ok(
    'estado de arraste limpo após soltar',
    (await page.locator('section.deck-zone[data-drop]').count()) === 0,
  );
}

// ---------- Material → Main: bloqueado ----------
await dragTo(page, tile(page, 'material', 'Spirit of Fire'), zone(page, 'main'));
ok(
  'soltar Champion no Main não move',
  (await zoneCount(page, 'main')) === 7 && (await zoneCount(page, 'material')) === 1,
);

// ---------- Main → Sideboard (Shift: uma cópia) ----------
await dragTo(page, tile(page, 'main', 'Slime Eruption'), zone(page, 'sideboard'), {
  shift: true,
});
ok(
  'Shift move uma cópia para o Sideboard',
  (await zoneCount(page, 'main')) === 6 && (await zoneCount(page, 'sideboard')) === 1,
  `${await zoneCount(page, 'main')} / ${await zoneCount(page, 'sideboard')}`,
);
await dragTo(page, tile(page, 'main', 'Slime Eruption'), zone(page, 'sideboard'));
ok(
  'sem Shift move todas as cópias',
  (await zoneCount(page, 'main')) === 3 && (await zoneCount(page, 'sideboard')) === 4,
  `${await zoneCount(page, 'main')} / ${await zoneCount(page, 'sideboard')}`,
);
ok(
  'aviso de movimentação com desfazer',
  (await page.getByText('3× Slime Eruption movida(s) para Sideboard').count()) > 0,
);

// ---------- Sideboard → Material: bloqueado pelo ruleset ----------
await dragTo(page, tile(page, 'sideboard', 'Slime Eruption'), zone(page, 'material'));
ok(
  'Sideboard → Material respeita o ruleset',
  (await zoneCount(page, 'sideboard')) === 4 && (await zoneCount(page, 'material')) === 1,
);

// ---------- Material → Sideboard → Material ----------
await dragTo(page, tile(page, 'material', 'Spirit of Fire'), zone(page, 'sideboard'));
ok('Champion vai ao Sideboard', (await zoneCount(page, 'material')) === 0);
await dragTo(page, tile(page, 'sideboard', 'Spirit of Fire'), zone(page, 'material'));
ok('Champion volta ao Material', (await zoneCount(page, 'material')) === 1);

// ---------- Desfazer ----------
await page.keyboard.press('Control+z');
ok('Ctrl+Z desfaz o arraste', (await zoneCount(page, 'material')) === 0);
await page.keyboard.press('Control+y');
ok('Ctrl+Y refaz o arraste', (await zoneCount(page, 'material')) === 1);

// ---------- Catálogo → zonas ----------
const search = page.getByRole('searchbox', { name: 'Buscar cartas' });
await search.fill('Baby Gray Slime');
const catalogCard = (name) =>
  page.locator('.card-grid__item', { has: page.locator(`img[alt="${name}"]`) }).first();
await catalogCard('Baby Gray Slime').waitFor();
await dragTo(page, catalogCard('Baby Gray Slime'), zone(page, 'maybeboard'));
ok('catálogo → Maybeboard adiciona uma cópia', (await zoneCount(page, 'maybeboard')) === 1);
await dragTo(page, catalogCard('Baby Gray Slime'), zone(page, 'main'));
ok('catálogo → Main adiciona uma cópia', (await zoneCount(page, 'main')) === 4);

await search.fill('Spirit of Fire');
await catalogCard('Spirit of Fire').waitFor();
const seen = await dragTo(page, catalogCard('Spirit of Fire'), zone(page, 'main'), {
  beforeDrop: () => zone(page, 'main').getAttribute('data-drop'),
});
ok(
  'catálogo → Main bloqueado para Champion',
  seen === 'blocked' && (await zoneCount(page, 'main')) === 4,
);

// ---------- Maybeboard → Material: bloqueado; Maybeboard → Main: ok ----------
const maybeBefore = await zoneCount(page, 'maybeboard');
await dragTo(page, tile(page, 'maybeboard', 'Baby Gray Slime'), zone(page, 'material'));
ok(
  'Maybeboard → Material não move',
  maybeBefore > 0 &&
    (await zoneCount(page, 'maybeboard')) === maybeBefore &&
    (await zoneCount(page, 'material')) === 1,
);
await dragTo(page, tile(page, 'maybeboard', 'Baby Gray Slime'), zone(page, 'main'));
ok(
  'Maybeboard → Main move',
  (await zoneCount(page, 'maybeboard')) === 0 && (await zoneCount(page, 'main')) === 5,
);

// ---------- Visualização em lista ----------
await page.getByRole('radio', { name: 'Lista' }).click();
const row = zone(page, 'main').locator('.deck-entry', { hasText: 'Baby Gray Slime' });
await dragTo(page, row, zone(page, 'material'));
ok('lista: Main → Material bloqueado', (await zoneCount(page, 'main')) === 5);
await dragTo(page, row, zone(page, 'sideboard'), { shift: true });
ok('lista: Main → Sideboard move', (await zoneCount(page, 'main')) === 4);
await page.getByRole('radio', { name: 'Imagens' }).click();

ok('sem erros no console', errors.length === 0, errors.join(' | '));

await browser.close();
process.exit(report.finish());
