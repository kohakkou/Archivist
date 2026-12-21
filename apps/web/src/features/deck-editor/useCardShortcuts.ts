import { useEffect, useRef } from 'react';
import { isZoneId, type ZoneId } from '@ga-deckbuilder/core';
import { isDialogOpen, isTextTarget } from '../../ui/keyboard';

/** Mudança pedida pelo teclado: quantidade exata (0–9) ou uma cópia a mais/a menos. */
export type QuantityChange = { readonly set: number } | { readonly delta: 1 | -1 };

/** Carta apontada: `zone` nula = carta do catálogo (vale o destino escolhido no editor). */
export interface CardShortcutTarget {
  readonly cardId: string;
  readonly zone: ZoneId | null;
}

/** Atributos que tornam um item (catálogo ou deck) alvo dos atalhos. */
export const shortcutTarget = (cardId: string, zone: ZoneId | null) => ({
  'data-shortcut-card': cardId,
  'data-shortcut-zone': zone ?? undefined,
});

function changeFor(key: string): QuantityChange | null {
  if (/^[0-9]$/.test(key)) return { set: Number(key) };
  if (key === '+' || key === '=') return { delta: 1 };
  if (key === '-') return { delta: -1 };
  return null;
}

/** A carta sob o mouse; sem ela, a que tem o foco do teclado (não o de um clique). */
function pointedCard(): CardShortcutTarget | null {
  const element =
    document.querySelector<HTMLElement>('[data-shortcut-card]:hover') ??
    document.querySelector<HTMLElement>('[data-shortcut-card]:has(:focus-visible)');
  const cardId = element?.dataset.shortcutCard;
  if (!cardId) return null;
  const zone = element.dataset.shortcutZone;
  return { cardId, zone: isZoneId(zone) ? zone : null };
}

/**
 * Atalhos de quantidade do editor de deck: com o mouse (ou o foco) numa carta,
 * 0–9 define as cópias e +/− soma ou tira uma. Não agem em campos de texto, com
 * um diálogo aberto nem com Ctrl/⌘/Alt (zoom do navegador).
 */
export function useCardShortcuts(
  enabled: boolean,
  onChange: (target: CardShortcutTarget, change: QuantityChange) => void,
): void {
  const handler = useRef(onChange);
  useEffect(() => {
    handler.current = onChange;
  });
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const change = changeFor(event.key);
      if (!change || isTextTarget(event.target) || isDialogOpen()) return;
      const target = pointedCard();
      if (!target) return;
      event.preventDefault();
      handler.current(target, change);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
}
