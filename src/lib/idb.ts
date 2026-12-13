/** Minimal IndexedDB blob store for the Files module. */

const DB = "ember-files";
const STORE = "blobs";

export function createDatabase(name: string, upgrade: (db: IDBDatabase) => void) {
  let connection: Promise<IDBDatabase> | undefined;

  function clear(pending: Promise<IDBDatabase>) {
    if (connection === pending) connection = undefined;
  }

  function open(): Promise<IDBDatabase> {
    if (connection) return connection;
    const pending = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(name, 1);
      req.onupgradeneeded = () => upgrade(req.result);
      req.onsuccess = () => {
        const db = req.result;
        db.onclose = () => clear(pending);
        db.onversionchange = () => {
          clear(pending);
          db.close();
        };
        resolve(db);
      };
      req.onerror = () => reject(req.error);
    });
    connection = pending;
    pending.catch(() => clear(pending));
    return pending;
  }

  return async function transaction<T = void>(
    stores: string | string[],
    mode: IDBTransactionMode,
    run: (tx: IDBTransaction) => IDBRequest<T> | void,
  ): Promise<T | undefined> {
    let tx: IDBTransaction;
    for (let attempt = 0; ; attempt++) {
      const pending = open();
      const db = await pending;
      try {
        tx = db.transaction(stores, mode);
        break;
      } catch (error) {
        if ((error as { name?: unknown } | null)?.name !== "InvalidStateError") throw error;
        clear(pending);
        db.close();
        if (attempt > 0) throw error;
      }
    }

    return new Promise((resolve, reject) => {
      tx.onabort = () => reject(tx.error ?? new DOMException("Transaction aborted", "AbortError"));
      tx.onerror = (event) => reject(tx.error ?? (event.target as IDBRequest)?.error ?? new Error("Transaction failed"));
      const request = run(tx);
      tx.oncomplete = () => resolve(request?.result);
    });
  };
}

const transaction = createDatabase(DB, (db) => db.createObjectStore(STORE));

export async function putBlob(id: string, blob: Blob): Promise<void> {
  await transaction(STORE, "readwrite", (tx) => {
    tx.objectStore(STORE).put(blob, id);
  });
}

export async function getBlob(id: string): Promise<Blob | null> {
  const blob = await transaction<Blob>(STORE, "readonly", (tx) => tx.objectStore(STORE).get(id));
  return blob ?? null;
}

export async function deleteBlob(id: string): Promise<void> {
  await transaction(STORE, "readwrite", (tx) => {
    tx.objectStore(STORE).delete(id);
  });
}
