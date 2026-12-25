import type { StoredDeckProblem } from '@ga-deckbuilder/core';
import { useI18n } from '../i18n/store';
import { TrashIcon } from './icons';

/** Registro salvo que esta versão não consegue ler: por que, e a opção de excluir. */
export function UnreadableCard({
  record,
  title,
  onDelete,
}: {
  readonly record: { readonly problem: StoredDeckProblem; readonly message: string };
  readonly title: string;
  readonly onDelete: () => void;
}) {
  const { m } = useI18n();
  return (
    <li className="deck-card deck-card--unreadable">
      <div className="deck-card__body">
        <p className="deck-card__name">{title}</p>
        <p className="small">
          {record.problem === 'future-version' ? m.deckList.futureVersion : m.deckList.corrupted}
        </p>
        <p className="muted small">{record.message}</p>
      </div>
      <div className="deck-card__actions">
        <button
          type="button"
          className="button button--ghost button--danger-text"
          onClick={onDelete}
        >
          <TrashIcon />
          {m.common.delete}
        </button>
      </div>
    </li>
  );
}
