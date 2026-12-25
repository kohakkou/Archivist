import { useEffect, useRef, useState, type ReactNode } from 'react';
import { embedSnippets, encodeDeckCode, shareSummary, type Deck } from '@ga-deckbuilder/core';
import { accountClient, signIn, useAccount } from '../../account/account';
import { SignInError } from '../../account/SignInError';
import { PROVIDERS } from '../../account/config';
import {
  SharedLinkError,
  previewImageUrl,
  previewJpeg,
  sharedLinks,
  shortLinkUrl,
  type SharedLinkRow,
} from '../../account/shared-links';
import { useCatalogContext } from '../../catalog/CatalogContext';
import { useI18n } from '../../i18n/store';
import { InlineConfirm } from '../../ui/InlineConfirm';
import type { DeckImageInput } from '../export/deck-image';
import { CopyButton } from '../export/copy-button';
import { track } from '../../usage/usage';

type EmbedTab = 'html' | 'markdown' | 'bbcode';

/**
 * Link para compartilhar da exportação (spec 03). Com conta, o principal é o
 * link curto `/s/<id>`, cuja prévia nos apps de mensagem mostra o nome do
 * deck, um resumo e a imagem da decklist (guarda uma foto do deck; "Atualizar"
 * reenvia, "Revogar" apaga, com a confirmação no próprio lugar); o link longo, que leva o deck inteiro e não
 * guarda nada no servidor, fica recolhido em "Link sem conta". Sem conta, o
 * link longo é o link, com um convite para entrar.
 */
