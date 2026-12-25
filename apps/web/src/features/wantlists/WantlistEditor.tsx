import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  WANT_NOTE_MAX_LENGTH,
  WANTLIST_NAME_MAX_LENGTH,
  addWant,
  changeWantQuantity,
  countWants,
  countWantsOf,
  refreshWantNameSnapshots,
  removeWant,
  assertNameAllowed,
  renameWantlist,
  setWantEdition,
  setWantNote,
  setWantlistNotes,
  wantKeyString,
  wantLines,
  ZONES,
  WANT_SECTION_FORMAT,
  groupWantSections,
  type WantSectionDoubt,
  type CatalogCard,
  WANTLIST_NOTES_MAX_LENGTH,
  type WantLine,
  type Wantlist,
  type WantlistId,
  type Binder,
  type BinderCardInput,
  type WantEntry,
} from '@ga-deckbuilder/core';
import { useCatalogContext, type CatalogData } from '../../catalog/CatalogContext';
import { useI18n } from '../../i18n/store';
import { routeHref } from '../../routing';
import { CardImage } from '../../ui/CardImage';
import { EntryNoteInput } from '../../ui/EntryNoteInput';
import { EditorStatePanel } from '../deck-editor/EditorStatePanel';
import { EditorNameInput } from '../../ui/EditorNameInput';
import { HistoryButtons, useUndoShortcuts } from '../../ui/HistoryButtons';
import { useDocumentTitle } from '../../ui/useDocumentTitle';
import { PHONE_QUERY, useMediaQuery } from '../../ui/useMediaQuery';
import { EditorPanes, useEditorPanes } from '../../ui/EditorPanes';
import { CardDetailDialog } from '../catalog-browser/CardDetailDialog';
import { CatalogBrowser, type DeckAddOptions } from '../catalog-browser/CatalogBrowser';
import { editionImageUrl, rarityLabel } from '../catalog-browser/format';
import { SaveIndicator } from '../deck-editor/SaveIndicator';
import { Modal } from '../../ui/Modal';
import { AddToBinder, BINDER_PICK } from '../binders/AddToBinder';
import { describeBinderError } from '../../i18n/binder-errors';
import { takeFromBinder } from '../binders/binder-actions';
import { EditNoticeToast } from '../deck-editor/EditNoticeToast';
import type { WantAddMode } from './AddToWantlist';
import { lazyNamed, useOpenedOnce } from '../../ui/lazy';
import { WantPricePanel, WantPriceTag } from '../prices/WantPricePanel';
import { useWantlistEditor, type WantlistEditor as Editor } from './useWantlistEditor';
import { EditModeToggle } from '../../ui/EditModeToggle';
import { ErrorAlert } from '../../ui/ErrorAlert';

const WantlistExportDialog = lazyNamed(
  () => import('./WantlistExportDialog'),
  'WantlistExportDialog',
);

/** "Já tenho": aviso com o que voltar atrás (a wantlist e o binder juntos). */
interface ReceivedNotice {
  readonly id: number;
  readonly text: string;
  readonly undo: () => Promise<void>;
}

/** Tela de uma wantlist: busca de cartas à esquerda, cartas procuradas à direita. */
export function WantlistEditor({ id }: { readonly id: WantlistId }) {
  const editor = useWantlistEditor(id);
  const { state } = editor;
  const { m } = useI18n();
  const t = m.wantlistEditor;
  useDocumentTitle(
    state.phase === 'ready' ? state.value.name : state.phase === 'loading' ? t.opening : t.notFound,
  );

  if (state.phase === 'ready') return <EditorView wantlist={state.value} editor={editor} />;

  return (
    <EditorStatePanel
      state={state}
      texts={t}
      backHref={routeHref({ name: 'wantlists' })}
      onRetry={editor.reload}
    />
  );
}

