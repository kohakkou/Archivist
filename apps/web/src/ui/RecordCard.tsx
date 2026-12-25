import type { ReactNode } from 'react';
import { listCallNumber } from '../features/decks/call-number';
import { useI18n } from '../i18n/store';
import { BannerArt } from './BannerArt';
import { CopyIcon, PencilIcon, TrashIcon } from './icons';

/** Cartão de wantlist, binder ou tierlist nas listas: arte, nome, resumo, contagens e ações. */
export function RecordCard(props: {
  readonly kind: 'wantlist' | 'binder' | 'tierlist';
  readonly record: { readonly id: string; readonly name: string; readonly updatedAt: string };
  readonly href: string;
  readonly imageUrl: string | null;
  readonly badge?: string;
  readonly summary: string;
  /** Contagens, antes da data de alteração. */
  readonly children: ReactNode;
  readonly onRename: () => void;
  readonly onDuplicate: () => void;
  readonly onDelete: () => void;
}) {
  const { m, dateTime } = useI18n();
  const { record } = props;
  return (
    <li className="deck-card">
      <div className="deck-card__banner">
        <BannerArt imageUrl={props.imageUrl} />
        {props.badge && <span className="deck-card__format">{props.badge}</span>}
      </div>
      <div className="deck-card__body">
        <p className="catalog-card__call" aria-hidden="true">
          {listCallNumber(m.deckList.callCodes[props.kind], record.id, record.name)}
        </p>
        <a className="deck-card__name" href={props.href}>
          {record.name}
        </a>
        <p className="deck-card__champion small">{props.summary}</p>
        <div className="deck-card__meta">
          {props.children}
          <span className="muted small">{m.deckList.changed(dateTime(record.updatedAt))}</span>
        </div>
      </div>
      <div className="deck-card__actions">
        <button type="button" className="button button--ghost" onClick={props.onRename}>
          <PencilIcon />
          {m.deckList.rename}
        </button>
        <button type="button" className="button button--ghost" onClick={props.onDuplicate}>
          <CopyIcon />
          {m.deckList.duplicate}
        </button>
        <button
          type="button"
          className="button button--ghost button--danger-text"
          onClick={props.onDelete}
        >
          <TrashIcon />
          {m.common.delete}
        </button>
      </div>
    </li>
  );
}
