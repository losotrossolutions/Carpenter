import { buildCutLayout, DEFAULT_CUT_LAYOUT_SETTINGS } from './cutLayout';
import { buildPurchaseOrder } from './purchaseOrder';
import { ORDER_CATALOG, referenceModules, SUPPLIER_ORDER } from './purchaseOrder.fixture';
import {
  liveStockFromRows,
  offcutSizeError,
  projectStock,
  remnantChoices,
  stockConsumptionPlan,
  stockPlanKey,
  stockUndoPlan,
  type CurrentStock,
  type LiveStock,
  type ProjectStock,
  type RemnantToSave,
  type StockConsumption,
  type StockConsumptionPlan,
} from './stock';

const modules = referenceModules();

/** Stock del caso de referencia de la spec 011. */
function deposito(): LiveStock {
  return {
    materials: {
      mel: {
        sheets: 1,
        offcuts: [
          {
            id: 'r900',
            lengthM: 0.9,
            widthM: 0.6,
            qty: 2,
            note: 'Estante <2>',
            sourceProjectId: 'otro',
          },
          {
            id: 'r1200',
            lengthM: 1.2,
            widthM: 0.8,
            qty: 1,
            note: null,
            sourceProjectId: null,
          },
        ],
      },
    },
    edges: { pvc2: 40 },
    hardware: { bisagra: 5, 'corredera-500': 1 },
  };
}

function armar(stock: ProjectStock) {
  const layout = buildCutLayout(
    modules,
    ORDER_CATALOG,
    DEFAULT_CUT_LAYOUT_SETTINGS,
    undefined,
    stock.materials,
  );
  const order = buildPurchaseOrder(modules, ORDER_CATALOG, layout, SUPPLIER_ORDER, stock);
  return { layout, order };
}

function descontar(
  remnants: RemnantToSave[] = [],
  live: LiveStock = deposito(),
): StockConsumptionPlan | { error: string } {
  const { layout, order } = armar(projectStock(true, null, live));
  return stockConsumptionPlan(layout, order, live, remnants);
}

function plan(remnants: RemnantToSave[] = [], live?: LiveStock): StockConsumptionPlan {
  const result = descontar(remnants, live);
  if ('error' in result) throw new Error(result.error);
  return result;
}

/** La foto que arma la API: lo usado más la fecha y los ids de los retazos creados. */
function foto(p: StockConsumptionPlan): StockConsumption {
  return {
    consumedAt: '2026-12-26T00:00:00.000Z',
    stock: p.stock,
    edges: p.edges,
    hardware: p.hardware,
    createdOffcuts: p.newOffcuts.map((o, i) => ({ ...o, offcutId: `nuevo-${i + 1}` })),
  };
}

/** El depósito como queda después de descontar (los retazos con 0 se borran). */
function despues(c: StockConsumption): CurrentStock {
  return {
    materials: {
      mel: {
        sheets: 0,
        offcuts: c.createdOffcuts.map((o) => ({ id: o.offcutId, qty: o.qty })),
      },
      hdf: { sheets: 0, offcuts: [] },
    },
    edges: { pvc2: 7.356 },
    hardware: { bisagra: 0, 'corredera-500': 0 },
  };
}

/** El sobrante de 1011 × 1063 de la placa nueva, con el ruido decimal del motor. */
function sobranteGrande(): RemnantToSave {
  const mel = armar(deposito()).layout.groups.find((g) => g.materialId === 'mel')!;
  const nueva = mel.sheets.find((s) => s.source.kind === 'new')!;
  const r = nueva.remnants.find(
    (x) => Math.abs(x.sizeX - 1.011) < 1e-6 && Math.abs(x.sizeY - 1.063) < 1e-6,
  )!;
  return { materialId: 'mel', lengthM: r.sizeX, widthM: r.sizeY };
}

describe('projectStock', () => {
  const vacio = { materials: {}, edges: {}, hardware: {} };

  it('sin usar stock es vacío, aunque haya foto', () => {
    expect(projectStock(false, null, deposito())).toEqual(vacio);
    expect(projectStock(false, foto(plan()), deposito())).toEqual(vacio);
  });

  it('sin descontar es el stock actual', () => {
    expect(projectStock(true, null, deposito())).toEqual(deposito());
  });

  it('con descuento es la foto y el plan no cambia aunque se agregue otro retazo', () => {
    const antes = armar(deposito());
    const consumo = foto(plan());
    const ahora = deposito();
    ahora.materials = {
      mel: {
        sheets: 4,
        offcuts: [
          {
            id: 'otro-retazo',
            lengthM: 0.6,
            widthM: 0.5,
            qty: 3,
            note: null,
            sourceProjectId: null,
          },
        ],
      },
    };
    const stock = projectStock(true, consumo, ahora);
    expect(stock).toEqual({ materials: consumo.stock, edges: consumo.edges, hardware: consumo.hardware });
    expect(armar(stock)).toEqual(antes);
  });
});

