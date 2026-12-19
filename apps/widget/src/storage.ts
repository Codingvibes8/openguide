export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface KeyValueStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

/** localStorage wrapper with an in-memory fallback for privacy modes / sandboxes. */
export function createStore(backing?: StorageLike | null): KeyValueStore {
  let store: StorageLike | null = backing ?? null;
  if (backing === undefined) {
    try {
      store = globalThis.localStorage;
    } catch {
      store = null;
    }
  }
  const memory = new Map<string, string>();
  return {
    get(key) {
      try {
        if (store) return store.getItem(key);
      } catch {
        // fall through to memory
      }
      return memory.get(key) ?? null;
    },
    set(key, value) {
      memory.set(key, value);
      try {
        store?.setItem(key, value);
      } catch {
        // memory already holds the value
      }
    },
    remove(key) {
      memory.delete(key);
      try {
        store?.removeItem(key);
      } catch {
        // ignore
      }
    },
  };
}

export const doneKey = (flowId: string): string => `og_done_${flowId}`;
export const checklistKey = (flowId: string): string => `og_check_${flowId}`;
