import { useCallback, useEffect, useRef, useState } from 'react';

export function formatDimensionDisplay(m: number, unit: 'm' | 'mm'): string {
  if (unit === 'mm') return `${Math.round(m * 1000)} mm`;
  const decimals = m >= 1 ? 3 : 4;
  return `${parseFloat(m.toFixed(decimals))} m`;
}

export function parseDimensionInput(raw: string, unit: 'm' | 'mm'): number | null {
  const s = raw.trim().replace(',', '.').replace(/\s*mm\s*$/i, '').replace(/\s*m\s*$/i, '');
  const n = Number.parseFloat(s);
  if (!Number.isFinite(n)) return null;
  if (unit === 'mm') return Math.max(0, n) / 1000;
  return Math.max(0, n);
}

export type EditableDimensionProps = {
  /** Valor en metros */
  value: number;
  /** Se llama al guardar (Enter o blur) con el nuevo valor en metros */
  onChange: (meters: number) => void;
  displayUnit: 'm' | 'mm';
  className?: string;
  /** Prefijo solo en modo lectura (ej. «V1: ») */
  prefix?: string;
  /** Texto accesible / title */
  title?: string;
  /** Antes de abrir el input (p. ej. seleccionar módulo en la escena) */
  onBeforeEdit?: () => void;
};

/**
 * Cota editable: clic → input con foco; Enter o blur → guarda y actualiza vía onChange.
 */
export function EditableDimension({
  value,
  onChange,
  displayUnit,
  className = '',
  prefix = '',
  title = 'Clic para editar cota',
  onBeforeEdit,
}: EditableDimensionProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const commitGuardRef = useRef(false);
  const wasEditingRef = useRef(false);

  const toDraftString = useCallback(
    (m: number) =>
      displayUnit === 'mm'
        ? String(Math.round(m * 1000))
        : String(parseFloat(m.toFixed(m >= 1 ? 3 : 4))),
    [displayUnit],
  );

  useEffect(() => {
    if (!editing) {
      wasEditingRef.current = false;
      return;
    }
    if (wasEditingRef.current) return;
    wasEditingRef.current = true;
    setDraft(toDraftString(value));
    const id = requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      el.select();
    });
    return () => cancelAnimationFrame(id);
  }, [editing, value, toDraftString]);

  const save = useCallback(() => {
    if (commitGuardRef.current) return;
    commitGuardRef.current = true;
    try {
      const parsed = parseDimensionInput(draft, displayUnit);
      setEditing(false);
      if (parsed === null) return;
      if (Math.abs(parsed - value) > 1e-9) onChange(parsed);
    } finally {
      requestAnimationFrame(() => {
        commitGuardRef.current = false;
      });
    }
  }, [draft, displayUnit, value, onChange]);

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        save();
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setEditing(false);
      }
    },
    [save],
  );

  if (editing) {
    return (
      <input
        ref={inputRef}
        type="text"
        inputMode="decimal"
        title={title}
        aria-label={title}
        className={`min-w-[3.5rem] whitespace-nowrap rounded border border-blue-600 bg-white px-1.5 py-0.5 font-mono text-sm font-semibold text-stone-900 shadow-sm outline-none ring-2 ring-blue-400/40 ${className}`}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={save}
        onKeyDown={onKeyDown}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      />
    );
  }

  const displayText = prefix ? `${prefix}${formatDimensionDisplay(value, displayUnit)}` : formatDimensionDisplay(value, displayUnit);

  return (
    <button
      type="button"
      title={title}
      className={`inline-flex max-w-none cursor-pointer select-none whitespace-nowrap border-0 bg-transparent p-0 text-left font-mono font-semibold text-[#1d4ed8] hover:underline ${className}`}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        // Sin preventDefault: si no, el input de otra cota no pierde foco y no abre esta.
        const ae = document.activeElement;
        if (ae instanceof HTMLInputElement) ae.blur();
        onBeforeEdit?.();
        setEditing(true);
      }}
    >
      {displayText}
    </button>
  );
}

/** Contenedor para usar dentro de SVG &lt;foreignObject&gt; (XHTML). */
export function foreignObjectXhtmlProps() {
  return { xmlns: 'http://www.w3.org/1999/xhtml' as const };
}