function EditorView({
  wantlist,
  editor,
}: {
  readonly wantlist: Wantlist;
  readonly editor: Editor;
}) {
  const { data, snapshot } = useCatalogContext();
  const { apply, saveStatus, undo, redo } = editor;
  const [exporting, setExporting] = useState(false);
  const exportReady = useOpenedOnce(exporting);
  const [selected, setSelected] = useState<CatalogCard | null>(null);
  // F01: último modo usado (preferência única); wantlist vazia abre em Editar, como o deck novo.
  const panes = useEditorPanes(wantlist.entries.length === 0);
  const { setPane, editMode, changeEditMode, viewing } = panes;
  const [receiving, setReceiving] = useState<{ entry: WantEntry; card: CatalogCard } | null>(null);
  const [received, setReceived] = useState<ReceivedNotice | null>(null);
  const [undoError, setUndoError] = useState<string | null>(null);
  const dismissReceived = useCallback(() => setReceived(null), []);
  const readOnly = saveStatus.state === 'read-only';
  const phone = useMediaQuery(PHONE_QUERY);
  const { m, locale } = useI18n();
  const t = m.wantlistEditor;

  useUndoShortcuts(undo, redo);

  // Com o catálogo disponível, atualiza nomes salvos de cartas renomeadas.
  useEffect(() => {
    if (data) {
      apply((w) => refreshWantNameSnapshots(w, (cardId) => data.byId.get(cardId)?.name), {
        record: false,
      });
    }
  }, [data, apply]);

  const lines = useMemo(
    () => wantLines(wantlist, (cardId) => data?.byId.get(cardId), locale),
    [wantlist, data, locale],
  );
  const total = countWants(wantlist);
  // F04: Material e Main pela regra do deckbuilder (ruleset Standard); calculado, nunca gravado.
  const ruleset = data ? (snapshot?.rulesets[WANT_SECTION_FORMAT] ?? null) : null;
  const sections = useMemo(() => groupWantSections(lines, ruleset), [lines, ruleset]);

  /** As cópias já estão no binder: saem da wantlist; o aviso desfaz as duas coisas. */
  const finishReceiving = (
    entry: WantEntry,
    binder: Binder,
    input: BinderCardInput,
    quantity: number,
  ) => {
    setReceiving(null);
    setUndoError(null);
    apply((w) => changeWantQuantity(w, entry, -quantity));
    const { cardId, editionId } = input;
    const key = { cardId, editionId, finish: input.finish!, condition: input.condition! };
    setReceived((previous) => ({
      id: (previous?.id ?? 0) + 1,
      text: t.received(quantity, input.name, binder.name),
      undo: async () => {
        try {
          await takeFromBinder(binder.id, key, quantity);
          apply((w) => addWant(w, { ...entry, name: entry.nameSnapshot }, quantity, entry.note));
        } catch (error) {
          setUndoError(describeBinderError(error));
        }
      },
    }));
  };

  // "+" na busca: uma cópia, qualquer versão.
  const quickAdd: DeckAddOptions | undefined = readOnly
    ? undefined
    : {
        destination: () => ({ label: wantlist.name }),
        countFor: (card) => countWantsOf(wantlist, card.id),
        onAdd: (card) => apply((w) => addWant(w, { cardId: card.id, name: card.name })),
      };
  // No detalhe da carta: versão, quantidade e observação.
  const want: WantAddMode | undefined =
    readOnly || viewing
      ? undefined
      : {
          kind: 'fixed',
          name: wantlist.name,
          error: editor.operationError,
          onAdd: (card, editionId, quantity, note) =>
            apply((w) =>
              addWant(w, { cardId: card.id, name: card.name, editionId }, quantity, note),
            ),
        };

  return (
    <div className="deck-editor">
      <div className="editor-header">
        <a className="button button--ghost button--compact" href={routeHref({ name: 'wantlists' })}>
          {t.myWantlists}
        </a>
        <EditorNameInput
          key={wantlist.name}
          name={wantlist.name}
          field="wantlist"
          label={t.name}
          maxLength={WANTLIST_NAME_MAX_LENGTH}
          disabled={readOnly}
          onCommit={(name) =>
            apply((w) => {
              assertNameAllowed(name, 'wantlist');
              return renameWantlist(w, name);
            })
          }
        />
        {!readOnly && <HistoryButtons editor={editor} />}
        <button
          type="button"
          className="button button--secondary"
          onClick={() => setExporting(true)}
        >
          {m.editor.export}
        </button>
        <SaveIndicator editor={editor} />
      </div>

      {exportReady && (
        <Suspense fallback={null}>
          <WantlistExportDialog
            open={exporting}
            onClose={() => setExporting(false)}
            wantlist={wantlist}
          />
        </Suspense>
      )}

      <Modal
        open={receiving !== null}
        title={receiving ? t.receiveTitle(receiving.card.name) : ''}
        onClose={() => setReceiving(null)}
      >
        {receiving && (
          <>
            <p className="muted small">{t.receiveIntro}</p>
            <AddToBinder
              card={receiving.card}
              edition={
                receiving.card.editions.find((e) => e.id === receiving.entry.editionId) ?? null
              }
              mode={BINDER_PICK}
              received={{
                quantity: receiving.entry.quantity,
                onAdded: (...args) => finishReceiving(receiving.entry, ...args),
              }}
            />
          </>
        )}
      </Modal>
      <EditNoticeToast
        notice={received}
        canUndo={!readOnly}
        onUndo={() => void received?.undo()}
        onDismiss={dismissReceived}
      />
      <ErrorAlert message={undoError} />

      <ErrorAlert message={editor.operationError} />

      <EditorPanes
        panes={panes}
        searchTab={m.editor.searchTab}
        listTab={t.listTab(total)}
        noCatalog={t.noCatalog}
        catalog={<CatalogBrowser deck={quickAdd} want={want} compact />}
      >
        <section className="editor-deck" aria-label={t.region(wantlist.name)}>
          {lines.length > 0 && <WantPricePanel wantlist={wantlist} />}
          <div className="deck-toolbar">
            <EditModeToggle mode={editMode} onChange={changeEditMode} />
          </div>
          <h3 className="deck-zone__title">
            {t.wanted}
            <span className="deck-zone__count">{total}</span>
          </h3>
          {lines.length === 0 && viewing ? (
            <p className="muted small">{m.editMode.viewEmpty}</p>
          ) : lines.length === 0 ? (
            <div className="empty-deck">
              <p className="empty-deck__title">{t.emptyTitle}</p>
              <p className="muted small">{t.emptyHint(phone)}</p>
              {phone && (
                <button type="button" className="button" onClick={() => setPane('search')}>
                  {m.editor.searchTab}
                </button>
              )}
            </div>
          ) : (
            <>
              {!viewing && (
                <p className="muted small">
                  {t.versionHelp} {t.sectionsHelp}
                </p>
              )}
              {sections.map((group) => (
                <section
                  key={group.section}
                  className="want-section"
                  aria-labelledby={`want-section-${group.section}`}
                >
                  <h4 id={`want-section-${group.section}`} className="deck-zone__title">
                    {ZONES[group.section].label}
                    <span className="deck-zone__count">{group.count}</span>
                  </h4>
                  {group.lines.length === 0 ? (
                    <p className="muted small deck-zone__empty">{m.deckView.empty}</p>
                  ) : (
                    <ul className="want-entries">
                      {group.lines.map((line) => (
                        <WantRow
                          key={wantKeyString(line.entry)}
                          line={line}
                          doubt={line.doubt}
                          data={data}
                          editor={editor}
                          readOnly={readOnly}
                          viewing={viewing}
                          onOpen={setSelected}
                          onReceive={(entry, card) => setReceiving({ entry, card })}
                        />
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </>
          )}
          {viewing ? (
            wantlist.notes.trim() !== '' && (
              <section className="deck-notes" aria-labelledby="want-notes-title">
                <h3 id="want-notes-title" className="field__label">
                  {t.notes}
                </h3>
                <p className="deck-notes__text">{wantlist.notes}</p>
              </section>
            )
          ) : (
            <label className="field deck-notes">
              <span className="field__label">{t.notes}</span>
              <textarea
                key={`${wantlist.id}:${wantlist.notes}`}
                defaultValue={wantlist.notes}
                rows={3}
                maxLength={WANTLIST_NOTES_MAX_LENGTH}
                placeholder={t.notesPlaceholder}
                disabled={readOnly}
                onBlur={(e) => {
                  const notes = e.target.value;
                  apply((w) => setWantlistNotes(w, notes));
                }}
              />
            </label>
          )}
        </section>
      </EditorPanes>

      {data && (
        <CardDetailDialog
          card={selected}
          data={data}
          want={want}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}

function WantRow({
  line,
  doubt,
  data,
  editor,
  readOnly,
  viewing,
  onOpen,
  onReceive,
}: {
  readonly line: WantLine;
  /** Seção incerta (F04): a entrada fica no Main com este aviso. */
  readonly doubt: WantSectionDoubt | null;
  readonly data: CatalogData | null;
  readonly editor: Editor;
  readonly readOnly: boolean;
  /** Modo Visualizar (F01): versão e observação como texto, sem controles. */
  readonly viewing: boolean;
  readonly onOpen: (card: CatalogCard) => void;
  /** "Já tenho": guardar no binder e tirar da wantlist. */
  readonly onReceive: (entry: WantEntry, card: CatalogCard) => void;
}) {
  const { entry, card, name } = line;
  const { apply } = editor;
  const { m } = useI18n();
  const t = m.wantlistEditor;
  const key = { cardId: entry.cardId, editionId: entry.editionId };
  const imageUrl = data ? editionImageUrl(data.imageBaseUrl, line.displayEdition) : null;

  return (
    <li className="want-entry">
      <div className="want-entry__image">
        {card ? (
          <button type="button" className="text-button" onClick={() => onOpen(card)}>
            <CardImage src={imageUrl} alt={m.deckView.details(name)} />
          </button>
        ) : (
          <CardImage src={imageUrl} alt={name} />
        )}
      </div>
      <div className="want-entry__body">
        <p className="want-entry__name">
          {card ? (
            <button type="button" className="text-button" onClick={() => onOpen(card)}>
              {name}
            </button>
          ) : (
            name
          )}
          {doubt === null && data && !card && (
            <span className="badge badge--warn" title={m.deckView.notInCatalogTitle}>
              {m.deckView.notInCatalog}
            </span>
          )}
          {doubt !== null && (
            <span className="want-entry__doubt" role="note">
              {t.sectionDoubt[doubt]}
            </span>
          )}
        </p>
        <p className="small want-entry__price-line">
          <WantPriceTag entry={entry} card={card} />
        </p>
        {viewing ? (
          <p className="muted small want-entry__meta">
            {line.versionLabel ?? t.anyVersion}
            {entry.note && ` · ${entry.note}`}
          </p>
        ) : (
          <>
            <label className="field">
              <span className="visually-hidden">{t.versionOf(name)}</span>
              <select
                className="want-entry__version"
                value={entry.editionId ?? ''}
                disabled={readOnly || !card}
                onChange={(e) => {
                  const editionId = e.target.value === '' ? null : e.target.value;
                  apply((w) => setWantEdition(w, key, editionId));
                }}
              >
                <option value="">{t.anyVersion}</option>
                {/* Versão que não está no catálogo atual: continua visível e selecionada. */}
                {entry.editionId && line.displayEdition?.id !== entry.editionId && (
                  <option value={entry.editionId}>{line.versionLabel}</option>
                )}
                {card?.editions.map((e) => (
                  <option key={e.id} value={e.id}>
                    {t.editionOption(
                      e.set.name,
                      e.set.prefix,
                      e.collectorNumber,
                      data ? rarityLabel(data.facets, e.rarity) : String(e.rarity),
                    )}
                  </option>
                ))}
              </select>
            </label>
            <EntryNoteInput
              key={entry.note}
              note={entry.note}
              label={t.noteOf(name)}
              placeholder={t.notePlaceholder}
              maxLength={WANT_NOTE_MAX_LENGTH}
              disabled={readOnly}
              onCommit={(note) => apply((w) => setWantNote(w, key, note))}
            />
          </>
        )}
      </div>
      {viewing ? (
        <div className="want-entry__controls">
          <span className="deck-entry__qty" aria-label={m.deckView.copies(entry.quantity)}>
            {entry.quantity}
          </span>
        </div>
      ) : (
        <div className="want-entry__controls">
          {card && (
            <button
              type="button"
              className="button button--ghost button--compact want-entry__have"
              aria-label={t.haveItLabel(name)}
              disabled={readOnly}
              onClick={() => onReceive(entry, card)}
            >
              {t.haveIt}
            </button>
          )}
          <button
            type="button"
            className="qty-button"
            aria-label={t.removeOne(name)}
            disabled={readOnly}
            onClick={() => apply((w) => changeWantQuantity(w, key, -1))}
          >
            −
          </button>
          <span className="deck-entry__qty" aria-label={m.deckView.copies(entry.quantity)}>
            {entry.quantity}
          </span>
          <button
            type="button"
            className="qty-button"
            aria-label={t.addOne(name)}
            disabled={readOnly}
            onClick={() => apply((w) => changeWantQuantity(w, key, 1))}
          >
            +
          </button>
          <button
            type="button"
            className="icon-button icon-button--small"
            aria-label={t.remove(name)}
            title={m.deckView.removeTitle}
            disabled={readOnly}
            onClick={() => apply((w) => removeWant(w, key))}
          >
            ×
          </button>
        </div>
      )}
    </li>
  );
}
