import { CARD_ID_PATTERN, RECORD_LIMITS } from './limits';
import {
  MemoryRecordRepository,
  recordReader,
  recordSaver,
  type RecordRepository,
  type StoredRecord,
} from './record-repository';
import { fail, isObject, readRecord, readRevision, str, type ParseResult } from './stored-record';
import {
  WANT_QUANTITY_MAX,
  WANTLIST_SCHEMA_VERSION,
  wantKeyString,
  type WantEntry,
  type Wantlist,
} from './wantlist';

/**
 * Leitura segura e contrato de persistência de wantlists, no mesmo modelo dos
 * decks (`deck-schema.ts`, `deck-repository.ts`): registros ilegíveis são
 * preservados e mostrados como tal; cada gravação exige a revisão atual.
 * Os erros de gravação usam `DeckRepositoryError` (mesmos `kind`s), que
 * representa qualquer falha do armazenamento de dados do usuário.
 */

export type ParseStoredWantlistResult = ParseResult<'wantlist', Wantlist>;

const LIMITS = RECORD_LIMITS.wantlist;

function parseEntry(raw: unknown, path: string): WantEntry {
  if (!isObject(raw)) fail(`${path}: expected an object`);
  const cardId = str(raw, 'cardId', path, 10);
  if (!CARD_ID_PATTERN.test(cardId)) fail(`${path}.cardId: invalid`);
  const quantity = raw['quantity'];
  if (typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity < 1) {
    fail(`${path}.quantity: expected an integer ≥ 1`);
  }
  const editionId = raw['editionId'] ?? null;
  if (editionId !== null && (typeof editionId !== 'string' || !CARD_ID_PATTERN.test(editionId))) {
    fail(`${path}.editionId: expected an edition id or null`);
  }
  const note = raw['note'] ?? '';
  if (typeof note !== 'string') fail(`${path}.note: expected text`);
  if (note.length > LIMITS.note) fail(`${path}.note: more than ${LIMITS.note} characters`);
  return {
    cardId,
    editionId,
    quantity: Math.min(quantity, WANT_QUANTITY_MAX),
    nameSnapshot: str(raw, 'nameSnapshot', path, RECORD_LIMITS.nameSnapshot),
    note,
  };
}

/** Junta entradas repetidas (mesma carta e versão) somando quantidades, sem perder cópias. */
function mergeDuplicates(entries: readonly WantEntry[]): readonly WantEntry[] {
  const byKey = new Map<string, WantEntry>();
  for (const entry of entries) {
    const key = wantKeyString(entry);
    const existing = byKey.get(key);
    byKey.set(
      key,
      existing
        ? {
            ...existing,
            quantity: Math.min(WANT_QUANTITY_MAX, existing.quantity + entry.quantity),
            note: existing.note || entry.note,
          }
        : entry,
    );
  }
  return [...byKey.values()];
}

export function parseStoredWantlist(value: unknown): ParseStoredWantlistResult {
  return readRecord('wantlist', WANTLIST_SCHEMA_VERSION, value, (value) => {
    const revision = readRevision(value, 'wantlist');
    const rawEntries = value['entries'];
    if (!Array.isArray(rawEntries)) fail('wantlist.entries: expected a list');
    if (rawEntries.length > LIMITS.entries)
      fail(`wantlist.entries: more than ${LIMITS.entries} items`);
    const notes = typeof value['notes'] === 'string' ? value['notes'] : '';
    if (notes.length > LIMITS.notes) fail(`wantlist.notes: more than ${LIMITS.notes} characters`);
    const entries = mergeDuplicates(
      rawEntries.map((e, i) => parseEntry(e, `wantlist.entries[${i}]`)),
    );
    const wantlist: Wantlist = {
      schemaVersion: WANTLIST_SCHEMA_VERSION,
      id: str(value, 'id', 'wantlist', RECORD_LIMITS.idLength),
      name: str(value, 'name', 'wantlist', LIMITS.name),
      entries,
      notes,
      createdAt: str(value, 'createdAt', 'wantlist', RECORD_LIMITS.timestamp),
      updatedAt: str(value, 'updatedAt', 'wantlist', RECORD_LIMITS.timestamp),
      revision,
    };
    if (wantlist.id === '') fail('wantlist.id: empty');
    return wantlist;
  });
}

export type StoredWantlistRecord = StoredRecord<'wantlist', Wantlist>;

export type WantlistRepository = RecordRepository<Wantlist, StoredWantlistRecord>;

export const toStoredWantlistRecord = recordReader<'wantlist', Wantlist>(
  'wantlist',
  parseStoredWantlist,
);
export const prepareWantlistSave = recordSaver<'wantlist', Wantlist>(
  'wantlist',
  parseStoredWantlist,
);

/** Implementação em memória (testes). */
export class MemoryWantlistRepository extends MemoryRecordRepository<
  Wantlist,
  StoredWantlistRecord
> {
  constructor(initial?: Iterable<readonly [string, unknown]>) {
    super(toStoredWantlistRecord, prepareWantlistSave, initial);
  }
}
