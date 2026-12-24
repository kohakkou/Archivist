import { useI18n } from '../i18n/store';

/**
 * Botões de uma confirmação no próprio lugar (sem um segundo diálogo por cima do que já está
 * aberto). Quem usa mostra a pergunta e liga por `describedBy`. O foco começa em "Cancelar" e
 * Esc desiste sem fechar o diálogo em volta. Com `busy`, os botões seguem focáveis, sem efeito.
 */
export function InlineConfirm({
  confirmLabel,
  describedBy,
  busy = false,
  danger = false,
  onCancel,
  onConfirm,
}: {
  readonly confirmLabel: string;
  readonly describedBy: string;
  readonly busy?: boolean;
  readonly danger?: boolean;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}) {
  const { m } = useI18n();
  return (
    <div
      className="export-actions"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        if (!busy) onCancel();
      }}
    >
      <button
        type="button"
        className="button button--secondary"
        autoFocus
        aria-disabled={busy}
        onClick={() => {
          if (!busy) onCancel();
        }}
      >
        {m.common.cancel}
      </button>
      <button
        type="button"
        className={danger ? 'button button--danger' : 'button'}
        aria-describedby={describedBy}
        aria-disabled={busy}
        onClick={() => {
          if (!busy) onConfirm();
        }}
      >
        {confirmLabel}
      </button>
    </div>
  );
}
