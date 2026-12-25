import { API_CONFIG } from './config';
import type { CatalogOptionGroups, DeckRuleset, FormatId } from '@ga-deckbuilder/core';
import type { ApiMetaDto } from './dto';
import { ApiError } from './errors';
import { HttpClient, type FetchFn, type Query } from './http';
import {
  parseDeckRuleset,
  parseMeta,
  parseOptions,
  parseSearchPage,
  type CardSearchPage,
} from './mappers';
import { ParseError } from './parse';

/**
 * Parâmetros de `/cards/search` usados pelo app. Os nomes seguem exatamente a
 * documentação oficial; todos são opcionais.
 */
export interface CardSearchParams {
  readonly page?: number;
  readonly page_size?: number;
}

export interface GatcgApiOptions {
  readonly baseUrl?: string;
  readonly fetchFn?: FetchFn;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly timeoutMs?: number;
  readonly retries?: number;
}

/**
 * Fachada única para a API oficial. Toda chamada HTTP do app passa por aqui;
 * as respostas são validadas e convertidas para modelos de domínio.
 */
export class GatcgApi {
  private readonly http: HttpClient;
  readonly baseUrl: string;

  constructor(options: GatcgApiOptions = {}) {
    this.baseUrl = options.baseUrl ?? API_CONFIG.baseUrl;
    this.http = new HttpClient({
      baseUrl: this.baseUrl,
      timeoutMs: options.timeoutMs ?? API_CONFIG.timeoutMs,
      retries: options.retries ?? API_CONFIG.retries,
      retryBaseDelayMs: API_CONFIG.retryBaseDelayMs,
      ...(options.fetchFn ? { fetchFn: options.fetchFn } : {}),
      ...(options.sleep ? { sleep: options.sleep } : {}),
    });
  }

  /** `GET /` — metadados do servidor; usado como verificação de disponibilidade. */
  getMeta(): Promise<ApiMetaDto> {
    return this.get('/', parseMeta);
  }

  /** `GET /cards/search` — uma página de resultados (máx. 50 cartas). */
  async searchCards(params: CardSearchParams = {}): Promise<CardSearchPage> {
    const pageSize = params.page_size ?? API_CONFIG.maxPageSize;
    if (pageSize < 1 || pageSize > API_CONFIG.maxPageSize) {
      throw new RangeError(`page_size deve estar entre 1 e ${API_CONFIG.maxPageSize}`);
    }
    return this.get('/cards/search', parseSearchPage, { ...params, page_size: pageSize });
  }

  /** `GET /option/search` — listas oficiais de valores (tipos, elementos, sets, raridades…). */
  getOptions(): Promise<CatalogOptionGroups> {
    return this.get('/option/search', parseOptions);
  }

  /** `GET /omnidex/decklist-validator?format=` — regras oficiais de construção por formato. */
  getDeckRuleset(format: FormatId): Promise<DeckRuleset> {
    return this.get('/omnidex/decklist-validator', parseDeckRuleset, { format });
  }

  private async get<T>(path: string, parse: (value: unknown) => T, query?: Query): Promise<T> {
    const json = await this.http.requestJson(path, query ? { query } : {});
    try {
      return parse(json);
    } catch (error) {
      if (error instanceof ParseError) {
        throw new ApiError(
          'invalid-response',
          `Formato inesperado: ${error.message}`,
          new URL(path, this.baseUrl).toString(),
        );
      }
      throw error;
    }
  }
}
