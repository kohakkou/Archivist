import type { Binder } from '@ga-deckbuilder/core';
import { createHistoryOps } from '../../lib/edit-history';

/**
 * Desfazer/refazer do editor de binder (motor em `lib/edit-history.ts`):
 * nome, cartas (quantidade, edição, acabamento, condição, observação) e notas.
 */
export const binderHistory = createHistoryOps<Binder, 'name' | 'entries' | 'notes'>([
  'name',
  'entries',
  'notes',
]);
