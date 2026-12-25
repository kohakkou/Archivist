import { CARD_ID_PATTERN, RECORD_LIMITS } from './limits';
import {
  MemoryRecordRepository,
  recordReader,
  recordSaver,
  type RecordRepository,
  type StoredRecord,
} from './record-repository';
import {
  fail,
  isObject,
  readRecord,
  readRevision,
  str,
  type ParseResult,
  type Raw,
} from './stored-record';
import {
  DATE_PATTERN,
  TOURNAMENT_LIMITS,
  TOURNAMENT_SCHEMA_VERSION,
  type FirstGameStart,
  type GameScore,
  type RoundResult,
  type MatchType,
  type OpponentChampion,
  type RoundStage,
  type Tournament,
  type TournamentDeck,
  type TournamentList,
  type TournamentRound,
} from './tournament';

/**
 * Leitura segura e contrato de persistência dos torneios, no mesmo modelo de decks,
 * wantlists e tierlists: registros ilegíveis são preservados e mostrados como tal (nunca
 * apagados nem sobrescritos); cada gravação exige a revisão atual.
 */

export type ParseStoredTournamentResult = ParseResult<'tournament', Tournament>;

const LIMITS = RECORD_LIMITS.tournament;

/** Texto opcional: ausente vira `''` (campos opcionais podem faltar em registros antigos). */
function optional(raw: Raw, key: string, path: string, max: number): string {
  const value = typeof raw[key] === 'string' ? raw[key] : '';
  if (value.length > max) fail(`${path}.${key}: more than ${max} characters`);
  return value;
}

/** Id opcional de outro registro (deck de origem): texto curto ou `null`. */
function refId(value: unknown, path: string): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string' || value.length > LIMITS.refId) fail(`${path}: invalid`);
  return value;
}

function oneOf<T extends string>(raw: Raw, key: string, allowed: readonly T[], path: string): T {
  const value = raw[key];
  if (typeof value !== 'string' || !allowed.includes(value as T)) fail(`${path}.${key}: invalid`);
  return value as T;
}

function count(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 3)
    fail(`${path}: expected 0 to 3`);
  return value;
}

function parseGames(raw: unknown, path: string): GameScore | null {
  if (raw === null || raw === undefined) return null;
  if (!isObject(raw)) fail(`${path}: expected an object or null`);
  return {
    wins: count(raw['wins'], `${path}.wins`),
    losses: count(raw['losses'], `${path}.losses`),
    draws: count(raw['draws'], `${path}.draws`),
  };
}

function parseStart(raw: unknown, path: string): FirstGameStart | null {
  if (raw === null || raw === undefined) return null;
  if (!isObject(raw)) fail(`${path}: expected an object or null`);
  const decidedBy = oneOf(raw, 'decidedBy', ['random', 'standing'] as const, path);
  if (typeof raw['iStarted'] !== 'boolean') fail(`${path}.iStarted: expected true/false`);
  return { decidedBy, iStarted: raw['iStarted'] };
}

function parseChampion(raw: unknown, path: string): OpponentChampion | null {
  if (raw === null || raw === undefined) return null;
  if (!isObject(raw)) fail(`${path}: expected an object or null`);
  const cardId = raw['cardId'] ?? null;
  if (cardId !== null && (typeof cardId !== 'string' || !CARD_ID_PATTERN.test(cardId)))
    fail(`${path}.cardId: expected a card id or null`);
  const name = str(raw, 'name', path, LIMITS.championName);
  if (name.trim() === '') fail(`${path}.name: empty`);
  return { cardId, name };
}

function parseRound(raw: unknown, path: string): TournamentRound {
  if (!isObject(raw)) fail(`${path}: expected an object`);
  const id = str(raw, 'id', path, LIMITS.refId);
  if (id === '') fail(`${path}.id: empty`);
  return {
    id,
    label: optional(raw, 'label', path, LIMITS.roundLabel),
    stage: oneOf<RoundStage>(raw, 'stage', ['swiss', 'playoff'], path),
    opponentName: optional(raw, 'opponentName', path, LIMITS.opponentName),
    opponentChampion: parseChampion(raw['opponentChampion'], `${path}.opponentChampion`),
    opponentDeckName: optional(raw, 'opponentDeckName', path, LIMITS.opponentDeckName),
    matchType: oneOf<MatchType>(raw, 'matchType', ['bo1', 'bo3'], path),
    games: parseGames(raw['games'], `${path}.games`),
    firstGameStart: parseStart(raw['firstGameStart'], `${path}.firstGameStart`),
    result: oneOf<RoundResult>(raw, 'result', ['win', 'loss', 'draw', 'bye', 'noShow'], path),
    comment: optional(raw, 'comment', path, LIMITS.comment),
  };
}

