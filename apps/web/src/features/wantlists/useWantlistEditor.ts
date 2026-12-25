import { WantlistOperationError, touchWantlist, type Wantlist } from '@ga-deckbuilder/core';
import { createRecordEditor, type RecordEditor } from '../../lib/useRecordEditor';
import { publishWantlistEvent, subscribeWantlistEvents } from '../../persistence/wantlist-events';
import { wantlistRepository } from '../../services';
import { describeWantlistError } from '../../i18n/wantlist-errors';
import { wantlistHistory } from './wantlist-history';

export type WantlistEditor = RecordEditor<Wantlist>;

/** Edição de uma wantlist com salvamento automático (ver `lib/useRecordEditor.ts`). */
export const useWantlistEditor = createRecordEditor({
  repository: wantlistRepository,
  read: (record) => (record.kind === 'wantlist' ? record.wantlist : record.problem),
  publish: publishWantlistEvent,
  subscribe: subscribeWantlistEvents,
  touch: touchWantlist,
  history: wantlistHistory,
  describeError: describeWantlistError,
  isOperationError: (error) => error instanceof WantlistOperationError,
});
