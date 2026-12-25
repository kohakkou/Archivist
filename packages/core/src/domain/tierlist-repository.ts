import { EMPTY_QUERY, type CardQuery } from '../catalog/search';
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
  TIERLIST_SCHEMA_VERSION,
  TIERS_MAX,
  UNRANKED,
  normalizeTierColor,
  type Tier,
  type TierItem,
  type Tierlist,
  type TierlistFilter,
  type TierlistSubject,
} from './tierlist';

/**
 * Leitura segura e contrato de persistência de tierlists, no mesmo modelo dos
 * decks e wantlists: registros ilegíveis são preservados e mostrados como tal
 * (nunca apagados nem sobrescritos); cada gravação exige a revisão atual.
 */

export type ParseStoredTierlistResult = ParseResult<'tierlist', Tierlist>;

const LIMITS = RECORD_LIMITS.tierlist;

/** Lista de cartas (o teto é o da tierlist inteira, conferido antes). */
function items(value: unknown, path: string): readonly unknown[] {
  if (!Array.isArray(value)) fail(`${path}: expected a list`);
  return value;
}

function parseItem(raw: unknown, path: string): TierItem {
  if (!isObject(raw)) fail(`${path}: expected an object`);
  const cardId = str(raw, 'cardId', path, 10);
  if (!CARD_ID_PATTERN.test(cardId)) fail(`${path}.cardId: invalid`);
  const editionId = raw['editionId'] ?? null;
  if (editionId !== null && (typeof editionId !== 'string' || !CARD_ID_PATTERN.test(editionId)))
    fail(`${path}.editionId: expected an edition id or null`);
  return {
    cardId,
    nameSnapshot: str(raw, 'nameSnapshot', path, RECORD_LIMITS.nameSnapshot),
    editionId,
  };
}

function parseTier(raw: unknown, path: string): Tier {
  if (!isObject(raw)) fail(`${path}: expected an object`);
  const id = str(raw, 'id', path, LIMITS.tierId);
  if (id === '' || id === UNRANKED) fail(`${path}.id: invalid`);
  let color: string;
  try {
    color = normalizeTierColor(str(raw, 'color', path, 7));
  } catch {
    fail(`${path}.color: invalid`);
  }
  return { id, label: str(raw, 'label', path, LIMITS.tierLabel), color };
}

const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
const numbers = (v: unknown) =>
  Array.isArray(v) ? v.filter((x): x is number => typeof x === 'number' && Number.isFinite(x)) : [];

/** Filtro salvo: campos desconhecidos ou inválidos voltam ao padrão (é só informativo). */
function parseFilter(raw: unknown): TierlistFilter | null {
  if (!isObject(raw)) return null;
  const q = isObject(raw['query']) ? raw['query'] : {};
  const query: CardQuery = {
    ...EMPTY_QUERY,
    text: typeof q['text'] === 'string' ? q['text'] : '',
    searchEffect: q['searchEffect'] === true,
    types: strings(q['types']),
    elements: strings(q['elements']),
    classes: strings(q['classes']),
    costKind: q['costKind'] === 'memory' || q['costKind'] === 'reserve' ? q['costKind'] : 'any',
    costs: strings(q['costs']) as CardQuery['costs'],
    rarities: numbers(q['rarities']),
    setPrefix: typeof q['setPrefix'] === 'string' ? q['setPrefix'] : null,
    hideBannedIn: typeof q['hideBannedIn'] === 'string' ? q['hideBannedIn'] : null,
  };
  return { query, levels: numbers(raw['levels']) };
}

function parseSubject(raw: unknown): TierlistSubject {
  if (!isObject(raw)) fail('tierlist.subject: expected an object');
  const kind = raw['kind'];
  if (kind !== 'champions' && kind !== 'cards') fail('tierlist.subject.kind: invalid');
  return { kind, filter: parseFilter(raw['filter']) };
}

/**
 * Garante a invariante (cada carta uma vez): uma repetição fica só na
 * primeira posição (tiers de cima para baixo, depois "Sem tier"). Nada se
 * perde: a carta continua na tierlist.
 */
