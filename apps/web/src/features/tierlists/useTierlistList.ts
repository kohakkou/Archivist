import { messages } from '../../i18n/store';
import { createRecordList } from '../../lib/useRecordList';
import { subscribeTierlistEvents } from '../../persistence/tierlist-events';
import { tierlistRepository } from '../../services';

/** Tierlists salvas, das mais recentes para as mais antigas; atualiza com outras abas. */
export const useTierlistList = createRecordList({
  repository: tierlistRepository,
  subscribe: subscribeTierlistEvents,
  sortKey: (record) => (record.kind === 'tierlist' ? record.tierlist.updatedAt : ''),
  loadError: () => messages().tierlists.loadError,
});
