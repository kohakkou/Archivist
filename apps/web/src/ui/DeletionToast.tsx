import { useEffect } from 'react';
import { subscribeBinderEvents } from '../persistence/binder-events';
import { subscribeDeckEvents } from '../persistence/deck-events';
import { subscribeTierlistEvents } from '../persistence/tierlist-events';
import { subscribeTournamentEvents } from '../persistence/tournament-events';
import { subscribeWantlistEvents } from '../persistence/wantlist-events';
import {
  commitDeletion,
  dismissDeletionFailure,
  showSavedAgain,
  undoDeletion,
  useDeletionState,
} from './pending-deletion';
import { Toast } from './Toast';

const SUBSCRIBE_ALL = [
  subscribeDeckEvents,
  subscribeWantlistEvents,
  subscribeTierlistEvents,
  subscribeTournamentEvents,
  subscribeBinderEvents,
];

/**
 * Aviso de exclusão com "Desfazer" (decks, wantlists, tierlists; `ui/pending-deletion.ts`).
 * Mesmo visual e posição do aviso de "Desfazer" do editor. Quando o tempo acaba ou a pessoa
 * fecha o aviso, a exclusão é gravada. Se a gravação falhar, o item volta e o aviso explica.
 * Um item apagado que é gravado de novo volta para as listas.
 */
export function DeletionToast() {
  const { pending, failure } = useDeletionState();
  const notice = pending ?? failure;

  useEffect(() => {
    const stops = SUBSCRIBE_ALL.map((subscribe) =>
      subscribe((event) => {
        if (event.type === 'saved') showSavedAgain(event.id);
      }),
    );
    return () => stops.forEach((stop) => stop());
  }, []);

  return (
    <Toast
      className="deletion-toast-region"
      id={notice?.key}
      text={notice?.text}
      visibleMs={8000}
      onUndo={pending ? undoDeletion : undefined}
      onDismiss={pending ? commitDeletion : dismissDeletionFailure}
    />
  );
}
