import { BINDER_NAME_MAX_LENGTH, countBinderCards, type Binder } from '@ga-deckbuilder/core';
import { useI18n } from '../../i18n/store';
import { RecordPicker, type PickerValue } from '../../ui/RecordPicker';
import { useBinderList } from './useBinderList';

/** Binders legíveis, dos mais recentes para os mais antigos. */
export function useSavedBinders(): {
  readonly phase: 'loading' | 'ready' | 'error';
  readonly binders: readonly Binder[];
} {
  const { phase, records } = useBinderList();
  return { phase, binders: records.flatMap((r) => (r.kind === 'binder' ? [r.binder] : [])) };
}

/** Escolha do binder de destino (ver `ui/RecordPicker.tsx`). */
export function BinderPicker({
  binders,
  ...props
}: {
  readonly ready: boolean;
  readonly binders: readonly Binder[];
  readonly value: PickerValue;
  readonly onChange: (value: PickerValue) => void;
  readonly newNamePlaceholder: string;
}) {
  const t = useI18n().m.binderAdd;
  return (
    <RecordPicker
      {...props}
      field="binder"
      maxLength={BINDER_NAME_MAX_LENGTH}
      label={t.binder}
      texts={t}
      items={binders.map((r) => ({ id: r.id, text: t.option(r.name, countBinderCards(r)) }))}
    />
  );
}
