/** Mensagem de erro anunciada pelo leitor de tela; sem mensagem, nada aparece. */
export function ErrorAlert(props: {
  readonly message: string | null | undefined | false;
  readonly small?: boolean;
}) {
  if (!props.message) return null;
  return (
    <p className={`alert alert--error${props.small ? ' small' : ''}`} role="alert">
      {props.message}
    </p>
  );
}
