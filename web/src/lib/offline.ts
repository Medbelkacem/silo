"use client";
import Dexie, { type EntityTable } from "dexie";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { z } from "zod";
import { api, ApiError } from "@/lib/api/client";

/** Courier offline support: an ordered queue of actions + a read cache of missions, both in IndexedDB. */
type Queued = { id?: number; path: string; body?: unknown; label: string; createdAt: number; status: "pending" | "error"; error?: string };
type Cached = { key: string; data: unknown; at: number };

class CourierDb extends Dexie {
  queue!: EntityTable<Queued, "id">;
  cache!: EntityTable<Cached, "key">;
  constructor() {
    super("silo-courier");
    this.version(1).stores({ queue: "++id, status, createdAt", cache: "key" });
  }
}

let _db: CourierDb | null = null;
const db = () => (_db ??= new CourierDb());
const changed = () => window.dispatchEvent(new Event("silo-queue"));
const isNetworkError = (e: unknown) => !(e instanceof ApiError);

export type ActionResult<T> = { queued: false; data: T } | { queued: true };

/** Run a courier action now, or queue it if the device is offline. Server rejections are thrown, never queued. */
export async function courierAction<T = unknown>(path: string, body: unknown, label: string): Promise<ActionResult<T>> {
  if (typeof navigator === "undefined" || navigator.onLine) {
    try {
      return { queued: false, data: (await api(path, { method: "POST", body })) as T };
    } catch (e) {
      if (!isNetworkError(e)) throw e;
    }
  }
  await db().queue.add({ path, body, label, createdAt: Date.now(), status: "pending" });
  changed();
  return { queued: true };
}

let syncing = false;
/** Replay queued actions in order. Stops at the first network failure; a server rejection is kept as an error. */
export async function syncQueue(): Promise<void> {
  if (syncing || !navigator.onLine) return;
  syncing = true;
  try {
    const items = await db().queue.where("status").equals("pending").sortBy("createdAt");
    for (const it of items) {
      try {
        await api(it.path, { method: "POST", body: it.body });
        await db().queue.delete(it.id!);
      } catch (e) {
        if (isNetworkError(e)) break;
        await db().queue.update(it.id!, { status: "error", error: (e as Error).message });
      }
      changed();
    }
  } finally {
    syncing = false;
  }
}

export async function discard(id: number) {
  await db().queue.delete(id);
  changed();
}

export function useQueue() {
  const [items, setItems] = useState<Queued[]>([]);
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const load = () => db().queue.orderBy("createdAt").toArray().then(setItems).catch(() => setItems([]));
    const net = () => setOnline(navigator.onLine);
    load(); net();
    window.addEventListener("silo-queue", load);
    window.addEventListener("online", net);
    window.addEventListener("offline", net);
    return () => { window.removeEventListener("silo-queue", load); window.removeEventListener("online", net); window.removeEventListener("offline", net); };
  }, []);
  return { items, online, pending: items.filter((i) => i.status === "pending").length, errors: items.filter((i) => i.status === "error") };
}

/** Mounted in the courier area: sync when the network returns and every 15 s. */
export function useAutoSync() {
  useEffect(() => {
    const run = () => { syncQueue().catch(() => undefined); };
    run();
    window.addEventListener("online", run);
    const id = setInterval(run, 15_000);
    return () => { window.removeEventListener("online", run); clearInterval(id); };
  }, []);
}

/** Query that falls back to the last copy saved on the device when the network is down. */
export function useCourierQuery<S extends z.ZodTypeAny>(path: string | null, schema: S, refetchInterval = 15_000) {
  return useQuery({
    queryKey: ["courier", path],
    enabled: !!path,
    refetchInterval,
    queryFn: async (): Promise<z.infer<S> & { _offline?: boolean }> => {
      try {
        const data = await api(path!, { schema });
        db().cache.put({ key: path!, data, at: Date.now() }).catch(() => undefined);
        return data as z.infer<S> & { _offline?: boolean };
      } catch (e) {
        if (!isNetworkError(e)) throw e;
        const hit = await db().cache.get(path!);
        if (!hit) throw e;
        return { ...(schema.parse(hit.data) as object), _offline: true } as z.infer<S> & { _offline?: boolean };
      }
    },
  });
}

export async function findCachedMission(trackingCode: string): Promise<string | null> {
  const all = await db().cache.toArray();
  for (const c of all) {
    const d = c.data as { items?: { parcel?: { id: string; trackingCode: string } }[]; parcel?: { id: string; trackingCode: string } };
    const hit = d.items?.find((o) => o.parcel?.trackingCode === trackingCode)?.parcel ?? (d.parcel?.trackingCode === trackingCode ? d.parcel : null);
    if (hit) return hit.id;
  }
  return null;
}
