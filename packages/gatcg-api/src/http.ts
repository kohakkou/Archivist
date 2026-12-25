import { ApiError } from './errors';

/**
 * Assinatura mínima de fetch usada pelo cliente. Não usamos `typeof fetch`
 * porque, no Bun, esse tipo inclui extensões (ex.: `fetch.preconnect`) que
 * dublês de teste e outros ambientes não têm.
 */
export type FetchFn = (url: string, init: RequestInit) => Promise<Response>;

export interface HttpClientOptions {
  readonly baseUrl: string;
  readonly timeoutMs: number;
  readonly retries: number;
  readonly retryBaseDelayMs: number;
  /** Injetável para testes. Padrão: `globalThis.fetch`. */
  readonly fetchFn?: FetchFn;
  /** Injetável para testes. Padrão: `setTimeout`. */
  readonly sleep?: (ms: number) => Promise<void>;
  /** Cabeçalhos extras em toda requisição (ex.: `User-Agent`). Padrão: nenhum. */
  readonly headers?: Readonly<Record<string, string>>;
}

export type QueryValue =
  string | number | boolean | readonly (string | number)[] | null | undefined;
export type Query = Readonly<Record<string, QueryValue>>;

export interface RequestOptions {
  readonly query?: Query;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Monta a query string. Arrays viram parâmetros repetidos (`type=A&type=B`),
 * forma aceita pela API para filtros de lista. `null`/`undefined` são omitidos.
 */
export function buildUrl(baseUrl: string, path: string, query?: Query): string {
  const url = new URL(path, baseUrl);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === null || value === undefined) continue;
      if (Array.isArray(value)) {
        for (const item of value) url.searchParams.append(key, String(item));
      } else {
        url.searchParams.append(key, String(value));
      }
    }
  }
  return url.toString();
}

/**
 * Cliente HTTP mínimo para JSON, com timeout, novas tentativas
 * com backoff exponencial (erros transitórios) e erros tipados.
 */
export class HttpClient {
  private readonly options: HttpClientOptions;
  private readonly fetchFn: FetchFn;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(options: HttpClientOptions) {
    this.options = options;
    this.fetchFn = options.fetchFn ?? ((url, init) => globalThis.fetch(url, init));
    this.sleep = options.sleep ?? defaultSleep;
  }

  async requestJson(path: string, opts: RequestOptions = {}): Promise<unknown> {
    const url = buildUrl(this.options.baseUrl, path, opts.query);
    const text = await this.request(url, 'application/json');
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new ApiError('invalid-response', 'Resposta não é JSON válido', url, 200);
    }
  }

  /** Corpo da resposta como texto (ex.: `last-updated.txt`). */
  requestText(path: string, opts: RequestOptions = {}): Promise<string> {
    const url = buildUrl(this.options.baseUrl, path, opts.query);
    return this.request(url, 'text/plain, */*');
  }

  private async request(url: string, accept: string): Promise<string> {
    const maxAttempts = this.options.retries + 1;

    for (let attempt = 1; ; attempt++) {
      try {
        return await this.attempt(url, accept);
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        if (!error.isRetryable || attempt === maxAttempts) throw error;
        await this.sleep(this.options.retryBaseDelayMs * 2 ** (attempt - 1));
      }
    }
  }

  private async attempt(url: string, accept: string): Promise<string> {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.options.timeoutMs);

    // O timeout cobre a requisição inteira, inclusive a leitura do corpo.
    const failure = (error: unknown, status: number | null): ApiError => {
      if (timedOut) {
        return new ApiError(
          'timeout',
          `Tempo limite excedido (${this.options.timeoutMs} ms)`,
          url,
          status,
        );
      }
      return new ApiError('network', `Falha de rede: ${describe(error)}`, url, status);
    };

    try {
      const headers: Record<string, string> = { ...this.options.headers, Accept: accept };
      const init: RequestInit = { method: 'GET', signal: controller.signal, headers };

      let response: Response;
      try {
        response = await this.fetchFn(url, init);
      } catch (error) {
        throw failure(error, null);
      }

      if (!response.ok) {
        const kind =
          response.status === 404 ? 'not-found' : response.status === 429 ? 'rate-limited' : 'http';
        throw new ApiError(kind, `HTTP ${response.status}`, url, response.status);
      }

      try {
        return await response.text();
      } catch (error) {
        throw failure(error, response.status);
      }
    } finally {
      clearTimeout(timer);
    }
  }
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
