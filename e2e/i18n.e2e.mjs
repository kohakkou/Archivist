// Idioma da interface: o do navegador (inglês fora português e japonês), seletor no cabeçalho, escolha mantida
// e nenhum texto em português ou, em japonês, em inglês sobrando nas telas e diálogos principais (texto
// visível, rótulos acessíveis, títulos e placeholders). Também roda o axe em inglês e japonês.
// Requer o app em execução. Uso: bun run e2e i18n
import {
  BASE,
  SHOTS,
  SILVIE,
  audit,
  collectErrors,
  createReport,
  editorAction,
  launchBrowser,
  waitFor,
} from './lib.mjs';

/**
 * Marcas de português: letras acentuadas típicas e palavras comuns da interface
 * antiga. Nomes e textos de cartas vêm da API em inglês; os nomes de deck do
 * teste não têm acento.
 */
const PORTUGUESE =
  /[ãõçáéíóúâêôà]|\b(carta|cartas|salvar|excluir|importar|buscar|novo|fechar|exportar|formato|zona|zonas|mostrar|limpar|nenhum|nenhuma|tentar|pasta|raridade|custo|vida|poder|meus|adicionar|remover|mover|substituir|criar|voltar|escolha|linha|para)\b/i;

/** Palavras da interface em inglês; termos do jogo e nomes de coleções, que não se traduzem, saem antes da busca. */
const ENGLISH =
  /\b(cards?|decks?|save|close|export|import|search|remove|add|create|cancel|delete|your|this|select|choose|show|hide|sort|copy|name|edit)\b/i;
const GAME_TERMS = /\b(Main|Material|Song|Starter|Pantheon) Decks?\b/g;

const report = createReport();
const { ok } = report;
const browser = await launchBrowser({ uiLocale: null });
const ctx = await browser.newContext({
  viewport: { width: 1366, height: 900 },
  colorScheme: 'dark',
});
const page = await ctx.newPage();
const errors = collectErrors(page, 'i18n');

/** Texto visível + aria-label, title, placeholder e alt, sem o seletor de idioma. */
const pageText = (selector = 'body') =>
  page.evaluate((sel) => {
    const root = document.querySelector(sel);
    if (!root) return '';
    const parts = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let node = walker.currentNode; node; node = walker.nextNode()) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        if (
          node.closest(
            'noscript, .language-select, .currency-select, textarea, .card-text, .card-flavor, .ruling-list',
          )
        ) {
          continue;
        }
        for (const attr of ['aria-label', 'title', 'placeholder', 'alt']) {
          const value = node.getAttribute(attr);
          if (value) parts.push(value);
        }
      } else if (
        !node.parentElement?.closest(
          'noscript, .language-select, .currency-select, textarea, .card-text, .card-flavor, .ruling-list',
        )
      ) {
        parts.push(node.textContent ?? '');
      }
    }
    return parts.join(' \n ');
  }, selector);

/** Falha mostrando o trecho com português, se houver. */
async function noPortuguese(name, selector) {
  const text = await pageText(selector);
  const lines = text.split('\n').filter((line) => PORTUGUESE.test(line));
  ok(`${name}: sem textos em português`, lines.length === 0, lines.slice(0, 5).join(' | '));
}

/** Trechos sem nenhum caractere japonês e com palavras da interface em inglês ou português. */
async function untranslated(selector) {
  const cards = new Set(['Silvie English', 'Empty English']);
  return (await pageText(selector))
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => !/[\u3040-\u30ff\u4e00-\u9fff]/.test(line) && !cards.has(line))
    .filter((line) => ENGLISH.test(line.replace(GAME_TERMS, '')) || PORTUGUESE.test(line));
}

async function onlyJapanese(name, selector) {
  const lines = await untranslated(selector);
  ok(`${name}: sem textos fora do japonês`, lines.length === 0, lines.slice(0, 8).join(' | '));
}

// ---------- Primeiro acesso: inglês ----------
await page.goto(`${BASE}#/decks`);
await page.locator('.deck-list').waitFor({ timeout: 30000 });
ok(
  'primeiro acesso: <html lang="en">',
  (await page.evaluate(() => document.documentElement.lang)) === 'en',
);
ok(
  'primeiro acesso: lista em inglês',
  (await page.getByRole('heading', { name: 'My decks' }).count()) === 1 &&
    (await page.getByRole('button', { name: 'New deck' }).count()) === 1,
);
ok(
  'seletor de idioma no cabeçalho, com English escolhido',
  (await page.locator('.app-header .language-select select').inputValue()) === 'en' &&
    (await page.getByRole('combobox', { name: 'Language' }).count()) === 1,
);
await noPortuguese('lista de decks vazia');

