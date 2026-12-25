export type PrefStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** `localStorage`, ou `null` quando o acesso falha (navegação privada restrita, testes). */
export function defaultStorage(): PrefStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
