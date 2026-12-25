import { useId, useState } from 'react';
import {
  WANT_NOTE_MAX_LENGTH,
  WANT_QUANTITY_MAX,
  countWants,
  type CardEdition,
  type CatalogCard,
  type EditionId,
} from '@ga-deckbuilder/core';
import { useI18n } from '../../i18n/store';
import { describeWantlistError } from '../../i18n/wantlist-errors';
import { routeHref } from '../../routing';
import { AddToRecordForm } from '../../ui/AddToRecordForm';
import { addCardToWantlist } from './wantlist-actions';
import { WantlistPicker, useSavedWantlists } from './WantlistPicker';
import { UNPICKED, pickerTarget, rememberPicked, type PickerValue } from '../../ui/RecordPicker';

/**
 * Como o detalhe da carta adiciona à wantlist:
 * - `pick`: o jogador escolhe uma wantlist salva (ou cria uma) — catálogo e
 *   editor de deck;
 * - `fixed`: a wantlist aberta no editor de wantlist.
 */
export type WantAddMode =
  | { readonly kind: 'pick' }
  | {
      readonly kind: 'fixed';
      readonly name: string;
      /** Por que o último acréscimo foi recusado (o aviso do editor fica atrás do diálogo). */
      readonly error: string | null;
      readonly onAdd: (
        card: CatalogCard,
        editionId: EditionId | null,
        quantity: number,
        note: string,
      ) => boolean;
    };

/** O jogador escolhe a wantlist salva. */
export const WANT_PICK: WantAddMode = { kind: 'pick' };

interface AddToWantlistProps {
  readonly card: CatalogCard;
  /** Edição em exibição no diálogo: a "esta versão" do formulário. */
  readonly edition: CardEdition | null;
  readonly mode: WantAddMode;
}

/** Formulário "Adicionar à wantlist" do detalhe da carta. */
export function AddToWantlist({ card, edition, mode }: AddToWantlistProps) {
  const { m } = useI18n();
  const t = m.wantAdd;
  const [specific, setSpecific] = useState(false);
  const [picker, setPicker] = useState<PickerValue>(UNPICKED);
  const saved = useSavedWantlists();
  const versionName = useId();
  const editionId = specific && edition ? edition.id : null;
  const versionLabel = edition ? `${edition.set.prefix} #${edition.collectorNumber}` : null;

  const add = async (quantity: number, note: string) => {
    if (mode.kind === 'fixed') {
      return mode.onAdd(card, editionId, quantity, note) ? { name: mode.name, href: null } : null;
    }
    const target = pickerTarget(picker, m.wantlists.untitled);
    const input = { cardId: card.id, name: card.name, editionId };
    const wantlist = await addCardToWantlist(target, input, quantity, note);
    rememberPicked('wantlist', wantlist.id);
    const label = t.option(wantlist.name, countWants(wantlist));
    setPicker({ id: wantlist.id, newName: '', label });
    return { name: wantlist.name, href: routeHref({ name: 'wantlist', id: wantlist.id }) };
  };

  return (
    <AddToRecordForm
      className="want-add"
      texts="wantAdd"
      cardName={card.name}
      fixed={mode.kind === 'fixed'}
      maxQuantity={WANT_QUANTITY_MAX}
      noteMaxLength={WANT_NOTE_MAX_LENGTH}
      refusal={mode.kind === 'fixed' ? mode.error : null}
      onAdd={add}
      describeError={describeWantlistError}
    >
      {mode.kind === 'pick' && (
        <WantlistPicker
          ready={saved.phase !== 'loading'}
          wantlists={saved.wantlists}
          value={picker}
          onChange={setPicker}
          newNamePlaceholder={m.wantlists.untitled}
        />
      )}
      <fieldset className="want-add__version">
        <legend className="field__label">{t.version}</legend>
        <label className="checkbox">
          <input
            type="radio"
            name={versionName}
            checked={!specific}
            onChange={() => setSpecific(false)}
          />
          {t.anyVersion}
        </label>
        {edition && versionLabel && (
          <label className="checkbox">
            <input
              type="radio"
              name={versionName}
              checked={specific}
              onChange={() => setSpecific(true)}
            />
            {t.thisVersion(versionLabel)}
          </label>
        )}
        {card.editions.length > 1 && <p className="muted small">{t.versionHint}</p>}
      </fieldset>
    </AddToRecordForm>
  );
}
