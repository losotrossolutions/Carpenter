import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { QUOTE_LIMITS } from '@core/clientQuote';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { TextField } from '@/components/TextField';
import { logoFileError, readLogoFile } from '@/lib/logoFile';
import {
  DRAWINGS_OPTIONS,
  VAT_OPTIONS,
  formatNumber,
  formatPercent,
  parseNumber,
  parsePercent,
} from '@/lib/quoteForm';
import type { BusinessProfilePatch } from '@/services/api';
import { useAppStore } from '@/store/useAppStore';

type NumberFieldProps = {
  label: string;
  hint?: string;
  initial: string;
  /** Devuelve true si el texto es válido y se guardó. */
  onValue: (text: string) => boolean;
};

/** Campo numérico con texto propio: un valor inválido se marca y no se guarda. */
function NumberField({ label, hint, initial, onValue }: NumberFieldProps) {
  const [text, setText] = useState(initial);
  const [valid, setValid] = useState(true);
  return (
    <TextField
      label={label}
      hint={valid ? hint : 'Valor no válido: no se guarda.'}
      inputMode="decimal"
      autoComplete="off"
      value={text}
      className={valid ? '' : 'border-red-500'}
      onChange={(e) => {
        setText(e.target.value);
        setValid(onValue(e.target.value));
      }}
    />
  );
}

const MINUTES = QUOTE_LIMITS.minutesPerUnit;

