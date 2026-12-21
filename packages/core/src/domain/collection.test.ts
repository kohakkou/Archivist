import { describe, expect, it } from 'bun:test';
import { addToBinder, createBinder, type Binder } from './binder';
import { addMissingToWantlist, deckOwnership, ownedCounts } from './collection';
import { createDeck, type Deck } from './deck';
import { addCard, setEdition } from './deck-ops';
import { addWant, countWantsOf, createWantlist } from './wantlist';

// IDs e nomes reais (packages/core/test/fixtures/catalog-cards.json).
const SPIRIT = { cardId: 'LMyKyVC2O9', name: 'Spirit of Fire' };
const SPIRIT_DOA = 'eslfpwkkbb';
const SPIRIT_ALC = 'gx83sfhvfi';
const SLIME = { cardId: 'm3zkl7lpvn', name: 'Slime Eruption' };
const SLIME_EDITION = 'edition-a';
const LOST = { cardId: 'egbscxwjbq', name: 'Lost in Thought' };
const NOW = '2026-12-21T00:00:00.000Z';

const binder = (id: string): Binder => createBinder({ id, name: id, now: NOW });
const wants = () => createWantlist({ id: 'w', name: 'Faltam', now: NOW });

/** Material: 1 Spirit. Main: 4 Slime, 3 Lost. Sideboard: 2 Slime. Maybeboard: 1 Lost. */
function sampleDeck(): Deck {
  let deck = createDeck({ id: 'd', name: 'Teste', format: 'STANDARD', now: NOW });
  deck = addCard(deck, 'material', SPIRIT);
  deck = addCard(deck, 'main', SLIME, 4);
  deck = addCard(deck, 'main', LOST, 3);
  deck = addCard(deck, 'sideboard', SLIME, 2);
  return addCard(deck, 'maybeboard', LOST, 1);
}

describe('ownedCounts', () => {
  it('soma binders, edições, acabamentos e condições', () => {
    let a = addToBinder(binder('a'), { ...SPIRIT, editionId: SPIRIT_DOA }, 1);
    a = addToBinder(a, { ...SPIRIT, editionId: SPIRIT_ALC, finish: 'foil' }, 2);
    const b = addToBinder(binder('b'), { ...SPIRIT, editionId: SPIRIT_ALC, condition: 'LP' }, 3);
    expect([...ownedCounts([a, b])]).toEqual([[SPIRIT.cardId, 6]]);
  });
});

describe('deckOwnership', () => {
  it('sem coleção, falta tudo nas zonas oficiais; Maybeboard fora dos totais', () => {
    const result = deckOwnership(sampleDeck(), new Map());
    expect(result).toMatchObject({ needed: 10, missing: 10 });
    expect(result.missingByZone).toMatchObject({ main: 7, sideboard: 2, maybeboard: 1 });
    expect(result.byCard.get(LOST.cardId)).toMatchObject({ needed: 3, missing: 3 });
  });

  it('vale qualquer edição: a escolhida no deck não importa', () => {
    const deck = setEdition(sampleDeck(), 'material', SPIRIT.cardId, SPIRIT_DOA);
    const owned = ownedCounts([
      addToBinder(binder('a'), { ...SPIRIT, editionId: SPIRIT_ALC, finish: 'curio-foil' }),
    ]);
    expect(deckOwnership(deck, owned).byCard.get(SPIRIT.cardId)?.missing).toBe(0);
  });

  it('a mesma cópia não atende o Main e o Sideboard', () => {
    const result = deckOwnership(sampleDeck(), new Map([[SLIME.cardId, 5]]));
    expect(result.byCard.get(SLIME.cardId)).toEqual({
      ...SLIME,
      needed: 6,
      owned: 5,
      missing: 1,
    });
    expect(result.missingByZone).toMatchObject({ main: 3, sideboard: 1 });
  });

  it('cópias a mais não compensam outras cartas', () => {
    const result = deckOwnership(sampleDeck(), new Map([[SLIME.cardId, 99]]));
    expect(result.missing).toBe(4);
  });
});

describe('addMissingToWantlist', () => {
  const official = { zones: ['material', 'main', 'sideboard'], keepEditions: false } as const;

  it('pede só o que falta e repetir não muda nada', () => {
    const owned = new Map([[SLIME.cardId, 5]]);
    const first = addMissingToWantlist(wants(), sampleDeck(), owned, official);
    expect(first.added).toBe(5);
    expect(first.wantlist.entries.map((e) => [e.cardId, e.quantity])).toEqual([
      [SPIRIT.cardId, 1],
      [LOST.cardId, 3],
      [SLIME.cardId, 1],
    ]);
    const again = addMissingToWantlist(first.wantlist, sampleDeck(), owned, official);
    expect(again.added).toBe(0);
    expect(again.wantlist).toBe(first.wantlist);
  });

  it('desconta o que a wantlist já pede, em qualquer versão', () => {
    const list = addWant(wants(), { ...SLIME, editionId: SLIME_EDITION }, 5);
    const { wantlist } = addMissingToWantlist(list, sampleDeck(), new Map(), official);
    expect(countWantsOf(wantlist, SLIME.cardId)).toBe(6);
    expect(wantlist.entries.filter((e) => e.cardId === SLIME.cardId)).toHaveLength(2);
  });

  it('com as versões do deck, pede a edição escolhida', () => {
    const deck = setEdition(sampleDeck(), 'material', SPIRIT.cardId, SPIRIT_DOA);
    const { wantlist } = addMissingToWantlist(wants(), deck, new Map(), {
      zones: ['material'],
      keepEditions: true,
    });
    expect(wantlist.entries).toMatchObject([{ editionId: SPIRIT_DOA, quantity: 1 }]);
  });

  it('só o Sideboard: as cópias possuídas já foram para o Main', () => {
    const { added } = addMissingToWantlist(wants(), sampleDeck(), new Map([[SLIME.cardId, 4]]), {
      zones: ['sideboard'],
      keepEditions: false,
    });
    expect(added).toBe(2);
  });

  it('nada faltando devolve a mesma wantlist', () => {
    const list = wants();
    const owned = new Map([SPIRIT, SLIME, LOST].map((c) => [c.cardId, 9]));
    const result = addMissingToWantlist(list, sampleDeck(), owned, official);
    expect(result).toEqual({ wantlist: list, added: 0 });
  });
});
