import { createRecordEvents } from './record-events';

/** Avisos de alteração de tierlists entre abas (ver `record-events.ts`). */
export const { publish: publishTierlistEvent, subscribe: subscribeTierlistEvents } =
  createRecordEvents('ga-deckbuilder-tierlists');
