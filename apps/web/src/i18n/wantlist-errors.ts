import {
  WANT_NOTE_MAX_LENGTH,
  WANT_QUANTITY_MAX,
  WANTLIST_NAME_MAX_LENGTH,
  WantlistOperationError,
} from '@ga-deckbuilder/core';
import { messages } from './store';
import { describeRepositoryError } from './repository-errors';

/**
 * Mensagem, no idioma atual, para um erro de operação ou gravação de wantlist.
 * Erros de armazenamento (`storage`) já vêm no idioma atual da persistência.
 */
export function describeWantlistError(error: unknown): string {
  const t = messages().wantlistErrors;
  if (error instanceof WantlistOperationError) {
    switch (error.code) {
      case 'invalid-name':
        return error.reason === 'too-long'
          ? t.nameTooLong(WANTLIST_NAME_MAX_LENGTH)
          : t.nameRequired;
      case 'invalid-note':
        return t.noteTooLong(WANT_NOTE_MAX_LENGTH);
      case 'invalid-quantity':
        return t.invalidQuantity(WANT_QUANTITY_MAX);
    }
  }
  return describeRepositoryError(error, t);
}
