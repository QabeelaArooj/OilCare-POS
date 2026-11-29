
import { useEffect, useState } from "react";
import { dbPromise } from "./offlineDB";

const INIT_MARKER_ID = "__oilcare_initialized__";

export function useOfflineCollection(storeName, initialData = []) {
  const [records, setRecords] = useState(initialData);
  const [loaded, setLoaded] = useState(false);

  // Load records safely from IndexedDB
  useEffect(() => {
    let active = true;

    async function loadRecords() {
      try {
        const db = await dbPromise;

        const tx = db.transaction(storeName, "readwrite");
        const store = tx.objectStore(storeName);

        const savedRecords = await store.getAll();

        const initialized = savedRecords.some(
          record => record.id === INIT_MARKER_ID
        );

        const actualRecords = savedRecords.filter(
          record => record.id !== INIT_MARKER_ID
        );

        let finalRecords = actualRecords;

        // First-time initialization only
        if (!initialized) {
          if (actualRecords.length === 0) {
            finalRecords = initialData;

            for (const record of initialData) {
              await store.put(record);
            }
          }

          await store.put({
            id: INIT_MARKER_ID,
            initialized: true
          });
        }

        await tx.done;

        if (active) {
          setRecords(finalRecords);
          setLoaded(true);
        }
      } catch (error) {
        console.error(`Failed to load ${storeName}:`, error);

        if (active) {
          setLoaded(true);
        }
      }
    }

    setLoaded(false);
    loadRecords();

    return () => {
      active = false;
    };
  }, [storeName]);

  // Save updated records to IndexedDB
  useEffect(() => {
    if (!loaded) return;

    async function saveRecords() {
      try {
        const db = await dbPromise;

        const tx = db.transaction(storeName, "readwrite");
        const store = tx.objectStore(storeName);

        await store.clear();

        for (const record of records) {
          await store.put(record);
        }

        // Preserve initialization marker even when collection is empty
        await store.put({
          id: INIT_MARKER_ID,
          initialized: true
        });

        await tx.done;
      } catch (error) {
        console.error(`Failed to save ${storeName}:`, error);
      }
    }

    saveRecords();
  }, [records, loaded, storeName]);

  return [records, setRecords, loaded];
}
