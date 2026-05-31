import { STORAGE_KEYS } from "@/lib/app-config";

export function readAuthSnapshot() {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEYS.AUTH_SNAPSHOT);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function safeStorageSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable in restricted mobile webviews.
  }
}

export function updateLocalAuthSnapshot(patch) {
  if (typeof window === "undefined") {
    return;
  }

  const current = readAuthSnapshot();
  if (!current) {
    return;
  }

  safeStorageSet(
    STORAGE_KEYS.AUTH_SNAPSHOT,
    JSON.stringify({
      ...current,
      ...patch,
      persistedAt: Date.now(),
    }),
  );
}
