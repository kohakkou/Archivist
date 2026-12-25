import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DeckOperationError,
  DeckOrganizeError,
  touchDeck,
  type Deck,
  type DeckId,
} from '@ga-deckbuilder/core';
import { describeDeckError } from '../../i18n/deck-errors';
import { createRecordEditor, type RecordEditor } from '../../lib/useRecordEditor';
import { publishDeckEvent, subscribeDeckEvents } from '../../persistence/deck-events';
import { deckRepository } from '../../services';
import { deckHistory } from './edit-history';

export interface ApplyOptions {
  /** `false` para ajustes automáticos que não devem entrar no desfazer. Padrão: `true`. */
  readonly record?: boolean;
  /** Aviso breve mostrado se a operação mudar o deck (ex.: "X adicionada ao Main Deck"). */
  readonly notice?: string;
}

/** Aviso breve com a opção de desfazer; `id` muda a cada aviso para reiniciar o tempo. */
export interface EditNotice {
  readonly id: number;
  readonly text: string;
}

export interface DeckEditor extends RecordEditor<Deck> {
  readonly apply: (operation: (deck: Deck) => Deck, options?: ApplyOptions) => boolean;
  readonly notice: EditNotice | null;
  readonly dismissNotice: () => void;
}

const useDeckRecord = createRecordEditor({
  repository: deckRepository,
  read: (record) => (record.kind === 'deck' ? record.deck : record.problem),
  publish: publishDeckEvent,
  subscribe: subscribeDeckEvents,
  touch: touchDeck,
  history: deckHistory,
  describeError: describeDeckError,
  isOperationError: (error) =>
    error instanceof DeckOperationError || error instanceof DeckOrganizeError,
});

/** Edição de um deck (ver `lib/useRecordEditor.ts`), com o aviso breve depois de cada mudança. */
export function useDeckEditor(id: DeckId): DeckEditor {
  const editor = useDeckRecord(id);
  const { apply: applyRecord, undo: undoRecord, redo: redoRecord } = editor;
  const [notice, setNotice] = useState<EditNotice | null>(null);
  const noticeId = useRef(0);
  const dismissNotice = useCallback(() => setNotice(null), []);

  // Ao recarregar (outra aba, conflito), o aviso antigo não vale mais.
  const loading = editor.state.phase === 'loading';
  useEffect(() => {
    if (loading) setNotice(null);
  }, [loading]);

  const apply = useCallback(
    (operation: (deck: Deck) => Deck, options: ApplyOptions = {}): boolean => {
      const changed = applyRecord(operation, options);
      if (changed && options.notice) setNotice({ id: ++noticeId.current, text: options.notice });
      return changed;
    },
    [applyRecord],
  );
  const step = useCallback((move: () => boolean): boolean => {
    const moved = move();
    if (moved) setNotice(null);
    return moved;
  }, []);
  const undo = useCallback(() => step(undoRecord), [step, undoRecord]);
  const redo = useCallback(() => step(redoRecord), [step, redoRecord]);

  return { ...editor, apply, undo, redo, notice, dismissNotice };
}
