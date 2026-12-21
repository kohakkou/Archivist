import { describe, expect, test } from 'bun:test';
import type { CatalogCard } from '@ga-deckbuilder/core';
import {
  COMPANIONS,
  COPIES,
  CURVE_COLUMNS,
  SCENES,
  curveColumn,
  mixPose,
  pickCast,
  shortName,
  storyPoses,
  storyPosition,
  travel,
} from '../src/features/home/story';

/** Carta mínima inventada: só os campos que o sorteio lê. */
function card(id: string, over: Partial<CatalogCard>): CatalogCard {
  return {
    id,
    name: id,
    types: ['ALLY'],
    classes: ['TAMER'],
    elements: ['NORM'],
    cost: { kind: 'reserve', value: 2 },
    level: null,
    legality: null,
    defaultEditionId: null,
    editions: [{ id: `e-${id}`, imagePath: `/${id}.jpg`, isDefault: true }],
    ...over,
  } as unknown as CatalogCard;
}

const champion = (id: string, over: Partial<CatalogCard> = {}) =>
  card(id, { types: ['CHAMPION'], level: 3, elements: ['TERA'], cost: null, ...over });

const pool = Array.from({ length: 40 }, (_, i) =>
  card(`c${String(i).padStart(2, '0')}`, { cost: { kind: 'reserve', value: i % 8 } }),
);

describe('elenco da página inicial', () => {
  test('companhia da classe e do elemento do Champion, em ordem de custo', () => {
    const cast = pickCast(
      [
        champion('silvie'),
        ...pool,
        card('outra-classe', { classes: ['MAGE'] }),
        card('outro-elemento', { elements: ['FIRE'] }),
        card('regalia', { types: ['REGALIA'] }),
        card('limitada', { legality: { STANDARD: { limit: 1 } } }),
      ],
      0.3,
    )!;
    expect(cast.champion.id).toBe('silvie');
    expect(cast.companions).toHaveLength(COMPANIONS);
    expect(new Set(cast.companions.map((c) => c.id)).size).toBe(COMPANIONS);
    expect(cast.companions.every((c) => c.id.startsWith('c'))).toBe(true);
    const columns = cast.companions.map(curveColumn);
    expect(columns).toEqual([...columns].sort((a, b) => a - b));
    expect(Math.max(...columns)).toBeLessThan(CURVE_COLUMNS);
  });

  test('Champion sem companhia suficiente passa a vez; sem nenhum, não há elenco', () => {
    const alone = champion('a-sozinho', { classes: ['MAGE'] });
    expect(pickCast([alone, champion('b'), ...pool], 0)?.champion.id).toBe('b');
    expect(pickCast([alone, ...pool], 0)).toBeNull();
    expect(pickCast([], 0.5)).toBeNull();
  });

  test('nome curto', () => {
    expect(shortName('Silvie, Slime Sovereign')).toBe('Silvie');
    expect(shortName('Diao Chan')).toBe('Diao Chan');
  });
});

describe('cenas', () => {
  const poses = storyPoses([0, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 4, 4, 5]);

  test('toda cena posiciona todas as cartas', () => {
    expect(poses).toHaveLength(SCENES);
    for (const scene of poses) expect(scene).toHaveLength(1 + COMPANIONS + COPIES);
  });

  test('a protagonista começa e termina virada, e se revela no encontro', () => {
    expect(poses.map((scene) => scene[0]!.flip)).toEqual([180, 180, 0, 0, 0, 0, 0, 180]);
  });

  test('as cópias extras só aparecem na prova', () => {
    const visible = poses.map((scene) => scene.slice(1 + COMPANIONS).some((p) => p.opacity > 0));
    expect(visible).toEqual([false, false, false, false, true, false, false, false]);
  });
});

describe('rolagem', () => {
  test('posição entre os centros das cenas, presa nas pontas', () => {
    expect(storyPosition([100, 300, 700], 50)).toBe(0);
    expect(storyPosition([100, 300, 700], 200)).toBe(0.5);
    expect(storyPosition([100, 300, 700], 500)).toBe(1.5);
    expect(storyPosition([100, 300, 700], 900)).toBe(2);
  });

  test('cada carta parte de uma cena e chega na outra, em sequência', () => {
    for (const i of [0, 9, 18]) {
      expect(travel(0.1, i, 19)).toBe(0);
      expect(travel(0.9, i, 19)).toBe(1);
    }
    expect(travel(0.5, 0, 19)).toBeGreaterThan(travel(0.5, 18, 19));
    const [from, to] = [storyPoses([])[0]![0]!, storyPoses([])[1]![0]!];
    expect(mixPose(from, to, 0)).toEqual(from);
    expect(mixPose(from, to, 1)).toEqual(to);
  });
});
