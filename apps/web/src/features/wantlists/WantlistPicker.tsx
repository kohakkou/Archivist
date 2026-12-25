import { WANTLIST_NAME_MAX_LENGTH, countWants, type Wantlist } from '@ga-deckbuilder/core';
import { useI18n } from '../../i18n/store';
import { RecordPicker, type PickerValue } from '../../ui/RecordPicker';
import { useWantlistList } from './useWantlistList';

/** Wantlists legíveis, das mais recentes para as mais antigas. */
export function useSavedWantlists(): {
  readonly phase: 'loading' | 'ready' | 'error';
  readonly wantlists: readonly Wantlist[];
} {
  const { phase, records } = useWantlistList();
  return { phase, wantlists: records.flatMap((r) => (r.kind === 'wantlist' ? [r.wantlist] : [])) };
}

/** Escolha da wantlist de destino (ver `ui/RecordPicker.tsx`). */
export function WantlistPicker({
  wantlists,
  ...props
}: {
  readonly ready: boolean;
  readonly wantlists: readonly Wantlist[];
  readonly value: PickerValue;
  readonly onChange: (value: PickerValue) => void;
  readonly newNamePlaceholder: string;
}) {
  const t = useI18n().m.wantAdd;
  return (
    <RecordPicker
      {...props}
      field="wantlist"
      maxLength={WANTLIST_NAME_MAX_LENGTH}
      label={t.wantlist}
      texts={t}
      items={wantlists.map((r) => ({ id: r.id, text: t.option(r.name, countWants(r)) }))}
    />
  );
}