export function BusinessProfilePage() {
  const profile = useAppStore((s) => s.businessProfile);
  const save = useAppStore((s) => s.businessProfileSave);
  const loadProfile = useAppStore((s) => s.loadBusinessProfile);
  const update = useAppStore((s) => s.updateBusinessProfile);
  const error = useAppStore((s) => s.error);
  const fileRef = useRef<HTMLInputElement>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const wasSaving = useRef(false);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    if (save.status === 'saving') wasSaving.current = true;
    else if (save.status === 'idle' && wasSaving.current) setSaved(true);
    if (save.status !== 'idle') setSaved(false);
  }, [save.status]);

  const numeric = (
    parse: (text: string) => number | null,
    key: keyof BusinessProfilePatch,
  ) => (text: string) => {
    const n = parse(text);
    if (n === null) return false;
    update({ [key]: n } as BusinessProfilePatch);
    return true;
  };

  const onLogo = async (file: File | undefined) => {
    if (!file) return;
    const problem = logoFileError(file.type, file.size);
    if (problem) {
      setLogoError(problem);
      return;
    }
    try {
      const dataUrl = await readLogoFile(file);
      setLogoError(null);
      update({ logoDataUrl: dataUrl });
    } catch (e) {
      setLogoError(e instanceof Error ? e.message : 'No se pudo leer el archivo.');
    }
  };

  const text = (key: 'name' | 'taxId' | 'phone' | 'email' | 'address') => ({
    defaultValue: profile?.[key] ?? '',
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const v = e.target.value;
      // El nombre es obligatorio: vacío no se guarda; el resto vacío = null.
      if (key === 'name') {
        if (v.trim()) update({ name: v });
      } else {
        update({ [key]: v.trim() ? v : null } as BusinessProfilePatch);
      }
    },
  });

  const longText = (key: 'paymentTerms' | 'deliveryTerms') => ({
    defaultValue: profile?.[key] ?? '',
    maxLength: QUOTE_LIMITS.conditionsText.max,
    onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) =>
      update({ [key]: e.target.value.trim() ? e.target.value : null } as BusinessProfilePatch),
  });

  const areaClass =
    'w-full rounded-lg border border-surface-border bg-white px-3 py-2 text-sm text-ink outline-none ring-accent ring-offset-2 transition focus:ring-2';

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Taller</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Datos que aparecen en el presupuesto y valores por defecto de cada proyecto.
          </p>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-xs text-ink-muted" role="status">
            {save.status === 'saving' ? 'Guardando…' : null}
            {save.status === 'error' ? `No se pudo guardar: ${save.error ?? ''}` : null}
            {save.status === 'idle' && saved ? 'Guardado' : null}
          </span>
          <Link to="/" className="text-sm text-accent hover:text-accent-hover">
            Volver
          </Link>
        </div>
      </header>

      {error ? (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      ) : null}

      {!profile ? (
        <p className="text-sm text-ink-muted">Cargando…</p>
      ) : (
        <>
          <Card>
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-ink">Datos del taller</h2>
              <TextField label="Nombre" name="name" autoComplete="off" {...text('name')} />
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label="CUIT / CUIL" name="taxId" autoComplete="off" {...text('taxId')} />
                <TextField label="Teléfono" name="phone" autoComplete="off" {...text('phone')} />
                <TextField label="Email" name="email" autoComplete="off" {...text('email')} />
                <TextField
                  label="Dirección"
                  name="address"
                  autoComplete="off"
                  {...text('address')}
                />
              </div>

              <div>
                <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Logo
                </span>
                <div className="flex items-center gap-4">
                  {profile.logoDataUrl ? (
                    <img
                      src={profile.logoDataUrl}
                      alt="Logo del taller"
                      className="max-h-20 max-w-[12rem] rounded border border-surface-border bg-white object-contain p-1"
                    />
                  ) : (
                    <span className="text-sm text-ink-muted">Sin logo</span>
                  )}
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg"
                    className="hidden"
                    onChange={(e) => {
                      void onLogo(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                  <Button type="button" variant="ghost" onClick={() => fileRef.current?.click()}>
                    {profile.logoDataUrl ? 'Cambiar' : 'Subir logo'}
                  </Button>
                  {profile.logoDataUrl ? (
                    <Button
                      type="button"
                      variant="danger"
                      onClick={() => {
                        setLogoError(null);
                        update({ logoDataUrl: null });
                      }}
                    >
                      Quitar
                    </Button>
                  ) : null}
                </div>
                <p className="mt-1 text-xs text-ink-muted">PNG o JPG de hasta 300 KB.</p>
                {logoError ? (
                  <p className="mt-1 text-sm text-red-600" role="alert">
                    {logoError}
                  </p>
                ) : null}
              </div>
            </div>
          </Card>

          <Card>
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-ink">Valores por defecto</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <NumberField
                  label="Valor de la hora (ARS)"
                  initial={formatNumber(profile.laborRatePerHour)}
                  onValue={numeric(
                    (t) => parseNumber(t, QUOTE_LIMITS.laborRatePerHour),
                    'laborRatePerHour',
                  )}
                />
                <NumberField
                  label="Minutos por pieza"
                  initial={formatNumber(profile.minutesPerPiece)}
                  onValue={numeric((t) => parseNumber(t, MINUTES), 'minutesPerPiece')}
                />
                <NumberField
                  label="Minutos por metro de canto"
                  initial={formatNumber(profile.minutesPerEdgeMeter)}
                  onValue={numeric((t) => parseNumber(t, MINUTES), 'minutesPerEdgeMeter')}
                />
                <NumberField
                  label="Minutos por herraje"
                  initial={formatNumber(profile.minutesPerHardware)}
                  onValue={numeric((t) => parseNumber(t, MINUTES), 'minutesPerHardware')}
                />
                <NumberField
                  label="Margen (%)"
                  initial={formatPercent(profile.marginPct)}
                  onValue={numeric((t) => parsePercent(t, QUOTE_LIMITS.marginPct), 'marginPct')}
                />
                <label className="block">
                  <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-ink-muted">
                    IVA
                  </span>
                  <select
                    className={areaClass}
                    value={String(Number(profile.vatRate))}
                    onChange={(e) => update({ vatRate: Number(e.target.value) })}
                  >
                    {VAT_OPTIONS.map((o) => (
                      <option key={o.value} value={String(o.value)}>
                        {o.label}
                      </option>
                    ))}
                    {VAT_OPTIONS.some((o) => o.value === Number(profile.vatRate)) ? null : (
                      <option value={String(Number(profile.vatRate))}>
                        {formatPercent(profile.vatRate)} %
                      </option>
                    )}
                  </select>
                </label>
                <NumberField
                  label="Validez (días)"
                  initial={String(profile.validityDays)}
                  onValue={(t) => {
                    const n = parseNumber(t, QUOTE_LIMITS.validityDays);
                    if (n === null || !Number.isInteger(n)) return false;
                    update({ validityDays: n });
                    return true;
                  }}
                />
                <label className="block">
                  <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-ink-muted">
                    Dibujos en el presupuesto
                  </span>
                  <select
                    className={areaClass}
                    value={profile.quoteDrawings}
                    onChange={(e) => {
                      const o = DRAWINGS_OPTIONS.find((x) => x.value === e.target.value);
                      if (o) update({ quoteDrawings: o.value });
                    }}
                  >
                    {DRAWINGS_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block">
                <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Forma de pago
                </span>
                <textarea rows={3} className={areaClass} {...longText('paymentTerms')} />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Plazo de entrega
                </span>
                <textarea rows={3} className={areaClass} {...longText('deliveryTerms')} />
              </label>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
