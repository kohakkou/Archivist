/** Mac e iOS usam ⌘ nos atalhos; os demais, Ctrl. */
export const IS_APPLE =
  typeof navigator !== 'undefined' &&
  /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/**
 * Tecla usada para converter texto no teclado japonês (Enter confirma a conversão, Esc a cancela),
 * e não para o campo. O Safari já saiu da composição nesse Enter e só marca o código 229.
 */
export function isComposing(event: {
  readonly isComposing: boolean;
  readonly keyCode: number;
}): boolean {
  return event.isComposing || event.keyCode === 229;
}

/** Campos de texto têm os próprios atalhos (desfazer, digitar "/"): os atalhos globais não interferem. */
export function isTextTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLSelectElement) return true;
  return (
    target instanceof HTMLInputElement &&
    !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file'].includes(
      target.type,
    )
  );
}

/** Atalhos globais ficam desligados enquanto um diálogo está aberto. */
export function isDialogOpen(): boolean {
  return document.querySelector('dialog[open]') !== null;
}
