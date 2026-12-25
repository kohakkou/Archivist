import {
  prepareSave,
  toStoredDeckRecord,
  type Deck,
  type DeckRepository,
  type StoredDeckRecord,
} from '@ga-deckbuilder/core';
import { messages } from '../i18n/store';
import { IndexedDbRecordStore, createUserDbOpener, type UserDbOptions } from './user-db';

/**
 * Repositório de decks em IndexedDB (object store `decks` do banco do
 * usuário; ver `user-db.ts`). A forma de cada deck é versionada por
 * `schemaVersion` e migrada na leitura (`parseStoredDeck`).
 */
export class IndexedDbDeckRepository
  extends IndexedDbRecordStore<Deck, StoredDeckRecord>
  implements DeckRepository
{
  constructor(options: UserDbOptions & { open?: () => Promise<IDBDatabase> } = {}) {
    super({
      store: 'decks',
      open: options.open ?? createUserDbOpener(options),
      toRecord: toStoredDeckRecord,
      prepareSave,
      messages: () => messages().storage,
    });
  }
}
