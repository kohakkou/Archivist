// Utilitários compartilhados pelos testes ponta a ponta (navegador headless).
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

export const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:5173/';
export const SHOTS = fileURLToPath(new URL('./screenshots/', import.meta.url));

/** Deck real da fixture do Omnidex, com o nome de uma carta corrigido (veja `import.e2e.mjs`). */
export const SILVIE = readFileSync(
  new URL('../packages/core/test/fixtures/omnidex/silvie-slime.standard.txt', import.meta.url),
  'utf8',
).replace('Reduce to Ashes', 'Reduce to Ash');

/** Navegadores Chromium comuns; sobrescreva com E2E_BROWSER_PATH. */
const CANDIDATES = [
  process.env.E2E_BROWSER_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/microsoft-edge',
].filter(Boolean);

/**
 * Limite das ações (clicar, preencher, ler) sem `timeout` próprio. Os 30 s do Playwright faziam cada
 * seletor errado custar meio minuto. Navegações e as esperas pela primeira carga do catálogo, que
 * passam o próprio `timeout`, seguem com 30 s; na CI, as ações também.
 */
const ACTION_TIMEOUT_MS = Number(
  process.env.E2E_ACTION_TIMEOUT_MS ?? (process.env.CI ? 30_000 : 8_000),
);

/**
 * Abre o navegador. `uiLocale`: idioma da interface gravado em cada contexto
 * novo antes do app carregar (chave `ga-locale`). As suítes escritas com os
 * textos em português usam o padrão `pt-BR`; `null` deixa o app no idioma
 * padrão (inglês), como num primeiro acesso — usado por `e2e/i18n.e2e.mjs`.
 */
export async function launchBrowser({ uiLocale = 'pt-BR' } = {}) {
  const executablePath = CANDIDATES.find((path) => existsSync(path));
  if (!executablePath) {
    throw new Error('Nenhum Chrome/Edge encontrado. Defina E2E_BROWSER_PATH.');
  }
  mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch({
    executablePath,
    headless: process.env.E2E_HEADED !== '1',
  });
  // `browser.newPage()` também passa por `newContext`.
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (options) => {
    const context = await newContext(options);
    context.setDefaultTimeout(ACTION_TIMEOUT_MS);
    context.setDefaultNavigationTimeout(30_000);
    if (uiLocale) {
      await context.addInitScript((locale) => {
        try {
          // Só se ainda não houver escolha: trocar de idioma num teste continua valendo.
          if (!localStorage.getItem('ga-locale')) localStorage.setItem('ga-locale', locale);
        } catch {
          // about:blank e afins não têm localStorage.
        }
      }, uiLocale);
    }
    return context;
  };
  return browser;
}

/**
 * Rejeições não tratadas durante o teste. O Playwright 1.49 rejeita uma promessa interna sem
 * ninguém esperando por ela quando um contexto fecha antes de uma sessão do Chromium terminar de
 * iniciar (`CRSession.dispose` → `TargetClosedError` em `crPage.js`). O Bun imprimia isso no meio
 * do log sem que nenhum teste tivesse falhado. Só esse caso é ignorado; qualquer outra rejeição
 * não tratada passa a **reprovar** o script (antes ela só era impressa).
 */
const strayRejections = [];

/** A rejeição é o ruído interno do Playwright ao fechar um alvo (e nada mais)? */
export function isPlaywrightClosedNoise(reason) {
  return (
    reason instanceof Error &&
    reason.name === 'TargetClosedError' &&
    /playwright-core[\\/]lib[\\/]server[\\/]chromium[\\/]crPage\.js/.test(reason.stack ?? '')
  );
}

process.on('unhandledRejection', (reason) => {
  if (isPlaywrightClosedNoise(reason)) return;
  strayRejections.push(reason);
  console.error('Rejeição não tratada:', reason);
});

