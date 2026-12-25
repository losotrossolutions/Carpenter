import { buildCutList } from '@core/cutList';
import { cutPieceRef, furnitureDisplayNames, type CutLayout } from '@core/cutLayout';
import { pieceToDxf, sheetToDxf } from '@core/dxf';
import { pieceMachining, type PieceMachining } from '@core/machining';
import type { FurnitureCatalog, FurnitureModule } from '@core/types';
import { strToU8, zipSync } from 'fflate';

/** Content of the export: file name of the ZIP and its text files by path. */
export type CncExport = { fileName: string; files: Record<string, string> };

const README = [
  'Exportación CNC (DXF R12)',
  '',
  'Unidades: mm.',
  'placas/  una por placa del plan de corte, con sus piezas en su posición.',
  'piezas/  una por pieza, con el número de su etiqueta.',
  '',
  'Capas',
  '  PLACA            contorno de la placa entera (solo en placas/)',
  '  CONTORNO         contorno de cada pieza, corte pasante',
  '  TALADRO_D*_P*    taladro: diámetro y profundidad en mm (p = coma decimal)',
  '  RANURA_A*_P*     ranura: ancho y profundidad en mm (p = coma decimal)',
  '  TEXTO            código de la etiqueta y nombre de la pieza; no se mecaniza',
  '',
  'Cara mecanizada (la que mira hacia arriba en la máquina)',
  '  Puertas y lateral izquierdo: interior. Lateral derecho: interior.',
  '  Tapa: inferior. Base: superior. Resto: sin mecanizados.',
  '  Puertas, lateral izquierdo y tapa van reflejados respecto del despiece.',
  '',
  'Origen: esquina inferior izquierda de la placa (placas/) o de la pieza (piezas/).',
  'X corre a lo largo de la placa o de la pieza e Y a lo ancho.',
  '',
].join('\r\n');

/** Keeps each file name well under the 255 characters that NTFS and ext4 allow. */
const SLUG_MAX_LENGTH = 60;

/** Lowercase, without accents and with hyphens, safe for file names and headers. */
function slug(text: string, fallback: string): string {
  const clean = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/-+$/, '');
  return clean || fallback;
}

/** One DXF per board of the layout and one per piece, placed or not, plus LEEME.txt. */
export function buildCncExport(
  projectName: string,
  modules: readonly FurnitureModule[],
  catalog: FurnitureCatalog,
  layout: CutLayout,
): CncExport {
  const names = furnitureDisplayNames(modules);
  const pieces = new Map(
    modules.flatMap((mod) =>
      buildCutList(mod, catalog).map(
        (piece) =>
          [
            cutPieceRef(piece),
            { piece, machining: pieceMachining(mod, piece, catalog) },
          ] as const,
      ),
    ),
  );
  const files: Record<string, string> = { 'LEEME.txt': README };

  layout.groups.forEach((group, i) => {
    const board = catalog.boards.find((b) => b.id === group.materialId);
    const prefix = `${i + 1}-${slug(board?.name ?? group.materialId, 'material')}`;
    const machiningByRef: Record<string, PieceMachining> = {};
    const codesByRef: Record<string, string> = {};

    for (const [ref, pieceNumber] of Object.entries(group.pieceNumbers)) {
      const entry = pieces.get(ref);
      if (!entry) continue;
      const { piece, machining } = entry;
      const code = `${i + 1}-${pieceNumber}`;
      machiningByRef[ref] = machining;
      codesByRef[ref] = code;
      const fileName = [
        String(pieceNumber).padStart(3, '0'),
        slug(names[piece.moduleId], 'mueble'),
        slug(piece.label, 'pieza'),
      ].join('-');
      files[`piezas/${prefix}/${fileName}.dxf`] = pieceToDxf(piece, machining, code);
    }

    for (const sheet of group.sheets) {
      files[`placas/${prefix}-placa-${sheet.index}.dxf`] = sheetToDxf(
        group,
        sheet,
        machiningByRef,
        codesByRef,
      );
    }
  });

  return { fileName: `${slug(projectName, 'proyecto')}-cnc.zip`, files };
}

export function zipCncExport(files: Record<string, string>): Uint8Array {
  return zipSync(
    Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)])),
  );
}
