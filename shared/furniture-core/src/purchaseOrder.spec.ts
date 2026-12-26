import {
  buildCutLayout,
  DEFAULT_CUT_LAYOUT_SETTINGS,
  guillotineLayout,
  type CutLayoutStock,
  type MaterialStock,
} from './cutLayout';
import {
  buildPurchaseOrder,
  type PurchaseOrderStock,
  purchaseOrderFileName,
  purchaseOrderLineTexts,
  purchaseOrderStockTexts,
  purchaseOrderMessage,
  purchaseOrderToCsv,
  type PurchaseOrderDocument,
  type PurchaseOrderGroup,
  type PurchaseOrderLine,
} from './purchaseOrder';
import {
  HERRAJES,
  MADERERA,
  ORDER_CATALOG,
  referenceModules,
  SUPPLIER_ORDER,
} from './purchaseOrder.fixture';
import type {
  BoardMaterialRef,
  EdgeBandingRef,
  FurnitureCatalog,
  HardwareRef,
} from './types';

function pedido(
  catalog: FurnitureCatalog = ORDER_CATALOG,
  supplierOrder: readonly string[] = SUPPLIER_ORDER,
): PurchaseOrderGroup[] {
  const modules = referenceModules();
  const layout = buildCutLayout(modules, catalog, DEFAULT_CUT_LAYOUT_SETTINGS);
  return buildPurchaseOrder(modules, catalog, layout, supplierOrder);
}

const linea = (grupos: PurchaseOrderGroup[], itemId: string): PurchaseOrderLine =>
  grupos.flatMap((g) => g.lines).find((l) => l.itemId === itemId)!;

const conTablero = (id: string, over: Partial<BoardMaterialRef>): FurnitureCatalog => ({
  ...ORDER_CATALOG,
  boards: ORDER_CATALOG.boards.map((b) => (b.id === id ? { ...b, ...over } : b)),
});

const conCanto = (over: Partial<EdgeBandingRef>): FurnitureCatalog => ({
  ...ORDER_CATALOG,
  edges: ORDER_CATALOG.edges.map((e) => ({ ...e, ...over })),
});

const conHerraje = (id: string, over: Partial<HardwareRef>): FurnitureCatalog => ({
  ...ORDER_CATALOG,
  hardware: ORDER_CATALOG.hardware.map((h) => (h.id === id ? { ...h, ...over } : h)),
});

const NOMBRES: Record<string, string> = { [HERRAJES]: 'Herrajes Norte', [MADERERA]: 'Maderera Sur' };

/** Documento como el de la API, con importes de relleno. */
function documento(
  grupos: PurchaseOrderGroup[],
  nombres: Record<string, string> = NOMBRES,
): PurchaseOrderDocument {
  return {
    projectName: 'Cocina',
    businessName: 'Carpintería Ejemplo',
    groups: grupos.map((g) => ({
      supplier:
        g.supplierId === null
          ? null
          : { id: g.supplierId, name: nombres[g.supplierId], phone: null, email: null },
      lines: g.lines.map((l) => ({ ...l, unitPrice: '1234.50', amount: '2469.00' })),
      subtotal: '0.00',
    })),
    total: '0.00',
    furnitureCount: 3,
  };
}

