import type { DoorHinge, FrontKind, FurnitureFronts, FurnitureModule } from '@core/types';
import {
  addFrontZone,
  equalizeFrontZones,
  MIN_FRONT_ZONE_HEIGHT_M,
  removeFrontZone,
  setFrontZoneHeight,
  setFrontZoneHinge,
  setFrontZoneKind,
  shelvesInsideFrontZone,
} from '@core/fronts';
import { useAppStore } from '@/store/useAppStore';
import { Button } from '@/components/Button';
import {
  CONTROL_CLASS,
  LABEL_CLASS,
  LimitedField,
} from '@/components/FurnitureConstructionSection';

type Props = {
  module: FurnitureModule;
  compartmentId: string;
};

const KIND_LABELS: Record<FrontKind, string> = {
  open: 'Abierto',
  door: 'Puerta',
  drawer: 'Cajón',
};

const HINGE_LABELS: Record<DoorHinge, string> = {
  left: 'Izquierda',
  right: 'Derecha',
  double: 'Doble',
};

/** Frente de un vano: zonas apiladas (abierto, puerta o cajón) con su alto y bisagra. */
export function FurnitureFrontSection({ module, compartmentId }: Props) {
  const updateFurnitureModule = useAppStore((s) => s.updateFurnitureModule);
  const removeShelvesInFrontZone = useAppStore((s) => s.removeShelvesInFrontZone);
  const unit = useAppStore((s) => s.dimensionDisplayUnit);
  const suffix = unit === 'mm' ? 'mm' : 'm';

  const zones = module.fronts?.[compartmentId] ?? [];
  const vanoNumber = module.compartments.findIndex((c) => c.id === compartmentId) + 1;

  /** Calcula sobre el mueble vigente del store, para no pisar cambios hechos justo antes. */
  const update = (fn: (current: FurnitureModule) => FurnitureFronts) => {
    const current = useAppStore.getState().furnitureModules.find((m) => m.id === module.id);
    if (!current) return;
    updateFurnitureModule(module.id, { fronts: fn(current) });
  };

  const maxZoneHeight = Math.max(
    MIN_FRONT_ZONE_HEIGHT_M,
    module.height - (zones.length - 1) * MIN_FRONT_ZONE_HEIGHT_M,
  );
  const canAdd =
    zones.length === 0 ||
    zones.some((z) => z.height >= 2 * MIN_FRONT_ZONE_HEIGHT_M - 1e-9);

  /** De arriba hacia abajo, como se ve el mueble; el índice real crece hacia arriba. */
  const order = zones.map((_, i) => zones.length - 1 - i);

  return (
    <div data-front-section className="mb-3 rounded-lg border border-surface-border p-3">
      <div className="mb-2 text-[10px] font-bold uppercase text-ink-muted">
        Frente · vano {vanoNumber}
      </div>

      {zones.length === 0 ? (
        <p className="mb-2 text-[11px] text-ink-muted">
          Este vano no tiene puertas ni cajones. Agregá una zona para empezar.
        </p>
      ) : null}

      <div className="space-y-3">
        {order.map((i, row) => {
          const zone = zones[i];
          const shelvesInside =
            zone.kind === 'drawer' ? shelvesInsideFrontZone(module, compartmentId, i).length : 0;
          return (
            <div
              key={zone.id}
              data-front-zone={i}
              className="rounded-lg border border-surface-border bg-surface-muted/40 p-2"
            >
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-ink">
                  Zona {row + 1}
                  {zones.length > 1 ? (row === 0 ? ' (arriba)' : i === 0 ? ' (abajo)' : '') : ''}
                </span>
                <Button
                  type="button"
                  variant="danger"
                  className="text-xs"
                  onClick={() => update((cur) => removeFrontZone(cur, compartmentId, i))}
                >
                  Quitar
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className={LABEL_CLASS}>Tipo</span>
                  <select
                    className={CONTROL_CLASS}
                    value={zone.kind}
                    onChange={(e) =>
                      update((cur) =>
                        setFrontZoneKind(cur, compartmentId, i, e.target.value as FrontKind),
                      )
                    }
                  >
                    {(Object.keys(KIND_LABELS) as FrontKind[]).map((k) => (
                      <option key={k} value={k}>
                        {KIND_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </label>

                <LimitedField
                  label={`Alto (${suffix})`}
                  value={zone.height}
                  limits={{ min: MIN_FRONT_ZONE_HEIGHT_M, max: maxZoneHeight }}
                  unit={unit}
                  disabled={zones.length < 2}
                  onCommit={(m) =>
                    update((cur) => setFrontZoneHeight(cur, compartmentId, i, m))
                  }
                />
              </div>

              {zone.kind === 'door' ? (
                <label className="mt-2 block">
                  <span className={LABEL_CLASS}>Bisagra</span>
                  <select
                    className={CONTROL_CLASS}
                    value={zone.hinge ?? 'left'}
                    onChange={(e) =>
                      update((cur) =>
                        setFrontZoneHinge(cur, compartmentId, i, e.target.value as DoorHinge),
                      )
                    }
                  >
                    {(Object.keys(HINGE_LABELS) as DoorHinge[]).map((h) => (
                      <option key={h} value={h}>
                        {HINGE_LABELS[h]}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              {shelvesInside > 0 ? (
                <div
                  role="status"
                  data-front-shelves-warning
                  className="mt-2 rounded-md border border-amber-300 bg-amber-50 px-2 py-1.5 text-[11px] text-amber-900"
                >
                  <p>
                    Hay {shelvesInside} {shelvesInside === 1 ? 'balda' : 'baldas'} dentro de esta
                    zona de cajones.
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    className="mt-1 text-xs"
                    onClick={() => removeShelvesInFrontZone(module.id, compartmentId, i)}
                  >
                    Quitar baldas
                  </Button>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          type="button"
          variant="ghost"
          className="text-xs"
          disabled={!canAdd}
          onClick={() => update((cur) => addFrontZone(cur, compartmentId))}
        >
          Agregar zona
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="text-xs"
          disabled={zones.length < 2}
          onClick={() => update((cur) => equalizeFrontZones(cur, compartmentId))}
        >
          Repartir alturas por igual
        </Button>
      </div>
    </div>
  );
}
