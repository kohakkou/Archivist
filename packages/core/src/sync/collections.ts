import type { Deck } from '../domain/deck';
import type { DeckRepository } from '../domain/deck-repository';
import { parseStoredDeck } from '../domain/deck-schema';
import type { Wantlist } from '../domain/wantlist';
import type { WantlistRepository } from '../domain/wantlist-repository';
import { parseStoredWantlist } from '../domain/wantlist-repository';
import type { Tierlist } from '../domain/tierlist';
import { parseStoredTierlist, type TierlistRepository } from '../domain/tierlist-repository';
import type { Tournament } from '../domain/tournament';
import { parseStoredTournament, type TournamentRepository } from '../domain/tournament-repository';
import type { Binder } from '../domain/binder';
import { parseStoredBinder, type BinderRepository } from '../domain/binder-repository';
import type { LocalSyncRecord, SyncChange, SyncCollection, SyncKind, SyncValue } from './sync';

type Changed = (change: SyncChange) => void;

interface Repository<T, R> {
  list(): Promise<readonly R[]>;
  get(id: string): Promise<R | null>;
  save(value: T, expectedRevision: number | null): Promise<T>;
  delete(id: string): Promise<void>;
}

/** O que os cinco tipos têm em comum: `read` separa o registro válido do ilegível. */
function syncCollection<T extends SyncValue, R>(
  kind: SyncKind,
  repo: Repository<T, R>,
  read: (record: R) => LocalSyncRecord<T>,
  parse: (data: unknown) => T | null,
  changed: Changed = () => undefined,
): SyncCollection<T> {
  return {
    kind,
    list: async () => (await repo.list()).map(read),
    save: (value, expectedRevision) => repo.save(value, expectedRevision),
    async delete(id, expectedRevision) {
      const record = await repo.get(id);
      const current = record && read(record);
      if (!current?.ok || current.value.revision !== expectedRevision) return false;
      await repo.delete(id);
      return true;
    },
    parse,
    changed,
  };
}

/** Decks locais vistos pela sincronização (usa o mesmo repositório da interface). */
export function deckSyncCollection(repo: DeckRepository, changed?: Changed): SyncCollection<Deck> {
  return syncCollection(
    'deck',
    repo,
    (r) => (r.kind === 'deck' ? { ok: true, value: r.deck } : { ok: false, id: r.id }),
    (data) => {
      const result = parseStoredDeck(data);
      return result.ok ? result.deck : null;
    },
    changed,
  );
}

/** Wantlists locais vistas pela sincronização. */
export function wantlistSyncCollection(
  repo: WantlistRepository,
  changed?: Changed,
): SyncCollection<Wantlist> {
  return syncCollection(
    'wantlist',
    repo,
    (r) => (r.kind === 'wantlist' ? { ok: true, value: r.wantlist } : { ok: false, id: r.id }),
    (data) => {
      const result = parseStoredWantlist(data);
      return result.ok ? result.wantlist : null;
    },
    changed,
  );
}

/** Tierlists locais vistas pela sincronização. */
export function tierlistSyncCollection(
  repo: TierlistRepository,
  changed?: Changed,
): SyncCollection<Tierlist> {
  return syncCollection(
    'tierlist',
    repo,
    (r) => (r.kind === 'tierlist' ? { ok: true, value: r.tierlist } : { ok: false, id: r.id }),
    (data) => {
      const result = parseStoredTierlist(data);
      return result.ok ? result.tierlist : null;
    },
    changed,
  );
}

/**
 * Torneios locais vistos pela sincronização (spec 09 §9). A foto da lista não vai no
 * registro: só os metadados; o arquivo segue pelo Storage (`account/tournament-photos.ts`).
 */
export function tournamentSyncCollection(
  repo: TournamentRepository,
  changed?: Changed,
): SyncCollection<Tournament> {
  return syncCollection(
    'tournament',
    repo,
    (r) => (r.kind === 'tournament' ? { ok: true, value: r.tournament } : { ok: false, id: r.id }),
    (data) => {
      const result = parseStoredTournament(data);
      return result.ok ? result.tournament : null;
    },
    changed,
  );
}

/** Binders locais vistos pela sincronização (spec 12; sem arquivos externos). */
export function binderSyncCollection(
  repo: BinderRepository,
  changed?: Changed,
): SyncCollection<Binder> {
  return syncCollection(
    'binder',
    repo,
    (r) => (r.kind === 'binder' ? { ok: true, value: r.binder } : { ok: false, id: r.id }),
    (data) => {
      const result = parseStoredBinder(data);
      return result.ok ? result.binder : null;
    },
    changed,
  );
}
