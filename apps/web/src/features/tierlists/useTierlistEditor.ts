import {
  NameNotAllowedError,
  TierlistOperationError,
  touchTierlist,
  type Tierlist,
} from '@ga-deckbuilder/core';
import { createRecordEditor, type RecordEditor } from '../../lib/useRecordEditor';
import { publishTierlistEvent, subscribeTierlistEvents } from '../../persistence/tierlist-events';
import { tierlistRepository } from '../../services';
import { describeTierlistError } from './tierlist-actions';
import { tierlistHistory } from './tierlist-history';

export type TierlistEditor = RecordEditor<Tierlist>;

/** Edição de uma tierlist com salvamento automático (ver `lib/useRecordEditor.ts`). */
export const useTierlistEditor = createRecordEditor({
  repository: tierlistRepository,
  read: (record) => (record.kind === 'tierlist' ? record.tierlist : record.problem),
  publish: publishTierlistEvent,
  subscribe: subscribeTierlistEvents,
  touch: touchTierlist,
  history: tierlistHistory,
  describeError: describeTierlistError,
  isOperationError: (error) =>
    error instanceof TierlistOperationError || error instanceof NameNotAllowedError,
});
