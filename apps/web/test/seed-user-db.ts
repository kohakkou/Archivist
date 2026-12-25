import { USER_DB_NAME } from '../src/persistence/user-db';

/** Stores do banco atual, escritos à mão: não derive do código testado. */
export const USER_STORES = [
  'binders',
  'decks',
  'syncBases',
  'tierlists',
  'tournamentPhotos',
  'tournaments',
  'wantlists',
];

/**
 * Banco do usuário como a versão `version` do app o deixava, com um registro em cada store de
 * `records`. A estrutura antiga é escrita à mão em `createStores` (não use `upgradeUserDb`).
 */
export function seedUserDb(
  factory: IDBFactory,
  version: number,
  createStores: (db: IDBDatabase) => void,
  records: Record<string, unknown>,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = factory.open(USER_DB_NAME, version);
    request.onupgradeneeded = () => createStores(request.result);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(Object.keys(records), 'readwrite');
      for (const [store, record] of Object.entries(records)) tx.objectStore(store).put(record);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    };
    request.onerror = () => reject(request.error);
  });
}
