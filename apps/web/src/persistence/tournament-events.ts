import { createRecordEvents } from './record-events';

/** Avisos de alteração de torneios entre abas (ver `record-events.ts`). */
export const { publish: publishTournamentEvent, subscribe: subscribeTournamentEvents } =
  createRecordEvents('ga-deckbuilder-tournaments');
