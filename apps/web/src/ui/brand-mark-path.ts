/**
 * Desenho do emblema, em uma caixa de 32×32: a letra A com um losango no lugar do traço.
 * Simétrica, com os lados do losango paralelos às pernas (inclinação 11/23) e folga igual.
 * Fonte única: componente, imagens exportadas e ícones (`bun run brand:assets`) usam este.
 */
export const BRAND_MARK_SIZE = 32;
export const BRAND_MARK_PATH =
  'M16 3.1 27 26.1c.4.8 1 1.2 1.9 1.3l1.2.1v1.4H21.5v-1.4l1.3-.1c.9-.1 1.2-.6.9-1.5L16 9.8 8.3 25.9c-.3.9 0 1.4.9 1.5l1.3.1v1.4H1.9v-1.4l1.2-.1c.9-.1 1.5-.5 1.9-1.3zM16 13.85l3.12 6.52-3.12 6.52-3.12-6.52z';
