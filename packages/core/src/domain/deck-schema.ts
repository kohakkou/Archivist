import {
  DECK_SCHEMA_VERSION,
  createEmptyZones,
  type Deck,
  type DeckEntry,
  type DeckVersion,
} from './deck';
import { CARD_ID_PATTERN, RECORD_LIMITS } from './limits';
import {
  fail,
  isObject,
  readRecord,
  readRevision,
  str,
  type ParseResult,
  type Raw,
} from './stored-record';
import { isZoneId, type ZoneId } from './zones';

const LIMITS = RECORD_LIMITS.deck;

/**
 * Leitura segura de decks persistidos (IndexedDB, backup JSON).
 *
 * Valida a estrutura e aplica migrações de `schemaVersion` antigas até a atual.
 * Nunca descarta cartas em silêncio: dados que não podem ser interpretados sem
 * perda resultam em erro, para que a camada de persistência preserve o registro
 * original e o mostre ao usuário como ilegível.
 */

export type StoredDeckProblem =
  | 'invalid' // estrutura irreconhecível ou campos inválidos
  | 'future-version'; // gravado por uma versão mais nova do app

export type ParseStoredDeckResult = ParseResult<'deck', Deck>;

/** Lista com teto de itens, conferido antes de percorrer (registro adulterado não trava). */
function list(value: unknown, max: number, path: string): readonly unknown[] {
  if (!Array.isArray(value)) fail(`${path}: expected a list`);
  if (value.length > max) fail(`${path}: more than ${max} items`);
  return value;
}

function parseEntry(raw: unknown, path: string): DeckEntry {
  if (!isObject(raw)) fail(`${path}: expected an object`);
  const cardId = str(raw, 'cardId', path, 10);
  if (!CARD_ID_PATTERN.test(cardId)) fail(`${path}.cardId: invalid`);
  const quantity = raw['quantity'];
  if (
    typeof quantity !== 'number' ||
    !Number.isSafeInteger(quantity) ||
    quantity < 1 ||
    quantity > LIMITS.quantity
  ) {
    fail(`${path}.quantity: expected an integer from 1 to ${LIMITS.quantity}`);
  }
  const editionId = raw['editionId'] ?? null;
  if (editionId !== null && (typeof editionId !== 'string' || !CARD_ID_PATTERN.test(editionId))) {
    fail(`${path}.editionId: expected an edition id or null`);
  }
  return {
    cardId,
    quantity,
    nameSnapshot: str(raw, 'nameSnapshot', path, RECORD_LIMITS.nameSnapshot),
    editionId,
  };
}

/** Junta entradas repetidas da mesma carta (somando quantidades), sem perder cópias. */
function mergeDuplicates(entries: readonly DeckEntry[]): readonly DeckEntry[] {
  const byId = new Map<string, DeckEntry>();
  for (const entry of entries) {
    const existing = byId.get(entry.cardId);
    byId.set(
      entry.cardId,
      existing ? { ...existing, quantity: existing.quantity + entry.quantity } : entry,
    );
  }
  return [...byId.values()];
}

function parseZones(raw: unknown, path = 'deck.zones'): Deck['zones'] {
  if (!isObject(raw)) fail(`${path}: expected an object`);
  const zones: Record<ZoneId, readonly DeckEntry[]> = { ...createEmptyZones() };
  for (const [key, value] of Object.entries(raw)) {
    if (!isZoneId(key)) fail(`${path}.${key}: unknown zone`);
    const entries = list(value, LIMITS.zoneEntries, `${path}.${key}`).map((entry, i) =>
      parseEntry(entry, `${path}.${key}[${i}]`),
    );
    const merged = mergeDuplicates(entries);
    if (merged.some((entry) => entry.quantity > LIMITS.quantity))
      fail(`${path}.${key}: more than ${LIMITS.quantity} copies of a card`);
    zones[key] = merged;
  }
  return zones;
}

