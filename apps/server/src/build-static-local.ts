/**
 * Como `build-static-catalog.ts` e `build-static-prices.ts`, mas com o catálogo e os preços que o
 * servidor local já baixou (`apps/server/data`), sem rede. Para testar o build de produção; a
 * publicação usa `build:static`, com os dados do dia:
 *
 *   bun apps/server/src/build-static-local.ts apps/web/dist
 */
import { resolve } from 'node:path';
import { writeStaticCatalog } from './catalog/static-files';
import { loadConfig } from './config';
import { writeStaticPrices } from './prices/static-build';

const outDir = process.argv[2];
if (!outDir) {
  console.error('Uso: bun apps/server/src/build-static-local.ts <pasta do build do frontend>');
  process.exit(1);
}

const config = loadConfig(Bun.env);
/** Os caminhos da configuração são relativos à pasta do servidor. */
const inServer = (path: string) => Bun.file(resolve(import.meta.dir, '..', path));

const catalog = inServer(config.snapshotPath);
if (!(await catalog.exists())) {
  console.error(
    `[catalog] ERRO: ${catalog.name} não existe. Suba o servidor uma vez (bun run dev) ou use ` +
      '`bun run build:static`.',
  );
  process.exit(1);
}
const catalogSnapshot = await catalog.json();
await writeStaticCatalog(catalogSnapshot, outDir);
console.info(`[catalog] cópia local, de ${catalogSnapshot.generatedAt}`);

// Como no build publicado, os preços são acessórios: sem eles, o site só não os mostra.
const prices = inServer(config.prices.snapshotPath);
if (await prices.exists()) {
  const pricesSnapshot = await prices.json();
  await writeStaticPrices(pricesSnapshot, outDir);
  console.info(`[prices] cópia local, de ${pricesSnapshot.generatedAt}`);
} else {
  console.warn('[prices] AVISO: sem preços locais; o build fica sem preços.');
}
