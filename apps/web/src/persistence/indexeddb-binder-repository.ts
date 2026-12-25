import {
  prepareBinderSave,
  toStoredBinderRecord,
  type Binder,
  type BinderRepository,
  type StoredBinderRecord,
} from '@ga-deckbuilder/core';
import { messages } from '../i18n/store';
import { IndexedDbRecordStore, createUserDbOpener, type UserDbOptions } from './user-db';

/** Repositório de binders em IndexedDB (object store `binders`; ver `user-db.ts`). */
export class IndexedDbBinderRepository
  extends IndexedDbRecordStore<Binder, StoredBinderRecord>
  implements BinderRepository
{
  constructor(options: UserDbOptions & { open?: () => Promise<IDBDatabase> } = {}) {
    super({
      store: 'binders',
      open: options.open ?? createUserDbOpener(options),
      toRecord: toStoredBinderRecord,
      prepareSave: prepareBinderSave,
      messages: () => messages().binderStorage,
    });
  }
}
