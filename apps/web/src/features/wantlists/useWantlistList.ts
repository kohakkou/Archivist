import { messages } from '../../i18n/store';
import { createRecordList } from '../../lib/useRecordList';
import { subscribeWantlistEvents } from '../../persistence/wantlist-events';
import { wantlistRepository } from '../../services';

/** Wantlists salvas, das mais recentes para as mais antigas; atualiza com outras abas. */
export const useWantlistList = createRecordList({
  repository: wantlistRepository,
  subscribe: subscribeWantlistEvents,
  sortKey: (record) => (record.kind === 'wantlist' ? record.wantlist.updatedAt : ''),
  loadError: () => messages().wantlists.loadError,
});
