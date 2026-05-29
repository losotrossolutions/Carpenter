import { useEffect, useState } from 'react';
import type { Room } from '@/services/types';
import { Button } from './Button';
import { TextField } from './TextField';

type Props = {
  room: Room;
  onSave: (dims: { width: number; height: number; depth: number }) => Promise<void>;
  /** Emite dimensiones válidas mientras se editan → vista 3D (Zustand) en tiempo real. */
  onDraftChange?: (draft: { roomId: string; width: number; height: number; depth: number }) => void;
};

export function RoomEditor({ room, onSave, onDraftChange }: Props) {
  const [width, setWidth] = useState(String(room.width));
  const [height, setHeight] = useState(String(room.height));
  const [depth, setDepth] = useState(String(room.depth));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setWidth(String(room.width));
    setHeight(String(room.height));
    setDepth(String(room.depth));
  }, [room.id, room.width, room.height, room.depth]);

  useEffect(() => {
    if (!onDraftChange) return;
    const w = Number(width);
    const h = Number(height);
    const d = Number(depth);
    if (![w, h, d].every((n) => Number.isFinite(n) && n > 0)) return;
    onDraftChange({ roomId: room.id, width: w, height: h, depth: d });
  }, [width, height, depth, room.id, onDraftChange]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const w = Number(width);
    const h = Number(height);
    const d = Number(depth);
    if (![w, h, d].every((n) => Number.isFinite(n) && n > 0)) return;
    setSaving(true);
    try {
      await onSave({ width: w, height: h, depth: d });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField
          label="Ancho"
          name="width"
          type="number"
          inputMode="decimal"
          step="any"
          min={0.01}
          value={width}
          onChange={(e) => setWidth(e.target.value)}
        />
        <TextField
          label="Alto"
          name="height"
          type="number"
          inputMode="decimal"
          step="any"
          min={0.01}
          value={height}
          onChange={(e) => setHeight(e.target.value)}
        />
        <TextField
          label="Fondo"
          name="depth"
          type="number"
          inputMode="decimal"
          step="any"
          min={0.01}
          value={depth}
          onChange={(e) => setDepth(e.target.value)}
        />
      </div>
      <Button type="submit" disabled={saving} className="w-full sm:w-auto">
        {saving ? 'Guardando…' : 'Guardar dimensiones'}
      </Button>
    </form>
  );
}
