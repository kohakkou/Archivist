import { createRecordEvents } from './record-events';

/** Avisos de alteração de decks entre abas (ver `record-events.ts`). */
export const { publish: publishDeckEvent, subscribe: subscribeDeckEvents } =
  createRecordEvents('ga-deckbuilder-decks');
