import { useEffect, useId, useRef, useState } from 'react';
import { useI18n } from '../i18n/store';
import { PROVIDERS, type Provider } from './config';
import { navigate } from '../routing';
import { useIsAdmin } from './admin-status';
import { DeleteAccountDialog } from './DeleteAccountDialog';
import { MyLinksDialog } from './MyLinksDialog';
import {
  hasStoredSession,
  requestSync,
  saveAvatar,
  signIn,
  signOut,
  useAccount,
  type AccountState,
} from './account';
import { AvatarError, avatarFromFile } from './avatar-image';

/**
 * Botão da conta no cabeçalho. Sem conta: "Entrar" abre as opções de login
 * (Google, Discord). Com conta: a inicial do nome, com um ponto só quando a
 * sincronização precisa de atenção; o painel mostra quem está conectado, a
 * sincronização e "Sair" (e, para administradores, os links do painel de
 * administração e do Metagame). Cada linha é clicável por inteiro. Mesmo padrão
 * de divulgação do menu "Mais" (Esc, clique fora, Tab).
 * Não aparece quando as contas não estão configuradas no site.
 */
export function AccountMenu() {
  const account = useAccount();
  const isAdmin = useIsAdmin();
  const { m } = useI18n();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<Provider | 'signout' | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [linksOpen, setLinksOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  /** Seletor de arquivo do sistema aberto: a perda de foco não fecha o painel. */
  const picking = useRef(false);
  /** Com sessão salva, o botão já nasce no tamanho do avatar: o cabeçalho não se mexe ao carregar. */
  const [expectsUser] = useState(hasStoredSession);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      toggle.current?.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  // Erro no retorno do login: abre o painel para mostrar a mensagem.
  useEffect(() => {
    if (account.signInError) setOpen(true);
  }, [account.signInError]);

  if (account.status === 'disabled') return null;

  const signedIn = account.status === 'signed-in' && account.user;
  const loading = account.status === 'loading';
  const label = signedIn
    ? m.account.menuLabel(account.user!.name)
    : loading
      ? m.account.loading
      : m.account.signIn;

  return (
    <div
      className="account"
      ref={root}
      onBlur={(event) => {
        if (picking.current) return;
        if (open && !root.current?.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        ref={toggle}
        type="button"
        className={`account__toggle${signedIn || (loading && expectsUser) ? ' account__toggle--user' : ''}`}
        aria-label={label}
        title={label}
        aria-expanded={open}
        aria-controls={panelId}
        aria-busy={loading || undefined}
        disabled={loading}
        data-sync={signedIn ? account.sync.phase : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        {signedIn ? (
          <Avatar name={account.user!.name} src={account.avatar} />
        ) : (
          <>
            <PersonIcon />
            {!(loading && expectsUser) && (
              <span className="account__toggle-text" aria-hidden="true">
                {m.account.signIn}
              </span>
            )}
          </>
        )}
      </button>
      <div id={panelId} className="more-menu__panel account__panel" hidden={!open}>
        {signedIn ? (
          <>
            <div className="account__who">
              <Avatar name={account.user!.name} src={account.avatar} large />
              <div className="account__who-text">
                <strong>{account.user!.name}</strong>
                {account.user!.email && <span className="muted small">{account.user!.email}</span>}
                {account.user!.provider && (
                  <span className="muted small">
                    {m.account.signedInWith(
                      m.account.providers[account.user!.provider] ?? account.user!.provider,
                    )}
                  </span>
                )}
              </div>
            </div>
            <PhotoControls
              hasPhoto={account.avatar !== null}
              onPickStart={() => {
                picking.current = true;
              }}
              onPickEnd={() => {
                picking.current = false;
              }}
            />
            <hr className="more-menu__divider" />
            <SyncRow account={account} />
            <button
              type="button"
              className="more-menu__item"
              onClick={() => {
                setOpen(false);
                setLinksOpen(true);
              }}
            >
              {m.shortLinks.myLinks}
            </button>
            {isAdmin && (
              // Só para quem está em `admins` (spec 13); o banco continua decidindo o acesso.
              <button
                type="button"
                className="more-menu__item"
                onClick={() => {
                  setOpen(false);
                  navigate({ name: 'admin' });
                }}
              >
                {m.account.adminDashboard}
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                className="more-menu__item"
                onClick={() => {
                  setOpen(false);
                  navigate({ name: 'metagame' });
                }}
              >
                {m.account.metagame}
              </button>
            )}
            <hr className="more-menu__divider" />
            <button
              type="button"
              className="more-menu__item account__row"
              disabled={busy === 'signout'}
              onClick={() => {
                setBusy('signout');
                signOut()
                  .catch((error: unknown) => console.error('Sign out failed', error))
                  .finally(() => {
                    setBusy(null);
                    setOpen(false);
                    toggle.current?.focus({ preventScroll: true });
                  });
              }}
            >
              <span>{m.account.signOut}</span>
              <span className="account__row-detail">{m.account.signOutNote}</span>
            </button>
            <button
              type="button"
              className="more-menu__item more-menu__item--danger account__delete"
              onClick={() => {
                setOpen(false);
                setDeleteOpen(true);
              }}
            >
              {m.account.deleteAccount}
            </button>
          </>
        ) : (
          <div className="account__signin">
            <p className="account__title">{m.account.signInTitle}</p>
            {PROVIDERS.map((provider) => (
              <button
                key={provider}
                type="button"
                className="button button--secondary account__provider"
                disabled={busy !== null}
                onClick={() => {
                  setBusy(provider);
                  void signIn(provider).finally(() => setBusy(null));
                }}
              >
                <ProviderIcon provider={provider} />
                {m.account.continueWith(m.account.providers[provider] ?? provider)}
              </button>
            ))}
            {account.signInError && (
              <p className="account__error small" role="alert">
                {account.signInError === 'cancelled'
                  ? m.account.signInCancelled
                  : m.account.signInFailed}
              </p>
            )}
            <p className="account__note muted small">
              {m.account.agreeBefore}
              <a href="/terms.html">{m.account.agreeTerms}</a>
              {m.account.agreeAnd}
              <a href="/privacy.html">{m.account.agreePrivacy}</a>
              {m.account.agreeAfter}
            </p>
          </div>
        )}
      </div>
      <MyLinksDialog
        open={linksOpen}
        onClose={() => {
          setLinksOpen(false);
          toggle.current?.focus({ preventScroll: true });
        }}
      />
      <DeleteAccountDialog
        open={deleteOpen}
        onClose={() => {
          setDeleteOpen(false);
          toggle.current?.focus({ preventScroll: true });
        }}
      />
    </div>
  );
}

/**
 * "Sincronizar agora" com o estado embaixo, numa linha só. O estado também fica numa região
 * `role="status"` fora do botão: dentro dele, o leitor de tela não anunciaria as mudanças.
 */
function SyncRow({ account }: { account: AccountState }) {
  const { m, locale } = useI18n();
  const { phase, lastSyncAt, error, conflicts } = account.sync;
  let text: string;
  if (phase === 'syncing') text = m.account.syncing;
  else if (phase === 'offline') text = m.account.offline;
  else if (phase === 'error') {
    text =
      error === 'auth'
        ? m.account.errorAuth
        : error === 'storage'
          ? m.account.errorStorage
          : error === 'rate'
            ? m.account.errorRate
            : m.account.errorServer;
  } else if (lastSyncAt) {
    const time = new Date(lastSyncAt).toLocaleTimeString(locale, {
      hour: '2-digit',
      minute: '2-digit',
    });
    text = m.account.synced(time);
  } else text = m.account.syncIdle;
  return (
    <div className="account__sync" data-phase={phase}>
      <button
        type="button"
        className="more-menu__item account__row"
        // `aria-disabled` (e não `disabled`): o botão mantém o foco e o painel não fecha.
        aria-disabled={phase === 'syncing'}
        onClick={() => {
          if (phase !== 'syncing') requestSync(0);
        }}
      >
        <span>{m.account.syncNow}</span>
        <span className="account__row-detail" aria-hidden="true">
          {(phase === 'offline' || phase === 'error') && <span className="account__sync-dot" />}
          {text}
        </span>
      </button>
      <p className="visually-hidden" role="status">
        {text}
      </p>
      {conflicts > 0 && (
        <p className="account__sync-note small muted">{m.account.conflicts(conflicts)}</p>
      )}
      <RefusedList records={account.sync.refused.filter((r) => r.reason === 'quota')} quota />
      <RefusedList records={account.sync.refused.filter((r) => r.reason === 'invalid')} />
    </div>
  );
}

/** Itens que a nuvem recusou (spec 10): ficam só neste navegador. */
function RefusedList({
  records,
  quota = false,
}: {
  readonly records: AccountState['sync']['refused'];
  readonly quota?: boolean;
}) {
  const { m } = useI18n();
  if (records.length === 0) return null;
  const shown = records.slice(0, 5);
  return (
    <div className="account__refused account__sync-note small" role="status">
      <p>
        {quota ? m.account.refusedQuota(records.length) : m.account.refusedInvalid(records.length)}
      </p>
      <ul>
        {shown.map((record) => (
          <li key={`${record.kind}:${record.id}`}>{record.name || record.id}</li>
        ))}
        {records.length > shown.length && (
          <li>{m.account.refusedMore(records.length - shown.length)}</li>
        )}
      </ul>
    </div>
  );
}

function initial(name: string): string {
  return (Array.from(name.trim())[0] ?? '?').toLocaleUpperCase();
}

/** Foto da pessoa, ou a inicial do nome quando ela não enviou uma. */
function Avatar({ name, src, large }: { name: string; src: string | null; large?: boolean }) {
  const className = `account__avatar${large ? ' account__avatar--large' : ''}`;
  return src ? (
    <img className={`${className} account__avatar--photo`} src={src} alt="" />
  ) : (
    <span className={className} aria-hidden="true">
      {initial(name)}
    </span>
  );
}

/** Adicionar, trocar ou remover a foto de perfil (processada no navegador antes de enviar). */
function PhotoControls(props: {
  hasPhoto: boolean;
  onPickStart: () => void;
  onPickEnd: () => void;
}) {
  const { m } = useI18n();
  const t = m.account;
  const input = useRef<HTMLInputElement>(null);
  const pick = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const { onPickEnd } = props;

  // Seletor fechado sem escolher arquivo: evento `cancel` (ainda sem tipo no React).
  useEffect(() => {
    const element = input.current;
    if (!element) return;
    element.addEventListener('cancel', onPickEnd);
    return () => element.removeEventListener('cancel', onPickEnd);
  }, [onPickEnd]);

  const run = (work: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    work()
      .catch((error: unknown) => {
        if (error instanceof AvatarError)
          setMessage(t.photoErrors[error.problem] ?? t.photoSaveFailed);
        else {
          console.warn('Avatar not saved', error);
          setMessage(t.photoSaveFailed);
        }
      })
      .finally(() => setBusy(false));
  };

  return (
    <div className="account__photo">
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => {
          props.onPickEnd();
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) run(async () => saveAvatar(await avatarFromFile(file)));
        }}
      />
      <button
        ref={pick}
        type="button"
        className="more-menu__item account__photo-pick"
        aria-disabled={busy}
        onClick={() => {
          if (busy) return;
          props.onPickStart();
          input.current?.click();
        }}
      >
        {busy ? t.photoSaving : props.hasPhoto ? t.photoChange : t.photoAdd}
      </button>
      {props.hasPhoto && (
        <button
          type="button"
          className="more-menu__item account__photo-remove"
          aria-label={t.photoRemove}
          aria-disabled={busy}
          onClick={() => {
            if (busy) return;
            // Este botão some junto com a foto: o foco passa para o vizinho.
            pick.current?.focus();
            run(() => saveAvatar(null));
          }}
        >
          {t.photoRemoveShort}
        </button>
      )}
      {message && (
        <p className="account__error small" role="alert">
          {message}
        </p>
      )}
    </div>
  );
}

function PersonIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="8.5" r="3.6" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M4.8 19.5c1.2-3.3 4-5 7.2-5s6 1.7 7.2 5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Marcas dos provedores, para reconhecer a opção de login. */
function ProviderIcon({ provider }: { provider: Provider }) {
  if (provider === 'google') {
    return (
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
        className="account__provider-icon"
      >
        <path
          fill="#4285F4"
          d="M22.5 12.3c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2-1.9 3.2-4.7 3.2-8z"
        />
        <path
          fill="#34A853"
          d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1-3.7 1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z"
        />
        <path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.1a11 11 0 0 0 0 9.8l3.7-2.8z" />
        <path
          fill="#EA4335"
          d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4z"
        />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      className="account__provider-icon"
    >
      <path
        fill="#5865F2"
        d="M19.6 5.3A16.6 16.6 0 0 0 15.5 4l-.5 1a15.4 15.4 0 0 0-6 0l-.5-1a16.5 16.5 0 0 0-4.1 1.3C1.8 9.2 1.1 13 1.5 16.8a16.7 16.7 0 0 0 5 2.5l1.1-1.7c-.6-.2-1.2-.5-1.7-.9l.4-.3a11.9 11.9 0 0 0 11.4 0l.4.3c-.5.4-1.1.7-1.7.9l1.1 1.7a16.6 16.6 0 0 0 5-2.5c.5-4.4-.7-8.2-2.9-11.5zM8.5 14.5c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2zm7 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2z"
      />
    </svg>
  );
}
