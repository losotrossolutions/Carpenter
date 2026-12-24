import {
  buildCutLayout,
  DEFAULT_CUT_LAYOUT_SETTINGS,
  guillotineLayout,
  type SheetLayoutEngine,
} from './cutLayout';
import { buildPieceLabels, LABEL_FORMATS, paginateLabels, shortLabelNotes } from './labels';
import { normalizeFurnitureModule } from './structure';
import { defaultFrontsForTemplate } from './templates';
import { DEFAULT_CONSTRUCTION, type FurnitureCatalog, type FurnitureModule } from './types';

const CATALOG: FurnitureCatalog = {
  boards: [
    {
      id: 'hdf',
      name: 'Fibrofácil blanco 3 mm',
      thickness: 0.003,
      pricePerM2: 9_000,
      boardLengthM: 2.6,
      boardWidthM: 1.83,
      hasGrain: false,
    },
    {
      id: 'mel',
      name: 'Melamina blanca',
      thickness: 0.018,
      pricePerM2: 24_000,
      boardLengthM: 2.75,
      boardWidthM: 1.83,
      hasGrain: false,
    },
  ],
  edges: [{ id: 'pvc2', name: 'PVC 2 mm', thickness: 0.002, discount: true, pricePerMeter: 1_000 }],
  hardware: [],
};

/** Bajo de referencia (spec 007): 0,60 × 0,80 × 0,50, trasera en ranura y PVC 2 mm. */
function bajo(id = 'bajo'): FurnitureModule {
  const compartments = [
    { id: 'c1', width: 0.3, sections: [{ id: 's1', height: 0.8 }] },
    { id: 'c2', width: 0.3, sections: [{ id: 's2', height: 0.8 }] },
  ];
  return normalizeFurnitureModule(
    {
      id,
      type: 'base_cabinet',
      width: 0.6,
      height: 0.8,
      depth: 0.5,
      thickness: 0.018,
      compartments,
      fronts: defaultFrontsForTemplate('base_cabinet', compartments, 0.8),
      hasBackPanel: true,
      construction: {
        ...DEFAULT_CONSTRUCTION,
        back: { type: 'grooved', thickness: 0.003, grooveDepth: 0.008, grooveOffset: 0.015 },
      },
      edgeConfig: { defaultEdgeBandingId: 'pvc2', overrides: {} },
      posX: 0,
      posZ: 0,
      frameColor: '#8b7355',
    },
    CATALOG,
  );
}

function labelsOf(modules: FurnitureModule[], engine?: SheetLayoutEngine) {
  const layout = buildCutLayout(modules, CATALOG, DEFAULT_CUT_LAYOUT_SETTINGS, engine);
  return { layout, labels: buildPieceLabels(modules, CATALOG, layout) };
}

