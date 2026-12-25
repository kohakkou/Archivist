import { useMemo, useState } from 'react';
import {
  BINDER_NAME_MAX_LENGTH,
  binderLines,
  countBinderCards,
  countBinderUnique,
  type Binder,
  type BinderId,
} from '@ga-deckbuilder/core';
import { useCatalogContext } from '../../catalog/CatalogContext';
import { describeBinderError } from '../../i18n/binder-errors';
import { useI18n } from '../../i18n/store';
import { navigate, routeHref } from '../../routing';
import { RecordNameForm } from '../../ui/RecordNameForm';
import { UnreadableCard } from '../../ui/UnreadableCard';
import { RecordCard } from '../../ui/RecordCard';
import { RecordListPage } from '../shared/RecordListPage';
import { Modal } from '../../ui/Modal';
import { editionImageUrl } from '../catalog-browser/format';
import {
  createNewBinder,
  deleteBinder,
  duplicateExistingBinder,
  renameExistingBinder,
} from './binder-actions';
import { useBinderList } from './useBinderList';
import { requestDeletion, useHiddenByDeletion } from '../../ui/pending-deletion';
import { BinderValueTag } from '../prices/BinderValue';

type DialogState =
  | { readonly kind: 'none' }
  | { readonly kind: 'create' }
  | { readonly kind: 'rename'; readonly binder: Binder };

/** Seção Binder: a coleção pessoal (vários binders com nome) salva neste navegador. */
export function BinderList() {
  const list = useBinderList();
  // Itens com exclusão pendente (aviso com "Desfazer") já somem da lista.
  const hiddenByDeletion = useHiddenByDeletion();
  const records = list.records.filter(
    (r) => !hiddenByDeletion.has(r.kind === 'binder' ? r.binder.id : r.id),
  );
  const [dialog, setDialog] = useState<DialogState>({ kind: 'none' });
  const [actionError, setActionError] = useState<string | null>(null);
  const { m } = useI18n();
  const t = m.binders;
  const close = () => setDialog({ kind: 'none' });

  /** Excluir: some na hora, com "Desfazer" no aviso (ui/pending-deletion.ts). */
  const askDelete = (id: BinderId, name: string) =>
    requestDeletion({
      id,
      text: t.deletedNotice(name),
      commit: () => deleteBinder(id),
      failedText: m.common.deleteFailed(name),
    });
  const run = async (action: () => Promise<unknown>) => {
    setActionError(null);
    try {
      await action();
    } catch (error) {
      setActionError(describeBinderError(error));
      list.refresh();
    }
  };

  return (
    <RecordListPage
      titleId="binder-list-title"
      texts={t}
      newLabel={t.newBinder}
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
    >
      <ul className="deck-cards">
        {records.map((record) =>
          record.kind === 'binder' ? (
            <BinderCard
              key={record.binder.id}
              binder={record.binder}
              onRename={() => setDialog({ kind: 'rename', binder: record.binder })}
              onDuplicate={() => run(() => duplicateExistingBinder(record.binder))}
              onDelete={() => askDelete(record.binder.id, record.binder.name)}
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

      <Modal open={dialog.kind === 'create'} title={t.newBinder} onClose={close}>
        {dialog.kind === 'create' && (
          <RecordNameForm
            field="binder"
            maxLength={BINDER_NAME_MAX_LENGTH}
            describeError={describeBinderError}
            initial=""
            placeholder={t.untitled}
            submitLabel={t.create}
            onCancel={close}
            onSubmit={async (name) => {
              const binder = await createNewBinder(name.trim() === '' ? t.untitled : name);
              close();
              navigate({ name: 'binder', id: binder.id });
            }}
          />
        )}
      </Modal>

      <Modal open={dialog.kind === 'rename'} title={t.renameTitle} onClose={close}>
        {dialog.kind === 'rename' && (
          <RecordNameForm
            field="binder"
            maxLength={BINDER_NAME_MAX_LENGTH}
            describeError={describeBinderError}
            initial={dialog.binder.name}
            submitLabel={m.common.save}
            onCancel={close}
            onSubmit={async (name) => {
              await renameExistingBinder(dialog.binder, name);
              close();
            }}
          />
        )}
      </Modal>
    </RecordListPage>
  );
}

/** Cartão de um binder: arte da primeira carta, contagens, valor e ações. */
function BinderCard(props: {
  readonly binder: Binder;
  readonly onRename: () => void;
  readonly onDuplicate: () => void;
  readonly onDelete: () => void;
}) {
  const { binder } = props;
  const { data } = useCatalogContext();
  const { m } = useI18n();
  const t = m.binders;
  const lines = useMemo(() => binderLines(binder, (id) => data?.byId.get(id)), [binder, data]);
  const first = lines.find((l) => l.edition);
  const imageUrl =
    first?.edition && data ? editionImageUrl(data.imageBaseUrl, first.edition) : null;
  // Nomes sem repetir (a mesma carta pode estar em várias edições, acabamentos e condições).
  const names = [...new Set(lines.map((l) => l.name))].sort((a, b) => a.localeCompare(b, 'en'));
  const preview = names.slice(0, 3);

  return (
    <RecordCard
      {...props}
      kind="binder"
      record={binder}
      href={routeHref({ name: 'binder', id: binder.id })}
      imageUrl={imageUrl}
      summary={
        preview.length > 0
          ? preview.join(' · ') + (names.length > preview.length ? ' …' : '')
          : t.emptyList
      }
    >
      {binder.entries.length > 0 && (
        <span className="small">
          {t.counts(countBinderCards(binder), countBinderUnique(binder))}
        </span>
      )}
      <BinderValueTag binder={binder} />
    </RecordCard>
  );
}
