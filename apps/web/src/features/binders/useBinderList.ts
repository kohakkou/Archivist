import { messages } from '../../i18n/store';
import { createRecordList } from '../../lib/useRecordList';
import { subscribeBinderEvents } from '../../persistence/binder-events';
import { binderRepository } from '../../services';

/** Binders salvos, dos mais recentes para os mais antigos; atualiza com outras abas. */
export const useBinderList = createRecordList({
  repository: binderRepository,
  subscribe: subscribeBinderEvents,
  sortKey: (record) => (record.kind === 'binder' ? record.binder.updatedAt : ''),
  loadError: () => messages().binders.loadError,
});
