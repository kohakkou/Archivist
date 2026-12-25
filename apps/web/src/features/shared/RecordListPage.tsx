import type { ReactNode } from 'react';
import { useAccount } from '../../account/account';
import { useI18n } from '../../i18n/store';
import type { RecordListState } from '../../lib/useRecordList';
import { BrandMark } from '../../ui/BrandMark';
import { ReportProblemButton } from '../feedback/ReportProblemButton';
import { ErrorAlert } from '../../ui/ErrorAlert';

type Text =
  'title' | 'intro' | 'introSynced' | 'loading' | 'emptyTitle' | 'emptyText' | 'createHint';

/** Tela de uma lista de registros: cabeçalho, erros, convite da lista vazia e os cartões. */
export function RecordListPage({
  titleId,
  texts: t,
  newLabel,
  list,
  empty,
  actionError,
  onCreate,
  options,
  hint,
  children,
}: {
  readonly titleId: string;
  readonly texts: Readonly<Record<Text, string>>;
  readonly newLabel: string;
  readonly list: RecordListState<unknown> & { refresh: () => void };
  readonly empty: boolean;
  readonly actionError: string | null;
  readonly onCreate: () => void;
  /** Outros caminhos no convite da lista vazia, além de criar. */
  readonly options?: ReactNode;
  readonly hint?: ReactNode;
  readonly children: ReactNode;
}) {
  const { m } = useI18n();
  const signedIn = useAccount().status === 'signed-in';
  const isEmpty = list.phase === 'ready' && empty;
  return (
    <section className="deck-list" aria-labelledby={titleId}>
      <div className="page-header">
        <h2 id={titleId}>{t.title}</h2>
        {/* Lista vazia: o convite do centro já cria a primeira (sem dois botões iguais). */}
        {!isEmpty && (
          <div className="page-header__actions">
            <button type="button" className="button" onClick={onCreate}>
              {newLabel}
            </button>
          </div>
        )}
      </div>
      <p className="muted small">{signedIn ? t.introSynced : t.intro}</p>

      <ErrorAlert message={actionError} />
      {list.phase === 'loading' && <p className="muted">{t.loading}</p>}
      {list.phase === 'error' && (
        <div className="alert alert--error" role="alert">
          <p>{list.message}</p>
          <button type="button" className="button button--secondary" onClick={list.refresh}>
            {m.common.retry}
          </button>
          <ReportProblemButton />
        </div>
      )}
      {isEmpty && (
        <div className="welcome">
          <BrandMark className="welcome__mark" />
          <h3 className="welcome__title">{t.emptyTitle}</h3>
          <p className="muted">{t.emptyText}</p>
          <div className="welcome__options">
            <button type="button" className="welcome__option" onClick={onCreate}>
              <span className="welcome__option-title">{newLabel}</span>
              <span className="muted small">{t.createHint}</span>
            </button>
            {options}
          </div>
          {hint}
        </div>
      )}
      {children}
    </section>
  );
}
