import {
  prepareTournamentSave,
  toStoredTournamentRecord,
  type StoredTournamentRecord,
  type Tournament,
  type TournamentRepository,
} from '@ga-deckbuilder/core';
import { messages } from '../i18n/store';
import { IndexedDbRecordStore, createUserDbOpener, type UserDbOptions } from './user-db';

/** Repositório de torneios em IndexedDB (object store `tournaments`; ver `user-db.ts`). */
export class IndexedDbTournamentRepository
  extends IndexedDbRecordStore<Tournament, StoredTournamentRecord>
  implements TournamentRepository
{
  constructor(options: UserDbOptions & { open?: () => Promise<IDBDatabase> } = {}) {
    super({
      store: 'tournaments',
      open: options.open ?? createUserDbOpener(options),
      toRecord: toStoredTournamentRecord,
      prepareSave: prepareTournamentSave,
      messages: () => messages().tournamentStorage,
    });
  }
}
