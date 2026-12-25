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
  BINDER_SCHEMA_VERSION,
  binderKeyString,
  isBinderCondition,
  isBinderFinish,
  mergeBinderEntry,
  type Binder,
  type BinderEntry,
} from './binder';

/**
 * Leitura segura e contrato de persistência de binders, cópia do modelo das
 * wantlists (`wantlist-repository.ts`): registros ilegíveis (acabamento ou
 * condição desconhecidos, tetos de `RECORD_LIMITS.binder` ultrapassados, versão
 * mais nova) são preservados e mostrados como tal; cada gravação exige a
 * revisão atual. Erros de gravação usam `DeckRepositoryError`.
 */

export type ParseStoredBinderResult = ParseResult<'binder', Binder>;

const LIMITS = RECORD_LIMITS.binder;

function parseEntry(raw: unknown, path: string): BinderEntry {
  if (!isObject(raw)) fail(`${path}: expected an object`);
  const cardId = str(raw, 'cardId', path, 10);
  if (!CARD_ID_PATTERN.test(cardId)) fail(`${path}.cardId: invalid`);
  const editionId = str(raw, 'editionId', path, 10);
  if (!CARD_ID_PATTERN.test(editionId)) fail(`${path}.editionId: invalid`);
  const quantity = raw['quantity'];
  if (
    typeof quantity !== 'number' ||
    !Number.isSafeInteger(quantity) ||
    quantity < 1 ||
    quantity > LIMITS.quantity
  ) {
    fail(`${path}.quantity: expected an integer from 1 to ${LIMITS.quantity}`);
  }
  const finish = raw['finish'];
  if (!isBinderFinish(finish)) fail(`${path}.finish: unknown finish`);
  const condition = raw['condition'];
  if (!isBinderCondition(condition)) fail(`${path}.condition: unknown condition`);
  const note = raw['note'] ?? '';
  if (typeof note !== 'string') fail(`${path}.note: expected text`);
  if (note.length > LIMITS.note) fail(`${path}.note: more than ${LIMITS.note} characters`);
  return {
    cardId,
    editionId,
    finish,
    condition,
    quantity,
    nameSnapshot: str(raw, 'nameSnapshot', path, RECORD_LIMITS.nameSnapshot),
    note,
  };
}

/** Junta entradas repetidas (mesma chave) somando quantidades, sem perder cópias. */
function mergeDuplicates(entries: readonly BinderEntry[]): readonly BinderEntry[] {
  const byKey = new Map<string, BinderEntry>();
  for (const entry of entries) {
    const key = binderKeyString(entry);
    const existing = byKey.get(key);
    byKey.set(key, existing ? mergeBinderEntry(existing, entry) : entry);
  }
  return [...byKey.values()];
}

export function parseStoredBinder(value: unknown): ParseStoredBinderResult {
  return readRecord('binder', BINDER_SCHEMA_VERSION, value, (value) => {
    const revision = readRevision(value, 'binder');
    const rawEntries = value['entries'];
    if (!Array.isArray(rawEntries)) fail('binder.entries: expected a list');
    if (rawEntries.length > LIMITS.entries)
      fail(`binder.entries: more than ${LIMITS.entries} items`);
    const notes = typeof value['notes'] === 'string' ? value['notes'] : '';
    if (notes.length > LIMITS.notes) fail(`binder.notes: more than ${LIMITS.notes} characters`);
    const entries = mergeDuplicates(
      rawEntries.map((e, i) => parseEntry(e, `binder.entries[${i}]`)),
    );
    const binder: Binder = {
      schemaVersion: BINDER_SCHEMA_VERSION,
      id: str(value, 'id', 'binder', RECORD_LIMITS.idLength),
      name: str(value, 'name', 'binder', LIMITS.name),
      entries,
      notes,
      createdAt: str(value, 'createdAt', 'binder', RECORD_LIMITS.timestamp),
      updatedAt: str(value, 'updatedAt', 'binder', RECORD_LIMITS.timestamp),
      revision,
    };
    if (binder.id === '') fail('binder.id: empty');
    return binder;
  });
}

export type StoredBinderRecord = StoredRecord<'binder', Binder>;

export type BinderRepository = RecordRepository<Binder, StoredBinderRecord>;

export const toStoredBinderRecord = recordReader<'binder', Binder>('binder', parseStoredBinder);
export const prepareBinderSave = recordSaver<'binder', Binder>('binder', parseStoredBinder);

/** Implementação em memória (testes). */
export class MemoryBinderRepository extends MemoryRecordRepository<Binder, StoredBinderRecord> {
  constructor(initial?: Iterable<readonly [string, unknown]>) {
    super(toStoredBinderRecord, prepareBinderSave, initial);
  }
}
