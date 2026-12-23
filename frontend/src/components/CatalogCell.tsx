import { useState } from 'react';
import { catalogErrorText, type FieldParse } from '@/lib/catalogEditor';

type Props<T> = {
  /** Nombre del campo para lectores de pantalla. */
  label: string;
  /** Texto guardado; en las casillas, 'true' o 'false'. */
  value: string;
  parse: (text: string) => FieldParse<T>;
  onSave: (value: T) => Promise<void>;
  type?: 'text' | 'color' | 'checkbox' | 'select';
  options?: { value: string; label: string }[];
  className?: string;
};

/**
 * Celda editable del catálogo: guarda al salir o con Enter (casillas y listas, al cambiar) y
 * muestra el error debajo. Toma el valor nuevo sin remontarse (no pierde el foco), salvo que
 * haya una edición sin guardar.
 */
export function CatalogCell<T>({
  label,
  value,
  parse,
  onSave,
  type = 'text',
  options = [],
  className = 'w-24',
}: Props<T>) {
  /** Lo escrito sin guardar; null muestra el valor guardado. */
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const text = draft ?? value;

  const commit = async (next: string) => {
    if (next === value) {
      setDraft(null);
      setError(null);
      return;
    }
    const parsed = parse(next);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setError(null);
    try {
      await onSave(parsed.value);
      // Se muestra el valor guardado, con su formato, salvo que se haya seguido escribiendo.
      setDraft((current) => (current === next ? null : current));
    } catch (e) {
      setError(catalogErrorText(e));
      if (type === 'checkbox' || type === 'select') setDraft(null);
    }
  };

  const change = (next: string) => {
    setDraft(next);
    void commit(next);
  };

  const fieldClass = `rounded border bg-white px-2 py-1 text-sm text-ink outline-none ring-accent focus:ring-2 ${
    error ? 'border-red-500' : 'border-surface-border'
  } ${className}`;

  return (
    <div>
      {type === 'checkbox' ? (
        <input
          type="checkbox"
          aria-label={label}
          checked={text === 'true'}
          onChange={(e) => change(String(e.target.checked))}
        />
      ) : type === 'select' ? (
        <select
          aria-label={label}
          className={fieldClass}
          value={text}
          onChange={(e) => change(e.target.value)}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : (
        <input
          type={type}
          aria-label={label}
          autoComplete="off"
          className={type === 'color' ? 'h-8 w-10 cursor-pointer' : fieldClass}
          value={text}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => void commit(text)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
        />
      )}
      {error ? (
        <p className="mt-1 max-w-[14rem] text-xs text-red-600" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
