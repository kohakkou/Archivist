import type { DeckOwnership } from '@ga-deckbuilder/core';
import { useCatalogContext } from '../../catalog/CatalogContext';
import { useI18n } from '../../i18n/store';

/** Até aqui a lista já vem aberta; maior, empurraria o deck (que marca as mesmas cartas). */
const OPEN_LIST_MAX = 8;

/** Resumo de uma linha: "Você tem 68 de 72". */
export function useCollectionSummary(ownership: DeckOwnership | null): string | null {
  const t = useI18n().m.collection;
  return ownership ? t.summary(ownership.needed - ownership.missing, ownership.needed) : null;
}

/**
 * Detalhes da coleção na faixa do deck: as cartas que faltam (tem × precisa) e o
 * envio delas para uma wantlist. Enquanto o painel está aberto, o deck marca as
 * mesmas cartas (`DeckView`, `ownership`).
 */
export function CollectionDetails({
  ownership,
  onSendMissing,
}: {
  readonly ownership: DeckOwnership;
  readonly onSendMissing: () => void;
}) {
  const { data } = useCatalogContext();
  const t = useI18n().m.collection;
  const nameOf = (cardId: string, fallback: string) => data?.byId.get(cardId)?.name ?? fallback;
  const missing = ownership.cards.filter((card) => card.missing > 0);

  return (
    <div className="deck-collection">
      {missing.length === 0 ? (
        <p className="deck-collection__complete">{t.complete}</p>
      ) : (
        <>
          <div className="deck-collection__head">
            <p>{t.missingLead(ownership.missing)}</p>
            <button type="button" className="button button--compact" onClick={onSendMissing}>
              {t.sendMissing}
            </button>
          </div>
          <details className="small" open={missing.length <= OPEN_LIST_MAX}>
            <summary>{t.list(missing.length)}</summary>
            <ul className="deck-collection__list">
              {missing.map((card) => (
                <li key={card.cardId}>
                  <span>{nameOf(card.cardId, card.name)}</span>
                  <span className="muted">{t.ownedOf(card.owned, card.needed)}</span>
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
      <p className="muted small">{t.basis}</p>
    </div>
  );
}
