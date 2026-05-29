import { useEffect, useState } from 'react';
import type { Material, ModuleItem } from '@/services/types';
import type { PlacementDraft } from '@/store/useAppStore';
import { Button } from './Button';
import { TextField } from './TextField';
import { Card } from './Card';

type Props = {
  modules: ModuleItem[];
  materials: Material[];
  placementDraft: PlacementDraft | null;
  onAdd: (payload: {
    type: string;
    width: number;
    height: number;
    depth: number;
    materialId: string;
    posX?: number;
    posZ?: number;
  }) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
  disabled?: boolean;
  addingModule?: boolean;
  removingModule?: boolean;
};

export function ModuleListPanel({
  modules,
  materials,
  placementDraft,
  onAdd,
  onRemove,
  disabled,
  addingModule = false,
  removingModule = false,
}: Props) {
  const [type, setType] = useState('base');
  const [width, setWidth] = useState('1');
  const [height, setHeight] = useState('1');
  const [depth, setDepth] = useState('1');
  const [posX, setPosX] = useState('0');
  const [posZ, setPosZ] = useState('0');
  const [materialId, setMaterialId] = useState(materials[0]?.id ?? '');
  const busy = addingModule;

  useEffect(() => {
    if (materials.length === 0) return;
    if (!materialId || !materials.some((m) => m.id === materialId)) {
      setMaterialId(materials[0].id);
    }
  }, [materials, materialId]);

  useEffect(() => {
    if (placementDraft) {
      setPosX(String(placementDraft.posX));
      setPosZ(String(placementDraft.posZ));
    }
  }, [placementDraft]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!materialId) return;
    const w = Number(width);
    const h = Number(height);
    const d = Number(depth);
    const px = Number(posX);
    const pz = Number(posZ);
    if (!type.trim() || ![w, h, d].every((n) => Number.isFinite(n) && n > 0)) return;
    if (!Number.isFinite(px) || !Number.isFinite(pz)) return;
    await onAdd({
      type: type.trim(),
      width: w,
      height: h,
      depth: d,
      materialId,
      posX: px,
      posZ: pz,
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-semibold text-ink">Módulos</h3>
        <p className="text-xs text-ink-muted">Volumen × precio del material (según el backend).</p>
      </div>

      {materials.length === 0 ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          No hay materiales en el servidor. Crea al menos un material en la API para poder añadir
          módulos.
        </p>
      ) : (
        <Card className="!p-4">
          <form onSubmit={handleAdd} className="space-y-3">
            <TextField label="Tipo" name="type" value={type} onChange={(e) => setType(e.target.value)} />
            <div className="grid gap-3 sm:grid-cols-3">
              <TextField
                label="Ancho"
                name="mw"
                type="number"
                step="any"
                min={0.01}
                value={width}
                onChange={(e) => setWidth(e.target.value)}
              />
              <TextField
                label="Alto"
                name="mh"
                type="number"
                step="any"
                min={0.01}
                value={height}
                onChange={(e) => setHeight(e.target.value)}
              />
              <TextField
                label="Fondo"
                name="md"
                type="number"
                step="any"
                min={0.01}
                value={depth}
                onChange={(e) => setDepth(e.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField
                label="Pos X (planta)"
                name="posX"
                type="number"
                step="any"
                value={posX}
                onChange={(e) => setPosX(e.target.value)}
                hint="Clic en el suelo 3D o edita aquí."
              />
              <TextField
                label="Pos Z (planta)"
                name="posZ"
                type="number"
                step="any"
                value={posZ}
                onChange={(e) => setPosZ(e.target.value)}
              />
            </div>
            <label className="block">
              <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-ink-muted">
                Material
              </span>
              <select
                className="w-full rounded-lg border border-surface-border bg-white px-3 py-2 text-sm text-ink outline-none ring-accent ring-offset-2 focus:ring-2"
                value={materialId}
                onChange={(e) => setMaterialId(e.target.value)}
              >
                {materials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} — {m.price}
                  </option>
                ))}
              </select>
            </label>
            <Button type="submit" disabled={disabled || busy || !materialId} className="w-full">
              {addingModule ? 'Añadiendo…' : 'Añadir módulo'}
            </Button>
          </form>
        </Card>
      )}

      <ul className="divide-y divide-surface-border rounded-xl border border-surface-border bg-white">
        {modules.length === 0 ? (
          <li className="px-4 py-8 text-center text-sm text-ink-muted">Sin módulos aún.</li>
        ) : (
          modules.map((m) => (
            <li
              key={m.id}
              className="flex flex-col gap-2 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="font-medium text-ink">{m.type}</p>
                <p className="text-xs text-ink-muted">
                  {m.width} × {m.height} × {m.depth} · pos ({m.posX ?? 0}, {m.posZ ?? 0})
                </p>
              </div>
              <Button
                variant="danger"
                className="shrink-0 self-start sm:self-center"
                disabled={disabled || busy || removingModule}
                onClick={() => onRemove(m.id)}
              >
                {removingModule ? '…' : 'Quitar'}
              </Button>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
