import { expect, test } from 'bun:test';
import { BRAND_MARK_PATH } from '../src/ui/brand-mark-path';

test('o favicon usa o desenho atual do emblema (rode `bun run brand:assets` ao mudar)', async () => {
  const favicon = await Bun.file(new URL('../public/favicon.svg', import.meta.url)).text();
  expect(favicon).toContain(`d="${BRAND_MARK_PATH}"`);
});
