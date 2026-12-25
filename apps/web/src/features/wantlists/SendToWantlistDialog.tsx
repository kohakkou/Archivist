import { useMemo, useState, type FormEvent } from 'react';
import {
  ZONES,
  countWants,
  countZone,
  deckOwnership,
  type Deck,
  type OwnedCounts,
  type ZoneId,
} from '@ga-deckbuilder/core';
import { useI18n } from '../../i18n/store';
import { describeWantlistError } from '../../i18n/wantlist-errors';
import { routeHref } from '../../routing';
import { Modal } from '../../ui/Modal';
import { displayZones } from '../deck-editor/zone-targeting';
import { sendDeckToWantlist, sendMissingToWantlist } from './wantlist-actions';
import { WantlistPicker, useSavedWantlists } from './WantlistPicker';
import { UNPICKED, pickerTarget, rememberPicked, type PickerValue } from '../../ui/RecordPicker';
import { ErrorAlert } from '../../ui/ErrorAlert';

/** Zonas pessoais: fora da seleção inicial. */
const PERSONAL_ZONES: readonly ZoneId[] = ['tokens', 'maybeboard'];

interface SendToWantlistDialogProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly deck: Deck;
  /** Cópias possuídas; `null` sem coleção (a opção "só o que falta" não aparece). */
  readonly owned: OwnedCounts | null;
  /** Abre com "só o que falta" marcado (painel da coleção). */
  readonly missingOnly: boolean;
}

/** Editor de deck → "Enviar à wantlist": leva as cartas (por zona) para uma wantlist. */
export function SendToWantlistDialog({ open, onClose, ...form }: SendToWantlistDialogProps) {
  const t = useI18n().m.sendToWantlist;
  return (
    <Modal open={open} title={t.title} onClose={onClose}>
      {open && <SendForm {...form} onClose={onClose} />}
    </Modal>
  );
}

function SendForm({
  deck,
  onClose,
  owned,
  missingOnly: startMissingOnly,
}: Omit<SendToWantlistDialogProps, 'open'>) {
  const { m } = useI18n();
  const t = m.sendToWantlist;
  const available = displayZones(deck).filter((z) => deck.zones[z].length > 0);
  const [zones, setZones] = useState<readonly ZoneId[]>(() =>
    available.filter((z) => !PERSONAL_ZONES.includes(z)),
  );
  const [keepEditions, setKeepEditions] = useState(false);
  const [missingChecked, setMissingOnly] = useState(startMissingOnly);
  const collection = missingChecked ? owned : null;
  const missing = useMemo(
    () => (collection ? deckOwnership(deck, collection).missingByZone : null),
    [deck, collection],
  );
  const countOf = (zone: ZoneId) => (missing ? missing[zone] : countZone(deck, zone));
  const [picker, setPicker] = useState<PickerValue>(UNPICKED);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ id: string; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const saved = useSavedWantlists();
  const defaultName = t.defaultName(deck.name);
  const copies = zones.reduce((sum, zone) => sum + countOf(zone), 0);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const target = pickerTarget(picker, defaultName);
      const options = { zones, keepEditions };
      const { wantlist, text } = collection
        ? await sendMissingToWantlist(target, deck, collection, options).then((r) => ({
            wantlist: r.wantlist,
            text: t.doneMissing(r.added, r.wantlist.name),
          }))
        : await sendDeckToWantlist(target, deck, options).then((r) => ({
            wantlist: r.wantlist,
            text: t.done(r.changed, r.wantlist.name),
          }));
      rememberPicked('wantlist', wantlist.id);
      setPicker({
        id: wantlist.id,
        newName: '',
        label: m.wantAdd.option(wantlist.name, countWants(wantlist)),
      });
      setDone({ id: wantlist.id, text });
    } catch (e) {
      setError(describeWantlistError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="form" onSubmit={(e) => void submit(e)}>
      <p className="muted small">{t.intro}</p>
      <WantlistPicker
        ready={saved.phase !== 'loading'}
        wantlists={saved.wantlists}
        value={picker}
        onChange={setPicker}
        newNamePlaceholder={defaultName}
      />
      {owned && (
        <label className="checkbox">
          <input
            type="checkbox"
            checked={missingChecked}
            onChange={(e) => setMissingOnly(e.target.checked)}
          />
          {t.missingOnly}
        </label>
      )}
      <fieldset className="radio-group">
        <legend className="field__label">{t.zones}</legend>
        {available.map((zone) => (
          <label key={zone} className="checkbox">
            <input
              type="checkbox"
              checked={zones.includes(zone)}
              onChange={(e) =>
                setZones(
                  e.target.checked
                    ? available.filter((z) => z === zone || zones.includes(z))
                    : zones.filter((z) => z !== zone),
                )
              }
            />
            {ZONES[zone].label} ({countOf(zone)})
          </label>
        ))}
      </fieldset>
      <label className="checkbox">
        <input
          type="checkbox"
          checked={keepEditions}
          onChange={(e) => setKeepEditions(e.target.checked)}
        />
        {t.keepEditions}
      </label>
      <p className="muted small">{collection ? t.missingNote : t.maxNote}</p>
      <ErrorAlert message={error} />
      {done && (
        <p className="alert small" role="status">
          {done.text}{' '}
          <a
            className="button button--ghost button--compact"
            href={routeHref({ name: 'wantlist', id: done.id })}
          >
            {m.wantAdd.open}
          </a>
        </p>
      )}
      <div className="form-actions">
        <button type="button" className="button button--secondary" onClick={onClose}>
          {m.common.close}
        </button>
        <button type="submit" className="button" disabled={busy || copies === 0}>
          {t.submit(copies)}
        </button>
      </div>
    </form>
  );
}
