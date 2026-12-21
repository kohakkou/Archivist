import { getDefaultEdition, type CatalogCard } from '@ga-deckbuilder/core';

/*
 * A história da página inicial, sem interface: quem está no elenco (cartas reais do
 * catálogo) e onde cada carta fica em cada cena. `HomeStory.tsx` desenha e liga à rolagem.
 */

/** Cartas em volta do Champion. */
export const COMPANIONS = 14;
/** Cópias extras da carta que passa do limite (com a original, cinco). */
export const COPIES = 4;
/** Qual companheira ganha as cópias extras (posição no elenco; 0 é o Champion). */
export const SUSPECT = 5;
/** Colunas da curva de custo: 0 a 4 e "5+". */
export const CURVE_COLUMNS = 6;
/** Cartas na mão da cena da primeira mão. */
export const HAND = 7;
/** Cenas: o prólogo, seis capítulos e o epílogo. */
export const SCENES = 8;
/** Caixa em que as cenas são desenhadas; o palco a encolhe para caber. */
export const STAGE = { width: 620, height: 640 } as const;
/** Largura de uma carta na caixa, em escala 1. */
export const CARD_WIDTH = 240;

/** Quantas cartas por custo a curva procura (a soma é `COMPANIONS`). */
const CURVE_TARGET = [1, 3, 4, 3, 2, 1] as const;
const MAX_COLUMN = 4;

/** Tipos que não vão para o Main Deck. */
const OUTSIDE_MAIN = new Set([
  'CHAMPION',
  'REGALIA',
  'TOKEN',
  'MASTERY',
  'STATUS',
  'LESSER BOON',
  'GREATER BOON',
  'UNLOCKABLE',
]);

export interface Cast {
  readonly champion: CatalogCard;
  /** Em ordem de custo. */
  readonly companions: readonly CatalogCard[];
}

/** Coluna da curva de custo em que a carta entra. */
export function curveColumn(card: Pick<CatalogCard, 'cost'>): number {
  const value = card.cost?.value;
  return typeof value === 'number' ? Math.min(value, CURVE_COLUMNS - 1) : 0;
}

/** "Silvie, Slime Sovereign" → "Silvie". */
export function shortName(name: string): string {
  return name.split(',')[0]!.trim();
}

/**
 * Sorteia o Champion da visita (nível 2 ou mais) e as cartas de Main Deck que combinam com
 * ele: mesma classe, do elemento dele ou Norm, sem limite especial de cópias, espalhadas pela
 * curva de custo. Um Champion com poucas cartas assim passa a vez ao seguinte.
 */
export function pickCast(cards: Iterable<CatalogCard>, seed: number): Cast | null {
  const all = [...cards]
    .filter((card) => getDefaultEdition(card)?.imagePath)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const champions = all.filter((c) => c.types.includes('CHAMPION') && (c.level ?? 0) >= 2);
  const start = Math.floor(seed * champions.length);
  for (let i = 0; i < champions.length; i++) {
    const champion = champions[(start + i) % champions.length]!;
    const companions = pickCompanions(all, champion, seed);
    if (companions) return { champion, companions };
  }
  return null;
}

function pickCompanions(
  cards: readonly CatalogCard[],
  champion: CatalogCard,
  seed: number,
): CatalogCard[] | null {
  const columns: CatalogCard[][] = Array.from({ length: CURVE_COLUMNS }, () => []);
  for (const card of cards) {
    if (card.cost?.kind !== 'reserve' || typeof card.cost.value !== 'number') continue;
    if (card.legality || card.types.some((type) => OUTSIDE_MAIN.has(type))) continue;
    if (!card.classes.some((name) => champion.classes.includes(name))) continue;
    if (!card.elements.every((e) => e === 'NORM' || champion.elements.includes(e))) continue;
    columns[curveColumn(card)]!.push(card);
  }
  // Cada coluna começa num ponto do sorteio, para a companhia também mudar a cada visita.
  const pools = columns.map((pool) => {
    const from = Math.floor(seed * 997) % Math.max(1, pool.length);
    return [...pool.slice(from), ...pool.slice(0, from)];
  });
  const taken = CURVE_TARGET.map((target, i) => Math.min(target, pools[i]!.length));
  const total = () => taken.reduce((sum, n) => sum + n, 0);
  while (total() < COMPANIONS) {
    // Falta custo raro: completa com a coluna mais baixa que ainda tem cartas.
    const open = taken
      .map((n, i) => ({ n, i }))
      .filter(({ n, i }) => n < Math.min(MAX_COLUMN, pools[i]!.length))
      .sort((a, b) => a.n - b.n)[0];
    if (!open) return null;
    taken[open.i] = open.n + 1;
  }
  return taken.flatMap((n, i) => pools[i]!.slice(0, n));
}

