import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { HingeDrilling, SlideDrilling } from '@core/types';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { TextField } from '@/components/TextField';
import { catalogErrorText } from '@/lib/catalogEditor';
import {
  draftFromDrilling,
  drillingFields,
  parseDrillingDraft,
  type DrillingKind,
} from '@/lib/hardwareDrilling';
import type { Hardware } from '@/services/types';

type Props = {
  hardware: Hardware;
  kind: DrillingKind;
  onSave: (drilling: HingeDrilling | SlideDrilling | null) => Promise<void>;
  onClose: () => void;
};

/** Medidas de perforación de una bisagra o una corredera, en mm; vacío = por defecto. */
export function HardwareDrillingDialog({ hardware, kind, onSave, onClose }: Props) {
  const [draft, setDraft] = useState(() => draftFromDrilling(kind, hardware.drilling));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  /** El botón que abrió el diálogo, para devolverle el foco al cerrar. */
  const [opener] = useState(() => document.activeElement);

  useEffect(() => {
    form.current?.querySelector('input')?.focus();
    return () => {
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, [opener]);

  /** El click en el fondo cierra solo si también se apretó ahí (no al soltar una selección). */
  const pressedBackdrop = useRef(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Mientras guarda no se cierra: el guardado en curso cierra el diálogo o muestra el error.
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, saving]);

  const save = async (drilling: HingeDrilling | SlideDrilling | null) => {
    setSaving(true);
    setFailure(null);
    try {
      await onSave(drilling);
      onClose();
    } catch (e) {
      setFailure(`No se pudo guardar: ${catalogErrorText(e)}.`);
      setSaving(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const result = parseDrillingDraft(kind, draft, hardware.lengthM);
    setErrors(result.ok ? {} : result.errors);
    if (result.ok) void save(result.drilling);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(e) => {
        pressedBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={() => {
        if (pressedBackdrop.current && !saving) onClose();
      }}
    >
      <Card
        role="dialog"
        aria-modal="true"
        aria-label={`Perforación de ${hardware.name}`}
        className="max-h-[80vh] w-full max-w-md overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-sm font-semibold text-ink">Perforación · {hardware.name}</h2>
        <p className="mt-1 text-xs text-ink-muted">
          Medidas en mm. Un campo vacío usa el valor por defecto.
        </p>
        <form ref={form} className="mt-3 space-y-3" onSubmit={submit} noValidate>
          {drillingFields(kind, hardware.lengthM).map((field) => (
            <div key={field.key}>
              <TextField
                name={field.key}
                label={field.label}
                hint={field.hint}
                autoComplete="off"
                aria-invalid={errors[field.key] !== undefined}
                value={draft[field.key]}
                onChange={(e) => {
                  const { value } = e.target;
                  setDraft((d) => ({ ...d, [field.key]: value }));
                }}
              />
              {errors[field.key] ? (
                <p className="mt-1 text-xs text-red-600" role="alert">
                  {errors[field.key]}
                </p>
              ) : null}
            </div>
          ))}
          {failure ? (
            <p className="text-sm text-red-600" role="alert">
              {failure}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" disabled={saving} onClick={() => void save(null)}>
              Restablecer
            </Button>
            <Button type="button" variant="ghost" disabled={saving} onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              Guardar
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
