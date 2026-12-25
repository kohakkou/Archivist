import { useMemo, useState } from 'react';
import {
  WANTLIST_NAME_MAX_LENGTH,
  countWants,
  wantLines,
  type Wantlist,
  type WantlistId,
} from '@ga-deckbuilder/core';
import { useCatalogContext } from '../../catalog/CatalogContext';
import { describeWantlistError } from '../../i18n/wantlist-errors';
import { useI18n } from '../../i18n/store';
import { navigate, routeHref } from '../../routing';
import { RecordNameForm } from '../../ui/RecordNameForm';
import { UnreadableCard } from '../../ui/UnreadableCard';
import { RecordCard } from '../../ui/RecordCard';
import { RecordListPage } from '../shared/RecordListPage';
import { Modal } from '../../ui/Modal';
import { editionImageUrl } from '../catalog-browser/format';
import {
  createNewWantlist,
  deleteWantlist,
  duplicateExistingWantlist,
  renameExistingWantlist,
} from './wantlist-actions';
import { useWantlistList } from './useWantlistList';
import { requestDeletion, useHiddenByDeletion } from '../../ui/pending-deletion';

type DialogState =
  | { readonly kind: 'none' }
  | { readonly kind: 'create' }
  | { readonly kind: 'rename'; readonly wantlist: Wantlist };

/** Seção Wantlist: listas de cartas procuradas salvas neste navegador. */
export function WantlistList() {
  const list = useWantlistList();
  // Itens com exclusão pendente (aviso com "Desfazer") já somem da lista.
  const hiddenByDeletion = useHiddenByDeletion();
  const records = list.records.filter(
    (r) => !hiddenByDeletion.has(r.kind === 'wantlist' ? r.wantlist.id : r.id),
  );
  const [dialog, setDialog] = useState<DialogState>({ kind: 'none' });
  const [actionError, setActionError] = useState<string | null>(null);
  const { m } = useI18n();
  const t = m.wantlists;
  const close = () => setDialog({ kind: 'none' });

  /** Excluir: some na hora, com "Desfazer" no aviso (ui/pending-deletion.ts). */
  const askDelete = (id: WantlistId, name: string) =>
    requestDeletion({
      id,
      text: t.deletedNotice(name),
      commit: () => deleteWantlist(id),
      failedText: m.common.deleteFailed(name),
    });
  const run = async (action: () => Promise<unknown>) => {
    setActionError(null);
    try {
      await action();
    } catch (error) {
      setActionError(describeWantlistError(error));
      list.refresh();
    }
  };

  return (
    <RecordListPage
      titleId="wantlist-list-title"
      texts={t}
      newLabel={t.newWantlist}
      list={list}
      empty={records.length === 0}
      actionError={actionError}
      onCreate={() => setDialog({ kind: 'create' })}
      options={
        <a className="welcome__option" href={routeHref({ name: 'catalog' })}>
          <span className="welcome__option-title">{t.fromCatalog}</span>
          <span className="muted small">{t.fromCatalogHint}</span>
        </a>
      }
      hint={<p className="muted small">{t.fromDeckHint}</p>}
    >
      <ul className="deck-cards">
        {records.map((record) =>
          record.kind === 'wantlist' ? (
            <WantlistCard
              key={record.wantlist.id}
              wantlist={record.wantlist}
              onRename={() => setDialog({ kind: 'rename', wantlist: record.wantlist })}
              onDuplicate={() => run(() => duplicateExistingWantlist(record.wantlist))}
              onDelete={() => askDelete(record.wantlist.id, record.wantlist.name)}
            />
          ) : (
            <UnreadableCard
              key={record.id}
              record={record}
              title={t.unreadable}
              onDelete={() => askDelete(record.id, t.unreadable)}
            />
          ),
        )}
      </ul>

      <Modal open={dialog.kind === 'create'} title={t.newWantlist} onClose={close}>
        {dialog.kind === 'create' && (
          <RecordNameForm
            field="wantlist"
            maxLength={WANTLIST_NAME_MAX_LENGTH}
            describeError={describeWantlistError}
            initial=""
            placeholder={t.untitled}
            submitLabel={t.create}
            onCancel={close}
            onSubmit={async (name) => {
              const wantlist = await createNewWantlist(name.trim() === '' ? t.untitled : name);
              close();
              navigate({ name: 'wantlist', id: wantlist.id });
            }}
          />
        )}
      </Modal>

      <Modal open={dialog.kind === 'rename'} title={t.renameTitle} onClose={close}>
        {dialog.kind === 'rename' && (
          <RecordNameForm
            field="wantlist"
            maxLength={WANTLIST_NAME_MAX_LENGTH}
            describeError={describeWantlistError}
            initial={dialog.wantlist.name}
            submitLabel={m.common.save}
            onCancel={close}
            onSubmit={async (name) => {
              await renameExistingWantlist(dialog.wantlist, name);
              close();
            }}
          />
        )}
      </Modal>
    </RecordListPage>
  );
}

/** Cartão de uma wantlist: arte da primeira carta, contagens e ações. */
function WantlistCard(props: {
  readonly wantlist: Wantlist;
  readonly onRename: () => void;
  readonly onDuplicate: () => void;
  readonly onDelete: () => void;
}) {
  const { wantlist } = props;
  const { data } = useCatalogContext();
  const { m, locale } = useI18n();
  const t = m.wantlists;
  const lines = useMemo(
    () => wantLines(wantlist, (id) => data?.byId.get(id), locale),
    [wantlist, data, locale],
  );
  const first = lines.find((l) => l.displayEdition);
  const imageUrl = first && data ? editionImageUrl(data.imageBaseUrl, first.displayEdition) : null;
  // Nomes sem repetir (a mesma carta pode estar em mais de uma versão).
  const names = [...new Set(lines.map((l) => l.name))];
  const preview = names.slice(0, 3);

  return (
    <RecordCard
      {...props}
      kind="wantlist"
      record={wantlist}
      href={routeHref({ name: 'wantlist', id: wantlist.id })}
      imageUrl={imageUrl}
      summary={
        preview.length > 0
          ? preview.join(' · ') + (names.length > preview.length ? ' …' : '')
          : t.emptyList
      }
    >
      {wantlist.entries.length > 0 && (
        <span className="small">{t.counts(countWants(wantlist), wantlist.entries.length)}</span>
      )}
    </RecordCard>
  );
}