/** Posição de uma carta: centro na caixa (origem no meio), escala, giro e face. */
export interface Pose {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly rotate: number;
  /** 0 = de frente, 180 = virada para baixo. */
  readonly flip: number;
  readonly opacity: number;
  readonly z: number;
}

const pose = (over: Partial<Pose>): Pose => ({
  x: 0,
  y: 0,
  scale: 1,
  rotate: 0,
  flip: 0,
  opacity: 1,
  z: 1,
  ...over,
});

/** Onde ficam as colunas da curva e a carta conferida (as notas do palco usam os mesmos). */
export const columnX = (column: number) => (column - (CURVE_COLUMNS - 1) / 2) * 94;
export const CURVE_BASE = 262;

/**
 * As poses de todas as cartas, por cena: `[cena][carta]`. A carta 0 é o Champion; depois vêm
 * as companheiras e, no fim, as cópias extras (só aparecem na cena da prova).
 */
export function storyPoses(columns: readonly number[]): readonly (readonly Pose[])[] {
  const count = 1 + COMPANIONS + COPIES;
  const isCopy = (i: number) => i > COMPANIONS;
  const scene = (place: (i: number) => Partial<Pose>) =>
    Array.from({ length: count }, (_, i) => {
      // Fora da prova, as cópias ficam escondidas exatamente sob a original.
      if (!isCopy(i)) return pose(place(i));
      const under = place(SUSPECT);
      return pose({ ...under, opacity: 0, z: 0 });
    });

  const row = new Array<number>(CURVE_COLUMNS).fill(0);
  const curve = columns.map((column) => ({ column, row: row[column]!++ }));

  // Prólogo e epílogo: o baralho fechado e a carta seguinte, viradas para baixo.
  const closed = scene((i) => ({
    x: i === 0 ? 0 : 3 + Math.min(i, 9) * 1.6,
    // Um pouco acima do meio: no topo da página o palco começa abaixo do nome do site.
    y: -44 + (i === 0 ? 0 : 3 + Math.min(i, 9) * 1.8),
    rotate: -5,
    scale: 1,
    flip: 180,
    z: 30 - i,
  }));

  // I. O arquivo: três prateleiras de cinco; no centro, uma ainda virada.
  const shelf = scene((i) => {
    const slot = i === 0 ? 7 : i <= 7 ? i - 1 : i;
    return {
      x: ((slot % 5) - 2) * 118,
      y: (Math.floor(slot / 5) - 1) * 178,
      scale: 0.44,
      flip: i === 0 ? 180 : 0,
      z: i === 0 ? 5 : 1,
    };
  });

  // II. O encontro: o Champion no centro, as outras em órbita inclinada.
  const orbit = scene((i) => {
    if (i === 0) return { y: -6, z: 20 };
    const angle = ((i - 1) / COMPANIONS) * Math.PI * 2 + 0.2;
    const tilt = -0.42;
    const ex = Math.cos(angle) * 290;
    const ey = Math.sin(angle) * 112;
    const near = (Math.sin(angle) + 1) / 2;
    return {
      x: ex * Math.cos(tilt) - ey * Math.sin(tilt),
      y: ex * Math.sin(tilt) + ey * Math.cos(tilt),
      scale: 0.17 + near * 0.09,
      opacity: 0.45 + near * 0.55,
      z: near > 0.5 ? 25 : 2,
    };
  });

  // III. A companhia: cada carta sobe na coluna do seu custo.
  const company = scene((i) => {
    if (i === 0) return { y: -208, scale: 0.56, z: 20 };
    const { column, row: at } = curve[i - 1] ?? { column: 0, row: 0 };
    return { x: columnX(column), y: CURVE_BASE - 64 - at * 42, scale: 0.35, z: 14 - at };
  });

  // IV. A prova: cinco cópias da mesma carta; a quinta não entra na fileira.
  const strip = (i: number): Partial<Pose> => ({
    x: (i - (COMPANIONS - 1) / 2) * 43,
    y: 232,
    scale: 0.165,
    opacity: 0.8,
  });
  const copyAt = (n: number): Partial<Pose> =>
    n < 4
      ? { x: -196 + n * 84, y: -62, scale: 0.62, z: 10 + n }
      : { x: 212, y: -20, scale: 0.62, rotate: 9, z: 9 };
  const trial = Array.from({ length: count }, (_, i) => {
    if (isCopy(i)) return pose(copyAt(i - COMPANIONS));
    if (i === SUSPECT) return pose(copyAt(0));
    return pose(strip(i < SUSPECT ? i : i - 1));
  });

  // V. A primeira mão: sete cartas em leque; o resto é o baralho, virado.
  const hand = scene((i) => {
    if (i === 0) return { x: -196, y: -176, scale: 0.56, z: 1 };
    // Uma carta de cada custo primeiro: a mão mistura a curva em vez de vir em ordem.
    const at = (i - 1) % 2 === 0 ? (i - 1) / 2 : -1;
    if (at >= 0 && at < HAND) {
      const turn = at - (HAND - 1) / 2;
      return {
        x: turn * 70,
        y: 118 + turn * turn * 7,
        rotate: turn * 6.5,
        scale: 0.6,
        z: 10 + at,
      };
    }
    return { x: 196 + i * 0.8, y: -176 - i * 0.8, scale: 0.56, flip: 180, z: i };
  });

  // VI. A estrada: tudo dentro da ficha, com o Champion na capa.
  const road = scene((i) =>
    i === 0
      ? { x: -138, y: 0, scale: 0.6, z: 20 }
      : { x: -138, y: 0, scale: 0.5, flip: 180, opacity: 0, z: 1 },
  );

  const next = scene((i) => (i === 0 ? { flip: 180, z: 20 } : { flip: 180, opacity: 0, z: 1 }));

  return [closed, shelf, orbit, company, trial, hand, road, next];
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Parte do caminho entre duas cenas em que as cartas ficam paradas, de cada lado. */
const HOLD = 0.2;
/** Quanto a última carta sai atrasada em relação à primeira. */
const STAGGER = 0.4;

/**
 * Quanto a carta `index` já andou (0–1) no trecho `t` entre duas cenas: parada perto de cada
 * cena, e no meio do caminho uma carta depois da outra.
 */
export function travel(t: number, index: number, count: number): number {
  const moving = clamp((t - HOLD) / (1 - 2 * HOLD));
  const delay = (index / Math.max(1, count - 1)) * STAGGER;
  return ease(clamp((moving - delay) / (1 - STAGGER)));
}

export function mixPose(from: Pose, to: Pose, t: number): Pose {
  if (t <= 0) return from;
  if (t >= 1) return to;
  const mix = (a: number, b: number) => a + (b - a) * t;
  return {
    x: mix(from.x, to.x),
    y: mix(from.y, to.y),
    scale: mix(from.scale, to.scale),
    rotate: mix(from.rotate, to.rotate),
    flip: mix(from.flip, to.flip),
    opacity: mix(from.opacity, to.opacity),
    z: t < 0.5 ? from.z : to.z,
  };
}

/**
 * Posição na história (0 = prólogo, 1 = primeiro capítulo…) dada a altura da leitura e o
 * centro de cada cena na página, em ordem.
 */
export function storyPosition(centers: readonly number[], reading: number): number {
  const last = centers.length - 1;
  if (last < 0 || reading <= centers[0]!) return 0;
  for (let i = 0; i < last; i++) {
    const from = centers[i]!;
    const to = centers[i + 1]!;
    if (reading < to) return i + (reading - from) / Math.max(1, to - from);
  }
  return last;
}
