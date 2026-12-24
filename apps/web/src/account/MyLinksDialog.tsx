import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/store';
import { routeHref } from '../routing';
import { deckRepository } from '../services';
import { InlineConfirm } from '../ui/InlineConfirm';
import { Modal } from '../ui/Modal';
import { CopyButton } from '../features/export/export-ui';
import { accountClient, useAccount } from './account';
import { SharedLinkError, sharedLinks, shortLinkUrl, type SharedLinkRow } from './shared-links';

/** Linhas do esqueleto enquanto a lista carrega. */
const SKELETON_ROWS = [0, 1, 2];

/**
 * "Meus links" (menu da conta; spec 03): links curtos com prévia da conta,
 * com copiar, abrir o deck de origem (onde "Atualizar" gera a imagem nova) e
 * revogar. A confirmação de revogar troca o conteúdo da própria linha, sem um
 * segundo diálogo por cima deste.
 */
export function MyLinksDialog({
  open,
  onClose,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
}) {
  const { m, dateTime } = useI18n();
  const t = m.shortLinks;
  const userId = useAccount().user?.id ?? null;
  const [rows, setRows] = useState<readonly SharedLinkRow[] | null>(null);
  const [deckNames, setDeckNames] = useState<ReadonlyMap<string, string>>(new Map());
  const [error, setError] = useState<string | null>(null);
  /** Link com a confirmação de revogar aberta. */
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  const describe = (e: unknown) =>
    e instanceof SharedLinkError ? t.errors[e.reason] : t.errors.server;

  useEffect(() => {
    if (!open || !userId) return;
    let active = true;
    setRows(null);
    setError(null);
    setNotice(null);
    setConfirmId(null);
    Promise.all([
      accountClient().then((client) => sharedLinks(client, userId).list()),
      deckRepository.list(),
    ])
      .then(([links, decks]) => {
        if (!active) return;
        setRows(links);
        setDeckNames(
          new Map(
            decks.flatMap((r) => (r.kind === 'deck' ? [[r.deck.id, r.deck.name] as const] : [])),
          ),
        );
      })
      .catch((e: unknown) => {
        if (!active) return;
        setRows([]);
        setError(describe(e));
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, userId]);

  /** Volta para a linha normal, com o foco no "Revogar" que abriu a confirmação. */
  const cancelRevoke = (id: string) => {
    setConfirmId(null);
    requestAnimationFrame(() =>
      list.current?.querySelector<HTMLElement>(`[data-revoke="${CSS.escape(id)}"]`)?.focus(),
    );
  };

  const revoke = async (row: SharedLinkRow) => {
    if (!userId || revoking) return;
    setRevoking(true);
    setError(null);
    setNotice(null);
    try {
      const imageRemoved = await sharedLinks(await accountClient(), userId).revoke(row);
      setRows((current) => current?.filter((r) => r.id !== row.id) ?? null);
      setNotice(imageRemoved ? t.revoked : t.revokedImageLeft);
      setConfirmId(null);
      closeButton.current?.focus();
    } catch (e) {
      setError(describe(e));
      cancelRevoke(row.id);
    } finally {
      setRevoking(false);
    }
  };

  return (
    <Modal open={open} title={t.myLinks} onClose={onClose} className="modal--wide">
      <p className="muted small">{t.myLinksIntro}</p>
      {rows === null ? (
        <>
          <p className="visually-hidden" role="status">
            {t.loading}
          </p>
          {/* Mesma marcação das linhas de verdade: nada muda de lugar quando elas chegam. */}
          <ul className="my-links" aria-hidden="true">
            {SKELETON_ROWS.map((row) => (
              <li key={row} className="my-links__skeleton">
                <div className="my-links__info">
                  <strong className="skeleton-text">Archivist deck</strong>
                  <span className="small skeleton-text">Updated 00/00/00, 00:00</span>
                </div>
                <div className="export-actions">
                  <span className="button button--secondary skeleton-text">
                    {m.exporter.copyLink}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : rows.length === 0 ? (
        !error && <p className="muted">{t.none}</p>
      ) : (
        <ul className="my-links" ref={list}>
          {rows.map((row) => {
            const url = shortLinkUrl(row.id);
            const deckName = deckNames.get(row.recordId);
            const details = (
              <>
                {t.updatedAt(dateTime(row.updatedAt))}
                {/* O nome do deck só aparece quando não é o mesmo do link. */}
                {!deckName
                  ? ` · ${t.deckMissing}`
                  : deckName !== row.title && ` · ${t.fromDeck(deckName)}`}
              </>
            );
            const actions = (
              <div className="export-actions">
                <CopyButton text={url} label={m.exporter.copyLink} secondary />
                {deckName && (
                  <a
                    className="button button--secondary"
                    href={routeHref({ name: 'deck', id: row.recordId })}
                    onClick={onClose}
                  >
                    {t.openDeck}
                  </a>
                )}
                <button
                  type="button"
                  className="button button--ghost button--danger-text"
                  data-revoke={row.id}
                  onClick={() => {
                    if (!revoking) setConfirmId(row.id);
                  }}
                >
                  {t.revoke}
                </button>
              </div>
            );
            if (row.id === confirmId) {
              return (
                <li key={row.id} className="my-links__item">
                  <div className="my-links__info">
                    <strong>{row.title}</strong>
                    {/* Detalhes e ações, invisíveis, guardam a altura: a linha não encolhe ao confirmar. */}
                    <span className="confirm-swap small">
                      <span id={`revoke-${row.id}`}>{t.revokeWarning}</span>
                      <span className="confirm-swap__ghost" aria-hidden="true">
                        {details}
                      </span>
                    </span>
                  </div>
                  <div className="confirm-swap">
                    <InlineConfirm
                      confirmLabel={t.revoke}
                      describedBy={`revoke-${row.id}`}
                      danger
                      busy={revoking}
                      onCancel={() => cancelRevoke(row.id)}
                      onConfirm={() => void revoke(row)}
                    />
                    <div className="confirm-swap__ghost" aria-hidden="true">
                      {actions}
                    </div>
                  </div>
                </li>
              );
            }
            return (
              <li key={row.id} className="my-links__item">
                <a
                  className="my-links__info my-links__open"
                  href={url}
                  target="_blank"
                  rel="noopener"
                >
                  <strong>{row.title}</strong>
                  <span className="muted small">{details}</span>
                </a>
                {actions}
              </li>
            );
          })}
        </ul>
      )}
      {notice && (
        <p className="muted small" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="alert alert--error small" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions">
        <button
          ref={closeButton}
          type="button"
          className="button button--secondary"
          onClick={onClose}
        >
          {m.common.close}
        </button>
      </div>
    </Modal>
  );
}
