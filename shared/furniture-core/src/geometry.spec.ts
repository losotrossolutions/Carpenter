import { buildFurniturePanels, compartmentClearWidth, compartmentInnerHalfWidth } from './geometry';
import { DEFAULT_CONSTRUCTION } from './types';
import type { FurnitureModule } from './types';

const W = 0.6;
const H = 0.8;
const D = 0.5;
const T = 0.018;

function mueble(n: number, over: Partial<FurnitureModule> = {}): FurnitureModule {
  return {
    id: 'm1',
    type: 'base_cabinet',
    width: W,
    height: H,
    depth: D,
    thickness: T,
    compartments: Array.from({ length: n }, (_, k) => ({
      id: `c${k + 1}`,
      width: W / n,
      sections: [
        { id: `a${k}`, height: 0.382 },
        { id: `b${k}`, height: 0.382 },
      ],
    })),
    hasBackPanel: true,
    posX: 0,
    posZ: 0,
    frameColor: '#8b7355',
    ...over,
  };
}

const conTrasera = (type: 'none' | 'nailed' | 'grooved', over: Partial<FurnitureModule> = {}) =>
  mueble(2, {
    construction: { ...DEFAULT_CONSTRUCTION, back: { ...DEFAULT_CONSTRUCTION.back, type } },
    ...over,
  });

const panel = (mod: FurnitureModule, id: string) =>
  buildFurniturePanels(mod).find((p) => p.id === id)!;

/** Intervalo [min, max] de un panel en el eje `i`. */
function rango(p: { position: number[]; size: number[] }, i: number): [number, number] {
  return [p.position[i] - p.size[i] / 2, p.position[i] + p.size[i] / 2];
}

describe('compartmentClearWidth', () => {
  it('con 1 vano es W - 2t', () => {
    expect(compartmentClearWidth(mueble(1), 0)).toBeCloseTo(0.564, 12);
  });

  it('con 2 vanos cada uno mide 0,273', () => {
    const m = mueble(2);
    expect(compartmentClearWidth(m, 0)).toBeCloseTo(0.273, 12);
    expect(compartmentClearWidth(m, 1)).toBeCloseTo(0.273, 12);
  });

  it('con 3 vanos los extremos miden 0,173 y el central 0,182', () => {
    const m = mueble(3);
    expect(compartmentClearWidth(m, 0)).toBeCloseTo(0.173, 12);
    expect(compartmentClearWidth(m, 1)).toBeCloseTo(0.182, 12);
    expect(compartmentClearWidth(m, 2)).toBeCloseTo(0.173, 12);
  });

  it('sin vanos cuenta como uno solo', () => {
    expect(compartmentClearWidth(mueble(0), 0)).toBeCloseTo(0.564, 12);
  });

  it('el centro del vano extremo no es el centro del vano', () => {
    const { centerX, halfInnerW } = compartmentInnerHalfWidth(mueble(2), 'c1');
    expect(centerX).toBeCloseTo((-0.282 - 0.009) / 2, 12);
    expect(halfInnerW).toBeCloseTo(0.1365, 12);
  });
});

describe('buildFurniturePanels (medidas reales)', () => {
  it('el cuerpo y la trasera clavada llenan exactamente [-D/2, D/2]', () => {
    const m = conTrasera('nailed');
    const [zA, zB] = rango(panel(m, 'panel-back'), 2);
    const [zC, zD] = rango(panel(m, 'panel-left'), 2);
    expect(zA).toBeCloseTo(-D / 2, 12);
    expect(zB).toBeCloseTo(zC, 12);
    expect(zD).toBeCloseTo(D / 2, 12);
  });

  it('sin trasera no hay panel-back y los laterales ocupan todo el fondo', () => {
    const m = conTrasera('none');
    expect(buildFurniturePanels(m).some((p) => p.id === 'panel-back')).toBe(false);
    expect(panel(m, 'panel-left').size[2]).toBeCloseTo(0.5, 12);
  });

  it('con trasera en ranura el tabique y la balda se acortan', () => {
    const m = conTrasera('grooved');
    const back = panel(m, 'panel-back');
    expect(back.size[0]).toBeCloseTo(0.58, 12);
    expect(back.size[1]).toBeCloseTo(0.78, 12);
    expect(back.size[2]).toBe(0.003);
    expect(panel(m, 'panel-left').size[2]).toBeCloseTo(0.5, 12);
    expect(panel(m, 'separator-1').size[2]).toBeCloseTo(0.482, 12);
    expect(panel(m, 'shelf-b0-c1').size[2]).toBeCloseTo(0.462, 12);
  });

  it('la balda deja holgura/2 a cada lado y el retranqueo al frente', () => {
    const m = mueble(3);
    const { widthClearance, frontSetback } = DEFAULT_CONSTRUCTION.shelves;
    const [lat, , tab1, tab2, , latD] = [
      panel(m, 'panel-left'),
      null,
      panel(m, 'separator-1'),
      panel(m, 'separator-2'),
      null,
      panel(m, 'panel-right'),
    ];
    const vecinos: [string, number, number][] = [
      ['shelf-b0-c1', rango(lat, 0)[1], rango(tab1, 0)[0]],
      ['shelf-b0-c2', rango(tab1, 0)[1], rango(tab2, 0)[0]],
      ['shelf-b0-c3', rango(tab2, 0)[1], rango(latD, 0)[0]],
    ];
    for (const [id, izq, der] of vecinos) {
      const [a, b] = rango(panel(m, id), 0);
      expect(a - izq).toBeCloseTo(widthClearance / 2, 12);
      expect(der - b).toBeCloseTo(widthClearance / 2, 12);
    }
    const balda = panel(m, 'shelf-b0-c1');
    expect(rango(balda, 2)[1]).toBeCloseTo(D / 2 - frontSetback, 12);
    expect(rango(balda, 2)[0]).toBeCloseTo(rango(panel(m, 'separator-1'), 2)[0], 12);
  });

  it('mantiene los ids y el orden de los paneles', () => {
    expect(buildFurniturePanels(mueble(2)).map((p) => p.id)).toEqual([
      'panel-left',
      'panel-right',
      'panel-bottom',
      'panel-top',
      'panel-back',
      'separator-1',
      'comp-hit-s0-c1',
      'comp-hit-s1-c1',
      'shelf-b0-c1',
      'comp-hit-s0-c2',
      'comp-hit-s1-c2',
      'shelf-b0-c2',
    ]);
  });
});
