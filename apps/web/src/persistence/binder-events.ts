import { createRecordEvents } from './record-events';

/** Avisos de alteração de binders entre abas (ver `record-events.ts`). */
export const { publish: publishBinderEvent, subscribe: subscribeBinderEvents } =
  createRecordEvents('ga-deckbuilder-binders');
