import { isPriceSnapshot, type PriceSnapshot } from '@ga-deckbuilder/core';
import { IndexedDbSnapshotCache } from '../lib/snapshot-cache';

/**
 * Cache dos preços em IndexedDB, num **banco próprio** (`ga-deckbuilder-prices`):
 * não mexe na versão do banco do catálogo nem nos dados do usuário.
 */
export const PRICES_DB_NAME = 'ga-deckbuilder-prices';

export class IndexedDbPriceCache extends IndexedDbSnapshotCache<PriceSnapshot> {
  constructor(factory?: IDBFactory) {
    super(PRICES_DB_NAME, 'prices', isPriceSnapshot, factory);
  }
}
