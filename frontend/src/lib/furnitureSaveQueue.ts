import type { FurniturePatchPayload } from '@/services/api';

export type FurnitureSaveStatus = 'idle' | 'saving' | 'error';

export type FurnitureSaveState = { status: FurnitureSaveStatus; error?: string };

type QueueOptions = {
  debounceMs?: number;
  /** Envía un PATCH del mueble. */
  patch: (id: string, payload: FurniturePatchPayload) => Promise<unknown>;
  /** Notifica cambios de estado global del guardado. */
  onState: (state: FurnitureSaveState) => void;
  errorMessage: (e: unknown) => string;
  /** Se llama tras cada PATCH exitoso de un mueble no cancelado. */
  onSaved?: (id: string) => void;
};

type Entry = {
  timer: ReturnType<typeof setTimeout> | null;
  /** Último snapshot programado (aún sin enviar). */
  snapshot: FurniturePatchPayload | null;
  /** Snapshot cuyo envío falló, a la espera de retry(). */
  failed: FurniturePatchPayload | null;
  /** POST de creación pendiente: los PATCH esperan a que termine. */
  create: Promise<unknown> | null;
  /** Cadena de PATCHs en curso. */
  chain: Promise<void>;
  /** El mueble se canceló (borrado o alta fallida): los fallos en vuelo se ignoran. */
  cancelled: boolean;
  /** El POST de creación falló. */
  createFailed: boolean;
  /** PATCHs en curso o encolados de este mueble. */
  active: number;
};

/** Cola de guardado por mueble: debounce, PATCHs encadenados y espera del POST pendiente. */
export function createFurnitureSaveQueue(opts: QueueOptions) {
  const debounceMs = opts.debounceMs ?? 600;
  const entries = new Map<string, Entry>();
  let inflight = 0;
  let lastError: string | null = null;

  const entry = (id: string): Entry => {
    let e = entries.get(id);
    if (!e) {
      e = {
        timer: null,
        snapshot: null,
        failed: null,
        create: null,
        chain: Promise.resolve(),
        cancelled: false,
        createFailed: false,
        active: 0,
      };
      entries.set(id, e);
    }
    return e;
  };

  const emit = () => {
    if (inflight > 0) opts.onState({ status: 'saving' });
    else if (lastError) opts.onState({ status: 'error', error: lastError });
    else opts.onState({ status: 'idle' });
  };

  const run = (id: string, snapshot: FurniturePatchPayload) => {
    const e = entry(id);
    inflight += 1;
    e.active += 1;
    emit();
    e.chain = e.chain
      .then(async () => {
        if (e.create) {
          try {
            await e.create;
          } catch {
            return; // el alta falló: el store revierte y no hay nada que parchear
          }
        }
        try {
          await opts.patch(id, snapshot);
          e.failed = null;
          if (!e.cancelled) opts.onSaved?.(id);
        } catch (err) {
          if (!e.cancelled) {
            e.failed = snapshot;
            lastError = opts.errorMessage(err);
          }
        }
      })
      .finally(() => {
        inflight -= 1;
        e.active -= 1;
        if (inflight === 0 && !hasFailed()) lastError = null;
        emit();
      });
    return e.chain;
  };

  const hasFailed = () => [...entries.values()].some((e) => e.failed);

  const fire = (id: string) => {
    const e = entries.get(id);
    if (!e) return Promise.resolve();
    if (e.timer) {
      clearTimeout(e.timer);
      e.timer = null;
    }
    const snap = e.snapshot;
    e.snapshot = null;
    if (!snap) return e.chain;
    e.failed = null;
    return run(id, snap);
  };

  return {
    /** Programa el guardado del snapshot (reemplaza al pendiente y reinicia el debounce). */
    schedule(id: string, snapshot: FurniturePatchPayload) {
      const e = entry(id);
      e.snapshot = snapshot;
      if (e.timer) clearTimeout(e.timer);
      e.timer = setTimeout(() => {
        e.timer = null;
        void fire(id);
      }, debounceMs);
    },
    /** Registra el POST de creación en curso para que los PATCH esperen. */
    trackCreate(id: string, promise: Promise<unknown>) {
      const e = entry(id);
      e.create = promise;
      promise.then(
        () => {
          if (e.create === promise) e.create = null;
        },
        () => {
          e.createFailed = true;
          if (e.create === promise) e.create = null;
        },
      );
    },
    /** Indica si el alta del mueble falló (no existe en el servidor). */
    createFailed(id: string) {
      return entries.get(id)?.createFailed ?? false;
    },
    /** Descarta guardados pendientes y fallidos del mueble. */
    cancel(id: string) {
      const e = entries.get(id);
      if (!e) return;
      if (e.timer) clearTimeout(e.timer);
      e.timer = null;
      e.snapshot = null;
      e.failed = null;
      e.cancelled = true;
      if (inflight === 0 && !hasFailed()) {
        lastError = null;
        emit();
      }
    },
    /** Espera a que termine el alta y los PATCH en curso del mueble. */
    async settled(id: string) {
      const e = entries.get(id);
      if (!e) return;
      if (e.create) await e.create.catch(() => undefined);
      await e.chain;
    },
    /** Envía ya todo lo pendiente y espera a que termine. */
    async flush() {
      await Promise.all([...entries.keys()].map((id) => fire(id)));
      await Promise.all([...entries.values()].map((e) => e.chain));
      // Reintenta una vez los guardados fallidos antes de que el llamador descarte la cola.
      await this.retry();
    },
    /** Hay algo sin guardar: fallido, pendiente de envío o en curso (un envío en curso cuenta). */
    hasUnsaved() {
      return [...entries.values()].some((e) => e.failed || e.snapshot || e.active > 0);
    },
    /** Reintenta los guardados que fallaron. */
    async retry() {
      lastError = null;
      const jobs: Promise<void>[] = [];
      for (const [id, e] of entries) {
        if (e.failed && !e.snapshot) {
          const snap = e.failed;
          e.failed = null;
          jobs.push(run(id, snap));
        }
      }
      await Promise.all(jobs);
      // Espera también los reintentos lanzados por otra llamada concurrente.
      await Promise.all([...entries.values()].map((e) => e.chain));
    },
    /** Vacía la cola sin enviar nada (cambio de proyecto o descarte de cambios). */
    reset() {
      for (const e of entries.values()) {
        if (e.timer) clearTimeout(e.timer);
        e.cancelled = true;
      }
      entries.clear();
      lastError = null;
      emit();
    },
  };
}

export type FurnitureSaveQueue = ReturnType<typeof createFurnitureSaveQueue>;
