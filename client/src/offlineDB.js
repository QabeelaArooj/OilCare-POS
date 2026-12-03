import { openDB } from "idb";

// Keep existing DB_NAME so all previously saved local browser records remain intact.
const DB_NAME = "oilcare-pos-db";
const DB_VERSION = 3;

export const ALL_STORES = [
  "customers",
  "vehicles",
  "products",
  "suppliers",
  "purchases",
  "invoices",
  "payments",
  "supplierPayments",
  "expenses",
  "stockMovements",
  "users",
  "approvals",
  "auditLogs",
  "otherIncome",
  "loans",
  "loanInstallments",
  "notifications",
  "settings",
  "syncQueue",
  "syncMeta"
];

export const dbPromise = openDB(DB_NAME, DB_VERSION, {
  upgrade(db) {
    ALL_STORES.forEach((storeName) => {
      if (!db.objectStoreNames.contains(storeName)) {
        db.createObjectStore(storeName, { keyPath: "id" });
      }
    });
  }
});

// Save or update a record
export async function saveRecord(storeName, record) {
  const db = await dbPromise;
  return db.put(storeName, record);
}

// Get all records from a store
export async function getAllRecords(storeName) {
  const db = await dbPromise;
  return db.getAll(storeName);
}

// Delete a record
export async function deleteRecord(storeName, id) {
  const db = await dbPromise;
  return db.delete(storeName, id);
}

// Add or coalesce a pending sync operation in syncQueue (prevents duplicate queue entries)
export async function enqueueSyncOperation(storeName, action = "upsert", summary = "") {
  const db = await dbPromise;
  const queueId = `pending:${storeName}`;
  const existing = await db.get("syncQueue", queueId);
  const record = {
    id: queueId,
    storeName,
    action,
    summary: summary || `${storeName} updated`,
    count: (existing?.count || 0) + 1,
    createdAt: existing?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    synced: false
  };
  await db.put("syncQueue", record);
  return record;
}

// Get changes waiting to sync
export async function getPendingSync() {
  const db = await dbPromise;
  const records = await db.getAll("syncQueue");
  return records.filter((record) => !record.synced);
}

// Clear all pending sync entries after a successful central sync
export async function clearSyncedQueue(syncedIds) {
  const db = await dbPromise;
  const tx = db.transaction("syncQueue", "readwrite");
  for (const id of syncedIds) {
    await tx.store.delete(id);
  }
  await tx.done;
}

// Persist sync metadata (lastSyncAt, lastError)
export async function saveSyncMeta(meta) {
  const db = await dbPromise;
  return db.put("syncMeta", { id: "sync-status", ...meta });
}

export async function getSyncMeta() {
  const db = await dbPromise;
  return (await db.get("syncMeta", "sync-status")) || null;
}
