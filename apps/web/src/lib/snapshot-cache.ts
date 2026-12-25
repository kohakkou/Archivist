import type { VersionedCache } from '@ga-deckbuilder/core';
import { createDatabaseOpener, promisifyRequest, transactionDone } from './idb';

const KEY = 'snapshot';

/** Cache de um snapshot inteiro num único registro de um banco IndexedDB próprio. */
export class IndexedDbSnapshotCache<S> implements VersionedCache<S> {
  private readonly open: () => Promise<IDBDatabase>;

  constructor(
    name: string,
    private readonly store: string,
    private readonly isValid: (value: unknown) => value is S,
    factory?: IDBFactory,
  ) {
    this.open = createDatabaseOpener({
      name,
      version: 1,
      factory,
      upgrade: (db) => {
        if (!db.objectStoreNames.contains(store)) db.createObjectStore(store);
      },
    });
  }

  async get(): Promise<S | null> {
    const db = await this.open();
    const value: unknown = await promisifyRequest(
      db.transaction(this.store, 'readonly').objectStore(this.store).get(KEY),
    );
    // Esquema antigo ou dado corrompido: trata como ausente (será baixado de novo).
    return this.isValid(value) ? value : null;
  }

  async put(snapshot: S): Promise<void> {
    const db = await this.open();
    const tx = db.transaction(this.store, 'readwrite');
    tx.objectStore(this.store).put(snapshot, KEY);
    await transactionDone(tx);
  }
}
