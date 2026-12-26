import {
  buildCutLayout,
  DEFAULT_CUT_LAYOUT_SETTINGS,
  guillotineLayout,
  type SheetLayoutEngine,
} from '@core/cutLayout';
import { bajo, baldaDerecha, CATALOG, muebleA } from '@core/referenceCabinet.fixture';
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

  it('un tabique con taladros en la cara 2 suma su archivo -cara2, que no va en la placa', () => {
    const result = exportOf('Cocina', [baldaDerecha()]).files;
    const cara2 = Object.keys(result).filter((n) => n.endsWith('-cara2.dxf'));
    expect(cara2).toHaveLength(1);
    expect(cara2[0]).toMatch(/^piezas\/2-melamina-blanca\/\d{3}-mueble-bajo-.+-cara2\.dxf$/);
    expect(Object.keys(result)).toContain(cara2[0].replace('-cara2.dxf', '.dxf'));
    expect(result[cara2[0]]).toContain('cara 2');
    expect(result[cara2[0]]).toContain('TALADRO_D5_P8');
    for (const name of Object.keys(result).filter((n) => n.startsWith('placas/'))) {
      expect(result[name]).not.toContain('TALADRO_D5_P8');
    }
  });

  it('el mueble A no tiene archivos de cara 2', () => {
    const result = Object.keys(exportOf('Cocina', [muebleA()]).files);
    expect(result.filter((n) => n.includes('cara2'))).toEqual([]);
  });

  it('el LEEME lista las capas de herrajes y explica la cara 2 de los tabiques', () => {
    const texts = ['TALADRO_D5_P12', 'TALADRO_D5_P10', 'TALADRO_D5_P8', '-cara2', 'Tabiques'];
    for (const text of texts) expect(files['LEEME.txt']).toContain(text);
  });

  it('la placa que es retazo se llama -retazo-{n} y el LEEME lo explica solo si hay alguno', () => {
    const modules = [bajo()];
    const layout = buildCutLayout(modules, CATALOG, DEFAULT_CUT_LAYOUT_SETTINGS, undefined, {
      mel: { sheets: 0, offcuts: [{ id: 'r1', lengthM: 0.9, widthM: 0.6, qty: 1 }] },
    });
    const result = buildCncExport('Cocina', modules, CATALOG, layout).files;
    expect(Object.keys(result).filter((n) => n.startsWith('placas/2-'))).toEqual([
      'placas/2-melamina-blanca-retazo-1.dxf',
      'placas/2-melamina-blanca-placa-2.dxf',
    ]);
    expect(result['LEEME.txt']).toContain('-retazo-');
    expect(files['LEEME.txt']).not.toContain('retazo');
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
