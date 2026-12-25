import {
  prepareTierlistSave,
  toStoredTierlistRecord,
  type StoredTierlistRecord,
  type Tierlist,
  type TierlistRepository,
} from '@ga-deckbuilder/core';
import { messages } from '../i18n/store';
import { IndexedDbRecordStore, createUserDbOpener, type UserDbOptions } from './user-db';

/** Repositório de tierlists em IndexedDB (object store `tierlists`; ver `user-db.ts`). */
export class IndexedDbTierlistRepository
  extends IndexedDbRecordStore<Tierlist, StoredTierlistRecord>
  implements TierlistRepository
{
  constructor(options: UserDbOptions & { open?: () => Promise<IDBDatabase> } = {}) {
    super({
      store: 'tierlists',
      open: options.open ?? createUserDbOpener(options),
      toRecord: toStoredTierlistRecord,
      prepareSave: prepareTierlistSave,
      messages: () => messages().tierlistStorage,
    });
  }
}
