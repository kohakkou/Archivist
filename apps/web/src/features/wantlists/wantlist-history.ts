import type { Wantlist } from '@ga-deckbuilder/core';
import { createHistoryOps } from '../../lib/edit-history';

/**
 * Desfazer/refazer do editor de wantlist (motor em `lib/edit-history.ts`):
 * nome, cartas pedidas (quantidade, versão, observação) e notas.
 */
export const wantlistHistory = createHistoryOps<Wantlist, 'name' | 'entries' | 'notes'>([
  'name',
  'entries',
  'notes',
]);
