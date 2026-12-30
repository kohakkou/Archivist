import { useRef, type KeyboardEvent } from 'react';
import { isComposing } from './keyboard';

/**
 * Campo que grava ao sair: Enter sai (e grava), Esc desfaz o que foi digitado e sai sem gravar.
 * O `blur` do Esc acontece antes de o React aplicar o `reset`: sem a marca, ele gravaria o
 * texto que a pessoa acabou de descartar.
 */
export function useCommitOnBlur(commit: () => void, reset: () => void) {
  const cancelled = useRef(false);
  return {
    onBlur: () => {
      if (!cancelled.current) commit();
      cancelled.current = false;
    },
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
      if (isComposing(event.nativeEvent)) return;
      if (event.key === 'Escape') {
        cancelled.current = true;
        reset();
      }
      if (event.key === 'Escape' || event.key === 'Enter') event.currentTarget.blur();
    },
  };
}
