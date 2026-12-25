import {
  buildCutLayout,
  DEFAULT_CUT_LAYOUT_SETTINGS,
  guillotineLayout,
  type SheetLayoutEngine,
} from '@core/cutLayout';
import { bajo, CATALOG } from '@core/referenceCabinet.fixture';
import type { FurnitureModule } from '@core/types';
import { strFromU8, unzipSync } from 'fflate';
import { buildCncExport, zipCncExport } from './cnc-export';

function exportOf(projectName: string, modules: FurnitureModule[], engine?: SheetLayoutEngine) {
  const layout = buildCutLayout(modules, CATALOG, DEFAULT_CUT_LAYOUT_SETTINGS, engine);
  return buildCncExport(projectName, modules, CATALOG, layout);
}

describe('buildCncExport', () => {
  const { fileName, files } = exportOf('Cocina', [bajo()]);
  const names = Object.keys(files);

  it('nombra el ZIP, el LEEME, una placa por placa y una pieza por pieza', () => {
    expect(fileName).toBe('cocina-cnc.zip');
    expect(names).toContain('LEEME.txt');
    expect(names.filter((n) => n.startsWith('placas/'))).toEqual([
      'placas/1-fibrofacil-blanco-3-mm-placa-1.dxf',
      'placas/2-melamina-blanca-placa-1.dxf',
    ]);
    expect(names.filter((n) => n.startsWith('piezas/'))).toHaveLength(8);
    expect(names).toContain('piezas/2-melamina-blanca/007-mueble-bajo-puerta.dxf');
    expect(names).toContain('piezas/1-fibrofacil-blanco-3-mm/001-mueble-bajo-fondo.dxf');
  });

  it('cada DXF lleva el código de la etiqueta y los mecanizados de su pieza', () => {
    const door = files['piezas/2-melamina-blanca/007-mueble-bajo-puerta.dxf'];
    expect(door).toContain('2-7 Puerta');
    expect(door).toContain('TALADRO_D35_P13');
    const sheet = files['placas/2-melamina-blanca-placa-1.dxf'];
    expect(sheet).toContain('PLACA');
    expect(sheet).toContain('2-7');
    expect(sheet).toContain('TALADRO_D35_P13');
    expect(sheet).toContain('RANURA_A3_P8');
  });

  it('el LEEME explica capas, cara vista, origen y unidades', () => {
    for (const text of ['CONTORNO', 'TALADRO_D', 'RANURA_A', 'Cara mecanizada', 'Origen', 'mm']) {
      expect(files['LEEME.txt']).toContain(text);
    }
  });

  it('una pieza sin placa tiene su archivo pero no aparece en ninguna', () => {
    const sinFondo: SheetLayoutEngine = (pieces, sheet, settings) => {
      const out = guillotineLayout(
        pieces.filter((p) => !p.ref.endsWith(':panel-back')),
        sheet,
        settings,
      );
      const back = pieces.filter((p) => p.ref.endsWith(':panel-back'));
      return {
        ...out,
        unplaced: [...out.unplaced, ...back.map((p) => ({ ref: p.ref, reason: 'too-large' as const }))],
      };
    };
    const result = Object.keys(exportOf('Cocina', [bajo()], sinFondo).files);
    expect(result).toContain('piezas/1-fibrofacil-blanco-3-mm/001-mueble-bajo-fondo.dxf');
    expect(result.filter((n) => n.startsWith('placas/1-'))).toEqual([]);
  });

  it('arma los nombres en minúsculas, sin tildes y con guiones', () => {
    const named = exportOf('  Cocina Ñandú / #2 ', [{ ...bajo(), name: 'Bajo de la "Peña"' }]);
    expect(named.fileName).toBe('cocina-nandu-2-cnc.zip');
    expect(Object.keys(named.files)).toContain(
      'piezas/2-melamina-blanca/007-bajo-de-la-pena-puerta.dxf',
    );
    expect(exportOf('***', [bajo()]).fileName).toBe('proyecto-cnc.zip');
  });

  it('recorta los nombres largos a 60 caracteres', () => {
    const long = exportOf('p'.repeat(255), [{ ...bajo(), name: 'm'.repeat(255) }]);
    expect(long.fileName).toBe(`${'p'.repeat(60)}-cnc.zip`);
    expect(Object.keys(long.files)).toContain(
      `piezas/2-melamina-blanca/007-${'m'.repeat(60)}-puerta.dxf`,
    );
  });

  it('el ZIP se abre con unzipSync y trae los mismos archivos', () => {
    const unzipped = unzipSync(zipCncExport(files));
    expect(Object.keys(unzipped).sort()).toEqual([...names].sort());
    for (const name of names) expect(strFromU8(unzipped[name])).toBe(files[name]);
  });
});
