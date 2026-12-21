import { describe, expect, test } from 'bun:test';
import { prepareNames } from '../src/features/export/image-names';

/** Cada caractere mede 1 unidade por ponto de fonte. */
const measure = (text: string) => text.length;

describe('nomes sob as cartas da imagem', () => {
  test('nomes que cabem ficam em uma linha, no tamanho máximo', () => {
    const { size, lines } = prepareNames(['Tera Sight'], measure)(100, 10, 5);
    expect(size).toBe(10);
    expect(lines.get('Tera Sight')).toEqual(['Tera Sight']);
  });

  test('nome longo quebra em duas linhas equilibradas, sem diminuir a letra', () => {
    const { size, lines } = prepareNames(['Silvie, Wilds Whisperer'], measure)(130, 10, 5);
    expect(size).toBe(10);
    expect(lines.get('Silvie, Wilds Whisperer')).toEqual(['Silvie, Wilds', 'Whisperer']);
  });

  test('o tamanho é um só: o nome mais apertado vale para todos', () => {
    const { size, lines } = prepareNames(['Dungeon Guide', 'Slime'], measure)(56, 10, 5);
    expect(size).toBe(8);
    expect(lines.get('Dungeon Guide')).toEqual(['Dungeon', 'Guide']);
    expect(lines.get('Slime')).toEqual(['Slime']);
  });

  test('no tamanho mínimo, usa três linhas antes de cortar', () => {
    const { size, lines } = prepareNames(['Viridian Protective Trinket'], measure)(100, 12, 10);
    expect(size).toBe(10);
    expect(lines.get('Viridian Protective Trinket')).toEqual(['Viridian', 'Protective', 'Trinket']);
  });

  test('palavra que não cabe em três linhas diminui a letra, até o piso', () => {
    const fit = prepareNames(['Horn of Beastcalling'], measure);
    expect(fit(96, 12, 10, 6)).toEqual({
      size: 8,
      lines: new Map([['Horn of Beastcalling', ['Horn of', 'Beastcalling']]]),
    });
    expect(fit(48, 12, 10, 6).size).toBe(6);
  });
});
