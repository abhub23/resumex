export const VIEW_DOCUMENT_STORAGE_KEY = "texview.view-document";
export const DOCUMENT_LOADING_SNAPSHOT = "__texview_loading__";
export const DOCUMENT_STORAGE_ERROR_SNAPSHOT = "__texview_storage_error__";

export type StoredDocument = {
  name: string;
  source: string;
  displayName?: string;
};

export function isStoredDocument(value: unknown): value is StoredDocument {
  if (typeof value !== "object" || value === null) return false;
  if ("displayName" in value && value.displayName !== undefined && typeof value.displayName !== "string") {
    return false;
  }
  return (
    "name" in value &&
    typeof value.name === "string" &&
    "source" in value &&
    typeof value.source === "string"
  );
}

export function subscribeToDocument(onStoreChange: () => void) {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === VIEW_DOCUMENT_STORAGE_KEY) {
      onStoreChange();
    }
  };

  window.addEventListener("storage", handleStorage);
  return () => window.removeEventListener("storage", handleStorage);
}

export function getDocumentSnapshot(): string | null {
  try {
    return localStorage.getItem(VIEW_DOCUMENT_STORAGE_KEY);
  } catch {
    return DOCUMENT_STORAGE_ERROR_SNAPSHOT;
  }
}

export function getServerDocumentSnapshot() {
  return DOCUMENT_LOADING_SNAPSHOT;
}
