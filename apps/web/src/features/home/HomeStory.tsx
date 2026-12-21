import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { getDefaultEdition, probAtLeast } from '@ga-deckbuilder/core';
import { useCatalogContext, type CatalogData } from '../../catalog/CatalogContext';
import { useI18n } from '../../i18n/store';
import { routeHref } from '../../routing';
import { BrandMark } from '../../ui/BrandMark';
import { Orrery, Rubric, Sparkle } from '../../ui/Ornaments';
import { editionImageUrl, formatList } from '../catalog-browser/format';
import { listCallNumber } from '../decks/call-number';
import { elementAccent } from '../stats/element-colors';
import {
  COMPANIONS,
  COPIES,
  CURVE_BASE,
  CURVE_COLUMNS,
  HAND,
  SCENES,
  STAGE,
  SUSPECT,
  columnX,
  curveColumn,
  mixPose,
  pickCast,
  shortName,
  storyPoses,
  storyPosition,
  travel,
  type Cast,
} from './story';

const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI'];
const MAIN_DECK = 60;
const COPY_LIMIT = 4;

/**
 * Apresentação contada como história: a de um deck, da primeira carta à mesa. As mesmas
 * cartas (um Champion sorteado do catálogo e a companhia dele) ficam num palco preso à tela e
 * mudam de lugar conforme os capítulos passam. Todo o conteúdo está no texto: o palco é
 * ilustração e fica fora do leitor de tela.
 */
