import { createRecordEvents } from './record-events';

/** Avisos de alteração de wantlists entre abas (ver `record-events.ts`). */
export const { publish: publishWantlistEvent, subscribe: subscribeWantlistEvents } =
  createRecordEvents('ga-deckbuilder-wantlists');
