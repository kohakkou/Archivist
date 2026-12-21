import { Suspense, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Bump } from '../../ui/Bump';
import type { Deck, DeckOwnership, ValidationReport } from '@ga-deckbuilder/core';
import { useI18n } from '../../i18n/store';
import { PriceDetails, useDeckPrice, usePriceSummary } from '../prices/PricePanel';
import { lazyNamed } from '../../ui/lazy';
import { CollectionDetails, useCollectionSummary } from './CollectionDetails';
import { StatsDetails, useStatsSummary } from './stats';
import { ValidationDetails, useValidationHeadline } from './validation';

type Section = 'validation' | 'stats' | 'price' | 'collection' | 'hand';

/**
 * Faixa de resumo do deck (editor e deck compartilhado): validade,
 * estatísticas e preço numa linha só. Cada item é um botão que abre os
 * detalhes num painel logo abaixo (um de cada vez). Como no painel antigo, a
 * validação abre sozinha quando o deck fica inválido e fecha quando fica
 * válido; a mudança é anunciada por uma região `role="status"`.
 *
 * "Coleção" só aparece para quem tem cartas em binders (`ownership` não nulo).
 */
// Mão de exemplo e mesa de teste: código separado, baixa ao abrir o painel.
const SampleHandPanel = lazyNamed(() => import('../sample-hand/SampleHand'), 'SampleHandPanel');

export function DeckSummary({
  deck,
  report,
  formatLabel,
  ownership,
  onSendMissing,
  onCollectionOpen,
}: {
  readonly deck: Deck;
  readonly report: ValidationReport;
  readonly formatLabel: string;
  readonly ownership: DeckOwnership | null;
  readonly onSendMissing: () => void;
  /** O painel da coleção abriu ou fechou (o deck marca as cartas que faltam). */
  readonly onCollectionOpen: (open: boolean) => void;
}) {
  const { m } = useI18n();
  const headline = useValidationHeadline(report, formatLabel);
  const statsSummary = useStatsSummary(deck);
  const price = useDeckPrice(deck);
  const priceSummary = usePriceSummary(price);
  const collectionSummary = useCollectionSummary(ownership);
  const panelId = useId();
  const status = report.status;
  // Deck recém-criado (vazio): o convite "Este deck está vazio" já orienta; os erros
  // esperados ficam na faixa, sem abrir sozinhos. Com cartas, um deck inválido abre a validação.
  const empty = Object.values(deck.zones).every((zone) => zone.length === 0);
  const [chosen, setOpen] = useState<Section | null>(
    status !== 'valid' && !empty ? 'validation' : null,
  );

  // A coleção pode sumir com o painel aberto (ex.: binder excluído em outra aba).
  const open = chosen === 'collection' && !ownership ? null : chosen;
  const collectionOpen = open === 'collection';
  useEffect(() => onCollectionOpen(collectionOpen), [onCollectionOpen, collectionOpen]);

  const previous = useRef(status);
  useEffect(() => {
    if (previous.current === status) return;
    previous.current = status;
    setOpen((current) =>
      status !== 'valid' ? (current ?? 'validation') : current === 'validation' ? null : current,
    );
  }, [status]);

  const item = (section: Section, title: string, content: ReactNode) => (
    <button
      type="button"
      className={`deck-summary__item deck-summary__item--${section}`}
      aria-expanded={open === section}
      aria-controls={open === section ? panelId : undefined}
      title={title}
      onClick={() => setOpen((current) => (current === section ? null : section))}
    >
      <span className="deck-summary__text">{content}</span>
      <span className="deck-summary__chevron" aria-hidden="true" />
    </button>
  );

  return (
    <section className="deck-summary" data-status={status} aria-label={m.deckSummary.label}>
      <div className="deck-summary__bar">
        {item(
          'validation',
          headline.text,
          <>
            <span className="deck-summary__title">
              <span className="validation__icon" aria-hidden="true">
                {/* Ao ficar válido, o selo "carimba" (styles/microinteractions.css). */}
                <Bump value={status}>{headline.icon}</Bump>
              </span>
              <span className="visually-hidden">{headline.text}</span>
              <span aria-hidden="true">{headline.short}</span>
            </span>
            {headline.counts && <span className="muted small">{headline.counts}</span>}
          </>,
        )}
        {item(
          'stats',
          m.stats.title,
          <>
            {statsSummary ? (
              <>
                <span className="visually-hidden">{m.stats.title}: </span>
                <span className="muted small">{statsSummary}</span>
              </>
            ) : (
              <span className="deck-summary__title">{m.stats.title}</span>
            )}
          </>,
        )}
        {item(
          'price',
          m.prices.panelTitle,
          <>
            {priceSummary ? (
              <>
                <span className="visually-hidden">{m.prices.panelTitle}: </span>
                <span className="deck-summary__price">{priceSummary}</span>
              </>
            ) : (
              <span className="deck-summary__title">{m.prices.panelTitle}</span>
            )}
          </>,
        )}
        {ownership &&
          item(
            'collection',
            m.collection.title,
            <span className="deck-summary__collection">{collectionSummary}</span>,
          )}
        {item(
          'hand',
          m.sampleHand.summary,
          <span className="deck-summary__title">{m.sampleHand.title}</span>,
        )}
      </div>
      <p className="visually-hidden" role="status">
        <span className="validation__status">
          <span aria-hidden="true">{headline.icon}</span>
          {headline.text}
        </span>
        {headline.counts && ` · ${headline.counts}`}
      </p>
      {open && (
        <div id={panelId} className={`deck-summary__panel deck-summary__panel--${open}`}>
          {open === 'validation' ? (
            <ValidationDetails report={report} />
          ) : open === 'stats' ? (
            <StatsDetails deck={deck} />
          ) : open === 'collection' ? (
            ownership && <CollectionDetails ownership={ownership} onSendMissing={onSendMissing} />
          ) : open === 'hand' ? (
            <Suspense fallback={<p className="muted small">{m.common.loading}</p>}>
              <SampleHandPanel deck={deck} />
            </Suspense>
          ) : (
            <PriceDetails deck={deck} result={price} />
          )}
        </div>
      )}
    </section>
  );
}