describe('buildPurchaseOrder', () => {
  const grupos = pedido();

  it('agrupa por proveedor en el orden recibido, con «sin proveedor» al final', () => {
    expect(grupos.map((g) => g.supplierId)).toEqual([HERRAJES, MADERERA, null]);
    expect(grupos.map((g) => g.lines.map((l) => l.itemId))).toEqual([
      ['bisagra', 'corredera-500'],
      ['hdf', 'mel', 'pvc2'],
      ['manija'],
    ]);
    expect(pedido(ORDER_CATALOG, [MADERERA, HERRAJES]).map((g) => g.supplierId)).toEqual([
      MADERERA,
      HERRAJES,
      null,
    ]);
  });

  it('da las cantidades del proyecto de referencia', () => {
    expect(linea(grupos, 'hdf')).toEqual({
      kind: 'board',
      itemId: 'hdf',
      name: 'Fibrofácil blanco 3 mm',
      supplierCode: null,
      neededQty: 1,
      neededUnit: 'sheet',
      buyQty: 1,
      buyUnit: 'sheet',
      perBuyUnit: 1,
      sheet: { lengthM: 2.6, widthM: 1.83, thicknessM: 0.003 },
      unplacedPieces: 0,
      fromStockQty: 0,
      offcutsUsed: 0,
    });
    expect(linea(grupos, 'mel')).toMatchObject({ neededQty: 3, buyQty: 3, unplacedPieces: 0 });
    expect(linea(grupos, 'pvc2')).toEqual({
      kind: 'edge',
      itemId: 'pvc2',
      name: 'PVC 2 mm blanco',
      supplierCode: null,
      neededQty: 32.644,
      neededUnit: 'meter',
      buyQty: 1,
      buyUnit: 'roll',
      perBuyUnit: 50,
      fromStockQty: 0,
    });
    expect(linea(grupos, 'bisagra')).toEqual({
      kind: 'hardware',
      itemId: 'bisagra',
      name: 'Bisagra cazoleta 35 mm',
      supplierCode: null,
      neededQty: 8,
      neededUnit: 'unit',
      buyQty: 1,
      buyUnit: 'pack',
      perBuyUnit: 10,
      fromStockQty: 0,
    });
    expect(linea(grupos, 'corredera-500')).toMatchObject({
      neededQty: 3,
      neededUnit: 'pair',
      buyQty: 3,
      buyUnit: 'pair',
      perBuyUnit: 1,
    });
    expect(linea(grupos, 'manija')).toMatchObject({ neededQty: 6, buyQty: 6, buyUnit: 'unit' });
  });

  it('sin rollo compra metros enteros y sin caja, unidades sueltas', () => {
    expect(linea(pedido(conCanto({ rollLengthM: null })), 'pvc2')).toMatchObject({
      buyQty: 33,
      buyUnit: 'meter',
      perBuyUnit: 1,
    });
    expect(linea(pedido(conHerraje('bisagra', { packQty: null })), 'bisagra')).toMatchObject({
      buyQty: 8,
      buyUnit: 'unit',
      perBuyUnit: 1,
    });
  });

  it('redondea hacia arriba con tolerancia', () => {
    const rollos = (rollLengthM: number) =>
      linea(pedido(conCanto({ rollLengthM })), 'pvc2').buyQty;
    expect(rollos(32.644 - 1e-9)).toBe(1);
    expect(rollos(32.643)).toBe(2);
    expect(rollos(10)).toBe(4);
    expect(linea(pedido(conHerraje('bisagra', { packQty: 3 })), 'bisagra').buyQty).toBe(3);
    expect(linea(pedido(conHerraje('bisagra', { packQty: 8 })), 'bisagra').buyQty).toBe(1);
  });

  it('no cuenta las piezas que no entran en la placa e informa cuántas son', () => {
    const corta = pedido(conTablero('hdf', { boardLengthM: 1.9 }));
    expect(linea(corta, 'hdf').unplacedPieces).toBe(1);
    expect(linea(corta, 'hdf').buyQty).toBeGreaterThan(0);

    const chica = pedido(conTablero('hdf', { boardLengthM: 0.4, boardWidthM: 0.4 }));
    expect(linea(chica, 'hdf')).toMatchObject({ neededQty: 0, buyQty: 0, unplacedPieces: 6 });
  });

  it('manda al grupo sin proveedor los ids que no están en la lista', () => {
    const solo = pedido(ORDER_CATALOG, [MADERERA]);
    expect(solo.map((g) => g.supplierId)).toEqual([MADERERA, null]);
    expect(solo[1].lines.map((l) => l.itemId)).toEqual(['bisagra', 'corredera-500', 'manija']);
  });

  it('sin muebles no hay grupos', () => {
    const layout = buildCutLayout([], ORDER_CATALOG, DEFAULT_CUT_LAYOUT_SETTINGS);
    expect(buildPurchaseOrder([], ORDER_CATALOG, layout, SUPPLIER_ORDER)).toEqual([]);
  });
});