export function ShortLinkSection({
  deck,
  formatLabel,
  previewInput,
  longLink,
}: {
  readonly deck: Deck;
  readonly formatLabel: string;
  /** Conteúdo da imagem da prévia (montado pela exportação, com as zonas oficiais). */
  readonly previewInput: () => DeckImageInput;
  /** Link longo `#/share/<código>` (texto, campo e botões), montado pela exportação. */
  readonly longLink: ReactNode;
}) {
  const account = useAccount();
  const { data } = useCatalogContext();
  const { m, locale } = useI18n();
  const t = m.shortLinks;
  const [link, setLink] = useState<SharedLinkRow | null | 'loading' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<'create' | 'update' | 'revoke' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const revokeButton = useRef<HTMLButtonElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  const [embedTab, setEmbedTab] = useState<EmbedTab>('markdown');
  const [online, setOnline] = useState(() => navigator.onLine !== false);
  const userId = account.user?.id ?? null;

  useEffect(() => {
    const update = () => setOnline(navigator.onLine !== false);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    setLink('loading');
    setConfirmRevoke(false);
    accountClient()
      .then((client) => sharedLinks(client, userId).forRecord(deck.id))
      .then((row) => active && setLink(row))
      .catch((e: unknown) => {
        if (!active) return;
        // Não dá para saber se já há um link: criar agora poderia duplicá-lo.
        console.warn('[links curtos]', e);
        setLink('failed');
      });
    return () => {
      active = false;
    };
  }, [userId, deck.id, attempt]);

  // A conexão voltou: refaz a consulta que falhou.
  useEffect(() => {
    if (link !== 'failed') return;
    const again = () => setAttempt((n) => n + 1);
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
  }, [link]);

  if (account.status === 'disabled') return <>{longLink}</>;

  function describe(e: unknown): string {
    if (e instanceof SharedLinkError) return t.errors[e.reason];
    return t.errors.server;
  }

  /** Foto atual do deck: código, textos e a imagem 1200×630. */
  const content = async () => {
    const input = previewInput();
    const canvas = document.createElement('canvas');
    await document.fonts.ready;
    // O gerador de imagem só baixa quando a pessoa cria o link.
    const [{ renderDeckImage }, { currentImageFonts }] = await Promise.all([
      import('../export/deck-image'),
      import('../export/image-kit'),
    ]);
    await renderDeckImage(canvas, input, 'link', currentImageFonts(), 'dark', 1);
    const summary = shareSummary(deck, (id) => data?.byId.get(id), formatLabel);
    return {
      recordId: deck.id,
      code: encodeDeckCode(deck),
      title: summary.title,
      description: summary.description,
      image: await previewJpeg(canvas),
    };
  };

  const run = async (
    kind: 'create' | 'update',
    action: (ops: ReturnType<typeof sharedLinks>) => Promise<SharedLinkRow>,
  ) => {
    if (!userId) return;
    setBusy(kind);
    setError(null);
    setNotice(null);
    try {
      const ops = sharedLinks(await accountClient(), userId);
      setLink(await action(ops));
      if (kind === 'create') track('feature', 'short-link-create');
      setNotice(kind === 'create' ? t.created : t.updated);
    } catch (e) {
      setError(describe(e));
    } finally {
      setBusy(null);
    }
  };

  /** Fecha a confirmação e devolve o foco ao "Revogar" (ou a "Criar link", depois de revogar). */
  const closeConfirm = () => {
    setConfirmRevoke(false);
    requestAnimationFrame(() => (revokeButton.current ?? createButton.current)?.focus());
  };

  const revoke = async (row: SharedLinkRow) => {
    if (!userId) return;
    setBusy('revoke');
    setError(null);
    try {
      const imageRemoved = await sharedLinks(await accountClient(), userId).revoke(row);
      setLink(null);
      setNotice(imageRemoved ? t.revoked : t.revokedImageLeft);
    } catch (e) {
      setError(describe(e));
    } finally {
      setBusy(null);
      closeConfirm();
    }
  };

  const ready = typeof link === 'object' ? link : null;
  const url = ready ? shortLinkUrl(ready.id) : null;
  const image = ready ? previewImageUrl(ready) : null;
  const snippets =
    url && image ? embedSnippets({ title: ready!.title, imageUrl: image, url }) : null;
  const canShare = typeof navigator.share === 'function';

  const actions = ready && url && (
    <div className="export-actions">
      <CopyButton text={url} label={m.exporter.copyLink} />
      {canShare && (
        <button
          type="button"
          className="button button--secondary"
          onClick={() => navigator.share({ title: ready.title, url }).catch(() => undefined)}
        >
          {m.exporter.shareLink}
        </button>
      )}
      <button
        type="button"
        className="button button--secondary"
        disabled={busy !== null || !online || !data}
        onClick={() => void run('update', async (ops) => ops.update(ready.id, await content()))}
      >
        {busy === 'update' ? t.updating : t.update}
      </button>
      <button
        type="button"
        className="button button--ghost button--danger-text"
        disabled={busy !== null || !online}
        ref={revokeButton}
        onClick={() => {
          setNotice(null);
          setConfirmRevoke(true);
        }}
      >
        {t.revoke}
      </button>
    </div>
  );
  const snapshotNote = ready && (
    <p className="muted small">
      {t.snapshotNote(new Date(ready.updatedAt).toLocaleString(locale))}
    </p>
  );

  // Sem conta: o link longo é o link; um convite discreto para o link curto.
  if (account.status !== 'signed-in') {
    return (
      <>
        {longLink}
        <div className="short-link__signin">
          <p className="muted small">{t.signInFirst}</p>
          <div className="export-actions">
            {PROVIDERS.map((provider) => (
              <button
                key={provider}
                type="button"
                className="button button--secondary"
                onClick={() => void signIn(provider)}
              >
                {m.account.continueWith(m.account.providers[provider] ?? provider)}
              </button>
            ))}
          </div>
          <SignInError />
        </div>
      </>
    );
  }

  return (
    <section className="short-link" aria-labelledby="short-link-title">
      <h3 id="short-link-title" className="field__label short-link__title">
        {t.title}
      </h3>
      {link === 'loading' ? (
        <p className="muted small" role="status">
          {t.loading}
        </p>
      ) : link === 'failed' ? (
        <div className="alert alert--error small" role="alert">
          <p>{t.loadFailed}</p>
          <button
            type="button"
            className="button button--secondary button--compact"
            onClick={() => setAttempt((n) => n + 1)}
          >
            {m.common.retry}
          </button>
        </div>
      ) : ready && url ? (
        <>
          <input
            type="text"
            className="export-link short-link__url"
            readOnly
            value={url}
            aria-label={t.linkLabel}
            onFocus={(event) => event.currentTarget.select()}
          />
          {confirmRevoke ? (
            <>
              {/* Ações e nota, invisíveis, guardam a altura: nada pula ao confirmar. */}
              <div className="confirm-swap">
                <InlineConfirm
                  confirmLabel={t.revoke}
                  describedBy="short-link-revoke"
                  danger
                  busy={busy !== null}
                  onCancel={closeConfirm}
                  onConfirm={() => void revoke(ready)}
                />
                <div className="confirm-swap__ghost" aria-hidden="true">
                  {actions}
                </div>
              </div>
              <div className="confirm-swap small">
                <p id="short-link-revoke">{t.revokeWarning}</p>
                <div className="confirm-swap__ghost" aria-hidden="true">
                  {snapshotNote}
                </div>
              </div>
            </>
          ) : (
            <>
              {actions}
              {snapshotNote}
            </>
          )}
        </>
      ) : (
        <>
          <p className="muted small">{t.intro}</p>
          <div className="export-actions">
            <button
              type="button"
              className="button"
              ref={createButton}
              disabled={busy !== null || !online || !data}
              onClick={() => void run('create', async (ops) => ops.create(await content()))}
            >
              {busy === 'create' ? t.creating : t.create}
            </button>
          </div>
        </>
      )}
      {!online && <p className="muted small">{t.offline}</p>}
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
      {snippets && (
        <details className="short-link__more">
          <summary>{t.embedTitle}</summary>
          <div className="short-link__more-body">
            <div className="segmented" role="tablist" aria-label={t.embedTitle}>
              {(['html', 'markdown', 'bbcode'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={embedTab === tab}
                  className="segmented__item"
                  onClick={() => setEmbedTab(tab)}
                >
                  {t.embedTabs[tab]}
                </button>
              ))}
            </div>
            <textarea
              className="export-text export-code short-link__snippet"
              readOnly
              rows={3}
              value={snippets[embedTab]}
              aria-label={t.embedCode(t.embedTabs[embedTab])}
            />
            <div className="export-actions">
              <CopyButton text={snippets[embedTab]} label={t.copyEmbed} secondary />
            </div>
          </div>
        </details>
      )}
      <details className="short-link__more">
        <summary>{t.longLink}</summary>
        <div className="short-link__more-body">{longLink}</div>
      </details>
    </section>
  );
}
