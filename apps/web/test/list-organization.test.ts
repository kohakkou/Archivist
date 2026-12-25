import { describe, expect, it } from 'bun:test';
import {
  DEFAULT_LIST_ORGANIZATION,
  LIST_ORGANIZATION_KEY,
  readListOrganization,
  saveListOrganization,
} from '../src/ui/list-organization';
import { brokenStorage, memoryStorage } from './storage';

describe('agrupar e ordenar a lista (spec 05)', () => {
  it('sem preferência salva: sem agrupamento, ordem padrão', () => {
    expect(readListOrganization(memoryStorage())).toEqual(DEFAULT_LIST_ORGANIZATION);
    expect(readListOrganization(null)).toEqual(DEFAULT_LIST_ORGANIZATION);
  });

  it('guarda e lê a escolha', () => {
    const storage = memoryStorage();
    saveListOrganization({ groupBy: 'element', sortBy: 'cost' }, storage);
    expect(JSON.parse(storage.getItem(LIST_ORGANIZATION_KEY)!)).toEqual({
      groupBy: 'element',
      sortBy: 'cost',
    });
    expect(readListOrganization(storage)).toEqual({ groupBy: 'element', sortBy: 'cost' });
  });

  it('valor inválido ou corrompido volta ao padrão', () => {
    const storage = memoryStorage();
    storage.setItem(LIST_ORGANIZATION_KEY, '{"groupBy":"banana","sortBy":"cost"}');
    expect(readListOrganization(storage)).toEqual({ groupBy: 'none', sortBy: 'cost' });
    storage.setItem(LIST_ORGANIZATION_KEY, 'não é json');
    expect(readListOrganization(storage)).toEqual(DEFAULT_LIST_ORGANIZATION);
  });

  it('armazenamento com falha: padrão, sem erro', () => {
    expect(readListOrganization(brokenStorage)).toEqual(DEFAULT_LIST_ORGANIZATION);
    expect(() =>
      saveListOrganization({ groupBy: 'type', sortBy: 'name' }, brokenStorage),
    ).not.toThrow();
  });
});
