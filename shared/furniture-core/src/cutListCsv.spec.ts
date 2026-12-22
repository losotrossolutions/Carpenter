import { buildCutList } from './cutList';
import {
  CUT_LIST_COLUMNS,
  CUT_LIST_LEGEND,
  cutListRowCells,
  cutListToCsv,
  formatMm,
} from './cutListCsv';
import { groupCutList, type CutListRow } from './cutListGroup';
import type { FurnitureCatalog, FurnitureModule } from './types';

const CATALOG: FurnitureCatalog = {
  boards: [
    { id: 'mat-a', name: 'Fibrofácil "blanco"; 18', thickness: 0.018, pricePerM2: 24_000, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false },
    { id: 'mat-b', name: 'Melamina', thickness: 0.018, pricePerM2: 40_000, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false },
  ],
  hardware: [],
  edges: [{ id: 'pvc-2', name: 'PVC 2 mm', thickness: 0.002, discount: true, pricePerMeter: 1_000 }],
};

function mueble(id: string): FurnitureModule {
  return {
    id,
    type: 'base_cabinet',
    width: 0.6,
    height: 0.8,
    depth: 0.5,
    thickness: 0.018,
    compartments: [
      { id: 'c1', width: 0.3, sections: [{ id: 's1', height: 0.8 }] },
      { id: 'c2', width: 0.3, sections: [{ id: 's2', height: 0.8 }] },
    ],
    hasBackPanel: true,
    posX: 0,
    posZ: 0,
    frameColor: '#8b7355',
    materialConfig: {
      defaultMaterialId: 'mat-b',
      overrides: { panels: {}, shelves: {}, compartments: {} },
    },
    edgeConfig: { defaultEdgeBandingId: 'pvc-2', overrides: {} },
  };
}

const fila = (over: Partial<CutListRow> = {}): CutListRow => ({
  qty: 1,
  labels: ['Lateral I'],
  materialId: 'mat-b',
  lengthM: 0.8,
  widthM: 0.4955,
  finishedLengthM: 0.8,
  finishedWidthM: 0.5,
  thicknessM: 0.018,
  edges: { L1: 'pvc-2', L2: null, A1: null, A2: null },
  notes: [],
  moduleIds: ['m1'],
  ...over,
});

describe('formatMm', () => {
  it('usa enteros, o un decimal con coma si hay décimas', () => {
    expect(formatMm(0.4955)).toBe('495,5');
    expect(formatMm(0.495)).toBe('495');
    expect(formatMm(0.0025)).toBe('2,5');
    expect(formatMm(0.018)).toBe('18');
    expect(formatMm(0.8)).toBe('800');
  });

  it('no deja ruido de coma flotante ni «-0»', () => {
    expect(formatMm(0.1 + 0.2)).toBe('300');
    expect(formatMm(0.564)).toBe('564');
    expect(formatMm(0)).toBe('0');
    expect(formatMm(-0.00001)).toBe('0');
    expect(formatMm(0.0000001)).toBe('0');
  });
});

describe('cutListToCsv', () => {
  const csv = cutListToCsv([fila()], CATALOG);
  const lineas = csv.replace('\uFEFF', '').split('\r\n');

  it('empieza con BOM y se puede omitir', () => {
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(cutListToCsv([], CATALOG, { bom: false }).startsWith('\uFEFF')).toBe(false);
  });

  it('la primera línea es la leyenda entre comillas porque lleva «;»', () => {
    expect(lineas[0]).toBe(`"${CUT_LIST_LEGEND}"`);
  });

  it('la segunda línea es el encabezado exacto', () => {
    expect(lineas[1]).toBe(
      'Cant;Pieza;Material;Espesor;Largo;Ancho;Canto L1;Canto L2;Canto A1;Canto A2;Observaciones',
    );
    expect(CUT_LIST_COLUMNS).toHaveLength(11);
  });

  it('escribe la fila con medidas en mm y cantos vacíos', () => {
    expect(lineas[2]).toBe('1;Lateral I;Melamina;18;800;495,5;PVC 2 mm;;;;');
  });

  it('entrecomilla las celdas con «;» y duplica las comillas', () => {
    const l = cutListToCsv([fila({ materialId: 'mat-a', notes: ['a; b'] })], CATALOG).split('\r\n');
    expect(l[2]).toContain('"Fibrofácil ""blanco""; 18"');
    expect(l[2]).toContain('"a; b"');
  });

  describe('inyección de fórmulas', () => {
    const conMaterial = (name: string) => {
      const catalog: FurnitureCatalog = {
        ...CATALOG,
        boards: [{ id: 'mat-x', name, thickness: 0.018, pricePerM2: 1, boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false }],
      };
      return cutListToCsv([fila({ materialId: 'mat-x' })], catalog).split('\r\n')[2];
    };

    it.each(['=SUM(A1)', '+1', '-x', '@cmd', '\tx', '\rx'])(
      'antepone un apóstrofo al texto que empieza con %j',
      (name) => {
        const celda = conMaterial(name).split(';')[2];
        // Con \r la celda se entrecomilla y el apóstrofo queda dentro de las comillas.
        expect(celda.replace(/^"/, '').startsWith(`'${name}`)).toBe(true);
      },
    );

    it('no toca los nombres normales ni los números', () => {
      expect(conMaterial('Melamina')).toBe('1;Lateral I;Melamina;18;800;495,5;PVC 2 mm;;;;');
      const l = cutListToCsv([fila({ lengthM: -0.5 })], CATALOG).split('\r\n')[2];
      expect(l.split(';')[4]).toBe('-500');
    });

    it('protege también las observaciones, los cantos, las etiquetas y la leyenda', () => {
      const catalog: FurnitureCatalog = {
        ...CATALOG,
        edges: [{ id: 'pvc-2', name: '=cmd', thickness: 0.002, discount: true, pricePerMeter: 1 }],
      };
      const l = cutListToCsv(
        [fila({ labels: ['@x'], notes: ['+y'] })],
        catalog,
      ).split('\r\n')[2];
      expect(l).toBe("1;'@x;Melamina;18;800;495,5;'=cmd;;;;'+y");
    });

    it('con «;» o comillas la celda sigue bien entrecomillada junto con el apóstrofo', () => {
      expect(conMaterial('=A;"B"')).toContain(`"'=A;""B"""`);
    });

    it('cutListRowCells no cambia', () => {
      expect(cutListRowCells(fila({ notes: ['=x'] }), CATALOG)[10]).toBe('=x');
    });
  });

  it('conserva acentos y los nombres de pieza de un proyecto de dos muebles con Cant 2', () => {
    const piezas = [...buildCutList(mueble('m1'), CATALOG), ...buildCutList(mueble('m2'), CATALOG)];
    const salida = cutListToCsv(groupCutList(piezas, CATALOG), CATALOG);
    expect(salida).toContain('Tabique 1');
    const celdas = salida.split('\r\n').slice(2, -1).map((l) => l.split(';'));
    expect(celdas.every((c) => Number(c[0]) % 2 === 0)).toBe(true);
    expect(salida).toContain('Lateral I, Lateral D');
  });

  it('une observaciones con « / » y marca los materiales desconocidos', () => {
    const c = cutListRowCells(fila({ materialId: 'x', notes: ['uno', 'dos'] }), CATALOG);
    expect(c[2]).toBe('—');
    expect(c[10]).toBe('uno / dos');
  });
});
