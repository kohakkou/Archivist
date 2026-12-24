import { useEffect, useId, useRef, useState } from 'react';
import {
  encodeDeckCode,
  setTournamentList,
  type Deck,
  type Tournament,
  type TournamentList,
} from '@ga-deckbuilder/core';
import { useAccount } from '../../account/account';
import { useCatalogContext } from '../../catalog/CatalogContext';
import { useI18n } from '../../i18n/store';
import { routeHref } from '../../routing';
import { nowIso, newDeckId, tournamentPhotos } from '../../services';
import { InlineConfirm } from '../../ui/InlineConfirm';
import { Modal } from '../../ui/Modal';
import { deckChampion } from '../decks/deck-champion';
import { useDeckList } from '../decks/useDeckList';
import { PhotoError, preparePhoto } from './tournament-photo';
import { usePhotoUrl, usePhotoSyncState } from './usePhoto';

type Apply = (
  operation: (t: Tournament) => Tournament,
  options?: { readonly record?: boolean },
) => boolean;

/**
 * "Lista usada" (spec 09 §4): uma decklist salva (cópia congelada, em código GADB1) ou uma
 * foto. Trocar pede confirmação: no seletor de decklist, o próprio botão diz que substitui; com
 * uma foto nova, a pergunta entra no lugar dos botões. Remover também pergunta ali: não há como
 * desfazer. Remover a foto a tira deste aparelho (e da
 * conta, na próxima sincronização).
 */
export function ListUsed(props: {
  readonly tournament: Tournament;
  readonly editable: boolean;
  readonly apply: Apply;
  /** Seletor de decklist aberto (o editor também o abre pelo botão "Adicionar deck"). */
  readonly picking: boolean;
  readonly onPickingChange: (open: boolean) => void;
}) {
  const { tournament, editable, apply } = props;
  const { m, locale } = useI18n();
  const t = m.tournaments;
  const list = tournament.list;
  const { picking, onPickingChange: setPicking } = props;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const ids = { hint: useId(), replace: useId() };
  const removeButton = useRef<HTMLButtonElement>(null);
  /** O que espera confirmação: trocar pela foto escolhida ou remover a lista guardada. */
  const [pending, setPending] = useState<File | 'remove' | null>(null);

  const replaceList = (
    next: TournamentList | null,
    fromDeck?: Parameters<typeof setTournamentList>[2],
  ) => {
    const previous = tournament.list;
    apply((x) => setTournamentList(x, next, fromDeck), { record: false });
    if (
      previous?.kind === 'photo' &&
      (next === null || next.kind !== 'photo' || next.photoId !== previous.photoId)
    ) {
      void tournamentPhotos.remove(previous.photoId).catch(() => undefined);
    }
    setNotice(next === null ? t.listRemoved : previous ? t.listReplaced : '');
  };

  /** Fecha a confirmação e devolve o foco ao botão que a abriu (o da foto, se ele sumiu). */
  const closeConfirm = () => {
    const removing = pending === 'remove';
    setPending(null);
    requestAnimationFrame(() =>
      ((removing ? removeButton.current : null) ?? fileInput.current)?.focus(),
    );
  };

  const savePhoto = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const photo = await preparePhoto(file);
      const photoId = newDeckId();
      await tournamentPhotos.put(photoId, photo.blob, photo.mime);
      const previous = tournament.list;
      apply(
        (x) =>
          setTournamentList(x, {
            kind: 'photo',
            photoId,
            mime: photo.mime,
            width: photo.width,
            height: photo.height,
            bytes: photo.blob.size,
            savedAt: nowIso(),
          }),
        { record: false },
      );
      if (previous?.kind === 'photo')
        void tournamentPhotos.remove(previous.photoId).catch(() => undefined);
      setNotice(previous ? t.listReplaced : '');
    } catch (e) {
      setError(e instanceof PhotoError ? t.photoErrors[e.problem] : m.common.unexpectedError);
    } finally {
      setBusy(false);
    }
  };

  const date = (iso: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(iso));

  const removeLabel = list?.kind === 'photo' ? t.removePhoto : t.removeList;
  const pendingText =
    pending !== 'remove'
      ? t.replaceConfirm
      : list?.kind === 'photo'
        ? t.removePhotoConfirm
        : t.removeListConfirm;
  const actions = (
    <div className="list-used__actions">
      <button type="button" className="button button--secondary" onClick={() => setPicking(true)}>
        {t.chooseDecklist}
      </button>
      <label className="button button--secondary list-used__upload" aria-describedby={ids.hint}>
        {list?.kind === 'photo' ? t.changePhoto : t.uploadPhoto}
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          capture="environment"
          className="visually-hidden"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            // Limpa o campo: escolher o mesmo arquivo de novo volta a disparar `change`.
            e.target.value = '';
            if (!file) return;
            setError(null);
            if (list) setPending(file);
            else void savePhoto(file);
          }}
        />
      </label>
      {list && (
        <button
          type="button"
          className="button button--ghost button--danger-text"
          ref={removeButton}
          onClick={() => setPending('remove')}
        >
          {removeLabel}
        </button>
      )}
      <p id={ids.hint} className="muted small list-used__hint">
        {t.photoHint}
      </p>
    </div>
  );

  return (
    <section
      id="tournament-list-used"
      className="panel tournament-section"
      aria-labelledby="tournament-list-used-title"
    >
      <h3 id="tournament-list-used-title">{t.listTitle}</h3>
      <p className="visually-hidden" aria-live="polite">
        {notice}
      </p>
      {!list && <p className="muted small">{t.listEmpty}</p>}
      {list?.kind === 'decklist' && (
        <div className="list-used">
          <a
            className="button button--secondary"
            href={routeHref({ name: 'share', code: list.code })}
          >
            {t.viewList}
          </a>
          <span className="muted small">{t.savedOn(date(list.savedAt))}</span>
          <p className="muted small">{t.decklistNote}</p>
        </div>
      )}
      {list?.kind === 'photo' && <PhotoView list={list} />}

      {editable && !pending && actions}
      {editable && pending && (
        <div className="confirm-swap">
          <div className="list-used__actions list-used__confirm">
            <p id={ids.replace} className="small">
              {pendingText}
            </p>
            <InlineConfirm
              confirmLabel={pending === 'remove' ? removeLabel : t.replaceList}
              danger={pending === 'remove'}
              describedBy={ids.replace}
              onCancel={closeConfirm}
              onConfirm={() => {
                closeConfirm();
                if (pending === 'remove') replaceList(null);
                else void savePhoto(pending);
              }}
            />
          </div>
          {/* Os botões de sempre, invisíveis, guardam a altura: a tela não pula ao confirmar. */}
          <div className="confirm-swap__ghost" aria-hidden="true">
            {actions}
          </div>
        </div>
      )}
      {busy && (
        <p className="muted small" role="status">
          {t.photoPreparing}
        </p>
      )}
      {error && (
        <p className="alert alert--error" role="alert">
          {error}
        </p>
      )}

      <Modal open={picking} title={t.decklistPickerTitle} onClose={() => setPicking(false)}>
        {picking && (
          <DecklistPicker
            replacing={list !== null}
            onCancel={() => setPicking(false)}
            onPick={(list, fromDeck) => {
              replaceList(list, fromDeck);
              setPicking(false);
            }}
          />
        )}
      </Modal>
    </section>
  );
}