describe('buildPieceLabels', () => {
  const { layout, labels } = labelsOf([{ ...bajo(), name: 'Bajo cocina' }]);
  const porCodigo = (code: string) => labels.find((l) => l.code === code)!;

  it('el proyecto de referencia da 8 etiquetas en orden de grupo, placa y número', () => {
    expect(labels.map((l) => l.code)).toEqual([
      '1-1',
      '2-1',
      '2-2',
      '2-3',
      '2-4',
      '2-5',
      '2-6',
      '2-7',
    ]);
    expect(labels.every((l) => l.sheetIndex === 1 && l.sheetCount === 1)).toBe(true);
    expect(porCodigo('1-1')).toMatchObject({
      groupIndex: 1,
      pieceNumber: 1,
      ref: 'bajo:panel-back',
      materialId: 'hdf',
      materialName: 'Fibrofácil blanco 3 mm',
      thicknessM: 0.003,
      moduleId: 'bajo',
      moduleName: 'Bajo cocina',
      panelId: 'panel-back',
      label: 'Fondo',
      grain: null,
      notes: [],
    });
    expect(labels.slice(1).every((l) => l.groupIndex === 2 && l.materialId === 'mel')).toBe(true);
  });

  it('las puertas llevan los números del plan, sus medidas y canto en los cuatro lados', () => {
    const pvc = { id: 'pvc2', name: 'PVC 2 mm', thicknessM: 0.002 };
    const numeros = layout.groups[1].pieceNumbers;
    expect(porCodigo('2-7').ref).toBe('bajo:front-c1-z0');
    expect(porCodigo('2-6').ref).toBe('bajo:front-c2-z0');
    expect(numeros['bajo:front-c1-z0']).toBe(7);
    expect(numeros['bajo:front-c2-z0']).toBe(6);
    for (const code of ['2-6', '2-7']) {
      expect(porCodigo(code)).toMatchObject({
        label: 'Puerta',
        lengthM: 0.293,
        widthM: 0.793,
        finishedLengthM: 0.297,
        finishedWidthM: 0.797,
        edges: { L1: pvc, L2: pvc, A1: pvc, A2: pvc },
      });
    }
  });

  it('los laterales miden 800 × 498, con canto solo en L1 y la nota de la ranura', () => {
    expect([porCodigo('2-1').panelId, porCodigo('2-2').panelId].sort()).toEqual([
      'panel-left',
      'panel-right',
    ]);
    for (const code of ['2-1', '2-2']) {
      const l = porCodigo(code);
      expect([l.lengthM, l.widthM]).toEqual([0.8, 0.498]);
      expect(l.edges).toEqual({
        L1: { id: 'pvc2', name: 'PVC 2 mm', thicknessM: 0.002 },
        L2: null,
        A1: null,
        A2: null,
      });
      expect(l.notes).toEqual(['Ranura trasera 8 mm a 15 mm del canto']);
    }
  });

  it('una pieza que no entra en ninguna placa sale al final de su material, sin placa', () => {
    const afuera = 'bajo:panel-left';
    const sinUna: SheetLayoutEngine = (pieces, sheet, settings) => {
      const r = guillotineLayout(
        pieces.filter((p) => p.ref !== afuera),
        sheet,
        settings,
      );
      const falta = pieces.some((p) => p.ref === afuera);
      return {
        sheets: r.sheets,
        unplaced: falta ? [...r.unplaced, { ref: afuera, reason: 'too-large' }] : r.unplaced,
      };
    };
    const out = labelsOf([bajo()], sinUna).labels;
    expect(out).toHaveLength(8);
    expect(out[7]).toMatchObject({ ref: afuera, sheetIndex: null, sheetCount: 1, groupIndex: 2 });
    expect(out.slice(0, 7).every((l) => l.sheetIndex === 1)).toBe(true);
  });

  it('dos muebles sin nombre del mismo tipo salen numerados, ordenados por placa y número', () => {
    const out = labelsOf([bajo('a'), bajo('b')]).labels;
    expect(new Set(out.map((l) => `${l.moduleId}=${l.moduleName}`))).toEqual(
      new Set(['a=Mueble bajo 1', 'b=Mueble bajo 2']),
    );
    const claves = out.map((l) => [l.groupIndex, l.sheetIndex!, l.pieceNumber]);
    expect(claves).toEqual(
      [...claves].sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2]),
    );
  });

  it('una pieza con material fuera del catálogo no tiene etiqueta', () => {
    const mod = bajo();
    const config = mod.materialConfig!;
    const fuera: FurnitureModule = {
      ...mod,
      materialConfig: {
        ...config,
        overrides: { ...config.overrides, panels: { 'panel-left': 'borrado' } },
      },
    };
    const out = labelsOf([fuera]).labels;
    expect(out).toHaveLength(7);
    expect(out.map((l) => l.panelId)).not.toContain('panel-left');
  });
});

describe('paginateLabels', () => {
  const ocho = [1, 2, 3, 4, 5, 6, 7, 8];

  it('en A4 desde la posición 20 da 2 hojas', () => {
    expect(paginateLabels(ocho, 'a4-3x8', 20)).toEqual([
      [...Array<null>(19).fill(null), 1, 2, 3, 4, 5],
      [6, 7, 8],
    ]);
  });

  it('en rollo cada etiqueta es una página y se ignora la posición', () => {
    expect(paginateLabels(ocho, 'roll-100x50', 20)).toEqual(ocho.map((n) => [n]));
  });

  it('sin etiquetas no hay hojas y una posición inválida cuenta como 1', () => {
    expect(paginateLabels([], 'a4-3x8', 20)).toEqual([]);
    for (const pos of [undefined, 0, 25, 2.5, NaN]) {
      expect(paginateLabels(ocho, 'a4-3x8', pos)).toEqual([ocho]);
    }
  });

  it('los formatos son los de la especificación', () => {
    expect(LABEL_FORMATS).toEqual({
      'a4-3x8': {
        name: 'A4 · 24 etiquetas 70 × 37 mm',
        columns: 3,
        rows: 8,
        widthMm: 70,
        heightMm: 37,
        pageWidthMm: 210,
        pageHeightMm: 297,
        marginTopMm: 0.5,
        marginLeftMm: 0,
      },
      'roll-100x50': {
        name: 'Rollo térmico 100 × 50 mm',
        columns: 1,
        rows: 1,
        widthMm: 100,
        heightMm: 50,
        pageWidthMm: 100,
        pageHeightMm: 50,
        marginTopMm: 0,
        marginLeftMm: 0,
      },
    });
  });
});

describe('shortLabelNotes', () => {
  it('abrevia la perforación de bisagras y la ranura; lo demás queda completo', () => {
    expect(
      shortLabelNotes([
        'Perforación bisagra Ø35 mm a 22 mm del canto (×2), lado izquierdo',
        'Perforación bisagra Ø35 mm a 22 mm del canto (×3), lado derecho',
        'Ranura trasera 8 mm a 15 mm del canto',
        'Otra nota',
      ]),
    ).toEqual(['Bisagras ×2 izq.', 'Bisagras ×3 der.', 'Ranura trasera', 'Otra nota']);
  });
});
