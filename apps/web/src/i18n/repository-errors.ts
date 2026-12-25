import { DeckRepositoryError, NameNotAllowedError } from '@ga-deckbuilder/core';
import { messages } from './store';

/** Parte comum das mensagens de erro de gravação (decks, wantlists, binders e tierlists). */
export function describeRepositoryError(
  error: unknown,
  t: Record<'deletedElsewhere' | 'changedElsewhere' | 'notWritable', string>,
): string {
  if (error instanceof NameNotAllowedError) return messages().names.notAllowed[error.field];
  if (error instanceof DeckRepositoryError) {
    switch (error.kind) {
      case 'conflict':
        return error.reason === 'deleted' ? t.deletedElsewhere : t.changedElsewhere;
      case 'not-writable':
        return t.notWritable;
      case 'storage':
        return error.message;
    }
  }
  if (error instanceof Error) return error.message;
  return messages().common.unexpectedError;
}
