import { LABEL_FORMATS, type LabelFormatId, type PieceLabel } from '@core/labels';

/** Lo que se recuerda entre visitas; los filtros no se guardan. */
export type LabelSettings = {
  format: LabelFormatId;
  /** Primera posición libre de la primera hoja (solo A4). */
  startPosition: number;
};

/** `''` = todos. */
export type LabelFilter = { materialId: string; moduleId: string };

export type LabelFilterOption = { id: string; name: string };

const STORAGE_KEY = 'carpenter:label-settings';

export const DEFAULT_LABEL_SETTINGS: LabelSettings = { format: 'a4-3x8', startPosition: 1 };

/** Posiciones de una hoja del formato. */
export function labelPositions(format: LabelFormatId): number {
  const { columns, rows } = LABEL_FORMATS[format];
  return columns * rows;
}

function isFormat(value: unknown): value is LabelFormatId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(LABEL_FORMATS, value);
}

/** Lo guardado en este navegador; lo que no sea válido vuelve al valor por defecto. */
export function loadLabelSettings(): LabelSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<
      Record<keyof LabelSettings, unknown>
    > | null;
    const position = saved?.startPosition;
    return {
      format: isFormat(saved?.format) ? saved.format : DEFAULT_LABEL_SETTINGS.format,
      startPosition:
        typeof position === 'number' &&
        Number.isInteger(position) &&
        position >= 1 &&
        position <= labelPositions('a4-3x8')
          ? position
          : DEFAULT_LABEL_SETTINGS.startPosition,
    };
  } catch {
    return DEFAULT_LABEL_SETTINGS;
  }
}

export function saveLabelSettings(settings: LabelSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Sin almacenamiento (modo privado o cuota llena) la elección dura lo que la página.
  }
}

export function filterLabels(labels: readonly PieceLabel[], filter: LabelFilter): PieceLabel[] {
  return labels.filter(
    (l) =>
      (filter.materialId === '' || l.materialId === filter.materialId) &&
      (filter.moduleId === '' || l.moduleId === filter.moduleId),
  );
}

function uniqueOptions(options: LabelFilterOption[]): LabelFilterOption[] {
  return [...new Map(options.map((o) => [o.id, o])).values()];
}

/** Materiales y muebles presentes en las etiquetas, en su orden de aparición. */
export function labelFilterOptions(labels: readonly PieceLabel[]): {
  materials: LabelFilterOption[];
  modules: LabelFilterOption[];
} {
  return {
    materials: uniqueOptions(labels.map((l) => ({ id: l.materialId, name: l.materialName }))),
    modules: uniqueOptions(labels.map((l) => ({ id: l.moduleId, name: l.moduleName }))).sort(
      (a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }),
    ),
  };
}
