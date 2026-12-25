import { useEffect, useState } from 'react';
import {
  TIERLIST_NAME_MAX_LENGTH,
  UNRANKED,
  addTierItems,
  assertNameAllowed,
  countTierItems,
  locateItem,
  moveTierItem,
  refreshTierNameSnapshots,
  removeTierItem,
  renameTierlist,
  resetTierPlacements,
  setTierItemEdition,
  type CatalogCard,
  type TierItem,
  type Tierlist,
  type TierlistId,
} from '@ga-deckbuilder/core';
import { useCatalogContext } from '../../catalog/CatalogContext';
import { useI18n } from '../../i18n/store';
import { navigate, routeHref } from '../../routing';
import { EditorPanes, useEditorPanes } from '../../ui/EditorPanes';
import { EditModeToggle } from '../../ui/EditModeToggle';
import { HistoryButtons, useUndoShortcuts } from '../../ui/HistoryButtons';
import { InfoTip } from '../../ui/InfoTip';
import { InfoIcon } from '../../ui/icons';
import { Modal } from '../../ui/Modal';
import { MoreMenu } from '../../ui/MoreMenu';
import { EditorStatePanel } from '../deck-editor/EditorStatePanel';
import { EditorNameInput } from '../../ui/EditorNameInput';
import { useDocumentTitle } from '../../ui/useDocumentTitle';
import { CardDetailDialog } from '../catalog-browser/CardDetailDialog';
import { CatalogBrowser, type DeckAddOptions } from '../catalog-browser/CatalogBrowser';
import { SaveIndicator } from '../deck-editor/SaveIndicator';
import { TierBoard } from './TierBoard';
import { TierEditDialog } from './TierEditDialog';
import { TierlistExportDialog } from './TierlistExportDialog';
import {
  deleteTierlist,
  duplicateExistingTierlist,
  describeTierlistError,
} from './tierlist-actions';
import { useTierlistEditor, type TierlistEditor as Editor } from './useTierlistEditor';
import { requestDeletion } from '../../ui/pending-deletion';
import { ErrorAlert } from '../../ui/ErrorAlert';

/** Editor de tierlist (`#/tierlists/:id`), com salvamento automático como o deck. */
export function TierlistEditor({ id }: { readonly id: TierlistId }) {
  const editor = useTierlistEditor(id);
  const { state } = editor;
  const { m } = useI18n();
  const t = m.tierlists;
  useDocumentTitle(
    state.phase === 'ready' ? state.value.name : state.phase === 'loading' ? t.opening : t.notFound,
  );

  if (state.phase === 'ready') return <EditorView tierlist={state.value} editor={editor} />;

  return (
    <EditorStatePanel
      state={state}
      texts={t}
      backHref={routeHref({ name: 'tierlists' })}
      onRetry={editor.reload}
    />
  );
}

