import { BinderOperationError, touchBinder, type Binder } from '@ga-deckbuilder/core';
import { createRecordEditor, type RecordEditor } from '../../lib/useRecordEditor';
import { publishBinderEvent, subscribeBinderEvents } from '../../persistence/binder-events';
import { binderRepository } from '../../services';
import { describeBinderError } from '../../i18n/binder-errors';
import { binderHistory } from './binder-history';

export type BinderEditor = RecordEditor<Binder>;

/** Edição de um binder com salvamento automático (ver `lib/useRecordEditor.ts`). */
export const useBinderEditor = createRecordEditor({
  repository: binderRepository,
  read: (record) => (record.kind === 'binder' ? record.binder : record.problem),
  publish: publishBinderEvent,
  subscribe: subscribeBinderEvents,
  touch: touchBinder,
  history: binderHistory,
  describeError: describeBinderError,
  isOperationError: (error) => error instanceof BinderOperationError,
});
