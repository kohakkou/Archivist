import { isCatalogSnapshot, type CatalogSnapshot } from '@ga-deckbuilder/core';
import { IndexedDbSnapshotCache } from '../lib/snapshot-cache';

/**
 * Cache do snapshot do catálogo em IndexedDB.
 *
 * Banco separado dos dados do usuário (`ga-deckbuilder-user`): apagá-lo nunca
 * afeta decks salvos.
 */
export class IndexedDbCatalogCache extends IndexedDbSnapshotCache<CatalogSnapshot> {
  constructor() {
    super('ga-deckbuilder-cache', 'catalog', isCatalogSnapshot);
  }
}
