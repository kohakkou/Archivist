import type { CatalogCard, EditionId, FormatId } from '../domain/card';
import type { ZoneId } from '../domain/zones';

/**
 * Tipos comuns dos importadores e exportadores (ver docs/IMPORT-EXPORT.md).
 *
 * Nenhum formato conhece a UI nem a persistência, e o modelo `Deck` nunca é
 * alterado por eles: exportadores leem, importadores produzem uma prévia.
 */

/** Resolve cartas do catálogo local. Fornecido pela camada de catálogo. */
export interface CardLookup {
  getById(id: string): CatalogCard | undefined;
  /** Todas as cartas com o nome exato (ignorando maiúsculas). Pode haver mais de uma. */
  findByName(name: string): readonly CatalogCard[];
  /** Cartas com nomes parecidos (sugestões para nomes não reconhecidos). */
  suggest(name: string, limit?: number): readonly CatalogCard[];
}

export interface ExportWarning {
  readonly code:
    'zone-not-supported' | 'card-not-in-catalog' | 'image-unavailable' | 'ambiguous-name';
  readonly message: string;
  readonly zone?: ZoneId;
}

export interface ExportResult<T> {
  readonly output: T;
  /** Limitações do formato que o usuário precisa conhecer antes de exportar. */
  readonly warnings: readonly ExportWarning[];
}

export type ImportIssueSeverity = 'error' | 'warning' | 'info';

export interface ImportIssue {
  readonly severity: ImportIssueSeverity;
  readonly code: string;
  readonly message: string;
  /** Linha (1-based) da entrada original, quando aplicável. */
  readonly line?: number;
}

/** Linha importada ainda não resolvida para uma carta única. */
export interface ImportCandidate {
  readonly zone: ZoneId;
  readonly quantity: number;
  readonly rawName: string;
  readonly line: number;
  /** 0 = não reconhecida; 1 = resolvida; >1 = ambígua (o usuário escolhe). */
  readonly matches: readonly CatalogCard[];
  /** Para nomes não reconhecidos: cartas com nomes parecidos. */
  readonly suggestions: readonly CatalogCard[];
  /** Edição escolhida, quando o formato a representa (código do deck). */
  readonly editionId?: EditionId | null;
}

export interface ImportPreview {
  readonly candidates: readonly ImportCandidate[];
  readonly issues: readonly ImportIssue[];
  /** Nome e formato do deck, quando o formato de origem os representa (código do deck). */
  readonly deckName?: string;
  readonly deckFormat?: FormatId;
}
