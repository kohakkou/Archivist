import type { Binder } from './binder';
import type { CardId, EditionId } from './card';
import type { Deck } from './deck';
import { addWant, countWantsOf, type AddDeckToWantlistOptions, type Wantlist } from './wantlist';
import { ZONE_IDS, ZONES, type ZoneId } from './zones';

/**
 * Coleção × deck × wantlist: quantas cópias de um deck a pessoa já tem, somando
 * todos os binders, e quais faltam.
 *
 * - "Ter" vale em **qualquer edição**, acabamento e condição (decisão do
 *   mantenedor, 2026-12-21): o deck aceita qualquer impressão da carta.
 * - Uma cópia atende uma zona só: quem tem 4 e usa 4 no Main e 2 no Sideboard
 *   está sem 2. As cópias cobrem as zonas em `COVERAGE_ORDER`.
 * - Cada deck é contado sozinho: não há reserva de cópias entre decks.
 * - Tokens e Maybeboard não entram nos totais (não são zonas oficiais), mas o
 *   que falta neles fica em `missingByZone`, para quem pedir essas zonas.
 */

/** Cópias possuídas por carta. */
export type OwnedCounts = ReadonlyMap<CardId, number>;

/** Ordem em que as cópias possuídas cobrem as zonas: as pessoais por último. */
const COVERAGE_ORDER: readonly ZoneId[] = [
  'material',
  'main',
  'pantheon',
  'song',
  'sideboard',
  'tokens',
  'maybeboard',
];

export function ownedCounts(binders: readonly Pick<Binder, 'entries'>[]): OwnedCounts {
  const owned = new Map<CardId, number>();
  for (const binder of binders) {
    for (const { cardId, quantity } of binder.entries) {
      owned.set(cardId, (owned.get(cardId) ?? 0) + quantity);
    }
  }
  return owned;
}

interface MissingPiece {
  readonly zone: ZoneId;
  readonly cardId: CardId;
  readonly editionId: EditionId | null;
  readonly name: string;
  readonly needed: number;
  readonly missing: number;
}

/** Cada entrada do deck com o que falta nela, depois de distribuir as cópias possuídas. */
function allocate(deck: Pick<Deck, 'zones'>, owned: OwnedCounts): readonly MissingPiece[] {
  const left = new Map(owned);
  return COVERAGE_ORDER.flatMap((zone) =>
    deck.zones[zone].map((entry) => {
      const available = left.get(entry.cardId) ?? 0;
      const used = Math.min(available, entry.quantity);
      left.set(entry.cardId, available - used);
      return {
        zone,
        cardId: entry.cardId,
        editionId: entry.editionId,
        name: entry.nameSnapshot,
        needed: entry.quantity,
        missing: entry.quantity - used,
      };
    }),
  );
}

export interface CardOwnership {
  readonly cardId: CardId;
  readonly name: string;
  /** Cópias pedidas pelas zonas oficiais do deck. */
  readonly needed: number;
  /** Cópias possuídas, em qualquer edição (pode passar de `needed`). */
  readonly owned: number;
  readonly missing: number;
}

export interface DeckOwnership {
  /** Uma linha por carta das zonas oficiais, na ordem do deck. */
  readonly cards: readonly CardOwnership[];
  readonly byCard: ReadonlyMap<CardId, CardOwnership>;
  readonly needed: number;
  readonly missing: number;
  readonly missingByZone: Readonly<Record<ZoneId, number>>;
}

export function deckOwnership(deck: Pick<Deck, 'zones'>, owned: OwnedCounts): DeckOwnership {
  const byCard = new Map<CardId, CardOwnership>();
  const missingByZone = Object.fromEntries(ZONE_IDS.map((zone) => [zone, 0])) as Record<
    ZoneId,
    number
  >;
  let needed = 0;
  let missing = 0;
  for (const piece of allocate(deck, owned)) {
    missingByZone[piece.zone] += piece.missing;
    if (!ZONES[piece.zone].official) continue;
    needed += piece.needed;
    missing += piece.missing;
    const current = byCard.get(piece.cardId);
    byCard.set(piece.cardId, {
      cardId: piece.cardId,
      name: piece.name,
      needed: (current?.needed ?? 0) + piece.needed,
      owned: owned.get(piece.cardId) ?? 0,
      missing: (current?.missing ?? 0) + piece.missing,
    });
  }
  return { cards: [...byCard.values()], byCard, needed, missing, missingByZone };
}

export interface AddMissingToWantlistResult {
  readonly wantlist: Wantlist;
  /** Cópias acrescentadas. */
  readonly added: number;
}

/**
 * Leva para a wantlist só as cópias que faltam nas zonas escolhidas. O que a
 * wantlist já pede da carta, em qualquer versão, é descontado: repetir o envio
 * não muda nada.
 */
export function addMissingToWantlist(
  wantlist: Wantlist,
  deck: Pick<Deck, 'zones'>,
  owned: OwnedCounts,
  { zones, keepEditions }: AddDeckToWantlistOptions,
): AddMissingToWantlistResult {
  const wanted = new Map<CardId, number>();
  let next = wantlist;
  for (const piece of allocate(deck, owned)) {
    if (piece.missing === 0 || !zones.includes(piece.zone)) continue;
    const already = wanted.get(piece.cardId) ?? countWantsOf(wantlist, piece.cardId);
    const quantity = Math.max(0, piece.missing - already);
    wanted.set(piece.cardId, Math.max(0, already - piece.missing));
    if (quantity === 0) continue;
    next = addWant(
      next,
      {
        cardId: piece.cardId,
        name: piece.name,
        editionId: keepEditions ? piece.editionId : null,
      },
      quantity,
    );
  }
  const total = (w: Wantlist) => w.entries.reduce((sum, e) => sum + e.quantity, 0);
  return { wantlist: next, added: total(next) - total(wantlist) };
}
