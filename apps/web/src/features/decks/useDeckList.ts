import { messages } from '../../i18n/store';
import { createRecordList } from '../../lib/useRecordList';
import { subscribeDeckEvents } from '../../persistence/deck-events';
import { deckRepository } from '../../services';

/** Decks salvos: favoritos primeiro, depois os mais recentes; atualiza com outras abas. */
export const useDeckList = createRecordList({
  repository: deckRepository,
  subscribe: subscribeDeckEvents,
  sortKey: (record) =>
    record.kind === 'deck' ? `${Number(record.deck.favorite)}${record.deck.updatedAt}` : '',
  loadError: () => messages().deckList.loadError,
});
