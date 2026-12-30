import { describe, expect, it } from 'bun:test';
import { normalizeText } from './catalog/search';
import { LOCALES, isLocale, localeForLanguage } from './i18n';
import { USAGE_LOCALES } from './usage/usage';

describe('idiomas da interface', () => {
  it('reconhece só os idiomas que existem', () => {
    expect(LOCALES.every(isLocale)).toBe(true);
    expect(isLocale('ja')).toBe(true);
    expect(isLocale('fr')).toBe(false);
  });

  it('segue o idioma do navegador: português, japonês e inglês para o resto', () => {
    expect(['pt-BR', 'pt-PT', 'pt', 'PT-br'].map(localeForLanguage)).toEqual(
      Array(4).fill('pt-BR'),
    );
    expect(['ja', 'ja-JP'].map(localeForLanguage)).toEqual(['ja', 'ja']);
    expect(['en-US', 'fr', 'es-MX', 'jam', '', undefined].map(localeForLanguage)).toEqual(
      Array(6).fill('en'),
    );
  });

  it('todo idioma da interface é aceito na contagem de uso', () => {
    expect([...USAGE_LOCALES].sort()).toEqual([...LOCALES].sort());
  });

  it('a busca aceita letras de largura cheia (teclado japonês)', () => {
    expect(normalizeText('Ｓｉｌｖｉｅ')).toBe(normalizeText('Silvie'));
  });
});
