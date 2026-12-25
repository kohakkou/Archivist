import type { StoredDeckProblem } from './deck-schema';
import type { ParseResult } from './stored-record';

/** Contrato e regras de persistência comuns a todos os registros com revisão. */

/** Registro lido do armazenamento: válido (sob a chave do tipo) ou ilegível, preservado. */
export type StoredRecord<K extends string, T> =
  | ({ readonly kind: K } & { readonly [P in K]: T })
  | {
      readonly kind: 'unreadable';
      readonly id: string;
      readonly problem: StoredDeckProblem;
      readonly message: string;
    };

export interface RecordRepository<T, R> {
  /** Todos os registros, válidos e ilegíveis. */
  list(): Promise<readonly R[]>;
  get(id: string): Promise<R | null>;
  /**
   * Grava se a revisão armazenada for `expectedRevision` (`null` = ainda não
   * existe). Devolve o registro gravado, com `revision` incrementada.
   * Lança `DeckRepositoryError` (`conflict`, `not-writable` ou `storage`).
   */
  save(value: T, expectedRevision: number | null): Promise<T>;
  delete(id: string): Promise<void>;
}

export type DeckRepositoryErrorKind =
  | 'conflict' // a revisão gravada difere da esperada (deck alterado em outra aba)
  | 'not-writable' // registro ilegível ou de versão mais nova: não sobrescrever
  | 'storage'; // falha do armazenamento (cota, IndexedDB indisponível…)

/** Detalhe para a interface: conflito por exclusão ou por alteração em outra aba. */
export type DeckRepositoryErrorReason = 'deleted' | 'changed' | 'quota';

/** Erro de persistência. `message` é técnico (inglês); a interface traduz por `kind`/`reason`. */
export class DeckRepositoryError extends Error {
  override readonly name = 'DeckRepositoryError';
  readonly reason: DeckRepositoryErrorReason | null;
  constructor(
    readonly kind: DeckRepositoryErrorKind,
    message: string,
    options?: { cause?: unknown; reason?: DeckRepositoryErrorReason },
  ) {
    super(message, options);
    this.reason = options?.reason ?? null;
  }
}

/** Converte um valor bruto armazenado em registro (usado pelas implementações). */
export const recordReader =
  <K extends string, T>(kind: K, parse: (value: unknown) => ParseResult<K, T>) =>
  (id: string, value: unknown): StoredRecord<K, T> => {
    const result = parse(value);
    if (result.ok) return { kind, [kind]: result[kind] } as StoredRecord<K, T>;
    return { kind: 'unreadable', id, problem: result.problem, message: result.message };
  };

/**
 * Regra de gravação comum às implementações: verifica a revisão e devolve o
 * registro a gravar, ou lança o erro apropriado.
 */
export const recordSaver =
  <K extends string, T extends { readonly revision: number }>(
    kind: K,
    parse: (value: unknown) => ParseResult<K, T>,
  ) =>
  (current: unknown, value: T, expectedRevision: number | null): T => {
    if (current === undefined) {
      if (expectedRevision !== null) {
        throw new DeckRepositoryError(
          'conflict',
          `The ${kind} was deleted in another tab or window.`,
          { reason: 'deleted' },
        );
      }
      return { ...value, revision: 1 };
    }
    const stored = parse(current);
    if (!stored.ok) throw new DeckRepositoryError('not-writable', stored.message);
    const { revision } = stored[kind];
    if (revision !== expectedRevision) {
      throw new DeckRepositoryError(
        'conflict',
        `The ${kind} was changed in another tab or window after it was opened here.`,
        { reason: 'changed' },
      );
    }
    return { ...value, revision: revision + 1 };
  };

/** Implementação em memória (testes e ambientes sem armazenamento). */
export class MemoryRecordRepository<
  T extends { readonly id: string },
  R,
> implements RecordRepository<T, R> {
  private readonly records = new Map<string, unknown>();

  constructor(
    private readonly toRecord: (id: string, value: unknown) => R,
    private readonly prepare: (current: unknown, value: T, expectedRevision: number | null) => T,
    initial: Iterable<readonly [string, unknown]> = [],
  ) {
    for (const [id, value] of initial) this.records.set(id, structuredClone(value));
  }

  async list(): Promise<readonly R[]> {
    return [...this.records].map(([id, value]) => this.toRecord(id, value));
  }

  async get(id: string): Promise<R | null> {
    return this.records.has(id) ? this.toRecord(id, this.records.get(id)) : null;
  }

  async save(value: T, expectedRevision: number | null): Promise<T> {
    const saved = this.prepare(this.records.get(value.id), value, expectedRevision);
    this.records.set(value.id, structuredClone(saved));
    return saved;
  }

  async delete(id: string): Promise<void> {
    this.records.delete(id);
  }
}
