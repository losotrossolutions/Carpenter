import { useEffect, useState } from 'react';
import type { ModuleItem, Room } from '@/services/types';
import { Button } from './Button';
import { TextField } from './TextField';

type Props = {
  module: ModuleItem;
  room: Room;
  onApply: (pos: { posX: number; posZ: number }) => Promise<void>;
  disabled?: boolean;
};

export function ModulePositionControls({ module, room, onApply, disabled }: Props) {
  const [posX, setPosX] = useState(String(module.posX ?? 0));
  const [posZ, setPosZ] = useState(String(module.posZ ?? 0));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPosX(String(module.posX ?? 0));
    setPosZ(String(module.posZ ?? 0));
  }, [module.id, module.posX, module.posZ]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const x = Number(posX);
    const z = Number(posZ);
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    setSaving(true);
    try {
      await onApply({ posX: x, posZ: z });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="rounded-lg border border-surface-border bg-surface p-3">
      <p className="mb-2 text-xs font-medium text-ink">Posición en planta (módulo seleccionado)</p>
      <p className="mb-3 text-[11px] leading-snug text-ink-muted">
        Ejes X (ancho habitación) y Z (fondo). Origen en el centro del cuarto ({room.width}×{room.depth}
        m).
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          label="Pos X"
          name="posX"
          type="number"
          step="any"
          value={posX}
          onChange={(e) => setPosX(e.target.value)}
        />
        <TextField
          label="Pos Z"
          name="posZ"
          type="number"
          step="any"
          value={posZ}
          onChange={(e) => setPosZ(e.target.value)}
        />
      </div>
      <Button type="submit" className="mt-3 w-full" disabled={disabled || saving}>
        {saving ? 'Guardando…' : 'Aplicar posición'}
      </Button>
    </form>
  );
}