function parseDeck(raw: unknown): TournamentDeck | null {
  if (raw === null || raw === undefined) return null;
  if (!isObject(raw)) fail('tournament.deck: expected an object or null');
  const deckId = refId(raw['deckId'], 'tournament.deck.deckId');
  const champion = raw['champion'] ?? null;
  if (champion !== null && (typeof champion !== 'string' || champion.length > LIMITS.championName))
    fail('tournament.deck.champion: invalid');
  return { deckId, name: optional(raw, 'name', 'tournament.deck', LIMITS.deckName), champion };
}

function parseList(raw: unknown): TournamentList | null {
  if (raw === null || raw === undefined) return null;
  if (!isObject(raw)) fail('tournament.list: expected an object or null');
  const path = 'tournament.list';
  if (raw['kind'] === 'decklist') {
    return {
      kind: 'decklist',
      code: str(raw, 'code', path, LIMITS.code),
      sourceDeckId: refId(raw['sourceDeckId'], `${path}.sourceDeckId`),
      savedAt: str(raw, 'savedAt', path, RECORD_LIMITS.timestamp),
    };
  }
  if (raw['kind'] === 'photo') {
    const positive = (key: string, max: number) => {
      const value = raw[key];
      if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0 || value > max)
        fail(`${path}.${key}: expected an integer from 1 to ${max}`);
      return value;
    };
    const photoId = str(raw, 'photoId', path, 64);
    if (!/^[\w-]{1,64}$/.test(photoId)) fail(`${path}.photoId: invalid`);
    return {
      kind: 'photo',
      photoId,
      mime: oneOf(raw, 'mime', ['image/webp', 'image/jpeg'] as const, path),
      width: positive('width', LIMITS.photoSide),
      height: positive('height', LIMITS.photoSide),
      bytes: positive('bytes', LIMITS.photoBytes),
      savedAt: str(raw, 'savedAt', path, RECORD_LIMITS.timestamp),
    };
  }
  fail(`${path}.kind: invalid`);
}

export function parseStoredTournament(value: unknown): ParseStoredTournamentResult {
  return readRecord('tournament', TOURNAMENT_SCHEMA_VERSION, value, (value, version) => {
    const revision = readRevision(value, 'tournament');
    const rawRounds = value['rounds'];
    if (!Array.isArray(rawRounds) || rawRounds.length > TOURNAMENT_LIMITS.rounds)
      fail(`tournament.rounds: expected up to ${TOURNAMENT_LIMITS.rounds} rounds`);
    const rounds = rawRounds.map((r, i) => parseRound(r, `tournament.rounds[${i}]`));
    if (new Set(rounds.map((r) => r.id)).size !== rounds.length)
      fail('tournament.rounds: repeated id');
    const playerCount = value['playerCount'] ?? null;
    if (
      playerCount !== null &&
      (typeof playerCount !== 'number' ||
        !Number.isInteger(playerCount) ||
        playerCount < 0 ||
        playerCount > LIMITS.playerCount)
    )
      fail('tournament.playerCount: invalid');

    const tournament: Tournament = {
      schemaVersion: TOURNAMENT_SCHEMA_VERSION,
      id: str(value, 'id', 'tournament', RECORD_LIMITS.idLength),
      name: str(value, 'name', 'tournament', LIMITS.name),
      date: str(value, 'date', 'tournament', 10),
      location: optional(value, 'location', 'tournament', LIMITS.location),
      format: str(value, 'format', 'tournament', RECORD_LIMITS.format),
      deck: parseDeck(value['deck']),
      list: parseList(value['list']),
      placement: optional(value, 'placement', 'tournament', LIMITS.placement),
      playerCount,
      notes: optional(value, 'notes', 'tournament', LIMITS.notes),
      rounds,
      // Versão 1 não tinha o campo: todo torneio começa aberto.
      finished: version >= 2 ? value['finished'] === true : false,
      createdAt: str(value, 'createdAt', 'tournament', RECORD_LIMITS.timestamp),
      updatedAt: str(value, 'updatedAt', 'tournament', RECORD_LIMITS.timestamp),
      revision,
    };
    if (tournament.id === '') fail('tournament.id: empty');
    if (!DATE_PATTERN.test(tournament.date)) fail('tournament.date: expected YYYY-MM-DD');
    return tournament;
  });
}

export type StoredTournamentRecord = StoredRecord<'tournament', Tournament>;

export type TournamentRepository = RecordRepository<Tournament, StoredTournamentRecord>;

export const toStoredTournamentRecord = recordReader<'tournament', Tournament>(
  'tournament',
  parseStoredTournament,
);
export const prepareTournamentSave = recordSaver<'tournament', Tournament>(
  'tournament',
  parseStoredTournament,
);

/** Implementação em memória (testes). */
export class MemoryTournamentRepository extends MemoryRecordRepository<
  Tournament,
  StoredTournamentRecord
> {
  constructor(initial?: Iterable<readonly [string, unknown]>) {
    super(toStoredTournamentRecord, prepareTournamentSave, initial);
  }
}
