import { Toast } from '../../ui/Toast';
import type { EditNotice } from './useDeckEditor';

interface EditNoticeToastProps {
  readonly notice: EditNotice | null;
  readonly canUndo: boolean;
  readonly onUndo: () => void;
  readonly onDismiss: () => void;
}

/**
 * Aviso breve após adicionar ou remover uma carta, com "Desfazer". Útil no
 * celular, onde a aba do deck fica oculta enquanto se busca cartas.
 */
export function EditNoticeToast({ notice, canUndo, onUndo, onDismiss }: EditNoticeToastProps) {
  const undo = () => {
    onUndo();
    onDismiss();
  };
  return (
    <Toast
      className="edit-toast-region"
      id={notice?.id}
      text={notice?.text}
      visibleMs={6000}
      onUndo={canUndo ? undo : undefined}
      onDismiss={onDismiss}
    />
  );
}