describe('stockConsumptionPlan', () => {
  it('guarda en la foto solo lo que usó el plan, con la nota y el origen de los retazos', () => {
    const p = plan();
    expect(p.stock).toEqual({
      mel: {
        sheets: 1,
        offcuts: [
          {
            id: 'r900',
            lengthM: 0.9,
            widthM: 0.6,
            qty: 2,
            note: 'Estante <2>',
            sourceProjectId: 'otro',
          },
          {
            id: 'r1200',
            lengthM: 1.2,
            widthM: 0.8,
            qty: 1,
            note: null,
            sourceProjectId: null,
          },
        ],
      },
    });
    expect(p.edges).toEqual({ pvc2: 32.644 });
    expect(p.hardware).toEqual({ bisagra: 5, 'corredera-500': 1 });
    expect(p.newOffcuts).toEqual([]);
  });

  it('deja la melamina sin nada, 7,356 m de PVC y los herrajes en 0', () => {
    expect(plan().remaining).toEqual({
      materials: {
        mel: {
          sheets: 0,
          offcuts: [
            { id: 'r900', qty: 0 },
            { id: 'r1200', qty: 0 },
          ],
        },
      },
      edges: { pvc2: 7.356 },
      hardware: { bisagra: 0, 'corredera-500': 0 },
    });
  });

  it('no toca lo que el plan no usa', () => {
    const live = deposito();
    live.materials.mel.sheets = 3;
    live.materials.mel.offcuts.push({
      id: 'chico',
      lengthM: 0.15,
      widthM: 0.15,
      qty: 4,
      note: null,
      sourceProjectId: null,
    });
    live.hardware['corredera-300'] = 7;
    const p = plan([], live);
    // Con 3 placas en stock, el plan usa dos (la segunda, en lugar de la nueva).
    expect(p.stock.mel.sheets).toBe(2);
    expect(p.remaining.materials.mel.sheets).toBe(1);
    expect(p.remaining.materials.mel.offcuts.map((o) => o.id)).toEqual(['r900', 'r1200']);
    expect(p.remaining.hardware).not.toHaveProperty('corredera-300');
  });

  it('crea el retazo del sobrante elegido, sin ruido decimal', () => {
    expect(plan([sobranteGrande()]).newOffcuts).toEqual([
      { materialId: 'mel', lengthM: 1.011, widthM: 1.063, qty: 1 },
    ]);
  });

  it('junta en una fila los sobrantes elegidos iguales', () => {
    // Dos placas iguales con una pieza cada una dejan sobrantes repetidos.
    const { layout, order } = armar(deposito());
    const mel = layout.groups.find((g) => g.materialId === 'mel')!;
    const nueva = mel.sheets.find((s) => s.source.kind === 'new')!;
    const doble = {
      ...layout,
      groups: [{ ...mel, sheets: [nueva, { ...nueva, index: nueva.index + 1 }] }],
    };
    const r = sobranteGrande();
    const casi = { ...r, lengthM: 1.011 };
    const result = stockConsumptionPlan(doble, order, deposito(), [r, casi]);
    expect(result).toMatchObject({
      newOffcuts: [{ materialId: 'mel', lengthM: 1.011, widthM: 1.063, qty: 2 }],
    });
  });

  it('da error si el sobrante no está en el plan o se pide más veces de las que está', () => {
    const r = sobranteGrande();
    expect(descontar([{ ...r, lengthM: 1.5 }])).toEqual({ error: expect.any(String) });
    expect(descontar([{ ...r, materialId: 'hdf' }])).toEqual({ error: expect.any(String) });
    expect(descontar([r, r])).toEqual({ error: expect.any(String) });
  });
});

