// Files on the device: the bytes of opened PDFs and Word documents, images and research files.
// A file is kept on the device first (so it opens offline at once), then uploaded after the
// next sync, when the server already knows the block it belongs to. Other devices download it
// the first time it's opened and keep it.

import { eq } from "drizzle-orm";
import { uuidv7 } from "../ids";
import { meta } from "../schema/client";
import type { AccountApi } from "./account";
import type { LumenDb } from "./driver";

/** Where an app keeps file bytes (desktop: the app data folder; phone: the document directory). */
export interface FileCache {
  put(id: string, data: Uint8Array): Promise<void>;
  get(id: string): Promise<Uint8Array | undefined>;
}

export interface FileRef {
  id: string;
  name: string;
  type: string;
  size: number;
}

/** Bytes in memory: tests, and builds with nowhere to keep files. */
export function memoryFileCache(): FileCache {
  const m = new Map<string, Uint8Array>();
  return { put: async (id, d) => void m.set(id, d), get: async (id) => m.get(id) };
}

const PENDING = "file_uploads";

interface Pending {
  id: string;
  spaceId: string;
  blockId: string;
  name: string;
  type: string;
  /** Last failure, for the UI (e.g. too big). */
  error?: string | undefined;
}

export const MAX_FILE_SIZE = 50 * 1024 * 1024;

/** A file's type from its name, when the system didn't say. */
export function mimeOf(name: string, given = ""): string {
  if (given) return given;
  const ext = name.toLowerCase().split(".").pop();
  const known: Record<string, string> = {
    pdf: "application/pdf",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
    txt: "text/plain",
    md: "text/markdown",
  };
  return known[ext ?? ""] ?? "application/octet-stream";
}

export function createFiles(db: LumenDb, account: AccountApi, cache: FileCache) {
  const readPending = async (): Promise<Pending[]> => {
    const raw = (await db.select().from(meta).where(eq(meta.key, PENDING)))[0]?.value;
    try {
      return raw ? (JSON.parse(raw) as Pending[]) : [];
    } catch {
      return [];
    }
  };
  const writePending = (list: Pending[]) =>
    db
      .insert(meta)
      .values({ key: PENDING, value: JSON.stringify(list) })
      .onConflictDoUpdate({ target: meta.key, set: { value: JSON.stringify(list) } });

  let flushing: Promise<void> | undefined;

  async function flushNow() {
    if (!account.current) return;
    const list = await readPending();
    const left: Pending[] = [];
    for (const p of list) {
      // Refused before (too big, no longer allowed): kept so the UI can say so, not retried.
      if (p.error) {
        left.push(p);
        continue;
      }
      const data = await cache.get(p.id);
      if (!data) continue; // Gone from the device: nothing to send.
      try {
        await account.uploadFile(p, data);
      } catch (e) {
        const status = (e as { status?: number }).status ?? 0;
        // Offline or the server is waking: try again later. A refusal won't change by retrying.
        if (status === 0 || status >= 500 || status === 404) left.push(p);
        else left.push({ ...p, error: e instanceof Error ? e.message : String(e) });
      }
    }
    await writePending(left);
  }

  return {
    /**
     * Keeps a file for a block and queues it for upload; returns its id (store it on the block).
     * Works offline and signed out.
     */
    async add(input: { spaceId: string; blockId: string; name: string; type?: string; data: Uint8Array }): Promise<FileRef> {
      if (input.data.length > MAX_FILE_SIZE) throw new Error("Files can be up to 50 MB.");
      const id = uuidv7();
      const type = mimeOf(input.name, input.type);
      await cache.put(id, input.data);
      await writePending([...(await readPending()), { id, spaceId: input.spaceId, blockId: input.blockId, name: input.name, type }]);
      void this.flush();
      return { id, name: input.name, type, size: input.data.length };
    },

    /** A file's bytes: from the device, else downloaded (and kept). Undefined when it can't be had. */
    async get(id: string): Promise<Uint8Array | undefined> {
      const here = await cache.get(id);
      if (here) return here;
      if (!account.current) return undefined;
      try {
        const data = await account.downloadFile(id);
        await cache.put(id, data);
        return data;
      } catch {
        return undefined;
      }
    },

    /** Replaces a file's bytes on this device (e.g. a PDF saved with marks), as a new file id. */
    async replace(old: FileRef & { spaceId: string; blockId: string }, data: Uint8Array): Promise<FileRef> {
      return this.add({ spaceId: old.spaceId, blockId: old.blockId, name: old.name, type: old.type, data });
    },

    /** Uploads what's waiting. Runs after each sync; safe to call any time. */
    flush(): Promise<void> {
      flushing ??= flushNow().finally(() => (flushing = undefined));
      return flushing;
    },

    /** Files still waiting to go up (and any that the server refused). */
    pending: readPending,
  };
}

export type FilesApi = ReturnType<typeof createFiles>;