function PhotoView({ list }: { readonly list: Extract<TournamentList, { kind: 'photo' }> }) {
  const { m } = useI18n();
  const t = m.tournaments;
  const url = usePhotoUrl(list.photoId);
  const sync = usePhotoSyncState(list.photoId);
  const signedIn = useAccount().status === 'signed-in';
  return (
    <div className="list-used list-used--photo">
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="list-used__photo-link"
          aria-label={t.photoOpen}
        >
          <img
            src={url}
            alt={t.photoAlt}
            width={list.width}
            height={list.height}
            className="list-used__photo"
            loading="lazy"
          />
        </a>
      ) : (
        <p className="muted small">
          {url === null && sync === 'missing' ? t.photoStatus.missing : t.photoPreparing}
        </p>
      )}
      <p className="muted small" role="status">
        {signedIn ? t.photoStatus[sync === 'missing' ? 'missing' : sync] : t.photoLocalOnly}
      </p>
    </div>
  );
}

function DecklistPicker(props: {
  /** Já há uma lista guardada: o botão diz que ela será substituída. */
  readonly replacing: boolean;
  readonly onCancel: () => void;
  readonly onPick: (
    list: TournamentList,
    fromDeck: { deckId: string; name: string; champion: string | null },
  ) => void;
}) {
  const { m } = useI18n();
  const t = m.tournaments;
  const { data } = useCatalogContext();
  const { phase, records } = useDeckList();
  const decks = records.flatMap((r) => (r.kind === 'deck' ? [r.deck] : []));
  const [deckId, setDeckId] = useState<string>('');
  const [versionId, setVersionId] = useState<string>('');
  const ids = { deck: useId(), version: useId() };
  useEffect(() => {
    if (!deckId && decks[0]) setDeckId(decks[0].id);
  }, [deckId, decks]);
  const deck = decks.find((d) => d.id === deckId) ?? null;

  if (phase === 'loading') return <p className="muted">{m.common.loading}</p>;
  if (decks.length === 0) return <p className="muted">{t.noDecks}</p>;

  const pick = () => {
    if (!deck) return;
    const version = deck.versions.find((v) => v.id === versionId) ?? null;
    const frozen: Deck = version ? { ...deck, format: version.format, zones: version.zones } : deck;
    props.onPick(
      { kind: 'decklist', code: encodeDeckCode(frozen), sourceDeckId: deck.id, savedAt: nowIso() },
      { deckId: deck.id, name: deck.name, champion: deckChampion(frozen, data)?.name ?? null },
    );
  };

  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        pick();
      }}
    >
      <label className="field" htmlFor={ids.deck}>
        <span className="field__label">{t.pickDeck}</span>
        <select
          id={ids.deck}
          value={deckId}
          onChange={(e) => {
            setDeckId(e.target.value);
            setVersionId('');
          }}
        >
          {decks.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </label>
      {deck && deck.versions.length > 0 && (
        <label className="field" htmlFor={ids.version}>
          <span className="field__label">{t.pickVersion}</span>
          <select id={ids.version} value={versionId} onChange={(e) => setVersionId(e.target.value)}>
            <option value="">{t.currentVersion}</option>
            {deck.versions.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label || v.createdAt.slice(0, 10)}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className="muted small">{t.decklistNote}</p>
      <div className="form-actions">
        <button type="button" className="button button--secondary" onClick={props.onCancel}>
          {t.cancel}
        </button>
        <button type="submit" className="button" disabled={!deck}>
          {props.replacing ? t.replaceList : t.keepList}
        </button>
      </div>
    </form>
  );
}
