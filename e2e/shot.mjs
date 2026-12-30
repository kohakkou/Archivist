// Capturas de tela avulsas, para ver uma mudança sem escrever um script. Requer `bun run dev`.
//
//   bun run shot '#/decks' '#/catalog' --sizes 360,1280 --themes dark,light
//   bun run shot @deck --deck lista.txt        importa a lista e fotografa o editor
//   bun run shot '#/decks' --eval 'document.querySelectorAll(".deck-card").length'
//
// Cada combinação de página, largura e tema abre no próprio contexto, e todas rodam ao mesmo tempo.
// Em vez de uma pausa fixa, espera a página parar de mudar, com fontes, imagens à vista e animações
// prontas. Erros da página saem no terminal, e o comando termina com 1.
import { mkdirSync, readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { BASE, SHOTS, launchBrowser } from './lib.mjs';

const THEMES = ['light', 'dark', 'midnight'];
/** Limite para a página ficar pronta. Depois dele, a captura sai mesmo assim, com um aviso. */
const SETTLE_MS = 10_000;
/** Páginas abertas ao mesmo tempo. */
const PARALLEL = Math.max(2, Math.min(8, availableParallelism()));

function usage(message) {
  console.error(
    `${message}\nUso: bun run shot <rota…> [--sizes 360,1280] [--themes ${THEMES.join(',')}] ` +
      "[--deck lista.txt] [--eval 'expressão'] [--full] [--locale pt-BR|en|ja] [--out pasta]\n" +
      'Rotas: "#/decks", "#/catalog"… ou @deck, o editor da lista importada com --deck.',
  );
  process.exit(2);
}

let parsed;
try {
  parsed = parseArgs({
    allowPositionals: true,
    options: {
      sizes: { type: 'string', default: '1280' },
      themes: { type: 'string', default: 'dark' },
      deck: { type: 'string' },
      eval: { type: 'string' },
      full: { type: 'boolean', default: false },
      locale: { type: 'string', default: 'pt-BR' },
      out: { type: 'string', default: SHOTS },
    },
  });
} catch (error) {
  usage(error.message);
}
const { values, positionals: routes } = parsed;
const sizes = values.sizes.split(',').map(Number);
const themes = values.themes.split(',');
const out = resolve(values.out);

if (routes.length === 0) usage('Faltou a rota.');
const badRoute = routes.find((route) => route !== '@deck' && !route.startsWith('#/'));
if (badRoute) usage(`Rota desconhecida: ${badRoute}`);
if (!sizes.every((size) => Number.isInteger(size) && size >= 200)) usage('Largura inválida.');
if (!themes.every((theme) => THEMES.includes(theme))) usage('Tema desconhecido.');
if (routes.includes('@deck') && !values.deck) usage('@deck precisa de --deck.');
const deck = values.deck ? readFileSync(values.deck, 'utf8') : null;

try {
  await fetch(BASE, { signal: AbortSignal.timeout(10_000) });
} catch {
  console.error(`Nada responde em ${BASE}. Suba o servidor antes (bun run dev).`);
  process.exit(1);
}

/** Espera a página ficar pronta. Devolve o que faltou, ou `null`. */
function settle(page) {
  return page.evaluate(async (limit) => {
    const end = Date.now() + limit;
    let changed = performance.now();
    const observer = new MutationObserver(() => (changed = performance.now()));
    observer.observe(document.body, { subtree: true, childList: true, characterData: true });
    const inView = (element) => {
      const box = element.getBoundingClientRect();
      return box.width > 0 && box.bottom > 0 && box.top < innerHeight && box.right > 0;
    };
    const missing = () => {
      const main = document.querySelector('main');
      if (!main?.innerText.trim()) return 'conteúdo';
      if (/^(Carregando|Loading)|読み込み中/m.test(main.innerText)) return 'dados';
      if (document.fonts.status !== 'loaded') return 'fontes';
      const images = [...document.querySelectorAll('img')].filter(inView);
      if (images.some((image) => !image.complete)) return 'imagens';
      if ([...document.querySelectorAll('.card-image--loading')].some(inView)) return 'cartas';
      const animations = document.getAnimations().filter((animation) => {
        const { iterations } = animation.effect?.getComputedTiming() ?? {};
        return (
          animation.playState === 'running' &&
          animation.timeline instanceof DocumentTimeline &&
          iterations !== Infinity
        );
      });
      if (animations.length > 0) return 'animações';
      return performance.now() - changed < 150 ? 'página estável' : null;
    };
    let reason = missing();
    while (reason && Date.now() < end) {
      await new Promise((done) => setTimeout(done, 25));
      reason = missing();
    }
    observer.disconnect();
    return reason;
  }, SETTLE_MS);
}

async function importDeck(page) {
  await page.goto(`${BASE}#/import`);
  await page.locator('.import-textarea').waitFor();
  await page.locator('.import-textarea').fill(deck);
  await page.locator('.import-summary').waitFor();
  await page.getByRole('button', { name: /^(Criar deck|Create deck|デッキを作成)$/ }).click();
  await page.locator('.deck-editor').waitFor();
  // O mouse ficaria sobre o que aparecesse no lugar do botão.
  await page.mouse.move(0, 0);
}

const browser = await launchBrowser({ uiLocale: values.locale });
let failed = false;

async function shoot({ route, size, theme }) {
  const phone = size < 600;
  const context = await browser.newContext({
    viewport: { width: size, height: phone ? 800 : 900 },
    isMobile: phone,
    hasTouch: phone,
  });
  context.setDefaultTimeout(15_000);
  await context.addInitScript((value) => localStorage.setItem('ga-theme', value), theme);
  const page = await context.newPage();
  const slug = route.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'home';
  const name = `${slug}-${size}-${theme}`;
  const problem = (text) => {
    failed = true;
    console.error(`ERRO   ${name}: ${text}`);
  };
  page.on('pageerror', (error) => problem(error.message));
  try {
    if (deck) await importDeck(page);
    if (route !== '@deck') await page.goto(`${BASE}${route}`);
    const missing = await settle(page);
    if (missing) console.warn(`AVISO  ${name}: ainda faltava ${missing} após ${SETTLE_MS} ms`);
    if (values.eval) console.log(`${name}: ${JSON.stringify(await page.evaluate(values.eval))}`);
    const path = `${out}/${name}.png`;
    await page.screenshot({ path, fullPage: values.full });
    console.log(path);
  } catch (error) {
    problem(error.message);
  } finally {
    await context.close();
  }
}

mkdirSync(out, { recursive: true });
const queue = routes.flatMap((route) =>
  sizes.flatMap((size) => themes.map((theme) => ({ route, size, theme }))),
);
await Promise.all(
  Array.from({ length: PARALLEL }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) await shoot(job);
  }),
);
await browser.close();
process.exit(failed ? 1 : 0);
