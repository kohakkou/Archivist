import {
  isPriceMeta,
  isPriceSnapshot,
  type PriceMeta,
  type PriceSnapshot,
  type VersionedRemote,
} from '@ga-deckbuilder/core';

/**
 * Busca os preços no servidor do deckbuilder (`/api/prices`), como o catálogo.
 * 404 (build estático sem preços) e 503 (servidor sem preços ainda) contam
 * como "indisponível", como qualquer outra falha: `PricesContext` não separa os motivos.
 */
const TIMEOUT_MS = 30_000;

export class ServerPriceRemote implements VersionedRemote<PriceSnapshot, PriceMeta> {
  constructor(private readonly baseUrl: string) {}

  async getMeta(signal?: AbortSignal): Promise<PriceMeta> {
    const data = await this.getJson('/api/prices/meta', signal);
    if (!isPriceMeta(data)) throw new Error('prices: invalid');
    return data;
  }

  async getSnapshot(signal?: AbortSignal): Promise<PriceSnapshot> {
    const data = await this.getJson('/api/prices', signal);
    if (!isPriceSnapshot(data)) throw new Error('prices: invalid');
    return data;
  }

  private async getJson(path: string, signal?: AbortSignal): Promise<unknown> {
    const timeout = AbortSignal.timeout(TIMEOUT_MS);
    const response = await fetch(`${this.baseUrl}${path}`, {
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw new Error(`prices: HTTP ${response.status}`);
    return (await response.json()) as unknown;
  }
}