// Importação com uma linha inválida (mensagem do core em inglês).
await page.goto(`${BASE}#/import`);
await page.locator('.import-textarea').waitFor({ timeout: 30000 });
await page
  .locator('.import-textarea')
  .fill(`${SILVIE}\n4x Slime Eruption\n1 Card That Does Not Exist`);
await page.locator('.import-summary').waitFor();
ok(
  'importação: mensagem de linha inválida do core em inglês',
  (await page.locator('.import-issues').textContent()).includes('Invalid line'),
);
await page.locator('.import-page details summary').click();
await noPortuguese('importação com prévia');
check('importação com prévia', await audit(page));
await page.getByLabel('Deck name').fill('Silvie English');
await page.getByRole('button', { name: 'Create deck' }).click();
await page.locator('.deck-editor').waitFor();

// Editor: validação, estatísticas, lista.
await page.locator('.deck-summary__item--stats').click();
await page.waitForTimeout(500);
ok(
  'editor: validação em inglês',
  /Valid deck for|Invalid deck for|Validation incomplete for/.test(
    await page.locator('.validation__status').textContent(),
  ),
);
await noPortuguese('editor (imagens, estatísticas)');
check('editor (imagens, estatísticas)', await audit(page));
await page.getByRole('radio', { name: 'List' }).click();
await noPortuguese('editor (lista)');

// Versões com comparação.
await editorAction(page, /^Versions/);
await page
  .locator('dialog.modal[open]')
  .getByRole('button', { name: 'Save current version' })
  .click();
await page.locator('dialog.modal[open]').getByRole('button', { name: 'Compare' }).click();
await noPortuguese('diálogo de versões', 'dialog[open]');
await page.locator('dialog.modal[open]').getByRole('button', { name: 'Close' }).click();

// Exportar: as três abas.
await page.getByRole('button', { name: 'Export' }).click();
await page.locator('dialog.modal[open] .export-image__options').waitFor();
await page.waitForTimeout(1200);
await noPortuguese('exportar (imagem)', 'dialog[open]');
await page.screenshot({ path: `${SHOTS}i18n-export-en.png` });
for (const tab of ['Omnidex', 'Link & code']) {
  await page.locator('dialog.modal[open]').getByRole('tab', { name: tab }).click();
  await noPortuguese(`exportar (${tab})`, 'dialog[open]');
}
await page.locator('dialog.modal[open]').getByRole('button', { name: 'Close' }).click();

// Detalhes da carta.
await page.getByRole('radio', { name: 'Images' }).click();
await page
  .getByRole('button', { name: /^View details of / })
  .first()
  .click();
await page.locator('dialog.card-dialog[open]').waitFor();
await noPortuguese('detalhes da carta', 'dialog[open]');
await page.keyboard.press('Escape');

// Deck vazio: mensagem de validação do core em inglês.
await page.goto(`${BASE}#/decks`);
await page.getByRole('button', { name: 'New deck' }).click();
await page.locator('dialog.modal[open]').getByLabel('Name').fill('Empty English');
await page.locator('dialog.modal[open]').getByRole('button', { name: 'Create deck' }).click();
await page.locator('.deck-editor').waitFor();
// Deck vazio: a validação não abre sozinha (o convite "deck vazio" orienta); abre na faixa.
await page.locator('.deck-summary__item--validation').click();
await waitFor(page, () => document.querySelector('.validation__issues') !== null);
ok(
  'deck vazio: regra do ruleset explicada em inglês',
  /Main Deck has 0 cards; it must have at least/.test(
    await page.locator('.validation__issues').textContent(),
  ),
);

// Lista com decks e diálogo Organizar.
await page.goto(`${BASE}#/decks`);
await page.locator('.deck-card').first().waitFor();
await page.getByRole('button', { name: 'Folder & tags' }).first().click();
await noPortuguese('diálogo Organizar', 'dialog[open]');
await page.locator('dialog.modal[open]').getByRole('button', { name: 'Cancel' }).click();
await noPortuguese('lista de decks');
check('lista de decks', await audit(page));
await page.screenshot({ path: `${SHOTS}i18n-decks-en.png` });

