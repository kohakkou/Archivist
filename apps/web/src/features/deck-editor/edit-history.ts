import type { Deck } from '@ga-deckbuilder/core';
import { createHistoryOps } from '../../lib/edit-history';

/**
 * Desfazer/refazer do editor de deck (motor genérico em `lib/edit-history.ts`).
 * Guarda só o conteúdo editável do deck (nome, formato, cartas e notas):
 * versões salvas, favorito, pasta e tags não entram, para que desfazer uma
 * troca de carta não apague uma versão salva depois dela.
 */
export const deckHistory = createHistoryOps<Deck, 'name' | 'format' | 'zones' | 'notes'>([
  'name',
  'format',
  'zones',
  'notes',
]);