/** Registro de verificações com saída legível e código de saída. */
export function createReport() {
  const results = [];
  return {
    ok(name, pass, info = '') {
      results.push({ name, pass });
      console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${info ? ` — ${info}` : ''}`);
    },
    finish() {
      if (strayRejections.length > 0) {
        results.push({ name: 'sem rejeições não tratadas', pass: false });
        console.log(`FAIL  sem rejeições não tratadas — ${strayRejections.length}`);
      }
      const failed = results.filter((r) => !r.pass).length;
      console.log(`\n${results.length - failed}/${results.length} verificações ok`);
      return failed === 0 ? 0 : 1;
    },
  };
}

/** Coleta erros de console, exceções e falhas de rede de uma página. */
export function collectErrors(page, label) {
  const errors = [];
  // "Failed to load resource: ... 503" não diz qual recurso: o endereço vem em `location()`.
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const url = /^Failed to load resource/.test(m.text()) ? m.location()?.url : '';
    errors.push(`[${label}] ${m.text()}${url ? ` (${url})` : ''}`);
  });
  page.on('pageerror', (e) => errors.push(`[${label}] pageerror: ${e.message}`));
  page.on('requestfailed', (r) =>
    errors.push(`[${label}] requestfailed: ${r.url()} ${r.failure()?.errorText}`),
  );
  return errors;
}

/** Importa uma lista em texto e espera o editor do deck criado. */
export async function importDeck(page, text, name, base = BASE) {
  await page.goto(`${base}#/import`);
  await page.locator('.import-textarea').waitFor({ timeout: 30000 });
  await page.locator('.import-textarea').fill(text);
  await page.locator('.import-summary').waitFor();
  if (name) await page.getByLabel('Nome do deck').fill(name);
  await page.getByRole('button', { name: 'Criar deck' }).click();
  await page.locator('.deck-editor').waitFor();
}

/** Item da grade do catálogo cuja carta tem exatamente este nome. */
export const gridItem = (page, name) =>
  page
    .locator('.card-grid__item')
    .filter({ has: page.locator('.card-tile__name', { hasText: new RegExp(`^${name}$`) }) });

export async function searchCard(page, name) {
  await page.getByRole('searchbox', { name: 'Buscar cartas' }).fill(name);
  await gridItem(page, name).first().waitFor({ timeout: 30000 });
}

/** Busca a carta e abre o detalhe. */
export async function openCard(page, name) {
  await searchCard(page, name);
  await gridItem(page, name).first().locator('.card-tile').click();
  const dialog = page.locator('dialog.card-dialog[open]');
  await dialog.waitFor();
  return dialog;
}

export async function closeDialog(page) {
  await page.keyboard.press('Escape');
  await waitFor(page, () => !document.querySelector('dialog[open]'));
}

/** Lê um registro direto do IndexedDB do app (o que de fato foi gravado). */
export const readStored = (page, store, id) =>
  page.evaluate(
    ([name, key]) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('ga-deckbuilder-user');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const get = open.result.transaction(name).objectStore(name).get(key);
          get.onsuccess = () => {
            open.result.close();
            resolve(get.result ?? null);
          };
        };
      }),
    [store, id],
  );

export const storedDeck = (page, id) => readStored(page, 'decks', id);

/** Grava um registro direto no IndexedDB, sem passar pelo app (dados de versões antigas). */
export const writeStored = (page, store, record) =>
  page.evaluate(
    ([name, value]) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('ga-deckbuilder-user');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction(name, 'readwrite');
          tx.objectStore(name).put(value);
          tx.onerror = () => reject(tx.error);
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
        };
      }),
    [store, record],
  );

/** Espera até o deck gravado satisfazer `predicate` (salvamento automático). */
export async function waitStored(page, id, predicate, timeout = 5000) {
  const start = Date.now();
  let deck = null;
  while (Date.now() - start < timeout) {
    deck = await storedDeck(page, id);
    if (deck && predicate(deck)) return deck;
    await page.waitForTimeout(100);
  }
  return deck;
}

export const deckIdOf = (page) => decodeURIComponent(new URL(page.url()).hash.split('/')[2] ?? '');

export async function createDeck(page, name, formatLabel) {
  await page.goto(`${BASE}#/decks`);
  await page.getByRole('button', { name: 'Novo deck' }).first().click();
  const modal = page.locator('dialog.modal[open]');
  await modal.getByLabel('Nome').fill(name);
  await modal.getByRole('radio', { name: formatLabel }).check();
  await modal.getByRole('button', { name: 'Criar deck' }).click();
  await page.locator('.deck-editor').waitFor();
  return deckIdOf(page);
}

export async function searchInEditor(page, text) {
  await page.getByRole('searchbox', { name: 'Buscar cartas' }).fill(text);
  await waitFor(page, () => !document.querySelector('.catalog-results[aria-busy="true"]'));
}

export const addButton = (page, card, zoneLabel) =>
  page.getByRole('button', { name: `Adicionar ${card} em ${zoneLabel}`, exact: true }).first();

/** Arrasta com o mouse em passos, para poder inspecionar a zona antes de soltar. */
export async function dragTo(page, source, target, { beforeDrop, shift = false } = {}) {
  await source.scrollIntoViewIfNeeded();
  await page.waitForTimeout(100);
  const from = await source.boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 3);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 10, from.y + from.height / 3 + 10, { steps: 4 });

  const to = await target.boundingBox();
  const x = to.x + to.width / 2;
  const y = to.y + Math.min(to.height / 2, 40);
  await page.mouse.move(x, y, { steps: 8 });
  await page.mouse.move(x + 2, y + 2);
  const seen = beforeDrop ? await beforeDrop() : null;
  if (shift) await page.keyboard.down('Shift');
  await page.mouse.up();
  if (shift) await page.keyboard.up('Shift');
  return seen;
}

/**
 * Clica numa ação do cabeçalho do editor (Importar, Versões, Exportar, Duplicar…).
 * Se ela não estiver à vista (celular; ou Duplicar/Excluir, sempre no menu), abre
 * o menu "Mais" antes do clique.
 */
