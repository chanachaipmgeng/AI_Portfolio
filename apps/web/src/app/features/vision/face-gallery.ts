const DB_NAME = 'ai-portfolio-face-gallery';
const STORE = 'faces';
const DB_VERSION = 1;

export type FaceGalleryEntry = {
  id: string;
  name: string;
  descriptor: number[];
  createdAt: string;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

function idbRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

export async function listFaceGallery(): Promise<FaceGalleryEntry[]> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, 'readonly');
    const rows = await idbRequest(tx.objectStore(STORE).getAll());
    return (rows as FaceGalleryEntry[]).sort((a, b) => a.name.localeCompare(b.name));
  } finally {
    db.close();
  }
}

export async function upsertFaceGalleryEntry(
  name: string,
  descriptor: number[],
): Promise<FaceGalleryEntry> {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error('Name required');
  }
  const existing = await listFaceGallery();
  const prior = existing.find((e) => e.name.toLowerCase() === trimmed.toLowerCase());
  const entry: FaceGalleryEntry = {
    id: prior?.id ?? crypto.randomUUID(),
    name: trimmed,
    descriptor: Array.from(descriptor),
    createdAt: new Date().toISOString(),
  };
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, 'readwrite');
    await idbRequest(tx.objectStore(STORE).put(entry));
    return entry;
  } finally {
    db.close();
  }
}

export async function deleteFaceGalleryEntry(id: string): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, 'readwrite');
    await idbRequest(tx.objectStore(STORE).delete(id));
  } finally {
    db.close();
  }
}

export async function clearFaceGallery(): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, 'readwrite');
    await idbRequest(tx.objectStore(STORE).clear());
  } finally {
    db.close();
  }
}