describe('remnantChoices', () => {
  const layoutDeReferencia = () => armar(deposito()).layout;

  it('lista los sobrantes de cada placa con su material y su medida sin ruido decimal', () => {
    const layout = layoutDeReferencia();
    const choices = remnantChoices(layout);
    expect(choices).toHaveLength(
      layout.groups.flatMap((g) => g.sheets.flatMap((s) => s.remnants)).length,
    );
    const nueva = layout.groups
      .find((g) => g.materialId === 'mel')!
      .sheets.find((s) => s.source.kind === 'new')!;
    expect(choices).toContainEqual({
      materialId: 'mel',
      sheetIndex: nueva.index,
      lengthM: 1.011,
      widthM: 1.063,
      checked: true,
    });
  });

  it('marca solo los que miden 300 mm o más de cada lado', () => {
    const layout = layoutDeReferencia();
    const mel = layout.groups.find((g) => g.materialId === 'mel')!;
    const remnants = [
      [0.3, 0.3],
      // 0,30 con ruido decimal.
      [0.1 + 0.2 - 1e-12, 1],
      [0.299, 1],
      [1, 0.299],
      [0.15, 0.15],
    ].map(([sizeX, sizeY]) => ({ x: 0, y: 0, sizeX, sizeY }));
    const choices = remnantChoices({
      ...layout,
      groups: [{ ...mel, sheets: [{ ...mel.sheets[0], remnants }] }],
    });
    expect(choices.map((c) => c.checked)).toEqual([true, true, false, false, false]);
  });

  it('da sobrantes que el descuento acepta todos juntos', () => {
    const elegidos = remnantChoices(layoutDeReferencia());
    expect(elegidos.length).toBeGreaterThan(1);
    const creados = plan(elegidos).newOffcuts.reduce((total, o) => total + o.qty, 0);
    expect(creados).toBe(elegidos.length);
  });
});

describe('stockUndoPlan', () => {
  const consumo = foto(plan([sobranteGrande()]));

  it('devuelve el stock inicial, recrea los retazos borrados y quita el creado', () => {
    const undo = stockUndoPlan(consumo, despues(consumo));
    expect(undo.sheets).toEqual({ mel: 1 });
    expect(undo.edges).toEqual({ pvc2: 40 });
    expect(undo.hardware).toEqual({ bisagra: 5, 'corredera-500': 1 });
    expect(undo.updateOffcuts).toEqual([]);
    expect(undo.createOffcuts).toEqual([
      {
        id: 'r900',
        materialId: 'mel',
        lengthM: 0.9,
        widthM: 0.6,
        qty: 2,
        note: 'Estante <2>',
        sourceProjectId: 'otro',
      },
      {
        id: 'r1200',
        materialId: 'mel',
        lengthM: 1.2,
        widthM: 0.8,
        qty: 1,
        note: null,
        sourceProjectId: null,
      },
    ]);
    expect(undo.deleteOffcuts).toEqual(['nuevo-1']);
    expect(undo.skipped).toEqual([]);
    expect(undo.restored).toEqual(
      expect.arrayContaining([
        { kind: 'material', id: 'mel' },
        { kind: 'edgeBanding', id: 'pvc2' },
        { kind: 'hardware', id: 'bisagra' },
        { kind: 'offcut', id: 'r900' },
        { kind: 'offcut', id: 'nuevo-1' },
      ]),
    );
  });

  it('suma la cantidad al retazo usado que sigue estando', () => {
    const actual = despues(consumo);
    actual.materials.mel.offcuts.push({ id: 'r900', qty: 3 });
    const undo = stockUndoPlan(consumo, actual);
    expect(undo.updateOffcuts).toEqual([{ id: 'r900', materialId: 'mel', qty: 5 }]);
    expect(undo.createOffcuts.map((o) => o.id)).toEqual(['r1200']);
  });

  it('saltea como cambiados los retazos que se pasaron a otro tablero', () => {
    const actual = despues(consumo);
    actual.materials.mel.offcuts = [];
    actual.materials.otro = {
      sheets: 0,
      offcuts: [
        { id: 'r900', qty: 1 },
        { id: 'nuevo-1', qty: 1 },
      ],
    };
    const undo = stockUndoPlan(consumo, actual);
    expect(undo.createOffcuts.map((o) => o.id)).toEqual(['r1200']);
    expect(undo.updateOffcuts).toEqual([]);
    expect(undo.deleteOffcuts).toEqual([]);
    expect(undo.skipped).toEqual([
      { kind: 'offcut', id: 'r900', reason: 'changed' },
      { kind: 'offcut', id: 'nuevo-1', reason: 'changed' },
    ]);
  });

  it.each([
    ['usado', [{ id: 'nuevo-1', qty: 0 }], 'changed'],
    ['borrado', [], 'deleted'],
  ])('saltea el retazo creado ya %s y devuelve el resto', (_, offcuts, reason) => {
    const actual = despues(consumo);
    actual.materials.mel.offcuts = offcuts;
    const undo = stockUndoPlan(consumo, actual);
    expect(undo.skipped).toEqual([{ kind: 'offcut', id: 'nuevo-1', reason }]);
    expect(undo.deleteOffcuts).toEqual([]);
    expect(undo.sheets).toEqual({ mel: 1 });
    expect(undo.createOffcuts).toHaveLength(2);
    expect(undo.edges).toEqual({ pvc2: 40 });
  });

  it('saltea lo que se borró del catálogo', () => {
    const undo = stockUndoPlan(consumo, { materials: {}, edges: {}, hardware: { bisagra: 2 } });
    expect(undo.sheets).toEqual({});
    expect(undo.createOffcuts).toEqual([]);
    expect(undo.edges).toEqual({});
    expect(undo.hardware).toEqual({ bisagra: 7 });
    expect(undo.skipped).toEqual([
      { kind: 'material', id: 'mel', reason: 'deleted' },
      { kind: 'edgeBanding', id: 'pvc2', reason: 'deleted' },
      { kind: 'hardware', id: 'corredera-500', reason: 'deleted' },
      { kind: 'offcut', id: 'nuevo-1', reason: 'deleted' },
    ]);
  });
});

