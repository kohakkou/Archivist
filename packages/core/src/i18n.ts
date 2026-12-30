/**
 * Idiomas das mensagens geradas pelo domínio (validação, importação, exportação).
 * O inglês é a referência; português e japonês são traduções mantidas em paralelo.
 */
export type Locale = 'en' | 'pt-BR' | 'ja';

export const LOCALES: readonly Locale[] = ['en', 'pt-BR', 'ja'];

export const DEFAULT_LOCALE: Locale = 'en';

export function isLocale(value: unknown): value is Locale {
  return (LOCALES as readonly unknown[]).includes(value);
}

/**
 * Idioma da interface para o idioma do navegador (`navigator.language`): português e japonês de
 * qualquer região; qualquer outro, inglês.
 */
export function localeForLanguage(tag: string | undefined): Locale {
  const language = tag?.toLowerCase().split('-')[0];
  return language === 'pt' ? 'pt-BR' : language === 'ja' ? 'ja' : DEFAULT_LOCALE;
}

/** "1 card" / "2 cards" — número + singular/plural. */
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
