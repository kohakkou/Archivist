import { useEffect, type RefObject } from 'react';

/**
 * Luz e inclinação que seguem o ponteiro numa carta (reflexo especular + leve tilt 3D).
 *
 * O contêiner recebe `--px`/`--py` (0–1, posição do ponteiro) e `--rx`/`--ry` (graus),
 * atualizados no máximo uma vez por quadro, e o atributo `data-lit` enquanto o ponteiro
 * está em cima. O CSS decide o que fazer com isso; com "reduzir movimento" ele mantém só
 * o reflexo, sem inclinar. Só ponteiros finos (mouse, caneta): no toque não faz nada.
 */
export function usePointerLight(container: RefObject<HTMLElement | null>, maxTilt: number): void {
  useEffect(() => {
    const root = container.current;
    if (!root || typeof window.matchMedia !== 'function') return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    let frame = 0;
    let pending: PointerEvent | null = null;

    const apply = () => {
      frame = 0;
      const event = pending;
      if (!event) return;
      const rect = root.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const x = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
      const y = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
      root.setAttribute('data-lit', '');
      root.style.setProperty('--px', x.toFixed(3));
      root.style.setProperty('--py', y.toFixed(3));
      root.style.setProperty('--rx', `${((0.5 - y) * 2 * maxTilt).toFixed(2)}deg`);
      root.style.setProperty('--ry', `${((x - 0.5) * 2 * maxTilt).toFixed(2)}deg`);
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      pending = event;
      if (!frame) frame = requestAnimationFrame(apply);
    };
    const onLeave = () => {
      pending = null;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      root.removeAttribute('data-lit');
      for (const name of ['--px', '--py', '--rx', '--ry']) root.style.removeProperty(name);
    };

    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerleave', onLeave);
    return () => {
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerleave', onLeave);
      onLeave();
    };
  }, [container, maxTilt]);
}
