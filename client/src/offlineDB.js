
import { openDB } from "idb";

const DB_NAME = "oilcare-pos-db";
const DB_VERSION = 2;

export const dbPromise = openDB(DB_NAME, DB_VERSION, {
  upgrade(db) {
    const stores = [
      "customers",
      "vehicles",
      "products",
      "suppliers",
      "purchases",
      "invoices",
      "payments",
      "supplierPayments", // New store for supplier payment history
      "expenses",
      "stockMovements",
      "users",
      "approvals",
      "auditLogs",
      "syncQueue"
    ];

    stores.forEach((storeName) => {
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

// Add a change to the sync queue
export async function addToSyncQueue(change) {
  const db = await dbPromise;

  const record = {
    ...change,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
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

// Remove a change after successful sync
export async function removeSyncedChange(id) {
  const db = await dbPromise;
  return db.delete("syncQueue", id);
}
