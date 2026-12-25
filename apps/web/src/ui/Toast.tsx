import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/store';

/**
 * Aviso breve que some sozinho; pausa enquanto o ponteiro ou o foco estiverem nele. A região
 * `status` fica sempre montada para o leitor de tela anunciar cada aviso.
 */
export function Toast({
  className,
  id,
  text,
  visibleMs,
  onUndo,
  onDismiss,
}: {
  readonly className: string;
  /** Identifica o aviso (um novo recomeça a contagem); `undefined` = nada na tela. */
  readonly id: number | undefined;
  readonly text: string | undefined;
  readonly visibleMs: number;
  readonly onUndo?: (() => void) | undefined;
  /** Fechar no botão ou por tempo (função estável: trocá-la recomeça a contagem). */
  readonly onDismiss: () => void;
}) {
  const { m } = useI18n();
  const [paused, setPaused] = useState(false);
  const region = useRef<HTMLDivElement>(null);
  const visible = id !== undefined;

  useEffect(() => {
    if (!visible || paused) return;
    const timer = window.setTimeout(onDismiss, visibleMs);
    return () => window.clearTimeout(timer);
  }, [visible, id, paused, onDismiss, visibleMs]);

  // Sem aviso, nada fica pausado (o próximo começa a contar normalmente).
  useEffect(() => {
    if (!visible) setPaused(false);
  }, [visible]);

  return (
    <div
      ref={region}
      className={className}
      role="status"
      aria-live="polite"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(region.current?.contains(document.activeElement) ?? false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false);
      }}
    >
      {visible && (
        <div key={id} className="edit-toast">
          <span className="edit-toast__text">{text}</span>
          {onUndo && (
            <button type="button" className="edit-toast__action" onClick={onUndo}>
              {m.editor.undo}
            </button>
          )}
          <button
            type="button"
            className="edit-toast__close"
            aria-label={m.editor.dismiss}
            title={m.editor.dismiss}
            onClick={onDismiss}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
