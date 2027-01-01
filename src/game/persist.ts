import { migrateSave, newAccount, SAVE_DB, SAVE_KEY, SAVE_STORE, type AccountSave } from "./schema";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(SAVE_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SAVE_STORE)) db.createObjectStore(SAVE_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadSave(): Promise<AccountSave> {
  try {
    const db = await openDb();
    const raw = await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(SAVE_STORE, "readonly");
      const req = tx.objectStore(SAVE_STORE).get(SAVE_KEY);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!raw) {
      const fresh = newAccount();
      await writeSave(fresh);
      return fresh;
    }
    return migrateSave(raw);
  } catch {
    const fallback = localStorage.getItem("pt.save");
    if (fallback) return migrateSave(JSON.parse(fallback));
    return newAccount();
  }
}

export async function writeSave(save: AccountSave): Promise<void> {
  localStorage.setItem("pt.save", JSON.stringify(save));
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SAVE_STORE, "readwrite");
      tx.objectStore(SAVE_STORE).put(save, SAVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // localStorage already holds the save
  }
}