export function HomeStory(props: { readonly actions: ReactNode; readonly closing: ReactNode }) {
  const { m, decimal } = useI18n();
  const t = m.home;
  const s = t.story;
  const { data } = useCatalogContext();
  // Sorteio fixo durante a visita.
  const [seed] = useState(() => Math.random());
  const cast = useMemo(() => (data ? pickCast(data.byId.values(), seed) : null), [data, seed]);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const columns = useMemo(() => cast?.companions.map(curveColumn) ?? [], [cast]);
  useStoryScroll(root, stage, columns);

  const who = cast && shortName(cast.champion.name);
  const classes = cast && data ? formatList(cast.champion.classes, data.facets.classes) : null;
  const odds = decimal(Math.round(probAtLeast(MAIN_DECK, COPY_LIMIT, HAND, 1) * 1000) / 10);

  const c = s.chapters;
  const chapters: readonly { name: string; title: string; body: ReactNode }[] = [
    {
      name: c.archive.name,
      title: c.archive.title,
      body: (
        <>
          <p>{c.archive.text}</p>
          <CatalogNumbers data={data} />
          <a className="sweep-link story__link" href={routeHref({ name: 'catalog' })}>
            {t.browseCatalog}
          </a>
        </>
      ),
    },
    {
      name: c.meeting.name,
      title: c.meeting.title(who),
      body: <p>{c.meeting.text(cast?.champion.name ?? null)}</p>,
    },
    {
      name: c.company.name,
      title: c.company.title,
      body: <p>{c.company.text(who, classes)}</p>,
    },
    { name: c.trial.name, title: c.trial.title, body: <p>{c.trial.text}</p> },
    { name: c.hand.name, title: c.hand.title, body: <p>{c.hand.text(odds)}</p> },
    { name: c.road.name, title: c.road.title, body: <p>{c.road.text}</p> },
  ];

  return (
    <div className="story" ref={root} style={elementAccent(cast?.champion.elements ?? [])}>
      <h2 id="home-title" className="intro-hero__title">
        {t.title}
      </h2>

      <div className="story__book">
        <div className="story__pin">
          <Stage ref={stage} cast={cast} data={data} odds={odds} />
        </div>

        <div className="story__text">
          <section
            className="home__hero story__scene story__scene--prologue"
            aria-labelledby="home-title"
            data-story-scene
          >
            <p className="story__opening">{s.opening}</p>
            <p className="story__eyebrow">{t.eyebrow}</p>
            <div className="home__actions">{props.actions}</div>
            <ul className="intro-hero__facts">
              {t.facts.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
            <p className="story__hint" aria-hidden="true">
              {s.hint}
            </p>
          </section>

          {chapters.map((chapter, i) => (
            <section
              key={i}
              className="story__scene"
              aria-labelledby={`story-title-${i + 1}`}
              data-story-scene
            >
              <Rubric numeral={NUMERALS[i]!}>{chapter.name}</Rubric>
              <h3 id={`story-title-${i + 1}`} className="story__title">
                {chapter.title}
              </h3>
              <div className="story__body">{chapter.body}</div>
            </section>
          ))}

          <section
            className="story__scene story__scene--epilogue"
            aria-labelledby="story-epilogue"
            data-story-scene
          >
            <p className="rubric">
              <Sparkle />
              <span className="rubric__rule" aria-hidden="true" />
              <span className="rubric__label">{s.epilogue.name}</span>
            </p>
            <h3 id="story-epilogue" className="story__title">
              {s.epilogue.title}
            </h3>
            <div className="story__body">
              <p>{s.epilogue.text}</p>
              <div className="home__actions">{props.closing}</div>
            </div>
          </section>
        </div>
      </div>

      <ChapterNav root={root} names={chapters.map((chapter) => chapter.name)} />
    </div>
  );
}

const u = (value: number) => `calc(var(--u) * ${value})`;

/** O palco: as cartas (posicionadas por `useStoryScroll`) e as notas de cada cena. */
function Stage({
  ref,
  cast,
  data,
  odds,
}: {
  readonly ref: React.Ref<HTMLDivElement>;
  readonly cast: Cast | null;
  readonly data: CatalogData | null;
  readonly odds: string;
}) {
  const { m } = useI18n();
  const s = m.home.story.stage;
  // A companhia só é baixada quando a página assenta ou a leitura começa: o topo mostra
  // apenas o baralho fechado, e quem sai logo não gasta dados com quinze imagens.
  const awake = useAwake();
  const images = useMemo(() => {
    if (!cast || !data || !awake) return [];
    const url = (index: number) => {
      const card = index === 0 ? cast.champion : cast.companions[index - 1];
      const edition = card && getDefaultEdition(card);
      return edition ? editionImageUrl(data.imageBaseUrl, edition) : null;
    };
    return Array.from({ length: 1 + COMPANIONS + COPIES }, (_, i) =>
      url(i > COMPANIONS ? SUSPECT : i),
    );
  }, [cast, data, awake]);
  const champion = cast?.champion;

  return (
    <div className="story-stage" ref={ref} aria-hidden="true" data-scene="0">
      <Orrery className="story-stage__orrery" />
      <div className="story-stage__glow" />

      <div className="story-note story-note--shelf" data-note="1">
        {[-1, 0, 1].map((row) => (
          <span key={row} style={{ top: u(row * 178 + 84) }} />
        ))}
      </div>
      <div className="story-note story-note--ficha" data-note="6">
        <div className="story-ficha">
          <span className="story-ficha__call">
            {champion ? listCallNumber('STA', champion.id, champion.name) : ' '}
          </span>
          <span className="story-ficha__name">{champion ? shortName(champion.name) : ' '}</span>
          <span className="story-ficha__line">{s.deckLine}</span>
          <span className="story-ficha__line">Standard</span>
        </div>
      </div>

      {Array.from({ length: 1 + COMPANIONS + COPIES }, (_, i) => (
        <div
          key={i}
          className="story-card"
          data-story-card
          data-copy={i > COMPANIONS ? i - COMPANIONS + 1 : undefined}
        >
          <span className="story-card__back">
            <BrandMark />
          </span>
          <span className="story-card__front">
            {images[i] && <img src={images[i]} alt="" width={500} height={700} decoding="async" />}
          </span>
        </div>
      ))}

      <p className="story-note story-note--caption" data-note="2">
        {champion && s.caption(champion.name)}
      </p>
      <div className="story-note story-note--curve" data-note="3">
        {Array.from({ length: CURVE_COLUMNS }, (_, i) => (
          <span key={i} style={{ left: u(columnX(i)), top: u(CURVE_BASE) }}>
            {i === CURVE_COLUMNS - 1 ? `${i}+` : i}
          </span>
        ))}
      </div>
      <div className="story-note story-note--trial" data-note="4">
        <span className="story-verdict story-verdict--ok">✓ {s.fourCopies}</span>
        <span className="story-verdict story-verdict--error">✗ {s.fifthCopy}</span>
      </div>
      <p className="story-note story-note--odds" data-note="5">
        <strong>{odds}%</strong>
        <span>{s.odds}</span>
      </p>
      <ul className="story-note story-note--roads" data-note="6">
        {s.roads.map((road) => (
          <li key={road}>{road}</li>
        ))}
      </ul>
    </div>
  );
}

/** Falso até a página assentar ou a primeira rolagem. */
function useAwake(): boolean {
  const [awake, setAwake] = useState(false);
  useEffect(() => {
    if (awake) return;
    const wake = () => setAwake(true);
    const timer = window.setTimeout(wake, 1200);
    window.addEventListener('scroll', wake, { once: true, passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('scroll', wake);
    };
  }, [awake]);
  return awake;
}

/**
 * Liga as cartas à rolagem. Escreve direto no estilo dos elementos, no máximo uma vez por
 * quadro e só quando a página rola ou muda de tamanho (nada roda com a página parada). Com
 * "reduzir movimento", as cartas trocam de cena de uma vez, sem percorrer o caminho.
 */
function useStoryScroll(
  root: React.RefObject<HTMLDivElement | null>,
  stage: React.RefObject<HTMLDivElement | null>,
  columns: readonly number[],
): void {
  useLayoutEffect(() => {
    const book = root.current;
    const box = stage.current;
    if (!book || !box) return;
    const poses = storyPoses(columns);
    const cards = [...box.querySelectorAll<HTMLElement>('[data-story-card]')];
    const scenes = [...book.querySelectorAll<HTMLElement>('[data-story-scene]')];
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    let unit = 1;
    /** Palco no alto e texto embaixo (celular), em vez de lado a lado. */
    let stacked = false;
    let centers: number[] = [];
    let frame = 0;

    const measure = () => {
      unit = Math.min(box.clientWidth / STAGE.width, box.clientHeight / STAGE.height);
      box.style.setProperty('--u', `${unit}px`);
      stacked = box.clientWidth > book.clientWidth * 0.8;
      centers = scenes.map((scene) => {
        // Lado a lado, vale o meio do capítulo; empilhado, o começo do texto.
        const rect = (
          stacked && scene.firstElementChild ? scene.firstElementChild : scene
        ).getBoundingClientRect();
        return rect.top + window.scrollY + (stacked ? 0 : rect.height / 2);
      });
    };

    const paint = () => {
      frame = 0;
      // Onde se lê: o meio da tela ou, com o palco no alto, logo abaixo dele.
      const reading =
        window.scrollY +
        (stacked ? box.clientHeight + window.innerHeight * 0.1 : window.innerHeight / 2);
      const at = storyPosition(centers, reading);
      const from = Math.min(Math.floor(at), SCENES - 1);
      const to = Math.min(from + 1, SCENES - 1);
      const part = at - from;
      cards.forEach((card, i) => {
        const t = still.matches ? Math.round(part) : travel(part, i, cards.length);
        const p = mixPose(poses[from]![i]!, poses[to]![i]!, t);
        const back = p.flip > 90;
        card.toggleAttribute('data-back', back);
        card.style.zIndex = String(p.z);
        card.style.opacity = p.opacity.toFixed(3);
        card.style.visibility = p.opacity < 0.01 ? 'hidden' : '';
        card.style.transform =
          `translate(${(p.x * unit).toFixed(2)}px, ${(p.y * unit).toFixed(2)}px) ` +
          `rotate(${p.rotate.toFixed(2)}deg) scale(${p.scale.toFixed(4)}) ` +
          `perspective(${Math.round(1100 * unit)}px) rotateY(${(back ? p.flip - 180 : p.flip).toFixed(1)}deg)`;
      });
      const nearest = Math.round(at);
      // As notas somem enquanto as cartas andam.
      box.dataset.scene = Math.abs(at - nearest) < 0.27 ? String(nearest) : '';
      book.toggleAttribute('data-pinned', box.getBoundingClientRect().top <= 1);
      box.style.setProperty('--turn', `${(at * 14).toFixed(2)}deg`);
      const rect = book.getBoundingClientRect();
      book.dataset.chapter = String(nearest);
      book.toggleAttribute(
        'data-reading',
        rect.top < window.innerHeight * 0.4 && rect.bottom > window.innerHeight * 0.6,
      );
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const remeasure = () => {
      measure();
      schedule();
    };

    measure();
    paint();
    const resize = new ResizeObserver(remeasure);
    resize.observe(box);
    // As cenas mudam de altura com o idioma, a fonte e a chegada do catálogo.
    for (const scene of scenes) resize.observe(scene);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', remeasure);
    still.addEventListener('change', schedule);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      resize.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', remeasure);
      still.removeEventListener('change', schedule);
    };
  }, [root, stage, columns]);
}

/** Fita de capítulos à margem (só em telas largas): onde a leitura está e atalho para cada um. */
function ChapterNav({
  root,
  names,
}: {
  readonly root: React.RefObject<HTMLDivElement | null>;
  readonly names: readonly string[];
}) {
  const { m } = useI18n();
  const go = (chapter: number) => {
    const scene = root.current?.querySelectorAll<HTMLElement>('[data-story-scene]')[chapter];
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    scene?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
  };
  return (
    <nav className="story-nav" aria-label={m.home.story.navLabel}>
      <ol>
        {names.map((name, i) => (
          <li key={name} style={{ '--n': i + 1 } as CSSProperties}>
            <button type="button" onClick={() => go(i + 1)}>
              <span className="story-nav__name">{name}</span>
              <span className="story-nav__numeral" aria-hidden="true">
                {NUMERALS[i]}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Números do catálogo de hoje (contados das cartas carregadas, nada fixo no código). */
function CatalogNumbers({ data }: { readonly data: CatalogData | null }) {
  const { m, number } = useI18n();
  const t = m.home;
  // Sem o catálogo ainda, a faixa já ocupa o espaço (com "—"): a página não pula.
  const stats = useMemo(() => {
    let champions = 0;
    for (const card of data?.byId.values() ?? []) {
      if (card.types.includes('CHAMPION')) champions++;
    }
    return [
      { value: data?.byId.size, label: t.statCards },
      { value: data ? champions : undefined, label: t.statChampions },
      { value: data?.facets.sets.length, label: t.statSets },
      { value: data?.facets.elements.length, label: t.statElements },
    ];
  }, [data, t]);
  return (
    <dl className="intro-numbers__list" aria-label={t.statsLabel}>
      {stats.map((stat) => (
        <div key={stat.label} className="intro-numbers__item">
          <dt className="intro-numbers__label">{stat.label}</dt>
          <dd className="intro-numbers__value">
            {stat.value === undefined ? '—' : number(stat.value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
