import { useState } from 'react';
import { useCommitOnBlur } from './useCommitOnBlur';

/** Observação de uma carta (wantlist, binder): grava ao sair ou com Enter; Esc desfaz. */
export function EntryNoteInput(props: {
  readonly note: string;
  readonly label: string;
  readonly placeholder: string;
  readonly maxLength: number;
  readonly disabled: boolean;
  readonly onCommit: (note: string) => void;
}) {
  const [value, setValue] = useState(props.note);
  const commitProps = useCommitOnBlur(
    () => value !== props.note && props.onCommit(value),
    () => setValue(props.note),
  );
  return (
    <label className="field">
      <span className="visually-hidden">{props.label}</span>
      <input
        type="text"
        className="want-entry__note"
        value={value}
        maxLength={props.maxLength}
        placeholder={props.placeholder}
        disabled={props.disabled}
        onChange={(e) => setValue(e.target.value)}
        {...commitProps}
      />
    </label>
  );
}