export async function editorAction(page, name, role = 'button') {
  const direct = page.locator('main .editor-header').getByRole(role, { name });
  if ((await direct.count()) && (await direct.first().isVisible())) {
    await direct.first().click();
    return;
  }
  const more = page.locator('main .more-menu__toggle');
  if ((await more.count()) && (await more.isVisible())) {
    if ((await more.getAttribute('aria-expanded')) !== 'true') await more.click();
    await page.locator('main .more-menu__panel').getByRole(role, { name }).click();
    return;
  }
  await page.getByRole(role, { name }).click();
}

/**
 * Violações WCAG 2.1 A/AA (axe-core) em `selector`, uma por texto, com os primeiros elementos.
 * Antes, espera as animações de abertura: no meio do fade a opacidade parcial faz o axe medir um
 * contraste menor que o real. O limite é para as transições dentro de um <details> fechado, que não
 * rodam e nunca terminam; as guiadas pela rolagem (cabeçalho, planisfério) também não.
 */
export async function audit(page, selector = 'html') {
  if (!(await page.evaluate('typeof window.axe !== "undefined"'))) {
    const axe = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
    // `page.evaluate` não é bloqueado pela CSP do build de produção.
    await page.evaluate(readFileSync(axe, 'utf8'));
  }
  return page.evaluate(async (sel) => {
    const opening = document.getAnimations().filter((a) => {
      const endless = a.effect?.getComputedTiming().iterations === Infinity;
      return a.timeline instanceof DocumentTimeline && !endless;
    });
    await Promise.race([
      Promise.allSettled(opening.map((a) => a.finished)),
      new Promise((resolve) => setTimeout(resolve, 2000)),
    ]);
    const target = document.querySelector(sel);
    // Sem o elemento, o axe lançaria um erro e derrubaria a suíte: vira uma falha com nome.
    if (!target) return [`elemento não encontrado: ${sel}`];
    const { violations } = await window.axe.run(target, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    });
    return violations.map(({ id, impact, help, nodes }) => {
      const where = nodes
        .slice(0, 4)
        .map((n) => `\n      ${n.target.join(' ')} — ${n.failureSummary?.split('\n')[1] ?? ''}`);
      return `\n    [${impact}] ${id} (${nodes.length}): ${help}${where.join('')}`;
    });
  }, selector);
}

/** Opções de `newContext` de um celular com tela de toque. */
export const phone = (width, height) => ({
  viewport: { width, height },
  isMobile: true,
  hasTouch: true,
});

/** Largura do documento e elementos que ultrapassam a viewport. */
export function horizontalOverflow(page) {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const offenders = [...document.querySelectorAll('body *')]
      .filter(
        (e) =>
          e.getBoundingClientRect().right > width + 1 &&
          getComputedStyle(e).position !== 'fixed' &&
          !e.closest('dialog:not([open])'),
      )
      .slice(0, 5)
      .map((e) => `${e.tagName.toLowerCase()}.${[...e.classList].join('.')}`);
    return { scrollWidth: document.documentElement.scrollWidth, width, offenders };
  });
}

/** Verifica que nem a página nem o diálogo aberto (que rola por conta própria) passam da largura. */
export async function noOverflow(ok, page, name) {
  const { scrollWidth, width, offenders } = await horizontalOverflow(page);
  const dialogFits = await page.evaluate(() => {
    const dialog = document.querySelector('dialog[open]');
    if (!dialog) return true;
    const { left, right } = dialog.getBoundingClientRect();
    return (
      dialog.scrollWidth <= dialog.clientWidth + 1 &&
      left >= -1 &&
      right <= document.documentElement.clientWidth + 1
    );
  });
  ok(
    name,
    scrollWidth <= width && dialogFits,
    `${scrollWidth}/${width} ${offenders.join(', ')}${dialogFits ? '' : ' (diálogo)'}`,
  );
}

/**
 * Espera até `predicate` (executada na página) ser verdadeira. Substitui
 * `page.waitForFunction`, que avalia texto como código e é bloqueado pela
 * Content-Security-Policy do build de produção (sem 'unsafe-eval').
 */
export async function waitFor(page, predicate, arg = null, { timeout = 30000 } = {}) {
  const end = Date.now() + timeout;
  for (;;) {
    if (await page.evaluate(predicate, arg)) return;
    if (Date.now() > end) throw new Error(`waitFor: ${timeout} ms sem ${predicate}`);
    await new Promise((r) => setTimeout(r, 50));
  }
}

/**
 * Cartas numa zona do editor, lidas do cabeçalho. O Sideboard em formatos com
 * limite de pontos mostra "X / 15 pts" (F05): a contagem de cartas fica no balão.
 */
export async function zoneCount(page, zone) {
  const count = page.locator(`#zone-${zone} .deck-zone__count`);
  const bubble = count.locator('.points-tip__bubble');
  const text = (await bubble.count()) > 0 ? await bubble.textContent() : await count.textContent();
  return Number.parseInt(text, 10);
}
