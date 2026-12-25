import { useId, useState } from 'react';
import {
  BINDER_CONDITIONS,
  BINDER_FINISHES,
  BINDER_NOTE_MAX_LENGTH,
  BINDER_QUANTITY_MAX,
  DEFAULT_BINDER_CONDITION,
  DEFAULT_BINDER_FINISH,
  countBinderCards,
  countBinderOf,
  getDefaultEdition,
  type Binder,
  type BinderCardInput,
  type BinderCondition,
  type BinderFinish,
  type CardEdition,
  type CatalogCard,
} from '@ga-deckbuilder/core';
import { useI18n } from '../../i18n/store';
import { describeBinderError } from '../../i18n/binder-errors';
import { routeHref } from '../../routing';
import { AddToRecordForm } from '../../ui/AddToRecordForm';
import { addCardToBinder } from './binder-actions';
import { BinderPicker, useSavedBinders } from './BinderPicker';
import { UNPICKED, pickerTarget, rememberPicked, type PickerValue } from '../../ui/RecordPicker';

/**
 * Como o detalhe da carta adiciona ao binder:
 * - `pick`: o jogador escolhe um binder salvo (ou cria um): catálogo e editor de deck;
 * - `fixed`: o binder aberto no editor de binder.
 */
export type BinderAddMode =
  | { readonly kind: 'pick' }
  | {
      readonly kind: 'fixed';
      readonly name: string;
      /** Por que o último acréscimo foi recusado (o aviso do editor fica atrás do diálogo). */
      readonly error: string | null;
      readonly onAdd: (card: BinderCardInput, quantity: number, note: string) => boolean;
    };

/** O jogador escolhe o binder salvo. */
export const BINDER_PICK: BinderAddMode = { kind: 'pick' };

/** Cópias desta carta em todos os binders legíveis ("No Binder: N"). */
export function useBinderCount(cardId: string): number | null {
  const saved = useSavedBinders();
  if (saved.phase !== 'ready') return null;
  return saved.binders.reduce((sum, b) => sum + countBinderOf(b, cardId), 0);
}

/** Formulário "Adicionar ao Binder" do detalhe da carta. */
export function AddToBinder({
  card,
  edition,
  mode,
  received,
}: {
  readonly card: CatalogCard;
  /** Edição em exibição no diálogo: o padrão do formulário. */
  readonly edition: CardEdition | null;
  readonly mode: BinderAddMode;
  /** "Já tenho" da wantlist: quantas cópias eram pedidas e o que fazer ao guardá-las. */
  readonly received?: {
    readonly quantity: number;
    readonly onAdded: (binder: Binder, card: BinderCardInput, quantity: number) => void;
  };
}) {
  const { m } = useI18n();
  const t = m.binderAdd;
  const fallback = edition ?? getDefaultEdition(card);
  const [editionId, setEditionId] = useState(fallback?.id ?? '');
  const [finish, setFinish] = useState<BinderFinish>(DEFAULT_BINDER_FINISH);
  const [condition, setCondition] = useState<BinderCondition>(DEFAULT_BINDER_CONDITION);
  const [picker, setPicker] = useState<PickerValue>(UNPICKED);
  const saved = useSavedBinders();
  const ids = { edition: useId(), finish: useId(), condition: useId() };
  // Sem edição no catálogo não há como guardar a carta (a edição é obrigatória).
  if (!fallback) return <p className="muted small">{t.noEdition}</p>;

  const input: BinderCardInput = { cardId: card.id, editionId, name: card.name, finish, condition };

  const add = async (quantity: number, note: string) => {
    if (mode.kind === 'fixed') {
      return mode.onAdd(input, quantity, note) ? { name: mode.name, href: null } : null;
    }
    const target = pickerTarget(picker, m.binders.untitled);
    const binder = await addCardToBinder(target, input, quantity, note);
    rememberPicked('binder', binder.id);
    if (received) {
      received.onAdded(binder, input, quantity);
      return null;
    }
    const label = t.option(binder.name, countBinderCards(binder));
    setPicker({ id: binder.id, newName: '', label });
    return { name: binder.name, href: routeHref({ name: 'binder', id: binder.id }) };
  };

  return (
    <AddToRecordForm
      className="binder-add"
      texts="binderAdd"
      cardName={card.name}
      fixed={mode.kind === 'fixed'}
      initialQuantity={received?.quantity ?? 1}
      maxQuantity={received?.quantity ?? BINDER_QUANTITY_MAX}
      noteMaxLength={BINDER_NOTE_MAX_LENGTH}
      refusal={mode.kind === 'fixed' ? mode.error : null}
      onAdd={add}
      describeError={describeBinderError}
    >
      {mode.kind === 'pick' && (
        <BinderPicker
          ready={saved.phase !== 'loading'}
          binders={saved.binders}
          value={picker}
          onChange={setPicker}
          newNamePlaceholder={m.binders.untitled}
        />
      )}
      <div className="field">
        <label className="field__label" htmlFor={ids.edition}>
          {t.edition}
        </label>
        <select id={ids.edition} value={editionId} onChange={(e) => setEditionId(e.target.value)}>
          {card.editions.map((e) => (
            <option key={e.id} value={e.id}>
              {t.editionOption(e.set.name, e.set.prefix, e.collectorNumber)}
            </option>
          ))}
        </select>
      </div>
      <div className="want-add__row">
        <div className="field">
          <label className="field__label" htmlFor={ids.finish}>
            {t.finish}
          </label>
          <select
            id={ids.finish}
            value={finish}
            onChange={(e) => setFinish(e.target.value as BinderFinish)}
          >
            {BINDER_FINISHES.map((f) => (
              <option key={f} value={f}>
                {m.binderFinish[f]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label className="field__label" htmlFor={ids.condition}>
            {t.condition}
          </label>
          <select
            id={ids.condition}
            value={condition}
            onChange={(e) => setCondition(e.target.value as BinderCondition)}
          >
            {BINDER_CONDITIONS.map((c) => (
              <option key={c} value={c}>
                {m.binderCondition[c]}
              </option>
            ))}
          </select>
        </div>
      </div>
    </AddToRecordForm>
  );
}
