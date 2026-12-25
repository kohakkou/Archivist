import { useMemo } from 'react';
import {
  wantlistPrice,
  wantPrice,
  type CatalogCard,
  type WantEntry,
  type Wantlist,
} from '@ga-deckbuilder/core';
import { useCatalogContext } from '../../catalog/CatalogContext';
import { useI18n } from '../../i18n/store';
import { useMoney, usePrices } from '../../prices/PricesContext';
import { PriceNotes } from './price-ui';

/**
 * Preço da wantlist (lista de compras), no editor da wantlist. Versão
 * escolhida: o preço dela; "qualquer versão": a mais barata. Não entra na
 * exportação. Mesmo visual do painel "Preço do deck".
 */
export function WantPricePanel({ wantlist }: { readonly wantlist: Wantlist }) {
  const { data } = useCatalogContext();
  const { phase, snapshot } = usePrices();
  const { format } = useMoney();
  const { m } = useI18n();
  const t = m.prices;

  const result = useMemo(
    () =>
      data && snapshot
        ? wantlistPrice(wantlist.entries, (id) => data.byId.get(id), snapshot)
        : null,
    [wantlist.entries, data, snapshot],
  );
  const allCopies = result ? result.pricedCopies + result.missingCopies : 0;

  const summary = result
    ? [
        allCopies > 0 ? t.panelSummary(format(result.totalCents / 100)) : null,
        result.missingCopies > 0 ? t.missing(result.missingCopies) : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : phase === 'loading'
      ? t.loading
      : !snapshot
        ? t.unavailable
        : null;

  return (
    <details className="deck-price want-price">
      <summary className="deck-stats__summary">
        <span className="deck-stats__title">{t.wantPanelTitle}</span>
        {summary && <span className="muted small">{summary}</span>}
      </summary>

      {!snapshot ? (
        <p className="muted small" role="status">
          {phase === 'loading' ? t.loading : t.unavailable}
        </p>
      ) : !data || !result ? (
        <p className="muted small">{t.panelNeedsCatalog}</p>
      ) : allCopies === 0 ? (
        <p className="muted small">{t.panelEmpty}</p>
      ) : (
        <>
          <p className="want-price__total">
            <span className="want-price__value">{format(result.totalCents / 100)}</span>
            <span className="muted small">{t.wantCopies(result.pricedCopies, allCopies)}</span>
          </p>
          {result.cheapestCopies > 0 && (
            <p className="price-note">{t.wantCheapest(result.cheapestCopies)}</p>
          )}
          <PriceNotes total={result} basis={t.wantBasis} />
        </>
      )}
    </details>
  );
}

/** Preço unitário de uma carta da wantlist ("R$ 0,59 cada" ou "a partir de R$ 0,17 (PTM #033)"). */
export function WantPriceTag({
  entry,
  card,
}: {
  readonly entry: WantEntry;
  readonly card: CatalogCard | null;
}) {
  const { snapshot } = usePrices();
  const { format } = useMoney();
  const t = useI18n().m.prices;
  if (!snapshot || !card) return null;
  const status = wantPrice(entry, card, snapshot);
  if (status.kind === 'missing') {
    return <span className="want-entry__price muted">{t.rowNoPrice}</span>;
  }
  const value = format(status.price.unit.cents / 100);
  const edition = card.editions.find((e) => e.id === status.price.editionId);
  return (
    <span className="want-entry__price">
      {status.price.cheapest && edition
        ? t.cheapestEach(value, `${edition.set.prefix} #${edition.collectorNumber}`)
        : t.each(value)}
    </span>
  );
}
