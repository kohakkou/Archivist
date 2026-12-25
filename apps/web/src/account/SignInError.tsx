import { useI18n } from '../i18n/store';
import { useAccount } from './account';

/** Falha no login começado nesta tela (o painel da conta pode estar fechado ou atrás dela). */
export function SignInError() {
  const { signInError } = useAccount();
  const { m } = useI18n();
  if (!signInError) return null;
  return (
    <p className="alert alert--error small" role="alert">
      {signInError === 'cancelled' ? m.account.signInCancelled : m.account.signInFailed}
    </p>
  );
}