describe('liveStockFromRows', () => {
  it('trae todos los ítems del catálogo y cada retazo en su tablero', () => {
    const retazo = {
      id: 'r1',
      lengthM: 0.9,
      widthM: 0.6,
      qty: 2,
      note: 'a < b & "c"',
      sourceProjectId: null,
    };
    expect(
      liveStockFromRows({
        materials: [
          { id: 'hdf', stockSheets: 0 },
          { id: 'mel', stockSheets: 1 },
        ],
        edgeBandings: [{ id: 'pvc2', stockMeters: 40.5 }],
        hardware: [{ id: 'bisagra', stockQty: 5 }],
        offcuts: [{ ...retazo, materialId: 'mel' }],
      }),
    ).toEqual({
      materials: { hdf: { sheets: 0, offcuts: [] }, mel: { sheets: 1, offcuts: [retazo] } },
      edges: { pvc2: 40.5 },
      hardware: { bisagra: 5 },
    });
  });
});

describe('stockPlanKey', () => {
  const clave = (mods: typeof modules, stock: ProjectStock = deposito()) => {
    const layout = buildCutLayout(
      mods,
      ORDER_CATALOG,
      DEFAULT_CUT_LAYOUT_SETTINGS,
      undefined,
      stock.materials,
    );
    const order = buildPurchaseOrder(mods, ORDER_CATALOG, layout, SUPPLIER_ORDER, stock);
    // La página lo calcula con lo que responde la API, así que pasa por JSON.
    return stockPlanKey(
      JSON.parse(JSON.stringify(layout)),
      JSON.parse(JSON.stringify(order.flatMap((g) => g.lines))),
    );
  };
  const original = clave(modules);

  it('da la huella de siempre: los descuentos guardados la comparan', () => {
    expect(original).toBe('cd260992');
  });

  it('es la misma con la foto del descuento y si solo se mueve un mueble', () => {
    const { stock, edges, hardware } = plan();
    expect(clave(modules, { materials: stock, edges, hardware })).toBe(original);
    expect(clave(modules.map((m) => ({ ...m, posX: m.posX + 1 })))).toBe(original);
    const { layout, order } = armar(deposito());
    const alReves = order.flatMap((g) => g.lines).reverse();
    expect(stockPlanKey(layout, alReves)).toBe(original);
  });

  it('cambia si se borra un mueble, cambia una medida o cambia un herraje', () => {
    expect(clave(modules.slice(0, 2))).not.toBe(original);
    expect(clave(modules.map((m, i) => (i ? m : { ...m, depth: 0.5 })))).not.toBe(original);
    const sinManija = modules.map((m) => ({
      ...m,
      hardwareConfig: { ...m.hardwareConfig!, handleId: null },
    }));
    expect(clave(sinManija)).not.toBe(original);
  });
});

describe('offcutSizeError', () => {
  const lisa = { boardLengthM: 2.75, boardWidthM: 1.83, hasGrain: false };
  const conVeta = { ...lisa, hasGrain: true };

  it('acepta los lados dentro de la placa', () => {
    expect(offcutSizeError(lisa, 0.15, 0.15)).toBeNull();
    expect(offcutSizeError(lisa, 2.75, 1.83)).toBeNull();
    expect(offcutSizeError(lisa, 1, 2.75)).toBeNull();
    expect(offcutSizeError(conVeta, 0.5, 1.83)).toBeNull();
  });

  it('rechaza lados chicos, más largos que la placa o, con veta, más anchos', () => {
    expect(offcutSizeError(lisa, 0.1, 0.5)).toBe('too-small');
    expect(offcutSizeError(lisa, 0.5, 0.1)).toBe('too-small');
    expect(offcutSizeError(lisa, 2.8, 0.5)).toBe('too-long');
    expect(offcutSizeError(lisa, 0.5, 2.8)).toBe('too-wide');
    expect(offcutSizeError(conVeta, 1, 1.9)).toBe('too-wide');
  });
});
