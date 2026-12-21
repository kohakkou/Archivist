/**
 * Nomes sob as cartas da imagem: um tamanho de letra só para a imagem inteira e até duas
 * linhas por nome (três, se nem assim couber num tamanho confortável), para não cortar nomes
 * longos nem misturar tamanhos na mesma fileira.
 */

/** Largura de um texto por unidade de tamanho de fonte (a largura escala com o tamanho). */
export type MeasureName = (text: string) => number;

export interface NameLayout {
  readonly size: number;
  readonly lines: ReadonlyMap<string, readonly string[]>;
}

interface Split {
  readonly lines: readonly string[];
  /** Largura da linha mais larga, por unidade de fonte. */
  readonly width: number;
}

/** A quebra em `count` linhas com a linha mais larga menor possível (`null`: faltam palavras). */
function bestSplit(words: readonly string[], count: number, measure: MeasureName): Split | null {
  if (words.length < count) return null;
  if (count === 1) {
    const line = words.join(' ');
    return { lines: [line], width: measure(line) };
  }
  let best: Split | null = null;
  for (let i = 1; i <= words.length - count + 1; i++) {
    const first = words.slice(0, i).join(' ');
    const rest = bestSplit(words.slice(i), count - 1, measure);
    if (!rest) continue;
    const width = Math.max(measure(first), rest.width);
    if (!best || width < best.width) best = { lines: [first, ...rest.lines], width };
  }
  return best;
}

/** Prepara os nomes uma vez; a função devolvida é barata e serve para testar larguras. */
export function prepareNames(names: Iterable<string>, measure: MeasureName) {
  const items = [...new Set(names)].map((name) => {
    const words = name.split(/\s+/).filter(Boolean);
    const whole: Split = { lines: [name], width: measure(name) };
    const two = bestSplit(words, 2, measure) ?? whole;
    return { name, whole, two, three: bestSplit(words, 3, measure) ?? two };
  });
  /**
   * Maior tamanho até `max` em que todos os nomes cabem em `width`: até `min` com duas linhas,
   * daí para baixo com três, e nunca menor que `floor` (só então uma palavra é cortada).
   */
  return (width: number, max: number, min: number, floor = min): NameLayout => {
    let size = max;
    for (const { whole, two } of items)
      size = Math.min(size, width / Math.min(whole.width, two.width));
    size = Math.max(min, size);
    for (const { whole, two, three } of items)
      size = Math.min(size, width / Math.min(whole.width, two.width, three.width));
    size = Math.max(floor, size);
    const fits = (split: Split) => split.width * size <= width * 1.0001;
    return {
      size,
      lines: new Map(
        items.map(({ name, whole, two, three }) => [
          name,
          (fits(whole) ? whole : fits(two) ? two : three).lines,
        ]),
      ),
    };
  };
}
