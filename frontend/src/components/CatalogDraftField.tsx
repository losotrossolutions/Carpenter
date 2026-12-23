type Props = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  type?: 'text' | 'color' | 'select';
  options?: { value: string; label: string }[];
  className?: string;
  autoFocus?: boolean;
};

/** Campo de la fila «Nuevo» del catálogo; la fila decide cuándo se crea. */
export function CatalogDraftField({
  label,
  value,
  onChange,
  error,
  type = 'text',
  options = [],
  className = 'w-24',
  autoFocus,
}: Props) {
  const fieldClass = `rounded border bg-white px-2 py-1 text-sm text-ink outline-none ring-accent focus:ring-2 ${
    error ? 'border-red-500' : 'border-surface-border'
  } ${className}`;

  return (
    <div>
      {type === 'select' ? (
        <select
          aria-label={label}
          className={fieldClass}
          value={value}
          onChange={(e) => onChange(e.target.value)}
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
          placeholder={label}
          autoComplete="off"
          autoFocus={autoFocus}
          className={type === 'color' ? 'h-8 w-10 cursor-pointer' : fieldClass}
          value={value}
          onChange={(e) => onChange(e.target.value)}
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
