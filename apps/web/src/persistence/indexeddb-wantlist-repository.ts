import {
  prepareWantlistSave,
  toStoredWantlistRecord,
  type StoredWantlistRecord,
  type Wantlist,
  type WantlistRepository,
} from '@ga-deckbuilder/core';
import { messages } from '../i18n/store';
import { IndexedDbRecordStore, createUserDbOpener, type UserDbOptions } from './user-db';

/** Repositório de wantlists em IndexedDB (object store `wantlists`; ver `user-db.ts`). */
export class IndexedDbWantlistRepository
  extends IndexedDbRecordStore<Wantlist, StoredWantlistRecord>
  implements WantlistRepository
{
  constructor(options: UserDbOptions & { open?: () => Promise<IDBDatabase> } = {}) {
    super({
      store: 'wantlists',
      open: options.open ?? createUserDbOpener(options),
      toRecord: toStoredWantlistRecord,
      prepareSave: prepareWantlistSave,
      messages: () => messages().wantlistStorage,
    });
  }
}
