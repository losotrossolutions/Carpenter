import { useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';
import { catalogErrorText, type DraftResult } from '@/lib/catalogEditor';

/**
 * Fila «Nuevo» del catálogo: se crea con Enter o al salir de la fila, y solo cuando los campos
 * obligatorios están completos y todos son válidos.
 */
export function useDraftRow<D extends object, I>(
  empty: D,
  toPayload: (draft: D) => DraftResult<D, I>,
  create: (input: I) => Promise<void>,
) {
  const [draft, setDraft] = useState<D | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof D, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const saving = useRef(false);

  const reset = (next: D | null) => {
    setDraft(next);
    setErrors({});
    setFailure(null);
  };

  /** `showAll` marca también los obligatorios vacíos; si no, solo lo ya escrito. */
  const submit = async (showAll: boolean) => {
    if (!draft || saving.current) return;
    const result = toPayload(draft);
    if (!result.ok) {
      const shown: Partial<Record<keyof D, string>> = {};
      for (const key of Object.keys(result.errors) as (keyof D)[]) {
        if (showAll || draft[key] !== '') shown[key] = result.errors[key];
      }
      setErrors(shown);
      return;
    }
    saving.current = true;
    setErrors({});
    setFailure(null);
    try {
      await create(result.input);
      reset(null);
    } catch (e) {
      setFailure(catalogErrorText(e));
    } finally {
      saving.current = false;
    }
  };

  return {
    draft,
    errors,
    failure,
    open: () => reset(empty),
    close: () => reset(null),
    set: <K extends keyof D>(key: K, value: D[K]) => {
      setDraft((d) => (d ? { ...d, [key]: value } : d));
      setErrors((e) => ({ ...e, [key]: undefined }));
    },
    rowProps: {
      onBlur: (e: FocusEvent<HTMLElement>) => {
        const row = e.currentTarget;
        // Cambiar de ventana deja el foco en la fila: no es salir de ella.
        if (row.contains(e.relatedTarget) || row.contains(document.activeElement)) return;
        void submit(false);
      },
      onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
        if (e.key !== 'Enter' || (e.target as HTMLElement).tagName === 'BUTTON') return;
        e.preventDefault();
        void submit(true);
      },
    },
  };
}