describe('buildPurchaseOrder con stock', () => {
  /** Stock del caso de referencia de la spec 011. */
  const MELAMINA: MaterialStock = {
    sheets: 1,
    offcuts: [
      { id: 'r-chico', lengthM: 0.9, widthM: 0.6, qty: 2 },
      { id: 'r-grande', lengthM: 1.2, widthM: 0.8, qty: 1 },
    ],
  };
  const DEPOSITO: PurchaseOrderStock = {
    edges: { pvc2: 40 },
    hardware: { bisagra: 5, 'corredera-500': 1 },
  };

  function conStock(
    materiales: CutLayoutStock = { mel: MELAMINA },
    deposito: PurchaseOrderStock = DEPOSITO,
    catalog: FurnitureCatalog = ORDER_CATALOG,
  ): PurchaseOrderGroup[] {
    const modules = referenceModules();
    const layout = buildCutLayout(
      modules,
      catalog,
      DEFAULT_CUT_LAYOUT_SETTINGS,
      guillotineLayout,
      materiales,
    );
    return buildPurchaseOrder(modules, catalog, layout, SUPPLIER_ORDER, deposito);
  }

  it('compra solo las placas nuevas y cuenta las del stock y los retazos', () => {
    const grupos = conStock();
    expect(linea(grupos, 'mel')).toMatchObject({
      neededQty: 2,
      fromStockQty: 1,
      buyQty: 1,
      offcutsUsed: 3,
    });
    expect(linea(grupos, 'hdf')).toMatchObject({
      neededQty: 1,
      fromStockQty: 0,
      buyQty: 1,
      offcutsUsed: 0,
    });
  });

  it('toma del stock lo que alcance de tapacantos y herrajes y compra el resto', () => {
    const grupos = conStock();
    expect(linea(grupos, 'pvc2')).toMatchObject({
      neededQty: 32.644,
      fromStockQty: 32.644,
      buyQty: 0,
    });
    expect(Object.is(linea(grupos, 'pvc2').buyQty, 0)).toBe(true);
    expect(linea(grupos, 'bisagra')).toMatchObject({ neededQty: 8, fromStockQty: 5, buyQty: 1 });
    expect(linea(grupos, 'corredera-500')).toMatchObject({
      neededQty: 3,
      fromStockQty: 1,
      buyQty: 2,
    });
    expect(linea(grupos, 'manija')).toMatchObject({ fromStockQty: 0, buyQty: 6 });
  });

  it('mantiene las líneas cubiertas enteras, con 0 para comprar', () => {
    const grupos = conStock(
      { mel: { sheets: 0, offcuts: [{ id: 'r', lengthM: 2.75, widthM: 1.83, qty: 20 }] } },
      { edges: {}, hardware: { bisagra: 100, manija: 6 } },
    );
    const mel = linea(grupos, 'mel');
    expect(mel).toMatchObject({ neededQty: 0, fromStockQty: 0, buyQty: 0 });
    expect(mel.offcutsUsed).toBeGreaterThan(0);
    for (const id of ['bisagra', 'manija']) {
      expect(Object.is(linea(grupos, id).buyQty, 0)).toBe(true);
    }
    expect(linea(grupos, 'bisagra').fromStockQty).toBe(8);
    expect(linea(grupos, 'manija').fromStockQty).toBe(6);
  });

  it('en los textos dice cuánto sale del stock y lo que sobra de lo comprado', () => {
    const grupos = conStock();
    const textos = (id: string) => purchaseOrderLineTexts(linea(grupos, id));
    expect(textos('mel')).toMatchObject({ needed: '2 placas (1 del stock)', buy: '1 placa' });
    expect(textos('bisagra')).toMatchObject({
      needed: '8 u. (5 del stock)',
      buy: '1 caja (de 10 u.)',
      surplus: 'sobran 7 u.',
    });
    expect(textos('corredera-500')).toMatchObject({
      needed: '3 pares (1 del stock)',
      buy: '2 pares',
      surplus: '',
    });
    expect(textos('pvc2')).toEqual({
      article: 'PVC 2 mm blanco',
      needed: '32,6 m (32,6 del stock)',
      buy: '0 rollos (50 m)',
      surplus: '',
    });
    expect(textos('manija').needed).toBe('6 u.');
  });

  it('separa lo necesario de lo que sale del stock', () => {
    const grupos = conStock();
    const textos = (id: string) => purchaseOrderStockTexts(linea(grupos, id));
    expect(textos('mel')).toEqual({ needed: '2 placas', fromStock: '1 placa y 3 retazos' });
    expect(textos('hdf')).toEqual({ needed: '1 placa', fromStock: '' });
    expect(textos('pvc2')).toEqual({ needed: '32,6 m', fromStock: '32,6 m' });
    expect(textos('corredera-500')).toEqual({ needed: '3 pares', fromStock: '1 par' });
    expect(textos('manija')).toEqual({ needed: '6 u.', fromStock: '' });
  });

  it('no pide en el mensaje el PVC que sale entero del stock', () => {
    const mensaje = purchaseOrderMessage(documento(conStock()), 1);
    expect(mensaje.split('\n').slice(2, -2)).toEqual([
      '- 1 placa Fibrofácil blanco 3 mm (2600 × 1830 × 3 mm)',
      '- 1 placa Melamina blanca (2750 × 1830 × 18 mm)',
    ]);
  });
});

