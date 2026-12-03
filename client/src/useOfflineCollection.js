import { useEffect, useRef, useState } from "react";
import { dbPromise, enqueueSyncOperation } from "./offlineDB";

const INIT_MARKER_ID = "__oilcare_initialized__";

export function useOfflineCollection(storeName, initialData = [], options = {}) {
  const trackSync = options.trackSync !== false;
  const [records, setRecords] = useState(initialData);
  const [loaded, setLoaded] = useState(false);
  const initialDataRef = useRef(initialData);
  const skipNextSaveRef = useRef(true);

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
          (record) => record.id === INIT_MARKER_ID
        );
        const actualRecords = savedRecords.filter(
          (record) => record.id !== INIT_MARKER_ID
        );

        let finalRecords = actualRecords;

        // First-time initialization only (never overwrites existing data)
        if (!initialized) {
          if (actualRecords.length === 0 && initialDataRef.current.length > 0) {
            finalRecords = initialDataRef.current;
            for (const record of initialDataRef.current) {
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
          skipNextSaveRef.current = true;
          setRecords(finalRecords);
          setLoaded(true);
        }
      } catch (error) {
        console.error(`Failed to load ${storeName}:`, error);
        if (active) {
          skipNextSaveRef.current = true;
          setLoaded(true);
        }
      }
    }

    loadRecords();

    return () => {
      active = false;
    };
  }, [storeName]);

  // Save updated records to IndexedDB and queue sync when mutated by user
  useEffect(() => {
    if (!loaded) return;

    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }

    async function saveRecords() {
      try {
        const db = await dbPromise;
        const tx = db.transaction(storeName, "readwrite");
        const store = tx.objectStore(storeName);

        await store.clear();
        for (const record of records) {
          if (record && record.id !== undefined) {
            await store.put(record);
          }
        }

        await store.put({
          id: INIT_MARKER_ID,
          initialized: true
        });

        await tx.done;

        if (trackSync) {
          await enqueueSyncOperation(storeName, "upsert");
          window.dispatchEvent(new CustomEvent("bizmanager:queue-updated"));
        }
      } catch (error) {
        console.error(`Failed to save ${storeName}:`, error);
      }
    }

    saveRecords();
  }, [records, loaded, storeName, trackSync]);

  return [records, setRecords, loaded];
}
