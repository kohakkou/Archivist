import { useMemo } from 'react';
import {
  deckOwnership,
  ownedCounts,
  type Deck,
  type DeckOwnership,
  type OwnedCounts,
} from '@ga-deckbuilder/core';
import { useBinderList } from './useBinderList';

/**
 * Cópias possuídas por carta, somando todos os binders legíveis. `null` enquanto
 * carrega, em caso de erro e para quem não tem nenhuma carta em binders: nesses
 * casos o app não fala de coleção (nunca "faltam 72" só porque não há binder).
 */
export function useOwnedCounts(): OwnedCounts | null {
  const { phase, records } = useBinderList();
  return useMemo(() => {
    if (phase !== 'ready') return null;
    const owned = ownedCounts(records.flatMap((r) => (r.kind === 'binder' ? [r.binder] : [])));
    return owned.size > 0 ? owned : null;
  }, [phase, records]);
}

/** O que a pessoa tem e o que falta de um deck; `null` sem coleção ou com o deck vazio. */
export function useDeckOwnership(deck: Deck, owned: OwnedCounts | null): DeckOwnership | null {
  const { zones } = deck;
  return useMemo(() => {
    const ownership = owned && deckOwnership({ zones }, owned);
    return ownership && ownership.needed > 0 ? ownership : null;
  }, [zones, owned]);
}