// Catálogo com filtros.
await page.goto(`${BASE}#/catalog`);
await page.locator('.card-grid > li').first().waitFor({ timeout: 30000 });
ok(
  'catálogo: contagem em inglês',
  /cards?$/.test((await page.locator('#results-title').textContent()).trim()),
);
await noPortuguese('catálogo com filtros');

// ---------- Trocar para português ----------
await page.goto(`${BASE}#/decks`);
await page.locator('.deck-card').first().waitFor();
await page.getByRole('combobox', { name: 'Language' }).selectOption('pt-BR');
await page.getByRole('heading', { name: 'Meus decks' }).waitFor();
ok(
  'seletor: troca para português sem recarregar',
  (await page.evaluate(() => document.documentElement.lang)) === 'pt-BR' &&
    (await page.getByRole('button', { name: 'Novo deck' }).count()) === 1 &&
    (await page.locator('.deck-status').first().textContent()).match(
      /válido|inválido|incompleta/,
    ) !== null,
);
{
  // Controle: o detector usado acima encontra português quando ele existe.
  const lines = (await pageText()).split('\n').filter((line) => PORTUGUESE.test(line));
  ok('controle: o detector acha português na tela em português', lines.length >= 5, lines.length);
}
await page.reload();
await page.getByRole('heading', { name: 'Meus decks' }).waitFor({ timeout: 30000 });
ok(
  'seletor: escolha mantida ao recarregar (lang aplicado antes do app)',
  (await page.evaluate(() => document.documentElement.lang)) === 'pt-BR' &&
    (await page.getByRole('combobox', { name: 'Idioma' }).inputValue()) === 'pt-BR',
);
await page.getByRole('combobox', { name: 'Idioma' }).selectOption('en');
await page.getByRole('heading', { name: 'My decks' }).waitFor();
ok(
  'seletor: volta para o inglês',
  (await page.evaluate(() => document.documentElement.lang)) === 'en',
);

// ---------- Primeiro acesso segue o idioma do navegador ----------
for (const [language, expected] of [
  ['pt-PT', 'pt-BR'],
  ['ja', 'ja'],
  ['fr-FR', 'en'],
]) {
  const visitor = await browser.newContext({ locale: language });
  const first = await visitor.newPage();
  await first.goto(`${BASE}#/decks`);
  await first.locator('.deck-list').waitFor({ timeout: 30000 });
  const seen = async () => [
    await first.evaluate(() => document.documentElement.lang),
    await first.locator('.language-select select').inputValue(),
  ];
  const opened = await seen();
  ok(
    `navegador em ${language}: abre em ${expected}`,
    opened.every((l) => l === expected),
    opened,
  );
  if (expected === 'ja') {
    await first.locator('.language-select select').selectOption('en');
    await first.reload();
    await first.locator('.deck-list').waitFor({ timeout: 30000 });
    const kept = await seen();
    ok(
      'a escolha vale mais que o navegador',
      kept.every((l) => l === 'en'),
      kept,
    );
  }
  await visitor.close();
}

// ---------- Trocar para japonês ----------
{
  // Controle: o detector acha inglês na tela em inglês.
  const lines = await untranslated();
  ok('controle: o detector acha inglês na tela em inglês', lines.length >= 5, lines.length);
}
await page.getByRole('combobox', { name: 'Language' }).selectOption('ja');
await page.getByRole('heading', { name: 'マイデッキ' }).waitFor();
await page.reload();
await page.getByRole('heading', { name: 'マイデッキ' }).waitFor({ timeout: 30000 });
ok(
  'japonês: escolha mantida ao recarregar',
  (await page.evaluate(() => document.documentElement.lang)) === 'ja',
);
await page.locator('.deck-card').first().waitFor();
await onlyJapanese('japonês, lista de decks');
check('lista de decks', await audit(page), 'japonês');
await page.screenshot({ path: `${SHOTS}i18n-decks-ja.png` });

await page.locator('.deck-card', { hasText: 'Empty English' }).locator('a').first().click();
await page.locator('.deck-editor').waitFor();
await page.locator('.deck-summary__item--validation').click();
await waitFor(page, () => document.querySelector('.validation__issues') !== null);
ok(
  'japonês: regra do ruleset explicada em japonês',
  /Main Deckは0枚です。60枚以上/.test(await page.locator('.validation__issues').textContent()),
);