function EditorView({
  tierlist,
  editor,
}: {
  readonly tierlist: Tierlist;
  readonly editor: Editor;
}) {
  const { data } = useCatalogContext();
  const { apply, saveStatus, undo, redo } = editor;
  const { m } = useI18n();
  const t = m.tierlists;
  const readOnly = saveStatus.state === 'read-only';
  const panes = useEditorPanes(countTierItems(tierlist) === 0, 'deck');
  const { editMode, changeEditMode, viewing } = panes;
  const editable = !readOnly && !viewing;
  const [dialog, setDialog] = useState<'none' | 'tiers' | 'export' | 'reset'>('none');
  const [selected, setSelected] = useState<{ card: CatalogCard; item: TierItem } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const close = () => setDialog('none');

  useUndoShortcuts(undo, redo);

  // Com o catálogo, atualiza nomes salvos de cartas renomeadas (fora do desfazer).
  useEffect(() => {
    if (data)
      apply((tl) => refreshTierNameSnapshots(tl, (cardId) => data.byId.get(cardId)?.name), {
        record: false,
      });
  }, [data, apply]);

  // "+" na busca do catálogo: a carta entra em "Sem tier" (uma vez só).
  const quickAdd: DeckAddOptions | undefined = editable
    ? {
        destination: () => ({ label: t.unranked }),
        countFor: (card) => (locateItem(tierlist, card.id) ? 1 : 0),
        onAdd: (card) => apply((tl) => addTierItems(tl, [{ cardId: card.id, name: card.name }])),
      }
    : undefined;

  const selectedWhere = selected ? locateItem(tierlist, selected.item.cardId) : null;
  // A edição atual, e não a de quando o diálogo abriu ("Usar esta edição" a troca).
  const selectedItem =
    selectedWhere &&
    (selectedWhere.tier === UNRANKED
      ? tierlist.unranked
      : (tierlist.placements[selectedWhere.tier] ?? []))[selectedWhere.index];
  const whereLabel = (where: string) =>
    where === UNRANKED ? t.unranked : (tierlist.tiers.find((x) => x.id === where)?.label ?? '');

  return (
    <div className="deck-editor tierlist-editor">
      <div className="editor-header">
        <a className="button button--ghost button--compact" href={routeHref({ name: 'tierlists' })}>
          {t.back}
        </a>
        <EditorNameInput
          key={tierlist.name}
          name={tierlist.name}
          field="tierlist"
          label={t.name}
          maxLength={TIERLIST_NAME_MAX_LENGTH}
          disabled={readOnly}
          onCommit={(name) =>
            apply((tl) => {
              assertNameAllowed(name, 'tierlist');
              return renameTierlist(tl, name);
            })
          }
        />
        {!readOnly && <HistoryButtons editor={editor} />}
        {!readOnly && (
          <button
            type="button"
            className="button button--secondary"
            onClick={() => setDialog('tiers')}
          >
            {t.editTiers}
          </button>
        )}
        <button
          type="button"
          className="button button--secondary"
          onClick={() => setDialog('export')}
        >
          {m.editor.export}
        </button>
        <MoreMenu label={t.moreLabel} text={m.editor.more}>
          <button
            type="button"
            className="more-menu__item"
            onClick={() =>
              void duplicateExistingTierlist(tierlist)
                .then((copy) => navigate({ name: 'tierlist', id: copy.id }))
                .catch((error: unknown) => setActionError(describeTierlistError(error)))
            }
          >
            {m.deckList.duplicate}
          </button>
          {!readOnly && (
            <button type="button" className="more-menu__item" onClick={() => setDialog('reset')}>
              {t.reset}
            </button>
          )}
          {!readOnly && (
            <button
              type="button"
              className="more-menu__item more-menu__item--danger"
              onClick={() => {
                const { id, name } = tierlist;
                requestDeletion({
                  id,
                  text: t.deletedNotice(name),
                  failedText: m.common.deleteFailed(name),
                  commit: () => deleteTierlist(id),
                });
                navigate({ name: 'tierlists' });
              }}
            >
              {m.common.delete}
            </button>
          )}
        </MoreMenu>
        <SaveIndicator editor={editor} />
      </div>

      <ErrorAlert message={editor.operationError ?? actionError} />

      <EditorPanes
        panes={panes}
        searchTab={t.addCards}
        listTab={t.boardTab(countTierItems(tierlist))}
        noCatalog={t.noCatalog}
        catalog={<CatalogBrowser deck={quickAdd} compact />}
      >
        <section className="editor-deck" aria-label={t.region(tierlist.name)}>
          <div className="deck-toolbar tier-toolbar">
            <EditModeToggle mode={editMode} onChange={changeEditMode} />
            {editable && (
              <InfoTip
                className="deck-toolbar__help tier-help"
                align="left"
                label={<InfoIcon />}
                ariaLabel={t.moveHelpLabel}
                tip={t.keyboardHint}
              />
            )}
          </div>
          {countTierItems(tierlist) === 0 && <p className="muted small">{t.emptyBoard}</p>}
          <TierBoard
            tierlist={tierlist}
            data={data}
            editable={editable}
            onMove={(cardId, to, index) => apply((tl) => moveTierItem(tl, cardId, to, index))}
            onRemove={(cardId) => apply((tl) => removeTierItem(tl, cardId))}
            onOpen={(card, item) => setSelected({ card, item })}
          />
        </section>
      </EditorPanes>

      <TierEditDialog
        open={dialog === 'tiers'}
        onClose={close}
        tierlist={tierlist}
        error={editor.operationError}
        apply={(operation) => apply(operation)}
      />
      <TierlistExportDialog open={dialog === 'export'} onClose={close} tierlist={tierlist} />
      <Modal open={dialog === 'reset'} title={t.reset} onClose={close}>
        <p>{t.resetConfirm}</p>
        <div className="form-actions">
          <button type="button" className="button button--secondary" onClick={close}>
            {m.common.cancel}
          </button>
          <button
            type="button"
            className="button"
            onClick={() => {
              apply(resetTierPlacements);
              close();
            }}
          >
            {t.reset}
          </button>
        </div>
      </Modal>
      {data && (
        <CardDetailDialog
          card={selected?.card ?? null}
          data={data}
          onClose={() => setSelected(null)}
          entry={
            selected && selectedWhere && selectedItem
              ? {
                  zoneLabel: whereLabel(selectedWhere.tier),
                  editionId: selectedItem.editionId,
                  readOnly: !editable,
                  onChoose: (editionId) =>
                    apply((tl) => setTierItemEdition(tl, selected.item.cardId, editionId)),
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