function parseTags(raw: unknown): readonly string[] {
  const tags = list(raw, LIMITS.tags, 'deck.tags');
  if (tags.some((t) => typeof t !== 'string')) fail('deck.tags: expected a list of text');
  if (tags.some((t) => (t as string).length > LIMITS.tagLength))
    fail(`deck.tags: a tag has more than ${LIMITS.tagLength} characters`);
  return tags as string[];
}

function parseVersions(raw: unknown): readonly DeckVersion[] {
  return list(raw, LIMITS.versions, 'deck.versions').map((value, i): DeckVersion => {
    const path = `deck.versions[${i}]`;
    if (!isObject(value)) fail(`${path}: expected an object`);
    return {
      id: str(value, 'id', path, RECORD_LIMITS.idLength),
      label: str(value, 'label', path, LIMITS.versionLabel),
      createdAt: str(value, 'createdAt', path, RECORD_LIMITS.timestamp),
      format: str(value, 'format', path, RECORD_LIMITS.format),
      zones: parseZones(value['zones'], `${path}.zones`),
    };
  });
}

/** Migrações: cada função leva um registro da versão N para N + 1. */
const MIGRATIONS: Readonly<Record<number, (raw: Raw) => Raw>> = {
  // 1 → 2: adiciona `revision`.
  1: (raw) => ({ ...raw, schemaVersion: 2, revision: 0 }),
  // 2 → 3: adiciona a zona `tokens` (vazia).
  2: (raw) => ({
    ...raw,
    schemaVersion: 3,
    zones: isObject(raw['zones']) ? { ...raw['zones'], tokens: [] } : raw['zones'],
  }),
  // 3 → 4: adiciona `favorite` (desmarcado).
  3: (raw) => ({ ...raw, schemaVersion: 4, favorite: false }),
  // 4 → 5: sem pasta, sem tags e sem versões salvas.
  4: (raw) => ({ ...raw, schemaVersion: 5, folder: null, tags: [], versions: [] }),
  // 5 → 6: adiciona a zona `song` (vazia). As versões salvas ganham a zona ao serem lidas.
  5: (raw) => ({
    ...raw,
    schemaVersion: 6,
    zones: isObject(raw['zones']) ? { ...raw['zones'], song: [] } : raw['zones'],
  }),
};

export function parseStoredDeck(value: unknown): ParseStoredDeckResult {
  return readRecord('deck', DECK_SCHEMA_VERSION, value, (value, version) => {
    let raw: Raw = value;
    for (let v = version; v < DECK_SCHEMA_VERSION; v++) {
      const migrate = MIGRATIONS[v];
      if (!migrate) fail(`deck.schemaVersion: no migration from ${v}`);
      raw = migrate(raw);
    }

    const revision = readRevision(raw, 'deck');
    const favorite = raw['favorite'];
    if (typeof favorite !== 'boolean') fail('deck.favorite: expected true or false');
    const folder = raw['folder'];
    if (folder !== null && typeof folder !== 'string') fail('deck.folder: expected text or null');
    if (typeof folder === 'string' && folder.length > LIMITS.folder)
      fail(`deck.folder: more than ${LIMITS.folder} characters`);
    const notes = typeof raw['notes'] === 'string' ? raw['notes'] : '';
    if (notes.length > LIMITS.notes) fail(`deck.notes: more than ${LIMITS.notes} characters`);
    const tags = parseTags(raw['tags']);
    const versions = parseVersions(raw['versions']);
    const zones = parseZones(raw['zones']);
    const deck: Deck = {
      schemaVersion: DECK_SCHEMA_VERSION,
      id: str(raw, 'id', 'deck', RECORD_LIMITS.idLength),
      name: str(raw, 'name', 'deck', LIMITS.name),
      format: str(raw, 'format', 'deck', RECORD_LIMITS.format),
      zones,
      notes,
      favorite,
      folder,
      tags,
      versions,
      createdAt: str(raw, 'createdAt', 'deck', RECORD_LIMITS.timestamp),
      updatedAt: str(raw, 'updatedAt', 'deck', RECORD_LIMITS.timestamp),
      revision,
    };
    if (deck.id === '') fail('deck.id: empty');
    return deck;
  });
}
