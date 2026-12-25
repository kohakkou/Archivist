import { useEffect, type RefObject } from 'react';

/**
 * Painel aberto: fecha com clique fora de `root` e, com `toggle`, também com Esc em
 * qualquer lugar da página, devolvendo o foco ao botão.
 */
export function useDismiss(
  open: boolean,
  setOpen: (open: boolean) => void,
  root: RefObject<HTMLElement | null>,
  toggle?: RefObject<HTMLElement | null>,
  preventScroll = false,
): void {
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !toggle) return;
      setOpen(false);
      toggle.current?.focus({ preventScroll });
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, setOpen, root, toggle, preventScroll]);
}
