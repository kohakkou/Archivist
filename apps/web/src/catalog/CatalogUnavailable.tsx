import { ReportProblemButton } from '../features/feedback/ReportProblemButton';
import { useI18n } from '../i18n/store';
import { useCatalogContext } from './CatalogContext';

/** Telas que só abrem com o catálogo: ele não carregou, com o motivo e "Tentar novamente". */
export function CatalogUnavailable() {
  const { message, reload } = useCatalogContext();
  const { m } = useI18n();
  return (
    <div className="panel" role="alert">
      <h2>{m.catalogStatus.unavailable}</h2>
      {message && <p className="muted">{message}</p>}
      <button type="button" className="button" onClick={reload}>
        {m.common.retry}
      </button>
      <ReportProblemButton />
    </div>
  );
}
