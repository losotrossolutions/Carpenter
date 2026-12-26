import { useState } from 'react';
import {
  QUOTE_LIMITS,
  resolveQuoteSettings,
  type BusinessDefaults,
  type QuoteSettings,
} from '@core/clientQuote';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { TextField } from '@/components/TextField';
import {
  DRAWINGS_OPTIONS,
  extraToDraft,
  formatNumber,
  formatPercent,
  isInherited,
  newExtra,
  parseNumber,
  parsePercent,
  draftToExtra,
  quoteSettingsForSave,
  VAT_OPTIONS,
  type ExtraDraft,
} from '@/lib/quoteForm';
import type { ProjectPatch } from '@/services/api';
import type { Project } from '@/services/types';

type SettingNumberProps = {
  label: string;
  /** Valor efectivo ya formateado. */
  value: string;
  inherited: boolean;
  /** Texto a número (null = no válido). */
  parse: (text: string) => number | null;
  onSet: (value: number | null) => void;
};

/** Campo de un ajuste del proyecto con la marca "del taller" y la opción de volver a él. */
function SettingNumber({ label, value, inherited, parse, onSet }: SettingNumberProps) {
  const [text, setText] = useState(value);
  const [valid, setValid] = useState(true);
  return (
    <div>
      <TextField
        label={label}
        inputMode="decimal"
        autoComplete="off"
        value={text}
        className={valid ? '' : 'border-red-500'}
        hint={valid ? undefined : 'Valor no válido: no se guarda.'}
        onChange={(e) => {
          setText(e.target.value);
          const n = parse(e.target.value);
          setValid(n !== null);
          if (n !== null) onSet(n);
        }}
      />
      <p className="mt-1 text-xs text-ink-muted">
        {inherited ? (
          'Valor del taller'
        ) : (
          <button
            type="button"
            className="text-accent hover:text-accent-hover"
            onClick={() => {
              onSet(null);
              setValid(true);
            }}
          >
            Volver al del taller
          </button>
        )}
      </p>
    </div>
  );
}

const areaClass =
  'w-full rounded-lg border border-surface-border bg-white px-3 py-2 text-sm text-ink outline-none ring-accent ring-offset-2 transition focus:ring-2';

type Props = {
  project: Project;
  defaults: BusinessDefaults;
  onClient: (patch: ProjectPatch) => void;
  onSettings: (settings: QuoteSettings) => void;
};

