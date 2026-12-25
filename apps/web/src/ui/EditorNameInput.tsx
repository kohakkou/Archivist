import { useId, useState } from 'react';
import type { NameField } from '@ga-deckbuilder/core';
import { NameProblem, useNameProblem } from './NameProblem';
import { useCommitOnBlur } from './useCommitOnBlur';

/** Nome do registro no cabeçalho do editor: grava ao sair do campo ou com Enter; Esc desfaz. */
export function EditorNameInput(props: {
  readonly name: string;
  readonly field: NameField;
  readonly label: string;
  readonly maxLength: number;
  readonly disabled: boolean;
  readonly onCommit: (name: string) => void;
}) {
  const [value, setValue] = useState(props.name);
  const problemId = useId();
  const problem = useNameProblem(value, props.field, props.name);
  const commitProps = useCommitOnBlur(
    () => {
      if (value.trim() === '') setValue(props.name);
      // Nome recusado pelo filtro: fica no campo com o aviso, sem gravar.
      else if (value !== props.name && !problem) props.onCommit(value);
    },
    () => setValue(props.name),
  );
  return (
    <label className="field field--grow">
      <span className="visually-hidden">{props.label}</span>
      <input
        type="text"
        className="deck-name-input"
        value={value}
        maxLength={props.maxLength}
        disabled={props.disabled}
        aria-invalid={problem ? true : undefined}
        aria-describedby={problemId}
        onChange={(e) => setValue(e.target.value)}
        {...commitProps}
      />
      <NameProblem id={problemId} message={problem} />
    </label>
  );
}