describe('purchaseOrderMessage', () => {
  it('arma el texto exacto del proveedor de maderas', () => {
    const doc = documento(pedido(conTablero('mel', { supplierCode: 'MB18' })));
    expect(purchaseOrderMessage(doc, 1)).toBe(
      [
        'Hola, te paso un pedido de Carpintería Ejemplo para Cocina:',
        '',
        '- 1 placa Fibrofácil blanco 3 mm (2600 × 1830 × 3 mm)',
        '- 3 placas Melamina blanca (2750 × 1830 × 18 mm) · cód. MB18',
        '- 1 rollo PVC 2 mm blanco (50 m)',
        '',
        'Gracias.',
      ].join('\n'),
    );
  });

  const lineas = (catalog: FurnitureCatalog, i: number) =>
    purchaseOrderMessage(documento(pedido(catalog)), i).split('\n').slice(2, -2);

  it('escribe cajas, pares y unidades sueltas', () => {
    expect(lineas(ORDER_CATALOG, 0)).toEqual([
      '- 1 caja Bisagra cazoleta 35 mm (de 10 u.)',
      '- 3 pares Corredera 500',
    ]);
    expect(lineas(ORDER_CATALOG, 2)).toEqual(['- 6 u. Manija barral 128 mm']);
    expect(lineas(conHerraje('corredera-500', { packQty: 2 }), 0)[1]).toBe(
      '- 2 cajas Corredera 500 (de 2 pares)',
    );
  });

  it('escribe metros y rollos con coma decimal y en plural', () => {
    expect(lineas(conCanto({ rollLengthM: null }), 1)[2]).toBe('- 33 m PVC 2 mm blanco');
    expect(lineas(conCanto({ rollLengthM: 22.5 }), 1)[2]).toBe(
      '- 2 rollos PVC 2 mm blanco (22,5 m)',
    );
  });

  it('no pide las líneas con 0 para comprar', () => {
    const catalog = conTablero('hdf', { boardLengthM: 0.4, boardWidthM: 0.4 });
    expect(lineas(catalog, 1).join('\n')).not.toContain('Fibrofácil');
  });

  it('sin nada para comprarle al proveedor no arma ningún mensaje', () => {
    const catalog = conTablero('hdf', {
      boardLengthM: 0.4,
      boardWidthM: 0.4,
      supplierId: 'solo-hdf',
    });
    const doc = documento(pedido(catalog, ['solo-hdf']), { 'solo-hdf': 'Placas Sur' });
    expect(doc.groups[0].lines.map((l) => [l.itemId, l.buyQty])).toEqual([['hdf', 0]]);
    expect(purchaseOrderMessage(doc, 0)).toBe('');
  });
});

