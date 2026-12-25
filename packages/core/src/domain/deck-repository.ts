import type { Deck } from './deck';
import { parseStoredDeck } from './deck-schema';
import {
  MemoryRecordRepository,
  recordReader,
  recordSaver,
  type RecordRepository,
  type StoredRecord,
} from './record-repository';

export {
  DeckRepositoryError,
  type DeckRepositoryErrorKind,
  type DeckRepositoryErrorReason,
} from './record-repository';

/**
 * Contrato de persistência de decks. A implementação concreta (IndexedDB no
 * navegador) fica fora do núcleo; uma sincronização remota futura implementaria
 * a mesma interface.
 */

export type StoredDeckRecord = StoredRecord<'deck', Deck>;

export type DeckRepository = RecordRepository<Deck, StoredDeckRecord>;

export const toStoredDeckRecord = recordReader<'deck', Deck>('deck', parseStoredDeck);
export const prepareSave = recordSaver<'deck', Deck>('deck', parseStoredDeck);

/** Implementação em memória (testes e ambientes sem armazenamento). */
export class MemoryDeckRepository extends MemoryRecordRepository<Deck, StoredDeckRecord> {
  constructor(initial?: Iterable<readonly [string, unknown]>) {
    super(toStoredDeckRecord, prepareSave, initial);
  }
}