/** Datos del cliente, ajustes del presupuesto, extras y condiciones. */
export function ClientQuoteForm({ project, defaults, onClient, onSettings }: Props) {
  const settings = project.quoteSettings;
  const resolved = resolveQuoteSettings(settings, defaults);
  const [extras, setExtras] = useState<ExtraDraft[]>(() =>
    (settings?.extras ?? []).map(extraToDraft),
  );

  const emit = (patch: Partial<QuoteSettings>, drafts: ExtraDraft[] = extras) =>
    onSettings({ ...quoteSettingsForSave(settings, drafts), ...patch });

  /** Sube solo al volver al valor del taller: remonta el campo para reponer su texto. */
  const [resets, setResets] = useState(0);

  const setAndEmit = (patch: Partial<QuoteSettings>) => {
    if (Object.values(patch).some((v) => v === null)) setResets((r) => r + 1);
    emit(patch);
  };

  const setExtrasAndSave = (next: ExtraDraft[]) => {
    setExtras(next);
    emit({}, next);
  };

  const clientField = (
    label: string,
    key: 'clientName' | 'clientPhone' | 'clientEmail' | 'clientAddress',
  ) => (
    <TextField
      label={label}
      autoComplete="off"
      defaultValue={project[key] ?? ''}
      onChange={(e) => onClient({ [key]: e.target.value.trim() ? e.target.value : null })}
    />
  );

  const percentField = (
    label: string,
    key: 'marginPct' | 'discountPct',
    range: { min: number; max: number },
  ) => (
    <SettingNumber
      key={`${key}-${resets}`}
      label={label}
      value={formatPercent(resolved[key])}
      inherited={isInherited(settings, key)}
      parse={(t) => parsePercent(t, range)}
      onSet={(v) => setAndEmit({ [key]: v })}
    />
  );

  const textArea = (
    label: string,
    key: 'paymentTerms' | 'deliveryTerms' | 'notes',
  ) => (
    <label className="block">
      <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-ink-muted">
        {label}
      </span>
      <textarea
        rows={3}
        className={areaClass}
        maxLength={QUOTE_LIMITS.conditionsText.max}
        defaultValue={resolved[key] ?? ''}
        onChange={(e) => emit({ [key]: e.target.value.trim() ? e.target.value : null })}
      />
    </label>
  );

  return (
    <div className="space-y-4 print:hidden">
      <Card>
        <div className="space-y-4">
          <h2 className="text-sm font-semibold text-ink">Cliente</h2>
          {clientField('Nombre', 'clientName')}
          <div className="grid gap-4 sm:grid-cols-2">
            {clientField('Teléfono', 'clientPhone')}
            {clientField('Email', 'clientEmail')}
          </div>
          {clientField('Dirección', 'clientAddress')}
        </div>
      </Card>

      <Card>
        <div className="space-y-4">
          <h2 className="text-sm font-semibold text-ink">Precio</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {percentField('Recargo (%)', 'marginPct', QUOTE_LIMITS.marginPct)}
            {percentField('Descuento (%)', 'discountPct', QUOTE_LIMITS.discountPct)}
            <div>
              <label className="block">
                <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-ink-muted">
                  IVA
                </span>
                <select
                  className={areaClass}
                  value={isInherited(settings, 'vatRate') ? '' : String(resolved.vatRate)}
                  onChange={(e) =>
                    setAndEmit({ vatRate: e.target.value === '' ? null : Number(e.target.value) })
                  }
                >
                  <option value="">Del taller ({formatPercent(defaults.vatRate)} %)</option>
                  {VAT_OPTIONS.map((o) => (
                    <option key={o.value} value={String(o.value)}>
                      {o.label}
                    </option>
                  ))}
                  {isInherited(settings, 'vatRate') ||
                  VAT_OPTIONS.some((o) => o.value === resolved.vatRate) ? null : (
                    <option value={String(resolved.vatRate)}>
                      {formatPercent(resolved.vatRate)} %
                    </option>
                  )}
                </select>
              </label>
              {isInherited(settings, 'vatRate') ? (
                <p className="mt-1 text-xs text-ink-muted">Valor del taller</p>
              ) : null}
            </div>
            <SettingNumber
              key={`rate-${resets}`}
              label="Tarifa por hora (ARS)"
              value={formatNumber(resolved.laborRatePerHour)}
              inherited={isInherited(settings, 'laborRatePerHour')}
              parse={(t) => parseNumber(t, QUOTE_LIMITS.laborRatePerHour)}
              onSet={(v) => setAndEmit({ laborRatePerHour: v })}
            />
          </div>
        </div>
      </Card>

      <Card>
        <label className="block">
          <span className="mb-2 block text-sm font-semibold text-ink">
            Dibujos en el presupuesto
          </span>
          <select
            className={areaClass}
            value={isInherited(settings, 'drawings') ? '' : resolved.drawings}
            onChange={(e) =>
              setAndEmit({
                drawings: DRAWINGS_OPTIONS.find((o) => o.value === e.target.value)?.value ?? null,
              })
            }
          >
            {DRAWINGS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
            <option value="">
              Como el taller ({DRAWINGS_OPTIONS.find((o) => o.value === defaults.drawings)?.label})
            </option>
          </select>
        </label>
      </Card>

      <Card>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Extras</h2>
            <Button
              type="button"
              variant="ghost"
              disabled={extras.length >= QUOTE_LIMITS.extras.max}
              onClick={() => setExtras([...extras, newExtra()])}
            >
              Agregar extra
            </Button>
          </div>
          {extras.length === 0 ? (
            <p className="text-sm text-ink-muted">Sin extras (flete, instalación…).</p>
          ) : null}
          {extras.map((x) => {
            const incomplete = draftToExtra(x) === null;
            const update = (patch: Partial<ExtraDraft>) =>
              setExtrasAndSave(extras.map((e) => (e.id === x.id ? { ...e, ...patch } : e)));
            return (
              <div key={x.id} className="space-y-1">
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <TextField
                      label="Descripción"
                      autoComplete="off"
                      maxLength={QUOTE_LIMITS.extraDescription.max}
                      value={x.description}
                      onChange={(e) => update({ description: e.target.value })}
                    />
                  </div>
                  <div className="w-32">
                    <TextField
                      label="Importe"
                      inputMode="decimal"
                      autoComplete="off"
                      value={x.amountText}
                      onChange={(e) => update({ amountText: e.target.value })}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="danger"
                    onClick={() => setExtrasAndSave(extras.filter((e) => e.id !== x.id))}
                  >
                    Quitar
                  </Button>
                </div>
                {incomplete ? (
                  <p className="text-xs text-red-600">
                    Incompleto: sin descripción o con un importe no válido, no se guarda ni se suma.
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      </Card>

      <Card>
        <div className="space-y-4">
          <h2 className="text-sm font-semibold text-ink">Condiciones y notas</h2>
          {textArea('Forma de pago', 'paymentTerms')}
          {textArea('Plazo de entrega', 'deliveryTerms')}
          {textArea('Notas', 'notes')}
        </div>
      </Card>
    </div>
  );
}
