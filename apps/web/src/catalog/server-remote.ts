import { messages } from '../i18n/store';
import {
  isCatalogMeta,
  isCatalogSnapshot,
  type CatalogMeta,
  type CatalogRemote,
  type CatalogSnapshot,
} from '@ga-deckbuilder/core';

export type CatalogRemoteErrorKind = 'network' | 'timeout' | 'unavailable' | 'http' | 'invalid';

export class CatalogRemoteError extends Error {
  override readonly name = 'CatalogRemoteError';
  constructor(
    readonly kind: CatalogRemoteErrorKind,
    message: string,
  ) {
    super(message);
  }
}

const TIMEOUT_MS = 30_000;

/** Busca o snapshot do catálogo no servidor do deckbuilder (`apps/server`). */
export class ServerCatalogRemote implements CatalogRemote {
  constructor(private readonly baseUrl: string) {}

  async getMeta(signal?: AbortSignal): Promise<CatalogMeta> {
    const data = await this.getJson('/api/catalog/meta', signal);
    if (!isCatalogMeta(data)) {
      throw new CatalogRemoteError('invalid', messages().catalogErrors.invalidMeta);
    }
    return data;
  }

  async getSnapshot(signal?: AbortSignal): Promise<CatalogSnapshot> {
    const data = await this.getJson('/api/catalog', signal);
    if (!isCatalogSnapshot(data)) {
      throw new CatalogRemoteError('invalid', messages().catalogErrors.invalidCatalog);
    }
    return data;
  }

  private async getJson(path: string, signal?: AbortSignal): Promise<unknown> {
    const timeout = AbortSignal.timeout(TIMEOUT_MS);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    /** Falha de transporte, na resposta ou no meio do corpo dela. */
    const transportError = (error: unknown): unknown =>
      signal?.aborted
        ? error
        : timeout.aborted
          ? new CatalogRemoteError('timeout', messages().catalogErrors.timeout)
          : new CatalogRemoteError('network', messages().catalogErrors.network);
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        signal: combined,
        headers: { Accept: 'application/json' },
      });
    } catch (error) {
      throw transportError(error);
    }
    if (response.status === 503) {
      throw new CatalogRemoteError('unavailable', messages().catalogErrors.notReady);
    }
    if (!response.ok) {
      const status = response.status;
      throw new CatalogRemoteError('http', messages().catalogErrors.http(status));
    }
    try {
      return (await response.json()) as unknown;
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw transportError(error);
      throw new CatalogRemoteError('invalid', messages().catalogErrors.invalidJson);
    }
  }
}
