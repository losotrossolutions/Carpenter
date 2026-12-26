import { buildCutList } from '@core/cutList';
import { cutPieceRef, furnitureDisplayNames, type CutLayout } from '@core/cutLayout';
import { pieceToDxf, sheetToDxf } from '@core/dxf';
import { slug } from '@core/fileName';
import { pieceMachining, type PieceMachining } from '@core/machining';
import type { FurnitureCatalog, FurnitureModule } from '@core/types';
import { strToU8, zipSync } from 'fflate';

/** Content of the export: file name of the ZIP and its text files by path. */
export type CncExport = { fileName: string; files: Record<string, string> };

const README_LINES = [
  'Exportación CNC (DXF R12)',
  '',
  'Unidades: mm.',
  'placas/  una por placa del plan de corte, con sus piezas en su posición.',
  'piezas/  una por pieza, con el número de su etiqueta; -cara2 es la segunda cara.',
  '',
  'Capas',
  '  PLACA            contorno de la placa entera (solo en placas/)',
  '  CONTORNO         contorno de cada pieza, corte pasante',
  '  TALADRO_D*_P*    taladro: diámetro y profundidad en mm (p = coma decimal)',
  '  RANURA_A*_P*     ranura: ancho y profundidad en mm (p = coma decimal)',
  '  TEXTO            código de la etiqueta y nombre de la pieza; no se mecaniza',
  '',
  'Perforaciones de herrajes',
  '  TALADRO_D5_P12   placas de bisagra y correderas en los laterales',
  '  TALADRO_D5_P10   soportes de balda en los laterales',
  '  TALADRO_D5_P8    herrajes en los tabiques: como mucho, medio espesor menos 1 mm',
  '',
  'Cara mecanizada (la que mira hacia arriba en la máquina)',
  '  Puertas y lateral izquierdo: interior. Lateral derecho: interior.',
  '  Tapa: inferior. Base: superior. Fondo, baldas y demás: sin mecanizados.',
  '  Puertas, lateral izquierdo y tapa van reflejados respecto del despiece.',
  '  Tabiques: el archivo de la pieza y la placa traen la cara 1 (la que mira al vano de la',
  '  izquierda), sin reflejar. La cara 2 (vano de la derecha) va solo en su archivo -cara2,',
  '  reflejada: después de la cara 1, dar vuelta la pieza y mecanizarla con ese archivo.',
  '',
  'Origen: esquina inferior izquierda de la placa (placas/) o de la pieza (piezas/).',
  'X corre a lo largo de la placa o de la pieza e Y a lo ancho.',
  '',
];

/** Only for layouts that cut into offcuts: the export without stock stays byte for byte the same. */
const OFFCUT_README_LINE =
  '         -retazo-N en lugar de -placa-N: es un retazo del depósito y PLACA trae su medida.';

function readme(layout: CutLayout): string {
  const lines = [...README_LINES];
  if (layout.groups.some((g) => g.sheets.some((s) => s.source.kind === 'offcut'))) {
    lines.splice(lines.findIndex((l) => l.startsWith('placas/')) + 1, 0, OFFCUT_README_LINE);
  }
  return lines.join('\r\n');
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
  const files: Record<string, string> = { 'LEEME.txt': readme(layout) };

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
      if (machining.face2) {
        files[`piezas/${prefix}/${fileName}-cara2.dxf`] = pieceToDxf(piece, machining, code, 2);
      }
    }

    for (const sheet of group.sheets) {
      const kind = sheet.source.kind === 'offcut' ? 'retazo' : 'placa';
      files[`placas/${prefix}-${kind}-${sheet.index}.dxf`] = sheetToDxf(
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