await page.goto(`${BASE}#/decks`);
await page.locator('.deck-card', { hasText: 'Silvie English' }).locator('a').first().click();
await page.locator('.deck-editor').waitFor();
await page.locator('.deck-summary__item--stats').click();
await page.waitForTimeout(500);
await onlyJapanese('japonês, editor');
check('editor', await audit(page), 'japonês');
await page.screenshot({ path: `${SHOTS}i18n-editor-ja.png` });
await page.getByRole('button', { name: 'エクスポート' }).first().click();
await page.locator('dialog.modal[open] .export-image__options').waitFor();
await page.waitForTimeout(1200);
await onlyJapanese('japonês, exportar', 'dialog[open]');
await page.screenshot({ path: `${SHOTS}i18n-export-ja.png` });
await page.keyboard.press('Escape');

for (const route of [
  '',
  'catalog',
  'import',
  'wants',
  'binders',
  'tierlists',
  'tournaments',
  'metagame',
  'counter',
]) {
  await page.goto(`${BASE}#/${route}`);
  await page.waitForTimeout(900);
  // Uma rota que não existe cai na página inicial, e a verificação passaria sem ver a tela.
  ok(
    `japonês, #/${route}: abre a própria tela`,
    route === '' || (await page.locator('.home__actions').count()) === 0,
  );
  await onlyJapanese(`japonês, #/${route}`);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.waitForTimeout(150);
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  ok(`japonês, #/${route}: sem rolagem lateral em 360 px`, extra <= 0, extra);
  await page.setViewportSize({ width: 1366, height: 900 });
}

// O formulário abre sobre a página inicial, só quando o endereço é aberto do zero.
await page.goto('about:blank');
await page.goto(`${BASE}#/feedback`);
await page.locator('dialog.modal[open] .feedback-form').waitFor({ timeout: 30000 });
await onlyJapanese('japonês, #/feedback', 'dialog[open]');

// ---------- Japonês no celular: nada passa da borda nem fica sob a seta ----------
await page.setViewportSize({ width: 360, height: 800 });
await page.goto(`${BASE}#/decks`);
await page.locator('.deck-card', { hasText: 'Silvie English' }).locator('a').first().click();
await page.locator('.deck-editor').waitFor();
await page.getByRole('tab', { name: /^デッキ（/ }).click();
await page.locator('.deck-summary__item--hand').waitFor();
{
  // Mede o texto, e não a caixa: um título que não quebra vaza dela sem aumentar a caixa.
  const covered = await page.evaluate(() =>
    [...document.querySelectorAll('.deck-summary__item')]
      .filter((item) => {
        const chevron = item.querySelector('.deck-summary__chevron').getBoundingClientRect();
        const texts = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        while (texts.nextNode()) {
          if (texts.currentNode.parentElement.closest('.visually-hidden')) continue;
          range.selectNodeContents(texts.currentNode);
          if (range.getBoundingClientRect().right > chevron.left + 1) return true;
        }
        return false;
      })
      .map((item) => item.textContent),
  );
  ok('japonês, 360 px: resumo do deck sem texto sob a seta', covered.length === 0, covered.join());
}
await editorAction(page, 'エクスポート');
await page.locator('dialog.modal[open] .export-image__options').waitFor();
{
  const extra = await page.evaluate(() => {
    const options = document.querySelector('.export-image__options');
    const limit = options.closest('.export-image').getBoundingClientRect().right;
    const range = document.createRange();
    return Math.max(
      ...[...options.querySelectorAll('.export-preset')].flatMap((preset) => {
        const { right } = preset.getBoundingClientRect();
        range.selectNodeContents(preset);
        return [right - limit, range.getBoundingClientRect().right - right];
      }),
    );
  });
  ok('japonês, 360 px: opções da imagem cabem no diálogo', extra <= 1, extra);
}
await page.keyboard.press('Escape');

ok('sem erros de console ou de rede', errors.length === 0, errors.slice(0, 5).join(' | '));

function check(name, violations, language = 'inglês') {
  ok(
    `${name}: sem violações WCAG A/AA (${language})`,
    violations.length === 0,
    violations.join(' | '),
  );
}

await browser.close();
process.exit(report.finish());