function dedupe(
  tiers: readonly Tier[],
  placements: Record<string, TierItem[]>,
  unranked: TierItem[],
): void {
  const seen = new Set<string>();
  const keep = (items: TierItem[]) =>
    items.filter((item) => {
      if (seen.has(item.cardId)) return false;
      seen.add(item.cardId);
      return true;
    });
  for (const tier of tiers) placements[tier.id] = keep(placements[tier.id] ?? []);
  unranked.splice(0, unranked.length, ...keep(unranked));
}

export function parseStoredTierlist(value: unknown): ParseStoredTierlistResult {
  return readRecord('tierlist', TIERLIST_SCHEMA_VERSION, value, (value) => {
    const revision = readRevision(value, 'tierlist');

    const rawTiers = value['tiers'];
    if (!Array.isArray(rawTiers) || rawTiers.length < 1 || rawTiers.length > TIERS_MAX)
      fail(`tierlist.tiers: expected 1 to ${TIERS_MAX} tiers`);
    const tiers = rawTiers.map((t, i) => parseTier(t, `tierlist.tiers[${i}]`));
    if (new Set(tiers.map((t) => t.id)).size !== tiers.length) fail('tierlist.tiers: repeated id');

    const rawPlacements = value['placements'];
    if (!isObject(rawPlacements)) fail('tierlist.placements: expected an object');
    const placements: Record<string, TierItem[]> = {};
    // Teto da tierlist inteira antes de ler cada carta (registro adulterado não trava).
    if (Object.keys(rawPlacements).length > LIMITS.tiers * 2)
      fail('tierlist.placements: too many lists');
    let total = 0;
    for (const list of [...Object.values(rawPlacements), value['unranked']]) {
      total += Array.isArray(list) ? list.length : 0;
      if (total > LIMITS.items) fail(`tierlist: more than ${LIMITS.items} cards`);
    }
    for (const tier of tiers) {
      placements[tier.id] = items(
        rawPlacements[tier.id] ?? [],
        `tierlist.placements.${tier.id}`,
      ).map((item, i) => parseItem(item, `tierlist.placements.${tier.id}[${i}]`));
    }
    const unranked = items(value['unranked'], 'tierlist.unranked').map((item, i) =>
      parseItem(item, `tierlist.unranked[${i}]`),
    );
    // Itens de um tier que não está na lista de tiers: não somem, vão para "Sem tier".
    for (const [id, list] of Object.entries(rawPlacements)) {
      if (tiers.some((t) => t.id === id) || !Array.isArray(list)) continue;
      unranked.push(...list.map((item, i) => parseItem(item, `tierlist.placements.${id}[${i}]`)));
    }
    dedupe(tiers, placements, unranked);
    const description = typeof value['description'] === 'string' ? value['description'] : '';
    if (description.length > LIMITS.description)
      fail(`tierlist.description: more than ${LIMITS.description} characters`);

    const tierlist: Tierlist = {
      schemaVersion: TIERLIST_SCHEMA_VERSION,
      id: str(value, 'id', 'tierlist', RECORD_LIMITS.idLength),
      name: str(value, 'name', 'tierlist', LIMITS.name),
      description,
      subject: parseSubject(value['subject']),
      tiers,
      placements,
      unranked,
      createdAt: str(value, 'createdAt', 'tierlist', RECORD_LIMITS.timestamp),
      updatedAt: str(value, 'updatedAt', 'tierlist', RECORD_LIMITS.timestamp),
      revision,
    };
    if (tierlist.id === '') fail('tierlist.id: empty');
    return tierlist;
  });
}

export type StoredTierlistRecord = StoredRecord<'tierlist', Tierlist>;

export type TierlistRepository = RecordRepository<Tierlist, StoredTierlistRecord>;

export const toStoredTierlistRecord = recordReader<'tierlist', Tierlist>(
  'tierlist',
  parseStoredTierlist,
);
export const prepareTierlistSave = recordSaver<'tierlist', Tierlist>(
  'tierlist',
  parseStoredTierlist,
);

/** Implementação em memória (testes). */
export class MemoryTierlistRepository extends MemoryRecordRepository<
  Tierlist,
  StoredTierlistRecord
> {
  constructor(initial?: Iterable<readonly [string, unknown]>) {
    super(toStoredTierlistRecord, prepareTierlistSave, initial);
  }
}
