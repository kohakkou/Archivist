import { useId, useRef, useState, type ReactNode } from 'react';
import { MoreIcon } from './icons';
import { useDismiss } from './use-dismiss';

interface MoreMenuProps {
  /** Nome acessível do botão (ex.: "Mais ações do deck"). */
  readonly label: string;
  /** Texto visível ao lado do ícone. */
  readonly text: string;
  /** Botões e links comuns; escolher um fecha o menu. */
  readonly children: ReactNode;
}

/**
 * Menu "Mais" para telas estreitas: um botão que mostra/oculta uma lista de
 * ações (padrão de divulgação, não `role="menu"`: os itens continuam botões e
 * links comuns, navegáveis com Tab). Fecha com Esc, clique fora ou ao escolher.
 */
export function MoreMenu({ label, text, children }: MoreMenuProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useDismiss(open, setOpen, root, toggle);

  return (
    <div
      className="more-menu"
      ref={root}
      onBlur={(event) => {
        // Tab para fora do menu também fecha.
        if (open && !root.current?.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        ref={toggle}
        type="button"
        className="button button--secondary more-menu__toggle"
        aria-label={label}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <MoreIcon />
        <span aria-hidden="true">{text}</span>
      </button>
      <div
        id={panelId}
        className="more-menu__panel"
        hidden={!open}
        onClick={(event) => {
          if ((event.target as HTMLElement).closest('a, button')) setOpen(false);
        }}
      >
        {children}
      </div>
    </div>
  );
}
