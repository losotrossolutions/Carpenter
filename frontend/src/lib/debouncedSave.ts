export type DebouncedSaveStatus = 'idle' | 'saving' | 'error';

export type DebouncedSaveState = { status: DebouncedSaveStatus; error?: string };

type Options<P extends object> = {
  /** Envía un PATCH con el parche junto. */
  save: (patch: P) => Promise<unknown>;
  /** Notifica cambios de estado del guardado. */
  onState: (state: DebouncedSaveState) => void;
  errorMessage: (e: unknown) => string;
  debounceMs?: number;
};

/**
 * Guardador con debounce que junta parches parciales (los campos nuevos pisan a los anteriores)
 * y los envía en un solo PATCH. Un fallo conserva el parche para `retry`.
 */
export function createDebouncedSave<P extends object>(opts: Options<P>) {
  const debounceMs = opts.debounceMs ?? 600;
  let timer: ReturnType<typeof setTimeout> | null = null;
  /** Parche aún sin enviar. */
  let pending: P | null = null;
  /** Parche cuyo envío falló. */
  let failed: P | null = null;
  let active = 0;
  let chain: Promise<void> = Promise.resolve();
  let lastError: string | null = null;
  /** Se incrementa en reset: los envíos en vuelo de una generación anterior se ignoran. */
  let generation = 0;

  const emit = () => {
    if (active > 0) opts.onState({ status: 'saving' });
    else if (lastError) opts.onState({ status: 'error', error: lastError });
    else opts.onState({ status: 'idle' });
  };

  const run = (patch: P): Promise<void> => {
    const gen = generation;
    active += 1;
    emit();
    chain = chain
      .then(async () => {
        try {
          await opts.save(patch);
          if (gen === generation) {
            failed = null;
            lastError = null;
          }
        } catch (e) {
          if (gen === generation) {
            // Un parche más nuevo pisa los campos del fallido.
            failed = { ...(failed ?? {}), ...patch, ...(pending ?? {}) } as P;
            lastError = opts.errorMessage(e);
          }
        }
      })
      .finally(() => {
        active -= 1;
        emit();
      });
    return chain;
  };

  const fire = (): Promise<void> => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (!pending) return chain;
    const patch = { ...(failed ?? {}), ...pending } as P;
    pending = null;
    failed = null;
    return run(patch);
  };

  return {
    /** Suma el parche a lo pendiente y reinicia el debounce. */
    schedule(patch: P) {
      pending = { ...(pending ?? {}), ...patch } as P;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        void fire();
      }, debounceMs);
    },
    /** Envía ya lo pendiente y espera a que termine. */
    async flush() {
      await fire();
      await chain;
      await this.retry();
    },
    /** Reintenta el parche que falló. */
    async retry() {
      if (failed && !pending) {
        const patch = failed;
        failed = null;
        lastError = null;
        await run(patch);
      }
      await chain;
    },
    /** Hay algo sin guardar: fallido, pendiente o en curso. */
    hasUnsaved() {
      return failed !== null || pending !== null || active > 0;
    },
    /** Descarta lo pendiente y lo fallido sin enviar nada. */
    reset() {
      if (timer) clearTimeout(timer);
      timer = null;
      pending = null;
      failed = null;
      lastError = null;
      generation += 1;
      emit();
    },
  };
}

