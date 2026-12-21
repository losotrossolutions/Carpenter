import type { FurnitureCatalog } from '@core/types';
import { slideFamilies } from '@core/hardwareCatalog';

/** Palabras de las familias que llevan tilde al mostrarse (el id de familia no la tiene). */
const ACCENTED_WORDS: Record<string, string> = {
  telescopica: 'telescópica',
  telescopicas: 'telescópicas',
};

const metersFormat = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** "telescopica-45" → "Telescópica 45". */
function humanizeFamily(family: string): string {
  const words = family
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((w) => ACCENTED_WORDS[w.toLowerCase()] ?? w);
  const text = words.join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Texto de una familia de correderas con su rango de largos: "Telescópica 45 (0,30–0,55 m)". */
export function slideFamilyLabel(
  catalog: Pick<FurnitureCatalog, 'hardware'>,
  family: string,
): string {
  const lengths = catalog.hardware
    .filter((h) => h.kind === 'slide' && h.family === family && h.lengthM !== null)
    .map((h) => h.lengthM as number);
  const name = humanizeFamily(family);
  if (lengths.length === 0) return name;
  const min = Math.min(...lengths);
  const max = Math.max(...lengths);
  const range =
    Math.abs(max - min) < 1e-9
      ? `${metersFormat.format(min)} m`
      : `${metersFormat.format(min)}–${metersFormat.format(max)} m`;
  return `${name} (${range})`;
}

export type SlideFamilyOption = { value: string; label: string };

/** Opciones del selector de correderas: una por familia del catálogo. */
export function slideFamilyOptions(
  catalog: Pick<FurnitureCatalog, 'hardware'>,
): SlideFamilyOption[] {
  return slideFamilies(catalog).map((family) => ({
    value: family,
    label: slideFamilyLabel(catalog, family),
  }));
}

/** Unidad de venta para mostrar: "par" o "u.". */
export function hardwareUnitLabel(unit: 'unit' | 'pair', qty: number): string {
  if (unit === 'pair') return 'par';
  return qty === 1 ? 'unidad' : 'unidades';
}
