import type { ReactNode } from 'react';
import { ReportProblemButton } from '../feedback/ReportProblemButton';
import { useI18n } from '../../i18n/store';
import type { RecordEditorState } from '../../lib/useRecordEditor';

type Text =
  | 'opening'
  | 'notFound'
  | 'notFoundDetail'
  | 'deleted'
  | 'deletedDetail'
  | 'unreadable'
  | 'openError'
  | 'back';

/** O que o editor mostra enquanto o registro não está aberto (ou não pode ser). */
export function EditorStatePanel({
  state,
  texts: t,
  backHref,
  onRetry,
  children,
}: {
  readonly state: Exclude<RecordEditorState<unknown>, { readonly phase: 'ready' }>;
  readonly texts: Readonly<Record<Text, string>>;
  readonly backHref: string;
  readonly onRetry: () => void;
  readonly children?: ReactNode;
}) {
  const { m } = useI18n();
  const message = 'message' in state ? state.message : null;
  const [title, detail] = {
    loading: [t.opening, null],
    'not-found': [t.notFound, t.notFoundDetail],
    deleted: [t.deleted, t.deletedDetail],
    unreadable: [t.unreadable, message],
    error: [t.openError, message],
  }[state.phase];
  return (
    <section className="panel" aria-busy={state.phase === 'loading'}>
      <h2>{title}</h2>
      {detail && <p className="muted">{detail}</p>}
      {children}
      {state.phase === 'error' && (
        <button type="button" className="button" onClick={onRetry}>
          {m.common.retry}
        </button>
      )}
      {(state.phase === 'error' || state.phase === 'unreadable') && <ReportProblemButton />}
      {state.phase !== 'loading' && (
        <a className="button button--secondary" href={backHref}>
          {t.back}
        </a>
      )}
    </section>
  );
}
