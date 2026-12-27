/**
 * Cover images in IndexedDB (database `jamful`, store `covers`, key = coverId).
 * The background writes covers; pages read them with `getCoverObjectUrl`.
 */

const DB_NAME = "jamful";
const DB_VERSION = 1;
const STORE = "covers";

/** Longest edge of a stored cover, in pixels. */
export const COVER_MAX_WIDTH = 480;
export const COVER_MAX_HEIGHT = 300;
export const COVER_JPEG_QUALITY = 0.72;

const HOSTED = (import.meta.env.WXT_COVERS_BASE_URL || "https://jamful.social/covers").replace(/\/+$/, "");

/** A cover Jamful has itself. Loading it is a request to jamful.social (said on the privacy page). */
export function hostedCoverUrl(file: string): string {
  return `${HOSTED}/${file}`;
}

type CoverRow = { blob: Blob; createdAt: number };

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error("IndexedDB open failed"));
    };
  });
  return dbPromise;
}

async function tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = run(t.objectStore(STORE));
    let result: T;
    req.onsuccess = () => {
      result = req.result;
    };
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error ?? req.error ?? new Error("IndexedDB transaction failed"));
    t.onabort = () => reject(t.error ?? new Error("IndexedDB transaction aborted"));
  });
}

export async function putCover(coverId: string, blob: Blob): Promise<void> {
  await tx("readwrite", (s) => s.put({ blob, createdAt: Date.now() } satisfies CoverRow, coverId));
}

export async function getCoverBlob(coverId: string): Promise<Blob | null> {
  const row = (await tx("readonly", (s) => s.get(coverId))) as CoverRow | undefined;
  return row?.blob ?? null;
}

export async function deleteCover(coverId: string): Promise<void> {
  await tx("readwrite", (s) => s.delete(coverId));
}

export async function clearCovers(): Promise<void> {
  await tx("readwrite", (s) => s.clear());
}

// ---- Conversions (work in pages and in the service worker) -------------------

export async function blobToDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${blob.type || "image/jpeg"};base64,${btoa(binary)}`;
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

/** Downscale an image to a small JPEG. Uses OffscreenCanvas (available in workers and pages). */
export async function downscaleToJpeg(source: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(source);
  try {
    const scale = Math.min(1, COVER_MAX_WIDTH / bitmap.width, COVER_MAX_HEIGHT / bitmap.height);
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2d context unavailable");
    ctx.drawImage(bitmap, 0, 0, w, h);
    return await canvas.convertToBlob({ type: "image/jpeg", quality: COVER_JPEG_QUALITY });
  } finally {
    bitmap.close();
  }
}

// ---- Page helpers --------------------------------------------------------------

const objectUrls = new Map<string, Promise<string | null>>();

/**
 * Object URL for a cover, cached for the lifetime of the page. Returns null
 * when the cover does not exist. Call `forgetCoverObjectUrl` after replacing a cover.
 */
export function getCoverObjectUrl(coverId: string): Promise<string | null> {
  let p = objectUrls.get(coverId);
  if (!p) {
    p = getCoverBlob(coverId)
      .then((blob) => {
        if (blob) return URL.createObjectURL(blob);
        objectUrls.delete(coverId); // do not cache misses; the cover may be written later
        return null;
      })
      .catch(() => {
        objectUrls.delete(coverId);
        return null;
      });
    objectUrls.set(coverId, p);
  }
  return p;
}

export function forgetCoverObjectUrl(coverId: string): void {
  const p = objectUrls.get(coverId);
  objectUrls.delete(coverId);
  void p?.then((url) => {
    if (url) URL.revokeObjectURL(url);
  });
}
