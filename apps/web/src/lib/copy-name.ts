import { messages } from '../i18n/store';

/** Nome sugerido para uma cópia, respeitando o limite de tamanho. */
export function copyName(name: string, maxLength: number): string {
  const suffix = messages().deckList.copySuffix;
  return name.slice(0, maxLength - suffix.length) + suffix;
}
