import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { getDefaultEdition } from '@ga-deckbuilder/core';
import { useCatalogContext, type CatalogData } from '../../catalog/CatalogContext';
import type { Messages } from '../../i18n/en';
import { useI18n } from '../../i18n/store';
import { routeHref, type Route } from '../../routing';
import { Frame, Rubric } from '../../ui/Ornaments';
import { editionImageUrl } from '../catalog-browser/format';
import { elementAccent } from '../stats/element-colors';
import { HomeStory } from './HomeStory';

/** Destinos dos links do índice de recursos (`m.home.groups[].items[].link`). */
const LINKS: Readonly<Record<string, Route>> = {
  catalog: { name: 'catalog' },
  decks: { name: 'decks' },
  import: { name: 'import' },
  wantlists: { name: 'wantlists' },
  tierlists: { name: 'tierlists' },
  counter: { name: 'counter' },
};

/** Champions em leque no alto de cada grupo do índice. */
const GROUP_CARDS = 3;

interface Showcased {
  readonly name: string;
  readonly imageUrl: string;
  readonly elements: readonly string[];
}

/**
 * Apresentação para quem chega pela primeira vez (nada salvo): a história de um deck, do
 * catálogo à mesa (`HomeStory`), e, como nos livros, um apêndice no fim com o índice de tudo
 * o que o site faz, em abas (um grupo por momento de uso).
 */
export function HomeIntro(props: { readonly actions: ReactNode; readonly closing: ReactNode }) {
  const { m } = useI18n();
  const t = m.home;
  const { data } = useCatalogContext();
  // Sorteio fixo durante a visita (nada muda a cada renderização).
  const [seed] = useState(() => Math.random());
  const arts = useMemo(
    () => pickChampions(data, seed, t.groups.length * GROUP_CARDS),
    [data, seed, t.groups.length],
  );

  return (
    <>
      <HomeStory actions={props.actions} closing={props.closing} />
      <section className="intro-features" aria-labelledby="home-features">
        <Rubric numeral="A" className="intro-features__rubric">
          {t.appendix}
        </Rubric>
        <h3 id="home-features" className="intro-features__title">
          {t.featuresTitle}
        </h3>
        <FeatureTabs groups={t.groups} arts={arts} />
      </section>
    </>
  );
}

type Group = Messages['home']['groups'][number];

/**
 * Índice de recursos em abas: à esquerda os quatro grupos (número, nome e resumo), com
 * filete dourado no ativo; à direita, numa moldura, um leque de Champions e os recursos do
 * grupo. Os painéis inativos ficam no documento, ocultos (`hidden`). Setas, Home e End
 * trocam de aba (padrão de abas da WAI-ARIA, ativação automática).
 */
function FeatureTabs({
  groups,
  arts,
}: {
  readonly groups: readonly Group[];
  readonly arts: readonly Showcased[];
}) {
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const select = (index: number) => {
    const next = (index + groups.length) % groups.length;
    setActive(next);
    tabs.current[next]?.focus();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const moves: Record<string, number> = {
      ArrowDown: active + 1,
      ArrowRight: active + 1,
      ArrowUp: active - 1,
      ArrowLeft: active - 1,
      Home: 0,
      End: groups.length - 1,
    };
    const target = moves[event.key];
    if (target === undefined) return;
    event.preventDefault();
    select(target);
  };

  return (
    <div className="intro-tabs">
      <div className="intro-tabs__list" role="tablist" aria-labelledby="home-features">
        {groups.map((group, i) => (
          <button
            key={group.title}
            ref={(element) => {
              tabs.current[i] = element;
            }}
            type="button"
            role="tab"
            id={`home-tab-${i}`}
            className="intro-tab"
            aria-selected={i === active}
            aria-controls={`home-panel-${i}`}
            tabIndex={i === active ? 0 : -1}
            onClick={() => setActive(i)}
            onKeyDown={onKeyDown}
          >
            <span className="intro-tab__number" aria-hidden="true">
              {String(i + 1).padStart(2, '0')}
            </span>
            <span className="intro-tab__title">{group.title}</span>
            <span className="intro-tab__intro">{group.intro}</span>
          </button>
        ))}
      </div>
      <Frame className="intro-tabs__frame" panelClassName="intro-tabs__panel">
        {groups.map((group, i) => {
          const cards = arts.slice(i * GROUP_CARDS, (i + 1) * GROUP_CARDS);
          return (
            <div
              key={group.title}
              id={`home-panel-${i}`}
              className="intro-group"
              role="tabpanel"
              aria-labelledby={`home-tab-${i}`}
              hidden={i !== active}
            >
              <div className="intro-group__art" style={elementAccent(cards[1]?.elements ?? [])}>
                <span className="intro-group__name" aria-hidden="true">
                  {group.title}
                </span>
                <span className="intro-group__cards">
                  {cards.map((card) => (
                    <img
                      key={card.name}
                      src={card.imageUrl}
                      alt=""
                      width={500}
                      height={700}
                      loading="lazy"
                      decoding="async"
                    />
                  ))}
                </span>
              </div>
              <ul className="intro-group__items">
                {group.items.map((item) => {
                  const route = item.link ? LINKS[item.link] : undefined;
                  return (
                    <li key={item.title} className="intro-feature">
                      <h4 className="intro-feature__title">{item.title}</h4>
                      <p className="intro-feature__text">{item.text}</p>
                      {route && item.action && (
                        <a className="intro-feature__link" href={routeHref(route)}>
                          {item.action}
                          <span className="intro-feature__arrow" aria-hidden="true">
                            →
                          </span>
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </Frame>
    </div>
  );
}

/**
 * Champions (nível 2 ou mais, com imagem) sorteados do catálogo. A ordem base é fixa
 * (por id) e o sorteio só escolhe o ponto de partida; o passo primo espalha os
 * escolhidos pela lista, para não virem todos da mesma linhagem.
 */
function pickChampions(data: CatalogData | null, seed: number, count: number): Showcased[] {
  if (!data) return [];
  const champions = [...data.byId.values()]
    .filter((card) => card.types.includes('CHAMPION') && (card.level ?? 0) >= 2)
    .sort((a, b) => a.id.localeCompare(b.id));
  const picked: Showcased[] = [];
  let index = Math.floor(seed * champions.length);
  for (let tries = 0; tries < champions.length && picked.length < count; tries++) {
    const card = champions[index % champions.length];
    index += 37;
    const edition = card ? getDefaultEdition(card) : null;
    const imageUrl = data && edition ? editionImageUrl(data.imageBaseUrl, edition) : null;
    if (card && imageUrl && !picked.some((p) => p.name === card.name)) {
      picked.push({
        name: card.name,
        imageUrl,
        elements: card.elements,
      });
    }
  }
  return picked;
}
