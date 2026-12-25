import { useEffect, useId } from 'react';
import type { NameField } from '@ga-deckbuilder/core';
import { NameProblem, useNameProblem } from './NameProblem';

/** Valor do seletor: id de um registro ou `NEW` (criar um novo). */
const NEW = '\u0000new';

const lastKey = (field: NameField) => `ga-deckbuilder:last-${field}`;

/** Último destino usado (conveniência por navegador; falha silenciosa). */
export function rememberPicked(field: NameField, id: string): void {
  try {
    localStorage.setItem(lastKey(field), id);
  } catch {
    // Armazenamento indisponível: só não lembra a escolha.
  }
}

function lastPicked(field: NameField): string | null {
  try {
    return localStorage.getItem(lastKey(field));
  } catch {
    return null;
  }
}

export interface PickerValue {
  /** Id escolhido, `null` = criar um novo, `''` = ainda não escolhido. */
  readonly id: string | null;
  readonly newName: string;
  /**
   * Nome do registro escolhido, para exibi-lo enquanto a lista ainda não o
   * inclui (ex.: logo depois de criá-lo).
   */
  readonly label?: string;
}

/** Valor inicial: "ainda não escolhido" (o seletor escolhe ao carregar a lista). */
export const UNPICKED: PickerValue = { id: '', newName: '' };

export function pickerTarget(value: PickerValue, fallbackName: string) {
  return value.id ? { id: value.id } : { newName: value.newName.trim() || fallbackName };
}

/**
 * Escolha do destino (wantlist, binder): um existente (começa pelo último usado) ou
 * um novo, com nome.
 */
export function RecordPicker({
  field,
  maxLength,
  label,
  texts: t,
  ready,
  items,
  value,
  onChange,
  newNamePlaceholder,
}: {
  readonly field: NameField;
  readonly maxLength: number;
  readonly label: string;
  readonly texts: Readonly<Record<'loading' | 'newOption' | 'newName', string>>;
  /** A lista já foi lida (antes disso, nada é escolhido). */
  readonly ready: boolean;
  /** Das opções mais recentes para as mais antigas. */
  readonly items: readonly { readonly id: string; readonly text: string }[];
  readonly value: PickerValue;
  readonly onChange: (value: PickerValue) => void;
  readonly newNamePlaceholder: string;
}) {
  const selectId = useId();
  const nameId = useId();
  const newNameProblemId = useId();
  const newNameProblem = useNameProblem(value.newName, field);
  const listed = value.id !== null && items.some((item) => item.id === value.id);
  // Escolhido mas ainda fora da lista (acabou de ser criado): mostrado pelo nome.
  const pending = !listed && value.id ? (value.label ?? null) : null;

  // Primeira escolha: a última usada, senão a mais recente; sem nenhuma, "nova".
  // Também quando a escolhida some da lista (ex.: excluída em outra aba).
  const unresolved = value.id === '' || (value.id !== null && !listed && !value.label);
  useEffect(() => {
    if (!ready || !unresolved) return;
    const last = lastPicked(field);
    onChange({
      ...value,
      id: items.find((item) => item.id === last)?.id ?? items[0]?.id ?? null,
    });
  }, [field, ready, unresolved, value, items, onChange]);

  if (!ready) return <p className="muted small">{t.loading}</p>;

  return (
    <div className="want-picker">
      {(items.length > 0 || pending) && (
        <div className="field">
          <label className="field__label" htmlFor={selectId}>
            {label}
          </label>
          <select
            id={selectId}
            value={(listed || pending) && value.id ? value.id : NEW}
            onChange={(e) =>
              onChange({ ...value, id: e.target.value === NEW ? null : e.target.value })
            }
          >
            {items.map((item) => (
              <option key={item.id} value={item.id}>
                {item.text}
              </option>
            ))}
            {pending && value.id && <option value={value.id}>{pending}</option>}
            <option value={NEW}>{t.newOption}</option>
          </select>
        </div>
      )}
      {value.id === null && (
        <div className="field">
          <label className="field__label" htmlFor={nameId}>
            {t.newName}
          </label>
          <input
            id={nameId}
            type="text"
            value={value.newName}
            maxLength={maxLength}
            placeholder={newNamePlaceholder}
            aria-invalid={newNameProblem ? true : undefined}
            aria-describedby={newNameProblemId}
            onChange={(e) => onChange({ ...value, newName: e.target.value })}
          />
          <NameProblem id={newNameProblemId} message={newNameProblem} />
        </div>
      )}
    </div>
  );
}
