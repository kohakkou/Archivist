import { describe, expect, it } from 'bun:test';
import {
  CATALOG_COLLAPSED_KEY,
  readCatalogCollapsed,
  saveCatalogCollapsed,
} from '../src/ui/catalog-pane';
import { brokenStorage, memoryStorage } from './storage';

describe('catálogo recolhível', () => {
  it('aberto por padrão', () => {
    expect(readCatalogCollapsed(memoryStorage())).toBe(false);
    expect(readCatalogCollapsed(null)).toBe(false);
  });

  it('lembra a escolha', () => {
    const storage = memoryStorage();
    saveCatalogCollapsed(true, storage);
    expect(storage.getItem(CATALOG_COLLAPSED_KEY)).toBe('collapsed');
    expect(readCatalogCollapsed(storage)).toBe(true);
    saveCatalogCollapsed(false, storage);
    expect(readCatalogCollapsed(storage)).toBe(false);
  });

  it('valor desconhecido vale como aberto', () => {
    expect(readCatalogCollapsed(memoryStorage({ [CATALOG_COLLAPSED_KEY]: 'x' }))).toBe(false);
  });

  it('armazenamento com falha não quebra', () => {
    expect(readCatalogCollapsed(brokenStorage)).toBe(false);
    expect(() => saveCatalogCollapsed(true, brokenStorage)).not.toThrow();
  });
});
