import type { StoredDeckProblem } from './deck-schema';

/** Leitura segura comum aos registros persistidos (interno: não exportado por `index.ts`). */

export type Raw = Record<string, unknown>;

export const isObject = (v: unknown): v is Raw =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export class ParseError extends Error {}

export function fail(message: string): never {
  throw new ParseError(message);
}

/** Texto obrigatório com teto de tamanho (spec 10: dados lidos não são confiáveis). */
export function str(raw: Raw, key: string, path: string, max: number): string {
  const value = raw[key];
  if (typeof value !== 'string') fail(`${path}.${key}: expected text`);
  if (value.length > max) fail(`${path}.${key}: more than ${max} characters`);
  return value;
}

/** Resultado da leitura: o registro sob a chave do seu tipo, ou o problema. */
export type ParseResult<K extends string, T> =
  | ({ readonly ok: true } & { readonly [P in K]: T })
  | { readonly ok: false; readonly problem: StoredDeckProblem; readonly message: string };

/** Confere a versão do esquema e lê o registro com `build`; `ParseError` vira problema. */
export function readRecord<K extends string, T>(
  kind: K,
  currentVersion: number,
  value: unknown,
  build: (raw: Raw, version: number) => T,
): ParseResult<K, T> {
  try {
    if (!isObject(value)) fail(`${kind}: expected an object`);
    const version = value['schemaVersion'];
    if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
      fail(`${kind}.schemaVersion: missing or invalid`);
    }
    if (version > currentVersion) {
      return {
        ok: false,
        problem: 'future-version',
        message:
          `${kind[0]!.toUpperCase()}${kind.slice(1)} saved by a newer version of the app ` +
          `(schema ${version}; this version understands up to ${currentVersion}).`,
      };
    }
    return { ok: true, [kind]: build(value, version) } as ParseResult<K, T>;
  } catch (error) {
    if (error instanceof ParseError)
      return { ok: false, problem: 'invalid', message: error.message };
    throw error;
  }
}

export function readRevision(raw: Raw, kind: string): number {
  const revision = raw['revision'];
  if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0) {
    fail(`${kind}.revision: expected an integer ≥ 0`);
  }
  return revision;
}
