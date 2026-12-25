import { useId, useState, type FormEvent, type ReactNode } from 'react';
import type { Messages } from '../i18n/en';
import { useI18n } from '../i18n/store';
import { ErrorAlert } from './ErrorAlert';

/** Onde a carta entrou: `href` só quando o registro não é o que já está aberto. */
export interface AddedTo {
  readonly name: string;
  readonly href: string | null;
}

/** Formulário "Adicionar a…" do detalhe da carta (wantlist e binder): quantidade, nota e envio. */
export function AddToRecordForm({
  className,
  texts,
  cardName,
  fixed,
  initialQuantity = 1,
  maxQuantity,
  noteMaxLength,
  refusal,
  onAdd,
  describeError,
  children,
}: {
  readonly className: string;
  readonly texts: 'wantAdd' | 'binderAdd';
  readonly cardName: string;
  /** O registro aberto no editor é o destino (sem seletor). */
  readonly fixed: boolean;
  readonly initialQuantity?: number;
  readonly maxQuantity: number;
  readonly noteMaxLength: number;
  /** Por que o registro aberto recusou a carta (o aviso do editor fica atrás do diálogo). */
  readonly refusal: string | null;
  /** Grava; `null` = nada a anunciar (ou, no registro aberto, recusado). */
  readonly onAdd: (quantity: number, note: string) => Promise<AddedTo | null>;
  readonly describeError: (error: unknown) => string;
  /** Campos próprios (destino, versão, acabamento…). */
  readonly children: ReactNode;
}) {
  const t: Messages['wantAdd'] | Messages['binderAdd'] = useI18n().m[texts];
  const [quantity, setQuantity] = useState(initialQuantity);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refused, setRefused] = useState(false);
  const [added, setAdded] = useState<{ text: string; href: string | null } | null>(null);
  const ids = { quantity: useId(), note: useId() };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setAdded(null);
    setError(null);
    setRefused(false);
    setBusy(true);
    try {
      const to = await onAdd(quantity, note);
      if (to) setAdded({ text: t.added(quantity, cardName, to.name), href: to.href });
      else setRefused(true);
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy(false);
    }
  };

  const problem = error ?? (refused ? refusal : null);
  return (
    <form className={className} onSubmit={(e) => void submit(e)} aria-label={t.formLabel}>
      {children}
      <div className="want-add__row">
        <div className="field want-add__qty">
          <label className="field__label" htmlFor={ids.quantity}>
            {t.quantity}
          </label>
          <input
            id={ids.quantity}
            type="number"
            inputMode="numeric"
            min={1}
            max={maxQuantity}
            value={quantity}
            onChange={(e) => {
              const n = Math.trunc(Number(e.target.value));
              setQuantity(Number.isFinite(n) ? Math.min(maxQuantity, Math.max(1, n)) : 1);
            }}
          />
        </div>
        <div className="field field--grow">
          <label className="field__label" htmlFor={ids.note}>
            {t.note}
          </label>
          <input
            id={ids.note}
            type="text"
            value={note}
            maxLength={noteMaxLength}
            placeholder={t.notePlaceholder}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </div>
      <div className="want-add__actions">
        <button type="submit" className="button" disabled={busy}>
          {fixed ? t.submitFixed : t.submit}
        </button>
        <span className="small" role="status">
          {added && (
            <>
              {added.text}{' '}
              {added.href && (
                <a className="button button--ghost button--compact" href={added.href}>
                  {t.open}
                </a>
              )}
            </>
          )}
        </span>
      </div>
      <ErrorAlert message={problem} small />
    </form>
  );
}
