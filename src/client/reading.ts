// Where the person stopped in each document they read (PDF, Word, ePub, or any page opened in
// reading mode), and the list of what they read recently. Device-local, in `meta`, like the
// settings: it never syncs, and removing an entry only takes it off the list (the document stays).

import { eq } from "drizzle-orm";
import { meta } from "../schema/client";
import type { LumenDb } from "./driver";

const KEY = "reading";
const MAX = 40;

export type ReadingLook = "lumen" | "paper";

export interface ReadingSpot {
  pageId: string;
  /** The title when last read, so the list shows something before the page loads. */
  title: string;
  /** "pdf" | "docx" | "epub" | "page": what the document came from, for its icon. */
  kind: string;
  /** How it was being read: as Lumen text or as the original pages. */
  look: ReadingLook;
  /** How far through, 0..1 (Lumen text reflows, so its page number alone can't be kept). */
  progress: number;
  /** The page number (from 0) and the count, as last shown. */
  page: number;
  pages: number;
  /** Last read, epoch ms. */
  at: number;
}

export function createReading(db: LumenDb) {
  let cache: ReadingSpot[] | undefined;
  const listeners = new Set<(list: ReadingSpot[]) => void>();

  const load = async (): Promise<ReadingSpot[]> => {
    if (cache) return cache;
    const [row] = await db.select().from(meta).where(eq(meta.key, KEY));
    try {
      cache = row ? (JSON.parse(row.value) as ReadingSpot[]) : [];
    } catch {
      cache = [];
    }
    return cache;
  };
  const save = async (list: ReadingSpot[]) => {
    cache = list;
    const value = JSON.stringify(list);
    await db.insert(meta).values({ key: KEY, value }).onConflictDoUpdate({ target: meta.key, set: { value } });
    for (const l of listeners) l(list);
  };

  return {
    /** Recently read, newest first. */
    list: load,
    /** Where this document was left, if it was read on this device. */
    async get(pageId: string): Promise<ReadingSpot | undefined> {
      return (await load()).find((s) => s.pageId === pageId);
    },
    /** Remembers the spot (and moves the document to the top of the list). */
    async remember(spot: Omit<ReadingSpot, "at"> & { at?: number }): Promise<void> {
      const list = (await load()).filter((s) => s.pageId !== spot.pageId);
      const progress = Math.min(1, Math.max(0, Number.isFinite(spot.progress) ? spot.progress : 0));
      await save([{ ...spot, progress, at: spot.at ?? Date.now() }, ...list].slice(0, MAX));
    },
    /** Takes a document off the recent list. */
    async forget(pageId: string): Promise<void> {
      const list = await load();
      if (list.some((s) => s.pageId === pageId)) await save(list.filter((s) => s.pageId !== pageId));
    },
    async clear(): Promise<void> {
      await save([]);
    },
    onChange(listener: (list: ReadingSpot[]) => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Forgets the cache (after the device is cleared for another account). */
    reset() {
      cache = undefined;
    },
  };
}

export type Reading = ReturnType<typeof createReading>;
