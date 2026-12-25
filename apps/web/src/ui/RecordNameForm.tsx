import { useId, useState, type FormEvent } from 'react';
import type { NameField } from '@ga-deckbuilder/core';
import { useI18n } from '../i18n/store';
import { NameProblem, useNameProblem } from './NameProblem';
import { ErrorAlert } from './ErrorAlert';

/** Criar ou renomear um registro. Com `placeholder`, o campo pode ficar vazio. */
export function RecordNameForm(props: {
  readonly field: NameField;
  readonly maxLength: number;
  readonly describeError: (error: unknown) => string;
  readonly initial: string;
  readonly placeholder?: string;
  readonly submitLabel: string;
  readonly onCancel: () => void;
  readonly onSubmit: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState(props.initial);
  const [error, setError] = useState<string | null>(null);
  const problemId = useId();
  const problem = useNameProblem(name, props.field, props.initial);
  const [busy, setBusy] = useState(false);
  const { m } = useI18n();
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await props.onSubmit(name);
    } catch (e) {
      setError(props.describeError(e));
      setBusy(false);
    }
  };
  return (
    <form className="form" onSubmit={(e) => void submit(e)}>
      <label className="field">
        <span className="field__label">{m.deckList.nameLabel}</span>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={props.maxLength}
          placeholder={props.placeholder}
          required={props.placeholder === undefined}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problemId}
          autoFocus
        />
        <NameProblem id={problemId} message={problem} />
      </label>
      <ErrorAlert message={error} />
      <div className="form-actions">
        <button type="button" className="button button--secondary" onClick={props.onCancel}>
          {m.common.cancel}
        </button>
        <button type="submit" className="button" disabled={busy}>
          {props.submitLabel}
        </button>
      </div>
    </form>
  );
}