describe('purchaseOrderToCsv', () => {
  const doc = documento(pedido());
  const csv = purchaseOrderToCsv(doc);
  const filas = csv.replace('\uFEFF', '').split('\r\n');

  it('empieza con BOM, que se puede omitir, y termina en CRLF', () => {
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv.endsWith('\r\n')).toBe(true);
    expect(purchaseOrderToCsv(doc, { bom: false }).startsWith('\uFEFF')).toBe(false);
  });

  it('escribe el encabezado y una fila por línea, con coma decimal', () => {
    expect(filas[0]).toBe(
      'Proveedor;Código;Artículo;Necesario;Unidad necesaria;Comprar;Unidad de compra;Precio unitario;Importe',
    );
    expect(filas.slice(1, -1)).toHaveLength(6);
    expect(filas[5]).toBe('Maderera Sur;;PVC 2 mm blanco;32,644;m;1;rollo;1234,50;2469,00');
    expect(filas[6]).toBe('Sin proveedor;;Manija barral 128 mm;6;u.;6;u.;1234,50;2469,00');
  });

  describe('inyección de fórmulas', () => {
    const filaMelamina = (over: Partial<BoardMaterialRef>, proveedor = 'Maderera Sur') =>
      purchaseOrderToCsv(
        documento(pedido(conTablero('mel', over)), { ...NOMBRES, [MADERERA]: proveedor }),
      )
        .split('\r\n')
        // Por cantidad y no por posición: el nombre cambia el orden de los tableros.
        .find((fila) => fila.includes(';3;placa;'))!;

    it.each(['=SUM(A1)', '+1', '-x', '@cmd', '\tx', '\rx'])(
      'antepone un apóstrofo al texto que empieza con %j',
      (texto) => {
        const celdas = filaMelamina({ name: texto, supplierCode: texto }, texto).split(';');
        // Con \r la celda se entrecomilla y el apóstrofo queda dentro de las comillas.
        for (const celda of celdas.slice(0, 3)) {
          expect(celda.replace(/^"/, '').startsWith(`'${texto}`)).toBe(true);
        }
      },
    );

    it('no toca los nombres normales ni los números', () => {
      expect(filaMelamina({})).toBe('Maderera Sur;;Melamina blanca;3;placa;3;placa;1234,50;2469,00');
    });

    it('con «;» o comillas la celda sigue bien entrecomillada junto con el apóstrofo', () => {
      expect(filaMelamina({ name: '=A;"B"' })).toContain(`"'=A;""B"""`);
    });
  });
});

describe('purchaseOrderLineTexts', () => {
  const textos = (itemId: string, catalog: FurnitureCatalog = ORDER_CATALOG) =>
    purchaseOrderLineTexts(linea(pedido(catalog), itemId));

  it('en los tableros pone la medida de la placa y deja vacío lo que sobra', () => {
    expect(textos('mel')).toEqual({
      article: 'Melamina blanca (2750 × 1830 × 18 mm)',
      needed: '3 placas',
      buy: '3 placas',
      surplus: '',
    });
    expect(textos('hdf')).toMatchObject({ needed: '1 placa', buy: '1 placa', surplus: '' });
  });

  it('en el PVC con rollo da los metros con un decimal y lo que sobra', () => {
    expect(textos('pvc2')).toEqual({
      article: 'PVC 2 mm blanco',
      needed: '32,6 m',
      buy: '1 rollo (50 m)',
      surplus: 'sobran 17,4 m',
    });
  });

  it('sin rollo compra metros enteros', () => {
    expect(textos('pvc2', conCanto({ rollLengthM: null }))).toMatchObject({
      buy: '33 m',
      surplus: 'sobran 0,4 m',
    });
  });

  it('en la bisagra en caja dice cuántas sobran', () => {
    expect(textos('bisagra')).toEqual({
      article: 'Bisagra cazoleta 35 mm',
      needed: '8 u.',
      buy: '1 caja (de 10 u.)',
      surplus: 'sobran 2 u.',
    });
    expect(textos('bisagra', conHerraje('bisagra', { packQty: 9 })).surplus).toBe('sobra 1 u.');
  });

  it('escribe los pares en plural y en singular', () => {
    expect(textos('corredera-500')).toMatchObject({
      needed: '3 pares',
      buy: '3 pares',
      surplus: '',
    });
    expect(textos('corredera-500', conHerraje('corredera-500', { packQty: 5 }))).toMatchObject({
      buy: '1 caja (de 5 pares)',
      surplus: 'sobran 2 pares',
    });
    expect(textos('corredera-500', conHerraje('corredera-500', { packQty: 4 })).surplus).toBe(
      'sobra 1 par',
    );
  });

  it('sin sobrante la celda va vacía', () => {
    expect(textos('manija').surplus).toBe('');
    expect(textos('bisagra', conHerraje('bisagra', { packQty: 8 })).surplus).toBe('');
    expect(textos('pvc2', conCanto({ rollLengthM: 32.644 })).surplus).toBe('');
  });
});

describe('purchaseOrderFileName', () => {
  it('pasa a minúsculas, sin tildes y con guiones', () => {
    expect(purchaseOrderFileName('Cocina de Ñandú (2.ª etapa)')).toBe(
      'cocina-de-nandu-2-etapa-pedido.csv',
    );
  });

  it('usa «proyecto» si no queda nada', () => {
    expect(purchaseOrderFileName('<&">')).toBe('proyecto-pedido.csv');
    expect(purchaseOrderFileName('')).toBe('proyecto-pedido.csv');
  });

  it('corta el nombre a 60 caracteres, sin guion al final', () => {
    expect(purchaseOrderFileName(`${'a'.repeat(59)} bcd`)).toBe(`${'a'.repeat(59)}-pedido.csv`);
  });
});

describe('textos del usuario con <, & y comillas', () => {
  const proyecto = 'Baño <1> & "toilette"';
  const proveedor = 'Maderas <Sur> & "Hijos"';
  const articulo = 'Melamina <b> & "roble"';
  const doc: PurchaseOrderDocument = {
    ...documento(pedido(conTablero('mel', { name: articulo })), {
      ...NOMBRES,
      [MADERERA]: proveedor,
    }),
    projectName: proyecto,
  };

  it('salen literales en el mensaje y en los textos de la línea', () => {
    const mensaje = purchaseOrderMessage(doc, 1);
    expect(mensaje).toContain(`para ${proyecto}:`);
    expect(mensaje).toContain(`3 placas ${articulo} (2750 × 1830 × 18 mm)`);
    const fila = doc.groups[1].lines.find((l) => l.itemId === 'mel')!;
    expect(purchaseOrderLineTexts(fila).article).toBe(`${articulo} (2750 × 1830 × 18 mm)`);
  });

  it('van bien entrecomillados en el CSV', () => {
    expect(purchaseOrderToCsv(doc)).toContain(
      '"Maderas <Sur> & ""Hijos""";;"Melamina <b> & ""roble""";3;placa',
    );
  });
});
